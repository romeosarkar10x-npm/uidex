import { useId, useLayoutEffect, useRef, useState } from "react";
import { CheckIcon, ChevronDownIcon } from "../icons.js";
import { preventBrowserMenu } from "./preventBrowserMenu.js";
import { useOverlayScrollbars } from "./useOverlayScrollbars.js";
import { field, surface } from "./styles.js";

export interface SelectProps<T extends string | number> {
    label: string;
    value: T;
    options: readonly { value: T; label: string }[];
    onChange: (value: T) => void;
    placeholder?: string;
    disabled?: boolean;
    variant?: "default" | "compact" | "inline";
    className?: string;
}

const variants = {
    default: field + " uidex:px-2 uidex:py-1",
    compact:
        "uidex:h-[26px] uidex:border uidex:border-solid uidex:border-line uidex:bg-surface uidex:px-1 uidex:text-ink",
    inline: "uidex:border-0 uidex:bg-transparent uidex:p-0 uidex:text-inherit",
};

export function Select<T extends string | number>({
    label,
    value,
    options,
    onChange,
    placeholder,
    disabled,
    variant = "default",
    className = "",
}: SelectProps<T>) {
    useOverlayScrollbars();
    const id = useId();
    const trigger = useRef<HTMLButtonElement>(null);
    const list = useRef<HTMLSpanElement>(null);
    const search = useRef({ text: "", time: 0 });
    const selected = options.findIndex((option) => option.value === value);
    const [active, setActive] = useState<number | null>(null);
    const unavailable = disabled || !options.length;
    const open = active !== null && !unavailable;
    const current = Math.min(active ?? Math.max(selected, 0), options.length - 1);

    useLayoutEffect(() => {
        if (!open) {
            search.current = { text: "", time: 0 };
            setActive(null);
            return;
        }
        const button = trigger.current;
        const menu = list.current;
        if (!button || !menu) return;
        menu.showPopover();
        const box = button.getBoundingClientRect();
        const below = innerHeight - box.bottom - 8;
        const above = box.top - 8;
        menu.style.minWidth = String(Math.min(box.width, innerWidth - 8)) + "px";
        const up = menu.offsetHeight > below && above > below;
        menu.style.maxHeight = String(Math.min(320, up ? above : below)) + "px";
        menu.style.top = String(up ? box.top - menu.offsetHeight - 4 : box.bottom + 4) + "px";
        menu.style.left = String(Math.max(4, Math.min(box.left, innerWidth - menu.offsetWidth - 4))) + "px";
        const close = () => {
            setActive(null);
        };
        const outside = (event: Event) => {
            if (event.target instanceof Node && (menu.contains(event.target) || button.contains(event.target))) return;
            close();
        };
        document.addEventListener("pointerdown", outside, true);
        document.addEventListener("focusin", outside, true);
        document.addEventListener("scroll", outside, true);
        window.addEventListener("resize", close);
        window.addEventListener("blur", close);
        return () => {
            document.removeEventListener("pointerdown", outside, true);
            document.removeEventListener("focusin", outside, true);
            document.removeEventListener("scroll", outside, true);
            window.removeEventListener("resize", close);
            window.removeEventListener("blur", close);
        };
    }, [open]);

    useLayoutEffect(() => {
        const menu = list.current;
        const item = menu?.children[current];
        if (!menu || !(item instanceof HTMLElement)) return;
        if (item.offsetTop < menu.scrollTop) menu.scrollTop = item.offsetTop;
        else if (item.offsetTop + item.offsetHeight > menu.scrollTop + menu.clientHeight)
            menu.scrollTop = item.offsetTop + item.offsetHeight - menu.clientHeight;
    }, [current, open]);

    function pick(index: number) {
        const option = options[index];
        setActive(null);
        trigger.current?.focus({ preventScroll: true });
        if (option && option.value !== value) onChange(option.value);
    }

    return (
        <>
            <button
                ref={trigger}
                data-component="Select"
                type="button"
                role="combobox"
                aria-label={label}
                aria-expanded={open}
                aria-controls={open ? id : undefined}
                aria-activedescendant={open ? id + "-" + String(current) : undefined}
                disabled={unavailable}
                value={value}
                className={`uidex:inline-flex uidex:min-w-0 uidex:items-center uidex:justify-between uidex:gap-1 uidex:rounded-none uidex:[font:inherit] uidex:cursor-pointer uidex:enabled:hover:bg-hover uidex:disabled:opacity-60 uidex:disabled:cursor-default ${variants[variant]} ${className}`}
                onContextMenu={preventBrowserMenu}
                onClick={() => {
                    setActive(open ? null : current);
                }}
                onKeyDown={(event) => {
                    if (event.ctrlKey || event.metaKey) return;
                    switch (event.key) {
                        case "Tab":
                            setActive(null);
                            return;
                        case "Escape":
                            if (!open) return;
                            setActive(null);
                            break;
                        case "ArrowDown":
                        case "ArrowUp":
                            setActive(
                                open
                                    ? Math.max(
                                          0,
                                          Math.min(options.length - 1, current + (event.key === "ArrowDown" ? 1 : -1)),
                                      )
                                    : current,
                            );
                            break;
                        case "Home":
                            setActive(0);
                            break;
                        case "End":
                            setActive(options.length - 1);
                            break;
                        case "Enter":
                        case " ":
                            if (open) pick(current);
                            else setActive(current);
                            break;
                        default: {
                            if (event.key.length !== 1 || event.altKey) return;
                            const time = performance.now();
                            const text =
                                (time - search.current.time < 600 ? search.current.text : "") + event.key.toLowerCase();
                            search.current = { time, text };
                            const index = options.findIndex((option) => option.label.toLowerCase().startsWith(text));
                            if (index >= 0) setActive(index);
                        }
                    }
                    event.preventDefault();
                    event.stopPropagation();
                }}
            >
                <span className="uidex:truncate">{options[selected]?.label ?? placeholder}</span>
                <ChevronDownIcon className="uidex:text-muted uidex:size-[14px]!" />
            </button>
            {open && (
                <span
                    ref={list}
                    id={id}
                    data-component="Select"
                    popover="manual"
                    role="listbox"
                    aria-label={label}
                    onContextMenu={preventBrowserMenu}
                    onMouseDown={(event) => {
                        event.preventDefault();
                    }}
                    className={
                        surface +
                        " uidex:fixed uidex:inset-auto uidex:m-0 uidex:w-max uidex:max-w-[calc(100vw_-_8px)] uidex:max-h-[320px] uidex:overflow-auto uidex:overscroll-contain uidex:border uidex:border-solid uidex:border-line uidex:p-1 uidex:shadow-md uidex:font-normal"
                    }
                >
                    {options.map((option, index) => (
                        <span
                            key={option.value}
                            id={id + "-" + String(index)}
                            role="option"
                            aria-selected={index === selected}
                            className={`uidex:flex uidex:items-center uidex:justify-between uidex:gap-4 uidex:px-2 uidex:py-1 uidex:pointer-coarse:min-h-[44px] uidex:cursor-pointer uidex:aria-selected:text-accent ${index === selected ? "uidex:bg-selection" : index === current ? "uidex:bg-hover" : ""}`}
                            onPointerMove={(event) => {
                                if (event.pointerType === "mouse") setActive(index);
                            }}
                            onClick={(event) => {
                                event.preventDefault();
                                pick(index);
                            }}
                        >
                            <span className="uidex:wrap-anywhere">{option.label}</span>
                            {index === selected && <CheckIcon />}
                        </span>
                    ))}
                </span>
            )}
        </>
    );
}
