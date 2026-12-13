# Component tree

Each component's root carries `data-component="{Name}"` in the reference build. Modules that are left out remove
their whole subtree.

```
DatabaseDialog                         core/01        modal shell + availability gate
├─ DatabaseSettings                    extras/database-scope   (header actions slot)
└─ DatabaseConsole                     core/02        owns all console state
   └─ SidebarLayout                    table-sidebar/01   (without it: console content directly)
      ├─ [toggle button]               table-sidebar/01
      ├─ TableSidebar                  table-sidebar/02
      │  ├─ SidebarTopBar: filter, refresh
      │  ├─ body
      │  │  ├─ TakeOver                extras/take-over   (only when busy)
      │  │  └─ schema section* › group section* › TableRow* › ColumnRow*
      │  └─ footer (tablesNote)
      ├─ SidebarResizer                table-sidebar/01
      └─ console content (receives `docked`)
         ├─ PageTopBar: "SQL", Export, Clear, Reset        database-actions/*
         ├─ section "SQL"
         │  ├─ problem lines (export, reset, clear)
         │  ├─ CodeEditor                                  core/03 (+ editor/* features)
         │  ├─ run bar: Run/Stop, Run all, Format, format problem, RunTime   core/04
         │  └─ QueryResult                                 core/05
         │     ├─ Callout (problem / SQL error / rolled back)
         │     └─ StatementsView
         │        ├─ StatementLog
         │        ├─ Tabs (when >1 result set)
         │        └─ StatementTable
         │           ├─ DataTable (grid) › Cell*            results/* features
         │           ├─ ContextMenu (copy)                  results/copy
         │           └─ footer: ShortcutsTip, copy status, truncation note
         ├─ Dialog "Clear all rows…?"                      database-actions/clear-rows
         └─ Dialog "Reset…?"                               database-actions/reset
```

## Layout diagram (wide window, sidebar docked)

```
╔═ Database (i) ═══════════════════════════════ [Off|Global|This chat] (i)  [×] ═╗
║ [⇤] [Filter tables      ] ⟳ ║ SQL               [⤓ Export .sql] [⌫ Clear all rows…] [🗑 Reset…] ║
║─────────────────────────────║───────────────────────────────────────────────────────────────────║
║ TABLES 3                    ║ ┌───────────────────────────────────────────────────────────────┐ ║
║ › customers           250   ║ │ 1 │ SELECT * FROM customers LIMIT 100;                        │ ║
║ › orders             2.4K   ║ │ 2 │                                                           │ ║
║ › products             80   ║ └───────────────────────────────────────────────────────────────┘ ║
║ VIEWS 1                     ║ [▶ Run statement] [Run all] [≡ Format]               Took 12 ms   ║
║ › order_totals              ║ ┌ 1  SELECT · 100 rows ─────────────────────────────────────────┐ ║
║                             ║ └───────────────────────────────────────────────────────────────┘ ║
║                             ║ ┌ # │ id │ name          │ email              │ created_at       ┐ ║
║                             ║ │ 1 │ 1  │ Ada Lovelace  │ ada@example.com    │ 2026-01-02 …     │ ║
║                             ║ └───────────────────────────────────────────────────────────────┘ ║
║─────────────────────────────║ ⌨  Copied 4 cells                                                 ║
║ 3 tables · 1 view           ║                                                                   ║
╚═════════════════════════════╩═══════════════════════════════════════════════════════════════════╝
```

Narrow window (below the dock query): the sidebar is hidden; the toggle sits over the top bar's left end; clicking it
floats the sidebar over a dimmed console.
