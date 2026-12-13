import { field } from "./styles.js";
import { useStore } from "zustand";
import { DatabaseIcon } from "../icons.js";
import type { Explorer } from "../store.js";
export function ConnectionBar({
    explorer,
    profileLabel,
    lockWhileRunning = false,
}: {
    explorer: Explorer;
    profileLabel?: string | undefined;
    lockWhileRunning?: boolean;
}) {
    const profiles = useStore(explorer.store, (s) => s.profiles);
    const profile = useStore(explorer.store, (s) => s.profile);
    const connection = useStore(explorer.store, (s) => s.connection);
    const connecting = useStore(explorer.store, (s) => s.connecting);
    const disconnected = useStore(explorer.store, (s) => s.disconnected);
    const runningTab = useStore(explorer.store, (s) => s.runningTab);
    const options = profiles.flatMap((p) => p.modes.map((mode) => ({ profile: p.name, mode })));
    const choice = options.findIndex((o) => o.profile === profile && o.mode === connection?.mode);
    const mode = (value: string) => (value === "readWrite" ? "Read/write" : "Read-only");
    const busy = runningTab !== null && (lockWhileRunning || connection?.mode === "readWrite");
    return (
        <div
            data-component="ConnectionBar"
            className="uidex:bg-soft uidex:flex uidex:items-center uidex:gap-[10px] uidex:py-[10px] uidex:px-[16px] uidex:@max-[481px]:p-[8px] uidex:[border-bottom:1px_solid_var(--uidex-color-line)]"
        >
            <DatabaseIcon aria-hidden="true" />
            <label className="uidex:flex uidex:items-center uidex:gap-[10px] uidex:flex-wrap uidex:min-w-0 uidex:font-semibold">
                Connection{" "}
                <select
                    className={`${field} uidex:px-[8px] uidex:py-[4px] uidex:max-w-full`}
                    value={choice}
                    disabled={connecting || disconnected || busy || !options.length}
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
                            {profileLabel ?? o.profile} · {mode(o.mode)}
                        </option>
                    ))}
                </select>
            </label>
        </div>
    );
}
