import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { preview } from "vite";
import { expect, test, type Page } from "@playwright/test";
import { startPostgres } from "../../../packages/driver-postgres/test/fixture.js";

let postgres: Awaited<ReturnType<typeof startPostgres>>;
let closePostgres: (() => Promise<void>) | undefined;
let dataDir: string;
let host: ChildProcess | undefined;

async function startHost(env: NodeJS.ProcessEnv = {}) {
    const child = spawn(process.execPath, ["host.ts"], {
        cwd: new URL("../", import.meta.url),
        env: { ...process.env, UIDEX_PORT: "0", UIDEX_DATA_DIR: dataDir, ...env },
        stdio: ["ignore", "pipe", "inherit"],
    });
    host = child;
    const lines = createInterface({ input: child.stdout });
    for await (const line of lines) {
        if (line.startsWith("Listening at ")) return line.slice("Listening at ".length);
    }
    throw new Error("The web host exited before reporting its listening address.");
}

async function stopHost() {
    if (!host || host.exitCode !== null || host.signalCode !== null) return;
    const exited = once(host, "exit");
    host.kill("SIGTERM");
    await exited;
}

test.beforeAll(async () => {
    dataDir = await mkdtemp(join(tmpdir(), "uidex-web-journey-"));
    postgres = await startPostgres();
    closePostgres = () => postgres.close();
});

test.afterEach(stopHost);

test.afterAll(async () => {
    try {
        await stopHost();
    } finally {
        await Promise.all([closePostgres?.(), dataDir && rm(dataDir, { recursive: true, force: true })]);
    }
});

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function expectSquareCorners(page: Page) {
    const rounded = await page.locator('[data-component="App"]').evaluate((root) =>
        [root, ...root.querySelectorAll("*")]
            .filter((el) => {
                const css = getComputedStyle(el);
                return [
                    css.borderTopLeftRadius,
                    css.borderTopRightRadius,
                    css.borderBottomLeftRadius,
                    css.borderBottomRightRadius,
                ].some((radius) => radius !== "0px");
            })
            .map((el) => el.outerHTML.slice(0, 120)),
    );
    expect(rounded).toEqual([]);
}

async function saveProfile(page: Page, name: string, config: typeof postgres.reader, remember: boolean) {
    await button(page, "New connection").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toHaveAttribute("data-component", "Dialog");
    await expect(dialog.locator('form[data-component="ProfileDialog"]')).toBeVisible();
    await expectSquareCorners(page);
    await dialog.getByLabel("Name", { exact: true }).fill(name);
    await dialog.getByLabel("Host", { exact: true }).fill(config.host);
    await dialog.getByLabel("Port", { exact: true }).fill(String(config.port));
    await dialog.getByLabel("Database", { exact: true }).fill(config.database);
    await dialog.getByLabel("Username", { exact: true }).fill(config.user);
    await dialog.getByLabel("Password", { exact: true }).fill(config.password);
    await dialog.getByLabel("Remember password on the backend").setChecked(remember);
    await button(page, "Test connection").click();
    await expect(dialog.getByText("Connection successful.", { exact: true })).toBeVisible();
    await button(page, "Save connection").click();
    await expect(dialog).toBeHidden();
}

async function queryIdentity(page: Page, role: string, marker: string) {
    const connection = page.getByRole("banner").getByRole("combobox", { name: "Connection" });
    await expect(connection).toBeVisible();
    await expect(page.locator('[data-component="ConnectionBar"]')).toHaveCount(1);
    const editor = page.getByRole("textbox", { name: "SQL to run against the database" });
    await editor.fill(`SELECT current_database(), current_user, '${marker}' AS marker`);
    await editor.press("Control+Enter");
    for (const value of [marker, "postgres", role]) {
        await expect(page.getByRole("gridcell", { name: value, exact: true })).toBeVisible();
    }
}

