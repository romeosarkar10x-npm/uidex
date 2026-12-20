# UIDEX field guide

Run `pnpm install --frozen-lockfile` and `pnpm docs` at the repository root to build and preview the complete GitHub Pages site. For live editing of the guide alone, run `pnpm --filter @uidex-kit/docs dev`. Links to sibling apps require the complete build.

Edit [guides.tsx](src/guides.tsx) to add a chapter. Its route, sidebar entry and next link come from the same list. Keep links to hosted apps relative to the project root.

| Path             | Content                                                                            |
| ---------------- | ---------------------------------------------------------------------------------- |
| `./`             | Quickstart and hash-routed usage guides                                            |
| `./workspace/`   | [PostgreSQL workspace](../web/README.md#github-pages-frontend), requires a backend |
| `./pglite/`      | [In-browser PostgreSQL](../pglite/README.md)                                       |
| `./record-shop/` | [Side B Records](../record-shop/README.md)                                         |
| `./storybook/`   | [Component showcase](../../packages/react/STORYBOOK.md)                            |

`pnpm build:pages` assembles the artifact in `apps/docs/dist`. Run `pnpm test:pages` to build and exercise the site under a project path in Chromium.
