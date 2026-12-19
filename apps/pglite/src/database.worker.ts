import { PGlite } from "@electric-sql/pglite";
import { OpfsAhpFS } from "@electric-sql/pglite/opfs-ahp";
import { diagnostics } from "./diagnostics.js";
import { worker } from "@electric-sql/pglite/worker";

void worker({
    async init({ meta }) {
        const log = diagnostics(String(meta));
        // PGlite passes an explicit target on first open, then replenishes after queries.
        class LoggedFilesystem extends OpfsAhpFS {
            override async maintainPool(size?: number) {
                const before = this.state.pool.length;
                // An interrupted first open can leave AHP metadata without a PostgreSQL
                // cluster. PGlite then requests the smaller reopen pool even though
                // it still needs to copy the entire initdb output into PGDATA.
                const opening = size !== undefined;
                const hasVersion = this.state.root.children["PG_VERSION"]?.type === "file";
                const target = opening && !hasVersion ? this.initialPoolSize : (size ?? this.maintainedPoolSize);
                if (opening) log("Opening OPFS pool", { before, requested: size, target, hasVersion });
                try {
                    await super.maintainPool(target);
                } catch (error) {
                    log("Pool maintenance failed", { before, target, free: this.state.pool.length }, error);
                    throw error;
                }
                if (opening || before === 0) log("OPFS pool ready", { before, target, free: this.state.pool.length });
            }
        }
        const fs = new LoggedFilesystem("uidex-switchyard");
        let stage = "Opening PGlite";
        log(stage, {
            directory: fs.dataDir,
            initialPoolSize: fs.initialPoolSize,
            maintainedPoolSize: fs.maintainedPoolSize,
        });
        try {
            const db = await PGlite.create({ fs });
            stage = "Initializing departures";
            log(stage, { free: fs.state.pool.length });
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
            log("Leader ready", { free: fs.state.pool.length });
            self.postMessage({ switchyardLeader: true });
            return db;
        } catch (error) {
            log(stage + " failed", { free: (fs as Partial<OpfsAhpFS>).state?.pool.length ?? null }, error);
            self.postMessage({ switchyardError: error instanceof Error ? error.message : String(error) });
            throw error;
        }
    },
});
