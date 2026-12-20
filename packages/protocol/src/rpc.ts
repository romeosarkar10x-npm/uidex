import { z } from "zod";

import { protocolVersionSchema } from "./version.js";

export const sessionIdSchema = z.uuid().brand<"SessionId">();
export const connectionIdSchema = z.uuid().brand<"ConnectionId">();
export const queryIdSchema = z.uuid().brand<"QueryId">();

export const accessModeSchema = z.enum(["readOnly", "readWrite", "fullSql"]);
export type AccessMode = z.infer<typeof accessModeSchema>;
export type ConnectionId = z.infer<typeof connectionIdSchema>;
export const catalogColumnSchema = z.object({
    schema: z.string().optional(),
    table: z.string(),
    kind: z.string().optional(),
    column: z.string(),
    dataType: z.string(),
    nullable: z.boolean(),
    primaryKey: z.boolean().optional(),
});
export type CatalogColumn = z.infer<typeof catalogColumnSchema>;
export const catalogRoutineSchema = z.object({
    schema: z.string().optional(),
    name: z.string(),
    kind: z.enum(["function", "procedure", "aggregate", "window function"]),
    arguments: z.string(),
    resultType: z.string().nullable(),
});
export type CatalogRoutine = z.infer<typeof catalogRoutineSchema>;
const connectionParams = z.strictObject({ connectionId: connectionIdSchema });

const queryParams = connectionParams.extend({ queryId: queryIdSchema });
export type QueryId = z.infer<typeof queryIdSchema>;
export const MAX_PAGE_BYTES = 1_048_576;
export const MAX_PAGE_ROWS = 500;
const cellSchema = z.union([
    z.null(),
    z.string(),
    z.number(),
    z.boolean(),
    z.object({ type: z.enum(["bigint", "decimal", "timestamp", "binary"]), value: z.string() }),
]);
export type Cell = z.infer<typeof cellSchema>;
const pageSchema = z.object({
    columns: z.array(z.object({ name: z.string(), typeId: z.int() })),
    rows: z.array(z.array(cellSchema)),
    done: z.boolean(),
    affectedRows: z.int().nullable(),
    databaseMs: z.number().nonnegative().optional(),
});
export type QueryPage = z.infer<typeof pageSchema>;

export const MAX_SCRIPT_STATEMENTS = 128;
const statementSchema = pageSchema.pick({ columns: true, rows: true }).extend({
    command: z.string(),
    rowCount: z.int().nonnegative(),
    truncated: z.boolean(),
});
export type StatementResult = z.infer<typeof statementSchema>;

export const methods = {
    initialize: {
        params: z.strictObject({ versions: z.array(z.int().positive()).min(1) }),
        result: z.strictObject({ version: protocolVersionSchema, sessionId: sessionIdSchema }),
    },
    "profiles.list": {
        params: z.strictObject({}),
        result: z.array(z.strictObject({ name: z.string(), modes: z.array(accessModeSchema) })),
    },
    "connection.open": {
        params: z.strictObject({ profile: z.string(), mode: accessModeSchema.optional() }),
        result: z.strictObject({
            connectionId: connectionIdSchema,
            mode: accessModeSchema,
            capabilities: z.object({
                catalog: z.boolean(),
                // Named schemas within a database. Flat catalogs omit schema on columns and routines.
                schemas: z.boolean().optional(),
                routines: z.boolean().optional(),
                builtInCatalog: z.boolean().optional(),
                execute: z.boolean(),
                databaseTiming: z.boolean().optional(),
                cancellation: z.boolean().optional(),
                scripts: z.boolean().optional(),
                syntaxDiagnostics: z.boolean().optional(),
            }),
        }),
    },
    "query.checkSyntax": {
        params: connectionParams.extend({
            statements: z
                .array(z.string().min(1).max(256_000))
                .min(1)
                .max(MAX_SCRIPT_STATEMENTS)
                .refine((statements) => statements.reduce((size, sql) => size + sql.length, 0) <= 256_000),
        }),
        result: z
            .array(
                z.object({
                    statement: z.int().nonnegative(),
                    // Zero-based Unicode character offset in the statement.
                    offset: z.int().nonnegative(),
                    message: z.string(),
                }),
            )
            .max(MAX_SCRIPT_STATEMENTS),
    },
    "query.execute": {
        params: connectionParams.extend({ sql: z.string().min(1).max(256_000), script: z.literal(true).optional() }),
        result: z.object({ queryId: queryIdSchema }),
    },
    "query.scriptResult": { params: queryParams, result: z.array(statementSchema).max(MAX_SCRIPT_STATEMENTS) },
    "query.fetch": {
        params: queryParams.extend({ limit: z.int().min(1).max(MAX_PAGE_ROWS).optional() }),
        result: pageSchema,
    },
    "query.cancel": { params: queryParams, result: z.null() },
    "query.close": { params: queryParams, result: z.null() },
    "connection.close": { params: connectionParams, result: z.null() },
    "catalog.routines": { params: connectionParams, result: z.array(catalogRoutineSchema) },
    "catalog.list": {
        params: connectionParams.extend({ builtIn: z.literal(true).optional() }),
        result: z.array(catalogColumnSchema),
    },
};

