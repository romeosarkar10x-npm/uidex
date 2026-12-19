import { useEffect, useState, type ReactNode } from "react";
import { createExplorer, type Explorer } from "../src/index.js";
import { createFixture, queries } from "./fixture.js";

export function Session({
    children,
    setup,
    large = false,
}: {
    children: (explorer: Explorer) => ReactNode;
    setup?: (explorer: Explorer) => void;
    large?: boolean;
}) {
    const [session, setSession] = useState<Explorer | null>(null);
    useEffect(() => {
        const client = createFixture(false, large);
        const explorer = createExplorer(client, queries.customers);
        const stop = explorer.start();
        const unsubscribe = explorer.store.subscribe((state) => {
            if (!state.catalog.length || state.refreshing) return;
            unsubscribe();
            setup?.(explorer);
            setSession(explorer);
        });
        return () => {
            unsubscribe();
            stop();
            client.dispose();
        };
    }, [large, setup]);
    return (
        <div data-component="Session" className="demo:contents">
            {session ? children(session) : "Connecting…"}
        </div>
    );
}
