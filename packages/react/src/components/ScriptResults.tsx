import { statementLog } from "./styles.js";
import { useState, useId } from "react";
import type { StatementResult } from "@uidex-kit/protocol";
import { ScriptResultTabs } from "./ScriptResultTabs.js";
import { ResultGrid } from "./ResultGrid.js";
export function ScriptResults({ statements, targets }: { statements: StatementResult[]; targets: (string | null)[] }) {
    const sets = statements
        .map((statement, index) => ({ statement, index }))
        .filter(({ statement }) => statement.columns.length);
    const [selected, select] = useState(0);
    const id = useId();

    const current = sets[selected];
    if (!statements.length)
        return (
            <p className="uidex:m-0" data-component="ScriptResults">
                The SQL has no statements to run.
            </p>
        );
    return (
        <div
            data-component="ScriptResults"
            className="uidex:flex uidex:min-h-0 uidex:min-w-0 uidex:flex-1 uidex:flex-col"
        >
            <ol className={statementLog} aria-label="Statements">
                {statements.map((s, i) => (
                    <li key={i}>
                        {s.command} · {s.rowCount.toLocaleString("en-US")} {s.rowCount === 1 ? "row" : "rows"}
                        {s.truncated && ` · the first ${s.rows.length.toLocaleString("en-US")} shown`}
                    </li>
                ))}
            </ol>
            {sets.length > 1 && <ScriptResultTabs sets={sets} selected={selected} select={select} id={id} />}
            {current && (
                <div
                    className="uidex:flex uidex:min-h-0 uidex:min-w-0 uidex:flex-1 uidex:flex-col"
                    role={sets.length > 1 ? "tabpanel" : undefined}
                    id={`${id}-panel`}
                    aria-labelledby={sets.length > 1 ? `${id}-tab-${String(selected)}` : undefined}
                >
                    <ResultGrid
                        key={selected}
                        data={current.statement}
                        target={targets[current.index] ?? null}
                        offset={0}
                        label={current.statement.command}
                    />
                </div>
            )}
        </div>
    );
}
