import { StatusNote } from "./StatusNote.js";
import { useEffect, useMemo, type ReactNode } from "react";
import { useStore } from "zustand";
import type { DatabaseClient } from "@uidex-kit/client";
import { createExplorer, type Explorer } from "../store.js";
import { ConnectionBar } from "./ConnectionBar.js";
import { SqlEditor } from "./SqlEditor.js";
import { SidebarLayout, type SidebarProps } from "./SidebarLayout.js";
import { Results } from "./Results.js";
/** Each mounted explorer needs its own client session. The host owns the client's transport. */
export interface DatabaseExplorerProps extends SidebarProps {
    client: DatabaseClient;
    initialSql?: string;
    /** Compose the SQL panel using this mount’s connected explorer. */
    children?: (explorer: Explorer) => ReactNode;
}

export function DatabaseExplorer({ client, initialSql = "", children, ...sidebar }: DatabaseExplorerProps) {
    const explorer = useMemo(() => createExplorer(client, initialSql), [client, initialSql]);
    useEffect(() => explorer.start(), [explorer]);
    const notice = useStore(explorer.store, (s) => s.notice);
    return (
        <div data-component="DatabaseExplorer" className="ux-explorer">
            <ConnectionBar explorer={explorer} />
            {notice && <StatusNote>{notice}</StatusNote>}
            <SidebarLayout explorer={explorer} {...sidebar}>
                <header>
                    <h2>SQL</h2>
                </header>
                <section className="ux-panel" aria-label="SQL">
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
