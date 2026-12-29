#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
pnpm run guards
if [[ -n ${MARINER_SPEC:-} || -f ../mariner-server/openapi/spec.json ]]; then
  node scripts/contracts.mjs
else
  echo 'OpenAPI comparison skipped: set MARINER_SPEC to a server specification.' >&2
fi
pnpm run typecheck
pnpm run lint
pnpm run test
pnpm run build
node scripts/coverage.mjs
