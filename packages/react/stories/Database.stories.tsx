import { userEvent } from "storybook/test";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ConnectionBar as Bar, type Explorer } from "../src/index.js";
import { TableList as Tables } from "../src/components/TableList.js";
import { CatalogRelation as Relation } from "../src/components/CatalogRelation.js";
import { CatalogSchema as Schema, groupCatalog } from "../src/components/CatalogSchema.js";
import { catalog } from "./fixture.js";
import { Example, rule, stack } from "./Example.js";
import { Session } from "./Session.js";

export default { title: "Database/Components" } satisfies Meta;
export const ConnectionBar = {
    name: "ConnectionBar",
    render: () => (
        <Example
            name="ConnectionBar"
            kind="Public"
            description="Switch the in-memory connection between read-only and read/write access."
        >
            <Session>{(explorer) => <Bar explorer={explorer} />}</Session>
        </Example>
    ),
};

function TableDemo({ explorer }: { explorer: Explorer }) {
    const [opened, setOpened] = useState("");
    return (
        <div data-component="TableDemo" className={stack}>
            <div className={rule + " demo:h-[min(55dvh,460px)] demo:max-w-[340px] demo:min-h-[250px] demo:@container"}>
                <Tables
                    explorer={explorer}
                    onOpenTab={() => {
                        const state = explorer.store.getState();
                        setOpened(state.dataTabs.get(state.activeTab)?.sql ?? state.draft);
                    }}
                />
            </div>
            {opened && <code className="demo:font-code demo:wrap-anywhere">{opened}</code>}
        </div>
    );
}
export const TableList = {
    name: "TableList",
    render: () => (
        <Example
            name="TableList"
            description="Filter a large catalog, switch schemas, or open a table to preview the generated SQL."
        >
            <Session large>{(explorer) => <TableDemo explorer={explorer} />}</Session>
        </Example>
    ),
};

const [schema] = groupCatalog(catalog, [], true);
const columns = catalog.filter((c) => c.table === "customers");
function CatalogDemo({ single = false }: { single?: boolean }) {
    const [expanded, setExpanded] = useState(new Set(["customers"]));
    const [action, setAction] = useState("");
    function toggle(id: string) {
        const next = new Set(expanded);
        if (!next.delete(id)) next.add(id);
        setExpanded(next);
    }
    const actions = {
        openTab: setAction,
        browseData: ({ table }: { table: string }) => {
            setAction("Browse " + table);
        },
    };
    return (
        <div data-component="CatalogDemo" className={stack}>
            <div className={rule + " demo:max-w-[320px] demo:p-1"}>
                {single ? (
                    <Relation
                        {...actions}
                        name="customers"
                        cols={columns}
                        open={expanded.has("customers")}
                        onToggle={() => {
                            toggle("customers");
                        }}
                    />
                ) : (
                    schema && <Schema {...actions} schema={schema} heading expanded={expanded} toggle={toggle} />
                )}
            </div>
            <output className="demo:font-code demo:wrap-anywhere">{action}</output>
        </div>
    );
}
export const CatalogSchema = {
    name: "CatalogSchema",
    render: () => (
        <Example name="CatalogSchema" description="Expand the tables in the sales schema to inspect column types.">
            <CatalogDemo />
        </Example>
    ),
};
export const CatalogRelation = {
    name: "CatalogRelation",
    render: () => (
        <Example
            name="CatalogRelation"
            description="Click the chevron or empty row space to toggle columns. Click the table name to browse data. The output shows the requested action."
        >
            <CatalogDemo single />
        </Example>
    ),
};
export const CatalogRelationMenu: StoryObj = {
    name: "CatalogRelationMenu",
    render: () => (
        <Example
            name="CatalogRelationMenu"
            description="Right-click customers or press Shift+F10 to copy identifiers or generate SQL."
        >
            <CatalogDemo single />
        </Example>
    ),
    play: async ({ canvas }) => {
        const trigger = await canvas.findByRole("button", { name: "customers" });
        trigger.focus();
        await userEvent.keyboard("{Shift>}{F10}{/Shift}");
    },
};
