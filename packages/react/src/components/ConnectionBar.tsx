import { Select } from "./Select.js";
import { preventBrowserMenu } from "./preventBrowserMenu.js";
import { ExplorerSettingsButton } from "./ExplorerSettings.js";
import { surface } from "./styles.js";
import { useStore } from "zustand";
import { DatabaseIcon } from "../icons.js";
import type { Explorer } from "../store.js";
export const modeLabels = { readOnly: "Read-only", readWrite: "Read/write", fullSql: "Full SQL" };

export function ConnectionBar({
    explorer,
    inline = false,
    showSettingsButton = !inline,
    profileLabel,
    lockWhileRunning = false,
}: {
    explorer: Explorer;
    inline?: boolean;
    showSettingsButton?: boolean;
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
    const busy = runningTab !== null && (lockWhileRunning || connection?.mode !== "readOnly");
    return (
        <div
            data-component="ConnectionBar"
            onContextMenu={preventBrowserMenu}
            className={`uidex:flex uidex:items-center uidex:gap-[10px] ${inline ? surface + " uidex:min-w-0" : "uidex:bg-soft uidex:py-[10px] uidex:px-[16px] uidex:@max-[481px]:p-[8px] uidex:[border-bottom:1px_solid_var(--uidex-paint-line)]"}`}
        >
            {!inline && <DatabaseIcon aria-hidden="true" />}
            <label className="uidex:flex uidex:items-center uidex:gap-[10px] uidex:flex-wrap uidex:min-w-0 uidex:font-semibold">
                <span className={inline ? "uidex:sr-only" : "uidex:@max-[480px]:sr-only"}>Connection</span>
                <Select
                    label="Connection"
                    className="uidex:max-w-full"
                    value={choice}
                    disabled={connecting || disconnected || busy || !options.length}
                    placeholder={
                        connecting
                            ? "Connecting…"
                            : disconnected
                              ? "Disconnected"
                              : options.length
                                ? "Choose a connection"
                                : "No profiles available"
                    }
                    options={options.map((o, value) => ({
                        value,
                        label: (profileLabel ?? o.profile) + " · " + modeLabels[o.mode],
                    }))}
                    onChange={(index) => {
                        const selected = options[index];
                        if (selected) void explorer.connect(selected.profile, selected.mode);
                    }}
                />
            </label>
            {showSettingsButton && <ExplorerSettingsButton />}
        </div>
    );
}
