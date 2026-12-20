import {
    PROTOCOL_VERSION,
    accessModeSchema,
    errorResponse,
    messageIdSchema,
    methods,
    requestSchema,
    notificationEnvelopeSchema,
    type Method,
    type Params,
    type Reply,
    type RpcError,
    sessionIdSchema,
    connectionIdSchema,
    type ConnectionId,
    type Transport,
} from "@uidex-kit/protocol";
import { err, errAsync, ok, okAsync, ResultAsync, type Result } from "neverthrow";
import type { AccessProfile, DriverConnection } from "./driver.js";
export type * from "./driver.js";

function bind<P, R>(
    schema: { safeParse(value: unknown): { success: true; data: P } | { success: false } },
    handle: (params: P) => ResultAsync<R, RpcError>,
): (value: unknown) => ResultAsync<R, RpcError> {
    return (value) => {
        const parsed = schema.safeParse(value);
        return parsed.success
            ? handle(parsed.data)
            : errAsync({ kind: "invalidParams", message: "Invalid method parameters" });
    };
}

/** Each connected peer owns one active database connection. */
export function attachDispatcher(
    transport: Transport,
    profiles: ReadonlyMap<string, AccessProfile> = new Map(),
): () => Promise<void> {
    const sessionId = sessionIdSchema.parse(globalThis.crypto.randomUUID());
    let initialized = false;
    let disposed = false;
    let opening = false;
    let active: { id: ConnectionId; driver: DriverConnection } | undefined;

    function lookup(id: ConnectionId): Result<DriverConnection, RpcError> {
        return active?.id === id
            ? ok(active.driver)
            : err({ kind: "permission", message: "Connection is unavailable" });
    }

    const open = ({
        profile,
        mode = "readOnly",
    }: Params<"connection.open">): ResultAsync<Reply<"connection.open">, RpcError> => {
        const driver = profiles.get(profile)?.[mode];
        if (!driver) return errAsync({ kind: "permission", message: "Profile or mode is unavailable" });
        if (opening) return errAsync({ kind: "invalidRequest", message: "Connection change in progress" });
        opening = true;
        return new ResultAsync(
            (async (): Promise<Result<Reply<"connection.open">, RpcError>> => {
                try {
                    const connected = await driver.connect(mode);
                    if (connected.isErr()) return err(connected.error);
                    if (disposed) {
                        await connected.value.close();
                        return err({ kind: "disconnect", message: "Session closed" });
                    }
                    const old = active;
                    const connectionId = connectionIdSchema.parse(globalThis.crypto.randomUUID());
                    active = { id: connectionId, driver: connected.value };
                    if (old) await old.driver.close();
                    return ok({ connectionId, mode, capabilities: connected.value.capabilities });
                } finally {
                    opening = false;
                }
            })(),
        );
    };

    function withConnection<T>(
        id: ConnectionId,
        run: (driver: DriverConnection) => ResultAsync<T, RpcError>,
    ): ResultAsync<T, RpcError> {
        const connection = lookup(id);
        return connection.isOk() ? run(connection.value) : errAsync(connection.error);
    }

    const handlers = {
        initialize: bind(methods.initialize.params, ({ versions }): ResultAsync<Reply<"initialize">, RpcError> => {
            if (!versions.includes(PROTOCOL_VERSION))
                return errAsync({ kind: "unsupportedVersion", message: "No common UIDEX protocol version" });
            initialized = true;
            return okAsync({ version: PROTOCOL_VERSION, sessionId });
        }),
        "profiles.list": bind(methods["profiles.list"].params, (): ResultAsync<Reply<"profiles.list">, RpcError> =>
            okAsync(
                Array.from(profiles, ([name, profile]) => ({
                    name,
                    modes: accessModeSchema.options.filter((mode) => profile[mode]),
                })),
            ),
        ),
        "connection.open": bind(methods["connection.open"].params, open),
        "query.checkSyntax": bind(methods["query.checkSyntax"].params, ({ connectionId, statements }) =>
            withConnection(
                connectionId,
                (driver) =>
                    driver.checkSyntax?.(statements) ??
                    errAsync({ kind: "invalidRequest", message: "Syntax checking unavailable" }),
            ),
        ),
        "query.execute": bind(methods["query.execute"].params, ({ connectionId, sql, script }) =>
            withConnection(connectionId, (driver) =>
                script && !driver.capabilities.scripts
                    ? errAsync({ kind: "invalidRequest", message: "Scripts unavailable" })
                    : driver.execute(sql, script),
            ),
        ),
        "query.scriptResult": bind(methods["query.scriptResult"].params, ({ connectionId, queryId }) =>
            withConnection(
                connectionId,
                (driver) =>
                    driver.scriptResult?.(queryId) ??
                    errAsync({ kind: "invalidRequest", message: "Scripts unavailable" }),
            ),
        ),
        "query.fetch": bind(methods["query.fetch"].params, ({ connectionId, queryId, limit }) =>
            withConnection(connectionId, (driver) => driver.fetch(queryId, limit ?? 100)),
        ),
        "query.close": bind(methods["query.close"].params, ({ connectionId, queryId }) =>
            withConnection(connectionId, (driver) => driver.closeQuery(queryId, false)),
        ),
        "query.cancel": bind(methods["query.cancel"].params, ({ connectionId, queryId }) =>
            withConnection(connectionId, (driver) =>
                driver.capabilities.cancellation === false
                    ? errAsync({ kind: "invalidRequest", message: "Query cancellation unavailable" })
                    : driver.closeQuery(queryId, true),
            ),
        ),
        "catalog.routines": bind(methods["catalog.routines"].params, ({ connectionId }) =>
            withConnection(
                connectionId,
                (driver) =>
                    driver.routines?.() ?? errAsync({ kind: "invalidRequest", message: "Routine catalog unavailable" }),
            ),
        ),
        "catalog.list": bind(methods["catalog.list"].params, ({ connectionId, builtIn }) => {
            const connection = lookup(connectionId);
            return connection.isOk() ? connection.value.catalog(builtIn) : errAsync(connection.error);
        }),
        "connection.close": bind(methods["connection.close"].params, ({ connectionId }) => {
            const connection = lookup(connectionId);
            if (connection.isErr()) return errAsync(connection.error);
            active = undefined;
            return ResultAsync.fromPromise(connection.value.close(), (): RpcError => ({
                kind: "database",
                message: "Connection cleanup failed",
            })).map(() => null);
        }),
    } satisfies { [M in Method]: (params: unknown) => ResultAsync<Reply<M>, RpcError> };

    async function dispatch(message: unknown) {
        const request = requestSchema.safeParse(message);
        if (!request.success) {
            if (notificationEnvelopeSchema.safeParse(message).success) return;
            const id = messageIdSchema.safeParse(message);
            transport.send(errorResponse(id.data?.id ?? null, "invalidRequest", "Invalid UIDEX request"));
            return;
        }
        const { id, method, params } = request.data;
        if (!Object.hasOwn(handlers, method)) {
            transport.send(errorResponse(id, "unknownMethod", "Unknown UIDEX method"));
            return;
        }
        if (!initialized && method !== "initialize") {
            transport.send(errorResponse(id, "permission", "Initialize the session first"));
            return;
        }
        try {
            const result = await handlers[method as Method](params);
            if (result.isErr())
                transport.send(
                    errorResponse(
                        id,
                        result.error.kind,
                        result.error.message,
                        result.error.rolledBack,
                        result.error.position,
                        result.error.sqlState,
                    ),
                );
            else transport.send({ jsonrpc: "2.0", id, result: result.value });
        } catch {
            transport.send(errorResponse(id, "internal", "Request failed"));
        }
    }
    const pending = new Set<Promise<void>>();
    let cleanup: Promise<void> | undefined;
    const unsubscribe = transport.onMessage((message) => {
        const work = dispatch(message);
        pending.add(work);
        void work.finally(() => pending.delete(work));
    });
    const offClose = transport.onClose(() => {
        disposed = true;
        unsubscribe();
        if (active) cleanup = active.driver.close().catch(() => undefined);
        active = undefined;
    });
    return async () => {
        transport.close();
        offClose();
        await Promise.allSettled([...pending, cleanup]);
    };
}
