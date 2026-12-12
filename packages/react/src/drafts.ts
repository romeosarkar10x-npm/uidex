/** A storage namespace identifies the host. Profiles within the host identify individual databases. */
export interface DraftOptions {
    draftStorageKey?: string;
    onSqlChange?: (databaseId: string, global: false, sql: string) => void;
}

export function createDrafts(initialSql: string, options: DraftOptions) {
    const memory = new Map<string, string>();
    let pending: { profile: string; sql: string } | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function read() {
        const drafts = new Map<string, string>();
        if (options.draftStorageKey) {
            try {
                const value: unknown = JSON.parse(window.localStorage.getItem(options.draftStorageKey) ?? "{}");
                if (value && typeof value === "object" && !Array.isArray(value))
                    for (const [key, sql] of Object.entries(value)) if (typeof sql === "string") drafts.set(key, sql);
            } catch {
                /* Storage may be unavailable in embedded browsers. */
            }
        }
        return drafts;
    }
    function write(drafts: Map<string, string>) {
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
        const { profile, sql } = pending;
        pending = undefined;
        if (options.draftStorageKey) {
            const drafts = read();
            if ((drafts.get(profile) ?? "") !== sql) {
                if (sql) drafts.set(profile, sql);
                else drafts.delete(profile);
                write(drafts);
            }
        }
        options.onSqlChange?.(profile, false, sql);
    }
    return {
        flush,
        load(profile: string) {
            return memory.get(profile) ?? read().get(profile) ?? initialSql;
        },
        change(profile: string, sql: string) {
            memory.set(profile, sql);
            clearTimeout(timer);
            pending = { profile, sql };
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
