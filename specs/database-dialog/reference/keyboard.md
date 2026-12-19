# Keyboard and pointer reference

Mod = ⌘ on macOS, Ctrl elsewhere. Shortcut labels in the UI follow the platform: `⌘⇧Enter` on macOS,
`Ctrl+Shift+Enter` elsewhere.

## Dialog

| Keys | Where | Action | Rule |
| --- | --- | --- | --- |
| Escape | anywhere, nothing inner wants it | Close the dialog | SHELL-2/3 |
| Tab / Shift+Tab | anywhere | Move focus; it stays inside the modal | SHELL-1 |

## Editor

| Keys | Action | Rule |
| --- | --- | --- |
| Shift+Enter | Run selection / statement at cursor | EDITOR-13, RUN |
| Mod+Enter | Alternate shortcut for Run current in Text and Vim Insert or Visual mode | EDITOR-13 |
| Mod+Shift+Enter | Run all | EDITOR-13 |
| Tab / Shift+Tab | Accept suggestion, or indent / outdent | EDITOR-11 |
| Escape | Close suggestions; else enter tab-focus mode for 2 s (stops the event once) | EDITOR-12 |
| Escape, Tab | Leave the editor | EDITOR-14 |
| Escape, Escape | Close the dialog | EDITOR-12 |
| Mod+Z / Mod+Shift+Z | Undo / redo (including Format and table picks) | EDITOR-8 |
| ↑ ↓, Enter | Choose and accept a suggestion | AC |

## Sidebar

| Input | Action | Rule |
| --- | --- | --- |
| Toggle click | Dock/hide (wide) or float/hide (narrow) | LAYOUT-3/4 |
| Escape (floating) | Dismiss the sidebar, keep the dialog | LAYOUT-6 |
| Backdrop click (floating) | Dismiss | LAYOUT-5 |
| Resizer drag | Resize; commit on release | LAYOUT-14/15 |
| Resizer double-click | Reset to the default width | LAYOUT-16 |
| Resizer ← / → (Shift) | ∓16px (64px) | LAYOUT-17 |
| Resizer Home / End | Min / max width | LAYOUT-17 |
| Chevron | Expand/collapse the columns | LIST-7 |
| Table name | Replace the SQL with `SELECT * FROM … LIMIT 100;` | LIST-9 |

## Result grid (grid focused)

| Input | Action | Rule |
| --- | --- | --- |
| Click / Shift+click / Mod+click a cell | Select / extend / toggle | CELL-1 |
| Drag | Rectangle, auto-scrolls past the edges | CELL-2/3 |
| Click # (± Shift / Mod) | Row(s) | CELL-4 |
| Click # header | Select all | CELL-5 |
| Click header | Sort (desc → asc → none) | SORT-3 |
| Mod+click / Shift+click header | Toggle / extend columns | CELL-9 |
| Arrows (± Shift) | Move / extend | CELL-10 |
| Mod+Arrows (± Shift) | To the edge | CELL-10 |
| Mod+A | Select all | CELL-10 |
| Mod+C | Copy as TSV | COPY-1 |
| Escape | Clear the selection (stops the event) | CELL-10 |
| Right-click / menu key / Shift+F10 | Copy menu | COPY-2/3 |
| Menu: ↑ ↓ Home End Enter Esc Tab | Navigate / pick / close | COPY-4 |
| Result tabs: ← → | Switch results | RESULT-4 |

## Confirmation dialogs

| Keys | Action |
| --- | --- |
| Enter (on open) | Cancel (it has focus) |
| Escape | Close the confirmation only |
