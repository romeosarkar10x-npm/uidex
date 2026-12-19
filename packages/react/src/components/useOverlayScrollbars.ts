import { useEffect } from "react";

// Standalone grids and editors can also be nested inside an explorer.
let mounts = 0;
let dispose: (() => void) | undefined;

export function useOverlayScrollbars() {
    useEffect(() => {
        if (typeof HTMLElement.prototype.showPopover !== "function" || typeof window.matchMedia !== "function") return;
        if (++mounts === 1) dispose = install();
        return () => {
            if (--mounts === 0) {
                dispose?.();
                dispose = undefined;
            }
        };
    }, []);
}

const scope = ".uidex\\:scrollbars";

function scrollContainer(target: Element) {
    if (!target.closest(scope)) return;
    for (let el: Element | null = target; el; el = el.parentElement) {
        if (!(el instanceof HTMLElement)) continue;
        const vertical = el.scrollHeight > el.clientHeight;
        const horizontal = el.scrollWidth > el.clientWidth;
        if (!vertical && !horizontal) continue;
        if (!el.closest(scope)) return;
        if (el === document.scrollingElement) return el;
        const style = getComputedStyle(el);
        if ((vertical && /auto|scroll/.test(style.overflowY)) || (horizontal && /auto|scroll/.test(style.overflowX)))
            return el;
    }
    return undefined;
}

function install() {
    const root = document.documentElement;
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    const touch = window.matchMedia("(hover: none)");
    const forced = window.matchMedia("(forced-colors: active)");
    let pointer: { x: number; y: number } | undefined;
    let scrolling: HTMLElement | undefined;
    let active: HTMLElement | undefined;
    let dragging = false;
    let timer = 0;
    let frame = 0;

    function schedule() {
        if (!frame) frame = requestAnimationFrame(update);
    }

    // A manual popover stays outside layout, including inside sticky tables and modal dialogs.
    // Keeping it under the scroller lets wheel events and :hover follow the native scroll path.
    function thumb(vertical: boolean) {
        const bar = document.createElement("span");
        bar.popover = "manual";
        bar.setAttribute("aria-hidden", "true");
        bar.dataset.uidexScrollbar = vertical ? "vertical" : "horizontal";
        bar.className =
            "uidex:fixed uidex:inset-auto uidex:m-0 uidex:p-0 uidex:border-0 uidex:rounded-none uidex:touch-none uidex:select-none uidex:bg-accent/55 uidex:hover:bg-accent uidex:active:bg-accent uidex:overflow-hidden";
        let scale = 0;
        bar.onpointerdown = (event) => {
            if (!active || event.button !== 0) return;
            event.preventDefault();
            event.stopPropagation();
            const box = active;
            const axis = vertical ? "clientY" : "clientX";
            const offset = vertical ? "scrollTop" : "scrollLeft";
            const start = event[axis];
            const initial = box[offset];
            dragging = true;
            bar.setPointerCapture(event.pointerId);
            bar.onpointermove = (move) => {
                box[offset] = initial + (move[axis] - start) * scale;
            };
            bar.onlostpointercapture = () => {
                dragging = false;
                bar.onpointermove = null;
                schedule();
            };
        };
        return (box?: HTMLElement) => {
            const size = box && (vertical ? box.clientHeight : box.clientWidth);
            const total = box && (vertical ? box.scrollHeight : box.scrollWidth);
            if (!box || !size || !total || total <= size || size < 16) {
                bar.remove();
                return;
            }
            const rect = box === root ? { left: 0, top: 0 } : box.getBoundingClientRect();
            const length = Math.min(size - 6, Math.max(24, ((size - 4) * size) / total));
            scale = (total - size) / (size - 4 - length);
            const position = (vertical ? box.scrollTop : box.scrollLeft) / scale;
            const host = box === root ? document.body : box;
            if (bar.parentElement !== host) {
                host.append(bar);
                bar.showPopover();
            }
            // Result columns have a resize target along the trailing edge.
            const inset = box.hasAttribute("data-column-resize") ? 8 : 2;
            Object.assign(bar.style, {
                pointerEvents: scrolling ? "none" : "auto",
                width: vertical ? "6px" : String(length) + "px",
                height: vertical ? String(length) + "px" : "6px",
                left:
                    String(rect.left + box.clientLeft + (vertical ? box.clientWidth - inset - 6 : position + 2)) + "px",
                top: String(rect.top + box.clientTop + (vertical ? position + 2 : box.clientHeight - 8)) + "px",
            });
        };
    }
    const vertical = thumb(true);
    const horizontal = thumb(false);
    const resize = new ResizeObserver(schedule);
    const changes = new MutationObserver(schedule);
    function update() {
        frame = 0;
        const hovered = pointer && document.elementFromPoint(pointer.x, pointer.y);
        const next = forced.matches
            ? undefined
            : dragging
              ? active
              : (scrolling ?? (hovered ? scrollContainer(hovered) : undefined));
        if (active !== next) {
            resize.disconnect();
            changes.disconnect();
            active = next;
            if (active) {
                resize.observe(active);
                changes.observe(active, { childList: true, subtree: true, characterData: true });
            }
        }
        vertical(active);
        horizontal(active);
    }
    document.addEventListener(
        "pointerover",
        (event) => {
            pointer = event.pointerType === "touch" ? undefined : { x: event.clientX, y: event.clientY };
            schedule();
        },
        options,
    );
    document.addEventListener(
        "pointermove",
        (event) => {
            if (pointer) {
                pointer.x = event.clientX;
                pointer.y = event.clientY;
            }
        },
        options,
    );
    document.addEventListener(
        "pointerout",
        (event) => {
            if (!event.relatedTarget) {
                pointer = undefined;
                schedule();
            }
        },
        options,
    );
    document.addEventListener(
        "scroll",
        (event) => {
            const box = event.target === document ? root : event.target;
            if (touch.matches && box instanceof HTMLElement && box.closest(scope)) {
                scrolling = box;
                window.clearTimeout(timer);
                timer = window.setTimeout(() => {
                    scrolling = undefined;
                    schedule();
                }, 700);
            }
            schedule();
        },
        options,
    );
    window.addEventListener("resize", schedule, options);
    forced.addEventListener("change", schedule, options);
    root.dataset.uidexOverlays = "";
    return () => {
        controller.abort();
        resize.disconnect();
        changes.disconnect();
        cancelAnimationFrame(frame);
        window.clearTimeout(timer);
        vertical();
        horizontal();
        delete root.dataset.uidexOverlays;
    };
}
