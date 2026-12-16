import { homedir } from "node:os";
import { join } from "node:path";
import { startHost } from "./server/http.ts";

const host = await startHost({
    dir:
        process.env.UIDEX_DATA_DIR ??
        join(process.env.XDG_DATA_HOME ?? join(homedir(), ".local", "share"), "uidex-kit"),
    ...(process.env.UIDEX_API_ONLY === "1" ? {} : { dist: join(import.meta.dirname, "dist") }),
    allowedOrigins: (process.env.UIDEX_ALLOWED_ORIGINS ?? "")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean),
    port: Number(process.env.UIDEX_PORT ?? 8788),
});
console.log(`Listening at ${host.origin}`);
let closing = false;
function close() {
    if (closing) return;
    closing = true;
    void host.close().catch(() => {
        process.exitCode = 1;
    });
}
process.once("SIGINT", close);
process.once("SIGTERM", close);
