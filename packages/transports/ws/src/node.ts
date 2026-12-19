import { createServer as http, type IncomingMessage, type Server } from "node:http";
import type { Duplex } from "node:stream";
import { createServer as https, type ServerOptions } from "node:https";
import { attachDispatcher, type AccessProfile } from "@uidex-kit/server";
import { WebSocketServer } from "ws";
import { channel, isLoopback } from "./channel.js";

export interface HostOptions {
    host?: string;
    port?: number;
    tls?: Pick<ServerOptions, "key" | "cert">;
    origins: readonly string[];
    authenticate: (token: string) => ReadonlyMap<string, AccessProfile> | undefined;
}

export async function listenWebSocket(options: HostOptions) {
    const { host = "127.0.0.1", port = 8787, tls } = options;
    if (!isLoopback(host) && !(tls?.cert && tls.key))
        throw new Error("A remote listener requires a TLS certificate and key");
    const origins = new Set(options.origins);
    if (!origins.size) throw new Error("Configure at least one browser origin");
    for (const origin of origins) {
        const url = new URL(origin);
        if (
            url.origin !== origin ||
            !(url.protocol === "https:" || (url.protocol === "http:" && isLoopback(url.hostname)))
        )
            throw new Error("Use exact HTTPS origins or HTTP loopback origins");
    }
    const server = tls ? https(tls) : http();
    server.on("request", (_request, response) => response.writeHead(404).end());
    const closeSockets = attachWebSocket(
        server,
        (request) => origins.has(request.headers.origin ?? ""),
        options.authenticate,
    );
    await new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, host, resolve);
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Host has no TCP address");
    return {
        port: address.port,
        close() {
            closeSockets();
            return new Promise<void>((resolve, reject) => {
                server.close((error) => {
                    if (error) reject(error);
                    else resolve();
                });
            });
        },
    };
}

/** Route authenticated UIDEX connections on an existing HTTP server's /rpc endpoint. */
export function attachWebSocket(
    server: Server,
    allowRequest: (request: IncomingMessage) => boolean,
    authenticate: HostOptions["authenticate"],
) {
    const sockets = new WebSocketServer({ noServer: true, maxPayload: 2 * 1024 * 1024, perMessageDeflate: false });
    function upgrade(request: IncomingMessage, socket: Duplex, head: Buffer) {
        if (request.url !== "/rpc" || !allowRequest(request)) {
            socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
            return;
        }
        sockets.handleUpgrade(request, socket, head, (ws) => {
            const transport = channel(ws);
            const timer = setTimeout(() => {
                ws.terminate();
            }, 5000);
            transport.onClose(() => {
                clearTimeout(timer);
            });
            const unsubscribe = transport.onMessage((token) => {
                unsubscribe();
                clearTimeout(timer);
                let profiles;
                try {
                    if (typeof token === "string" && token.length > 0 && token.length <= 4096)
                        profiles = authenticate(token);
                } catch {
                    // A failed credential lookup denies this session.
                }
                if (!profiles) {
                    transport.send("denied");
                    transport.close();
                    return;
                }
                attachDispatcher(transport, profiles);
                transport.send("ready");
            });
        });
    }
    server.on("upgrade", upgrade);
    return () => {
        server.off("upgrade", upgrade);
        for (const ws of sockets.clients) ws.terminate();
        sockets.close();
    };
}
