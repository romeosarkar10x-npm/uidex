import { ResultToolbarSlot } from "./resultToolbarSlot.js";
import { useId, useRef, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import type { Explorer } from "../store.js";
import { DataTab } from "./DataTab.js";
import { SqlTabBar } from "./SqlTabBar.js";
import { Results } from "./Results.js";
import { SqlEditor } from "./SqlEditor.js";

interface SqlWorkspaceProps {
    explorer: Explorer;
    sidebarDocked: boolean;
    sidebarFloating: boolean;
    children?: ReactNode;
}

export function SqlWorkspace({ explorer, sidebarDocked, sidebarFloating, children }: SqlWorkspaceProps) {
    const active = useStore(explorer.store, (s) => s.activeTab);
    const isData = useStore(explorer.store, (s) => s.dataTabs.has(s.activeTab));
    const profile = useStore(explorer.store, (s) => s.profile);
    const [element, attach] = useState<HTMLDivElement | null>(null);
    const prefix = useId();
    return (
        <div
            data-component="SqlWorkspace"
            className="uidex:flex uidex:min-w-0 uidex:flex-col uidex:flex-1"
            ref={(node) => {
                if (node) node.inert = sidebarFloating;
            }}
        >
            <SqlTabBar key={profile} explorer={explorer} sidebarDocked={sidebarDocked} prefix={prefix} />
            <section
                id={prefix + "-panel"}
                role="tabpanel"
                aria-labelledby={prefix + "-tab-" + String(active)}
                className="uidex:flex-1 uidex:min-h-0 uidex:overflow-auto uidex:[container-type:size]"
            >
                {children === undefined ? (
                    <ResultToolbarSlot.Provider value={{ element, attach }}>
                        <EditorSplit explorer={explorer} hidden={isData} />
                    </ResultToolbarSlot.Provider>
                ) : (
                    !isData && <div key={active}>{children}</div>
                )}
                {isData && <DataTab key={active} explorer={explorer} />}
            </section>
        </div>
    );
}

function EditorSplit({ explorer, hidden }: { explorer: Explorer; hidden: boolean }) {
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
            className={hidden ? "uidex:hidden" : "uidex:flex uidex:h-full uidex:min-h-[17rem] uidex:flex-col"}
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
                data-uidex-tip="Drag to resize the editor, double-click to reset"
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
                {!hidden && <Results key={active} explorer={explorer} />}
            </div>
        </div>
    );
}
