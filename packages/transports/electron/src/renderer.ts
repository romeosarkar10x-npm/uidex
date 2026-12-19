import type { Transport } from "@uidex-kit/protocol";
import { err, ok } from "neverthrow";
import type { ExplorerBridge } from "./bridge.js";
export type { ExplorerBridge } from "./bridge.js";

export function connectElectron(bridge: ExplorerBridge): Transport {
    let closed = false;
    const closes = new Set<() => void>();
    const listeners = new Set<(message: unknown) => void>();
    const unsubscribe = bridge.subscribe((message) => {
        if (message === null) close();
        else for (const listener of listeners) listener(message);
    });
    function close() {
        if (closed) return;
        closed = true;
        unsubscribe();
        for (const listener of closes) listener();
        listeners.clear();
        closes.clear();
        bridge.close();
    }
    return {
        send(message) {
            if (closed) return err({ kind: "disconnect", message: "Desktop session closed" });
            try {
                return bridge.send(message)
                    ? ok(undefined)
                    : err({ kind: "invalidRequest", message: "Invalid desktop request" });
            } catch {
                close();
                return err({ kind: "disconnect", message: "Desktop session closed" });
            }
        },
        onMessage(listener) {
            if (!closed) listeners.add(listener);
            return () => listeners.delete(listener);
        },
        onClose(listener) {
            if (closed) listener();
            else closes.add(listener);
            return () => closes.delete(listener);
        },
        close,
    };
}
