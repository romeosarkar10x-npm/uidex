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
    });
}

test("browser context menus are suppressed only within React workspace components", async ({ page }) => {
    await openStory(page, "explorer--inline");
    const canceled = (element: Element) =>
        !element.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 }));
    const run = page.getByRole("button", { name: "Run statement" });
    await expect(run).toBeEnabled();
    expect(await run.evaluate(canceled)).toBe(true);
    await expect(page.getByRole("menu")).toHaveCount(0);
    expect(await page.getByRole("main").evaluate(canceled)).toBe(false);
    await page.goto("/iframe.html?viewMode=story&id=results-standalone-grid--orders");
    const rows = page.getByRole("region", { name: "Scrollable result rows" });
    expect(await rows.evaluate(canceled)).toBe(true);
    await expect(page.getByRole("menu")).toHaveCount(0);
});

test("the course workspace runs in Full SQL without a connection bar", async ({ page }, info) => {
    await openStory(page, "workspaces-host-integration--course");
    await expect(page.getByRole("combobox", { name: "Connection" })).toHaveCount(0);
    const runAll = page.getByRole("button", { name: "Run all" });
    await expect(runAll).toHaveAttribute("data-uidex-tip", /Earlier changes may persist/);
    await page.getByRole("button", { name: "Run statement" }).click();
    await expect(page.getByRole("grid")).toBeVisible();
    if (info.project.name === "narrow") await page.getByRole("button", { name: "Show tables" }).click();
    const table = page.getByRole("button", { name: "customers", exact: true });
    await expect(table).toBeVisible();
    await table.click();
    await expect(page.getByRole("tab", { name: /customers.*Data/ })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("grid")).toBeVisible();
    if (info.project.name === "narrow") await expect(page.getByRole("button", { name: "Show tables" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()?.width);
});

test("inline explorer and schema navigation", async ({ page }, info) => {
    await openStory(page, "explorer--inline");
    await expect(page.getByRole("button", { name: "Run statement" })).toBeEnabled();
    if (info.project.name === "narrow") await page.getByRole("button", { name: "Show tables" }).click();
    const tabBar = page.locator('[data-component="SqlTabBar"]');
    const sidebarHeader = page.locator('[data-component="TableList"] > header');
    await expect(tabBar).toHaveCSS("height", "40px");
    await expect(sidebarHeader).toHaveCSS("height", "40px");
    const table = page.getByRole("button", { name: "customers", exact: true });
    const editor = page.locator(".cm-content");
    const draft = await editor.textContent();
    const row = table.locator("..");
    const position = await row.evaluate((el) => ({ x: el.clientWidth - 16, y: el.clientHeight / 2 }));
    await row.hover({ position });
    await expect(table).toHaveCSS("text-decoration-line", "none");
    const toggle = page.getByRole("button", { name: "Toggle columns for customers" });
    for (const expanded of ["true", "false"]) {
        await row.click({ position });
        await expect(toggle).toHaveAttribute("aria-expanded", expanded);
    }
    await expect(page.getByRole("tab", { name: /customers.*Data/ })).toHaveCount(0);
    await table.hover();
    await expect(table).toHaveCSS("text-decoration-line", "underline");
    await expect(row).toHaveCSS("background-color", "rgb(220, 235, 231)");
    await toggle.click();
    await expect(page.getByRole("list", { name: "Columns of customers" })).toBeVisible();
    await expect(
        page.getByRole("list", { name: "Columns of customers" }).getByRole("img", { name: "Primary key" }),
    ).toBeVisible();
    await capture(page, "expanded-schema.png");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(editor).toHaveText(draft ?? "");
    await table.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Open SQL in new tab" }).click();
    await expect(editor).toHaveText('SELECT * FROM "sales"."customers" LIMIT 100;');
    await expect(page.getByRole("grid")).toHaveCount(0);
    await page.getByRole("tab", { name: "Untitled 1" }).click();
    await expect(editor).toHaveText(draft ?? "");
});
test("editor tabs keep their drafts and the divider moves the toolbar", async ({ page }) => {
    await openStory(page, "sql-editor--editor-tabs");
    const first = page.getByRole("tab", { name: "Untitled 1" });
    await expect(page.getByRole("tab", { name: "Untitled 2" })).toBeVisible();
    await first.click();
    const toolbarButton = page.getByRole("button", { name: "Run statement" });
    const divider = page.getByRole("separator", { name: "Resize SQL editor" });
    const buttonY = () => toolbarButton.evaluate((node) => node.getBoundingClientRect().y);
    const original = await buttonY();
    await divider.press("Shift+ArrowDown");
    expect(await buttonY()).toBeGreaterThan(original);
    const handle = await divider.boundingBox();
    if (!handle) throw new Error("The editor divider is hidden");
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    const dividerY = () => divider.evaluate((node) => node.getBoundingClientRect().y);
    for (const offset of [1, 2, 3]) {
        await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2 - offset);
        await expect.poll(dividerY).toBeCloseTo(handle.y - offset, 1);
    }
    await page.mouse.move(handle.x + handle.width / 2, handle.y - 40);
    await page.mouse.up();
    expect(await dividerY()).toBeLessThan(handle.y);
    await capture(page, "editor-tabs.png");
    await first.press("End");
    const editor = page.getByRole("textbox");
    await editor.fill("select 42;");
    await first.click();
    await expect(editor).not.toContainText("42");
    await first.press("End");
    await expect(editor).toContainText("42");
    await editor.press("Control+End");
    await editor.press("x");
    await first.click();
    await first.press("End");
    await editor.press("Control+z");
    await expect(editor).toHaveText("select 42;");
    const beforeLongDraft = await buttonY();
    await editor.fill("SELECT 1;\n".repeat(200));
    expect(await buttonY()).toBe(beforeLongDraft);
});
test("SQL indentation follows the status selector across modes, tabs and reloads", async ({ page }) => {
    await openStory(page, "sql-editor--blank");
    const editor = page.getByRole("textbox");
    const indent = page.getByRole("combobox", { name: "SQL indentation" });
    const lines = editor.locator(".cm-line");
    await expect(indent).toHaveText("Tabs (4)");
    await editor.fill("abc\ndef");
    await indent.click();
    await page.getByRole("option", { name: "2 spaces", exact: true }).click();
    expect(await lines.allTextContents()).toEqual(["abc", "def"]);
    await editor.press("Control+a");
    await editor.press("Tab");
    expect(await lines.allTextContents()).toEqual(["  abc", "  def"]);
    await editor.press("Shift+Tab");
    await editor.press("Control+Home");
    await editor.press("Tab");
    expect(await lines.allTextContents()).toEqual(["  abc", "def"]);
    await page.getByRole("button", { name: "New SQL tab" }).click();
    await expect(indent).toHaveText("2 spaces");
    await editor.press("Shift+F10");
    await page.getByRole("menuitem", { name: "Enable Vim mode" }).click();
    await indent.click();
    await page.getByRole("option", { name: "4 spaces", exact: true }).click();
    await editor.press("i");
    await editor.press("Tab");
    await editor.press("x");
    expect(await lines.first().textContent()).toBe("    x");
    await page.reload();
    await expect(indent).toHaveText("4 spaces");
    await indent.click();
    await page.getByRole("option", { name: "Tabs (4)", exact: true }).click();
    await expect(indent).toHaveText("Tabs (4)");
});

test("the status line counts selected characters in text and Vim modes", async ({ page }) => {
    await openStory(page, "sql-editor--blank");
    const editor = page.getByRole("textbox");
    const count = page.locator(".uidex-selection-count");
    await editor.fill("abc\n😀");
    await editor.press("Control+a");
    await expect(count).toHaveText("5 selected");
    await editor.press("ArrowLeft");
    await expect(count).toBeHidden();
    await editor.press("Shift+F10");
    await page.getByRole("menuitem", { name: "Enable Vim mode" }).click();
    await editor.pressSequentially("gg0vl");
    await expect(count).toHaveText("2 selected");
    await editor.press("Escape");
    await expect(count).toBeHidden();
});

test("the text caret follows the active end of a selection in both themes", async ({ page }) => {
    await openStory(page, "sql-editor--blank");
    const editor = page.getByRole("textbox");
    await editor.fill("SELECT 1;");
    const cursor = page.locator(".cm-cursor-primary");
    const selection = page.locator(".cm-selectionBackground").first();
    for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        for (const forward of [true, false]) {
            await editor.press(forward ? "Home" : "End");
            await editor.press(forward ? "Shift+End" : "Shift+Home");
            await expect(cursor).toBeVisible();
            await expect(cursor).toHaveCSS(
                "border-left-color",
                await editor.evaluate((el) => getComputedStyle(el).color),
            );
            await expect
                .poll(async () => {
                    const range = await selection.boundingBox();
                    const caret = await cursor.boundingBox();
                    if (!range || !caret) return Infinity;
                    return Math.abs(caret.x - range.x - (forward ? range.width : 0));
                })
                .toBeLessThan(2);
        }
    }
});

