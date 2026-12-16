import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname, resolve, sep } from "node:path";
import { postgresDriver } from "@uidex-kit/driver-postgres";
import { attachWebSocket } from "@uidex-kit/transport-ws/node";
import { normalizeOrigin } from "../origin.ts";
import { object, openProfiles, RequestError, type Profile } from "./profiles.ts";

async function body(request: IncomingMessage) {
    if (request.headers["content-type"]?.split(";")[0]?.trim() !== "application/json")
        throw new RequestError(415, "Send an application/json request.");
    const parts: Buffer[] = [];
    let size = 0;
    for await (const chunk of request as AsyncIterable<Buffer>) {
        size += chunk.length;
        if (size > 64 * 1024) throw new RequestError(413, "Request is too large.");
        parts.push(chunk);
    }
    try {
        return object(JSON.parse(Buffer.concat(parts).toString()));
    } catch {
        throw new RequestError(400, "Invalid JSON object.");
    }
}

function driver({ profile, password }: { profile: Profile; password: string }) {
    return postgresDriver({
        host: profile.host,
        port: profile.port,
        user: profile.username,
        database: profile.database,
        password: () => password,
        ssl: profile.tls ? { rejectUnauthorized: true } : false,
        connectionTimeoutMillis: 5000,
    });
}

const types: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript",
    ".css": "text/css",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
};

export async function startHost(options: {
    dir: string;
    dist?: string;
    port: number;
    allowedOrigins?: readonly string[];
}) {
    const allowedOrigins = new Set(options.allowedOrigins?.map(normalizeOrigin));
    const profiles = openProfiles(options.dir);
    const tickets = new Map<string, { profile: Profile; password: string; timer: NodeJS.Timeout }>();
    let port: number;
    function validHost(request: IncomingMessage) {
        return (
            request.headers.host === `localhost:${String(port)}` || request.headers.host === `127.0.0.1:${String(port)}`
        );
    }
    function revoke(token: string) {
        clearTimeout(tickets.get(token)?.timer);
        tickets.delete(token);
    }
    function revokeProfile(id: string) {
        for (const [token, ticket] of tickets) if (ticket.profile.id === id) revoke(token);
    }
    function allowedOrigin(request: IncomingMessage) {
        const origin = request.headers.origin;
        return (
            !!origin &&
            validHost(request) &&
            (origin === `http://${String(request.headers.host)}` || allowedOrigins.has(origin))
        );
    }
    async function api(request: IncomingMessage, path: string) {
        const method = request.method;
        if (method === "GET" && path === "/api/profiles") return profiles.list();
        if (!allowedOrigin(request)) throw new RequestError(403, "This host or browser origin is not allowed.");
        if (method === "POST" && path === "/api/profiles") return profiles.save(await body(request));
        const id = /^\/api\/profiles\/([\w-]+)$/.exec(path)?.[1];
        if (method === "PUT" && id) {
            const profile = profiles.save(await body(request), id);
            revokeProfile(id);
            return profile;
        }
        if (method === "DELETE" && id) {
            profiles.remove(id);
            revokeProfile(id);
            return { ok: true };
        }
        if (method === "POST" && path === "/api/test") {
            const result = await driver(profiles.test(await body(request))).connect("readOnly");
            if (result.isErr())
                throw new RequestError(
                    422,
                    "Could not connect to PostgreSQL. Check the server, credentials and TLS setting.",
                );
            await result.value.close();
            return { ok: true };
        }
        if (method === "POST" && path === "/api/session") {
            const input = await body(request);
            const login = profiles.session(input.id, input.password);
            const token = randomBytes(32).toString("base64url");
            const timer = setTimeout(() => {
                revoke(token);
            }, 30_000).unref();
            tickets.set(token, { ...login, timer });
            return { token };
        }
        throw new RequestError(404, "Endpoint not found.");
    }
    async function handle(request: IncomingMessage, response: ServerResponse) {
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("Cache-Control", "no-store");
        response.setHeader("Referrer-Policy", "no-referrer");
        response.setHeader(
            "Content-Security-Policy",
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https: wss: http://localhost:* ws://localhost:* http://127.0.0.1:* ws://127.0.0.1:*; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        );
        if (!validHost(request) || (request.headers.origin && !allowedOrigin(request)))
            throw new RequestError(403, "This host or browser origin is not allowed.");
        const path = (request.url ?? "").split("?")[0] ?? "";
        if (path.startsWith("/api/")) {
            response.setHeader("Vary", "Origin");
            if (request.headers.origin) response.setHeader("Access-Control-Allow-Origin", request.headers.origin);
            if (request.method === "OPTIONS") {
                if (!allowedOrigin(request)) throw new RequestError(403, "A trusted browser origin is required.");
                response.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE");
                response.setHeader("Access-Control-Allow-Headers", "Content-Type");
                response.writeHead(204).end();
                return;
            }
            const result = await api(request, path);
            response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(result));
            return;
        }
        if (request.method !== "GET" && request.method !== "HEAD") throw new RequestError(405, "Method not allowed.");
        if (!options.dist) throw new RequestError(404, "Endpoint not found.");
        const root = resolve(options.dist);
        const file = resolve(root, "." + (path === "/" ? "/index.html" : path));
        if (!path.startsWith("/") || !file.startsWith(root + sep)) throw new RequestError(404, "File not found.");
        const data = await readFile(file).catch(() => {
            throw new RequestError(404, "File not found.");
        });
        response
            .writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" })
            .end(request.method === "HEAD" ? undefined : data);
    }
    const server = createServer((request, response) => {
        void handle(request, response).catch((error: unknown) => {
            response
                .writeHead(error instanceof RequestError ? error.status : 500, { "Content-Type": "application/json" })
                .end(
                    JSON.stringify({
                        error: error instanceof RequestError ? error.message : "Local host request failed.",
                    }),
                );
        });
    });
    const closeSockets = attachWebSocket(server, allowedOrigin, (token) => {
        const login = tickets.get(token);
        if (!login) return undefined;
        revoke(token);
        const db = driver(login);
        return new Map([
            [login.profile.id, login.profile.writable ? { readOnly: db, readWrite: db } : { readOnly: db }],
        ]);
    });
    try {
        await new Promise<void>((done, reject) => {
            server.once("error", reject);
            server.listen(options.port, "127.0.0.1", done);
        });
        const address = server.address();
        if (!address || typeof address === "string") throw new Error("Missing TCP address.");
        port = address.port;
    } catch (error) {
        closeSockets();
        profiles.close();
        throw error;
    }
    return {
        origin: "http://localhost:" + String(port),
        async close() {
            closeSockets();
            try {
                await new Promise<void>((done, reject) =>
                    server.close((error) => {
                        if (error) reject(error);
                        else done();
                    }),
                );
            } finally {
                for (const token of tickets.keys()) revoke(token);
                profiles.close();
            }
        },
    };
}
