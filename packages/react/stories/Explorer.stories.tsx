import type { Meta } from "@storybook/react-vite";
import { Showcase, type Story } from "./Showcase.js";

export default { id: "explorer", title: "Workspaces/Explorer", component: Showcase } satisfies Meta<typeof Showcase>;
export const Inline: Story = {};