test("Vim Visual uses the text selection color in both themes", async ({ page }) => {
    await openStory(page, "sql-editor--blank");
    const editor = page.getByRole("textbox");
    await editor.fill("SELECT 1;");
    await editor.press("Control+a");
    const selection = page.locator(".cm-selectionBackground").first();
    const textColor = () => selection.evaluate((el) => getComputedStyle(el).backgroundColor);
    const light = await textColor();
    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(textColor).not.toBe(light);
    const dark = await textColor();
    await editor.press("ArrowLeft");
    await editor.press("Shift+F10");
    await page.getByRole("menuitem", { name: "Enable Vim mode" }).click();
    await page.keyboard.type("0v4l");
    await expect(selection).toHaveCSS("background-color", dark);
    await page.emulateMedia({ colorScheme: "light" });
    await expect(selection).toHaveCSS("background-color", light);
});

test("the sidebar resize target stays above both editor status lines", async ({ page }, info) => {
    await openStory(page, "sql-editor--blank");
    const editor = page.getByRole("textbox");
    const position = page.locator(".uidex-editor-position");
    const handle = page.getByRole("separator", { name: "Resize the tables" });
    await editor.fill("select 1;");
    await editor.press("Home");
    await editor.press("ArrowRight");
    await expect(position).toHaveText("Ln 1/1 Col 2/9");
    for (const mode of ["TEXT", "NORMAL"]) {
        if (mode === "NORMAL") {
            await editor.click({ button: "right" });
            await page.getByRole("menuitem", { name: "Enable Vim mode" }).click();
        }
        await expect(page.getByText("--" + mode + "--", { exact: true })).toBeVisible();
        await expect(position).toBeVisible();
        const status = await position.boundingBox();
        if (!status) throw new Error("Missing editor status");
        if (info.project.name === "narrow") await page.getByRole("button", { name: "Show tables" }).click();
        const box = await handle.boundingBox();
        if (!box) throw new Error("Missing sidebar divider");
        await page.mouse.move(box.x + box.width - 2, status.y + status.height / 2);
        await expect(handle).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
        expect(await handle.evaluate((node) => node.matches(":hover"))).toBe(true);
        if (info.project.name === "narrow") await page.keyboard.press("Escape");
    }
});

test("Vim editing and query shortcuts work from the SQL context menu", async ({ page }) => {
    await openStory(page, "sql-editor--blank");
    const editor = page.getByRole("textbox");
    await editor.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Enable Vim mode" }).click();
    const normal = page.getByText("--NORMAL--", { exact: true });
    await expect(normal).toBeVisible();
    await expect(editor).toBeFocused();
    await editor.press("i");
    await expect(page.getByText("--INSERT--", { exact: true })).toBeVisible();
    await editor.pressSequentially("SELECT 1;");
    await editor.press("Shift+Enter");
    await expect(page.getByRole("columnheader", { name: "?column?" })).toBeVisible();
    await editor.press("Control+Space");
    await expect(page.getByRole("listbox")).toBeVisible();
    await editor.press("Escape");
    await expect(page.getByRole("listbox")).toBeHidden();
    await expect(normal).toBeVisible();
    await editor.press("0");
    await editor.press("v");
    await editor.press("l");
    await expect(page.getByText("--VISUAL--", { exact: true })).toBeVisible();
    await editor.press("Escape");
    await expect(normal).toBeVisible();
    await editor.press("0");
    await editor.press("x");
    await expect(editor).toHaveText("ELECT 1;");
    await editor.press("u");
    await expect(editor).toHaveText("SELECT 1;");
    await editor.press("Escape");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("combobox", { name: "SQL indentation" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Run statement" })).toBeFocused();
});

test("the Storybook preview keeps Vim keyboard input after Escape and Ctrl+[", async ({ page }) => {
    await page.goto("/?path=/story/sql-editor--blank");
    const preview = page.frameLocator("#storybook-preview-iframe");
    const editor = preview.getByRole("textbox", { name: "SQL to run against the database" });
    await expect(editor).toHaveAttribute("contenteditable", "true");
    await editor.click({ button: "right" });
    await preview.getByRole("menuitem", { name: "Enable Vim mode" }).click();
    // Locator.press would refocus the editor and hide focus loss to the Storybook manager.
    await page.keyboard.press("i");
    for (const key of ["Escape", "Control+["]) {
        await page.keyboard.press("Control+Space");
        await expect(preview.getByRole("listbox")).toBeVisible();
        await page.keyboard.press(key);
        await expect(preview.getByRole("listbox")).toBeHidden();
        await expect(preview.getByText("--NORMAL--", { exact: true })).toBeVisible();
        await expect(page.locator("#storybook-preview-iframe")).toBeFocused();
        await expect(editor).toBeFocused();
        await page.keyboard.press("i");
        await expect(preview.getByText("--INSERT--", { exact: true })).toBeVisible();
    }
});

test("Escape and Ctrl+[ keep the SQL editor focused inside a dialog", async ({ page }) => {
    await openStory(page, "modal--workbench");
    const editor = page.getByRole("textbox", { name: "SQL to run against the database" });
    await expect(editor).toHaveAttribute("contenteditable", "true");
    await editor.click();
    for (const key of ["Escape", "Escape", "Control+["]) {
        await page.keyboard.press(key);
        await expect(editor).toBeFocused();
    }
    await page.keyboard.press("Shift+F10");
    await page.getByRole("menuitem", { name: "Enable Vim mode" }).click();
    for (const key of ["Escape", "Control+["]) {
        for (const mode of ["i", "v", null]) {
            if (mode) await page.keyboard.press(mode);
            await page.keyboard.press(key);
            await expect(page.getByText("--NORMAL--", { exact: true })).toBeVisible();
            await expect(editor).toBeFocused();
        }
    }
    await page.keyboard.press("Escape");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("combobox", { name: "SQL indentation" })).toBeFocused();
});

test("Vim Normal mode switches SQL tabs in both directions and keeps editor focus", async ({ page }) => {
    await openStory(page, "sql-editor--editor-tabs");
    const editor = page.getByRole("textbox");
    await page.getByRole("tab", { name: "Untitled 2" }).click();
    await editor.fill("SELECT 2;");
    await page.getByRole("button", { name: "New SQL tab" }).click();
    await editor.fill("SELECT 3;");
    await editor.press("Shift+F10");
    await page.getByRole("menuitem", { name: "Enable Vim mode" }).click();
    const active = async (index: number) => {
        await expect(page.getByRole("tab", { name: "Untitled " + String(index), selected: true })).toBeInViewport();
        await expect(editor).toBeFocused();
        await expect(page.getByText("--NORMAL--", { exact: true })).toBeVisible();
    };
    await page.keyboard.type("gt");
    await active(1);
    await page.keyboard.press("g");
    await page.keyboard.press("Shift+t");
    await active(3);
    await expect(editor).toHaveText("SELECT 3;");
    await page.keyboard.press("Control+p");
    await active(2);
    await expect(editor).toHaveText("SELECT 2;");
    await page.keyboard.press("Control+n");
    await active(3);
    await page.keyboard.press("A");
    await page.keyboard.type("gtgT");
    await expect(editor).toHaveText("SELECT 3;gtgT");
});

test("Vim Tab jumps forward in Normal mode and only indents in Insert mode", async ({ page }) => {
    await openStory(page, "sql-editor--blank");
    const editor = page.getByRole("textbox");
    const sql = "SELECT 1;\nSELECT 2;\nSELECT 3;";
    await editor.fill(sql);
    await editor.press("Shift+F10");
    await page.getByRole("menuitem", { name: "Enable Vim mode" }).click();
    const position = page.locator(".uidex-editor-position");
    await editor.pressSequentially("ggG");
    await editor.press("Control+o");
    await expect(position).toContainText("Ln 1/3");
    await editor.press("Tab");
    await expect(position).toContainText("Ln 3/3");
    await editor.press("Tab");
    await editor.press("Shift+Tab");
    await editor.press("v");
    await editor.press("Tab");
    await expect(editor.locator(".cm-line").allTextContents()).resolves.toEqual(sql.split("\n"));
    await editor.press("Escape");
    await editor.press("i");
    await editor.press("Tab");
    expect(await editor.locator(".cm-line").last().textContent()).toBe("\tSELECT 3;");
});

for (const mode of ["Text", "Vim Visual"]) {
    test(`Shift+Enter runs only the selected SQL in ${mode} mode`, async ({ page }) => {
        await openStory(page, "sql-editor--blank");
        const editor = page.getByRole("textbox");
        await editor.fill("SELECT 1 + 2;");
        if (mode === "Vim Visual") {
            await editor.press("Shift+F10");
            await page.getByRole("menuitem", { name: "Enable Vim mode" }).click();
            await page.keyboard.type("0v7l");
        } else {
            await editor.press("Home");
            for (let i = 0; i < 8; i++) await page.keyboard.press("Shift+ArrowRight");
        }
        await expect(page.getByRole("button", { name: "Run selection" })).toHaveAttribute(
            "data-uidex-tip",
            /Shift\+Enter/,
        );
        await page.keyboard.press("Shift+Enter");
        await expect(page.getByRole("gridcell", { name: "1", exact: true })).toBeVisible();
        await expect(editor).toHaveText("SELECT 1 + 2;");
    });
}

test("line numbers reserve two digits in text and Vim modes", async ({ page }) => {
    await openStory(page, "sql-editor--blank");
    const editor = page.getByRole("textbox");
    const gutter = page.locator('[data-component="LineNumbers"]');
    const width = () => gutter.evaluate((node) => node.getBoundingClientRect().width);
    await expect(gutter).toBeVisible();
    const initial = await width();
    for (const lines of [9, 10, 99, 100, 9]) {
        await editor.fill(Array(lines).fill("SELECT 1;").join("\n"));
        if (lines >= 100) await expect.poll(width).toBeGreaterThan(initial);
        else await expect.poll(width).toBe(initial);
    }
    await editor.press("Shift+F10");
    await page.getByRole("menuitem", { name: "Enable Vim mode" }).click();
    await expect.poll(width).toBe(initial);
    await editor.pressSequentially("Go");
    await expect(page.locator(".uidex-editor-position")).toContainText("Ln 10/10");
    await expect.poll(width).toBe(initial);
});

test("Vim shows relative lines and block cursors, uses the clipboard and runs the current statement", async ({
    page,
    context,
}) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openStory(page, "sql-editor--blank");
    const editor = page.getByRole("textbox");
    await editor.fill("SELECT 2;\nSELECT 1;\nSELECT 3;\nSELECT 4;");
    await editor.press("Shift+F10");
    const menu = page.getByRole("menu");
    await expect(menu.getByRole("menuitem", { name: "Run statement" })).toHaveText(/Shift\+Enter/);
    await menu.getByRole("menuitem", { name: "Enable Vim mode" }).click();
    await editor.pressSequentially("ggj0");
    const position = page.locator(".uidex-editor-position");
    await expect(position).toHaveText("Ln 2/4  Col 1/9");
    await expect(page.locator(".cm-lineNumbers .cm-gutterElement:visible").allTextContents()).resolves.toEqual([
        "1",
        "2",
        "1",
        "2",
    ]);
    await expect(page.locator(".cm-vim-panel")).toHaveCSS("font-family", /^"Space Mono"/);
    await expect(page.locator(".cm-fat-cursor").first()).toBeVisible();
    await editor.press("Shift+F10");
    await expect(menu.getByRole("menuitem", { name: "Run statement" })).toHaveText(/Shift\+Enter/);
    await menu.press("Escape");
    await editor.press("Control+Enter");
    await expect(position).toHaveText("Ln 2/4  Col 1/9");
    await expect(page.locator('[data-component="QueryTimer"]')).toHaveCount(0);
    await editor.press("Shift+Enter");
    await expect(page.getByRole("columnheader", { name: "?column?" })).toBeVisible();
    await editor.pressSequentially('"+yy');
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("SELECT 1;\n");
    await page.evaluate(() => navigator.clipboard.writeText("SELECT 5;\n"));
    await editor.pressSequentially('"+p');
    await expect(editor).toContainText("SELECT 5;");
    await editor.press("i");
    const insertCursor = page.locator(".cm-cursorLayer:not(.cm-vimCursorLayer) .cm-cursor-primary");
    await expect(insertCursor).toBeVisible();
    expect((await insertCursor.boundingBox())?.width).toBeGreaterThan(4);
    await editor.press("Shift+F10");
    await expect(menu.getByRole("menuitem", { name: "Run statement" })).toHaveText(/Shift\+Enter/);
});

