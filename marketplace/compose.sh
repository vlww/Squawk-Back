#!/bin/zsh
# Compose a 1840x900 Marketplace screenshot from a raw 3008x1778 capture (grab.sh: Jira dark mode, 1512x893 viewport at 2x).
# Rendered at 2x and downscaled with Lanczos for clean text and edges.
# usage: compose.sh <raw.png> <out.png> <eyebrow> <headline> <body> [extra mask html]
# Raw captures live in raw/ (git-ignored: they show the site owner's avatar, masked here).
M="$(cd "$(dirname "$0")" && pwd)"
F="$M/../ui/fonts"
D="$(mktemp -d)"
cat > $D/page.html <<HTML
<!DOCTYPE html><html><head><style>
@font-face{font-family:BC;font-weight:700;src:url($F/barlow-condensed-latin-700-normal.woff2)}
@font-face{font-family:BC;font-weight:600;src:url($F/barlow-condensed-latin-600-normal.woff2)}
@font-face{font-family:IN;font-weight:400;src:url($F/inter-latin-400-normal.woff2)}
@font-face{font-family:IN;font-weight:600;src:url($F/inter-latin-600-normal.woff2)}
*{margin:0;box-sizing:border-box}
body{width:1840px;height:900px;overflow:hidden;position:relative;font-family:IN,sans-serif;
background:linear-gradient(135deg,#5b23a8 0%,#3a1470 40%,#1f0838 100%);display:flex;align-items:center}
.shards{position:absolute;inset:0;width:100%;height:100%}
.shards polygon{fill:rgba(255,255,255,.035)}
.left{position:relative;width:600px;padding:0 40px 0 76px;color:#fff}
.brand{display:flex;align-items:center;gap:16px;margin-bottom:56px;font-family:BC;font-weight:700;font-size:32px;letter-spacing:.06em;text-transform:uppercase}
.brand img{width:60px;height:60px;border-radius:14px;box-shadow:0 6px 18px rgba(10,2,25,.45)}
.eyebrow{font-family:BC;font-size:22px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#ffd166;margin-bottom:16px}
h1{font-family:BC;font-size:60px;line-height:1.02;font-weight:700;text-transform:uppercase;letter-spacing:.01em;margin-bottom:24px}
p{font-size:23px;line-height:1.5;color:#d6d1e3}
.shot{position:relative;width:1160px;margin-left:auto;margin-right:64px;border-radius:14px;overflow:hidden;box-shadow:0 24px 70px rgba(10,2,25,.6),0 0 0 1px rgba(214,209,227,.18);background:#1d2125}
.shot img{width:1160px;display:block}
.av{position:absolute;left:97.54%;top:1.631%;width:1.729%;aspect-ratio:1;border-radius:50%;background:#454f59 url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="9" r="4" fill="%23b0a9c4"/><path d="M4 21c1-4.5 4.5-6.5 8-6.5s7 2 8 6.5" fill="%23b0a9c4"/></svg>') center/76% no-repeat}
.mask{position:absolute;background:#1d2125}
</style></head><body>
<svg class="shards" viewBox="0 0 1840 900" preserveAspectRatio="none"><polygon points="0,0 620,0 220,900 0,900"/><polygon points="1180,0 1840,0 1840,420"/><polygon points="1400,900 1840,560 1840,900"/></svg>
<div class="left"><div class="brand"><img src="$M/icon-144.png">Squawk Back</div>
<div class="eyebrow">$3</div><h1>$4</h1><p>$5</p></div>
<div class="shot"><img src="$M/raw/$1"><div class="av"></div>$6</div>
</body></html>
HTML
"${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --virtual-time-budget=2000 --screenshot=$D/out.png --window-size=1840,900 --allow-file-access-from-files file://$D/page.html >/dev/null 2>&1
ffmpeg -loglevel error -y -i $D/out.png -vf scale=1840:900:flags=lanczos $M/$2
rm -rf "$D"
