import {
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type KeyboardEvent,
    type MouseEvent,
    type PointerEvent,
    type RefObject,
} from "react";
import { useExplorerSettings } from "../settings.js";
import type { ResultGridProps } from "./ResultGrid.js";
import {
    emptySelection,
    fullySelected,
    moveSelection,
    selectAt,
    type GridCell,
    type SelectionMode,
} from "./resultSelection.js";
import { nextSort, sortRows, type ResultSort } from "./resultSort.js";
import { gridCellAt, useGridDrag } from "./useGridDrag.js";
import { useResultCopy } from "./useResultCopy.js";

export function useResultSelection(
    data: ResultGridProps["data"],
    target: string | null | undefined,
    id: string,
    gridRef: RefObject<HTMLTableElement | null>,
    boxRef: RefObject<HTMLDivElement | null>,
    setFirst: (i: number) => void,
) {
    const {
        settings: { rowHeight },
    } = useExplorerSettings();
    const [sort, setSort] = useState<ResultSort>(null);
    const [selection, setSelection] = useState(emptySelection);
    const reveal = useRef<GridCell | null>(null);
    const trackDrag = useGridDrag(gridRef, boxRef);
    const order = useMemo(() => sortRows(data.rows, sort, data.columns), [data.rows, data.columns, sort]);
    const shownRows = useMemo(() => order.map((index) => data.rows[index] ?? []), [order, data.rows]);
    const copy = useResultCopy({
        columns: data.columns,
        rows: shownRows,
        selected: selection.selected,
        target,
        gridRef,
    });
    const rows = data.rows.length;
    const columns = data.columns.length;
    const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent);
    const hasMod = (e: { ctrlKey: boolean; metaKey: boolean }) => (mac ? e.metaKey : e.ctrlKey);
    const modeFor = (e: MouseEvent): SelectionMode => (e.shiftKey ? "extend" : hasMod(e) ? "toggle" : "replace");
    const focusGrid = () => gridRef.current?.focus({ preventScroll: true });
    const selectedColumns = useMemo(() => {
        const selected = new Set<number>();
        for (const key of selection.selected) {
            selected.add(Number(key.slice(key.indexOf(":") + 1)));
            if (selected.size === columns) break;
        }
        return selected;
    }, [selection.selected, columns]);
    const active = selection.active;
    const cellId = (cell: GridCell) => `${id}-${String(cell.row)}-${String(cell.column)}`;

    useLayoutEffect(() => {
        const cell = reveal.current;
        const box = boxRef.current;
        const table = gridRef.current;
        if (!cell || !box || !table) return;
        reveal.current = null;
        const element = table.ownerDocument.getElementById(`${id}-${String(cell.row)}-${String(cell.column)}`);
        if (!element) return;
        const bounds = element.getBoundingClientRect();
        const corner = table.tHead?.rows[0]?.cells[0]?.getBoundingClientRect();
        const outer = box.getBoundingClientRect();
        const left = corner?.right ?? outer.left;
        const top = corner?.bottom ?? outer.top;
        const right = outer.left + box.clientLeft + box.clientWidth;
        const bottom = outer.top + box.clientTop + box.clientHeight;
        if (bounds.right > right) box.scrollLeft += Math.min(bounds.right - right, bounds.left - left);
        else if (bounds.left < left) box.scrollLeft += bounds.left - left;
        if (bounds.top < top) box.scrollTop += bounds.top - top;
        else if (bounds.bottom > bottom) box.scrollTop += bounds.bottom - bottom;
        setFirst(Math.floor(box.scrollTop / rowHeight));
    }, [id, selection, rowHeight]);

    const openAtActive = () => {
        if (!active || !selection.selected.size) return false;
        const bounds = gridRef.current?.ownerDocument.getElementById(cellId(active))?.getBoundingClientRect();
        if (!bounds) return false;
        copy.openMenu(bounds.left, bounds.bottom);
        return true;
    };
    const onKeyDown = (e: KeyboardEvent<HTMLTableElement>) => {
        if (e.target !== gridRef.current) return;
        if (e.key === "Escape" && selection.selected.size) {
            e.preventDefault();
            e.stopPropagation();
            setSelection(emptySelection());
        } else if ((e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) && openAtActive()) {
            e.preventDefault();
        } else if (!e.altKey && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
            e.preventDefault();
            const next = moveSelection(selection, e.key, e.shiftKey, hasMod(e), rows, columns);
            reveal.current = next.active;
            setSelection(next);
        } else if (hasMod(e) && !e.altKey && e.key.toLowerCase() === "a") {
            e.preventDefault();
            setSelection(selectAt(selection, { row: -1, column: -1 }, "replace", rows, columns));
        } else if (hasMod(e) && !e.altKey && e.key.toLowerCase() === "c" && selection.selected.size) {
            e.preventDefault();
            copy.copy();
        }
    };
    const onClick = (e: MouseEvent<HTMLTableElement>) => {
        if (e.button !== 0 || (mac && e.ctrlKey)) return;
        const cell = gridCellAt(e.target, gridRef.current);
        if (!cell) return;
        if (cell.row >= 0 && e.detail > 0) return; // The pointer press already started the selection.
        const mode = modeFor(e);
        if (cell.row < 0 && cell.column >= 0 && mode === "replace") {
            setSort(nextSort(sort, cell.column));
            setSelection(emptySelection());
        } else setSelection(selectAt(selection, cell, mode, rows, columns));
        focusGrid();
    };
    const onPointerDown = (e: PointerEvent<HTMLTableElement>) => {
        if (e.button !== 0 || (mac && e.ctrlKey)) return;
        const cell = gridCellAt(e.target, gridRef.current);
        if (!cell || cell.row < 0) return;
        e.preventDefault();
        focusGrid();
        const next = selectAt(selection, cell, modeFor(e), rows, columns);
        setSelection(next);
        trackDrag(cell, e.pointerId, (to) => {
            setSelection(selectAt(next, to, "extend", rows, columns));
        });
    };
    const onContextMenu = (e: MouseEvent<HTMLTableElement>) => {
        if (!rows || !columns) return;
        if (e.clientX === 0 && e.clientY === 0 && e.target === gridRef.current) {
            if (openAtActive()) e.preventDefault();
            return;
        }
        const cell = gridCellAt(e.target, gridRef.current);
        if (!cell) return;
        e.preventDefault();
        if (!fullySelected(selection, cell, rows, columns))
            setSelection(selectAt(selection, cell, "replace", rows, columns));
        copy.openMenu(e.clientX, e.clientY);
    };
    return {
        order,
        shownRows,
        sort,
        selection,
        selectedColumns,
        activeId: active ? cellId(active) : undefined,
        copy,
        events: { onKeyDown, onClick, onPointerDown, onContextMenu },
    };
}
