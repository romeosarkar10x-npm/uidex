import type { DatabaseClient } from "@uidex-kit/client";
import type { AccessMode, CatalogColumn, Params, QueryPage, Reply, RpcError } from "@uidex-kit/protocol";
import { createStore } from "zustand/vanilla";

type Connection = Reply<"connection.open">;
interface Page {
    number: number;
    offset: number;
    data: QueryPage;
}
interface State {
    profiles: Reply<"profiles.list">;
    connecting: boolean;
    disconnected: boolean;
    connection: Connection | null;
    profile: string;
    catalog: CatalogColumn[];
    refreshing: boolean;
    catalogError: string;
    notice: string;
    problem: RpcError | null;
    draft: string;
    executedSql: string;
    phase: "idle" | "executing" | "fetching" | "more" | "stopping" | "done" | "stopped" | "failed";
    started: number | null;
    elapsed: number | null;
    statements: Reply<"query.scriptResult"> | null;
    pages: Page[];
    page: number;
}

interface Execution {
    connection: Connection;
    handle: Params<"query.close"> | null;
    fetching: boolean;
    stopping: boolean;
    cancelled: boolean;
}

const initialQuery = {
    executedSql: "",
    phase: "idle",
    started: null,
    elapsed: null,
    pages: [],
    page: 0,
    problem: null,
    statements: null,
} as const;

