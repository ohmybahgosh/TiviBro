#!/usr/bin/env bash
# Cut a release: checks everything, tags vX.Y.Z and pushes the tag.  GitHub Actions does the rest
# (tests, build, IPK, Homebrew manifest, GitHub release).
#   bash scripts/release.sh            release the version in app/appinfo.json
#   bash scripts/release.sh alpha.1    a pre-release of it, tagged vX.Y.Z-alpha.1
#   bash scripts/release.sh beta.1     a beta, tagged vX.Y.Z-beta.1 (rc.N the same way)
# Alphas are cut from main; betas, release candidates and full releases from the beta branch (made by
# scripts/beta-cut.sh, which also moves main to the next version line).
# Before running: bash scripts/bump-version.sh X.Y.Z, rename "## Unreleased" in CHANGELOG.md to
# "## X.Y.Z (date)", and commit.
source "$(dirname "$0")/_common.sh"
cd "$ROOT"
PRE="${1:-}"
TAG="v$VERSION${PRE:+-$PRE}"
[ -z "$(git status --porcelain)" ] || { echo "Commit or stash your changes first." >&2; git status --short >&2; exit 1; }
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
case "$PRE" in alpha.*) WANT=main ;; *) WANT=beta ;; esac
# Before the first beta there is no beta branch yet, and everything is cut from main.
git rev-parse -q --verify refs/heads/beta >/dev/null || git rev-parse -q --verify refs/remotes/origin/beta >/dev/null || WANT=main
[ "$BRANCH" = "$WANT" ] || { echo "Release ${PRE:-$VERSION} from the $WANT branch (you're on $BRANCH)." >&2; exit 1; }
git rev-parse -q --verify "refs/tags/$TAG" >/dev/null && { echo "Tag $TAG already exists.  Bump the version first." >&2; exit 1; }
node scripts/release-notes.js "${TAG#v}" >/dev/null
bash scripts/lint.sh
npm test --silent
bash scripts/build.sh
git push origin "$BRANCH"
git tag -a "$TAG" -m "TiviBro ${TAG#v}"
git push origin "$TAG"
echo "Pushed $TAG.  Watch the release build: gh run watch  (or the Actions tab on GitHub)"
