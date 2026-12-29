#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
pnpm run guards
if [[ -f ../mariner-server/openapi/spec.json || -n ${MARINER_SPEC:-} ]]; then
  node scripts/contracts.mjs
fi
pnpm run typecheck
pnpm run lint
pnpm run test
pnpm run build
node scripts/coverage.mjs
