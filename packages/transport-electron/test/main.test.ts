import { EventEmitter } from "node:events";
import type { WebContents } from "electron";
import { expect, test, vi } from "vitest";
import { attachElectron } from "../src/main.js";
import { requestChannel } from "../src/bridge.js";

test("main accepts requests only from the registered window's exact top-level document", async () => {
    const documentURL = "file:///example/index.html";
    const frame = { detached: false, url: documentURL, send: vi.fn() };
    const contents = Object.assign(new EventEmitter(), {
        mainFrame: frame,
        ipc: new EventEmitter(),
        isDestroyed: () => false,
    });
    const close = attachElectron(contents as unknown as WebContents, documentURL, new Map());
    const request = { jsonrpc: "2.0", id: 1, method: "initialize", params: { versions: [1] } };
    const event = { sender: contents, senderFrame: frame };
    contents.ipc.emit(requestChannel, { ...event, sender: new EventEmitter() }, request);
    contents.ipc.emit(requestChannel, { ...event, senderFrame: { ...frame } }, request);
    frame.url = "file:///other/index.html";
    contents.ipc.emit(requestChannel, event, request);
    frame.url = documentURL;
    contents.ipc.emit(requestChannel, event, { ...request, params: { versions: [] } });
    contents.ipc.emit(requestChannel, event, { ...request, id: 2 });
    await vi.waitFor(() => {
        expect(frame.send).toHaveBeenCalled();
    });
    expect(frame.send).toHaveBeenCalledTimes(1);
    expect(frame.send.mock.calls[0]?.[1]).toMatchObject({ id: 2, result: { version: 1 } });
    await close();
});
