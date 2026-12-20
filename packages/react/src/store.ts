import { relationSelect } from "./components/catalogScripts.js";
import type { DatabaseClient } from "@uidex-kit/client";
import type { AccessMode, CatalogColumn, Params, QueryPage, Reply, RpcError } from "@uidex-kit/protocol";
import {
    createDrafts,
    historyLifetime,
    recentTabs,
    type ClosedTab,
    type DraftOptions,
    type TabDrafts,
} from "./drafts.js";
import { ResultPages } from "./resultPages.js";
import { createStore } from "zustand/vanilla";

type Connection = Reply<"connection.open">;
class PageFetchError extends Error {
    constructor(readonly problem: RpcError) {
        super(problem.message);
    }
}

interface Page {
    source?: ResultPages;
    number: number;
    offset: number;
    data: QueryPage;
}
interface DataView {
    connectionId: Connection["connectionId"] | null;
    schema: string | undefined;
    table: string;
    duplicate: boolean;
    sql: string;
    label: string;
    scroll: { top: number; left: number };
}
function dataView(
    relation: Pick<CatalogColumn, "schema" | "table">,
    id: number,
    duplicate: boolean,
    connectionId: DataView["connectionId"],
): DataView {
    const { qualified, select } = relationSelect(relation);
    return {
        connectionId,
        schema: relation.schema,
        table: relation.table,
        duplicate,
        sql: select,
        label: qualified + " Data" + (duplicate ? " (" + String(1 - id) + ")" : ""),
        scroll: { top: 0, left: 0 },
    };
}
interface State {
    dataTabs: ReadonlyMap<number, DataView>;
    tabs: number[];
    closed: ClosedTab[];
    tabNames: ReadonlyMap<number, string>;
    activeTab: number;
    runningTab: number | null;
    profiles: Reply<"profiles.list">;
    unavailableMode: AccessMode | null;
    connecting: boolean;
    disconnected: boolean;
    connection: Connection | null;
    profile: string;
    catalog: CatalogColumn[];
    routines: Reply<"catalog.routines">;
    routineError: string;
    builtIns: CatalogColumn[];
    refreshing: boolean;
    catalogError: string;
    catalogBusy: boolean;
    runCount: number;
    notice: string;
    problem: RpcError | null;
    draft: string;
    executedSql: string;
    phase: "idle" | "executing" | "fetching" | "paging" | "more" | "stopping" | "done" | "stopped" | "failed";
    started: number | null;
    elapsed: number | null;
    statements: Reply<"query.scriptResult"> | null;
    pages: Page[];
    page: number;
}

interface Execution {
    tab: number;
    connection: Connection;
    offset: number;
    handle: Params<"query.close"> | null;
    fetching: boolean;
    stopping: boolean;
    cancelled: boolean;
    cancelRequest: Promise<unknown> | null;
}

const initialQuery = {
    executedSql: "",
    runCount: 0,
    phase: "idle",
    started: null,
    elapsed: null,
    pages: [],
    page: 0,
    problem: null,
    statements: null,
} as const;

type QueryState = Pick<State, keyof typeof initialQuery | "draft">;
function freshQuery(draft: string): QueryState {
    return { ...initialQuery, pages: [], draft };
}

