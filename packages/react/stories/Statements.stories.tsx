import { ResultSummary as Summary } from "../src/components/Results.js";
import { useState } from "react";
import type { Meta } from "@storybook/react-vite";
import type { StatementResult } from "@uidex-kit/protocol";
import { ScriptResults as Script } from "../src/components/ScriptResults.js";
import { Statements as Log, StatementsToggle as Toggle } from "../src/components/Statements.js";
import { Results as Output } from "../src/index.js";
import { Example, stack } from "./Example.js";
import { Session } from "./Session.js";
import { customers, totals, queries } from "./fixture.js";

export default { title: "Results/Statements" } satisfies Meta;
const statements: StatementResult[] = [
    { command: "UPDATE", rowCount: 1, columns: [], rows: [], truncated: false },
    ...[customers, totals].map(({ columns, rows }) => ({
        command: "SELECT",
        rowCount: rows.length,
        columns,
        rows,
        truncated: false,
    })),
];
const targets = [null, "sales.customers", "sales.regions"];
export const Results = {
    render: () => (
        <Example
            name="Results"
            kind="Public"
            description="A query result with a summary, copy actions, and export formats."
        >
            <Session setup={(e) => void e.run(queries.customers)}>
                {(explorer) => <Output explorer={explorer} />}
            </Session>
        </Example>
    ),
};
export const ScriptResults = {
    name: "ScriptResults",
    render: () => (
        <Example
            name="ScriptResults"
            description="Inspect an update followed by two queries. Open Statements to see every outcome."
        >
            <Script statements={statements} targets={targets} />
        </Example>
    ),
};
export const ScriptResultTabs = {
    name: "ScriptResultTabs",
    render: () => (
        <Example
            name="ScriptResultTabs"
            description="Use the arrow keys or click a result tab to switch between customers and order totals."
        >
            <Script statements={statements.slice(1)} targets={targets.slice(1)} />
        </Example>
    ),
};
export const Statements = {
    render: () => (
        <Example name="Statements" description="The statement log includes commands that return no result set.">
            <Log id="log" statements={statements} hidden={false} standalone />
        </Example>
    ),
};
function LogDemo() {
    const [expanded, setExpanded] = useState(false);
    return (
        <div data-component="LogDemo" className={stack + " demo:justify-items-start"}>
            <Toggle
                id="log"
                count={statements.length}
                expanded={expanded}
                onToggle={() => {
                    setExpanded(!expanded);
                }}
            />
            <Log id="log" statements={statements} hidden={!expanded} standalone />
        </div>
    );
}
export const StatementsToggle = {
    name: "StatementsToggle",
    render: () => (
        <Example name="StatementsToggle" description="Expand or collapse the log for a three-statement script.">
            <LogDemo />
        </Example>
    ),
};

export const ResultSummary = {
    name: "ResultSummary",
    render: () => (
        <Example
            name="ResultSummary"
            description="Compare a partial page, a complete query, and a command that changed one row."
        >
            <div className={stack}>
                <Summary page={{ ...customers, done: false }} offset={100} />
                <Summary page={customers} offset={0} />
                <Summary page={{ rows: [], columns: [], done: true, affectedRows: 1 }} offset={0} />
            </div>
        </Example>
    ),
};
