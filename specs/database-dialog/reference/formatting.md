# Formatting reference

Locale: the reference build uses `en-US` number formatting.

| Helper | Rule | Examples |
| --- | --- | --- |
| `formatInteger(n)` | Grouped integer | `500`, `2,400`, `10,000` |
| `formatCompact(n)` | `< 10 000` → integer; else compact, 1 decimal at most | `250`, `9,999`, `30.1K`, `2.4M` |
| `plural(n, word)` | `formatInteger(n) + " " + (n === 1 ? word : word + "s")` | `1 row`, `0 rows`, `2,400 rows`, `1 INSERT`, `3 column names` |
| `formatDuration(ms)` | `< 1 s` → `{round} ms`; `< 10 s` → `{2 decimals} s`; `< 60 s` → `{1 decimal} s`; `< 60 m` → `{m} m {s} s`; else `{h} h {m} m` | `412 ms`, `6.35 s`, `12.3 s`, `1 m 35 s`, `1 h 30 m` |
| `shortcutLabel(s)` | macOS: symbols joined with nothing (`⌘⇧Enter`); others: words joined with `+` (`Ctrl+Shift+Enter`) | `⌘Enter`, `Ctrl+Enter`, `⌘C`, `Ctrl+Z` |
| `quote(id)` | As is if `^[a-z_][a-z0-9_]*$`, else `"…"` with `"` doubled | `orders`, `"Order Events"`, `"camelCase"` |
| Export file name | `playground-db-[global-]YYYY-MM-DD.sql`, local date | `playground-db-2026-12-07.sql` |
| Ellipsis | Use the single character `…` (U+2026) in labels: `Reset…`, `Exporting…`, `Opening the database…` | |
| Quotes | Curly quotes in the no-match message: `No tables match “x”.` | |
