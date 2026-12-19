# UIDEX UI improvements and feature ideas

Review of commit `556dbb3`. These are proposals for the web app and embedded React explorer. The order below reflects how often a change would help someone browsing a database, writing SQL, or checking results. The larger features are independent choices.

## What I’d build first

| Order | Change                                                   | Why it earns the space                                                                                                                                                          | How to tell it works                                                                                                                         |
| ----- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | [Compact toolbar and results](#1-workspace-and-layout)   | In the [narrow script example](packages/react/test/visual/baselines/narrow/run-all.png), four editor actions and Export occupy three rows. The log then repeats the tab counts. | At 375 px, keep Run, result actions and overflow on one row for this example. Show both result counts once. Keep Stop visible while running. |
| 2     | [Inspect a cell](#4-result-grid)                         | Clipping keeps the grid dense, but a browser tooltip is a poor place to read JSON or select part of a value.                                                                    | Open a long value with Enter or double-click, copy part or all of it, then press Escape to return to the same cell without scrolling.        |
| 3     | [Clarify page scope](#5-paging-sorting-and-selection)    | Sorting operates on the current page. The row summary counts loaded rows, and export can include unseen pages.                                                                  | With two pages loaded and page one visible, the user can identify the displayed range, sort scope and export scope before acting.            |
| 4     | [Find database objects faster](#2-schema-sidebar)        | The filter matches qualified object names. Searching for a column like customer_id is a different, common task.                                                                 | A column match reveals its schema and table. Clearing search restores the previous expansion and scroll position.                            |
| 5     | [Dedicated table tabs](#3-table-browsing)                | Open in new tab currently prepares SQL. Browsing data deserves a separate place that preserves the draft.                                                                       | Open two tables with identical names in different schemas, switch back to a SQL draft and recover its selection and results.                 |
| 6     | [Connect errors to SQL](#7-query-execution-and-recovery) | A character offset takes work to locate, especially inside a selection or script.                                                                                               | A failure points to the right line in the executed text even after edits, including with Unicode before the error.                           |

**Design constraints.** Keep the square corners, compact desktop rows, fixed page widths while scrolling, header-only resizing and automatic ellipses. Use the existing prefixed Tailwind utilities and component markers. Give every new secondary action a home in an existing menu, inspector or shortcut before adding a permanent button.

**SQL contract.** Preserve the text the user submits in the editor. Keep generated browsing queries separate and inspectable. Never silently rerun SQL to sort, page, export, restore a URL or recover a connection. Keep the existing transaction semantics of Run all visible.

**Reading the list.** Items start with a stable ID. Unmarked ideas can start in the UI with existing data. **Host** involves the embedding app or browser storage. **Service** needs backend, transport or protocol work. **Driver** needs database-specific behavior or metadata. These indicate likely dependencies, not existing capability names.

## 1. Workspace and layout

- **W01** Collapse Format statement and Format all into a split button when space gets tight. Preserve the direct actions on wide screens.
- **W02** At phone widths, show Run with a dropdown for Run all, an overflow menu for formatting, and a compact Export trigger at the right. Keep an accessible name for every icon.
- **W03** When pagination appears, compact the label to a range between arrows. Let timing move to a second line before wrapping individual buttons.
- **W04** Replace the numbered single-statement log in the [wide grid](packages/react/test/visual/baselines/desktop/wide-rows.png) with a short row count beside timing. Preserve affected-row and error messages.
- **W05** For scripts, show statement number, verb and row count once in the tabs. Put the full log behind Details and automatically reveal failures and statements without a grid.
- **W06** Add Maximize results and Maximize editor to the divider menu. Escape restores the previous split and focus.
- **W07** Make the divider easier to grab with a larger invisible hit area. Highlight the full line while dragging, without adding visible height.
- **W08** Offer a left/right editor and results split on ultrawide displays. Fall back to stacked panes when either becomes too narrow.
- **W09** **Host** Remember the split, sidebar width and visibility per workspace. Clamp saved dimensions after zoom, rotation or moving to a smaller screen.
- **W10** Use the [empty results area](packages/react/test/visual/baselines/desktop/expanded-schema.png) for one quiet, mode-aware run hint. Remove it after the first execution.

## 2. Schema sidebar

- **S01** Change the footer from a fixed total to “8 of 612 objects” during filtering. Include a Clear filter action in the no-match state.
- **S02** Add column search with an explicit `column:` prefix or filter option. Reveal matching columns and keep unrelated branches closed.
- **S03** Make schema and object-type headings collapsible. Add Collapse all and Expand matching groups to the sidebar menu.
- **S04** Keep the current schema heading visible while scrolling. Include the schema in a truncated table name’s accessible description.
- **S05** Add type filters for tables, views and routines. Only show types present in the catalog and preserve overload signatures.
- **S06** Offer a keyboard path through the tree. Right expands or enters a branch, Left collapses or returns to its parent, and typing jumps by name.
- **S07** Reveal an actions button on row focus or hover. Keep it available on touch devices so the right-click menu is discoverable.
- **S08** **Host** Pin frequently used objects above the tree by connection, schema, kind and name. Include the routine signature for overloads.
- **S09** Add Copy qualified column and Insert at caret to column actions. Quote identifiers correctly and make insertion one undoable edit.
- **S10** For large catalogs, render only visible branches and nearby rows. Preserve keyboard focus and scroll anchoring when a branch animates or refreshes.

## 3. Table browsing

- **B01** Open a Data tab by clicking a table name or choosing Browse data. Use the chevron to expand columns independently. When execution is unavailable, the whole row toggles columns.
- **B02** Keep Open SQL in new tab as a separate, nonexecuting action. In a Data tab, Show SQL reveals the exact generated statement and Open as SQL creates an editable copy.
- **B03** Reuse the open Data tab for the same connection, schema and object. Offer Open another view for independent filters and positions.
- **B04** **Driver** Start with a bounded preview. Show the limit, ordering and a deliberate way to request more. Avoid a full table scan just to display a total.
- **B05** **Driver** Add typed filters for ranges, equality, contains and IS NULL. Bind values, quote names and show the generated SQL with parameters separately.
- **B06** **Driver** Support ordered multi-column sorting in Data tabs. Use a stable unique tie-breaker when available and disclose when page order can drift.
- **B07** Refresh a Data tab explicitly. Keep its filters, widths and visible key when possible, and report when that row disappeared.
- **B08** **Driver** Follow a foreign key into a filtered Data tab. Handle composite keys together and disable navigation for incomplete values.
- **B09** **Host** Bookmark a table view locally with column order and sorting. Exclude sensitive filter values from share links by default.
- **B10** **Driver** Add a Structure view beside Data for columns, keys, indexes and definitions. Keep available metadata readable even when row access is denied.

## 4. Result grid

- **G01** Open a read-only cell inspector anchored to the right on desktop and full-screen on phones. Keep ellipses in the grid and show the column name, type and row number in the inspector.
- **G02** Provide Raw and Formatted JSON views with folding, search and Copy path. Keep the raw text intact, including large numeric literals and duplicate keys.
- **G03** Add a vertical record view with Previous and Next row. Keep field names visible when examining a row with hundreds of columns.
- **G04** Distinguish SQL NULL, an empty string, whitespace and the literal text “null”. Offer visible whitespace in the inspector without changing copied data.
- **G05** Right-align numeric types with tabular digits. Keep numeric-looking text such as postal codes left-aligned and preserve leading zeros.
- **G06** Pin selected columns beside row numbers. Limit the pinned width so at least one unpinned column remains usable.
- **G07** Add a searchable column picker with Hide, Show only and Restore all. Identify duplicate labels by ordinal.
- **G08** Allow column reordering from a header grip or keyboard menu. Keep the resize edge separate and offer Reset layout.
- **G09** Show a subtle edge shadow only while more columns are offscreen. Remove it at the last column.
- **G10** Find within the visible page. Show match count, cycle matches and scroll virtualized cells into view without replacing the current selection.

## 5. Paging, sorting and selection

- **P01** Show “101–200 · 300 loaded” while the total is unknown. Switch to “101–200 of 247” once the final page establishes the count.
- **P02** Label the header action Sort this page. Keep a visible scope hint while sorted and explain the third click restores source order.
- **P03** Compare very large integers and exact decimals without converting them to JavaScript Number. Test adjacent values above 2⁵³, negative decimals and nulls.
- **P04** Jump directly to a page already held in memory. Mark pages that require fetching separately and avoid implying arbitrary server seeks.
- **P05** Preserve the current page while another loads. Put progress and Retry beside the arrow that initiated the request.
- **P06** **Service** Offer direct access to a stored result range when the backend supports random reads. Disable it for sequential sources.
- **P07** **Service** For large results, offer a separate Sort entire result operation on stored rows with resource limits. Explain how its comparison rules differ from database ordering.
- **P08** Show count, non-null count and exact sum for compatible selected cells. Put min, max and average in a popover so the grid stays dense.
- **P09** Offer Copy with headers and Copy column names alongside the existing selection formats. Specify how gaps in a sparse selection are serialized.
- **P10** Keep manual widths across pages with the same column signature. Let users reset a single column to its current page fit or reset all overrides.

## 6. SQL editor and tabs

- **E01** Suggest columns by alias inside joins and nested scopes. Prioritize the nearest binding when an alias is reused in a subquery.
- **E02** Expand a qualified star into an explicit column list as a previewable, undoable edit. Leave ambiguous sources alone.
- **E03** Show catalog type, nullability and key status when hovering a resolved identifier. Provide the same details through a keyboard action.
- **E04** Add Reveal in sidebar for a resolved table. Present a schema chooser when the search path is ambiguous.
- **E05** Add a statement outline with first line, verb, line range and diagnostic count. Jump without executing or changing the selection unexpectedly.
- **E06** Show the active statement index and selection length in the existing editor status area. Keep Vim mode and cursor position visible.
- **E07** Add a searchable command palette using the same action definitions as menus. Display the actual shortcut for the current OS and Vim mode.
- **E08** **Host** Add personal snippets with named placeholders and Tab navigation. Keep snippet expansion separate from running SQL.
- **E09** Add tab reordering, pinning and a searchable overflow list. Keep the active tab visible after rename, drag or keyboard navigation.
- **E10** Recover a recently closed SQL draft with its name and caret position from a bounded in-memory list. Clear it on workspace disposal.

## 7. Query execution and recovery

- **Q01** Turn database error offsets into Go to line and column. Map through selection start, statement boundaries and the driver’s offset units.
- **Q02** Mark results “SQL edited since run” when the draft changes. Offer View executed SQL and Compare with current draft.
- **Q03** Surface the running tab in the tab strip with an accessible status and a direct jump. Keep Stop reachable from another tab.
- **Q04** Explain DB and Total timing in a focusable popover. State the measurement endpoints and omit DB when the driver supplies no duration.
- **Q05** Distinguish cancellation requested, cancellation confirmed, rollback confirmed and outcome unknown. Never imply that a disconnected write failed safely.
- **Q06** Keep the last successful grid available behind a clearly dated Previous result action after a failed run. Bound its lifetime and memory use.
- **Q07** **Service** Track script progress by statement where available. Mark earlier statements rolled back when an atomic batch fails.
- **Q08** **Service** Expose a per-run timeout with the effective server ceiling. Distinguish request timeout from confirmed database cancellation.
- **Q09** **Driver** Show database notices and warnings in a collapsible Messages view, grouped by statement with severity and copyable details.
- **Q10** Offer Copy error details with SQL and connection identifiers excluded by default. Preview the text because database messages can contain values.

## 8. Connections and session safety

- **C01** **Host** Add an environment label such as Production or Local beside the connection name. Pair color with text and keep write access visible even on narrow screens.
- **C02** **Host** Show database, role, endpoint and access mode in a connection details popover. Keep passwords and tokens out of tooltips, logs and URLs.
- **C03** **Host** Search saved profiles by name, host or database. Group favorites and recent connections without changing the order while navigating.
- **C04** **Host** Duplicate a connection profile without copying credentials. Focus the new name and highlight the target fields for review.
- **C05** **Host** Show the last connection test time and target. Invalidate success after a relevant field changes so it cannot describe a different server.
- **C06** **Host** Diagnose backend reachability, disallowed origins, authentication and database connectivity separately where errors allow. Avoid guessing at a CORS failure from a generic socket error.
- **C07** **Host** Show a persistent disconnected state with Reconnect and Copy draft. Reconnect explicitly and keep prior results labeled as belonging to the earlier session.
- **C08** **Service** Offer temporary write access with an expiry enforced on the backend. Show the countdown near the connection and explain what happens to active work.
- **C09** **Driver** Offer an optional warning for UPDATE or DELETE without a predicate. Use parsed statements, include scripts and keep server permissions authoritative.
- **C10** **Host** When a saved connection URL becomes invalid, show a recovery screen with the requested profile identifier and a way to select another profile. Never fall through to a different database automatically.

## 9. History, saved work and sharing

- **H01** **Host** Add opt-in local query history scoped by backend and connection. Record the executed selection, time, outcome and duration, with a retention limit and Clear history.
- **H02** **Host** Search history by SQL fragment, date, duration or failures. Reopen entries as drafts. Require a separate Run action.
- **H03** **Host** Offer a private session that skips persistent draft and history writes. Explain which server records remain outside the browser’s control.
- **H04** **Host** Add named saved queries with tags and descriptions. Keep manual saves separate from autosaved working drafts.
- **H05** **Host** Detect conflicting draft edits in two browser windows. Offer Compare and Save both before overwriting either version.
- **H06** **Host** Extend connection URLs to optionally target a schema, object or named query ID. Support browser Back and Forward without exposing SQL, passwords or result rows.
- **H07** **Host** Restore tab order and the active document on refresh. Show a deliberate Load data action for restored table tabs.
- **H08** **Host** Export a workspace manifest containing named drafts and layout preferences with a preview of included content. Exclude credentials and result data.
- **H09** **Host** Import SQL files as separate tabs. Detect encoding issues and warn before opening files above the editor’s practical size limit.
- **H10** **Host** Add a storage overview by workspace with counts, estimated size and granular deletion. Warn about unsaved edits before clearing local state.

## 10. Export and data transfer

- **X01** Give the export menu explicit scopes for selection, page and whole result where available. Keep truncated previews labeled with their actual limit.
- **X02** State whether export follows source order or displayed order. Offer visible column order for a page export, including hidden-column handling.
- **X03** Show rows processed and a Cancel action during export. Cancel serialization independently of the database query and keep the grid usable.
- **X04** Preview delimiter, headers, quotes, line endings and NULL representation on a few sample rows. Remember preferences per format.
- **X05** Offer a spreadsheet-safe CSV mode that neutralizes formula-like text. Explain which values change and retain an explicit raw export path.
- **X06** Add a filename template using tab name, statement number and timestamp. Sanitize filenames and keep SQL text out of default names.
- **X07** Offer lossless JSON options for decimals and large integers. Show how duplicate column names are mapped before downloading.
- **X08** **Host** Stream large exports to a file where supported. Fall back to bounded downloads with a size warning on browsers that need an in-memory Blob.
- **X09** **Service** Add CSV import preview with explicit column mapping, type validation, rejected-row examples and an atomicity choice supported by the driver.
- **X10** **Driver** Generate SQL INSERT exports with dialect-aware literals and identifiers. Require a target chooser for joins, expressions or ambiguous destinations.

## 11. Schema intelligence and driver features

- **D01** **Driver** Move generated scripts behind a per-object action list. Let each driver declare which of Select, Count, Create, Drop and Truncate it can generate for that object.
- **D02** **Driver** Offer a reconstructed definition with defaults, identity, generated expressions, constraints and indexes. Enumerate omissions. Keep the current column-based CREATE output labeled as a template.
- **D03** **Driver** Show ordered primary and unique keys, included columns, partial index predicates and expression indexes in Structure.
- **D04** **Driver** List incoming and outgoing foreign keys with column mappings and update/delete rules. Link both ends to the corresponding object.
- **D05** **Driver** Show view definitions, dependencies and dependents. Allow opening the definition in a fresh draft for inspection.
- **D06** **Driver** Add routine details with argument modes, defaults, return type and definition where permitted. Generate a call template for the selected overload.
- **D07** **Driver** Surface table and column comments in the inspector, sidebar search and completion details. Render untrusted comments as plain text.
- **D08** **Driver** Display estimated rows, storage size and statistics age on demand. Label estimates clearly and keep exact counts explicit.
- **D09** **Driver** Add a schema comparison view for two authorized connections. Group changes by object and allow exporting a reviewable diff without applying it.
- **D10** **Driver** Show object visibility and effective privileges when available. Differentiate missing metadata, insufficient access and an empty schema.

## 12. Analysis and larger workflows

- **A01** **Driver** Visualize an estimated query plan as a collapsible tree. Show cost estimates and row estimates with units and retain access to raw plan output.
- **A02** **Driver** Treat actual-plan collection as an explicit execution action. Warn about side effects and require appropriate permissions before running it.
- **A03** **Driver** Compare two plans for the same draft. Highlight changed scan types, join order and estimated versus observed row counts.
- **A04** **Driver** Build a relationship diagram starting from one table and its immediate neighbors. Expand on demand and provide an equivalent navigable list.
- **A05** Add a chart view for one result with explicit category, measure and aggregation controls. Label the page or sample used and offer a return to the same grid selection.
- **A06** Add a column profile for selected rows with null count, distinct count, range and frequent values. Mark approximate statistics and cap memory for high-cardinality data.
- **A07** Compare two retained result sets by a user-selected unique key. Separate added, removed and changed rows, and flag duplicate keys before comparing.
- **A08** **Driver** Introduce bound query parameters with named input fields, explicit types and a separate NULL choice. Keep values separate from SQL text and history.
- **A09** **Driver** Explore staged row edits only for eligible base tables. Require a reliable key, show original and proposed values, detect concurrent changes and review before applying.
- **A10** **Service** Add a read-only activity view for authorized users with elapsed time, waits and blockers. Hide other users’ statement text unless explicitly permitted.

## 13. Accessibility, visual polish and interaction

- **U01** Define shared theme tokens for focus, hover, selection, errors and active statements. Replace isolated hard-coded state colors before introducing a dark theme.
- **U02** Offer Light, Dark and System themes covering CodeMirror, Vim cursor trails, popovers, native controls, scrollbars and selected cells together.
- **U03** Keep compact mouse controls and enlarge touch targets for coarse pointers, especially tab close, page arrows, splitters and menu rows.
- **U04** Add a focus shortcut to cycle sidebar, editor, toolbar and grid. Provide a visible way to leave the editor when Tab accepts a completion or indents.
- **U05** Give virtualized cells accessible absolute row and column positions. Announce page changes and selection summaries without reading every cell during a drag.
- **U06** Audit focus return after closing a menu, inspector, tab or dialog. When the trigger disappears, choose the nearest surviving logical control.
- **U07** Add type-ahead selection to long action menus. Check that keyboard focus scrolls into view at high zoom and skips unavailable commands.
- **U08** Replace title-only explanations with focusable help for timing, key markers, truncated identifiers and disabled actions where the reason matters.
- **U09** Test forced colors and high contrast. Keep selection borders, sort direction, read-only status and keyboard focus distinguishable without background tints.
- **U10** Separate loading, empty, filtered-out, unavailable and permission-denied states. Offer the smallest relevant recovery action in each state.

## 14. Performance and reliability

- **R01** Profile column measurement on wide pages with long Unicode strings. Cache measurements per page and font, invalidate on font changes and avoid layout work during vertical scrolling.
- **R02** Add horizontal virtualization for very wide grids if profiling warrants it. Preserve header resizing, selection across unmounted columns and clipboard order.
- **R03** Move expensive serialization and large JSON formatting off the interaction thread. Check cancellation between chunks and avoid transferring entire result copies repeatedly.
- **R04** **Service** Expose stored-result size, expiry and quota warnings. Explain which pages remain usable after expiration and preserve any drafts.
- **R05** **Service** Fetch schema details incrementally for very large databases. Make it clear whether search covers loaded objects or the whole accessible catalog.
- **R06** Keep the last good catalog visible during refresh. Discard late responses after switching connections and label stale metadata if refresh fails.
- **R07** **Host** Surface autosave failures from quota limits or restricted browser storage. Offer Download SQL immediately and avoid false saved indicators.
- **R08** Instrument time to first usable grid, page switch and menu opening in development fixtures. Track regressions separately from database execution duration.
- **R09** **Service** Return a structured reason when a result cannot be fetched, distinguishing expiration, session loss and an unavailable source. Offer recovery without automatic query replay.
- **R10** Add a host-facing diagnostics panel for protocol version, enabled capabilities and connection state. Make its copyable report exclude SQL, row values and credentials.

## Capability decisions

The [current protocol](packages/protocol/src/rpc.ts) advertises `catalog`, `routines`, `builtInCatalog`, `execute`, `databaseTiming`, `scripts` and `syntaxDiagnostics`. Check optional flags explicitly. A connection’s permissions and an individual object’s eligibility can further narrow what the UI offers.

| Proposed work                                        | Initial implementation                                                                     | When support is absent                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| Cell inspection, page search and selection summaries | Use the existing page and column metadata                                                  | Preserve raw values when type information is missing                              |
| Object search                                        | Use loaded catalog and routine data                                                        | Keep SQL editing usable without the sidebar                                       |
| Script generation                                    | Introduce driver-provided actions per object, separate from the existing run-all flag      | Keep plain name copying and hide unsupported dialect actions                      |
| Table browsing                                       | Ask a driver for an ordered, bounded query and parameters, then check execution permission | Keep Structure or a nonexecuting SQL draft available where supported              |
| Full definitions and relationships                   | Request individual metadata sections on demand                                             | Label partial definitions and distinguish denied access from absent relationships |
| Stored-result navigation                             | Report random access, completeness and expiry per result                                   | Retain sequential paging and never rerun the query implicitly                     |
| Estimated and actual plans                           | Advertise separate operations and check permissions at execution                           | Keep the regular editor independent of plan support                               |
| Editing rows                                         | Validate object identity, keys, privileges and concurrency checks on the backend           | Keep arbitrary SQL results read-only                                              |

## Verification cases worth adding

Use the existing [Storybook stories](packages/react/stories) and [visual journeys](packages/react/test/visual/showcase.visual.ts) for deterministic UI states. Reserve live database tests for semantics that fixtures cannot establish.

| Scenario                                                              | What to verify                                                                            |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 320 and 375 px wide, 200% zoom, long connection name                  | Stop remains reachable, the active tab is visible and only the grid scrolls horizontally  |
| Hundreds of script statements, one failure near the end               | The failing tab is revealed and rollback status remains visible with Details collapsed    |
| Two schemas with the same table name and overloaded routines          | Search, pinning and opened tabs identify the correct object                               |
| Mixed-case identifiers, embedded quotes, dots and emoji               | Copy, generated SQL and navigation preserve exact identifiers                             |
| One huge multiline cell, right-to-left text, combining marks and tabs | Grid geometry stays fixed and raw copy matches the source                                 |
| SQL NULL, JSON null, empty text, literal null and whitespace          | Display, inspection, selection copy and file export distinguish supported representations |
| Adjacent 64-bit integers and high-precision decimals                  | Sorting, aggregates and JSON export preserve meaningful precision                         |
| Page two contains the smallest value, page one is sorted              | Sorting scope is unambiguous and whole-result export has a predictable order              |
| Export in progress during tab switch, close or connection change      | No cross-tab downloads, stale errors or abandoned backend result handles                  |
| Query disconnects immediately after a write                           | No automatic retry or unverified success, failure or rollback message                     |
| Keyboard only, coarse pointer, forced colors and reduced motion       | Each action remains reachable, focused and understandable without hover or animation      |
| Catalog denied, routines unavailable, timing missing                  | Independent features still work and the UI never fabricates unavailable data              |

## Code entry points

- Start layout work in [SqlWorkspace](packages/react/src/components/SqlWorkspace.tsx), [SqlEditor](packages/react/src/components/SqlEditor.tsx), [Results](packages/react/src/components/Results.tsx) and [ScriptResults](packages/react/src/components/ScriptResults.tsx).
- Follow object actions through [TableList](packages/react/src/components/TableList.tsx), [CatalogRelation](packages/react/src/components/CatalogRelation.tsx) and [catalogScripts](packages/react/src/components/catalogScripts.ts).
- Review [ResultCell](packages/react/src/components/ResultCell.tsx), [resultSort](packages/react/src/components/resultSort.ts), [ResultExportMenu](packages/react/src/components/ResultExportMenu.tsx) and [resultExport](packages/react/src/components/resultExport.ts) together when changing value semantics.
- Trace tab state and execution through the [explorer store](packages/react/src/store.ts). Keep [web routing](apps/web/src/connectionRoute.ts) and [backend configuration](apps/web/src/backend.ts) outside the reusable grid.
