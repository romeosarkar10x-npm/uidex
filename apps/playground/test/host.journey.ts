import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { expect, test, type Page } from "@playwright/test";
import { startPostgres } from "../../../packages/driver-postgres/test/fixture.js";

let db: Awaited<ReturnType<typeof startPostgres>>;
let host: ChildProcess | undefined;
let cleanup: (() => Promise<void>) | undefined;
let endpoint: string;
test.beforeAll(async () => {
    db = await startPostgres();
    cleanup = () => db.close();
    function url(config: typeof db.reader) {
        return `postgres://${config.user}:${config.password}@${config.host}:${String(config.port)}/${config.database}`;
    }
    const child = spawn(process.execPath, ["host.ts"], {
        stdio: ["ignore", "pipe", "inherit"],
        env: {
            ...process.env,
            UIDEX_HOST: "127.0.0.1",
            UIDEX_PORT: "0",
            UIDEX_ORIGINS: "http://127.0.0.1:5184",
            UIDEX_READER_URL: url(db.reader),
            UIDEX_WRITER_URL: url(db.writer),
            UIDEX_READER_TOKEN: "reader",
            UIDEX_WRITER_TOKEN: "writer",
        },
    });
    host = child;
    const lines = createInterface({ input: child.stdout });
    for await (const line of lines) {
        if (line.startsWith("Listening at ")) {
            endpoint = line.slice("Listening at ".length);
            break;
        }
    }
    if (!endpoint) throw new Error("Host did not start");
});
test.afterAll(async () => {
    try {
        if (host && host.exitCode === null && host.signalCode === null) {
            const exited = once(host, "exit");
            host.kill();
            await exited;
        }
    } finally {
        await cleanup?.();
    }
});
async function connect(page: Page, token: string) {
    await page.goto("/");
    await page.getByLabel("WebSocket endpoint").fill(endpoint);
    await page.getByLabel("Access token").fill(token);
    await page.getByRole("button", { name: "Connect", exact: true }).click();
    await expect(page.getByRole("combobox", { name: "Connection" })).toHaveAttribute("value", "0");
}
async function run(page: Page, sql: string) {
    const editor = page.getByRole("textbox", { name: "SQL to run against the database" });
    await editor.fill(sql);
    await editor.press("Control+Enter");
    await expect(editor).toBeFocused();
}
test("browse and query a table, reject a reader write and commit an authorized update", async ({ page }) => {
    await connect(page, "reader");
    await page.getByRole("combobox", { name: "Connection" }).click();
    await expect(page.getByRole("option")).toHaveCount(1);
    await page.keyboard.press("Escape");
    const table = page.getByRole("button", { name: "books", exact: true });
    await page.getByRole("button", { name: "Toggle columns for books" }).click();
    await expect(page.getByRole("list", { name: "Columns of books" })).toContainText("title");
    await table.press("Shift+F10");
    await page.getByRole("menuitem", { name: "Open SQL in new tab" }).click();
    await page.getByRole("button", { name: "Run statement" }).click();
    await expect(page.getByText("A Wizard of Earthsea", { exact: true })).toBeVisible();
    await run(page, "UPDATE demo.books SET title='forbidden' WHERE id=1");
    await expect(page.getByRole("alert")).toContainText("read-only");
    const title = () =>
        db.pool.query<{ title: string }>("SELECT title FROM demo.books WHERE id=1").then(({ rows }) => rows);
    expect(await title()).toEqual([{ title: "A Wizard of Earthsea" }]);
    await connect(page, "writer");
    await page.getByRole("combobox", { name: "Connection" }).click();
    await page.getByRole("option", { name: "PostgreSQL · Read/write" }).click();
    await expect(page.getByRole("combobox", { name: "Connection" })).toHaveAttribute("value", "1");
    await run(page, "CREATE TABLE demo.forbidden(id integer)");
    await expect(page.getByRole("alert")).toContainText("Only queries and data changes are supported");
    expect((await db.pool.query("SELECT to_regclass('demo.forbidden') AS relation")).rows).toEqual([
        { relation: null },
    ]);
    await run(page, "UPDATE demo.books SET title='Earthsea' WHERE id=1 RETURNING title");
    await expect(page.getByText("Earthsea", { exact: true })).toBeVisible();
    expect(await title()).toEqual([{ title: "Earthsea" }]);
});
test("autocomplete uses the live PostgreSQL catalog for column types and built-in tables", async ({ page }) => {
    await connect(page, "reader");
    const editor = page.getByRole("textbox", { name: "SQL to run against the database" });
    await editor.fill("SELECT demo.books.ti");
    await editor.press("Control+End");
    await editor.press("Control+Space");
    const column = page.getByRole("option").filter({ hasText: "title" });
    await expect(column).toContainText("text");
    await editor.press("Tab");
    await expect(editor).toHaveText("SELECT demo.books.title");
    await editor.fill("SELECT * FROM pg_clas");
    await editor.press("Control+End");
    await editor.press("Control+Space");
    const builtin = page.getByRole("option").filter({ hasText: /^pg_classpg_catalog table$/ });
    await expect(builtin).toBeVisible();
});
test("reopening a database restores the formatted draft and maps errors into it", async ({ page }) => {
    await connect(page, "reader");
    const editor = page.getByRole("textbox", { name: "SQL to run against the database" });
    await editor.fill("select '😀'; select missing_column;");
    await page.getByRole("button", { name: "Format all", exact: true }).click();
    const lines = ["SELECT '😀';", "", "SELECT missing_column;"];
    await expect(editor.locator(".cm-line")).toHaveText(lines);
    // Reconnect immediately so the pending edit has to survive pagehide.
    await connect(page, "reader");
    await expect(editor.locator(".cm-line")).toHaveText(lines);
    await editor.press("Control+End");
    await editor.press("Control+Enter");
    await expect(page.getByRole("alert")).toContainText("At character 21 of the SQL.");
});
for (const write of [false, true]) {
    test(
        write ? "lost write acknowledgement requires inspection" : "disconnect during read fetch is reported",
        async ({ page }) => {
            await page.routeWebSocket("**/rpc", (route) => {
                const upstream = route.connectToServer();
                let fetchId: unknown;
                route.onMessage(async (message) => {
                    const parsed: unknown = JSON.parse(message.toString());
                    if (
                        parsed &&
                        typeof parsed === "object" &&
                        "method" in parsed &&
                        parsed.method === "query.fetch" &&
                        "id" in parsed
                    )
                        fetchId = parsed.id;
                    upstream.send(message);
                    if (!write && fetchId) {
                        // Wait until PostgreSQL is actually executing the read before cutting the socket.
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
                        await Promise.all([upstream.close(), route.close()]);
                    }
                });
                upstream.onMessage(async (message) => {
                    const parsed: unknown = JSON.parse(message.toString());
                    if (
                        write &&
                        fetchId &&
                        parsed &&
                        typeof parsed === "object" &&
                        "id" in parsed &&
                        parsed.id === fetchId
                    ) {
                        await Promise.all([upstream.close(), route.close()]);
                    } else route.send(message);
                });
            });
            await connect(page, write ? "writer" : "reader");
            if (write) {
                await page.getByRole("combobox", { name: "Connection" }).click();
                await page.getByRole("option", { name: "PostgreSQL · Read/write" }).click();
                await expect(page.getByRole("combobox", { name: "Connection" })).toHaveAttribute("value", "1");
            }
            await run(
                page,
                write
                    ? "INSERT INTO demo.books VALUES (3,'Unacknowledged')"
                    : "SELECT pg_sleep(30) FROM demo.books LIMIT 1",
            );
            await expect(page.getByRole("alert")).toContainText(
                write ? "Inspect the database before retrying" : "Disconnected from the database",
            );
            if (!write)
                await expect
                    .poll(
                        async () =>
                            (await db.pool.query("SELECT 1 FROM pg_stat_activity WHERE usename='uidex_reader'"))
                                .rowCount,
                    )
                    .toBe(0);
            if (write)
                expect((await db.pool.query("SELECT title FROM demo.books WHERE id=3")).rows).toEqual([
                    { title: "Unacknowledged" },
                ]);
        },
    );
}

test("a narrow browser can correct its token and connect", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 740 });
    await page.goto("/");
    const token = page.getByLabel("Access token");
    await page.getByLabel("WebSocket endpoint").fill(endpoint);
    await token.fill("invalid");
    await token.press("Enter");
    await expect(page.getByRole("alert")).toHaveText("Access token rejected.");
    await expect(token).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.setViewportSize({ width: 740, height: 375 });
    await token.fill("reader");
    await token.press("Enter");
    await expect(page.getByRole("combobox", { name: "Connection" })).toHaveAttribute("value", "0");
});
