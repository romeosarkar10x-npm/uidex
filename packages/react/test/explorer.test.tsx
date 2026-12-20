// @vitest-environment jsdom
import { EditorView } from "@codemirror/view";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { DatabaseClient } from "@uidex-kit/client";
import {
    PROTOCOL_VERSION,
    errorResponse,
    requestSchema,
    type AccessMode,
    type RpcError,
    type Method,
    type QueryPage,
} from "@uidex-kit/protocol";
import { createMemoryTransport } from "@uidex-kit/transport-memory";
import { DatabaseDialog, DatabaseExplorer, Results, defaultExplorerSettings, ExplorerSettings } from "../src/index.js";
import { createExplorer } from "../src/store.js";
import { statementRanges } from "../src/components/SqlEditor.js";

beforeAll(() => {
    HTMLElement.prototype.showPopover = function () {
        this.style.display = "block";
    };
    HTMLDialogElement.prototype.showModal = function () {
        this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
        this.open = false;
    };
    Range.prototype.getClientRects = () => document.body.getClientRects();
    Range.prototype.getBoundingClientRect = () => document.body.getBoundingClientRect();
});
afterEach(cleanup);

function fixture(
    profileNames = ["local"],
    capabilities: { schemas?: boolean; execute?: boolean; cancellation?: boolean } = { schemas: true },
    modes: AccessMode[] | Record<string, AccessMode[]> = ["readOnly", "readWrite"],
    openedMode?: AccessMode,
) {
    const [transport, server] = createMemoryTransport();
    const client = new DatabaseClient(transport);
    const calls: { method: string; params: unknown }[] = [];
    const pages: QueryPage[] = [];
    const failures = new Map<string, RpcError>();
    const pending = new Map<string, () => void>();
    const hold = new Set<Method>();
    const page = (n: number, done = true): QueryPage => ({
        columns: [
            { name: "id", typeId: 23 },
            { name: "id", typeId: 25 },
        ],
        rows: Array.from({ length: 100 }, (_, i) => [n + i, i === 0 ? null : "value"]),
        affectedRows: null,
        done,
    });
    server.onMessage((message) => {
        const request = requestSchema.parse(message);
        const { method, params, id } = request;
        calls.push({ method, params });
        function reply() {
            const failure = failures.get(method);
            if (failure) {
                server.send(errorResponse(id, failure.kind, failure.message, failure.rolledBack, failure.position));
                return;
            }
            const results: Record<Method, () => unknown> = {
                initialize: () => ({ version: PROTOCOL_VERSION, sessionId: crypto.randomUUID() }),
                "profiles.list": () =>
                    profileNames.map((name) => ({ name, modes: Array.isArray(modes) ? modes : modes[name] })),
                "connection.open": () => ({
                    connectionId: crypto.randomUUID(),
                    mode:
                        openedMode ??
                        (typeof params === "object" && params && "mode" in params ? params.mode : "readOnly"),
                    capabilities: { catalog: true, execute: true, scripts: true, ...capabilities },
                }),
                "catalog.routines": () => [],
                "catalog.list": () => [
                    {
                        ...(capabilities.schemas ? { schema: "sales" } : {}),
                        table: "Order Events",
                        column: "id",
                        dataType: "integer",
                        nullable: false,
                    },
                ],
                "query.checkSyntax": () => [],
                "query.execute": () => ({ queryId: crypto.randomUUID() }),
                "query.scriptResult": () => [
                    { command: "UPDATE", rowCount: 1, rows: [], columns: [], truncated: false },
                    ...["first", "second"].map((value) => ({
                        command: "SELECT",
                        rowCount: 1,
                        rows: [[value]],
                        columns: [{ name: "label", typeId: 25 }],
                        truncated: false,
                    })),
                ],
                "query.fetch": () => pages.shift() ?? page(0),
                "query.close": () => null,
                "query.cancel": () => null,
                "connection.close": () => null,
            };
            server.send({ jsonrpc: "2.0", id, result: results[method as Method]() });
        }
        if (hold.delete(method as Method)) pending.set(method, reply);
        else reply();
    });
    return { client, server, calls, page, pages, hold, pending, failures };
}
async function started(f: ReturnType<typeof fixture>) {
    const e = createExplorer(f.client, "select 1");
    const cleanup = e.start();
    await waitFor(() => {
        expect(e.store.getState().catalog).toHaveLength(1);
    });
    return { e, cleanup };
}

