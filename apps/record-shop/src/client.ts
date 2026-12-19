import { DatabaseClient } from "@uidex-kit/client";
import { PROTOCOL_VERSION, requestSchema, errorResponse, methods, type QueryPage } from "@uidex-kit/protocol";
import { createMemoryTransport } from "@uidex-kit/transport-memory";
import { catalog } from "./inventory.js";

export function shopClient() {
    const [transport, server] = createMemoryTransport();
    const queries = new Map<string, { sql: string; worker: Worker; pending?: number | string; timer?: number }>();
    function close(key: string) {
        const query = queries.get(key);
        window.clearTimeout(query?.timer);
        query?.worker.terminate();
        if (query?.pending !== undefined) server.send(errorResponse(query.pending, "cancellation", "Query cancelled."));
        queries.delete(key);
    }
    function clear() {
        for (const key of queries.keys()) close(key);
    }
    server.onClose(clear);
    server.onMessage((message) => {
        const { id, method, params } = requestSchema.parse(message);
        const reply = (result: unknown) => server.send({ jsonrpc: "2.0", id, result });
        switch (method) {
            case "initialize":
                return reply({ version: PROTOCOL_VERSION, sessionId: crypto.randomUUID() });
            case "profiles.list":
                return reply([{ name: "Side B · SQLite", modes: ["readOnly"] }]);
            case "connection.open":
                clear();
                return reply({
                    connectionId: crypto.randomUUID(),
                    mode: "readOnly",
                    capabilities: { catalog: true, execute: true },
                });
            case "catalog.list":
                return reply(catalog);
            case "query.execute": {
                const { sql } = methods[method].params.parse(params);
                const queryId = crypto.randomUUID();
                queries.set(queryId, {
                    sql,
                    worker: new Worker(new URL("./query.worker.ts", import.meta.url), { type: "module" }),
                });
                return reply({ queryId });
            }
            case "query.fetch": {
                const { queryId, limit = 100 } = methods[method].params.parse(params);
                const query = queries.get(queryId);
                if (!query) return server.send(errorResponse(id, "invalidRequest", "Query is closed."));
                query.pending = id;
                function fail(reason: string) {
                    if (query) delete query.pending;
                    close(queryId);
                    server.send(errorResponse(id, "database", reason));
                }
                query.timer = window.setTimeout(() => {
                    fail("The sample query exceeded 10 seconds.");
                }, 10000);
                query.worker.onerror = () => {
                    fail("Could not load SQLite.");
                };
                query.worker.onmessage = ({ data }: MessageEvent<QueryPage | string>) => {
                    if (typeof data === "string") {
                        fail(data);
                        return;
                    }
                    window.clearTimeout(query.timer);
                    delete query.pending;
                    reply(data);
                    if (data.done) close(queryId);
                };
                query.worker.postMessage({ sql: query.sql, limit });
                return;
            }
            case "query.cancel":
            case "query.close":
                close(methods[method].params.parse(params).queryId);
                return reply(null);
            case "connection.close":
                clear();
                return reply(null);
            default:
                return server.send(errorResponse(id, "unknownMethod", "Unavailable in this demo."));
        }
    });
    return new DatabaseClient(transport);
}
