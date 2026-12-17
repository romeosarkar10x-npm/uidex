import { useEffect, useId, useState } from "react";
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
    const [showSql, setShowSql] = useState(false);
    const sqlId = useId();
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
            <header className="uidex:flex uidex:flex-wrap uidex:items-center uidex:gap-2 uidex:border-b uidex:border-solid uidex:border-line uidex:px-3 uidex:py-2">
                <strong className="uidex:wrap-anywhere uidex:font-code">{view.label}</strong>
                <div className="uidex:flex uidex:flex-wrap uidex:gap-2 uidex:ml-auto">
                    <button
                        type="button"
                        className={button}
                        aria-expanded={showSql}
                        aria-controls={sqlId}
                        onClick={() => {
                            setShowSql(!showSql);
                        }}
                    >
                        {showSql ? "Hide SQL" : "Show SQL"}
                    </button>
                    <button type="button" className={button} onClick={() => explorer.addTab(view.sql)}>
                        Open as SQL
                    </button>
                    <button
                        type="button"
                        className={button}
                        disabled={!connected}
                        onClick={() => explorer.browseData(view, true)}
                    >
                        Open another view
                    </button>
                    {(loading || phase === "stopping") && (
                        <button
                            type="button"
                            className={button}
                            disabled={phase === "stopping"}
                            onClick={() => void explorer.stop()}
                        >
                            Stop
                        </button>
                    )}
                </div>
            </header>
            <pre
                id={sqlId}
                hidden={!showSql}
                className="uidex:m-0 uidex:overflow-auto uidex:shrink-0 uidex:whitespace-pre-wrap uidex:wrap-anywhere uidex:bg-soft uidex:p-3 uidex:font-code"
            >
                {view.sql}
            </pre>
            {phase === "idle" && blocked && <StatusNote>Waiting for the connection…</StatusNote>}
            {loading && <StatusNote>Loading data…</StatusNote>}
            {phase === "stopping" && <StatusNote>Stopping…</StatusNote>}
            <div className="uidex:min-h-0 uidex:flex-1 uidex:overflow-auto">
                <Results explorer={explorer} />
            </div>
        </div>
    );
}
