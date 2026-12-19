import type { CatalogColumn } from "@uidex-kit/protocol";
import { ChevronRightIcon, PrimaryKeyIcon } from "../icons.js";
import { useState } from "react";
import { CatalogRelationMenu } from "./CatalogRelationMenu.js";
import type { MenuPoint } from "./ActionMenu.js";

export function CatalogRelation({
    name,
    cols,
    open,
    openTab,
    browseData,
    onToggle,
}: {
    name: string;
    cols: CatalogColumn[];
    open: boolean;
    openTab: (sql: string) => void;
    browseData: ((relation: CatalogColumn) => void) | undefined;
    onToggle: () => void;
}) {
    const [menu, setMenu] = useState<{ point: MenuPoint; trigger: HTMLButtonElement } | null>(null);
    const [error, setError] = useState(false);
    // Avoid rendering every column in large catalogs before its table is opened.
    const [visited, setVisited] = useState(false);
    const relation = cols[0];
    const browse =
        browseData && relation
            ? () => {
                  browseData(relation);
              }
            : undefined;
    return (
        <div data-component="CatalogRelation">
            <button
                className="uidex:flex uidex:items-center uidex:w-full uidex:min-h-[var(--uidex-catalog-height,26px)] uidex:gap-1 uidex:px-1 uidex:py-0 uidex:rounded-none uidex:border-0 uidex:bg-transparent uidex:font-code uidex:text-[length:calc(var(--uidex-font-size,14px)-1px)] uidex:leading-[18px] uidex:text-ink uidex:hover:bg-hover uidex:hover:text-accent uidex:aria-expanded:text-accent uidex:cursor-pointer"
                type="button"
                data-uidex-tip={name}
                aria-expanded={open}
                aria-haspopup="menu"
                onDoubleClick={browse}
                onClick={(event) => {
                    // The first click toggles immediately. Further clicks in the gesture belong to browsing.
                    if (browse && event.detail > 1) return;
                    setVisited(true);
                    onToggle();
                }}
                onContextMenu={(event) => {
                    event.preventDefault();
                    setError(false);
                    setMenu({ point: { x: event.clientX, y: event.clientY }, trigger: event.currentTarget });
                }}
                onKeyDown={(event) => {
                    if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
                    event.preventDefault();
                    const box = event.currentTarget.getBoundingClientRect();
                    setError(false);
                    setMenu({ point: { x: box.left, y: box.bottom }, trigger: event.currentTarget });
                }}
            >
                <ChevronRightIcon
                    className={`uidex:motion-safe:transition-transform uidex:motion-safe:ease-out ${open ? "uidex:rotate-90 uidex:motion-safe:duration-[180ms]" : "uidex:motion-safe:duration-[120ms]"}`}
                />
                <span className="uidex:truncate">{name}</span>
            </button>
            {menu && (
                <CatalogRelationMenu
                    columns={cols}
                    point={menu.point}
                    openTab={openTab}
                    browse={browse}
                    onCopyError={() => {
                        setError(true);
                    }}
                    onClose={() => {
                        menu.trigger.focus({ preventScroll: true });
                        setMenu(null);
                    }}
                />
            )}
            {error && <small role="alert">Clipboard unavailable. Allow clipboard access and try again.</small>}
            <div
                aria-hidden={!open}
                className={`uidex:grid uidex:motion-safe:transition-[grid-template-rows,opacity] uidex:motion-safe:ease-out ${open ? "uidex:grid-rows-[1fr] uidex:opacity-100 uidex:motion-safe:duration-[180ms]" : "uidex:grid-rows-[0fr] uidex:opacity-0 uidex:motion-safe:duration-[120ms]"}`}
            >
                {(open || visited) && (
                    <ul
                        className="uidex:min-h-0 uidex:overflow-hidden uidex:m-0 uidex:list-none uidex:pl-[22px] uidex:pr-[4px]"
                        aria-label={"Columns of " + name}
                    >
                        {cols.map((c) => (
                            <li
                                className="uidex:flex uidex:items-center uidex:min-h-[var(--uidex-catalog-height,26px)] uidex:gap-[4px] uidex:font-code uidex:text-[length:calc(var(--uidex-font-size,14px)-1px)] uidex:leading-[18px]"
                                key={c.column}
                                data-uidex-tip={[
                                    c.column,
                                    c.dataType,
                                    c.nullable ? "nullable" : "not null",
                                    ...(c.primaryKey ? ["primary key"] : []),
                                ].join(" · ")}
                            >
                                <span className="uidex:truncate">{c.column}</span>
                                {c.primaryKey && (
                                    <PrimaryKeyIcon
                                        className="uidex:self-center uidex:text-warning"
                                        role="img"
                                        aria-label="Primary key"
                                    />
                                )}
                                {!c.nullable && !c.primaryKey && (
                                    <abbr
                                        className="uidex:font-interface uidex:text-[10px] uidex:text-muted uidex:underline uidex:decoration-dotted"
                                        aria-label="NOT NULL"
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
        </div>
    );
}
