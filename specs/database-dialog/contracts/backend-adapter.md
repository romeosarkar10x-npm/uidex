# Backend adapter

The UI never talks to a database directly. It calls the functions below, which the host app supplies. Every function:

- returns a promise of an `Outcome<T>` (see `data-model.md`) and **never rejects**;
- gets an identifier for the database (`databaseId`). In the reference build this is the chat id; with the
  **database scope** extra the host picks the global or the per-chat database from it.

| Function | Required by | Signature |
| --- | --- | --- |
| `query` | core | `(databaseId, sql, signal: AbortSignal) => Promise<Outcome<QueryOutcome>>` |
| `tables` | table list (and autocomplete) | `(databaseId, signal) => Promise<Outcome<TableStructure[]>>` |
| `builtInTables` | autocomplete (optional input) | `(databaseId, signal) => Promise<Outcome<BuiltInTable[]>>` |
| `export` | export | `(databaseId, signal) => Promise<Outcome<string>>` (the SQL script) |
| `reset` | reset | `(databaseId) => Promise<Outcome<null>>` |
| `takeOver` | take-over extra | `(databaseId, onStatus, signal) => Promise<Outcome<null>>` |

> **Clear all rows** has no function of its own. It sends a fixed SQL script through `query` (see `clear-rows.md`).

## `query` guarantees (ADAPTER-Q)

1. **Q-1** Runs the text as one script. Several statements separated by `;` run in order **as one implicit transaction**.
   If any statement fails, the result is `{ ok: false, error }` and none of the script's changes are kept (unless the
   script commits explicitly).
2. **Q-2** Returns one `StatementResult` per executed statement, in order. It leaves out "statements" that are only
   comments or empty (`;;`).
3. **Q-3** Caps rows per statement at `maxRows` (reference: **500**, configurable 10–10 000), sets `truncated: true`,
   and reports the real total in `rowCount`.
4. **Q-4** `error.position`, when present, is a **1-based** offset into the exact text that was sent.
5. **Q-5** Aborting `signal` stops the query as soon as possible and resolves `{ kind: "aborted" }`. Changes the
   database had already committed stay. (The reference build stops its worker; that's the only way to stop PGlite mid-query.)
6. **Q-6** It MAY time out and resolve `failed` with a message that says so.
7. **Q-7** *(Shared databases only.)* If the script leaves a transaction open, the adapter rolls it back and sets
   `rolledBack: true` on an otherwise successful outcome. Each run starts from a clean session.

## `tables` guarantees

- Includes tables, partitioned tables, views, materialized views and foreign tables in user schemas.
- `rows` is an exact or estimated count for tables and materialized views. It is left out for others.
- Sorted by schema, then name.
- The reference build calls `tables` with a signal that never aborts. Closing the dialog doesn't cancel a listing in
  flight, and the UI ignores the answer if the component has gone (see CONSOLE-6).

## `export` guarantees

- Resolves the whole database (schemas, tables, views, sequences, rows) as one SQL script that standard tooling (psql)
  can load. The reference build uses `pg_dump`.

## `reset` guarantees

- Deletes everything, so the database starts empty. After `done`, a later `tables` call returns `[]`.

## `takeOver` (extra)

See `features/extras/take-over.md`.

## Mocking for development

To build the UI without a real database, a mock adapter that returns fixed outcomes is enough. The reference build's
Storybook stories (`src/views/playground/database-dialog.stories.tsx`) and mocks (`src/mocks/database.ts`) are good
fixture sources: customers/orders/events tables, mixed value types, errors with detail and hint.
