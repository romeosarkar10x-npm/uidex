# Table sidebar 02: Table list (`TableSidebar`, `TableRow`, `ColumnRow`)

```
Module:     table-sidebar/table-list
Status:     Optional
Depends on: table-sidebar/layout, adapter.tables
If omitted: No browsing. Autocomplete (if present) can still call `tables` itself for names.
```

## Purpose

Shows the database's tables and views, grouped by schema and kind. Each one opens to show its columns with key and
constraint markers, and one click puts a `SELECT` of it in the editor.

## Anatomy

```
┌──────────────────────────────┐
│ [≡]  [ Filter tables     ] ⟳ │  ← top bar (toggle lives in the corner)
├──────────────────────────────┤
│ public                       │  ← schema heading (only when >1 schema exists)
│ TABLES 3                     │
│ › customers            250   │
│ ⌄ orders              2.4K   │
│     id       🔑     integer  │
│     customer_id 🔗 NN integer │
│     status          text     │
│ VIEWS 1                      │
│ › order_totals               │
│ sales                        │
│ TABLES 1                     │
│ › Order Events   foreign     │
├──────────────────────────────┤
│ 4 tables · 1 view            │  ← footer
└──────────────────────────────┘
```

## Container

- **LIST-1** A landmark `<aside>` named `The database's tables`. It fills the sidebar height: top bar, then a scrolling
  body, then a fixed footer. Text in the body can't be selected (it's a tree of controls).

## Top bar

- **LIST-2** **Filter** search field: placeholder `Filter tables`, accessible name `Filter the tables by name`. Shown only
  when the console is enabled and the listing is `done` with at least one table.
- **LIST-3** **Refresh** icon button: name and tooltip `Refresh the tables`. Disabled while off or while a load or refresh
  is running. Its icon spins while loading or refreshing (not when off).

## When the list loads (LIST-4)

| Trigger | How |
| --- | --- |
| Console mounts while enabled; console becomes enabled | Initial load: body shows the loading state. |
| Refresh button | Reload, keeping the current list showing (`refreshing = true`). |
| A run finishes with `ok: true` | Reload, keeping the list. |
| Clear all rows finishes (either way) | Reload, keeping the list. |
| Reset finishes `done` (and enabled) | Reload, keeping the list. |
| Take-over finishes `done` | Reload, keeping the list. |

A reload's answer replaces the list, **including with an error** (a reload can turn a list into a warning).

## Body states (LIST-5)

Pick the first that matches:

| State | Body |
| --- | --- |
| Console disabled (scope extra) | `The database is off. Turn it on to see its tables.` |
| First load in flight | `Opening the database…` |
| Outcome not `done` | Warning callout with the problem text (OUTCOME-1). If `busy` and take-over is available, the **TakeOver** block below it. |
| `done`, empty | `No tables yet. The model can create them, or you can, with SQL.` *(product-specific; generic: `No tables yet. Create one with SQL.`)* |
| `done`, filter matches nothing | `No tables match “{trimmed filter}”.` (curly quotes) |
| `done` | The grouped list (LIST-6). |

## Filtering and grouping (LIST-6)

1. **Filter:** trim and lowercase the query. Keep tables where `"{schema}.{name}"` lowercased **contains** it. Empty
   query → all. (So `sales.` lists a whole schema.)
2. **Schema headings** appear only if **any table in the full list** (not only the filtered ones) is outside `public`.
   This way headings don't appear and disappear while typing.
3. Schemas appear in the order their first table appears in the (backend-sorted) list. Each schema is a section named
   `Schema {schema}` with a heading showing the schema name. Sections are separated visually.
4. Inside each schema (or in the single list when there are no headings), two **groups**, each shown only if non-empty:
   - **Tables**: every kind except `view` and `materialized view` (so `table`, `foreign table`, partitioned…);
   - **Views**: `view` and `materialized view`.

   A group is a section named `Tables` / `Views`, with a small uppercase heading followed by the **count of rows shown**
   in that group.
5. The filter text and the open/closed state of each table survive reloads (state lives in the list component, keyed by
   `"{schema}.{name}"`). They reset when the console remounts.

## TableRow (LIST-7…10)

Two side-by-side buttons in one hoverable row:

- **LIST-7** **Expand toggle** (chevron, rotates 90° when open): `aria-expanded`; accessible name
  `Show the columns of {name}` / `Hide the columns of {name}`; tooltip `Show the columns` / `Hide the columns`.
- **LIST-8** **Pick button** (rest of the row), tooltip `Put a query of it in the SQL`. Content:
  - the table name (monospace, truncated with ellipsis);
  - a kind note when the group doesn't say it all: `materialized` for materialized views, `foreign` for foreign tables;
  - right-aligned **row count** if `rows` is defined: compact format (`250`, `9,999`, `30.1K`, `2.4M`), tooltip with
    the exact `{n} row(s)` (`2,400 rows`).
- **LIST-9** **Pick action:** **replace** the whole editor text with
  `SELECT * FROM {qualified} LIMIT 100;` where `qualified = quote(name)` if schema is `public`, else
  `quote(schema).quote(name)`.
  `quote(id)` = `id` unchanged if it matches `^[a-z_][a-z0-9_]*$`, else `"` + id with `"` doubled + `"`.
  Examples: `customers` → `customers`; `Order Events` in `sales` → `sales."Order Events"`.
  It counts as a user edit (it is saved by SQL persistence and clears a format problem), Mod+Z undoes it, and it does
  **not** run. A floating sidebar closes (LAYOUT-7).
- **LIST-10** Expanded: a nested list named `Columns of {name}` of ColumnRows, or `No columns` if there are none.

## ColumnRow (LIST-11)

One row per column, indented under its table:

- column name (monospace, truncated);
- markers, in this order, each a small icon with an accessible name:
  - 🔑 `primary key` if `primaryKey`;
  - 🔗 `foreign key to {references}` if `references`;
  - ◈ `unique` if `unique`;
  - a small boxed `NN` abbreviation with tooltip `NOT NULL` if `!nullable && !primaryKey` (a primary key is NOT NULL
    anyway, so it isn't marked twice);
- the type, right-aligned, muted, monospace, at most half the row width, truncated.
- Whole-row tooltip: every fact joined with ` · `, leaving out missing ones:
  `{name} · {type} · {nullable ? "nullable" : "not null"} · primary key · unique · foreign key to {ref} · default {expr}`.

## Footer (LIST-12)

One line, truncated:

| State | Text |
| --- | --- |
| disabled | `Off` |
| first load | `Opening…` |
| not done | `Can't be listed` |
| done | `{n} table(s)`, plus ` · {m} view(s)` if m > 0, where views = view + materialized view, tables = the rest |

Counts are over the **whole** list, whatever the filter.

## Acceptance criteria

- **Given** tables only in `public`, **then** no schema headings show, only `TABLES n` / `VIEWS m`.
- **Given** one table in `sales`, **then** every schema gets a heading, even when the filter hides all `sales` tables.
- **Given** the filter `order`, **then** `orders`, `order_totals` and `sales.Order Events` show; group counts update; the footer doesn't change.
- **Given** a click on `Order Events` in `sales`, **then** the editor reads `SELECT * FROM sales."Order Events" LIMIT 100;` and nothing runs.
- **Given** `orders` is expanded, **when** the list reloads after a run, **then** `orders` stays expanded.
- **Given** a column `id integer PRIMARY KEY`, **then** it shows a key icon and no `NN`.
- **Given** 60 tables, **then** the body scrolls while the top bar and footer stay put.
