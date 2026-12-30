# Testing the TV clients

Run `pnpm verify` from the repository root. CI and local verification
share `scripts/verify.sh`.

| Check | What it exercises |
|---|---|
| `pnpm guards` | Invalid dependency examples, source graph, duplication and size |
| `node scripts/contracts.mjs` | [API compatibility](contracts.md): parameters, request bodies, status codes and consumed schemas |
| `pnpm typecheck` | Shared modules without host types, shell without Node, all tests |
| `pnpm lint` | Complexity, size, typed lint and promise handling |
| `pnpm test` | Focus, video selection and artwork cache with Node coverage |
| `pnpm build` | Local bundles, manifests and startup size |
| `pnpm browser` | Built entry points in Google Chrome using Playwright |
| `node scripts/coverage.mjs` | Same journeys with [application coverage](coverage.md), used by verification |

Set `MARINER_SPEC` to an OpenAPI JSON file when the server checkout is not
beside this repository. Local verification skips the contract check if
neither is available. CI checks the pinned public baseline and current
public specification. Set `MARINER_CONTRACT=baseline` for servers without
device pairing or audio selection. The default requires both capabilities.

## Browser journeys

The browser suite uses synthetic accounts and a controlled catalog. Keep
factories in `scripts/browser/fixtures.mjs` and `scripts/browser/catalog.mjs`.
Cover remote-only navigation, focus after refresh, stale responses, account
changes, failure recovery, empty pages and artwork disposal. A successful
test against a packaged directory verifies desktop execution of its scripts.
It cannot establish vendor signing, network access or hardware compatibility.
See [Home browsing budgets](performance.md) for poster limits, cleanup
checks and repeatable frame measurements.

The playback lifecycle journey opens the player five times, loads text
subtitles and seeks beyond the buffer on each visit. It checks that only
one media URL and one subtitle URL remain after each seek, that Back
releases both, and that all ten readers are stopped exactly once. This
checks resource ownership; long-session memory and hardware decoder
stability still need measurement on each TV platform.

The LG CLI may minify JavaScript a second time. After packaging, extract
the IPK's `data.tar.gz` into a temporary directory. Set `MARINER_WEBOS_APP`
to the extracted `usr/palm/applications/blue.mariner.tv` directory and run
`pnpm browser` to exercise those exact files for the default and webOS
journeys. Tizen-specific checks still use `dist/tizen`.

Run `MARINER_TIZEN_APP=dist/tizen pnpm browser` to use the Tizen files
for default and Samsung journeys. Explicit webOS journeys still use webOS.
The media-key and exit checks simulate the Samsung API in Chrome.

Playback tests decode a silent five-second H.264 transport stream, generated
with `ffmpeg -f lavfi -i color=c=teal:s=160x90:r=5:d=5 -c:v libx264 -pix_fmt yuv420p -f mpegts scripts/browser/teal.bin`.
The fixture represents one segment of a longer title. Check that the player
uses the full duration and anchor returned by the server, including for cues.

## Live server check

Use a disposable server and a test account with access to a movie and a
series. Start the browser client with `MARINER_SERVER` as in the README.

1. Sign in with **Stay signed in**, reload and verify the same viewer.
2. Open a movie in Libraries. Add it to Favorites, open it from Favorites,
   and remove it again. Search by title and check that the change persists.
3. Open a show, a season and an episode. Press Escape at each level and
   check the selected card. Try pointer selection as well as arrow keys.
4. Play a video past 5% of its duration, press Back, then Resume. Verify
   the saved position and the new session's start time. Try a buffered
   seek and a distant seek. Verify each HLS reader is released on exit.
   This changes viewing history. Use disposable media and an isolated account.
5. Apply an exact year, genre and watch status. Change sort, page through
   results, and switch tabs. Check the same filter, page and card on return.
   Open a person from a long credit list and return to the same person.
6. On a disposable account, create a collection from a movie and open it.
   Cancel removal first, then confirm. Rename and delete the collection.
   Save a smart playlist with two rules. Reopen, edit and delete it.
   Confirm the underlying titles are still in their library.
7. Finish an episode with autoplay enabled, cancel once and let it advance
   on a second run. Confirm a truncated stream offers retry instead.
8. Sign out from the viewer menu and reload. Check that the signed-out
   screen has no previous library content.

For hardware validation, follow [developer installation](platforms.md#developer-installs)
and the [TV checklist](tv-ux.md). Record the model and installed OS separately.
