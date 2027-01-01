<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/logo.svg">
    <img src=".github/assets/logo-light.svg" width="96" alt="Port Light, the Mariner lighthouse">
  </picture>
</p>
<h1 align="center">Mariner for Samsung and LG TVs</h1>

<p align="center"><strong>Your media. Your server. Your rules, forever.</strong></p>
<p align="center"><a href="https://github.com/mariner-hq">Mariner</a> · <a href="https://github.com/mariner-hq/mariner-docs">Documentation</a> · <a href="https://github.com/mariner-hq/mariner-tv-web-clients/releases">TV releases</a> · <a href="https://github.com/mariner-hq/mariner-docs/blob/main/docs/roadmap.md">Roadmap</a></p>

Watch movies and shows from your own [Mariner server](https://github.com/mariner-hq/mariner) on Samsung Tizen and LG webOS TVs.

Pick up a film where you left off, find the next episode or invite friends on your server to watch with you.

![Mariner Home on a TV, showing a lighthouse at dusk and a film ready to resume in a sample library](.github/assets/home.jpg)

## What's inside

- **Explore your library.** Follow cast credits, discover related series and organize favorites, collections and smart playlists.
- **Pick up where you left off.** Resume across devices, skip intros and go straight to the next episode.
- **Control playback.** Stream with adaptive HLS, preview chapters and adjust subtitle timing, size and color. Try external subtitles without saving them to your library.
- **Watch Together.** Share playback controls, chat and send reactions. Choose personal text subtitles or turn on image-based subtitles for everyone.
- **Make it yours.** Choose an avatar, larger text, high contrast and one of six languages, including Arabic with right-to-left navigation.

## Screenshots

| Movie details | Playback and subtitles | Watch Together |
|---|---|---|
| [![Beacon Passage details](.github/assets/details.jpg)](.github/assets/details.jpg) | [![Paused playback with an English caption](.github/assets/playback.jpg)](.github/assets/playback.jpg) | [![Nouro and guests in the lobby](.github/assets/party.jpg)](.github/assets/party.jpg) |

Captured in Chrome using the packaged client and a [sample movie](docs/testing.md#local-rehearsal-movie).

## Availability and compatibility

**Development preview.** Build from source while the first public release is pending. Neither app is in a TV store.

| Platform | Install | Validation |
|---|---|---|
| LG webOS | [Developer Mode IPK](https://github.com/mariner-hq/mariner-docs/blob/main/docs/guide/lg-webos.md) | [One physical LG TV](docs/device-testing.md#physical-tv-results) played 1080p H.264 and up to 4K HEVC Main 10. |
| Samsung Tizen | [Sign for your TV or use the emulator](https://github.com/mariner-hq/mariner-docs/blob/main/docs/guide/samsung-tizen.md) | The packaged app runs in desktop Chrome. Emulator and hardware validation are pending. |

We target 2018 and newer TVs. Check [TV and server compatibility](https://github.com/mariner-hq/mariner-docs/blob/main/docs/reference/tv-compatibility.md) before installing.
HDR requires a compatible server, display and decoder. Device pairing and alternate audio depend on server support. Development builds support Direct Play and MP4 remux for compatible solo titles on HTTPS servers with playback grants and versioned playback sync. Older servers use HLS. Downloads are unavailable.

## Getting started

1. [Set up Mariner](https://github.com/mariner-hq/mariner-docs/blob/main/docs/guide/quick-start.md) or ask the person hosting your library for an account and the server address.
2. Follow the [installation guide for your TV](#availability-and-compatibility), or [run the app in Chrome](#build-from-source).
3. Enter the HTTPS server address and sign in. Turn off **Stay signed in** on a [shared TV](https://github.com/mariner-hq/mariner-docs/blob/main/docs/reference/tv-privacy.md).

See the [TV viewing guide](https://github.com/mariner-hq/mariner-docs/blob/main/docs/guide/smart-tv.md) for remote controls, profiles, group playback and troubleshooting.

## Build from source

Install Node.js 24 LTS (24.14 or later), pnpm 11.7.0 and Google Chrome. TV packaging requires the corresponding [vendor tools](docs/platforms.md#developer-installs).

```sh
git clone https://github.com/mariner-hq/mariner-tv-web-clients.git
cd mariner-tv-web-clients
pnpm install --frozen-lockfile
pnpm verify
pnpm dev
```

Open [localhost:7798](http://127.0.0.1:7798/) and use the arrow keys, Enter and Escape. Restart `pnpm dev` after editing source files. For a local server, use `MARINER_SERVER=http://127.0.0.1:7797 pnpm dev` to lock the development proxy to that address.

## Under the hood

Both apps share a TypeScript and Preact interface, remote navigation and an HLS player. Platform adapters handle TV keys and application exit.

The build keeps startup JavaScript within 100 KiB and loads the player on demand. CI checks API compatibility, and release rehearsals run browser journeys against the extracted IPK and WGT.

[Contributor guides](docs/README.md) · [Architecture](docs/architecture.md) · [Testing](docs/testing.md) · [Server API](https://github.com/mariner-hq/mariner/blob/main/openapi/spec.json)

## Contributing

Bug reports, translations and playback compatibility reports are welcome. Include the TV model, operating system, app version and server version. Remove server addresses and credentials from logs and screenshots.

[Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md) · [TV privacy](https://github.com/mariner-hq/mariner-docs/blob/main/docs/reference/tv-privacy.md) · [Changelog](CHANGELOG.md)

Available under your choice of the [MIT](LICENSE-MIT) or [Apache 2.0](LICENSE-APACHE) license. [Credits](NOTICE)

---

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/logo.svg">
    <img src=".github/assets/logo-light.svg" width="40" alt="">
  </picture>
</p>
<p align="center"><strong>Built by one Mariner, for the rest of us.</strong></p>
<p align="center"><a href="https://github.com/mariner-hq#behind-the-lighthouse">Behind the Lighthouse</a> · <a href="https://github.com/mariner-hq/.github/blob/main/CONTRIBUTING.md">Contribute</a> · <a href="https://github.com/sponsors/mariner-hq">Support Mariner</a> · <a href="https://github.com/mariner-hq/.github/blob/main/SECURITY.md">Security</a></p>
