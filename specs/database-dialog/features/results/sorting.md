# Results feature: Sorting

```
Module:     results/sorting
Status:     Optional
Depends on: results
If omitted: Headers are plain text; rows keep the backend's order; no truncation note.
```

## Behaviour

- **SORT-1** Every **result** column is sortable. The `#` column isn't. The header is a button holding the column name
  and a direction icon:
  - ascending → ↑, descending → ↓;
  - unsorted → a faint ↕ that shows only on hover.

  The header cell carries `aria-sort="ascending" | "descending"` while sorted (no attribute otherwise).
- **SORT-2** One sort column at a time. Clicking a different column starts over on that column.
- **SORT-3** Click cycle on a column: **unsorted → descending → ascending → unsorted**. (The first click is descending, which
  suits numbers and dates.)
- **SORT-4** **Sort key per column**, decided from **all** of the column's values:
  - **numeric** if every non-null value is a number, a boolean, or a string that looks like a number
    (`/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$|^[+-]?Infinity$|^NaN$/`). Compare as numbers (`Number(v)`), so `9.99`
    comes before `10.5`; booleans → 0/1; bigints past 2^53 compare by the nearest number;
  - otherwise **text**: strings as they are, other values as their JSON; compared with locale-aware comparison.
- **SORT-5** **NULL always sorts last**, in both directions.
- **SORT-6** `NaN` counts as larger than every other number, as in PostgreSQL.
- **SORT-7** Stable: equal keys keep their original order.
- **SORT-8** Row numbers (`#`) stay with their rows (they show the original position).
- **SORT-9** A change of sort clears the cell selection (cell-selection module) and scrolls nothing.
- **SORT-10** Each new run starts unsorted.
- **SORT-11** **Truncation note:** while a sort is active **and** the statement is truncated, show on the right of the
  table's footer line:
  `Sorted only the first {formatInteger(rows.length)} of {plural(rowCount, "row")}. Add ORDER BY to the SQL to sort them all.`
  e.g. `Sorted only the first 500 of 2,400 rows. Add ORDER BY to the SQL to sort them all.`
- **SORT-12** *(With cell selection.)* A header click with **Shift** or **Mod** held selects the column instead of sorting
  (see CELL-9). A plain click sorts.

## Acceptance criteria

- **Given** a `total` column of numeric strings (`"9.99"`, `"10.50"`, `"100.00"`), **when** its header is clicked once, **then** rows go `100.00, 10.50, 9.99`.
- **When** clicked a second time → ascending; a third time → original order, no arrow.
- **Given** a `deleted_at` column with NULLs, **when** sorted in either direction, **then** the NULL rows come last.
- **Given** a mixed column (`"abc"`, `"12"`), **then** it sorts as text.
- **Given** a truncated result, **when** sorted, **then** the truncation note shows; when unsorted, it goes away.
