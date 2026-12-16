#!/bin/zsh
# Capture a full-resolution (2x Retina) raw screenshot of the Jira page.
# Setup: Chrome window in full screen, toolbar hidden, 1512x893 CSS px viewport whose top sits at 89pt on screen.
# The browser extension draws a frame (8px), a badge over the top bar and a status pill at bottom left on screen,
# so those areas are replaced with clean tab captures taken just before, and 8px are trimmed from left, right, bottom.
# usage: grab.sh <out.png> <tile.png>:<x>:<y> ...   (x, y in CSS px; tiles are 2x captures)
set -e
OUT="$1"; shift
D="$(mktemp -d)"
sleep 2
screencapture -x "$D/full.png"
IN=(-i "$D/full.png"); F="[0:v]crop=3024:1786:0:178[b0]"; i=0
for t in "$@"; do
  i=$((i+1)); IFS=: read -r f x y <<< "$t"
  IN+=(-i "$f"); F="$F;[b$((i-1))][$i:v]overlay=$((x*2)):$((y*2))[b$i]"
done
F="$F;[b$i]crop=3008:1778:8:0"
ffmpeg -loglevel error -y "${IN[@]}" -filter_complex "$F" "$OUT"
rm -rf "$D"
