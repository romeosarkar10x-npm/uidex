import { preventBrowserMenu } from "./preventBrowserMenu.js";
import {
    SettingsContext,
    explorerStyle,
    useExplorerTheme,
    useExplorerSettings,
    type SettingsProps,
} from "../settings.js";
import { useOverlayScrollbars } from "./useOverlayScrollbars.js";
import { Tooltip } from "./Tooltip.js";
import { surface } from "./styles.js";
import { StatusNote } from "./StatusNote.js";
import { useEffect, useMemo, useRef, type ComponentProps, type ReactNode } from "react";
import { useStore } from "zustand";
import type { AccessMode } from "@uidex-kit/protocol";
import type { DatabaseClient } from "@uidex-kit/client";
import { createExplorer, type Explorer } from "../store.js";
import type { DraftOptions } from "../drafts.js";
import { ConnectionBar, modeLabels } from "./ConnectionBar.js";
import { SidebarLayout, Sidebar, Workspace, useExplorer, type SidebarProps } from "./SidebarLayout.js";
/** Each mounted explorer needs its own client session. The host owns the client's transport. */
export interface DatabaseExplorerProps extends SidebarProps, DraftOptions, SettingsProps {
    showSettingsButton?: boolean;
    client: DatabaseClient;
    initialSql?: string;
    /** Fill the height allocated by the host. */
    fillHeight?: boolean;
    /** Compose the SQL panel using this mount’s connected explorer. */
    children?: (explorer: Explorer) => ReactNode;
}

export interface DatabaseExplorerRootProps extends Omit<DatabaseExplorerProps, "children" | "showSettingsButton"> {
    /** Open only profiles that offer this mode. Omit to allow mode switching. */
    mode?: AccessMode;
    children: ReactNode;
}

function useExplorerSession({
    client,
    initialSql = "",
    draftStorageKey,
    onSqlChange,
    mode,
}: DraftOptions & { client: DatabaseClient; initialSql?: string; mode?: AccessMode }) {
    const save = useRef(onSqlChange);
    save.current = onSqlChange;
    const explorer = useMemo(
        () =>
            createExplorer(client, initialSql, {
                ...(mode && { mode }),
                ...(draftStorageKey ? { draftStorageKey } : {}),
                onSqlChange: (...args) => save.current?.(...args),
            }),
        [client, initialSql, draftStorageKey, mode],
    );
    useEffect(() => explorer.start(), [explorer]);
    return explorer;
}

export const DatabaseExplorer = Object.assign(
    function DatabaseExplorer(props: DatabaseExplorerProps) {
        const explorer = useExplorerSession(props);
        return (
            <div data-component="DatabaseExplorer" className="uidex:contents">
                <DatabaseExplorerView {...props} explorer={explorer} />
            </div>
        );
    },
    { Root, ConnectionBar: ExplorerConnectionBar, Sidebar, Workspace },
);

function ExplorerConnectionBar(props: Omit<ComponentProps<typeof ConnectionBar>, "explorer">) {
    const explorer = useExplorer();
    return (
        <div data-component="ExplorerConnectionBar" className="uidex:col-span-full uidex:row-start-1 uidex:min-w-0">
            <ConnectionBar {...props} explorer={explorer} />
        </div>
    );
}

function Root(props: DatabaseExplorerRootProps) {
    const explorer = useExplorerSession(props);
    const { preferences, frame } = useExplorerFrame(props);
    return (
        <SettingsContext.Provider value={preferences}>
            <div data-component="Root" {...frame}>
                <Tooltip />
                <ExplorerMessages explorer={explorer} />
                <SidebarLayout {...props} explorer={explorer} compound>
                    {props.children}
                </SidebarLayout>
            </div>
        </SettingsContext.Provider>
    );
}

/** Render an explorer whose host manages the lifetime of its session. */
export function DatabaseExplorerView({
    explorer,
    fillHeight = false,
    showConnectionBar = true,
    showSettingsButton = true,
    settings,
    onSettingsChange,
    autoFocusEditor = false,
    profileLabel,
    lockWhileRunning = false,
    children,
    ...sidebar
}: SidebarProps &
    SettingsProps & {
        showSettingsButton?: boolean;
        explorer: Explorer;
        fillHeight?: boolean;
        showConnectionBar?: boolean;
        autoFocusEditor?: boolean;
        profileLabel?: string;
        lockWhileRunning?: boolean;
        children?: ((explorer: Explorer) => ReactNode) | undefined;
    }) {
    const { preferences, frame } = useExplorerFrame({ settings, onSettingsChange, fillHeight });
    const root = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!autoFocusEditor || document.activeElement !== document.body) return;
        root.current
            ?.querySelector<HTMLElement>('[data-component="SqlEditor"] [contenteditable="true"]')
            ?.focus({ preventScroll: true });
    }, [autoFocusEditor, explorer]);
    return (
        <SettingsContext.Provider value={preferences}>
            <div data-component="DatabaseExplorerView" {...frame} ref={root}>
                <Tooltip />
                {showConnectionBar && (
                    <ConnectionBar
                        showSettingsButton={showSettingsButton}
                        explorer={explorer}
                        profileLabel={profileLabel}
                        lockWhileRunning={lockWhileRunning}
                    />
                )}
                <ExplorerMessages explorer={explorer} />
                <SidebarLayout explorer={explorer} {...sidebar}>
                    {children?.(explorer)}
                </SidebarLayout>
            </div>
        </SettingsContext.Provider>
    );
}

function useExplorerFrame({ settings, onSettingsChange, fillHeight }: SettingsProps & { fillHeight?: boolean }) {
    useOverlayScrollbars();
    const preferences = useExplorerSettings({ settings, onSettingsChange });
    const theme = useExplorerTheme(preferences.settings.theme);
    return {
        preferences,
        frame: {
            "data-uidex-theme": theme,
            style: explorerStyle(preferences.settings),
            onContextMenu: preventBrowserMenu,
            className: `${surface} ${fillHeight ? "uidex:h-full uidex:flex uidex:flex-col uidex:flex-1 uidex:min-h-0 uidex:[&>[data-component=SidebarLayout]]:flex-1 uidex:[&>[data-component=SidebarLayout]]:min-h-0" : ""} uidex:w-full uidex:min-w-0 uidex:overflow-hidden uidex:@container uidex:border uidex:border-solid uidex:border-line`,
        },
    };
}

function ExplorerMessages({ explorer }: { explorer: Explorer }) {
    const notice = useStore(explorer.store, (s) => s.notice);
    const unavailable = useStore(explorer.store, (s) => s.unavailableMode);
    if (!notice && !unavailable) return null;
    return (
        <div data-component="ExplorerMessages" className="uidex:contents">
            {notice && <StatusNote>{notice}</StatusNote>}
            {unavailable && (
                <p role="alert" className="uidex:m-0 uidex:bg-error-bg uidex:text-error uidex:p-3">
                    {modeLabels[unavailable]} is unavailable for this connection. The explorer is disconnected.
                </p>
            )}
        </div>
    );
}
