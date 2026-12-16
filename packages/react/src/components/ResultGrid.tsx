import { memo, useId, useLayoutEffect, useRef, useState } from "react";
import { ResultExportMenu } from "./ResultExportMenu.js";
import type { ExportRows } from "./resultExport.js";
import { ResultColumnHeaders } from "./ResultColumnHeaders.js";
import { VirtualResultRows } from "./VirtualResultRows.js";
import { integer, rowHeight } from "./resultGridStyles.js";
import { useResultColumns, minColumnWidth } from "./useResultColumns.js";
import type { QueryPage, StatementResult } from "@uidex-kit/protocol";
import { surface } from "./styles.js";

import { useResultSelection } from "./useResultSelection.js";
export interface ResultGridProps {
    data: Pick<QueryPage, "columns" | "rows"> &
        Partial<Pick<QueryPage, "done"> & Pick<StatementResult, "rowCount" | "truncated">>;
    exportRows?: ExportRows | undefined;
    offset?: number;
    label?: string;
    target?: string | null;
}

interface ColumnSettings {
    trim: boolean;
    overrides: ReadonlyMap<number, number>;
    resize: (index: number, width?: number) => void;
}

function ResultTable({
    data,
    offset = 0,
    label = "Result",
    target,
    trim,
    overrides,
    resize,
}: ResultGridProps & ColumnSettings) {
    const id = useId();
    const gridRef = useRef<HTMLTableElement>(null);
    const boxRef = useRef<HTMLDivElement>(null);
    const preferred = useResultColumns(data, gridRef, trim);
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
    const baseWidths = preferred.map((width, i) => overrides.get(i) ?? width);
    const spare = Math.max(0, viewport.width - gutter - baseWidths.reduce((a, b) => a + b, 0));
    let remaining = spare;
    let count = preferred.length - overrides.size;
    const widths = baseWidths.map((width, i) => {
        if (overrides.has(i)) return width;
        const extra = Math.floor(remaining / count);
        remaining -= extra;
        count--;
        return width + extra;
    });
    const tableWidth = gutter + widths.reduce((a, b) => a + b, 0);
    const [first, setFirst] = useState(0);
    const { order, shownRows, sort, selection, selectedColumns, activeId, copy, events } = useResultSelection(
        data,
        target,
        id,
        gridRef,
        boxRef,
        setFirst,
    );
    const rows = data.rows.length;
    return (
        <div
            data-component="ResultTable"
            className="uidex:flex uidex:flex-1 uidex:min-h-0 uidex:min-w-0 uidex:flex-col"
        >
            <div
                role="region"
                aria-label="Scrollable result rows"
                ref={boxRef}
                style={{ scrollPaddingInlineStart: gutter, scrollPaddingBlockStart: rowHeight }}
                className="uidex:overflow-auto uidex:[overflow-anchor:none] uidex:flex-1 uidex:min-h-[3rem] uidex:[scrollbar-gutter:stable] uidex:border uidex:border-solid uidex:border-line uidex:has-[:focus-visible]:outline-2 uidex:has-[:focus-visible]:outline-solid uidex:has-[:focus-visible]:outline-[#1266ad] uidex:has-[:focus-visible]:-outline-offset-2"
                onScroll={(e) => {
                    setFirst(Math.floor(e.currentTarget.scrollTop / rowHeight));
                }}
            >
                <table
                    style={{ width: tableWidth }}
                    ref={gridRef}
                    role="grid"
                    aria-label={label}
                    tabIndex={0}
                    aria-multiselectable="true"
                    aria-activedescendant={activeId}
                    aria-rowcount={rows + 1}
                    aria-colcount={data.columns.length + 1}
                    className="uidex:select-none uidex:cursor-default uidex:font-code uidex:text-[13px] uidex:leading-[18px] uidex:border-spacing-0 uidex:table-fixed uidex:focus:[&_[data-active]]:outline-2 uidex:focus:[&_[data-active]]:outline-solid uidex:focus:[&_[data-active]]:outline-accent uidex:focus:[&_[data-active]]:-outline-offset-2"
                    {...events}
                >
                    <colgroup>
                        <col style={{ width: gutter }} />
                        {widths.map((width, i) => (
                            <col key={i} style={{ width }} />
                        ))}
                    </colgroup>
                    <ResultColumnHeaders
                        columns={data.columns}
                        widths={widths}
                        sort={sort}
                        selected={selectedColumns}
                        resize={resize}
                    />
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
    const [trim, setTrim] = useState(true);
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
            if (width === undefined) next.delete(i);
            else next.set(i, Math.max(minColumnWidth, Math.round(width)));
            return next;
        });
    }
    const [source, setSource] = useState({ rows: props.data.rows, columns: props.data.columns, revision: 0 });
    if (source.rows !== props.data.rows || source.columns !== props.data.columns) {
        setSource({ rows: props.data.rows, columns: props.data.columns, revision: source.revision + 1 });
    }
    return (
        <div
            data-component="ResultGrid"
            className={`${surface} uidex:flex uidex:flex-col uidex:w-full uidex:min-w-0 uidex:min-h-[6rem] uidex:flex-1 uidex:max-h-[100dvh]`}
        >
            <div className="uidex:flex uidex:items-center uidex:flex-wrap uidex:justify-between uidex:gap-1">
                <ResultExportMenu {...props} />
                <label className="uidex:flex uidex:items-center uidex:gap-1 uidex:text-[12px] uidex:text-muted">
                    <input
                        type="checkbox"
                        className="uidex:appearance-none uidex:grid uidex:place-content-center uidex:size-[14px] uidex:border uidex:border-solid uidex:border-line uidex:bg-surface uidex:checked:border-accent uidex:checked:bg-accent uidex:checked:after:content-[''] uidex:checked:after:w-[4px] uidex:checked:after:h-[7px] uidex:checked:after:-translate-y-px uidex:checked:after:rotate-45 uidex:checked:after:border-solid uidex:checked:after:border-white uidex:checked:after:[border-width:0_2px_2px_0] uidex:forced-colors:appearance-auto"
                        checked={trim}
                        onChange={(e) => {
                            setTrim(e.target.checked);
                            setOverrides(new Map());
                        }}
                    />
                    Trim long values
                </label>
            </div>
            <ResultTable key={source.revision} {...props} trim={trim} overrides={overrides} resize={resize} />
        </div>
    );
});
