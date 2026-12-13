# Data model

The shapes the UI reads. They are written in TypeScript for precision; any language with the same fields will do. The
backend adapter (`backend-adapter.md`) produces them.

## Outcome envelope

Every backend call resolves (never rejects) to an outcome:

```ts
type Outcome<T> =
    | { kind: "done"; value: T }
    | { kind: "busy" }                          // Another holder (e.g. another browser tab) has the database open.
    | { kind: "unavailable"; reason: string }   // This environment can't host the database at all.
    | { kind: "failed"; message: string }       // The request itself failed (couldn't open, crashed, timed out…).
    | { kind: "aborted" };                      // The caller aborted it (Stop).
```

- A **SQL error is not a failed outcome.** Bad SQL resolves `done` with `{ ok: false, error }` (see `QueryOutcome`).
  `failed` is for transport and infrastructure problems.
- `busy` only matters with the **take over** extra. Without it, treat `busy` like `failed`, with the message from the
  problem-text table below.

### Problem text (OUTCOME-1)

When an outcome isn't `done`, the UI shows one sentence for it:

| kind | Text |
| --- | --- |
| `busy` | `{Which} is open in another tab. Use it there, or use it here: that tab lets it go once it's done with it.` (`{Which}` = "This chat's database" / "The global database") |
| `unavailable` | `reason`, as given |
| `failed` | `message`, as given |
| `aborted` | `Stopped. What the database had kept is still there.` |

## Tables

```ts
type TableStructure = {
    schema: string;         // e.g. "public", "sales"
    name: string;           // as stored; may contain capitals, spaces, dots
    kind: string;           // "table" | "view" | "materialized view" | "foreign table" (other kinds: treat as table)
    columns: ColumnInfo[];  // in ordinal order
    rows?: number;          // present only for kinds that store rows (table, materialized view)
};

type ColumnInfo = {
    name: string;
    type: string;           // formatted SQL type, e.g. "integer", "character varying(255)", "timestamp with time zone"
    nullable: boolean;
    default?: string;       // the default expression as SQL text, e.g. "nextval('orders_id_seq'::regclass)"
    primaryKey?: true;
    unique?: true;          // unique on its own (not only as part of a multi-column constraint)
    references?: string;    // foreign key target, e.g. "customers.id" or "sales.orders.id"
};
```

The list holds only **user** objects. System schemas (`pg_catalog`, `information_schema`, `pg_*`) are left out.
The backend sorts the list (schema, then name). The UI keeps that order within each group.

### Built-in tables (autocomplete only)

```ts
type BuiltInTable = {
    schema: string;                          // "pg_catalog" | "information_schema"
    name: string;
    kind: string;
    columns: { name: string; type: string }[];
};
```

## Running SQL

```ts
type QueryOutcome =
    | { ok: true; statements: StatementResult[]; rolledBack?: true }
    | { ok: false; error: SqlError };

type StatementResult = {
    command?: string;      // command tag: "SELECT", "INSERT", "CREATE", "UPDATE", "DELETE", "BEGIN"…
    columns: string[];     // empty for statements that return no rows (INSERT without RETURNING, CREATE…)
    rows: unknown[][];     // each row in column order; at most maxRows of them
    rowCount?: number;     // rows returned (queries) or affected (writes); absent for e.g. CREATE
    truncated?: true;      // rows has only the first maxRows; rowCount has the real total
};

type SqlError = {
    message: string;       // e.g. 'syntax error at or near "FORM"'
    code?: string;         // SQLSTATE, e.g. "42601"
    detail?: string;
    hint?: string;
    position?: number;     // 1-based character offset into the SQL that was SENT
};
```

### Cell values

Values in `rows` are JSON-safe:

| Database value | Arrives as |
| --- | --- |
| NULL | `null` |
| integer / float (finite) | `number` |
| bigint beyond 2^53, numeric/decimal | `string` of digits (e.g. `"402118.45"`) |
| NaN / ±Infinity | `string` (`"NaN"`, `"Infinity"`) |
| boolean | `boolean` |
| text, varchar, uuid… | `string` |
| date, time, timestamp, timestamptz, interval | `string` exactly as the database writes it (NOT a converted date) |
| bytea | `string` like `\x48656c6c6f` |
| json / jsonb | parsed JSON (object, array, number…) |
| arrays | JS arrays (nested for multi-dimensional) |

The UI MUST NOT assume a column has one type. It works out types from the values (see sorting).

## Persisted UI state (optional modules)

```ts
type SidebarState = { open: boolean; width: number };   // table-sidebar layout
type SavedSql = string;                                  // sql-persistence, per database
```
