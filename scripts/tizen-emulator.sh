#!/usr/bin/env bash
# Only the SDK's public emulator profile belongs in community builds.
set -euo pipefail
work=$1
widget=$2
sdk="$work/sdk"
mkdir "$sdk"

component() {
  local archive="${1}_ubuntu-64.zip"
  curl -fsSL --retry 3 --max-time 240 \
    "https://download.tizen.org/sdk/tizenstudio/official/binary/$archive" -o "$sdk/$archive"
  echo "$2  $sdk/$archive" | sha256sum -c -
  unzip -qn "$sdk/$archive" 'data/*' -d "$sdk"
}

component new-common-cli_2.5.107 cbb1c80060a5bbec735f35376789195f8e4b04b3745f9ed6251c343415d34ddc
component new-web-cli_2.5.107 f963bb5db95daa9045d501a91fbea550905f0b5eeb6c6e56d3e24f34988e759e
component sdk-utils_0.2.26 e9f79301a4f1783523dffd4dbb6835343c39bf47a3d8e108b394ccf42ba55358
component certificate-generator_0.1.6 f7daac0c05abe9551b184ad9089f4de6eb92abd246a2d40dafa3e836d7f1fa44

cat > "$sdk/data/sdk.info" <<EOF
TIZEN_SDK_INSTALLED_PATH=$sdk/data
TIZEN_SDK_DATA_PATH=$sdk/state
EOF

# The CLI adds signatures and scratch files to its input directory.
cp -r dist/tizen "$sdk/project"
mkdir "$sdk/out"
"$sdk/data/tools/ide/bin/tizen" package -t wgt -o "$sdk/out" -- "$sdk/project"
mv "$sdk/out/Mariner.wgt" "$widget"
unzip -q "$widget" -d "$work/widget"
for signature in author-signature.xml signature1.xml; do
  test -s "$work/widget/$signature"
done
diff -qr -x author-signature.xml -x signature1.xml dist/tizen "$work/widget"