export function createExplorer(client: DatabaseClient, initialSql: string) {
    const initial = (): State => ({
        ...initialQuery,
        pages: [],
        profiles: [],
        connecting: true,
        disconnected: false,
        connection: null,
        profile: "",
        catalog: [],
        refreshing: false,
        catalogError: "",
        notice: "",
        draft: initialSql,
    });
    const store = createStore<State>(initial);
    const get = store.getState;
    const set = store.setState;
    let generation = 0;
    let active: Execution | null = null;

    function finish(phase: "done" | "failed" | "stopped", problem: RpcError | null = null) {
        active = null;
        set({ phase, problem, elapsed: performance.now() - (get().started ?? performance.now()) });
    }

    async function refresh() {
        const connection = get().connection;
        if (!connection?.capabilities.catalog || get().refreshing) return;
        set({ refreshing: true, catalogError: "" });
        const result = await client.request("catalog.list", { connectionId: connection.connectionId });
        if (connection !== get().connection) return;
        set({
            refreshing: false,
            catalog: result.isOk() ? result.value : [],
            catalogError: result.isErr() ? result.error.message : "",
        });
    }

    async function connect(profile: string, mode: AccessMode) {
        if (get().disconnected || active?.connection.mode === "readWrite" || (get().connecting && get().profile))
            return;
        const version = ++generation;
        const previous = get().connection;
        active = null;
        set({
            ...initialQuery,
            pages: [],
            profile,
            connecting: true,
            connection: null,
            catalog: [],
            refreshing: false,
            catalogError: "",
            notice: "",
        });
        const opened = await client.request("connection.open", { profile, mode });
        if (version !== generation) {
            const abandoned = opened.isOk() ? opened.value : previous;
            if (abandoned) void client.request("connection.close", { connectionId: abandoned.connectionId });
            return;
        }
        if (opened.isErr()) {
            if (previous) void client.request("connection.close", { connectionId: previous.connectionId });
            set({ connecting: false, problem: opened.error });
            return;
        }
        set({ connection: opened.value, connecting: false });
        await refresh();
    }

    function start() {
        const version = ++generation;
        set(initial());
        const offNotice = client.subscribe(({ params }) => {
            set({ notice: params.message });
        });
        const offDisconnect = client.onDisconnect(() => {
            ++generation;
            const unknown =
                get().problem?.kind === "outcomeUnknown" ||
                (active?.fetching && active.connection.mode === "readWrite");
            finish(
                "failed",
                unknown
                    ? {
                          kind: "outcomeUnknown",
                          message: "Write acknowledgement unavailable. Inspect the database before retrying.",
                      }
                    : { kind: "disconnect", message: "Disconnected from the database." },
            );
            set({ connection: null, disconnected: true, connecting: false, refreshing: false, catalog: [] });
        });
        void (async () => {
            const result = await client.initialize().andThen(() => client.request("profiles.list", {}));
            if (generation !== version) return;
            if (result.isErr()) {
                set({ connecting: false, problem: result.error });
                return;
            }
            set({ profiles: result.value, connecting: false });
            const first = result.value.find((p) => p.modes.includes("readOnly"));
            if (first) await connect(first.name, "readOnly");
        })();
        return () => {
            ++generation;
            offNotice();
            offDisconnect();
            const connection = get().connection;
            active = null;
            set({ connection: null });
            if (connection) void client.request("connection.close", { connectionId: connection.connectionId });
        };
    }

    async function fetchPage() {
        const run = active;
        if (!run?.handle || run.fetching || run.stopping) return;
        run.fetching = true;
        set({ phase: "fetching" });
        const result = await client.request("query.fetch", { ...run.handle, limit: 100 });
        if (active !== run) return;
        run.fetching = false;
        if (result.isErr()) {
            void client.request("query.close", run.handle);
            if (result.error.kind === "cancellation") finish("stopped");
            else finish("failed", result.error);
            return;
        }
        const last = get().pages.at(-1);
        const page: Page = {
            number: (last?.number ?? 0) + 1,
            offset: (last?.offset ?? 0) + (last?.data.rows.length ?? 0),
            data: result.value,
        };
        set({ pages: [...get().pages.slice(-3), page], page: page.number });
        if (page.data.done) {
            finish("done");
            void refresh();
        } else if (run.cancelled) finish("stopped");
        else if (get().phase !== "stopping") set({ phase: "more" });
    }

    async function stop() {
        const run = active;
        if (!run || run.stopping) return;
        run.stopping = true;
        set({ phase: "stopping" });
        if (!run.handle) return;
        const result = await client.request("query.cancel", run.handle);
        if (active !== run) return;
        if (run.fetching) {
            // A final fetch can win a cancellation race. Its acknowledgement decides the outcome.
            run.cancelled = result.isOk();
            if (result.isErr()) {
                run.stopping = false;
                set({ phase: "fetching", notice: result.error.message });
            }
            return;
        }
        if (result.isErr()) finish("failed", result.error);
        else finish("stopped");
    }

    async function run(sql: string, script = false) {
        const connection = get().connection;
        if (!connection?.capabilities.execute || (script && !connection.capabilities.scripts) || active || !sql.trim())
            return;
        const execution: Execution = { connection, handle: null, fetching: false, stopping: false, cancelled: false };
        active = execution;
        set({ ...initialQuery, pages: [], executedSql: sql, phase: "executing", started: performance.now() });
        const result = await client.request("query.execute", {
            connectionId: connection.connectionId,
            sql,
            ...(script && { script: true as const }),
        });
        if (result.isErr()) {
            if (active === execution) finish("failed", result.error);
            return;
        }
        execution.handle = { connectionId: connection.connectionId, queryId: result.value.queryId };
        if (active !== execution) {
            void client.request("query.close", execution.handle);
            return;
        }
        if (execution.stopping) {
            execution.stopping = false;
            await stop();
        } else if (script) {
            execution.fetching = true;
            set({ phase: "fetching" });
            const result = await client.request("query.scriptResult", execution.handle);
            if (execution !== active) return;
            if (result.isErr()) {
                void client.request("query.close", execution.handle);
                if (result.error.kind === "cancellation") finish("stopped");
                else finish("failed", result.error);
            } else {
                set({ statements: result.value });
                finish("done");
                void refresh();
            }
        } else await fetchPage();
    }

    function next() {
        if (get().page < (get().pages.at(-1)?.number ?? 0)) set({ page: get().page + 1 });
        else if (get().phase === "more") void fetchPage();
    }
    return { store, start, connect, refresh, run, stop, next };
}
export type Explorer = ReturnType<typeof createExplorer>;
