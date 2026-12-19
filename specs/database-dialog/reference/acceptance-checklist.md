# Acceptance checklist

Scenarios to check an implementation against. Each matches a Storybook story in the reference build
(`src/views/playground/database-dialog.stories.tsx`, title `Playground/Pieces/DatabaseDialog`); the story name is in
brackets. Skip rows whose module you left out.

Default fixture: a database with `public.customers`, `public.orders`, a view, and `sales."Order Events"`; `query` returns
3 customers.

## Shell and scope

| ✓ | Scenario | Module | Story |
| --- | --- | --- | --- |
| ☐ | Opens with tables listed and `SELECT * FROM customers LIMIT 100;` in the editor | core | [On, with tables] |
| ☐ | Unsupported browser: only the warning with the reason; scope options disabled | shell, scope | [In Safari] |
| ☐ | Off: editor read-only, Run disabled, sidebar off message, footer `Off` | scope | [Off] |
| ☐ | Global: tooltips and confirmations say "the global database" | scope | [Global, with tables] |
| ☐ | Global, transaction left open: rolled-back warning above the log | scope, results | [Global: SQL that left a transaction open] |

## Sidebar

| ✓ | Scenario | Module | Story |
| --- | --- | --- | --- |
| ☐ | Empty database: `No tables yet…`, no filter field, footer `0 tables` | list | [On, no tables yet] |
| ☐ | Tables expanded to columns, with PK / FK / unique / NN markers and types | list | [Sidebar: tables opened to their columns] |
| ☐ | Only `public`: no schema headings | list | [Sidebar: only the public schema] |
| ☐ | 60 tables: the body scrolls; top bar and footer stay | list | [Sidebar: many tables] |
| ☐ | Filter `order`: matching tables only, group counts update | list | [Sidebar: filtered by name] |
| ☐ | Starts hidden from `initialSidebar.open = false`; the console uses the full width | layout | [Sidebar: hidden] |
| ☐ | Starts 480px wide from `initialSidebar.width`; long names fit | layout | [Sidebar: dragged wide] |
| ☐ | Busy: warning + `Use it here`; Run disabled | take-over | [Open in another tab] |
| ☐ | Busy, global wording | take-over, scope | [Global: open in another tab] |
| ☐ | Narrow window: toggle floats the sidebar; Escape closes only it | layout | — |
| ☐ | Picking a table replaces the SQL; nothing runs | list | — |

## Editor and running

| ✓ | Scenario | Module | Story |
| --- | --- | --- | --- |
| ☐ | Several statements on one line: only the statement at the caret is highlighted | highlight | [Several statements on one line] |
| ☐ | Shift+Enter runs only the statement at the caret; a selection runs only the selection | running | — |
| ☐ | Stop mid-run: `Stopped after …` and the aborted message | running | — |
| ☐ | Format pretty-prints; Mod+Z undoes it; a parse error shows the message | format | — |
| ☐ | Typed SQL comes back after closing and reopening | persistence | — |
| ☐ | Escape then Tab leaves the editor; Escape twice closes the dialog | editor | — |

## Output

| ✓ | Scenario | Module | Story |
| --- | --- | --- | --- |
| ☐ | A few rows | results | [Output: a few rows] |
| ☐ | A single value (`count`) | results | [Output: a single value] |
| ☐ | Columns but no rows: `No rows` | results | [Output: no rows match] |
| ☐ | Writes only: the log, no table | results | [Output: statements that return no rows] |
| ☐ | 3 result sets: tabs `1 · INSERT`, `2 · SELECT`, `3 · SELECT` with counts | results | [Output: several statements, each with rows] |
| ☐ | 27-statement script: the log scrolls at its max height; 2 tabs | results | [Output: a long script, two of its statements with rows] |
| ☐ | 10 result tabs overflow: they scroll sideways; the first is empty | results | [Output: more results than their tabs fit, the first empty] |
| ☐ | 2,400 rows truncated to 500: the log says so | results | [Output: many rows (the first 500 of 2,400)] |
| ☐ | Sort a numeric column descending | sorting | [Output: sorted by a numeric column, descending] |
| ☐ | Sort a text column ascending (two clicks) | sorting | [Output: sorted by a text column, ascending] |
| ☐ | NULLs stay last when sorted | sorting | [Output: sorted by a column with nulls, which stay last] |
| ☐ | Sorted and truncated: the truncation note shows | sorting | [Output: many rows, sorted (only the first 500 of 2,400)] |
| ☐ | Many columns: scrolls sideways | results | [Output: many columns] |
| ☐ | Scrolled sideways: `#` stays pinned | results | [Output: many columns, scrolled sideways past the pinned row numbers] |
| ☐ | 10,000 rows × many columns (500 shown) stays responsive | results | [Output: many rows and columns (the first 500 of 10,000)] |
| ☐ | Long text truncated with `…`, JSON, arrays, bytes `\x…`, italic `null` | results | [Output: long text, JSON, arrays, bytes and nulls] |
| ☐ | SQL error with position | results | [Output: a query that fails] |
| ☐ | SQL error with detail and hint | results | [Output: a failure with detail and a hint] |

## Selection and copy

| ✓ | Scenario | Module | Story |
| --- | --- | --- | --- |
| ☐ | Click selects one cell | selection | [Selecting: a cell] |
| ☐ | Shift+click selects a rectangle | selection | [Selecting: a range, by Shift+click] |
| ☐ | Mod+click picks scattered cells | selection | [Selecting: cells picked one by one, not a rectangle] |
| ☐ | Row numbers select rows, with Shift for a run | selection | [Selecting: rows, from their numbers] |
| ☐ | Mod+click on a header selects the column | selection | [Selecting: a column, by Cmd/Ctrl+click on its header] |
| ☐ | Shift+arrows extend | selection | [Selecting: extended with Shift+arrows] |
| ☐ | Right-click on a selection: the copy menu | copy | [Selecting: the copy menu on a selection] |
| ☐ | Right-click on a header: `Copy column` | copy | [Selecting: the copy menu on a column's header] |
| ☐ | A join's INSERT goes into `table_name`, with an explaining tooltip | copy | [Selecting: the copy menu for a join, whose INSERTs go into table_name] |
| ☐ | Mod+C copies TSV; status for 2 s | copy | — |

## Database actions

| ✓ | Scenario | Module | Story |
| --- | --- | --- | --- |
| ☐ | Export in progress: `Exporting…`, disabled | export | [Export: in progress] |
| ☐ | Export fails: the message above the editor | export | [Export: fails] |
| ☐ | Clear: confirmation with Cancel focused; afterwards row counts are 0 | clear | — |
| ☐ | Reset: confirmation; afterwards the result clears and the list is empty | reset | — |
