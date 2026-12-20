import { DatabaseClient } from "@uidex-kit/client";
import { portTransport } from "./client.js";
// import { PGliteWorker } from "@electric-sql/pglite/worker";
// import { databaseId } from "./databaseId.js";
import { diagnostics } from "./diagnostics.js";

export async function connect() {
    const tab = window.isSecureContext ? "Tab " + crypto.randomUUID().slice(0, 4).toUpperCase() : "Insecure context";
    const log = diagnostics(tab);
    log("Checking storage", {
        secureContext: window.isSecureContext,
        storage: typeof navigator.storage !== "undefined",
        locks: "locks" in navigator,
    });
    try {
        return await openSession(tab, log);
    } catch (error) {
        log("Startup failed", {}, error);
        throw error;
    }
}

async function openSession(tab: string, log: ReturnType<typeof diagnostics>) {
    if (
        typeof navigator.storage === "undefined" ||
        typeof navigator.storage.getDirectory !== "function" ||
        !("locks" in navigator)
    )
        throw new Error("OPFS requires HTTPS or localhost and a browser with Web Locks support.");
    await navigator.storage.getDirectory();
    log("OPFS accessible, starting worker");
    const worker = new Worker(new URL("./database.worker.ts", import.meta.url), { type: "module" });
    // Multi-tab startup paused. No leader election or broadcast channel.
    // const db = new PGliteWorker(worker, { id: databaseId, meta: tab });
    // await db.waitReady;
    const { port1, port2 } = new MessageChannel();
    let timer: number | undefined;
    try {
        await new Promise<void>((resolve, reject) => {
            timer = window.setTimeout(() => {
                reject(new Error("The database took too long to open."));
            }, 30000);
            worker.onerror = () => {
                reject(new Error("Database worker failed to start."));
            };
            worker.onmessage = ({ data }: MessageEvent<{ ready: true } | { error: string }>) => {
                if ("error" in data) reject(new Error(data.error));
                else resolve();
            };
            worker.postMessage(tab, [port2]);
        });
    } catch (error) {
        worker.terminate();
        port1.close();
        throw error;
    } finally {
        clearTimeout(timer);
    }
    log("Single-tab worker connected");
    const transport = portTransport(port1);
    worker.onerror = () => {
        transport.close();
        worker.terminate();
    };
    return { tab, client: new DatabaseClient(transport) };
}
export type Session = Awaited<ReturnType<typeof connect>>;
