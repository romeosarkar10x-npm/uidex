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
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useStore } from "zustand";
import type { DatabaseClient } from "@uidex-kit/client";
import { createExplorer, type Explorer } from "../store.js";
import type { DraftOptions } from "../drafts.js";
import { ConnectionBar } from "./ConnectionBar.js";
import { SidebarLayout, type SidebarProps } from "./SidebarLayout.js";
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

export function DatabaseExplorer({
    client,
    initialSql = "",
    draftStorageKey,
    onSqlChange,
    children,
    ...sidebar
}: DatabaseExplorerProps) {
    const save = useRef(onSqlChange);
    save.current = onSqlChange;
    const explorer = useMemo(
        () =>
            createExplorer(client, initialSql, {
                ...(draftStorageKey ? { draftStorageKey } : {}),
                onSqlChange: (...args) => save.current?.(...args),
            }),
        [client, initialSql, draftStorageKey],
    );
    useEffect(() => explorer.start(), [explorer]);
    return (
        <div data-component="DatabaseExplorer" className="uidex:contents">
            <DatabaseExplorerView explorer={explorer} {...sidebar}>
                {children}
            </DatabaseExplorerView>
        </div>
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
    useOverlayScrollbars();
    const preferences = useExplorerSettings({ settings, onSettingsChange });
    const theme = useExplorerTheme(preferences.settings.theme);
    const notice = useStore(explorer.store, (s) => s.notice);
    const root = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!autoFocusEditor || document.activeElement !== document.body) return;
        root.current
            ?.querySelector<HTMLElement>('[data-component="SqlEditor"] [contenteditable="true"]')
            ?.focus({ preventScroll: true });
    }, [autoFocusEditor, explorer]);
    return (
        <SettingsContext.Provider value={preferences}>
            <div
                data-uidex-theme={theme}
                style={explorerStyle(preferences.settings)}
                ref={root}
                data-component="DatabaseExplorerView"
                onContextMenu={preventBrowserMenu}
                className={`${surface} ${fillHeight ? "uidex:h-full uidex:flex uidex:flex-col uidex:flex-1 uidex:min-h-0 uidex:[&>[data-component=SidebarLayout]]:flex-1 uidex:[&>[data-component=SidebarLayout]]:min-h-0" : ""} uidex:w-full uidex:min-w-0 uidex:overflow-hidden uidex:@container uidex:border uidex:border-solid uidex:border-line`}
            >
                <Tooltip />
                {showConnectionBar && (
                    <ConnectionBar
                        showSettingsButton={showSettingsButton}
                        explorer={explorer}
                        profileLabel={profileLabel}
                        lockWhileRunning={lockWhileRunning}
                    />
                )}
                {notice && <StatusNote>{notice}</StatusNote>}
                <SidebarLayout explorer={explorer} {...sidebar}>
                    {children?.(explorer)}
                </SidebarLayout>
            </div>
        </SettingsContext.Provider>
    );
}
