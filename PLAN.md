# UIDEX implementation roadmap

**UIDEX — Unified Interface for Database Exploration**

The first release gives a host application one entry point, `<DatabaseExplorer client={client} />`. A user can connect to PostgreSQL, inspect schemas and columns, run SQL, and page through results. The same component runs in a browser against a local or remote Node service and in Electron against its main process. The host chooses the client when it mounts the explorer.

**Confirmed scope:** PostgreSQL first, SQL writes in the first release, and a read-only mode. The proposed default is to open connections read-only. An authorized user can choose a write-enabled connection when they need one. The first visualization is a result grid. Charts and relationship diagrams follow the first release.

## Implementation status (December 13, 2026)

Tasks 1–7 are committed through `7a14e75`. The workspace includes the typed RPC client and dispatcher,
PostgreSQL exploration with read-only and authorized writes, atomic Run all, the inline and modal React explorer,
interactive Storybook stories with Playwright baselines, and the authenticated browser playground.
The result grid supports sorting, spreadsheet-style selection, drag scrolling, and copying selected values as TSV,
CSV, JSON, or SQL INSERT. The standalone grid stories exercise these interactions at desktop and narrow widths.
The SQL editor highlights the statement at the caret. Format statement and Format all each produce a single undoable
edit. Tab accepts a PostgreSQL completion. Enter inserts a newline. The playground saves drafts per endpoint and profile. Embedders can
supply a stable `draftStorageKey` for local storage or receive saves through `onSqlChange`.
Task 8 (Electron) is paused with partial local changes. Task 9 (packaging and release) is pending.

## Workspace and package boundaries

