import { DatabaseClient } from "@uidex-kit/client";
import { attachDispatcher } from "@uidex-kit/server";
import { connectionIdSchema, queryIdSchema, requestSchema, type Params } from "@uidex-kit/protocol";
import { expect, expectTypeOf, test, vi } from "vitest";
import { createMemoryTransport } from "../src/index.js";

test("negotiates a common version and returns a stable session for the peer", async () => {
    const [channel, peer] = createMemoryTransport();
    const client = new DatabaseClient(channel);
    const close = attachDispatcher(peer);
    const success = await client.initialize([2, 1]);
    expect(success.isOk()).toBe(true);
    expect(await client.initialize()).toEqual(success);
    expect((await client.initialize([2]))._unsafeUnwrapErr().kind).toBe("unsupportedVersion");
    await close();
    expect((await client.initialize())._unsafeUnwrapErr().kind).toBe("disconnect");
});

test("rejects malformed, unknown and invalid requests", async () => {
    const [channel, peer] = createMemoryTransport();
    attachDispatcher(peer);
    const request = (value: unknown) =>
        new Promise<unknown>((resolve) => {
            const off = channel.onMessage((reply) => {
                off();
                resolve(reply);
            });
            channel.send(value);
        });
    expect(await request({})).toMatchObject({ id: null, error: { code: -32600 } });
    expect(await request({ jsonrpc: "2.0", id: "s", method: "unknown" })).toMatchObject({
        id: "s",
        error: { code: -32601 },
    });
    expect(await request({ jsonrpc: "2.0", id: 0, method: "initialize", params: {} })).toMatchObject({
        id: 0,
        error: { code: -32602 },
    });
    channel.close();
});

test("correlates reordered replies and rejects malformed responses", async () => {
    const [channel, peer] = createMemoryTransport();
    const client = new DatabaseClient(channel);
    const ids: (string | number)[] = [];
    peer.onMessage((request) => {
        ids.push(requestSchema.parse(request).id);
        if (ids.length === 2) {
            peer.send({
                jsonrpc: "2.0",
                id: ids[1],
                result: { version: 1, sessionId: "0d4067bf-baf5-4c15-995f-4005cd67d930" },
            });
            peer.send({ jsonrpc: "wrong", id: ids[0], result: null });
        }
    });
    const [first, second] = await Promise.all([client.initialize(), client.initialize()]);
    expect(first._unsafeUnwrapErr().kind).toBe("invalidResponse");
    expect(second._unsafeUnwrap().version).toBe(1);
    client.dispose();
});

test("notifies subscribers, times out unanswered requests and disconnects pending work", async () => {
    vi.useFakeTimers();
    try {
        const [channel, peer] = createMemoryTransport();
        const client = new DatabaseClient(channel, 20);
        const listener = vi.fn();
        const unsubscribe = client.subscribe(listener);
        const notice = { jsonrpc: "2.0", method: "server.notice", params: { message: "Maintenance" } };
        peer.send(notice);
        await Promise.resolve();
        unsubscribe();
        peer.send(notice);
        const expired = client.initialize();
        await vi.advanceTimersByTimeAsync(20);
        expect((await expired)._unsafeUnwrapErr().kind).toBe("timeout");
        expect(listener).toHaveBeenCalledExactlyOnceWith(notice);
        const pending = client.initialize();
        client.dispose();
        expect((await pending)._unsafeUnwrapErr().kind).toBe("disconnect");
        expect((await client.initialize())._unsafeUnwrapErr().kind).toBe("disconnect");
    } finally {
        vi.useRealTimers();
    }
});

test("distinguishes method parameters and validated identifiers at compile time", () => {
    expectTypeOf<{ versions: string[] }>().not.toExtend<Params<"initialize">>();
    expectTypeOf<ReturnType<typeof connectionIdSchema.parse>>().not.toExtend<ReturnType<typeof queryIdSchema.parse>>();
});
