import { indentUnit } from "@codemirror/language";
import { editorStatus, textMode } from "./editorStatus.js";
import { acceptCompletion, autocompletion, closeCompletion, completionKeymap } from "@codemirror/autocomplete";
import { getCM, Vim } from "@replit/codemirror-vim";
import { useExplorerSettings } from "../settings.js";
import { postgresSupport } from "../sql.js";

import {
    defaultKeymap,
    history,
    historyField,
    isolateHistory,
    historyKeymap,
    indentLess,
    indentMore,
} from "@codemirror/commands";

import { Compartment, EditorState, Prec, Transaction } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, placeholder, runScopeHandlers } from "@codemirror/view";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import type { Explorer } from "../store.js";
import type { MenuPoint } from "./ActionMenu.js";
import { editorAppearance, statementAt, statementList } from "./sqlEditorExtensions.js";
import { sqlDiagnostics } from "./sqlDiagnostics.js";
import { cursorTrail } from "./cursorTrail.js";
import { relativeNumbers, vimEditorExtensions, vimTabDirection } from "./vimEditorExtensions.js";

function isCtrlBracket(event: KeyboardEvent) {
    return event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && event.key === "[";
}

function rememberEditor(state: EditorState) {
    return { doc: state.doc, selection: state.selection, history: state.field(historyField) };
}
export interface EditorCache {
    tabs: Map<number, ReturnType<typeof rememberEditor>>;
    focusTab: number | null;
}

