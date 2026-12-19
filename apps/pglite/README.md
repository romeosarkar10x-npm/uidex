# Switchyard

Run `pnpm install` and `pnpm pglite` from the repository root. Open [Switchyard](http://127.0.0.1:5198/) and click **Open another tab**. Dispatch a train in either tab. Both boards show the latest 100 departures. Close the leader to see the remaining tab take over.

**Open SQL** starts in read-only mode. Choose **Switchyard · Read/write** in Connection and run the starter INSERT or try the following statement.

```sql
INSERT INTO public.departures (destination)
VALUES ('South Bank') RETURNING *;
```

The [multi-tab worker](https://pglite.dev/docs/multi-tab-worker) shares one PostgreSQL session across tabs on this origin in this browser profile. [OPFS](https://pglite.dev/docs/filesystems) keeps committed data across visits until site storage is cleared or evicted. Use Chrome or Firefox on HTTPS or localhost. If OPFS cannot open, the demo offers a retry. There is no fallback database.

The worker uses PGlite’s `Memfs2OpfsFS` with up to four concurrent writes. The working database lives in memory and changes persist in the `uidex-switchyard-v2` OPFS directory. The earlier access handle pool kept a file handle open per database file, which could exceed Chrome’s renderer limit. Its separate `uidex-switchyard` directory is left untouched and is not imported.

The [host](src/client.ts) connects the [PGlite driver](../../packages/driver-pglite/README.md) through the standard UIDEX dispatcher. The driver supports catalog browsing, syntax checks, individual statements and atomic scripts. Switchyard opts into table changes in read/write mode. It buffers results before paging. Closing a query discards the result and cannot interrupt a running statement on the shared worker. Run only trusted SQL. Read/write changes persist, including changes to the table the board uses. The worker creates and seeds the table on startup if it is missing.

Run `pnpm test:pglite` for Chromium integration tests. The Pages build includes the demo at `./pglite/`.
