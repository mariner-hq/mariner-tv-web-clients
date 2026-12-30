# TV platform targets

Mariner targets Samsung Tizen and LG webOS TVs from 2018 onward. These are
development targets. The table describes the vendors’ original platform
releases. See [physical TV results](#physical-tv-results) for tested builds.

| Year | [Samsung Tizen][s-engine] | Chromium | [LG webOS TV][l-engine] | Chromium |
|---|---|---:|---|---:|
| 2018 | 4.0 | 56 | 4.x | 53 |
| 2019 | 5.0 | 63 | 4.x | 53 |
| 2020 | 5.5 | 69 | 5.x | 68 |
| 2021 | 6.0 | 76 | 6.x | 79 |
| 2022 | 6.5 | 85 | 22 | 87 |
| 2023 | 7.0 | 94 | 23 | 94 |
| 2024 | 8.0 | 108 | 24 | 108 |
| 2025 | 9.0 | 120 | 25 | 120 |
| 2026 | 10.0 | 130 | 26 | 132 |

Eligible 2023 and 2024 LG TVs can receive four OS upgrades over five years
through [webOS Re:New](https://www.lg.com/nz/webos-smart-tv/webos/).
Timing varies by model and region. Check **Settings → General → TV Information**
or `getSystemInfo().sdkVersion` and record the app’s user agent alongside the
installed OS. For example, [webOS 25 uses Chromium 120][l-engine] even when
the TV originally shipped with webOS 24.

The build includes WebKit fallbacks for direction-aware margins and padding.
Browser tests remove the unprefixed declarations and check English and Arabic
sign-in layouts. A separate test removes newer JavaScript and browser APIs
before restoring a session, playing a title and enabling subtitles. These
checks run in current Chrome; older TV engines still require device tests.

## Remote input

Both platforms use key codes 37–40 for Left, Up, Right and Down, and 13 for
Select. Keep every action reachable with those keys and Back.

- [Samsung](https://developer.samsung.com/smarttv/develop/guides/user-interaction/remote-control.html):
  directions, Enter and Back (10009) arrive without registration. For extra
  keys such as Play, declare `http://tizen.org/privilege/tv.inputdevice`
  and register supported keys through `tizen.tvinputdevice`.
- [LG Magic Remote](https://webostv.developer.lge.com/develop/guides/magic-remote):
  test both pointer and directional navigation. [Back](https://webostv.developer.lge.com/develop/guides/back-button)
  uses browser history by default. To handle key code 461 directly, set
  `disableBackHistoryAPI` to `true` in `appinfo.json` and call
  `webOS.platformBack()` when there is no further in-app history.

## Connecting to a server

On the sign-in screen, **Device information** lists the MP4 formats
advertised by Media Source Extensions (MSE). These probes cover H.264,
HEVC, VP9, AV1, AAC, AC-3 and E-AC-3 at representative profiles. They do
not demonstrate sustained decoding, supported channel counts, HDR output
or the ability to play a particular file directly. Confirm those on hardware.

Test from the installed package against an address reachable from the TV.
Check the request’s actual `Origin`, any `OPTIONS` preflight and the server’s
response. A local `file:` document can have an [opaque origin](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Origin)
that serializes to `null`. Never treat `null` as proof of the app’s identity.

The [default server router](https://github.com/mariner-hq/mariner/blob/main/crates/api/src/lib.rs)
does not grant cross-origin access. **A packaged client subject to CORS
cannot sign in to that default configuration directly.** Use a deployment
that permits the TV’s actual origin and test preflights for `Authorization`,
`Content-Type` and the GET, POST, PUT and DELETE methods. Do not enable
credentialed wildcard access or authorize an opaque origin based on its
value alone. The TV uses bearer authentication without browser cookies.
Use a final server origin such as `https://media.example.com`, without
a path or redirect. The app rejects redirects, including artwork redirects.
The server's local artwork cache can serve image bytes directly.

For browser development, `MARINER_SERVER=http://127.0.0.1:7797 pnpm dev`
serves both the UI and API on the same loopback origin. The proxy accepts
one configured upstream, strips cookies and requires requests to identify
that upstream. This development server is **only for local browser testing**.
The packaged apps do not include it.

- [Samsung network access](https://developer.samsung.com/smarttv/develop/faq/networking-and-connectivity.html):
  declare `http://tizen.org/privilege/internet` and allow the server origin
  with `access` in `config.xml`. Check that the policy covers the actual
  server and media URLs.
- [LG packaged apps][l-engine] run from `file:` and cannot use cookies.
  [LG enforces CORS](https://webostv.developer.lge.com/faq/how-to-solve-the-problem-if-cors-occurs);
  the server must permit the request. For HTTPS, check the TV’s
  [TLS and root certificate support](https://webostv.developer.lge.com/develop/specifications/tls).

## Developer installs

These are vendor CLI examples for prepared app directories. Replace the
uppercase placeholders with local paths, profile names, targets and IDs.

### Samsung Tizen

The release WGT uses the Tizen SDK's emulator-only certificate. For a
physical TV, extract the unsigned project ZIP into `PROJECT` or use
`dist/tizen` after `pnpm build`. Never share a private signing profile.

Without a local TV, try Samsung’s [TV emulator](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-emulator.html)
or check [Remote Test Lab TV availability](https://developer.samsung.com/remotetestlab/devices/117/tv).
Use a disposable account for remote testing. Confirm decoding, network access
and remote behavior on real hardware before claiming model support.

1. Install Tizen Studio, the TV Extension and Samsung Certificate Extension.
   On the [TV](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-device.html),
   open Apps settings, enter `12345`, enable Developer Mode, enter the
   development computer’s IP and restart. Connect through Device Manager
   on the same network.
2. With a Samsung developer account, create a [Samsung TV certificate profile](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/creating-certificates.html)
   with an author certificate and a distributor certificate covering the TV’s
   DUID. Back up the author certificate for updates. In Device Manager,
   choose **Permit to install applications** for the connected TV.
3. Use the [Tizen CLI](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/command-line-interface.html)
   to build the project containing `config.xml`, sign the widget, install it
   and launch by application ID:

   - `tizen build-web -- PROJECT`
   - `tizen package -t wgt -s PROFILE -- PROJECT/.buildResult`
   - `tizen install -t TARGET --name APP.wgt -- WGT_DIRECTORY`
   - `tizen run -t TARGET -p APPLICATION_ID`

### LG webOS TV

1. [Install webOS CLI](https://webostv.developer.lge.com/develop/tools/cli-installation)
   with `npm install -g @webos-tools/cli` and select `ares-config --profile tv`.
   On the same network, sign in to the TV’s [Developer Mode app](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app)
   with an LG Developer account, enable Dev Mode and reboot.
2. Run `ares-setup-device` and add the TV as `tv` using its IP, port `9922`
   and SSH user `prisoner`. Enable **Key Server** on the TV, run
   `ares-novacom --device tv --getkey` and enter the displayed passphrase.
   This key authenticates the connection. LG’s developer install procedure
   requires no separate package-signing step.
3. Use the [webOS CLI](https://webostv.developer.lge.com/develop/tools/cli-dev-guide)
   to package the directory containing `appinfo.json`, install the IPK and
   launch by the manifest’s `id`:

    - `pnpm package:webos`
    - `ares-install --device tv dist/blue.mariner.tv_0.2.1_all.ipk`
    - `ares-launch --device tv blue.mariner.tv`

Extend the LG Developer Mode session before it expires. Disabling Developer
Mode removes development apps.

## Recording test results

Report Node, browser, simulator or emulator, and physical TV results separately.
Follow the [TV review checklist](tv-ux.md) on hardware, including cold launch,
remote navigation, server access, playback and suspend/resume. Record the
model, installed OS, engine, server version, input device and outcome.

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

[s-engine]: https://developer.samsung.com/smarttv/develop/specifications/web-engine-specifications.html
[l-engine]: https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine
