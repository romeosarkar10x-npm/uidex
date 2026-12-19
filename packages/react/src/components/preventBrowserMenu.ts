import type { MouseEvent } from "react";

// Handle bubbling events so child components can open their own menus first.
export function preventBrowserMenu(event: MouseEvent) {
    if (!event.defaultPrevented) event.preventDefault();
}
