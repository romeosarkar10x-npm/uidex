import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { countLabel, formatCopy, selectedAxes, type CopyFormat, type CopySource } from "./resultCopy.js";
import { ActionMenu, type MenuAction, type MenuPoint } from "./ActionMenu.js";

function ResultCopyMenu({
    point,
    source,
    onClose,
    onPick,
}: {
    point: MenuPoint;
    source: CopySource;
    onClose: () => void;
    onPick: (format: CopyFormat) => void;
}) {
    const axes = selectedAxes(source.selected);
    const actions: MenuAction<CopyFormat>[] = [
        {
            value: "cells",
            label: "Copy",
            title: source.selected.size === 1 ? "Copy the full cell value" : "Tab-separated, for a spreadsheet",
            hint: /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘C" : "Ctrl+C",
        },
        { value: "headers", label: "Copy with column names" },
        {
            value: "rows",
            label: axes.rows.length === 1 ? "Copy row" : "Copy " + countLabel(axes.rows.length, "row"),
            divider: true,
            title: "Every cell of the rows, tab-separated",
        },
        {
            value: "columns",
            label: axes.columns.length === 1 ? "Copy column" : "Copy " + countLabel(axes.columns.length, "column"),
            title: "Every row's cell in the columns, tab-separated",
        },
        { value: "names", label: axes.columns.length === 1 ? "Copy column name" : "Copy column names" },
        { value: "csv", label: "Copy as CSV", divider: true },
        { value: "json", label: "Copy as JSON" },
        {
            value: "sql",
            label: "Copy as SQL INSERT",
            title: source.target
                ? "Into " + source.target
                : "Into table_name: the SQL doesn't say which one table the rows are from",
        },
    ];
    return (
        <div data-component="ResultCopyMenu" className="uidex:contents">
            <ActionMenu
                point={point}
                actions={actions}
                label="Copy the selected cells"
                onClose={onClose}
                onPick={onPick}
            />
        </div>
    );
}

export function useResultCopy({ gridRef, ...source }: CopySource & { gridRef: RefObject<HTMLTableElement | null> }) {
    const [point, setPoint] = useState<MenuPoint | null>(null);
    const [status, setStatus] = useState("");
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const request = useRef(0);
    useEffect(
        () => () => {
            clearTimeout(timer.current);
            request.current++;
        },
        [],
    );
    const close = useCallback(() => {
        setPoint(null);
        gridRef.current?.focus({ preventScroll: true });
    }, [gridRef]);
    async function write(format: CopyFormat) {
        if (!source.selected.size) return;
        const id = ++request.current;
        clearTimeout(timer.current);
        let message;
        try {
            const output = formatCopy(source, format);
            await navigator.clipboard.writeText(output.text);
            message = output.status;
        } catch {
            message = "Couldn't copy to the clipboard";
        }
        if (request.current !== id) return;
        setStatus(message);
        timer.current = setTimeout(() => {
            setStatus("");
        }, 2000);
    }
    return {
        copy: () => {
            void write("cells");
        },
        openMenu: (x: number, y: number) => {
            setPoint({ x, y });
        },
        menu:
            point && source.selected.size > 0 ? (
                <ResultCopyMenu
                    point={point}
                    source={source}
                    onClose={close}
                    onPick={(format) => {
                        void write(format);
                    }}
                />
            ) : null,
        status,
    };
}
