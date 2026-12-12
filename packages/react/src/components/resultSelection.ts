export interface GridCell {
    row: number;
    column: number;
}

export type SelectionMode = "replace" | "extend" | "toggle";
export interface GridSelection {
    selected: ReadonlySet<string>;
    base: ReadonlySet<string>;
    anchor: GridCell | null;
    active: GridCell | null;
}

export function emptySelection(): GridSelection {
    return { selected: new Set(), base: new Set(), anchor: null, active: null };
}

export function cellKey(row: number, column: number) {
    return `${String(row)}:${String(column)}`;
}

export function selectRange(
    selection: GridSelection,
    anchor: GridCell,
    active: GridCell,
    mode: SelectionMode,
): GridSelection {
    const selected = new Set(mode === "toggle" ? selection.selected : mode === "extend" ? selection.base : []);
    const firstRow = Math.min(anchor.row, active.row);
    const lastRow = Math.max(anchor.row, active.row);
    const firstColumn = Math.min(anchor.column, active.column);
    const lastColumn = Math.max(anchor.column, active.column);
    let remove = mode === "toggle";
    for (let row = firstRow; remove && row <= lastRow; row++) {
        for (let column = firstColumn; column <= lastColumn; column++) {
            if (!selected.has(cellKey(row, column))) {
                remove = false;
                break;
            }
        }
    }
    for (let row = firstRow; row <= lastRow; row++) {
        for (let column = firstColumn; column <= lastColumn; column++) {
            const key = cellKey(row, column);
            if (remove) selected.delete(key);
            else selected.add(key);
        }
    }
    return {
        selected,
        base: mode === "toggle" ? selected : mode === "extend" ? selection.base : new Set(),
        anchor,
        active,
    };
}

// A negative coordinate denotes the header on that axis. (-1, -1) is the grid corner.
export function selectAt(selection: GridSelection, cell: GridCell, mode: SelectionMode, rows: number, columns: number) {
    if (!rows || !columns) return emptySelection();
    const anchor = (mode === "extend" && selection.anchor) || cell;
    if (cell.row < 0 && cell.column < 0) {
        return selectRange(selection, { row: rows - 1, column: columns - 1 }, { row: 0, column: 0 }, "replace");
    }
    if (cell.column < 0) {
        return selectRange(selection, { row: anchor.row, column: columns - 1 }, { row: cell.row, column: 0 }, mode);
    }
    if (cell.row < 0) {
        return selectRange(selection, { row: rows - 1, column: anchor.column }, { row: 0, column: cell.column }, mode);
    }
    return selectRange(selection, anchor, cell, mode);
}

export function moveSelection(
    selection: GridSelection,
    key: string,
    extend: boolean,
    edge: boolean,
    rows: number,
    columns: number,
) {
    const from = selection.active;
    if (!from || !rows || !columns) return selectAt(selection, { row: 0, column: 0 }, "replace", rows, columns);
    const to = { ...from };
    switch (key) {
        case "ArrowLeft":
            to.column = edge ? 0 : Math.max(0, from.column - 1);
            break;
        case "ArrowRight":
            to.column = edge ? columns - 1 : Math.min(columns - 1, from.column + 1);
            break;
        case "ArrowUp":
            to.row = edge ? 0 : Math.max(0, from.row - 1);
            break;
        case "ArrowDown":
            to.row = edge ? rows - 1 : Math.min(rows - 1, from.row + 1);
            break;
    }
    return selectAt(selection, to, extend ? "extend" : "replace", rows, columns);
}

export function fullySelected(selection: GridSelection, cell: GridCell, rows: number, columns: number) {
    if (cell.row < 0 && cell.column < 0) return selection.selected.size === rows * columns;
    if (cell.row < 0) {
        for (let row = 0; row < rows; row++) if (!selection.selected.has(cellKey(row, cell.column))) return false;
    } else if (cell.column < 0) {
        for (let column = 0; column < columns; column++)
            if (!selection.selected.has(cellKey(cell.row, column))) return false;
    } else return selection.selected.has(cellKey(cell.row, cell.column));
    return true;
}
