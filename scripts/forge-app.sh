#!/bin/zsh
# Run a Forge CLI command against either app without hand-editing manifest.yml.
#
#   scripts/forge-app.sh marketplace deploy                  -> build UI, deploy Marketplace copy to production
#   scripts/forge-app.sh marketplace install -e production --site <site> --product jira
#   scripts/forge-app.sh judges deploy                       -> original app that judges install (branch judges-live only)
#
# manifest.yml always keeps the judges' app id. For the Marketplace copy the id is swapped in for the
# duration of the command and the original file is put back on exit, even on failure or Ctrl-C.
# `deploy` with no options means `deploy -e production --non-interactive`.
set -euo pipefail
cd "$(dirname "$0")/.."

JUDGES_APP_ID="38a51b2c-bac7-4071-ad5f-7e5ae764c2d0"
MARKETPLACE_APP_ID="$(tr -d '[:space:]' < scripts/marketplace-app-id)"
[[ -n "$MARKETPLACE_APP_ID" && "$MARKETPLACE_APP_ID" != "$JUDGES_APP_ID" ]] || { echo "scripts/marketplace-app-id is missing or wrong." >&2; exit 1; }

case "${1:-}" in
  judges)
    # The judges' app runs branch judges-live only; main has changes judges must not get.
    BRANCH="$(git rev-parse --abbrev-ref HEAD)"
    if [[ "$BRANCH" != judges-live ]]; then
      echo "Refusing: the judges' app may only be deployed from branch judges-live (current branch: $BRANCH)." >&2
      echo "Check out judges-live (e.g. the ../Squawk-Back-judges worktree) and deploy from there." >&2
      exit 1
    fi
    ID="$JUDGES_APP_ID" ;;
  marketplace) ID="$MARKETPLACE_APP_ID" ;;
  *) echo "usage: $0 judges|marketplace <forge command> [options]" >&2; exit 2 ;;
esac
shift
(( $# )) || { echo "usage: $0 judges|marketplace <forge command> [options]" >&2; exit 2; }
[[ "$*" == "deploy" ]] && set -- deploy -e production --non-interactive

if ! grep -q "app/$JUDGES_APP_ID\$" manifest.yml; then
  echo "manifest.yml does not hold the judges' app id; fix that first." >&2; exit 1
fi

BACKUP="$(mktemp)"
cp manifest.yml "$BACKUP"
restore() {
  cp "$BACKUP" manifest.yml && rm -f "$BACKUP"
  grep -q "app/$JUDGES_APP_ID\$" manifest.yml && echo "manifest.yml restored (judges' app id)."
}
trap restore EXIT INT TERM

sed -i '' "s|app/$JUDGES_APP_ID\$|app/$ID|" manifest.yml
grep -q "app/$ID\$" manifest.yml
echo "App $ID: forge $*"

if [[ "$1" == deploy ]]; then
  find assets -name .DS_Store -delete
  npm run build:ui
fi
forge "$@"
