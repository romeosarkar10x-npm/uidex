# Database explorer showcase

From the repository root, run `pnpm install --frozen-lockfile` and `pnpm storybook`. Open <http://localhost:6006>. Each story starts a fresh in-memory client and explorer. The sample client returns fixed responses for the supplied queries, table previews and `SELECT 1;`. The loading story waits for Stop.

`pnpm build:storybook` writes the standalone site to `packages/react/storybook-static`. Serve that directory with any static web server.

Stories import the React source entry point and stylesheet directly. The library build and npm package include only the compiled library in `dist`.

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

## Visual comparisons

`pnpm test:visual` builds the site and runs Playwright against it. For pixel-identical comparisons with CI, build the site, then run this command from the repository root on Linux x86-64.

```sh
docker run --rm --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD:/repo" -w /repo/packages/react \
  mcr.microsoft.com/playwright:v1.66.0-noble@sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe \
  node node_modules/@playwright/test/cli.js test
```

The tests capture a 1280 × 800 desktop and a 375 × 740 embed. Space Grotesk is bundled locally for controls and headings, and Space Mono for SQL, schema identifiers and result values. The browser image supplies the fallback fonts. Screenshot comparisons hide elapsed time and the editor caret. To review an intentional UI change, append `--update-snapshots` to the Docker command, inspect the changed PNGs under `test/visual/baselines`, and rerun without the flag. CI retains the report, traces, and expected, actual and diff images on failure.
