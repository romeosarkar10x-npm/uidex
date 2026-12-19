import { DatabaseClient } from "@uidex-kit/client";
import { pgliteDriver } from "@uidex-kit/driver-pglite";
import { attachDispatcher } from "@uidex-kit/server";
import { createMemoryTransport } from "@uidex-kit/transport-memory";
import type { PGliteWorker } from "@electric-sql/pglite/worker";

export function demoClient(db: PGliteWorker, changed: () => void) {
    const [transport, server] = createMemoryTransport();
    const driver = pgliteDriver(db, { allowSchemaChanges: true, onCommit: changed });
    attachDispatcher(server, new Map([["Switchyard", { readOnly: driver, readWrite: driver }]]));
    return new DatabaseClient(transport);
}
