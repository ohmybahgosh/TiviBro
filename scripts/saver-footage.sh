#!/usr/bin/env bash
# The screensaver's space station loops (service/saverclips.js): three 32-second pieces of NASA's "Earth Views"
# film from the International Space Station (JSC, 2021, public domain), each cut from 40 seconds so the last 4
# fade into the first and the loop has no seam.  Letterbox cropped, the first turned upside down (the Earth below,
# space above), 1080p30 H.264 for every TV.  Prints each file's size, length and SHA-256 for saverclips.js.
#   bash scripts/saver-footage.sh <out dir>
set -euo pipefail
OUT="${1:-saver-footage}"; mkdir -p "$OUT"
ID="jsc2021m000138_4K_Earth_Views_Extended_Cut_for_Earth_Day_%202021_210422-4KMP4"
SRC="https://images-assets.nasa.gov/video/$ID/$ID~large.mp4"
# name, start in the film (s)
for x in "orbit 575" "station 1835" "drift 2960"; do
  set -- $x; n=$1
  ffmpeg -loglevel error -y -ss "$2" -i "$SRC" -t 40 -an -c copy "$OUT/src-$n.mp4"
  crop=$(ffmpeg -ss 5 -t 6 -i "$OUT/src-$n.mp4" -vf cropdetect=24:2:0 -f null - 2>&1 | grep -o 'crop=[0-9:]*' | tail -1)
  turn=""; [ "$n" = orbit ] && turn=",hflip,vflip"
  f="$crop,scale=-2:1080,crop=1920:1080$turn,fps=30,setsar=1"
  ffmpeg -loglevel error -y -i "$OUT/src-$n.mp4" -filter_complex \
    "[0:v]$f,split[x][y];[x]trim=0:32,setpts=PTS-STARTPTS[a];[y]trim=32:36,setpts=PTS-STARTPTS[b];[b][a]xfade=transition=fade:duration=4:offset=0,format=yuv420p[v]" \
    -map "[v]" -an -c:v libx264 -profile:v high -level 4.1 -crf 23 -preset slow -g 60 -movflags +faststart "$OUT/$n.mp4"
  rm -f "$OUT/src-$n.mp4"
  echo "$n $(stat -c %s "$OUT/$n.mp4") bytes  $(sha256sum "$OUT/$n.mp4" | cut -c1-64)"
done
