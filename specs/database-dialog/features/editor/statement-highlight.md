# Editor feature: Statement highlight

```
Module:     editor/statement-highlight
Status:     Optional
Depends on: running-sql (the run target, RUN-1)
If omitted: No visual cue; Run statement still works the same.
```

## Purpose

Shows which statement **Run statement / Shift+Enter** will send, before the user presses it.

## Behaviour

- **HL-1** When the run target's kind is `statement`, give its range a faint accent background. With a non-blank
  selection (kind `selection`) or no target, nothing is highlighted: the selection already shows what will run.
- **HL-2** Only while the editor **has focus**. When it loses focus, the highlight goes away; when focus comes back, it returns.
- **HL-3** Per line covered by the range:
  - if the range covers all of the line's **text** (leading and trailing whitespace ignored), highlight the **whole line**;
  - otherwise highlight **only the part inside the range**.

  So with `SELECT 1; SELECT 2; SELECT 3;` on one line and the caret in the middle statement, only `SELECT 2;` is marked.
- **HL-4** It follows edits. Typing inside the statement moves and stretches the highlight straight away; then the
  recomputed target replaces it.

## Acceptance criteria

- **Given** the 5-line SQL `SELECT * FROM customers; SELECT * FROM orders;SELECT count(*) FROM events;\n\nSELECT *\nFROM orders\nWHERE total > 100;`, **when** the caret is in `FROM orders` on line 4, **then** lines 3–5 are highlighted in full and line 1 isn't.
- **When** the caret is inside `SELECT * FROM orders;` on line 1, **then** only that part of line 1 is highlighted.
- **When** a range of text is selected, **then** there is no statement highlight.
