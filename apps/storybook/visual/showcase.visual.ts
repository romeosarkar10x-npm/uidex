import { expect, test, type Page } from "@playwright/test";

async function openStory(page: Page, id: string) {
    await page.goto("/iframe.html?viewMode=story&id=" + id);
    await expect(page.getByRole("main")).toBeVisible();
    await page.evaluate(async () => {
        await Promise.all([
            document.fonts.load('14px "Space Grotesk"'),
            document.fonts.load('14px "Space Mono"'),
            document.fonts.load('bold 14px "Space Mono"'),
        ]);
        await document.fonts.ready;
    });
}
async function capture(page: Page, filename: string) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()?.width);
    await expect(page).toHaveScreenshot(filename, {
        animations: "disabled",
        caret: "hide",
        // Keep the live elapsed-time readout in layout while comparing the surrounding controls.
        stylePath: import.meta.dirname + "/screenshot.css",
    });
}

test("inline explorer and schema navigation", async ({ page }, info) => {
    await openStory(page, "explorer--inline");
    await expect(page.getByRole("button", { name: "Run statement" })).toBeEnabled();
    if (info.project.name === "narrow") await page.getByRole("button", { name: "Show tables" }).click();
    await page.getByRole("button", { name: "Show the columns of customers" }).click();
    await expect(page.getByRole("list", { name: "Columns of customers" })).toBeVisible();
    await expect(
        page.getByRole("list", { name: "Columns of customers" }).getByRole("img", { name: "Primary key" }),
    ).toBeVisible();
    await capture(page, "expanded-schema.png");
    await page.getByRole("button", { name: "customers", exact: true }).click();
    await expect(page.getByRole("textbox")).toContainText('"sales"."customers"');
});
test("modal opens, closes and reopens", async ({ page }) => {
    await openStory(page, "modal--workbench");
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("button", { name: "Run statement" })).toBeEnabled();
    await capture(page, "modal.png");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await page.getByRole("button", { name: "Open database" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
});
test("Run all exposes keyboard-selectable result sets", async ({ page }) => {
    await openStory(page, "results--run-all-result-tabs");
    const tabs = page.getByRole("tab");
    await expect(tabs.first()).toHaveCSS("font-family", /^"Space Grotesk"/);
    await tabs.first().focus();
    await page.keyboard.press("End");
    await expect(tabs.last()).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("columnheader", { name: "orders" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "orders" })).toHaveCSS("font-family", /^"Space Mono"/);
    await expect(page.getByRole("cell", { name: "East", exact: true })).toHaveCSS("font-family", /^"Space Mono"/);
    await capture(page, "run-all.png");
});
test("wide rows stay inside the scrollable grid", async ({ page }) => {
    await openStory(page, "results--wide-rows");
    await expect(page.getByRole("cell", { name: "S-3041" })).toBeVisible();
    await capture(page, "wide-rows.png");
});
test("empty schema, editing and unavailable modal", async ({ page }) => {
    await openStory(page, "schema-sidebar--empty-schema");
    await expect(page.getByText("No tables yet. Create one with SQL.")).toBeVisible();
    await openStory(page, "sql-editor--blank");
    const editor = page.getByRole("textbox");
    await expect(editor).toHaveAttribute("contenteditable", "true");
    await editor.fill("SELECT 1;");
    await editor.press("Control+Enter");
    await expect(page.getByRole("columnheader", { name: "?column?" })).toBeVisible();
    await openStory(page, "modal--unsupported");
    await expect(page.getByRole("alert")).toContainText("disabled database access");
});
test("query states and stop", async ({ page }) => {
    await openStory(page, "results--loading");
    await page.getByRole("button", { name: "Stop", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Stopped");
    for (const [id, message] of [
        ["sql-error", 'column "missing_column" does not exist'],
        ["read-only-denial", "The connection is read-only"],
        ["run-all-rollback", "The transaction was rolled back"],
    ] as const) {
        await openStory(page, "results--" + id);
        await expect(page.getByRole("alert")).toContainText(message);
        await expect(page.getByRole("alert")).toHaveCSS("font-family", /^"Space Mono"/);
    }
    await openStory(page, "results--command-success");
    await expect(page.getByText("1 row affected")).toBeVisible();
    await openStory(page, "results--populated-with-null");
    await expect(page.getByRole("cell", { name: "null", exact: true })).toBeVisible();
});

test("sidebar and editor stories expose their featured interactions", async ({ page }) => {
    await openStory(page, "schema-sidebar--browse-tables");
    await expect(page.getByRole("list", { name: "Columns of customers" })).toBeVisible();
    await page.getByRole("searchbox").fill("ship");
    await expect(page.getByRole("button", { name: "shipments", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "customers", exact: true })).toBeHidden();
    await openStory(page, "sql-editor--multiple-statements");
    await page.getByRole("button", { name: "Run all" }).click();
    await expect(page.getByRole("tab")).toHaveCount(2);
});

test("public grid renders independently and leaves surrounding elements unreset", async ({ page }) => {
    await page.goto("/iframe.html?viewMode=story&id=results-standalone-grid--orders");
    const grid = page.locator('[data-component="ResultGrid"]');
    await expect(grid.getByRole("table", { name: "Orders" })).toBeVisible();
    await expect(grid.locator('[data-component="ResultCell"]').first()).toHaveText("East");
    await expect(grid).toHaveCSS("border-top-left-radius", "0px");
    const hostMargin = await page.evaluate(() => {
        const heading = document.createElement("h1");
        document.body.append(heading);
        const margin = getComputedStyle(heading).marginBlockStart;
        heading.remove();
        return parseFloat(margin);
    });
    expect(hostMargin).toBeGreaterThan(0);
});

test("SQL autocomplete offers PostgreSQL keywords and catalog identifiers", async ({ page }) => {
    await openStory(page, "sql-editor--blank");
    const editor = page.getByRole("textbox");
    await expect(editor).toHaveAttribute("contenteditable", "true");
    await editor.pressSequentially("SEL");
    await expect(page.getByRole("option", { name: "SELECT", exact: true })).toBeVisible();
    await expect(page.getByRole("listbox")).toHaveCSS("font-family", /^"Space Mono"/);
    await editor.press("Escape");
    await expect(page.getByRole("listbox")).toBeHidden();
    await editor.press("Control+Space");
    await expect(page.getByRole("option", { name: "SELECT", exact: true })).toHaveAttribute("aria-selected", "true");
    await editor.press("Enter");
    await expect(editor.locator(".cm-line")).toHaveCount(2);
    await expect(editor.locator(".cm-line").first()).toHaveText("SEL");
    await editor.press("Backspace");
    await editor.press("Control+Space");
    await expect(page.getByRole("option", { name: "SELECT", exact: true })).toHaveAttribute("aria-selected", "true");
    await editor.press("Tab");
    await expect(editor).toHaveText("SELECT");
    await editor.pressSequentially(" * FROM sal");
    await page.getByRole("option", { name: "sales", exact: true }).click();
    await editor.pressSequentially(".cust");
    await page.getByRole("option", { name: "customers", exact: true }).click();
    await editor.pressSequentially(".reg");
    await page.getByRole("option", { name: "region", exact: true }).click();
    await expect(editor).toHaveText("SELECT * FROM sales.customers.region");
});

test("FROM and JOIN complete table names across schemas", async ({ page }) => {
    await openStory(page, "sql-editor--blank");
    const editor = page.getByRole("textbox");
    await expect(editor).toHaveAttribute("contenteditable", "true");
    await editor.pressSequentially("SELECT * FROM ");
    await expect(page.getByRole("option").filter({ hasText: "customers" })).toContainText("sales");
    await editor.pressSequentially("cust");
    await expect(page.getByRole("option").filter({ hasText: "customers" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".cm-tooltip-autocomplete")).not.toHaveClass(/cm-tooltip-autocomplete-disabled/);
    await editor.press("Tab");
    await expect(editor).toHaveText('SELECT * FROM "sales"."customers"');
    await editor.pressSequentially(" JOIN ship");
    await expect(page.getByRole("option").filter({ hasText: "shipments" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".cm-tooltip-autocomplete")).not.toHaveClass(/cm-tooltip-autocomplete-disabled/);
    await editor.press("Tab");
    await expect(editor).toHaveText('SELECT * FROM "sales"."customers" JOIN "sales"."shipments"');
});
