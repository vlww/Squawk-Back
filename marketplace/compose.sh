#!/bin/zsh
# Compose a 1840x900 Marketplace screenshot from a raw 991x712 capture.
# usage: compose.sh <raw.jpg> <out.png> <eyebrow> <headline> <body> [extra mask html]
# Raw captures live in raw/ (git-ignored: they show the site owner's avatar, masked here).
M="$(cd "$(dirname "$0")" && pwd)"
D="$(mktemp -d)"
cat > $D/page.html <<HTML
<!DOCTYPE html><html><head><style>
*{margin:0;box-sizing:border-box}
body{width:1840px;height:900px;overflow:hidden;position:relative;font-family:-apple-system,"SF Pro Display","Segoe UI",Roboto,sans-serif;
background:radial-gradient(1100px 700px at 0% 0%,#5b2ba6 0%,#4b1d8f 30%,#2a1052 70%,#1a0833 100%);display:flex;align-items:center}
.wings{position:absolute;left:-120px;bottom:-150px;width:760px;opacity:.07}
.left{position:relative;width:560px;padding:0 56px 0 80px;color:#fff}
.brand{display:flex;align-items:center;gap:14px;margin-bottom:56px;font-weight:650;font-size:26px}
.brand img{width:56px;height:56px;border-radius:14px;box-shadow:0 4px 14px rgba(0,0,0,.35),0 0 0 1px rgba(255,209,102,.55)}
.eyebrow{font-size:19px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#ffd166;margin-bottom:18px}
h1{font-size:50px;line-height:1.12;font-weight:750;letter-spacing:-.01em;margin-bottom:24px}
p{font-size:24px;line-height:1.45;color:#ddcbf8}
.shot{position:relative;width:1220px;height:877px;margin-right:-60px;border-radius:16px;overflow:hidden;box-shadow:0 24px 70px rgba(10,2,25,.6),0 0 0 1px rgba(196,168,255,.25);background:#fff}
.shot img{width:1220px;display:block}
.av{position:absolute;left:1165px;top:13px;width:40px;height:40px;border-radius:50%;background:#DFE1E6 url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="9" r="4" fill="%23A5ADBA"/><path d="M4 21c1-4.5 4.5-6.5 8-6.5s7 2 8 6.5" fill="%23A5ADBA"/></svg>') center/28px no-repeat}
.mask{position:absolute;background:#fff}
.foot{position:absolute;left:80px;bottom:36px;font-size:16px;color:#c4a8ff}
</style></head><body>
<img class="wings" src="$M/../assets/brand/eagle/wings.svg">
<div class="left"><div class="brand"><img src="$M/icon-144.png">Squawk Back</div>
<div class="eyebrow">$3</div><h1>$4</h1><p>$5</p></div>
<div class="shot"><img src="$M/raw/$1"><div class="av"></div>$6</div>
<div class="foot">Decision support only · fictional sample data</div>
</body></html>
HTML
"${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --screenshot=$M/$2 --window-size=1840,900 --allow-file-access-from-files file://$D/page.html >/dev/null 2>&1
rm -rf "$D"
