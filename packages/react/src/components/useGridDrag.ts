import { useEffect, useRef, type RefObject } from "react";
import type { GridCell } from "./resultSelection.js";

export function gridCellAt(target: EventTarget | null, table: HTMLTableElement | null): GridCell | null {
    const cell = target instanceof Element ? target.closest<HTMLElement>("[data-grid-column]") : null;
    if (!cell || !table?.contains(cell)) return null;
    return { row: Number(cell.dataset.gridRow), column: Number(cell.dataset.gridColumn) };
}

function scrollSpeed(value: number, min: number, max: number) {
    const outside = value < min ? value - min : Math.max(0, value - max);
    return Math.sign(outside) * Math.min(40, Math.ceil(Math.abs(outside) / 4));
}

export function useGridDrag(gridRef: RefObject<HTMLTableElement | null>, boxRef: RefObject<HTMLDivElement | null>) {
    const cancel = useRef<(() => void) | null>(null);
    useEffect(() => () => cancel.current?.(), []);

    return (origin: GridCell, pointerId: number, extend: (to: GridCell) => void) => {
        cancel.current?.();
        const table = gridRef.current;
        const box = boxRef.current;
        if (!table || !box) return;
        let last = origin;
        let point: { x: number; y: number; target: EventTarget | null } | null = null;
        let frame = 0;
        const track = () => {
            frame = 0;
            if (!point) return;
            const rect = box.getBoundingClientRect();
            const header = table.tHead?.rows[0]?.cells[0]?.getBoundingClientRect();
            const left = header?.right ?? rect.left;
            const top = header?.bottom ?? rect.top;
            const right = rect.left + box.clientLeft + box.clientWidth;
            const bottom = rect.top + box.clientTop + box.clientHeight;
            const dx = origin.column < 0 ? 0 : scrollSpeed(point.x, left, right);
            const dy = scrollSpeed(point.y, top, bottom);
            if (dx) box.scrollLeft += dx;
            if (dy) box.scrollTop += dy;
            const x = origin.column < 0 ? (rect.left + left) / 2 : Math.max(left + 1, Math.min(right - 1, point.x));
            const y = Math.max(top + 1, Math.min(bottom - 1, point.y));
            const cell =
                box.clientWidth && box.clientHeight
                    ? table.ownerDocument
                          .elementsFromPoint(x, y)
                          .map((hit) => gridCellAt(hit, table))
                          .find(Boolean)
                    : gridCellAt(point.target, table);
            if (cell && cell.row >= 0) {
                if (origin.column < 0) cell.column = -1;
                if ((origin.column < 0 || cell.column >= 0) && (cell.row !== last.row || cell.column !== last.column)) {
                    extend(cell);
                    last = cell;
                }
            }
            if ((dx || dy) && typeof requestAnimationFrame === "function") frame = requestAnimationFrame(track);
        };
        const move = (e: PointerEvent) => {
            if (e.pointerId !== pointerId) return;
            point = { x: e.clientX, y: e.clientY, target: e.target };
            if (!frame) track();
        };
        const stop = () => {
            if (frame) cancelAnimationFrame(frame);
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", release);
            window.removeEventListener("pointercancel", release);
            window.removeEventListener("blur", stop);
            cancel.current = null;
        };
        const release = (e: PointerEvent) => {
            if (e.pointerId === pointerId) stop();
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", release);
        window.addEventListener("pointercancel", release);
        window.addEventListener("blur", stop);
        cancel.current = stop;
    };
}
