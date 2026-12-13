# Results feature: Copy

```
Module:     results/copy
Status:     Optional
Depends on: results/cell-selection
If omitted: Mod+C does nothing special; no right-click menu; no copy status text.
```

## Triggers

- **COPY-1** **Mod+C** on the focused grid with a selection → **Copy** (TSV of the selected cells, no header).
- **COPY-2** **Right-click** opens the copy menu. It first fixes up the selection based on what was right-clicked:

  | Right-clicked | If … | Then select first |
  | --- | --- | --- |
  | data cell | it isn't selected | that cell alone |
  | row number | that row isn't fully selected | that row (replace) |
  | column header | that column isn't fully selected | that column (replace) |
  | `#` header | not everything is selected | all |
  | anywhere else | — | no custom menu (browser default) |

  If the selection would end up empty (e.g. an empty result), there's no menu.
- **COPY-3** **Keyboard context-menu key / Shift+F10** (a contextmenu event at 0,0) → open the menu just below the
  active cell, for the current selection.

## Menu (COPY-4)

- Accessible name `Copy the selected cells`. Opens at the pointer and moves up or left to stay in the window.
- Keyboard: ↑/↓ move, Home/End jump, Enter picks, Escape or Tab closes.
- Closes on: picking an item (before it runs), Escape, Tab, a press outside, a scroll outside it, a window resize, the
  window losing focus. When it closes, focus goes back to the grid.
- Rendered inside the modal (a modal sits above everything else on the page).

Items, in order (── = a divider line above the item):

| # | Label | Hint / tooltip | Copies | Status text |
| --- | --- | --- | --- | --- |
| 1 | `Copy` | shortcut hint `⌘C`; tooltip `Tab-separated, for a spreadsheet` | TSV of the selected cells | `Copied {n} cell(s)` |
| 2 | `Copy with column names` | — | TSV with a header line | `Copied {n} cell(s) with column names` |
| 3 ── | `Copy row` / `Copy {n} rows` | `Every cell of the rows, tab-separated` | TSV of **all columns** of the selected rows, no header | `Copied {n} row(s)` |
| 4 | `Copy column` / `Copy {n} columns` | `Every row's cell in the columns, tab-separated` | TSV of the selected columns for **every row** (`allRows`, in shown order), no header | `Copied {n} column(s)` |
| 5 | `Copy column name` / `Copy column names` | — | the selected columns' names joined by `, ` | `Copied {n} column name(s)` |
| 6 ── | `Copy as CSV` | — | CSV with a header line, selected cells | `Copied {n} row(s) as CSV` |
| 7 | `Copy as JSON` | — | JSON array, selected cells | `Copied {n} row(s) as JSON` |
| 8 | `Copy as SQL INSERT` | `Into {table}`, or `Into table_name: the SQL doesn't say which one table the rows are from` | one INSERT per row | `Copied {n} INSERT(s) into {table}` |

"Selected cells" means the **bounding box** of rows × columns that hold a selected cell (see TableSelection). Cells in
the box that aren't selected are **left out**: an empty field in TSV/CSV, a missing key in JSON, `DEFAULT` in INSERT.

Counts in labels use integer formatting (`Copy 1,204 rows`).

## Status (COPY-5)

- Written to a polite `role="status"` region in the table's footer. It clears after **2 s**; a new copy restarts the timer.
- If writing to the clipboard fails: `Couldn't copy to the clipboard`.

## Formats

### Cell text (TSV/CSV)

`null` and left-out cells → empty; strings → as is; anything else → JSON (`true`, `42`, `{"a":1}`).

### TSV (COPY-6)

Fields separated by `\t`, rows by `\n`. A field containing a tab, `"`, `\r` or `\n` is wrapped in `"…"` with inner `"`
doubled. The optional header line holds the column names, escaped the same way.

### CSV (COPY-7)

Same as TSV with `,` as the separator, and **always** a header line.

### JSON (COPY-8)

`JSON.stringify(array, null, 2)`: one object per row, keys are column names, values are the **raw** values (numbers
stay numbers, `null` stays `null`, JSON columns are nested). Left-out cells have no key. Duplicate column names get
unique keys: the 2nd `a` becomes `a_2` (or `a_3`… if `a_2` is itself a column name).

### SQL INSERT (COPY-9)

```
INSERT INTO {table} ({col, …}) VALUES ({lit, …});
```

one per row, joined by `\n`. Column names use `quote()` (LIST-9). Literals:

| Value | Literal |
| --- | --- |
| left out | `DEFAULT` |
| `null` | `NULL` |
| number | as is |
| boolean | `TRUE` / `FALSE` |
| string | `'…'` with `'` doubled |
| array | Postgres array text in quotes: `'{1,NULL,"a b"}'` (elements: numbers/booleans bare, NULL bare, others `"…"` with `\` and `"` backslash-escaped; nested arrays nested) |
| object | `'{json}'` with `'` doubled |

### Target table detection (COPY-10)

`{table}` is the one table the statement's rows came from, **as written in the SQL that ran** (keeping its schema and
quotes, e.g. `public.orders` or `"Order Events"`). Otherwise use the placeholder `table_name`.

1. Split the ran SQL into statements (RUN-2). If the count doesn't equal the number of statement results, every result gets `null`.
2. For the statement matching the result (comments ignored, a leading `ONLY` skipped):
   - `INSERT INTO x …` → x;  `UPDATE x …` → x;  `DELETE FROM x …` → x;  `TABLE x` → x;
   - `SELECT …` → x only if **all** of these hold: exactly one `FROM`; no `JOIN`, `UNION`, `INTERSECT`, `EXCEPT`, `LATERAL`;
     no parenthesised subquery anywhere; the name after FROM isn't followed by `(` (a set-returning function); no `,` in
     the FROM list before `WHERE/GROUP/HAVING/WINDOW/ORDER/LIMIT/OFFSET/FETCH/FOR`;
   - anything else → `null`.

## Acceptance criteria

- **Given** cells (1,1)–(3,3) selected, **when** Mod+C is pressed, **then** the clipboard has 3 lines of 3 tab-separated values and the status reads `Copied 9 cells`, clearing after 2 s.
- **Given** a right-click on an unselected cell, **then** that cell alone is selected and the menu opens at the pointer.
- **Given** a right-click on the `status` header, **then** the menu shows `Copy column`.
- **Given** `SELECT o.id, c.name FROM orders o JOIN customers c …`, **then** `Copy as SQL INSERT` has the tooltip `Into table_name: …` and its output uses `table_name`.
- **Given** `SELECT * FROM public.orders LIMIT 5`, **then** INSERTs go `INTO public.orders`.
- **Given** a value `He said "hi"\tthere`, **then** TSV gives `"He said ""hi""	there"`.
- **Given** scattered cells (0,0) and (1,1) selected, **when** Copy as JSON is picked, **then** the output is `[{"a": …}, {"b": …}]`.
