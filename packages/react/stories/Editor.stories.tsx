import { userEvent, waitFor, expect } from "storybook/test";
import type { Meta } from "@storybook/react-vite";
import { Showcase, type Story } from "./Showcase.js";
import { queries } from "./fixture.js";

export default { id: "sql-editor", title: "SQL Editor/Editor", component: Showcase } satisfies Meta<typeof Showcase>;
export const Blank: Story = { args: { sql: "" } };
export const MultipleStatements: Story = { args: { sql: [queries.customers, queries.totals].join("\n\n") } };
export const Formatting: Story = {
    args: { sql: "select id,name from sales.customers;\n\nselect region,orders from sales.regions;" },
};

export const EditorTabs: Story = {
    play: async ({ canvas }) => {
        await waitFor(async () => expect(canvas.getByRole("button", { name: "Run all" })).toBeEnabled());
        await userEvent.click(canvas.getByRole("button", { name: "New SQL tab" }));
        await userEvent.click(canvas.getByRole("tab", { name: "Untitled 1" }));
    },
};
