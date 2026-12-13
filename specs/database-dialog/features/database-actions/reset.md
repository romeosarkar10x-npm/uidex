# Database action: Reset

```
Module:     database-actions/reset
Status:     Optional
Depends on: console-layout, adapter.reset
If omitted: No Reset button or its confirmation.
```

## Control (RESET-1)

A low-emphasis button, the last in the console top bar: trash icon, label `Reset…`, tooltip
`Deletes every table and row in {which}`.

**Always enabled**: also while the database is off (its stored data can still be deleted) and while the listing is
`busy` (the host decides whether it can reset).

## Confirmation (RESET-2)

A small modal over the database dialog:

- Title: `Reset this chat's database?` / `Reset the global database?`
- Body:
  - chat: `Every table and row in this chat's database is deleted, and it starts empty again. This can't be undone.`
  - global: `Every table and row in the global database is deleted, for every chat that uses it, and it starts empty again. This can't be undone.`
- Footer: **Cancel** (low emphasis, focused when it opens) and **Delete everything** (danger, trash icon).

## Behaviour (RESET-3)

On **Delete everything**:

1. Close the confirmation; clear any previous reset problem.
2. Call `reset(databaseId)`. (The reference shows no progress indicator; an implementation MAY show a spinner on the button.)
3. Console gone → stop. Not `done` → reset problem line (OUTCOME-1).
4. `done` → **clear the result area** (`result = null`); if enabled, **reload the table list** (now empty). The editor
   text stays; the run timer stays until the next run.

## Acceptance criteria

- **Given** a confirm on a database with tables, **then** the result area clears and the sidebar shows `No tables yet…` with footer `0 tables`.
- **Given** the database is off, **then** Reset still works and the sidebar keeps showing the off message.
