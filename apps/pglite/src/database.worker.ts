import { PGlite } from "@electric-sql/pglite";
import { Memfs2OpfsFS } from "@electric-sql/pglite/memfs2opfs";
import { databaseId } from "./databaseId.js";
import { diagnostics } from "./diagnostics.js";
import { worker } from "@electric-sql/pglite/worker";

void worker({
    async init({ meta }) {
        const log = diagnostics(String(meta));
        // Flush changes to OPFS with bounded concurrency. AHP keeps a handle
        // for every PostgreSQL file, which can exhaust Chrome's renderer limit.
        const maxConcurrentWrites = 4;
        const fs = new Memfs2OpfsFS(databaseId, { maxConcurrentWrites });
        let stage = "Opening PGlite";
        log(stage, { directory: fs.dataDir, backend: "memfs2opfs", maxConcurrentWrites });
        try {
            const db = await PGlite.create({ fs });
            stage = "Initializing departures";
            log(stage);
            await db.exec(`
                DO $$ BEGIN
                    IF to_regclass('public.departures') IS NULL THEN
                        CREATE TABLE public.departures (
                            id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                            destination text NOT NULL,
                            dispatched_by text NOT NULL DEFAULT 'SQL',
                            departed_at timestamptz NOT NULL DEFAULT now()
                        );
                        INSERT INTO public.departures (destination, dispatched_by, departed_at)
                        SELECT (ARRAY['North Pier','East Market','South Bank'])[1 + i % 3],
                               'Control', now() - (13-i) * interval '5 minutes'
                        FROM generate_series(1,12) AS i;
                    END IF;
                END $$;
            `);
            // Only the elected leader runs init. Report after OPFS is ready, even if
            // the early election event preceded the worker client's subscription.
            log("Leader ready");
            self.postMessage({ switchyardLeader: true });
            return db;
        } catch (error) {
            log(stage + " failed", { directory: databaseId }, error);
            self.postMessage({ switchyardError: error instanceof Error ? error.message : String(error) });
            throw error;
        }
    },
});
