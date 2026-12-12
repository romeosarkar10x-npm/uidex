import { useStore } from "zustand";
import { DatabaseIcon } from "../icons.js";
import type { Explorer } from "../store.js";
export function ConnectionBar({ explorer }: { explorer: Explorer }) {
    const profiles = useStore(explorer.store, (s) => s.profiles);
    const profile = useStore(explorer.store, (s) => s.profile);
    const connection = useStore(explorer.store, (s) => s.connection);
    const connecting = useStore(explorer.store, (s) => s.connecting);
    const disconnected = useStore(explorer.store, (s) => s.disconnected);
    const phase = useStore(explorer.store, (s) => s.phase);
    const options = profiles.flatMap((p) => p.modes.map((mode) => ({ profile: p.name, mode })));
    const choice = options.findIndex((o) => o.profile === profile && o.mode === connection?.mode);
    const mode = (value: string) => (value === "readWrite" ? "Read/write" : "Read-only");
    const busyWrite = connection?.mode === "readWrite" && ["executing", "fetching", "more", "stopping"].includes(phase);
    return (
        <div data-component="ConnectionBar" className="ux-connection">
            <DatabaseIcon aria-hidden="true" />
            <label>
                Connection{" "}
                <select
                    value={choice}
                    disabled={connecting || disconnected || busyWrite || !options.length}
                    onChange={(e) => {
                        const selected = options[Number(e.target.value)];
                        if (selected) void explorer.connect(selected.profile, selected.mode);
                    }}
                >
                    {choice < 0 && (
                        <option value={-1}>
                            {connecting
                                ? "Connecting…"
                                : disconnected
                                  ? "Disconnected"
                                  : options.length
                                    ? "Choose a connection"
                                    : "No profiles available"}
                        </option>
                    )}
                    {options.map((o, i) => (
                        <option key={i} value={i}>
                            {o.profile} · {mode(o.mode)}
                        </option>
                    ))}
                </select>
            </label>
        </div>
    );
}
