import { useExplorerSettings, useExplorerTheme } from "@uidex-kit/react/settings";
import { useOverlayScrollbars } from "@uidex-kit/react/scrollbars";
import { Tooltip } from "@uidex-kit/react/tooltip";
import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { ArrowLeft, Cable, Database, FolderOpen, Layers3, Pencil, Plus, Server, Settings, Trash2 } from "lucide-react";
import "@uidex-kit/react/style.css";
import type { Profile } from "../server/profiles.ts";
import { Dialog, ProfileDialog } from "./ProfileDialog.js";
import { navigateToConnection, useConnectionRoute } from "./connectionRoute.js";
import { backendOrigin } from "./backend.js";
import { BackendSettings } from "./BackendSettings.js";
import { OpenConnection } from "./OpenConnection.js";
import { api, message, type Session } from "./session.js";
import { button, dangerButton, dialogActions, iconButton, primaryButton } from "./styles.js";
import "./style.css";

const detailIcon =
    "web:inline-grid web:place-items-center web:size-[54px] web:bg-accent/10 web:text-accent web:border web:border-solid web:border-line web:[&_svg]:size-[26px] web:[&_svg]:stroke-[1.6]";
const detailTitle =
    "web:text-[clamp(24px,3vw,31px)] web:tracking-[-0.04em] web:leading-[1.15] web:wrap-anywhere web:mt-5 web:mb-2";

const ExplorerSettings = lazy(async () => ({ default: (await import("@uidex-kit/react")).ExplorerSettings }));
const ConnectionBar = lazy(async () => ({ default: (await import("@uidex-kit/react")).ConnectionBar }));
const DatabaseExplorerView = lazy(async () => ({ default: (await import("@uidex-kit/react")).DatabaseExplorerView }));
function SettingsPage({ onClose }: { onClose: () => void }) {
    return (
        <main
            data-component="SettingsPage"
            className="web:box-border web:mx-auto web:max-w-[720px] web:px-4 web:py-6 web:rounded-none web:[&_*]:rounded-none!"
            onKeyDown={(event) => {
                if (event.key === "Escape") onClose();
            }}
        >
            <header className="web:flex web:items-center web:justify-between web:mb-5">
                <h1 className="web:m-0 web:text-2xl web:font-semibold">Settings</h1>
                <button type="button" autoFocus className={button} onClick={onClose}>
                    <ArrowLeft data-component="ArrowLeft" /> Back
                </button>
            </header>
            <section className="web:p-5 web:bg-surface web:border web:border-solid web:border-line web:shadow-sm">
                <Suspense fallback={<p role="status">Loading settings…</p>}>
                    <ExplorerSettings />
                </Suspense>
            </section>
        </main>
    );
}

