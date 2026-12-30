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
