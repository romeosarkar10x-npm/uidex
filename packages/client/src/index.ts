import {
    PROTOCOL_VERSION,
    messageIdSchema,
    methods,
    notificationSchema,
    responseSchema,
    wireErrorDataSchema,
    type ConnectionId,
    type Method,
    type Notification,
    type Params,
    type QueryId,
    type Reply,
    type RpcError,
    type Transport,
} from "@uidex-kit/protocol";
import { err, errAsync, ok, ResultAsync, type Result } from "neverthrow";

type Pending = (result: Result<unknown, RpcError>) => void;

function decoder<T>(schema: { safeParse(value: unknown): { success: true; data: T } | { success: false } }) {
    return (value: unknown): Result<T, RpcError> => {
        const parsed = schema.safeParse(value);
        return parsed.success ? ok(parsed.data) : err({ kind: "invalidResponse", message: "Invalid method result" });
    };
}

const decode: { [M in Method]: (value: unknown) => Result<Reply<M>, RpcError> } = {
    initialize: decoder(methods.initialize.result),
    "query.checkSyntax": decoder(methods["query.checkSyntax"].result),
    "query.execute": decoder(methods["query.execute"].result),
    "query.scriptResult": decoder(methods["query.scriptResult"].result),
    "query.fetch": decoder(methods["query.fetch"].result),
    "query.cancel": decoder(methods["query.cancel"].result),
    "query.close": decoder(methods["query.close"].result),
    "profiles.list": decoder(methods["profiles.list"].result),
    "connection.open": decoder(methods["connection.open"].result),
    "connection.close": decoder(methods["connection.close"].result),
    "catalog.routines": decoder(methods["catalog.routines"].result),
    "catalog.list": decoder(methods["catalog.list"].result),
};

export class DatabaseClient {
    private nextId = 0;
    private writableConnection: ConnectionId | undefined;
    private closed = false;
    private readonly pendingWrites = new Set<QueryId>();
    private readonly pending = new Map<number, Pending>();
    private readonly listeners = new Set<(notice: Notification) => void>();
    private readonly disconnectListeners = new Set<() => void>();
    private readonly offMessage: () => void;
    private readonly offClose: () => void;
    constructor(
        private readonly transport: Transport,
        private readonly timeoutMs = 15_000,
    ) {
        this.offMessage = transport.onMessage((message) => {
            this.receive(message);
        });
        this.offClose = transport.onClose(() => {
            this.disconnect();
        });
    }

    initialize(versions = [PROTOCOL_VERSION]): ResultAsync<Reply<"initialize">, RpcError> {
        return this.request("initialize", { versions }).andThen((reply): Result<Reply<"initialize">, RpcError> => {
            if (versions.includes(reply.version)) return ok(reply);
            return err({
                kind: "unsupportedVersion",
                message: "Peer selected a protocol version that was not offered",
            });
        });
    }

    request<M extends Method>(method: M, params: Params<M>): ResultAsync<Reply<M>, RpcError> {
        if (this.closed) return errAsync({ kind: "disconnect", message: "Client is disconnected" });
        const parsed = methods[method].params.safeParse(params);
        if (!parsed.success) return errAsync({ kind: "invalidParams", message: "Invalid method parameters" });
        const scope: { connectionId?: ConnectionId; queryId?: QueryId; script?: true | undefined } =
            "connectionId" in parsed.data ? parsed.data : {};
        const singleStatement = method === "query.execute" && !scope.script;
        const writable = scope.connectionId !== undefined && scope.connectionId === this.writableConnection;
        const { queryId } = scope;
        const mayCommit =
            writable &&
            (singleStatement ||
                method === "query.scriptResult" ||
                (method === "query.fetch" && queryId && this.pendingWrites.has(queryId)));
        const id = ++this.nextId;
        const response = new Promise<Result<unknown, RpcError>>((resolve) => {
            const finish: Pending = (result) => {
                clearTimeout(timer);
                this.pending.delete(id);
                resolve(result);
            };
            const timer = setTimeout(() => {
                finish(err({ kind: "timeout", message: "Request timed out" }));
            }, this.timeoutMs);
            this.pending.set(id, finish);
            const sent = this.transport.send({ jsonrpc: "2.0", id, method, params: parsed.data });
            if (sent.isErr()) finish(err(sent.error));
        });
        return new ResultAsync(response)
            .andThen(decode[method])
            .map((value) => {
                if (method === "connection.open" && value && "connectionId" in value) {
                    this.pendingWrites.clear();
                    this.writableConnection = value.mode !== "readOnly" ? value.connectionId : undefined;
                }
                if (singleStatement && writable && value && "queryId" in value) this.pendingWrites.add(value.queryId);
                if (queryId && (method === "query.fetch" || method === "query.close" || method === "query.cancel")) {
                    this.pendingWrites.delete(queryId);
                }
                return value;
            })
            .mapErr((error) => {
                if (
                    mayCommit &&
                    (error.kind === "disconnect" || error.kind === "timeout" || error.kind === "invalidResponse")
                ) {
                    return {
                        kind: "outcomeUnknown",
                        message: "Write acknowledgement unavailable. Inspect the database before retrying.",
                        ...(error.sqlState && { sqlState: error.sqlState }),
                    } satisfies RpcError;
                }
                return error;
            });
    }

    subscribe(listener: (notice: Notification) => void): () => void {
        if (!this.closed) this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    onDisconnect(listener: () => void): () => void {
        if (this.closed) listener();
        else this.disconnectListeners.add(listener);
        return () => this.disconnectListeners.delete(listener);
    }

    dispose(): void {
        this.disconnect();
        this.offMessage();
        this.offClose();
        this.transport.close();
    }

    private disconnect(): void {
        this.closed = true;
        for (const finish of this.pending.values()) finish(err({ kind: "disconnect", message: "Client disconnected" }));
        this.listeners.clear();
        for (const listener of this.disconnectListeners) listener();
        this.disconnectListeners.clear();
    }

    private receive(message: unknown): void {
        const id = messageIdSchema.safeParse(message).data?.id;
        if (typeof id !== "number") {
            const notice = notificationSchema.safeParse(message);
            if (notice.success) for (const listener of this.listeners) listener(notice.data);
            return;
        }
        const finish = this.pending.get(id);
        if (!finish) return;
        const response = responseSchema.safeParse(message);
        if (!response.success) {
            finish(err({ kind: "invalidResponse", message: "Invalid JSON-RPC response" }));
        } else if ("result" in response.data) {
            finish(ok(response.data.result));
        } else {
            const { data, message: errorMessage } = response.data.error;
            const fields = wireErrorDataSchema.safeParse(data).data;
            finish(
                err({
                    kind: fields?.kind ?? "internal",
                    message: errorMessage,
                    ...(fields?.rolledBack && { rolledBack: true }),
                    ...(fields?.position && { position: fields.position }),
                    ...(fields?.sqlState && { sqlState: fields.sqlState }),
                }),
            );
        }
    }
}
