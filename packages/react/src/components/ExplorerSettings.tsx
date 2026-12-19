import { preventBrowserMenu } from "./preventBrowserMenu.js";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
    choices,
    defaultExplorerSettings,
    explorerStyle,
    useExplorerTheme,
    indentOptions,
    useExplorerSettings,
    type SettingsProps,
    type ExplorerPreferences,
} from "../settings.js";
import { CloseIcon, SettingsIcon } from "../icons.js";
import { IconButton } from "./IconButton.js";
import { button, field, surface } from "./styles.js";
import { useOverlayScrollbars } from "./useOverlayScrollbars.js";

function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
    return (
        <fieldset
            data-component="SettingsSection"
            className="uidex:min-w-0 uidex:m-0 uidex:p-0 uidex:border-0 uidex:rounded-none"
        >
            <legend className="uidex:p-0 uidex:mb-2 uidex:text-accent uidex:font-semibold uidex:text-[15px]">
                {title}
            </legend>
            <div className="uidex:[border-top:1px_solid_var(--uidex-paint-line)]">{children}</div>
        </fieldset>
    );
}

export function ExplorerSettings(props: SettingsProps) {
    useOverlayScrollbars();
    const { settings, onSettingsChange } = useExplorerSettings(props);
    const theme = useExplorerTheme(settings.theme);
    const set = <K extends keyof ExplorerPreferences>(name: K, value: ExplorerPreferences[K]) => {
        onSettingsChange({ ...settings, [name]: value });
    };
    const row =
        "uidex:flex uidex:items-center uidex:justify-between uidex:gap-3 uidex:min-h-[42px] uidex:py-1 uidex:[border-bottom:1px_solid_var(--uidex-paint-line)]";
    function select(name: keyof ExplorerPreferences, label: string, labels?: readonly string[]) {
        const options = choices[name];
        return (
            <label className={row}>
                {label}
                <select
                    className={
                        field + " uidex:w-[9rem] uidex:max-w-[55%] uidex:px-2 uidex:font-normal uidex:cursor-pointer"
                    }
                    value={String(settings[name])}
                    onChange={(event) => {
                        const option = options[event.currentTarget.selectedIndex];
                        if (option !== undefined) set(name, option);
                    }}
                >
                    {options.map((value, index) => (
                        <option key={String(value)} value={String(value)}>
                            {labels?.[index] ?? String(value) + " px"}
                        </option>
                    ))}
                </select>
            </label>
        );
    }
    function toggle(name: "vimMode" | "vimCursorTrails" | "wordWrap" | "lineNumbers", label: string) {
        return (
            <label className={row + " uidex:cursor-pointer uidex:has-[:disabled]:opacity-55"}>
                {label}
                <input
                    type="checkbox"
                    className="uidex:appearance-none uidex:rounded-none uidex:box-border uidex:size-[17px] uidex:grid uidex:place-content-center uidex:shrink-0 uidex:m-0 uidex:cursor-pointer uidex:border uidex:border-solid uidex:border-muted uidex:bg-surface uidex:checked:bg-accent uidex:checked:border-accent uidex:checked:after:content-[''] uidex:checked:after:w-[4px] uidex:checked:after:h-[8px] uidex:checked:after:-translate-y-px uidex:checked:after:rotate-45 uidex:checked:after:border-solid uidex:checked:after:border-on-accent uidex:checked:after:[border-width:0_2px_2px_0] uidex:forced-colors:appearance-auto"
                    checked={settings[name]}
                    disabled={name === "vimCursorTrails" && !settings.vimMode}
                    onChange={(event) => {
                        set(name, event.currentTarget.checked);
                    }}
                />
            </label>
        );
    }
    return (
        <div
            data-component="ExplorerSettings"
            onContextMenu={preventBrowserMenu}
            className={surface + " uidex:grid uidex:gap-6 uidex:min-w-0"}
            data-uidex-theme={theme}
            style={explorerStyle(settings)}
        >
            <SettingsSection title="Appearance">
                {select("theme", "Theme", ["System", "Light", "Dark"])}
                {select("density", "Interface density", ["Compact", "Comfortable"])}
                {select("fontSize", "Font size")}
            </SettingsSection>
            <SettingsSection title="SQL editor">
                {select(
                    "indentation",
                    "Indentation",
                    indentOptions.map((o) => o.label),
                )}
                {toggle("wordWrap", "Wrap long lines")}
                {toggle("lineNumbers", "Line numbers")}
                {toggle("vimMode", "Vim mode")}
                {toggle("vimCursorTrails", "Vim cursor trails")}
            </SettingsSection>
            <SettingsSection title="Results">
                {select("rowHeight", "Row height")}
                {select("nullDisplay", "Show NULL as", ["null", "NULL", "—", "Blank"])}
            </SettingsSection>
            <div className="uidex:flex uidex:items-center uidex:justify-between uidex:gap-3 uidex:flex-wrap">
                <span className="uidex:text-muted uidex:text-[13px]">Changes apply immediately.</span>
                <button
                    type="button"
                    className={button}
                    onClick={() => {
                        onSettingsChange({ ...defaultExplorerSettings });
                    }}
                >
                    Reset to defaults
                </button>
            </div>
        </div>
    );
}

export function ExplorerSettingsButton() {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDialogElement>(null);
    const id = useId();
    useEffect(() => {
        if (!open) return;
        const dialog = ref.current;
        dialog?.showModal();
        return () => dialog?.close();
    }, [open]);
    return (
        <div data-component="ExplorerSettingsButton" className="uidex:ml-auto uidex:shrink-0">
            <IconButton
                label="Explorer settings"
                variant="table"
                aria-haspopup="dialog"
                onClick={() => {
                    setOpen(true);
                }}
            >
                <SettingsIcon />
            </IconButton>
            <dialog
                ref={ref}
                aria-labelledby={id}
                onCancel={() => {
                    setOpen(false);
                }}
                className={
                    surface +
                    " uidex:w-[min(32rem,calc(100%_-_24px))] uidex:max-h-[90dvh] uidex:p-0 uidex:border uidex:border-solid uidex:border-line uidex:shadow-xl uidex:backdrop:bg-black/40"
                }
            >
                {open && (
                    <>
                        <header className="uidex:sticky uidex:top-0 uidex:z-1 uidex:flex uidex:items-center uidex:justify-between uidex:bg-soft uidex:px-5 uidex:py-2 uidex:[border-bottom:1px_solid_var(--uidex-paint-line)]">
                            <h2 className="uidex:text-[18px] uidex:m-0 uidex:font-semibold" id={id}>
                                Explorer settings
                            </h2>
                            <IconButton
                                label="Close settings"
                                variant="table"
                                onClick={() => {
                                    setOpen(false);
                                }}
                            >
                                <CloseIcon />
                            </IconButton>
                        </header>
                        <div className="uidex:p-5">
                            <ExplorerSettings />
                        </div>
                    </>
                )}
            </dialog>
        </div>
    );
}
