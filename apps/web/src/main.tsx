import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { ArrowLeft, Cable, Database, FolderOpen, Layers3, Pencil, Plus, Server, Trash2 } from "lucide-react";
import "@uidex-kit/react/style.css";
import type { Profile } from "../server/profiles.ts";
import { Dialog, ProfileDialog } from "./ProfileDialog.js";
import { api, message, openSession, type Session } from "./session.js";
import "./style.css";

const DatabaseExplorerView = lazy(async () => ({ default: (await import("@uidex-kit/react")).DatabaseExplorerView }));
const noopSubscribe = () => () => {};
function App() {
    const [profiles, setProfiles] = useState<Profile[]>([]);
    const [loading, setLoading] = useState(true);
    const [selected, select] = useState("");
    const [error, setError] = useState("");
    const [dialog, setDialog] = useState<"new" | "edit" | "password" | "delete" | null>(null);
    const [busy, setBusy] = useState(false);
    const [session, setSession] = useState<Session>();
    const [manager, setManager] = useState(true);
    const passwordDraft = useRef<{ id: string; password: string } | null>(null);
    const profile = profiles.find((item) => item.id === selected);
    const running = useSyncExternalStore(
        session?.explorer.store.subscribe ?? noopSubscribe,
        () => session?.explorer.store.getState().runningTab != null,
    );
    const active = session?.profile;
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
        void load();
    }, []);
    function closeDialog() {
        setDialog(null);
        setError("");
    }
    async function connect(target: Profile, password?: string) {
        if (busy || running) return;
        setBusy(true);
        setError("");
        try {
            const next = await openSession(target, password);
            setSession(next);
            setManager(false);
            setDialog(null);
            passwordDraft.current = null;
        } catch (error) {
            setError(message(error));
        } finally {
            setBusy(false);
        }
    }
    function requestConnect(target: Profile) {
        if (active === target && session?.explorer.store.getState().connection) {
            setManager(false);
            return;
        }
        if (target.remember) void connect(target);
        else if (passwordDraft.current?.id === target.id) {
            const password = passwordDraft.current.password;
            passwordDraft.current = null;
            void connect(target, password);
        } else {
            setError("");
            setDialog("password");
        }
    }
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
        <div className="app">
            <header className="appbar">
                <div className="brand">
                    <span className="brand-mark">
                        <Layers3 size={20} aria-hidden="true" />
                    </span>
                    UIDEX
                </div>
                <span className="bar-rule" />
                <span className="app-name">PostgreSQL workspace</span>
                {active && (
                    <button
                        className="chrome header-action"
                        disabled={busy}
                        onClick={() => {
                            setManager(!manager);
                            setError("");
                        }}
                    >
                        {manager ? <ArrowLeft /> : <FolderOpen />}
                        {manager ? "Back to workspace" : "Connections"}
                    </button>
                )}
            </header>
            {manager && (
                <main className="library">
                    <aside className="rail">
                        <div className="rail-title">
                            <h1>Connections</h1>
                            {profiles.length > 0 && (
                                <button
                                    className="chrome icon-button"
                                    aria-label="New connection"
                                    title="New connection"
                                    disabled={busy}
                                    onClick={() => {
                                        setError("");
                                        setDialog("new");
                                    }}
                                >
                                    <Plus />
                                </button>
                            )}
                        </div>
                        <nav aria-label="Saved connections">
                            {profiles.map((item) => (
                                <button
                                    className="profile-item"
                                    key={item.id}
                                    aria-current={selected === item.id ? "true" : undefined}
                                    disabled={busy}
                                    onClick={() => {
                                        select(item.id);
                                        setError("");
                                    }}
                                >
                                    <Database aria-hidden="true" />
                                    <span>
                                        <strong>{item.name}</strong>
                                        <small>{item.database}</small>
                                    </span>
                                </button>
                            ))}
                        </nav>
                        {!loading && !profiles.length && <p className="rail-note">No saved connections</p>}
                    </aside>
                    <section className="detail">
                        {loading ? (
                            <p role="status">Loading connections…</p>
                        ) : profile ? (
                            <div className="profile-card">
                                <span className="large-icon">
                                    <Database aria-hidden="true" />
                                </span>
                                <h2>{profile.name}</h2>
                                <p className="subheading">PostgreSQL connection</p>
                                <dl>
                                    {Object.entries({
                                        Host: profile.host,
                                        Port: profile.port,
                                        Database: profile.database,
                                        Username: profile.username,
                                        TLS: profile.tls ? "Enabled" : "Disabled",
                                        Access: profile.writable ? "Read/write available" : "Read-only",
                                    }).map(([label, value]) => (
                                        <div key={label}>
                                            <dt>{label}</dt>
                                            <dd>{value}</dd>
                                        </div>
                                    ))}
                                </dl>
                                <div className="profile-actions">
                                    <button
                                        className="primary"
                                        disabled={busy || running}
                                        onClick={() => {
                                            requestConnect(profile);
                                        }}
                                    >
                                        <Cable />
                                        {busy && !dialog ? "Connecting…" : "Connect"}
                                    </button>
                                    <button
                                        disabled={busy}
                                        onClick={() => {
                                            setError("");
                                            setDialog("edit");
                                        }}
                                    >
                                        <Pencil />
                                        Edit
                                    </button>
                                    <button
                                        disabled={busy || (active?.id === profile.id && running)}
                                        onClick={() => {
                                            setError("");
                                            setDialog("delete");
                                        }}
                                    >
                                        <Trash2 />
                                        Delete
                                    </button>
                                </div>
                                {running && (
                                    <p role="status">Finish or stop the running query to switch connections.</p>
                                )}
                            </div>
                        ) : error ? (
                            <button className="chrome" onClick={() => void load()}>
                                Retry
                            </button>
                        ) : (
                            <div className="empty">
                                <span className="large-icon">
                                    <Server aria-hidden="true" />
                                </span>
                                <h2>Add your first connection</h2>
                                <p>Connect to a PostgreSQL database to browse tables and run SQL.</p>
                                <button
                                    className="chrome primary"
                                    onClick={() => {
                                        setDialog("new");
                                    }}
                                >
                                    <Plus />
                                    New connection
                                </button>
                            </div>
                        )}
                        {!dialog && error && <p role="alert">{error}</p>}
                    </section>
                </main>
            )}
            {session && (
                <main className="workspace" hidden={manager}>
                    <Suspense fallback={<p role="status">Opening explorer…</p>}>
                        <DatabaseExplorerView
                            key={session.profile.id}
                            lockWhileRunning
                            explorer={session.explorer}
                            profileLabel={session.profile.name}
                        />
                    </Suspense>
                </main>
            )}
            {(dialog === "new" || (dialog === "edit" && profile)) && (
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
            {dialog === "password" && profile && (
                <Dialog title={`Connect to ${profile.name}`} busy={busy} onClose={closeDialog}>
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            const password = new FormData(event.currentTarget).get("password");
                            void connect(profile, typeof password === "string" ? password : "");
                        }}
                    >
                        <label>
                            Password
                            <input
                                type="password"
                                name="password"
                                autoComplete="current-password"
                                placeholder="Optional"
                                disabled={busy}
                            />
                        </label>
                        {error && <p role="alert">{error}</p>}
                        <div className="dialog-actions">
                            <button type="button" onClick={closeDialog} disabled={busy}>
                                Cancel
                            </button>
                            <button className="primary" disabled={busy}>
                                {busy ? "Connecting…" : "Connect"}
                            </button>
                        </div>
                    </form>
                </Dialog>
            )}
            {dialog === "delete" && profile && (
                <Dialog title={`Delete ${profile.name}?`} busy={busy} onClose={closeDialog}>
                    <p>
                        This removes the saved profile and its saved password from this computer.
                        {active?.id === profile.id && " The active workspace will close."}
                    </p>
                    {error && <p role="alert">{error}</p>}
                    <div className="dialog-actions">
                        <button onClick={closeDialog} disabled={busy}>
                            Cancel
                        </button>
                        <button className="danger" disabled={busy} onClick={() => void remove(profile)}>
                            {busy ? "Deleting…" : "Delete connection"}
                        </button>
                    </div>
                </Dialog>
            )}
        </div>
    );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
