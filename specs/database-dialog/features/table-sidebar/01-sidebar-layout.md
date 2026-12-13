# Table sidebar 01: Sidebar layout (`SidebarLayout`, `SidebarResizer`)

```
Module:     table-sidebar/layout
Status:     Optional
Depends on: console-layout
If omitted: The console takes the full dialog width; no toggle button. (The table-list module can't be used without it.)
```

## Purpose

A left panel beside the console that can be **docked** (it pushes the console over) in wide windows, **floating**
(over the console, with a dimmed backdrop) in narrow windows, **hidden**, and **resized** by dragging its edge. It is
a general layout. The table list (`02-table-list.md`) is what goes inside it.

## Inputs

| Input | Reference value | Meaning |
| --- | --- | --- |
| `name` | `"tables"` | Used in accessible names ("Show tables", "Resize the tables"). |
| `widths` | `{ initial: 288, min: 200, max: 560 }` (px) | Starting width and drag limits. |
| `initialWidth` | from `initialSidebar.width` | Clamped to `[min, max]` and rounded. |
| `open` | from `initialSidebar.open` (default `true`) | Whether it's docked **when the window is wide**. |
| `dockQuery` | `(min-width: 48rem)` | Media query for "wide enough to dock". Evaluated against the **window**. |
| `maxWidth` | `50%` | The sidebar is never wider than this share of the layout, whatever its set width. |
| `peek` | `false` | Hover-to-peek turned off in this dialog (see LAYOUT-12). |

## Modes

| Window | `open` | Mode | Console |
| --- | --- | --- | --- |
| wide | true | **docked** | Starts right of the sidebar. |
| wide | false | hidden | Full width. |
| narrow | any | hidden, or **floating** after the toggle is clicked | Full width; floating covers it with a dimmed backdrop. |

`docked` is passed to the console so its top bar can make room for the toggle when the sidebar isn't docked (CONSOLE-3).

## Toggle button (LAYOUT-1…4)

- **LAYOUT-1** One icon-only button, **always in the same place** (the layout's top-left corner), above both the
  sidebar and the console. It doesn't move when the sidebar opens or closes.
- **LAYOUT-2** Accessible name and tooltip: `Hide tables` when docked or floating, `Show tables` otherwise.
  `aria-expanded` = whether the sidebar is visible. Its icon differs between the open and closed states.
- **LAYOUT-3** In a **wide** window: flips docked ↔ hidden **and** reports the new `open` value (`onSidebarChange({ open, width })`).
- **LAYOUT-4** In a **narrow** window: flips floating ↔ hidden. It does **not** change the saved `open` value. Narrow-window
  floating is temporary.

## Floating behaviour (LAYOUT-5…8)

- **LAYOUT-5** A dimmed backdrop covers the console. Clicking it dismisses the sidebar.
- **LAYOUT-6** **Escape** dismisses it and stops the event, so the surrounding modal stays open. Exceptions: if a dialog
  is open **over** the sidebar, or something inside the sidebar has an open popup (`aria-expanded="true"`), let that
  handle Escape instead.
- **LAYOUT-7** Picking a table in the list dismisses a floating sidebar (the user wants to see the SQL it wrote). A docked
  sidebar stays.
- **LAYOUT-8** If the window grows past the dock query while floating, the sidebar goes to the docked or hidden mode set by `open`.

## Motion (LAYOUT-9…10)

- **LAYOUT-9** Showing and hiding slides the panel in from the left (reference 200 ms, ease-out). When docked, the
  console's left edge moves **with** it (animate a spacer's width, not the console's position).
  `prefers-reduced-motion` → no animation.
- **LAYOUT-10** While a resize drag is in progress, nothing animates: the console edge follows the pointer exactly.
- **LAYOUT-11** A hidden sidebar is inert: not focusable, not in the accessibility tree.

## Peek (LAYOUT-12, MAY)

The layout supports showing the sidebar floating while the mouse rests on the toggle (after 150 ms), with no backdrop,
and hiding it 300 ms after the mouse leaves. The database dialog turns this **off**. Implementers may skip it.

## Resizer (`SidebarResizer`) (LAYOUT-13…19)

A 1px vertical line on the sidebar's right edge, with a wider invisible grab area (reference ±4px).

- **LAYOUT-13** `role="separator"`, `aria-orientation="vertical"`, name `Resize the tables`, `aria-valuenow` = width,
  `aria-valuemin`/`aria-valuemax` = limits, focusable (`tabindex=0`), tooltip `Drag to resize, double-click to reset`,
  column-resize cursor. Highlighted on hover and while dragging.
- **LAYOUT-14** **Drag** (primary button): capture the pointer; width = start width + horizontal movement, clamped and
  rounded. Update the layout on every move. Prevent text selection during the drag.
- **LAYOUT-15** **Release / cancel / lost capture**: commit the width once (`onSidebarChange({ open, width })`).
- **LAYOUT-16** **Double-click**: reset to `widths.initial` and commit.
- **LAYOUT-17** **Keyboard** (when focused): ←/→ change the width by 16px (**Shift**: 64px); **Home** = min; **End** = max.
  Each key press commits.
- **LAYOUT-18** Persisting MUST happen only on commit, never on each step of a drag.
- **LAYOUT-19** The resizer works in both docked and floating modes.

## Sidebar top bar

The sidebar's first row matches the console's top bar height and bottom border, so the two read as one line. It leaves
room on its left for the toggle in the corner.

## Persistence (host side)

The host stores `{ open, width }` (reference: `localStorage["llm-playground:database-sidebar:v1"]`) and passes it back as
`initialSidebar` next time. Bad or missing data → defaults.

## Acceptance criteria

- **Given** a wide window and `initialSidebar = { open: false, width: 288 }`, **then** the sidebar is hidden and the toggle reads `Show tables`.
- **Given** a wide window, **when** the toggle is clicked, **then** the sidebar slides in, the console shifts right, and `onSidebarChange({open: true, width})` fires once.
- **Given** a narrow window, **when** the toggle is clicked, **then** the sidebar floats over a dimmed console; Escape closes the sidebar but not the dialog; `onSidebarChange` does not fire.
- **Given** the user drags the edge from 288 to 480, **then** `onSidebarChange` fires once on release with `width: 480`.
- **Given** a drag past 560, **then** the width stops at 560 (or 50% of the layout, if that's less).
- **Given** the resizer is focused, **when** Shift+→ is pressed, **then** the width grows by 64.
