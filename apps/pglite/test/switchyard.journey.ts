import { expect, test } from "@playwright/test";

// Bootstrap an empty cluster in the isolated browser context, then exercise
// the regular build with its 500-handle initial pool on the existing cluster.
test.describe("initialized OPFS", () => {
    test.beforeEach(async ({ context }) => {
        const setup = await context.newPage();
        await setup.goto("/fixture/");
        await expect(setup.getByText("Single tab")).toBeVisible({ timeout: 15000 });
        await setup.close();
    });

    test("a second tab waits for an explicit retry after the first closes", async ({ page, context }) => {
        await page.goto("/");
        await expect(page.getByText("Single tab")).toBeVisible({ timeout: 15000 });
        await expect(page.getByRole("link", { name: /Open another tab/ })).toHaveCount(0);
        const second = await context.newPage();
        await second.goto("/");
        await expect(second.getByRole("alert")).toContainText("already open in another tab");
        await page.close();
        await second.getByRole("button", { name: "Retry" }).click();
        await expect(second.getByText("Single tab")).toBeVisible({ timeout: 15000 });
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
    test("narrow dark startup view", async ({ page }) => {
        await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
        await page.setViewportSize({ width: 375, height: 720 });
        await page.goto("/");
        await expect(page.getByText("Single tab")).toBeVisible({ timeout: 15000 });
        for (const [width, height] of [
            [375, 720],
            [720, 375],
        ] as const) {
            await page.setViewportSize({ width, height });
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        }
    });
});

test("unavailable storage offers retry", async ({ page }) => {
    const failed = page.waitForEvent("console", (message) => message.text().includes("Startup failed"));
    await page.addInitScript(() => Object.defineProperty(navigator, "storage", { value: undefined }));
    await page.goto("/");
    expect((await failed).text()).toContain('"elapsedMs"');
    await expect(page.getByRole("alert")).toContainText("OPFS");
    await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
});
