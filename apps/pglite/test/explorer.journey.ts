import { expect, test } from "@playwright/test";

test("share SQL writes across tabs and take over the worker", async ({ page, context }) => {
    const logs: string[] = [];
    page.on("console", (message) => {
        if (message.text().includes("[PGlite]")) logs.push(message.text());
    });
    await page.goto("/");
    await expect(page.getByText("Leader")).toBeVisible({ timeout: 15000 });
    expect(logs).toContainEqual(expect.stringContaining('"backend":"opfs-ahp"'));
    expect(logs).toContainEqual(expect.stringContaining("Leader ready"));
    const popup = context.waitForEvent("page");
    await page.getByRole("link", { name: /Open another tab/ }).click();
    const second = await popup;
    await expect(second.getByText("Follower")).toBeVisible();
    await page.getByText("PGlite · Read-only").click();
    await page.getByText("PGlite · Read/write").click();
    await page
        .locator(".cm-content")
        .fill("CREATE TABLE notes (id integer PRIMARY KEY); INSERT INTO notes VALUES (73);");
    await page.getByRole("button", { name: "Run all", exact: true }).click();
    await expect(page.getByRole("button", { name: "notes", exact: true })).toBeVisible();

    const run = second.getByRole("button", { name: "Run statement", exact: true });
    await second.locator(".cm-content").fill("SELECT id FROM notes;");
    await run.click();
    await expect(second.getByRole("gridcell", { name: /\b73$/ })).toBeVisible();
    await page.close();
    await expect(second.getByText("Leader")).toBeVisible({ timeout: 10000 });
    await second.locator(".cm-content").fill("SELECT id + 1 FROM notes;");
    await run.click();
    await expect(second.getByRole("gridcell", { name: /\b74$/ })).toBeVisible();
});

test("explore the sample join and enforce read-only mode", async ({ page }) => {
    await page.goto("/");
    const run = page.getByRole("button", { name: "Run statement", exact: true });
    await expect(run).toHaveCSS("border-top-left-radius", "6px", { timeout: 15000 });
    await run.click();
    await expect(page.getByRole("gridcell", { name: "Pride and Prejudice" })).toBeVisible();
    await expect(page.getByRole("gridcell", { name: "Jane Austen" }).first()).toBeVisible();
    await page.locator(".cm-content").fill("SELECT current_setting('max_files_per_process')::integer;");
    await run.click();
    await expect(page.getByRole("gridcell", { name: /\b100$/ })).toBeVisible();
    await page.locator(".cm-content").fill("DELETE FROM sample.books;");
    await run.click();
    await expect(page.getByText(/Connection is read-only/i).first()).toBeVisible();
});

test("reopening preserves edits to sample rows", async ({ page }) => {
    await page.goto("/");
    await page.getByText("PGlite · Read-only").click({ timeout: 15000 });
    await page.getByText("PGlite · Read/write").click();
    await page.locator(".cm-content").fill("DELETE FROM sample.books WHERE id = 1 RETURNING title;");
    await page.getByRole("button", { name: "Run statement", exact: true }).click();
    await expect(page.getByRole("gridcell", { name: "Pride and Prejudice" })).toBeVisible();
    await page.reload();
    await expect(page.getByText("Leader")).toBeVisible({ timeout: 15000 });
    await page.locator(".cm-content").fill("SELECT count(*) FROM sample.books;");
    await page.getByRole("button", { name: "Run statement", exact: true }).click();
    await expect(page.getByRole("gridcell", { name: "bigint 7" })).toBeVisible();
});

test("unavailable storage offers retry", async ({ page }) => {
    const failed = page.waitForEvent("console", (message) => message.text().includes("Startup failed"));
    await page.addInitScript(() => Object.defineProperty(navigator, "storage", { value: undefined }));
    await page.goto("/");
    expect((await failed).text()).toContain('"elapsedMs"');
    await expect(page.getByRole("alert")).toContainText("OPFS");
    await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
});

test("narrow dark explorer", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.setViewportSize({ width: 375, height: 720 });
    await page.goto("/");
    // The loading screen has the same title, but only the mounted explorer has a header.
    const header = page.locator("header");
    await expect(header.getByRole("heading", { name: "PGlite SQL Explorer" })).toBeVisible({ timeout: 15000 });
    for (const [width, height] of [
        [375, 720],
        [720, 375],
    ] as const) {
        await page.setViewportSize({ width, height });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        await expect(page.locator('[data-component="DatabaseExplorerView"]')).toBeVisible();
    }
});

test("Full SQL keeps transactions and prepared statements across runs in the worker", async ({ page }) => {
    await page.goto("/");
    const connection = page.getByRole("combobox", { name: "Connection" });
    await expect(connection).toHaveText("PGlite · Read-only", { timeout: 15000 });
    await connection.click();
    await page.getByRole("option", { name: "PGlite · Full SQL" }).click();
    await expect(connection).toHaveText("PGlite · Full SQL");
    const editor = page.locator(".cm-content");
    const all = page.getByRole("button", { name: "Run all", exact: true });
    await expect(all).toHaveAttribute("data-uidex-tip", /Earlier changes may persist/);
    await editor.fill(
        "CREATE TABLE notes(id integer); CREATE INDEX ON notes(id); VACUUM notes; PREPARE note_count AS SELECT count(*)::int FROM notes; BEGIN; INSERT INTO notes VALUES(42); EXECUTE note_count;",
    );
    await all.click();
    await expect(page.getByRole("gridcell", { name: /\b1$/ })).toBeVisible();
    await editor.fill("ROLLBACK; EXECUTE note_count;");
    await all.click();
    await expect(page.getByRole("gridcell", { name: /\b0$/ })).toBeVisible();
    await editor.fill("EXPLAIN ANALYZE SELECT * FROM notes;");
    await page.getByRole("button", { name: "Run statement", exact: true }).click();
    await expect(page.getByRole("gridcell", { name: /Execution Time/ })).toBeVisible();
    await connection.click();
    await page.getByRole("option", { name: "PGlite · Read/write" }).click();
    await expect(all).toHaveAttribute("data-uidex-tip", /one transaction/);
    await all.click();
    await expect(page.getByRole("alert").first()).toContainText("Only queries and data changes are supported");
});
