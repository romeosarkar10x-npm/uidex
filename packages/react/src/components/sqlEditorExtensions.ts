import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorState, RangeSetBuilder, StateField } from "@codemirror/state";
import { Decoration, drawSelection, EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { statementRanges } from "../sql.js";
// CodeMirror owns these elements and installs its theme with each editor instance.
const editorTheme = EditorView.theme({
    "&": { height: "100%" },
    "&.cm-focused": { outline: "none" },
    ".cm-content": { padding: "12px 0" },
    ".cm-cursor": { borderLeftColor: "var(--uidex-paint-ink)" },
    ".cm-panels, .cm-tooltip": {
        backgroundColor: "var(--uidex-paint-soft)",
        color: "var(--uidex-paint-ink)",
        borderColor: "var(--uidex-paint-line)",
    },
    ".cm-placeholder": { color: "var(--uidex-paint-muted)" },
    // Match CodeMirror’s focused selection layer so its default color cannot override the theme.
    ".cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-content ::selection":
        {
            backgroundColor: "var(--uidex-paint-selection)",
        },
    ".cm-scroller": {
        overflow: "auto",
        font: 'var(--uidex-font-size, 14px)/1.6 var(--ux-font-mono, "IBM Plex Mono", ui-monospace, monospace)',
    },
    ".cm-tooltip.cm-tooltip-autocomplete > ul": {
        minWidth: "min(16rem, 80vw)",
        maxHeight: "15rem",
        fontFamily: 'var(--ux-font-mono, "IBM Plex Mono", ui-monospace, monospace)',
    },
    ".cm-tooltip.cm-tooltip-autocomplete": {
        backgroundColor: "var(--uidex-paint-editor)",
        border: "1px solid var(--uidex-paint-muted)",
    },
    ".cm-tooltip-autocomplete ul li[aria-selected]": {
        backgroundColor: "var(--uidex-paint-accent)",
        color: "var(--uidex-paint-on-accent)",
    },
    ".uidex-statement": { backgroundColor: "var(--uidex-paint-statement)" },
    ".cm-lineWrapping": { overflowWrap: "anywhere" },
    ".cm-completionDetail": { marginLeft: "auto", paddingLeft: "1rem", opacity: "0.85" },
    ".cm-tooltip-autocomplete li": { display: "flex" },
    ".cm-lineNumbers .cm-gutterElement": {
        boxSizing: "content-box",
        minWidth: "2ch",
        padding: "0 10px",
        fontVariantNumeric: "tabular-nums",
    },
    ".cm-gutters": {
        color: "var(--uidex-paint-muted)",
        background: "var(--uidex-paint-soft)",
        borderRight: "1px solid var(--uidex-paint-line)",
    },
});

const sqlHighlight = HighlightStyle.define([
    { tag: tags.comment, color: "var(--uidex-paint-comment)", fontStyle: "italic" },
    { tag: tags.keyword, color: "var(--uidex-paint-keyword)" },
    { tag: tags.string, color: "var(--uidex-paint-string)" },
    { tag: tags.typeName, color: "var(--uidex-paint-type)" },
    { tag: [tags.number, tags.bool, tags.null], color: "var(--uidex-paint-number)" },
    { tag: [tags.operator, tags.punctuation], color: "var(--uidex-paint-operator)" },
    { tag: tags.special(tags.string), color: "var(--uidex-paint-ink)" },
]);

export const statementList = StateField.define<ReturnType<typeof statementRanges>>({
    create: (state) => statementRanges(state.doc.toString()),
    update: (ranges, transaction) => (transaction.docChanged ? statementRanges(transaction.newDoc.toString()) : ranges),
});

export function statementAt(ranges: ReturnType<typeof statementRanges>, position: number) {
    let current;
    for (const range of ranges) {
        if (range.from > position) break;
        current = range;
    }
    return current;
}

function statementHighlight(state: EditorState) {
    const range = statementAt(state.field(statementList), state.selection.main.head);
    const result = new RangeSetBuilder<Decoration>();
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
    return result.finish();
}

const highlightTarget = StateField.define({
    create: statementHighlight,
    update: (value, transaction) =>
        transaction.docChanged || transaction.selection ? statementHighlight(transaction.state) : value,
    provide: (field) => EditorView.decorations.from(field),
});

export const editorAppearance = [
    editorTheme,
    drawSelection(),
    statementList,
    highlightTarget,
    syntaxHighlighting(sqlHighlight),
];
