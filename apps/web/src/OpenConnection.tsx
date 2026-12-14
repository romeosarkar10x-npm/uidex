import { useEffect, useState } from "react";
import type { Profile } from "../server/profiles.ts";
import { navigateToConnection } from "./connectionRoute.js";
import { Dialog } from "./ProfileDialog.js";
import { message, openSession, type Session } from "./session.js";
import { button, dialogActions, input, label, primaryButton } from "./styles.js";

interface OpenConnectionProps {
    profile: Profile;
    initialPassword?: string | undefined;
    onAttempt: (id: string) => void;
    onConnected: (session: Session) => void;
}

function showConnections() {
    navigateToConnection(null);
}

export function OpenConnection({ profile, initialPassword, onAttempt, onConnected }: OpenConnectionProps) {
    const [attempt, setAttempt] = useState(() =>
        profile.remember || initialPassword !== undefined ? { password: initialPassword } : null,
    );
    const [error, setError] = useState("");
    useEffect(() => {
        if (!attempt) return;
        let current = true;
        onAttempt(profile.id);
        void openSession(profile, attempt.password).then(
            (session) => {
                if (current) onConnected(session);
                else session.close();
            },
            (error: unknown) => {
                if (current) {
                    setError(message(error));
                    setAttempt(null);
                }
            },
        );
        return () => {
            current = false;
        };
    }, [attempt, profile, onAttempt, onConnected]);

    return (
        <main data-component="OpenConnection" className="web:m-auto web:p-6">
            {profile.remember ? (
                attempt ? (
                    <p role="status">Opening {profile.name}…</p>
                ) : (
                    <>
                        <p role="alert">{error}</p>
                        <button
                            className={button}
                            onClick={() => {
                                setAttempt({ password: undefined });
                            }}
                        >
                            Retry connection
                        </button>
                    </>
                )
            ) : (
                <Dialog title={`Connect to ${profile.name}`} busy={!!attempt} onClose={showConnections}>
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            const password = new FormData(event.currentTarget).get("password");
                            setError("");
                            setAttempt({ password: typeof password === "string" ? password : "" });
                        }}
                    >
                        <label className={label}>
                            Password
                            <input
                                className={input}
                                type="password"
                                name="password"
                                autoComplete="current-password"
                                placeholder="Optional"
                                disabled={!!attempt}
                            />
                        </label>
                        {error && <p role="alert">{error}</p>}
                        <div className={dialogActions}>
                            <button className={button} type="button" onClick={showConnections} disabled={!!attempt}>
                                Cancel
                            </button>
                            <button className={primaryButton} disabled={!!attempt}>
                                {attempt ? "Connecting…" : "Connect"}
                            </button>
                        </div>
                    </form>
                </Dialog>
            )}
        </main>
    );
}
