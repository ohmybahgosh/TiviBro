#!/usr/bin/env bash
# Cut the beta branch from main (beta-plan section 8: beta plus alpha channels).
#   bash scripts/beta-cut.sh 0.7.0 0.8.0
# 1. Makes (or moves) the "beta" branch to main's current commit and sets its version to the first number (the betas
#    are then tagged v0.7.0-beta.N by scripts/release.sh from that branch).
# 2. Moves main to the second number, so the alphas after the cut (v0.8.0-alpha.N, numbering carries on) always read
#    as newer than the betas: app/js/update.js and the phone app compare versions, and the Alpha channel takes betas too.
# Nothing is pushed: check both commits, add the CHANGELOG sections (main: "## 0.8.0 (alpha N, date)"; beta:
# "## 0.7.0 (beta 1, date)" with "### New in beta 1"), then push main and beta and cut beta.1 from the beta branch.
# A later beta cut works the same way with the next pair (0.8.0 0.9.0): the beta takes main's line, main moves on.
source "$(dirname "$0")/_common.sh"
cd "$ROOT"
BETA="${1:?usage: beta-cut.sh <beta version, like 0.7.0> <next version for main, like 0.8.0>}"
NEXT="${2:?usage: beta-cut.sh <beta version> <next version for main>}"
for v in "$BETA" "$NEXT"; do [[ "$v" =~ ^[0-9]+\.[0-9]+\.0$ ]] || { echo "Not an X.Y.0 version: $v" >&2; exit 1; }; done
node -e 'const [a, b, c] = process.argv.slice(1).map(v => v.split(".").map(Number)); const gt = (x, y) => x[0] !== y[0] ? x[0] > y[0] : x[1] > y[1];
  if (gt(a, b)) { console.error("The beta (" + process.argv[2] + ") can not be below main today (" + process.argv[1] + ")"); process.exit(1); }
  if (!gt(c, b)) { console.error("Main next (" + process.argv[3] + ") must be above the beta (" + process.argv[2] + ")"); process.exit(1); }' "$VERSION" "$BETA" "$NEXT"
[ -z "$(git status --porcelain)" ] || { echo "Commit or stash your changes first." >&2; exit 1; }
[ "$(git rev-parse --abbrev-ref HEAD)" = "main" ] || { echo "Run it on main." >&2; exit 1; }
git pull -q --ff-only
FROM="$(git rev-parse --short HEAD)"
git checkout -q -B beta
bash scripts/bump-version.sh "$BETA" >/dev/null
git commit -qam "Beta branch: $BETA from main at $FROM"
git checkout -q main
bash scripts/bump-version.sh "$NEXT" >/dev/null
git commit -qam "Main moves to $NEXT: alphas after the $BETA beta cut"
echo "beta: $(git log -1 --format='%h %s' beta)"
echo "main: $(git log -1 --format='%h %s' main)"
echo "Next: CHANGELOG sections on both, then git push origin main beta, then on beta: npm run release -- beta.1"
