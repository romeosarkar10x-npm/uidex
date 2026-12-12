import { button, buttonBase } from "./styles.js";
import {
    acceptCompletion,
    autocompletion,
    closeCompletion,
    completionKeymap,
    type Completion,
    type CompletionContext,
} from "@codemirror/autocomplete";
import type { CatalogColumn } from "@uidex-kit/protocol";
import { defaultKeymap, history, historyKeymap, indentLess, indentMore, insertTab } from "@codemirror/commands";
import { PostgreSQL, sql } from "@codemirror/lang-sql";
import { HighlightStyle, syntaxHighlighting, syntaxTree } from "@codemirror/language";
import { Compartment, EditorState, Prec } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, placeholder } from "@codemirror/view";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { tags } from "@lezer/highlight";
import { useStore } from "zustand";
import { PlayIcon, StopIcon } from "../icons.js";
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
        fontFamily: 'var(--ux-font-mono, "IBM Plex Mono", ui-monospace, monospace)',
    },
    ".cm-tooltip.cm-tooltip-autocomplete": {
        backgroundColor: "#fcfdfd",
        border: "1px solid #4b6070",
    },
    ".cm-tooltip-autocomplete ul li[aria-selected]": { backgroundColor: "#145c50", color: "white" },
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

function postgresSupport(catalog: readonly CatalogColumn[]) {
    const tables = new Map<string, string[]>();
    const tableOptions: Completion[] = [];
    const quote = (name: string) => '"' + name.replaceAll('"', '""') + '"';
    for (const { schema, table, column } of catalog) {
        // CodeMirror treats unescaped dots in a namespace key as path separators.
        const path = [schema, table].map((name) => name.replaceAll(".", "\\.")).join(".");
        const columns = tables.get(path);
        if (columns) columns.push(column);
        else {
            tables.set(path, [column]);
            tableOptions.push({
                label: table,
                detail: schema,
                type: "type",
                apply: quote(schema) + "." + quote(table),
                boost: 10,
            });
        }
    }
    function completeTable(context: CompletionContext) {
        const prefix = context.matchBefore(/[\p{L}\p{N}_$]*$/u);
        const from = prefix?.from ?? context.pos;
        const before = context.state.sliceDoc(Math.max(0, from - 512), from);
        const clause = /\b(?:FROM|JOIN|UPDATE|INTO)\s+$/i.exec(before);
        if (!clause) return null;
        const keywordStart = from - clause[0].length;
        const token = syntaxTree(context.state).resolveInner(keywordStart, 1);
        if (token.name !== "Keyword" || token.from !== keywordStart) return null;
        return { from, options: tableOptions, validFor: /^[\p{L}\p{N}_$]*$/u };
    }
    return [
        sql({
            dialect: PostgreSQL,
            schema: Object.fromEntries(tables),
            defaultSchema: catalog.some((column) => column.schema === "public") ? "public" : "",
            upperCaseKeywords: true,
        }),
        PostgreSQL.language.data.of({ autocomplete: completeTable }),
    ];
}

export function statementRanges(sql: string) {
    const ranges: { from: number; to: number }[] = [];
    for (let node = PostgreSQL.language.parser.parse(sql).topNode.firstChild; node; node = node.nextSibling) {
        if (node.name === "Statement" && /[^;\s]/.test(sql.slice(node.from, node.to)))
            ranges.push({ from: node.from, to: node.to });
    }
    return ranges;
}

