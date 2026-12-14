import { useSyncExternalStore } from "react";

const storageKey = "uidex.sqlEditor.vim";
let sessionOverride: boolean | undefined;

function readPreference() {
    if (sessionOverride !== undefined) return sessionOverride;
    try {
        return window.localStorage.getItem(storageKey) === "true";
    } catch {
        return false;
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

export function setVimPreference(enabled: boolean) {
    try {
        window.localStorage.setItem(storageKey, String(enabled));
        sessionOverride = undefined;
    } catch {
        sessionOverride = enabled;
    }
    window.dispatchEvent(new Event(storageKey));
}

export function useVimPreference() {
    return useSyncExternalStore(subscribe, readPreference, () => false);
}
