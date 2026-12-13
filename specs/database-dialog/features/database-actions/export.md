# Database action: Export `.sql`

```
Module:     database-actions/export
Status:     Optional
Depends on: console-layout, adapter.export
If omitted: No Export button.
```

## Control (EXPORT-1)

A low-emphasis button in the console top bar (the first of the action buttons).

| State | Icon | Label | Enabled |
| --- | --- | --- | --- |
| idle | download | `Export .sql` | unless the table listing is `busy` |
| exporting | spinner | `Exporting…` | no |

Tooltip: `Downloads a .sql file of every table, view and row in {which}, made by pg_dump, which psql or any PostgreSQL can load`
(drop "made by pg_dump" if the backend uses something else).

It stays **enabled while the database is off** (scope extra): the stored data still exists and can be exported.

## Behaviour

- **EXPORT-2** Click → clear any previous export problem, set exporting, call `export(databaseId)`.
- **EXPORT-3** `done` → the browser downloads the script as a file:
  - name `playground-db-{YYYY-MM-DD}.sql`, or `playground-db-global-{YYYY-MM-DD}.sql` for the global database
    (local date, zero-padded; rename the prefix for the host product);
  - MIME type `application/sql`.
- **EXPORT-4** Not `done` → show the problem text (OUTCOME-1) as an export problem line in the SQL panel (CONSOLE-5).
- **EXPORT-5** It can't be cancelled; closing the dialog doesn't stop it. If the console is gone when it finishes, do
  nothing (no download).

## Acceptance criteria

- **Given** a click on Export, **then** the button reads `Exporting…` with a spinner and is disabled until the export finishes.
- **Given** the export finishes on 2026-12-07, **then** a file `playground-db-2026-12-07.sql` downloads.
- **Given** the export fails with `pg_dump failed with exit code 1. Out of memory.`, **then** that text shows above the editor, and the button is enabled again.
