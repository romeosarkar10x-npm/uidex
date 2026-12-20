# UIDEX architecture

UIDEX embeds a database explorer in a host application. The host supplies a client session for each mounted explorer. React owns the workspace, the server manages the active connection, and a driver talks to the database. The PostgreSQL driver uses Node and the PGlite driver accepts a host-owned in-process database or browser worker.

This guide describes the implementation. See [PLAN.md](PLAN.md) for the roadmap and [AGENTS.md](AGENTS.md) for contributor instructions.

## Follow a request

```text
DatabaseExplorer → explorer store → DatabaseClient
                                         ↕ Transport
                                    attachDispatcher → DriverConnection → PostgreSQL or PGlite
```

The [protocol](packages/protocol/src/rpc.ts) defines the RPC methods, parameters, results, errors, and capabilities shared by both ends. The [transport interface](packages/protocol/src/transport.ts) carries messages and close events. It has no database operations of its own.

1. The host passes a [DatabaseClient](packages/client/src/index.ts) to [DatabaseExplorer](packages/react/src/components/DatabaseExplorer.tsx). Each mount creates an [explorer store](packages/react/src/store.ts) for its tabs, drafts, catalog, and results. The host owns the transport.
2. The store calls `initialize` to negotiate a protocol version, then `profiles.list` to discover the profiles and access modes available to this peer. The client matches replies to requests and validates the returned data.
3. On `connection.open`, the [dispatcher](packages/server/src/index.ts) resolves the requested profile and mode against the host's [access profiles](packages/server/src/driver.ts). It opens the driver connection and returns a connection ID, mode, and capabilities. Each peer has one active connection. A successful replacement closes the previous connection. Profiles require `readOnly` and may independently offer `readWrite` and `fullSql`. By default the explorer starts read-only and only lists modes the host registered. A host should register `fullSql` only with a driver that supports user-managed transactions and session state. Database grants still apply.
4. The store uses those capabilities to load the catalog and enable interactions. Connection-scoped requests carry the connection ID. The dispatcher rejects IDs that do not belong to the active connection.
5. For a single statement, `query.execute` returns a query ID. The store retrieves rows through `query.fetch`. Run all uses `query.scriptResult` for statement outcomes. The [PostgreSQL query implementation](packages/driver-postgres/src/queries.ts) manages execution, cancellation, and cleanup.

## Connection capabilities

A capability describes what the current connection supports. The host controls which profiles and modes a peer can open. Database permissions and server checks enforce access even when a client bypasses the UI.

The [connection.open result](packages/protocol/src/rpc.ts) defines the capability type used by [DriverConnection](packages/server/src/driver.ts). The [PostgreSQL](packages/driver-postgres/src/index.ts) and [PGlite](packages/driver-pglite/src/index.ts) drivers supply the values. React reads them from the active connection. Treat absent optional flags as unsupported except for cancellation, which predates capability negotiation.

| Capability          | What it enables                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------- |
| `catalog`           | Load tables, views, and columns with `catalog.list`.                                                    |
| `schemas`           | Group objects by schema within a database and offer a schema selector.                                  |
| `routines`          | Load functions and procedures through `catalog.routines`.                                               |
| `builtInCatalog`    | Load system objects separately for editor suggestions.                                                  |
| `execute`           | Run statements and browse table data.                                                                   |
| `scripts`           | Run multiple statements and retrieve their individual outcomes.                                         |
| `syntaxDiagnostics` | Ask the driver to check SQL syntax.                                                                     |
| `cancellation`      | Show Stop and accept query.cancel unless explicitly false. PGlite cannot interrupt a running statement. |
| `databaseTiming`    | Display database execution timing when returned.                                                        |

### PostgreSQL and PGlite

Both drivers import [postgres-common](packages/postgres-common/src/index.ts) for catalog SQL, PostgreSQL syntax diagnostics, statement splitting, access-mode validation, cell decoding and SQLSTATE mapping. A top-level SELECT can contain writes in a CTE, so both drivers also enforce read-only mode at execution time. The shared parser accepts SELECT, INSERT, UPDATE, DELETE and MERGE in read/write mode. PGlite hosts can opt into table changes with `allowSchemaChanges`.