const noopSubscribe = () => () => {};
function App() {
    useOverlayScrollbars();
    const { settings } = useExplorerSettings();
    const theme = useExplorerTheme(settings.theme);
    const [showSettings, setShowSettings] = useState(false);
    const gear = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        document.documentElement.dataset.uidexTheme = theme;
    }, [theme]);
    function closeSettings() {
        setShowSettings(false);
        requestAnimationFrame(() => gear.current?.focus());
    }
    const [profiles, setProfiles] = useState<Profile[]>([]);
    const [loading, setLoading] = useState(true);
    const [selected, select] = useState("");
    const [error, setError] = useState("");
    const [dialog, setDialog] = useState<"new" | "edit" | "delete" | "backend" | null>(null);
    const [busy, setBusy] = useState(false);
    const [session, setSession] = useState<Session>();
    const [reopening, setReopening] = useState<Session>();
    const connectionId = useConnectionRoute();
    const manager = connectionId === null;
    const requested = profiles.find((item) => item.id === connectionId);
    const passwordDraft = useRef<{ id: string; password: string } | null>(null);
    const profile = profiles.find((item) => item.id === selected);
    const running = useSyncExternalStore(
        session?.explorer.store.subscribe ?? noopSubscribe,
        () => session?.explorer.store.getState().runningTab != null,
    );
    const active = session?.profile;
    const workspaceOpen = session && active?.id === connectionId && reopening !== session;
    useEffect(() => () => session?.close(), [session]);
    async function load() {
        setError("");
        setLoading(true);
        try {
            const list = await api<Profile[]>("profiles");
            setProfiles(list);
            select(list[0]?.id ?? "");
        } catch (error) {
            setError(message(error));
        } finally {
            setLoading(false);
        }
    }
    useEffect(() => {
        if (backendOrigin) void load();
    }, []);
    function closeDialog() {
        setDialog(null);
        setError("");
    }
    const clearPasswordDraft = useCallback((id: string) => {
        if (passwordDraft.current?.id === id) passwordDraft.current = null;
    }, []);
    const acceptSession = useCallback((next: Session) => {
        passwordDraft.current = null;
        setSession(next);
        setReopening(undefined);
        select(next.profile.id);
    }, []);
    useEffect(() => {
        setDialog(null);
        setShowSettings(false);
        if (manager) setReopening(undefined);
    }, [connectionId, manager]);
    async function remove(target: Profile) {
        if (busy || (active?.id === target.id && running)) return;
        setBusy(true);
        setError("");
        try {
            await api("profiles/" + target.id, "DELETE");
            if (active?.id === target.id) setSession(undefined);
            if (passwordDraft.current?.id === target.id) passwordDraft.current = null;
            const remaining = profiles.filter((item) => item.id !== target.id);
            setProfiles(remaining);
            select(remaining[0]?.id ?? "");
            closeDialog();
        } catch (error) {
            setError(message(error));
        } finally {
            setBusy(false);
        }
    }
    return (
        <>
            {showSettings && <SettingsPage onClose={closeSettings} />}
            <div
                style={showSettings ? { display: "none" } : undefined}
                data-component="App"
                className={`${manager ? "" : "web:flex web:h-dvh web:flex-col"} web:rounded-none web:[&_*]:rounded-none! web:[&_:where(button,input,select):focus-visible]:outline-3 web:[&_:where(button,input,select):focus-visible]:outline-solid web:[&_:where(button,input,select):focus-visible]:outline-accent web:[&_:where(button,input,select):focus-visible]:outline-offset-2 web:[&_[role=alert]]:text-error web:[&_[role=alert]]:wrap-anywhere`}
            >
                <header className="web:shrink-0 web:box-border web:flex web:items-center web:gap-3 web:min-h-[48px] web:py-1 web:px-3 web:border-0 web:border-b web:border-solid web:border-line web:bg-surface web:gap-y-1 web:flex-wrap web:max-[651px]:gap-2">
                    <div className="web:flex web:items-center web:gap-[9px] web:text-[18px] web:font-[750] web:tracking-[0.04em]">
                        <span className="web:inline-grid web:place-items-center web:size-8 web:bg-accent web:text-on-accent">
                            <Layers3 data-component="Layers3" size={20} aria-hidden="true" />
                        </span>
                        <span className={workspaceOpen ? "web:max-[651px]:sr-only" : undefined}>UIDEX</span>
                    </div>
                    <span className="web:h-[22px] web:w-px web:bg-line" />
                    {workspaceOpen ? (
                        <div className="web:flex-1 web:min-w-0">
                            <Suspense fallback={null}>
                                <ConnectionBar
                                    inline
                                    explorer={session.explorer}
                                    profileLabel={session.profile.name}
                                    lockWhileRunning
                                />
                            </Suspense>
                        </div>
                    ) : (
                        <span className="web:text-[14px] web:text-muted web:max-[651px]:text-[12px]">
                            PostgreSQL workspace
                        </span>
                    )}
                    {import.meta.env.MODE === "pages" && (
                        <nav aria-label="Demos" className="web:flex web:gap-3 web:text-sm web:text-accent">
                            <a className="web:underline" href="../">
                                Docs
                            </a>
                            <a className="web:underline" href="../storybook/" target="_blank" rel="noreferrer">
                                Storybook
                            </a>
                            <a className="web:underline" href="../record-shop/" target="_blank" rel="noreferrer">
                                Record shop
                            </a>
                            <a className="web:underline" href="../pglite/" target="_blank" rel="noreferrer">
                                PGlite
                            </a>
                        </nav>
                    )}
                    {backendOrigin && manager && (
                        <button
                            className={`${button} web:ml-auto`}
                            disabled={busy || running}
                            onClick={() => {
                                setDialog("backend");
                            }}
                        >
                            Backend settings
                        </button>
                    )}
                    {backendOrigin && (!manager || active) && (
                        <button
                            className={`${button} ${manager ? "" : "web:ml-auto"}`}
                            disabled={busy}
                            onClick={() => {
                                navigateToConnection(manager && active ? active.id : null);
                                setError("");
                            }}
                        >
                            {manager ? (
                                <ArrowLeft data-component="ArrowLeft" />
                            ) : (
                                <FolderOpen data-component="FolderOpen" />
                            )}
                            {manager ? (
                                "Back to workspace"
                            ) : (
                                <span className="web:max-[651px]:sr-only">Connections</span>
                            )}
                        </button>
                    )}
                    <button
                        type="button"
                        ref={gear}
                        className={iconButton + (!backendOrigin ? " web:ml-auto" : "")}
                        aria-label="Settings"
                        title="Settings"
                        onClick={() => {
                            setShowSettings(true);
                        }}
                    >
                        <Settings data-component="Settings" />
                    </button>
                </header>
                {!backendOrigin && (
                    <main className="web:mx-auto web:w-full web:max-w-[440px] web:box-border web:p-6">
                        <h1 className="web:text-xl">Connect to a backend</h1>
                        <BackendSettings />
                    </main>
                )}
                {dialog === "backend" && (
                    <Dialog title="Backend settings" busy={false} onClose={closeDialog}>
                        <BackendSettings onCancel={closeDialog} />
                    </Dialog>
                )}
                {backendOrigin && manager && (
                    <main className="web:grid web:grid-cols-[clamp(210px,23vw,300px)_minmax(0,1fr)] web:min-h-[calc(100svh-60px)] web:max-[651px]:grid-cols-1 web:max-[651px]:grid-rows-[auto_1fr]">
                        <aside className="web:box-border web:py-6 web:px-3 web:bg-soft web:border-0 web:border-r web:border-solid web:border-line web:max-[651px]:border-r-0 web:max-[651px]:border-b web:max-[651px]:p-[10px]">
                            <div className="web:flex web:min-h-9 web:items-center web:justify-between web:px-2 web:gap-3">
                                <Tooltip />
                                <h1 className="web:text-[16px] web:m-0 web:font-[650]">Connections</h1>
                                {profiles.length > 0 && (
                                    <button
                                        className={iconButton}
                                        aria-label="New connection"
                                        data-uidex-tip="New connection"
                                        disabled={busy}
                                        onClick={() => {
                                            setError("");
                                            setDialog("new");
                                        }}
                                    >
                                        <Plus data-component="Plus" />
                                    </button>
                                )}
                            </div>
                            <nav
                                className="web:mt-3 web:grid web:gap-1 web:max-[651px]:max-h-[175px] web:max-[651px]:overflow-y-auto web:max-[651px]:mt-1"
                                aria-label="Saved connections"
                            >
                                {profiles.map((item) => (
                                    <button
                                        className="web:flex web:w-full web:items-center web:text-start web:gap-3 web:cursor-pointer web:py-[10px] web:px-[11px] web:[font:inherit] web:text-ink web:bg-transparent web:border web:border-solid web:border-transparent web:aria-[current=true]:bg-surface web:aria-[current=true]:border-line web:aria-[current=true]:shadow-[0_1px_2px_#172f420c] web:hover:bg-surface"
                                        key={item.id}
                                        aria-current={selected === item.id ? "true" : undefined}
                                        disabled={busy}
                                        onClick={() => {
                                            select(item.id);
                                            setError("");
                                        }}
                                    >
                                        <Database
                                            data-component="Database"
                                            aria-hidden="true"
                                            className="web:w-[17px] web:shrink-0 web:text-accent"
                                        />
                                        <span className="web:grid web:gap-[3px] web:min-w-0">
                                            <strong className="web:truncate web:text-[14px] web:font-semibold">
                                                {item.name}
                                            </strong>
                                            <small className="web:truncate web:text-[12px] web:text-muted">
                                                {item.database}
                                            </small>
                                        </span>
                                    </button>
                                ))}
                            </nav>
                            {!loading && !profiles.length && (
                                <p className="web:my-3 web:mx-2 web:text-[13px] web:text-muted">No saved connections</p>
                            )}
                        </aside>
                        <section className="web:box-border web:flex web:flex-col web:items-center web:justify-center web:py-11 web:px-6 web:max-[651px]:py-7 web:max-[651px]:px-4">
                            {loading ? (
                                <p role="status">Loading connections…</p>
                            ) : profile ? (
                                <div className="web:box-border web:w-full web:max-w-[440px]">
                                    <span className={detailIcon}>
                                        <Database data-component="Database" aria-hidden="true" />
                                    </span>
                                    <h2 className={detailTitle}>{profile.name}</h2>
                                    <p className="web:mt-0 web:mb-6 web:text-[14px] web:text-muted">
                                        PostgreSQL connection
                                    </p>
                                    <dl className="web:bg-surface web:border web:border-solid web:border-line web:m-0 web:mb-[22px] web:py-[2px] web:px-4">
                                        {Object.entries({
                                            Host: profile.host,
                                            Port: profile.port,
                                            Database: profile.database,
                                            Username: profile.username,
                                            TLS: profile.tls ? "Enabled" : "Disabled",
                                            Access: profile.writable ? "Read/write available" : "Read-only",
                                        }).map(([label, value]) => (
                                            <div
                                                key={label}
                                                className="web:grid web:grid-cols-[34%_minmax(0,1fr)] web:gap-3 web:items-baseline web:py-[10px] web:text-[14px] web:not-first:[border-top:1px_solid_var(--uidex-paint-line)]"
                                            >
                                                <dt className="web:text-muted">{label}</dt>
                                                <dd className="web:m-0 web:wrap-anywhere web:[font-family:var(--ux-font-mono)] web:text-[13px]">
                                                    {value}
                                                </dd>
                                            </div>
                                        ))}
                                    </dl>
                                    <div className="web:flex web:gap-2 web:flex-wrap">
                                        <button
                                            className={primaryButton}
                                            disabled={busy || running}
                                            onClick={() => {
                                                if (
                                                    session &&
                                                    active?.id === profile.id &&
                                                    (active !== profile ||
                                                        !session.explorer.store.getState().connection)
                                                )
                                                    setReopening(session);
                                                navigateToConnection(profile.id);
                                            }}
                                        >
                                            <Cable data-component="Cable" />
                                            Connect
                                        </button>
                                        <button
                                            className={button}
                                            disabled={busy}
                                            onClick={() => {
                                                setError("");
                                                setDialog("edit");
                                            }}
                                        >
                                            <Pencil data-component="Pencil" />
                                            Edit
                                        </button>
                                        <button
                                            className={button}
                                            disabled={busy || (active?.id === profile.id && running)}
                                            onClick={() => {
                                                setError("");
                                                setDialog("delete");
                                            }}
                                        >
                                            <Trash2 data-component="Trash2" />
                                            Delete
                                        </button>
                                    </div>
                                    {running && (
                                        <p role="status">Finish or stop the running query to switch connections.</p>
                                    )}
                                </div>
                            ) : error ? (
                                <button className={button} onClick={() => void load()}>
                                    Retry
                                </button>
                            ) : (
                                <div className="web:text-center web:max-w-[380px]">
                                    <span className={detailIcon}>
                                        <Server data-component="Server" aria-hidden="true" />
                                    </span>
                                    <h2 className={detailTitle}>Add your first connection</h2>
                                    <p className="web:leading-[1.6] web:text-[15px] web:text-muted web:mt-0 web:mb-5">
                                        Connect to a PostgreSQL database to browse tables and run SQL.
                                    </p>
                                    <button
                                        className={primaryButton}
                                        onClick={() => {
                                            setDialog("new");
                                        }}
                                    >
                                        <Plus data-component="Plus" />
                                        New connection
                                    </button>
                                </div>
                            )}
                            {!dialog && error && <p role="alert">{error}</p>}
                        </section>
                    </main>
                )}
                {requested && !workspaceOpen && !running && (
                    <OpenConnection
                        key={requested.id}
                        profile={requested}
                        initialPassword={
                            passwordDraft.current?.id === requested.id ? passwordDraft.current.password : undefined
                        }
                        onAttempt={clearPasswordDraft}
                        onConnected={acceptSession}
                    />
                )}
                {backendOrigin && !manager && !requested && (
                    <main className="web:m-auto web:p-6">
                        {loading ? (
                            <p role="status">Loading connections…</p>
                        ) : error ? (
                            <>
                                <p role="alert">{error}</p>
                                <button className={button} onClick={() => void load()}>
                                    Retry
                                </button>
                            </>
                        ) : (
                            <p role="alert">This saved connection could not be found.</p>
                        )}
                    </main>
                )}
                {requested && !workspaceOpen && active && running && (
                    <main className="web:m-auto web:p-6">
                        <p role="status">Finish or stop the running query to switch connections.</p>
                        <button
                            className={button}
                            onClick={() => {
                                navigateToConnection(active.id);
                            }}
                        >
                            Back to workspace
                        </button>
                    </main>
                )}
                {session && (
                    <main className="web:min-w-0 web:min-h-0 web:flex-1" hidden={!workspaceOpen}>
                        <Suspense fallback={<p role="status">Opening explorer…</p>}>
                            <DatabaseExplorerView
                                key={session.profile.id}
                                fillHeight
                                showConnectionBar={false}
                                autoFocusEditor={!!workspaceOpen}
                                explorer={session.explorer}
                            />
                        </Suspense>
                    </main>
                )}
                {manager && (dialog === "new" || (dialog === "edit" && profile)) && (
                    <ProfileDialog
                        profile={dialog === "edit" ? profile : undefined}
                        onClose={closeDialog}
                        onSaved={(saved, password) => {
                            setProfiles((items) =>
                                items.some((item) => item.id === saved.id)
                                    ? items.map((item) => (item.id === saved.id ? saved : item))
                                    : [...items, saved],
                            );
                            select(saved.id);
                            passwordDraft.current = password && !saved.remember ? { id: saved.id, password } : null;
                            closeDialog();
                        }}
                    />
                )}
                {manager && dialog === "delete" && profile && (
                    <Dialog title={`Delete ${profile.name}?`} busy={busy} onClose={closeDialog}>
                        <p className="web:text-muted">
                            This removes the saved profile and its saved password from the backend.
                            {active?.id === profile.id && " The active workspace will close."}
                        </p>
                        {error && <p role="alert">{error}</p>}
                        <div className={dialogActions}>
                            <button className={button} onClick={closeDialog} disabled={busy}>
                                Cancel
                            </button>
                            <button className={dangerButton} disabled={busy} onClick={() => void remove(profile)}>
                                {busy ? "Deleting…" : "Delete connection"}
                            </button>
                        </div>
                    </Dialog>
                )}
            </div>
        </>
    );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
