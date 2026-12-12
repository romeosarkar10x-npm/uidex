import { useState } from "react";
import { useStore } from "zustand";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Cell, QueryPage } from "@uidex-kit/protocol";
import type { Explorer } from "./store.js";

function Value({ cell }: { cell: Cell }) {
    if (cell === null) return <i>null</i>;
    const text = typeof cell === "object" ? cell.value : String(cell);
    return (
        <span
            aria-label={typeof cell === "object" ? cell.type + " " + text : undefined}
            title={text.length > 200 ? text : undefined}
        >
            {text.length > 200 ? text.slice(0, 200) + "…" : text}
        </span>
    );
}

function Grid({ data, offset }: { data: QueryPage; offset: number }) {
    const [first, setFirst] = useState(0);
    const rowHeight = 32;
    const start = Math.max(0, first - 3);
    const end = Math.min(data.rows.length, first + 14);
    const spacer = (count: number) =>
        count > 0 && (
            <tr aria-hidden="true">
                <td colSpan={data.columns.length + 1} style={{ height: count * rowHeight, padding: 0, border: 0 }} />
            </tr>
        );
    return (
        <div
            className="ux-grid"
            tabIndex={0}
            role="region"
            aria-label="Scrollable result rows"
            onScroll={(event) => {
                setFirst(Math.floor(event.currentTarget.scrollTop / rowHeight));
            }}
        >
            <table aria-label="Result" aria-rowcount={data.rows.length + 1}>
                <thead>
                    <tr>
                        <th scope="col">#</th>
                        {data.columns.map((column, i) => (
                            <th key={i} scope="col">
                                {column.name}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {spacer(start)}
                    {data.rows.slice(start, end).map((row, i) => (
                        <tr key={i + start} aria-rowindex={i + start + 2}>
                            <th scope="row">{(offset + start + i + 1).toLocaleString("en-US")}</th>
                            {row.map((cell, j) => (
                                <td key={j}>
                                    <Value cell={cell} />
                                </td>
                            ))}
                        </tr>
                    ))}
                    {spacer(data.rows.length - end)}
                    {!data.rows.length && (
                        <tr>
                            <td colSpan={data.columns.length + 1}>No rows</td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    );
}

export function Results({ explorer }: { explorer: Explorer }) {
    const pages = useStore(explorer.store, (s) => s.pages);
    const current = useStore(explorer.store, (s) => s.page);
    const phase = useStore(explorer.store, (s) => s.phase);
    const writable = useStore(explorer.store, (s) => s.connection?.mode === "readWrite");
    const problem = useStore(explorer.store, (s) => s.problem);
    const last = pages.at(-1);
    const page = pages.find((p) => p.number === current);
    const affected = last?.data.affectedRows;
    const status =
        phase === "stopped"
            ? "Stopped. What the database had kept is still there."
            : phase === "more" && writable
              ? "Changes are pending. Fetch the final page to commit, or stop to discard them."
              : null;
    if (problem)
        return (
            <pre className="ux-problem" role="alert">
                {problem.kind === "database" ? "ERROR: " : ""}
                {problem.message}
            </pre>
        );
    return (
        <>
            {status && (
                <p role="status" className="ux-note">
                    {status}
                </p>
            )}
            {last && page && (
                <div className="ux-results">
                    <ol aria-label="Statements">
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
                    {!!page.data.columns.length && <Grid key={page.number} data={page.data} offset={page.offset} />}
                    {(pages.length > 1 || !last.data.done) && (
                        <div className="ux-pager">
                            <button
                                type="button"
                                aria-label="Previous page"
                                disabled={current === (pages[0]?.number ?? 1)}
                                onClick={() => {
                                    explorer.store.setState({ page: current - 1 });
                                }}
                            >
                                <ChevronLeft />
                            </button>
                            <span>Page {current}</span>
                            <button
                                type="button"
                                aria-label="Next page"
                                disabled={current === last.number && phase !== "more"}
                                onClick={explorer.next}
                            >
                                <ChevronRight />
                            </button>
                        </div>
                    )}
                </div>
            )}
        </>
    );
}