When PostgreSQL or PGlite reports a SQLSTATE, the dispatcher sends the five-character code in `error.data.sqlState`. The client exposes it as `RpcError.sqlState` alongside the UIDEX error kind, including for script failures. For example, a query that fails to acquire a row lock with `NOWAIT` returns `kind: "database"` and `sqlState: "55P03"`. Callers can fall back to `kind` when the code is absent, including for local policy checks and older peers.

The Node driver owns its connections, temporary files, cursors, timing and cancellation. The [PGlite driver](packages/driver-pglite/README.md) uses a host-owned instance, buffers results for paging, and releases handles without closing the database. Both drivers run scripts atomically in Read-only and Read/write. The dispatcher works in browsers and Node via Web Crypto.

Full SQL skips the statement allowlist. Both drivers still parse the input, enforce statement and result limits, and execute scripts in order. Each statement runs with the database's normal transaction behavior. A runtime error stops the script and earlier commits remain. Users can span runs with `BEGIN`, `COMMIT` and `ROLLBACK`.

PostgreSQL keeps a dedicated execution backend for a Full SQL connection. A separate control connection handles catalog queries, timing and cancellation. Releasing a result leaves the backend open. PGlite runs directly on the host's session and sends `ROLLBACK` when closing a Full SQL connection. Tabs using one worker can affect each other's [transactions and session state](todos/pglite-shared-transactions.md).

### Example: schema selection

A database can expose a catalog without supporting schemas. The [sidebar](packages/react/src/components/TableList.tsx) checks `capabilities.schemas` before showing the selector. [CatalogSchema](packages/react/src/components/CatalogSchema.tsx) groups objects by schema only when that capability is enabled.

- With multiple schemas, **All schemas** is the default. Selecting one filters the sidebar and updates the count locally. It leaves the connection and SQL search path unchanged.
- With one schema, the selector displays its name and is disabled. An empty catalog has no selector.
- With `schemas` false or absent, the sidebar displays one list grouped by object kind. Flat drivers omit the optional `schema` field on columns and routines. [Generated SQL](packages/react/src/components/catalogScripts.ts) and [autocomplete](packages/react/src/sql.ts) then use unqualified names.

The selector controls browsing. SQL qualification uses the object's own metadata. When adding a driver, also check the SQL dialect assumptions in identifier quoting, completion, formatting, and generated scripts.

## React composition and access modes

[DatabaseExplorer.Root](packages/react/src/components/DatabaseExplorer.tsx) owns one explorer store and session. Its optional `ConnectionBar`, `Sidebar` and `Workspace` parts share that explorer through [React context](packages/react/src/components/SidebarLayout.tsx). The sidebar and workspace coordinate the table toggle and narrow-screen drawer when both are mounted. The default `DatabaseExplorer` and host-managed `DatabaseExplorerView` continue to render the standard layout.

