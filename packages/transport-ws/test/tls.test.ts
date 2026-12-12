import { execFile } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, test } from "vitest";
import { WebSocket } from "ws";
import { listenWebSocket } from "@uidex-kit/transport-ws/node";
import { connectWebSocket } from "@uidex-kit/transport-ws/browser";

test("remote endpoints require TLS and accept authenticated sockets with a trusted certificate", async ({
    onTestFinished,
}) => {
    expect((await connectWebSocket("ws://db.example.org/rpc", "token"))._unsafeUnwrapErr().kind).toBe("invalidParams");
    const dir = await mkdtemp(join(tmpdir(), "uidex-tls-"));
    onTestFinished(() => rm(dir, { recursive: true, force: true }));
    const cert = join(dir, "cert.pem");
    const key = join(dir, "key.pem");
    await promisify(execFile)("openssl", [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-days",
        "1",
        "-subj",
        "/CN=localhost",
        "-addext",
        "subjectAltName=IP:127.0.0.1",
        "-keyout",
        key,
        "-out",
        cert,
    ]);
    const ca = await readFile(cert);
    const origin = "https://explorer.example.org";
    const host = await listenWebSocket({
        host: "127.0.0.1",
        port: 0,
        tls: { cert: ca, key: await readFile(key) },
        origins: [origin],
        authenticate: (token) => (token === "guest" ? new Map() : undefined),
    });
    onTestFinished(() => host.close());
    const socket = new WebSocket(`wss://127.0.0.1:${String(host.port)}/rpc`, { origin, ca });
    await once(socket, "open");
    const reply = once(socket, "message");
    socket.send('"guest"');
    const [ready] = (await reply) as [Buffer];
    expect(ready.toString()).toBe('"ready"');
    socket.close();
});
