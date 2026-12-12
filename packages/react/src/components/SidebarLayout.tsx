import { useEffect, useRef, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import type { Explorer } from "../store.js";
import { PanelLeftCloseIcon, PanelLeftOpenIcon } from "../icons.js";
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
            className={"ux-layout" + (narrow ? " ux-narrow" : "") + (dragging ? " ux-dragging" : "")}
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
                className="ux-toggle"
                aria-expanded={visible}
                title={visible ? "Hide tables" : "Show tables"}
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
                    className="ux-shade"
                    aria-label="Dismiss tables"
                    tabIndex={-1}
                    onClick={dismiss}
                />
            )}
            <div className="ux-sidebar-spacer" aria-hidden="true" style={{ width: visible && !narrow ? width : 0 }} />
            <div
                className="ux-sidebar"
                aria-hidden={!visible}
                ref={(node) => {
                    if (node) node.inert = !visible;
                }}
                style={{ width }}
            >
                <TableList
                    key={connectionId ?? "closed"}
                    explorer={explorer}
                    onPick={() => {
                        if (floating) dismiss();
                    }}
                />
                <div
                    className="ux-resizer"
                    role="separator"
                    tabIndex={0}
                    aria-label="Resize the tables"
                    aria-orientation="vertical"
                    aria-valuenow={width}
                    aria-valuemin={200}
                    aria-valuemax={560}
                    title="Drag to resize, double-click to reset"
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
                        drag.current = { x: e.clientX, width };
                        setDragging(true);
                    }}
                    onPointerMove={(e) => {
                        if (drag.current) resize(drag.current.width + e.clientX - drag.current.x, false);
                    }}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onLostPointerCapture={endDrag}
                />
            </div>
            <div
                className={"ux-console" + (visible && !narrow ? "" : " ux-offset")}
                ref={(node) => {
                    if (node) node.inert = floating;
                }}
            >
                {children}
            </div>
        </div>
    );
}
