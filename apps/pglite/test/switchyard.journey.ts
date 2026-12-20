import { expect, test } from "@playwright/test";

test("share SQL writes across tabs and take over the worker", async ({ page, context }) => {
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

test("dispatch across tabs, take over the worker and reopen from OPFS", async ({ page, context }) => {
    const logs: string[] = [];
    page.on("console", (message) => {
        if (message.text().includes("[Switchyard]")) logs.push(message.text());
    });
    await page.goto("/");
    await expect(page.getByText("Leader")).toBeVisible({ timeout: 15000 });
    expect(logs).toContainEqual(expect.stringContaining('"backend":"opfs-ahp"'));
    expect(logs).toContainEqual(expect.stringContaining("Leader ready"));
    await expect(page.getByRole("img", { name: "SY-1012 to North Pier" })).toBeVisible();
    const popup = context.waitForEvent("page");
    await page.getByRole("link", { name: /Open another tab/ }).click();
    const second = await popup;
    await expect(second.getByText("Follower")).toBeVisible();
    await second.getByRole("button", { name: /East Market/ }).click();
    await second.getByRole("button", { name: "Dispatch train" }).click();
    await expect(page.getByRole("img", { name: /SY-\d+ to East Market/ })).toBeVisible();
    await page.close();
    await expect(second.getByText("Leader")).toBeVisible({ timeout: 10000 });
    await second.getByRole("button", { name: "Dispatch train" }).click();
    const dispatches = second.getByRole("row").filter({ hasText: /East Market.*Tab / });
    await expect(dispatches).toHaveCount(2);
    const train = await dispatches.first().getByText(/^SY-/).innerText();
    await second.close();
    const reopened = await context.newPage();
    await reopened.goto("/");
    await expect(reopened.getByRole("img", { name: "SY-1014 to East Market" })).toBeVisible({ timeout: 15000 });
    await expect(reopened.getByText(train)).toBeVisible({ timeout: 10000 });
});

test("SQL writes refresh the board", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Open SQL" }).click({ timeout: 12000 });
    const dialog = page.getByRole("dialog");
    const run = dialog.getByRole("button", { name: "Run statement", exact: true });
    await run.click();
    await expect(dialog.getByText("Control").first()).toBeVisible();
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
    await dialog
        .locator(".cm-content")
        .fill("INSERT INTO public.departures (destination) VALUES ('Airport') RETURNING *;");
    await run.click();
    await expect(dialog.getByRole("gridcell", { name: "Airport" })).toBeVisible();
    await dialog.getByRole("button", { name: "Close", exact: true }).first().click();
    await expect(page.getByText("Airport")).toBeVisible();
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

test("narrow dark board with reduced motion", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.setViewportSize({ width: 375, height: 720 });
    await page.goto("/");
    await expect(page.getByText("SY-1012")).toBeVisible({ timeout: 15000 });
    for (const [width, height] of [
        [375, 720],
        [720, 375],
    ] as const) {
        await page.setViewportSize({ width, height });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        await expect(page.locator("animateMotion").locator("..")).toBeHidden();
    }
});
