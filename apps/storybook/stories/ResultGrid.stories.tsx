import type { Meta, StoryObj } from "@storybook/react-vite";
import { ResultGrid } from "@uidex-kit/react";

const meta = {
    title: "Results/Standalone grid",
    component: ResultGrid,
    args: {
        label: "Orders",
        data: {
            columns: [
                { name: "region", typeId: 25 },
                { name: "orders", typeId: 23 },
            ],
            rows: [
                ["East", 18],
                ["North", 24],
                ["West", null],
            ],
        },
    },
} satisfies Meta<typeof ResultGrid>;
export default meta;
export const Orders: StoryObj<typeof meta> = {};
