import { createPortal } from "react-dom";
import { Select } from "./Select.js";
import { preventBrowserMenu } from "./preventBrowserMenu.js";
import { indentOptions, useExplorerSettings, explorerStyle, useExplorerTheme } from "../settings.js";
import { useOverlayScrollbars } from "./useOverlayScrollbars.js";
import { Tooltip } from "./Tooltip.js";
import { ResultToolbarSlot } from "./resultToolbarSlot.js";
import { button, primaryButton } from "./styles.js";
import { isolateHistory } from "@codemirror/commands";
import { formatSql, minifySql, statementRanges } from "../sql.js";
export { statementRanges } from "../sql.js";
import { useContext, useEffect, useMemo, useRef } from "react";
import { useStore } from "zustand";
import { useSqlEditorView, type EditorCache } from "./useSqlEditorView.js";
import { statementAt } from "./sqlEditorExtensions.js";
import { FormatIcon, PlayIcon, StopIcon } from "../icons.js";
import { SqlEditorMenu } from "./SqlEditorMenu.js";
import { QueryTimer } from "./QueryTimer.js";
import { tabLabel, type Explorer } from "../store.js";

export function SqlEditor({ explorer, fillHeight = false }: { explorer: Explorer; fillHeight?: boolean }) {
    useOverlayScrollbars();
    const { settings } = useExplorerSettings();
    const theme = useExplorerTheme(settings.theme);
    const profile = useStore(explorer.store, (s) => s.profile);
    const tab = useStore(explorer.store, (s) => s.activeTab);
    const tabs = useStore(explorer.store, (s) => s.tabs);
    const isData = useStore(explorer.store, (s) => s.dataTabs.has(s.activeTab));
    const firstProfile = useRef("");
    if (!firstProfile.current) firstProfile.current = profile;
    const profileKey = profile === firstProfile.current ? "" : profile;
    const cache = useMemo<EditorCache>(() => ({ tabs: new Map(), focusTab: null }), [explorer, profileKey]);
    useEffect(() => {
        for (const key of cache.tabs.keys()) if (!tabs.includes(key)) cache.tabs.delete(key);
    }, [cache, tabs]);
    if (isData) return null;
    return (
        <div
            data-component="SqlEditor"
            onContextMenu={preventBrowserMenu}
            data-uidex-theme={theme}
            style={explorerStyle(settings)}
            className={`uidex:scrollbars uidex:flex uidex:flex-col ${fillHeight ? "uidex:flex-1 uidex:min-h-0" : "uidex:h-[max(15rem,calc(100cqh_-_22rem))]"}`}
        >
            <Tooltip />
            <ProfileEditor key={JSON.stringify([profileKey, tab])} explorer={explorer} cache={cache} tab={tab} />
        </div>
    );
}

