import type { Meta } from "@storybook/react-vite";
import { userEvent, waitFor, expect } from "storybook/test";
import { Showcase, type Story } from "./Showcase.js";

export default { id: "schema-sidebar", title: "Database/Schema sidebar", component: Showcase } satisfies Meta<
    typeof Showcase
>;
async function showSidebar({ canvas, canvasElement }: Parameters<NonNullable<Story["play"]>>[0]) {
    await waitFor(async () => expect(canvas.getByRole("button", { name: "Run all" })).toBeEnabled());
    const layout = canvasElement.querySelector('[data-component="SidebarLayout"]');
    if (layout && layout.getBoundingClientRect().width < 768) {
        await userEvent.click(await canvas.findByRole("button", { name: "Show tables" }));
    }
}
export const BrowseTables: Story = {
    play: async (context) => {
        await showSidebar(context);
        await userEvent.click(await context.canvas.findByRole("button", { name: "Toggle columns for customers" }));
    },
};
export const SlowRefresh: Story = {
    args: { refreshDelayMs: 5000 },
    play: async (context) => {
        await showSidebar(context);
        const refresh = await context.canvas.findByRole("button", { name: "Refresh the tables" });
        await waitFor(async () => expect(refresh).toBeEnabled());
        await userEvent.click(refresh);
    },
};

export const EmptySchema: Story = { args: { emptySchema: true, sql: "SELECT 1;" }, play: showSidebar };

export const LargeMixedCatalog: Story = { args: { largeCatalog: true }, play: showSidebar };

export const ViewsAndRoutines: Story = {
    args: { largeCatalog: true },
    play: async (context) => {
        await showSidebar(context);
        await userEvent.type(
            await context.canvas.findByRole("searchbox", { name: "Filter the objects by name" }),
            "activity",
        );
    },
};
