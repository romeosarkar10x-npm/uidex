import { once } from "node:events";
import { expect, test } from "vitest";
import { WebSocket } from "ws";
import { DatabaseClient } from "@uidex-kit/client";
import { postgresDriver } from "@uidex-kit/driver-postgres";
import { startPostgres } from "../../../driver-postgres/test/fixture.js";
import { channel } from "../src/channel.js";
import { listenWebSocket } from "@uidex-kit/transport-ws/node";

test("host validates origins, authenticates profiles and confines handles to one peer", async ({ onTestFinished }) => {
    const origin = "http://127.0.0.1:5173";
    const db = await startPostgres();
    onTestFinished(() => db.close());
    const profiles = new Map([["demo", { readOnly: postgresDriver(db.reader) }]]);
    const options = {
        origins: [origin],
        port: 0,
        authenticate: (token: string) => (token === "reader" ? profiles : undefined),
    };
    await expect(listenWebSocket({ ...options, host: "0.0.0.0" })).rejects.toThrow(/TLS/);
    const host = await listenWebSocket(options);
    onTestFinished(() => host.close());
    const endpoint = `ws://127.0.0.1:${String(host.port)}/rpc`;
    for (const headers of [{}, { origin: "https://example.com" }]) {
        const socket = new WebSocket(endpoint, { headers });
        await expect(once(socket, "open")).rejects.toThrow(/403/);
    }
    async function connect(token: string) {
        const socket = new WebSocket(endpoint, { origin });
        await once(socket, "open");
        const reply = once(socket, "message");
        socket.send(JSON.stringify(token));
        const [body] = (await reply) as [Buffer];
        return { socket, status: body.toString() };
    }
    const denied = await connect("unknown");
    expect(denied.status).toBe('"denied"');
    async function peer() {
        const { socket, status } = await connect("reader");
        expect(status).toBe('"ready"');
        const client = new DatabaseClient(channel(socket));
        onTestFinished(() => {
            client.dispose();
        });
        (await client.initialize())._unsafeUnwrap();
        return client;
    }
    const a = await peer();
    const b = await peer();
    expect((await a.request("connection.open", { profile: "demo", mode: "readWrite" }))._unsafeUnwrapErr().kind).toBe(
        "permission",
    );
    const first = (await a.request("connection.open", { profile: "demo" }))._unsafeUnwrap();
    const second = (await b.request("connection.open", { profile: "demo" }))._unsafeUnwrap();
    const query = (
        await a.request("query.execute", {
            connectionId: first.connectionId,
            sql: "SELECT title FROM demo.books ORDER BY id",
        })
    )._unsafeUnwrap();
    for (const connectionId of [first.connectionId, second.connectionId]) {
        expect((await b.request("query.fetch", { connectionId, ...query }))._unsafeUnwrapErr().kind).toBe("permission");
        expect((await b.request("query.cancel", { connectionId, ...query }))._unsafeUnwrapErr().kind).toBe(
            "permission",
        );
    }
    expect(
        (await a.request("query.fetch", { connectionId: first.connectionId, ...query }))._unsafeUnwrap().rows,
    ).toHaveLength(2);
}, 30_000);
