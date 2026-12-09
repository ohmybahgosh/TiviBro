#!/usr/bin/env bash
# Package app/ + service/ into dist/<id>_<version>_all.ipk, then verify it.
#   bash scripts/build.sh           minified (release)
#   bash scripts/build.sh --dev     unminified (readable in ares-inspect)
source "$(dirname "$0")/_common.sh"
MIN=""; [ "${1:-}" = "--dev" ] && MIN="--no-minify"
SVC_ID="$(node -p "require('$ROOT/service/services.json').id")"
SVC_VER="$(node -p "require('$ROOT/service/package.json').version")"
[ "$SVC_VER" = "$VERSION" ] || { echo "Version mismatch: app $VERSION, service $SVC_VER (run scripts/bump-version.sh)" >&2; exit 1; }
case "$SVC_ID" in "$APP_ID".*) ;; *) echo "Service id $SVC_ID must start with $APP_ID." >&2; exit 1;; esac
# The web editor (served by the helper) uses the same name clean-up and Smart clean-up engines as the app.
cp "$ROOT/app/js/names.js" "$ROOT/service/editor/names.js"
cp "$ROOT/app/js/tidy.js" "$ROOT/service/editor/tidy.js"
cp "$ROOT/app/js/pubepg.js" "$ROOT/service/editor/pubepg.js"
cp "$ROOT/app/js/links.js" "$ROOT/service/editor/links.js"
cp "$ROOT/app/js/plrules.js" "$ROOT/service/editor/plrules.js"
cp "$ROOT/app/js/events.js" "$ROOT/service/editor/events.js"
cp "$ROOT/app/js/vodview.js" "$ROOT/service/editor/vodview.js"   # the helper keeps the movie and show lists (service/vod.js)
cp "$ROOT/app/js/plshape.js" "$ROOT/service/editor/plshape.js"   # the helper shapes the channel list (service/live.js)
cp "$ROOT/app/js/i18n.js" "$ROOT/service/editor/i18n.js"           # the editor's languages: the same engine as the app's,
# and the same word swaps (its dictionaries are its own); from i18n/langs.json (scripts/i18n-langs.js)
# langs:begin
cp "$ROOT/app/js/lang/es-ES.js" "$ROOT/app/js/lang/pt-PT.js" "$ROOT/service/editor/lang/"
# langs:end
rm -rf "$ROOT/service/guide-data" "$ROOT/service/power.json" "$ROOT/service/reminders.json" "$ROOT/service/helper-errors.json" "$ROOT/service/companion.json" "$ROOT/service/companion.json.tmp" "$ROOT/service/companion-settings.json" "$ROOT/service/companion-settings.json.tmp" "$ROOT/service/dev-away" "$ROOT"/service/alert-*.json                                # guides stored by a dev relay: not for the package     # the helper's guide reader matches with it
cp "$ROOT/app/img/tmdb.svg" "$ROOT/service/editor/tmdb.svg"          # the web editor's TMDB credit (My media)
bash "$ROOT/scripts/ffmpeg/bundle.sh"                              # the audio converter rides along (docs/FFMPEG.md)
bash "$ROOT/scripts/smb/bundle.sh"                                 # and the reader for Windows shares (docs/SMB.md)
bash "$ROOT/scripts/fmt/bundle.sh"                                 # and the drive formatting tools (scripts/fmt/build.sh)
mkdir -p "$ROOT/dist"
echo "Packaging $APP_ID $VERSION ${MIN:+(dev, unminified)}"
STAGE="$(mktemp -d)"; T="$(mktemp -d)"; trap 'rm -rf "$STAGE" "$T"' EXIT
stage_app "$STAGE"                                                 # app/ with hashed script names (_common.sh)
# The helper as the repository has it: not what a dev helper keeps beside it (service/data: test playlists, guides,
# movie lists and downloads, tens of MB) or its own state files.
mkdir -p "$STAGE/service" && ( cd "$ROOT/service" && tar cf - --exclude=./data --exclude=./helper-state.json --exclude='*.tmp' --exclude=./android.js . ) | ( cd "$STAGE/service" && tar xf - )
ares ares-package $MIN -o "$ROOT/dist" "$STAGE/app" "$STAGE/service"
[ -f "$IPK" ] || { echo "Expected $IPK was not produced" >&2; exit 1; }
# USB Audio's helper as it is (ares-package minified it): the TV's startup hook compares the copies both apps ship.
[ -n "$MIN" ] || node "$ROOT/scripts/ipk-keep.js" "$IPK" "usr/palm/applications/$APP_ID/assets/ua.js=$ROOT/app/assets/ua.js"
# Verify layout: app, service and package manifest all present.
( cd "$T" && ar x "$IPK" && tar xzf data.tar.gz )
for p in "usr/palm/applications/$APP_ID/appinfo.json" "usr/palm/services/$SVC_ID/services.json" "usr/palm/packages/$APP_ID/packageinfo.json"; do
  [ -f "$T/$p" ] || { echo "IPK is missing $p" >&2; exit 1; }
done
[ -d "$T/usr/palm/services/$SVC_ID/data" ] && { echo "IPK holds the dev helper's data folder" >&2; exit 1; }
# The Android app's helper start (service/android.js, android/tv) is for Android boxes only: never in a TV package.
[ -e "$T/usr/palm/services/$SVC_ID/android.js" ] && { echo "IPK holds service/android.js (Android only)" >&2; exit 1; }
if grep -oiE "<script[^>]*[[:space:]]src[[:space:]]*=[[:space:]]*[\"'][^\"']*" "$T/usr/palm/applications/$APP_ID/index.html" | grep -vE '\.[0-9a-f]{10}\.js$' | grep -viE "[\"']([a-z]+:)?//"; then
  echo "IPK index.html loads the scripts above under their plain names" >&2; exit 1
fi
echo "OK  $(du -h "$IPK" | cut -f1)  $IPK"
