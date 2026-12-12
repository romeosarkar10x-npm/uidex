import { lazy, Suspense, useEffect, useRef, useState, type SubmitEvent } from "react";
import { createRoot } from "react-dom/client";
import { DatabaseClient } from "@uidex-kit/client";
import { connectWebSocket } from "@uidex-kit/transport-ws/browser";
import "@uidex-kit/react/style.css";
import "./style.css";

const DatabaseExplorer = lazy(async () => ({ default: (await import("@uidex-kit/react")).DatabaseExplorer }));

function Playground() {
    const [endpoint, setEndpoint] = useState("ws://127.0.0.1:8787/rpc");
    const [client, setClient] = useState<DatabaseClient>();
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const tokenInput = useRef<HTMLInputElement>(null);
    useEffect(() => () => client?.dispose(), [client]);
    async function connect(event: SubmitEvent) {
        event.preventDefault();
        const input = tokenInput.current;
        if (!input) return;
        setBusy(true);
        setError("");
        const connected = await connectWebSocket(endpoint, input.value);
        setBusy(false);
        if (connected.isErr()) {
            setError(connected.error.message);
            input.focus();
            return;
        }
        input.value = "";
        setClient(new DatabaseClient(connected.value));
    }
    return (
        <main data-component="Playground" className="playground">
            <header className="page-heading">
                <h1>Database playground</h1>
                {client && (
                    <button
                        type="button"
                        onClick={() => {
                            setClient(undefined);
                        }}
                    >
                        Change endpoint
                    </button>
                )}
            </header>
            {client ? (
                <Suspense fallback={<p role="status">Opening explorer…</p>}>
                    <DatabaseExplorer client={client} />
                </Suspense>
            ) : (
                <form className="endpoint" onSubmit={(event) => void connect(event)}>
                    <h2>Connect to a host</h2>
                    <label>
                        WebSocket endpoint
                        <input
                            type="url"
                            required
                            value={endpoint}
                            onChange={(event) => {
                                setEndpoint(event.target.value);
                            }}
                        />
                    </label>
                    <label>
                        Access token
                        <input type="password" autoComplete="current-password" required ref={tokenInput} />
                    </label>
                    {error && <p role="alert">{error}</p>}
                    <button disabled={busy}>{busy ? "Connecting…" : "Connect"}</button>
                </form>
            )}
        </main>
    );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Playground />);
