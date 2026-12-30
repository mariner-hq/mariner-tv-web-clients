# TV preview releases

[CI](../.github/workflows/ci.yml) verifies pull requests and pushes to
`main`. [Publish TV preview](../.github/workflows/publish.yml) reuses CI
for `v*` tags and manual rehearsals. A manual run retains `tv-preview`
for seven days and cannot publish, even when run against a tag.
[Security baseline](../.github/workflows/security-baseline.yml) runs daily
at 04:37 UTC and on demand. It checks dependency advisories, lockfile
integrity declarations, direct versions and GitHub Action pins.

<a id="before-the-first-public-release"></a>

## Release preflight

1. Confirm `main` requires verification before merging. Check the active
   tag ruleset for `v*` restricting creation to release maintainers and
   blocking deletion and updates. Only protected tag pushes can publish.
2. Confirm the `github-release` environment restricts deployments to `v*`
   tags and has the intended reviewers. Check
   organization policy allows GitHub Actions to create releases and
   attestations. No store credentials or personal tokens are needed.
3. Use **Actions → Publish TV preview → Run workflow** on `main`. Inspect
   the downloadable files and verify [checksums](#cut-a-preview).
4. Check upgrades from an existing install and compatibility with the oldest
   supported server. Follow the [TV checklist](tv-ux.md) and record
   [hardware results](device-testing.md) separately for each platform.

## Cut a preview

Move the changes being shipped from `## Unreleased` into the first
`## X.Y.Z — …` section in `CHANGELOG.md`. Update `package.json` and both
platform manifests together. The release script skips the optional
Unreleased section. Check the generated notes before tagging.
Merge the reviewed commits into `main`.
Push a protected `vX.Y.Z` tag pointing to that commit. The workflow rejects
a mismatched tag or a commit outside `main`. Unprotected tags only produce
test artifacts. Never move a published tag.

After CI, the read-only packaging job builds the LG IPK, Tizen emulator WGT
and unsigned Samsung project ZIP. It compares all three extracted payloads
with the builds and reruns the browser suite against the IPK and WGT.
Both extracted packages must also pass the [generated media checks](performance.md#growing-playlists)
for growing HLS, segment recovery, automatic and manual resolution changes,
and HEVC Main 10 detection in Chrome. The HEVC check stops at buffer
creation; hardware decoding requires separate device evidence.
The publication job downloads the same files without checking out code.
It verifies checksums, generates GitHub provenance attestations, checks
the remote tag still points to the triggering commit, and creates a GitHub
prerelease. If publication fails, inspect the run and existing releases
or drafts before retrying. Existing releases are never overwritten.

From the download directory, run `sha256sum -c SHA256SUMS --ignore-missing`.
Verify provenance with `gh attestation verify FILE --repo OWNER/REPOSITORY`.

## Local rehearsal

Use a clean Linux x86-64 checkout, Node 24.14+, Chrome, webOS CLI 3.2.6 with
the TV profile, Java, FFmpeg with libx264 and libx265, `ffprobe`, `curl`, GNU `ar`, `tar`, `sha256sum`, `zip` and
`unzip`. Run `pnpm verify`, then
`bash scripts/release.sh` to prepare `dist/release/` without uploading.

The packaging script downloads checksum-pinned Tizen SDK components
into a temporary directory. It uses the SDK's default emulator profile
in isolation from the developer's signing profiles. A WGT made this way
is for emulator testing only. The Samsung ZIP is an unsigned web project
for [local signing](platforms.md#samsung-tizen).
Keep signing certificates private. This pipeline does not submit to either
store. Vendor review, regional agreements and actual TV tests are separate.

## Artifact checks

From the repository root, build once and check the directories before
signing or packaging:

```sh
pnpm build
```

The check checks the package version, application identities, TV permissions,
entry points and platform flags. It checks the complete file inventory,
compares copied assets and notices with their sources, and compares shared
bundles across the browser, Samsung and LG builds. A stray file, including
a signing file or source map, fails the check. Package from clean directories.

### Extracted LG application

Keep the original `dist` directories. With webOS CLI 3.2.6 on `PATH` and
GNU `ar` and `tar`, check a locally produced IPK in the same shell:

```sh
ares-package dist/webos -o dist
extracted=$(mktemp -d)
version=$(node -p 'require("./package.json").version')
ar p "dist/blue.mariner.tv_${version}_all.ipk" data.tar.gz | tar -xz -C "$extracted"
node scripts/artifacts.mjs "$extracted/usr/palm/applications/blue.mariner.tv" "$(command -v ares-package)"
```

Pass the application directory containing `appinfo.json` and the executable
from the **same trusted CLI installation** that built the IPK. The validator
loads Terser relative to that executable. A changed script must match Terser's
output exactly. All other files must match the webOS build byte for byte.
If the CLI changes its minification options, review its output before updating
the validator.

These checks cover the unpacked application. Test installation, signing,
remote input and playback separately using the [platform guide](platforms.md).

## Licenses

Each build includes Mariner's MIT and Apache 2.0 terms and the avatar
license in `avatars/LICENSE-MIT`. Preact, Valibot and QR Code Generator
are distributed under MIT; hls.js uses Apache 2.0. Their notices are in
`preact-license.txt`, `valibot-license.txt`, `qr-license.txt` and
`hls-license.txt`. Inter's SIL Open Font License is in `fonts/Inter-OFL.txt`.
`hls-notices.txt` includes EventEmitter3, url-toolkit and the SVTA Common
Media Library. Review the full bundle's source map and upstream notices
when upgrading hls.js.
