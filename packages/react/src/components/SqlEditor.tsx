import { button, buttonBase } from "./styles.js";
import { isolateHistory } from "@codemirror/commands";
import { formatSql, minifySql, statementRanges } from "../sql.js";
export { statementRanges } from "../sql.js";
import { useEffect, useMemo, useRef } from "react";
import { useStore } from "zustand";
import { useSqlEditorView, type EditorCache } from "./useSqlEditorView.js";
import { setVimPreference } from "../useVimPreference.js";
import { statementAt } from "./sqlEditorExtensions.js";
import { FormatIcon, PlayIcon, StopIcon } from "../icons.js";
import { ActionMenu } from "./ActionMenu.js";
import { QueryTimer } from "./QueryTimer.js";
import { tabLabel, type Explorer } from "../store.js";

export function SqlEditor({ explorer, fillHeight = false }: { explorer: Explorer; fillHeight?: boolean }) {
    const profile = useStore(explorer.store, (s) => s.profile);
    const tab = useStore(explorer.store, (s) => s.activeTab);
    const tabs = useStore(explorer.store, (s) => s.tabs);
    const firstProfile = useRef("");
    if (!firstProfile.current) firstProfile.current = profile;
    const profileKey = profile === firstProfile.current ? "" : profile;
    const cache = useMemo<EditorCache>(() => new Map(), [explorer, profileKey]);
    useEffect(() => {
        for (const key of cache.keys()) if (!tabs.includes(key)) cache.delete(key);
    }, [cache, tabs]);
    return (
        <div
            data-component="SqlEditor"
            className={`uidex:flex uidex:flex-col ${fillHeight ? "uidex:flex-1 uidex:min-h-0" : "uidex:h-[max(15rem,calc(100cqh_-_22rem))]"}`}
        >
            <ProfileEditor key={JSON.stringify([profileKey, tab])} explorer={explorer} cache={cache} tab={tab} />
        </div>
    );
}

