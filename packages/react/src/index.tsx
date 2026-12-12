import { useEffect, useId, useMemo, useRef, type ReactNode } from "react";
import { useStore } from "zustand";
import { Database, X } from "lucide-react";
import type { DatabaseClient } from "@uidex-kit/client";
import { createExplorer, type Explorer } from "./store.js";
import { SqlEditor } from "./editor.js";
import { SidebarLayout, type SidebarProps } from "./sidebar.js";
import { Results } from "./results.js";
export type { SidebarState } from "./sidebar.js";

/** Each mounted explorer needs its own client session. The host owns the client's transport. */
export interface DatabaseExplorerProps extends SidebarProps {
    client: DatabaseClient;
    initialSql?: string;
}

function ConnectionBar({ explorer }: { explorer: Explorer }) {
    const profiles = useStore(explorer.store, (s) => s.profiles);
    const profile = useStore(explorer.store, (s) => s.profile);
    const connection = useStore(explorer.store, (s) => s.connection);
    const connecting = useStore(explorer.store, (s) => s.connecting);
    const disconnected = useStore(explorer.store, (s) => s.disconnected);
    const phase = useStore(explorer.store, (s) => s.phase);
    const options = profiles.flatMap((p) => p.modes.map((mode) => ({ profile: p.name, mode })));
    const choice = options.findIndex((o) => o.profile === profile && o.mode === connection?.mode);
    const mode = (value: string) => (value === "readWrite" ? "Read/write" : "Read-only");
    const busyWrite = connection?.mode === "readWrite" && ["executing", "fetching", "more", "stopping"].includes(phase);
    return (
        <div className="ux-connection">
            <Database aria-hidden="true" />
            <label>
                Connection{" "}
                <select
                    value={choice}
                    disabled={connecting || disconnected || busyWrite || !options.length}
                    onChange={(e) => {
                        const selected = options[Number(e.target.value)];
                        if (selected) void explorer.connect(selected.profile, selected.mode);
                    }}
                >
                    {choice < 0 && (
                        <option value={-1}>
                            {connecting
                                ? "Connecting…"
                                : disconnected
                                  ? "Disconnected"
                                  : options.length
                                    ? "Choose a connection"
                                    : "No profiles available"}
                        </option>
                    )}
                    {options.map((o, i) => (
                        <option key={i} value={i}>
                            {o.profile} · {mode(o.mode)}
                        </option>
                    ))}
                </select>
            </label>
        </div>
    );
}

export function DatabaseExplorer({ client, initialSql = "", ...sidebar }: DatabaseExplorerProps) {
    const explorer = useMemo(() => createExplorer(client, initialSql), [client, initialSql]);
    useEffect(() => explorer.start(), [explorer]);
    const notice = useStore(explorer.store, (s) => s.notice);
    return (
        <div className="ux-explorer">
            <ConnectionBar explorer={explorer} />
            {notice && (
                <p role="status" className="ux-note">
                    {notice}
                </p>
            )}
            <SidebarLayout explorer={explorer} {...sidebar}>
                <header>
                    <h2>SQL</h2>
                </header>
                <section className="ux-panel" aria-label="SQL">
                    <SqlEditor explorer={explorer} />
                    <Results explorer={explorer} />
                </section>
            </SidebarLayout>
        </div>
    );
}

export interface DatabaseDialogProps extends DatabaseExplorerProps {
    open: boolean;
    onClose: () => void;
    support?: { ok: true } | { ok: false; reason: string };
    headerActions?: ReactNode;
}
export function DatabaseDialog({
    open,
    onClose,
    support = { ok: true },
    headerActions,
    ...props
}: DatabaseDialogProps) {
    const ref = useRef<HTMLDialogElement>(null);
    const fromBackdrop = useRef(false);
    const title = useId();
    useEffect(() => {
        const dialog = ref.current;
        if (!dialog || !open) return;
        dialog.showModal();
        return () => {
            dialog.close();
        };
    }, [open]);
    const backdrop = (e: React.PointerEvent<HTMLDialogElement>) => {
        if (e.target !== e.currentTarget) return false;
        const rect = e.currentTarget.getBoundingClientRect();
        return e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
    };
    return (
        <dialog
            ref={ref}
            className={"ux-dialog" + (support.ok ? " ux-supported" : "")}
            aria-labelledby={title}
            onCancel={(e) => {
                e.preventDefault();
                onClose();
            }}
            onPointerDown={(e) => {
                fromBackdrop.current = backdrop(e);
            }}
            onPointerUp={(e) => {
                if (fromBackdrop.current && backdrop(e)) onClose();
                fromBackdrop.current = false;
            }}
        >
            {open && (
                <>
                    <header>
                        <h1 id={title}>Database</h1>
                        {headerActions}
                        <button type="button" aria-label="Close" onClick={onClose}>
                            <X />
                        </button>
                    </header>
                    {support.ok ? <DatabaseExplorer {...props} /> : <p role="alert">{support.reason}</p>}
                </>
            )}
        </dialog>
    );
}
