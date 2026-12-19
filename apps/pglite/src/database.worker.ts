import { PGlite } from "@electric-sql/pglite";
import { worker } from "@electric-sql/pglite/worker";

void worker({
    async init() {
        try {
            const db = await PGlite.create("opfs-ahp://uidex-switchyard");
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
            self.postMessage({ switchyardLeader: true });
            return db;
        } catch (error) {
            self.postMessage({ switchyardError: String(error) });
            throw error;
        }
    },
});
