import { chromium, expect, test } from "@playwright/test";

test("dispatch across tabs, take over the worker and reopen from OPFS", async ({ page, context }) => {
    const logs: string[] = [];
    page.on("console", (message) => {
        if (message.text().includes("[Switchyard]")) logs.push(message.text());
    });
    await page.goto("/");
    await expect(page.getByText("Leader")).toBeVisible({ timeout: 15000 });
    expect(logs).toContainEqual(expect.stringContaining('"backend":"memfs2opfs"'));
    expect(logs).toContainEqual(expect.stringContaining("Leader ready"));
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

test("disk-backed OPFS keeps few handles open and survives a browser restart", async ({ baseURL }, info) => {
    if (!baseURL) throw new Error("Missing demo URL");
    const profile = info.outputPath("profile");
    const context = await chromium.launchPersistentContext(profile);
    try {
        const page = await context.newPage();
        // Count actual open sync handles in the worker, including retained WAL handles.
        await page.route(/database\.worker[^/]*\.(js|ts)(\?.*)?$/, async (route) => {
            const response = await route.fetch();
            const monitor = `{
                const open=FileSystemFileHandle.prototype.createSyncAccessHandle;
                const active=new Set();
                let peak=0;
                FileSystemFileHandle.prototype.createSyncAccessHandle=async function(...args){
                    const handle=await open.apply(this,args);
                    active.add(handle);
                    if(active.size>peak){
                        peak=active.size;
                        console.info("Peak handles: "+peak);
                    }
                    const close=handle.close.bind(handle);
                    handle.close=()=>{active.delete(handle);close();};
                    return handle;
                };
            }\n`;
            await route.fulfill({ response, body: monitor + (await response.text()) });
        });
        let peak = 0;
        page.on("console", (message) => {
            const match = /^Peak handles: (\d+)$/.exec(message.text());
            if (match) peak = Math.max(peak, Number(match[1]));
        });
        await page.goto(baseURL);
        await page.getByRole("button", { name: "Dispatch train" }).click({ timeout: 15000 });
        await expect(page.getByText("SY-1013")).toBeVisible();
        expect(peak).toBeGreaterThan(0);
        expect(peak).toBeLessThanOrEqual(6);
    } finally {
        await context.close();
    }
    const reopened = await chromium.launchPersistentContext(profile);
    try {
        const page = await reopened.newPage();
        await page.goto(baseURL);
        await expect(page.getByText("SY-1013")).toBeVisible({ timeout: 15000 });
    } finally {
        await reopened.close();
    }
});
