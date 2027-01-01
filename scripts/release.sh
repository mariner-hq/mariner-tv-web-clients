#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p 'require("./package.json").version')
tag=${1:-v$version}
work=$(realpath "$(mktemp -d)")
trap 'rm -rf "$work"' EXIT
out="$work/release"
mkdir "$out"
node scripts/release.mjs "$tag" > "$out/notes.md"
git diff --exit-code HEAD -- .
unset MARINER_WEBOS_APP MARINER_TIZEN_APP TV_COVERAGE
command -v ffmpeg
command -v ffprobe
node scripts/artifacts.mjs

name="mariner-tv-web-clients-$version"
git archive --prefix="$name/" --format=tar.gz -o "$out/$name.tar.gz" HEAD
ipk="blue.mariner.tv_${version}_all.ipk"
ares-package dist/webos -o "$out"
ar p "$out/$ipk" data.tar.gz | tar -xz -C "$work"
lg="$work/usr/palm/applications/blue.mariner.tv"
node scripts/artifacts.mjs "$lg" "$(command -v ares-package)"

project="mariner-tizen-$version-unsigned.zip"
(cd dist/tizen && zip -q -r "$out/$project" .)
unzip -q "$out/$project" -d "$work/tizen"
diff -qr dist/tizen "$work/tizen"
widget="mariner-tizen-$version-emulator.wgt"
bash scripts/tizen-emulator.sh "$work" "$out/$widget"

# Run against the files that will be distributed, including vendor rewrites.
for platform in webos tizen; do
  if [[ $platform == webos ]]; then
    export MARINER_WEBOS_APP="$lg"
  else
    unset MARINER_WEBOS_APP
    export MARINER_TIZEN_APP="$work/widget"
  fi
  node --test --test-concurrency=3 'scripts/browser/*.test.mjs'
done
MARINER_WEBOS_APP="$lg" MARINER_TIZEN_APP="$work/widget" \
  node --test --test-concurrency=1 scripts/playback-growing.mjs scripts/playback-quality.mjs \
    scripts/playback-hevc.mjs scripts/playback-seek.mjs
(
  cd "$out"
  sha256sum "$ipk" "$widget" "$project" "$name.tar.gz" > SHA256SUMS
  sha256sum -c SHA256SUMS
)
rm -rf dist/release
mv "$out" dist/release
