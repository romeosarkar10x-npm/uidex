# Database explorer showcase

From the repository root, run `pnpm install --frozen-lockfile` and `pnpm storybook`. Open <http://localhost:6006>. Each story starts a fresh in-memory client and explorer. The sample client returns fixed responses for the supplied queries, table previews and `SELECT 1;`. The loading story waits for Stop.

`pnpm build:storybook` writes the standalone site to `apps/storybook/dist`. Serve that directory with any static web server.

## Visual comparisons

`pnpm test:visual` builds the site and runs Playwright against it. For pixel-identical comparisons with CI, build the site, then run this command from the repository root on Linux x86-64.

```sh
docker run --rm --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD:/repo" -w /repo/apps/storybook \
  mcr.microsoft.com/playwright:v1.66.0-noble@sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe \
  node node_modules/@playwright/test/cli.js test
```

The tests capture a 1280 × 800 desktop and a 375 × 740 embed. Space Grotesk is bundled locally for controls and headings, and Space Mono for SQL, schema identifiers and result values. The browser image supplies the fallback fonts. Screenshot comparisons hide elapsed time and the editor caret. To review an intentional UI change, append `--update-snapshots` to the Docker command, inspect the changed PNGs under `visual/baselines`, and rerun without the flag. CI retains the report, traces, and expected, actual and diff images on failure.
