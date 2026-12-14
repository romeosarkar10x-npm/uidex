import { useRef } from "react";
import type { StatementResult } from "@uidex-kit/protocol";
import { button } from "./styles.js";

export function ScriptResultTabs({
    sets,
    selected,
    select,
    id,
}: {
    sets: { statement: StatementResult; index: number }[];
    selected: number;
    select: (i: number) => void;
    id: string;
}) {
    const buttons = useRef<(HTMLButtonElement | null)[]>([]);
    return (
        <div
            data-component="ScriptResultTabs"
            role="tablist"
            aria-label="Results"
            className="uidex:flex uidex:gap-[4px] uidex:min-w-0 uidex:shrink-0 uidex:overflow-x-auto uidex:p-[3px]"
        >
            {sets.map(({ statement, index }, i) => (
                <button
                    className={`${button} uidex:shrink-0 uidex:whitespace-nowrap uidex:aria-selected:border-current uidex:aria-selected:font-bold`}
                    type="button"
                    role="tab"
                    key={index}
                    id={`${id}-tab-${String(i)}`}
                    aria-controls={`${id}-panel`}
                    aria-selected={i === selected}
                    tabIndex={i === selected ? 0 : -1}
                    ref={(node) => {
                        buttons.current[i] = node;
                    }}
                    onClick={() => {
                        select(i);
                    }}
                    onKeyDown={(event) => {
                        const target = {
                            ArrowRight: (i + 1) % sets.length,
                            ArrowLeft: (i + sets.length - 1) % sets.length,
                            Home: 0,
                            End: sets.length - 1,
                        }[event.key];
                        if (target === undefined) return;
                        event.preventDefault();
                        select(target);
                        buttons.current[target]?.focus();
                    }}
                >
                    {index + 1} · {statement.command} <span>{statement.rowCount.toLocaleString("en-US")}</span>
                </button>
            ))}
        </div>
    );
}
