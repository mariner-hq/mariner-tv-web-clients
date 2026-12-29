<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/logo.svg">
    <img src=".github/assets/logo-light.svg" width="96" alt="Port Light, the Mariner lighthouse">
  </picture>
</p>
<h1 align="center">Mariner for Samsung and LG TVs</h1>

<p align="center"><strong>Your media. Your server. Your rules, forever.</strong></p>
<p align="center"><a href="https://github.com/mariner-hq">Mariner</a> · <a href="https://github.com/mariner-hq/mariner-docs">Documentation</a> · <a href="https://github.com/mariner-hq/mariner/releases">Releases</a> · <a href="https://github.com/mariner-hq/mariner-docs/blob/main/docs/roadmap.md">Roadmap</a></p>

Mariner applications for Samsung Tizen and LG webOS televisions.
[v0.2.1](CHANGELOG.md) is a development preview for sideloading.

## Availability

| Platform | Status |
|---|---|
| Samsung Tizen | In development |
| LG webOS | In development |

## Project status

The development build connects to a Mariner server. Browse libraries and
collections, search by title, open movies and episodes, and add or remove
favorites. Back returns to the selected card even when its row has changed.

Home features a title from Continue Watching or Up Next, then falls back
to a daily selection of featured movies and shows. The highlighted title
stays in its original row. Move along the top Continue Watching or Up Next
row to preview a title. Press Up to reach its playback controls. Back from
a Home row returns to the navigation bar.

Open a library directly from Home to search
within it. Page Up and Page Down move between result pages on keyboards.

Use the shortcuts in Search to find recently added, highly rated or
unwatched titles. Search by title or person, browse genres, and follow cast and crew credits
to other titles. Filter People by role or sort by name, credit count or
latest credit. Movies show related titles ranked by the server, with a
genre fallback on older servers. **Media info** shows the source format,
resolution, audio tracks and subtitles when available.
Filter libraries by year, watch status or favorites. Switching tabs
keeps your place during the session. Select the current tab to return to
its first screen.

Use **Collections** to group movies, shows and episodes or create a smart
playlist. Set rules for watch status, year, genre, title or days since a
title was added. Match all or any rules. Playlists with rules the TV
cannot edit remain available to browse. If a rule is incomplete, saving
returns focus to that rule.

Play or resume video through Mariner's HLS service. Press Up from the
player controls to scrub, Left or Right to preview a position, and Select
to jump. The timeline shows buffered video, chapter names and preview images
when available. If playback stalls for eight seconds, **Try again** lets you
restart the stream.
Press Down from the playback buttons to change speed or choose
from the stream's available quality levels. Auto lets the player adjust
quality as bandwidth changes. Back closes an open menu or stops playback.
Choose a text subtitle track and adjust size, color and timing for the
current video. Selecting a supported bitmap track restarts
the stream at the current position with subtitles burned into the video.
Chapters, Skip intro, Skip credits and Next episode appear when available.
Series and season pages offer the matching episode
from Continue Watching or Up Next, falling back to the first available
episode for a new series. When enabled in viewer preferences,
autoplay offers a countdown at the end of an episode. Press Back to cancel.
Open your profile to change your avatar, display name, theme or password, manage linked devices,
review your playback activity, see viewing statistics or
change playback, subtitle and Home preferences. Choose English, Spanish,
French, German, Portuguese or Arabic. Save each changed setting individually.
Back discards the unsaved change on the focused setting.
Reset restores the server default for that setting across devices.
Open **TV guide** in your profile for remote shortcuts. **Easy reading**
enlarges titles, descriptions and profile text on this TV. The setting
applies to everyone using the TV and stays local.

Choose **Watch Together** in the top navigation. Select **Create party**
to pick from Home, browse movies and series, or search for a title.
You can also create a party from a movie or episode’s details.

