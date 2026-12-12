import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import { CloseIcon, PlusIcon } from "../icons.js";
import type { Explorer } from "../store.js";
import { Results } from "./Results.js";
import { SqlEditor } from "./SqlEditor.js";
import { tableAction } from "./styles.js";

interface SqlWorkspaceProps {
    explorer: Explorer;
    sidebarDocked: boolean;
    sidebarFloating: boolean;
    children?: ReactNode;
}

export function SqlWorkspace({ explorer, sidebarDocked, sidebarFloating, children }: SqlWorkspaceProps) {
    const tabs = useStore(explorer.store, (s) => s.tabs);
    const active = useStore(explorer.store, (s) => s.activeTab);
    const running = useStore(explorer.store, (s) => s.runningTab);
    const connecting = useStore(explorer.store, (s) => s.connecting);
    const prefix = useId();
    const tabId = (tab: number) => prefix + "-tab-" + String(tab);
    const focusTab = useRef(false);
    useLayoutEffect(() => {
        if (focusTab.current) {
            document.getElementById(prefix + "-tab-" + String(active))?.focus();
            focusTab.current = false;
        }
    }, [prefix, active]);
    function close(tab: number) {
        focusTab.current = true;
        explorer.closeTab(tab);
    }
    return (
        <div
            data-component="SqlWorkspace"
            className="uidex:flex uidex:min-w-0 uidex:flex-col uidex:flex-1"
            ref={(node) => {
                if (node) node.inert = sidebarFloating;
            }}
        >
            <header
                className={`uidex:flex uidex:h-[54px] uidex:flex-none uidex:items-center uidex:bg-soft uidex:[border-bottom:1px_solid_var(--uidex-color-line)] ${sidebarDocked ? "" : "uidex:pl-[52px]"}`}
            >
                <div
                    role="tablist"
                    aria-label="SQL editors"
                    className="uidex:flex uidex:h-full uidex:min-w-0 uidex:items-stretch uidex:overflow-x-auto"
                >
                    {tabs.map((tab, index) => (
                        <button
                            key={tab}
                            id={tabId(tab)}
                            type="button"
                            role="tab"
                            tabIndex={tab === active ? 0 : -1}
                            aria-selected={tab === active}
                            aria-controls={prefix + "-panel"}
                            className={`${tableAction} uidex:flex-none uidex:whitespace-nowrap uidex:px-[16px] uidex:aria-selected:bg-surface uidex:aria-selected:font-semibold uidex:aria-selected:shadow-[inset_0_-3px_var(--uidex-color-accent)]`}
                            onClick={() => {
                                explorer.selectTab(tab);
                            }}
                            onKeyDown={(event) => {
                                if (event.key === "Delete" && tabs.length > 1 && tab !== running) {
                                    event.preventDefault();
                                    close(tab);
                                    return;
                                }
                                const target = {
                                    ArrowRight: (index + 1) % tabs.length,
                                    ArrowLeft: (index + tabs.length - 1) % tabs.length,
                                    Home: 0,
                                    End: tabs.length - 1,
                                }[event.key];
                                if (target === undefined) return;
                                event.preventDefault();
                                const id = tabs[target] ?? active;
                                explorer.selectTab(id);
                                document.getElementById(tabId(id))?.focus();
                            }}
                        >
                            SQL {tab}
                        </button>
                    ))}
                </div>
                <button
                    type="button"
                    className={tableAction}
                    disabled={connecting}
                    aria-label="New SQL tab"
                    title="New SQL tab"
                    onClick={() => {
                        focusTab.current = true;
                        explorer.addTab();
                    }}
                >
                    <PlusIcon />
                </button>
                {tabs.length > 1 && (
                    <button
                        type="button"
                        className={tableAction}
                        aria-label={`Close SQL ${String(active)}`}
                        title={`Close SQL ${String(active)}`}
                        disabled={active === running}
                        onClick={() => {
                            close(active);
                        }}
                    >
                        <CloseIcon />
                    </button>
                )}
            </header>
            <section
                id={prefix + "-panel"}
                role="tabpanel"
                aria-labelledby={tabId(active)}
                className="uidex:flex-1 uidex:min-h-0 uidex:overflow-auto uidex:[container-type:size]"
            >
                {children === undefined ? <EditorSplit explorer={explorer} /> : <div key={active}>{children}</div>}
            </section>
        </div>
    );
}

function EditorSplit({ explorer }: { explorer: Explorer }) {
    const root = useRef<HTMLDivElement>(null);
    const drag = useRef<{ y: number; height: number; start: number } | null>(null);
    const [percent, setPercent] = useState(48);
    const active = useStore(explorer.store, (s) => s.activeTab);
    const editorId = useId();
    const resize = (value: number) => {
        setPercent(Math.max(30, Math.min(80, Math.round(value))));
    };
    return (
        <div
            data-component="EditorSplit"
            ref={root}
            className="uidex:flex uidex:h-full uidex:min-h-[17rem] uidex:flex-col"
        >
            <div
                id={editorId}
                style={{ flexBasis: String(percent) + "%" }}
                className="uidex:flex uidex:flex-none uidex:min-h-min uidex:flex-col"
            >
                <SqlEditor explorer={explorer} fillHeight />
            </div>
            <div
                role="separator"
                tabIndex={0}
                aria-label="Resize SQL editor"
                aria-controls={editorId}
                aria-orientation="horizontal"
                aria-valuemin={30}
                aria-valuemax={80}
                aria-valuenow={percent}
                aria-valuetext={String(percent) + "% editor height"}
                title="Drag to resize the editor, double-click to reset"
                className="uidex:flex uidex:h-[10px] uidex:flex-none uidex:items-center uidex:justify-center uidex:touch-none uidex:cursor-row-resize uidex:bg-soft uidex:[border-bottom:1px_solid_var(--uidex-color-line)] uidex:hover:bg-[#d7e8e3] uidex:focus-visible:bg-[#d7e8e3]"
                onDoubleClick={() => {
                    resize(48);
                }}
                onKeyDown={(event) => {
                    const step = event.shiftKey ? 10 : 2;
                    const target = { ArrowUp: percent - step, ArrowDown: percent + step, Home: 30, End: 80 }[event.key];
                    if (target !== undefined) {
                        event.preventDefault();
                        resize(target);
                    }
                }}
                onPointerDown={(event) => {
                    const height = root.current?.getBoundingClientRect().height;
                    if (!height || event.button !== 0) return;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    drag.current = { y: event.clientY, height, start: percent };
                }}
                onPointerMove={(event) => {
                    if (drag.current)
                        resize(drag.current.start + (100 * (event.clientY - drag.current.y)) / drag.current.height);
                }}
                onLostPointerCapture={() => {
                    drag.current = null;
                }}
            >
                <span aria-hidden="true" className="uidex:w-[32px] uidex:h-[2px] uidex:bg-muted" />
            </div>
            <div className="uidex:min-h-0 uidex:flex-1 uidex:overflow-auto">
                <Results key={active} explorer={explorer} />
            </div>
        </div>
    );
}