A host can set `mode` on the root or in the options for `createExplorer`. The [store](packages/react/src/store.ts) filters the profiles returned by `profiles.list` and opens the first one offering that mode. It guards programmatic switches too. If none qualify, the explorer shows an error and stays disconnected. The mode lock is a UI constraint. The dispatcher and database still enforce authorization. See the [embedding examples](packages/react/STORYBOOK.md#composing-an-explorer).

## Explorer settings and theming

The [React settings hook](packages/react/src/settings.ts) owns appearance, editor preferences, and grid display options. The built-in explorer gear opens [ExplorerSettings](packages/react/src/components/ExplorerSettings.tsx) in a dialog. The [web host](apps/web/src/main.tsx) renders the same controls on a settings page and keeps the existing session and workspace mounted. Backend configuration stays with the host.

By default, preferences live in `uidex.explorer.settings.v1` in browser local storage and synchronize across windows on the same origin. The hook reads legacy Vim, cursor trail, and indentation keys until the first save. It falls back to memory if writes fail. Hosts can pass `settings` and `onSettingsChange` to control individual instances. The editor context menu and status line use the same preferences as the settings UI.

System follows the browser color scheme. The [stylesheet](packages/react/src/style.css) resolves host palette variables against the selected light or dark defaults, including SQL highlighting. [Embedding examples](packages/react/STORYBOOK.md#explorer-settings) cover controlled preferences and palette overrides.

## Workspace persistence

Open SQL and Data tabs share the profile’s ordered tab list. Data tabs store the table, optional schema, and tab metadata only. The [store](packages/react/src/store.ts) rebuilds the quoted SELECT from those identifiers and binds the tab to the current connection when opened. [DataTab](packages/react/src/components/DataTab.tsx) fetches fresh rows on first activation if the connection supports execution. Reloading alone runs no queries against the saved tables.

When the saved selection is a Data tab, the workspace starts on the last SQL tab in the list. With only Data tabs left, activate the selected tab or choose **Load data** to fetch its rows.

### SQL tab recovery

The [React store](packages/react/src/store.ts) keeps the 20 most recently closed SQL tabs per profile for up to 24 hours. Reopening restores the draft and title in a fresh editor without executing SQL. Data views, results, and query handles stay out of history.

[Draft storage](packages/react/src/drafts.ts) keeps history in memory unless the host supplies a `draftStorageKey`, which enables browser local storage alongside open drafts. SQL text may contain sensitive data. Expired entries are excluded on load and reopen, removed by a timer for the active profile, and pruned from storage on explorer startup.

## GitHub Pages

The [docs app](apps/docs/README.md) owns the static site root. React Router keeps guide routes in the hash so refreshes work under a GitHub project path. The Pages build writes the guide first, then adds the workspace, PGlite, record shop and Storybook as sibling directories in `apps/docs/dist`. Each app links back to the guide in its Pages build. The docs app redirects legacy `?connection=` links to the workspace, which keeps the backend preference scoped to the original project path.

## Where to make a change

- **Database behavior** belongs in the driver. For example, [catalog.ts](packages/postgres-common/src/catalog.ts) determines which PostgreSQL objects are visible to the connected role.
- **Shared behavior** belongs in the protocol and client/server pair. For a new RPC method, update the protocol schemas, client result decoder, dispatcher handler, driver interface, and implementation together.
- **Workspace behavior** belongs in the [React store](packages/react/src/store.ts) and [components](packages/react/src/components). Keep per-connection state separate from per-tab state. Check the [public exports](packages/react/src/index.ts) before changing an embedding API.
- **Host integration** belongs in the relevant app. [Web](apps/web/README.md) and [playground](apps/playground/README.md) use [WebSockets](packages/transports/ws). [Desktop](apps/desktop/README.md) uses an [Electron bridge](packages/transports/electron).
- **Themed embedding example** lives in [Side B Records](apps/record-shop/README.md). Its standalone grid and SQL dialog share sample inventory. An app-local in-memory transport runs queries in a browser SQLite worker.
- **Browser PostgreSQL explorer** lives in [PGlite SQL Explorer](apps/pglite/README.md). The [host](apps/pglite/src/client.ts) connects the full-height UIDEX explorer to the PGlite driver through the memory transport and dispatcher. Each tab uses PGliteWorker. Only the elected leader opens OPFS and initializes the [sample schema](apps/pglite/src/sample.ts) if missing. Other tabs share that database and can take over leadership.
- **Component development and visual tests** live in the React package. [Storybook](packages/react/STORYBOOK.md) loads the library source directly and uses an [in-memory transport](packages/transports/memory) with [fixture responses](packages/react/stories/fixture.ts).

## Verify a capability change

Trace the flag from the driver through the protocol to its consumers. Test enabled, disabled, and omitted values. Update fixtures to advertise the features each example uses.

| Command              | Coverage                                                                                       |
| -------------------- | ---------------------------------------------------------------------------------------------- |
| `pnpm typecheck`     | Shared types across packages and hosts                                                         |
| `pnpm test`          | Unit and component behavior, including [explorer tests](packages/react/test/explorer.test.tsx) |
| `pnpm test:pglite`   | Sample joins, OPFS persistence, worker takeover, SQL and schema changes                        |
| `pnpm test:postgres` | Real driver and RPC behavior against disposable PostgreSQL instances using Docker              |
| `pnpm test:visual`   | Storybook interactions and screenshots at desktop and narrow widths                            |
