import { button } from "./styles.js";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import type { Explorer } from "../store.js";
import { PanelLeftCloseIcon, PanelLeftOpenIcon } from "../icons.js";
import { SqlWorkspace } from "./SqlWorkspace.js";
import { TableList } from "./TableList.js";
export interface SidebarState {
    open: boolean;
    width: number;
}
export interface SidebarProps {
    initialSidebar?: SidebarState;
    onSidebarChange?: (value: SidebarState) => void;
}

const clamp = (n: number) => Math.min(560, Math.max(200, Math.round(Number.isFinite(n) ? n : 288)));
export function SidebarLayout({
    explorer,
    children,
    initialSidebar,
    onSidebarChange,
}: { explorer: Explorer; children: ReactNode } & SidebarProps) {
    const root = useRef<HTMLDivElement>(null);
    const toggle = useRef<HTMLButtonElement>(null);
    const drag = useRef<{ x: number; width: number } | null>(null);
    const widthRef = useRef(clamp(initialSidebar?.width ?? 288));
    const [width, setWidth] = useState(widthRef.current);
    const [dragging, setDragging] = useState(false);
    const [open, setOpen] = useState(initialSidebar?.open ?? true);
    const [narrow, setNarrow] = useState(false);
    const [floating, float] = useState(false);
    const connectionId = useStore(explorer.store, (s) => s.connection?.connectionId);
    useEffect(() => {
        const node = root.current;
        if (!node || typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(([entry]) => {
            if (entry) {
                const small = entry.contentRect.width < 768;
                setNarrow(small);
                if (!small) float(false);
            }
        });
        observer.observe(node);
        return () => {
            observer.disconnect();
        };
    }, []);
    const visible = narrow ? floating : open;
    const dismiss = () => {
        float(false);
        toggle.current?.focus();
    };
    const resize = (n: number, commit: boolean) => {
        widthRef.current = clamp(n);
        setWidth(widthRef.current);
        if (commit) onSidebarChange?.({ open, width: widthRef.current });
    };
    function endDrag() {
        if (drag.current) {
            drag.current = null;
            setDragging(false);
            resize(widthRef.current, true);
        }
    }
    return (
        <div
            data-component="SidebarLayout"
            className="uidex:flex uidex:relative uidex:min-w-0 uidex:overflow-hidden uidex:h-[clamp(25rem,68vh,48rem)]"
            ref={root}
            onKeyDown={(e) => {
                if (floating && e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    dismiss();
                }
            }}
        >
            <button
                type="button"
                ref={toggle}
                className={`${button} uidex:absolute uidex:z-4 uidex:top-[10px] uidex:left-[10px]`}
                aria-expanded={visible}
                data-uidex-tip={visible ? "Hide tables" : "Show tables"}
                aria-label={visible ? "Hide tables" : "Show tables"}
                onClick={() => {
                    if (narrow) float(!floating);
                    else {
                        setOpen(!open);
                        onSidebarChange?.({ open: !open, width });
                    }
                }}
            >
                {visible ? <PanelLeftCloseIcon /> : <PanelLeftOpenIcon />}
            </button>
            {floating && (
                <button
                    type="button"
                    className="uidex:absolute uidex:inset-0 uidex:z-2 uidex:border-0 uidex:bg-[#172f4255] uidex:cursor-pointer"
                    aria-label="Dismiss tables"
                    tabIndex={-1}
                    onClick={dismiss}
                />
            )}
            <div
                className={
                    "uidex:flex-none uidex:max-w-1/2" +
                    " " +
                    (dragging
                        ? ""
                        : "uidex:motion-safe:transition-[width] uidex:motion-safe:duration-[180ms] uidex:motion-safe:ease-out")
                }
                aria-hidden="true"
                style={{ width: visible && !narrow ? width : 0 }}
            />
            <div
                className={[
                    "uidex:flex-none uidex:bg-soft uidex:absolute uidex:inset-y-0 uidex:left-0 uidex:z-3 uidex:aria-hidden:translate-x-[calc(-100%_-_8px)] uidex:aria-hidden:pointer-events-none uidex:[border-right:1px_solid_var(--uidex-color-line)]",
                    narrow ? "uidex:max-w-[calc(100%_-_38px)] uidex:shadow-[4px_0_12px_#14232c22]" : "uidex:max-w-1/2",
                    !dragging &&
                        "uidex:motion-safe:transition-transform uidex:motion-safe:duration-[180ms] uidex:motion-safe:ease-out",
                ]
                    .filter(Boolean)
                    .join(" ")}
                aria-hidden={!visible}
                ref={(node) => {
                    if (node) node.inert = !visible;
                }}
                style={{ width }}
            >
                <TableList
                    key={connectionId ?? "closed"}
                    explorer={explorer}
                    onOpenTab={() => {
                        if (floating) dismiss();
                    }}
                />
                <div
                    className="uidex:absolute uidex:right-[-4px] uidex:inset-y-0 uidex:w-[8px] uidex:cursor-col-resize uidex:touch-none uidex:z-3 uidex:hover:bg-[#17615140] uidex:focus-visible:bg-[#17615140]"
                    role="separator"
                    tabIndex={0}
                    aria-label="Resize the tables"
                    aria-orientation="vertical"
                    aria-valuenow={width}
                    aria-valuemin={200}
                    aria-valuemax={560}
                    data-uidex-tip="Drag left to close, double-click to reset width"
                    onDoubleClick={() => {
                        resize(288, true);
                    }}
                    onKeyDown={(e) => {
                        const step = e.shiftKey ? 64 : 16;
                        const values: Record<string, number> = {
                            ArrowLeft: width - step,
                            ArrowRight: width + step,
                            Home: 200,
                            End: 560,
                        };
                        const target = values[e.key];
                        if (target !== undefined) {
                            e.preventDefault();
                            resize(target, true);
                        }
                    }}
                    onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.preventDefault();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        drag.current = { x: e.clientX, width: e.currentTarget.parentElement?.offsetWidth ?? width };
                        setDragging(true);
                    }}
                    onPointerMove={(e) => {
                        if (!drag.current) return;
                        const next = drag.current.width + e.clientX - drag.current.x;
                        if (next >= 140) {
                            resize(next, false);
                            return;
                        }
                        // Keep the pre-drag width for reopening, even after reaching the minimum.
                        resize(drag.current.width, false);
                        drag.current = null;
                        setDragging(false);
                        e.currentTarget.releasePointerCapture(e.pointerId);
                        if (narrow) dismiss();
                        else {
                            setOpen(false);
                            onSidebarChange?.({ open: false, width: widthRef.current });
                            toggle.current?.focus();
                        }
                    }}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onLostPointerCapture={endDrag}
                />
            </div>
            <SqlWorkspace explorer={explorer} sidebarDocked={visible && !narrow} sidebarFloating={floating}>
                {children}
            </SqlWorkspace>
        </div>
    );
}
