import { PanelResizeHandle } from "./PanelResizeHandle.js";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import type { Explorer } from "../store.js";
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
type LayoutProps = SidebarProps & { explorer: Explorer; compound?: boolean; children: ReactNode };

function useLayout({ explorer, initialSidebar, onSidebarChange, compound }: LayoutProps) {
    const [hasSidebar, setHasSidebar] = useState(!compound);
    const [hasWorkspace, setHasWorkspace] = useState(!compound);
    const root = useRef<HTMLDivElement>(null);
    const toggle = useRef<HTMLButtonElement>(null);
    const widthRef = useRef(clamp(initialSidebar?.width ?? 288));
    const [width, setWidth] = useState(widthRef.current);
    const [open, setOpen] = useState(initialSidebar?.open ?? true);
    const [narrow, setNarrow] = useState(false);
    const [drawerOpen, float] = useState(false);
    const floating = hasSidebar && hasWorkspace && drawerOpen;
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
    return {
        explorer,
        root,
        hasSidebar,
        setHasSidebar,
        hasWorkspace,
        setHasWorkspace,
        width,
        narrow,
        floating,
        visible,
        dismiss,
        resize,
        commitWidth: () => {
            resize(widthRef.current, true);
        },
        close: () => {
            if (!narrow) {
                setOpen(false);
                onSidebarChange?.({ open: false, width: widthRef.current });
            }
            dismiss();
        },
        sidebar: {
            visible,
            floating,
            toggleRef: toggle,
            onToggle: () => {
                if (narrow) float(!floating);
                else {
                    setOpen(!open);
                    onSidebarChange?.({ open: !open, width });
                }
            },
        },
    };
}

const LayoutContext = createContext<ReturnType<typeof useLayout> | null>(null);

function useExplorerLayout() {
    const context = useContext(LayoutContext);
    if (!context) throw new Error("Render explorer parts inside DatabaseExplorer.Root.");
    return context;
}

export function useExplorer(): Explorer {
    return useExplorerLayout().explorer;
}

export function SidebarLayout(props: LayoutProps) {
    const layout = useLayout(props);
    const { root, floating, dismiss } = layout;
    return (
        <LayoutContext.Provider value={layout}>
            <div
                data-component="SidebarLayout"
                className={`uidex:relative uidex:min-w-0 uidex:overflow-hidden uidex:h-[clamp(25rem,68vh,48rem)] ${props.compound ? "uidex:grid uidex:grid-cols-[auto_minmax(0,1fr)] uidex:grid-rows-[auto_minmax(0,1fr)]" : "uidex:flex"}`}
                ref={root}
                onKeyDown={(e) => {
                    if (floating && e.key === "Escape") {
                        e.preventDefault();
                        e.stopPropagation();
                        dismiss();
                    }
                }}
            >
                {props.compound ? (
                    props.children
                ) : (
                    <>
                        <Sidebar />
                        <Workspace>{() => props.children}</Workspace>
                    </>
                )}
            </div>
        </LayoutContext.Provider>
    );
}

export function Sidebar() {
    const {
        explorer,
        hasWorkspace,
        setHasSidebar,
        width,
        narrow,
        floating,
        visible,
        dismiss,
        resize,
        commitWidth,
        close,
    } = useExplorerLayout();
    const drag = useRef<{ x: number; width: number } | null>(null);
    const [dragging, setDragging] = useState(false);
    function endDrag() {
        if (drag.current) {
            drag.current = null;
            setDragging(false);
            commitWidth();
        }
    }
    const connectionId = useStore(explorer.store, (s) => s.connection?.connectionId);
    useLayoutEffect(() => {
        setHasSidebar(true);
        return () => {
            setHasSidebar(false);
        };
    }, [setHasSidebar]);
    const tables = (
        <TableList
            key={connectionId ?? "closed"}
            explorer={explorer}
            onOpenTab={() => {
                if (floating) dismiss();
            }}
        />
    );
    if (!hasWorkspace)
        return (
            <div data-component="Sidebar" className="uidex:row-start-2 uidex:col-span-full uidex:min-h-0 uidex:bg-soft">
                {tables}
            </div>
        );
    return (
        <div data-component="Sidebar" className="uidex:contents">
            {floating && (
                <button
                    type="button"
                    className="uidex:absolute uidex:row-start-2 uidex:col-span-full uidex:inset-0 uidex:z-2 uidex:border-0 uidex:bg-[#172f4255] uidex:cursor-pointer"
                    aria-label="Dismiss tables"
                    tabIndex={-1}
                    onClick={dismiss}
                />
            )}
            <div
                className={
                    "uidex:flex-none uidex:row-start-2 uidex:col-start-1 uidex:max-w-[50cqw]" +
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
                    "uidex:flex-none uidex:row-start-2 uidex:col-span-full uidex:bg-soft uidex:absolute uidex:inset-y-0 uidex:left-0 uidex:z-3 uidex:aria-hidden:translate-x-[calc(-100%_-_8px)] uidex:aria-hidden:pointer-events-none",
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
                {tables}
                <PanelResizeHandle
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
                        close();
                    }}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onLostPointerCapture={endDrag}
                />
            </div>
        </div>
    );
}

export function Workspace({ children }: { children?: (explorer: Explorer) => ReactNode }) {
    const { explorer, sidebar, hasSidebar, setHasWorkspace } = useExplorerLayout();
    useLayoutEffect(() => {
        setHasWorkspace(true);
        return () => {
            setHasWorkspace(false);
        };
    }, [setHasWorkspace]);
    return (
        <div data-component="Workspace" className="uidex:contents">
            <SqlWorkspace explorer={explorer} sidebar={hasSidebar ? sidebar : null}>
                {children?.(explorer)}
            </SqlWorkspace>
        </div>
    );
}
