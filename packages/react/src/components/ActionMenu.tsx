import { useEffect, useLayoutEffect, useRef } from "react";
import { surface } from "./styles.js";

export interface MenuPoint {
    x: number;
    y: number;
}

export interface MenuAction<T> {
    value: T;
    label: string;
    title?: string;
    divider?: boolean;
    disabled?: boolean;
    hint?: string;
}

export function ActionMenu<const T extends string>({
    point,
    trigger,
    actions,
    label,
    onClose,
    onPick,
}: {
    point: MenuPoint;
    trigger?: HTMLElement | null;
    actions: MenuAction<T>[];
    label: string;
    onClose: () => void;
    onPick: (value: T) => void;
}) {
    const menu = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const el = menu.current;
        if (!el) return;
        el.showPopover();
        const box = el.getBoundingClientRect();
        el.style.left = String(Math.max(0, Math.min(point.x, window.innerWidth - box.width))) + "px";
        el.style.top = String(Math.max(0, Math.min(point.y, window.innerHeight - box.height))) + "px";
        el.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
    }, [point]);
    useEffect(() => {
        const outside = (event: Event) => {
            if (event.type === "pointerdown" && event.target instanceof Node && trigger?.contains(event.target)) return;
            if (!(event.target instanceof Node) || !menu.current?.contains(event.target)) onClose();
        };
        document.addEventListener("pointerdown", outside, true);
        // Let pending scroll events from revealing the active tab finish before dismissing a new menu.
        const frame = window.requestAnimationFrame(() => {
            document.addEventListener("scroll", outside, true);
        });
        window.addEventListener("resize", onClose);
        window.addEventListener("blur", onClose);
        return () => {
            document.removeEventListener("pointerdown", outside, true);
            window.cancelAnimationFrame(frame);
            document.removeEventListener("scroll", outside, true);
            window.removeEventListener("resize", onClose);
            window.removeEventListener("blur", onClose);
        };
    }, [onClose, trigger]);
    return (
        <div
            ref={menu}
            data-component="ActionMenu"
            popover="manual"
            role="menu"
            aria-label={label}
            className={
                surface +
                " uidex:fixed uidex:inset-auto uidex:m-0 uidex:min-w-[min(14rem,100vw)] uidex:max-w-[100vw] uidex:max-h-[100dvh] uidex:overflow-auto uidex:border uidex:border-solid uidex:border-line uidex:p-1 uidex:shadow-md"
            }
            onKeyDown={(event) => {
                const buttons = Array.from(
                    event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"),
                );
                const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
                switch (event.key) {
                    case "ArrowDown":
                        buttons[(at + 1) % buttons.length]?.focus();
                        break;
                    case "ArrowUp":
                        buttons[(at + buttons.length - 1) % buttons.length]?.focus();
                        break;
                    case "Home":
                        buttons[0]?.focus();
                        break;
                    case "End":
                        buttons.at(-1)?.focus();
                        break;
                    case "Escape":
                    case "Tab":
                        onClose();
                        break;
                    default:
                        return;
                }
                event.preventDefault();
                event.stopPropagation();
            }}
        >
            {actions.map(({ value, label, title, divider, disabled, hint }) => (
                <button
                    key={value}
                    disabled={disabled}
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    data-uidex-tip={title}
                    className={
                        "uidex:flex uidex:w-full uidex:justify-between uidex:gap-4 uidex:px-3 uidex:py-1 uidex:[font:inherit] uidex:text-left uidex:text-ink uidex:bg-surface uidex:border-0 uidex:cursor-pointer uidex:hover:bg-soft uidex:focus:bg-soft uidex:disabled:opacity-60 " +
                        (divider ? "uidex:[border-top:1px_solid_var(--uidex-paint-line)]" : "")
                    }
                    onClick={() => {
                        onClose();
                        onPick(value);
                    }}
                >
                    {label}
                    {hint && (
                        <span aria-hidden="true" className="uidex:text-muted uidex:font-code">
                            {hint}
                        </span>
                    )}
                </button>
            ))}
        </div>
    );
}
