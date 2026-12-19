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
    const blocked = useStore(explorer.store, (s) => s.runningTab !== null || s.catalogBusy || s.refreshing);
    const connected = view && connection?.capabilities.execute && connection.connectionId === view.connectionId;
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
            {phase === "idle" && connection && !connection.capabilities.execute && (
                <StatusNote>Table browsing is unavailable on this connection.</StatusNote>
            )}
            {phase === "idle" && connection?.capabilities.execute && view.connectionId === null && (
                <div className="uidex:p-3">
                    <button
                        type="button"
                        className={button}
                        onClick={() => {
                            explorer.selectTab(explorer.store.getState().activeTab);
                        }}
                    >
                        Load data
                    </button>
                </div>
            )}
            {phase === "idle" && connected && blocked && <StatusNote>Waiting for the connection…</StatusNote>}
            {loading && (
                <StatusNote>
                    Loading data…{" "}
                    {connection?.capabilities.cancellation !== false && (
                        <button type="button" className={button} onClick={() => void explorer.stop()}>
                            Stop
                        </button>
                    )}
                </StatusNote>
            )}
            {phase === "stopping" && <StatusNote>Stopping…</StatusNote>}
            <div className="uidex:min-h-0 uidex:flex-1 uidex:overflow-auto">
                <Results explorer={explorer} />
            </div>
        </div>
    );
}
