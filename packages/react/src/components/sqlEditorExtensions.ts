import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorState, RangeSetBuilder, StateField } from "@codemirror/state";
import { Decoration, EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { statementRanges } from "../sql.js";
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
    ".uidex-statement": { backgroundColor: "#187c6514" },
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

export const editorAppearance = [editorTheme, statementList, highlightTarget, syntaxHighlighting(sqlHighlight)];
