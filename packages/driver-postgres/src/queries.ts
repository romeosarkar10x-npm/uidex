import { randomUUID } from "node:crypto";
import {
    MAX_PAGE_BYTES,
    MAX_PAGE_ROWS,
    MAX_SCRIPT_STATEMENTS,
    type StatementResult,
    queryIdSchema,
    type AccessMode,
    type Cell,
    type QueryId,
    type QueryPage,
    type RpcError,
} from "@uidex-kit/protocol";
import type { DriverConnection } from "@uidex-kit/server";
import { hasSqlDetails, parse } from "libpg-query";
import { ResultAsync, errAsync } from "neverthrow";
import Cursor from "pg-cursor";
import pg from "pg";
import { StoredRows } from "./stored-rows.js";

class QueryFailure extends Error {
    constructor(
        readonly kind: RpcError["kind"],
        message: string,
        readonly rolledBack?: true,
        readonly position?: number,
    ) {
        super(message);
    }
}
function rpcError(cause: unknown): RpcError {
    if (cause instanceof QueryFailure)
        return {
            kind: cause.kind,
            message: cause.message,
            ...(cause.rolledBack && { rolledBack: true }),
            ...(cause.position && { position: cause.position }),
        };
    if (cause instanceof pg.DatabaseError) {
        const kind =
            cause.code === "42501" || cause.code === "25006"
                ? "permission"
                : cause.code === "57014"
                  ? "cancellation"
                  : "database";
        const position = Number(cause.position);
        return { kind, message: cause.message, ...(Number.isSafeInteger(position) && position > 0 && { position }) };
    }
    return { kind: "database", message: "PostgreSQL query failed" };
}

async function statements(sql: string, mode: AccessMode, script: boolean) {
    const { stmts = [] } = await parse(sql).catch((cause: unknown) => {
        const detail = hasSqlDetails(cause) ? cause.sqlDetails : undefined;
        throw new QueryFailure(
            "invalidParams",
            detail?.message ?? "Invalid PostgreSQL statement",
            undefined,
            detail && detail.cursorPosition + 1,
        );
    });
    if (!script && stmts.length !== 1) throw new QueryFailure("invalidParams", "Execute one SQL statement at a time");
    if (stmts.length > MAX_SCRIPT_STATEMENTS)
        throw new QueryFailure("invalidParams", `A run supports up to ${String(MAX_SCRIPT_STATEMENTS)} statements`);
    const bytes = Buffer.from(sql);
    let previousByte = 0;
    let offset = 0;
    return stmts.map(({ stmt, stmt_location = 0, stmt_len = 0 }) => {
        const allowed = ["SelectStmt", "InsertStmt", "UpdateStmt", "DeleteStmt", "MergeStmt"];
        if (!stmt || !allowed.some((key) => Object.hasOwn(stmt, key)))
            throw new QueryFailure("permission", "Only queries and data changes are supported");
        if (mode === "readOnly" && !Object.hasOwn(stmt, "SelectStmt"))
            throw new QueryFailure("permission", "Connection is read-only");
        offset += Array.from(bytes.toString("utf8", previousByte, stmt_location)).length;
        previousByte = stmt_location;
        return {
            sql: bytes.toString("utf8", stmt_location, stmt_len ? stmt_location + stmt_len : bytes.length),
            offset,
        };
    });
}

function cell(value: string | null, typeId: number): Cell {
    if (value === null) return null;
    switch (typeId) {
        case 16:
            return value === "t";
        case 21:
        case 23:
            return Number(value);
        case 20:
            return { type: "bigint", value };
        case 1700:
            return { type: "decimal", value };
        case 1114:
        case 1184:
            return { type: "timestamp", value };
        case 17:
            return { type: "binary", value };
        default:
            return value;
    }
}

type Row = (string | null)[];
function read(cursor: Cursor<Row>, count: number) {
    return new Promise<{
        rows: Cell[][];
        columns: QueryPage["columns"];
        command: string;
        complete: boolean;
        affectedRows: number | null;
    }>((resolve, reject) => {
        cursor.read(count, (error, rows, result) => {
            if (error) {
                reject(error);
                return;
            }
            const columns = result.fields.map(({ name, dataTypeID }) => ({ name, typeId: dataTypeID }));
            resolve({
                columns,
                rows: rows.map((row) => row.map((value, index) => cell(value, result.fields[index]?.dataTypeID ?? 0))),
                command: result.command,
                complete: Boolean(result.command),
                affectedRows: result.command && result.command !== "SELECT" ? result.rowCount : null,
            });
        });
    });
}

