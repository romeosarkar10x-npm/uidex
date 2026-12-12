import type { Cell } from "@uidex-kit/protocol";
import { resultText, resultValue } from "./resultValue.js";
export function ResultCell({ cell, typeId }: { cell: Cell; typeId: number }) {
    const value = resultValue(cell, typeId);
    if (value === null)
        return (
            <i className="uidex:text-muted" data-component="ResultCell">
                null
            </i>
        );
    const text = resultText(value);
    return (
        <span
            data-component="ResultCell"
            aria-label={cell !== null && typeof cell === "object" ? cell.type + " " + text : undefined}
            title={text.length > 200 ? text : undefined}
        >
            {text.length > 200 ? text.slice(0, 200) + "…" : text}
        </span>
    );
}