test("saved connections support refresh, shared links, browser history and failed switches", async ({
    page,
    browser,
}) => {
    await page.goto(await startHost());
    await expect(page.getByRole("button", { name: "New connection" })).toHaveCSS("background-color", "rgb(23, 97, 81)");
    await expectSquareCorners(page);
    await saveProfile(page, "Library writer", postgres.writer, true);
    await saveProfile(page, "Library reader", postgres.reader, false);

    await page.goto("about:blank");
    await stopHost();
    const home = await startHost();
    await page.goto(home);
    await page.getByRole("button", { name: /Library writer/ }).click();
    await button(page, "Connect").click();
    await queryIdentity(page, postgres.writer.user, "before switch");
    await button(page, "Settings").click();
    await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
    await page.getByLabel("Theme").click();
    await page.getByRole("option", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    await button(page, "Back").click();
    await expect(page.getByRole("gridcell", { name: "before switch", exact: true })).toBeVisible();
    await button(page, "Settings").click();
    await page.getByLabel("Theme").click();
    await page.getByRole("option", { name: "System" }).click();
    await page.keyboard.press("Escape");
    await expect(button(page, "Settings")).toBeFocused();
    const writerUrl = page.url();
    expect(new URL(writerUrl).search).toMatch(/^\?connection=[\w-]+$/);

    await page.reload();
    const sql = page.getByRole("textbox", { name: "SQL to run against the database" });
    await expect(sql).toBeFocused();
    await expect(sql).toContainText("before switch");
    await expect(page.getByRole("gridcell")).toHaveCount(0);
    await sql.fill("SELECT * FROM demo.books WHERE ");
    await sql.press("Control+End");
    await sql.pressSequentially("tit");
    await page.getByRole("option", { name: /title.*text/ }).click();
    await expect(sql).toHaveText("SELECT * FROM demo.books WHERE title");
    await sql.fill("SELECT '😀' + ;\nSELECT ';';\nSELECT (1;\nSELEC 4;");
    await expect(sql.locator(".cm-lintRange-error")).toHaveCount(3);
    await sql.press("Shift+F10");
    await page.getByRole("menuitem", { name: "Show SQL problems" }).click();
    const problems = page.locator(".cm-panel-lint");
    for (const index of [1, 3, 4]) await expect(problems.getByText("Statement " + String(index))).toBeVisible();
    await expect(problems.getByText("Statement 2")).toHaveCount(0);
    await problems.getByRole("button").click();
    await expect(page.getByRole("gridcell")).toHaveCount(0);
    await queryIdentity(page, postgres.writer.user, "after refresh");
    await expect(sql.locator(".cm-lintRange-error")).toHaveCount(0);
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Connections" })).toBeVisible();
    await page.goForward();
    await expect(sql).toBeFocused();
    await expect(page.getByRole("gridcell", { name: "after refresh", exact: true })).toBeVisible();

    const shared = await browser.newPage();
    await shared.goto(writerUrl);
    await expect(shared.getByRole("textbox", { name: "SQL to run against the database" })).toBeFocused();
    await queryIdentity(shared, postgres.writer.user, "from a shared link");
    await shared.goto(home + "/?connection=deleted");
    await expect(shared.getByRole("alert")).toHaveText("This saved connection could not be found.");
    await button(shared, "Connections").click();
    await expect(shared.getByRole("heading", { name: "Connections" })).toBeVisible();
    await shared.close();
    await expectSquareCorners(page);

    await button(page, "Connections").click();
    await page.getByRole("button", { name: /Library reader/ }).click();
    await button(page, "Connect").click();
    const prompt = page.getByRole("dialog");
    const password = prompt.getByLabel("Password", { exact: true });
    await expect(password).toHaveValue("");
    await password.fill("incorrect");
    await prompt.getByRole("button", { name: "Connect", exact: true }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await button(page, "Cancel").click();
    await button(page, "Back to workspace").click();
    await queryIdentity(page, postgres.writer.user, "after failed switch");

    await button(page, "Connections").click();
    await page.getByRole("button", { name: /Library reader/ }).click();
    await button(page, "Connect").click();
    await password.fill(postgres.reader.password);
    await prompt.getByRole("button", { name: "Connect", exact: true }).click();
    await queryIdentity(page, postgres.reader.user, "after successful switch");
    const readerUrl = page.url();
    expect(readerUrl).not.toBe(writerUrl);
    await page.reload();
    await expect(prompt).toHaveAccessibleName("Connect to Library reader");
    await expect(password).toHaveValue("");
    await password.fill(postgres.reader.password);
    await prompt.getByRole("button", { name: "Connect", exact: true }).click();
    await expect(page).toHaveURL(readerUrl);
    await expect(sql).toBeFocused();
    await expect(sql).toContainText("after successful switch");
    const editor = page.getByRole("textbox", { name: "SQL to run against the database" });
    await editor.fill("SELECT generate_series(1, 100) AS n");
    await editor.press("Control+Enter");
    await expect(page.getByText("100 rows returned")).toBeVisible();
    const viewport = page.getByRole("region", { name: "Scrollable result rows" });
    await expect
        .poll(() => viewport.evaluate((el) => Math.abs(window.innerHeight - el.getBoundingClientRect().bottom)))
        .toBeLessThan(8);
    const cell = page.getByRole("gridcell").first();
    await expect(cell).toHaveCSS("height", "24px");
    await expect(button(page, "Run statement")).toBeVisible();
    await expect(button(page, "Stop")).toHaveCount(0);

    await editor.fill("SELECT generate_series(1, 101) AS n");
    await editor.press("Control+Enter");
    const timer = page.locator('[data-component="QueryTimer"]');
    await expect(timer).toHaveText(/^DB \d.+ · Total \d.+ · More results available$/);
    const duration = (await timer.innerText()).replace(" · More results available", "");
    await expect(button(page, "Stop")).toHaveCount(0);
    await expect(button(page, "Close remaining results")).toHaveCount(0);
    await expect(button(page, "Run statement")).toBeEnabled();
    const controls = page.locator('[data-component="SqlEditor"]').getByRole("group", { name: "Result controls" });
    await expect(controls.getByRole("button", { name: "Previous page" })).toBeDisabled();
    await expect(controls.getByRole("button", { name: "Next page" })).toBeEnabled();
    await expect(controls.getByRole("button", { name: "Export result" })).toBeVisible();
    await expect
        .poll(() => viewport.evaluate((el) => Math.abs(window.innerHeight - el.getBoundingClientRect().bottom)))
        .toBeLessThan(8);
    const originalSize = page.viewportSize();
    for (const width of [1024, 375]) {
        await page.setViewportSize({ width, height: 760 });
        await expect
            .poll(() =>
                controls.evaluate((el) => {
                    const pager = el.querySelector("nav")?.getBoundingClientRect();
                    const trigger = el.querySelector('[aria-haspopup="menu"]')?.getBoundingClientRect();
                    return (
                        pager &&
                        trigger &&
                        pager.top === trigger.top &&
                        pager.right < trigger.left &&
                        trigger.right <= window.innerWidth
                    );
                }),
            )
            .toBe(true);
    }
    if (originalSize) await page.setViewportSize(originalSize);
    const resize = page.getByRole("separator", { name: "Resize n", exact: true });
    await resize.press("ArrowLeft");
    const resizedWidth = await resize.getAttribute("aria-valuenow");
    await button(page, "Next page").click();
    await expect(page.getByRole("gridcell", { name: "101", exact: true })).toBeVisible();
    await expect(timer).toHaveText(duration);
    await expect(controls.getByRole("button", { name: "Next page" })).toBeDisabled();
    await controls.getByRole("button", { name: "Previous page" }).click();
    await expect(controls).toContainText("Page 1");
    await expect(resize).toHaveAttribute("aria-valuenow", resizedWidth ?? "");

    await editor.fill("SELECT generate_series(1, 650) AS n");
    await button(page, "Run statement").click();
    for (let i = 1; i < 5; i++) await button(page, "Next page").click();
    await expect(page.getByText("Page 5", { exact: true })).toBeVisible();
    await button(page, "Export result").click();
    const file = page.waitForEvent("download");
    await page.getByRole("menuitem", { name: "CSV", exact: true }).click();
    const download = await file;
    const path = await download.path();
    if (!path) throw new Error("CSV download failed");
    expect(download.suggestedFilename()).toBe("result.csv");
    expect((await readFile(path, "utf8")).trimEnd().split("\r\n")).toEqual([
        "n",
        ...Array.from({ length: 650 }, (_, i) => String(i + 1)),
    ]);
    await expect(page.getByText("Page 5", { exact: true })).toBeVisible();
    await button(page, "Next page").click();
    await expect(page.getByRole("gridcell", { name: "501", exact: true })).toBeVisible();

    await editor.fill("SELECT generate_series(1, 201) AS n");
    await editor.press("Control+Enter");
    await expect(button(page, "Next page")).toBeEnabled();
    await editor.fill("SELECT 'replacement result' AS label");
    await button(page, "Run statement").click();
    await expect(page.getByRole("gridcell", { name: "replacement result", exact: true })).toBeVisible();
    await expect(button(page, "Next page")).toHaveCount(0);
});

test("a Pages project site runs SQL through a separately configured backend", async ({ page, request }) => {
    const site = await preview({
        configFile: false,
        base: "/uidex_kit/",
        build: { outDir: "../docs/dist" },
        preview: { host: "127.0.0.1", port: 0 },
    });
    try {
        const address = site.httpServer.address();
        if (!address || typeof address === "string") throw new Error("Missing frontend port");
        const frontend = "http://127.0.0.1:" + String(address.port);
        const backend = await startHost({ UIDEX_API_ONLY: "1", UIDEX_ALLOWED_ORIGINS: frontend });
        expect((await request.get(backend)).status()).toBe(404);
        await page.goto(frontend + "/uidex_kit/workspace/");
        const demos = page.getByRole("navigation", { name: "Demos" });
        await expect(demos.getByRole("link", { name: "Docs" })).toHaveAttribute("href", "../");
        await expect(demos.getByRole("link", { name: "Storybook" })).toHaveAttribute("href", "../storybook/");
        await expect(demos.getByRole("link", { name: "Record shop" })).toHaveAttribute("href", "../record-shop/");
        await expect(demos.getByRole("link", { name: "PGlite" })).toHaveAttribute("href", "../pglite/");
        await page.getByLabel("Backend URL").fill(backend);
        await button(page, "Use backend").click();
        await saveProfile(page, "Pages reader", postgres.reader, true);
        await button(page, "Connect").click();
        await queryIdentity(page, postgres.reader.user, "from Pages");
        await page.reload();
        await queryIdentity(page, postgres.reader.user, "after Pages refresh");
        await button(page, "Connections").click();
        await button(page, "Backend settings").click();
        await expect(page.getByLabel("Backend URL")).toHaveValue(backend);
        await page.getByLabel("Backend URL").fill(frontend);
        await button(page, "Use backend").click();
        await expect(page.getByRole("alert")).toBeVisible();
        await button(page, "Backend settings").click();
        await page.getByLabel("Backend URL").fill(backend);
        await button(page, "Use backend").click();
        await expect(page.getByRole("navigation", { name: "Saved connections" })).toContainText("Pages reader");
    } finally {
        await page.close();
        await site.close();
    }
});
