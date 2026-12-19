import type { Meta } from "@storybook/react-vite";
import { DatabaseExplorerView } from "../src/index.js";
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
