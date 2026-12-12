// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { DatabaseClient } from "@uidex-kit/client";
import { PROTOCOL_VERSION, requestSchema, type Method, type QueryPage } from "@uidex-kit/protocol";
import { createMemoryTransport } from "@uidex-kit/transport-memory";
import { DatabaseDialog, DatabaseExplorer } from "../src/index.js";
import { createExplorer } from "../src/store.js";
import { statementRanges } from "../src/editor.js";

beforeAll(() => {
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

function fixture() {
    const [transport, server] = createMemoryTransport();
    const client = new DatabaseClient(transport);
    const calls: { method: string; params: unknown }[] = [];
    const pages: QueryPage[] = [];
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
            const results: Record<Method, () => unknown> = {
                initialize: () => ({ version: PROTOCOL_VERSION, sessionId: crypto.randomUUID() }),
                "profiles.list": () => [{ name: "local", modes: ["readOnly", "readWrite"] }],
                "connection.open": () => ({
                    connectionId: crypto.randomUUID(),
                    mode: typeof params === "object" && params && "mode" in params ? params.mode : "readOnly",
                    capabilities: { catalog: true, execute: true },
                }),
                "catalog.list": () => [
                    { schema: "sales", table: "Order Events", column: "id", dataType: "integer", nullable: false },
                ],
                "query.execute": () => ({ queryId: crypto.randomUUID() }),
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
    return { client, server, calls, page, pages, hold, pending };
}
async function started(f: ReturnType<typeof fixture>) {
    const e = createExplorer(f.client, "select 1");
    const cleanup = e.start();
    await waitFor(() => {
        expect(e.store.getState().catalog).toHaveLength(1);
    });
    return { e, cleanup };
}

describe("DatabaseExplorer", () => {
    it("isolates mounted sessions and drafts, supports keyboard execution and virtualizes rows", async () => {
        const a = fixture(),
            b = fixture();
        const user = userEvent.setup();
        const renderA = render(<DatabaseExplorer client={a.client} />);
        const renderB = render(<DatabaseExplorer client={b.client} initialSql="select 2" />);
        const ui = within(renderA.container);
        const table = await ui.findByRole("button", { name: "Order Events" });
        table.focus();
        await user.keyboard("{Enter}");
        const editor = ui.getByRole("textbox", { name: "SQL to run against the database" });
        expect(editor.textContent).toContain('"sales"."Order Events"');
        expect(within(renderB.container).getByRole("textbox").textContent).toContain("select 2");
        editor.focus();
        fireEvent.keyDown(editor, { key: "Enter", code: "Enter", keyCode: 13, ctrlKey: true });
        const result = await ui.findByRole("table", { name: "Result" });
        expect(within(result).getAllByRole("columnheader", { name: "id" })).toHaveLength(2);
        expect(within(result).getAllByRole("row").length).toBeLessThan(25);
        expect(within(result).getByText("null").tagName).toBe("I");
        const scroll = ui.getByRole("region", { name: "Scrollable result rows" });
        fireEvent.scroll(scroll, { target: { scrollTop: 2600 } });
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
    it("holds writes open through paging and bounds retained pages", async () => {
        const f = fixture();
        const { e, cleanup } = await started(f);
        await e.connect("local", "readWrite");
        f.pages.push(...Array.from({ length: 6 }, (_, i) => f.page(i * 100, i === 5)));
        await e.run("update t set n=n+1 returning n");
        expect(e.store.getState().phase).toBe("more");
        await e.connect("local", "readOnly");
        await e.run("update other set n=3");
        expect(f.calls.filter((c) => c.method === "query.execute")).toHaveLength(1);
        for (let i = 2; i <= 6; i++) {
            e.next();
            await waitFor(() => {
                expect(e.store.getState().page).toBe(i);
            });
        }
        expect(e.store.getState().pages.map((p) => p.number)).toEqual([3, 4, 5, 6]);
        expect(e.store.getState().phase).toBe("done");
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
