# Console state machine

The console's state, in one place. Rule IDs point to the module that owns each transition.

## Tables listing (`tables`, `refreshing`)

```
            mount/enable (enabled)                   resolve
 [loading] ─────────────────────────► (request) ──────────────► [done | busy | unavailable | failed]
                                                                     │
       refresh button / run ok / clear end / reset done / take-over done
                                                                     ▼
                                   refreshing = true (old list still shown) ── resolve ──► replace outcome; refreshing = false
```

- Disabled (scope Off) → no request; the sidebar shows the off state whatever the stored outcome is.
- `busy` → blocks runs (RUN-3), Export and Clear; shows TakeOver (if available).

## Run (`result`, `timing`, `ranSql`, `runCount`)

```
 [idle: result = null | outcome]
     │ run(scope) passes RUN-3
     ▼
 [running: result = loading, timing = {started}]  ── Stop ──► abort ──┐
     │ resolve                                                         │
     ▼                                                                 ▼
 [idle: result = outcome (error position shifted), ranSql = text, runCount+1,
        timing = {started, tookMs, stopped}]  ── if done && ok ──► tables refresh
```

- Reset `done` → `result = null` (timing kept).
- Remount (dialog reopen, scope/database change) → everything initial.

## Actions

| Flag | Set by | Cleared by |
| --- | --- | --- |
| `exporting` | Export click | export resolve |
| `confirmingClear` | Clear click | Cancel / Escape / confirm |
| `clearing` | Clear confirm | clear resolve |
| `confirmingReset` | Reset click | Cancel / Escape / confirm |
| `exportProblem` / `clearProblem` / `resetProblem` | that action's failure | the next attempt of the same action |
| `formatProblem` | Format parse failure | any editor change |

## Derived

| Name | Formula |
| --- | --- |
| `target` | `runTarget(sql, selection)` (RUN-1) |
| `canRun` | `enabled && result.kind !== "loading" && tables.kind !== "busy"` |
| `which` | `global ? "the global database" : "this chat's database"` |
| `sqlSchema` | autocomplete namespace from `tables` (if done) + built-ins |

## Control enablement matrix

| Control | Off | Loading tables | Busy | Running | Empty SQL |
| --- | --- | --- | --- | --- | --- |
| Editor | read-only | ✓ | ✓ | ✓ | ✓ |
| Run statement/selection | ✗ | ✓ | ✗ | hidden (Stop) | ✗ (no target) |
| Run all | ✗ | ✓ | ✗ | hidden (Stop) | ✗ |
| Format | ✗ | ✓ | ✓ | hidden | ✗ |
| Export | ✓ | ✓ | ✗ | ✓ | ✓ |
| Clear all rows | ✗ | ✓ | ✗ | ✓ (see CLEAR note) | ✓ |
| Reset | ✓ | ✓ | ✓ | ✓ | ✓ |
| Refresh tables | ✗ | ✗ | ✓ | ✓ | ✓ |
| Filter field | hidden | hidden | hidden | ✓ | ✓ |
