# Core 04: Running SQL

```
Module:     running-sql
Status:     Core
Depends on: sql-editor
```

## Purpose

Turns editor text into backend `query` calls, with clear feedback while a run is in flight, a way to stop it, and how
long it took.

## Run scopes

| Scope | Trigger | Text sent |
| --- | --- | --- |
| **current** | Run statement / Run selection button, Shift+Enter | The **run target** (below). |
| **all** | Run all button, Mod+Shift+Enter | The whole editor text. |

### Run target algorithm (RUN-1)

Inputs: `sql`, `selection {from, to}` (either order). Output: `{kind: "selection" | "statement", from, to}` or `null`.

1. Clamp and order: `from = min(sel.from, sel.to, len)`, `to = min(max(sel.from, sel.to), len)`.
2. If `sql[from..to]` has any non-whitespace → `{kind: "selection", from, to}`.
3. Otherwise split `sql` into **statements** (RUN-2). Walk them in order and keep the last one whose `start <= to`.
   This gives the statement the caret is in, or right after, or the nearest one above it when the caret sits between statements.
4. None found → `null`. (The caret is above the first statement, or there's no SQL.)

Recompute it on every text or selection change.

### Statement splitting (RUN-2)

- Split on top-level `;` using **PostgreSQL lexical rules**: ignore `;` inside `'strings'`, `"identifiers"`,
  `$tag$ dollar-quoted bodies $tag$`, `-- line comments` and `/* block comments */`.
- A statement's range runs from its first token to its terminating `;` (included), or to the end of the text.
- Drop empty statements (`;;`, whitespace or comment only).

> **Reference implementation:** the Lezer PostgreSQL parser from `@codemirror/lang-sql`; each top-level `Statement` node
> is a statement. A hand-written tokenizer is fine if it follows the rules above.

Examples (`|` = caret):

| SQL | Target |
| --- | --- |
| `SELECT 1;\|` | `SELECT 1;` |
| `SELECT 1;  SEL\|ECT 2;` | `SELECT 2;` |
| `SELECT 1;\n\n\|\nSELECT 2;` | `SELECT 1;` (the nearest above) |
| `\|\n\nSELECT 1;` | `null` |
| `SELECT ';' AS x;\| SELECT 2;` | `SELECT ';' AS x;` |

## When a run may start (RUN-3)

`canRun = enabled && result is not loading && tables outcome is not "busy"`

A run starts only if **all** of these hold. Otherwise the trigger does nothing (no error, no message):

- `canRun`;
- for scope `current`: the target is not `null`;
- no run is already in flight;
- the text to send has non-whitespace content.

## Starting and finishing (RUN-4)

1. Create an abort handle; set `result = loading`; set `timing = { started: now }`.
2. Call `query(databaseId, text, signal)`.
3. On resolve: clear the abort handle; **if the console is gone, stop**. Otherwise:
   - `result = shiftErrorPosition(outcome, part.from)` (RUN-5);
   - `ranSql = text`; `runCount += 1`;
   - `timing = { started, tookMs: now − started, stopped: outcome.kind === "aborted" }`;
   - if `outcome.kind === "done" && outcome.value.ok`, **refresh the table list** (keep the old list showing while it
     loads), so the sidebar reflects the latest database state.

### Error position shifting (RUN-5)

When only part of the text ran (a selection or a statement starting at offset `part.from`), a SQL error's `position`
counts from the start of that part. Add `part.from` so it counts from the start of the **whole editor text**. That
way "At character N of the SQL." matches what the user sees. Leave it alone when `part.from === 0`, the run succeeded,
the outcome isn't `done`, or there is no position.

## Run bar (RUN-6)

When **idle** (result not loading), in order:

| Control | Label | Enabled when | Tooltip |
| --- | --- | --- | --- |
| Primary button, ▶ icon | `Run selection` if target kind is selection, else `Run statement` | `canRun && target != null` | `Runs the selected SQL (Shift+Enter)` / `Runs the statement at the cursor (Shift+Enter)` |
| Secondary button | `Run all` | `canRun && sql.trim() !== ""` | `Runs all the SQL, as one transaction (⌘⇧Enter)` |
| *(format module)* | `Format` | see module | |

When **running**: all of the above are replaced by a single button **Stop** (filled-square icon), tooltip
`Stops the database mid-query; what it had kept stays`. Clicking it aborts the handle. The run then ends as `aborted`.

After the buttons: the format problem text (format module) and then the **run time** (RUN-7).

Run current uses `Shift+Enter` on every platform. Run all uses `⌘⇧Enter` on macOS and `Ctrl+Shift+Enter` elsewhere.

## Run time (`RunTime`) (RUN-7)

- Hidden until the first run.
- While running: a small pulsing dot, then `Running {duration}`, updated about every 100 ms. Screen readers MUST NOT
  announce each update (`aria-live="off"`).
- After: `Took {duration}`, or `Stopped after {duration}` if the run was aborted. It stays until the next run starts.
- Duration format: see `reference/formatting.md` (`412 ms`, `6.35 s`, `1 m 35 s`).

## Acceptance criteria

- **Given** the SQL `SELECT 1; SELECT 2;` with the caret inside `SELECT 2`, **when** Shift+Enter is pressed, **then** exactly `SELECT 2;` is sent.
- **Given** a non-blank selection, **then** the primary button reads `Run selection` and sends exactly the selected text.
- **Given** a run is in flight, **then** only `Stop` shows, and Shift+Enter does nothing.
- **Given** Stop is clicked, **then** the timer reads `Stopped after …` and the result area shows `Stopped. What the database had kept is still there.`
- **Given** a permitted data change succeeds, **then** the table list reloads.
- **Given** a UIDEX PostgreSQL connection in write mode, **when** `CREATE TABLE` is submitted, **then** the UI shows `Only queries and data changes are supported` and the table is not created.
- **Given** the second statement of the text (starting at offset 20) fails at its position 6, **then** the error text says `At character 26 of the SQL.`
- **Given** an empty editor, **then** Run all is disabled and Mod+Shift+Enter does nothing.
