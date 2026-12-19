import { startCompletion } from "@codemirror/autocomplete";
import { openLintPanel } from "@codemirror/lint";
import type { EditorView } from "@codemirror/view";
import { getCM } from "@replit/codemirror-vim";
import { useExplorerSettings } from "../settings.js";
import { ActionMenu, type MenuPoint } from "./ActionMenu.js";

interface SqlEditorMenuProps {
    point: MenuPoint;
    editor: EditorView;
    enabled: boolean;
    vimEnabled: boolean;
    mac: boolean;
    selected: boolean;
    hasStatement: boolean;
    canFormat: boolean;
    canRun: boolean;
    canRunAll: boolean;
    syntaxDiagnostics: boolean;
    onClose: () => void;
    onRun: (all: boolean) => void;
    onCopy: () => void;
    onPaste: (plain: boolean) => void;
    onFormat: (minify: boolean) => void;
}

export function SqlEditorMenu({
    point,
    editor,
    enabled,
    vimEnabled,
    mac,
    selected,
    hasStatement,
    canFormat,
    canRun,
    canRunAll,
    syntaxDiagnostics,
    onClose,
    onRun,
    onCopy,
    onPaste,
    onFormat,
}: SqlEditorMenuProps) {
    const { settings, onSettingsChange } = useExplorerSettings();
    const trailsEnabled = settings.vimCursorTrails;
    const mode = getCM(editor)?.state.vim;
    const vimCommands = mode && !mode.insertMode;
    return (
        <div data-component="SqlEditorMenu" className="uidex:contents">
            <ActionMenu
                point={point}
                label="Current SQL"
                actions={[
                    { value: "copy", label: "Copy current SQL", disabled: !hasStatement },
                    {
                        value: "paste",
                        label: "Paste",
                        hint: vimCommands ? '"+p' : vimEnabled ? "Ctrl+R then +" : mac ? "⌘V" : "Ctrl+V",
                        disabled: !enabled,
                    },
                    {
                        value: "plain",
                        label: "Paste as plain text",
                        hint: vimCommands ? (mac ? "⌘⇧V" : "Ctrl+Shift+V") : "",
                        disabled: !enabled,
                    },
                    { value: "format", label: "Format current SQL", disabled: !canFormat },
                    { value: "minify", label: "Minify current SQL", disabled: !canFormat },
                    {
                        value: "run",
                        label: selected ? "Run selection" : "Run statement",
                        hint: vimCommands && !mode.visualMode ? "Shift+Enter" : mac ? "⌘Enter" : "Ctrl+Enter",
                        disabled: !canRun,
                        divider: true,
                    },
                    {
                        value: "all",
                        label: "Run all",
                        hint: mac ? "⌘⇧Enter" : "Ctrl+Shift+Enter",
                        disabled: !canRunAll,
                    },
                    { value: "suggest", label: "Show SQL suggestions", hint: "Ctrl+Space", disabled: !enabled },
                    ...(syntaxDiagnostics
                        ? [
                              {
                                  value: "problems" as const,
                                  label: "Show SQL problems",
                                  hint: mac ? "⌘⇧M" : "Ctrl+Shift+M",
                              },
                          ]
                        : []),
                    {
                        value: "vim",
                        label: vimEnabled ? "Disable Vim mode" : "Enable Vim mode",
                        title: "Use Vim commands in the SQL editor",
                        divider: true,
                    },
                    ...(vimEnabled
                        ? [
                              {
                                  value: "trails" as const,
                                  label: trailsEnabled ? "Disable cursor trails" : "Enable cursor trails",
                                  title: "Show a trail after large Vim cursor movements in the SQL editor",
                              },
                          ]
                        : []),
                ]}
                onClose={onClose}
                onPick={(action) => {
                    switch (action) {
                        case "copy":
                            onCopy();
                            break;
                        case "paste":
                        case "plain":
                            onPaste(action === "plain");
                            break;
                        case "format":
                        case "minify":
                            onFormat(action === "minify");
                            break;
                        case "run":
                        case "all":
                            onRun(action === "all");
                            break;
                        case "problems":
                            openLintPanel(editor);
                            break;
                        case "suggest":
                            startCompletion(editor);
                            break;
                        case "vim":
                            onSettingsChange({ ...settings, vimMode: !vimEnabled });
                            break;
                        case "trails":
                            onSettingsChange({ ...settings, vimCursorTrails: !trailsEnabled });
                            break;
                    }
                }}
            />
        </div>
    );
}
