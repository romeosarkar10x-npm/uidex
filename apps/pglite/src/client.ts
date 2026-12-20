import { DatabaseClient } from "@uidex-kit/client";
import { pgliteDriver } from "@uidex-kit/driver-pglite";
import { attachDispatcher } from "@uidex-kit/server";
import { createMemoryTransport } from "@uidex-kit/transport-memory";
import type { PGliteWorker } from "@electric-sql/pglite/worker";

export function demoClient(db: PGliteWorker) {
    const [transport, server] = createMemoryTransport();
    const driver = pgliteDriver(db, { allowSchemaChanges: true });
    attachDispatcher(server, new Map([["PGlite", { readOnly: driver, readWrite: driver, fullSql: driver }]]));
    return new DatabaseClient(transport);
}
