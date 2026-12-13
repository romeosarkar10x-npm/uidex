# Core 02: Console layout (`DatabaseConsole`)

```
Module:     console-layout
Status:     Core
Depends on: dialog-shell
```

## Purpose

The working area: a top bar with database-wide actions, then the **SQL panel** (problem lines, editor, run bar,
results). With the table-sidebar module, the console sits to the right of the sidebar.

## Anatomy

```
┌─ sidebar (optional) ─┬─ console ───────────────────────────────────────────────┐
│                      │ SQL                [Export .sql] [Clear all rows…] [Reset…]│ ← top bar
│                      ├─────────────────────────────────────────────────────────┤
│                      │ (problem lines: export / reset / clear errors)          │
│                      │ ┌─────────────────────────────────────────────────────┐ │
│                      │ │ 1  SELECT * FROM customers LIMIT 100;               │ │ ← editor (stable height)
│                      │ │ 2                                                   │ │
│                      │ └─────────────────────────────────────────────────────┘ │
│                      │ [▶ Run statement] [Run all] [≡ Format]  format-error  Took 12 ms │ ← run bar
│                      │ ┌ statement log ┐                                       │
│                      │ ┌ result tabs ──┐                                       │ ← results
│                      │ ┌ result grid ──┐                                       │
│                      │ ⌨  status text                     truncation note      │
└──────────────────────┴─────────────────────────────────────────────────────────┘
```

## Top bar

- **CONSOLE-1** Heading `SQL` (a heading element, level below the dialog title). It's dimmed when the console is disabled.
- **CONSOLE-2** On the right, in this order, the database-action buttons of whichever modules are present: **Export .sql**,
  **Clear all rows…**, **Reset…** (see `features/database-actions/`). With none present, the bar shows only the heading.
- **CONSOLE-3** With the sidebar module, the top bar is as tall as the sidebar's top bar and lines up with it.
  While the sidebar isn't docked, the sidebar toggle sits over the top bar's left end, so the top bar MUST leave room for it.

## SQL panel

- **CONSOLE-4** A region named `SQL` (`<section aria-label="SQL">`). It scrolls vertically when its content is taller than
  the space. Order inside: problem lines → editor → run bar → result.
- **CONSOLE-5** **Problem lines.** Export, reset and clear errors each show as a single danger-toned line of text above the
  editor, in that order. Each stays until that action is tried again (which clears it first). None of them blocks anything.
- **CONSOLE-6** **Unmount safety.** Every async callback (query, tables, export, reset, clear) MUST check that the console
  still exists before it updates state. Closing the dialog mid-request MUST NOT cause errors or updates to a later console.

## Editor height (stable layout)

- **CONSOLE-7** The editor's height MUST NOT change with what the run bar or results show. It is the SQL panel's height
  minus the **most** space the run bar and a result can take (log at its max + tabs + grid at its max + footer line).
  So switching between a small result, a big one, an error and no result never moves or resizes the editor.
- **CONSOLE-8** The editor has a minimum usable height (reference: 10rem). When the panel is too short for that plus the
  results, the panel scrolls rather than squashing the editor.

> **Reference implementation:** the panel is a size container, and the editor height is
> `max(10rem, calc(100cqh − (run bar + gaps + log max + tabs + grid max + footer)))`. Reference maxes: log 8rem, grid 16rem.

## State the console owns

| State | Initial | Notes |
| --- | --- | --- |
| `sql` | `initialSql ?? ""` | Editor text. |
| `selection` | `{from:0,to:0}` | Editor's main selection/caret. |
| `result` | `null` | `null` \| `loading` \| `Outcome<QueryOutcome>`. |
| `ranSql` | `""` | The exact text of the last finished run (for copy-as-INSERT table detection). |
| `runCount` | `0` | Goes up after each finished run, so the grid remounts (clears sort and selection). |
| `timing` | `null` | `{ started, tookMs?, stopped? }`. |
| `tables` | `loading` | Sidebar's `Outcome<TableStructure[]>` or `loading`. |
| `refreshing` | `false` | A reload is running; the tables already listed stay on screen. |
| per-action flags | — | `exporting`, `clearing`, `confirmingClear`, `confirmingReset`, and the `…Problem` texts. |

See `reference/state-machine.md` for transitions.

## Enabled / disabled

- **CONSOLE-9** When `enabled` is false (only possible with the scope extra): heading dimmed; editor read-only and
  dimmed; Run / Run all / Format disabled; **Clear all rows…** disabled; tables not loaded; sidebar shows the off message.
  **Export .sql** and **Reset…** stay enabled, because they act on stored data, which still exists.

## React hints

- Memoise the result view so that dragging the sidebar width doesn't re-render thousands of cells.
- Keep the AbortController for the running query in a ref, not in state.
