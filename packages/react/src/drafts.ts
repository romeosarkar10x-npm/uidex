/** A storage namespace identifies the host. Profiles within the host identify individual databases. */
export interface DraftOptions {
    draftStorageKey?: string;
    onSqlChange?: (databaseId: string, global: false, sql: string) => void;
}

interface TabDraft {
    id: number;
    sql: string;
    name?: string;
}
interface DataDraft {
    id: number;
    table: string;
    schema?: string;
    name?: string;
    duplicate?: boolean;
}
export interface ClosedTab extends TabDraft {
    closedAt: number;
}
export interface TabDrafts {
    activeTab: number;
    tabs: (TabDraft | DataDraft)[];
    closed?: ClosedTab[];
}
export const historyLifetime = 24 * 60 * 60 * 1000;
export function recentTabs(closed: ClosedTab[]) {
    const now = Date.now();
    return closed.filter((t) => t.closedAt <= now && t.closedAt > now - historyLifetime).slice(0, 20);
}

type SavedDraft = string | TabDrafts;
function isDraft(tab: unknown): tab is TabDraft | DataDraft {
    if (
        !tab ||
        typeof tab !== "object" ||
        !("id" in tab) ||
        typeof tab.id !== "number" ||
        !Number.isSafeInteger(tab.id) ||
        ("name" in tab && typeof tab.name !== "string")
    )
        return false;
    if ("sql" in tab) return tab.id > 0 && typeof tab.sql === "string" && !("table" in tab);
    return (
        tab.id < 0 &&
        "table" in tab &&
        typeof tab.table === "string" &&
        (!("schema" in tab) || typeof tab.schema === "string") &&
        (!("duplicate" in tab) || typeof tab.duplicate === "boolean")
    );
}
function parseDrafts(value: unknown): TabDrafts | undefined {
    if (
        !value ||
        typeof value !== "object" ||
        !("tabs" in value) ||
        !Array.isArray(value.tabs) ||
        !("activeTab" in value) ||
        typeof value.activeTab !== "number"
    )
        return;
    const ids = new Set<number>();
    const valid = (tab: unknown): tab is TabDraft | DataDraft => {
        if (!isDraft(tab) || ids.has(tab.id)) return false;
        ids.add(tab.id);
        return true;
    };
    if (!value.tabs.every(valid) || !ids.has(value.activeTab)) return;
    const closed =
        "closed" in value && Array.isArray(value.closed)
            ? value.closed.filter(
                  (t: unknown): t is ClosedTab =>
                      valid(t) && "sql" in t && "closedAt" in t && typeof t.closedAt === "number",
              )
            : [];
    return { activeTab: value.activeTab, tabs: value.tabs, closed };
}
export function createDrafts(initialSql: string, options: DraftOptions) {
    const memory = new Map<string, SavedDraft>();
    let pending: { profile: string; sql: string | undefined; saved: SavedDraft } | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function read() {
        const drafts = new Map<string, SavedDraft>();
        if (options.draftStorageKey) {
            try {
                const value: unknown = JSON.parse(window.localStorage.getItem(options.draftStorageKey) ?? "{}");
                if (value && typeof value === "object" && !Array.isArray(value))
                    for (const [key, sql] of Object.entries(value)) {
                        const saved = typeof sql === "string" ? sql : parseDrafts(sql);
                        if (saved !== undefined) drafts.set(key, saved);
                    }
            } catch {
                /* Storage may be unavailable in embedded browsers. */
            }
        }
        return drafts;
    }
    function write(drafts: Map<string, SavedDraft>) {
        if (!options.draftStorageKey) return;
        try {
            if (drafts.size)
                window.localStorage.setItem(options.draftStorageKey, JSON.stringify(Object.fromEntries(drafts)));
            else window.localStorage.removeItem(options.draftStorageKey);
        } catch {
            // Give open drafts priority if history pushes the host over its quota.
            const open = new Map(drafts);
            let trimmed = false;
            for (const [profile, saved] of drafts) {
                if (typeof saved === "object" && saved.closed?.length) {
                    open.set(profile, { activeTab: saved.activeTab, tabs: saved.tabs });
                    trimmed = true;
                }
            }
            if (trimmed) write(open);
        }
    }
    function flush() {
        clearTimeout(timer);
        if (!pending) return;
        const { profile, sql, saved } = pending;
        pending = undefined;
        if (options.draftStorageKey) {
            const drafts = read();
            if ((drafts.get(profile) ?? "") !== saved) {
                if (saved) drafts.set(profile, saved);
                else drafts.delete(profile);
                write(drafts);
            }
        }
        if (sql !== undefined) options.onSqlChange?.(profile, false, sql);
    }
    return {
        flush,
        load(profile: string) {
            const saved = memory.get(profile) ?? read().get(profile);
            if (typeof saved === "string") return saved;
            const tab = saved?.tabs.find((t) => t.id === saved.activeTab);
            return tab && "sql" in tab ? tab.sql : initialSql;
        },
        loadTabs(profile: string): TabDrafts {
            const saved = memory.get(profile) ?? read().get(profile);
            return typeof saved === "object"
                ? { ...saved, closed: recentTabs(saved.closed ?? []) }
                : { activeTab: 1, tabs: [{ id: 1, sql: saved ?? initialSql }] };
        },
        change(profile: string, sql: string, saved: SavedDraft = sql, edited = true) {
            memory.set(profile, saved);
            clearTimeout(timer);
            pending = { profile, sql: edited ? sql : pending?.sql, saved };
            timer = setTimeout(flush, 500);
        },
        prune(profiles: readonly { name: string }[]) {
            if (!options.draftStorageKey) return;
            const drafts = read();
            let changed = false;
            const names = new Set(profiles.map((p) => p.name));
            for (const [profile, saved] of drafts) {
                if (!names.has(profile)) {
                    drafts.delete(profile);
                    changed = true;
                } else if (typeof saved === "object" && saved.closed) {
                    const recent = recentTabs(saved.closed);
                    if (recent.length !== saved.closed.length) {
                        saved.closed = recent;
                        changed = true;
                    }
                }
            }
            if (changed) write(drafts);
        },
    };
}
