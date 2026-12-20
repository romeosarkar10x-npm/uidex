# Database explorer showcase

From the repository root, run `pnpm install --frozen-lockfile` and `pnpm storybook`. Open <http://localhost:6006>. Each story starts a fresh in-memory client and explorer. The sample client returns fixed responses for the supplied queries, table previews and `SELECT 1;`. The loading story waits for Stop.

`pnpm build:storybook` writes the standalone site to `packages/react/storybook-static`. Serve that directory with any static web server.

Stories import the React source entry point and stylesheet directly. The library build and npm package include only the compiled library in `dist`.

## Browsing the catalog

Use the **System / Light / Dark** toolbar menu to preview a theme. System follows your browser. The toolbar lets you try a palette without changing the saved explorer preference. The settings stories use the same browser preferences as the other explorer examples.

| Section     | What to try                                                                                                                                                                                                                                        |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundations | Open **Colors → Active Theme** to follow the toolbar. Light Palette and Dark Palette stay fixed for comparison. Click a swatch to copy its color or the CSS variable below it to copy its name. Reference includes typography, icons, and density. |
| Components  | Compare Select variants, open action menus, stop a running query, and drag panel and column dividers.                                                                                                                                              |
| Database    | Switch connections, explore schemas, and open the table context menu.                                                                                                                                                                              |
| SQL Editor  | Try the status line, reopen a closed draft, and run sample SQL.                                                                                                                                                                                    |
| Results     | Inspect individual cells, sort columns, page through rows, export data, and review statement outcomes.                                                                                                                                             |
| Settings    | Use the standalone preferences page or the settings dialog.                                                                                                                                                                                        |
| Workspaces  | Try the inline explorer, host-managed session, and database dialog.                                                                                                                                                                                |

Component examples identify **Public** imports, **Internal** implementation details, and **Shared style** examples that use the same classes as the library. Context-dependent parts appear inside their working parent components. Existing story IDs are preserved for bookmarks and browser tests.

## Reusing the components

Import `@uidex-kit/react/style.css` once. It includes the compiled Tailwind utilities. The explorer and dialog
provide the default workbench. To compose the SQL panel yourself, pass a render function as children:

```tsx
import { DatabaseExplorer, Results, SqlEditor } from "@uidex-kit/react";

<DatabaseExplorer client={client}>
    {(explorer) => (
        <>
            <SqlEditor explorer={explorer} />
            <Results explorer={explorer} />
        </>
    )}
</DatabaseExplorer>;
```

The standalone `ResultGrid` accepts columns and rows without a client. See **Results → Standalone grid → Orders**.
Inspect `data-component` on any UIDEX component root to find its source. Shared icons are exported by
`@uidex-kit/react/icons`.

## Composing an explorer

Use `DatabaseExplorer.Root` to choose which parts to mount. For a course with its own header, open directly in Full SQL and render the catalog beside the workspace.

```tsx
import { DatabaseExplorer } from "@uidex-kit/react";
import "@uidex-kit/react/style.css";

<DatabaseExplorer.Root client={client} mode="fullSql" initialSql="EXPLAIN ANALYZE SELECT 1;">
    <DatabaseExplorer.Sidebar />
    <DatabaseExplorer.Workspace />
</DatabaseExplorer.Root>;
```

Set `mode` to `"readOnly"`, `"readWrite"` or `"fullSql"` to keep that mode for the session. The explorer opens the first profile offering it. If none do, an alert appears and the explorer stays disconnected. A visible connection bar can switch between eligible profiles. The host still controls which modes the server authorizes.

Omit `mode` to start read-only and allow switching. This example includes the connection bar and leaves out the catalog and its toggle.

```tsx
<DatabaseExplorer.Root client={client}>
    <DatabaseExplorer.ConnectionBar showSettingsButton={false} />
    <DatabaseExplorer.Workspace />
</DatabaseExplorer.Root>
```

