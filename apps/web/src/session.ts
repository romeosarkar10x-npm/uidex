import { DatabaseClient } from "@uidex-kit/client";
import { connectWebSocket } from "@uidex-kit/transport-ws/browser";
import { backendOrigin } from "./backend.js";
import type { Profile } from "../server/profiles.ts";

function backendEndpoint(path: string) {
    if (!backendOrigin) throw new Error("Choose a backend in Backend settings.");
    return new URL(path, backendOrigin);
}

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    const response = await fetch(backendEndpoint("/api/" + path), {
        redirect: "error",
        method,
        ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
    });
    if (!response.headers.get("content-type")?.includes("application/json"))
        throw new Error("The server did not return a UIDEX API response. Check the backend URL.");
    if (!response.ok) {
        const error = (await response.json()) as { error?: string };
        throw new Error(error.error || "The request failed.");
    }
    return (await response.json()) as T;
}

export function message(error: unknown) {
    return error instanceof Error ? error.message : "The request failed.";
}

export async function openSession(profile: Profile, password?: string) {
    const { createExplorer } = await import("@uidex-kit/react");
    const { token } = await api<{ token: string }>("session", "POST", { id: profile.id, password });
    const endpoint = backendEndpoint("/rpc");
    endpoint.protocol = endpoint.protocol === "https:" ? "wss:" : "ws:";
    const socket = await connectWebSocket(endpoint.href, token);
    if (socket.isErr()) throw new Error(socket.error.message);
    const client = new DatabaseClient(socket.value);
    const scope = backendOrigin === location.origin ? "" : String(backendOrigin) + ":";
    const explorer = createExplorer(client, "", { draftStorageKey: `uidex:web:sql:v1:${scope}${profile.id}` });
    const stop = explorer.start();
    function close() {
        stop();
        client.dispose();
    }
    try {
        await new Promise<void>((resolve, reject) => {
            const timeout = setTimeout(() => {
                unsubscribe();
                reject(new Error("Timed out opening the connection."));
            }, 30_000);
            const check = (state: ReturnType<typeof explorer.store.getState>) => {
                if (state.connection) {
                    clearTimeout(timeout);
                    unsubscribe();
                    resolve();
                } else if (state.problem || state.disconnected) {
                    clearTimeout(timeout);
                    unsubscribe();
                    reject(new Error(state.problem?.message ?? "Disconnected while opening the connection."));
                }
            };
            const unsubscribe = explorer.store.subscribe(check);
            check(explorer.store.getState());
        });
        return { profile, explorer, close };
    } catch (error) {
        close();
        throw error;
    }
}

export type Session = Awaited<ReturnType<typeof openSession>>;
