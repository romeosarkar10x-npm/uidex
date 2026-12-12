// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { createDrafts } from "../src/drafts.js";

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});
test("saves the last edit on debounce or close, restores per profile, and removes empty and stale entries", () => {
    vi.useFakeTimers();
    const entries = new Map<string, string>();
    vi.stubGlobal("localStorage", {
        getItem: (key: string) => entries.get(key) ?? null,
        setItem: (key: string, value: string) => entries.set(key, value),
        removeItem: (key: string) => entries.delete(key),
    });
    const onSqlChange = vi.fn();
    const options = { draftStorageKey: "drafts", onSqlChange };
    const drafts = createDrafts("", options);
    drafts.change("books", "select");
    vi.advanceTimersByTime(400);
    drafts.change("books", "select 1");
    vi.advanceTimersByTime(499);
    expect(onSqlChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    drafts.flush();
    expect(onSqlChange.mock.calls).toEqual([["books", false, "select 1"]]);
    drafts.change("sales", "select 2");
    drafts.flush();
    const restored = createDrafts("", options);
    expect(restored.load("sales")).toBe("select 2");
    expect(restored.load("books")).toBe("select 1");
    restored.prune([{ name: "books" }]);
    expect(restored.load("sales")).toBe("");
    restored.change("books", "");
    restored.flush();
    expect(window.localStorage.getItem("drafts")).toBeNull();
});