test("Vim Insert mode reads the live clipboard for Ctrl+R then + and preserves named registers", async ({
    page,
    context,
}) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openStory(page, "sql-editor--blank");
    const editor = page.getByRole("textbox");
    await editor.fill("abc");
    await editor.press("Shift+F10");
    await page.getByRole("menuitem", { name: "Enable Vim mode" }).click();
    await editor.pressSequentially('0"aylA');
    await page.evaluate(() => navigator.clipboard.writeText("first\nsecond"));
    await editor.press("Control+r");
    await editor.press("Shift++");
    await expect(editor.locator(".cm-line")).toHaveText(["abcfirst", "second"]);
    await editor.press("Control+r");
    await editor.press("a");
    await editor.press("Shift++");
    await expect(editor.locator(".cm-line")).toHaveText(["abcfirst", "seconda+"]);
});

test("Vim cursor trails follow large jumps and respect the browser motion preference", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await openStory(page, "sql-editor--blank");
    const editor = page.getByRole("textbox");
    const trail = page.locator("[data-vim-cursor-trail]");
    const toggle = async (name: string) => {
        await editor.click({ button: "right" });
        await page.getByRole("menuitem", { name }).click();
    };
    await toggle("Enable Vim mode");
    await expect(trail).toHaveCount(0);
    await toggle("Enable cursor trails");
    await expect(trail).toHaveAttribute("aria-hidden", "true");
    await page.reload();
    await expect(trail).toHaveCount(1);
    await editor.press("i");
    await editor.fill("SELECT 1234567890;\n".repeat(99) + "SELECT 100;");
    await editor.press("Escape");

    // Wait for the editor to paint each starting position before the next key.
    const painted = () =>
        page.evaluate(async () => {
            const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
            await nextFrame();
            await nextFrame();
        });
    const jump = async (keys: string, thickness?: "width" | "height") => {
        await painted();
        // The setup motion (gg0) can still be drawing a trail from the previous line.
        await expect.poll(() => trail.evaluate((el) => el.getAnimations().length)).toBe(0);
        const [startOpacity] = await Promise.all([
            page.waitForFunction(
                () => {
                    const effect = document.querySelector("[data-vim-cursor-trail]")?.getAnimations()[0]?.effect;
                    return effect instanceof KeyframeEffect && effect.getKeyframes()[0]?.opacity;
                },
                undefined,
                { timeout: 3000 },
            ),
            editor.press(keys),
        ]);
        const block = page.locator(
            ".cm-vimMode .cm-fat-cursor.cm-cursor-primary, .cm-scroller:not(.cm-vimMode) .cm-cursor.cm-cursor-primary",
        );
        const style = await block.evaluate((el) => {
            const { backgroundColor, opacity } = getComputedStyle(el);
            const { width, height } = el.getBoundingClientRect();
            return { backgroundColor, opacity, width, height };
        });
        await expect(trail).toHaveCSS("background-color", style.backgroundColor);
        expect(Number(await startOpacity.jsonValue())).toBeCloseTo(Number(style.opacity));
        if (thickness) {
            const actual = await trail.evaluate((el) => parseFloat(getComputedStyle(el).height));
            expect(actual).toBeCloseTo(style[thickness], 1);
        }
        await expect.poll(() => trail.evaluate((el) => el.getAnimations().length)).toBe(0);
    };
    await editor.pressSequentially("gg0");
    await jump("$", "height");
    await editor.press("h");
    await painted();
    expect(await trail.evaluate((el) => el.getAnimations().length)).toBe(0);
    await jump("0", "height");
    await jump("G", "width");
    await expect(page.locator(".uidex-editor-position")).toHaveText(/Ln 100\/100/);
    const block = await page.locator(".cm-fat-cursor").first().boundingBox();
    const endpoint = await trail.boundingBox();
    if (!block || !endpoint) throw new Error("Missing Vim cursor or trail endpoint");
    expect(Math.abs(endpoint.x - block.x - block.width / 2)).toBeLessThan(2);
    expect(Math.abs(endpoint.y - block.y - block.height / 2)).toBeLessThan(2);
    await editor.pressSequentially("0i");
    await jump("End", "height");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await editor.press("Home");
    await painted();
    await expect(trail).toBeHidden();
    expect(await trail.evaluate((el) => el.getAnimations().length)).toBe(0);
    await toggle("Disable cursor trails");
    await expect(trail).toHaveCount(0);
});

