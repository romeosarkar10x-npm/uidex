import { useState } from "react";
import type { QueryPage } from "@uidex-kit/protocol";
import { ResultCell } from "./ResultCell.js";
export interface ResultGridProps {
    data: Pick<QueryPage, "columns" | "rows">;
    offset?: number;
    label?: string;
}
export function ResultGrid({ data, offset = 0, label = "Result" }: ResultGridProps) {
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
            data-component="ResultGrid"
            className="ux-grid"
            tabIndex={0}
            role="region"
            aria-label="Scrollable result rows"
            onScroll={(event) => {
                setFirst(Math.floor(event.currentTarget.scrollTop / rowHeight));
            }}
        >
            <table aria-label={label} aria-rowcount={data.rows.length + 1}>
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
                                    <ResultCell cell={cell} />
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
