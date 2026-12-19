import { checkbox } from "../src/components/styles.js";
import type { Meta } from "@storybook/react-vite";
import { ExplorerSettings as Settings } from "../src/index.js";
import { ExplorerSettingsButton as Gear, SettingsSection as Section } from "../src/components/ExplorerSettings.js";
import { Example } from "./Example.js";

export default { title: "Settings/Preferences" } satisfies Meta;
export const ExplorerSettings = {
    name: "ExplorerSettings",
    render: () => (
        <Example
            name="ExplorerSettings"
            kind="Public"
            description="Adjust appearance, editor behavior, and results. These preferences are shared across the stories in this browser."
        >
            <div className="demo:max-w-[560px]">
                <Settings />
            </div>
        </Example>
    ),
};
export const ExplorerSettingsButton = {
    name: "ExplorerSettingsButton",
    render: () => (
        <Example
            name="ExplorerSettingsButton"
            description="Open settings in a dialog using the same gear as the connection bar."
        >
            <Gear />
        </Example>
    ),
};

export const SettingsSection = {
    name: "SettingsSection",
    render: () => (
        <Example
            name="SettingsSection"
            description="A labelled group of related controls. This example keeps its values local."
        >
            <Section title="Editor display">
                {["Line numbers", "Wrap long lines"].map((label) => (
                    <label
                        key={label}
                        className="demo:flex demo:justify-between demo:items-center demo:py-3 demo:[border-bottom:1px_solid_var(--uidex-paint-line)]"
                    >
                        {label}
                        <input type="checkbox" defaultChecked className={checkbox} />
                    </label>
                ))}
            </Section>
        </Example>
    ),
};
