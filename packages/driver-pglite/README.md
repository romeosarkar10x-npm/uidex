# @uidex-kit/driver-pglite

Pass a host-owned PGlite or PGliteWorker instance to `pgliteDriver`. The host chooses storage, extensions, worker lifetime and authorized modes. Closing an explorer connection releases its result handles and leaves the database open.

## Vite example

Install `@electric-sql/pglite`, `libpg-query` and the UIDEX packages imported below. Use the same libpg-query version as postgres-common so the parser and its WebAssembly binary match.

```ts
import { PGlite } from "@electric-sql/pglite";
import { DatabaseClient } from "@uidex-kit/client";
import { pgliteDriver } from "@uidex-kit/driver-pglite";
import { attachDispatcher } from "@uidex-kit/server";
import { createMemoryTransport } from "@uidex-kit/transport-memory";

const db = await PGlite.create();
const driver = pgliteDriver(db);
const [transport, server] = createMemoryTransport();
const dispose = attachDispatcher(server, new Map([["Local", { readOnly: driver, readWrite: driver }]]));
const client = new DatabaseClient(transport);
```

Pass `client` to the explorer. When the host shuts down, call `client.dispose()`, await `dispose()`, then close the database if the host is finished with it. In a browser, serve `libpg-query/wasm/libpg-query.wasm` as `./libpg-query.wasm` relative to the page. See the [Vite configuration](../../apps/pglite/vite.config.ts) for development and production builds. Node loads it from disk. See [PGlite SQL Explorer](../../apps/pglite/src/client.ts) for a multi-tab example.

## Behavior

- Read-only mode checks for a top-level SELECT and runs inside a PostgreSQL read-only transaction. Omit both optional modes to offer only read-only access. Browser users control their local database, so these checks cannot secure data against the browser owner.
- Read/write also accepts INSERT, UPDATE, DELETE and MERGE. Set `allowSchemaChanges: true` to allow CREATE TABLE, ALTER TABLE, table and column renames, and DROP TABLE. The option does not enable arbitrary administration commands.
- In Read-only and Read/write, Run all validates the entire script first and executes it in one transaction. Script previews respect the protocol row and byte limits. `onCommit` runs after a successful read/write transaction, including SELECT.
- PGlite materializes statement results in memory. Pages are bounded by the protocol limits. Up to four handles can be open per connection. Unused handles expire after `queryIdleMs` (default 60 seconds).
- Running statements cannot be interrupted. Stop is hidden and closing a result does not terminate the worker. Database execution timing is unavailable.

## Full SQL

To offer Full SQL, add `fullSql: driver` to the access profile. The three modes can share the same driver. Use matching UIDEX packages that understand the new mode on both ends.

```ts
const profile = { readOnly: driver, readWrite: driver, fullSql: driver };
```

Full SQL allows statements such as `EXPLAIN ANALYZE`, `CREATE INDEX`, `CREATE POLICY`, `VACUUM` and `PREPARE` regardless of `allowSchemaChanges`. Database permissions still apply. Run all parses the script up front and sends each statement separately. An execution error stops the run and leaves earlier commits intact. Use explicit transactions when needed. After an error in an open transaction, run `ROLLBACK` or recover with a savepoint. The driver's `onCommit` callback only covers driver-managed read/write transactions.

Connections using one PGlite instance or shared worker use the same session. Prepared statements and session settings can outlive an explorer connection. Closing a Full SQL connection sends `ROLLBACK` and leaves the database open. Other tabs and host code can affect the same transaction. Use a dedicated instance when isolation is required.
