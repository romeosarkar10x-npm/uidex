import { normalizeOrigin } from "../origin.ts";

const preferenceKey =
    "uidex:web:backend:" + new URL(import.meta.env.MODE === "pages" ? "../" : "./", location.href).pathname;

function initialBackend() {
    try {
        const saved = localStorage.getItem(preferenceKey);
        if (saved) return normalizeOrigin(saved);
    } catch {
        // Storage may be unavailable, or contain a value from an older deployment.
    }
    return import.meta.env.MODE === "pages" ? null : location.origin;
}

// Keep in-flight requests and open sessions bound to this tab's original backend.
export const backendOrigin = initialBackend();

export function selectBackend(value: string) {
    const origin = normalizeOrigin(value.trim());
    localStorage.setItem(preferenceKey, origin);
    const page = new URL(location.href);
    if (backendOrigin && backendOrigin !== origin) page.searchParams.delete("connection");
    history.replaceState(null, "", page);
    location.reload();
}
