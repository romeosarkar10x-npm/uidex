import { useSyncExternalStore } from "react";

function browserPreference<T extends boolean | string>(
    storageKey: string,
    fallback: T,
    parse: (value: string | null) => T,
) {
    let sessionOverride: T | undefined;

    function readPreference() {
        if (sessionOverride !== undefined) return sessionOverride;
        try {
            return parse(window.localStorage.getItem(storageKey));
        } catch {
            return fallback;
        }
    }

    function subscribe(notify: () => void) {
        const onStorage = (event: StorageEvent) => {
            if (event.key === storageKey || event.key === null) notify();
        };
        window.addEventListener(storageKey, notify);
        window.addEventListener("storage", onStorage);
        return () => {
            window.removeEventListener(storageKey, notify);
            window.removeEventListener("storage", onStorage);
        };
    }

    function setValue(value: T) {
        try {
            window.localStorage.setItem(storageKey, String(value));
            sessionOverride = undefined;
        } catch {
            sessionOverride = value;
        }
        window.dispatchEvent(new Event(storageKey));
    }

    function useValue() {
        return useSyncExternalStore(subscribe, readPreference, () => fallback);
    }
    return { useValue, setValue };
}

const readFlag = (value: string | null) => value === "true";
export const vimMode = browserPreference("uidex.sqlEditor.vim", false, readFlag);
export const vimCursorTrails = browserPreference("uidex.sqlEditor.vimCursorTrails", false, readFlag);

export const indentOptions = [
    { label: "Tabs (4)", unit: "\t" },
    { label: "2 spaces", unit: "  " },
    { label: "4 spaces", unit: "    " },
];
export const indentation = browserPreference(
    "uidex.sqlEditor.indentation",
    "\t",
    (value) => indentOptions.find(({ unit }) => unit === value)?.unit ?? "\t",
);
