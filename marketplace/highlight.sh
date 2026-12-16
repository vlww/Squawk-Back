#!/bin/zsh
# Crop a raw capture into a 580x330 highlight image.
# usage: highlight.sh <raw.jpg> <out.png> <x> <y> <scale>
M="$(cd "$(dirname "$0")" && pwd)"
D="$(mktemp -d)"
cat > $D/page.html <<HTML
<!DOCTYPE html><html><head><style>*{margin:0}body{width:580px;height:330px;overflow:hidden;background:#2a1052}
img{position:absolute;left:0;top:0;transform-origin:0 0;transform:scale($5) translate(-$3px,-$4px)}</style></head>
<body><img src="$M/raw/$1"></body></html>
HTML
"${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --screenshot=$M/highlights/$2 --window-size=580,330 --allow-file-access-from-files file://$D/page.html >/dev/null 2>&1
rm -rf "$D"
