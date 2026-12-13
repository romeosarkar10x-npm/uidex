import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { expect, test, type Page } from "@playwright/test";
import { startPostgres } from "../../../packages/driver-postgres/test/fixture.js";

let postgres: Awaited<ReturnType<typeof startPostgres>>;
let closePostgres: (() => Promise<void>) | undefined;
let dataDir: string;
let host: ChildProcess | undefined;

async function startHost() {
    const child = spawn(process.execPath, ["host.ts"], {
        cwd: new URL("../", import.meta.url),
        env: { ...process.env, UIDEX_PORT: "0", UIDEX_DATA_DIR: dataDir },
        stdio: ["ignore", "pipe", "inherit"],
    });
    host = child;
    const lines = createInterface({ input: child.stdout });
    for await (const line of lines) {
        if (line.startsWith("Listening at ")) return line.slice("Listening at ".length);
    }
    throw new Error("The web host exited before reporting its listening address.");
}

async function stopHost() {
    if (!host || host.exitCode !== null || host.signalCode !== null) return;
    const exited = once(host, "exit");
    host.kill("SIGTERM");
    await exited;
}

test.beforeAll(async () => {
    dataDir = await mkdtemp(join(tmpdir(), "uidex-web-journey-"));
    postgres = await startPostgres();
    closePostgres = () => postgres.close();
});

test.afterAll(async () => {
    try {
        await stopHost();
    } finally {
        await Promise.all([closePostgres?.(), dataDir && rm(dataDir, { recursive: true, force: true })]);
    }
});

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function saveProfile(page: Page, name: string, config: typeof postgres.reader, remember: boolean) {
    await button(page, "New connection").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name", { exact: true }).fill(name);
    await dialog.getByLabel("Host", { exact: true }).fill(config.host);
    await dialog.getByLabel("Port", { exact: true }).fill(String(config.port));
    await dialog.getByLabel("Database", { exact: true }).fill(config.database);
    await dialog.getByLabel("Username", { exact: true }).fill(config.user);
    await dialog.getByLabel("Password", { exact: true }).fill(config.password);
    await dialog.getByLabel("Remember password on this computer").setChecked(remember);
    await button(page, "Test connection").click();
    await expect(dialog.getByText("Connection successful.", { exact: true })).toBeVisible();
    await button(page, "Save connection").click();
    await expect(dialog).toBeHidden();
}

async function queryIdentity(page: Page, role: string, marker: string) {
    const editor = page.getByRole("textbox", { name: "SQL to run against the database" });
    await editor.fill(`SELECT current_database(), current_user, '${marker}' AS marker`);
    await editor.press("Control+Enter");
    for (const value of [marker, "postgres", role]) {
        await expect(page.getByRole("gridcell", { name: value, exact: true })).toBeVisible();
    }
}

test("saved connections survive a host restart and a failed switch preserves the running session", async ({ page }) => {
    await page.goto(await startHost());
    await saveProfile(page, "Library writer", postgres.writer, true);
    await saveProfile(page, "Library reader", postgres.reader, false);

    await page.goto("about:blank");
    await stopHost();
    await page.goto(await startHost());
    await page.getByRole("button", { name: /Library writer/ }).click();
    await button(page, "Connect").click();
    await queryIdentity(page, postgres.writer.user, "before switch");

    await button(page, "Connections").click();
    await page.getByRole("button", { name: /Library reader/ }).click();
    await button(page, "Connect").click();
    const prompt = page.getByRole("dialog");
    const password = prompt.getByLabel("Password", { exact: true });
    await expect(password).toHaveValue("");
    await password.fill("incorrect");
    await prompt.getByRole("button", { name: "Connect", exact: true }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await button(page, "Cancel").click();
    await button(page, "Back to workspace").click();
    await queryIdentity(page, postgres.writer.user, "after failed switch");

    await button(page, "Connections").click();
    await page.getByRole("button", { name: /Library reader/ }).click();
    await button(page, "Connect").click();
    await password.fill(postgres.reader.password);
    await prompt.getByRole("button", { name: "Connect", exact: true }).click();
    await queryIdentity(page, postgres.reader.user, "after successful switch");
    const editor = page.getByRole("textbox", { name: "SQL to run against the database" });
    await editor.fill("SELECT generate_series(1, 100) AS n");
    await editor.press("Control+Enter");
    await expect(page.getByText("100 rows returned")).toBeVisible();
    await expect(button(page, "Run statement")).toBeVisible();
    await expect(button(page, "Stop")).toHaveCount(0);

    await editor.fill("SELECT generate_series(1, 101) AS n");
    await editor.press("Control+Enter");
    await expect(page.getByText("More results available", { exact: true })).toBeVisible();
    await expect(button(page, "Stop")).toHaveCount(0);
    await expect(button(page, "Close remaining results")).toBeVisible();
    await button(page, "Next page").click();
    await expect(page.getByRole("gridcell", { name: "101", exact: true })).toBeVisible();
    await expect(page.getByText(/^Took /)).toBeVisible();
});
