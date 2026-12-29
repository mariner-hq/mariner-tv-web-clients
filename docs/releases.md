# TV preview releases

The [verification workflow](../.github/workflows/ci.yml) runs checks on
branches and pull requests. A manual run also packages the current version
and retains `tv-preview` for seven days. Manual runs cannot publish, even
when run against a tag.

## Before the first public release

1. Protect `main` and require verification before merging. Create an active
   tag ruleset for `v*` restricting creation to release maintainers and
   blocking deletion and updates. Only protected tag pushes can publish.
2. Create the `github-release` environment, restrict deployments to `v*`
   tags, and configure required reviewers if approval is desired. Check
   organization policy allows GitHub Actions to create releases and
   attestations. No store credentials or personal tokens are needed.
3. Use **Actions → TV verification → Run workflow** on `main`. Inspect
   the downloadable files and review the [device checklist](tv-ux.md).
   The workflow expects a public origin for its tag ancestry check.

## Cut a preview

Update `package.json`, both platform manifests and the first `## X.Y.Z — …`
section in `CHANGELOG.md` together. Merge the reviewed commits into `main`.
Push a protected `vX.Y.Z` tag pointing to that commit. The workflow rejects
a mismatched tag or a commit outside `main`. Unprotected tags only produce
test artifacts. Never move a published tag.

The read-only job verifies the source, builds the LG IPK and unsigned
Samsung project, extracts both and reruns the browser suite against each.
The publication job downloads the same files without checking out code.
It verifies checksums, generates GitHub provenance attestations, checks
the remote tag still points to the triggering commit, and creates a GitHub
prerelease. If publication fails, inspect the run and existing releases
or drafts before retrying. Existing releases are never overwritten.

From the download directory, run `sha256sum -c SHA256SUMS --ignore-missing`.
Verify provenance with `gh attestation verify FILE --repo OWNER/REPOSITORY`.

## Local rehearsal

Use a clean checkout, Node 24, Chrome, webOS CLI 3.2.6 with the TV profile,
GNU `ar`, `tar`, `sha256sum`, `zip` and `unzip`. Run `pnpm verify`, then
`bash scripts/release.sh` to prepare `dist/release/` without uploading.

The Samsung ZIP is an unsigned web project for [local signing](platforms.md).
Keep signing certificates private. This pipeline does not submit to either
store. Vendor review, regional agreements and actual TV tests are separate.