function ProfileEditor({ explorer, cache, tab }: { explorer: Explorer; cache: EditorCache; tab: number }) {
    const toolbarSlot = useContext(ResultToolbarSlot);
    const draft = useStore(explorer.store, (s) => s.draft);
    const enabled = useStore(explorer.store, (s) => !!s.connection?.capabilities.execute);
    const canCancel = useStore(explorer.store, (s) => s.connection?.capabilities.cancellation !== false);
    const runningElsewhere = useStore(explorer.store, (s) =>
        s.runningTab !== null && s.runningTab !== s.activeTab ? tabLabel(s, s.runningTab) : null,
    );
    const syntaxDiagnostics = useStore(explorer.store, (s) => !!s.connection?.capabilities.syntaxDiagnostics);
    const catalogBusy = useStore(explorer.store, (s) => s.catalogBusy);
    const connectionBusy = catalogBusy || runningElsewhere !== null;
    const scripts = useStore(explorer.store, (s) => !!s.connection?.capabilities.scripts);
    const fullSql = useStore(explorer.store, (s) => s.connection?.mode === "fullSql");
    const runAllDescription = fullSql
        ? "statements in order. Earlier changes may persist if a later statement fails."
        : "all SQL in one transaction.";
    const phase = useStore(explorer.store, (s) => s.phase);
    const busy = ["executing", "fetching", "stopping"].includes(phase);
    const {
        vimEnabled,
        indentHost,
        preferences,
        instructions,
        container,
        view,
        menu,
        closeMenu,
        selection,
        trigger,
        clipboardStatus,
        copyText,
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
    const shortcut = "Shift+Enter";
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
                starts a new line. {shortcut} runs the selection or the statement at the cursor.
                {scripts && ` Command or Control with Shift and Enter runs ${runAllDescription}`}
                {vimEnabled &&
                    ' Use "+yy to copy a line, "+y to copy a visual selection, and "+p to paste. In Insert mode, press Ctrl+R then + to paste from the clipboard.'}
                {vimEnabled
                    ? "In Normal mode, gt or Ctrl+N selects the next SQL tab, gT or Ctrl+P selects the previous one, and Tab jumps forward. Tab indents in Insert mode."
                    : "Tab indents."}{" "}
                To move focus out of the editor, press Escape, then Tab. Shift+F10 opens actions for the current
                statement.
            </span>
            <div
                data-disabled={!enabled || undefined}
                className="uidex:data-disabled:opacity-60 uidex:data-disabled:cursor-not-allowed uidex:data-disabled:[&_.cm-content]:cursor-not-allowed uidex:[contain:size] uidex:min-h-[3rem] uidex:flex-1 uidex:overflow-hidden uidex:bg-editor"
                ref={container}
            />
            {indentHost &&
                createPortal(
                    <Select
                        label="SQL indentation"
                        variant="inline"
                        value={preferences.settings.indentation}
                        options={indentOptions.map(({ label, unit }) => ({ label, value: unit }))}
                        onChange={(indentation) => {
                            preferences.onSettingsChange({ ...preferences.settings, indentation });
                        }}
                    />,
                    indentHost,
                )}
            {menu && view.current && (
                <SqlEditorMenu
                    point={menu}
                    editor={view.current}
                    mac={mac}
                    enabled={enabled}
                    vimEnabled={vimEnabled}
                    selected={selected}
                    hasStatement={!!menu.range}
                    canFormat={enabled && !busy && !!menu.range}
                    canRun={enabled && !busy && !connectionBusy && currentAllowed}
                    canRunAll={enabled && !busy && !connectionBusy && allAllowed}
                    syntaxDiagnostics={syntaxDiagnostics}
                    onClose={closeMenu}
                    onRun={run}
                    onPaste={(plain) => void paste(plain)}
                    onFormat={(minify) => {
                        editSql("statement", minify ? minifySql : formatSql, menu.range);
                    }}
                    onCopy={() => {
                        if (menu.range)
                            void copyText(draft.slice(menu.range.from, menu.range.to).trimEnd(), "Current SQL copied");
                    }}
                />
            )}
            <div className="uidex:flex uidex:flex-wrap uidex:items-center uidex:flex-none uidex:gap-[6px] uidex:px-[8px] uidex:py-[6px] uidex:bg-soft uidex:[border-top:1px_solid_var(--uidex-paint-line)]">
                {busy ? (
                    canCancel && (
                        <button
                            className={button}
                            type="button"
                            onClick={() => void explorer.stop()}
                            data-uidex-tip="Stop the running query"
                            disabled={phase === "stopping"}
                        >
                            <StopIcon />
                            Stop
                        </button>
                    )
                ) : (
                    <>
                        <button
                            className={primaryButton}
                            type="button"
                            disabled={!enabled || connectionBusy || !currentAllowed}
                            data-uidex-tip={`Runs ${selected ? "the selected SQL" : "the statement at the cursor"} (${shortcut})`}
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
                            data-uidex-tip={`Runs ${runAllDescription} (${mac ? "⌘⇧Enter" : "Ctrl+Shift+Enter"})`}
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
                            data-uidex-tip={`Formats the statement at the cursor (undo with ${mac ? "⌘Z" : "Ctrl+Z"})`}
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
                            data-uidex-tip={`Formats all the SQL in the editor (undo with ${mac ? "⌘Z" : "Ctrl+Z"})`}
                        >
                            Format all
                        </button>
                    </>
                )}
                {clipboardStatus && <small role="status">{clipboardStatus}</small>}
                {formatProblem && (
                    <span role="alert" className="uidex:text-error">
                        Couldn't format the SQL: it doesn't parse. Fix it and try again.
                    </span>
                )}
                {runningElsewhere !== null && <small role="status">{runningElsewhere} is using this connection.</small>}
                <div className="uidex:ml-auto uidex:flex uidex:has-[nav]:[&>small]:flex-[1_1_9rem] uidex:has-[nav]:[&>small]:text-right uidex:has-[nav]:[&>small]:text-balance uidex:has-[nav]:[&>small]:leading-tight uidex:has-[nav]:flex-auto uidex:has-[nav]:basis-[min(100%,25rem)] uidex:flex-wrap uidex:items-center uidex:justify-end uidex:gap-x-2 uidex:gap-y-0.5 uidex:has-[>:only-child:empty]:hidden">
                    <QueryTimer explorer={explorer} />
                    {toolbarSlot && <div ref={toolbarSlot.attach} className="uidex:empty:hidden" />}
                </div>
            </div>
            {!scripts && ranges.length > 1 && (
                <small>Run one statement at a time. Place the cursor in the statement to run.</small>
            )}
        </div>
    );
}
