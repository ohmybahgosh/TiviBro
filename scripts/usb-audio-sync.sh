#!/bin/sh
# Brings TiviBro's copies of USB Audio's two files (app/assets/usb-audio.sh and
# app/assets/ua.js) up to USB Audio's latest release, after checking each file's
# signature against USB Audio's release keys.  Nothing is changed if a signature
# doesn't check out.  Kept in USB Audio's repo (docs/tivibro-sync/) and copied
# into TiviBro's scripts/ once; it doesn't need changing for new releases.
#
#   sh scripts/usb-audio-sync.sh [TAG]      (default: the latest release)
# Prints "same vX.Y.Z" or "changed vX.Y.Z".  Needs gh and minisign.
set -eu
REPO=ohmybahgosh/WEBOS-USB-AUDIO
# USB Audio's release key and its backup (its SECURITY.md lists both)
KEYS="RWSDdHhQ+30EVGuQmNHSpx2sSXxF0eXZ9TxATSIut9OZbk+dcVba3jN3 RWT8uEU8hVPvT/mTfk3MR2QRIRfO2Fx3ICGeLnWNY5iV5S377Q7z9I77"
ROOT=$(cd "$(dirname "$0")/.." && pwd)
DEST=${USB_AUDIO_DEST:-$ROOT/app/assets}
[ -f "$DEST/usb-audio.sh" ] || { echo "No $DEST/usb-audio.sh here: nothing to keep up to date" >&2; exit 1; }

T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
tag=${1:-$(gh release view -R "$REPO" --json tagName -q .tagName)}
gh release download "$tag" -R "$REPO" -D "$T" \
    -p usb-audio.sh -p usb-audio.sh.minisig -p ua.js -p ua.js.minisig
for f in usb-audio.sh ua.js; do
    ok=
    for k in $KEYS; do
        if minisign -Vqm "$T/$f" -P "$k" >/dev/null 2>&1; then ok=1; break; fi
    done
    [ -n "$ok" ] || { echo "$f from $tag isn't signed by USB Audio's keys: nothing changed" >&2; exit 1; }
done
new=$(sed -n 's/^VERSION="\(.*\)"$/\1/p' "$T/usb-audio.sh")
[ "v$new" = "$tag" ] || { echo "$tag's usb-audio.sh says VERSION=$new: nothing changed" >&2; exit 1; }

if cmp -s "$T/usb-audio.sh" "$DEST/usb-audio.sh" && cmp -s "$T/ua.js" "$DEST/ua.js"; then
    echo "same $tag"
    exit 0
fi
cp "$T/usb-audio.sh" "$DEST/usb-audio.sh"
cp "$T/ua.js" "$DEST/ua.js"
echo "changed $tag"
