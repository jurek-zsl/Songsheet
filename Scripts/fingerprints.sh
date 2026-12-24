#!/bin/bash
# Scripts/fingerprints.sh path/to/noctave [song.song …] : saves the songs as tracks and prints size and SHA-256 of every file.
# "Scripts/fingerprints.sh build/Songsheet.app/Contents/MacOS/noctave | diff Tests/fingerprints.txt -" says nothing if the sound is still the same.
tool="$1"; shift
[ $# = 0 ] && set -- "$(dirname "$0")/../Starters/"*.song
for song in "$@"; do
  folder="$(mktemp -d "${TMPDIR:-/tmp}/noctave.XXXXXX")"
  name="$(basename "$song" .song)"
  made="$("$tool" save "$song" "$folder/out")" || { echo "$name: not saved"; rm -rf "$folder"; exit 1; }
  (cd "$made" && for file in *.wav; do echo "$name|$file|$(stat -f %z "$file")|$(shasum -a 256 < "$file" | cut -c1-64)"; done)
  rm -rf "$folder"
done
