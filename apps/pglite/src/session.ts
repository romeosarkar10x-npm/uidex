import { PGliteWorker } from "@electric-sql/pglite/worker";
import { demoClient } from "./client.js";

export async function connect() {
    if (
        typeof navigator.storage === "undefined" ||
        typeof navigator.storage.getDirectory !== "function" ||
        !("locks" in navigator) ||
        !("BroadcastChannel" in window)
    )
        throw new Error("This browser does not provide the required storage or worker APIs.");
    await navigator.storage.getDirectory();
    const worker = new Worker(new URL("./database.worker.ts", import.meta.url), { type: "module" });
    const db = new PGliteWorker(worker, { id: "uidex-switchyard" });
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
                worker.addEventListener("message", ({ data }: MessageEvent<{ switchyardError?: string } | null>) => {
                    if (data?.switchyardError) reject(new Error(data.switchyardError));
                });
            }),
        ]);
    } catch (error) {
        worker.terminate();
        throw error;
    } finally {
        clearTimeout(timer);
    }
    const channel = new BroadcastChannel("uidex-switchyard-changes");
    const tab = "Tab " + crypto.randomUUID().slice(0, 4).toUpperCase();
    const changed = () => {
        channel.postMessage("refresh");
        channel.dispatchEvent(new Event("message"));
    };
    const client = demoClient(db, changed);
    return {
        db,
        tab,
        channel,
        client,
        async dispatch(destination: string) {
            await db.query("INSERT INTO public.departures(destination, dispatched_by) VALUES ($1, $2)", [
                destination,
                tab,
            ]);
            changed();
        },
    };
}
export type Session = Awaited<ReturnType<typeof connect>>;
