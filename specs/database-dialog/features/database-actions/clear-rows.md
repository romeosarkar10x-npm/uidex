# Database action: Clear all rows

```
Module:     database-actions/clear-rows
Status:     Optional
Depends on: console-layout, adapter.query
If omitted: No Clear button or its confirmation.
```

## Control (CLEAR-1)

A low-emphasis button in the console top bar, after Export.

| State | Icon | Label |
| --- | --- | --- |
| idle | eraser | `Clear all rows…` (the ellipsis means a confirmation follows) |
| clearing | spinner | `Clearing…` |

Disabled when: the console is disabled, a clear is running, or the table listing is `busy`.
Tooltip: `Deletes every row of every table in {which}, keeping the tables`.

## Confirmation (CLEAR-2)

Clicking opens a small modal **over** the database dialog:

- Title: `Clear all rows in this chat's database?` / `Clear all rows in the global database?`
- Body: `Every row of every table in {which} is deleted[, for every chat that uses it]. The tables, their columns and the views stay, and ids start again from 1. Materialized views keep their rows till they're refreshed. This can't be undone.`
  The bracketed part appears only for the global database.
- Footer: **Cancel** (low emphasis, **focused when it opens**) and **Delete every row** (danger, eraser icon).
- Escape, Cancel or the backdrop close only the confirmation.

## Behaviour (CLEAR-3)

On **Delete every row**:

1. Close the confirmation; clear any previous clear problem; set clearing.
2. Send this script through `query` (one statement):

   ```sql
   DO $$
   DECLARE tables text;
   BEGIN
       SELECT string_agg(format('%I.%I', n.nspname, c.relname), ', ') INTO tables
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind IN ('r', 'p')
           AND n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg\_%';
       IF tables IS NOT NULL THEN
           EXECUTE 'TRUNCATE ' || tables || ' RESTART IDENTITY';
       END IF;
   END $$;
   ```

   It truncates every user table (plain and partitioned) in **one** `TRUNCATE`, so foreign keys between them don't
   block it. `RESTART IDENTITY` resets sequences. With no tables, it does nothing. Adapt it for non-Postgres backends.
3. When it finishes (console still there): clearing off. Not `done` → problem text (OUTCOME-1); `done` but `ok: false`
   → the SQL error's `message`. Either way → **reload the table list** (row counts change).
4. It doesn't touch the editor, the result area or the run timer.

> The reference doesn't block Clear while a user query is running. An implementation SHOULD disable Clear during a run
> if its backend can't handle two requests at once.

## Acceptance criteria

- **Given** a click on `Clear all rows…`, **then** a confirmation opens with Cancel focused; Enter cancels.
- **Given** a confirm, **then** the button reads `Clearing…`, and the sidebar's row counts then show 0.
- **Given** the console is off, **then** the button is disabled.
