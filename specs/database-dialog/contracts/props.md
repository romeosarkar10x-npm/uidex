# Public inputs ("props")

The entry component is **DatabaseDialog**. Its inputs, grouped by the module that needs them. A module you leave out
drops its inputs too.

## Core

| Input | Type | Notes |
| --- | --- | --- |
| `open` | boolean | Whether the modal shows. |
| `onClose` | `() => void` | Called on Escape, the close button, or a click on the backdrop. |
| `databaseId` | string | Passed to every adapter call. (Reference name: `chatId`.) |
| `onQuery` | adapter `query` | See `backend-adapter.md`. |
| `support` | `{ ok: true } \| { ok: false; reason: string }` | Availability gate. See `core/01-dialog-shell.md`. Pass `{ ok: true }` if the host can always reach a database. |

## Optional modules

| Input | Module | Type | Notes |
| --- | --- | --- | --- |
| `onTables` | table list | adapter `tables` | Also feeds autocomplete. |
| `initialSidebar` | sidebar layout | `{ open, width }?` | Default `{ open: true, width: 288 }`. |
| `onSidebarChange` | sidebar layout | `(s) => void` | Called after show/hide and after a resize ends. Never on each step of a drag. |
| `onBuiltInTables` | autocomplete | adapter `builtInTables`? | Without it, only the database's own names are suggested. |
| `initialSql` | sql persistence | string? | What the editor starts with. Default `""`. |
| `onSqlChange` | sql persistence | `(databaseId, global, sql) => void` | Debounced. See module. |
| `onExport` | export | adapter `export` | |
| `onReset` | reset | adapter `reset` | |
| `choice` | database scope (extra) | `"off" \| "global" \| "chat"` | Without the extra: always on, one database. |
| `onChoiceChange` | database scope (extra) | `(choice) => void` | |
| `onTakeOver` | take over (extra) | adapter `takeOver`? | Without it, a busy database can't be claimed from here. |

## Derived values the console receives

The dialog derives these and passes them to **DatabaseConsole**:

| Value | Derivation | Without the scope extra |
| --- | --- | --- |
| `enabled` | `choice !== "off"` | `true` |
| `global` | `choice === "global"` | `false` |
| console identity (remount key) | `databaseId + ":" + (global ? "global" : "chat")` | `databaseId` |

When the console's identity changes, the console MUST start fresh. Its local state (results, filter, expanded rows)
resets and the table list reloads. Note that `off` and `chat` share an identity: switching between them keeps the
console's state and only greys it out or restores it.

## React hint

Turn optional modules on by passing their callbacks (presence = enabled). This is how the reference build handles
`onBuiltInTables` and `onTakeOver`. For the modules that are always on in the reference build (sidebar, export, reset,
clear), an implementer who wants them optional MAY add explicit flags, e.g. `features={{ export: false }}`. Either way,
a left-out module renders nothing: no disabled stubs.
