import { preventBrowserMenu } from "./preventBrowserMenu.js";
import { useOverlayScrollbars } from "./useOverlayScrollbars.js";
import type { QueryPage } from "@uidex-kit/protocol";
import { useMemo } from "react";
import { resultTargets } from "./resultTargets.js";
import { StatusNote } from "./StatusNote.js";
import { ResultPagination } from "./ResultPagination.js";
import { useStore } from "zustand";
import type { Explorer } from "../store.js";
import { ScriptResults } from "./ScriptResults.js";
import { ResultGrid } from "./ResultGrid.js";
export function Results({ explorer }: { explorer: Explorer }) {
    useOverlayScrollbars();
    const scroll = useStore(explorer.store, (s) => s.dataTabs.get(s.activeTab)?.scroll);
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
    const summary = last && <ResultSummary page={last.data} offset={last.offset} />;
    if (problem)
        return (
            <pre
                data-component="Results"
                onContextMenu={preventBrowserMenu}
                className="uidex:scrollbars uidex:font-code uidex:bg-error-bg uidex:text-error uidex:[border-left:3px_solid_var(--uidex-paint-error)] uidex:whitespace-pre-wrap uidex:overflow-auto uidex:max-h-[15rem] uidex:wrap-anywhere uidex:py-[8px] uidex:px-[12px] uidex:mx-0 uidex:my-[8px]"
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
            onContextMenu={preventBrowserMenu}
            className="uidex:scrollbars uidex:font-interface uidex:flex uidex:flex-col uidex:w-full uidex:h-full uidex:min-w-0"
        >
            {phase === "stopped" && (
                <StatusNote>
                    {pages.length ? "Remaining results closed." : "Stopped. What the database had kept is still there."}
                </StatusNote>
            )}
            {statements && <ScriptResults statements={statements} targets={targets} />}
            {last && page && (
                <div className="uidex:flex uidex:min-h-0 uidex:flex-1 uidex:flex-col">
                    {!page.data.columns.length ? (
                        summary
                    ) : (
                        <ResultGrid
                            summary={summary}
                            pagination={
                                !scroll &&
                                (pages.length > 1 || canFetch || phase === "paging") && (
                                    <ResultPagination
                                        current={current}
                                        canGoBack={current > (pages[0]?.number ?? 1)}
                                        canGoForward={current < last.number || canFetch}
                                        onPrevious={() => {
                                            explorer.store.setState({ page: current - 1 });
                                        }}
                                        onNext={() => void explorer.next()}
                                    />
                                )
                            }
                            exportRows={
                                source?.complete || phase === "more" || phase === "paging" ? exportRows : undefined
                            }
                            {...(scroll && { scroll })}
                            data={page.data}
                            target={targets[0] ?? null}
                            offset={page.offset}
                        />
                    )}
                </div>
            )}
        </div>
    );
}

export function ResultSummary({ page, offset }: { page: QueryPage; offset: number }) {
    const affected = page.affectedRows;
    const rows = offset + page.rows.length;
    return (
        <small
            role="status"
            data-component="ResultSummary"
            className="uidex:px-1 uidex:py-1 uidex:text-muted uidex:tabular-nums"
        >
            {affected != null
                ? affected.toLocaleString("en-US") + (affected === 1 ? " row affected" : " rows affected")
                : page.columns.length
                  ? rows.toLocaleString("en-US") +
                    (rows === 1 ? " row " : " rows ") +
                    (page.done ? "returned" : "loaded")
                  : "Done"}
        </small>
    );
}
