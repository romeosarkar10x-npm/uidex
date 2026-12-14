import { createRoot } from "react-dom/client";
import { DatabaseClient } from "@uidex-kit/client";
import { DatabaseExplorer } from "@uidex-kit/react";
import { connectElectron, type ExplorerBridge } from "@uidex-kit/transport-electron/renderer";
import "@uidex-kit/react/style.css";
import "./style.css";

declare global {
    interface Window {
        uidex: ExplorerBridge;
    }
}

const root = document.getElementById("root");
if (root) {
    const client = new DatabaseClient(connectElectron(window.uidex));
    createRoot(root).render(<DatabaseExplorer fillHeight client={client} />);
}
