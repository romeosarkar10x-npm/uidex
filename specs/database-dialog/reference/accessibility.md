# Accessibility reference

Accessible names below are exact reference strings. Tests can use them as selectors, e.g.
`getByRole("button", { name: "Run all" })`.

## Landmarks and regions

| Element | Role | Name |
| --- | --- | --- |
| Dialog | dialog (modal) | `Database` (labelled by its title) |
| Sidebar | complementary (`<aside>`) | `The database's tables` |
| Schema group | region (section) | `Schema {schema}` |
| Kind group | region (section) | `Tables` / `Views` |
| SQL panel | region (section) | `SQL` |
| Statement log | list (`<ol>`) | `Statements` |
| Result tabs | tablist | `Results` |
| Result table | grid (with cell selection) or table | `{command}` or `Result` |
| Copy menu | menu | `Copy the selected cells` |
| Columns of a table | list | `Columns of {name}` |

## Controls

| Control | Role | Name / state |
| --- | --- | --- |
| Close | button | `Close` |
| Title info | button | `About Database` |
| Scope | radio group / segmented | `Database`; tip `About the database setting` |
| Sidebar toggle | button | `Show tables` / `Hide tables`; `aria-expanded` |
| Resizer | separator (vertical, focusable) | `Resize the tables`; `aria-valuenow/min/max` |
| Filter | searchbox | `Filter the tables by name` |
| Refresh | button | `Refresh the tables` |
| Expand | button | `Show the columns of {name}` / `Hide the columns of {name}`; `aria-expanded` |
| Pick | button | `{name}` (+ note, + count); tooltip `Put a query of it in the SQL` |
| Column markers | img | `primary key`, `foreign key to {ref}`, `unique`; `NN` is an `<abbr title="NOT NULL">` |
| Editor | textbox (multi-line) | `SQL to run against the database`; description per EDITOR-7 |
| Run | button | `Run statement` / `Run selection` |
| Run all / Format / Stop | button | `Run all`, `Format`, `Stop` |
| Export / Clear / Reset | button | `Export .sql` (`Exporting…`), `Clear all rows…` (`Clearing…`), `Reset…` |
| Sort header | button inside `columnheader` | column name; `aria-sort` on the header cell |
| Select-all header | columnheader | `#`, tooltip `Select every cell` |
| Shortcuts tip | button | `Selecting and copying cells` |
| Take over | button | `Use it here`; status line `role="status"` |

## Live regions

| Region | Politeness |
| --- | --- |
| Copy status | `role="status"` (polite) |
| Take-over progress | `role="status"` |
| Run timer while running | `aria-live="off"` (don't announce each tick) |

## Focus rules

1. Opening the modal moves focus inside; closing returns it to the opener.
2. Confirmation dialogs focus **Cancel** first.
3. Escape-then-Tab leaves the editor (no keyboard trap).
4. Closing the copy menu returns focus to the grid.
5. Header-based selection focuses the grid without scrolling.
6. A hidden sidebar is `inert`.
7. Disabled editor: `aria-disabled="true"`, not focusable.
8. With grid selection, the grid uses `aria-activedescendant`. Focus stays on the table element; cells aren't individually tabbable.

## Motion

Sidebar slide and other transitions respect `prefers-reduced-motion: reduce`.
