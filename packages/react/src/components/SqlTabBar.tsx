import { type Ref, useLayoutEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { CloseIcon, PanelLeftCloseIcon, PanelLeftOpenIcon, PlusIcon } from "../icons.js";
import { tabLabel, type Explorer } from "../store.js";
import { ActionMenu, type MenuPoint } from "./ActionMenu.js";
import { ClosedTabsMenu } from "./ClosedTabsMenu.js";
import { field } from "./styles.js";

const tabButton =
    "uidex:inline-flex uidex:items-center uidex:justify-center uidex:flex-none uidex:rounded-none uidex:border-0 uidex:bg-transparent uidex:[font:inherit] uidex:text-inherit uidex:cursor-pointer uidex:disabled:cursor-default uidex:disabled:opacity-50 uidex:p-0";
const toolButton =
    tabButton +
    " uidex:size-[36px] uidex:pointer-coarse:size-[44px] uidex:enabled:hover:bg-accent/10 uidex:enabled:hover:text-accent";

export interface SidebarToggleProps {
    visible: boolean;
    floating: boolean;
    toggleRef: Ref<HTMLButtonElement>;
    onToggle: () => void;
}

export function SqlTabBar({
    explorer,
    sidebar,
    prefix,
}: {
    explorer: Explorer;
    sidebar: SidebarToggleProps;
    prefix: string;
}) {
    const tabs = useStore(explorer.store, (s) => s.tabs);
    const active = useStore(explorer.store, (s) => s.activeTab);
    const running = useStore(explorer.store, (s) => s.runningTab);
    const connecting = useStore(explorer.store, (s) => s.connecting);
    const closed = useStore(explorer.store, (s) => s.closed);
    const tabNames = useStore(explorer.store, (s) => s.tabNames);
    const dataTabs = useStore(explorer.store, (s) => s.dataTabs);
    const names = { tabNames, dataTabs };
    const [menu, setMenu] = useState<{ tab: number; point: MenuPoint } | null>(null);
    const [renaming, setRenaming] = useState<number | null>(null);
    const renameInput = useRef<HTMLInputElement>(null);
    useLayoutEffect(() => {
        renameInput.current?.focus();
        renameInput.current?.select();
    }, [renaming]);
    const tabId = (tab: number) => prefix + "-tab-" + String(tab);
    const stripRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const strip = stripRef.current;
        if (!strip) return;
        strip.inert = sidebar.floating;
        if (sidebar.floating) return;

        function scrollTabs(this: HTMLDivElement, event: WheelEvent) {
            if (
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey ||
                event.defaultPrevented ||
                Math.abs(event.deltaX) >= Math.abs(event.deltaY)
            )
                return;
            const unit =
                event.deltaMode === WheelEvent.DOM_DELTA_LINE
                    ? 16
                    : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
                      ? this.clientWidth
                      : 1;
            const before = this.scrollLeft;
            this.scrollLeft += event.deltaY * unit;
            // Leave the page free to scroll when the strip fits or reaches an edge.
            if (this.scrollLeft !== before) event.preventDefault();
        }
        strip.addEventListener("wheel", scrollTabs, { passive: false });
        return () => {
            strip.removeEventListener("wheel", scrollTabs);
        };
    }, [sidebar.floating]);
    const focusTab = useRef(false);
    useLayoutEffect(() => {
        const button = document.getElementById(prefix + "-tab-" + String(active));
        const strip = stripRef.current;
        if (strip && strip.scrollWidth > strip.clientWidth)
            button?.parentElement?.scrollIntoView({ block: "nearest", inline: "nearest" });
        if (focusTab.current) {
            button?.focus();
            focusTab.current = false;
        }
    }, [prefix, active, tabs]);
    function add() {
        focusTab.current = true;
        explorer.addTab();
    }
    function reopen(id?: number) {
        focusTab.current = true;
        explorer.reopenTab(id);
    }
    function close(tab: number) {
        focusTab.current = true;
        explorer.closeTab(tab);
    }
    return (
        <header
            data-component="SqlTabBar"
            className="uidex:flex uidex:h-[54px] uidex:flex-none uidex:items-center uidex:bg-soft uidex:[border-bottom:1px_solid_var(--uidex-color-line)]"
        >
            <button
                type="button"
                ref={sidebar.toggleRef}
                className={`${toolButton} uidex:relative uidex:z-4 uidex:mx-1`}
                aria-expanded={sidebar.visible}
                aria-label={sidebar.visible ? "Hide tables" : "Show tables"}
                data-uidex-tip={sidebar.visible ? "Hide tables" : "Show tables"}
                onClick={sidebar.onToggle}
            >
                {sidebar.visible ? <PanelLeftCloseIcon /> : <PanelLeftOpenIcon />}
            </button>
            <div
                ref={stripRef}
                role="tablist"
                aria-label="Workspace tabs"
                className="uidex:flex uidex:h-full uidex:min-w-0 uidex:items-stretch uidex:overflow-x-auto uidex:[border-left:1px_solid_var(--uidex-color-line)]"
            >
                {tabs.map((tab, index) => {
                    const name = tabLabel(names, tab);
                    return (
                        <div
                            key={tab}
                            role="presentation"
                            className={`uidex:relative uidex:flex uidex:flex-none uidex:items-center uidex:[border-right:1px_solid_var(--uidex-color-line)] uidex:motion-safe:transition-colors uidex:motion-safe:duration-100 ${tab === active ? "uidex:bg-surface uidex:text-accent uidex:shadow-[inset_0_-3px_var(--uidex-color-accent)]" : "uidex:text-muted uidex:hover:bg-accent/10 uidex:hover:text-ink"}`}
                            onContextMenu={(event) => {
                                if (renaming === tab) return;
                                event.preventDefault();
                                setMenu({ tab, point: { x: event.clientX, y: event.clientY } });
                            }}
                        >
                            <button
                                id={tabId(tab)}
                                type="button"
                                role="tab"
                                tabIndex={tab === active ? 0 : -1}
                                aria-selected={tab === active}
                                aria-controls={prefix + "-panel"}
                                aria-haspopup="menu"
                                aria-expanded={menu?.tab === tab}
                                className={`${tabButton} uidex:h-full uidex:max-w-[min(32ch,50vw)] uidex:pl-3 uidex:pr-1 uidex:font-medium`}
                                onClick={() => {
                                    explorer.selectTab(tab);
                                }}
                                onKeyDown={(event) => {
                                    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
                                        event.preventDefault();
                                        const rect = event.currentTarget.getBoundingClientRect();
                                        setMenu({ tab, point: { x: rect.left, y: rect.bottom } });
                                        return;
                                    }
                                    if (event.key === "Delete" && tab !== running && !connecting) {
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
                                <span data-uidex-tip="" className="uidex:truncate">
                                    {name}
                                </span>
                            </button>
                            <button
                                type="button"
                                tabIndex={tab === active ? 0 : -1}
                                className={`${tabButton} uidex:size-[28px] uidex:mr-1 uidex:enabled:hover:bg-ink/10 uidex:enabled:hover:text-ink uidex:pointer-coarse:h-[44px] uidex:pointer-coarse:w-[44px]`}
                                aria-label={`Close ${name}`}
                                data-uidex-tip={`Close ${name}`}
                                disabled={connecting || tab === running}
                                onClick={() => {
                                    close(tab);
                                }}
                            >
                                <CloseIcon />
                            </button>
                            {renaming === tab && (
                                <input
                                    aria-label="Tab name"
                                    defaultValue={name}
                                    ref={renameInput}
                                    className={`${field} uidex:absolute uidex:inset-x-0 uidex:w-full uidex:px-1`}
                                    onBlur={(event) => {
                                        if (event.currentTarget.value !== name)
                                            explorer.renameTab(tab, event.currentTarget.value);
                                        setRenaming(null);
                                    }}
                                    onKeyDown={(event) => {
                                        if (
                                            event.nativeEvent.isComposing ||
                                            (event.key !== "Enter" && event.key !== "Escape")
                                        )
                                            return;
                                        event.preventDefault();
                                        event.stopPropagation();
                                        if (event.key === "Escape") event.currentTarget.value = name;
                                        document.getElementById(tabId(tab))?.focus();
                                    }}
                                />
                            )}
                        </div>
                    );
                })}
            </div>
            <button
                type="button"
                className={toolButton}
                disabled={connecting || sidebar.floating}
                aria-label="New SQL tab"
                data-uidex-tip="New SQL tab"
                onClick={add}
            >
                <PlusIcon />
            </button>
            <ClosedTabsMenu
                key={closed.length ? "history" : "empty"}
                closed={closed}
                disabled={connecting || sidebar.floating}
                onReopen={reopen}
                className={toolButton}
            />
            {menu && tabs.includes(menu.tab) && (
                <ActionMenu
                    point={menu.point}
                    label={tabLabel(names, menu.tab) + " actions"}
                    actions={[
                        { value: "close", label: "Close tab", disabled: connecting || menu.tab === running },
                        { value: "rename", label: "Rename tab", disabled: connecting },
                        {
                            value: "others",
                            label: "Close other tabs",
                            disabled: connecting || !tabs.some((id) => id !== menu.tab && id !== running),
                        },
                        { value: "new", label: "New tab", divider: true, disabled: connecting },
                        { value: "reopen", label: "Reopen closed tab", disabled: connecting || !closed.length },
                    ]}
                    onClose={() => {
                        setMenu(null);
                        document.getElementById(tabId(menu.tab))?.focus({ preventScroll: true });
                    }}
                    onPick={(action) => {
                        switch (action) {
                            case "close":
                                close(menu.tab);
                                break;
                            case "rename":
                                setRenaming(menu.tab);
                                break;
                            case "others":
                                focusTab.current = true;
                                explorer.closeOtherTabs(menu.tab);
                                break;
                            case "reopen":
                                reopen();
                                break;
                            case "new":
                                add();
                                break;
                        }
                    }}
                />
            )}
        </header>
    );
}
