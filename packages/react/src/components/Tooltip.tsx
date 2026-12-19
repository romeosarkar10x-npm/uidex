import { preventBrowserMenu } from "./preventBrowserMenu.js";
import { useEffect, useId, useRef } from "react";

/** Place once inside a container. An empty data-uidex-tip previews clipped text only. */
export function Tooltip() {
    const id = useId();
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const tip = ref.current;
        const root = tip?.parentElement;
        if (!tip || !root) return;
        root.dataset.uidexTips = "";
        let anchor: HTMLElement | undefined;
        let timer: number;
        let pending: AbortController | undefined;
        const close = () => {
            window.clearTimeout(timer);
            pending?.abort();
            pending = undefined;
            if (anchor?.getAttribute("aria-describedby") === id) anchor.removeAttribute("aria-describedby");
            anchor = undefined;
            if (tip.textContent) tip.hidePopover();
            tip.textContent = "";
        };
        const leave = (event: PointerEvent | FocusEvent) => {
            if (!anchor) return;
            const next = event.relatedTarget;
            if (next instanceof Node && (anchor.contains(next) || tip.contains(next))) return;
            window.clearTimeout(timer);
            timer = window.setTimeout(close, event.type === "focusout" ? 0 : 120);
        };
        const enter = (event: PointerEvent | FocusEvent) => {
            if ("pointerType" in event && (event.pointerType === "touch" || event.buttons)) return;
            const target = event.target;
            if (!(target instanceof Element)) return;
            if (tip.contains(target)) {
                window.clearTimeout(timer);
                return;
            }
            const el = target.closest<HTMLElement>("[data-uidex-tip]");
            if (el && el === anchor && tip.textContent) {
                window.clearTimeout(timer);
                return;
            }
            if (!el || el === anchor || el.closest("[data-uidex-tips]") !== root) return;
            if (event.type === "focusin" && !el.matches(":focus-visible")) return;
            close();
            if (!el.dataset.uidexTip && el.scrollWidth <= el.clientWidth) return;
            anchor = el;
            pending = new AbortController();
            const options = { capture: true, signal: pending.signal };
            window.addEventListener("pointerdown", close, options);
            window.addEventListener("resize", close, options);
            window.addEventListener("blur", close, { signal: pending.signal });
            window.addEventListener(
                "scroll",
                (e) => {
                    if (e.target !== tip && (tip.textContent || !el.matches(":hover, :focus-visible"))) close();
                },
                options,
            );
            window.addEventListener(
                "keydown",
                (e) => {
                    if (e.key === "Escape" && tip.matches(":popover-open")) {
                        e.preventDefault();
                        e.stopPropagation();
                    }
                    close();
                },
                options,
            );
            timer = window.setTimeout(
                () => {
                    if (!el.isConnected || !el.getClientRects().length) {
                        close();
                        return;
                    }
                    const text = el.dataset.uidexTip || el.textContent;
                    if (!text) {
                        close();
                        return;
                    }
                    tip.textContent = text;
                    if (!el.hasAttribute("aria-describedby") && el.getAttribute("aria-label") !== text)
                        el.setAttribute("aria-describedby", id);
                    tip.style.left = "0px";
                    tip.showPopover();
                    const box = el.getBoundingClientRect();
                    const { width, height } = tip.getBoundingClientRect();
                    const x = box.left + (box.width - width) / 2;
                    const y = box.bottom + height + 8 <= window.innerHeight ? box.bottom + 5 : box.top - height - 5;
                    tip.style.left = String(Math.max(4, Math.min(x, window.innerWidth - width - 4))) + "px";
                    tip.style.top = String(Math.max(4, Math.min(y, window.innerHeight - height - 4))) + "px";
                    const observer = new MutationObserver(close);
                    observer.observe(el, {
                        attributes: true,
                        attributeFilter: ["data-uidex-tip"],
                        childList: true,
                        subtree: true,
                        characterData: true,
                    });
                    pending?.signal.addEventListener("abort", () => {
                        observer.disconnect();
                    });
                },
                event.type === "focusin" ? 150 : 400,
            );
        };
        root.addEventListener("pointerover", enter);
        root.addEventListener("pointerout", leave);
        root.addEventListener("focusin", enter);
        root.addEventListener("focusout", leave);
        return () => {
            close();
            delete root.dataset.uidexTips;
            root.removeEventListener("pointerover", enter);
            root.removeEventListener("pointerout", leave);
            root.removeEventListener("focusin", enter);
            root.removeEventListener("focusout", leave);
        };
    }, [id]);
    return (
        <div
            ref={ref}
            id={id}
            data-component="Tooltip"
            onContextMenu={preventBrowserMenu}
            role="tooltip"
            popover="manual"
            className="uidex:fixed uidex:inset-auto uidex:m-0 uidex:box-border uidex:rounded-none uidex:border-0 uidex:bg-ink uidex:text-surface uidex:shadow-md uidex:font-interface uidex:text-[12px] uidex:font-normal uidex:leading-[1.45] uidex:px-2 uidex:py-1 uidex:max-w-[min(24rem,calc(100vw_-_8px))] uidex:max-h-[40dvh] uidex:overflow-auto uidex:whitespace-pre-wrap uidex:wrap-anywhere"
        />
    );
}
