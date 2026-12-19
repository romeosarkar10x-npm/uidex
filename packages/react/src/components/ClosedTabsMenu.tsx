import { useRef, useState } from "react";
import type { ClosedTab } from "../drafts.js";
import { HistoryIcon } from "../icons.js";
import { ActionMenu, type MenuPoint } from "./ActionMenu.js";

export function ClosedTabsMenu({
    closed,
    disabled,
    onReopen,
    className,
}: {
    closed: ClosedTab[];
    disabled: boolean;
    onReopen: (id: number) => void;
    className: string;
}) {
    const trigger = useRef<HTMLButtonElement>(null);
    const [point, setPoint] = useState<MenuPoint | null>(null);
    const label = "Recently closed SQL tabs";
    return (
        <div data-component="ClosedTabsMenu" className="uidex:flex uidex:flex-none">
            <button
                type="button"
                ref={trigger}
                className={className}
                aria-label={label}
                data-uidex-tip={closed.length ? label : "No recently closed SQL tabs"}
                disabled={disabled || !closed.length}
                aria-haspopup="menu"
                aria-expanded={!!point}
                onClick={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    setPoint(point ? null : { x: rect.left, y: rect.bottom });
                }}
            >
                <HistoryIcon />
            </button>
            {point && closed.length > 0 && !disabled && (
                <ActionMenu
                    point={point}
                    trigger={trigger.current}
                    label={label}
                    actions={closed.map(({ id, name, closedAt }) => ({
                        value: String(id),
                        label: name ?? "Untitled " + String(id),
                        hint: new Date(closedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
                    }))}
                    onClose={() => {
                        setPoint(null);
                        trigger.current?.focus({ preventScroll: true });
                    }}
                    onPick={(value) => {
                        onReopen(Number(value));
                    }}
                />
            )}
        </div>
    );
}
