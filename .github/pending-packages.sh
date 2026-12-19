#!/usr/bin/env bash
set -euo pipefail

pending="$RUNNER_TEMP/pending"
: > "$pending"
for manifest in packages/*/package.json packages/transports/*/package.json; do
    if ! jq -e '.private != true and .publishConfig.access == "public"' "$manifest" >/dev/null; then
        continue
    fi
    id=$(jq -r '.name + "/" + .version' "$manifest")
    status=$(curl -sS --retry 3 -o /dev/null -w '%{http_code}' "https://registry.npmjs.org/$id")
    case "$status" in
        200) continue ;;
        404) echo "${manifest%/package.json}" >> "$pending"
             echo "- $id" >> "$GITHUB_STEP_SUMMARY" ;;
        *) echo "npm returned $status for $id" >&2; exit 1 ;;
    esac
done
if [[ -s "$pending" ]]; then
    echo "pending=true" >> "$GITHUB_OUTPUT"
else
    echo "pending=false" >> "$GITHUB_OUTPUT"
fi
