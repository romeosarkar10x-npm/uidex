import { DatabaseClient } from "@uidex-kit/client";
import {
    errorResponse,
    methods,
    PROTOCOL_VERSION,
    requestSchema,
    type AccessMode,
    type CatalogColumn,
    type QueryPage,
    type StatementResult,
} from "@uidex-kit/protocol";
import { createMemoryTransport } from "@uidex-kit/transport-memory";

export const queries = {
    customers: "SELECT id, name, region\nFROM sales.customers\nORDER BY id;",
    totals: "SELECT region, orders FROM sales.regions;",
    wide: "SELECT * FROM sales.shipments;",
    update: "UPDATE sales.customers SET region = 'West' WHERE id = 104;",
    error: "SELECT missing_column FROM sales.customers;",
    loading: "SELECT pg_sleep(60);",
};
export const customers: QueryPage = {
    columns: [
        { name: "id", typeId: 23 },
        { name: "name", typeId: 25 },
        { name: "region", typeId: 25 },
    ],
    rows: [
        [101, "Aster Studio", "East"],
        [102, "Cedar Press", "North"],
        [103, "Juniper Goods", null],
        [104, "Linden Works", "West"],
    ],
    affectedRows: null,
    done: true,
};
export const totals: QueryPage = {
    columns: [
        { name: "region", typeId: 25 },
        { name: "orders", typeId: 23 },
    ],
    rows: [
        ["East", 18],
        ["North", 24],
        ["West", 12],
    ],
    affectedRows: null,
    done: true,
};
export const shipments: QueryPage = {
    columns: [
        "shipment_id",
        "customer",
        "destination",
        "carrier",
        "tracking_reference",
        "service_level",
        "delivery_instructions",
    ].map((name) => ({ name, typeId: 25 })),
    rows: [
        ["S-3041", "Aster Studio", "Boston", "Parcel Express", "PX-994-3041", "Priority", "Deliver to receiving dock"],
        ["S-3042", "Cedar Press", "Portland", "North Freight", null, "Ground", null],
    ],
    affectedRows: null,
    done: true,
};
const datasets = { customers, regions: totals, shipments };
export const catalog: CatalogColumn[] = Object.entries(datasets).flatMap(([table, page]) =>
    page.columns.map(({ name, typeId }, i) => ({
        schema: "sales",
        table,
        column: name,
        primaryKey:
            (table === "customers" && name === "id") ||
            (table === "shipments" && name === "shipment_id") ||
            (table === "regions" && name === "region"),
        dataType: typeId === 23 ? "integer" : "text",
        nullable: page.rows.some((row) => row[i] === null),
    })),
);
function pageFor(sql: string): QueryPage {
    if (/^update/i.test(sql.trim())) return { columns: [], rows: [], affectedRows: 1, done: true };
    const table = Object.entries(datasets).find(([name]) => sql.toLowerCase().includes(name));
    if (table) return table[1];
    if (largeSchema.some((r) => sql.includes('"analytics"."' + r.table + '"')))
        return { columns: [{ name: "event_id", typeId: 23 }], rows: [[1]], done: true, affectedRows: null };
    if (/^select\s+1\s*;?$/i.test(sql.trim()))
        return { columns: [{ name: "?column?", typeId: 23 }], rows: [[1]], affectedRows: null, done: true };
    throw new Error("This fixture supports the sample tables and SELECT 1.");
}

const extraRelations: [string, string][] = [
    ...Array.from({ length: 160 }, (_, i): [string, string] => [
        "table",
        "event_partition_" + String(i + 1).padStart(3, "0"),
    ]),
    ["view", "daily_activity"],
    ["materialized view", "monthly_activity"],
    ["foreign table", "archived_activity"],
];
const largeSchema = extraRelations.map(([kind, table]) => ({
    kind,
    table,
    schema: "analytics",
    column: "event_id",
    dataType: "integer",
    nullable: false,
}));
const routines = [
    { schema: "analytics", name: "activity_count", kind: "function", arguments: "date", resultType: "bigint" },
    { schema: "analytics", name: "activity_count", kind: "function", arguments: "date, date", resultType: "bigint" },
    {
        schema: "analytics",
        name: "activity_summary_by_region_and_reporting_period",
        kind: "function",
        arguments: "text, date, date",
        resultType: "bigint",
    },
    { schema: "analytics", name: "refresh_activity", kind: "procedure", arguments: "", resultType: null },
];

