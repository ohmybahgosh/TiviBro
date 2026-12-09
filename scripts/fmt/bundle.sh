#!/usr/bin/env bash
# Puts the drive formatting tools into the package: each program's .gz builds (armv7, aarch64) from the release named
# in service/fmttools.js (TAG), checked against its SHA256 there, plus the licence and source notes the GPL asks to
# travel with them.  Into service/fmt-bundle/ (not in git), from a cache in tools/fmt-cache/ so a rebuild doesn't
# download again.  scripts/build.sh runs it.
#   TIVIBRO_NO_FMT_BUNDLE=1  leaves it out (formatting then uses only the TV's own tools)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/service/fmt-bundle"
rm -rf "$OUT"
if [ "${TIVIBRO_NO_FMT_BUNDLE:-}" = 1 ]; then echo "fmt bundle: left out (TIVIBRO_NO_FMT_BUNDLE=1)"; exit 0; fi
TAG="$(node -p "require('$ROOT/service/fmttools.js').TAG")"
if [ -z "$(node -p "(require('$ROOT/service/fmttools.js').SHA256.armv7 || {}).sfdisk || ''")" ]; then echo "fmt bundle: $TAG isn't published yet, left out"; exit 0; fi
BASE="https://github.com/ohmybahgosh/TiviBro/releases/download/$TAG"
CACHE="$ROOT/tools/fmt-cache/$TAG"
mkdir -p "$CACHE" "$OUT"
sha() { if command -v sha256sum >/dev/null; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
for a in armv7 aarch64; do
  for p in sfdisk mkfs.exfat mkntfs mkfs.vfat; do
    f="$p-$a.gz"; want="$(node -p "(require('$ROOT/service/fmttools.js').SHA256['$a'] || {})['$p'] || ''")"
    if [ ! -f "$CACHE/$f" ] || [ "$(sha "$CACHE/$f")" != "$want" ]; then
      curl -fsSL --retry 3 -o "$CACHE/$f.part" "$BASE/$f"
      mv "$CACHE/$f.part" "$CACHE/$f"
    fi
    got="$(sha "$CACHE/$f")"
    [ "$got" = "$want" ] || { echo "fmt bundle: $f does not match its SHA-256 in service/fmttools.js ($got)" >&2; exit 1; }
    cp "$CACHE/$f" "$OUT/$f"
  done
done
for f in COPYING.GPLv2 COPYING.GPLv3 SOURCE.txt; do
  [ -f "$CACHE/$f" ] || curl -fsSL --retry 3 -o "$CACHE/$f" "$BASE/$f"
  cp "$CACHE/$f" "$OUT/$f"
done
echo "fmt bundle: $TAG, $(du -sh "$OUT" | cut -f1) in service/fmt-bundle"
