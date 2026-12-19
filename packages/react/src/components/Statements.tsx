import type { StatementResult } from "@uidex-kit/protocol";
import { ChevronDownIcon } from "../icons.js";
import { button } from "./styles.js";

export function StatementsToggle({
    id,
    count,
    expanded,
    onToggle,
}: {
    id: string;
    count: number;
    expanded: boolean;
    onToggle: () => void;
}) {
    return (
        <button
            data-component="StatementsToggle"
            type="button"
            className={`${button} uidex:aria-expanded:text-accent uidex:aria-expanded:border-accent`}
            aria-expanded={expanded}
            aria-controls={id}
            onClick={onToggle}
        >
            Statements ({count})
            <ChevronDownIcon className={expanded ? "uidex:rotate-180" : ""} />
        </button>
    );
}

export function Statements({
    id,
    statements,
    hidden,
    standalone,
}: {
    id: string;
    statements: StatementResult[];
    hidden: boolean;
    standalone: boolean;
}) {
    return (
        <ol
            data-component="Statements"
            id={id}
            hidden={hidden}
            aria-label="Statements"
            className={`uidex:m-0 uidex:min-h-0 uidex:overflow-auto uidex:bg-soft uidex:py-1 uidex:pr-2 uidex:pl-9 uidex:font-code uidex:text-[length:calc(var(--uidex-font-size,14px)-1px)] uidex:leading-6 uidex:[border-bottom:1px_solid_var(--uidex-paint-line)] ${standalone ? "" : "uidex:max-h-[min(8rem,40%)]"}`}
        >
            {statements.map((s, i) => (
                <li key={i}>
                    {s.command} · {s.rowCount.toLocaleString("en-US")} {s.rowCount === 1 ? "row" : "rows"}
                    {s.truncated && ` · the first ${s.rows.length.toLocaleString("en-US")} shown`}
                </li>
            ))}
        </ol>
    );
}
