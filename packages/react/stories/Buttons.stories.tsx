import type { Meta } from "@storybook/react-vite";
import { useState } from "react";
import { IconButton as IconControl } from "../src/components/IconButton.js";
import { PlayIcon, RefreshIcon, SettingsIcon } from "../src/icons.js";
import { button, primaryButton, tableAction } from "../src/components/styles.js";
import { Example, row, stack } from "./Example.js";

export default { title: "Components/Buttons" } satisfies Meta;
function ButtonDemo({ icons = false }: { icons?: boolean }) {
    const [last, setLast] = useState("Choose an action");
    return (
        <div data-component="ButtonDemo" className={stack}>
            <div className={row}>
                {icons ? (
                    <>
                        <IconControl
                            label="Settings"
                            onClick={() => {
                                setLast("Settings");
                            }}
                        >
                            <SettingsIcon />
                        </IconControl>
                        <IconControl
                            label="Refresh"
                            variant="table"
                            onClick={() => {
                                setLast("Refresh");
                            }}
                        >
                            <RefreshIcon />
                        </IconControl>
                        <IconControl label="Run unavailable" disabled>
                            <PlayIcon />
                        </IconControl>
                    </>
                ) : (
                    <>
                        <button
                            type="button"
                            className={primaryButton}
                            onClick={() => {
                                setLast("Run statement");
                            }}
                        >
                            <PlayIcon />
                            Run statement
                        </button>
                        <button
                            type="button"
                            className={button}
                            onClick={() => {
                                setLast("Run all");
                            }}
                        >
                            Run all
                        </button>
                        <button
                            type="button"
                            className={tableAction}
                            onClick={() => {
                                setLast("Copy");
                            }}
                        >
                            Copy
                        </button>
                        <button type="button" className={button} disabled>
                            Stop
                        </button>
                    </>
                )}
            </div>
            <output className="demo:text-subtle">{last}</output>
        </div>
    );
}
export const Button = {
    render: () => (
        <Example
            name="Button"
            kind="Style"
            description="Compare primary, secondary, table, and disabled actions. The output shows which action you pressed."
        >
            <ButtonDemo />
        </Example>
    ),
};
export const IconButton = {
    name: "IconButton",
    render: () => (
        <Example name="IconButton" description="Hover over the bordered and borderless buttons to see their labels.">
            <ButtonDemo icons />
        </Example>
    ),
};
