# Changelog

## Unreleased

### Watching

- Browse seasons and episodes during solo playback. See watched episodes
  and resume times, and return to the same stream with Back.
- Mark a title watched or unwatched from its details without starting playback.
- Jump to the previous available episode from the player, including across seasons.
- Choose a preferred audio language and set when progress starts saving
  and when titles count as watched on servers that offer these settings.
- Select compatible audio tracks through MP4 remux. Restore the previous
  track if switching fails and keep automatic subtitles aligned with audio.
- Play compatible solo titles directly or in an MP4 remux on HTTPS servers
  with playback grants and versioned sync. Keep the same viewing progress
  when delivery switches to HLS.
- Read paginated session lists while preserving support for older servers.
- Confirm the account before signing out everywhere from Sessions.
- Reuse available stream segments when seeking beyond the TV's memory
  buffer. Recover a lost player after sleep and wait for Play.
- Reconnect to your existing Watch Together seat from a TV and recover
  when the server marks that seat Away.
- Preview built-in themes on the TV and restore your profile's palette
  when you sign in. Custom themes use Mariner Dark on TV.
- Switch between automatic and manual quality, with better recovery from
  stalled streams, interrupted seeks and temporary network failures.
- Request HDR on compatible HEVC Main 10 setups and switch back to SDR.
  The player shows the server's delivered range.
- Search subtitle providers, try a track for one playback and keep captions
  above the controls. Change audio on servers that support track selection.
- Choose Ask, Resume or Start over. On servers with versioned playback sync,
  the player reconciles interrupted saves and respects newer sessions.
- Change shared image-based subtitles in Watch Together while keeping text
  subtitles personal. Rejoin live rooms more reliably after interruptions.

### Finding and organizing titles

- Browse ranked related series and movies, follow cast across pages and
  keep focus when Home rows change. Compatible servers send smaller artwork.
- Refresh suggested episodes on return, see embedded tracks in Media info
  and choose from 38 subtitle languages.
- Improved translated layouts, screen-reader labels and high contrast.

### Compatibility

- Added generated streaming checks for both packaged clients and recorded
  [physical LG playback results](docs/device-testing.md). Samsung device
  validation remains pending.

## 0.2.1 — development preview

This development build keeps the 0.2.0 interface, TV application IDs and saved
session format. It focuses on making changes safer to ship.

- Isolated subtitle selection, progress saves and Watch Together timing
  so each can be tested independently of the video element.
- Added browser checks for poster reuse, concurrent downloads and cleanup
  when a viewer signs out.
- Added application coverage, API schema checks and package validation.
  Builds now include additional third-party license notices.
- Added release automation for LG IPKs, Tizen emulator WGTs and unsigned
  Tizen projects, with checksums and a separate daily dependency audit.

See [installation](docs/platforms.md) and [package verification](docs/releases.md#artifact-checks).
Samsung signing requires a local certificate profile. Playback uses HLS;
direct play is pending. Servers without device pairing support accept
password sign-in. Alternate audio requires server support.
