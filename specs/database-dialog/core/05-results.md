# Core 05: Results

```
Module:     results
Status:     Core
Depends on: running-sql
```

Components: **QueryResult** → **StatementsView** → **StatementLog** + result tabs + **StatementTable** → **Cell**.

## QueryResult: which view (RESULT-1)

Shown below the run bar once a run has **finished** (never while loading; the previous result is hidden as soon as a
new run starts). Pick the first case that matches:

| Case | Render |
| --- | --- |
| `result === null` or `loading` | nothing |
| outcome `kind !== "done"` | **warning** callout with the problem text (OUTCOME-1) |
| `value.ok === false` | **danger** callout with the formatted SQL error (RESULT-2) in monospace, line breaks kept, scrolling past a max height (reference 15rem) |
| `statements.length === 0` | muted text `The SQL has no statements to run.` |
| `rolledBack === true` | **warning** callout (RESULT-3) **above** the StatementsView |
| otherwise | StatementsView |

### SQL error text (RESULT-2)

Lines, psql-style, each included only when its field is present:

```
ERROR {code}: {message}
DETAIL: {detail}
HINT: {hint}
At character {position} of the SQL.
```

(Without `code`, the first line is `ERROR: {message}`.)

### Rolled-back note (RESULT-3)

> The SQL left a transaction open, so it was rolled back: nothing after its BEGIN was kept. The global database is
> shared, so each run has to finish its own transactions with COMMIT.

(Only reachable with shared databases. See the database-scope extra. Rewrite the second sentence if "global" doesn't
apply to the host app.)

## StatementsView (RESULT-4)

1. Always a **StatementLog**: one line per statement.
2. **Result sets** are the statements whose `columns.length > 0` (statements that return rows, even zero rows).
3. No result sets → only the log.
4. One result set → its StatementTable, no tabs.
5. Several → a **tab bar** above one StatementTable:
   - tab label `{n} · {command ?? "Result"}`, where `n` is the statement's 1-based position in the **whole run** (not
     among result sets), e.g. `2 · SELECT`;
   - tab count badge: `rowCount ?? rows.length`, formatted as an integer (`2,400`);
   - after every run the first result set is selected (the results unmount while a run is loading, so nothing carries
     over); switching tabs afterwards is local to that result;
   - tabs that don't fit scroll sideways; the reference puts the scrollbar **above** the tabs, so it doesn't sit
     between the tabs and the table;
   - standard tab semantics (tablist / tab / tabpanel, arrow-key navigation); accessible name `Results`.
6. Each new run (`runCount` change) MUST give a fresh table state: no sort, no selection, scroll at the top left.

## StatementLog (RESULT-5)

- An ordered list, accessible name `Statements`. Each line shows a right-aligned index number (1-based) and a summary.
- Summary = parts joined with ` · `, leaving out missing ones:
  `command` · `{rowCount} row(s)` (if rowCount defined) · `the first {rows.length} shown` (if truncated).
  If every part is missing → `Done`.
  Examples: `SELECT · 3 rows`, `INSERT · 1 row`, `CREATE`, `SELECT · 2,400 rows · the first 500 shown`.
- Bounded height (reference 8rem). It scrolls past that, so a 30-statement script doesn't push the table away.

## StatementTable (RESULT-6)

- A data grid with accessible name `command ?? "Result"`.
- A first **row-number column** with header `#`. It shows `index + 1` (the row's position in the original result,
  so numbers stay with their rows when sorted), right-aligned, as narrow as its content, and **pinned** to the left
  edge when scrolling sideways. Its cells are row headers.
- Then one column per result column, with headers exactly as returned (duplicate names allowed).
- Empty result set (columns but no rows): one full-width row reading `No rows`.
- **Scrolls both ways inside its own box.** Bounded height (reference 16rem), sticky header row, the sideways scrollbar
  always reachable without scrolling the page. Column dividers between cells (spreadsheet look) are recommended.
- Dense rows: query results can be hundreds of rows.
- Footer line under the grid (left to right): the shortcuts tip (cell-selection module), a status text area
  (copy module, `role="status"`), and the truncation note on the right (sorting module).

## Cell (RESULT-7)

| Value | Shows |
| --- | --- |
| `null` / `undefined` | the word `null`, muted and italic (so it can't be confused with the string "null") |
| string | as is |
| anything else (number, boolean, object, array) | `JSON.stringify(value)` (`true`, `42`, `{"a":1}`, `[1,2]`) |

- Monospace, **no wrapping**. Long values make the column wider; the grid scrolls sideways.
- Over **200 characters**: show the first 200 followed by `…`. The tooltip shows the full text. Shorter values get no tooltip.

## Performance (RESULT-8)

- Up to 500 rows × dozens of columns (reference max 10 000 rows if configured) MUST stay responsive.
- Re-rendering the console for unrelated reasons (typing, sidebar drag) SHOULD NOT re-render the grid.
- With cell selection, a selection change SHOULD re-render only rows whose selection changed.

## Acceptance criteria

- **Given** a run of 4 writes (`CREATE`, `INSERT 3`, `UPDATE 1`, `DELETE 1`), **then** the log shows 4 lines and no table shows.
- **Given** a run of 3 SELECTs, **then** 3 tabs `1 · SELECT`, `2 · SELECT`, `3 · SELECT` show with row counts, and the first is selected.
- **Given** `SELECT * FROM orders WHERE false`, **then** a table with headers and `No rows` shows.
- **Given** a 2,400-row result capped at 500, **then** the log reads `SELECT · 2,400 rows · the first 500 shown` and the grid has 500 rows.
- **Given** a JSON column, **then** cells show compact JSON; a 1 000-char text cell shows 200 chars + `…` with the full text in its tooltip.
- **Given** a failed run with code, detail and hint, **then** a danger callout shows all four lines.
