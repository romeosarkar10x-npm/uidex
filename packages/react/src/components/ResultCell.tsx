import type { Cell } from "@uidex-kit/protocol";
export function ResultCell({ cell }: { cell: Cell }) {
    if (cell === null)
        return (
            <i className="uidex:text-muted" data-component="ResultCell">
                null
            </i>
        );
    const text = typeof cell === "object" ? cell.value : String(cell);
    return (
        <span
            data-component="ResultCell"
            aria-label={typeof cell === "object" ? cell.type + " " + text : undefined}
            title={text.length > 200 ? text : undefined}
        >
            {text.length > 200 ? text.slice(0, 200) + "…" : text}
        </span>
    );
}