function ProfileEditor({ explorer, cache, tab }: { explorer: Explorer; cache: EditorCache; tab: number }) {
    const draft = useStore(explorer.store, (s) => s.draft);
    const enabled = useStore(explorer.store, (s) => !!s.connection?.capabilities.execute);
    const runningElsewhere = useStore(explorer.store, (s) =>
        s.runningTab !== null && s.runningTab !== s.activeTab ? tabLabel(s.tabNames, s.runningTab) : null,
    );
    const catalogBusy = useStore(explorer.store, (s) => s.catalogBusy);
    const connectionBusy = catalogBusy || runningElsewhere !== null;
    const scripts = useStore(explorer.store, (s) => !!s.connection?.capabilities.scripts);
    const phase = useStore(explorer.store, (s) => s.phase);
    const busy = ["executing", "fetching", "stopping"].includes(phase);
    const {
        vimEnabled,
        instructions,
        container,
        view,
        menu,
        closeMenu,
        selection,
        trigger,
        clipboardStatus,
        copyStatement,
        paste,
        formatProblem,
        setFormatProblem,
    } = useSqlEditorView(explorer, cache, tab, enabled);
    const ranges = useMemo(() => statementRanges(draft), [draft]);
    const selectionText = draft.slice(selection.from, selection.to);
    const selected = !!selectionText.trim();
    const part = statementAt(ranges, selection.to);
    const formatPart = selection.head === selection.to ? part : statementAt(ranges, selection.head);
    const target = selected ? selectionText : part ? draft.slice(part.from, part.to) : "";
    const multiSelection = selected && statementRanges(selectionText).length !== 1;
    const currentAllowed = !!target && (!multiSelection || scripts);
    const allAllowed = !!draft.trim() && (scripts || ranges.length === 1);
    const mac = /Mac|iPhone|iPad/.test(navigator.userAgent);
    const shortcut = mac ? "⌘Enter" : "Ctrl+Enter";
    const run = (all: boolean) => {
        if (!enabled || busy || connectionBusy || (all ? !allAllowed : !currentAllowed)) return;
        const start = all ? 0 : selected ? selection.from : (part?.from ?? 0);
        void explorer.run(
            all ? draft : target,
            scripts && (all || multiSelection),
            Array.from(draft.slice(0, start)).length,
        );
    };
    trigger.current = run;
    function editSql(scope: "statement" | "all", transform = formatSql, range = formatPart) {
        const editor = view.current;
        if (!editor || !enabled || busy || (scope === "statement" && !range)) return;
        const from = scope === "statement" && range ? range.from : 0;
        const source = scope === "statement" && range ? editor.state.sliceDoc(from, range.to).trimEnd() : draft;
        if (!source.trim()) return;
        try {
            const text = transform(source);
            if (text !== source) {
                editor.dispatch({
                    changes: { from, to: from + source.length, insert: text },
                    ...(scope === "all" && { selection: { anchor: text.length } }),
                    annotations: isolateHistory.of("full"),
                });
            }
            setFormatProblem(false);
            editor.focus();
        } catch {
            setFormatProblem(true);
        }
    }
    return (
        <div data-component="ProfileEditor" className="uidex:flex uidex:flex-col uidex:flex-1 uidex:min-h-0">
            <span className="uidex:sr-only" id={instructions}>
                Suggestions show while typing. Control+Space opens suggestions, arrows pick one, and Tab takes it. Enter
                starts a new line. Command or Control and Enter runs the selection or the statement at the cursor.
                {scripts && " With Shift, it runs all the SQL as one transaction."} Tab indents. To move focus out of
                the editor, press Escape, then Tab. Shift+F10 opens actions for the current statement.
            </span>
            <div
                data-disabled={!enabled || undefined}
                className="uidex:data-disabled:opacity-60 uidex:data-disabled:cursor-not-allowed uidex:data-disabled:[&_.cm-content]:cursor-not-allowed uidex:[contain:size] uidex:min-h-[3rem] uidex:flex-1 uidex:overflow-hidden uidex:bg-[#fcfdfd]"
                ref={container}
            />
            {menu && (
                <ActionMenu
                    point={menu}
                    label="Current SQL"
                    actions={[
                        { value: "copy", label: "Copy current SQL", disabled: !menu.range },
                        { value: "paste", label: "Paste", disabled: !enabled },
                        { value: "plain", label: "Paste as plain text", disabled: !enabled },
                        { value: "format", label: "Format current SQL", disabled: !enabled || busy || !menu.range },
                        { value: "minify", label: "Minify current SQL", disabled: !enabled || busy || !menu.range },
                        {
                            value: "vim",
                            label: vimEnabled ? "Disable Vim mode" : "Enable Vim mode",
                            title: "Applies to all SQL editors in this browser",
                            divider: true,
                        },
                    ]}
                    onClose={closeMenu}
                    onPick={(action) => {
                        if (action === "vim") {
                            setVimPreference(!vimEnabled);
                            return;
                        }
                        if (action === "paste" || action === "plain") {
                            void paste(action === "plain");
                            return;
                        }
                        if (!menu.range) return;
                        if (action === "copy") {
                            const text = draft.slice(menu.range.from, menu.range.to).trimEnd();
                            void copyStatement(text);
                        } else {
                            editSql("statement", action === "format" ? formatSql : minifySql, menu.range);
                        }
                    }}
                />
            )}
            <div className="uidex:flex uidex:flex-wrap uidex:items-center uidex:flex-none uidex:gap-[6px] uidex:px-[8px] uidex:pt-[6px] uidex:bg-soft uidex:[border-top:1px_solid_var(--uidex-color-line)]">
                {busy ? (
                    <button
                        className={button}
                        type="button"
                        onClick={() => void explorer.stop()}
                        title="Stop the running query"
                        disabled={phase === "stopping"}
                    >
                        <StopIcon />
                        Stop
                    </button>
                ) : (
                    <>
                        <button
                            className={`${buttonBase} uidex:bg-accent uidex:text-white uidex:border uidex:border-solid uidex:border-accent uidex:enabled:hover:bg-[#104b40]`}
                            type="button"
                            disabled={!enabled || connectionBusy || !currentAllowed}
                            title={`Runs ${selected ? "the selected SQL" : "the statement at the cursor"} (${shortcut})`}
                            onClick={() => {
                                run(false);
                            }}
                        >
                            <PlayIcon />
                            {selected ? "Run selection" : "Run statement"}
                        </button>
                        <button
                            className={button}
                            type="button"
                            disabled={!enabled || connectionBusy || !allAllowed}
                            title={`Runs all the SQL, as one transaction (${mac ? "⌘⇧Enter" : "Ctrl+Shift+Enter"})`}
                            onClick={() => {
                                run(true);
                            }}
                        >
                            Run all
                        </button>
                        <button
                            className={button}
                            type="button"
                            disabled={!enabled || !formatPart}
                            onClick={() => {
                                editSql("statement");
                            }}
                            title={`Formats the statement at the cursor (undo with ${mac ? "⌘Z" : "Ctrl+Z"})`}
                        >
                            <FormatIcon /> Format statement
                        </button>
                        <button
                            className={button}
                            type="button"
                            disabled={!enabled || !draft.trim()}
                            onClick={() => {
                                editSql("all");
                            }}
                            title={`Formats all the SQL in the editor (undo with ${mac ? "⌘Z" : "Ctrl+Z"})`}
                        >
                            Format all
                        </button>
                    </>
                )}
                {clipboardStatus && <small role="status">{clipboardStatus}</small>}
                {formatProblem && (
                    <span role="alert" className="uidex:text-[#912f28]">
                        Couldn't format the SQL: it doesn't parse. Fix it and try again.
                    </span>
                )}
                {runningElsewhere !== null && <small role="status">{runningElsewhere} is using this connection.</small>}
                <QueryTimer explorer={explorer} />
            </div>
            {!scripts && ranges.length > 1 && (
                <small>Run one statement at a time. Place the cursor in the statement to run.</small>
            )}
        </div>
    );
}