export function useSqlEditorView(explorer: Explorer, cache: EditorCache, tab: number, enabled: boolean) {
    const preferences = useExplorerSettings();
    const {
        indentation: unit,
        vimMode: vimEnabled,
        vimCursorTrails: trailsEnabled,
        wordWrap,
        lineNumbers: numbers,
        fontSize,
    } = preferences.settings;
    const [indentHost, setIndentHost] = useState<HTMLElement | null>(null);
    const status = useMemo(() => editorStatus(setIndentHost), []);
    const [formatProblem, setFormatProblem] = useState(false);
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
    const [selection, select] = useState(() => cache.tabs.get(tab)?.selection.main ?? { from: 0, to: 0, head: 0 });
    const trigger = useRef<((all: boolean) => void) | null>(null);
    useEffect(() => {
        const parent = container.current;
        if (!parent) return;
        const language = new Compartment();
        const state = explorer.store.getState();
        const connectionSettings = new Compartment();
        const extensionsFor = (connection: typeof state.connection) => [
            sqlDiagnostics(explorer, connection),
            placeholder(
                connection?.mode === "fullSql"
                    ? "SELECT … — use BEGIN and COMMIT to group statements"
                    : "SELECT … — several statements run as one transaction",
            ),
        ];
        const cached = cache.tabs.get(tab);
        const restore = cached?.doc.toString() === state.draft ? cached : undefined;
        let escapeUntil = 0;
        function openMenu(editor: EditorView, pos: number, point: MenuPoint) {
            const range = statementAt(editor.state.field(statementList), pos);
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
                    editorAppearance,
                    connectionSettings.of(extensionsFor(state.connection)),
                    history(),
                    ...(restore ? [historyField.init(() => restore.history)] : []),
                    language.of(postgresSupport(state.catalog, state.builtIns, state.routines)),

                    access.of([]),
                    EditorView.contentAttributes.of({
                        "aria-label": "SQL to run against the database",
                        "aria-describedby": instructions,
                        "aria-multiline": "true",
                    }),
                    Prec.highest(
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
                                const cm = getCM(view);
                                const vimState = cm?.state.vim;
                                const direction = vimState && vimTabDirection(event, vimState);
                                if (direction) {
                                    const { tabs } = explorer.store.getState();
                                    const next = tabs[(tabs.indexOf(tab) + direction + tabs.length) % tabs.length];
                                    Vim.handleKey(cm, "<Esc>", "user");
                                    if (next !== undefined && next !== tab) {
                                        cache.focusTab = next;
                                        explorer.selectTab(next);
                                    }
                                    return true;
                                }
                                if (
                                    event.key === "+" &&
                                    cm &&
                                    vimState?.insertMode &&
                                    vimState.inputState.keyBuffer.join("") === "<C-r>"
                                ) {
                                    // Vim reads internal registers synchronously. Only + needs the browser clipboard.
                                    vimState.inputState.keyBuffer.length = 0;
                                    cm.signal("vim-command-done", undefined);
                                    void paste(true);
                                    return true;
                                }
                                if (vimState && !vimState.insertMode && runScopeHandlers(view, event, "sql-vim"))
                                    return true;
                                if (event.key === "Enter" && runScopeHandlers(view, event, "sql-run")) return true;
                                if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
                                    const pos = view.state.selection.main.head;
                                    const box = view.coordsAtPos(pos) ?? view.contentDOM.getBoundingClientRect();
                                    return openMenu(view, pos, { x: box.left, y: box.bottom });
                                }
                                if (event.key === "Escape" || (vimState && isCtrlBracket(event))) {
                                    const dismissed = closeCompletion(view);
                                    event.stopPropagation();
                                    if (event.key === "Escape" && (vimState || !dismissed)) {
                                        escapeUntil = performance.now() + 2000;
                                        view.setTabFocusMode(2000);
                                    }
                                    // Vim must process the key before we cancel any unhandled browser action.
                                    return !vimState;
                                }
                                if (event.key === "Tab" && performance.now() < escapeUntil) {
                                    escapeUntil = 0;
                                    event.stopImmediatePropagation();
                                    return false;
                                }
                                escapeUntil = 0;
                                // Keep command-mode Tab out of the completion and indentation keymaps.
                                if (
                                    event.key === "Tab" &&
                                    cm &&
                                    vimState &&
                                    !vimState.insertMode &&
                                    !event.ctrlKey &&
                                    !event.metaKey &&
                                    !event.altKey
                                ) {
                                    if (!event.shiftKey && !vimState.visualMode) Vim.handleKey(cm, "<C-i>", "user");
                                    return true;
                                }
                                return false;
                            },
                        }),
                    ),
                    // Vim leaves Escape unhandled in Normal mode, which can close a host dialog.
                    EditorView.domEventHandlers({
                        keydown: (event, view) => (event.key === "Escape" || isCtrlBracket(event)) && !!getCM(view),
                    }),
                    keymap.of([
                        {
                            scope: "sql-run",
                            key: "Shift-Enter",
                            run: () => {
                                trigger.current?.(false);
                                return true;
                            },
                        },
                        {
                            scope: "sql-vim",
                            key: "Mod-c",
                            run: (view) => {
                                const { from, to } = view.state.selection.main;
                                void copyText(
                                    from === to ? view.state.doc.lineAt(from).text : view.state.sliceDoc(from, to),
                                );
                                return true;
                            },
                        },
                        {
                            scope: "sql-run",
                            key: "Mod-Enter",
                            run: (view) => {
                                const mode = getCM(view)?.state.vim;
                                // Consume the key in Normal mode so CodeMirror doesn't insert a line either.
                                if (mode && !mode.insertMode && !mode.visualMode) return true;
                                trigger.current?.(false);
                                return true;
                            },
                        },
                        {
                            scope: "sql-run",
                            key: "Mod-Shift-Enter",
                            run: () => {
                                trigger.current?.(true);
                                return true;
                            },
                        },
                        {
                            key: "Tab",
                            run: (view) => {
                                const { state } = view;
                                if (state.selection.ranges.some((range) => !range.empty)) return indentMore(view);
                                view.dispatch(
                                    state.update(state.replaceSelection(state.facet(indentUnit)), {
                                        scrollIntoView: true,
                                        userEvent: "input",
                                    }),
                                );
                                return true;
                            },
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
            if (s.connection !== previous.connection)
                editor.dispatch({ effects: connectionSettings.reconfigure(extensionsFor(s.connection)) });
            if (s.catalog !== previous.catalog || s.builtIns !== previous.builtIns || s.routines !== previous.routines)
                editor.dispatch({ effects: language.reconfigure(postgresSupport(s.catalog, s.builtIns, s.routines)) });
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
            cache.tabs.set(tab, rememberEditor(editor.state));
            editor.destroy();
            view.current = null;
        };
    }, [access, explorer, instructions, cache, tab]);
    useEffect(() => {
        view.current?.dispatch({
            effects: access.reconfigure([
                enabled && vimEnabled ? vimEditorExtensions : textMode,
                numbers ? (enabled && vimEnabled ? relativeNumbers : lineNumbers()) : [],
                wordWrap ? EditorView.lineWrapping : [],
                indentUnit.of(unit),
                status,
                enabled && vimEnabled && trailsEnabled ? cursorTrail : [],
                enabled
                    ? [
                          autocompletion({ icons: false, defaultKeymap: false, interactionDelay: 0 }),
                          Prec.highest(
                              keymap.of([
                                  {
                                      scope: "sql-vim",
                                      key: "Mod-Shift-v",
                                      run: () => {
                                          void paste(true);
                                          return true;
                                      },
                                  },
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
        // CodeMirror recreates the gutter when switching between absolute and relative numbers.
        const gutter = view.current?.scrollDOM.querySelector<HTMLElement>(".cm-lineNumbers");
        if (gutter) gutter.dataset.component = "LineNumbers";
        if (cache.focusTab === tab) {
            cache.focusTab = null;
            view.current?.focus();
        }
    }, [access, enabled, explorer, unit, vimEnabled, trailsEnabled, cache, tab, numbers, wordWrap, status]);
    useEffect(() => {
        view.current?.requestMeasure();
    }, [fontSize]);
    async function copyText(text: string, message = "Copied to clipboard") {
        try {
            await navigator.clipboard.writeText(text);
            setClipboardStatus(message);
        } catch {
            setClipboardStatus("Couldn't copy to the clipboard");
        }
    }
    async function paste(plain: boolean) {
        const editor = view.current;
        if (!editor) return;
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
                setClipboardStatus(
                    `Clipboard access unavailable. Press ${/Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘V" : "Ctrl+V"} to paste.`,
                );
        }
    }
    return {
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
    };
}
