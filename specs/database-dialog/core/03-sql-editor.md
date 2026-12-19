# Core 03: SQL editor

```
Module:     sql-editor
Status:     Core
Depends on: console-layout
```

## Purpose

A multi-line code field for SQL. Any code-editor engine works (reference: CodeMirror 6 with `@codemirror/lang-sql`,
PostgreSQL dialect). A plain `<textarea>` is acceptable for a minimal build if it can report its selection and keeps
the keyboard rules below.

## Behaviour

- **EDITOR-1** Controlled text: shows `sql`, and reports every user edit at once. A change to `sql` from outside (table pick,
  Format) replaces the text **without** being reported back as a user edit.
- **EDITOR-2** Reports the main selection `{from, to}` (caret = empty selection) whenever the text or the selection changes.
  It reports the text change **before** the selection change, so the selection never refers to text the console doesn't
  have yet.
- **EDITOR-3** Line numbers in a gutter.
- **EDITOR-4** SQL syntax highlighting: keywords, type names, strings, double-quoted identifiers (NOT coloured as strings),
  numbers/booleans/null, comments (italic), operators and punctuation.
- **EDITOR-5** Long lines **wrap** (break anywhere, including mid-word) instead of scrolling sideways.
- **EDITOR-6** Placeholder when empty: `SELECT … — several statements run as one transaction`.
- **EDITOR-7** Accessible name: `SQL to run against the database`. Accessible description (screen-reader only) built from
  what's present:
  - with autocomplete: `Suggestions show while typing: arrows pick one, Tab takes it. Enter inserts a newline.`
  - with running: `Command or Control and Enter runs the selection or the statement at the cursor; with Shift, all of it.`
  - always: `Tab indents. To move focus out of the editor, press Escape, then Tab.`
- **EDITOR-8** Undo / redo history (Mod+Z / Mod+Shift+Z or Mod+Y). Outside changes (Format, table pick) are part of the
  history, so Mod+Z undoes a Format.
- **EDITOR-9** Disabled state: greyed out, cannot be focused or changed, not-allowed cursor.
- **EDITOR-10** Height: fixed by the console (see CONSOLE-7). The editor fills it and scrolls inside. No resize handle.

## Keyboard

| Keys | Action | Rule |
| --- | --- | --- |
| Tab | Accept the open suggestion if there is one; otherwise indent (selection → indent lines; caret → insert indentation). | EDITOR-11 |
| Shift+Tab | Outdent. | EDITOR-11 |
| Escape | 1st press: close suggestions if open; otherwise turn on **tab-focus mode** for 2 s (Tab/Shift+Tab move focus out) and **stop** the Escape from reaching the dialog. A 2nd Escape within 2 s is NOT stopped, so it closes the dialog. Any other key resets the count. | EDITOR-12 |
| Shift+Enter | Run current (selection or statement at cursor). MUST take priority over any "insert blank line" binding. | EDITOR-13 |
| Mod+Shift+Enter | Run all. | EDITOR-13 |

- **EDITOR-14** Escape-then-Tab exists because Tab indents. Without it keyboard users would be trapped in the field
  (WCAG 2.1.2). Don't remove it.

## Acceptance criteria

- **Given** the caret is in the editor, **when** the user presses Tab, **then** indentation is inserted and focus stays.
- **Given** focus is in the editor, **when** the user presses Escape then Tab, **then** focus moves to the next control and the dialog stays open.
- **Given** focus is in the editor, **when** the user presses Escape twice quickly, **then** the dialog closes.
- **Given** the user clicked Format, **when** they press Mod+Z, **then** the unformatted text comes back.
