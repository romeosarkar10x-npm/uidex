import type { Result } from "neverthrow";
import type { RpcError } from "./rpc.js";

/** A connected, bidirectional channel. Close events apply to both peers. */
export interface Transport {
    send(message: unknown): Result<void, RpcError>;
    onMessage(listener: (message: unknown) => void): () => void;
    onClose(listener: () => void): () => void;
    close(): void;
}
