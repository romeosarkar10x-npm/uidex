import type { Meta } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import type { DatabaseClient } from "@uidex-kit/client";
import { createFixture, queries } from "./fixture.js";
import { DatabaseExplorer, DatabaseExplorerView } from "../src/index.js";
import { Session } from "./Session.js";
import { Example } from "./Example.js";

export default { title: "Workspaces/Host integration" } satisfies Meta;
export const ManagedSession = {
    name: "DatabaseExplorerView",
    render: () => (
        <Example
            name="DatabaseExplorerView"
            kind="Public"
            description="The host manages the client session and hides the connection bar."
        >
            <div className="demo:h-[max(460px,68dvh)]">
                <Session>
                    {(explorer) => <DatabaseExplorerView explorer={explorer} showConnectionBar={false} fillHeight />}
                </Session>
            </div>
        </Example>
    ),
};

function CourseExplorer({ showBar }: { showBar: boolean }) {
    const [client, setClient] = useState<DatabaseClient | null>(null);
    useEffect(() => {
        const session = createFixture(false, false, 0, ["readOnly", "fullSql"]);
        setClient(session);
        return () => {
            session.dispose();
        };
    }, []);
    return (
        <div data-component="CourseExplorer" className="demo:h-[max(460px,68dvh)]">
            {client && (
                <DatabaseExplorer.Root client={client} initialSql={queries.customers} mode="fullSql" fillHeight>
                    {showBar && <DatabaseExplorer.ConnectionBar />}
                    <DatabaseExplorer.Sidebar />
                    <DatabaseExplorer.Workspace />
                </DatabaseExplorer.Root>
            )}
        </div>
    );
}

export const Course = {
    name: "Full SQL course",
    args: { showBar: false },
    render: ({ showBar }: { showBar: boolean }) => (
        <Example
            name="DatabaseExplorer.Root"
            kind="Public"
            description="This lesson opens in Full SQL. Use the showBar control to add the connection bar without resetting the workspace."
        >
            <CourseExplorer showBar={showBar} />
        </Example>
    ),
};
