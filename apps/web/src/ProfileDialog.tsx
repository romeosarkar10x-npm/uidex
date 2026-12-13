import { useEffect, useRef, useState, type ReactNode, type SubmitEvent } from "react";
import type { Profile } from "../server/profiles.ts";
import { api, message } from "./session.js";

export function Dialog({
    title,
    children,
    onClose,
    busy,
}: {
    title: string;
    children: ReactNode;
    onClose: () => void;
    busy: boolean;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const dialog = ref.current;
        dialog?.showModal();
        return () => dialog?.close();
    }, []);
    return (
        <dialog
            ref={ref}
            className="manager-dialog"
            aria-labelledby="dialog-title"
            onCancel={(event) => {
                event.preventDefault();
                if (!busy) onClose();
            }}
        >
            <h2 id="dialog-title">{title}</h2>
            {children}
        </dialog>
    );
}

function field(data: FormData, name: string) {
    const value = data.get(name);
    return typeof value === "string" ? value : "";
}

function readTarget(data: FormData) {
    return {
        host: field(data, "host").trim(),
        port: Number(field(data, "port")),
        database: field(data, "database").trim(),
        username: field(data, "username").trim(),
        tls: data.has("tls"),
    };
}

export function ProfileDialog({
    profile,
    onSaved,
    onClose,
}: {
    profile: Profile | undefined;
    onSaved: (profile: Profile, password?: string) => void;
    onClose: () => void;
}) {
    const [operation, setOperation] = useState("");
    const [notice, setNotice] = useState("");
    const [error, setError] = useState("");
    const [changedTarget, setChangedTarget] = useState(false);
    const [hasPassword, setHasPassword] = useState(false);
    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);

        const testing = (event.nativeEvent.submitter as HTMLButtonElement | null)?.value === "test";
        const password = field(data, "password");
        const body = {
            name: field(data, "name").trim(),
            ...readTarget(data),
            remember: data.has("remember"),
            writable: data.has("writable"),
            ...(profile?.remember && !changedTarget && !password ? {} : { password }),
        };
        setOperation(testing ? "test" : "save");
        setError("");
        setNotice("");
        try {
            if (testing) {
                await api("test", "POST", { ...body, id: profile?.id });
                setNotice("Connection successful.");
            } else {
                const saved = await api<Profile>(
                    profile ? "profiles/" + profile.id : "profiles",
                    profile ? "PUT" : "POST",
                    body,
                );
                onSaved(saved, password || undefined);
            }
        } catch (error) {
            setError(message(error));
        } finally {
            setOperation("");
        }
    }
    const busy = Boolean(operation);
    return (
        <Dialog title={profile ? "Edit connection" : "New connection"} onClose={onClose} busy={busy}>
            <form
                onSubmit={(event) => void submit(event)}
                onChange={(event) => {
                    setNotice("");
                    setError("");
                    const fields = new FormData(event.currentTarget);
                    const target = readTarget(fields);
                    setChangedTarget(
                        Boolean(
                            profile &&
                            (Object.keys(target) as (keyof typeof target)[]).some(
                                (key) => target[key] !== profile[key],
                            ),
                        ),
                    );
                    setHasPassword(Boolean(field(fields, "password")));
                }}
            >
                <fieldset disabled={busy} className="profile-fields">
                    <label>
                        Name
                        <input name="name" required defaultValue={profile?.name} placeholder="Local development" />
                    </label>
                    <div className="host-port">
                        <label>
                            Host
                            <input
                                name="host"
                                required
                                defaultValue={profile?.host ?? "localhost"}
                                autoCapitalize="none"
                            />
                        </label>
                        <label>
                            Port
                            <input
                                name="port"
                                type="number"
                                min="1"
                                max="65535"
                                required
                                defaultValue={profile?.port ?? 5432}
                            />
                        </label>
                    </div>
                    <div className="field-pair">
                        <label>
                            Database
                            <input name="database" required defaultValue={profile?.database ?? "postgres"} />
                        </label>
                        <label>
                            Username
                            <input
                                name="username"
                                autoComplete="username"
                                required
                                defaultValue={profile?.username ?? "postgres"}
                            />
                        </label>
                    </div>
                    <label>
                        Password
                        <input
                            name="password"
                            type="password"
                            autoComplete="current-password"
                            placeholder={
                                profile?.remember && !changedTarget ? "Leave blank to keep saved password" : "Optional"
                            }
                        />
                    </label>
                    {profile?.remember && changedTarget && !hasPassword && (
                        <label className="check">
                            <input required type="checkbox" name="passwordless" />
                            Use an empty password for the changed connection
                        </label>
                    )}
                    <label className="check">
                        <input type="checkbox" name="remember" defaultChecked={profile?.remember} />
                        Remember password on this computer
                    </label>
                    <label className="check">
                        <input type="checkbox" name="tls" defaultChecked={profile?.tls} />
                        Use TLS
                    </label>
                    <label className="check">
                        <input type="checkbox" name="writable" defaultChecked={profile?.writable} />
                        Allow read/write access
                    </label>
                </fieldset>
                {error && <p role="alert">{error}</p>}
                {notice && (
                    <p role="status" className="success">
                        {notice}
                    </p>
                )}
                <div className="dialog-actions">
                    <button type="submit" value="test" disabled={busy}>
                        {operation === "test" ? "Testing…" : "Test connection"}
                    </button>
                    <button type="button" disabled={busy} onClick={onClose}>
                        Cancel
                    </button>
                    <button className="primary" type="submit" value="save" disabled={busy}>
                        {operation === "save" ? "Saving…" : "Save connection"}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
