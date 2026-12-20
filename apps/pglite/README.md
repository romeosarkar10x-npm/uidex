# PGlite SQL Explorer

Run `pnpm install` and `pnpm pglite` from the repository root. Open [PGlite SQL Explorer](http://127.0.0.1:5198/) and run the starter query to join eight books with four authors. PostgreSQL runs in your browser. No database server is required.

The explorer starts in **PGlite · Read-only**. Choose **PGlite · Read/write** to edit data or create tables. Changes persist across visits. The elected worker creates the `sample` schema only when it is missing. It leaves existing schemas and edited rows alone. Dropping the entire `sample` schema recreates the examples the next time a leader starts.

Choose **PGlite · Full SQL** for query plans, indexes, views, policies, maintenance commands or explicit transactions. **Run all** stops at the first execution error. Earlier statements may already have committed. Use `BEGIN` and `COMMIT` to group changes and `ROLLBACK` to abandon them. Run `VACUUM` outside a transaction.

**New tab** opens another explorer connected to the same database in this browser profile and origin. The [multi-tab worker](https://pglite.dev/docs/multi-tab-worker) elects a new leader when the current one closes. Rerun queries to see changes from other tabs. Use one browser tab for transaction exercises because [another tab can commit or roll back your work](../../todos/pglite-shared-transactions.md).

Use Chrome or Firefox on HTTPS or localhost. The worker uses [OPFS](https://pglite.dev/docs/filesystems) with an initial pool of 1,000 handles and a maintained pool of 100. Site storage can be cleared or evicted. If startup fails, the worker attempts cleanup and the explorer offers Retry. Check the browser console for `[PGlite]` diagnostics.

The [host](src/client.ts) connects the [PGlite driver](../../packages/driver-pglite/README.md) to the shared UIDEX explorer through the memory transport and dispatcher. The driver buffers results before paging. Closing a query discards the result and cannot interrupt a running statement. Run only trusted SQL.

Run `pnpm test:pglite` for Chromium integration tests. The Pages build includes the explorer at `./pglite/`.
