# Database Dialog: UI/UX Specification

A modal **SQL workbench**, similar to a small TablePlus: a list of the database's tables on the left, a SQL editor on
the right, and the results of each run below the editor.

This spec describes **behaviour**: what each part shows, how it reacts to input, what text it uses, and how it handles
loading, empty and error states. It does **not** prescribe visuals (colours, spacing, fonts). Any design system can
render it.

It comes from the reference build in this repo (`src/views/playground/database-dialog.tsx`), but it doesn't assume
React, Tailwind, CodeMirror or PostgreSQL-in-the-browser. Where those choices matter, the spec calls them out as
**React hints** or **Reference implementation** notes.

---

## How to read this spec

### Spec levels

| Word | Meaning |
| --- | --- |
| **MUST** | Required for the feature to count as implemented. |
| **SHOULD** | Strongly recommended. Skip it only with a reason. |
| **MAY** | Optional polish. |

Each rule has an ID such as `RUN-4` or `SIDEBAR-12`, so tests, tickets and reviews can point at it.

### Features you can leave out

The spec is split into one **core** and many **optional feature modules**. Each module file starts with a header like this:

```
Module:     result-sorting
Status:     Optional
Depends on: core/results
If omitted: Column headers are plain text; rows stay in the order the backend returned them.
```

To build a smaller version, implement `core/` and then pick modules from the table below. Leaving a module out MUST NOT
break the others. Each module's **If omitted** line says exactly what changes.

---

## Feature map

| Module | Folder / file | Status | Depends on | Summary |
| --- | --- | --- | --- | --- |
| Dialog shell | `core/01-dialog-shell.md` | **Core** | — | The modal, its header, the availability gate. |
| Console layout | `core/02-console-layout.md` | **Core** | dialog shell | Top bar, SQL panel, owned state, problem lines. |
| SQL editor | `core/03-sql-editor.md` | **Core** | console layout | Multi-line code field, line numbers, Tab/Escape. |
| Running SQL | `core/04-running-sql.md` | **Core** | SQL editor | Run statement / selection / all, Stop, timer. |
| Results | `core/05-results.md` | **Core** | running SQL | Error, rollback note, statement log, result tabs, grid. |
| Table sidebar layout | `features/table-sidebar/01-sidebar-layout.md` | Optional | console layout | Dockable / floating / resizable left panel. |
| Table list | `features/table-sidebar/02-table-list.md` | Optional | sidebar layout | Tables & views tree, filter, columns, click-to-query. |
| Autocomplete | `features/editor/autocomplete.md` | Optional | SQL editor (+ table list's data) | Keyword, schema, table and column suggestions. |
| Statement highlight | `features/editor/statement-highlight.md` | Optional | running SQL | Highlights the statement that Run would run. |
| Format SQL | `features/editor/format-sql.md` | Optional | SQL editor | One button that pretty-prints the SQL. |
| SQL persistence | `features/editor/sql-persistence.md` | Optional | SQL editor | Keeps the typed SQL across opens. |
| Result sorting | `features/results/sorting.md` | Optional | results | Click a header to sort, nulls last. |
| Cell selection | `features/results/cell-selection.md` | Optional | results | Spreadsheet-style selection by mouse and keyboard. |
| Copy | `features/results/copy.md` | Optional | cell selection | ⌘C as TSV; right-click menu: CSV, JSON, INSERT… |
| Export `.sql` | `features/database-actions/export.md` | Optional | console layout | Download a SQL dump. |
| Clear all rows | `features/database-actions/clear-rows.md` | Optional | console layout | Truncate every table after a confirmation. |
| Reset database | `features/database-actions/reset.md` | Optional | console layout | Drop everything after a confirmation. |
| Database scope | `features/extras/database-scope.md` | Extra | dialog shell | Off / Global / This chat switch (multi-database host apps). |
| Take over | `features/extras/take-over.md` | Extra | table list | "Use it here" when another browser tab holds the database. |

**Core** means every implementation needs it. **Optional** modules fit most SQL clients. **Extra** modules only make sense
when the host app has the same idea (several databases per user, or a database that only one browser tab can hold at a time).

### Suggested bundles

- **Minimal runner:** core only.
- **Standard workbench:** core + table sidebar (both files) + autocomplete + statement highlight + format + sorting +
  cell selection + copy + SQL persistence.
- **Full (as in the reference build):** everything.

---

## Shared reference files

| File | What's in it |
| --- | --- |
| `contracts/data-model.md` | The data shapes the UI consumes: tables, columns, results, errors, outcomes. |
| `contracts/backend-adapter.md` | The callbacks the UI calls and what each must guarantee. |
| `contracts/props.md` | The component's public inputs and how features toggle. |
| `reference/component-tree.md` | Every component, its parent, its job, and a layout diagram. |
| `reference/state-machine.md` | The console's states and transitions in one place. |
| `reference/keyboard.md` | Every shortcut and gesture across modules. |
| `reference/accessibility.md` | Roles, names and focus rules across modules. |
| `reference/formatting.md` | Number, duration, plural and file-name formats used in text. |
| `reference/acceptance-checklist.md` | Scenario list to verify an implementation (maps to the reference build's Storybook stories). |
| `reference/source-map.md` | Where each spec file's behaviour lives in this repo. |

---

## Glossary

| Term | Meaning |
| --- | --- |
| **Console** | The right-hand area: top bar, SQL editor, run buttons, results. |
| **Sidebar / table list** | The left-hand panel listing tables and views. |
| **Run** | One request to execute some SQL text. It may contain several statements. |
| **Run target** | What "Run statement / Run selection" will run: the selection, or the statement at the cursor. |
| **Statement result** | One statement's outcome inside a run: a command tag, maybe columns and rows, maybe a row count. |
| **Outcome** | The envelope around every backend call: `done`, `busy`, `unavailable`, `failed` or `aborted`. |
| **Truncated** | The backend returned only the first N rows of a statement (reference default: 500). |
| **Docked / floating** | Sidebar beside the console (wide windows) vs. over it with a dimmed backdrop (narrow windows). |
| **Mod** | ⌘ on macOS, Ctrl elsewhere. |

---

## Writing style for UI text

The reference UI uses plain, full-sentence wording ("Opening the database…", "No tables yet. The model can create them,
or you can, with SQL."). Keep the text exactly as given in each module unless the host product has its own voice.
Tooltips (`title`) describe what a control **does**, not what it is ("Deletes every row of every table in this chat's
database, keeping the tables").

Where text depends on the active database, the spec writes `{which}`:

- `this chat's database`, or
- `the global database` (only with the **database scope** extra).

Without the database-scope extra, use a single fixed phrase such as `the database`.
