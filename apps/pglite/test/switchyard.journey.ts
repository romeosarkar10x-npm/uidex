import { expect, test } from "@playwright/test";

test("share an empty OPFS database and take over the worker", async ({ page, context }) => {
    const logs: string[] = [];
    page.on("console", (message) => {
        if (message.text().includes("[Switchyard]")) logs.push(message.text());
    });
    await page.goto("/");
    await expect(page.getByText("Leader")).toBeVisible({ timeout: 15000 });
    expect(logs).toContainEqual(expect.stringContaining('"backend":"opfs-ahp"'));
    expect(logs).toContainEqual(expect.stringContaining("Leader ready"));
    const popup = context.waitForEvent("page");
    await page.getByRole("link", { name: /Open another tab/ }).click();
    const second = await popup;
    await expect(second.getByText("Follower")).toBeVisible();
    await page.getByRole("button", { name: "Open SQL" }).click();
    const writer = page.getByRole("dialog");
    await writer.getByText("Switchyard · Read-only").click();
    await page.getByText("Switchyard · Read/write").click();
    await writer
        .locator(".cm-content")
        .fill("CREATE TABLE stations (id integer PRIMARY KEY); INSERT INTO stations VALUES (73);");
    await writer.getByRole("button", { name: "Run all", exact: true }).click();
    await expect(writer.getByRole("button", { name: "stations", exact: true })).toBeVisible();

    await second.getByRole("button", { name: "Open SQL" }).click();
    const reader = second.getByRole("dialog");
    const run = reader.getByRole("button", { name: "Run statement", exact: true });
    await reader.locator(".cm-content").fill("SELECT id FROM stations;");
    await run.click();
    await expect(reader.getByRole("gridcell", { name: /\b73$/ })).toBeVisible();
    await page.close();
    await expect(second.getByText("Leader")).toBeVisible({ timeout: 10000 });
    await reader.locator(".cm-content").fill("SELECT id + 1 FROM stations;");
    await run.click();
    await expect(reader.getByRole("gridcell", { name: /\b74$/ })).toBeVisible();
});

test("start without public tables and allow explicit SQL writes", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Open SQL" }).click({ timeout: 12000 });
    const dialog = page.getByRole("dialog");
    const run = dialog.getByRole("button", { name: "Run statement", exact: true });
    await run.click();
    await expect(dialog.getByRole("gridcell", { name: "bigint 0", exact: true })).toBeVisible();
    await dialog.locator(".cm-content").fill("SELECT current_setting('max_files_per_process')::integer;");
    await run.click();
    await expect(dialog.getByRole("gridcell", { name: /\b100$/ })).toBeVisible();
    await dialog.locator(".cm-content").fill("DELETE FROM public.departures;");
    await run.click();
    await expect(dialog.getByText(/Connection is read-only/i).first()).toBeVisible();
    await dialog.getByText("Switchyard · Read-only").click();
    await page.getByText("Switchyard · Read/write").click();
    await dialog
        .locator(".cm-content")
        .fill(
            "CREATE TABLE stations (id integer PRIMARY KEY); INSERT INTO stations VALUES (7); SELECT * FROM stations;",
        );
    await dialog.getByRole("button", { name: "Run all", exact: true }).click();
    await expect(dialog.getByRole("button", { name: "stations", exact: true })).toBeVisible();
    expect(errors).toEqual([]);
});
test("unavailable storage offers retry", async ({ page }) => {
    const failed = page.waitForEvent("console", (message) => message.text().includes("Startup failed"));
    await page.addInitScript(() => Object.defineProperty(navigator, "storage", { value: undefined }));
    await page.goto("/");
    expect((await failed).text()).toContain('"elapsedMs"');
    await expect(page.getByRole("alert")).toContainText("OPFS");
    await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
});

test("narrow dark startup view", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.setViewportSize({ width: 375, height: 720 });
    await page.goto("/");
    await expect(page.getByText("Leader")).toBeVisible({ timeout: 15000 });
    for (const [width, height] of [
        [375, 720],
        [720, 375],
    ] as const) {
        await page.setViewportSize({ width, height });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
});
