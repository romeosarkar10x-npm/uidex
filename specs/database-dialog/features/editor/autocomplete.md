# Editor feature: Autocomplete

```
Module:     editor/autocomplete
Status:     Optional
Depends on: sql-editor; table names from the table list's `tables` load (or its own call to adapter.tables);
            optionally adapter.builtInTables
If omitted: No suggestion popup. The SR description drops the suggestions sentence (EDITOR-7).
```

## Behaviour

- **AC-1** Suggestions pop up while typing: SQL **keywords** (PostgreSQL dialect, inserted in UPPER CASE), plus
  **schemas**, **tables/views** and **columns** from the database.
- **AC-2** Context-aware: after `schema.` suggest that schema's tables; after `table.` (or `alias.` where the engine can
  resolve it) suggest its columns. Tables in `public` are suggested **without** a schema prefix.
- **AC-3** Each suggestion shows: the name **as stored** (e.g. `Order Events`), and on the right a muted **detail**:
  `schema` for schemas, the kind (`table`, `view`, `materialized view`…) for tables, the column's type for columns.
- **AC-4** Accepting inserts the name **quoted when needed** (same `quote()` as LIST-9): picking `Order Events` inserts
  `"Order Events"`.
- **AC-5** **Built-in catalog** (only if `onBuiltInTables` is given): `pg_catalog` and `information_schema` objects are
  added **ranked below** the database's own names. `pg_catalog` objects are **also** offered unqualified (Postgres finds
  them without a prefix), with detail `pg_catalog {kind}`, **unless** a `public` table has the same name.
- **AC-6** Built-in tables load once when the console is enabled. If that fails, carry on without them; no error shows.
- **AC-7** Suggestions follow table reloads: after a run creates a table, it's suggested.
- **AC-8** Names that contain `.` MUST still work as single names (escape them in whatever structure the engine uses).

## Popup keyboard

| Keys | Action |
| --- | --- |
| ↑ / ↓ | Move through suggestions. |
| Tab | Accept the highlighted one. |
| Enter | Insert a newline. |
| Escape | Close the popup (and nothing else; see EDITOR-12). |

## Presentation (behavioural)

Monospace list, a minimum width (reference 16rem) so names aren't cut short, a max height that scrolls (reference
15rem), the matched part of each name emphasised, the detail on the right, no type icons.

> **Reference implementation:** CodeMirror `sql({ dialect: PostgreSQL, schema, defaultSchema: "public",
> upperCaseKeywords: true })` + `autocompletion({ icons: false })`; the namespace is built by `sqlNamespace()` in
> `src/lib/playground/database/sql-completion.ts`; built-ins get `boost: -1`.

## Acceptance criteria

- **Given** a table `customers(id integer, name text)`, **when** the user types `SELECT customers.na`, **then** `name` is suggested with detail `text`.
- **Given** a table `sales."Order Events"`, **when** the user types `sales.Or` and presses Tab, **then** the text reads `sales."Order Events"`.
- **Given** the user types `cust`, **then** `customers` is suggested (detail `table`) without a `public.` prefix, above any built-in match.
- **Given** a user table `public.pg_class`, **then** the unqualified `pg_catalog.pg_class` isn't offered.
