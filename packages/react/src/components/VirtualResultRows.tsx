import type { QueryPage } from "@uidex-kit/protocol";
import { cellKey, type GridSelection } from "./resultSelection.js";
import { useExplorerSettings } from "../settings.js";
import { cellClasses } from "./resultGridStyles.js";
import { ResultRow } from "./ResultRow.js";

export function VirtualResultRows({
    id,
    columns,
    shownRows,
    order,
    offset,
    selection,
    first,
    height,
}: {
    id: string;
    columns: QueryPage["columns"];
    shownRows: QueryPage["rows"];
    order: number[];
    offset: number;
    selection: GridSelection;
    first: number;
    height: number;
}) {
    const {
        settings: { rowHeight },
    } = useExplorerSettings();
    const rows = shownRows.length;
    const start = Math.max(0, Math.min(rows, first - 3));
    const end = Math.min(rows, first + Math.ceil(height / rowHeight) + 3);
    const active = selection.active;
    const spacer = (count: number) =>
        count > 0 && (
            <tr aria-hidden="true">
                <td colSpan={columns.length + 1} style={{ height: count * rowHeight, padding: 0, border: 0 }} />
            </tr>
        );
    const renderRow = (shown: number) => {
        let mask = "";
        for (let col = 0; col < columns.length; col++) mask += selection.selected.has(cellKey(shown, col)) ? "1" : "0";
        const original = order[shown];
        const row = shownRows[shown];
        if (original === undefined || !row) return null;
        return (
            <ResultRow
                key={original}
                id={id}
                row={row}
                shown={shown}
                original={offset + original}
                columns={columns}
                selectionMask={mask}
                active={active?.row === shown ? active.column : -1}
            />
        );
    };
    // Keep the active descendant mounted when manual scrolling moves it outside the virtual window.
    const section = (from: number, to: number) =>
        active && active.row >= from && active.row < to ? (
            <>
                {spacer(active.row - from)}
                {renderRow(active.row)}
                {spacer(to - active.row - 1)}
            </>
        ) : (
            spacer(to - from)
        );

    return (
        <tbody data-component="VirtualResultRows">
            {section(0, start)}
            {order.slice(start, end).map((_, index) => renderRow(start + index))}
            {section(end, rows)}
            {!rows && (
                <tr>
                    <td className={cellClasses} colSpan={columns.length + 1}>
                        No rows
                    </td>
                </tr>
            )}
        </tbody>
    );
}
