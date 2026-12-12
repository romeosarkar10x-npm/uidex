import { surface } from "./styles.js";
import { useState } from "react";
import type { QueryPage } from "@uidex-kit/protocol";
import { ResultCell } from "./ResultCell.js";
const cellClasses =
    "uidex:box-border uidex:h-[32px] uidex:py-[5px] uidex:px-[10px] uidex:whitespace-nowrap uidex:[border-right:1px_solid_var(--uidex-color-line)] uidex:[border-bottom:1px_solid_var(--uidex-color-line)]";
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
            className={`${surface} uidex:overflow-auto uidex:max-h-[256px] uidex:mt-[8px] uidex:focus-visible:outline-2 uidex:focus-visible:outline-solid uidex:focus-visible:outline-[#1266ad] uidex:focus-visible:-outline-offset-2 uidex:border uidex:border-solid uidex:border-line`}
            tabIndex={0}
            role="region"
            aria-label="Scrollable result rows"
            onScroll={(event) => {
                setFirst(Math.floor(event.currentTarget.scrollTop / rowHeight));
            }}
        >
            <table
                className="uidex:font-code uidex:text-[13px] uidex:leading-[20px] uidex:border-spacing-0 uidex:min-w-full"
                aria-label={label}
                aria-rowcount={data.rows.length + 1}
            >
                <thead>
                    <tr>
                        <th
                            scope="col"
                            className={`${cellClasses} uidex:sticky uidex:top-0 uidex:left-0 uidex:z-2 uidex:text-right uidex:w-[1%] uidex:text-muted uidex:bg-soft`}
                        >
                            #
                        </th>
                        {data.columns.map((column, i) => (
                            <th
                                key={i}
                                className={`${cellClasses} uidex:sticky uidex:top-0 uidex:z-1 uidex:text-left uidex:bg-soft`}
                                scope="col"
                            >
                                {column.name}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {spacer(start)}
                    {data.rows.slice(start, end).map((row, i) => (
                        <tr key={i + start} aria-rowindex={i + start + 2}>
                            <th
                                scope="row"
                                className={`${cellClasses} uidex:sticky uidex:left-0 uidex:text-right uidex:w-[1%] uidex:text-muted uidex:bg-soft`}
                            >
                                {(offset + start + i + 1).toLocaleString("en-US")}
                            </th>
                            {row.map((cell, j) => (
                                <td key={j} className={`${cellClasses} uidex:text-left`}>
                                    <ResultCell cell={cell} />
                                </td>
                            ))}
                        </tr>
                    ))}
                    {spacer(data.rows.length - end)}
                    {!data.rows.length && (
                        <tr>
                            <td className={cellClasses} colSpan={data.columns.length + 1}>
                                No rows
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    );
}
