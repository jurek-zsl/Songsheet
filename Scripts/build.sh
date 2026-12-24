#!/bin/bash
# Scripts/build.sh : builds build/Songsheet.app, ready to be moved to Applications
set -e
cd "$(dirname "$0")/.."
xcodebuild -project Songsheet.xcodeproj -scheme Songsheet -configuration Release -derivedDataPath build/derived \
  -destination "platform=macOS,arch=$(uname -m)" COMPILER_INDEX_STORE_ENABLE=NO ONLY_ACTIVE_ARCH=YES -quiet build
rm -rf build/Songsheet.app
cp -Rc build/derived/Build/Products/Release/Songsheet.app build/Songsheet.app
echo "build/Songsheet.app"