Place each part directly under the root. `Workspace` also accepts the SQL panel render function shown above. Changing which parts are visible keeps the same session. Changing `mode` starts a fresh explorer session. Each mounted root needs its own client, and the host owns the transport.

Try **Workspaces → Host integration → Full SQL course** in Storybook. Toggle `showBar` to show or hide the header.

## Themed dropdowns

`Select` is the controlled dropdown used for connections, schemas, settings, and SQL indentation.
Give each option a unique string or number. The `onChange` callback receives that value directly.
Use `variant="compact"` for tight rows or `variant="inline"` for borderless status controls.

```tsx
import { useState } from "react";
import { Select } from "@uidex-kit/react";
import "@uidex-kit/react/style.css";

function SchemaPicker() {
    const [schema, setSchema] = useState("sales");
    return (
        <div data-component="SchemaPicker" data-uidex-theme="dark">
            <Select
                label="Schema"
                value={schema}
                options={[
                    { value: "sales", label: "Sales" },
                    { value: "analytics", label: "Analytics" },
                ]}
                onChange={setSchema}
            />
        </div>
    );
}
```

The menu inherits the nearest themed container's surface, text, border, hover, selection, and accent colors.
Type a prefix to find an option, use the arrow keys to navigate, and press Enter to select or Escape to cancel.

## Explorer settings

The connection bar gear opens settings by default. Set `showSettingsButton={false}` when providing another entry point. An uncontrolled `<ExplorerSettings />` shares browser preferences with uncontrolled explorers on the same origin. These preferences contain no SQL or connection details.

For per-instance settings, pass the same state to the controls and the explorer. This bypasses shared preference storage. The host decides whether to persist the state.

```tsx
import { useState } from "react";
import type { DatabaseClient } from "@uidex-kit/client";
import { DatabaseExplorer, ExplorerSettings, defaultExplorerSettings } from "@uidex-kit/react";
import "@uidex-kit/react/style.css";

function Workspace({ client }: { client: DatabaseClient }) {
    const [settings, onSettingsChange] = useState(defaultExplorerSettings);
    const preferences = { settings, onSettingsChange };
    return (
        <div data-component="Workspace" className="workspace">
            <ExplorerSettings {...preferences} />
            <DatabaseExplorer client={client} {...preferences} showSettingsButton={false} />
        </div>
    );
}
```

Set CSS variables on the wrapper to integrate a host palette. Unspecified colors follow the active theme. Check contrast in both modes when overriding colors.

```css
.workspace {
    --uidex-color-accent: var(--primary);
    --uidex-color-on-accent: var(--primary-foreground);
    --uidex-color-surface: var(--background);
    --uidex-color-ink: var(--foreground);
    --uidex-color-keyword: var(--syntax-keyword);
    --ux-font-mono: "JetBrains Mono", monospace;
}
```

See [style.css](src/style.css) for the remaining color variables. The default theme is `system`. The `useExplorerSettings()` hook returns the current `settings` and `onSettingsChange` callback. Use `useExplorerTheme(settings.theme)` to resolve the active scheme to `light` or `dark` for host UI.

## Visual comparisons

`pnpm test:visual` builds the site and runs Playwright against it. For pixel-identical comparisons with CI, build the site, then run this command from the repository root on Linux x86-64.

```sh
docker run --rm --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD:/repo" -w /repo/packages/react \
  mcr.microsoft.com/playwright:v1.66.0-noble@sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe \
  node node_modules/@playwright/test/cli.js test
```

The tests capture a 1280 × 800 desktop and a 375 × 740 embed. Space Grotesk is bundled locally for controls and headings, and Space Mono for SQL, schema identifiers and result values. The browser image supplies the fallback fonts. Screenshot comparisons hide elapsed time and the editor caret. To review an intentional UI change, append `--update-snapshots` to the Docker command, inspect the changed PNGs under `test/visual/baselines`, and rerun without the flag. CI retains the report, traces, and expected, actual and diff images on failure.