test("Vim preference follows SQL tabs, reloads and other open windows", async ({ page, context }) => {
    await openStory(page, "sql-editor--editor-tabs");
    const other = await context.newPage();
    await openStory(other, "sql-editor--multiple-statements");
    const editor = page.getByRole("textbox");
    await editor.press("Shift+F10");
    await page.getByRole("menuitem", { name: "Enable Vim mode" }).click();
    await page.getByRole("tab", { name: "Untitled 2" }).click();
    await expect(page.getByText("--NORMAL--", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText("--NORMAL--", { exact: true })).toBeVisible();
    await expect(other.getByText("--NORMAL--", { exact: true })).toBeVisible();
    await other.getByRole("textbox").press("Control+Shift+Enter");
    await expect(other.getByRole("tablist", { name: "Results" }).getByRole("tab")).toHaveCount(2);
    await other.getByRole("textbox").press("Shift+F10");
    await other.getByRole("menuitem", { name: "Disable Vim mode" }).click();
    await expect(page.getByText("--NORMAL--", { exact: true })).toBeHidden();
    await editor.press("Control+End");
    await editor.press("i");
    await expect(editor).toHaveText(/i$/);
});

test("vertical wheel scrolls overflowing workspace tabs without switching tabs", async ({ page }) => {
    await openStory(page, "sql-editor--editor-tabs");
    const strip = page.getByRole("tablist", { name: "Workspace tabs" });
    await expect(strip.getByRole("tab")).toHaveCount(2);
    const add = page.getByRole("button", { name: "New SQL tab" });
    for (let i = 0; i < 12; i++) await add.click();
    const position = () => strip.evaluate((el) => el.scrollLeft);
    await strip.hover();
    const end = await position();
    expect(end).toBeGreaterThan(0);
    await page.mouse.wheel(0, -100);
    await expect.poll(position).toBeLessThan(end);
    await page.mouse.wheel(0, 200);
    await expect.poll(position).toBe(end);
    await expect(strip.getByRole("tab", { selected: true })).toHaveText("Untitled 14");
    const canceled = await strip.evaluate(
        (el) => !el.dispatchEvent(new WheelEvent("wheel", { deltaY: 100, cancelable: true })),
    );
    expect(canceled).toBe(false);
});

test("SQL tab names size to their labels and background actions keep the selected draft", async ({ page }) => {
    await openStory(page, "sql-editor--editor-tabs");
    const first = page.getByRole("tab", { name: "Untitled 1" });
    const second = page.getByRole("tab", { name: "Untitled 2" });
    await expect(first).toHaveAttribute("aria-selected", "true");
    await expect(second).toBeVisible();
    await first.click();
    const width = (name: string) =>
        page.getByRole("tab", { name, exact: true }).evaluate((el) => el.getBoundingClientRect().width);
    const original = await width("Untitled 2");
    const tab = second.locator("..");
    const background = () => tab.evaluate((el) => getComputedStyle(el).backgroundColor);
    await expect(tab).toHaveCSS("border-right-width", "1px");
    const idle = await background();
    await second.hover();
    const hovered = await background();
    expect(hovered).not.toBe(idle);
    await page.getByRole("button", { name: "Close Untitled 2" }).hover();
    expect(await background()).toBe(hovered);
    expect(await width("Untitled 2")).toBe(original);
    await second.click({ button: "right" });
    const menu = page.getByRole("menu", { name: "Untitled 2 actions" });
    await expect(menu.getByRole("menuitem")).toHaveCount(5);
    await capture(page, "editor-tab-menu.png");
    await menu.getByRole("menuitem", { name: "Rename tab" }).click();
    const input = page.getByRole("textbox", { name: "Tab name" });
    await input.fill("Quarterly revenue");
    await input.press("Enter");
    expect(await width("Quarterly revenue")).toBeGreaterThan(original);
    const renamed = page.getByRole("tab", { name: "Quarterly revenue" });
    await renamed.press("Shift+F10");
    await page.getByRole("menuitem", { name: "Rename tab" }).click();
    await input.fill("Q");
    await input.press("Enter");
    expect(await width("Q")).toBeLessThan(original);
    await expect(first).toHaveAttribute("aria-selected", "true");
    await page.getByRole("tab", { name: "Q", exact: true }).hover();
    const close = page.getByRole("button", { name: "Close Q", exact: true });
    await expect(close).toHaveCSS("opacity", "1");
    await close.click();
    await expect(first).toBeFocused();
    await expect(page.getByRole("tab", { name: "Q", exact: true })).toHaveCount(0);
    const history = page.getByRole("button", { name: "Recently closed SQL tabs" });
    await history.click();
    await page.getByRole("menuitem", { name: "Q", exact: true }).click();
    await expect(page.getByRole("tab", { name: "Q", exact: true })).toBeFocused();
    await expect(history).toBeDisabled();
});
test.describe("touch SQL tabs", () => {
    test.use({ hasTouch: true });
    test("exposes a close target without hover", async ({ page }) => {
        await openStory(page, "sql-editor--editor-tabs");
        await expect(page.getByRole("tab", { name: "Untitled 2" })).toBeVisible();
        const close = page.getByRole("button", { name: "Close Untitled 2" });
        await expect(close).toHaveCSS("opacity", "1");
        await expect(close).toHaveCSS("width", "44px");
        await expect(close).toHaveCSS("height", "44px");
        await close.tap();
        await expect(page.getByRole("tab", { name: "Untitled 2" })).toHaveCount(0);
        await expect(page.getByRole("tab", { name: "Untitled 1" })).toHaveAttribute("aria-selected", "true");
    });
});
test("Data tabs survive reload and load rows on activation", async ({ page }, info) => {
    await openStory(page, "modal--persistent-sql");
    if (info.project.name === "narrow") await page.getByRole("button", { name: "Show tables" }).click();
    await page.getByRole("button", { name: "customers", exact: true }).click();
    await expect(page.getByRole("grid")).toBeVisible();
    await page.reload();
    const data = page.getByRole("tab", { name: '"sales"."customers" Data' });
    await expect(data).toHaveAttribute("aria-selected", "false");
    await expect(page.getByRole("grid")).toHaveCount(0);
    await data.click();
    await expect(page.getByRole("grid")).toBeVisible();
    await page.getByRole("button", { name: "Close Untitled 1" }).click();
    await page.reload();
    await expect(page.getByRole("button", { name: "Load data" })).toBeVisible();
    await expect(page.getByRole("grid")).toHaveCount(0);
    await data.press("Enter");
    await expect(page.getByRole("grid")).toBeVisible();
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
    const tabs = page.getByRole("tablist", { name: "Results" }).getByRole("tab");
    await expect(tabs.first()).toHaveCSS("font-family", /^"Space Grotesk"/);
    await tabs.first().focus();
    await page.keyboard.press("End");
    await expect(tabs.last()).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("columnheader", { name: "orders" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "orders" })).toHaveCSS("font-family", /^"Space Mono"/);
    await expect(page.getByRole("gridcell", { name: "East", exact: true })).toHaveCSS("font-family", /^"Space Mono"/);
    const editor = page.locator('[data-component="SqlEditor"]');
    await expect(editor.getByRole("button", { name: "Export result" })).toBeVisible();
    await expect(page.locator('[data-component="ResultGrid"] [data-component="ResultExportMenu"]')).toHaveCount(0);
    const toggle = editor.getByRole("button", { name: "Statements (2)" });
    const log = page.getByRole("list", { name: "Statements" });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(log).toBeHidden();
    await capture(page, "run-all.png");
    await toggle.click();
    await expect(log).toHaveAttribute("data-component", "Statements");
    await expect(log.getByRole("listitem")).toHaveCount(2);
    await toggle.press("Space");
    await expect(log).toBeHidden();
    await expect(tabs.last()).toHaveAttribute("aria-selected", "true");
});

