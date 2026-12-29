# Changelog

## 0.2.1 — development preview

This release keeps the 0.2.0 interface, TV application IDs and saved
session format. It focuses on making changes safer to ship.

- Isolated subtitle selection, progress saves and Watch Together timing
  so each can be tested independently of the video element.
- Added browser checks for poster reuse, concurrent downloads and cleanup
  when a viewer signs out.
- Added application coverage, API schema checks and package validation.
  Builds now include additional third-party license notices.
- Added release automation for LG IPKs, Tizen emulator WGTs and unsigned
  Tizen projects, with checksums and a separate daily dependency audit.

See [installation](docs/platforms.md) and [package verification](docs/artifacts.md).
Samsung signing requires a local certificate profile. Playback uses HLS;
direct play is pending. Servers without device pairing support accept
password sign-in. Alternate audio requires server support.
