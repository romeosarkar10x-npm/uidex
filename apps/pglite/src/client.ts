import { createMemoryTransport } from "@uidex-kit/transport-memory";

// Forward UIDEX messages over the dedicated worker's private port.
export function portTransport(port: MessagePort) {
    const [transport, bridge] = createMemoryTransport();
    bridge.onMessage((message) => {
        port.postMessage(message);
    });
    port.onmessage = (event: MessageEvent<unknown>) => {
        bridge.send(event.data);
    };
    bridge.onClose(() => {
        port.close();
    });
    return transport;
}
