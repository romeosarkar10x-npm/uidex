import type { Meta } from "@storybook/react-vite";
import { Showcase, type Story } from "./Showcase.js";
import { queries } from "./fixture.js";

export default { title: "SQL editor", component: Showcase } satisfies Meta<typeof Showcase>;
export const Blank: Story = { args: { sql: "" } };
export const MultipleStatements: Story = { args: { sql: [queries.customers, queries.totals].join("\n\n") } };
export const Formatting: Story = {
    args: { sql: "select id,name from sales.customers;\n\nselect region,orders from sales.regions;" },
};
