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
100 KiB and initial CSS at 32 KiB per target. Playwright runs against built files; test user journeys
in `scripts/browser` and keep shared fixtures there. Node coverage applies to
shared decisions. Review the [device checklist](../../docs/tv-ux.md) separately.

Screen directories own their runtime dependencies. The shell starts the
browser; the browser composes the two editors. The room picker uses browser
cards and the shared player interface. Only the solo player may own its
session and progress hooks. Keep reusable labels and avatar checks in the
shell. Type-only references do not load a screen. `screenEdges` checks
imports and re-exports; see the [ownership review](../../docs/architecture.md).

Load sign-in only when a session needs it. Fetch the local stylesheet and
script for a deferred screen in parallel. Show the screen only after both
are ready. Solo and shared playback use one stylesheet so the same remote
controls have consistent focus and layout. Retry failed resources without
reinitializing scripts or styles already loaded. Exercise this with
`scripts/browser/screen-loading.test.mjs`.

The TV compiler excludes Node globals. Only `api/transport.ts` issues
network requests. The API layer owns response validation and cannot import
presentation. Verify the operation catalog with `node scripts/contracts.mjs`
against a sibling server checkout or set `MARINER_SPEC` to its OpenAPI file.
CI checks [consumed schemas](../../docs/contracts.md) on the public baseline
and current server. Run full checks against a specification advertising
both device pairing and audio selection before releasing those capabilities.
Browser journeys check representative payloads.

Package the player and list editors as local classic scripts for engines
without module support. `scripts/screens.mjs` generates both sides of the
shared export list and rejects bundled dependencies in either screen.
Keep sessions and viewer state out of those exports. Browser tests cover
first use, a failed load and retry from packaged files.

Load the local hls.js light build on demand. Only the player adapter imports
its types. The architecture guard rejects runtime imports so browsing never
loads the decoder. A custom loader sends playlists and segments through
the transport, restricted to the active server and session. A video URL
cannot carry a bearer header; never put the viewer token in a URL. Release
each reader by its own client ID, including sessions returned after Back.

Resize artwork in a single viewer-owned worker on engines with OffscreenCanvas.
The build embeds the worker's local source in the measured startup bundle;
packaged file origins can reject sibling worker URLs. Allow blob workers
only through `worker-src`. Send the worker image bytes and a target width,
never a URL or credentials. Keep a main-thread fallback for older engines.
`scripts/browser/home-art.test.mjs` exercises both paths and checks that
backtracking reuses reduced posters. Measure frame delivery separately on TV.
