# npm releases and GitHub Pages

Before approving a release, open **Settings → Environments** in GitHub.

1. Create the `npm` environment, restrict deployment branches to `main`, and enable **Required reviewers**. Select the people or team who can approve. If you plan to approve your own pushes, leave **Prevent self-review** off.
2. Create a granular npm token with write access to the intended `@uidex-kit` packages and permission to bypass 2FA for automated publishing. For the first release, ensure the token can create packages in the scope.
3. Add it as the **environment secret** `NPM_TOKEN` in `npm`. Keep this name out of repository and organization secrets. GitHub enforces approval only after you configure the environment protection rule.

On a push to `main`, CI checks npm for each public package under `packages/`. It lists missing versions in the run summary and packs them before approval. Review the list and commit, then choose **Review deployments → npm → Approve and deploy**. Only the publish step receives the token. If every version already exists, no approval is requested.

Choose versions in the package manifests before merging. The workflow does not bump them. The first release will use `0.0.0` unless you change it. Bump dependent packages when their published dependency ranges need to change. Releases use the npm `latest` tag, so dismiss stale approvals when superseded. If a release partially succeeds, rerun the failed job to skip already published versions.

## Latest commit controls

| Marker                | CI checks | npm and GitHub Pages (web app and Storybook) |
| --------------------- | --------- | -------------------------------------------- |
| None                  | Run       | Eligible                                     |
| `[skip-ci]`           | Skip      | Eligible                                     |
| `[skip-cd]`           | Run       | Skip                                         |
| `[skip-ci] [skip-cd]` | Skip      | Skip                                         |

Use the exact lowercase markers in the latest commit subject or body. Pull requests use the head commit. After merging, the commit on `main` controls deployments. Manual Pages runs also honor `[skip-cd]` on the selected commit.

Pages deploys independently. npm requires successful checks unless explicitly skipped and always uses the `npm` environment. The small job that reads the flags still runs.
