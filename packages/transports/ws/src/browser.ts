import type { RpcError, Transport } from "@uidex-kit/protocol";
import { err, ok, ResultAsync, type Result } from "neverthrow";
import { channel, isLoopback } from "./channel.js";

export function connectWebSocket(endpoint: string, token: string): ResultAsync<Transport, RpcError> {
    return new ResultAsync(
        new Promise<Result<Transport, RpcError>>((resolve) => {
            let socket: WebSocket;
            try {
                const url = new URL(endpoint);
                if (
                    url.username ||
                    url.password ||
                    url.hash ||
                    url.search ||
                    !(url.protocol === "wss:" || (url.protocol === "ws:" && isLoopback(url.hostname)))
                )
                    throw new Error();
                socket = new WebSocket(url);
            } catch {
                resolve(
                    err({
                        kind: "invalidParams",
                        message: "Use a WSS endpoint, or WS on loopback, without credentials or query parameters.",
                    }),
                );
                return;
            }
            const transport = channel(socket);
            const timer = setTimeout(() => {
                resolve(err({ kind: "timeout", message: "Timed out connecting to the host." }));
                transport.close();
            }, 10_000);
            let socketClosedForAuth = false;
            const offClose = transport.onClose(() => {
                clearTimeout(timer);
                resolve(
                    err({
                        kind: socketClosedForAuth ? "permission" : "disconnect",
                        message: socketClosedForAuth
                            ? "Access token rejected."
                            : "Could not connect. Check the endpoint and allowed origin.",
                    }),
                );
            });
            const offMessage = transport.onMessage((message) => {
                if (message !== "ready") {
                    socketClosedForAuth = message === "denied";
                    transport.close();
                    return;
                }
                clearTimeout(timer);
                offMessage();
                offClose();
                resolve(ok(transport));
            });
            socket.addEventListener(
                "open",
                () => {
                    if (transport.send(token).isErr()) transport.close();
                },
                { once: true },
            );
        }),
    );
}
