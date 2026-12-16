import { useMemo } from "react";
import { resultTargets } from "./resultTargets.js";
import { statementLog } from "./styles.js";
import { StatusNote } from "./StatusNote.js";
import { IconButton } from "./IconButton.js";
import { useStore } from "zustand";
import type { Explorer } from "../store.js";
import { ChevronLeftIcon, ChevronRightIcon } from "../icons.js";
import { ScriptResults } from "./ScriptResults.js";
import { ResultGrid } from "./ResultGrid.js";
export function Results({ explorer }: { explorer: Explorer }) {
    const statements = useStore(explorer.store, (s) => s.statements);
    const executedSql = useStore(explorer.store, (s) => s.executedSql);
    const count = statements?.length ?? 1;
    const targets = useMemo(() => resultTargets(executedSql, count), [executedSql, count]);
    const pages = useStore(explorer.store, (s) => s.pages);
    const current = useStore(explorer.store, (s) => s.page);
    const phase = useStore(explorer.store, (s) => s.phase);
    const problem = useStore(explorer.store, (s) => s.problem);
    const last = pages.at(-1);
    const page = pages.find((p) => p.number === current);
    const source = last?.source;
    const exportRows = useMemo(() => source?.rows.bind(source), [source]);
    const canFetch = phase === "more" || (!!source?.complete && !last?.data.done && phase !== "paging");
    const affected = last?.data.affectedRows;
    if (problem)
        return (
            <pre
                data-component="Results"
                className="uidex:font-code uidex:bg-[#fff3f2] uidex:text-[#742821] uidex:[border-left:3px_solid_#ac3737] uidex:whitespace-pre-wrap uidex:overflow-auto uidex:max-h-[15rem] uidex:wrap-anywhere uidex:py-[8px] uidex:px-[12px] uidex:mx-0 uidex:my-[8px]"
                role="alert"
            >
                {problem.kind === "database" ? "ERROR: " : ""}
                {problem.message}
                {problem.position && "\nAt character " + String(problem.position) + " of the SQL."}
                {problem.rolledBack && problem.kind !== "outcomeUnknown" && "\nThe transaction was rolled back."}
            </pre>
        );
    return (
        <div
            data-component="Results"
            className="uidex:font-interface uidex:flex uidex:flex-col uidex:w-full uidex:h-full uidex:min-w-0"
        >
            {phase === "stopped" && (
                <StatusNote>
                    {pages.length ? "Remaining results closed." : "Stopped. What the database had kept is still there."}
                </StatusNote>
            )}
            {statements && <ScriptResults statements={statements} targets={targets} />}
            {last && page && (
                <div className="uidex:flex uidex:min-h-0 uidex:flex-1 uidex:flex-col">
                    <ol className={statementLog} aria-label="Statements">
                        <li>
                            {affected != null
                                ? affected.toLocaleString("en-US") +
                                  " " +
                                  (affected === 1 ? "row affected" : "rows affected")
                                : last.data.columns.length
                                  ? (last.offset + last.data.rows.length).toLocaleString("en-US") +
                                    " rows " +
                                    (last.data.done ? "returned" : "loaded")
                                  : "Done"}
                        </li>
                    </ol>
                    {!!page.data.columns.length && (
                        <ResultGrid
                            exportRows={
                                source?.complete || phase === "more" || phase === "paging" ? exportRows : undefined
                            }
                            data={page.data}
                            target={targets[0] ?? null}
                            offset={page.offset}
                        />
                    )}
                    {(pages.length > 1 || canFetch || phase === "paging") && (
                        <div className="uidex:flex uidex:flex-wrap uidex:items-center uidex:gap-[8px] uidex:my-[12px] uidex:justify-end">
                            <IconButton
                                label="Previous page"
                                disabled={current === (pages[0]?.number ?? 1)}
                                onClick={() => {
                                    explorer.store.setState({ page: current - 1 });
                                }}
                            >
                                <ChevronLeftIcon />
                            </IconButton>
                            <span>Page {current}</span>
                            <IconButton
                                label="Next page"
                                disabled={current === last.number && !canFetch}
                                onClick={() => void explorer.next()}
                            >
                                <ChevronRightIcon />
                            </IconButton>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