test("script command outcomes remain available with and without a grid", async ({ page }) => {
    await openStory(page, "results--mixed-statements");
    await page.getByRole("button", { name: "Statements (2)" }).click();
    const log = page.getByRole("list", { name: "Statements" });
    await expect(log).toContainText("UPDATE · 1 row");
    await expect(page.getByRole("grid")).toBeVisible();
    await openStory(page, "results--commands-only");
    await expect(log.getByRole("listitem")).toHaveCount(2);
    await expect(page.getByRole("button", { name: /Statements \(/ })).toHaveCount(0);
});
test("wide rows stay inside the scrollable grid", async ({ page }) => {
    await openStory(page, "results--wide-rows");
    await expect(page.getByRole("gridcell", { name: "S-3041" })).toBeVisible();
    await capture(page, "wide-rows.png");
});
test("empty schema, editing and unavailable modal", async ({ page }) => {
    await openStory(page, "schema-sidebar--empty-schema");
    await expect(page.getByText("No tables yet.")).toBeVisible();
    await openStory(page, "sql-editor--blank");
    const editor = page.getByRole("textbox");
    await expect(editor).toHaveAttribute("contenteditable", "true");
    await expect(page.getByRole("button", { name: "Format statement" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Format all" })).toBeDisabled();
    await editor.fill("SELECT 1;");
    await editor.press("Control+Enter");
    await expect(page.getByRole("columnheader", { name: "?column?" })).toBeVisible();
    await openStory(page, "modal--unsupported");
    await expect(page.getByRole("alert")).toContainText("disabled database access");
});
test("query states and stop", async ({ page }) => {
    await openStory(page, "results--loading");
    await expect(page.getByRole("button", { name: /^Format / })).toHaveCount(0);
    await page.getByRole("button", { name: "Stop", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Stopped");
    for (const [id, message] of [
        ["sql-error", 'column "missing_column" does not exist'],
        ["read-only-denial", "The connection is read-only"],
        ["run-all-rollback", "The transaction was rolled back"],
    ] as const) {
        await openStory(page, "results--" + id);
        await expect(page.getByRole("alert")).toContainText(message);
        if (id === "sql-error") await expect(page.getByRole("alert")).toContainText("At character 8 of the SQL.");
        await expect(page.getByRole("alert")).toHaveCSS("font-family", /^"Space Mono"/);
    }
    await openStory(page, "results--command-success");
    await expect(page.getByText("1 row affected")).toBeVisible();
    await openStory(page, "results--populated-with-null");
    await expect(page.getByRole("gridcell", { name: "null", exact: true })).toBeVisible();
});

test("refresh disables the sidebar while pending and respects reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await openStory(page, "schema-sidebar--slow-refresh");
    const refresh = page.getByRole("button", { name: "Refresh the tables" });
    const icon = refresh.locator("svg");
    await expect(refresh).toHaveAttribute("aria-busy", "true");
    await expect(refresh).toBeDisabled();
    await expect(icon).toHaveCSS("animation-name", "spin");
    const filter = page.getByRole("searchbox");
    await expect(filter).toBeDisabled();
    const table = page.getByRole("button", { name: "customers", exact: true, includeHidden: true });
    await expect(table).toBeVisible();
    await table.click({ force: true });
    await table.click({ button: "right", force: true });
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(page.getByRole("tab", { name: /customers.*Data/ })).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(icon).toHaveCSS("animation-name", "none");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(refresh).toBeEnabled({ timeout: 7000 });
    await expect(icon).toHaveCSS("animation-name", "none");
    await expect(filter).toBeEnabled();
    await table.click();
    await expect(page.getByRole("grid")).toBeVisible();
});

test("sidebar and editor stories expose their featured interactions", async ({ page }) => {
    await openStory(page, "schema-sidebar--browse-tables");
    await expect(page.getByRole("list", { name: "Columns of customers" })).toBeVisible();
    await page.getByRole("searchbox").fill("ship");
    await expect(page.getByRole("button", { name: "shipments", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "customers", exact: true })).toBeHidden();
    await openStory(page, "sql-editor--multiple-statements");
    await page.getByRole("button", { name: "Run all" }).click();
    await expect(page.getByRole("tablist", { name: "Results" }).getByRole("tab")).toHaveCount(2);
});

test("formats the statement at the caret or the whole draft", async ({ page }) => {
    await openStory(page, "sql-editor--formatting");
    const editor = page.getByRole("textbox");
    const lines = editor.locator(".cm-line");
    const first = "select id,name from sales.customers;";
    const initial = [first, "", "select region,orders from sales.regions;"];
    await expect(lines).toHaveText(initial);
    await editor.press("Control+End");
    await page.getByRole("button", { name: "Format statement" }).click();
    await expect(lines).toHaveText([first, "", "SELECT region, orders FROM sales.regions;"]);
    await editor.press("Control+z");
    await expect(lines).toHaveText(initial);
    await page.getByRole("button", { name: "Format all" }).click();
    await expect(lines.first()).toHaveText("SELECT id, name FROM sales.customers;");
    await expect(lines.last()).toHaveText("SELECT region, orders FROM sales.regions;");
    await editor.press("Control+z");
    await expect(lines).toHaveText(initial);
});

test("focused editor shows the statement that will run", async ({ page }) => {
    await openStory(page, "sql-editor--multiple-statements");
    const editor = page.getByRole("textbox", { name: "SQL to run against the database" });
    await expect(editor).toHaveAttribute("contenteditable", "true");
    await editor.press("Control+End");
    await expect(editor).toBeFocused();
    await capture(page, "editor-statement.png");
});

test("statement highlight follows the caret through menu focus, selection and blur", async ({ page }) => {
    await openStory(page, "sql-editor--formatting");
    const editor = page.getByRole("textbox");
    const marked = editor.locator(".uidex-statement");
    const first = "select id,name from sales.customers;";
    const last = "select region,orders from sales.regions;";
    const menuItem = page.getByRole("menuitem", { name: "Copy current SQL" });
    await editor.press("Control+Home");
    await expect(marked).toHaveText(first);
    const highlight = await marked.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(highlight).not.toBe("rgba(0, 0, 0, 0)");

    await editor
        .locator(".cm-line")
        .last()
        .click({ button: "right", position: { x: 12, y: 10 } });
    await expect(menuItem).toBeFocused();
    await expect(marked).toHaveText(last);
    await expect(marked).toHaveCSS("background-color", highlight);
    await menuItem.press("Escape");
    await expect(editor).toBeFocused();

    await editor.press("Control+End");
    await editor.press("Control+Shift+Home");
    await expect(page.getByRole("button", { name: "Run selection" })).toBeEnabled();
    await editor.press("Shift+F10");
    await expect(menuItem).toBeFocused();
    await expect(marked).toHaveText(first);
    await expect(marked).toHaveCSS("background-color", highlight);
    await menuItem.press("Escape");
    await page.getByRole("button", { name: "Run selection" }).focus();
    await expect(marked).toHaveCSS("background-color", highlight);
});

test("public grid renders independently and leaves surrounding elements unreset", async ({ page }) => {
    await page.goto("/iframe.html?viewMode=story&id=results-standalone-grid--orders");
    const grid = page.locator('[data-component="ResultGrid"]');
    await expect(grid.getByRole("grid", { name: "Orders" })).toBeVisible();
    await expect(grid.locator('[data-component="ResultCell"]').first()).toHaveText("East");
    await expect(grid).toHaveCSS("border-top-left-radius", "0px");
    const region = grid.getByRole("region", { name: "Scrollable result rows" });
    await region.evaluate((element) => {
        element.style.minHeight = "200px";
    });
    const divider = region.getByRole("separator", { name: "Resize region", exact: true });
    await expect(region.locator('[data-component="ColumnResizeHandle"]')).toHaveCount(2);
    const tableBox = await grid.getByRole("grid").boundingBox();
    const dividerBox = await divider.boundingBox();
    const regionBox = await region.boundingBox();
    if (!tableBox || !dividerBox || !regionBox) throw new Error("Missing grid measurements");
    expect(tableBox.height).toBeLessThan(regionBox.height);
    expect(dividerBox.y).toBe(tableBox.y);
    expect(dividerBox.height).toBe(tableBox.height);
    const x = dividerBox.x + dividerBox.width / 2;
    await page.mouse.move(x, dividerBox.y + 12);
    await page.mouse.down();
    await page.mouse.move(x + 20, dividerBox.y + 36);
    await page.mouse.up();
    await expect(grid.getByRole("columnheader", { name: "region" })).not.toHaveAttribute("aria-sort");
    const resized = await divider.boundingBox();
    expect(resized?.x).toBe(dividerBox.x + 20);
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
    await page.getByRole("option", { name: /sales.*schema/ }).click();
    await editor.pressSequentially(".cust");
    await page.getByRole("option", { name: /customers.*table/ }).click();
    await editor.pressSequentially(".reg");
    await page.getByRole("option", { name: /region.*text/ }).click();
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
    await expect(editor).toHaveText("SELECT * FROM sales.customers");
    await editor.pressSequentially(" JOIN ship");
    await expect(page.getByRole("option").filter({ hasText: "shipments" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".cm-tooltip-autocomplete")).not.toHaveClass(/cm-tooltip-autocomplete-disabled/);
    await editor.press("Tab");
    await expect(editor).toHaveText("SELECT * FROM sales.customers JOIN sales.shipments");
});

test("sort cycles, preserves row numbers and clears selection", async ({ page }) => {
    await page.goto("/iframe.html?viewMode=story&id=results-standalone-grid--orders");
    const grid = page.getByRole("grid");
    const header = grid.getByRole("columnheader", { name: "orders", exact: true });
    await grid.getByRole("gridcell", { name: "East" }).click();
    await header.click();
    await expect(header).toHaveAttribute("aria-sort", "descending");
    await expect(grid.getByRole("rowheader")).toHaveText(["2", "1", "3"]);
    await expect(grid.getByRole("gridcell", { selected: true })).toHaveCount(0);
    await header.click();
    await expect(header).toHaveAttribute("aria-sort", "ascending");
    await expect(grid.getByRole("rowheader")).toHaveText(["1", "2", "3"]);
    await header.click();
    await expect(header).not.toHaveAttribute("aria-sort");
    await grid.getByRole("rowheader", { name: "1", exact: true }).click();
    await grid.getByRole("rowheader", { name: "2", exact: true }).click({ modifiers: ["Shift"] });
    await expect(grid.getByRole("gridcell", { selected: true })).toHaveCount(4);
    await grid.press("Escape");
    await header.click({ modifiers: ["Control"] });
    await expect(grid.getByRole("gridcell", { selected: true })).toHaveCount(3);
    await expect(grid).toBeFocused();
    await expect(header).not.toHaveAttribute("aria-sort");
});

test("sparse selection copies through the keyboard and context menu", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/iframe.html?viewMode=story&id=results-standalone-grid--orders");
    const grid = page.getByRole("grid");
    const east = grid.getByRole("gridcell", { name: "East" });
    await east.click();
    await grid.getByRole("gridcell", { name: "24", exact: true }).click({ modifiers: ["Control"] });
    await grid.press("Control+c");
    await expect(page.getByRole("status")).toHaveText("Copied 2 cells");
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
    expect(await clipboard()).toBe("East\t\n\t24");
    await grid.press("Shift+F10");
    const menu = page.getByRole("menu", { name: "Copy the selected cells" });
    await expect(menu.getByRole("menuitem")).toHaveCount(8);
    await expect(menu).toHaveScreenshot("result-copy-menu.png");
    await expect(menu.getByRole("menuitem", { name: "Copy as SQL INSERT" })).toHaveAttribute(
        "data-uidex-tip",
        /Into table_name/,
    );
    await menu.getByRole("menuitem", { name: "Copy as JSON" }).click();
    await expect(grid).toBeFocused();
    await expect(page.getByRole("status")).toHaveText("Copied 2 rows as JSON");
    expect(JSON.parse(await clipboard())).toEqual([{ region: "East" }, { orders: 24 }]);
    await grid.getByRole("columnheader", { name: "orders", exact: true }).click({ button: "right" });
    await expect(grid.getByRole("gridcell", { selected: true })).toHaveCount(3);
    await menu.getByRole("menuitem", { name: "Copy column", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText("Copied 1 column");
    expect(await clipboard()).toBe("18\n24\n");
    await expect(page.getByRole("status")).toBeEmpty({ timeout: 3500 });
});

test("drag autoscroll and keyboard selection reach virtualized rows", async ({ page }) => {
    await page.goto("/iframe.html?viewMode=story&id=results-standalone-grid--truncated");
    const grid = page.getByRole("grid");
    const region = page.getByRole("region", { name: "Scrollable result rows" });
    await grid.getByRole("button", { name: "orders" }).click();
    await expect(page.getByText("Sorted only the first 80 of 2,400 rows.", { exact: false })).toBeVisible();
    const first = grid.getByRole("gridcell").first();
    await first.hover();
    const bounds = await region.boundingBox();
    if (!bounds) throw new Error("Grid has no scroll viewport");
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height + 40);
    await expect.poll(() => region.evaluate((el) => el.scrollTop)).toBeGreaterThan(400);
    await page.mouse.up();
    await expect(grid.getByRole("gridcell", { selected: true }).first()).toBeVisible();
    await grid.press("Control+ArrowDown");
    const active = await grid.getAttribute("aria-activedescendant");
    if (!active) throw new Error("Grid lost its active cell");
    await expect(grid.locator('[id="' + active + '"]')).toBeInViewport();
    await expect(grid.getByRole("row").last()).toHaveAttribute("aria-rowindex", "81");
});

test("modal keeps the executed SQL target and dismisses menu, selection, then dialog", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openStory(page, "modal--workbench");
    await page.getByRole("button", { name: "Run statement" }).click();
    const grid = page.getByRole("grid");
    await expect(grid).toBeVisible();
    await page.getByRole("textbox").fill("SELECT * FROM a_different_table");
    await grid.getByRole("gridcell", { name: "Aster Studio" }).click({ button: "right" });
    const menu = page.getByRole("menu");
    await expect(menu.getByRole("menuitem", { name: "Copy as SQL INSERT" })).toHaveAttribute(
        "data-uidex-tip",
        "Into sales.customers",
    );
    await menu.getByRole("menuitem").first().press("End");
    await page.keyboard.press("Enter");
    await expect
        .poll(() => page.evaluate(() => navigator.clipboard.readText()))
        .toBe("INSERT INTO sales.customers (name) VALUES ('Aster Studio');");
    await grid.press("Shift+F10");
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(grid).toBeFocused();
    await grid.press("Escape");
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(grid.getByRole("gridcell", { selected: true })).toHaveCount(0);
    await grid.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
});

test("fills the grid, gives wide values more room, and resizes from a body divider", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/iframe.html?viewMode=story&id=results-standalone-grid--long-cell-values");
    const grid = page.getByRole("grid", { name: "Event payloads" });
    const region = page.getByRole("region", { name: "Scrollable result rows" });
    const payload = grid.getByRole("gridcell").nth(1).locator('[data-component="ResultCell"]');
    await expect(payload).toHaveCSS("text-overflow", "ellipsis");
    await expect.poll(() => payload.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    const value = await payload.textContent();
    await payload.click();
    await grid.press("Control+c");
    const expected = JSON.stringify({ message: "Long event description ".repeat(256) });
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
    await expect.poll(clipboard).toBe(expected);
    await page.evaluate(() => navigator.clipboard.writeText(""));
    await payload.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Copy", exact: true }).click();
    await expect.poll(clipboard).toBe(expected);
    const sizes = () =>
        grid.getByRole("columnheader").evaluateAll((headers) => headers.map((h) => h.getBoundingClientRect().width));
    const before = await sizes();
    const [, idWidth = 0, payloadWidth = 0] = before;
    expect(before.reduce((total, width) => total + width, 0)).toBe(await region.evaluate((el) => el.clientWidth));
    expect(payloadWidth).toBeGreaterThan(idWidth);
    await region.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        el.scrollLeft = 0;
    });
    const lastRow = grid.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "100", exact: true }) });
    const lastId = lastRow.getByRole("gridcell").first();
    await expect(lastId).toBeVisible();
    expect(await sizes()).toEqual(before);
    const handle = region.getByRole("separator", { name: "Resize id", exact: true });
    const box = await lastId.boundingBox();
    if (!box) throw new Error("Missing result cell");
    const divider = { x: box.x + box.width - 4, y: box.y + box.height / 2 };
    await page.mouse.move(divider.x, divider.y);
    await page.mouse.down();
    await page.mouse.move(divider.x + 35, divider.y);
    await page.mouse.up();
    await expect.poll(async () => (await sizes())[1]).toBe(idWidth + 35);
    await expect(grid.getByRole("columnheader", { name: "id", exact: true })).not.toHaveAttribute("aria-sort");
    await handle.press("Home");
    expect(await sizes()).toEqual(before);
    await expect(page.getByRole("checkbox", { name: "Trim long values" })).toHaveCount(0);
    const payloadHandle = region.getByRole("separator", { name: "Resize payload", exact: true });
    for (const [index, dividerHandle] of [
        [2, payloadHandle],
        [3, region.getByRole("separator", { name: "Resize source", exact: true })],
    ] as const) {
        const start = await dividerHandle.boundingBox();
        if (!start) throw new Error("Missing divider");
        await page.mouse.move(start.x + 4, divider.y);
        await page.mouse.down();
        await page.mouse.move(start.x + 4 - 24, divider.y, { steps: 4 });
        await page.mouse.up();
        await expect.poll(async () => (await dividerHandle.boundingBox())?.x).toBe(start.x - 24);
        expect((await sizes()).slice(0, index)).toEqual(before.slice(0, index));
        await dividerHandle.press("Home");
        expect(await sizes()).toEqual(before);
    }
    const steps = Math.max(1, Math.ceil((321 - payloadWidth) / 64));
    for (let step = 0; step < steps; step++) await payloadHandle.press("Shift+ArrowRight");
    await expect(payloadHandle).toHaveAttribute("aria-valuenow", String(payloadWidth + steps * 64));
    await payloadHandle.press("Home");
    await region.evaluate((el) => {
        el.scrollTop = 0;
    });
    await expect(payload).toHaveText(value ?? "");
    await expect.poll(() => payload.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
});

