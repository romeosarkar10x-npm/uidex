import { button, buttonBase } from "./styles.js";
import { acceptCompletion, autocompletion, closeCompletion, completionKeymap } from "@codemirror/autocomplete";
import { formatSql, minifySql, postgresSupport, statementRanges } from "../sql.js";
export { statementRanges } from "../sql.js";
import {
    defaultKeymap,
    history,
    historyField,
    isolateHistory,
    historyKeymap,
    indentLess,
    indentMore,
    insertTab,
} from "@codemirror/commands";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { Compartment, EditorState, Prec, RangeSetBuilder, StateField, Transaction } from "@codemirror/state";
import { Decoration, EditorView, keymap, lineNumbers, placeholder } from "@codemirror/view";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { tags } from "@lezer/highlight";
import { useStore } from "zustand";
import { FormatIcon, PlayIcon, StopIcon } from "../icons.js";
import { ActionMenu, type MenuPoint } from "./ActionMenu.js";
import { QueryTimer } from "./QueryTimer.js";
import type { Explorer } from "../store.js";

// CodeMirror owns these elements and installs its theme with each editor instance.
const editorTheme = EditorView.theme({
    "&": { height: "100%" },
    "&.cm-focused": { outline: "2px solid #1266ad", outlineOffset: "-2px" },
    ".cm-scroller": {
        overflow: "auto",
        font: '14px/1.6 var(--ux-font-mono, "IBM Plex Mono", ui-monospace, monospace)',
    },
    ".cm-tooltip.cm-tooltip-autocomplete > ul": {
        minWidth: "min(16rem, 80vw)",
        maxHeight: "15rem",
        fontFamily: 'var(--ux-font-mono, "IBM Plex Mono", ui-monospace, monospace)',
    },
    ".cm-tooltip.cm-tooltip-autocomplete": {
        backgroundColor: "#fcfdfd",
        border: "1px solid #4b6070",
    },
    ".cm-tooltip-autocomplete ul li[aria-selected]": { backgroundColor: "#145c50", color: "white" },
    "&.cm-focused .uidex-statement": { backgroundColor: "#187c6514" },
    ".cm-lineWrapping": { overflowWrap: "anywhere" },
    ".cm-completionDetail": { marginLeft: "auto", paddingLeft: "1rem", opacity: "0.85" },
    ".cm-tooltip-autocomplete li": { display: "flex" },
    ".cm-content": { padding: "12px 0" },
    ".cm-gutters": { color: "#4b6070", background: "#f2f6f7", borderRight: "1px solid #cbd5db" },
});

const sqlHighlight = HighlightStyle.define([
    { tag: tags.comment, color: "#536872", fontStyle: "italic" },
    { tag: tags.keyword, color: "#72418a" },
    { tag: tags.string, color: "#176151" },
    { tag: tags.typeName, color: "#265381" },
    { tag: [tags.number, tags.bool, tags.null], color: "#805115" },
    { tag: [tags.operator, tags.punctuation], color: "#455666" },
    { tag: tags.special(tags.string), color: "#172f42" },
]);

const statementList = StateField.define<ReturnType<typeof statementRanges>>({
    create: (state) => statementRanges(state.doc.toString()),
    update: (ranges, transaction) => (transaction.docChanged ? statementRanges(transaction.newDoc.toString()) : ranges),
});

function statementAt(ranges: ReturnType<typeof statementRanges>, position: number) {
    let current;
    for (const range of ranges) {
        if (range.from > position) break;
        current = range;
    }
    return current;
}

function statementHighlight(state: EditorState) {
    const { from, to } = state.selection.main;
    const result = new RangeSetBuilder<Decoration>();
    if (!state.sliceDoc(from, to).trim()) {
        const range = statementAt(state.field(statementList), to);
        if (range) {
            const lastLine = state.doc.lineAt(range.to).number;
            for (let n = state.doc.lineAt(range.from).number; n <= lastLine; n++) {
                const line = state.doc.line(n);
                const start = Math.max(line.from, range.from),
                    end = Math.min(line.to, range.to);
                if (!state.sliceDoc(line.from, start).trim() && !state.sliceDoc(end, line.to).trim())
                    result.add(line.from, line.from, Decoration.line({ class: "uidex-statement" }));
                else if (end > start) result.add(start, end, Decoration.mark({ class: "uidex-statement" }));
            }
        }
    }
    return result.finish();
}

const highlightTarget = StateField.define({
    create: statementHighlight,
    update: (value, transaction) =>
        transaction.docChanged || transaction.selection ? statementHighlight(transaction.state) : value,
    provide: (field) => EditorView.decorations.from(field),
});

function rememberEditor(state: EditorState) {
    return { doc: state.doc, selection: state.selection, history: state.field(historyField) };
}
type EditorCache = Map<number, ReturnType<typeof rememberEditor>>;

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
        <ProfileEditor
            key={JSON.stringify([profileKey, tab])}
            explorer={explorer}
            cache={cache}
            tab={tab}
            fillHeight={fillHeight}
        />
    );
}

