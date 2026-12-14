import { useSyncExternalStore } from "react";

const routeChanged = "uidex:connection-route";

function subscribe(notify: () => void) {
    window.addEventListener("popstate", notify);
    window.addEventListener(routeChanged, notify);
    return () => {
        window.removeEventListener("popstate", notify);
        window.removeEventListener(routeChanged, notify);
    };
}

export function useConnectionRoute() {
    return useSyncExternalStore(subscribe, () => new URL(location.href).searchParams.get("connection"));
}

export function navigateToConnection(id: string | null) {
    const url = new URL(location.href);
    if (id === null) url.searchParams.delete("connection");
    else url.searchParams.set("connection", id);
    if (url.href === location.href) return;
    history.pushState(null, "", url);
    window.dispatchEvent(new Event(routeChanged));
}
