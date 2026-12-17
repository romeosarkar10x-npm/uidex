import { useEffect } from "react";
import { useStore } from "zustand";
import type { Explorer } from "../store.js";
import { Results } from "./Results.js";
import { StatusNote } from "./StatusNote.js";
import { button } from "./styles.js";

export function DataTab({ explorer }: { explorer: Explorer }) {
    const view = useStore(explorer.store, (s) => s.dataTabs.get(s.activeTab));
    const phase = useStore(explorer.store, (s) => s.phase);
    const connection = useStore(explorer.store, (s) => s.connection);
    const blocked = useStore(explorer.store, (s) => s.runningTab !== null || s.catalogBusy);
    const connected = view && connection?.connectionId === view.connectionId;
    useEffect(() => {
        const state = explorer.store.getState();
        if (connected && !blocked && state.phase === "idle" && state.dataTabs.get(state.activeTab) === view)
            void explorer.run(view.sql);
    }, [blocked, connected, explorer, view]);

    if (!view) return null;
    const loading = phase === "executing" || phase === "fetching";
    return (
        <div
            data-component="DataTab"
            className="uidex:flex uidex:h-full uidex:min-w-0 uidex:flex-col uidex:rounded-none"
        >
            {phase === "idle" && blocked && <StatusNote>Waiting for the connection…</StatusNote>}
            {loading && (
                <StatusNote>
                    Loading data…{" "}
                    <button type="button" className={button} onClick={() => void explorer.stop()}>
                        Stop
                    </button>
                </StatusNote>
            )}
            {phase === "stopping" && <StatusNote>Stopping…</StatusNote>}
            <div className="uidex:min-h-0 uidex:flex-1 uidex:overflow-auto">
                <Results explorer={explorer} />
            </div>
        </div>
    );
}
