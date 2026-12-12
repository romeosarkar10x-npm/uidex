import { memo, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { ArrowDownIcon, ArrowUpIcon, ArrowUpDownIcon } from "../icons.js";
import type { QueryPage, StatementResult } from "@uidex-kit/protocol";
import { surface } from "./styles.js";
import { ResultCell } from "./ResultCell.js";
import { ShortcutsTip } from "./ShortcutsTip.js";
import {
    cellKey,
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

const rowHeight = 32;
const cellClasses =
    "uidex:box-border uidex:h-[32px] uidex:py-[5px] uidex:px-[10px] uidex:whitespace-nowrap uidex:[border-right:1px_solid_var(--uidex-color-line)] uidex:[border-bottom:1px_solid_var(--uidex-color-line)]";
const selectedBackground = "uidex:bg-[#d4e9e4]";
const headerButton =
    "uidex:group uidex:w-full uidex:h-full uidex:flex uidex:items-center uidex:gap-1 uidex:cursor-default uidex:p-0 uidex:border-0 uidex:bg-transparent uidex:[font:inherit] uidex:text-inherit";
const integer = new Intl.NumberFormat("en-US");

export interface ResultGridProps {
    data: Pick<QueryPage, "columns" | "rows"> &
        Partial<Pick<QueryPage, "done"> & Pick<StatementResult, "rowCount" | "truncated">>;
    offset?: number;
    label?: string;
    target?: string | null;
}

const ResultRow = memo(function ResultRow({
    id,
    row,
    shown,
    original,
    columns,
    selectionMask,
    active,
}: {
    id: string;
    row: QueryPage["rows"][number];
    shown: number;
    original: number;
    columns: QueryPage["columns"];
    selectionMask: string;
    active: number;
}) {
    return (
        <tr data-component="ResultRow" aria-rowindex={shown + 2}>
            <th
                scope="row"
                role="rowheader"
                data-grid-row={shown}
                data-grid-column={-1}
                className={`${cellClasses} uidex:sticky uidex:left-0 uidex:text-right uidex:w-[1%] uidex:text-muted ${selectionMask.includes("1") ? selectedBackground : "uidex:bg-soft"}`}
            >
                {integer.format(original + 1)}
            </th>
            {columns.map((column, col) => (
                <td
                    key={col}
                    id={`${id}-${String(shown)}-${String(col)}`}
                    role="gridcell"
                    aria-selected={selectionMask[col] === "1"}
                    data-grid-row={shown}
                    data-grid-column={col}
                    data-active={col === active || undefined}
                    className={`${cellClasses} uidex:text-left ${selectionMask[col] === "1" ? selectedBackground : ""}`}
                >
                    <ResultCell cell={row[col] ?? null} typeId={column.typeId} />
                </td>
            ))}
        </tr>
    );
});

function ResultTable({ data, offset = 0, label = "Result", target }: ResultGridProps) {
    const id = useId();
    const gridRef = useRef<HTMLTableElement>(null);
    const boxRef = useRef<HTMLDivElement>(null);
    const [sort, setSort] = useState<ResultSort>(null);
    const [selection, setSelection] = useState(emptySelection);
    const [first, setFirst] = useState(0);
    const reveal = useRef<GridCell | null>(null);
    const trackDrag = useGridDrag(gridRef);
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
    const start = Math.max(0, Math.min(rows, first - 3));
    const end = Math.min(rows, first + 14);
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
    }, [id, selection]);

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
    const spacer = (count: number) =>
        count > 0 && (
            <tr aria-hidden="true">
                <td colSpan={columns + 1} style={{ height: count * rowHeight, padding: 0, border: 0 }} />
            </tr>
        );
    const renderRow = (shown: number) => {
        let mask = "";
        for (let col = 0; col < columns; col++) mask += selection.selected.has(cellKey(shown, col)) ? "1" : "0";
        const original = order[shown];
        const row = shownRows[shown];
        if (original === undefined || !row) return null;
        return (
            <ResultRow
                key={original}
                id={id}
                row={row}
                shown={shown}
                original={offset + original}
                columns={data.columns}
                selectionMask={mask}
                active={active?.row === shown ? active.column : -1}
            />
        );
    };
    // Keep the active descendant mounted when manual scrolling moves it outside the virtual window.
    const section = (from: number, to: number) =>
        active && active.row >= from && active.row < to ? (
            <>
                {spacer(active.row - from)}
                {renderRow(active.row)}
                {spacer(to - active.row - 1)}
            </>
        ) : (
            spacer(to - from)
        );

    return (
        <div data-component="ResultGrid" className={`${surface} uidex:mt-[8px] uidex:min-w-0`}>
            <div
                role="region"
                aria-label="Scrollable result rows"
                ref={boxRef}
                className="uidex:overflow-auto uidex:[overflow-anchor:none] uidex:max-h-[256px] uidex:border uidex:border-solid uidex:border-line uidex:has-[:focus-visible]:outline-2 uidex:has-[:focus-visible]:outline-solid uidex:has-[:focus-visible]:outline-[#1266ad] uidex:has-[:focus-visible]:-outline-offset-2"
                onScroll={(e) => {
                    setFirst(Math.floor(e.currentTarget.scrollTop / rowHeight));
                }}
            >
                <table
                    ref={gridRef}
                    role="grid"
                    aria-label={label}
                    tabIndex={0}
                    aria-multiselectable="true"
                    aria-activedescendant={active ? cellId(active) : undefined}
                    aria-rowcount={rows + 1}
                    aria-colcount={columns + 1}
                    className="uidex:select-none uidex:cursor-default uidex:font-code uidex:text-[13px] uidex:leading-[20px] uidex:border-spacing-0 uidex:min-w-full uidex:focus:[&_[data-active]]:outline-2 uidex:focus:[&_[data-active]]:outline-solid uidex:focus:[&_[data-active]]:outline-accent uidex:focus:[&_[data-active]]:-outline-offset-2"
                    onKeyDown={onKeyDown}
                    onClick={onClick}
                    onPointerDown={(e) => {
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
                    }}
                    onContextMenu={(e) => {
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
                    }}
                >
                    <thead>
                        <tr>
                            <th
                                scope="col"
                                data-grid-row={-1}
                                data-grid-column={-1}
                                className={`${cellClasses} uidex:sticky uidex:top-0 uidex:left-0 uidex:z-2 uidex:text-right uidex:w-[1%] uidex:text-muted uidex:bg-soft`}
                            >
                                <button
                                    type="button"
                                    title="Select every cell"
                                    className={`${headerButton} uidex:justify-end`}
                                >
                                    #
                                </button>
                            </th>
                            {data.columns.map((column, col) => {
                                const direction = sort?.column === col ? sort.direction : undefined;
                                const Icon =
                                    direction === "ascending"
                                        ? ArrowUpIcon
                                        : direction === "descending"
                                          ? ArrowDownIcon
                                          : ArrowUpDownIcon;
                                return (
                                    <th
                                        key={col}
                                        scope="col"
                                        data-grid-row={-1}
                                        data-grid-column={col}
                                        aria-sort={direction}
                                        className={`${cellClasses} uidex:sticky uidex:top-0 uidex:z-1 uidex:text-left ${selectedColumns.has(col) ? selectedBackground + " uidex:text-accent" : "uidex:bg-soft"}`}
                                    >
                                        <button type="button" className={headerButton}>
                                            {column.name}
                                            <Icon
                                                aria-hidden="true"
                                                className={
                                                    direction
                                                        ? ""
                                                        : "uidex:opacity-0 uidex:group-hover:opacity-50 uidex:group-focus-visible:opacity-50"
                                                }
                                            />
                                        </button>
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody>
                        {section(0, start)}
                        {order.slice(start, end).map((_, index) => renderRow(start + index))}
                        {section(end, rows)}
                        {!rows && (
                            <tr>
                                <td className={cellClasses} colSpan={columns + 1}>
                                    No rows
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            <footer className="uidex:relative uidex:flex uidex:items-center uidex:gap-2 uidex:text-[12px] uidex:text-muted">
                <ShortcutsTip mac={mac} />
                <span role="status" aria-live="polite">
                    {copy.status}
                </span>
                {sort && data.truncated && data.rowCount !== undefined && (
                    <span className="uidex:ml-auto uidex:text-right">
                        Sorted only the first {integer.format(rows)} of {integer.format(data.rowCount)}{" "}
                        {data.rowCount === 1 ? "row" : "rows"}. Add ORDER BY to the SQL to sort them all.
                    </span>
                )}
                {sort &&
                    (data.rowCount === undefined || !data.truncated) &&
                    (data.truncated || data.done === false || offset > 0) && (
                        <span className="uidex:ml-auto uidex:text-right">
                            Sorted only this page. Add ORDER BY to the SQL to sort all rows.
                        </span>
                    )}
            </footer>
            {copy.menu}
        </div>
    );
}

export const ResultGrid = memo(function ResultGrid(props: ResultGridProps) {
    const [source, setSource] = useState({ rows: props.data.rows, columns: props.data.columns, revision: 0 });
    if (source.rows !== props.data.rows || source.columns !== props.data.columns) {
        setSource({ rows: props.data.rows, columns: props.data.columns, revision: source.revision + 1 });
    }
    return <ResultTable key={source.revision} {...props} />;
});
