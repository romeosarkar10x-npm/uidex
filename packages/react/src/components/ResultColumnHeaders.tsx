import type { QueryPage } from "@uidex-kit/protocol";
import { ArrowDownIcon, ArrowUpIcon, ArrowUpDownIcon } from "../icons.js";
import { cellClasses, selectedBackground } from "./resultGridStyles.js";
import type { ResultSort } from "./resultSort.js";
import { ColumnResizeHandle } from "./ColumnResizeHandle.js";
import { minColumnWidth } from "./useResultColumns.js";

const headerButton =
    "uidex:group uidex:w-full uidex:h-full uidex:flex uidex:items-center uidex:gap-1 uidex:cursor-default uidex:p-0 uidex:border-0 uidex:bg-transparent uidex:[font:inherit] uidex:text-inherit";

export function ResultColumnHeaders({
    columns,
    widths,
    sort,
    selected,
    resize,
}: {
    columns: QueryPage["columns"];
    widths: number[];
    sort: ResultSort;
    selected: Set<number>;
    resize: (index: number, width?: number) => void;
}) {
    return (
        <thead data-component="ResultColumnHeaders">
            <tr>
                <th
                    scope="col"
                    data-grid-row={-1}
                    data-grid-column={-1}
                    className={`${cellClasses} uidex:sticky uidex:top-0 uidex:left-0 uidex:z-3 uidex:text-right uidex:text-muted uidex:bg-soft`}
                >
                    <button
                        type="button"
                        data-uidex-tip="Select every cell"
                        className={`${headerButton} uidex:justify-end`}
                    >
                        #
                    </button>
                </th>
                {columns.map((column, i) => {
                    const direction = sort?.column === i ? sort.direction : undefined;
                    const Icon =
                        direction === "ascending"
                            ? ArrowUpIcon
                            : direction === "descending"
                              ? ArrowDownIcon
                              : ArrowUpDownIcon;
                    return (
                        <th
                            key={i}
                            scope="col"
                            aria-label={column.name}
                            data-grid-row={-1}
                            data-grid-column={i}
                            aria-sort={direction}
                            className={`${cellClasses} uidex:sticky uidex:top-0 uidex:z-2 uidex:text-left ${selected.has(i) ? selectedBackground + " uidex:text-accent" : "uidex:bg-soft"}`}
                        >
                            <button type="button" className={headerButton} data-uidex-tip={column.name}>
                                <span className="uidex:truncate">{column.name}</span>
                                <Icon
                                    aria-hidden="true"
                                    className={
                                        direction
                                            ? ""
                                            : "uidex:opacity-0 uidex:group-hover:opacity-50 uidex:group-focus-visible:opacity-50"
                                    }
                                />
                            </button>
                            <ColumnResizeHandle
                                name={column.name}
                                width={widths[i] ?? minColumnWidth}
                                resize={(w) => {
                                    resize(i, w);
                                }}
                            />
                        </th>
                    );
                })}
            </tr>
        </thead>
    );
}
