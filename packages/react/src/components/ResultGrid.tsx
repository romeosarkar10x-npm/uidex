import { useExplorerSettings, explorerStyle, useExplorerTheme, SettingsContext } from "../settings.js";
import { useOverlayScrollbars } from "./useOverlayScrollbars.js";
import { Tooltip } from "./Tooltip.js";
import { createPortal } from "react-dom";
import { ResultToolbarSlot } from "./resultToolbarSlot.js";
import { type ReactNode, memo, useContext, useId, useLayoutEffect, useRef, useState } from "react";
import { ResultExportMenu } from "./ResultExportMenu.js";
import type { ExportRows } from "./resultExport.js";
import { ColumnResizeHandle } from "./ColumnResizeHandle.js";
import { ResultColumnHeaders } from "./ResultColumnHeaders.js";
import { VirtualResultRows } from "./VirtualResultRows.js";
import { integer } from "./resultGridStyles.js";
import { fitResultColumns, useResultColumns, minColumnWidth } from "./useResultColumns.js";
import type { QueryPage, StatementResult } from "@uidex-kit/protocol";
import { surface } from "./styles.js";

import { useResultSelection } from "./useResultSelection.js";
export interface ResultGridProps {
    data: Pick<QueryPage, "columns" | "rows"> &
        Partial<Pick<QueryPage, "done"> & Pick<StatementResult, "rowCount" | "truncated">>;
    summary?: ReactNode;
    pagination?: ReactNode;
    exportRows?: ExportRows | undefined;
    offset?: number;
    label?: string;
    target?: string | null;
    scroll?: { top: number; left: number };
}

interface ColumnSettings {
    overrides: ReadonlyMap<number, number>;
    resize: (index: number, width?: number) => void;
}

