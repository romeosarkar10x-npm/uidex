import { useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { DatabaseExplorer, useExplorerSettings, useExplorerTheme } from "@uidex-kit/react";
import "@uidex-kit/react/style.css";
import "./style.css";
import { connect, type Session } from "./session.js";
import { initialSql } from "./sample.js";

const docs = import.meta.env.MODE === "pages" && (
    <a className="pg:inline-flex pg:min-h-11 pg:items-center pg:text-sm pg:text-inherit pg:underline" href="../">
        Docs
    </a>
);

function ExplorerHeader({ session }: { session: Session }) {
    const leader = useSyncExternalStore(session.subscribe, session.isLeader);
    return (
        <header
            data-component="ExplorerHeader"
            className="pg:flex pg:shrink-0 pg:items-center pg:gap-2 pg:sm:gap-4 pg:bg-[#24213e] pg:text-[#fff7e9] pg:px-3 pg:sm:px-5 pg:min-h-12"
        >
            <svg
                aria-hidden="true"
                width="26"
                height="26"
                viewBox="0 0 28 28"
                className="pg:shrink-0"
                fill="none"
                stroke="#ffb685"
                strokeWidth="2"
            >
                <ellipse cx="14" cy="6" rx="11" ry="4" />
                <path d="M3 6v15c0 6 22 6 22 0V6M3 13c0 6 22 6 22 0" />
            </svg>
            <h1 className="pg:m-0 pg:text-base pg:sm:text-lg pg:tracking-tight pg:whitespace-nowrap">
                PGlite <span className="pg:font-normal pg:max-[375px]:sr-only">SQL Explorer</span>
            </h1>
            <span className="pg:hidden pg:md:inline pg:text-sm pg:text-[#cdc9e6]">PostgreSQL in your browser</span>
            <div className="pg:ml-auto pg:flex pg:items-center pg:gap-3 pg:font-mono pg:text-xs">
                <span className="pg:hidden pg:sm:inline pg:text-[#cdc9e6]">OPFS · {session.tab}</span>
                <span role="status" className="pg:text-[#ffbd91]">
                    {leader ? "Leader" : "Follower"}
                </span>
            </div>
            {docs}
            <a
                href="./"
                target="_blank"
                rel="noreferrer"
                aria-label="Open another tab"
                className="pg:inline-flex pg:min-h-11 pg:min-w-11 pg:justify-center pg:items-center pg:gap-1 pg:text-inherit pg:text-sm pg:no-underline pg:hover:underline pg:focus-visible:outline-2"
            >
                <span className="pg:hidden pg:sm:inline">New tab</span>
                <svg
                    width="18"
                    height="18"
                    viewBox="0 0 20 20"
                    aria-hidden="true"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                >
                    <path d="M8 4H3v13h13v-5M9 11l8-8m-6 0h6v6" />
                </svg>
            </a>
        </header>
    );
}

function PGliteExplorer({ session, error }: { session?: Session; error?: string }) {
    const { settings } = useExplorerSettings();
    const theme = useExplorerTheme(settings.theme);
    return (
        <main
            data-component="PGliteExplorer"
            data-uidex-theme={theme}
            className="pg:flex pg:flex-col pg:h-dvh pg:bg-paper pg:text-ink pg:font-sans
                pg:[&_:is(button,input,select,textarea,a,[role=tab])]:rounded-md!
                pg:[&_[popover]]:rounded-lg! pg:[&_dialog]:rounded-xl!"
        >
            {session ? (
                <>
                    <ExplorerHeader session={session} />
                    <DatabaseExplorer fillHeight client={session.client} initialSql={initialSql} />
                </>
            ) : (
                <div className="pg:m-auto pg:max-w-lg pg:px-6">
                    {docs}
                    <h1 className="pg:text-xl">PGlite SQL Explorer</h1>
                    {error ? (
                        <div role="alert">
                            <p>Could not open PGlite.</p>
                            <p>{error}</p>
                            <button
                                onClick={() => {
                                    location.reload();
                                }}
                                className="pg:min-h-11 pg:px-5 pg:border-0 pg:bg-accent pg:text-on-accent pg:cursor-pointer pg:font-sans pg:font-bold"
                            >
                                Retry
                            </button>
                        </div>
                    ) : (
                        <p role="status">Opening PostgreSQL in browser storage…</p>
                    )}
                </div>
            )}
        </main>
    );
}

const element = document.getElementById("root");
if (!element) throw new Error("Missing root");
const root = createRoot(element);
root.render(<PGliteExplorer />);
void connect()
    .then((session) => {
        root.render(<PGliteExplorer session={session} />);
    })
    .catch((error: unknown) => {
        root.render(<PGliteExplorer error={String(error)} />);
    });
