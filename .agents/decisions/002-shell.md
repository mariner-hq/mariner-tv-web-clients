# 002: Shared TV shell

## Rule

Compile one Preact shell for the [three build targets](../../docs/platforms.md).
Load scripts locally as classic bundles targeting Chromium 53. Keep host APIs
inside `apps/tv`, with platform differences confined to manifests and adapters.
Use built-in buttons and form controls for Select, pointer and text input.

Preact adds about 10 KiB to a minimal keyed list but preserves DOM identity
during refreshes. In a desktop Chrome 159 sizing exercise (120 labelled buttons,
move last to first, restore focus and force layout, 10 warmups and 100 samples),
median updates took 0.1 ms with Preact 10.29.8 and 0.6 ms rebuilding every button.
Measure on hardware before publishing performance claims.

## Enforcement

The shared package compiler excludes browser globals. `scripts/architecture.mjs`
checks shell imports. `scripts/build.mjs` caps minified startup JavaScript at
100 KiB per target. Playwright runs against built files; test user journeys
in `scripts/browser` and keep shared fixtures there. Node coverage applies to
shared decisions. Review the [device checklist](../../docs/tv-ux.md) separately.