function ProfileEditor({
    explorer,
    cache,
    tab,
    fillHeight,
}: {
    explorer: Explorer;
    cache: EditorCache;
    tab: number;
    fillHeight: boolean;
}) {
    const draft = useStore(explorer.store, (s) => s.draft);
    const enabled = useStore(explorer.store, (s) => !!s.connection?.capabilities.execute);
    const runningElsewhere = useStore(explorer.store, (s) => (s.runningTab !== s.activeTab ? s.runningTab : null));
    const catalogBusy = useStore(explorer.store, (s) => s.catalogBusy);
    const connectionBusy = catalogBusy || runningElsewhere !== null;
    const [formatProblem, setFormatProblem] = useState(false);
    const scripts = useStore(explorer.store, (s) => !!s.connection?.capabilities.scripts);
    const phase = useStore(explorer.store, (s) => s.phase);
    const busy = ["executing", "fetching", "more", "stopping"].includes(phase);
    const instructions = useId();
    const container = useRef<HTMLDivElement>(null);
    const view = useRef<EditorView | null>(null);
    const [menu, setMenu] = useState<(MenuPoint & { range?: { from: number; to: number } }) | null>(null);
    const clipboardRequest = useRef(0);
    const [clipboardStatus, setClipboardStatus] = useState("");
    const closeMenu = useCallback(() => {
        setMenu(null);
        view.current?.focus();
    }, []);
    const access = useMemo(() => new Compartment(), []);
    const [selection, select] = useState(() => cache.get(tab)?.selection.main ?? { from: 0, to: 0, head: 0 });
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
    const trigger = useRef(run);
    trigger.current = run;
    useEffect(() => {
        const parent = container.current;
        if (!parent) return;
        const language = new Compartment();
        const state = explorer.store.getState();
        const cached = cache.get(tab);
        const restore = cached?.doc.toString() === state.draft ? cached : undefined;
        let escapeUntil = 0;
        function openMenu(editor: EditorView, pos: number, point: MenuPoint) {
            const range = statementAt(editor.state.field(statementList), pos);
            if (!range && editor.state.readOnly) return false;
            clipboardRequest.current++;
            closeCompletion(editor);
            setClipboardStatus("");
            setMenu({ ...point, ...(range && { range }) });
            return true;
        }
        const editor = new EditorView({
            parent,
            state: EditorState.create({
                doc: state.draft,
                ...(restore && { selection: restore.selection }),
                extensions: [
                    editorTheme,
                    lineNumbers(),
                    history(),
                    ...(restore ? [historyField.init(() => restore.history)] : []),
                    statementList,
                    highlightTarget,
                    language.of(postgresSupport(state.catalog, state.builtIns)),
                    syntaxHighlighting(sqlHighlight),
                    EditorView.lineWrapping,
                    placeholder("SELECT … — several statements run as one transaction"),
                    access.of([]),
                    EditorView.contentAttributes.of({
                        "aria-label": "SQL to run against the database",
                        "aria-describedby": instructions,
                        "aria-multiline": "true",
                    }),
                    EditorView.domEventHandlers({
                        contextmenu(event, view) {
                            const point = { x: event.clientX, y: event.clientY };
                            const pos = view.posAtCoords(point, false);
                            const selection = view.state.selection.main;
                            if (pos < selection.from || pos > selection.to)
                                view.dispatch({ selection: { anchor: pos } });
                            return openMenu(view, pos, point);
                        },
                        keydown(event, view) {
                            if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
                                const pos = view.state.selection.main.head;
                                const box = view.coordsAtPos(pos) ?? view.contentDOM.getBoundingClientRect();
                                return openMenu(view, pos, { x: box.left, y: box.bottom });
                            }
                            if (event.key === "Escape") {
                                if (closeCompletion(view)) {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    return true;
                                }
                                if (performance.now() < escapeUntil) {
                                    escapeUntil = 0;
                                    return false;
                                }
                                escapeUntil = performance.now() + 2000;
                                view.setTabFocusMode(2000);
                                event.preventDefault();
                                event.stopPropagation();
                                return true;
                            }
                            if (event.key === "Tab" && performance.now() < escapeUntil) {
                                escapeUntil = 0;
                                event.stopImmediatePropagation();
                                return false;
                            }
                            escapeUntil = 0;
                            return false;
                        },
                    }),
                    keymap.of([
                        {
                            key: "Mod-Enter",
                            run: () => {
                                trigger.current(false);
                                return true;
                            },
                        },
                        {
                            key: "Mod-Shift-Enter",
                            run: () => {
                                trigger.current(true);
                                return true;
                            },
                        },
                        {
                            key: "Tab",
                            run: (view) => (view.state.selection.main.empty ? insertTab(view) : indentMore(view)),
                            shift: indentLess,
                        },
                        ...historyKeymap,
                        ...defaultKeymap,
                    ]),
                    EditorView.updateListener.of((update) => {
                        if (update.docChanged) {
                            setMenu(null);
                            setClipboardStatus("");
                            setFormatProblem(false);
                            const text = update.state.doc.toString();
                            if (explorer.store.getState().draft !== text) explorer.store.setState({ draft: text });
                        }
                        if (update.docChanged || update.selectionSet) {
                            clipboardRequest.current++;
                            const { from, to, head } = update.state.selection.main;
                            select({ from, to, head });
                        }
                    }),
                ],
            }),
        });
        view.current = editor;
        const off = explorer.store.subscribe((s, previous) => {
            if (s.activeTab !== state.activeTab) return;
            if (s.catalog !== previous.catalog || s.builtIns !== previous.builtIns)
                editor.dispatch({ effects: language.reconfigure(postgresSupport(s.catalog, s.builtIns)) });
            if (s.draft !== editor.state.doc.toString())
                editor.dispatch({
                    changes: { from: 0, to: editor.state.doc.length, insert: s.draft },
                    selection: { anchor: s.profile === previous.profile ? s.draft.length : 0 },
                    annotations:
                        s.profile === previous.profile ? isolateHistory.of("full") : Transaction.addToHistory.of(false),
                });
        });
        return () => {
            off();
            cache.set(tab, rememberEditor(editor.state));
            editor.destroy();
            view.current = null;
        };
    }, [access, explorer, instructions, cache, tab]);
    useEffect(() => {
        view.current?.dispatch({
            effects: access.reconfigure([
                enabled
                    ? [
                          autocompletion({ icons: false, defaultKeymap: false, interactionDelay: 0 }),
                          Prec.highest(
                              keymap.of([
                                  ...completionKeymap.filter(
                                      (binding) => binding.key !== "Enter" && binding.key !== "Escape",
                                  ),
                                  { key: "Tab", run: acceptCompletion },
                              ]),
                          ),
                      ]
                    : [],
                EditorState.readOnly.of(!enabled),
                EditorView.editable.of(enabled),
                EditorView.contentAttributes.of({
                    "aria-disabled": String(!enabled),
                    ...(enabled ? { tabindex: "0" } : {}),
                }),
            ]),
        });
    }, [access, enabled, explorer]);
    async function copyStatement(text: string) {
        try {
            await navigator.clipboard.writeText(text);
            setClipboardStatus("Current SQL copied");
        } catch {
            setClipboardStatus("Couldn't copy to the clipboard");
        }
    }
    async function paste(plain: boolean) {
        const editor = view.current;
        if (!editor || !enabled) return;
        const request = ++clipboardRequest.current;
        try {
            const text = await navigator.clipboard.readText();
            if (!text || view.current !== editor || request !== clipboardRequest.current || editor.state.readOnly)
                return;
            if (!plain && typeof DataTransfer !== "undefined" && typeof ClipboardEvent !== "undefined") {
                const data = new DataTransfer();
                data.setData("text/plain", text);
                const event = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data });
                if (event.clipboardData && !editor.contentDOM.dispatchEvent(event)) return;
            }
            editor.dispatch(editor.state.replaceSelection(editor.state.toText(text)), {
                userEvent: "input.paste",
                scrollIntoView: true,
            });
        } catch {
            if (view.current === editor && request === clipboardRequest.current)
                setClipboardStatus(`Clipboard access unavailable. Press ${mac ? "⌘V" : "Ctrl+V"} to paste.`);
        }
    }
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
        <div
            data-component="SqlEditor"
            className={`uidex:flex uidex:flex-col ${fillHeight ? "uidex:flex-1 uidex:min-h-0" : "uidex:h-[max(15rem,calc(100cqh_-_22rem))]"}`}
        >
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
                    component="SqlEditorMenu"
                    actions={[
                        { value: "copy", label: "Copy current SQL", disabled: !menu.range },
                        { value: "paste", label: "Paste", disabled: !enabled },
                        { value: "plain", label: "Paste as plain text", disabled: !enabled },
                        { value: "format", label: "Format current SQL", disabled: !enabled || busy || !menu.range },
                        { value: "minify", label: "Minify current SQL", disabled: !enabled || busy || !menu.range },
                    ]}
                    onClose={closeMenu}
                    onPick={(action) => {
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
                        title="Stops the database mid-query; what it had kept stays"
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
                {runningElsewhere !== null && (
                    <small role="status">SQL {runningElsewhere} is using this connection.</small>
                )}
                <QueryTimer explorer={explorer} />
            </div>
            {!scripts && ranges.length > 1 && (
                <small>Run one statement at a time. Place the cursor in the statement to run.</small>
            )}
        </div>
    );
}
