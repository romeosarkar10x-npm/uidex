# Core 01: Dialog shell (`DatabaseDialog`)

```
Module:     dialog-shell
Status:     Core
Depends on: —
```

## Purpose

The modal that holds the workbench. It owns nothing about SQL. It shows a title, an optional explanation, optional
header controls, and either the console or a message saying why the database can't be used here.

## Anatomy

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Database (i)                              [ header actions slot ]        [×] │  ← header
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│   DatabaseConsole                    — or —     ⚠ {support.reason}            │  ← body
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

## Behaviour

- **SHELL-1** Modal. While open, it MUST trap focus, block the page behind it, and return focus to the element that
  opened it when it closes. (Reference: the native `<dialog>` with `showModal()`.)
- **SHELL-2** Closes (calls `onClose`) on: **Escape**, the **×** button (accessible name "Close"), or a click on the
  backdrop. A backdrop click only counts when the press **and** the release both land on the backdrop, so a text
  selection dragged out of the dialog doesn't close it.
- **SHELL-3** Nested parts that handle Escape themselves get it first and stop it: the editor (first Escape), the
  result grid (while cells are selected), a floating sidebar, context menus, confirmation dialogs. Escape only closes
  the modal once none of them wants it.
- **SHELL-4** The body renders **only while open**. Each open starts the console afresh: results cleared, tables
  reloaded, editor content from `initialSql`.
- **SHELL-5** Size: large (reference max width ≈ 72rem, width = window minus a small margin). When `support.ok`, the
  dialog takes a fixed share of the window height (reference 85vh), whatever its content, and the body has no padding
  so the sidebar can reach the edges. When not supported, it sizes to its content and keeps normal padding.
- **SHELL-6** Title: `Database`.
- **SHELL-7** *(MAY)* An info tip beside the title (accessible name `About Database`) explains the feature. Reference text:
  > A PostgreSQL database kept in this browser: this chat's own, or the global one that every chat set to Global shares.
  >
  > For the model to read and change it, add the database tools to the chat from the tool library, in Tools: `{tool names}`.

  Rewrite it for the host product. It is product-specific.
- **SHELL-8** Header actions slot: holds the database-scope control when that extra is present. Otherwise it's empty.

## Availability gate

- **SHELL-9** `support.ok === true` → render `DatabaseConsole`.
- **SHELL-10** `support.ok === false` → render one **warning** callout with `support.reason` as its text, and nothing else.
  The header (and the scope control, if present) still renders.

Reference reasons (product-specific, browser-hosted PGlite):

| Condition | Text |
| --- | --- |
| Safari / any iOS browser | `Databases aren't available in Safari, or in any browser on an iPhone or iPad. Use Chrome, Edge or Firefox on a computer.` |
| Not HTTPS | `Databases are only available when this page is opened over HTTPS.` |
| Missing OPFS / Web Locks / Workers | `This browser can't keep databases for the page. Use a recent Chrome, Edge or Firefox.` |

## Acceptance criteria

- **Given** the dialog is open, **when** the user presses Escape with nothing else open inside, **then** `onClose` is called.
- **Given** the user presses inside the editor and drags out onto the backdrop, **when** they release, **then** the dialog stays open.
- **Given** `support = { ok: false, reason: "X" }`, **then** the body shows only a warning reading "X".
- **Given** the dialog was closed with results showing, **when** it opens again, **then** no results show and the tables reload.
