import { _electron as electron, expect, test } from "@playwright/test";
import { startPostgres } from "../../../packages/driver-postgres/test/fixture.js";

test("executes over isolated IPC and releases an in-flight query when the window closes", async () => {
    const db = await startPostgres();
    try {
        const { user, password, host, port, database } = db.reader;
        const app = await electron.launch({
            args: ["."],
            env: {
                ...process.env,
                UIDEX_READER_URL: `postgres://${user}:${password}@${host}:${String(port)}/${database}`,
                UIDEX_WRITER_URL: "",
            },
        });
        try {
            const page = await app.firstWindow();
            await expect(page.getByRole("combobox", { name: "Connection" })).toHaveAttribute("value", "0");
            expect(
                await page.evaluate(() => ({
                    node: typeof process,
                    require: typeof require,
                    methods: Object.keys(window.uidex).sort(),
                    invalidRequest: window.uidex.send({ jsonrpc: "2.0", id: 1, method: "query.execute", params: {} }),
                })),
            ).toEqual({
                node: "undefined",
                require: "undefined",
                methods: ["close", "send", "subscribe"],
                invalidRequest: false,
            });
            const editor = page.getByRole("textbox", { name: "SQL to run against the database" });
            await editor.fill("SELECT title FROM demo.books WHERE id=1");
            await editor.press("Control+Enter");
            await expect(page.getByText("A Wizard of Earthsea", { exact: true })).toBeVisible();
            await editor.fill("SELECT pg_sleep(60)");
            await editor.press("Control+Enter");
            await expect
                .poll(
                    async () =>
                        (
                            await db.pool.query(
                                "SELECT 1 FROM pg_stat_activity WHERE usename='uidex_reader' AND wait_event='PgSleep'",
                            )
                        ).rowCount,
                )
                .toBe(1);
            await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
            await expect
                .poll(
                    async () =>
                        (await db.pool.query("SELECT 1 FROM pg_stat_activity WHERE usename='uidex_reader'")).rowCount,
                )
                .toBe(0);
        } finally {
            await app.close();
        }
    } finally {
        await db.close();
    }
});
