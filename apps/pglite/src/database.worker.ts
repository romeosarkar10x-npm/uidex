import { PGlite } from "@electric-sql/pglite";
import { OpfsAhpFS } from "@electric-sql/pglite/opfs-ahp";
import { databaseId } from "./databaseId.js";
import { diagnostics } from "./diagnostics.js";
import { worker } from "@electric-sql/pglite/worker";

void worker({
    async init({ meta }) {
        const log = diagnostics(String(meta));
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
            // Only the elected leader runs init. Report after OPFS is ready, even if
            // the early election event preceded the worker client's subscription.
            log("Leader ready", { free: fs.state.pool.length });
            self.postMessage({ switchyardLeader: true });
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
            self.postMessage({ switchyardError: error instanceof Error ? error.message : String(error) });
            throw error;
        }
    },
});
