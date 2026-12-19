import { expect, test } from "@playwright/test";

test("filter records, query stock and return to the same inventory", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Export result" })).toHaveCSS("border-radius", "8px");
    await expect(page.getByRole("region", { name: "Scrollable result rows" })).toHaveCSS("border-radius", "12px");
    await page.getByRole("button", { name: "Low stock" }).click();
    await expect(page.getByText("5 of 24 titles")).toBeVisible();
    await page.getByRole("searchbox").fill("Talking");
    await expect(page.getByText("1 of 24 titles")).toBeVisible();
    await page.getByRole("button", { name: "Open SQL" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toHaveCSS("border-radius", "16px");
    await dialog.getByRole("button", { name: "Run statement", exact: true }).click();
    await expect(dialog.getByText("Alice Coltrane", { exact: true })).toBeVisible({ timeout: 5000 });
    const editor = dialog.locator(".cm-content");
    await editor.fill("SELECT sum(stock) AS copies FROM records;");
    await dialog.getByRole("button", { name: "Run statement", exact: true }).click();
    await expect(dialog.getByRole("gridcell", { name: "96", exact: true })).toBeVisible();
    await dialog.getByRole("button", { name: "Close", exact: true }).first().click();
    await expect(page.getByRole("searchbox")).toHaveValue("Talking");
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(page.getByRole("searchbox")).toHaveValue("");
    await expect(page.getByText("24 of 24 titles")).toBeVisible();
});
test("narrow dark inventory", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 720 });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await expect(page.locator('[data-component="RecordShop"]')).toHaveAttribute("data-uidex-theme", "dark");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});
