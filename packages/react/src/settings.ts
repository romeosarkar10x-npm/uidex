import { createContext, useContext, useMemo, useSyncExternalStore, type CSSProperties } from "react";

export const indentOptions = [
    { label: "Tabs (4)", unit: "\t" },
    { label: "2 spaces", unit: "  " },
    { label: "4 spaces", unit: "    " },
] as const;

export const choices = {
    theme: ["system", "light", "dark"],
    density: ["compact", "comfortable"],
    fontSize: [12, 13, 14, 15, 16],
    vimMode: [false, true],
    vimCursorTrails: [false, true],
    indentation: indentOptions.map(({ unit }) => unit),
    wordWrap: [true, false],
    lineNumbers: [true, false],
    rowHeight: [24, 28, 32],
    nullDisplay: ["null", "NULL", "—", ""],
} as const;

export type ExplorerPreferences = { -readonly [K in keyof typeof choices]: (typeof choices)[K][number] };
export const defaultExplorerSettings: ExplorerPreferences = {
    theme: "system",
    density: "compact",
    fontSize: 14,
    vimMode: false,
    vimCursorTrails: false,
    indentation: "\t",
    wordWrap: true,
    lineNumbers: true,
    rowHeight: 24,
    nullDisplay: "null",
};
export interface SettingsProps {
    settings?: ExplorerPreferences | undefined;
    onSettingsChange?: ((settings: ExplorerPreferences) => void) | undefined;
}

const key = "uidex.explorer.settings.v1";
let memory: ExplorerPreferences | undefined;
function snapshot() {
    if (memory) return JSON.stringify(memory);
    try {
        return (
            window.localStorage.getItem(key) ??
            JSON.stringify({
                vimMode: window.localStorage.getItem("uidex.sqlEditor.vim") === "true",
                vimCursorTrails: window.localStorage.getItem("uidex.sqlEditor.vimCursorTrails") === "true",
                indentation: window.localStorage.getItem("uidex.sqlEditor.indentation"),
            })
        );
    } catch {
        return "";
    }
}
function parse(raw: string): ExplorerPreferences {
    try {
        const values: unknown = JSON.parse(raw);
        if (values && typeof values === "object") {
            const valid = Object.entries(values).filter(
                ([name, value]) =>
                    Object.hasOwn(choices, name) &&
                    choices[name as keyof ExplorerPreferences].some((option) => option === value),
            );
            return { ...defaultExplorerSettings, ...Object.fromEntries(valid) };
        }
    } catch {
        // Ignore malformed browser data.
    }
    return defaultExplorerSettings;
}
function save(settings: ExplorerPreferences) {
    try {
        window.localStorage.setItem(key, JSON.stringify(settings));
        memory = undefined;
    } catch {
        memory = settings;
    }
    window.dispatchEvent(new Event(key));
}
function subscribe(update: () => void) {
    window.addEventListener(key, update);
    window.addEventListener("storage", update);
    return () => {
        window.removeEventListener(key, update);
        window.removeEventListener("storage", update);
    };
}
interface SettingsState {
    settings: ExplorerPreferences;
    onSettingsChange: (next: ExplorerPreferences) => void;
}
export const SettingsContext = createContext<SettingsState | null>(null);
function subscribeScheme(update: () => void) {
    if (typeof window.matchMedia !== "function") return ignore();
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    query.addEventListener("change", update);
    return () => {
        query.removeEventListener("change", update);
    };
}
const systemDark = () =>
    typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches;
export function useExplorerTheme(theme: ExplorerPreferences["theme"]) {
    const dark = useSyncExternalStore(theme === "system" ? subscribeScheme : ignore, systemDark, () => false);
    return theme === "system" ? (dark ? "dark" : "light") : theme;
}
const empty = () => "";
const ignore = () => () => {};
export function useExplorerSettings(props: SettingsProps = {}) {
    const parent = useContext(SettingsContext);
    const controlled = props.settings ?? parent?.settings;
    const raw = useSyncExternalStore(controlled ? ignore : subscribe, controlled ? empty : snapshot, empty);
    const change = props.onSettingsChange ?? parent?.onSettingsChange;
    return useMemo(
        () => ({
            settings: controlled ?? parse(raw),
            onSettingsChange: (next: ExplorerPreferences) => {
                if (!controlled) save(next);
                change?.(next);
            },
        }),
        [controlled, raw, change],
    );
}

export function explorerStyle({ density, fontSize, rowHeight }: ExplorerPreferences): CSSProperties {
    return {
        "--uidex-font-size": String(fontSize) + "px",
        "--uidex-row-height": String(rowHeight) + "px",
        "--uidex-header-height": density === "compact" ? "40px" : "48px",
        "--uidex-catalog-height": density === "compact" ? "26px" : "34px",
    } as CSSProperties;
}
