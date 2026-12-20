import { test, expect } from "@playwright/test";

test("guide links survive refresh and mobile navigation", async ({ page }) => {
    await page.goto("./");
    await expect(page.getByRole("heading", { name: "Quickstart." })).toBeVisible();
    await page.getByRole("link", { name: "Embed in React" }).click();
    await expect(page).toHaveURL(/#\/react$/);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Embed in React." })).toBeVisible();
    await page.setViewportSize({ width: 360, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    await page.getByRole("button", { name: "Toggle navigation" }).click();
    await page.getByRole("link", { name: "Quickstart" }).click();
    await expect(page.getByRole("navigation")).toBeHidden();
    await expect(page.getByRole("heading", { name: "Quickstart." })).toBeVisible();
});

test("old workspace bookmarks keep the connection", async ({ page }) => {
    await page.goto("./?connection=abc");
    await expect(page).toHaveURL(/\/uidex\/workspace\/\?connection=abc$/);
    await expect(page.getByLabel("Backend URL")).toBeVisible();
});

for (const name of ["PGlite explorer", "PostgreSQL workspace", "Record shop", "Storybook"]) {
    test(name + " links back to the field guide", async ({ page }) => {
        await page.goto("./");
        await page.getByRole("navigation").getByRole("link", { name, exact: true }).click();
        await page.getByRole("link", { name: /Docs/ }).first().click({ timeout: 15000 });
        await expect(page.getByRole("heading", { name: "Quickstart." })).toBeVisible();
    });
}

test("the workspace reads the backend saved at the old project root", async ({ page }) => {
    await page.goto("./");
    await page.evaluate(() => {
        localStorage.setItem("uidex:web:backend:/uidex/", "https://backend.example");
    });
    await page.route("https://backend.example/api/profiles", async (route) => {
        await route.fulfill({ json: [] });
    });
    const profiles = page.waitForResponse("https://backend.example/api/profiles");
    await page.getByRole("link", { name: "PostgreSQL workspace" }).click();
    expect((await profiles).status()).toBe(200);
    await page.getByRole("button", { name: "Backend settings" }).click();
    await expect(page.getByLabel("Backend URL")).toHaveValue("https://backend.example");
});
