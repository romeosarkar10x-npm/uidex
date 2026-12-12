import { useState, useRef, useId } from "react";
import type { StatementResult } from "@uidex-kit/protocol";
import { ResultGrid } from "./ResultGrid.js";
export function ScriptResults({ statements }: { statements: StatementResult[] }) {
    const sets = statements
        .map((statement, index) => ({ statement, index }))
        .filter(({ statement }) => statement.columns.length);
    const [selected, select] = useState(0);
    const id = useId();
    const buttons = useRef<(HTMLButtonElement | null)[]>([]);
    const current = sets[selected];
    if (!statements.length) return <p data-component="ScriptResults">The SQL has no statements to run.</p>;
    return (
        <div data-component="ScriptResults" className="ux-results">
            <ol aria-label="Statements">
                {statements.map((s, i) => (
                    <li key={i}>
                        {s.command} · {s.rowCount.toLocaleString("en-US")} {s.rowCount === 1 ? "row" : "rows"}
                        {s.truncated && ` · the first ${s.rows.length.toLocaleString("en-US")} shown`}
                    </li>
                ))}
            </ol>
            {sets.length > 1 && (
                <div role="tablist" aria-label="Results" className="ux-result-tabs">
                    {sets.map(({ statement, index }, i) => (
                        <button
                            type="button"
                            role="tab"
                            key={index}
                            id={`${id}-tab-${String(i)}`}
                            aria-controls={`${id}-panel`}
                            aria-selected={i === selected}
                            tabIndex={i === selected ? 0 : -1}
                            ref={(node) => {
                                buttons.current[i] = node;
                            }}
                            onClick={() => {
                                select(i);
                            }}
                            onKeyDown={(event) => {
                                const target = {
                                    ArrowRight: (i + 1) % sets.length,
                                    ArrowLeft: (i + sets.length - 1) % sets.length,
                                    Home: 0,
                                    End: sets.length - 1,
                                }[event.key];
                                if (target === undefined) return;
                                event.preventDefault();
                                select(target);
                                buttons.current[target]?.focus();
                            }}
                        >
                            {index + 1} · {statement.command} <span>{statement.rowCount.toLocaleString("en-US")}</span>
                        </button>
                    ))}
                </div>
            )}
            {current && (
                <div
                    role={sets.length > 1 ? "tabpanel" : undefined}
                    id={`${id}-panel`}
                    aria-labelledby={sets.length > 1 ? `${id}-tab-${String(selected)}` : undefined}
                >
                    <ResultGrid key={selected} data={current.statement} offset={0} label={current.statement.command} />
                </div>
            )}
        </div>
    );
}
