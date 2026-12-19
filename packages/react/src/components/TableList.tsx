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
    const supportsSchemas = useStore(explorer.store, (s) => !!s.connection?.capabilities.schemas);
    const canBrowse = useStore(explorer.store, (s) => !!s.connection?.capabilities.execute);
    const problem = useStore(explorer.store, (s) => s.catalogError);
    const [filter, setFilter] = useState("");
    const [expanded, setExpanded] = useState(new Set<string>());
    const routines = useStore(explorer.store, (s) => s.routines);
    const routineError = useStore(explorer.store, (s) => s.routineError);
    const schemas = useMemo(
        () => groupCatalog(columns, routines, supportsSchemas),
        [columns, routines, supportsSchemas],
    );
    const [schemaName, setSchemaName] = useState("");
    const selected = schemas.length === 1 ? schemas[0] : schemas.find((schema) => schema.name === schemaName);
    const visibleSchemas = selected ? [selected] : schemas;
    const count = visibleSchemas.reduce((n, schema) => n + schema.objects.length, 0);
    const mixed = visibleSchemas.some((s) => s.objects.some((o) => o.kind !== "table"));
    const noun = mixed ? "objects" : "tables";
    const query = filter.trim().toLowerCase();
    const groups = visibleSchemas
        .map((schema) => ({
            ...schema,
            objects: schema.objects.filter((o) =>
                (schema.name ? schema.name + "." + o.name : o.name).toLowerCase().includes(query),
            ),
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
            aria-busy={refreshing}
            aria-label={mixed ? "Database objects" : "The database's tables"}
        >
            <header className={`${panelHeader} uidex:gap-[8px] uidex:px-[14px] uidex:@max-[768px]:pl-[52px]`}>
                {count > 0 ? (
                    <input
                        className={`${field} uidex:w-full uidex:min-w-0 uidex:px-[5px] uidex:pointer-fine:min-h-[30px] uidex:pointer-coarse:min-h-[44px]`}
                        type="search"
                        disabled={refreshing}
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
                    variant="table"
                    className="uidex:ml-auto uidex:flex-none uidex:px-[11px] uidex:enabled:hover:bg-hover! uidex:pointer-fine:min-h-[30px] uidex:pointer-coarse:min-h-[44px] uidex:pointer-coarse:min-w-[44px]"
                    label="Refresh the tables"
                    aria-busy={refreshing}
                    disabled={!enabled || refreshing}
                    onClick={() => void explorer.refresh()}
                >
                    <RefreshIcon className={refreshing ? "uidex:motion-safe:animate-spin" : ""} />
                </IconButton>
            </header>
            <div
                ref={(node) => {
                    if (node) node.inert = refreshing;
                }}
                className="uidex:flex-1 uidex:min-h-0 uidex:overflow-auto uidex:p-[4px] uidex:[&_p]:m-0 uidex:inert:opacity-60"
            >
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
                            heading={visibleSchemas.length > 1}
                            expanded={expanded}
                            toggle={toggle}
                            openTab={openTab}
                            browseData={canBrowse ? browseData : undefined}
                        />
                    ))
                )}
            </div>
            <footer className="uidex:flex uidex:items-center uidex:gap-2 uidex:px-[10px] uidex:py-[5px] uidex:text-[12px] uidex:leading-[18px] uidex:text-muted uidex:[border-top:1px_solid_var(--uidex-paint-line)]">
                {supportsSchemas && schemas.length > 0 && (
                    <select
                        aria-label="Schema"
                        className="uidex:min-w-0 uidex:flex-1 uidex:h-[26px] uidex:rounded-none uidex:border uidex:border-line uidex:border-solid uidex:bg-surface uidex:text-ink uidex:[font:inherit] uidex:px-[4px]"
                        value={selected?.name ?? ""}
                        disabled={refreshing || schemas.length === 1}
                        onChange={(event) => {
                            setSchemaName(event.target.value);
                        }}
                    >
                        {schemas.length > 1 && <option value="">All schemas</option>}
                        {schemas.map(({ name }) => (
                            <option key={name} value={name}>
                                {name}
                            </option>
                        ))}
                    </select>
                )}
                <span className="uidex:shrink-0">
                    {problem
                        ? "Can't be listed"
                        : refreshing && !count
                          ? "Opening…"
                          : String(count) + " " + (count === 1 ? (mixed ? "object" : "table") : noun)}
                </span>
            </footer>
        </aside>
    );
}
