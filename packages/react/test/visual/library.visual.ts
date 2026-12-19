import { expect, test } from "@playwright/test";

test("palette swatches copy their CSS values and host variable names", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/iframe.html?viewMode=story&id=foundations-colors--active-theme");
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText("Light palette");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(heading).toHaveText("Dark palette");
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
    await page.getByRole("button", { name: "Copy accent color", exact: true }).click();
    await expect.poll(clipboard).toBe("#75d7bd");
    await page.getByRole("button", { name: "--uidex-color-accent", exact: true }).click();
    await expect.poll(clipboard).toBe("--uidex-color-accent");
    await expect(page.getByRole("status")).toContainText("Copied --uidex-color-accent");
    await page.goto("/iframe.html?viewMode=story&id=foundations-colors--light-palette&globals=theme:dark");
    await expect(heading).toHaveText("Light palette");
    await page.goto("/iframe.html?viewMode=story&id=foundations-colors--sql-syntax");
    await expect(page.getByRole("button", { name: "Copy keyword color" })).toBeVisible();
});
test("the Storybook toolbar switches the preview theme without overwriting preferences", async ({ page }, info) => {
    if (info.project.name === "narrow") {
        // The mobile manager folds away the toolbar. Load its global directly in the preview.
        await page.goto("/iframe.html?viewMode=story&id=components-inputs--select&globals=theme:dark");
        await expect(page.getByRole("combobox", { name: "default" })).toHaveCSS("background-color", "rgb(17, 27, 34)");
        expect(await page.evaluate(() => localStorage.getItem("uidex.explorer.settings.v1"))).toBeNull();
        return;
    }
    await page.goto("/?path=/story/foundations-colors--active-theme");
    const frame = page.frameLocator("#storybook-preview-iframe");
    const heading = frame.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText("Light palette");
    await page.getByText("System", { exact: true }).click();
    await page.getByText("Dark", { exact: true }).click();
    await expect(heading).toHaveText("Dark palette");
    await page.getByText("Inputs", { exact: true }).click();
    await page.getByText("Select", { exact: true }).click();
    await expect(frame.getByRole("combobox", { name: "default" })).toHaveCSS("background-color", "rgb(17, 27, 34)");
    await page.getByText("Dark", { exact: true }).click();
    await page.getByText("Light", { exact: true }).click();
    await expect(frame.getByRole("combobox", { name: "default" })).toHaveCSS("background-color", "rgb(255, 255, 255)");
    expect(await page.evaluate(() => localStorage.getItem("uidex.explorer.settings.v1"))).toBeNull();
});
test("smaller components work with their in-memory fixtures", async ({ page }) => {
    await page.goto("/iframe.html?viewMode=story&id=components-feedback--query-timer");
    await page.getByRole("button", { name: "Stop" }).click();
    await expect(page.locator('[data-component="QueryTimer"]')).toContainText("Stopped after");
    await page.goto("/iframe.html?viewMode=story&id=sql-editor-components--closed-tabs-menu");
    await page.getByRole("menuitem", { name: "Shipments" }).click();
    await expect(page.getByRole("tab", { name: "Shipments", selected: true })).toBeVisible();
    await page.goto("/iframe.html?viewMode=story&id=results-grid-components--result-pagination");
    await page.getByRole("button", { name: "Next page" }).click();
    await expect(page.getByRole("gridcell", { name: "Juniper Goods" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Next page" })).toBeDisabled();
});
