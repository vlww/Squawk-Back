#!/bin/zsh
# Crop a raw 3008x1778 capture into a 580x330 highlight image (Lanczos downscale).
# usage: highlight.sh <raw.png> <out.png> <x> <y> <width>   (raw px; height follows the 580:330 ratio)
M="$(cd "$(dirname "$0")" && pwd)"
H=$(( $5 * 330 / 580 ))
ffmpeg -loglevel error -y -i "$M/raw/$1" -vf "crop=$5:$H:$3:$4,scale=580:330:flags=lanczos" "$M/highlights/$2"
