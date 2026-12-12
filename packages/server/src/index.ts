import { randomUUID } from "node:crypto";
import {
    PROTOCOL_VERSION,
    errorResponse,
    messageIdSchema,
    methods,
    requestSchema,
    notificationEnvelopeSchema,
    type Reply,
    sessionIdSchema,
    type Transport,
} from "@uidex-kit/protocol";

/** Attach one dispatcher per connected peer. Each peer has its own session identity. */
export function attachDispatcher(transport: Transport): () => void {
    const sessionId = sessionIdSchema.parse(randomUUID());
    const unsubscribe = transport.onMessage((message) => {
        const request = requestSchema.safeParse(message);
        if (!request.success) {
            if (notificationEnvelopeSchema.safeParse(message).success) return;
            const id = messageIdSchema.safeParse(message);
            transport.send(errorResponse(id.data?.id ?? null, "invalidRequest", "Invalid UIDEX request"));
            return;
        }
        const { id, method, params } = request.data;
        if (method !== "initialize") {
            transport.send(errorResponse(id, "unknownMethod", "Unknown UIDEX method"));
            return;
        }
        const versions = methods.initialize.params.safeParse(params);
        if (!versions.success) {
            transport.send(errorResponse(id, "invalidParams", "Expected a nonempty list of supported versions"));
        } else if (!versions.data.versions.includes(PROTOCOL_VERSION)) {
            transport.send(errorResponse(id, "unsupportedVersion", "No common UIDEX protocol version"));
        } else {
            const result: Reply<"initialize"> = { version: PROTOCOL_VERSION, sessionId };
            transport.send({ jsonrpc: "2.0", id, result });
        }
    });
    const offClose = transport.onClose(unsubscribe);
    return () => {
        offClose();
        unsubscribe();
        transport.close();
    };
}
