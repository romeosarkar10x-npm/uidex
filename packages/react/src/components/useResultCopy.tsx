import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { countLabel, formatCopy, selectedAxes, type CopyFormat, type CopySource } from "./resultCopy.js";
import { surface } from "./styles.js";

interface Point {
    x: number;
    y: number;
}
interface Action {
    format: CopyFormat;
    label: string;
    title?: string;
    divider?: boolean;
}

function ResultCopyMenu({
    point,
    source,
    onClose,
    onPick,
}: {
    point: Point;
    source: CopySource;
    onClose: () => void;
    onPick: (format: CopyFormat) => void;
}) {
    const menu = useRef<HTMLDivElement>(null);
    const axes = selectedAxes(source.selected);
    const actions: Action[] = [
        { format: "cells", label: "Copy", title: "Tab-separated, for a spreadsheet" },
        { format: "headers", label: "Copy with column names" },
        {
            format: "rows",
            label: axes.rows.length === 1 ? "Copy row" : "Copy " + countLabel(axes.rows.length, "row"),
            divider: true,
            title: "Every cell of the rows, tab-separated",
        },
        {
            format: "columns",
            label: axes.columns.length === 1 ? "Copy column" : "Copy " + countLabel(axes.columns.length, "column"),
            title: "Every row's cell in the columns, tab-separated",
        },
        { format: "names", label: axes.columns.length === 1 ? "Copy column name" : "Copy column names" },
        { format: "csv", label: "Copy as CSV", divider: true },
        { format: "json", label: "Copy as JSON" },
        {
            format: "sql",
            label: "Copy as SQL INSERT",
            title: source.target
                ? "Into " + source.target
                : "Into table_name: the SQL doesn't say which one table the rows are from",
        },
    ];
    useLayoutEffect(() => {
        const el = menu.current;
        if (!el) return;
        el.showPopover();
        const box = el.getBoundingClientRect();
        el.style.left = String(Math.max(0, Math.min(point.x, window.innerWidth - box.width))) + "px";
        el.style.top = String(Math.max(0, Math.min(point.y, window.innerHeight - box.height))) + "px";
        el.querySelector("button")?.focus({ preventScroll: true });
    }, [point]);
    useEffect(() => {
        const outside = (event: Event) => {
            if (!(event.target instanceof Node) || !menu.current?.contains(event.target)) onClose();
        };
        document.addEventListener("pointerdown", outside, true);
        document.addEventListener("scroll", outside, true);
        window.addEventListener("resize", onClose);
        window.addEventListener("blur", onClose);
        return () => {
            document.removeEventListener("pointerdown", outside, true);
            document.removeEventListener("scroll", outside, true);
            window.removeEventListener("resize", onClose);
            window.removeEventListener("blur", onClose);
        };
    }, [onClose]);
    return (
        <div
            ref={menu}
            data-component="ResultCopyMenu"
            popover="manual"
            role="menu"
            aria-label="Copy the selected cells"
            className={
                surface +
                " uidex:fixed uidex:inset-auto uidex:m-0 uidex:min-w-[14rem] uidex:max-w-[100vw] uidex:max-h-[100dvh] uidex:overflow-auto uidex:border uidex:border-solid uidex:border-line uidex:p-1 uidex:shadow-md"
            }
            onKeyDown={(event) => {
                const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
                const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
                switch (event.key) {
                    case "ArrowDown":
                        buttons[(at + 1) % buttons.length]?.focus();
                        break;
                    case "ArrowUp":
                        buttons[(at + buttons.length - 1) % buttons.length]?.focus();
                        break;
                    case "Home":
                        buttons[0]?.focus();
                        break;
                    case "End":
                        buttons.at(-1)?.focus();
                        break;
                    case "Escape":
                    case "Tab":
                        onClose();
                        break;
                    default:
                        return;
                }
                event.preventDefault();
                event.stopPropagation();
            }}
        >
            {actions.map(({ format, label, title, divider }) => (
                <button
                    key={format}
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    title={title}
                    className={
                        "uidex:flex uidex:w-full uidex:justify-between uidex:gap-4 uidex:px-3 uidex:py-1 uidex:[font:inherit] uidex:text-left uidex:text-ink uidex:bg-surface uidex:border-0 uidex:cursor-pointer uidex:hover:bg-soft uidex:focus:bg-soft " +
                        (divider ? "uidex:[border-top:1px_solid_var(--uidex-color-line)]" : "")
                    }
                    onClick={() => {
                        onClose();
                        onPick(format);
                    }}
                >
                    {label}
                    {format === "cells" && (
                        <span aria-hidden="true" className="uidex:text-muted uidex:font-code">
                            {/Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘C" : "Ctrl+C"}
                        </span>
                    )}
                </button>
            ))}
        </div>
    );
}

export function useResultCopy({ gridRef, ...source }: CopySource & { gridRef: RefObject<HTMLTableElement | null> }) {
    const [point, setPoint] = useState<Point | null>(null);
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