export type Method = keyof typeof methods;
export type Params<M extends Method> = z.infer<(typeof methods)[M]["params"]>;
export type Reply<M extends Method> = z.infer<(typeof methods)[M]["result"]>;

export const requestIdSchema = z.union([z.string(), z.int()]);
export const requestSchema = z.strictObject({
    jsonrpc: z.literal("2.0"),
    id: requestIdSchema,
    method: z.string(),
    params: z.unknown().optional(),
});
export const notificationEnvelopeSchema = requestSchema.omit({ id: true });

export const errorKinds = z.enum([
    "outcomeUnknown",
    "busy",
    "invalidRequest",
    "unknownMethod",
    "invalidParams",
    "unsupportedVersion",
    "invalidResponse",
    "permission",
    "database",
    "cancellation",
    "timeout",
    "disconnect",
    "internal",
]);
export type ErrorKind = z.infer<typeof errorKinds>;
export const sqlStateSchema = z.string().regex(/^[A-Z0-9]{5}$/);
export interface RpcError {
    kind: ErrorKind;
    message: string;
    rolledBack?: true;
    position?: number;
    sqlState?: string;
}

const errorCodes = {
    outcomeUnknown: -32008,
    busy: -32009,
    invalidRequest: -32600,
    unknownMethod: -32601,
    invalidParams: -32602,
    internal: -32603,
    unsupportedVersion: -32001,
    invalidResponse: -32002,
    permission: -32003,
    database: -32004,
    cancellation: -32005,
    timeout: -32006,
    disconnect: -32007,
} satisfies Record<ErrorKind, number>;

export function errorResponse(
    id: z.infer<typeof requestIdSchema> | null,
    kind: ErrorKind,
    message: string,
    rolledBack?: true,
    position?: number,
    sqlState?: string,
) {
    return {
        jsonrpc: "2.0",
        id,
        error: {
            code: errorCodes[kind],
            message,
            data: {
                kind,
                ...(rolledBack && { rolledBack }),
                ...(position && { position }),
                ...(sqlState && { sqlState }),
            },
        },
    } as const;
}

export const responseSchema = z.union([
    z.strictObject({ jsonrpc: z.literal("2.0"), id: requestIdSchema, result: z.json() }),
    z.strictObject({
        jsonrpc: z.literal("2.0"),
        id: requestIdSchema.nullable(),
        error: z.object({ code: z.int(), message: z.string(), data: z.unknown().optional() }),
    }),
]);

export const notificationSchema = z.strictObject({
    jsonrpc: z.literal("2.0"),
    method: z.literal("server.notice"),
    params: z.object({ message: z.string() }),
});
export type Notification = z.infer<typeof notificationSchema>;

export const messageIdSchema = z.object({ id: requestIdSchema });
export const wireErrorDataSchema = z.object({
    kind: errorKinds,
    rolledBack: z.literal(true).optional(),
    position: z.int().positive().optional(),
    sqlState: sqlStateSchema.optional(),
});
