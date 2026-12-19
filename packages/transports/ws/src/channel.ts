import type { Transport } from "@uidex-kit/protocol";
import { err, ok } from "neverthrow";

/** The browser WebSocket and ws both implement these EventTarget methods. */
export interface Socket {
    readonly readyState: number;
    send(data: string): void;
    close(): void;
    addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
    addEventListener(type: "close" | "error", listener: () => void): void;
}

export function channel(socket: Socket): Transport {
    const messages = new Set<(value: unknown) => void>();
    const closes = new Set<() => void>();
    let closed = false;
    function close() {
        if (closed) return;
        closed = true;
        socket.close();
        for (const listener of closes) listener();
        closes.clear();
        messages.clear();
    }
    socket.addEventListener("close", close);
    socket.addEventListener("error", close);
    socket.addEventListener("message", ({ data }) => {
        if (typeof data !== "string") {
            close();
            return;
        }
        let value: unknown;
        try {
            value = JSON.parse(data);
        } catch {
            close();
            return;
        }
        for (const listener of [...messages]) listener(value);
    });
    return {
        send(message) {
            if (closed || socket.readyState !== 1) return err({ kind: "disconnect", message: "Socket is closed" });
            let serialized: string;
            try {
                const json: unknown = JSON.stringify(message);
                if (typeof json !== "string") throw new Error();
                serialized = json;
            } catch {
                return err({ kind: "invalidRequest", message: "Message is not JSON" });
            }
            try {
                socket.send(serialized);
                return ok(undefined);
            } catch {
                close();
                return err({ kind: "disconnect", message: "Socket send failed" });
            }
        },
        close,
        onClose(listener) {
            if (closed) listener();
            else closes.add(listener);
            return () => closes.delete(listener);
        },
        onMessage(listener) {
            if (!closed) messages.add(listener);
            return () => messages.delete(listener);
        },
    };
}

export function isLoopback(host: string) {
    return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
}
