import { useEffect, useState } from "react";
import { useStore } from "zustand";
import type { Explorer } from "../store.js";
function duration(ms: number) {
    if (ms < 1000) return String(Math.round(ms)) + " ms";
    if (ms < 60000) return (ms / 1000).toFixed(ms < 10000 ? 2 : 1) + " s";
    if (ms < 3600000) return String(Math.floor(ms / 60000)) + " m " + String(Math.floor(ms / 1000) % 60) + " s";
    return String(Math.floor(ms / 3600000)) + " h " + String(Math.floor(ms / 60000) % 60) + " m";
}

export function QueryTimer({ explorer }: { explorer: Explorer }) {
    const started = useStore(explorer.store, (s) => s.started);
    const elapsed = useStore(explorer.store, (s) => s.elapsed);
    const databaseMs = useStore(explorer.store, (s) =>
        s.connection?.capabilities.databaseTiming ? s.pages.at(-1)?.data.databaseMs : undefined,
    );
    const phase = useStore(explorer.store, (s) => s.phase);
    const [now, setNow] = useState(0);
    useEffect(() => {
        if (started === null || elapsed !== null) return;
        const timer = setInterval(() => {
            setNow(performance.now());
        }, 100);
        return () => {
            clearInterval(timer);
        };
    }, [started, elapsed]);
    if (started === null) return null;
    return (
        <small
            className="uidex:ml-auto uidex:@max-[481px]:ml-0 uidex:text-muted"
            data-component="QueryTimer"
            aria-live="off"
        >
            {elapsed === null && (
                <span
                    aria-hidden="true"
                    className="uidex:inline-block uidex:size-2 uidex:mr-1 uidex:bg-accent uidex:motion-safe:animate-pulse"
                />
            )}
            {databaseMs != null && (
                <span data-uidex-tip="Statement duration measured by the database">
                    DB {databaseMs < 1 ? databaseMs.toFixed(3) + " ms" : duration(databaseMs)} ·{" "}
                </span>
            )}
            {elapsed === null ? "Running" : phase === "stopped" ? "Stopped after" : "Total"}{" "}
            {duration(elapsed ?? Math.max(0, now - started))}
            {phase === "more" && " · More results available"}
        </small>
    );
}
