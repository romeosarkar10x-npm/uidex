import { catalogColumnSchema, catalogRoutineSchema, type AccessMode, type RpcError } from "@uidex-kit/protocol";
import type { DatabaseDriver, DriverConnection } from "@uidex-kit/server";
import { ResultAsync } from "neverthrow";
import pg from "pg";
import { hasSqlDetails, parse } from "libpg-query";

import { queryOperations } from "./queries.js";

import { catalogSql, routinesSql } from "./catalog.js";

export function postgresDriver(config: pg.ClientConfig, options: { queryIdleMs?: number } = {}): DatabaseDriver {
    return {
        connect(mode: AccessMode) {
            const client = new pg.Client(config);
            const capabilities = {
                catalog: true,
                schemas: true,
                routines: true,
                builtInCatalog: true,
                execute: true,
                scripts: true,
                syntaxDiagnostics: true,
                databaseTiming: false,
            };
            const queries = queryOperations(config, mode, client, options.queryIdleMs ?? 60_000, capabilities);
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
                    capabilities.databaseTiming = await client
                        .query(
                            `SELECT 1 FROM pg_catalog.pg_stat_activity
                         WHERE pid = pg_backend_pid() AND state = 'active'
                           AND query_start IS NOT NULL AND state_change IS NOT NULL`,
                        )
                        .then(
                            (result) => result.rowCount === 1,
                            (cause: unknown) => {
                                if (cause instanceof pg.DatabaseError && cause.severity === "ERROR") return false;
                                throw cause;
                            },
                        );
                } catch (cause) {
                    await close();
                    throw cause;
                }
                return {
                    ...queries.operations,
                    capabilities,
                    checkSyntax(statements) {
                        return ResultAsync.fromPromise(checkSyntax(statements), (): RpcError => ({
                            kind: "internal",
                            message: "PostgreSQL syntax checker unavailable",
                        }));
                    },
                    routines() {
                        return ResultAsync.fromPromise(
                            client.query(routinesSql).then(({ rows }) => catalogRoutineSchema.array().parse(rows)),
                            (): RpcError => ({ kind: "database", message: "Could not inspect PostgreSQL routines" }),
                        );
                    },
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

async function checkSyntax(statements: string[]) {
    const errors = [];
    for (const [statement, sql] of statements.entries()) {
        try {
            await parse(sql);
        } catch (cause) {
            if (!hasSqlDetails(cause) || !cause.sqlDetails) throw cause;
            errors.push({ statement, offset: cause.sqlDetails.cursorPosition, message: cause.sqlDetails.message });
        }
    }
    return errors;
}
