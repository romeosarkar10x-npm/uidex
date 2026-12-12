import { z } from "zod";

import { protocolVersionSchema } from "./version.js";

export const sessionIdSchema = z.uuid().brand<"SessionId">();
export const connectionIdSchema = z.uuid().brand<"ConnectionId">();
export const queryIdSchema = z.uuid().brand<"QueryId">();

export const accessModeSchema = z.enum(["readOnly", "readWrite"]);
export type AccessMode = z.infer<typeof accessModeSchema>;
export type ConnectionId = z.infer<typeof connectionIdSchema>;
export const catalogColumnSchema = z.object({
    schema: z.string(),
    table: z.string(),
    column: z.string(),
    dataType: z.string(),
    nullable: z.boolean(),
});
export type CatalogColumn = z.infer<typeof catalogColumnSchema>;
const connectionParams = z.strictObject({ connectionId: connectionIdSchema });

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
            capabilities: z.object({ catalog: z.boolean(), execute: z.boolean() }),
        }),
    },
    "connection.close": { params: connectionParams, result: z.null() },
    "catalog.list": { params: connectionParams, result: z.array(catalogColumnSchema) },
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
export interface RpcError {
    kind: ErrorKind;
    message: string;
}

const errorCodes = {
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

export function errorResponse(id: z.infer<typeof requestIdSchema> | null, kind: ErrorKind, message: string) {
    return { jsonrpc: "2.0", id, error: { code: errorCodes[kind], message, data: { kind } } } as const;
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
export const wireErrorDataSchema = z.object({ kind: errorKinds });
