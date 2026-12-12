import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import { LuKeyRound } from "react-icons/lu";
import { ChevronDown, ChevronRight, PanelLeftClose, PanelLeftOpen, RefreshCw } from "lucide-react";
import type { CatalogColumn } from "@uidex-kit/protocol";
import type { Explorer } from "./store.js";

export interface SidebarState {
    open: boolean;
    width: number;
}
export interface SidebarProps {
    initialSidebar?: SidebarState;
    onSidebarChange?: (value: SidebarState) => void;
}

function Tables({ explorer, onPick }: { explorer: Explorer; onPick: () => void }) {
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
        <aside aria-label="The database's tables">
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
                <button
                    type="button"
                    aria-label="Refresh the tables"
                    title="Refresh the tables"
                    disabled={!enabled || refreshing}
                    onClick={() => void explorer.refresh()}
                >
                    <RefreshCw />
                </button>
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
                                                <button
                                                    type="button"
                                                    aria-label={(open ? "Hide" : "Show") + " the columns of " + name}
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
                                                    {open ? <ChevronDown /> : <ChevronRight />}
                                                </button>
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
                                                                <LuKeyRound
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

const clamp = (n: number) => Math.min(560, Math.max(200, Math.round(Number.isFinite(n) ? n : 288)));
export function SidebarLayout({
    explorer,
    children,
    initialSidebar,
    onSidebarChange,
}: { explorer: Explorer; children: ReactNode } & SidebarProps) {
    const root = useRef<HTMLDivElement>(null);
    const toggle = useRef<HTMLButtonElement>(null);
    const drag = useRef<{ x: number; width: number } | null>(null);
    const widthRef = useRef(clamp(initialSidebar?.width ?? 288));
    const [width, setWidth] = useState(widthRef.current);
    const [dragging, setDragging] = useState(false);
    const [open, setOpen] = useState(initialSidebar?.open ?? true);
    const [narrow, setNarrow] = useState(false);
    const [floating, float] = useState(false);
    const connectionId = useStore(explorer.store, (s) => s.connection?.connectionId);
    useEffect(() => {
        const node = root.current;
        if (!node || typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(([entry]) => {
            if (entry) {
                const small = entry.contentRect.width < 768;
                setNarrow(small);
                if (!small) float(false);
            }
        });
        observer.observe(node);
        return () => {
            observer.disconnect();
        };
    }, []);
    const visible = narrow ? floating : open;
    const dismiss = () => {
        float(false);
        toggle.current?.focus();
    };
    const resize = (n: number, commit: boolean) => {
        widthRef.current = clamp(n);
        setWidth(widthRef.current);
        if (commit) onSidebarChange?.({ open, width: widthRef.current });
    };
    function endDrag() {
        if (drag.current) {
            drag.current = null;
            setDragging(false);
            resize(widthRef.current, true);
        }
    }
    return (
        <div
            className={"ux-layout" + (narrow ? " ux-narrow" : "") + (dragging ? " ux-dragging" : "")}
            ref={root}
            onKeyDown={(e) => {
                if (floating && e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    dismiss();
                }
            }}
        >
            <button
                type="button"
                ref={toggle}
                className="ux-toggle"
                aria-expanded={visible}
                title={visible ? "Hide tables" : "Show tables"}
                aria-label={visible ? "Hide tables" : "Show tables"}
                onClick={() => {
                    if (narrow) float(!floating);
                    else {
                        setOpen(!open);
                        onSidebarChange?.({ open: !open, width });
                    }
                }}
            >
                {visible ? <PanelLeftClose /> : <PanelLeftOpen />}
            </button>
            {floating && (
                <button
                    type="button"
                    className="ux-shade"
                    aria-label="Dismiss tables"
                    tabIndex={-1}
                    onClick={dismiss}
                />
            )}
            <div className="ux-sidebar-spacer" aria-hidden="true" style={{ width: visible && !narrow ? width : 0 }} />
            <div
                className="ux-sidebar"
                aria-hidden={!visible}
                ref={(node) => {
                    if (node) node.inert = !visible;
                }}
                style={{ width }}
            >
                <Tables
                    key={connectionId ?? "closed"}
                    explorer={explorer}
                    onPick={() => {
                        if (floating) dismiss();
                    }}
                />
                <div
                    className="ux-resizer"
                    role="separator"
                    tabIndex={0}
                    aria-label="Resize the tables"
                    aria-orientation="vertical"
                    aria-valuenow={width}
                    aria-valuemin={200}
                    aria-valuemax={560}
                    title="Drag to resize, double-click to reset"
                    onDoubleClick={() => {
                        resize(288, true);
                    }}
                    onKeyDown={(e) => {
                        const step = e.shiftKey ? 64 : 16;
                        const values: Record<string, number> = {
                            ArrowLeft: width - step,
                            ArrowRight: width + step,
                            Home: 200,
                            End: 560,
                        };
                        const target = values[e.key];
                        if (target !== undefined) {
                            e.preventDefault();
                            resize(target, true);
                        }
                    }}
                    onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.preventDefault();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        drag.current = { x: e.clientX, width };
                        setDragging(true);
                    }}
                    onPointerMove={(e) => {
                        if (drag.current) resize(drag.current.width + e.clientX - drag.current.x, false);
                    }}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onLostPointerCapture={endDrag}
                />
            </div>
            <div
                className={"ux-console" + (visible && !narrow ? "" : " ux-offset")}
                ref={(node) => {
                    if (node) node.inert = floating;
                }}
            >
                {children}
            </div>
        </div>
    );
}
