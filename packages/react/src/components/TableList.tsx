import { IconButton } from "./IconButton.js";
import { useMemo, useState } from "react";
import { useStore } from "zustand";
import type { CatalogColumn } from "@uidex-kit/protocol";
import type { Explorer } from "../store.js";
import { ChevronDownIcon, ChevronRightIcon, RefreshIcon, PrimaryKeyIcon } from "../icons.js";
export function TableList({ explorer, onPick }: { explorer: Explorer; onPick: () => void }) {
    const columns = useStore(explorer.store, (s) => s.catalog);
    const refreshing = useStore(explorer.store, (s) => s.refreshing);
    const enabled = useStore(explorer.store, (s) => !!s.connection?.capabilities.catalog);
    const problem = useStore(explorer.store, (s) => s.catalogError);
    const [filter, setFilter] = useState("");
    const [expanded, setExpanded] = useState(new Set<string>());
    const schemas = useMemo(() => {
        const grouped = new Map<string, Map<string, CatalogColumn[]>>();
        for (const col of columns) {
            const tables = grouped.get(col.schema) ?? new Map<string, CatalogColumn[]>();
            const list = tables.get(col.table) ?? [];
            list.push(col);
            tables.set(col.table, list);
            grouped.set(col.schema, tables);
        }
        return grouped;
    }, [columns]);
    const count = Array.from(schemas.values()).reduce((total, tables) => total + tables.size, 0);
    const headings = Array.from(schemas.keys()).some((s) => s !== "public");
    const query = filter.trim().toLowerCase();
    const groups = Array.from(schemas, ([schema, tables]) => ({
        schema,
        tables: Array.from(tables).filter(([name]) => (schema + "." + name).toLowerCase().includes(query)),
    })).filter((s) => s.tables.length);
    function pick(schema: string, name: string) {
        // Qualify both identifiers so the preview always resolves the catalog object, including reserved words.
        const quote = (id: string) => '"' + id.replaceAll('"', '""') + '"';
        explorer.store.setState({ draft: "SELECT * FROM " + quote(schema) + "." + quote(name) + " LIMIT 100;" });
        onPick();
    }
    return (
        <aside data-component="TableList" aria-label="The database's tables">
            <header>
                {count > 0 ? (
                    <input
                        type="search"
                        aria-label="Filter the tables by name"
                        placeholder="Filter tables"
                        value={filter}
                        onChange={(e) => {
                            setFilter(e.target.value);
                        }}
                    />
                ) : (
                    <strong>Tables</strong>
                )}
                <IconButton
                    label="Refresh the tables"
                    title="Refresh the tables"
                    disabled={!enabled || refreshing}
                    onClick={() => void explorer.refresh()}
                >
                    <RefreshIcon />
                </IconButton>
            </header>
            <div className="ux-table-list">
                {problem ? (
                    <p role="alert">{problem}</p>
                ) : !enabled ? (
                    <p>Catalog unavailable.</p>
                ) : !count ? (
                    <p>{refreshing ? "Opening the database…" : "No tables yet. Create one with SQL."}</p>
                ) : !groups.length ? (
                    <p>No tables match “{filter.trim()}”.</p>
                ) : (
                    groups.map(({ schema, tables }) => (
                        <section key={schema} aria-label={"Schema " + schema}>
                            {headings && <h3>{schema}</h3>}
                            <section aria-label="Tables">
                                <h4>
                                    Tables <span>{tables.length}</span>
                                </h4>
                                {tables.map(([name, cols]) => {
                                    const id = JSON.stringify([schema, name]);
                                    const open = expanded.has(id);
                                    return (
                                        <div key={id}>
                                            <div className="ux-table-row">
                                                <IconButton
                                                    label={(open ? "Hide" : "Show") + " the columns of " + name}
                                                    aria-expanded={open}
                                                    title={open ? "Hide the columns" : "Show the columns"}
                                                    onClick={() => {
                                                        setExpanded((prev) => {
                                                            const next = new Set(prev);
                                                            if (open) next.delete(id);
                                                            else next.add(id);
                                                            return next;
                                                        });
                                                    }}
                                                >
                                                    {open ? <ChevronDownIcon /> : <ChevronRightIcon />}
                                                </IconButton>
                                                <button
                                                    type="button"
                                                    title="Put a query of it in the SQL"
                                                    onClick={() => {
                                                        pick(schema, name);
                                                    }}
                                                >
                                                    {name}
                                                </button>
                                            </div>
                                            {open && (
                                                <ul aria-label={"Columns of " + name}>
                                                    {cols.map((c) => (
                                                        <li
                                                            key={c.column}
                                                            title={[
                                                                c.column,
                                                                c.dataType,
                                                                c.nullable ? "nullable" : "not null",
                                                                ...(c.primaryKey ? ["primary key"] : []),
                                                            ].join(" · ")}
                                                        >
                                                            <span>{c.column}</span>
                                                            {c.primaryKey && (
                                                                <PrimaryKeyIcon
                                                                    className="ux-primary-key"
                                                                    role="img"
                                                                    aria-label="Primary key"
                                                                    title="Primary key"
                                                                />
                                                            )}
                                                            {!c.nullable && !c.primaryKey && (
                                                                <abbr title="NOT NULL">NN</abbr>
                                                            )}
                                                            <small>{c.dataType}</small>
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                        </div>
                                    );
                                })}
                            </section>
                        </section>
                    ))
                )}
            </div>
            <footer>
                {problem
                    ? "Can't be listed"
                    : refreshing && !count
                      ? "Opening…"
                      : String(count) + " " + (count === 1 ? "table" : "tables")}
            </footer>
        </aside>
    );
}
