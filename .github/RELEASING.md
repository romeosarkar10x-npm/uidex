# npm releases and GitHub Pages

Before approving a release, open **Settings → Environments** in GitHub.

1. Create the `publish` environment, restrict deployment branches to `main`, and enable **Required reviewers**. Select the people or team who can approve. If you plan to approve your own pushes, leave **Prevent self-review** off.
2. In each public package’s [npm trusted publisher settings](https://docs.npmjs.com/trusted-publishers/), select GitHub Actions. Enter owner `romeosarkar10x-npm`, repository `uidex`, workflow filename `ci.yml`, and environment `publish`. Enable direct publishing with `npm publish`.
3. Verify that all packages have a publisher configured before approving. npm validates the calling workflow (`ci.yml`) even though `publish-npm.yml` runs the command. Both grant the publish job `id-token: write` for OIDC. No npm token secret is required.

On a push to `main`, CI checks npm for each public package under `packages/`. It lists missing versions in the run summary and packs them before approval. Review the list and commit, then choose **Review deployments → publish → Approve and deploy**. If every version already exists, no approval is requested.

Choose versions in the package manifests before merging. The workflow does not bump them. Bump dependent packages when their published dependency ranges need to change. Releases use the npm `latest` tag, so dismiss stale approvals when superseded. If a release partially succeeds, rerun the failed job to skip already published versions.

## Latest commit controls

| Marker                | CI checks | npm and GitHub Pages (web app, Storybook and record shop) |
| --------------------- | --------- | --------------------------------------------------------- |
| None                  | Run       | Eligible                                                  |
| `[skip-ci]`           | Skip      | Eligible                                                  |
| `[skip-cd]`           | Run       | Skip                                                      |
| `[skip-ci] [skip-cd]` | Skip      | Skip                                                      |

Use the exact lowercase markers in the latest commit subject or body. Pull requests use the head commit. After merging, the commit on `main` controls deployments. Use **Actions → CI → Run workflow** to deploy only Pages. Manual runs honor `[skip-cd]` on the selected commit.

Pages deploys independently. npm requires successful checks unless explicitly skipped and always uses the `publish` environment. The small job that reads the flags still runs.