export function queryOperations(
    config: pg.ClientConfig,
    mode: AccessMode,
    control: pg.Client,
    idleMs: number,
    capabilities: DriverConnection["capabilities"],
) {
    const queries = new Map<QueryId, Execution>();
    let closed = false;
    class Execution {
        readonly id = queryIdSchema.parse(randomUUID());
        readonly client = new pg.Client(config);
        pid?: number;
        ended = false;
        fetching = false;
        readonly rows = new StoredRows();
        closing?: Promise<void>;
        timer?: NodeJS.Timeout;
        result?: Promise<Omit<QueryPage, "rows" | "done">>;
        constructor() {
            this.client.on("error", () => {
                /* Active operations also receive connection failures. */
            });
        }
        assertOpen() {
            if (this.ended) throw new QueryFailure("disconnect", "Connection closed");
        }
        script?: Awaited<ReturnType<typeof statements>>;
        async start(sql: string, script: boolean) {
            const parts = await statements(sql, mode, script);
            this.assertOpen();
            await this.client.connect();
            const pid = await this.client.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
            this.pid = pid.rows[0]?.pid ?? 0;
            if (script) {
                await this.client.query(mode === "readOnly" ? "BEGIN READ ONLY" : "BEGIN READ WRITE");
                this.script = parts;
            } else {
                if (mode === "readOnly") await this.client.query("SET default_transaction_read_only = on");
                this.assertOpen();
                this.result = this.runStatement(sql);
                void this.result.catch(() => undefined);
            }
            this.assertOpen();
            this.arm();
            return { queryId: this.id };
        }
        async runStatement(sql: string) {
            const config: pg.QueryArrayConfig = { text: sql, rowMode: "array", types: { getTypeParser: () => String } };
            const query = new pg.Query<Row>(config);
            let storageError: Error | undefined;
            query.on("row", (row, result) => {
                if (this.ended || storageError || !result) return;
                try {
                    this.rows.append(row.map((value, index) => cell(value, result.fields[index]?.dataTypeID ?? 0)));
                } catch (error) {
                    storageError = error instanceof Error ? error : new Error("Could not store query results");
                }
            });
            let result: pg.QueryResultBase;
            let databaseMs: number | undefined;
            try {
                result = await new Promise<pg.QueryResultBase>((resolve, reject) => {
                    query.once("end", resolve);
                    query.once("error", reject);
                    this.client.query(query);
                });
                if (capabilities.databaseTiming) {
                    // ReadyForQuery has arrived. Keep this session idle while the control
                    // connection reads the server timestamps for the just-completed SQL.
                    const timing = await control
                        .query<{ ms: number; query: string }>(
                            `SELECT (EXTRACT(EPOCH FROM (state_change - query_start)) * 1000)::float8 AS ms, query
                     FROM pg_catalog.pg_stat_activity
                     WHERE pid = $1 AND state = 'idle' AND state_change >= query_start`,
                            [this.pid],
                        )
                        .catch(() => undefined);
                    const sample = timing?.rows[0];
                    // PostgreSQL may truncate the recorded SQL at track_activity_query_size.
                    if (sample?.query && sql.startsWith(sample.query) && Number.isFinite(sample.ms))
                        databaseMs = sample.ms;
                }
            } catch (error) {
                if (
                    !this.ended &&
                    mode === "readWrite" &&
                    !(error instanceof pg.DatabaseError && error.severity === "ERROR")
                ) {
                    throw new QueryFailure(
                        "outcomeUnknown",
                        "Write acknowledgement unavailable. Inspect the database before retrying.",
                    );
                }
                throw error;
            } finally {
                if (!this.ended) {
                    this.pid = 0;
                    await this.client.end().catch(() => undefined);
                }
            }
            this.assertOpen();
            try {
                if (storageError) throw storageError;
                this.rows.finish();
            } catch (error) {
                throw new QueryFailure(
                    "database",
                    "Statement completed, but its results could not be stored. " +
                        (error instanceof Error ? error.message : ""),
                );
            }
            return {
                columns: result.fields.map(({ name, dataTypeID }) => ({ name, typeId: dataTypeID })),
                affectedRows: result.command === "SELECT" ? null : result.rowCount,
                ...(databaseMs !== undefined && { databaseMs }),
            };
        }
        openCursor(sql: string) {
            return this.client.query(
                new Cursor<Row>(sql, [], { rowMode: "array", types: { getTypeParser: () => String } }),
            );
        }
        async commit() {
            this.assertOpen();
            try {
                await this.client.query("COMMIT");
            } catch (cause) {
                if (mode === "readWrite" && !(cause instanceof pg.DatabaseError && cause.severity === "ERROR"))
                    throw new QueryFailure(
                        "outcomeUnknown",
                        "Connection lost during commit. Inspect the database before retrying.",
                    );
                throw cause;
            }
            this.pid = 0;
            // The server has acknowledged the commit. Cleanup cannot change its outcome.
            await this.stop().catch(() => undefined);
        }
        async collect() {
            if (!this.script || this.fetching)
                throw new QueryFailure("invalidRequest", "Script unavailable or already being collected");
            this.fetching = true;
            clearTimeout(this.timer);
            const results: StatementResult[] = [];
            let bytes = 2;
            try {
                for (const { sql } of this.script) {
                    this.assertOpen();
                    const cursor = this.openCursor(sql);
                    let batch = await read(cursor, 16);
                    const statement: StatementResult = {
                        command: "",
                        rowCount: 0,
                        rows: [],
                        columns: batch.columns,
                        truncated: false,
                    };
                    // Reserve room for the command tag and final count before retaining any rows.
                    bytes += Buffer.byteLength(JSON.stringify(statement)) + 64;
                    if (bytes > MAX_PAGE_BYTES)
                        throw new QueryFailure("database", "Script results exceed the size limit");
                    for (;;) {
                        for (const row of batch.rows) {
                            statement.rowCount++;
                            if (statement.truncated) continue;
                            const size = Buffer.byteLength(JSON.stringify(row)) + 1;
                            if (statement.rows.length === MAX_PAGE_ROWS || bytes + size > MAX_PAGE_BYTES)
                                statement.truncated = true;
                            else {
                                bytes += size;
                                statement.rows.push(row);
                            }
                        }
                        if (batch.complete) break;
                        this.assertOpen();
                        batch = await read(cursor, 16);
                    }
                    statement.command = batch.command;
                    if (!statement.columns.length) statement.rowCount = batch.affectedRows ?? 0;
                    results.push(statement);
                }
                await this.commit();
                return results;
            } catch (error) {
                const unknown = error instanceof QueryFailure && error.kind === "outcomeUnknown";
                const rolledBack =
                    !this.ended &&
                    !unknown &&
                    (await this.client.query("ROLLBACK").then(
                        () => true,
                        () => false,
                    ));
                const cancelled = this.ended;
                await this.stop().catch(() => undefined);
                if (cancelled && !unknown) throw new QueryFailure("cancellation", "Script cancelled");
                const failure = rpcError(error);
                const message =
                    results.length < this.script.length
                        ? `Statement ${String(results.length + 1)}: ${failure.message}`
                        : failure.message;
                const part = this.script[results.length];
                const position = part && failure.position ? part.offset + failure.position : undefined;
                throw new QueryFailure(failure.kind, message, rolledBack || undefined, position);
            }
        }
        arm() {
            clearTimeout(this.timer);
            this.timer = setTimeout(() => {
                void this.stop().catch(() => undefined);
            }, idleMs);
            this.timer.unref();
        }
        stop() {
            this.ended = true;
            queries.delete(this.id);
            clearTimeout(this.timer);
            this.closing ??= this.release().finally(() => {
                this.rows.close();
            });
            return this.closing;
        }
        async release() {
            try {
                // Terminating this execution's dedicated backend interrupts active work and rolls back open transactions.
                if (this.pid) await control.query("SELECT pg_terminate_backend($1)", [this.pid]);
            } finally {
                await this.client.end();
            }
        }
        async page(limit: number): Promise<QueryPage> {
            if (!this.result || this.fetching)
                throw new QueryFailure("invalidRequest", "Fetch already in progress or query unavailable");
            this.fetching = true;
            clearTimeout(this.timer);
            try {
                const metadata = await this.result;
                this.assertOpen();
                const budget =
                    MAX_PAGE_BYTES - Buffer.byteLength(JSON.stringify({ ...metadata, rows: [], done: false })) - 32;
                if (budget <= 0) throw new QueryFailure("database", "Column metadata exceeds the size limit");
                const { rows, done } = this.rows.page(limit, budget);
                if (!rows.length && !done) throw new QueryFailure("database", "A row exceeds the page size limit");
                if (done) await this.stop();
                return { ...metadata, rows, done, affectedRows: done ? metadata.affectedRows : null };
            } catch (error) {
                const cancelled = this.ended;
                await this.stop().catch(() => undefined);
                if (cancelled && !(error instanceof QueryFailure))
                    throw new QueryFailure("cancellation", "Query cancelled");
                throw error;
            } finally {
                this.fetching = false;
                if (!this.ended) this.arm();
            }
        }
    }
    const operations: Pick<DriverConnection, "execute" | "scriptResult" | "fetch" | "closeQuery"> = {
        execute(sql, script = false) {
            if (closed || queries.size >= 4)
                return errAsync({ kind: "invalidRequest", message: "Connection closed or query limit reached" });
            const query = new Execution();
            queries.set(query.id, query);
            return ResultAsync.fromPromise(
                query.start(sql, script).catch(async (cause: unknown) => {
                    await query.stop().catch(() => undefined);
                    throw cause;
                }),
                rpcError,
            );
        },
        scriptResult(id) {
            const query = queries.get(id);
            return query
                ? ResultAsync.fromPromise(query.collect(), rpcError)
                : errAsync({ kind: "permission", message: "Query is unavailable" });
        },
        fetch(id, limit) {
            const query = queries.get(id);
            return query
                ? ResultAsync.fromPromise(query.page(limit), rpcError)
                : errAsync({ kind: "permission", message: "Query is unavailable" });
        },
        closeQuery(id) {
            const query = queries.get(id);
            return query
                ? ResultAsync.fromPromise(
                      query.stop().then(() => null),
                      rpcError,
                  )
                : errAsync({ kind: "permission", message: "Query is unavailable" });
        },
    };
    return {
        operations,
        async close() {
            closed = true;
            await Promise.allSettled(Array.from(queries.values(), (query) => query.stop()));
        },
    };
}
