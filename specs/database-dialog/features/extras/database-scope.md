# Extra: Database scope (Off / Global / This chat)

```
Module:     extras/database-scope
Status:     Extra (only for hosts with several databases per user, or a database that can be switched off)
Depends on: dialog-shell
If omitted: No control in the header. The console is always enabled, `global` is always false, and `{which}` is a
            fixed phrase such as "the database".
```

## Purpose

In the reference product, each chat can use **no** database, **its own** database, or a **global** one that every chat
set to Global shares. The dialog shows that choice and lets the user change it.

## Control (SCOPE-1)

In the dialog header's actions slot:

- A small **segmented control** (single choice), accessible name `Database`, options in order:
  `Off` (`off`) · `Global` (`global`) · `This chat` (`chat`). Changing it calls `onChoiceChange(value)`. The host
  saves it and passes the new `choice` back.
- When the environment isn't supported (`support.ok === false`), the `Global` and `This chat` options are **disabled**,
  except the one that's currently selected (so a stale setting can still be seen and switched to Off).
- An info tip beside it, accessible name `About the database setting`:
  > Off sends requests without the database tools, and keeps what's in this chat's database and the global one.
  >
  > Global is shared with every chat set to Global. Each run of SQL stands alone: a transaction left open is rolled back.
  >
  > This chat uses its own database. Switching keeps what's in it for when it's back.

## Effects (SCOPE-2…5)

- **SCOPE-2** `enabled = choice !== "off"`. While disabled, the console follows CONSOLE-9 and the sidebar shows the off
  message (LIST-5).
- **SCOPE-3** `global = choice === "global"` selects the `{which}` phrase everywhere (tooltips, confirmations, busy text)
  and the export file name.
- **SCOPE-4** **Console identity** = `databaseId + (global ? ":global" : ":chat")`. A change of identity remounts the
  console: unsaved SQL is saved (PERSIST-3), results, filter and expanded rows reset, and `initialSql` for the new
  database is loaded. `off ↔ chat` keeps the identity: no remount, only enabled/disabled.
- **SCOPE-5** Switching never changes what's stored: turning Off or switching database keeps both databases' contents.

## Shared-database semantics (SCOPE-6)

The global database is shared, so the backend resets the session after each run and rolls back any transaction left
open (ADAPTER Q-7). The UI then shows the rolled-back note (RESULT-3).

## Acceptance criteria

- **Given** `choice = "off"`, **then** the editor is read-only, Run is disabled, the sidebar reads `The database is off. Turn it on to see its tables.`, footer `Off`, and Export and Reset still work.
- **Given** a switch from `chat` to `global`, **then** the console starts afresh and the tooltips say `the global database`.
- **Given** `support.ok === false` and `choice = "off"`, **then** `Global` and `This chat` are disabled.
- **Given** a global run `BEGIN; INSERT …;` (no COMMIT), **then** the rolled-back warning shows above the log.