function ResultTable({
    data,
    offset = 0,
    label = "Result",
    target,
    scroll,
    overrides,
    resize,
}: ResultGridProps & ColumnSettings) {
    const id = useId();
    const {
        settings: { rowHeight, fontSize },
    } = useExplorerSettings();
    const gridRef = useRef<HTMLTableElement>(null);
    const boxRef = useRef<HTMLDivElement>(null);
    const preferred = useResultColumns(data, gridRef, fontSize);
    const [viewport, setViewport] = useState({ width: 0, height: 240 });
    useLayoutEffect(() => {
        const box = boxRef.current;
        if (!box || typeof ResizeObserver === "undefined") return;
        const measure = () => {
            setViewport({ width: box.clientWidth, height: box.clientHeight });
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(box);
        return () => {
            observer.disconnect();
        };
    }, []);
    const gutter = Math.max(40, integer.format(offset + data.rows.length).length * 10 + 16);
    const [fixedLeft, setFixedLeft] = useState<number[]>([]);
    const widths = fitResultColumns(preferred, overrides, viewport.width - gutter, fixedLeft);
    let tableWidth = gutter;
    const boundaries = data.columns.map(({ name }, index) => {
        const width = widths[index] ?? minColumnWidth;
        tableWidth += width;
        return { name, width, right: tableWidth };
    });
    const [first, setFirst] = useState(0);
    const { order, shownRows, sort, selection, selectedColumns, activeId, copy, events } = useResultSelection(
        data,
        target,
        id,
        gridRef,
        boxRef,
        setFirst,
    );
    useLayoutEffect(() => {
        const box = boxRef.current;
        if (!box) return;
        if (scroll) {
            box.scrollTop = scroll.top;
            box.scrollLeft = scroll.left;
        }
        setFirst(Math.floor(box.scrollTop / rowHeight));
    }, [scroll, rowHeight]);
    const rows = data.rows.length;
    return (
        <div
            data-component="ResultTable"
            className="uidex:flex uidex:flex-1 uidex:min-h-0 uidex:min-w-0 uidex:flex-col"
        >
            <div
                role="region"
                aria-label="Scrollable result rows"
                data-column-resize=""
                ref={boxRef}
                style={{ scrollPaddingInlineStart: gutter, scrollPaddingBlockStart: rowHeight }}
                className="uidex:overflow-auto uidex:[overflow-anchor:none] uidex:flex-1 uidex:min-h-[3rem] uidex:border uidex:border-solid uidex:border-line uidex:has-[:focus-visible]:outline-2 uidex:has-[:focus-visible]:outline-solid uidex:has-[:focus-visible]:outline-focus uidex:has-[:focus-visible]:-outline-offset-2"
                onScroll={(e) => {
                    const { scrollTop: top, scrollLeft: left } = e.currentTarget;
                    if (scroll) Object.assign(scroll, { top, left });
                    setFirst(Math.floor(top / rowHeight));
                }}
            >
                <div className="uidex:relative" style={{ width: tableWidth }}>
                    <table
                        ref={gridRef}
                        role="grid"
                        aria-label={label}
                        tabIndex={0}
                        aria-multiselectable="true"
                        aria-activedescendant={activeId}
                        aria-rowcount={rows + 1}
                        aria-colcount={data.columns.length + 1}
                        className="uidex:w-full uidex:select-none uidex:cursor-default uidex:font-code uidex:text-[length:calc(var(--uidex-font-size,14px)-1px)] uidex:leading-[18px] uidex:border-spacing-0 uidex:table-fixed uidex:focus:[&_[data-active]]:outline-2 uidex:focus:[&_[data-active]]:outline-solid uidex:focus:[&_[data-active]]:outline-accent uidex:focus:[&_[data-active]]:-outline-offset-2"
                        {...events}
                    >
                        <colgroup>
                            <col style={{ width: gutter }} />
                            {widths.map((width, i) => (
                                <col key={i} style={{ width }} />
                            ))}
                        </colgroup>
                        <ResultColumnHeaders columns={data.columns} sort={sort} selected={selectedColumns} />
                        <VirtualResultRows
                            id={id}
                            columns={data.columns}
                            shownRows={shownRows}
                            order={order}
                            offset={offset}
                            selection={selection}
                            first={first}
                            height={viewport.height}
                        />
                    </table>
                    {boundaries.map(({ name, width, right }, index) => (
                        <ColumnResizeHandle
                            key={index}
                            name={name}
                            boundary={right}
                            width={width}
                            resize={(value) => {
                                setFixedLeft(value === undefined ? [] : widths.slice(0, index));
                                resize(index, value);
                            }}
                        />
                    ))}
                </div>
            </div>
            <footer className="uidex:flex uidex:items-center uidex:gap-2 uidex:text-[12px] uidex:text-muted">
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
    useOverlayScrollbars();
    const preferences = useExplorerSettings();
    const theme = useExplorerTheme(preferences.settings.theme);
    const slot = useContext(ResultToolbarSlot);
    const controls = (
        <div
            role="group"
            aria-label="Result controls"
            className="uidex:flex uidex:flex-wrap uidex:items-center uidex:justify-end uidex:gap-2"
        >
            {props.summary}
            {props.pagination}
            <ResultExportMenu {...props} />
        </div>
    );
    const [overrides, setOverrides] = useState(new Map<number, number>());
    const signature = JSON.stringify(props.data.columns);
    const [previous, setPrevious] = useState(signature);
    if (signature !== previous) {
        setPrevious(signature);
        setOverrides(new Map());
    }
    function resize(i: number, width?: number) {
        setOverrides((prev) => {
            const next = new Map(prev);
            next.delete(i);
            if (width !== undefined) next.set(i, Math.max(minColumnWidth, Math.round(width)));
            return next;
        });
    }
    const [source, setSource] = useState({ rows: props.data.rows, columns: props.data.columns, revision: 0 });
    if (source.rows !== props.data.rows || source.columns !== props.data.columns) {
        setSource({ rows: props.data.rows, columns: props.data.columns, revision: source.revision + 1 });
    }
    return (
        <SettingsContext.Provider value={preferences}>
            <div
                data-uidex-theme={theme}
                style={explorerStyle(preferences.settings)}
                data-component="ResultGrid"
                className={`${surface} uidex:flex uidex:flex-col uidex:w-full uidex:min-w-0 uidex:min-h-[6rem] uidex:flex-1 uidex:max-h-[100dvh]`}
            >
                <Tooltip />
                {slot ? slot.element && createPortal(controls, slot.element) : controls}
                <ResultTable key={source.revision} {...props} overrides={overrides} resize={resize} />
            </div>
        </SettingsContext.Provider>
    );
});