test("schema dropdown inherits the palette, cancels and supports keyboard choices", async ({ page }) => {
    await openStory(page, "schema-sidebar--large-mixed-catalog");
    const schema = page.getByRole("combobox", { name: "Schema", exact: true });
    const list = page.getByRole("listbox", { name: "Schema" });
    await schema.click();
    await expect(list).toBeInViewport({ ratio: 1 });
    await expect(list).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(list).toHaveCSS("background-color", "rgb(17, 27, 34)");
    await page.addStyleTag({ content: "main { --uidex-color-selection: #663333; --uidex-color-hover: #422222; }" });
    await expect(list.getByRole("option", { selected: true })).toHaveCSS("background-color", "rgb(102, 51, 51)");
    await list.getByRole("option", { name: "sales" }).hover();
    await expect(list.getByRole("option", { name: "sales" })).toHaveCSS("background-color", "rgb(66, 34, 34)");
    await page.keyboard.press("Escape");
    await expect(list).toBeHidden();
    await expect(schema).toHaveText("All schemas");
    await schema.press("s");
    await page.keyboard.press("Enter");
    await expect(schema).toHaveText("sales");
    await schema.press("ArrowDown");
    await page.keyboard.press("Home");
    await page.keyboard.press("Enter");
    await expect(schema).toHaveText("All schemas");
    await schema.click();
    await page.getByRole("searchbox").click();
    await expect(list).toBeHidden();
});

