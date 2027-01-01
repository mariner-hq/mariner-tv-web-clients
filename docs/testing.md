# Testing the TV clients

Run `pnpm verify` from the repository root. CI and local verification
share `scripts/verify.sh`.

| Check | What it exercises |
|---|---|
| `pnpm guards` | Invalid dependency examples, source graph, duplication and size |
| `node scripts/contracts.mjs` | [API compatibility](contracts.md): parameters, request bodies, status codes and consumed schemas |
| `pnpm typecheck` | Shared modules without host types, shell without Node, all tests |
| `pnpm lint` | Complexity, size, typed lint and promise handling |
| `pnpm test` | Shared package tests with Node coverage |
| `pnpm build` | Local bundles, manifests and startup size |
| `pnpm browser` | Built entry points in Google Chrome using Playwright |
| `node scripts/coverage.mjs` | Same journeys with [application coverage](#tv-application-coverage), used by verification |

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
See [Browsing and playback performance](performance.md) for poster limits, cleanup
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

The native playback journeys intercept grant management and media HTTP
requests from the packaged player. They check bearer isolation, renewal,
expiry, denial and compatibility with servers missing the grant endpoint.
They serve a short prefix of fragmented MP4 for a growing remux and the full
file with Range support for direct or finalized playback. Regenerate the
silent fixture with:

```sh
ffmpeg -f lavfi -i color=c=teal:s=160x90:r=5:d=60 -f lavfi -i anullsrc=r=48000:cl=stereo \
  -t 60 -c:v libx264 -profile:v high -bf 0 -g 10 -pix_fmt yuv420p -c:a aac \
  -movflags +empty_moov+frag_keyframe+default_base_moof -f mp4 scripts/browser/native.bin
```

## TV application coverage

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

For hardware validation, follow [Testing on TVs](device-testing.md).

## Local rehearsal movie

Generate **Beacon Passage**, a three-minute animated sailing scene, with
Node 24, Chrome, FFmpeg (including libx264) and ffprobe. Use a new directory
outside the checkout. The command refuses to overwrite an existing folder.

```sh
node scripts/review-movie.mjs "$HOME/Beacon Passage"
```

The generator draws the frames locally and synthesizes stereo surf from
filtered noise. It checks the resulting 720p24 H.264 movie, AAC channels
and embedded English text track. The folder also contains a poster,
backdrop and the caption source. Import just the MP4 into the isolated
review library. Assign the JPEGs separately and verify the title and
artwork before taking screenshots. Keep the SRT outside the library to
avoid duplicate subtitles.

For a reproducible check, enable English subtitles and seek to 1:21.
The sailboat should cross the sun’s reflection while the matching caption
is visible. Pause and return to details to check the resume point.
Generation does not provision a server or give anyone access.

## Local walkthrough in Chrome

After `pnpm build`, run a local walkthrough in Chrome using the generated
movie and a new screenshot directory:

```sh
node scripts/review-journey.mjs "$HOME/Beacon Passage" "$HOME/TV review drafts"
```

For a translated interface, append `ar`, `de`, `es`, `fr` or `pt` and use
a new destination for each run. English (`en`) is the default. The sample
movie, its library metadata and the English caption stay the same so
right-to-left interfaces also exercise mixed text directions.

The walkthrough uses synthetic server responses, converts the movie to
HLS and WebVTT, and checks playback, the active caption, the final progress
write and reader release. It saves four 1920×1080 draft PNGs per platform:
Home, Search, details and paused playback. Inspect them for layout and
caption visibility. They show desktop Chrome running the packaged web
builds. Repeat on the target TVs before selecting store images.

## Reviewer walkthrough for either TV

Use a disposable non-admin account on an isolated HTTPS server. Share access
privately, use media you have permission to share and revoke access afterward.
Use the directional pad, Select (OK/Enter) and Back. These labels assume
English. The review account and movie title are supplied separately.

1. Launch **Mariner**. In **Server address**, enter the supplied HTTPS
   address including any port, without a path. Skip **Connect a device**.
2. Enter **Username** and **Password**. Clear **Stay signed in on this TV**
   (on by default) and choose **Sign in**. Home should show library artwork.
3. In the top navigation choose **Search**. Enter the supplied movie title
   in **Search by title**, then choose **Search** beside the field.
   Select the matching card to open its details.
4. Choose **Play** (or **Resume** on a repeat visit). Check for moving
   video and sound. If the controls disappear, press Down to reveal them.
   Select **Pause**, check that playback stops advancing, then select **Play**.
5. From the playback buttons press Up to focus the timeline. Press Right
   to preview a later time, then Select to jump. Check that playback
   continues from the new position.
6. Press Back to close any open controls panel, then Back as needed to
   stop playback and return to the movie. Press Back again and check that
   focus returns to the movie in the search results.
7. In the top bar select the viewer’s name, then **Sign out**. Check that
   the sign-in form returns without a warning. With the keyboard closed,
   press Back and choose **Exit** at **Exit Mariner?**.

If sign-in fails, check the supplied address and credentials with the
review contact. If playback stalls and **Try again** appears, select it.
Report any persistent failure with the TV model, OS, app version, step
and error message. Omit private account and server details.