export function createFixture(
    emptySchema: boolean,
    largeCatalog = false,
    refreshDelayMs = 0,
    modes: AccessMode[] = ["readOnly", "readWrite"],
) {
    const [transport, server] = createMemoryTransport();
    const client = new DatabaseClient(transport, 2_147_483_647);
    let catalogLoaded = false;
    let mode: AccessMode = "readOnly";
    let sql = "";
    let pending: string | number | undefined;
    server.onMessage((message) => {
        const { id, method, params } = requestSchema.parse(message);
        const reply = (result: unknown) => server.send({ jsonrpc: "2.0", id, result });
        switch (method) {
            case "initialize":
                return reply({ version: PROTOCOL_VERSION, sessionId: "cfa32e54-0787-465c-909d-fecda0ad9682" });
            case "profiles.list":
                return reply([{ name: "Warehouse", modes }]);
            case "connection.open":
                catalogLoaded = false;
                mode = methods[method].params.parse(params).mode ?? "readOnly";
                return reply({
                    connectionId: "df55944b-bc77-4d97-9bda-09fed360ae61",
                    mode,
                    capabilities: {
                        catalog: true,
                        schemas: true,
                        routines: largeCatalog,
                        builtInCatalog: true,
                        execute: true,
                        scripts: true,
                    },
                });
            case "catalog.routines":
                return reply(largeCatalog ? routines : []);
            case "catalog.list": {
                if (methods[method].params.parse(params).builtIn)
                    return reply([
                        {
                            schema: "pg_catalog",
                            table: "pg_class",
                            kind: "table",
                            column: "relname",
                            dataType: "name",
                            nullable: false,
                        },
                        {
                            schema: "information_schema",
                            table: "columns",
                            kind: "view",
                            column: "column_name",
                            dataType: "text",
                            nullable: true,
                        },
                    ]);
                const columns = emptySchema ? [] : largeCatalog ? [...catalog, ...largeSchema] : catalog;
                if (catalogLoaded && refreshDelayMs > 0) {
                    window.setTimeout(() => reply(columns), refreshDelayMs);
                    return;
                }
                catalogLoaded = true;
                return reply(columns);
            }
            case "query.execute":
                sql = methods[method].params.parse(params).sql;
                return reply({ queryId: "ba433751-d222-4cd8-bf4a-bb4795170831" });
            case "query.fetch":
            case "query.scriptResult": {
                const script = method === "query.scriptResult";
                if (/\bupdate\b/i.test(sql) && mode === "readOnly")
                    return server.send(
                        errorResponse(
                            id,
                            "permission",
                            "The connection is read-only. Choose Read/write to update rows.",
                        ),
                    );
                if (/missing_column/i.test(sql))
                    return server.send(
                        errorResponse(
                            id,
                            "database",
                            'column "missing_column" does not exist',
                            script ? true : undefined,
                            Array.from(sql.slice(0, sql.search(/missing_column/i))).length + 1,
                        ),
                    );
                if (sql.includes("pg_sleep")) {
                    pending = id;
                    return;
                }
                try {
                    if (!script) return reply(pageFor(sql));
                    const statements: StatementResult[] = sql
                        .split(";")
                        .map((s) => s.trim())
                        .filter(Boolean)
                        .map((statement) => {
                            const page = pageFor(statement);
                            return {
                                columns: page.columns,
                                rows: page.rows,
                                command: page.affectedRows === null ? "SELECT" : "UPDATE",
                                rowCount: page.affectedRows ?? page.rows.length,
                                truncated: false,
                            };
                        });
                    return reply(statements);
                } catch (error) {
                    return server.send(
                        errorResponse(
                            id,
                            "database",
                            error instanceof Error ? error.message : "Unknown sample query",
                            script ? true : undefined,
                        ),
                    );
                }
            }
            case "query.cancel":
            case "query.close":
            case "connection.close":
                reply(null);
                if (pending !== undefined) server.send(errorResponse(pending, "cancellation", "Query cancelled."));
                pending = undefined;
                return;
            default:
                return server.send(errorResponse(id, "unknownMethod", "Unknown fixture method"));
        }
    });
    return client;
}
