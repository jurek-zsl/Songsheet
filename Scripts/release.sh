#!/bin/bash
# Makes the download: Songsheet for Apple Silicon and Intel, signed with a Developer ID certificate, checked by Apple (notarized),
# and packed as build/Songsheet-<version>.dmg with its SHA-256.
#
#   SIGNING_IDENTITY="Developer ID Application: Your Name (TEAMID)" NOTARY_PROFILE=notary Scripts/release.sh
#
# NOTARY_PROFILE is a keychain profile made once with "xcrun notarytool store-credentials".
set -euo pipefail
cd "$(dirname "$0")/.."
: "${SIGNING_IDENTITY:?set SIGNING_IDENTITY to your Developer ID Application certificate}"
: "${NOTARY_PROFILE:?set NOTARY_PROFILE to a notarytool keychain profile}"
out=build/release
app="$out/Songsheet.app"
rm -rf "$out"
mkdir -p "$out"

echo "== build"
xcodebuild -project Songsheet.xcodeproj -scheme Songsheet -configuration Release -derivedDataPath build/derived \
  -destination "generic/platform=macOS" ARCHS="arm64 x86_64" ONLY_ACTIVE_ARCH=NO COMPILER_INDEX_STORE_ENABLE=NO -quiet build
cp -Rc build/derived/Build/Products/Release/Songsheet.app "$app"
version=$(/usr/libexec/PlistBuddy -c "Print CFBundleShortVersionString" "$app/Contents/Info.plist")
dmg="build/Songsheet-$version.dmg"

echo "== sign, the tool inside first"
for part in "$app/Contents/MacOS/noctave" "$app"; do
  codesign --force --options runtime --timestamp --entitlements App/Songsheet.entitlements --sign "$SIGNING_IDENTITY" "$part"
done
codesign --verify --deep --strict "$app"

notarize() {
  xcrun notarytool submit "$1" --keychain-profile "$NOTARY_PROFILE" --wait | tee "$out/notary.txt"
  grep -q "status: Accepted" "$out/notary.txt"
}

echo "== Apple checks the app"
ditto -c -k --keepParent "$app" "$out/app.zip"
notarize "$out/app.zip"
rm "$out/app.zip"
xcrun stapler staple "$app"

echo "== disk image"
mkdir "$out/disk"
cp -Rc "$app" "$out/disk/"
ln -s /Applications "$out/disk/Applications"
rm -f "$dmg"
hdiutil create -volname Songsheet -srcfolder "$out/disk" -format ULMO -ov "$dmg" > /dev/null
rm -rf "$out/disk"
codesign --force --timestamp --sign "$SIGNING_IDENTITY" "$dmg"
notarize "$dmg"
xcrun stapler staple "$dmg"

echo "== check"
spctl --assess -vv --type exec "$app"
spctl --assess -vv --type open --context context:primary-signature "$dmg"
xcrun stapler validate "$dmg"
for part in Songsheet noctave; do lipo -archs "$app/Contents/MacOS/$part"; done
(cd build && shasum -a 256 "$(basename "$dmg")" | tee "$(basename "$dmg").sha256")
