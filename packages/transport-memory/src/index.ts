import type { RpcError, Transport } from "@uidex-kit/protocol";
import { err, ok, type Result } from "neverthrow";

export function createMemoryTransport(): readonly [Transport, Transport] {
    let closed = false;
    const closeListeners = new Set<() => void>();
    type Listener = (message: unknown) => void;
    const a = new Set<Listener>();
    const b = new Set<Listener>();
    function endpoint(receive: Set<Listener>, deliver: Set<Listener>): Transport {
        return {
            send(message): Result<void, RpcError> {
                if (closed) return err({ kind: "disconnect", message: "Transport is closed" });
                let copy: unknown;
                try {
                    copy = structuredClone(message);
                } catch {
                    return err({ kind: "invalidRequest", message: "Message could not be cloned" });
                }
                queueMicrotask(() => {
                    if (!closed) for (const listener of deliver) listener(copy);
                });
                return ok(undefined);
            },
            onMessage(listener) {
                if (!closed) receive.add(listener);
                return () => receive.delete(listener);
            },
            onClose(listener) {
                if (closed) listener();
                else closeListeners.add(listener);
                return () => closeListeners.delete(listener);
            },
            close() {
                if (closed) return;
                closed = true;
                for (const listener of closeListeners) listener();
                closeListeners.clear();
                a.clear();
                b.clear();
            },
        };
    }
    return [endpoint(a, b), endpoint(b, a)];
}
