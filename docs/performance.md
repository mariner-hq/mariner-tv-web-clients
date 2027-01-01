# Browsing and playback performance

## Home browsing budgets

Run `pnpm build` then `node --test scripts/browser/budget.test.mjs` with
Chrome installed. Playwright opens the packaged browser build at 1280×720.
The fixture serves 13 rows of four distinct poster paths with the same
synthetic 1200×1800 JPEG. All media requests stay local to Playwright.

The TV requests `size=thumb` for posters, stills and headshots. A server
that ignores the query can still return a full image for local resizing.
HTTP 400 disables thumbnail requests for that connection; 404 or 503
retries the original for that image alone. Backdrops stay full size for
the spotlight. The synthetic fixture exercises the full-image path.

- Hold downloads during a rapid trip down and back. At most two fetches
  may overlap; both endpoints must get service. Sign-out cancels pending work.
- Decode all 52 posters. At most 48 object URLs may remain. Retracing four
  rows must reuse their URLs without another request. Sign-out must revoke
  every URL and terminate the single worker. These checks track browser API
  calls; they cannot establish heap size or garbage collection.

For diagnostics run `node scripts/browser/budget-frames.mjs` alone. After
one warmup it reports five round trips, allowing two animation callbacks
after each key and waiting for endpoint posters. Compare interval distributions
on the same idle host and Chrome version. Callback gaps include test overhead.
They have no pass threshold. Verify displayed frames separately on each TV.

## Playback buffers

The deferred full hls.js build adds 188,561 bytes over the light build
to support HEVC in MPEG-TS. After building, `node --test scripts/playback-hevc.mjs`
generates a short Main 10 clip with FFmpeg (libx265) and checks that each
package passes an HEVC codec string to Media Source Extensions. The test
simulates codec support and stops at buffer creation. Confirm decoding and
HDR presentation on a physical TV.

After `pnpm build`, run `node --test scripts/playback-soak.mjs` with
Chrome and FFmpeg (libx264 and AAC) installed. It generates two minutes of
1080p24 test video with silent stereo audio in a temporary directory.
Playwright serves MPEG-TS to the webOS build and fragmented MP4 to the
Tizen build. Both run in desktop Chrome. All requests use local fixtures.

The test checks segment delivery, progress checkpoints, completion and
reader cleanup. It measures the buffered timeline, not heap usage. While
loading, the player targets at most 45 seconds ahead and trims to 30
seconds behind at fragment boundaries. Once the final fragment closes
the source buffer, hls.js stops trimming. The test checks the total retained
span through completion, allowing two four-second fragments for rounding
and keyframe alignment. Frame counts are browser diagnostics.

For a longer run, set `TV_SOAK_MINUTES=30` (2–120 whole minutes). FFmpeg
repeats the two-minute video and encodes a single continuous audio track.
The generator caps the video frame count and checks both playlist lengths
before opening Chrome. This prevents a partial final segment from distorting
the buffer measurements. Allow room for both sets of segments in the
system temporary directory. The diagnostic
output includes waits after playback starts and approximate JavaScript heap
samples each minute when Chrome exposes them. These estimates exclude
decoder memory and can be rounded by the browser.

In a 30-minute desktop Chrome run with the earlier looped audio fixture,
each build fetched 450 segments, reported 43,195 frames with zero drops
or waits after startup, and made
179 progress writes. Both retained under 80 seconds of media and released
their reader on Back. Heap samples were coarse (10–14 MiB). These results
cover the generated fixture only; long sessions on TVs still need testing.

## Repeated playback and room visits

Run `node --test scripts/playback-memory.mjs` after building. Desktop
Chrome collects garbage every ten visits and reports renderer DOM counts,
JavaScript listeners, used heap bytes and backing storage bytes. The solo
journey pauses, selects subtitles, seeks outside the buffer and exits. The
room journey opens chat, leaves a draft, exits and checks that the next
visit starts with an empty composer. Both run 100 times per TV build.

On the builds from `ee93d57`, the 200 solo visits released all 400 readers
and all tracked object URLs. The 200 room visits canceled their event
streams and sent no solo playback writes. Between samples 10 and 100:

| Journey | DOM nodes | Listeners (webOS / Tizen) | Used JS heap, approximate |
|---|---:|---:|---:|
| Solo | 339 → 339 | 61 / 60, unchanged | 5.49 → 5.89 MB |
| Watch Together | 621 → 609 | 56 / 55, unchanged | 5.43 → 5.80 MB |

These are diagnostics, not memory limits. In a separate Tizen build run
the largest increases in Chrome snapshots were network inspection records
and compiled code. The measurements include test overhead and omit TV
decoder memory. Recheck on hardware during uninterrupted viewing.

## Growing playlists

Run `node --test scripts/playback-seek.mjs` with Chrome and FFmpeg to
exercise both TV builds. Six ten-second skips and six rewinds must stay
on one reader, including refetches past the 30-second back buffer. A jump
ahead within the playlist also reuses that reader. A missing segment on
rewind must restart at the target and preserve pause.
After a simulated screensaver blur and wake, playback must cross the
original buffer boundary and fetch a farther seek on the same reader.
A separate run returns 404 for the first new segment after wake. Playback
must resume on one replacement reader before the old buffer runs out.

Run `node --test scripts/playback-growing.mjs` after building, with Chrome,
FFmpeg and ffprobe installed. The fixture targets 5 Mbps H.264 at 1080p24
and 128 kbps silent 5.1 AAC. It publishes three six-second MPEG-TS segments,
returns HTTP 503 on the first attempt to fetch the second segment, then
publishes the fourth segment and end marker on the next playlist request.
Both packaged builds must retry, decode audio and video, finish and release
the original reader. Chrome’s audio byte counter confirms decoding only.
Channel routing and sound output need separate tests on a TV.

## Automatic and manual quality changes

Run `node --test scripts/playback-quality.mjs` after building with Chrome
and FFmpeg installed. The fixture encodes the same 48-second sequence at
720p and 1080p with aligned six-second segments. Each build runs twice:

- Auto starts at 720p. The test delays segment bodies in proportion to
  their size, simulating 16 Mbps through the first 1080p segment and
  4 Mbps thereafter. Playback must switch up and back without buffering
  after startup. Both builds changed at about six and eighteen seconds.
- Manual selection switches to the other resolution and back. Both builds
  changed at about six and twelve seconds.

The test checks decoded height, advancing playback time, the final save
and release of the original reader. These are desktop Chrome results.
Check decoder transitions and variable network conditions on TVs separately.