describe("DatabaseExplorer.Root", () => {
    it("opens Full SQL directly and keeps one session as parts change", async () => {
        const f = fixture(["other", "course"], {}, { other: ["readOnly"], course: ["readOnly", "fullSql"] });
        const layout = (sidebar: boolean) => (
            <DatabaseExplorer.Root client={f.client} mode="fullSql" initialSql="VACUUM items;">
                {sidebar && <DatabaseExplorer.Sidebar />}
                <DatabaseExplorer.Workspace />
            </DatabaseExplorer.Root>
        );
        const view = render(layout(true));
        await screen.findByRole("button", { name: "Order Events" });
        expect(screen.queryByRole("combobox", { name: "Connection" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Explorer settings" })).toBeNull();
        await userEvent.click(screen.getByRole("button", { name: "Hide tables" }));
        await userEvent.click(screen.getByRole("button", { name: "Show tables" }));
        await userEvent.click(screen.getByRole("button", { name: "Run statement" }));
        await screen.findByRole("grid");
        view.rerender(layout(false));
        expect(screen.queryByRole("complementary")).toBeNull();
        expect(screen.queryByRole("button", { name: /^(Show|Hide) tables$/ })).toBeNull();
        expect(screen.getByRole("grid")).toBeTruthy();
        expect(f.calls.filter((c) => c.method === "connection.open")).toEqual([
            { method: "connection.open", params: { profile: "course", mode: "fullSql" } },
        ]);
        view.unmount();
        await waitFor(() => {
            expect(f.calls.filter((c) => c.method === "connection.close")).toHaveLength(1);
        });
    });

    it("limits the bar and custom workspace actions to profiles offering the fixed mode", async () => {
        const f = fixture(["first", "second"], {}, ["readOnly", "readWrite", "fullSql"]);
        render(
            <DatabaseExplorer.Root client={f.client} mode="readWrite">
                <DatabaseExplorer.ConnectionBar showSettingsButton={false} />
                <DatabaseExplorer.Workspace>
                    {(explorer) => (
                        <button onClick={() => void explorer.connect("first", "fullSql")}>Change mode</button>
                    )}
                </DatabaseExplorer.Workspace>
            </DatabaseExplorer.Root>,
        );
        const choice = await screen.findByRole("combobox", { name: "Connection" });
        await waitFor(() => {
            expect(choice.textContent).toContain("first · Read/write");
        });
        await userEvent.click(screen.getByRole("button", { name: "Change mode" }));
        await userEvent.click(choice);
        expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
            "first · Read/write",
            "second · Read/write",
        ]);
        await userEvent.click(screen.getByRole("option", { name: "second · Read/write" }));
        await waitFor(() => {
            expect(choice.textContent).toContain("second · Read/write");
        });
        expect(f.calls.filter((c) => c.method === "connection.open").map((c) => c.params)).toEqual([
            { profile: "first", mode: "readWrite" },
            { profile: "second", mode: "readWrite" },
        ]);
    });

    it("reports an unavailable mode without a bar or a fallback connection", async () => {
        const f = fixture();
        render(
            <DatabaseExplorer.Root client={f.client} mode="fullSql" initialSql="SELECT 1;">
                <DatabaseExplorer.Workspace />
            </DatabaseExplorer.Root>,
        );
        expect((await screen.findByRole("alert")).textContent).toContain("Full SQL is unavailable");
        expect(screen.getByRole("button", { name: "Run statement" }).hasAttribute("disabled")).toBe(true);
        expect(f.calls.some((c) => c.method === "connection.open")).toBe(false);
    });

    it("closes a connection if the server returns a different mode", async () => {
        const f = fixture(["course"], {}, ["readOnly", "fullSql"], "fullSql");
        render(
            <DatabaseExplorer.Root client={f.client} mode="readOnly">
                <DatabaseExplorer.Workspace />
            </DatabaseExplorer.Root>,
        );
        expect((await screen.findByRole("alert")).textContent).toContain("Read-only is unavailable");
        expect(f.calls.filter((c) => c.method === "connection.close")).toHaveLength(1);
        expect(f.calls.some((c) => c.method === "catalog.list")).toBe(false);
    });

    it("replaces the session when the host changes the locked mode", async () => {
        const f = fixture();
        const layout = (mode: AccessMode) => (
            <DatabaseExplorer.Root client={f.client} mode={mode}>
                <DatabaseExplorer.ConnectionBar />
                <DatabaseExplorer.Workspace />
            </DatabaseExplorer.Root>
        );
        const view = render(layout("readOnly"));
        const choice = screen.getByRole("combobox", { name: "Connection" });
        await waitFor(() => {
            expect(choice.textContent).toContain("Read-only");
        });
        view.rerender(layout("readWrite"));
        await waitFor(() => {
            expect(choice.textContent).toContain("Read/write");
        });
        expect(f.calls.filter((c) => c.method.startsWith("connection.")).map((c) => c.method)).toEqual([
            "connection.open",
            "connection.close",
            "connection.open",
        ]);
    });

    it("allows switching from read-only when mode is omitted", async () => {
        const f = fixture();
        render(
            <DatabaseExplorer.Root client={f.client}>
                <DatabaseExplorer.ConnectionBar />
                <DatabaseExplorer.Sidebar />
            </DatabaseExplorer.Root>,
        );
        await screen.findByRole("button", { name: "Order Events" });
        expect(screen.queryByRole("tablist")).toBeNull();
        const choice = screen.getByRole("combobox", { name: "Connection" });
        expect(choice.textContent).toContain("Read-only");
        await userEvent.click(choice);
        await userEvent.click(screen.getByRole("option", { name: "local · Read/write" }));
        await waitFor(() => {
            expect(choice.textContent).toContain("Read/write");
        });
    });
});

describe("DatabaseExplorer", () => {
    it("lets an embedding app own preferences without writing browser settings", async () => {
        const f = fixture();
        const change = vi.fn();
        const settings = { ...defaultExplorerSettings, theme: "dark" as const, indentation: "  " as const };
        const storage = { getItem: vi.fn(), setItem: vi.fn() };
        vi.stubGlobal("localStorage", storage);
        try {
            const root = render(
                <>
                    <ExplorerSettings settings={settings} onSettingsChange={change} />
                    <DatabaseExplorer
                        client={f.client}
                        settings={settings}
                        onSettingsChange={change}
                        showSettingsButton={false}
                    />
                </>,
            );
            await screen.findByRole("button", { name: "Order Events" });
            expect(screen.queryByRole("button", { name: "Explorer settings" })).toBeNull();
            expect(
                root.container
                    .querySelector('[data-component="DatabaseExplorerView"]')
                    ?.getAttribute("data-uidex-theme"),
            ).toBe("dark");
            fireEvent.click(screen.getByLabelText("Theme"));
            fireEvent.click(screen.getByRole("option", { name: "Light" }));
            expect(change).toHaveBeenCalledWith({ ...settings, theme: "light" });
            fireEvent.click(screen.getByLabelText("SQL indentation"));
            fireEvent.click(screen.getByRole("option", { name: "4 spaces" }));
            expect(change).toHaveBeenCalledWith({ ...settings, indentation: "    " });
            expect(storage.setItem).not.toHaveBeenCalled();
            root.unmount();
        } finally {
            vi.unstubAllGlobals();
            f.client.dispose();
        }
    });

    it("keeps existing editor preferences and validates stored settings", () => {
        const stored = new Map([
            ["uidex.sqlEditor.vim", "true"],
            ["uidex.sqlEditor.indentation", "    "],
        ]);
        vi.stubGlobal("localStorage", { getItem: (key: string) => stored.get(key) ?? null });
        try {
            const first = render(<ExplorerSettings />);
            expect(screen.getByLabelText<HTMLInputElement>("Vim mode").checked).toBe(true);
            expect(screen.getByLabelText<HTMLButtonElement>("Indentation").value).toBe("    ");
            first.unmount();
            stored.set("uidex.explorer.settings.v1", JSON.stringify({ theme: "dark", rowHeight: -1, indentation: 42 }));
            const second = render(<ExplorerSettings />);
            expect(screen.getByLabelText<HTMLButtonElement>("Theme").value).toBe("dark");
            expect(screen.getByLabelText<HTMLButtonElement>("Row height").value).toBe("24");
            expect(screen.getByLabelText<HTMLButtonElement>("Indentation").value).toBe("\t");
            second.unmount();
        } finally {
            vi.unstubAllGlobals();
        }
    });
    it("keeps table names as column toggles when execution is unavailable", async () => {
        const f = fixture(["local"], { execute: false });
        render(<DatabaseExplorer client={f.client} />);
        const table = await screen.findByRole("button", { name: "Order Events" });
        await userEvent.click(table);
        expect(table.getAttribute("aria-expanded")).toBe("true");
        expect(screen.getByRole("list", { name: "Columns of Order Events" })).toBeTruthy();
        expect(f.calls.some(({ method }) => method === "query.execute")).toBe(false);
    });

    it.each([{}, { schemas: false }])(
        "browses a flat catalog without a schema selector for %j",
        async (capabilities) => {
            const f = fixture(["local"], capabilities);
            const user = userEvent.setup();
            render(<DatabaseExplorer client={f.client} />);
            const table = await screen.findByRole("button", { name: "Order Events" });
            expect(screen.queryByRole("combobox", { name: "Schema" })).toBeNull();
            expect(screen.queryByRole("region", { name: /^Schema/ })).toBeNull();
            await user.click(table);
            await screen.findByRole("grid");
            expect(f.calls.find((call) => call.method === "query.execute")?.params).toMatchObject({
                sql: 'SELECT * FROM "Order Events" LIMIT 2000;',
            });
        },
    );

    it.each([true, false])("shows Stop according to cancellation=%s in SQL and Data tabs", async (cancellation) => {
        for (const data of [false, true]) {
            const f = fixture(["local"], { schemas: true, cancellation });
            f.hold.add("query.fetch");
            const root = render(<DatabaseExplorer client={f.client} initialSql="select 1;" />);
            const table = await screen.findByRole("button", { name: "Order Events" });
            await userEvent.setup().click(data ? table : screen.getByRole("button", { name: "Run statement" }));
            await waitFor(() => {
                expect(f.pending.has("query.fetch")).toBe(true);
            });
            expect(Boolean(screen.queryByRole("button", { name: "Stop" }))).toBe(cancellation);
            f.pending.get("query.fetch")?.();
            await screen.findByRole("grid");
            root.unmount();
            f.client.dispose();
        }
    });
    it("opens a headerless Data tab and restores its full grid when browsing again", async () => {
        const f = fixture();
        f.pages.push(
            { ...f.page(0, false), rows: f.page(0).rows.slice(0, 12) },
            { ...f.page(12), rows: f.page(12).rows.slice(0, 3) },
        );
        const user = userEvent.setup();
        const root = render(<DatabaseExplorer client={f.client} initialSql="select 42;" />);
        const table = await screen.findByRole("button", { name: "Order Events" });
        expect(screen.getByRole<HTMLButtonElement>("combobox", { name: "Schema" }).value).toBe("sales");
        const initialEditor = EditorView.findFromDOM(screen.getByRole("textbox"));
        if (!initialEditor) throw new Error("Missing SQL editor");
        initialEditor.dispatch({ selection: { anchor: 1, head: 6 } });
        const executions = () => f.calls.filter((call) => call.method === "query.execute");
        f.hold.add("query.fetch");
        await user.click(table);
        await waitFor(() => {
            expect(f.pending.has("query.fetch")).toBe(true);
        });
        expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy();
        f.pending.get("query.fetch")?.();
        expect(
            screen.getByRole("button", { name: "Toggle columns for Order Events" }).getAttribute("aria-expanded"),
        ).toBe("false");
        const grid = await screen.findByRole("grid");
        expect(grid.getAttribute("aria-rowcount")).toBe("16");
        expect(screen.getByText("15 rows returned")).toBeTruthy();
        expect(screen.queryByRole("navigation", { name: "Result pages" })).toBeNull();
        expect(f.calls.filter(({ method }) => method === "query.fetch")).toHaveLength(2);
        const first = screen.getByRole("tab", { name: '"sales"."Order Events" Data', selected: true });
        const sql = 'SELECT * FROM "sales"."Order Events" LIMIT 2000;';
        expect(executions().map(({ params }) => params)).toEqual([expect.objectContaining({ sql })]);

        const scroll = screen.getByRole("region", { name: "Scrollable result rows" });
        fireEvent.scroll(scroll, { target: { scrollTop: 480, scrollLeft: 25 } });
        fireEvent.click(screen.getByRole("tab", { name: "Untitled 1" }));
        const restored = EditorView.findFromDOM(screen.getByRole("textbox"));
        if (!restored) throw new Error("Missing restored SQL editor");
        expect(restored.state.doc.toString()).toBe("select 42;");
        expect(restored.state.selection.main).toMatchObject({ anchor: 1, head: 6 });
        fireEvent.keyDown(table, { key: "F10", shiftKey: true });
        fireEvent.click(screen.getByRole("menuitem", { name: "Browse data" }));
        expect(first.getAttribute("aria-selected")).toBe("true");
        expect(executions()).toHaveLength(1);
        expect(screen.getByRole("region", { name: "Scrollable result rows" }).scrollTop).toBe(480);
        expect(screen.queryByRole("textbox", { name: "SQL to run against the database" })).toBeNull();

        expect(root.container.querySelector('[data-component="DataTab"] header')).toBeNull();
        expect(screen.queryByRole("button", { name: /^(Show SQL|Open as SQL|Open another view|Stop)$/ })).toBeNull();
        expect(screen.queryByText(sql)).toBeNull();
        expect(screen.getByRole("region", { name: "Scrollable result rows" }).scrollLeft).toBe(25);
        fireEvent.click(screen.getByRole("button", { name: "New SQL tab" }));
        expect(screen.getByRole("tab", { name: "Untitled 2", selected: true })).toBeTruthy();
        root.unmount();
        f.client.dispose();
    });

    it("restores mixed tabs by profile and fetches only the Data tab the user selects", async () => {
        let stored = "";
        vi.stubGlobal("localStorage", {
            getItem: () => stored || null,
            setItem: (_key: string, value: string) => {
                stored = value;
            },
        });
        const first = fixture();
        const second = fixture();
        try {
            const e = createExplorer(first.client, "select 42", { draftStorageKey: "mixed" });
            const stop = e.start();
            await waitFor(() => {
                expect(e.store.getState().catalog).toHaveLength(1);
            });
            const table = { schema: "sales", table: "Order Events" };
            const id = e.browseData(table);
            if (id === undefined) throw new Error("Missing Data tab");
            e.renameTab(id, "Orders");
            e.addTab("select 43");
            e.browseData(table, true);
            stop();
            expect(stored).not.toMatch(/connectionId|SELECT \*|scroll|pages/);
            render(<DatabaseExplorer client={second.client} draftStorageKey="mixed" />);
            await screen.findByRole("button", { name: "Order Events" });
            const executions = () => second.calls.filter((c) => c.method === "query.execute");
            expect(executions()).toHaveLength(0);
            expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual([
                "Untitled 1",
                "Orders",
                "Untitled 2",
                '"sales"."Order Events" Data (3)',
            ]);
            expect(screen.getByRole("textbox").textContent).toBe("select 43");
            fireEvent.click(screen.getByRole("tab", { name: "Orders" }));
            await screen.findByRole("grid");
            expect(executions()).toHaveLength(1);
            expect(executions()[0]?.params).toMatchObject({ sql: 'SELECT * FROM "sales"."Order Events" LIMIT 2000;' });
            fireEvent.click(screen.getByRole("tab", { name: "Untitled 1" }));
            fireEvent.contextMenu(screen.getByRole("button", { name: "Order Events" }));
            fireEvent.click(screen.getByRole("menuitem", { name: "Browse data" }));
            expect(screen.getByRole("tab", { name: "Orders", selected: true })).toBeTruthy();
            expect(executions()).toHaveLength(1);
        } finally {
            cleanup();
            first.client.dispose();
            second.client.dispose();
            vi.unstubAllGlobals();
        }
    });

    it("limits recovery to 20 SQL drafts per profile and expires them after a day", async () => {
        const f = fixture(["local", "other"]);
        const { e, cleanup: stop } = await started(f);
        vi.useFakeTimers();
        try {
            const data = e.browseData({ schema: "sales", table: "Order Events" });
            if (data === undefined) throw new Error("Missing data view");
            e.closeTab(data);
            expect(e.store.getState().closed).toEqual([]);
            for (let i = 1; i <= 21; i++) e.addTab("select " + String(i));
            e.closeOtherTabs(1);
            expect(e.store.getState().closed).toHaveLength(20);
            expect(e.store.getState().closed.at(-1)?.sql).toBe("select 2");
            await e.connect("other", "readOnly");
            expect(e.store.getState().closed).toEqual([]);
            await e.connect("local", "readOnly");
            e.reopenTab();
            expect(e.store.getState().draft).toBe("select 21");
            vi.advanceTimersByTime(86400000 - 1);
            expect(e.store.getState().closed).toHaveLength(19);
            vi.advanceTimersByTime(1);
            expect(e.store.getState().closed).toEqual([]);
            e.reopenTab();
            expect(e.store.getState().tabs).toHaveLength(2);
        } finally {
            stop();
            f.client.dispose();
            vi.useRealTimers();
        }
    });

    it("keeps a background query with its editor and restores profile tabs after remounting", async () => {
        const f = fixture();
        const key = "sql-tabs-test";
        const storage = new Map<string, string>();
        vi.stubGlobal("localStorage", {
            getItem: (name: string) => storage.get(name) ?? null,
            setItem: (name: string, sql: string) => storage.set(name, sql),
            removeItem: (name: string) => storage.delete(name),
        });
        const root = render(<DatabaseExplorer client={f.client} initialSql="select 1" draftStorageKey={key} />);
        await screen.findByRole("button", { name: "Order Events" });
        f.hold.add("query.fetch");
        fireEvent.click(screen.getByRole("button", { name: "Run statement" }));
        await waitFor(() => {
            expect(f.pending.has("query.fetch")).toBe(true);
        });
        fireEvent.contextMenu(screen.getByRole("button", { name: "Order Events" }));
        fireEvent.click(screen.getByRole("menuitem", { name: "Open SQL in new tab" }));
        expect(screen.getByRole("tab", { name: "Untitled 2", selected: true })).toBeTruthy();
        const runningTab = screen.getByRole("tab", { name: "Untitled 1" });
        fireEvent.contextMenu(runningTab);
        expect(screen.getByRole("menuitem", { name: "Close tab" }).hasAttribute("disabled")).toBe(true);
        fireEvent.click(screen.getByRole("menuitem", { name: "Rename tab" }));
        const rename = screen.getByRole("textbox", { name: "Tab name" });
        fireEvent.change(rename, { target: { value: "Invoices" } });
        fireEvent.keyDown(rename, { key: "Enter" });
        expect(screen.getByRole("tab", { name: "Untitled 2", selected: true })).toBeTruthy();
        expect(screen.getByText("Invoices is using this connection.")).toBeTruthy();
        fireEvent.keyDown(runningTab, { key: "F10", shiftKey: true });
        fireEvent.click(screen.getByRole("menuitem", { name: "New tab" }));
        fireEvent.contextMenu(screen.getByRole("tab", { name: "Untitled 2" }));
        fireEvent.click(screen.getByRole("menuitem", { name: "Close other tabs" }));
        expect(screen.queryByRole("tab", { name: "Untitled 3" })).toBeNull();
        expect(screen.getByRole("tab", { name: "Untitled 2", selected: true })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Close Invoices" }).hasAttribute("disabled")).toBe(true);
        fireEvent.click(screen.getByRole("button", { name: "Toggle columns for Order Events" }));
        expect(screen.getByRole("button", { name: "Run all" }).hasAttribute("disabled")).toBe(true);
        f.pending.get("query.fetch")?.();
        await waitFor(() => {
            expect(screen.getByRole("button", { name: "Run all" }).hasAttribute("disabled")).toBe(false);
        });
        expect(screen.queryByRole("grid")).toBeNull();
        fireEvent.keyDown(screen.getByRole("tab", { name: "Untitled 2" }), { key: "Home" });
        expect(screen.getByRole("textbox").textContent).toBe("select 1");
        expect(screen.getByRole("grid")).toBeTruthy();
        root.unmount();
        f.client.dispose();
        const second = fixture();
        render(<DatabaseExplorer client={second.client} draftStorageKey={key} />);
        await screen.findByRole("button", { name: "Order Events" });
        expect(screen.getByRole("tab", { selected: true }).textContent).toBe("Invoices");
        fireEvent.click(screen.getByRole("tab", { name: "Untitled 2" }));
        expect(screen.getByRole("textbox").textContent).toContain('"sales"."Order Events"');
        fireEvent.click(screen.getByRole("button", { name: "Close Untitled 2" }));
        expect(screen.getByRole("tab", { name: "Invoices", selected: true })).toBe(document.activeElement);
        expect(screen.queryByRole("tab", { name: "Untitled 2" })).toBeNull();
        fireEvent.keyDown(screen.getByRole("tab", { name: "Invoices" }), { key: "Delete" });
        expect(screen.getAllByRole("tab")).toHaveLength(1);
        expect(EditorView.findFromDOM(screen.getByRole("textbox"))?.state.doc.length).toBe(0);
        expect(screen.getByRole("tab", { selected: true })).toBe(document.activeElement);
        expect(second.calls.filter(({ method }) => method === "connection.open")).toHaveLength(1);
        fireEvent.contextMenu(screen.getByRole("tab", { selected: true }));
        fireEvent.click(screen.getByRole("menuitem", { name: "Reopen closed tab" }));
        expect(screen.getByRole("tab", { name: "Invoices", selected: true })).toBe(document.activeElement);
        expect(screen.getByRole("textbox").textContent).toBe("select 1");
        fireEvent.click(screen.getByRole("button", { name: "Recently closed SQL tabs" }));
        expect(screen.getByRole("menuitem", { name: "Untitled 3" })).toBeTruthy();
        fireEvent.click(screen.getByRole("menuitem", { name: "Untitled 2" }));
        expect(screen.getByRole("textbox").textContent).toContain('"sales"."Order Events"');
        expect(second.calls.some(({ method }) => method === "query.execute")).toBe(false);
        second.client.dispose();
        vi.unstubAllGlobals();
    });
    it("formats a whole draft in one undo step and flushes changes on pagehide and close", async () => {
        const f = fixture();
        const onSqlChange = vi.fn();
        const root = render(
            <DatabaseExplorer client={f.client} initialSql="select id,name from t" onSqlChange={onSqlChange} />,
        );
        const format = await screen.findByRole("button", { name: "Format all" });
        await waitFor(() => {
            expect(format.hasAttribute("disabled")).toBe(false);
        });
        const editor = screen.getByRole("textbox");
        fireEvent.click(format);
        expect(editor.textContent).toBe("SELECT id, name FROM t");
        window.dispatchEvent(new Event("pagehide"));
        expect(onSqlChange.mock.calls).toEqual([["local", false, "SELECT id, name FROM t"]]);
        fireEvent.keyDown(editor, { key: "z", keyCode: 90, ctrlKey: true });
        expect(editor.textContent).toBe("select id,name from t");
        root.unmount();
        expect(onSqlChange.mock.calls).toHaveLength(2);
        expect(onSqlChange).toHaveBeenLastCalledWith("local", false, "select id,name from t");
        f.client.dispose();
    });

    it("formats only the statement at the selection head and preserves surrounding SQL and whitespace", async () => {
        const f = fixture();
        const draft = "  select 'one;two',1;  \n\n  select 2,3  \n  ";
        render(<DatabaseExplorer client={f.client} initialSql={draft} />);
        await screen.findByRole("button", { name: "Order Events" });
        const textbox = screen.getByRole("textbox");
        const editor = EditorView.findFromDOM(textbox);
        if (!editor) throw new Error("Expected a mounted SQL editor");
        const format = screen.getByRole("button", { name: "Format statement" });
        expect(format.hasAttribute("disabled")).toBe(true);
        act(() => {
            editor.dispatch({ selection: { anchor: draft.length, head: draft.indexOf(";") } });
        });
        fireEvent.click(format);
        expect(editor.state.doc.toString()).toBe(draft.replace("select 'one;two',1", "SELECT 'one;two', 1"));
        fireEvent.keyDown(textbox, { key: "z", keyCode: 90, ctrlKey: true });
        expect(editor.state.doc.toString()).toBe(draft);
        act(() => {
            editor.dispatch({ selection: { anchor: draft.length } });
        });
        fireEvent.click(format);
        expect(editor.state.doc.toString()).toBe(draft.replace("select 2,3", "SELECT 2, 3"));
        expect(f.calls.some((call) => call.method === "query.execute")).toBe(false);
        f.client.dispose();
    });

    it("uses the context-clicked statement for copy, format and minify and restores focus on Escape", async () => {
        const f = fixture();
        const sql = "select 1;\nselect   2,3;";
        render(<DatabaseExplorer client={f.client} initialSql={sql} />);
        await screen.findByRole("button", { name: "Order Events" });
        const textbox = screen.getByRole("textbox");
        const editor = EditorView.findFromDOM(textbox);
        if (!editor) throw new Error("Expected a mounted SQL editor");
        const writeText = vi.fn().mockResolvedValue(undefined);
        userEvent.setup();
        vi.spyOn(navigator, "clipboard", "get").mockReturnValue({ writeText } as unknown as Clipboard);
        vi.spyOn(editor, "posAtCoords").mockReturnValue(sql.indexOf("2"));
        const open = () => fireEvent.contextMenu(textbox, { clientX: 32, clientY: 48 });
        open();
        expect(document.activeElement?.textContent).toBe("Copy current SQL");
        fireEvent.click(screen.getByRole("menuitem", { name: "Copy current SQL" }));
        await screen.findByText("Current SQL copied");
        expect(writeText).toHaveBeenCalledWith("select   2,3;");
        open();
        fireEvent.click(screen.getByRole("menuitem", { name: "Minify current SQL" }));
        expect(editor.state.doc.toString()).toBe("select 1;\nselect 2,3;");
        fireEvent.keyDown(textbox, { key: "z", keyCode: 90, ctrlKey: true });
        expect(editor.state.doc.toString()).toBe(sql);
        act(() => {
            editor.dispatch({ selection: { anchor: 0 } });
        });
        fireEvent.keyDown(textbox, { key: "F10", shiftKey: true });
        fireEvent.click(screen.getByRole("menuitem", { name: "Format current SQL" }));
        expect(editor.state.doc.toString()).toBe("SELECT 1;\nselect   2,3;");
        fireEvent.keyDown(textbox, { key: "ContextMenu" });
        fireEvent.keyDown(screen.getByRole("menu"), { key: "End" });
        expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Enable Vim mode" }));
        fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
        expect(document.activeElement).toBe(textbox);
        expect(screen.queryByRole("menu")).toBeNull();
        vi.restoreAllMocks();
        f.client.dispose();
    });

    it("pastes multiline SQL over a clicked selection, handles clipboard denial, and discards stale reads", async () => {
        const f = fixture();
        render(<DatabaseExplorer client={f.client} initialSql="select 1;" />);
        await screen.findByRole("button", { name: "Order Events" });
        const textbox = screen.getByRole("textbox");
        const editor = EditorView.findFromDOM(textbox);
        if (!editor) throw new Error("Expected a mounted SQL editor");
        const readText = vi.fn().mockResolvedValue("first\r\nsecond");
        userEvent.setup();
        vi.spyOn(navigator, "clipboard", "get").mockReturnValue({ readText } as unknown as Clipboard);
        act(() => {
            editor.dispatch({ selection: { anchor: 0, head: 6 } });
        });
        vi.spyOn(editor, "posAtCoords").mockReturnValue(3);
        fireEvent.contextMenu(textbox, { clientX: 12, clientY: 24 });
        fireEvent.click(screen.getByRole("menuitem", { name: "Paste" }));
        await waitFor(() => {
            expect(editor.state.doc.toString()).toBe("first\nsecond 1;");
        });
        act(() => {
            editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: "" } });
        });
        const pastePlain = () => {
            fireEvent.keyDown(textbox, { key: "F10", shiftKey: true });
            fireEvent.click(screen.getByRole("menuitem", { name: "Paste as plain text" }));
        };
        pastePlain();
        await waitFor(() => {
            expect(editor.state.doc.toString()).toBe("first\nsecond");
        });
        readText.mockRejectedValueOnce(new Error("denied"));
        pastePlain();
        await screen.findByText(/Press Ctrl\+V to paste/);
        expect(document.activeElement).toBe(textbox);
        let finish!: (value: string) => void;
        readText.mockReturnValueOnce(
            new Promise<string>((resolve) => {
                finish = resolve;
            }),
        );
        pastePlain();
        await act(async () => {
            editor.dispatch({ changes: { from: 0, insert: "new " } });
            finish("stale");
            await Promise.resolve();
        });
        expect(editor.state.doc.toString()).toBe("new first\nsecond");
        readText.mockReturnValueOnce(
            new Promise<string>((resolve) => {
                finish = resolve;
            }),
        );
        pastePlain();
        fireEvent.click(screen.getByRole("button", { name: "New SQL tab" }));
        await act(async () => {
            finish("stale tab");
            await Promise.resolve();
        });
        expect(EditorView.findFromDOM(screen.getByRole("textbox"))?.state.doc.toString()).toBe("");
        fireEvent.click(screen.getByRole("tab", { name: "Untitled 1" }));
        expect(EditorView.findFromDOM(screen.getByRole("textbox"))?.state.doc.toString()).toBe("new first\nsecond");
        vi.restoreAllMocks();
        f.client.dispose();
    });

    it("saves before switching profiles and keeps undo inside the current database", async () => {
        const f = fixture(["first", "second"]);
        const onSqlChange = vi.fn();
        const root = render(<DatabaseExplorer client={f.client} initialSql="select 1" onSqlChange={onSqlChange} />);
        await screen.findByRole("button", { name: "Order Events" });
        fireEvent.click(screen.getByRole("button", { name: "Format all" }));
        const choice = screen.getByRole("combobox", { name: "Connection" });
        await userEvent.click(choice);
        await userEvent.click(screen.getByRole("option", { name: "second · Read-only" }));
        await waitFor(() => {
            expect((choice as HTMLButtonElement).value).toBe("2");
        });
        expect(onSqlChange).toHaveBeenCalledWith("first", false, "SELECT 1");
        const editor = screen.getByRole("textbox", { name: "SQL to run against the database" });
        fireEvent.keyDown(editor, { key: "z", keyCode: 90, ctrlKey: true });
        expect(editor.textContent).toBe("select 1");
        await userEvent.click(choice);
        await userEvent.click(screen.getByRole("option", { name: "first · Read-only" }));
        await waitFor(() => {
            expect((choice as HTMLButtonElement).value).toBe("0");
        });
        expect(screen.getByRole("textbox", { name: "SQL to run against the database" }).textContent).toBe("SELECT 1");
        root.unmount();
        f.client.dispose();
    });

    it("keeps a failed format and its message intact when expanding a table", async () => {
        const f = fixture();
        render(<DatabaseExplorer client={f.client} initialSql="SELEC FROM (" />);
        const table = await screen.findByRole("button", { name: "Toggle columns for Order Events" });
        fireEvent.click(screen.getByRole("button", { name: "Format all" }));
        expect(screen.getByRole("alert").textContent).toContain("Couldn't format");
        expect(screen.getByRole("textbox").textContent).toBe("SELEC FROM (");
        fireEvent.click(table);
        expect(screen.getByRole("alert").textContent).toContain("Couldn't format");
        expect(screen.getByRole("textbox").textContent).toBe("SELEC FROM (");
        f.client.dispose();
    });

    it("runs a query from a custom panel using the built-in results component", async () => {
        const { client } = fixture();
        render(
            <DatabaseExplorer client={client}>
                {(explorer) => (
                    <>
                        <button onClick={() => void explorer.run("SELECT 1")}>Preview rows</button>
                        <Results explorer={explorer} />
                    </>
                )}
            </DatabaseExplorer>,
        );
        await screen.findByRole("button", { name: "Order Events" });
        await userEvent.click(screen.getByRole("button", { name: "Preview rows" }));
        const table = await screen.findByRole("grid", { name: "Result" });
        expect(table.closest('[data-component="ResultGrid"] [data-component="ResultTable"]')).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Run statement" })).toBeNull();
    });

    it("isolates mounted sessions and drafts, supports keyboard execution and virtualizes rows", async () => {
        const a = fixture(),
            b = fixture();
        const user = userEvent.setup();
        const renderA = render(<DatabaseExplorer client={a.client} />);
        const renderB = render(<DatabaseExplorer client={b.client} initialSql="select 2" />);
        const ui = within(renderA.container);
        const table = await ui.findByRole("button", { name: "Toggle columns for Order Events" });
        table.focus();
        await user.keyboard("{Enter}");
        expect(table.getAttribute("aria-expanded")).toBe("true");
        fireEvent.contextMenu(table);
        fireEvent.click(ui.getByRole("menuitem", { name: "Open SQL in new tab" }));
        const editor = ui.getByRole("textbox", { name: "SQL to run against the database" });
        expect(editor.textContent).toContain('"sales"."Order Events"');
        expect(within(renderB.container).getByRole("textbox").textContent).toContain("select 2");
        editor.focus();
        fireEvent.keyDown(editor, { key: "Enter", code: "Enter", keyCode: 13, ctrlKey: true });
        const result = await ui.findByRole("grid", { name: "Result" });
        expect(within(result).getAllByRole("columnheader", { name: "id" })).toHaveLength(2);
        expect(within(result).getAllByRole("row").length).toBeLessThan(25);
        expect(within(result).getByText("null").tagName).toBe("I");
        const scroll = ui.getByRole("region", { name: "Scrollable result rows" });
        fireEvent.scroll(scroll, { target: { scrollTop: 80 * 24 } });
        expect(within(result).getByRole("rowheader", { name: "85" })).toBeTruthy();
        expect(b.calls.some((c) => c.method === "query.execute")).toBe(false);
        renderA.unmount();
        await waitFor(() => {
            expect(a.calls.some((c) => c.method === "connection.close")).toBe(true);
        });
        expect(b.calls.some((c) => c.method === "connection.close")).toBe(false);
        renderB.unmount();
        a.client.dispose();
        b.client.dispose();
    });
    it("runs the statement at the caret and lets the keyboard stop it during execution", async () => {
        const f = fixture();
        f.hold.add("query.execute");
        const user = userEvent.setup();
        const root = render(<DatabaseExplorer client={f.client} initialSql="SELECT 1; SELECT 2;" />);
        const editor = await screen.findByRole("textbox", { name: "SQL to run against the database" });
        await waitFor(() => {
            expect(editor.getAttribute("aria-disabled")).toBe("false");
        });
        editor.focus();
        fireEvent.keyDown(editor, { key: "End", keyCode: 35, ctrlKey: true });
        fireEvent.keyDown(editor, { key: "Enter", keyCode: 13, ctrlKey: true });
        const stop = await screen.findByRole("button", { name: "Stop" });
        expect(f.calls.find((c) => c.method === "query.execute")?.params).toMatchObject({ sql: "SELECT 2;" });
        stop.focus();
        await user.keyboard("{Enter}");
        f.pending.get("query.execute")?.();
        await screen.findByText("Stopped. What the database had kept is still there.");
        expect(f.calls.some((c) => c.method === "query.cancel")).toBe(true);
        root.unmount();
        f.client.dispose();
    });
    it("shows the whole-editor position when the current statement fails", async () => {
        const f = fixture();
        f.failures.set("query.fetch", { kind: "database", message: "column does not exist", position: 8 });
        const root = render(<DatabaseExplorer client={f.client} initialSql={"SELECT '😀';\nSELECT missing_column;"} />);
        const editor = await screen.findByRole("textbox", { name: "SQL to run against the database" });
        await waitFor(() => {
            expect(editor.getAttribute("aria-disabled")).toBe("false");
        });
        editor.focus();
        fireEvent.keyDown(editor, { key: "End", keyCode: 35, ctrlKey: true });
        fireEvent.keyDown(editor, { key: "Enter", keyCode: 13, ctrlKey: true });
        expect((await screen.findByRole("alert")).textContent).toContain("At character 20 of the SQL.");
        root.unmount();
        f.client.dispose();
    });
    it("shows only total time when a driver omits the timing capability", async () => {
        const f = fixture();
        f.pages.push({ ...f.page(0), databaseMs: 42 });
        const root = render(<DatabaseExplorer client={f.client} initialSql="SELECT 1" />);
        const button = await screen.findByRole("button", { name: "Run statement" });
        await waitFor(() => {
            expect(button.hasAttribute("disabled")).toBe(false);
        });
        fireEvent.click(button);
        const total = await screen.findByText(/^Total /);
        expect(total.textContent).not.toContain("DB");
        expect(document.querySelector('[data-uidex-tip="Statement duration measured by the database"]')).toBeNull();
        root.unmount();
        f.client.dispose();
    });
    it("blocks execution while the catalog reports busy and resumes after a successful refresh", async () => {
        const f = fixture();
        const { e, cleanup } = await started(f);
        f.failures.set("catalog.list", { kind: "busy", message: "Database busy" });
        await e.refresh();
        await e.run("SELECT 1");
        expect(f.calls.some((c) => c.method === "query.execute")).toBe(false);
        f.failures.delete("catalog.list");
        await e.refresh();
        await e.run("SELECT 1");
        expect(e.store.getState().runCount).toBe(1);
        cleanup();
        f.client.dispose();
    });
    it.each(["inline", "modal"])("runs a whole script and navigates its statement results in %s", async (surface) => {
        const f = fixture();
        const initialSql = "UPDATE t SET n=1; SELECT 'first'; SELECT 'second';";
        const props = { client: f.client, initialSql };
        const root = render(
            surface === "modal" ? (
                <DatabaseDialog {...props} open onClose={() => {}} />
            ) : (
                <DatabaseExplorer {...props} />
            ),
        );
        const runAll = await screen.findByRole("button", { name: "Run all" });
        await waitFor(() => {
            expect(runAll.hasAttribute("disabled")).toBe(false);
        });
        if (surface === "modal") fireEvent.click(runAll);
        else
            fireEvent.keyDown(screen.getByRole("textbox"), {
                key: "Enter",
                keyCode: 13,
                ctrlKey: true,
                shiftKey: true,
            });
        const resultTabs = within(await screen.findByRole("tablist", { name: "Results" }));
        const tabs = resultTabs.getAllByRole("tab");
        expect(tabs.map((t) => t.textContent)).toEqual(["2 · SELECT 1", "3 · SELECT 1"]);
        expect(screen.queryByRole("list", { name: "Statements" })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Statements (3)" }));
        expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toContain("UPDATE · 1 row");
        expect(screen.getByRole("gridcell", { name: "first" })).toBeTruthy();
        fireEvent.keyDown(resultTabs.getByRole("tab", { selected: true }), { key: "ArrowRight" });
        expect(screen.getByRole("gridcell", { name: "second" })).toBeTruthy();
        expect(f.calls.filter((c) => c.method === "query.execute").map((c) => c.params)).toEqual([
            expect.objectContaining({ sql: initialSql, script: true }),
        ]);
        root.unmount();
        f.client.dispose();
    });
    it("reports confirmed rollback and preserves an unknown write outcome on disconnect", async () => {
        const f = fixture();
        const root = render(<DatabaseExplorer client={f.client} initialSql="UPDATE t SET n=1; SELECT 1/0;" />);
        const choice = await screen.findByRole("combobox", { name: "Connection" });
        await waitFor(() => {
            expect(choice.hasAttribute("disabled")).toBe(false);
        });
        await userEvent.click(choice);
        await userEvent.click(screen.getByRole("option", { name: "local · Read/write" }));
        await waitFor(() => {
            expect((choice as HTMLButtonElement).value).toBe("1");
        });
        f.failures.set("query.scriptResult", {
            kind: "database",
            message: "Statement 2: division by zero",
            rolledBack: true,
        });
        fireEvent.click(screen.getByRole("button", { name: "Run all" }));
        expect((await screen.findByRole("alert")).textContent).toContain("The transaction was rolled back.");
        f.failures.clear();
        f.hold.add("query.scriptResult");
        fireEvent.click(screen.getByRole("button", { name: "Run all" }));
        await waitFor(() => {
            expect(f.pending.has("query.scriptResult")).toBe(true);
        });
        f.server.close();
        const alert = await screen.findByRole("alert");
        expect(alert.textContent).toContain("Inspect the database before retrying");
        expect(alert.textContent).not.toContain("rolled back");
        root.unmount();
    });
    it("offers Full SQL when authorized and protects a pending write on disconnect", async () => {
        const f = fixture(["course"], {}, ["readOnly", "fullSql"]);
        render(<DatabaseExplorer client={f.client} initialSql="VACUUM items;" />);
        const choice = await screen.findByRole("combobox", { name: "Connection" });
        await waitFor(() => {
            expect(choice.textContent).toContain("Read-only");
        });
        await userEvent.click(choice);
        expect(screen.queryByRole("option", { name: "course · Read/write" })).toBeNull();
        await userEvent.click(screen.getByRole("option", { name: "course · Full SQL" }));
        await waitFor(() => {
            expect(choice.textContent).toContain("Full SQL");
        });
        expect(screen.getByRole("button", { name: "Run all" }).getAttribute("data-uidex-tip")).toContain(
            "Earlier changes may persist",
        );
        f.hold.add("query.execute");
        fireEvent.click(screen.getByRole("button", { name: "Run statement" }));
        await waitFor(() => {
            expect(f.pending.has("query.execute")).toBe(true);
        });
        expect(choice.hasAttribute("disabled")).toBe(true);
        f.server.close();
        expect((await screen.findByRole("alert")).textContent).toContain("Inspect the database before retrying");
    });
    it("discards an old connection's fetch response", async () => {
        const f = fixture();
        const { e, cleanup } = await started(f);
        f.hold.add("query.fetch");
        const running = e.run("select 1");
        await waitFor(() => {
            expect(f.pending.has("query.fetch")).toBe(true);
        });
        await e.connect("local", "readWrite");
        f.pending.get("query.fetch")?.();
        await running;
        expect(e.store.getState().pages).toHaveLength(0);
        expect(e.store.getState().connection?.mode).toBe("readWrite");
        cleanup();
        f.client.dispose();
    });
    it("releases the editor after a write and bounds retained pages", async () => {
        const f = fixture();
        const { e, cleanup } = await started(f);
        await e.connect("local", "readWrite");
        f.pages.push(...Array.from({ length: 6 }, (_, i) => f.page(i * 100, i === 5)));
        await e.run("update t set n=n+1 returning n");
        expect(e.store.getState().phase).toBe("more");
        expect(e.store.getState().runningTab).toBeNull();
        for (let i = 2; i <= 6; i++) {
            await e.next();
            await waitFor(() => {
                expect(e.store.getState().page).toBe(i);
            });
        }
        expect(e.store.getState().pages.map((p) => p.number)).toEqual([3, 4, 5, 6]);
        expect(e.store.getState().phase).toBe("done");
        cleanup();
        f.client.dispose();
    });
    it("runs a new query while an old result page is in flight", async () => {
        const f = fixture();
        const { e, cleanup } = await started(f);
        f.pages.push(f.page(0, false));
        await e.run("select old_rows");
        const firstHandle = f.calls.find((c) => c.method === "query.fetch")?.params;
        f.hold.add("query.fetch");
        const previousPage = e.next();
        await waitFor(() => {
            expect(f.pending.has("query.fetch")).toBe(true);
        });
        f.pages.push(f.page(900));
        await e.run("select new_rows");
        f.pending.get("query.fetch")?.();
        await previousPage;
        expect(e.store.getState().phase).toBe("done");
        expect(e.store.getState().pages[0]?.data.rows[0]?.[0]).toBe(900);
        const close = f.calls.find((c) => c.method === "query.close");
        expect(close).toBeDefined();
        expect(firstHandle).toEqual({ ...(close?.params as object), limit: 100 });
        expect(f.calls.some((c) => c.method === "query.cancel")).toBe(false);
        cleanup();
        f.client.dispose();
    });
    it("stops an execution before its handle arrives and avoids starting its fetch", async () => {
        const f = fixture();
        const { e, cleanup } = await started(f);
        f.hold.add("query.execute");
        const running = e.run("select 1");
        await e.stop();
        await waitFor(() => {
            expect(f.pending.has("query.execute")).toBe(true);
        });
        f.pending.get("query.execute")?.();
        await running;
        expect(e.store.getState().phase).toBe("stopped");
        expect(f.calls.some((c) => c.method === "query.fetch")).toBe(false);
        cleanup();
        f.client.dispose();
    });
    it("preserves uncertainty on disconnect and honors a final acknowledgement racing with Stop", async () => {
        const f = fixture();
        const { e, cleanup } = await started(f);
        await e.connect("local", "readWrite");
        f.hold.add("query.fetch");
        const run = e.run("update t set n=5");
        await waitFor(() => {
            expect(f.pending.has("query.fetch")).toBe(true);
        });
        await e.stop();
        f.pending.get("query.fetch")?.();
        await run;
        expect(e.store.getState().phase).toBe("done");
        f.pending.clear();
        f.hold.add("query.fetch");
        const second = e.run("update t set n=6");
        await waitFor(() => {
            expect(f.pending.has("query.fetch")).toBe(true);
        });
        f.server.close();
        await second;
        expect(e.store.getState().problem?.kind).toBe("outcomeUnknown");
        expect(e.store.getState().connection).toBeNull();
        cleanup();
    });
    it("gates unsupported dialogs before initializing a client", () => {
        const f = fixture();
        const close = vi.fn();
        const dialog = render(
            <DatabaseDialog
                client={f.client}
                open
                onClose={close}
                support={{ ok: false, reason: "Database unavailable here" }}
            />,
        );
        expect(screen.getByRole("alert").textContent).toBe("Database unavailable here");
        fireEvent.click(screen.getByRole("button", { name: "Close" }));
        expect(close).toHaveBeenCalledOnce();
        expect(f.calls).toHaveLength(0);
        dialog.unmount();
        vi.restoreAllMocks();
        f.client.dispose();
    });
    it("locates PostgreSQL statements across quoted and commented semicolons", () => {
        const sql = "-- before;\n select ';', $$a;b$$, \"A;B\"; /* ; */ select 2; ;";
        expect(statementRanges(sql).map((r) => sql.slice(r.from, r.to))).toEqual([
            "select ';', $$a;b$$, \"A;B\";",
            "select 2;",
        ]);
    });
});
