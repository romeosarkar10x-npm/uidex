import { useState } from "react";
import { backendOrigin, selectBackend } from "./backend.js";
import { button, dialogActions, input, label, primaryButton } from "./styles.js";

export function BackendSettings({ onCancel }: { onCancel?: () => void }) {
    const [value, setValue] = useState(backendOrigin ?? "");
    const [error, setError] = useState("");
    return (
        <form
            data-component="BackendSettings"
            className="web:rounded-none web:[&_*]:rounded-none!"
            onSubmit={(event) => {
                event.preventDefault();
                try {
                    selectBackend(value);
                } catch (error) {
                    setError(error instanceof Error ? error.message : "Could not save the backend URL.");
                }
            }}
        >
            <label className={label}>
                Backend URL
                <input
                    className={input}
                    type="url"
                    required
                    value={value}
                    onChange={(event) => {
                        setValue(event.target.value);
                    }}
                    placeholder="https://api.example.com"
                    autoCapitalize="none"
                    spellCheck={false}
                />
            </label>
            <p className="web:text-sm web:text-muted">Use the UIDEX server you trust with your database credentials.</p>
            {error && <p role="alert">{error}</p>}
            <div className={dialogActions}>
                {onCancel && (
                    <button className={button} type="button" onClick={onCancel}>
                        Cancel
                    </button>
                )}
                <button className={primaryButton} type="submit">
                    Use backend
                </button>
            </div>
        </form>
    );
}
