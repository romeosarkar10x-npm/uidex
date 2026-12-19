import { indentUnit } from "@codemirror/language";
import { indentOptions, type ExplorerPreferences } from "../settings.js";
import { countColumn } from "@codemirror/state";
import { EditorView, showPanel, type ViewUpdate } from "@codemirror/view";

export const textMode = showPanel.of(() => {
    const dom = document.createElement("div");
    dom.className = "uidex-text-mode";
    dom.textContent = "--TEXT--";
    return { dom };
});

function cursorPosition(view: EditorView, setIndent: (unit: ExplorerPreferences["indentation"]) => void) {
    const dom = document.createElement("div");
    dom.className = "uidex-editor-status";
    const selected = document.createElement("span");
    selected.className = "uidex-selection-count";
    const position = document.createElement("span");
    position.className = "uidex-editor-position";
    const indent = document.createElement("select");
    indent.setAttribute("aria-label", "SQL indentation");
    indent.className =
        "uidex:rounded-none uidex:cursor-pointer uidex:border-0 uidex:bg-transparent uidex:hover:bg-line uidex:[font:inherit] uidex:text-inherit uidex:p-0";
    for (const { label, unit } of indentOptions) indent.add(new Option(label, unit));
    indent.onchange = () => {
        const option = indentOptions[indent.selectedIndex];
        if (option) setIndent(option.unit);
    };
    dom.append(selected, indent, position);
    position.dataset.uidexTip =
        "Line and display column. A caret after the last character occupies one additional column.";
    function render() {
        const { doc, selection, tabSize } = view.state;
        const line = doc.lineAt(selection.main.head);
        const column = 1 + countColumn(line.text, tabSize, selection.main.head - line.from);
        const width = Math.max(column, countColumn(line.text, tabSize));
        let count = 0;
        for (const { from, to } of selection.ranges) {
            if (from === to) continue;
            for (const chunk of doc.iterRange(from, to)) {
                count += chunk.length - (chunk.match(/[\u{10000}-\u{10ffff}]/gu)?.length ?? 0);
            }
        }
        selected.textContent = count ? String(count) + " selected" : "";
        position.textContent = `Ln ${String(line.number)}/${String(doc.lines)}  Col ${String(column)}/${String(width)}`;
    }
    indent.value = view.state.facet(indentUnit);
    render();
    return {
        dom,
        update(update: ViewUpdate) {
            if (update.state.facet(indentUnit) !== update.startState.facet(indentUnit))
                indent.value = update.state.facet(indentUnit);
            if (update.selectionSet || update.docChanged) render();
        },
    };
}

const statusTheme = EditorView.theme({
    ".cm-panels-bottom": { display: "flex", flexWrap: "wrap", alignItems: "baseline" },
    ".cm-panels-bottom > .cm-panel": { flexBasis: "100%" },
    ".cm-panels-bottom > .cm-vim-panel, .cm-panels-bottom > .uidex-text-mode": { flex: "1 1 auto", minWidth: "0" },
    ".cm-panels-bottom > .uidex-editor-status": {
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "flex-end",
        flex: "0 1 auto",
        marginLeft: "auto",
        paddingRight: "8px",
        whiteSpace: "pre",
        columnGap: "12px",
    },
    ".uidex-selection-count:empty": { display: "none" },
    ".uidex-text-mode": { padding: "0 10px" },
    ".uidex-text-mode, .cm-vim-panel, .cm-vim-panel input, .uidex-editor-status": {
        font: '12px/1.6 var(--ux-font-mono, "IBM Plex Mono", ui-monospace, monospace)',
        fontVariantNumeric: "tabular-nums",
    },
});

export const editorStatus = (setIndent: (unit: ExplorerPreferences["indentation"]) => void) => [
    showPanel.of((view) => cursorPosition(view, setIndent)),
    statusTheme,
];
