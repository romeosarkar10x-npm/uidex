import { DatabaseClient } from "@uidex-kit/client";
import {
    PROTOCOL_VERSION,
    requestSchema,
    errorResponse,
    methods,
    type Cell,
    type QueryPage,
} from "@uidex-kit/protocol";
import { createMemoryTransport } from "@uidex-kit/transport-memory";
import type { PGliteWorker } from "@electric-sql/pglite/worker";

function cell(value: unknown): Cell {
    if (value === null || typeof value === "boolean" || typeof value === "string") return value;
    if (typeof value === "number") return Number.isFinite(value) ? value : String(value);
    if (typeof value === "bigint") return { type: "bigint", value: String(value) };
    if (value instanceof Date) return { type: "timestamp", value: value.toISOString() };
    if (value instanceof Uint8Array)
        return { type: "binary", value: Array.from(value, (b) => b.toString(16).padStart(2, "0")).join("") };
    return JSON.stringify(value, (_, v: unknown) => (typeof v === "bigint" ? String(v) : v));
}

export function demoClient(db: PGliteWorker, changed: () => void) {
    const [transport, server] = createMemoryTransport();
    const queries = new Map<string, { sql: string; page?: QueryPage }>();
    let readOnly = true;
    server.onClose(() => {
        queries.clear();
    });
    server.onMessage((message) => {
        const { id, method, params } = requestSchema.parse(message);
        const reply = (result: unknown) => server.send({ jsonrpc: "2.0", id, result });
        async function handle() {
            switch (method) {
                case "initialize":
                    return reply({ version: PROTOCOL_VERSION, sessionId: crypto.randomUUID() });
                case "profiles.list":
                    return reply([{ name: "Switchyard", modes: ["readOnly", "readWrite"] }]);
                case "connection.open": {
                    queries.clear();
                    const mode = methods[method].params.parse(params).mode ?? "readOnly";
                    readOnly = mode === "readOnly";
                    return reply({
                        connectionId: crypto.randomUUID(),
                        mode,
                        capabilities: { catalog: true, schemas: true, execute: true },
                    });
                }
                case "catalog.list":
                    return reply(
                        (
                            await db.query(`
                    SELECT table_schema AS schema, table_name AS "table", column_name AS "column",
                           data_type AS "dataType", is_nullable = 'YES' AS nullable
                    FROM information_schema.columns
                    WHERE table_schema <> 'information_schema' AND left(table_schema,3) <> 'pg_'
                    ORDER BY table_schema, table_name, ordinal_position`)
                        ).rows,
                    );
                case "query.execute": {
                    const { sql } = methods[method].params.parse(params);
                    const queryId = crypto.randomUUID();
                    queries.set(queryId, { sql });
                    return reply({ queryId });
                }
                case "query.fetch": {
                    const { queryId, limit = 100 } = methods[method].params.parse(params);
                    const query = queries.get(queryId);
                    if (!query) return server.send(errorResponse(id, "invalidRequest", "Query is closed."));
                    if (!query.page) {
                        const guarded = readOnly;
                        // Keep the read-only setting local to this statement on the shared connection.
                        const result = await db.transaction(async (tx) => {
                            if (guarded) await tx.query("SET TRANSACTION READ ONLY");
                            return tx.query<unknown[]>(query.sql, [], { rowMode: "array" });
                        });
                        if (!guarded) changed();
                        if (!queries.has(queryId))
                            return server.send(errorResponse(id, "cancellation", "Query closed."));
                        query.page = {
                            columns: result.fields.map((f) => ({ name: f.name, typeId: f.dataTypeID })),
                            rows: result.rows.map((row) => row.map(cell)),
                            done: false,
                            affectedRows: result.affectedRows ?? null,
                        };
                    }
                    const rows = query.page.rows.splice(0, limit);
                    const done = !query.page.rows.length;
                    if (done) queries.delete(queryId);
                    return reply({ ...query.page, rows, done });
                }
                case "query.cancel":
                case "query.close":
                    queries.delete(methods[method].params.parse(params).queryId);
                    return reply(null);
                case "connection.close":
                    queries.clear();
                    return reply(null);
                default:
                    return server.send(errorResponse(id, "unknownMethod", "Unavailable in this demo."));
            }
        }
        void handle().catch((error: unknown) =>
            server.send(errorResponse(id, "database", error instanceof Error ? error.message : String(error))),
        );
    });
    return new DatabaseClient(transport);
}
