import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { DatabaseDialog, ResultGrid, useExplorerSettings, useExplorerTheme } from "@uidex-kit/react";
import "@uidex-kit/react/style.css";
import "./style.css";
import { inventory } from "./inventory.js";
import { shopClient } from "./client.js";

const columns = ["Artist", "Album", "Genre", "Year", "Label", "Price ($)", "Stock"].map((name) => ({
    name,
    typeId: 0,
}));
const client = shopClient();
const filters = [
    { name: "All records", matches: () => true },
    { name: "Low stock", matches: (stock: number) => stock > 0 && stock <= 2 },
    { name: "Sold out", matches: (stock: number) => stock === 0 },
] as const;
const initialSql = `SELECT artist, album, stock
FROM records
WHERE stock <= 2
ORDER BY stock, artist;`;

function VinylPrint() {
    return (
        <svg
            data-component="VinylPrint"
            aria-hidden="true"
            viewBox="0 0 380 140"
            className="shop:absolute shop:right-0 shop:top-0 shop:h-full shop:w-[32%] shop:sm:w-[45%]"
            preserveAspectRatio="xMidYMid slice"
        >
            <path fill="var(--uidex-color-accent)" d="M100 0h280v140H0z" />
            {Array.from({ length: 7 }, (_, i) => (
                <path
                    key={i}
                    stroke="var(--uidex-color-soft)"
                    strokeWidth="6"
                    d={`M${String(115 + i * 17)} 0l-100 140`}
                />
            ))}
            <g className="shop:max-sm:-translate-x-[50px]">
                <g transform="translate(264 85)">
                    <circle r="111" fill="var(--uidex-color-ink)" />
                    {Array.from({ length: 19 }, (_, i) => (
                        <circle
                            key={i}
                            r={48 + i * 3.2}
                            fill="none"
                            stroke="var(--uidex-color-surface)"
                            opacity={i % 5 === 0 ? 0.55 : 0.24}
                        />
                    ))}
                    <circle r="42" fill="var(--uidex-color-accent)" />
                    <circle r="35" fill="none" stroke="var(--uidex-color-on-accent)" />
                    <circle r="5" fill="var(--uidex-color-surface)" />
                    <path stroke="var(--uidex-color-on-accent)" strokeWidth="3" d="M-16 -16h32M-10 -10h20M-12 18h24" />
                </g>
            </g>
        </svg>
    );
}

