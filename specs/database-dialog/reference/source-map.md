# Source map (reference build)

Where each spec file's behaviour lives in this repo, for anyone checking the spec against the code.

| Spec | Source |
| --- | --- |
| core/01-dialog-shell | `src/views/playground/database-dialog.tsx` → `DatabaseDialog`; `src/components/dialog.tsx`; `src/lib/playground/database/support.ts` |
| core/02-console-layout | `database-dialog.tsx` → `DatabaseConsole` (`EDITOR_HEIGHT`, problem lines) |
| core/03-sql-editor | `src/components/code-editor.tsx` (CodeMirror 6) |
| core/04-running-sql | `DatabaseConsole.run`, `inWholeSql`, `RunTime`; `src/lib/playground/database/sql-statements.ts` (`runTarget`, `sqlStatements`) |
| core/05-results | `QueryResult`, `StatementsView`, `StatementLog`, `StatementTable`, `Cell`, `statementSummary`; `src/lib/playground/database/results.ts` (`sqlErrorText`) |
| table-sidebar/01-sidebar-layout | `src/views/playground/sidebar-layout.tsx`; `src/components/sidebar-resizer.tsx`; `src/lib/playground/sidebar.ts` (persistence) |
| table-sidebar/02-table-list | `TableSidebar`, `TableRow`, `ColumnRow`, `columnDetails`, `tablesNote` |
| editor/autocomplete | `src/lib/playground/database/sql-completion.ts`; `code-editor.tsx` → `languageSupport` |
| editor/statement-highlight | `code-editor.tsx` → `highlightDecorations`, `highlightField` |
| editor/format-sql | `src/lib/sql/format.ts`; `DatabaseConsole.formatAll` |
| editor/sql-persistence | `DatabaseConsole` (`saveSql`, `SQL_SAVE_MS`); `src/lib/playground/database/console-sql.ts` |
| results/sorting | `src/components/data-table.tsx` (`toggleSort`, `compareValues`); `src/lib/playground/database/sort.ts` |
| results/cell-selection | `data-table.tsx` (grid handlers); `src/lib/grid-selection.ts`; `ShortcutsTip` |
| results/copy | `StatementTable` (`cellSelection.menuItems`); `src/lib/playground/database/copy.ts`; `src/components/context-menu.tsx` |
| database-actions/* | `DatabaseConsole.exportSql`, `.clearRows`, `.reset`, `dumpFileName`; `CLEAR_ROWS_SQL` in `src/lib/playground/database/tools.ts` |
| extras/database-scope | `DatabaseSettings`; `src/lib/playground/database/choice.ts`; `src/lib/playground/database/session.ts` |
| extras/take-over | `TakeOver`, `takeOverText`; `src/lib/playground/database/host.ts` (`TakeOverStatus`) |
| contracts/* | `src/lib/playground/database/{protocol,results,tools,host}.ts` |
| Fixtures | `src/mocks/database.ts`; `src/views/playground/database-dialog.stories.tsx` |

Unit tests that pin exact algorithms (worth porting with the spec):
`sql-statements.test.ts`, `copy.test.ts`, `sort.test.ts`, `sql-completion.test.ts`, `results.test.ts`,
`console-sql.test.ts` in `src/lib/playground/database/`, plus `src/lib/grid-selection.test.ts` and `src/lib/format.test.ts`.
