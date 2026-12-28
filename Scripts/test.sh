#!/bin/bash
# Scripts/test.sh : builds the app and runs every test that does not play in real time. About three minutes.
# Scripts/test.sh sound : also compares every saved track of every song with Tests/fingerprints.txt. A few minutes more.
# Scripts/play-all.sh plays every song from start to end.
cd "$(dirname "$0")/.." || exit 1
Scripts/build.sh || exit 1
logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT
names=() pids=()
run() { name=$1; shift; "$@" > "$logs/$name" 2>&1 & names+=("$name") pids+=($!); }
for test in same wild words tuning time play instruments banks mix midi sounds pieces pages loop guide mcp; do run "$test" node "Tests/js/$test.js"; done
failed=0
finish() {
  for i in "${!pids[@]}"; do
    if wait "${pids[$i]}"; then echo "ok      ${names[$i]}"; else echo "FAILED  ${names[$i]}"; tail -20 "$logs/${names[$i]}"; failed=1; fi
  done
  names=() pids=()
}
finish
# these start the app, and compile the tests
run app node Tests/js/app.js
finish
run swift xcodebuild -project Songsheet.xcodeproj -scheme Songsheet -configuration Release -derivedDataPath build/derived \
  -destination "platform=macOS" COMPILER_INDEX_STORE_ENABLE=NO ONLY_ACTIVE_ARCH=YES ENABLE_TESTABILITY=YES -quiet test
finish
if [ "$1" = sound ]; then
  Scripts/fingerprints.sh build/Songsheet.app/Contents/MacOS/noctave | diff Tests/fingerprints.txt - && echo "ok      sound" || failed=1
fi
exit $failed
