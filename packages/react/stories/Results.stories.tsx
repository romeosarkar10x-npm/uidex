import type { Meta } from "@storybook/react-vite";
import { Showcase, run, type Story } from "./Showcase.js";
import { queries } from "./fixture.js";

export default { id: "results", title: "Results/Query states", component: Showcase } satisfies Meta<typeof Showcase>;
export const PopulatedWithNull: Story = { play: run() };
export const WideRows: Story = { args: { sql: queries.wide }, play: run() };
export const Loading: Story = { args: { sql: queries.loading }, play: run() };
export const SqlError: Story = { args: { sql: queries.error }, play: run() };
export const ReadOnlyDenial: Story = { args: { sql: queries.update }, play: run() };
export const CommandSuccess: Story = { args: { sql: queries.update }, play: run(false, true) };
export const RunAllResultTabs: Story = {
    args: { sql: [queries.customers, queries.totals].join("\n\n") },
    play: run(true),
};
export const RunAllRollback: Story = {
    args: { sql: [queries.update, queries.error].join("\n\n") },
    play: run(true, true),
};

export const OverflowingResultTabs: Story = {
    args: { sql: Array.from({ length: 32 }, (_, i) => (i % 2 ? queries.customers : queries.totals)).join("\n") },
    play: run(true),
};

export const MixedStatements: Story = {
    args: { sql: [queries.update, queries.customers].join("\n") },
    play: run(true, true),
};
export const CommandsOnly: Story = {
    args: { sql: [queries.update, queries.update].join("\n") },
    play: run(true, true),
};
