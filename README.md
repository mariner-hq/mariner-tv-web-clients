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

- **Your library.** Browse shelves with the remote, search by title or person and follow cast credits to other films. Press Back to return to the selected title.
- **Playback.** Resume a movie, jump to a chapter or choose subtitles. Video streams through Mariner's HLS service.
- **Watch Together.** Start a room from a title, share playback controls and send messages and reactions.
- **Your profile.** Manage favorites, collections and smart playlists. Choose from six languages, including Arabic with right-to-left navigation.

## Getting started

1. [Set up Mariner](https://github.com/mariner-hq/mariner-docs/blob/main/docs/guide/quick-start.md) or ask the person hosting your library for an account and the server address.
2. Choose your TV below. Until the first [TV release](https://github.com/mariner-hq/mariner-tv-web-clients/releases), [build from source](#build-from-source).
3. Check [server access](docs/platforms.md#connecting-to-a-server), enter the full server address and sign in. Use HTTPS. Turn off **Stay signed in** on a shared TV.

| TV | Development preview | Build locally |
|---|---|---|
| [LG webOS](docs/platforms.md#lg-webos-tv) | Install the IPK in Developer Mode. | `pnpm package:webos` |
| [Samsung Tizen](docs/platforms.md#samsung-tizen) | Use the WGT for the emulator. For a TV, sign the unpacked ZIP with your certificate. | `pnpm package:tizen` |

[v0.2.1](CHANGELOG.md) is a development preview. Neither app is in stores. Version 0.2.0 launched on LG webOS SDK 10.3.2. Samsung hardware testing is pending.

See the [TV viewing guide](docs/viewing.md) for remote controls, profiles and group playback. Device pairing and alternate audio require [server support](docs/contracts.md). Direct play is pending.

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

[Architecture](docs/architecture.md) · [Decisions](.agents/decisions/README.md) · [Testing](docs/testing.md) · [Release guide](docs/releases.md) · [Server API](https://github.com/mariner-hq/mariner/blob/main/openapi/spec.json)

## Contributing

Bug reports, translations and playback compatibility reports are welcome. Include the TV model, operating system, app version and server version. Remove server addresses and credentials from logs and screenshots.

[Contributing](https://github.com/mariner-hq/.github/blob/main/CONTRIBUTING.md) · [Code of conduct](https://github.com/mariner-hq/.github/blob/main/CODE_OF_CONDUCT.md) · [Security](https://github.com/mariner-hq/.github/blob/main/SECURITY.md) · [Changelog](CHANGELOG.md)

Available under your choice of the [MIT](LICENSE-MIT) or [Apache 2.0](LICENSE-APACHE) license. [Credits](docs/artifacts.md#licenses)

---

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/logo.svg">
    <img src=".github/assets/logo-light.svg" width="40" alt="">
  </picture>
</p>
<p align="center"><strong>Built by one Mariner, for the rest of us.</strong></p>
<p align="center"><a href="https://github.com/mariner-hq#behind-the-lighthouse">Behind the Lighthouse</a> · <a href="https://github.com/mariner-hq/.github/blob/main/CONTRIBUTING.md">Contribute</a> · <a href="https://github.com/sponsors/mariner-hq">Support Mariner</a> · <a href="https://github.com/mariner-hq/.github/blob/main/SECURITY.md">Security</a></p>
