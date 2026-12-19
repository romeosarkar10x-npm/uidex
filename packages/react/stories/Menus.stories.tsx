import { useRef, useState } from "react";
import type { Meta } from "@storybook/react-vite";
import { ActionMenu as Menu, type MenuPoint } from "../src/components/ActionMenu.js";
import { ShortcutsTip as Shortcuts } from "../src/components/ShortcutsTip.js";
import { button } from "../src/components/styles.js";
import { Example, row } from "./Example.js";
export default { title: "Components/Menus" } satisfies Meta;
function MenuDemo() {
    const [point, setPoint] = useState<MenuPoint | null>(null);
    const [choice, pick] = useState("No action selected");
    const trigger = useRef<HTMLButtonElement>(null);
    return (
        <div data-component="MenuDemo" className={row}>
            <button
                ref={trigger}
                type="button"
                className={button}
                aria-haspopup="menu"
                aria-expanded={!!point}
                onClick={(event) => {
                    const box = event.currentTarget.getBoundingClientRect();
                    setPoint(point ? null : { x: box.left, y: box.bottom });
                }}
                onContextMenu={(event) => {
                    event.preventDefault();
                    setPoint({ x: event.clientX, y: event.clientY });
                }}
            >
                SQL actions
            </button>
            <output>{choice}</output>
            {point && (
                <Menu
                    point={point}
                    trigger={trigger.current}
                    label="SQL actions"
                    actions={[
                        { label: "Run statement", value: "Run statement", hint: "Shift+Enter" },
                        { label: "Run all", value: "Run all", hint: "Ctrl+Shift+Enter" },
                        { label: "Format SQL", value: "Format SQL", divider: true },
                        { label: "Stop", value: "Stop", disabled: true },
                    ]}
                    onClose={() => {
                        setPoint(null);
                        trigger.current?.focus();
                    }}
                    onPick={pick}
                />
            )}
        </div>
    );
}
export const ActionMenu = {
    name: "ActionMenu",
    render: () => (
        <Example
            name="ActionMenu"
            description="Click or right-click the trigger. Choose an action to display its name, or press Escape to dismiss."
        >
            <MenuDemo />
        </Example>
    ),
};
export const Tooltip = {
    render: () => (
        <Example
            name="Tooltip"
            kind="Public"
            description="Hover over either target to see a shortcut or the full text of a clipped identifier."
        >
            <div className={row}>
                <button className={button} type="button" data-uidex-tip="Run the selected SQL (Shift+Enter)">
                    Run selection
                </button>
                <span className="demo:truncate demo:w-44 demo:font-code" data-uidex-tip="">
                    activity_summary_by_region_and_reporting_period
                </span>
            </div>
        </Example>
    ),
};
export const ShortcutsTip = {
    name: "ShortcutsTip",
    render: () => (
        <Example name="ShortcutsTip" description="Open the result grid keyboard reference for each platform.">
            <div className={row + " demo:relative demo:mt-[40vh]"}>
                Windows and Linux <Shortcuts mac={false} />
                macOS <Shortcuts mac />
            </div>
        </Example>
    ),
};
