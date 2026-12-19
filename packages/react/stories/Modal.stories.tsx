import type { Meta } from "@storybook/react-vite";
import { userEvent } from "storybook/test";
import { Showcase, type Story } from "./Showcase.js";

export default {
    id: "modal",
    title: "Workspaces/Database dialog",
    component: Showcase,
    args: { dialog: true },
    play: async ({ canvas }) => {
        await userEvent.click(await canvas.findByRole("button", { name: "Open database" }));
    },
} satisfies Meta<typeof Showcase>;
export const Workbench: Story = {};
export const Unsupported: Story = { args: { unsupported: true } };

export const PersistentSql: Story = { args: { sql: "", draftStorageKey: "uidex:storybook:modal-persistent-sql:v1" } };
