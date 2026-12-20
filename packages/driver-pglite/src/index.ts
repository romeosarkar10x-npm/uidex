import type { PGliteInterface, Transaction } from "@electric-sql/pglite";
import {
    catalogColumnSchema,
    catalogRoutineSchema,
    queryIdSchema,
    type AccessMode,
    type QueryId,
    type RpcError,
} from "@uidex-kit/protocol";
import {
    catalogSql,
    routinesSql,
    checkSyntax,
    statements,
    loadParser,
    isPostgresError,
    QueryFailure,
    redactedDatabaseError,
    rpcError,
} from "@uidex-kit/postgres-common";
import type { DatabaseDriver, DriverConnection } from "@uidex-kit/server";
import { ResultAsync, errAsync, okAsync } from "neverthrow";
import { Pages, ScriptResults, parsers } from "./results.js";

export interface PGliteDriverOptions {
    allowSchemaChanges?: boolean;
    queryIdleMs?: number;
    onCommit?: () => void;
}

/** The host retains ownership of its PGlite instance or multi-tab worker. */
export function pgliteDriver(db: PGliteInterface, options: PGliteDriverOptions = {}): DatabaseDriver {
    return {
        connect(mode) {
            return ResultAsync.fromPromise(
                Promise.all([db.waitReady, loadParser()]).then(() => {
                    if (db.closed) throw new Error("Database closed");
                    return connection(db, mode, options);
                }),
                (cause) => redactedDatabaseError(cause, "Could not open PGlite or load the PostgreSQL parser"),
            );
        },
    };
}

function connection(db: PGliteInterface, mode: AccessMode, options: PGliteDriverOptions): DriverConnection {
    type Parts = Awaited<ReturnType<typeof statements>>;
    type Handle = { timer: ReturnType<typeof setTimeout>; value: Pages | Parts };
    const queries = new Map<QueryId, Handle>();
    let pending: Promise<void> = Promise.resolve();
    let closed = false;
    let starting = 0;
    function release(id: QueryId) {
        clearTimeout(queries.get(id)?.timer);
        queries.delete(id);
    }
    function retain(id: QueryId, value: Handle["value"]) {
        if (closed) throw new QueryFailure("disconnect", "Connection closed");
        release(id);
        queries.set(id, {
            value,
            timer: setTimeout(() => {
                release(id);
            }, options.queryIdleMs ?? 60000),
        });
    }
    async function transaction<T>(work: (tx: Transaction) => Promise<T>) {
        let committing = false;
        const result = await db
            .transaction(async (tx) => {
                if (closed) throw new QueryFailure("disconnect", "Connection closed");
                if (mode === "readOnly") await tx.query("SET TRANSACTION READ ONLY");
                const value = await work(tx);
                committing = true;
                return value;
            })
            .catch((cause: unknown) => {
                if (committing && mode === "readWrite" && !isPostgresError(cause)) {
                    throw new QueryFailure(
                        "outcomeUnknown",
                        "Write acknowledgement unavailable. Inspect the database before retrying.",
                    );
                }
                throw cause;
            });
        if (mode === "readWrite" && options.onCommit) queueMicrotask(options.onCommit);
        return result;
    }
    type Executor = Pick<Transaction, "query">;
    function run<T>(work: (tx: Executor) => Promise<T>) {
        if (mode !== "fullSql") return transaction(work);
        // Keep runs in order without starting a transaction around them.
        const result = pending.then(() => work(db));
        pending = result.then(
            () => undefined,
            () => undefined,
        );
        return result;
    }
    async function query(tx: Executor, sql: string) {
        if (closed) throw new QueryFailure("disconnect", "Connection closed");
        try {
            return await tx.query<unknown[]>(sql, [], { rowMode: "array", parsers });
        } catch (cause) {
            if (mode === "fullSql" && !isPostgresError(cause))
                throw new QueryFailure(
                    "outcomeUnknown",
                    "Write acknowledgement unavailable. Inspect the database before retrying.",
                );
            throw cause;
        }
    }
    async function runScript(parts: Parts) {
        const results = new ScriptResults();
        starting++;
        try {
            return await run(async (tx) => {
                for (const part of parts) results.append(await query(tx, part.sql));
                return results.statements;
            });
        } catch (cause) {
            const part = parts[results.statements.length];
            if (!part || !(isPostgresError(cause) || cause instanceof QueryFailure)) throw cause;
            const failure = rpcError(cause);
            throw new QueryFailure(
                failure.kind,
                `Statement ${String(results.statements.length + 1)}: ${failure.message}`,
                mode === "fullSql" ? undefined : true,
                failure.position ? part.offset + failure.position : undefined,
                failure.sqlState,
            );
        } finally {
            starting--;
        }
    }
    async function start(sql: string, script: boolean) {
        starting++;
        try {
            const parts = await statements(sql, mode, script, options.allowSchemaChanges);
            const id = queryIdSchema.parse(crypto.randomUUID());
            if (script) retain(id, parts);
            else retain(id, new Pages(await run((tx) => query(tx, sql))));
            return { queryId: id };
        } finally {
            starting--;
        }
    }
    const unavailable = () => errAsync<never, RpcError>({ kind: "permission", message: "Query is unavailable" });
    return {
        capabilities: {
            catalog: true,
            schemas: true,
            builtInCatalog: true,
            routines: true,
            execute: true,
            scripts: true,
            syntaxDiagnostics: true,
            cancellation: false,
            databaseTiming: false,
        },
        catalog(builtIn = false) {
            return ResultAsync.fromPromise(
                db.query(catalogSql, [builtIn]).then((r) => catalogColumnSchema.array().parse(r.rows)),
                rpcError,
            );
        },
        routines() {
            return ResultAsync.fromPromise(
                db.query(routinesSql).then((r) => catalogRoutineSchema.array().parse(r.rows)),
                rpcError,
            );
        },
        checkSyntax(sql) {
            return ResultAsync.fromPromise(checkSyntax(sql), rpcError);
        },
        execute(sql, script = false) {
            if (closed || starting + queries.size >= 4)
                return errAsync({ kind: "invalidRequest", message: "Connection closed or query limit reached" });
            return ResultAsync.fromPromise(start(sql, script), rpcError);
        },
        fetch(id, limit) {
            const pages = queries.get(id)?.value;
            if (!(pages instanceof Pages)) return unavailable();
            try {
                const page = pages.fetch(limit);
                if (page.done) release(id);
                else retain(id, pages);
                return okAsync(page);
            } catch (error) {
                release(id);
                return errAsync(rpcError(error));
            }
        },
        scriptResult(id) {
            const parts = queries.get(id)?.value;
            if (!Array.isArray(parts)) return unavailable();
            release(id);
            return ResultAsync.fromPromise(runScript(parts), rpcError);
        },
        closeQuery(id, cancel) {
            if (cancel) return errAsync({ kind: "invalidRequest", message: "Query cancellation unavailable" });
            if (!queries.has(id)) return unavailable();
            release(id);
            return okAsync(null);
        },
        async close() {
            if (closed) return;
            closed = true;
            for (const id of queries.keys()) release(id);
            if (mode === "fullSql") {
                await pending;
                if (!db.closed) await db.query("ROLLBACK");
            }
        },
    };
}
