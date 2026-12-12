import { surface, panelHeader } from "./styles.js";
import { StatusNote } from "./StatusNote.js";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useStore } from "zustand";
import type { DatabaseClient } from "@uidex-kit/client";
import { createExplorer, type Explorer } from "../store.js";
import type { DraftOptions } from "../drafts.js";
import { ConnectionBar } from "./ConnectionBar.js";
import { SqlEditor } from "./SqlEditor.js";
import { SidebarLayout, type SidebarProps } from "./SidebarLayout.js";
import { Results } from "./Results.js";
/** Each mounted explorer needs its own client session. The host owns the client's transport. */
export interface DatabaseExplorerProps extends SidebarProps, DraftOptions {
    client: DatabaseClient;
    initialSql?: string;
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
    const notice = useStore(explorer.store, (s) => s.notice);
    return (
        <div
            data-component="DatabaseExplorer"
            className={`${surface} uidex:w-full uidex:min-w-0 uidex:overflow-hidden uidex:@container uidex:border uidex:border-solid uidex:border-line`}
        >
            <ConnectionBar explorer={explorer} />
            {notice && <StatusNote>{notice}</StatusNote>}
            <SidebarLayout explorer={explorer} {...sidebar}>
                <header className={panelHeader}>
                    <h2 className="uidex:m-0 uidex:text-[1.15rem] uidex:font-[650] uidex:tracking-[-0.02em]">SQL</h2>
                </header>
                <section
                    className="uidex:p-[16px] uidex:@max-[481px]:p-[8px] uidex:overflow-auto uidex:flex-1 uidex:min-h-0 uidex:[container-type:size]"
                    aria-label="SQL"
                >
                    {children ? (
                        children(explorer)
                    ) : (
                        <>
                            <SqlEditor explorer={explorer} />
                            <Results explorer={explorer} />
                        </>
                    )}
                </section>
            </SidebarLayout>
        </div>
    );
}
