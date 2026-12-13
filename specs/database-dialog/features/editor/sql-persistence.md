# Editor feature: SQL persistence

```
Module:     editor/sql-persistence
Status:     Optional
Depends on: sql-editor
If omitted: The editor starts empty (or with a fixed initialSql) on every open.
```

## Purpose

What the user typed is still there the next time they open the dialog, even after a reload. Each database has its own text.

## Component side

- **PERSIST-1** The editor starts with `initialSql` (default `""`).
- **PERSIST-2** Each change to the editor text (typing, table pick, Format) marks it **unsaved**.
- **PERSIST-3** Report `onSqlChange(databaseId, global, sql)`:
  - **500 ms after the last change** (debounce: each change restarts the timer);
  - on **unmount** (dialog closed, scope switched, chat switched), if unsaved;
  - on the window's **`pagehide`** event (tab closed or reloaded), if unsaved.
- **PERSIST-4** Report only when there's an unsaved change, then clear the flag, so a close right after a debounced save
  doesn't send it twice.
- **PERSIST-5** `global` says which database's text this is (see database-scope extra). Without that extra, pass `false`.

## Host side (reference behaviour)

- Store `{ global?: string, chats: { [databaseId]: string } }` (reference: `localStorage["llm-playground:console-sql:v1"]`).
- Saving `""` **removes** the entry rather than storing an empty string.
- Leave the stored object alone if the text didn't change.
- Drop entries for databases that no longer exist.
- On open, pass `initialSql = stored text for (databaseId, global) ?? ""`.

## Acceptance criteria

- **Given** the user types `SELECT 1`, **when** 500 ms pass with no typing, **then** `onSqlChange(id, false, "SELECT 1")` fires once.
- **Given** the user types and closes the dialog within 500 ms, **then** `onSqlChange` fires once, on close.
- **Given** the dialog is reopened, **then** the editor shows the saved text.
- **Given** the user switches scope chat → global, **then** the chat's text is saved and the editor shows the global text.
