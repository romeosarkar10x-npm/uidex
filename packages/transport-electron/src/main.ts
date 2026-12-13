import type { IpcMainEvent, WebContents, WebFrameMain } from "electron";
import { attachDispatcher, type AccessProfile } from "@uidex-kit/server";
import { createMemoryTransport } from "@uidex-kit/transport-memory";
import { closeChannel, requestChannel, responseChannel, validRequest } from "./bridge.js";

/** One dispatcher per trusted top-level document, including across reloads. */
export function attachElectron(
    contents: WebContents,
    documentURL: string,
    profiles: ReadonlyMap<string, AccessProfile>,
) {
    const pending = new Set<Promise<void>>();
    function start(frame: WebFrameMain) {
        const [peer, server] = createMemoryTransport();
        const dispose = attachDispatcher(server, profiles);
        peer.onMessage((message) => {
            if (frame.detached || contents.isDestroyed() || contents.mainFrame !== frame || frame.url !== documentURL) {
                end();
                return;
            }
            try {
                frame.send(responseChannel, message);
            } catch {
                end();
            }
        });
        return { frame, peer, dispose };
    }
    let active: ReturnType<typeof start> | undefined;
    function end() {
        if (!active) return;
        const { dispose } = active;
        active = undefined;
        const done = dispose();
        pending.add(done);
        void done.finally(() => pending.delete(done));
    }
    function trusted(event: IpcMainEvent) {
        const frame = event.senderFrame;
        return event.sender === contents && frame && frame === contents.mainFrame && frame.url === documentURL
            ? frame
            : undefined;
    }
    function receive(event: IpcMainEvent, request: unknown) {
        const frame = trusted(event);
        if (!frame || !validRequest(request)) return;
        if (active?.frame !== frame) end();
        active ??= start(frame);
        active.peer.send(request);
    }
    function disconnect(event: IpcMainEvent) {
        if (active && trusted(event) === active.frame) end();
    }
    contents.ipc.on(requestChannel, receive);
    contents.ipc.on(closeChannel, disconnect);
    contents.on("did-navigate", end);
    contents.on("render-process-gone", end);
    contents.once("destroyed", end);
    return async () => {
        if (!contents.isDestroyed()) {
            contents.ipc.off(requestChannel, receive);
            contents.ipc.off(closeChannel, disconnect);
            contents.off("did-navigate", end);
            contents.off("render-process-gone", end);
            contents.off("destroyed", end);
            if (active && !active.frame.detached && active.frame.url === documentURL) {
                try {
                    active.frame.send(responseChannel, null);
                } catch {
                    // The document may have been destroyed during teardown.
                }
            }
        }
        end();
        await Promise.all(pending);
    };
}
