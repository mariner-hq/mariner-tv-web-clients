# Testing on TVs

Use the [developer installs](platforms.md#developer-installs) and check
[server access](platforms.md#connecting-to-a-server) from the installed app.
The runs below cover one LG model. Samsung hardware results are pending.

## Recording test results

Report Node, browser, simulator or emulator, and physical TV results separately.
Follow the [TV review checklist](tv-ux.md) on hardware, including cold launch,
remote navigation, server access, playback and suspend/resume. Record the
client commit, package identity, model, firmware, installed OS, engine,
server version or fixture, input device and outcome. Distinguish inspector
input from physical remote input. Include failures and untested behavior.

## Physical TV results

### LG 65UR73006LA · native adapter at `a0526de`

An isolated app used the packaged player with an inspector-supplied test
provider. The harness mapped the test media URL to a local HTTP fixture
and allowed that host in the test package's media policy. The production
client has no provider. This checks decoding, Range and player transitions;
it does not validate HTTPS, server authorization or grant renewal.

- A 90-second 1080p H.264 High MP4 with silent AAC stereo played natively.
  At 17.12 seconds, with 46 seconds buffered, an inspector timeline jump
  to 76 seconds reached playable state in about 236 ms. The fixture
  received a new Range request starting at byte 46,419,430 without a bearer.
- A simulated media error while paused switched to HLS at 76 seconds.
  Playback stayed paused until Play, then advanced at 1920 × 1080.
- A separate remux fixture returned fragmented MP4 anchored at 12 seconds.
  At 0.666 seconds of local playback the timeline showed 12.666 seconds.
- Native seeks were not frame accurate. On resume, `seeked` and `playing`
  reported 12 seconds, then the first advancing sample reported 10.084.
  A subsequent seek to 13.4 seconds also played from an earlier keyframe.

### LG 65UR73006LA · client `ecf2f06`

The isolated app played the local 1080p H.264 fixture from 12 seconds.
The window blurred after 179.5 seconds paused. At 195.4 seconds an
inspector Play produced `playing` in 515 ms. Focus returned 2.95 seconds
after Play. Playback passed the original 30-second buffer boundary
without `waiting`; the reader had fetched 60 seconds by then.

An inspector timeline jump to 1:36, outside that buffer, resumed on the
same reader in 2.14 seconds. The lighthouse appeared during the seek.
Its center at startup was (960, 540) on the 1920 × 1080 viewport.
The fixture then returned 404 for segment 22. The app released the
reader, requested one replacement at 108.125 seconds and resumed without
input, an error message or Retry. About 2.3 seconds elapsed between the
lighthouse appearing and `playing`. Back released the replacement.

This tests a deliberately missing segment after a real screensaver blur.
It does not establish why a production stream failed, measure physical
remote latency or verify frame accuracy with the six-second fixture.

### LG 65UR73006LA · client `9f5eb60`

The isolated webOS app used the local 1080p H.264 fixture described below
on firmware 33.31.90, SDK 10.3.2 and Chromium 120. During a 205-second
pause, seven authenticated master playlist requests reached the fixture
at 30-second intervals. The window lost focus at 181.5 seconds while the
document remained visible. Buffered media stayed available.

An inspector-dispatched Play produced `playing` after 193 ms on the same
reader. The window regained focus 1.32 seconds after Play. No `waiting`
event, buffering message, error or retry appeared. Back released the
reader. This measures media events, not when the panel dismissed the
screensaver. The fixture did not enforce server expiry or discard the
decoder. Real server playback and a separate arrow wake remain unverified
for this build.

Inspector directional keys also reached all nine built-in palettes. Each
changed the illustration's accent, and the focused row stayed visible.

### LG 65UR73006LA · client `0e6b253`

Same isolated setup and H.264 fixture as `f3af63b` below. The final build
showed target timestamps for four buffered skips (forward twice, back
twice). Only initial startup showed Buffering. One reader served all four
skips. Inspector button activation to `playing` took 679, 789, 455 and
649 ms. These samples do not establish a decoder speed improvement.

An intermediate build with the same wake logic was paused at 14.75 seconds.
After the LG's idle blur, the inspector deliberately detached the video
source to simulate decoder loss. A physical remote arrow restored focus.
The app automatically requested 14.75 seconds and stayed paused, reaching
`canplay` after 12.4 seconds. Inspector Play then resumed 1080p playback.
The fixture serves whole six-second segments, so only the request position
was verified. The LG did not spontaneously lose the decoder in this test.

### LG 65UR73006LA · client `f3af63b`

An isolated `blue.mariner.tv.smoke` install on firmware 33.31.90,
SDK 10.3.2 used inspector input and a local HTTP fixture. The installed
`blue.mariner.tv` was still 0.2.0. No production account was used.

- Moving focus through nine built-in themes produced nine distinct
  computed panel colors. Saving Forest changed Home, and canceling a
  later preview restored Forest.
- A simulated existing PC seat returned HTTP 409 on Join. The TV attached
  to the existing seat, opened a second event stream after an injected
  Away update, and could mark itself Ready and start 1080p playback with
  another ready account. Back closed the stream without sending Leave.
  The PC and the second account were simulated.
- A generated 1080p24 H.264 stream used six-second MPEG-TS segments,
  two-second keyframe spacing and silent AAC stereo. Two forward skips
  followed by two rewinds inside the buffer took 1027, 978, 662 and
  705 ms from button activation to `playing`. All used the same reader.
  Direct `currentTime` assignments also triggered `waiting`, even with
  the target already buffered. This measures decoder and app behavior,
  excluding physical remote latency.
- After 181.8 seconds paused, the window lost focus without a visibility
  change. Playback resumed from the healthy buffer and the window regained
  focus about 690 ms after `playing`. This run exposed a missing recovery
  path for a lost decoder when only focus changes.

### LG 65UR73006LA · client `0872f88`

On firmware 33.31.90, SDK 10.3.2 and Chromium 120, an isolated webOS
install played generated HEVC Main 10 test patterns over authenticated
local HTTP HLS. The TV reported high dynamic range and HEVC Main 10 MSE
support. The fixture supplied four six-second MPEG-TS segments per run,
24 fps, BT.2020 primaries, PQ transfer and silent AAC 5.1.

| Resolution | Target video bitrate | Reported frames | Dropped | `waiting` events |
|---|---:|---:|---:|---:|
| 1920×1080 | 5 Mbps | 577 | 0 | 0 |
| 3840×2160 | 15 Mbps | 577 | 0 | 0 |

Both runs reached Finished. Inspector-dispatched Back released each reader
(HTTP 204), removed the video and restored focus to Resume. Switching from
HEVC to SDR and back while paused kept the 81.08-second position. The
fixture restarted its test pattern at each requested anchor, so this checks
the requested position and player state, not frame-accurate seeking.
The initial SDR warmup had one 1.56-second wait following a directional
input; it recovered without Retry.

Frame counts come from `getVideoPlaybackQuality()`. The inspector did not
confirm HDR panel mode, physical channel output or long-session stability.
The server's HDR10 label describes the supplied stream.

### LG 65UR73006LA · client `eeeaba4`

On firmware 33.31.90, SDK 10.3.2 and Chromium 120, a separate test install
played a two-minute 1920×1080, 24 fps H.264 frame counter with silent AAC
stereo from a local HTTP fixture (fragmented MP4 HLS, four-second segments).
The inspector reported 2,881 frames, zero dropped frames and no `waiting`
events. The finish screen appeared. The fixture received 12 progress saves,
ending at 165 seconds from a 45-second start. Inspector-dispatched Back
released the reader and returned to Home. This low-motion test does not
establish high-bitrate performance, audible output or long-session stability.

### LG 65UR73006LA · client `e0d6315`

The webOS package ran under a separate test ID and title on firmware
33.31.90, SDK 10.3.2, Chromium 120. Inputs came from the web inspector.

- Live sign-in loaded seven Home rows. All 48 directional events moved
  focus. Time to the second animation frame was 30 ms median, 67 ms p95
  and 104 ms maximum. The server version was unrecorded.
- A local HTTP fixture served a five-second 160×90 HLS clip. The player
  recovered from two HTTP 502 responses on the same reader. After a
  failed seek, Retry requested 60 seconds again and the next subtitle
  retained its yellow style and 250 ms delay.
- With a stalled segment, Buffering appeared and Retry became available
  after 8.06 seconds. Both requests used the same 70.6-second target.
  Changing audio while paused sent track index 7 and waited for Play.
  Back released the reader and returned focus to Resume.

This run did not measure physical remote latency or panel presentation.
The fixture reused the same clip for each request. Actual track output,
long-form playback, HDR and suspend/resume still need hardware checks.
