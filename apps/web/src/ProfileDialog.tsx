import { useEffect, useRef, useState, type ReactNode, type SubmitEvent } from "react";
import type { Profile } from "../server/profiles.ts";
import { api, message } from "./session.js";
import { button, dialogActions, input, label, primaryButton } from "./styles.js";

const checkLabel = "web:flex web:items-center web:gap-2 web:text-[14px]";
const checkbox =
    "web:appearance-none web:box-border web:shrink-0 web:m-0 web:size-4 web:grid web:place-content-center web:border web:border-solid web:border-muted web:bg-surface web:checked:bg-accent web:checked:border-accent web:checked:after:content-[''] web:checked:after:w-[4px] web:checked:after:h-[8px] web:checked:after:-translate-y-px web:checked:after:rotate-45 web:checked:after:border-solid web:checked:after:border-on-accent web:checked:after:[border-width:0_2px_2px_0] web:forced-colors:appearance-auto";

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
            data-component="Dialog"
            className="web:box-border web:rounded-none web:[&_*]:rounded-none! web:text-ink web:border web:border-solid web:border-line web:bg-surface web:p-6 web:max-[651px]:p-[18px] web:w-[min(440px,calc(100%-24px))] web:max-h-[calc(100svh-32px)] web:shadow-[0_20px_80px_#152e3d30] web:backdrop:bg-[#152e3d55] web:[&_p]:leading-normal"
            aria-labelledby="dialog-title"
            onCancel={(event) => {
                event.preventDefault();
                if (!busy) onClose();
            }}
        >
            <h2
                className="web:mt-0 web:mb-5 web:text-[22px] web:tracking-[-0.03em] web:wrap-anywhere"
                id="dialog-title"
            >
                {title}
            </h2>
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
                data-component="ProfileDialog"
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
                <fieldset disabled={busy} className="web:m-0 web:p-0 web:border-0 web:grid web:gap-[14px] web:min-w-0">
                    <label className={label}>
                        Name
                        <input
                            className={input}
                            name="name"
                            required
                            defaultValue={profile?.name}
                            placeholder="Local development"
                        />
                    </label>
                    <div className="web:grid web:gap-3 web:grid-cols-[minmax(0,1fr)_minmax(72px,25%)]">
                        <label className={label}>
                            Host
                            <input
                                className={input}
                                name="host"
                                required
                                defaultValue={profile?.host ?? "localhost"}
                                autoCapitalize="none"
                            />
                        </label>
                        <label className={label}>
                            Port
                            <input
                                className={input}
                                name="port"
                                type="number"
                                min="1"
                                max="65535"
                                required
                                defaultValue={profile?.port ?? 5432}
                            />
                        </label>
                    </div>
                    <div className="web:grid web:gap-3 web:grid-cols-2">
                        <label className={label}>
                            Database
                            <input
                                className={input}
                                name="database"
                                required
                                defaultValue={profile?.database ?? "postgres"}
                            />
                        </label>
                        <label className={label}>
                            Username
                            <input
                                className={input}
                                name="username"
                                autoComplete="username"
                                required
                                defaultValue={profile?.username ?? "postgres"}
                            />
                        </label>
                    </div>
                    <label className={label}>
                        Password
                        <input
                            className={input}
                            name="password"
                            type="password"
                            autoComplete="current-password"
                            placeholder={
                                profile?.remember && !changedTarget ? "Leave blank to keep saved password" : "Optional"
                            }
                        />
                    </label>
                    {profile?.remember && changedTarget && !hasPassword && (
                        <label className={checkLabel}>
                            <input className={checkbox} required type="checkbox" name="passwordless" />
                            Use an empty password for the changed connection
                        </label>
                    )}
                    <label className={checkLabel}>
                        <input
                            className={checkbox}
                            type="checkbox"
                            name="remember"
                            defaultChecked={profile?.remember}
                        />
                        Remember password on the backend
                    </label>
                    <label className={checkLabel}>
                        <input className={checkbox} type="checkbox" name="tls" defaultChecked={profile?.tls} />
                        Use TLS
                    </label>
                    <label className={checkLabel}>
                        <input
                            className={checkbox}
                            type="checkbox"
                            name="writable"
                            defaultChecked={profile?.writable}
                        />
                        Allow read/write access
                    </label>
                </fieldset>
                {error && <p role="alert">{error}</p>}
                {notice && (
                    <p role="status" className="web:text-accent">
                        {notice}
                    </p>
                )}
                <div className={dialogActions}>
                    <button className={button} type="submit" value="test" disabled={busy}>
                        {operation === "test" ? "Testing…" : "Test connection"}
                    </button>
                    <button className={button} type="button" disabled={busy} onClick={onClose}>
                        Cancel
                    </button>
                    <button className={primaryButton} type="submit" value="save" disabled={busy}>
                        {operation === "save" ? "Saving…" : "Save connection"}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
