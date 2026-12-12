import { randomUUID } from "node:crypto";
import {
    MAX_PAGE_BYTES,
    queryIdSchema,
    type AccessMode,
    type Cell,
    type QueryId,
    type QueryPage,
    type RpcError,
} from "@uidex-kit/protocol";
import type { DriverConnection } from "@uidex-kit/server";
import { parse } from "libpg-query";
import { ResultAsync, errAsync } from "neverthrow";
import Cursor from "pg-cursor";
import pg from "pg";

class QueryFailure extends Error {
    constructor(
        readonly kind: RpcError["kind"],
        message: string,
    ) {
        super(message);
    }
}
function rpcError(cause: unknown): RpcError {
    if (cause instanceof QueryFailure) return { kind: cause.kind, message: cause.message };
    if (cause instanceof pg.DatabaseError) {
        const kind =
            cause.code === "42501" || cause.code === "25006"
                ? "permission"
                : cause.code === "57014"
                  ? "cancellation"
                  : "database";
        return { kind, message: cause.message };
    }
    return { kind: "database", message: "PostgreSQL query failed" };
}

async function validate(sql: string, mode: AccessMode) {
    const { stmts } = await parse(sql).catch(() => {
        throw new QueryFailure("invalidParams", "Invalid PostgreSQL statement");
    });
    const node = stmts?.[0]?.stmt;
    if (!node || stmts.length !== 1) throw new QueryFailure("invalidParams", "Execute one SQL statement at a time");
    const allowed = ["SelectStmt", "InsertStmt", "UpdateStmt", "DeleteStmt", "MergeStmt"];
    if (!allowed.some((key) => Object.hasOwn(node, key)))
        throw new QueryFailure("permission", "Only queries and data changes are supported");
    if (mode === "readOnly" && !Object.hasOwn(node, "SelectStmt"))
        throw new QueryFailure("permission", "Connection is read-only");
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
                complete: Boolean(result.command),
                affectedRows: result.command && result.command !== "SELECT" ? result.rowCount : null,
            });
        });
    });
}

export function queryOperations(config: pg.ClientConfig, mode: AccessMode, control: pg.Client, idleMs: number) {
    const queries = new Map<QueryId, Execution>();
    let closed = false;
    class Execution {
        readonly id = queryIdSchema.parse(randomUUID());
        readonly client = new pg.Client(config);
        pid?: number;
        ended = false;
        fetching = false;
        delivered = 0;
        closing?: Promise<void>;
        timer?: NodeJS.Timeout;
        cursor?: Cursor<Row>;
        batch?: ReturnType<typeof read>;
        constructor() {
            this.client.on("error", () => {
                /* Active operations also receive connection failures. */
            });
        }
        assertOpen() {
            if (this.ended) throw new QueryFailure("disconnect", "Connection closed");
        }
        async start(sql: string) {
            await validate(sql, mode);
            this.assertOpen();
            await this.client.connect();
            const pid = await this.client.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
            this.pid = pid.rows[0]?.pid ?? 0;
            await this.client.query(mode === "readOnly" ? "BEGIN READ ONLY" : "BEGIN READ WRITE");
            this.assertOpen();
            // PostgreSQL sends text-format values, including exact decimal and timestamp representations.
            this.cursor = this.client.query(
                new Cursor<Row>(sql, [], { rowMode: "array", types: { getTypeParser: () => String } }),
            );
            this.batch = read(this.cursor, 1);
            void this.batch.catch(() => undefined);
            this.arm();
            return { queryId: this.id };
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
            this.closing ??= this.release();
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
            if (!this.cursor || !this.batch || this.fetching)
                throw new QueryFailure("invalidRequest", "Fetch already in progress or query unavailable");
            this.fetching = true;
            clearTimeout(this.timer);
            try {
                let batch = await this.batch;
                const page: QueryPage = { columns: batch.columns, rows: [], done: false, affectedRows: null };
                let bytes = Buffer.byteLength(JSON.stringify(page)) + 32;
                if (bytes > MAX_PAGE_BYTES)
                    throw new QueryFailure("database", "Column metadata exceeds the page size limit");
                while (page.rows.length < limit || (batch.complete && batch.rows.length === 0)) {
                    const row = batch.rows[0];
                    if (row) {
                        const size = Buffer.byteLength(JSON.stringify(row)) + 1;
                        if (bytes + size > MAX_PAGE_BYTES) {
                            if (!page.rows.length)
                                throw new QueryFailure("database", "A row exceeds the page size limit");
                            break;
                        }
                        bytes += size;
                        page.rows.push(row);
                        this.delivered++;
                        batch.rows.shift();
                    } else if (batch.complete) {
                        try {
                            await this.client.query("COMMIT");
                        } catch (cause) {
                            if (
                                mode === "readWrite" &&
                                !(cause instanceof pg.DatabaseError && cause.severity === "ERROR")
                            )
                                throw new QueryFailure(
                                    "outcomeUnknown",
                                    "Connection lost during commit. Inspect the database before retrying.",
                                );
                            throw cause;
                        }
                        page.done = true;
                        page.affectedRows =
                            batch.affectedRows === null || page.columns.length === 0
                                ? batch.affectedRows
                                : this.delivered;
                        this.pid = 0;
                        await this.stop();
                        break;
                    } else {
                        this.batch = read(this.cursor, Math.min(32, limit - page.rows.length));
                        batch = await this.batch;
                    }
                }
                return page;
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
    const operations: Pick<DriverConnection, "execute" | "fetch" | "closeQuery"> = {
        execute(sql) {
            if (closed || queries.size >= 4)
                return errAsync({ kind: "invalidRequest", message: "Connection closed or query limit reached" });
            const query = new Execution();
            queries.set(query.id, query);
            return ResultAsync.fromPromise(
                query.start(sql).catch(async (cause: unknown) => {
                    await query.stop().catch(() => undefined);
                    throw cause;
                }),
                rpcError,
            );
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
