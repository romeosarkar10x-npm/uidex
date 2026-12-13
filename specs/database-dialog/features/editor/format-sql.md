# Editor feature: Format SQL

```
Module:     editor/format-sql
Status:     Optional
Depends on: sql-editor, running-sql (it lives in the run bar)
If omitted: No Format button and no format problem text.
```

## Control

- **FMT-1** Provide `Format statement` and `Format all` actions after the run controls. Each action names its scope.
- **FMT-2** Disable both when the console is disabled or the SQL is blank. Disable `Format statement` when the caret has no statement target. Hide both during execution.

## Behaviour

- **FMT-3** `Format all` formats the entire draft. `Format statement` formats the statement containing the caret, using the preceding statement when the caret is between statements. A selection uses its active end as the caret. Preserve text outside the target.
- **FMT-4** Output rules (PostgreSQL dialect):
  - keywords, function names and data types in UPPER CASE;
  - 4-space indentation;
  - **comments kept**;
  - a statement goes on **one line if it fits** within **100 characters**. If it doesn't, it's broken by clause
    (`SELECT …`, `FROM …`, `WHERE …`), and any clause or bracketed list that fits goes back on one line;
  - lines are never joined across a comment or inside a string, so only whitespace between tokens changes;
  - Named and numbered placeholders may use either prefix (`$name`, `$1`, `:name`, `:1`).
- **FMT-5** If the result equals the input, do nothing (no edit, no history entry).
- **FMT-6** Otherwise replace the text as a **user edit** (it's saved by SQL persistence) that **Mod+Z undoes** in one step.
- **FMT-7** If the formatter can't parse the SQL: leave the text alone and show, in the run bar after the buttons, a
  danger-toned line `Couldn't format the SQL: it doesn't parse. Fix it and try again.` It clears on the **next edit**
  (typing, picking a table, a successful format).

> **Reference implementation:** `formatSql(sql, { lineWidth: 100 })` in `src/lib/sql/format.ts`, built on
> `sql-formatter` (`language: "postgresql"`, `keywordCase/functionCase/dataTypeCase: "upper"`, `tabWidth: 4`), followed
> by a pass that joins runs of lines that fit.

## Acceptance criteria

- **Given** `select id,name from customers where id=1`, **when** Format all is clicked, **then** the text becomes `SELECT id, name FROM customers WHERE id = 1` (one line, it fits).
- **Given** a long query, **then** each clause that fits goes on its own line. Reference output:

  ```sql
  SELECT c.id, c.name, c.email, COUNT(o.id) AS orders, SUM(o.total) AS spent
  FROM customers c LEFT JOIN orders o ON o.customer_id = c.id
  WHERE c.created_at > NOW() - INTERVAL '30 days'
  GROUP BY c.id, c.name, c.email
  ORDER BY spent DESC
  LIMIT 20
  ```
- **Given** `SELEC FROM (`, **then** the text doesn't change and the parse message shows; typing one character clears it.