export function createExplorer(
    client: DatabaseClient,
    initialSql: string,
    { mode: fixedMode, ...draftOptions }: DraftOptions & { mode?: AccessMode } = {},
) {
    const initial = (): State => ({
        ...freshQuery(initialSql),
        tabs: [1],
        closed: [],
        dataTabs: new Map(),
        tabNames: new Map(),
        activeTab: 1,
        runningTab: null,
        profiles: [],
        unavailableMode: null,
        connecting: true,
        disconnected: false,
        connection: null,
        profile: "",
        builtIns: [],
        catalog: [],
        routines: [],
        routineError: "",
        refreshing: false,
        catalogError: "",
        catalogBusy: false,
        notice: "",
        draft: initialSql,
    });
    const drafts = createDrafts(initialSql, draftOptions);
    const store = createStore<State>(initial);
    const get = store.getState;
    const set = store.setState;
    let generation = 0;
    let catalogRequest = 0;
    let active: Execution | null = null;
    let stored: { tab: number; handle: Params<"query.close">; source: ResultPages } | null = null;

    // The public store presents the selected worksheet to existing host components.
    const background = new Map<number, QueryState>();
    let nextTab = 2;
    // Data views are transient and do not consume worksheet numbers.
    let nextDataTab = -1;
    function backgroundQuery(tab: number) {
        const state = background.get(tab);
        if (!state) throw new Error("Missing SQL tab " + String(tab));
        return state;
    }
    function query(tab: number): QueryState {
        if (tab !== get().activeTab) return backgroundQuery(tab);
        const { draft, executedSql, runCount, phase, started, elapsed, pages, page, problem, statements } = get();
        return { draft, executedSql, runCount, phase, started, elapsed, pages, page, problem, statements };
    }
    function updateQuery(tab: number, patch: Partial<QueryState>) {
        if (tab === get().activeTab) set(patch);
        else background.set(tab, { ...query(tab), ...patch });
    }
    function activateTab(
        tab: number,
        tabs: number[],
        tabNames = get().tabNames,
        dataTabs = get().dataTabs,
        closed = get().closed,
    ) {
        if (!tabs.includes(tab)) return;
        const view = dataTabs.get(tab);
        const connection = get().connection;
        if (view && view.connectionId === null && connection?.capabilities.execute) {
            dataTabs = new Map(dataTabs).set(tab, { ...view, connectionId: connection.connectionId });
        }
        if (tab === get().activeTab) {
            if (dataTabs !== get().dataTabs) set({ dataTabs });
            return;
        }
        drafts.flush();
        background.set(get().activeTab, query(get().activeTab));
        const target = backgroundQuery(tab);
        background.delete(tab);
        set({ ...target, tabs, tabNames, dataTabs, closed, activeTab: tab });
    }
    function selectTab(tab: number) {
        activateTab(tab, get().tabs);
    }
    function addTab(draft = "") {
        const tab = nextTab++;
        background.set(tab, freshQuery(draft));
        activateTab(tab, [...get().tabs, tab]);
        return tab;
    }
    function browseData(relation: Pick<CatalogColumn, "schema" | "table">, another = false) {
        const { connection, dataTabs, tabs } = get();
        if (!connection?.capabilities.execute) return;
        const { schema, table } = relation;
        const { connectionId } = connection;
        const match = Array.from(dataTabs).find(([, view]) => view.schema === schema && view.table === table);
        if (match && !another) {
            selectTab(match[0]);
            return match[0];
        }
        const tab = nextDataTab--;
        const views = new Map(dataTabs);
        views.set(tab, dataView(relation, tab, !!match, connectionId));
        background.set(tab, freshQuery(""));
        activateTab(tab, [...tabs, tab], get().tabNames, views);
        return tab;
    }
    function renameTab(tab: number, value: string) {
        if (!get().tabs.includes(tab)) return;
        const name = value.trim();
        const tabNames = new Map(get().tabNames);
        if (name) tabNames.set(tab, name);
        else tabNames.delete(tab);
        set({ tabNames });
    }
    function releaseStored() {
        if (!stored) return;
        const { tab, handle, source } = stored;
        stored = null;
        if (!source.complete) void client.request("query.close", handle);
        updateQuery(tab, { phase: "done" });
    }
    function removeTabs(removed: number[], preferred: number) {
        const { tabs, activeTab, tabNames, dataTabs } = get();
        if (stored && removed.includes(stored.tab)) releaseStored();
        const remaining = tabs.filter((id) => !removed.includes(id));
        if (!remaining.length) {
            preferred = nextTab++;
            remaining.push(preferred);
            background.set(preferred, freshQuery(""));
        }
        const closedAt = Date.now();
        const closed = recentTabs([
            ...removed
                .filter((id) => !dataTabs.has(id))
                .reverse()
                .map((id) => ({ ...draftFor(id), closedAt })),
            ...get().closed,
        ]);
        const names = new Map(tabNames);
        const views = new Map(dataTabs);
        for (const id of removed) {
            names.delete(id);
            views.delete(id);
        }
        if (removed.includes(activeTab)) activateTab(preferred, remaining, names, views, closed);
        else set({ tabs: remaining, tabNames: names, dataTabs: views, closed });
        for (const id of removed) background.delete(id);
    }
    function closeTab(tab: number) {
        const { tabs, runningTab } = get();
        const index = tabs.indexOf(tab);
        if (tab === runningTab || index === -1) return;
        removeTabs([tab], tabs[index + 1] ?? tabs[index - 1] ?? tab);
    }
    function closeOtherTabs(tab: number) {
        const { tabs, runningTab } = get();
        if (!tabs.includes(tab)) return;
        const removed = tabs.filter((id) => id !== tab && id !== runningTab);
        if (removed.length) removeTabs(removed, tab);
    }
    function draftFor(id: number) {
        const name = get().tabNames.get(id);
        return { id, sql: query(id).draft, ...(name && { name }) };
    }
    function reopenTab(id?: number) {
        const { tabs, tabNames, dataTabs, connecting } = get();
        const recent = recentTabs(get().closed);
        const entry = id === undefined ? recent[0] : recent.find((t) => t.id === id);
        if (connecting || !entry || tabs.includes(entry.id)) return;
        const names = new Map(tabNames);
        if (entry.name) names.set(entry.id, entry.name);
        background.set(entry.id, freshQuery(entry.sql));
        activateTab(
            entry.id,
            [...tabs, entry.id],
            names,
            dataTabs,
            recent.filter((t) => t !== entry),
        );
    }
    function snapshot(): TabDrafts {
        const { activeTab, tabs, dataTabs, closed } = get();
        return {
            activeTab,
            closed: recentTabs(closed),
            tabs: tabs.map((id) => {
                const view = dataTabs.get(id);
                if (!view) return draftFor(id);
                const name = get().tabNames.get(id);
                return {
                    id,
                    table: view.table,
                    ...(view.schema !== undefined && { schema: view.schema }),
                    ...(view.duplicate && { duplicate: true }),
                    ...(name && { name }),
                };
            }),
        };
    }

    function finish(phase: "more" | "done" | "failed" | "stopped", problem: RpcError | null = null) {
        const execution = active;
        active = null;
        if (execution && problem?.position) problem = { ...problem, position: execution.offset + problem.position };
        const tab = execution?.tab ?? get().activeTab;
        updateQuery(tab, {
            phase,
            problem,
            runCount: query(tab).runCount + (execution ? 1 : 0),
            elapsed: query(tab).elapsed ?? performance.now() - (query(tab).started ?? performance.now()),
        });
        set({ runningTab: null });
    }

    async function refresh() {
        const connection = get().connection;
        if (!connection?.capabilities.catalog) return;
        const request = ++catalogRequest;
        set({ refreshing: true, catalogError: "" });
        const params = { connectionId: connection.connectionId };
        const result = await client.request("catalog.list", params);
        if (connection !== get().connection || request !== catalogRequest) return;
        const routines =
            result.isOk() && connection.capabilities.routines
                ? await client.request("catalog.routines", params)
                : undefined;
        if (connection !== get().connection || request !== catalogRequest) return;
        set({
            refreshing: false,
            routines: routines?.isOk() ? routines.value : [],
            routineError: routines?.isErr() ? routines.error.message : "",
            catalog: result.isOk() ? result.value : [],
            catalogBusy: result.isErr() && result.error.kind === "busy",
            catalogError: result.isErr() ? result.error.message : "",
        });
    }

    async function connect(profile: string, mode: AccessMode) {
        if (
            (fixedMode && (mode !== fixedMode || !get().profiles.some((p) => p.name === profile))) ||
            get().disconnected ||
            (active && active.connection.mode !== "readOnly") ||
            (get().connecting && get().profile)
        )
            return;
        const version = ++generation;
        const previous = get().connection;
        const sameProfile = get().profile === profile;
        if (!sameProfile) drafts.flush();
        active = null;
        stored = null;
        const saved = sameProfile ? snapshot() : drafts.loadTabs(profile);
        background.clear();
        const dataTabs = new Map<number, DataView>();
        nextDataTab = -1;
        for (const tab of saved.tabs) {
            if ("table" in tab) {
                dataTabs.set(tab.id, dataView(tab, tab.id, !!tab.duplicate, null));
                nextDataTab = Math.min(nextDataTab, tab.id - 1);
            }
            background.set(tab.id, freshQuery("sql" in tab ? tab.sql : ""));
        }
        nextTab = [...saved.tabs, ...(saved.closed ?? [])].reduce((max, t) => Math.max(max, t.id + 1), 2);
        // Restoring a workspace must never run a query by itself.
        const activeTab = dataTabs.has(saved.activeTab)
            ? (saved.tabs.filter((t) => "sql" in t).at(-1)?.id ?? saved.activeTab)
            : saved.activeTab;
        const current = backgroundQuery(activeTab);
        background.delete(activeTab);
        set({
            ...current,
            activeTab,
            closed: saved.closed ?? [],
            tabNames: new Map(saved.tabs.flatMap(({ id, name }) => (name ? [[id, name]] : []))),
            tabs: saved.tabs.map((t) => t.id),
            dataTabs,
            runningTab: null,
            profile,
            connecting: true,
            connection: null,
            builtIns: [],
            catalog: [],
            routines: [],
            routineError: "",
            refreshing: false,
            catalogError: "",
            catalogBusy: false,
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
        if (fixedMode && opened.value.mode !== fixedMode) {
            void client.request("connection.close", { connectionId: opened.value.connectionId });
            set({ connecting: false, unavailableMode: fixedMode });
            return;
        }
        set({ connection: opened.value, connecting: false, unavailableMode: null });
        if (opened.value.capabilities.builtInCatalog) {
            void client
                .request("catalog.list", { connectionId: opened.value.connectionId, builtIn: true })
                .then((result) => {
                    if (opened.value === get().connection && result.isOk()) set({ builtIns: result.value });
                });
        }
        await refresh();
    }

    function start() {
        const version = ++generation;
        background.clear();
        nextTab = 2;
        set(initial());
        let expiry: ReturnType<typeof setTimeout> | undefined;
        const offDraft = store.subscribe((state, previous) => {
            if (state.closed !== previous.closed) {
                clearTimeout(expiry);
                const oldest = state.closed.at(-1);
                if (oldest)
                    expiry = setTimeout(
                        () => {
                            set({ closed: recentTabs(get().closed) });
                        },
                        oldest.closedAt + historyLifetime - Date.now(),
                    );
            }
            if (
                state.profile &&
                state.profile === previous.profile &&
                !state.connecting &&
                (state.closed !== previous.closed ||
                    state.tabs !== previous.tabs ||
                    state.tabNames !== previous.tabNames ||
                    state.activeTab !== previous.activeTab ||
                    state.draft !== previous.draft)
            ) {
                drafts.change(
                    state.profile,
                    state.draft,
                    !state.closed.length && state.tabs.length === 1 && state.activeTab === 1 && !state.tabNames.has(1)
                        ? state.draft
                        : snapshot(),
                    !state.dataTabs.has(state.activeTab) &&
                        state.activeTab === previous.activeTab &&
                        state.draft !== previous.draft,
                );
            }
        });
        if (typeof window !== "undefined") window.addEventListener("pagehide", drafts.flush);
        const offNotice = client.subscribe(({ params }) => {
            set({ notice: params.message });
        });
        const offDisconnect = client.onDisconnect(() => {
            ++generation;
            if (stored) updateQuery(stored.tab, { phase: "done" });
            stored = null;
            const unknown =
                query(active?.tab ?? get().activeTab).problem?.kind === "outcomeUnknown" ||
                (active && active.connection.mode !== "readOnly" && !query(active.tab).pages.length);
            finish(
                "failed",
                unknown
                    ? {
                          kind: "outcomeUnknown",
                          message: "Write acknowledgement unavailable. Inspect the database before retrying.",
                      }
                    : { kind: "disconnect", message: "Disconnected from the database." },
            );
            set({
                connection: null,
                disconnected: true,
                connecting: false,
                refreshing: false,
                routines: [],
                routineError: "",
                catalog: [],
            });
        });
        void (async () => {
            const result = await client.initialize().andThen(() => client.request("profiles.list", {}));
            if (generation !== version) return;
            if (result.isErr()) {
                set({ connecting: false, problem: result.error });
                return;
            }
            drafts.prune(result.value);
            const profiles = fixedMode
                ? result.value
                      .filter((p) => p.modes.includes(fixedMode))
                      .map((p) => ({ name: p.name, modes: [fixedMode] }))
                : result.value;
            const mode = fixedMode ?? "readOnly";
            const first = profiles.find((p) => p.modes.includes(mode));
            set({ profiles, connecting: false, unavailableMode: first ? null : (fixedMode ?? null) });
            if (first) await connect(first.name, mode);
        })();
        return () => {
            ++generation;
            offDraft();
            clearTimeout(expiry);
            if (typeof window !== "undefined") window.removeEventListener("pagehide", drafts.flush);
            drafts.flush();
            offNotice();
            offDisconnect();
            const connection = get().connection;
            active = null;
            stored = null;
            set({ connection: null });
            if (connection) void client.request("connection.close", { connectionId: connection.connectionId });
        };
    }

    async function fetchPage() {
        const run = active;
        if (!run?.handle || run.fetching || run.stopping) return;
        run.fetching = true;
        updateQuery(run.tab, { phase: "fetching" });
        const isCurrent = () => active === run;
        const handle = run.handle;
        const fullTable = get().dataTabs.has(run.tab);
        const batches: QueryPage["rows"][] = [];
        let data: QueryPage;
        for (;;) {
            const result = await client.request("query.fetch", { ...handle, limit: 100 });
            if (!isCurrent()) return;
            if (result.isErr()) {
                void client.request("query.close", handle);
                if (run.cancelled || result.error.kind === "cancellation") finish("stopped");
                else finish("failed", result.error);
                return;
            }
            data = result.value;
            if (!fullTable || data.done) break;
            if (run.cancelRequest) await run.cancelRequest;
            if (!isCurrent()) return;
            if (run.cancelled) break;
            batches.push(data.rows);
        }
        run.fetching = false;
        if (fullTable) {
            batches.push(data.rows);
            appendPage(run.tab, { ...data, rows: batches.flat() });
            if (data.done) finish("done");
            else finish("stopped");
            void refresh();
            return;
        }
        const source = data.done
            ? undefined
            : new ResultPages(data, async () => {
                  if (stored?.handle !== handle) throw new Error("The remaining results are no longer available.");
                  const next = await client.request("query.fetch", { ...handle, limit: 100 });
                  if (next.isErr()) throw new PageFetchError(next.error);
                  return next.value;
              });
        appendPage(run.tab, data, source);
        if (data.done) finish("done");
        else if (run.cancelled) finish("stopped");
        else if (query(run.tab).phase !== "stopping") {
            if (source) stored = { tab: run.tab, handle, source };
            finish("more");
        }
        void refresh();
    }

    function appendPage(tab: number, data: QueryPage, source?: ResultPages) {
        const { pages } = query(tab);
        const last = pages.at(-1);
        const page = {
            ...(source && { source }),
            number: (last?.number ?? 0) + 1,
            offset: (last?.offset ?? 0) + (last?.data.rows.length ?? 0),
            data,
        };
        updateQuery(tab, { pages: [...pages.slice(-3), page], page: page.number });
    }

    async function fetchStoredPage() {
        const state = get();
        const last = state.pages.at(-1);
        const source = last?.source;
        if (!source || last.data.done || state.phase === "paging" || (!source.complete && stored?.source !== source))
            return;
        updateQuery(state.activeTab, { phase: "paging" });
        const stillCurrent = () => get().tabs.includes(state.activeTab) && query(state.activeTab).pages.at(-1) === last;
        try {
            const page = await source.read(last.number);
            if (!stillCurrent() || (stored?.source !== source && !source.complete)) return;
            appendPage(state.activeTab, page, source);
            if (page.done && stored?.source === source) stored = null;
            updateQuery(state.activeTab, { phase: page.done ? "done" : "more" });
        } catch (error) {
            if (!stillCurrent() || stored?.source !== source) return;
            releaseStored();
            updateQuery(state.activeTab, {
                phase: "failed",
                problem:
                    error instanceof PageFetchError
                        ? error.problem
                        : {
                              kind: "database",
                              message: error instanceof Error ? error.message : "Could not fetch results.",
                          },
            });
        }
    }

    async function stop() {
        const run = active;
        if (!run || run.stopping || run.connection.capabilities.cancellation === false) return;
        run.stopping = true;
        updateQuery(run.tab, { phase: "stopping" });
        if (!run.handle) return;
        const request = Promise.resolve(client.request("query.cancel", run.handle));
        run.cancelRequest = request;
        const result = await request;
        run.cancelRequest = null;
        if (active !== run) return;
        if (run.fetching) {
            // A final fetch can win a cancellation race. Its acknowledgement decides the outcome.
            run.cancelled = result.isOk();
            if (result.isErr()) {
                run.stopping = false;
                updateQuery(run.tab, { phase: "fetching" });
                set({ notice: result.error.message });
            }
            return;
        }
        if (result.isErr()) finish("failed", result.error);
        else finish("stopped");
    }

    async function run(sql: string, script = false, offset = 0) {
        const connection = get().connection;
        if (
            get().catalogBusy ||
            !connection?.capabilities.execute ||
            (script && !connection.capabilities.scripts) ||
            active ||
            !sql.trim()
        )
            return;
        releaseStored();
        const execution: Execution = {
            tab: get().activeTab,
            connection,
            offset,
            handle: null,
            fetching: false,
            stopping: false,
            cancelled: false,
            cancelRequest: null,
        };
        active = execution;
        set({
            ...initialQuery,
            runCount: get().runCount,
            pages: [],
            runningTab: execution.tab,
            executedSql: sql,
            phase: "executing",
            started: performance.now(),
        });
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
            updateQuery(execution.tab, { phase: "fetching" });
            const result = await client.request("query.scriptResult", execution.handle);
            if (execution !== active) return;
            if (result.isErr()) {
                void client.request("query.close", execution.handle);
                if (result.error.kind === "cancellation") finish("stopped");
                else finish("failed", result.error);
            } else {
                updateQuery(execution.tab, { statements: result.value });
                finish("done");
                void refresh();
            }
        } else await fetchPage();
    }

    async function next() {
        if (get().page < (get().pages.at(-1)?.number ?? 0)) set({ page: get().page + 1 });
        else await fetchStoredPage();
    }
    async function checkSyntax(connection: Connection, statements: string[]) {
        const result = await client.request("query.checkSyntax", { connectionId: connection.connectionId, statements });
        return result.isOk() ? result.value : null;
    }
    return {
        store,
        start,
        connect,
        refresh,
        checkSyntax,
        run,
        stop,
        next,
        addTab,
        browseData,
        selectTab,
        closeTab,
        closeOtherTabs,
        reopenTab,
        renameTab,
    };
}
export type Explorer = ReturnType<typeof createExplorer>;

export function tabLabel({ tabNames, dataTabs }: Pick<State, "tabNames" | "dataTabs">, tab: number) {
    return tabNames.get(tab) ?? dataTabs.get(tab)?.label ?? "Untitled " + String(tab);
}
