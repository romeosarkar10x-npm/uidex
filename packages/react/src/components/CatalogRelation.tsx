import type { CatalogColumn } from "@uidex-kit/protocol";
import { ChevronDownIcon, ChevronRightIcon, PrimaryKeyIcon } from "../icons.js";
import { IconButton } from "./IconButton.js";
import { tableAction } from "./styles.js";
export function CatalogRelation({
    name,
    cols,
    open,
    onPick,
    onToggle,
}: {
    name: string;
    cols: CatalogColumn[];
    open: boolean;
    onPick: () => void;
    onToggle: () => void;
}) {
    return (
        <div data-component="CatalogRelation">
            <div className="uidex:flex">
                <IconButton
                    variant="table"
                    label={(open ? "Hide" : "Show") + " the columns of " + name}
                    aria-expanded={open}
                    title={open ? "Hide the columns" : "Show the columns"}
                    onClick={onToggle}
                >
                    {open ? <ChevronDownIcon /> : <ChevronRightIcon />}
                </IconButton>
                <button
                    className={`${tableAction} uidex:block! uidex:flex-1 uidex:text-left uidex:truncate uidex:font-code!`}
                    type="button"
                    title="Put a query of it in the SQL"
                    onClick={() => {
                        onPick();
                    }}
                >
                    {name}
                </button>
            </div>
            {open && (
                <ul
                    className="uidex:m-0 uidex:list-none uidex:pl-[22px] uidex:pr-[4px]"
                    aria-label={"Columns of " + name}
                >
                    {cols.map((c) => (
                        <li
                            className="uidex:flex uidex:gap-[4px] uidex:py-[3px] uidex:font-code uidex:text-[13px] uidex:leading-[1.5]"
                            key={c.column}
                            title={[
                                c.column,
                                c.dataType,
                                c.nullable ? "nullable" : "not null",
                                ...(c.primaryKey ? ["primary key"] : []),
                            ].join(" · ")}
                        >
                            <span className="uidex:truncate">{c.column}</span>
                            {c.primaryKey && (
                                <PrimaryKeyIcon
                                    className="uidex:self-center uidex:text-[#865714]"
                                    role="img"
                                    aria-label="Primary key"
                                    title="Primary key"
                                />
                            )}
                            {!c.nullable && !c.primaryKey && (
                                <abbr
                                    className="uidex:font-interface uidex:text-[10px] uidex:text-muted"
                                    title="NOT NULL"
                                >
                                    NN
                                </abbr>
                            )}
                            <small className="uidex:truncate uidex:ml-auto uidex:max-w-1/2 uidex:text-[12px] uidex:text-muted">
                                {c.dataType}
                            </small>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
