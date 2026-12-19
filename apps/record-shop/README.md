# Side B Records

Run `pnpm install` and `pnpm record-shop` from the repository root. Open [the shop](http://127.0.0.1:5196). Run `pnpm test:record-shop` for the browser tests.

Search by artist, album, genre or label. **Low stock** shows titles with one or two copies. Sort, copy or export the filtered rows using the embedded UIDEX grid.

**Open SQL** opens a read-only SQLite session over all 24 records, independent of the current filters. Run the starter query or try this one.

```sql
SELECT genre, sum(stock) AS copies
FROM records
GROUP BY genre
ORDER BY copies DESC;
```

The [host](src/main.tsx) imports `ResultGrid` and `DatabaseDialog` from the public React package. [Shop styles](src/style.css) override the palette for both light and dark themes. Change the theme in the dialog settings to see both components update.

The [demo client](src/client.ts) handles the small subset of UIDEX requests used here via an in-memory transport. Each statement runs in a fresh [SQLite worker](src/query.worker.ts) seeded from [the inventory](src/inventory.ts). A fetch times out after ten seconds. Closing the dialog discards SQL drafts. No server credentials or external database are needed.
