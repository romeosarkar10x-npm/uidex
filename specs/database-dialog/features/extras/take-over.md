# Extra: Take over (`TakeOver`)

```
Module:     extras/take-over
Status:     Extra (only for backends where one holder at a time can open the database, e.g. PGlite on OPFS,
            which only one browser tab can open)
Depends on: table-sidebar/table-list, adapter.takeOver
If omitted: A `busy` database shows only the busy warning; the user has to go to the other tab.
```

## Where it shows (TAKE-1)

In the sidebar body, **under** the busy warning, when the listing outcome is `busy` and `onTakeOver` is provided.

While `busy`, also (from the core rules): Run / Run all are disabled (RUN-3), and Export and Clear are disabled. Reset stays enabled.

## States (TAKE-2)

| State | Shows |
| --- | --- |
| idle | Primary button **Use it here** (database icon). Any previous failure text stays below it. |
| in progress | A live status line (`role="status"`) with a spinner and the status text (TAKE-3), plus a low-emphasis **Cancel** button. |

## Flow (TAKE-3)

1. **Use it here** → clear the failure; status = `asking`; call `takeOver(databaseId, onStatus, signal)`.
2. Each `onStatus(next)` updates the status line (ignored once cancelled):

   | Status | Text |
   | --- | --- |
   | `asking` | `Asking the other tab for it…` |
   | `waiting` for `agent-loop` | `The other tab will let it go. Waiting: a chat there is running: it lets go once the run and its tool calls are done.` |
   | `waiting` for `tool-call` | `The other tab will let it go. Waiting: a tool call is running there: it lets go once that's done.` |
   | `waiting` for `query` | `The other tab will let it go. Waiting: a query is running there, from its SQL console, table list or an export: it lets go once that's done.` |
   | `closing` | `The other tab is closing it…` |
   | `opening` | `The other tab let it go. Opening it here…` |

3. When it resolves (and it's still the current attempt): back to idle, then
   - `done` → **reload the table list** (the console then works normally);
   - `aborted` → nothing;
   - otherwise → failure text (OUTCOME-1, chat wording) in danger tone under the button.
4. **Cancel** → abort the signal, go back to idle at once.
5. Unmount (dialog closed) → abort.

## Acceptance criteria

- **Given** `tables` resolves `busy`, **then** the sidebar shows the busy warning and `Use it here`; Run is disabled; the footer reads `Can't be listed`.
- **Given** a click on `Use it here`, **then** the status line goes through the texts in order, and after `done` the tables list and Run is enabled.
- **Given** a click on Cancel while waiting, **then** the button comes back and no more status changes show.
