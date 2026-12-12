import { catalogColumnSchema, type AccessMode, type RpcError } from "@uidex-kit/protocol";
import type { DatabaseDriver, DriverConnection } from "@uidex-kit/server";
import { ResultAsync } from "neverthrow";
import pg from "pg";

const catalogSql = `
    SELECT table_schema AS schema, table_name AS table, column_name AS column, data_type AS "dataType",
           is_nullable = 'YES' AS nullable
    FROM information_schema.columns
    WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
      AND table_schema NOT LIKE 'pg\\_%'
      AND has_schema_privilege(table_schema, 'USAGE')
    ORDER BY table_schema, table_name, ordinal_position
`;

export function postgresDriver(config: pg.ClientConfig): DatabaseDriver {
    return {
        connect(mode: AccessMode) {
            const client = new pg.Client(config);
            let closing: Promise<void> | undefined;
            function close() {
                closing ??= client.end();
                return closing;
            }
            client.on("error", () => {
                void close().catch(() => undefined);
            });
            async function connect(): Promise<DriverConnection> {
                try {
                    await client.connect();
                    if (mode === "readOnly") await client.query("SET default_transaction_read_only = on");
                } catch (cause) {
                    await close();
                    throw cause;
                }
                return {
                    capabilities: { catalog: true, execute: false },
                    catalog() {
                        return ResultAsync.fromPromise(
                            client.query(catalogSql).then(({ rows }) => catalogColumnSchema.array().parse(rows)),
                            (): RpcError => ({ kind: "database", message: "Could not inspect PostgreSQL catalog" }),
                        );
                    },
                    close,
                };
            }
            return ResultAsync.fromPromise(connect(), (): RpcError => ({
                kind: "database",
                message: "Could not open PostgreSQL connection",
            }));
        },
    };
}
