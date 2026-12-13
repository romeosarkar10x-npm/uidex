import { methods, requestSchema, type Method } from "@uidex-kit/protocol";

export const requestChannel = "uidex:request";
export const responseChannel = "uidex:response";
export const closeChannel = "uidex:close";

export interface ExplorerBridge {
    send(request: unknown): boolean;
    subscribe(listener: (response: unknown) => void): () => void;
    close(): void;
}

export function validRequest(value: unknown): boolean {
    const request = requestSchema.safeParse(value);
    if (!request.success || !Object.hasOwn(methods, request.data.method)) return false;
    return methods[request.data.method as Method].params.safeParse(request.data.params).success;
}
