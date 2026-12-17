import { memo } from "react";
import type { QueryPage } from "@uidex-kit/protocol";
import { ResultCell } from "./ResultCell.js";
import { cellClasses, integer, selectedBackground } from "./resultGridStyles.js";
export const ResultRow = memo(function ResultRow({
    id,
    row,
    shown,
    original,
    columns,
    selectionMask,
    active,
}: {
    id: string;
    row: QueryPage["rows"][number];
    shown: number;
    original: number;
    columns: QueryPage["columns"];
    selectionMask: string;
    active: number;
}) {
    return (
        <tr data-component="ResultRow" aria-rowindex={shown + 2}>
            <th
                scope="row"
                role="rowheader"
                data-grid-row={shown}
                data-grid-column={-1}
                className={`${cellClasses} uidex:sticky uidex:left-0 uidex:z-3 uidex:text-right uidex:text-muted ${selectionMask.includes("1") ? selectedBackground : "uidex:bg-soft"}`}
            >
                {integer.format(original + 1)}
            </th>
            {columns.map((column, col) => (
                <td
                    key={col}
                    id={`${id}-${String(shown)}-${String(col)}`}
                    role="gridcell"
                    aria-selected={selectionMask[col] === "1"}
                    data-grid-row={shown}
                    data-grid-column={col}
                    data-active={col === active || undefined}
                    className={`${cellClasses} uidex:text-left ${selectionMask[col] === "1" ? selectedBackground : ""}`}
                >
                    <ResultCell cell={row[col] ?? null} typeId={column.typeId} />
                </td>
            ))}
        </tr>
    );
});
