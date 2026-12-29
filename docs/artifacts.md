# Checking the 0.2.1 development previews

From the repository root, build once and check the directories before
signing or packaging:

```sh
pnpm build
```

The check pins the preview version, application identities, TV permissions,
entry points and platform flags. It checks the complete file inventory,
compares copied assets and notices with their sources, and compares shared
bundles across the browser, Samsung and LG builds. A stray file, including
a signing file or source map, fails the check. Package from clean directories.

## Extracted LG application

Keep the original `dist` directories. With webOS CLI 3.2.6 on `PATH` and
GNU `ar` and `tar`, check a locally produced IPK in the same shell:

```sh
ares-package dist/webos -o dist
extracted=$(mktemp -d)
ar p dist/blue.mariner.tv_0.2.1_all.ipk data.tar.gz | tar -xz -C "$extracted"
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
Media Library. Review the light bundle's source map and upstream notices
when upgrading hls.js.
