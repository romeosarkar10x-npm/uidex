import { PGlite } from "@electric-sql/pglite";
import { OpfsAhpFS } from "@electric-sql/pglite/opfs-ahp";
import { databaseId } from "./databaseId.js";
import { diagnostics } from "./diagnostics.js";
import { pgliteDriver } from "@uidex-kit/driver-pglite";
import { attachDispatcher } from "@uidex-kit/server";
import { portTransport } from "./client.js";
// import { worker } from "@electric-sql/pglite/worker";

// Multi-tab startup paused while diagnosing direct OPFS.
// void worker({ init: ({ meta }) => openDatabase(String(meta)) });
async function openDatabase(tab: string) {
    const log = diagnostics(tab);
    // PGlite passes an explicit target on first open, then replenishes after queries.
    class LoggedFilesystem extends OpfsAhpFS {
        override async maintainPool(size?: number) {
            const before = this.state.pool.length;
            const opening = size !== undefined;
            const target = size ?? this.maintainedPoolSize;
            if (opening) log("Opening OPFS pool", { before, target });
            try {
                await super.maintainPool(size);
            } catch (error) {
                log("Pool maintenance failed", { before, target, free: this.state.pool.length }, error);
                throw error;
            }
            if (opening || before === 0) log("OPFS pool ready", { before, target, free: this.state.pool.length });
        }
    }
    // Bootstrap needs enough handles for PostgreSQL's system files before the first replenishment.
    const fs = new LoggedFilesystem(databaseId, { initialPoolSize: 1000 });
    const stage = "Opening PGlite";
    log(stage, {
        directory: fs.dataDir,
        backend: "opfs-ahp",
        initialPoolSize: fs.initialPoolSize,
        maintainedPoolSize: fs.maintainedPoolSize,
    });
    try {
        const db = await PGlite.create({
            fs,
            startParams: [...PGlite.defaultStartParams, "-c", "max_files_per_process=100"],
        });
        log("Database ready", { free: fs.state.pool.length });
        return db;
    } catch (error) {
        log(stage + " failed", { free: (fs as Partial<OpfsAhpFS>).state?.pool.length ?? null }, error);
        // Release handles before leaving the Web Lock callback. Partial initialization can make closeFs fail.
        try {
            await fs.closeFs();
            log("OPFS cleanup complete");
        } catch (cleanupError) {
            log("OPFS cleanup failed", {}, cleanupError);
        }
        throw error;
    }
}

self.addEventListener(
    "message",
    (event: MessageEvent<string>) => {
        const port = event.ports[0];
        if (!port) return;
        // Fail immediately in a second tab. Never queue for leadership or take over.
        void navigator.locks
            .request(databaseId, { ifAvailable: true }, async (lock) => {
                if (!lock) throw new Error("Switchyard is already open in another tab. Close it and retry.");
                const db = await openDatabase(event.data);
                const driver = pgliteDriver(db, { allowSchemaChanges: true });
                attachDispatcher(
                    portTransport(port),
                    new Map([["Switchyard", { readOnly: driver, readWrite: driver }]]),
                );
                self.postMessage({ ready: true });
                // The browser releases the lock when this dedicated worker terminates.
                await new Promise<void>(() => {});
            })
            .catch((error: unknown) => {
                self.postMessage({ error: error instanceof Error ? error.message : String(error) });
            });
    },
    { once: true },
);
