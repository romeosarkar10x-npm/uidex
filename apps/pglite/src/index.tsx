import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { DatabaseDialog, ResultGrid, useExplorerSettings, useExplorerTheme } from "@uidex-kit/react";
import "@uidex-kit/react/style.css";
import "./style.css";
import { RouteMap, routes } from "./RouteMap.js";
import { connect, type Session } from "./session.js";

const columns = ["Train", "Destination", "Dispatched by", "Departure (UTC)"].map((name) => ({ name, typeId: 0 }));
const button =
    "rail:font-sans rail:cursor-pointer rail:text-sm rail:font-bold rail:min-h-11 rail:px-4 rail:border-0 rail:bg-ink rail:text-paper rail:hover:opacity-80 rail:disabled:opacity-50";
const label = "rail:font-mono rail:text-xs rail:uppercase rail:tracking-widest rail:font-semibold";
// Keep the board dormant while debugging startup without a departures table.
const initialSql = "SELECT count(*) AS public_tables FROM pg_tables WHERE schemaname = 'public';";
function Switchyard({ session, showBoard }: { session: Session; showBoard: boolean }) {
    const { settings } = useExplorerSettings();
    const theme = useExplorerTheme(settings.theme);
    const [open, setOpen] = useState(false);
    const [leader, setLeader] = useState(session.isLeader);
    const [rows, setRows] = useState<string[][]>([]);
    const [error, setError] = useState("");
    const [destination, setDestination] = useState("North Pier");
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        const { db, events } = session;
        let revision = 0;
        function refresh() {
            const current = ++revision;
            setLeader(session.isLeader);
            if (!showBoard) return;
            void db
                .query<string[]>(
                    `SELECT 'SY-' || (1000 + id::bigint), destination, dispatched_by,
                to_char(departed_at AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS')
                FROM public.departures ORDER BY id DESC LIMIT 100`,
                    [],
                    { rowMode: "array" },
                )
                .then((result) => {
                    if (current === revision) {
                        setRows(result.rows);
                        setError("");
                    }
                })
                .catch((e: unknown) => {
                    if (current === revision) setError(String(e));
                });
        }
        refresh();
        events.addEventListener("refresh", refresh);
        return () => {
            events.removeEventListener("refresh", refresh);
        };
    }, [session, showBoard]);
    function dispatch() {
        setBusy(true);
        void session
            .dispatch(destination)
            .catch((e: unknown) => {
                setError(String(e));
            })
            .finally(() => {
                setBusy(false);
            });
    }
    return (
        <main
            data-component="Switchyard"
            data-uidex-theme={theme}
            className="rail:rounded-none rail:[&_*]:rounded-none! rail:bg-paper rail:text-ink rail:min-h-dvh rail:px-[4vw] rail:pb-6"
        >
            <div className="rail:mx-auto rail:max-w-7xl">
                <header className="rail:flex rail:flex-wrap rail:items-center rail:gap-3 rail:py-5">
                    <svg aria-hidden="true" width="42" height="42" viewBox="0 0 42 42" fill="none">
                        <path fill="#ffbd42" d="M0 0H42V42H0Z" />
                        <path stroke="#121e29" strokeWidth="5" d="M0 28H13L29 12H42M0 17H10L20 7M22 35L32 25H42" />
                    </svg>
                    <h1 className="rail:m-0 rail:text-3xl rail:tracking-tight rail:mr-auto">Switchyard</h1>
                    <a
                        href="./"
                        target="_blank"
                        rel="noreferrer"
                        className="rail:text-ink rail:text-sm rail:font-bold rail:mr-2 rail:leading-11"
                    >
                        Open another tab ↗
                    </a>
                    <button
                        className={button}
                        onClick={() => {
                            setOpen(true);
                        }}
                    >
                        Open SQL
                    </button>
                </header>
                <div className="rail:bg-[#121e29] rail:text-white">
                    <div
                        className={
                            label +
                            " rail:flex rail:gap-3 rail:flex-wrap rail:items-center rail:px-5 rail:py-4 rail:bg-[#20303e]"
                        }
                    >
                        <span className="rail:mr-auto">PGlite / OPFS</span>
                        <span>{session.tab}</span>
                        <span role="status" className="rail:text-[#63e2c1]">
                            {leader ? "Leader" : "Follower"}
                        </span>
                    </div>
                    {showBoard && (
                        <div className="rail:grid rail:md:grid-cols-[1fr_18rem] rail:lg:grid-cols-[1fr_22rem]">
                            <div className="rail:self-center rail:min-w-0 rail:p-2 rail:md:p-5">
                                <RouteMap train={rows[0]?.[0]} latest={rows[0]?.[1]} />
                            </div>
                            <section className="rail:p-5 rail:bg-[#192734] rail:flex rail:flex-col rail:gap-3">
                                <h2 className={label + " rail:m-0 rail:text-[#c9d3db]"}>Select destination</h2>
                                {routes.map(({ name, color }, i) => (
                                    <button
                                        key={name}
                                        aria-pressed={destination === name}
                                        className="rail:font-sans rail:cursor-pointer rail:text-base rail:text-white rail:bg-transparent rail:border rail:border-solid rail:border-[#52606c] rail:aria-pressed:border-white rail:aria-pressed:bg-[#314353] rail:hover:bg-[#314353] rail:flex rail:items-center rail:px-3 rail:gap-3 rail:min-h-11"
                                        onClick={() => {
                                            setDestination(name);
                                        }}
                                    >
                                        <span
                                            className={label + " rail:px-2 rail:py-1 rail:text-[#121e29]"}
                                            style={{ background: color }}
                                        >
                                            0{i + 1}
                                        </span>
                                        {name}
                                        {destination === name && (
                                            <svg className="rail:ml-auto" aria-hidden="true" width="20" height="20">
                                                <path d="M2 10L8 16L18 4" stroke="white" strokeWidth="2" fill="none" />
                                            </svg>
                                        )}
                                    </button>
                                ))}
                                <button
                                    disabled={busy}
                                    onClick={dispatch}
                                    className={
                                        button +
                                        " rail:bg-[#ffbd42]! rail:text-[#121e29]! rail:mt-1 rail:flex rail:justify-between rail:items-center"
                                    }
                                >
                                    Dispatch train{" "}
                                    <span aria-hidden="true" className="rail:text-xl">
                                        →
                                    </span>
                                </button>
                            </section>
                        </div>
                    )}
                </div>
                {showBoard ? (
                    <>
                        <p className="rail:text-sm">
                            Open another tab to watch departures update live. Each tab shares one PostgreSQL database
                            saved in this browser.
                        </p>
                        {error && (
                            <p role="alert">
                                {error}{" "}
                                <button
                                    className={button}
                                    onClick={() => {
                                        location.reload();
                                    }}
                                >
                                    Retry
                                </button>
                            </p>
                        )}
                        <div className="rail:flex rail:h-[45dvh] rail:min-h-80">
                            <ResultGrid
                                label="Departures"
                                data={{ columns, rows }}
                                summary={
                                    <h2 className="rail:mr-auto rail:my-0 rail:text-xl rail:tracking-tight rail:font-sans">
                                        Departures
                                    </h2>
                                }
                            />
                        </div>
                    </>
                ) : (
                    <p className="rail:text-sm">
                        Direct OPFS · Dispatch is paused. No demo tables or rows are created.
                    </p>
                )}
                <DatabaseDialog
                    open={open}
                    onClose={() => {
                        setOpen(false);
                    }}
                    client={session.client}
                    initialSql={initialSql}
                />
            </div>
        </main>
    );
}

function Startup({ error }: { error?: string }) {
    return (
        <main
            data-component="Startup"
            className="rail:rounded-none rail:[&_*]:rounded-none rail:min-h-dvh rail:grid rail:place-content-center rail:bg-paper rail:text-ink rail:px-6"
        >
            <h1>Switchyard</h1>
            {error ? (
                <div role="alert">
                    <p>
                        Could not open PGlite. OPFS storage requires HTTPS or localhost and a supported browser such as
                        Chrome or Firefox.
                    </p>
                    <p>{error}</p>
                    <button
                        onClick={() => {
                            location.reload();
                        }}
                        className={button}
                    >
                        Retry
                    </button>
                </div>
            ) : (
                <p role="status">Opening PGlite in OPFS…</p>
            )}
        </main>
    );
}
const element = document.getElementById("root");
if (!element) throw new Error("Missing root");
const root = createRoot(element);
root.render(<Startup />);
void connect()
    .then((session) => {
        root.render(<Switchyard session={session} showBoard={false} />);
    })
    .catch((error: unknown) => {
        root.render(<Startup error={String(error)} />);
    });
