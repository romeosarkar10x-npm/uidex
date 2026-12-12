import { useLayoutEffect, useId, useRef, useState } from "react";
import { KeyboardIcon } from "../icons.js";
import { IconButton } from "./IconButton.js";

export function ShortcutsTip({ mac }: { mac: boolean }) {
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const panel = useRef<HTMLDListElement>(null);
    const id = useId();
    const mod = mac ? "⌘" : "Ctrl";
    const shortcuts = [
        ["Click", "Select a cell"],
        ["Drag", "Select a rectangle of cells"],
        ["Shift Click", "Select from the last cell to this one"],
        [mod + " Click", "Add or remove a cell"],
        ["Click #", `Select a row; Shift or ${mod} for more`],
        [mod + " Click header", "Select a column; Shift for a run"],
        ["Click # header", "Select every cell"],
        ["Arrows", "Move; with Shift, extend the selection"],
        [mod + " Arrows", "Move to the edge"],
        [mac ? "⌘C" : "Ctrl+C", "Copy, tab-separated"],
        [mac ? "⌘A" : "Ctrl+A", "Select every cell"],
        ["Esc", "Clear the selection"],
        ["Right-click", "More ways to copy"],
    ];
    useLayoutEffect(() => {
        if (!open) return;
        const dismiss = (event: Event) => {
            if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
        };
        const fitAbove = () => {
            const footer = root.current?.parentElement;
            if (!footer || !panel.current) return;
            let top = 0;
            for (let parent = footer.parentElement; parent; parent = parent.parentElement) {
                if (/auto|scroll|hidden|clip/.test(getComputedStyle(parent).overflowY)) {
                    top = Math.max(top, parent.getBoundingClientRect().top + parent.clientTop);
                }
            }
            const available = Math.max(0, footer.getBoundingClientRect().top - top);
            panel.current.style.maxHeight = String(Math.min(window.innerHeight * 0.45, available)) + "px";
        };
        fitAbove();
        window.addEventListener("resize", fitAbove);
        document.addEventListener("scroll", fitAbove, true);
        document.addEventListener("pointerdown", dismiss);
        document.addEventListener("focusin", dismiss);
        return () => {
            window.removeEventListener("resize", fitAbove);
            document.removeEventListener("scroll", fitAbove, true);
            document.removeEventListener("pointerdown", dismiss);
            document.removeEventListener("focusin", dismiss);
        };
    }, [open]);
    return (
        <div
            ref={root}
            data-component="ShortcutsTip"
            className="uidex:flex-none"
            onKeyDown={(e) => {
                if (open && e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    setOpen(false);
                    root.current?.querySelector("button")?.focus({ preventScroll: true });
                }
            }}
        >
            <IconButton
                variant="table"
                label="Selecting and copying cells"
                aria-expanded={open}
                aria-controls={open ? id : undefined}
                onClick={() => {
                    setOpen(!open);
                }}
            >
                <KeyboardIcon />
            </IconButton>
            {open && (
                <dl
                    id={id}
                    ref={panel}
                    tabIndex={0}
                    aria-label="Selection and copy shortcuts"
                    className="uidex:absolute uidex:z-10 uidex:bottom-full uidex:left-0 uidex:m-0 uidex:grid uidex:grid-cols-[max-content_1fr] uidex:gap-x-3 uidex:gap-y-1 uidex:w-max uidex:max-w-[min(26rem,100%)] uidex:max-h-[45vh] uidex:overflow-auto uidex:bg-surface uidex:text-ink uidex:border uidex:border-solid uidex:border-line uidex:p-3 uidex:shadow-md"
                >
                    {shortcuts.map(([keys, description]) => (
                        <div key={keys} className="uidex:contents">
                            <dt className="uidex:font-code">{keys}</dt>
                            <dd className="uidex:m-0">{description}</dd>
                        </div>
                    ))}
                </dl>
            )}
        </div>
    );
}