export function SqlEditor({ explorer }: { explorer: Explorer }) {
    const draft = useStore(explorer.store, (s) => s.draft);
    const enabled = useStore(explorer.store, (s) => !!s.connection?.capabilities.execute);
    const scripts = useStore(explorer.store, (s) => !!s.connection?.capabilities.scripts);
    const phase = useStore(explorer.store, (s) => s.phase);
    const busy = ["executing", "fetching", "more", "stopping"].includes(phase);
    const instructions = useId();
    const container = useRef<HTMLDivElement>(null);
    const view = useRef<EditorView | null>(null);
    const access = useMemo(() => new Compartment(), []);
    const [selection, select] = useState({ from: 0, to: 0 });
    const ranges = useMemo(() => statementRanges(draft), [draft]);
    const selectionText = draft.slice(selection.from, selection.to);
    const selected = !!selectionText.trim();
    const part = ranges.filter((s) => s.from <= selection.to).at(-1);
    const target = selected ? selectionText : part ? draft.slice(part.from, part.to) : "";
    const multiSelection = selected && statementRanges(selectionText).length !== 1;
    const currentAllowed = !!target && (!multiSelection || scripts);
    const allAllowed = !!draft.trim() && (scripts || ranges.length === 1);
    const mac = /Mac|iPhone|iPad/.test(navigator.userAgent);
    const shortcut = mac ? "⌘Enter" : "Ctrl+Enter";
    const run = (all: boolean) => {
        if (!enabled || busy || (all ? !allAllowed : !currentAllowed)) return;
        void explorer.run(all ? draft : target, scripts && (all || multiSelection));
    };
    const trigger = useRef(run);
    trigger.current = run;
    useEffect(() => {
        const parent = container.current;
        if (!parent) return;
        const language = new Compartment();
        let escapeUntil = 0;
        const editor = new EditorView({
            parent,
            state: EditorState.create({
                doc: explorer.store.getState().draft,
                extensions: [
                    editorTheme,
                    lineNumbers(),
                    history(),
                    language.of(postgresSupport(explorer.store.getState().catalog)),
                    syntaxHighlighting(sqlHighlight),
                    EditorView.lineWrapping,
                    placeholder("SELECT …"),
                    access.of([]),
                    EditorView.contentAttributes.of({
                        "aria-label": "SQL to run against the database",
                        "aria-describedby": instructions,
                        "aria-multiline": "true",
                    }),
                    EditorView.domEventHandlers({
                        keydown(event, view) {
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
                        if (update.docChanged) explorer.store.setState({ draft: update.state.doc.toString() });
                        if (update.docChanged || update.selectionSet) {
                            const { from, to } = update.state.selection.main;
                            select({ from, to });
                        }
                    }),
                ],
            }),
        });
        view.current = editor;
        const off = explorer.store.subscribe((s, previous) => {
            if (s.catalog !== previous.catalog)
                editor.dispatch({ effects: language.reconfigure(postgresSupport(s.catalog)) });
            if (s.draft !== editor.state.doc.toString())
                editor.dispatch({
                    changes: { from: 0, to: editor.state.doc.length, insert: s.draft },
                    selection: { anchor: s.draft.length },
                });
        });
        return () => {
            off();
            editor.destroy();
            view.current = null;
        };
    }, [access, explorer, instructions]);
    useEffect(() => {
        view.current?.dispatch({
            effects: access.reconfigure([
                enabled
                    ? [
                          autocompletion({ defaultKeymap: false, interactionDelay: 0 }),
                          Prec.highest(
                              keymap.of([
                                  ...completionKeymap.filter((binding) => binding.key !== "Enter"),
                                  { key: "Tab", run: acceptCompletion },
                              ]),
                          ),
                      ]
                    : [],
                EditorState.readOnly.of(!enabled),
                EditorView.editable.of(enabled),
                EditorView.contentAttributes.of({ "aria-disabled": String(!enabled), tabindex: enabled ? "0" : "-1" }),
            ]),
        });
    }, [access, enabled, explorer]);
    return (
        <div data-component="SqlEditor">
            <span className="uidex:sr-only" id={instructions}>
                Command or Control and Enter runs the selection or the statement at the cursor. With Shift, it runs the
                whole editor as one transaction. Control+Space opens SQL suggestions. Use arrow keys to choose, Tab to
                insert, and Escape to dismiss. With suggestions closed, Tab indents. To move focus out of the editor,
                press Escape, then Tab.
            </span>
            <div
                className="uidex:h-[max(10rem,calc(100cqh_-_25rem))] uidex:overflow-hidden uidex:bg-[#fcfdfd] uidex:border uidex:border-solid uidex:border-line"
                ref={container}
            />
            <div className="uidex:flex uidex:flex-wrap uidex:items-center uidex:gap-[8px] uidex:my-[12px]">
                {busy ? (
                    <button
                        className={button}
                        type="button"
                        onClick={() => void explorer.stop()}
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
                            disabled={!enabled || !currentAllowed}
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
                            disabled={!enabled || !allAllowed}
                            title={`Runs all the SQL, as one transaction (${mac ? "⌘⇧Enter" : "Ctrl+Shift+Enter"})`}
                            onClick={() => {
                                run(true);
                            }}
                        >
                            Run all
                        </button>
                    </>
                )}
                <QueryTimer explorer={explorer} />
            </div>
            {!scripts && ranges.length > 1 && (
                <small>Run one statement at a time. Place the cursor in the statement to run.</small>
            )}
        </div>
    );
}