Name the private pnpm workspace root `uidex-kit` because the package name `uidex` was already taken. Use Node with `packages/*`, `apps/*`, one committed lockfile and pinned Node and pnpm versions. Create packages as their milestones land. Use `workspace:^` for internal library dependencies and publish the libraries independently. Choose and verify the npm scope for the public libraries before the first release. [pnpm workspaces](https://pnpm.io/workspaces)

| Location | Responsibility |
| --- | --- |
| `packages/protocol` | Portable Zod schemas for messages, method parameters, results, errors, notifications and capabilities. |
| `packages/client` | Framework-independent DatabaseClient interface, request correlation, timeouts, subscriptions and disposal. |
| `packages/server` | Node dispatcher, authenticated sessions, connection profiles, permissions, driver interface and cursor ownership. |
| `packages/driver-postgres` | PostgreSQL connection lifecycle, catalog inspection, safe value encoding, query execution and cancellation. |
| `packages/transport-memory`, `transport-ws`, `transport-electron` | Deliver the same messages in process, over a socket, or through a restricted Electron preload bridge. Give browser and Node bindings separate entry points. |
| `packages/react` | Embeddable explorer, instance-scoped Zustand store, components, styles and colocated stories. React is a peer dependency. |
| `apps/playground`, `apps/desktop`, `apps/storybook` | Private browser and Electron integration examples and a Storybook host. The examples use the public package exports. |

## Linting and formatting

Share `eslint.config.ts` and `prettier.config.ts` across all packages and apps. Use TypeScript configuration files
for every tool that supports them, including Storybook, Vitest and Playwright when configured. Use type-aware ESLint
rules to catch unsafe assignments and unhandled promises. Let Prettier handle formatting.

```json
{
    "useTabs": false,
    "tabWidth": 4,
    "printWidth": 120,
    "singleQuote": false
}
```

Indent with four spaces and target 120 columns. Prefer double quotes for JavaScript and TypeScript strings.
When single quotes avoid escaping embedded double quotes, use the more readable form, such as `'Column "id" is missing'`.

Provide root scripts for `pnpm lint`, `pnpm format` and `pnpm format:check`. CI runs the lint and format checks
on pull requests.

## React component conventions

Keep reusable UI in `packages/react/src/components/`. Give each rendered component root a
`data-component` attribute matching its exported or local component name, including conditional root elements.
Import icons from the shared `icons` module. Use square corners across UIDEX components and examples.
Apply prefixed Tailwind utilities through JSX className props. Share repeated utility strings across controls.
Compile the React library’s stylesheet at build time with Preflight disabled so host pages retain their styles.

## Contracts and connection modes

- **Wire contract.** Use JSON-RPC 2.0 over each transport. A typed method registry pairs each method with its parameter and result schema. Negotiate the UIDEX protocol version at initialization and return driver capabilities and effective permissions when opening a connection. Third-party backends can use the same wire fixtures as the Node implementation. [JSON-RPC specification](https://www.jsonrpc.org/specification)
- **Type safety.** Enable TypeScript strict mode, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. Parse external input as `unknown`, infer wire types from Zod, and brand validated session, connection and query IDs separately. Use neverthrow `Result` and `ResultAsync` at fallible API boundaries. Exhaustively handle validation, permission, database, cancellation, timeout and disconnect errors. Compile type tests for mismatched method arguments and IDs.
- **Read-only.** The host registers access profiles on the server. A read-only profile uses a dedicated PostgreSQL role with access to approved schemas, tables and routines, plus server-managed read-only transactions. Keep elevated role memberships and write-capable routines out of that role. Keep the SQL editor available and show the effective mode beside the connection name. Return a typed permission error if a client requests a disallowed operation. [PostgreSQL transaction access modes](https://www.postgresql.org/docs/current/sql-set-transaction.html)
- **Read/write.** Opening a write-enabled session requires server authorization and a separately configured database role. Switching modes opens a fresh connection and releases the old session’s cursors. Credentials stay with the backend. The PostgreSQL runner accepts queries and data changes. Submitting DDL such as `CREATE TABLE` returns a permission error in either mode. Report affected rows for a command and return columns and rows for statements with `RETURNING`. If the connection drops around commit, show that the outcome is unknown and let the user inspect the database before deciding whether to retry.
- **Large results.** Give each execution a handle early enough to cancel a running query. Separate execute, fetch, cancel and close. Bound each fetch by row count and payload size, page from the same execution, and expire idle handles. Store rows by column position so duplicate column names survive. Encode bigint and decimal losslessly as tagged strings and distinguish SQL NULL, text, timestamps and binary values.

**Run all.** Execute each script on one PostgreSQL connection in a server-managed transaction. Commit after every statement succeeds. Roll back the run on statement failure or cancellation before commit. Report per-statement results and distinguish a confirmed rollback from an unknown commit outcome.

## Delivery order

| Milestone | Implementation | Acceptance check |
| --- | --- | --- |
| 1. Workspace and first contract | Set up pnpm, strict shared TypeScript config, ESM exports with declarations, ESLint, Prettier, Vitest and CI. Implement initialization through the memory transport. | A clean checkout installs with a frozen lockfile, builds, typechecks and passes lint and formatting checks. A client negotiates a version and receives a typed error for an incompatible peer. |
| 2. PostgreSQL end to end | Seed a disposable PostgreSQL instance with two access roles. Connect the client, dispatcher and driver over memory. Implement schema discovery, single-statement execution, bounded fetches, cancellation and cleanup. Add atomic script execution for the workbench’s Run all action. | Run the same SELECT under both roles. A write-enabled UPDATE persists once, with and without RETURNING. A direct read-only RPC write fails and an independent connection confirms the original data. Disconnect releases the cursor and pooled connection. |
| 3. Embeddable explorer | Build the schema tree, SQL editor and virtualized result grid. Scope selection, drafts, query status and a bounded page cache to each mounted explorer. Subscribe through Zustand selectors and dispose subscriptions on unmount. Add Storybook and the first screenshot checks here. | Two explorers on one page retain independent connections and drafts. Keyboard users can select a table, run SQL, inspect results and cancel. A late response from an old connection cannot replace the current grid. |
| 4. Browser deployment | Add WebSocket transport, browser playground and Node host. Authenticate connections, validate allowed browser origins and use TLS for remote deployments. Limit query handles to their owning session. | The playground browses the seeded database via a local agent and the same client can target a separately hosted endpoint. Integration tests cover disconnect during fetch and loss of acknowledgement after a write. |
| 5. Electron deployment | Reuse the explorer in a renderer with context isolation. Expose a narrowly scoped preload API and validate the sender in main. Run the dispatcher and driver in main. | The desktop example executes a query without opening a listening port. Closing its window releases the session. A browser consumer can build without Electron or driver dependencies. |
| 6. Package and release | Add Changesets, public export checks, embedder examples for both hosts, and a versioned protocol reference with sample messages. | Pack the libraries and install the tarballs in clean consumer projects. Both examples typecheck and run against those exports. Review package contents and screenshot changes before publishing. |

## Implementation queue

Work through these tasks in order. One implementer owns one task at a time. The reviewer checks its diff and acceptance
criteria, requests fixes from the same implementer when needed, and commits the verified change locally.

| Task | Deliverable | Review evidence |
| --- | --- | --- |
| 1 | Bootstrap the workspace and build the first protocol package. | Frozen install, declarations, typecheck, lint, formatting and a passing version-schema test. |
| 2 | Implement initialization, request correlation and disposal across protocol, client, dispatcher and memory transport. | Successful and incompatible handshakes, invalid messages, reordered replies and timeouts. |
| 3 | Add PostgreSQL profiles, session lifecycle and catalog discovery. | Both roles connect to a seeded database and can inspect permitted schema metadata. |
| 4 | Implement execute, fetch, cancel and close, including effective connection permissions. | Real PostgreSQL tests for writes, read-only enforcement, pagination, lossless values and resource cleanup. |
| 5 | Build the embeddable React explorer and per-instance Zustand state. | Independent mounts, stale-response handling and keyboard-driven exploration. |
| 6 | Build a browsable Storybook showcase for the inline explorer, modal, SQL editor, schema sidebar and results. Add deterministic fixtures and Playwright visual comparisons. | Contributors can launch the showcase with `pnpm storybook`, interact with each component and run the static build. Reviewed screenshots cover desktop and narrow widths with CI diff artifacts. |
| 7 | Implement WebSocket bindings, authenticated Node host and browser playground. | End-to-end reads and writes, isolation between sessions, disconnect handling and uncertain write outcomes. |
| 8 | Implement the Electron main, preload and renderer integration. | Desktop smoke test and cleanup when the window closes. |
| 9 | Prepare library packages, examples, changesets and protocol documentation. | Tarballs install in clean consumers and examples run using public exports. |

## Test strategy

**Contract and database tests.** Run protocol fixtures through the client and dispatcher, including malformed envelopes, concurrent requests, reordered responses and unknown capabilities. Run driver integration tests against real PostgreSQL. Exercise empty results, duplicate column names, long-running queries, values beyond JavaScript integer precision and multi-page reads. In read-only tests cover DDL, a write inside a CTE, attempted mode elevation and reuse of pooled connections after a writable session.

**Component and visual tests.** Give Storybook stories a fresh Zustand store and a deterministic client fixture. Cover empty schemas, loading, SQL errors, read-only denial, command success, wide rows, NULL cells and populated results. Playwright will open selected stories directly, wait for the expected UI state and fonts, and compare screenshots with committed baselines using `toHaveScreenshot()`. Pin the browser, OS image, fonts, viewport and locale in CI. Capture desktop and narrow embed widths. On a mismatch, upload expected, actual and diff images for review. Update baselines explicitly in the change that alters the UI. [Playwright visual comparisons](https://playwright.dev/docs/test-snapshots)

**User journeys.** Run Playwright against the browser playground with seeded PostgreSQL for schema discovery, reads, authorized writes and read-only rejection. Assert visible results, keyboard focus and database state. Use screenshots for layout and rendering. Include an Electron smoke test for its distinct IPC path.

## After the first release

- Add PostgreSQL relationship visualization from foreign-key metadata, then chart query results with explicit column choices and a tabular alternative.
- Add SQLite as a second driver and run the common driver contract suite against both. Use capability negotiation for driver-specific features.
- Extend operations with editable rows, primary-key identification and conflict reporting.
- Add stdio for standalone backends and HTTP with polling or SSE when a host requires those transports.