function RecordShop() {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState<(typeof filters)[number]>(filters[0]);
    const { settings } = useExplorerSettings();
    const theme = useExplorerTheme(settings.theme);
    const matches = useMemo(() => {
        const term = search.trim().toLowerCase();
        return inventory.filter(([artist, album, genre, , label]) =>
            [artist, album, genre, label].some((value) => value.toLowerCase().includes(term)),
        );
    }, [search]);
    const rows = useMemo(() => matches.filter((row) => filter.matches(row[6])), [matches, filter]);
    return (
        <main
            data-component="RecordShop"
            data-uidex-theme={theme}
            className="shop:[&_[data-uidex-theme]_:is(button,select,input,textarea)]:rounded-lg! shop:[&_dialog]:rounded-2xl! shop:[&_[data-component=ActionMenu]]:rounded-xl! shop:[&_[data-column-resize]]:rounded-xl! shop:box-border shop:mx-auto shop:max-w-[86rem] shop:px-[clamp(1rem,5vw,5rem)] shop:h-dvh shop:min-h-[36rem] shop:flex shop:flex-col shop:pb-6 shop:[&_:focus-visible]:outline-rust"
        >
            <header className="shop:flex shop:items-center shop:justify-between shop:py-4 shop:gap-2">
                <div className="shop:flex shop:items-center shop:gap-2 shop:text-[clamp(17px,4.8vw,23px)] shop:font-extrabold shop:tracking-[-0.045em]">
                    <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
                        <circle cx="17" cy="17" r="17" fill="currentColor" />
                        <circle cx="17" cy="17" r="8" fill="var(--uidex-color-accent)" />
                        <circle cx="17" cy="17" r="2" fill="var(--uidex-color-surface)" />
                    </svg>
                    Side B Records
                </div>
                {import.meta.env.MODE === "pages" && (
                    <a
                        href="../"
                        className="shop:ml-auto shop:sm:mr-3 shop:text-inherit shop:text-sm shop:flex shop:items-center shop:min-h-11 shop:underline"
                    >
                        Docs
                    </a>
                )}
                <button
                    className="shop:font-sans shop:rounded-lg shop:bg-ink shop:text-paper shop:px-3 shop:sm:px-4 shop:whitespace-nowrap shop:min-h-11 shop:font-bold shop:text-sm shop:cursor-pointer shop:border-0 shop:hover:bg-rust shop:flex shop:items-center shop:gap-2"
                    onClick={() => {
                        setOpen(true);
                    }}
                >
                    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                        <path d="m2 4 5 5-5 5m6 0h8" fill="none" stroke="currentColor" strokeWidth="2" />
                    </svg>
                    <span>Open SQL</span>
                </button>
            </header>
            <section className="shop:relative shop:overflow-hidden shop:shrink-0 shop:rounded-2xl shop:bg-soft shop:px-[clamp(1rem,3vw,2.5rem)]">
                <div className="shop:py-5 shop:md:py-6">
                    <h1 className="shop:m-0 shop:font-bold shop:text-[clamp(2.25rem,6vw,5rem)] shop:leading-none shop:tracking-[-0.065em]">
                        Inventory<span className="shop:text-rust">.</span>
                    </h1>
                    <p className="shop:mb-0 shop:mt-2 shop:font-mono shop:uppercase shop:tracking-wide shop:text-xs shop:text-muted">
                        {inventory.length} titles · {inventory.reduce((sum, r) => sum + r[6], 0)} copies
                        <span className="shop:hidden shop:sm:inline"> · Vinyl LP</span>
                    </p>
                </div>
                <VinylPrint />
            </section>
            <div className="shop:flex shop:flex-wrap shop:gap-x-4 shop:gap-y-3 shop:items-center shop:justify-between shop:pt-5">
                <div
                    role="group"
                    aria-label="Stock"
                    className="shop:flex shop:gap-1 shop:w-full shop:md:w-auto shop:justify-between"
                >
                    {filters.map((option) => (
                        <button
                            key={option.name}
                            type="button"
                            aria-pressed={option === filter}
                            title={option === filters[1] ? "One or two copies left" : undefined}
                            onClick={() => {
                                setFilter(option);
                            }}
                            className="shop:font-sans shop:cursor-pointer shop:font-semibold shop:min-h-11 shop:px-1 shop:sm:px-3 shop:rounded-lg shop:bg-transparent shop:text-muted shop:text-xs shop:sm:text-sm shop:border-0 shop:aria-pressed:bg-rust shop:aria-pressed:text-(--uidex-color-on-accent) shop:hover:bg-soft shop:aria-pressed:hover:bg-rust shop:flex shop:items-center shop:gap-1 shop:sm:gap-2"
                        >
                            {option.name}
                            <span
                                aria-hidden="true"
                                className="shop:font-mono shop:text-xs shop:bg-current/10 shop:rounded-md shop:py-0.5 shop:px-1"
                            >
                                {matches.filter((row) => option.matches(row[6])).length}
                            </span>
                        </button>
                    ))}
                </div>
                <label className="shop:rounded-lg shop:flex shop:items-center shop:min-h-11 shop:box-border shop:px-3 shop:gap-2 shop:border shop:border-solid shop:border-rule shop:focus-within:outline-2 shop:focus-within:outline-rust shop:w-full shop:md:w-76 shop:lg:w-84">
                    <svg
                        width="18"
                        height="18"
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        aria-hidden="true"
                    >
                        <circle cx="8" cy="8" r="6" />
                        <path d="m13 13 6 6" />
                    </svg>
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                        }}
                        aria-label="Search inventory"
                        placeholder="Search the collection"
                        className="shop:font-sans shop:bg-transparent shop:text-ink shop:placeholder:text-muted shop:text-sm shop:border-0 shop:outline-none! shop:min-w-0 shop:flex-1 shop:h-10"
                    />
                </label>
            </div>
            <div className="shop:flex shop:flex-1 shop:min-h-0 shop:mt-2 shop:[&_[data-component=ResultGrid]]:gap-2 shop:[&_thead]:font-sans shop:[&_thead]:text-sm">
                <ResultGrid
                    label="Record inventory"
                    data={{ columns, rows }}
                    summary={
                        <>
                            <span role="status" className="shop:mr-auto shop:font-mono shop:text-xs shop:text-muted">
                                {rows.length
                                    ? `${String(rows.length)} of ${String(inventory.length)} titles`
                                    : "No matching records"}
                            </span>
                            {search || filter !== filters[0] ? (
                                <button
                                    type="button"
                                    className="shop:font-sans shop:text-rust shop:text-sm shop:font-semibold shop:cursor-pointer shop:border-0 shop:bg-transparent shop:min-h-9 shop:hover:underline"
                                    onClick={() => {
                                        setSearch("");
                                        setFilter(filters[0]);
                                    }}
                                >
                                    Clear filters
                                </button>
                            ) : null}
                        </>
                    }
                />
            </div>
            <DatabaseDialog
                client={client}
                initialSql={initialSql}
                open={open}
                onClose={() => {
                    setOpen(false);
                }}
            />
        </main>
    );
}
const root = document.getElementById("root");
if (!root) throw new Error("Missing app root");
createRoot(root).render(<RecordShop />);
