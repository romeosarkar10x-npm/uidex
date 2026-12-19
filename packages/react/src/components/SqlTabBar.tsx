import { type Ref, useLayoutEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { CloseIcon, PanelLeftCloseIcon, PanelLeftOpenIcon, PlusIcon } from "../icons.js";
import { tabLabel, type Explorer } from "../store.js";
import { ActionMenu, type MenuPoint } from "./ActionMenu.js";
import { button, field, tableAction } from "./styles.js";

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
    const focusTab = useRef(false);
    useLayoutEffect(() => {
        const button = document.getElementById(prefix + "-tab-" + String(active));
        const strip = button?.closest('[role="tablist"]');
        if (strip && strip.scrollWidth > strip.clientWidth)
            button?.scrollIntoView({ block: "nearest", inline: "nearest" });
        if (focusTab.current) {
            button?.focus();
            focusTab.current = false;
        }
    }, [prefix, active, tabs]);
    function add() {
        focusTab.current = true;
        explorer.addTab();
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
                className={`${button} uidex:relative uidex:z-4 uidex:flex-none uidex:ml-[10px] uidex:mr-[4px]`}
                aria-expanded={sidebar.visible}
                aria-label={sidebar.visible ? "Hide tables" : "Show tables"}
                data-uidex-tip={sidebar.visible ? "Hide tables" : "Show tables"}
                onClick={sidebar.onToggle}
            >
                {sidebar.visible ? <PanelLeftCloseIcon /> : <PanelLeftOpenIcon />}
            </button>
            <div
                ref={(node) => {
                    if (node) node.inert = sidebar.floating;
                }}
                role="tablist"
                aria-label="Workspace tabs"
                className="uidex:flex uidex:h-full uidex:min-w-0 uidex:items-stretch uidex:overflow-x-auto"
            >
                {tabs.map((tab, index) => {
                    const name = tabLabel(names, tab);
                    return (
                        <div
                            key={tab}
                            role="presentation"
                            className={`uidex:group uidex:relative uidex:flex uidex:flex-none uidex:items-center ${tab === active ? "uidex:bg-surface uidex:shadow-[inset_0_-3px_var(--uidex-color-accent)]" : ""}`}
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
                                data-uidex-tip={name}
                                className={`${tableAction} uidex:h-full uidex:max-w-[min(32ch,50vw)] uidex:pl-4 uidex:pr-1 uidex:aria-selected:font-semibold`}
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
                                <span className="uidex:truncate">{name}</span>
                            </button>
                            <button
                                type="button"
                                tabIndex={tab === active ? 0 : -1}
                                className={`${tableAction} uidex:h-[32px] uidex:w-[28px] uidex:p-1 uidex:[@media(hover:hover)_and_(pointer:fine)]:opacity-0 uidex:group-hover:opacity-100 uidex:group-focus-within:opacity-100 uidex:pointer-coarse:h-[44px] uidex:pointer-coarse:w-[44px]`}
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
                className={tableAction}
                disabled={connecting || sidebar.floating}
                aria-label="New SQL tab"
                data-uidex-tip="New SQL tab"
                onClick={add}
            >
                <PlusIcon />
            </button>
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
