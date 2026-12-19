import { Prec } from "@codemirror/state";
import { drawSelection, EditorView, gutter, GutterMarker } from "@codemirror/view";
import { vim, type vimState } from "@replit/codemirror-vim";

class LineNumber extends GutterMarker {
    constructor(readonly number: number) {
        super();
    }
    override eq(other: LineNumber) {
        return this.number === other.number;
    }
    override toDOM() {
        return document.createTextNode(String(this.number));
    }
}

const relativeNumbers = gutter({
    class: "cm-lineNumbers",
    lineMarker(view, line) {
        const current = view.state.doc.lineAt(view.state.selection.main.head).number;
        const number = view.state.doc.lineAt(line.from).number;
        return new LineNumber(number === current ? number : Math.abs(number - current));
    },
    lineMarkerChange: (update) => update.docChanged || update.selectionSet,
    initialSpacer: (view) => new LineNumber(view.state.doc.lines),
    updateSpacer: (spacer, update) => (update.docChanged ? new LineNumber(update.state.doc.lines) : spacer),
});

const theme = EditorView.theme({
    // Vim draws the Normal cursor itself. CodeMirror draws the Insert cursor.
    ".cm-scroller:not(.cm-vimMode) .cm-cursor": {
        border: "0",
        width: "1ch",
        backgroundColor: "currentColor",
        opacity: "0.45",
    },
});

export const vimEditorExtensions = [Prec.high(vim({ status: true })), drawSelection(), relativeNumbers, theme];

export function vimTabDirection(event: KeyboardEvent, mode: vimState) {
    const { keyBuffer, operator } = mode.inputState;
    if (
        mode.insertMode ||
        mode.visualMode ||
        mode.exMode ||
        operator ||
        event.altKey ||
        event.metaKey ||
        event.isComposing
    )
        return 0;
    if (event.ctrlKey && !event.shiftKey && !keyBuffer.length) {
        if (event.key === "n") return 1;
        if (event.key === "p") return -1;
    }
    if (!event.ctrlKey && keyBuffer.length === 1 && keyBuffer[0] === "g") {
        if (event.key === "t") return event.shiftKey ? -1 : 1;
        if (event.key === "T") return -1;
    }
    return 0;
}
