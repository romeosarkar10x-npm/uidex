import { catalogColumnSchema, type AccessMode, type RpcError } from "@uidex-kit/protocol";
import type { DatabaseDriver, DriverConnection } from "@uidex-kit/server";
import { ResultAsync } from "neverthrow";
import pg from "pg";

import { queryOperations } from "./queries.js";

const catalogSql = `
    SELECT ns.nspname AS schema, rel.relname AS table, attr.attname AS column,
           CASE rel.relkind WHEN 'v' THEN 'view' WHEN 'm' THEN 'materialized view'
                WHEN 'f' THEN 'foreign table' ELSE 'table' END AS kind,
           pg_catalog.format_type(attr.atttypid, attr.atttypmod) AS "dataType",
           NOT (attr.attnotnull OR (typ.typtype = 'd' AND typ.typnotnull)) AS nullable,
           EXISTS (SELECT 1 FROM pg_catalog.pg_constraint pk
                   WHERE pk.conrelid = rel.oid AND pk.contype = 'p' AND attr.attnum = ANY(pk.conkey)) AS "primaryKey"
    FROM pg_catalog.pg_class rel
    JOIN pg_catalog.pg_namespace ns ON ns.oid = rel.relnamespace
    JOIN pg_catalog.pg_attribute attr ON attr.attrelid = rel.oid
    JOIN pg_catalog.pg_type typ ON typ.oid = attr.atttypid
    WHERE rel.relkind IN ('r', 'p', 'v', 'm', 'f') AND attr.attnum > 0 AND NOT attr.attisdropped
      AND CASE WHEN $1::boolean THEN ns.nspname IN ('pg_catalog', 'information_schema')
               ELSE ns.nspname <> 'information_schema' AND left(ns.nspname, 3) <> 'pg_' END
      AND has_schema_privilege(ns.oid, 'USAGE')
      AND has_column_privilege(rel.oid, attr.attnum, 'SELECT, INSERT, UPDATE, REFERENCES')
    ORDER BY ns.nspname, rel.relname, attr.attnum
`;

export function postgresDriver(config: pg.ClientConfig, options: { queryIdleMs?: number } = {}): DatabaseDriver {
    return {
        connect(mode: AccessMode) {
            const client = new pg.Client(config);
            const queries = queryOperations(config, mode, client, options.queryIdleMs ?? 60_000);
            let closing: Promise<void> | undefined;
            function close() {
                closing ??= queries.close().finally(() => client.end());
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
                    ...queries.operations,
                    capabilities: { catalog: true, builtInCatalog: true, execute: true, scripts: true },
                    catalog(builtIn = false) {
                        return ResultAsync.fromPromise(
                            client
                                .query(catalogSql, [builtIn])
                                .then(({ rows }) => catalogColumnSchema.array().parse(rows)),
                            (cause): RpcError =>
                                cause instanceof pg.DatabaseError && cause.code === "55P03"
                                    ? {
                                          kind: "busy",
                                          message: "The database is busy. Refresh the table list to try again.",
                                      }
                                    : { kind: "database", message: "Could not inspect PostgreSQL catalog" },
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
