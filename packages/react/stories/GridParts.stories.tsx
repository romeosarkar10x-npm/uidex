import type { Meta, StoryObj } from "@storybook/react-vite";
import { userEvent } from "storybook/test";
import { useState } from "react";
import { ResultGrid } from "../src/index.js";
import { ResultCell as Cell } from "../src/components/ResultCell.js";
import { ResultExportMenu as ExportMenu } from "../src/components/ResultExportMenu.js";
import { ResultPagination as Pagination } from "../src/components/ResultPagination.js";
import { Example, rule } from "./Example.js";
import { customers, shipments } from "./fixture.js";

export default { title: "Results/Grid components" } satisfies Meta;

export const ResultCell = {
    name: "ResultCell",
    render: () => (
        <Example
            name="ResultCell"
            description="Values are formatted using the database type. NULL follows the current display preference."
        >
            <dl className="demo:m-0">
                {customers.columns.map(({ name, typeId }, i) => (
                    <div key={name} className="demo:grid demo:grid-cols-2 demo:py-2 demo:even:bg-wash demo:px-2">
                        <dt>{name}</dt>
                        <dd className="demo:m-0 demo:font-code">
                            <Cell cell={customers.rows[2]?.[i] ?? null} typeId={typeId} />
                        </dd>
                    </div>
                ))}
            </dl>
        </Example>
    ),
};
export const ResultRow: StoryObj = {
    play: async ({ canvas }) => {
        await userEvent.click(await canvas.findByRole("rowheader", { name: "2" }));
    },
    name: "ResultRow",
    render: () => (
        <Example
            name="ResultRow"
            description="Click the row number to select a complete customer record. Drag to extend the selection."
        >
            <ResultGrid data={customers} />
        </Example>
    ),
};
export const ResultColumnHeaders: StoryObj = {
    play: async ({ canvas }) => {
        await userEvent.click(await canvas.findByRole("columnheader", { name: "region" }));
    },
    name: "ResultColumnHeaders",
    render: () => (
        <Example
            name="ResultColumnHeaders"
            description="Click a header to cycle through ascending, descending, and original order."
        >
            <ResultGrid data={customers} />
        </Example>
    ),
};
const longData = {
    ...customers,
    rows: Array.from({ length: 2000 }, (_, i) => [i + 1, "Customer " + String(i + 1), i % 2 ? "East" : "West"]),
};
export const VirtualResultRows = {
    name: "VirtualResultRows",
    render: () => (
        <Example
            name="VirtualResultRows"
            description="Scroll through 2,000 records. The grid renders only the visible rows and a small buffer."
        >
            <div className="demo:flex demo:flex-col demo:h-[320px]">
                <ResultGrid data={longData} />
            </div>
        </Example>
    ),
};
export const ResultCopyMenu: StoryObj = {
    name: "ResultCopyMenu",
    render: () => (
        <Example name="ResultCopyMenu" description="Right-click a cell or a selection to choose a clipboard format.">
            <ResultGrid data={customers} target="sales.customers" />
        </Example>
    ),
    play: async ({ canvas }) => {
        const target = await canvas.findByRole("gridcell", { name: "Cedar Press" });
        const box = target.getBoundingClientRect();
        await userEvent.pointer({
            target,
            coords: { x: box.left + 10, y: box.bottom },
            keys: "[MouseRight]",
        });
    },
};
export const ResultExportMenu = {
    name: "ResultExportMenu",
    render: () => (
        <Example name="ResultExportMenu" description="Download four sample customers in the selected file format.">
            <ExportMenu data={customers} target="sales.customers" />
        </Example>
    ),
};

function PageDemo() {
    const [current, setPage] = useState(1);
    const offset = (current - 1) * 2;
    return (
        <div data-component="PageDemo" className={rule}>
            <ResultGrid
                data={{ ...customers, rows: customers.rows.slice(offset, offset + 2), done: current === 2 }}
                offset={offset}
                pagination={
                    <Pagination
                        current={current}
                        canGoBack={current > 1}
                        canGoForward={current < 2}
                        onPrevious={() => {
                            setPage(current - 1);
                        }}
                        onNext={() => {
                            setPage(current + 1);
                        }}
                    />
                }
            />
        </div>
    );
}
export const ResultPagination = {
    name: "ResultPagination",
    render: () => (
        <Example name="ResultPagination" description="Page through four customers, two records at a time.">
            <PageDemo />
        </Example>
    ),
};

export const ResultTable = {
    name: "ResultTable",
    render: () => (
        <Example
            name="ResultTable"
            description="Select a range and scroll horizontally to inspect wide records. The first column holds the row numbers."
        >
            <ResultGrid data={shipments} target="sales.shipments" />
        </Example>
    ),
};
