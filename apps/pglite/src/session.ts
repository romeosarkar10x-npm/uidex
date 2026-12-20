import { PGliteWorker } from "@electric-sql/pglite/worker";
import { databaseId } from "./databaseId.js";
import { diagnostics } from "./diagnostics.js";
import { demoClient } from "./client.js";

export async function connect() {
    const tab = window.isSecureContext ? "Tab " + crypto.randomUUID().slice(0, 4).toUpperCase() : "Insecure context";
    const log = diagnostics(tab);
    log("Checking storage", {
        secureContext: window.isSecureContext,
        storage: typeof navigator.storage !== "undefined",
        locks: "locks" in navigator,
        broadcastChannel: "BroadcastChannel" in window,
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
        !("locks" in navigator) ||
        !("BroadcastChannel" in window)
    )
        throw new Error("PGlite requires OPFS, Web Locks and BroadcastChannel on HTTPS or localhost.");
    await navigator.storage.getDirectory();
    log("OPFS accessible, starting worker");
    const worker = new Worker(new URL("./database.worker.ts", import.meta.url), { type: "module" });
    let initializedHere = false;
    const events = new EventTarget();
    worker.addEventListener("message", ({ data }: MessageEvent<{ leaderReady?: boolean } | null>) => {
        if (data?.leaderReady) {
            initializedHere = true;
            events.dispatchEvent(new Event("leadership"));
        }
    });
    const db = new PGliteWorker(worker, { id: databaseId, meta: tab });
    const isLeader = () => initializedHere || db.isLeader;
    let timer: number | undefined;
    try {
        await Promise.race([
            db.waitReady,
            new Promise<never>((_, reject) => {
                timer = window.setTimeout(() => {
                    reject(new Error("The database took too long to open."));
                }, 30000);
                worker.onerror = () => {
                    reject(new Error("Database worker failed to start."));
                };
                worker.addEventListener("message", ({ data }: MessageEvent<{ startupError?: string } | null>) => {
                    if (data?.startupError) reject(new Error(data.startupError));
                });
            }),
        ]);
    } catch (error) {
        worker.terminate();
        throw error;
    } finally {
        clearTimeout(timer);
    }
    log("Worker connected", { leader: isLeader() });
    db.onLeaderChange(() => {
        log("Worker leadership changed", { leader: isLeader() });
        events.dispatchEvent(new Event("leadership"));
    });
    return {
        client: demoClient(db),
        tab,
        isLeader,
        subscribe: (listener: () => void) => {
            events.addEventListener("leadership", listener);
            return () => {
                events.removeEventListener("leadership", listener);
            };
        },
    };
}
export type Session = Awaited<ReturnType<typeof connect>>;