Ask friends on the same server to open **Watch Together** and select
**Join** on your room. The directory checks for new rooms every 15 seconds
while visible. The lobby shows who’s connected. Each viewer selects **Ready**.
Once at least two viewers are present and everyone is ready, select **Start**.
Play, pause and seeking affect the group. Text subtitles are local to your TV.
Open **Chat** during playback to send a message or reaction. Back closes
chat and keeps an unsent draft. When controls are hidden, press an arrow
to reveal them or Select to pause. Press Back from the controls to leave.

Playback requires Media Source Extensions and a
server capable of starting HLS sessions. In solo playback, **Audio**
appears for titles with multiple tracks on servers that advertise HLS
audio selection. Changing tracks restarts the stream at your current position.
On servers with playback sync, **Clear viewing progress** removes a movie
or episode's resume point and watched status while keeping lifetime statistics.
Direct play is pending. On servers with playback sync, an older player stops
saving progress when a newer session takes over.

Neither app is available in stores.
Version 0.2.0 installed and launched on LG webOS SDK 10.3.2.
Version 0.2.1 is tested in desktop Chrome. Samsung hardware testing is pending.
Device pairing and alternate audio require server extensions that are absent
from the [public baseline](docs/contracts.md). Use password sign-in on that version.

## Development

Use Node.js 24 LTS (24.14 or later), Google Chrome and the pnpm version pinned in `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm verify
pnpm dev
```

Open `http://127.0.0.1:7798/`. Use the arrow keys, Enter and Escape to
simulate a remote. Restart `pnpm dev` after editing source files.
For a local server, start with `MARINER_SERVER=http://127.0.0.1:7797 pnpm dev`.
This fixes the development proxy to one origin and locks the address field.
Use HTTPS outside a trusted network. See [server access](docs/platforms.md#connecting-to-a-server)
before trying a packaged build.

The interface follows the TV language unless you choose a profile language.
On servers with device pairing, enter the server address and choose
**Connect a device**. Scan the QR code or open the displayed address on
your phone. Sign in, enter the TV code and approve the connection within
five minutes. The QR code contains only the address. Password sign-in
remains available. Use **Sessions** in your profile to sign out another session.
Open your account menu to switch between dark and high contrast or sign out.
**Stay signed in** is on by default in the TV packages. Turn it off on a
shared TV. The app saves an origin-bound session token in local storage and
never stores passwords. Back at the root asks before exiting. Exiting keeps
a remembered session; signing out removes it.

`pnpm build` creates and [validates](docs/artifacts.md) browser, webOS
and Tizen directories under `dist/`.
With the corresponding SDK installed, use `pnpm package:webos` or
`pnpm package:tizen` (active signing profile required).
See [release automation](docs/releases.md) for preview downloads and dry runs.

[Platform targets and installation](docs/platforms.md) · [Testing](docs/testing.md) · [Decisions](.agents/decisions/README.md) · [TV review checklist](docs/tv-ux.md)

## Contributing

Read the [contribution guide](https://github.com/mariner-hq/.github/blob/main/CONTRIBUTING.md) before opening a pull request. Report security issues through the [private reporting process](https://github.com/mariner-hq/.github/blob/main/SECURITY.md).

Available under your choice of the [MIT](LICENSE-MIT) or [Apache 2.0](LICENSE-APACHE) license.
Bundled dependencies and fonts retain their [own licenses](docs/artifacts.md#licenses).

---

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/logo.svg">
    <img src=".github/assets/logo-light.svg" width="40" alt="">
  </picture>
</p>
<p align="center"><strong>Built by one Mariner, for the rest of us.</strong></p>
<p align="center"><a href="https://github.com/mariner-hq#behind-the-lighthouse">Behind the Lighthouse</a> · <a href="https://github.com/mariner-hq/.github/blob/main/CONTRIBUTING.md">Contribute</a> · <a href="https://github.com/sponsors/mariner-hq">Support Mariner</a> · <a href="https://github.com/mariner-hq/.github/blob/main/SECURITY.md">Security</a></p>
