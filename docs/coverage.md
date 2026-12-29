# TV application coverage

After `pnpm build`, run `node scripts/coverage.mjs` for a single pass of
the packaged Playwright suite with a 95% aggregate mapped-line minimum.
`pnpm browser` runs the journeys alone. `pnpm test` separately enforces
Node coverage for shared packages.

Each `apps/tv/**/*.{ts,tsx}` file gets an independent esbuild source map.
Mapped lines containing letters, digits or `$` count, except lines beginning
with an import declaration. Unloaded files and tree-shaken lines stay at zero.
One executed V8 segment start covers a line across all pages and reloads.
This measures partial lines as covered and does not measure branch coverage.
The embedded poster worker counts as missed because page coverage omits workers.

Tests load shipped files. Temporary maps must reproduce the browser bundles
byte for byte. Both builds use `scripts/bundles.mjs`.
Only scripts matching those bundles receive credit.