test("large schemas distinguish relations and overloaded routines", async ({ page }) => {
    await openStory(page, "schema-sidebar--large-mixed-catalog");
    const schema = page.getByRole("combobox", { name: "Schema", exact: true });
    await expect(schema).toHaveText("All schemas");
    await schema.click();
    await page.getByRole("option", { name: "sales", exact: true }).click();
    await expect(page.getByText("3 tables", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "sales" })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Schema analytics" })).toHaveCount(0);
    await schema.click();
    await page.getByRole("option", { name: "analytics", exact: true }).click();
    await expect(page.getByRole("button", { name: "customers", exact: true })).toHaveCount(0);
    const filter = page.getByRole("searchbox", { name: "Filter the objects by name" });
    await filter.fill("activity");
    for (const name of ["Views", "Materialized views", "Foreign tables", "Functions", "Procedures"]) {
        await expect(page.getByRole("region", { name, exact: true })).toBeVisible();
    }
    await expect(page.getByText("activity_count(date, date)", { exact: false })).toBeVisible();
    const signature = "activity_summary_by_region_and_reporting_period(text, date, date)";
    const routine = page.getByText(signature, { exact: true });
    await expect(routine).toHaveCSS("text-overflow", "ellipsis");
    await expect(routine).toHaveCSS("white-space", "nowrap");
    expect(await routine.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await routine.hover();
    await expect(page.getByRole("tooltip")).toContainText(signature);
    await filter.fill("event_partition_160");
    await expect(page.getByRole("button", { name: "event_partition_160", exact: true })).toBeVisible();
    await schema.click();
    await page.getByRole("option", { name: "All schemas", exact: true }).click();
    await filter.clear();
    await expect(page.getByRole("heading", { name: "sales" })).toBeVisible();
});

test("script tabs scroll horizontally to the last result with the keyboard", async ({ page }) => {
    await openStory(page, "results--overflowing-result-tabs");
    const list = page.getByRole("tablist", { name: "Results", exact: true });
    const tabs = list.getByRole("tab");
    await expect(tabs).toHaveCount(32);
    await tabs.first().press("End");
    await expect(tabs.last()).toBeFocused();
    await expect(tabs.last()).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => list.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    await expect(page.getByRole("columnheader", { name: "name", exact: true })).toBeVisible();
});

test("sidebar scripts copy without executing or changing the draft", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openStory(page, "schema-sidebar--browse-tables");
    const table = page.getByRole("button", { name: "customers", exact: true });
    await expect(page.getByRole("button", { name: "Toggle columns for customers" })).toHaveAttribute(
        "aria-expanded",
        "true",
    );
    const editor = page.locator(".cm-content");
    const draft = await editor.textContent();
    for (const [label, sql] of [
        ["Copy SELECT top 100", 'SELECT * FROM "sales"."customers" LIMIT 100;'],
        ["Copy TRUNCATE", 'TRUNCATE TABLE "sales"."customers";'],
        ["Copy DROP", 'DROP TABLE "sales"."customers";'],
        ["Copy CREATE TABLE template", 'CREATE TABLE "sales"."customers" ('],
    ] as const) {
        await table.press("Shift+F10");
        await page.getByRole("menuitem", { name: label, exact: true }).click();
        await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain(sql);
    }
    await expect(editor).toHaveText(draft ?? "");
    await expect(page.locator('[data-component="QueryTimer"]')).toHaveCount(0);
});

test("dragging the sidebar past its minimum closes it and remembers its width", async ({ page }) => {
    await openStory(page, "schema-sidebar--browse-tables");
    const handle = page.getByRole("separator", { name: "Resize the tables" });
    const box = await handle.boundingBox();
    if (!box) throw new Error("Missing sidebar handle");
    const width = await handle.getAttribute("aria-valuenow");
    await page.mouse.move(box.x + 4, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x - 110, box.y + 10);
    await expect(handle).toHaveAttribute("aria-valuenow", "200");
    await page.mouse.move(box.x - 190, box.y + 10);
    await page.mouse.up();
    const bar = page.locator('[data-component="SqlTabBar"]');
    const show = bar.getByRole("button", { name: "Show tables" });
    await show.click();
    await expect(handle).toHaveAttribute("aria-valuenow", width ?? "");
    await bar.getByRole("button", { name: "Hide tables" }).click();
    await expect(handle).toBeHidden();
    await expect(show).toBeFocused();
});

