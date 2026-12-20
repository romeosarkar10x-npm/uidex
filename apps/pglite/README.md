# Switchyard

Run `pnpm install` and `pnpm pglite` from the repository root. Open [Switchyard](http://127.0.0.1:5198/) and click **Open another tab**. Dispatch a train in either tab. Both boards show the latest 100 departures. Close the leader to see the remaining tab take over.

**Open SQL** starts in read-only mode. Choose **Switchyard · Read/write** in Connection and run the starter INSERT or try the following statement.

```sql
INSERT INTO public.departures (destination)
VALUES ('South Bank') RETURNING *;
```

The elected worker creates `public.departures` and seeds 12 sample departures only when the table is missing. An existing table stays untouched, even if it is empty.

The [multi-tab worker](https://pglite.dev/docs/multi-tab-worker) shares one PostgreSQL session across tabs on this origin in this browser profile. When the leader closes, a follower takes over automatically. [OPFS](https://pglite.dev/docs/filesystems) keeps committed data across visits until site storage is cleared or evicted. Use Chrome or Firefox on HTTPS or localhost. If OPFS cannot open, the demo offers a retry. There is no fallback database.

The worker uses PGlite’s direct `OpfsAhpFS` backend with an initial pool of 1,000 handles and a maintained pool of 100 in `uidex-switchyard-empty-ahp`. Previous directories are untouched. If PGlite initialization fails, the worker attempts to close the filesystem before releasing the Web Lock. Check the browser console for `[Switchyard]` pool and cleanup diagnostics.

The [host](src/client.ts) connects the [PGlite driver](../../packages/driver-pglite/README.md) through the standard UIDEX dispatcher. The driver supports catalog browsing, syntax checks, individual statements and atomic scripts. Switchyard opts into table changes in read/write mode. It buffers results before paging. Closing a query discards the result and cannot interrupt a running statement on the shared worker. Run only trusted SQL. Read/write changes persist.

Run `pnpm test:pglite` for Chromium integration tests. The Pages build includes the demo at `./pglite/`.
