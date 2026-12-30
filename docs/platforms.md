# TV platform targets

Mariner targets Samsung Tizen and LG webOS TVs from 2018 onward. These are
development targets. The table describes the vendors’ original platform
releases. See [physical TV results](device-testing.md#physical-tv-results) for tested builds.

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

For preview setup, see the viewer guides for
[Samsung Tizen](https://github.com/mariner-hq/mariner-docs/blob/main/docs/guide/samsung-tizen.md)
and [LG webOS](https://github.com/mariner-hq/mariner-docs/blob/main/docs/guide/lg-webos.md).
For local changes, run `pnpm build` from the repository root. It validates
`dist/browser`, `dist/tizen` and `dist/webos` before vendor packaging.

### Samsung Tizen

The preview WGT is [emulator](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-emulator.html)-only.
For hardware, connect the TV in Tizen Studio Device Manager, permit installs
and use a private [Samsung TV certificate profile](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/creating-certificates.html)
covering the TV’s DUID. Back up the author certificate for updates.
Replace `PROFILE`, `TARGET` and `APP.wgt` with local values:

```sh
tizen build-web -- dist/tizen
tizen package -t wgt -s PROFILE -- dist/tizen/.buildResult
tizen install -t TARGET --name APP.wgt -- dist/tizen/.buildResult
tizen run -t TARGET -p MarinerTv1.Mariner
```

### LG webOS TV

With [webOS CLI](https://webostv.developer.lge.com/develop/tools/cli-installation)
and Developer Mode enabled, add the TV as `tv` (port `9922`, user `prisoner`)
and enable Key Server before requesting the key. Extend the developer session
before it expires. Disabling Developer Mode removes development apps.

```sh
ares-config --profile tv
ares-setup-device
ares-novacom --device tv --getkey
pnpm package:webos
version=$(node -p 'require("./package.json").version')
ares-install --device tv "dist/blue.mariner.tv_${version}_all.ipk"
ares-launch --device tv blue.mariner.tv
```

## Recording test results

See [what to record](device-testing.md#recording-test-results).

## Physical TV results

See [hardware evidence](device-testing.md#physical-tv-results).

<a id="lg-65ur73006la--client-0872f88"></a>
[LG 65UR73006LA · `0872f88`](device-testing.md#lg-65ur73006la--client-0872f88)

<a id="lg-65ur73006la--client-eeeaba4"></a>
[LG 65UR73006LA · `eeeaba4`](device-testing.md#lg-65ur73006la--client-eeeaba4)

<a id="lg-65ur73006la--client-e0d6315"></a>
[LG 65UR73006LA · `e0d6315`](device-testing.md#lg-65ur73006la--client-e0d6315)

[s-engine]: https://developer.samsung.com/smarttv/develop/specifications/web-engine-specifications.html
[l-engine]: https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine
