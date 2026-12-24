#!/bin/bash
# Scripts/play-all.sh path/to/noctave : plays every starter from start to end in real time at volume 0, and compares every
# sample that comes out of the sound system with what the engine made. Takes a little more than five minutes.
cd "$(dirname "$1")/.." && tool="$PWD/MacOS/noctave" || exit 1
for song in Resources/Starters/*.song; do
  seconds=$("$tool" check "$song" | sed -E 's/.* bars, ([0-9]+).*/\1/')
  ( echo "$(basename "$song" .song): $("$tool" playtest "$song" $((seconds + 4)))" ) &
done
wait
