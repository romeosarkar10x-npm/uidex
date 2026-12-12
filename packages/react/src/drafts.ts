/** A storage namespace identifies the host. Profiles within the host identify individual databases. */
export interface DraftOptions {
    draftStorageKey?: string;
    onSqlChange?: (databaseId: string, global: false, sql: string) => void;
}

export interface TabDrafts {
    activeTab: number;
    tabs: { id: number; sql: string; name?: string }[];
}
type SavedDraft = string | TabDrafts;
function isTabDrafts(value: unknown): value is TabDrafts {
    if (
        !value ||
        typeof value !== "object" ||
        !("tabs" in value) ||
        !Array.isArray(value.tabs) ||
        !("activeTab" in value)
    )
        return false;
    const ids = new Set<number>();
    return (
        value.tabs.every((tab: unknown) => {
            if (
                !tab ||
                typeof tab !== "object" ||
                !("id" in tab) ||
                typeof tab.id !== "number" ||
                !Number.isSafeInteger(tab.id) ||
                tab.id < 1 ||
                ids.has(tab.id) ||
                !("sql" in tab) ||
                typeof tab.sql !== "string" ||
                ("name" in tab && typeof tab.name !== "string")
            )
                return false;
            ids.add(tab.id);
            return true;
        }) &&
        typeof value.activeTab === "number" &&
        ids.has(value.activeTab)
    );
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
                    for (const [key, sql] of Object.entries(value))
                        if (typeof sql === "string" || isTabDrafts(sql)) drafts.set(key, sql);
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
            /* Keep the in-memory draft when storage is full or disabled. */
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
            return typeof saved === "string"
                ? saved
                : (saved?.tabs.find((t) => t.id === saved.activeTab)?.sql ?? initialSql);
        },
        loadTabs(profile: string): TabDrafts {
            const saved = memory.get(profile) ?? read().get(profile);
            return typeof saved === "object" ? saved : { activeTab: 1, tabs: [{ id: 1, sql: saved ?? initialSql }] };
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
            const size = drafts.size;
            const names = new Set(profiles.map((p) => p.name));
            for (const profile of drafts.keys()) if (!names.has(profile)) drafts.delete(profile);
            if (size !== drafts.size) write(drafts);
        },
    };
}
