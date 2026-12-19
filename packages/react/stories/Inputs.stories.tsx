import { useState } from "react";
import type { Meta } from "@storybook/react-vite";
import { Select as Picker } from "../src/index.js";
import { checkbox, field } from "../src/components/styles.js";
import { Example, row, stack } from "./Example.js";

export default { title: "Components/Inputs" } satisfies Meta;
const options = ["Sales", "Analytics", "Operations", "Finance"].map((label) => ({ value: label, label }));
function SelectDemo() {
    const [value, setValue] = useState("Sales");
    return (
        <div data-component="SelectDemo" className={stack}>
            {(["default", "compact", "inline"] as const).map((variant) => (
                <label key={variant} className={row}>
                    <span className="demo:w-20 demo:capitalize">{variant}</span>
                    <Picker
                        label={variant}
                        variant={variant}
                        options={options}
                        value={value}
                        onChange={setValue}
                        className={variant === "inline" ? "" : "demo:w-40"}
                    />
                </label>
            ))}
            <label className={row}>
                <span className="demo:w-20">Disabled</span>
                <Picker
                    label="Disabled"
                    disabled
                    options={options}
                    value={value}
                    onChange={setValue}
                    className="demo:w-40"
                />
            </label>
        </div>
    );
}
export const Select = {
    render: () => (
        <Example
            name="Select"
            kind="Public"
            description="Pick a schema to update every variant. Type a prefix or use the arrow keys and Enter."
        >
            <SelectDemo />
        </Example>
    ),
};
export const Checkbox = {
    render: () => (
        <Example
            name="Checkbox"
            kind="Style"
            description="Settings use native checkboxes with the explorer accent color."
        >
            <div className={stack}>
                {["Line numbers", "Wrap long lines", "Vim cursor trails"].map((name, i) => (
                    <label key={name} className={row}>
                        <input type="checkbox" className={checkbox} defaultChecked={i === 0} disabled={i === 2} />
                        {name}
                    </label>
                ))}
            </div>
        </Example>
    ),
};
export const TextField = {
    render: () => (
        <Example name="Text field" kind="Style" description="Shared fields for filtering tables and renaming SQL tabs.">
            <div className={row}>
                <input type="search" aria-label="Filter tables" placeholder="Filter tables" className={field} />
                <input aria-label="Tab name" defaultValue="Monthly sales" className={field} />
                <input aria-label="Disabled field" disabled value="Read-only" className={field} />
            </div>
        </Example>
    ),
};
