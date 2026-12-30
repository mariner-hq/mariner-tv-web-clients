# TV preview releases

[CI](../.github/workflows/ci.yml) verifies pull requests and pushes to
`main`. [Publish TV preview](../.github/workflows/publish.yml) reuses CI
for `v*` tags and manual rehearsals. A manual run retains `tv-preview`
for seven days and cannot publish, even when run against a tag.
[Security baseline](../.github/workflows/security-baseline.yml) runs daily
at 04:37 UTC and on demand. It checks dependency advisories, lockfile
integrity declarations, direct versions and GitHub Action pins.

## Before the first public release

1. Protect `main` and require verification before merging. Create an active
   tag ruleset for `v*` restricting creation to release maintainers and
   blocking deletion and updates. Only protected tag pushes can publish.
2. Create the `github-release` environment, restrict deployments to `v*`
   tags, and configure required reviewers if approval is desired. Check
   organization policy allows GitHub Actions to create releases and
   attestations. No store credentials or personal tokens are needed.
3. Use **Actions → Publish TV preview → Run workflow** on `main`. Inspect
   the downloadable files and review the [device checklist](tv-ux.md).

## Cut a preview

Update `package.json`, both platform manifests and the first `## X.Y.Z — …`
section in `CHANGELOG.md` together. Merge the reviewed commits into `main`.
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

Use a clean Linux x86-64 checkout, Node 24, Chrome, webOS CLI 3.2.6 with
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
