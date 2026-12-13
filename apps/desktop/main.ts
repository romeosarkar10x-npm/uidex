import { fileURLToPath } from "node:url";
import { app, BrowserWindow } from "electron";
import { postgresDriver } from "@uidex-kit/driver-postgres";
import { attachElectron } from "@uidex-kit/transport-electron/main";

async function openExplorer() {
    const readUrl = process.env.UIDEX_READER_URL;
    if (!readUrl) throw new Error("Set UIDEX_READER_URL to a PostgreSQL read-only role");
    const writeUrl = process.env.UIDEX_WRITER_URL;
    delete process.env.UIDEX_READER_URL;
    delete process.env.UIDEX_WRITER_URL;
    const profiles = new Map([
        [
            "PostgreSQL",
            {
                readOnly: postgresDriver({ connectionString: readUrl }),
                ...(writeUrl && { readWrite: postgresDriver({ connectionString: writeUrl }) }),
            },
        ],
    ]);
    const documentURL = new URL("./index.html", import.meta.url);
    const window = new BrowserWindow({
        width: 1180,
        height: 800,
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            preload: fileURLToPath(new URL("./preload.cjs", import.meta.url)),
        },
    });
    const contents = window.webContents;
    contents.setWindowOpenHandler(() => ({ action: "deny" }));
    contents.on("will-navigate", (event) => {
        event.preventDefault();
    });
    const dispose = attachElectron(contents, documentURL.href, profiles);
    let released = false;
    function close() {
        void dispose().then(() => {
            released = true;
            app.quit();
        });
    }
    app.once("window-all-closed", close);
    app.on("before-quit", (event) => {
        if (!released) {
            event.preventDefault();
            if (!window.isDestroyed()) window.close();
        }
    });
    await window.loadFile(fileURLToPath(documentURL));
}

void app
    .whenReady()
    .then(openExplorer)
    .catch((cause: unknown) => {
        console.error(cause instanceof Error ? cause.message : "Could not open the desktop explorer");
        app.exit(1);
    });
