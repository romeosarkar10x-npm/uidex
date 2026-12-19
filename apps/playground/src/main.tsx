import { useOverlayScrollbars } from "@uidex-kit/react/scrollbars";
import { lazy, Suspense, useEffect, useRef, useState, type SubmitEvent } from "react";
import { createRoot } from "react-dom/client";
import { DatabaseClient } from "@uidex-kit/client";
import { connectWebSocket } from "@uidex-kit/transport-ws/browser";
import "@uidex-kit/react/style.css";
import "./style.css";

const DatabaseExplorer = lazy(async () => ({ default: (await import("@uidex-kit/react")).DatabaseExplorer }));

const button =
    "demo:[font:inherit] demo:min-h-[2.75rem] demo:rounded-none demo:box-border demo:py-2 demo:px-3 demo:focus-visible:outline-3 demo:focus-visible:outline-solid demo:focus-visible:outline-[#286ca6] demo:focus-visible:outline-offset-3 demo:cursor-pointer demo:bg-[#184471] demo:hover:bg-[#103659] demo:text-white demo:border-0 demo:font-semibold! demo:disabled:cursor-wait";
const input =
    "demo:[font:inherit] demo:min-h-[2.75rem] demo:rounded-none demo:box-border demo:py-2 demo:px-3 demo:focus-visible:outline-3 demo:focus-visible:outline-solid demo:focus-visible:outline-[#286ca6] demo:focus-visible:outline-offset-3 demo:w-full demo:border demo:border-solid demo:border-[#758393]";

function Playground() {
    useOverlayScrollbars();
    const [endpoint, setEndpoint] = useState("ws://127.0.0.1:8787/rpc");
    const [draftKey, setDraftKey] = useState("");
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
        const url = new URL(endpoint);
        setDraftKey(`uidex:playground:sql:v1:${url.origin}${url.pathname}`);
        setClient(new DatabaseClient(connected.value));
    }
    return (
        <main
            data-component="Playground"
            className={`${client ? "demo:flex demo:h-dvh demo:flex-col demo:box-border" : ""} demo:rounded-none demo:[&_*]:rounded-none! demo:m-auto demo:p-[clamp(1rem,4vw,3rem)]`}
        >
            <header className="demo:flex demo:items-center demo:justify-between demo:gap-4 demo:flex-wrap demo:mb-6">
                <h1 className="demo:m-0 demo:text-[clamp(1.6rem,4vw,2.4rem)] demo:tracking-[-0.04em]">
                    Database playground
                </h1>
                {client && (
                    <button
                        className={button}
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
                    <DatabaseExplorer fillHeight client={client} draftStorageKey={draftKey} />
                </Suspense>
            ) : (
                <form
                    className="demo:grid demo:gap-5 demo:max-w-[26rem] demo:p-[clamp(1rem,4vw,2rem)] demo:bg-white demo:border demo:border-solid demo:border-[#ccd4dd] demo:rounded-none"
                    onSubmit={(event) => void connect(event)}
                >
                    <h2 className="demo:m-0 demo:text-[1.2rem]">Connect to a host</h2>
                    <label className="demo:grid demo:gap-[0.4rem] demo:font-[550]">
                        WebSocket endpoint
                        <input
                            className={input}
                            type="url"
                            required
                            value={endpoint}
                            onChange={(event) => {
                                setEndpoint(event.target.value);
                            }}
                        />
                    </label>
                    <label className="demo:grid demo:gap-[0.4rem] demo:font-[550]">
                        Access token
                        <input
                            className={input}
                            type="password"
                            autoComplete="current-password"
                            required
                            ref={tokenInput}
                        />
                    </label>
                    {error && (
                        <p className="demo:m-0 demo:text-[#962a24]" role="alert">
                            {error}
                        </p>
                    )}
                    <button className={button} disabled={busy}>
                        {busy ? "Connecting…" : "Connect"}
                    </button>
                </form>
            )}
        </main>
    );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Playground />);
