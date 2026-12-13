# Results feature: Cell selection

```
Module:     results/cell-selection
Status:     Optional
Depends on: results
If omitted: The result is a plain read-only table (no grid role, no focus, text selectable with the mouse as usual).
            The copy module can't be used without it.
```

## Purpose

Select result cells the way a spreadsheet does (single cells, rectangles, scattered cells, whole rows or columns, all)
with mouse and keyboard, as the input for copying.

## Selection model (pure, testable)

```ts
type Cell = { row: number; column: number };   // row = position as SHOWN (after sort); column = data column (no "#")
type Selection = {
    selected: Set<"r:c">;   // the selected cells
    base: Set<"r:c">;       // what was selected before the range being made (an extend adds to it)
    anchor: Cell | null;    // where the current range started (Shift extends from here)
    active: Cell | null;    // the keyboard cursor (outlined)
};
type Mode = "replace" | "extend" | "toggle";   // from modifiers: Shift → extend, Mod → toggle, none → replace
```

`range(sel, anchor, active, mode)` over the rectangle between `anchor` and `active`:

- **replace** → selected = rect; base = ∅.
- **extend** → selected = base ∪ rect; base unchanged.
- **toggle** → if **every** rect cell is already selected, remove them all; otherwise add them all. Then base = selected.

In all cases anchor and active are set to the given cells. Operations:

| Op | Definition |
| --- | --- |
| `selectCell(c)` | `range(∅, c, c, replace)` |
| `toggleCell(c)` | `range(sel, c, c, toggle)` |
| `extendTo(c)` | `range(sel, sel.anchor ?? c, c, extend)` |
| `selectRow(r, mode)` | from-row = (extend ? anchor.row ?? r : r); `range(sel, {from-row, lastCol}, {r, 0}, mode)`. Active ends on the row's first cell. |
| `selectColumn(c, mode)` | same idea on columns; active ends on the column's first cell. |
| `selectAll()` | every cell; active = (0,0). Empty grid → nothing. |
| `move(dir, {extend, toEdge})` | no active → select (0,0). Otherwise step 1 (or to the grid edge with toEdge), clamped; extend → `range(sel, anchor ?? from, to, extend)`, else `selectCell(to)`. |

The selection **clears** whenever the rows change (new result) or the sort changes.

## Mouse (CELL-1…6)

Primary button only. On macOS, Ctrl+click is a right-click; leave it to the context menu.

- **CELL-1** **Click a cell** → `selectCell`. **Shift+click** → `extendTo`. **Mod+click** → `toggleCell`.
- **CELL-2** **Drag** from a cell → after the press, keep extending the rectangle to the cell under the pointer until release.
- **CELL-3** **Auto-scroll while dragging:** when the pointer goes past an edge of the grid's visible data area (inside
  the sticky header and the pinned `#` column), scroll that way. The further past, the faster (reference: up to
  40px/frame, reached 160px past the edge), so the selection keeps growing. Keep tracking until release.
- **CELL-4** **Click a row number** (`#` cell) → `selectRow(replace)`; Shift → extend rows from the anchor's row; Mod →
  toggle the row. Dragging down the row numbers selects a run of rows (vertical auto-scroll only).
- **CELL-5** **Click the `#` header** → `selectAll`. Tooltip `Select every cell`.
- **CELL-6** After any header selection, focus the grid (without scrolling) so the keyboard and Mod+C work at once.

## Column headers (CELL-9)

- Plain click → sort (sorting module). Without sorting, a plain click → `selectColumn(replace)`.
- **Mod+click** → `selectColumn(toggle)`; **Shift+click** → `selectColumn(extend)` (a run of columns from the anchor's).

## Keyboard (grid focused) (CELL-10…14)

| Keys | Action |
| --- | --- |
| ←↑→↓ | `move` one cell (nothing active → first cell). |
| Shift + arrows | Extend from the anchor. |
| Mod + arrows | Move to the edge of the grid in that direction. With Shift, extend to the edge. |
| Alt + arrows | Ignored (left to the browser). |
| Mod+A | `selectAll`. |
| Mod+C | Copy (copy module), if anything is selected. |
| Escape | If anything is selected: clear it and **stop the event** (the dialog stays open). With nothing selected, let Escape through, so it closes the dialog. |

- **CELL-11** After a keyboard move, scroll the active cell fully into view, allowing for the sticky header and the pinned column.
- **CELL-12** Arrow keys MUST NOT scroll the box by themselves (prevent the default).

## Presentation (CELL-15…18)

- **CELL-15** Selected cells get a selection background. The `#` cell of any row with a selected cell gets it too.
- **CELL-16** Headers of columns that hold a selected cell are emphasised.
- **CELL-17** The active cell is outlined **only while the grid has focus**. The grid's box shows a focus ring on
  keyboard focus.
- **CELL-18** Text selection is off inside the grid; the cursor is the default arrow.

## Accessibility (CELL-19)

- The table has `role="grid"`, `aria-multiselectable="true"`, `tabindex="0"`, its accessible name (RESULT-6), and
  `aria-activedescendant` = the active cell's id.
- Data cells: `role="gridcell"`, a unique id, `aria-selected`. Row-number cells: `role="rowheader"`.

## Shortcuts tip (`ShortcutsTip`) (CELL-20)

A small keyboard-icon info button at the left of the table's footer, accessible name `Selecting and copying cells`. It
opens upward. It lists:

| Keys | Does |
| --- | --- |
| Click | Select a cell |
| Drag | Select a rectangle of cells |
| Shift Click | Select from the last cell to this one |
| ⌘ Click | Add or remove a cell |
| Click # | Select a row; Shift or ⌘ for more |
| ⌘ Click header | Select a column; Shift for a run |
| Click # header | Select every cell |
| Arrows | Move; with Shift, extend the selection |
| ⌘ Arrows | Move to the edge |
| ⌘C | Copy, tab-separated |
| ⌘A | Select every cell |
| Esc | Clear the selection |
| Right-click | More ways to copy |

(⌘ → `Ctrl` off macOS. Leave out the copy rows if the copy module is left out.)

## Output to the copy module

```ts
type TableSelection<Row> = {
    rows: Row[];             // rows holding ≥1 selected cell, in shown order
    columnIds: string[];     // columns holding ≥1 selected cell, in column order
    selected: boolean[][];   // [row][column] within that bounding set
    cellCount: number;
    allRows: Row[];          // every row in shown order (for "copy whole columns")
};
```

## Acceptance criteria

- **Given** a click on (1,1) and a Shift+click on (4,3), **then** the 4×3 rectangle is selected.
- **Given** a click on (0,0), Mod+click on (2,3) and Mod+click on (5,1), **then** exactly 3 cells are selected.
- **Given** a selected rectangle, **when** Mod+click lands inside it, **then** only that cell is removed.
- **Given** a click on row number 2 and a Shift+click on row number 4, **then** rows 2–4 are fully selected.
- **Given** a click on (1,1) then Shift+↓↓→, **then** (1,1)–(3,2) is selected.
- **Given** a selection, **when** Escape is pressed, **then** the selection clears and the dialog stays open; a second Escape closes the dialog.
- **Given** a selection, **when** a header is clicked to sort, **then** the selection clears.