test("table columns slide in and out unless reduced motion is requested", async ({ page }, info) => {
    await openStory(page, "explorer--inline");
    if (info.project.name === "narrow") await page.getByRole("button", { name: "Show tables" }).click();
    const toggle = page.getByRole("button", { name: "Toggle columns for customers" });
    const row = page.locator('[data-component="CatalogRelation"]').filter({ has: toggle });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    for (const open of [true, false]) {
        const heights = await row.evaluate(async (el) => {
            const before = el.clientHeight;
            el.querySelector("button")?.click();
            await new Promise(requestAnimationFrame);
            const transitions = el.getAnimations({ subtree: true });
            await Promise.all(transitions.map((animation) => animation.finished));
            return {
                before,
                after: el.clientHeight,
                slide: transitions.some(
                    (a) => a instanceof CSSTransition && a.transitionProperty === "grid-template-rows",
                ),
            };
        });
        expect(heights.slide).toBe(true);
        expect(heights.after > heights.before).toBe(open);
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    await toggle.click();
    await expect(page.getByRole("list", { name: "Columns of customers" })).toBeVisible();
    expect(await row.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
});

test("editor and grid focus leave panels unoutlined and cell selections visible", async ({ page }) => {
    await openStory(page, "sql-editor--multiple-statements");
    await page.locator(".cm-content").click();
    await expect(page.locator(".cm-editor.cm-focused")).toHaveCSS("outline-style", "none");
    await page.getByRole("button", { name: "Run statement" }).click();
    const cell = page.getByRole("gridcell").first();
    await cell.click();
    await expect(cell).toHaveAttribute("aria-selected", "true");
    await expect(cell).toHaveCSS("outline-style", "none");
    await expect(page.getByRole("grid")).toHaveCSS("outline-style", "none");
    await expect(page.getByRole("region", { name: "Scrollable result rows" })).toHaveCSS("outline-style", "none");
});

test("toolbar tooltips follow hover and keyboard focus without moving focus", async ({ page }) => {
    await openStory(page, "sql-editor--multiple-statements");
    const run = page.getByRole("button", { name: "Run statement" });
    await expect(run).toBeEnabled();
    await run.hover();
    const tooltip = page.getByRole("tooltip");
    await expect(tooltip).toContainText("Shift+Enter");
    await expect(run).toHaveAccessibleDescription(/Shift\+Enter/);
    await tooltip.hover();
    await expect(tooltip).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tooltip).toHaveCount(0);
    await page.mouse.move(1, 1);
    await run.focus();
    await page.keyboard.press("Tab");
    const all = page.getByRole("button", { name: "Run all" });
    await expect(all).toBeFocused();
    await expect(all).toHaveCSS("outline-style", "none");
    await expect(tooltip).toContainText("one transaction");
    await page.keyboard.press("Escape");
    await expect(tooltip).toHaveCount(0);
    await expect(all).toBeFocused();
});

test("clipped result cells do not open a tooltip", async ({ page }) => {
    await page.goto("/iframe.html?viewMode=story&id=results-standalone-grid--long-cell-values");
    const cell = page.getByRole("gridcell").filter({ hasText: "Long event description" }).first();
    await page.clock.install();
    await cell.hover();
    await page.clock.fastForward(500);
    await expect(page.getByRole("tooltip")).toHaveCount(0);
});

test("overlay scrollbars follow hover and drag without resizing the grid", async ({ page }) => {
    await page.goto("/iframe.html?viewMode=story&id=results-standalone-grid--truncated");
    const region = page.getByRole("region", { name: "Scrollable result rows" });
    const bar = region.locator('[data-uidex-scrollbar="vertical"]');
    await expect(region).toHaveCSS("scrollbar-width", "none");
    await expect(bar).toHaveCount(0);
    const size = () => region.evaluate((box) => [box.clientWidth, box.clientHeight]);
    const before = await size();
    await region.hover();
    await expect(bar).toBeVisible();
    expect(await size()).toEqual(before);
    const rect = await bar.boundingBox();
    if (!rect) throw new Error("Missing vertical scrollbar");
    await bar.hover();
    await page.mouse.down();
    await page.mouse.move(rect.x + 3, rect.y + rect.height / 2 + 50);
    await page.mouse.up();
    await expect.poll(() => region.evaluate((box) => box.scrollTop)).toBeGreaterThan(0);
    await page.mouse.move(0, 0);
    await expect(bar).toHaveCount(0);
    expect(await size()).toEqual(before);
    await page.emulateMedia({ forcedColors: "active" });
    await region.hover();
    await expect(region).toHaveCSS("scrollbar-width", "auto");
    await expect(bar).toHaveCount(0);
});

test("horizontal overlay stays inside the tab strip", async ({ page }) => {
    await openStory(page, "results--overflowing-result-tabs");
    const strip = page.getByRole("tablist", { name: "Results", exact: true });
    await strip.hover();
    const bar = strip.locator('[data-uidex-scrollbar="horizontal"]');
    await expect(bar).toBeVisible();
    const start = await bar.boundingBox();
    await strip.evaluate((box) => {
        box.scrollLeft = box.scrollWidth;
    });
    await expect.poll(async () => (await bar.boundingBox())?.x).toBeGreaterThan(start?.x ?? 0);
    await page.mouse.move(0, 0);
    await expect(bar).toHaveCount(0);
});

test.describe("touch scrollbars", () => {
    test.use({ hasTouch: true });
    test("show briefly while scrolling", async ({ page }) => {
        await page.goto("/iframe.html?viewMode=story&id=results-standalone-grid--truncated");
        const region = page.getByRole("region", { name: "Scrollable result rows" });
        const bar = region.locator('[data-uidex-scrollbar="vertical"]');
        await expect(region).toHaveCSS("scrollbar-width", "none");
        await region.evaluate((box) => {
            box.scrollTop = 100;
        });
        await expect(bar).toBeVisible();
        await expect(bar).toHaveCSS("pointer-events", "none");
        await expect(bar).toHaveCount(0);
    });
});

test("explorer settings follow the system and update an open editor and grid", async ({ page }) => {
    await openStory(page, "results--populated-with-null");
    const gear = page.getByRole("button", { name: "Explorer settings" });
    const dialog = page.getByRole("dialog", { name: "Explorer settings" });
    const workspace = page.locator('[data-component="DatabaseExplorerView"]');
    const theme = dialog.getByLabel("Theme");
    await expect(workspace).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(workspace).toHaveCSS("background-color", "rgb(17, 27, 34)");
    await gear.click();
    await expect(theme).toHaveText("System");
    await capture(page, "settings-dark.png");
    await theme.click();
    await page.getByRole("option", { name: "Light", exact: true }).click();
    await expect(workspace).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await dialog.getByLabel("Interface density").click();
    await page.getByRole("option", { name: "Comfortable", exact: true }).click();
    await dialog.getByLabel("Font size").click();
    await page.getByRole("option", { name: "16 px", exact: true }).click();
    await dialog.getByLabel("Indentation").click();
    await page.getByRole("option", { name: "2 spaces", exact: true }).click();
    await dialog.getByLabel("Wrap long lines").uncheck();
    await dialog.getByLabel("Line numbers").uncheck();
    await expect(dialog.getByLabel("Vim cursor trails")).toBeDisabled();
    await dialog.getByLabel("Vim mode").check();
    await expect(dialog.getByLabel("Vim cursor trails")).toBeEnabled();
    await dialog.getByLabel("Row height").click();
    await page.getByRole("option", { name: "32 px", exact: true }).click();
    await dialog.getByLabel("Show NULL as").click();
    await page.getByRole("option", { name: "—", exact: true }).click();
    await dialog.getByRole("button", { name: "Close settings" }).click();
    await expect(gear).toBeFocused();
    await expect(page.locator(".cm-scroller")).toHaveCSS("font-size", "16px");
    await expect(page.locator(".cm-lineNumbers")).toHaveCount(0);
    await expect(page.locator(".cm-lineWrapping")).toHaveCount(0);
    await expect(page.getByRole("combobox", { name: "SQL indentation" })).toHaveText("2 spaces");
    await expect(page.locator('[data-component="SqlTabBar"]')).toHaveCSS("height", "48px");
    await expect(page.getByRole("gridcell", { name: "—" }).first()).toHaveCSS("height", "32px");
    await page.reload();
    await gear.click();
    await expect(theme).toHaveText("Light");
    await expect(dialog.getByLabel("Vim mode")).toBeChecked();
    await dialog.getByRole("button", { name: "Reset to defaults" }).click();
    await expect(theme).toHaveText("System");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.locator(".cm-lineNumbers")).toBeVisible();
});

test("host palette variables survive light and dark preferences", async ({ page }) => {
    await openStory(page, "explorer--inline");
    await page.addStyleTag({ content: "main { --uidex-color-accent: #6932ab; --uidex-color-keyword: #9e47bf; }" });
    const run = page.getByRole("button", { name: "Run statement" });
    await expect(run).toHaveCSS("background-color", "rgb(105, 50, 171)");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(run).toHaveCSS("background-color", "rgb(105, 50, 171)");
    await expect(
        page
            .locator(".cm-line span")
            .filter({ hasText: /^select$/i })
            .first(),
    ).toHaveCSS("color", "rgb(158, 71, 191)");
});
