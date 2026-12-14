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

export const Truncated: StoryObj<typeof meta> = {
    args: {
        data: {
            columns: meta.args.data.columns,
            rows: Array.from({ length: 80 }, (_, i) => ["Region " + String(i + 1), i % 7]),
            rowCount: 2400,
            truncated: true,
        },
        target: "sales.regions",
    },
};

export const LongCellValues: StoryObj<typeof meta> = {
    args: {
        label: "Event payloads",
        data: {
            columns: [
                { name: "id", typeId: 23 },
                { name: "payload", typeId: 3802 },
                { name: "source", typeId: 25 },
            ],
            rows: Array.from({ length: 100 }, (_, i) => [
                i + 1,
                JSON.stringify({ message: i === 0 ? "Long event description ".repeat(256) : "Received" }),
                i === 90 ? "asynchronous reconciliation worker" : "web",
            ]),
        },
    },
};
