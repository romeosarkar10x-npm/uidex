import type { CatalogColumn } from "@uidex-kit/protocol";
import { field, panelHeader } from "./styles.js";
import { IconButton } from "./IconButton.js";
import { useMemo, useState } from "react";
import { useStore } from "zustand";
import { groupCatalog, CatalogSchema } from "./CatalogSchema.js";
import type { Explorer } from "../store.js";
import { RefreshIcon } from "../icons.js";
export function TableList({ explorer, onOpenTab }: { explorer: Explorer; onOpenTab: () => void }) {
    const columns = useStore(explorer.store, (s) => s.catalog);
    const refreshing = useStore(explorer.store, (s) => s.refreshing);
    const enabled = useStore(explorer.store, (s) => !!s.connection?.capabilities.catalog);
    const canBrowse = useStore(explorer.store, (s) => !!s.connection?.capabilities.execute);
    const problem = useStore(explorer.store, (s) => s.catalogError);
    const [filter, setFilter] = useState("");
    const [expanded, setExpanded] = useState(new Set<string>());
    const routines = useStore(explorer.store, (s) => s.routines);
    const routineError = useStore(explorer.store, (s) => s.routineError);
    const schemas = useMemo(() => groupCatalog(columns, routines), [columns, routines]);
    const count = schemas.reduce((n, schema) => n + schema.objects.length, 0);
    const mixed = schemas.some((s) => s.objects.some((o) => o.kind !== "table"));
    const noun = mixed ? "objects" : "tables";
    const headings = schemas.some((s) => s.name !== "public");
    const query = filter.trim().toLowerCase();
    const groups = schemas
        .map((schema) => ({
            ...schema,
            objects: schema.objects.filter((o) => (schema.name + "." + o.name).toLowerCase().includes(query)),
        }))
        .filter((s) => s.objects.length);
    function toggle(id: string) {
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }
    function openTab(sql: string) {
        explorer.addTab(sql);
        onOpenTab();
    }
    function browseData(relation: CatalogColumn) {
        if (explorer.browseData(relation) !== undefined) onOpenTab();
    }
    return (
        <aside
            className="uidex:flex uidex:flex-col uidex:h-full uidex:min-w-0"
            data-component="TableList"
            aria-label={mixed ? "Database objects" : "The database's tables"}
        >
            <header className={`${panelHeader} uidex:pl-[52px]`}>
                {count > 0 ? (
                    <input
                        className={`${field} uidex:w-full uidex:min-w-0 uidex:p-[5px]`}
                        type="search"
                        aria-label={"Filter the " + noun + " by name"}
                        placeholder={"Filter " + noun}
                        value={filter}
                        onChange={(e) => {
                            setFilter(e.target.value);
                        }}
                    />
                ) : (
                    <strong>Tables</strong>
                )}
                <IconButton
                    className="uidex:ml-auto"
                    label="Refresh the tables"
                    disabled={!enabled || refreshing}
                    onClick={() => void explorer.refresh()}
                >
                    <RefreshIcon />
                </IconButton>
            </header>
            <div className="uidex:flex-1 uidex:min-h-0 uidex:overflow-auto uidex:p-[4px] uidex:[&_p]:m-0">
                {routineError && <p role="alert">{routineError}</p>}
                {problem ? (
                    <p role="alert">{problem}</p>
                ) : !enabled ? (
                    <p>Catalog unavailable.</p>
                ) : !count ? (
                    <p>{refreshing ? "Opening the database…" : "No tables yet."}</p>
                ) : !groups.length ? (
                    <p>
                        No {noun} match “{filter.trim()}”.
                    </p>
                ) : (
                    groups.map((schema) => (
                        <CatalogSchema
                            key={schema.name}
                            schema={schema}
                            heading={headings}
                            expanded={expanded}
                            toggle={toggle}
                            openTab={openTab}
                            browseData={canBrowse ? browseData : undefined}
                        />
                    ))
                )}
            </div>
            <footer className="uidex:px-[10px] uidex:py-[3px] uidex:text-[12px] uidex:leading-[18px] uidex:text-muted uidex:[border-top:1px_solid_var(--uidex-color-line)]">
                {problem
                    ? "Can't be listed"
                    : refreshing && !count
                      ? "Opening…"
                      : String(count) + " " + (count === 1 ? (mixed ? "object" : "table") : noun)}
            </footer>
        </aside>
    );
}
