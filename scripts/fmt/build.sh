#!/usr/bin/env bash
# Build the drive formatting tools TiviBro's recording agent uses on rooted LG TVs (Settings > Recording >
# Format a USB drive), for TVs whose webOS lacks one: sfdisk (util-linux), mkfs.exfat (exfatprogs), mkntfs
# (ntfs-3g) and mkfs.vfat (dosfstools).  All GPL; each program's source and version go in SOURCE-fmt-<arch>.txt.
#
# Usage:
#   scripts/fmt/build.sh <armv7|aarch64|host|all> [out-dir]
#   scripts/fmt/build.sh test <armv7|aarch64|host|all> [out-dir]
#
# "all" is armv7 and aarch64 (what the TVs run).  "test" runs each built program (ARM through qemu-user) on a
# disk image: sfdisk writes one partition (MBR and GPT), then each mkfs formats a file and the host's blkid
# (util-linux) must read back the file system and its label.
#
# Output (default out-dir: $RUNNER_TEMP or $TMPDIR or /tmp, + /tivibro-fmt/out):
#   <out-dir>/<program>-<arch>        stripped static program (sfdisk, mkfs.exfat, mkntfs, mkfs.vfat)
#   <out-dir>/SOURCE-fmt-<arch>.txt   each program's source, version and checksum, and the build flags
#
# Toolchain: the same pinned Zig (clang + musl) as scripts/ffmpeg/build.sh and scripts/smb/build.sh, for fully
# static ARM programs that run on every webOS TV from webOS 4 on.  Each source is a release tarball checked
# against its SHA-256 below before it is unpacked.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ZIG_VERSION="${ZIG_VERSION:-0.14.1}"
ZIG_WHEEL_SHA256="${ZIG_WHEEL_SHA256:-6eb9d4d759b292c83810dbee2e9e8e3fbfbf01d864e6e9811bae711fd74e1c2f}"
# name | url (and mirrors of the same file, tried in turn: tuxera.com refuses GitHub's runners) | sha256
SOURCES=(
  "util-linux|https://mirrors.edge.kernel.org/pub/linux/utils/util-linux/v2.40/util-linux-2.40.2.tar.xz|d78b37a66f5922d70edf3bdfb01a6b33d34ed3c3cafd6628203b2a2b67c8e8b3"
  "exfatprogs|https://github.com/exfatprogs/exfatprogs/releases/download/1.2.5/exfatprogs-1.2.5.tar.xz|f27160dcc1ddd17c96cd41a6ceef7037adc2796ab5c5633d3d85cf532c3ee2f0"
  "ntfs-3g|https://tuxera.com/opensource/ntfs-3g_ntfsprogs-2022.10.3.tgz https://sources.buildroot.net/ntfs-3g/ntfs-3g_ntfsprogs-2022.10.3.tgz https://ftp.osuosl.org/pub/blfs/conglomeration/ntfs-3g/ntfs-3g_ntfsprogs-2022.10.3.tgz|f20e36ee68074b845e3629e6bced4706ad053804cbaf062fbae60738f854170c"
  "dosfstools|https://github.com/dosfstools/dosfstools/releases/download/v4.2/dosfstools-4.2.tar.gz|64926eebf90092dca21b14259a5301b7b98e7b1943e8a201c7d726084809b527"
)
PROGRAMS=(sfdisk mkfs.exfat mkntfs mkfs.vfat)

BASE_TMP="${RUNNER_TEMP:-${TMPDIR:-/tmp}}/tivibro-fmt"
CACHE_DIR="${CACHE_DIR:-${RUNNER_TEMP:-${TMPDIR:-/tmp}}/tivibro-ffmpeg/cache}"   # shares zig with the ffmpeg build
WORK_DIR="${WORK_DIR:-$BASE_TMP/work}"
JOBS="${JOBS:-$(nproc 2>/dev/null || echo 2)}"

log() { printf '\n==> %s\n' "$*" >&2; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }
usage() { sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; exit 2; }

MODE=build
if [ "${1:-}" = test ]; then MODE=test; shift; fi
OUT_DIR="${2:-$BASE_TMP/out}"
case "${1:-}" in
  armv7|aarch64|host) ARCHES=("$1") ;;
  all) ARCHES=(armv7 aarch64) ;;
  *) usage ;;
esac
mkdir -p "$CACHE_DIR" "$WORK_DIR" "$OUT_DIR"
CACHE_DIR="$(cd "$CACHE_DIR" && pwd)"; WORK_DIR="$(cd "$WORK_DIR" && pwd)"; OUT_DIR="$(cd "$OUT_DIR" && pwd)"

# ---------------------------------------------------------------- toolchain (as scripts/smb/build.sh)
install_zig() {
  ZIG_HOME="$CACHE_DIR/zig-$ZIG_VERSION"
  ZIG="$ZIG_HOME/ziglang/zig"
  [ -x "$ZIG" ] && return 0
  [ "$(uname -m)" = x86_64 ] || die "the pinned zig wheel is for x86_64 hosts; set ZIG_VERSION/ZIG_WHEEL_SHA256 for $(uname -m)"
  log "Installing zig $ZIG_VERSION (PyPI wheel)"
  local whl_dir="$CACHE_DIR/zig-wheel"
  rm -rf "$whl_dir" && mkdir -p "$whl_dir"
  printf 'ziglang==%s --hash=sha256:%s\n' "$ZIG_VERSION" "$ZIG_WHEEL_SHA256" > "$whl_dir/req.txt"
  python3 -m pip download --quiet --no-deps --only-binary=:all: --require-hashes -r "$whl_dir/req.txt" -d "$whl_dir"
  rm -rf "$ZIG_HOME" && mkdir -p "$ZIG_HOME"
  python3 -I -c 'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])' "$(ls "$whl_dir"/ziglang-*.whl)" "$ZIG_HOME"
  chmod +x "$ZIG"
}

# Per-arch: zig target and CPU (the same baselines as the ffmpeg build), the autotools host name, and a strip.
arch_vars() {
  case "$1" in
    armv7)   ZTARGET=arm-linux-musleabihf; ZCPU=cortex_a9+neon; HOST=arm-linux-musleabihf; BU_PREFIX=arm-linux-gnueabihf- ;;
    aarch64) ZTARGET=aarch64-linux-musl;   ZCPU=cortex_a53;     HOST=aarch64-linux-musl;   BU_PREFIX=aarch64-linux-gnu- ;;
    host)    ZTARGET=x86_64-linux-musl;    ZCPU=baseline;       HOST=x86_64-linux-musl;    BU_PREFIX= ;;
  esac
}

# A compiler, archiver and ranlib configure scripts can use, with their own zig cache per arch.
make_wrapper() {
  local d="$1"
  mkdir -p "$d"
  cat > "$d/cc" <<EOF
#!/bin/sh
export ZIG_GLOBAL_CACHE_DIR="$CACHE_DIR/zig-global-cache" ZIG_LOCAL_CACHE_DIR="$d/zig-cache"
exec "$ZIG" cc -target $ZTARGET -mcpu=$ZCPU "\$@"
EOF
  printf '#!/bin/sh\nexec "%s" ar "$@"\n' "$ZIG" > "$d/ar"
  printf '#!/bin/sh\nexec "%s" ranlib "$@"\n' "$ZIG" > "$d/ranlib"
  chmod +x "$d/cc" "$d/ar" "$d/ranlib"
  if [ -z "$BU_PREFIX" ]; then STRIP=strip
  elif command -v "${BU_PREFIX}strip" >/dev/null; then STRIP="${BU_PREFIX}strip"
  elif command -v llvm-strip >/dev/null; then STRIP=llvm-strip
  else die "need ${BU_PREFIX}strip (apt: binutils-${BU_PREFIX%-}) or llvm-strip"; fi
}

# ---------------------------------------------------------------- sources, checked before use
sha() { sha256sum "$1" | cut -d' ' -f1; }
fetch_sources() {
  local s name url want f
  mkdir -p "$CACHE_DIR/fmt-src"
  for s in "${SOURCES[@]}"; do
    IFS='|' read -r name url want <<< "$s"
    f="$CACHE_DIR/fmt-src/$(basename "${url%% *}")"
    if [ ! -f "$f" ] || [ "$(sha "$f")" != "$want" ]; then
      log "Downloading $name"
      for u in $url; do
        curl -fsSL --retry 3 -o "$f.part" "$u" && mv "$f.part" "$f" && [ "$(sha "$f")" = "$want" ] && break
        log "$name: $u didn't give the right file, trying the next"
      done
    fi
    [ "$(sha "$f")" = "$want" ] || die "$name: $(basename "$url") does not match its SHA-256"
  done
}
# unpack <name> <dir>: a fresh copy of that source in <dir>.
unpack() {
  local s name url want
  for s in "${SOURCES[@]}"; do
    IFS='|' read -r name url want <<< "$s"
    [ "$name" = "$1" ] || continue
    rm -rf "$2" && mkdir -p "$2"
    tar -xf "$CACHE_DIR/fmt-src/$(basename "${url%% *}")" -C "$2" --strip-components=1
    return 0
  done
  die "no source called $1"
}

# ---------------------------------------------------------------- the four programs
# configure for the TV: static, small, without NLS or anything the programs here don't need.
conf() { CC="$B/bin/cc" AR="$B/bin/ar" RANLIB="$B/bin/ranlib" CFLAGS="-Os -ffunction-sections -fdata-sections" LDFLAGS="-static -Wl,--gc-sections" \
  ./configure --host="$HOST" --disable-shared --enable-static --disable-nls "$@" >configure.log 2>&1 || { tail -40 configure.log; die "configure failed in $(pwd)"; }; }
# make, showing the end of its log if it fails.
mk() { make -j "$JOBS" "$@" >make.log 2>&1 || { tail -40 make.log; die "make failed in $(pwd)"; }; }
# keep <built file> <name>: the program, stripped, into the output folder.
keep() { cp "$1" "$OUT_DIR/$2-$ARCH"; "$STRIP" "$OUT_DIR/$2-$ARCH"; log "$2-$ARCH: $(stat -c %s "$OUT_DIR/$2-$ARCH") bytes"; }

# sfdisk alone from util-linux, with libfdisk, libsmartcols and libuuid inside it.
build_sfdisk() {
  unpack util-linux "$B/util-linux" && cd "$B/util-linux"
  conf --disable-all-programs --enable-fdisks=check --enable-libfdisk --enable-libsmartcols --enable-libuuid --enable-libblkid \
    --enable-static-programs=sfdisk --without-ncurses --without-ncursesw --without-tinfo --without-readline --without-libmagic \
    --without-systemd --without-udev --without-python --without-cap-ng --without-econf --disable-liblastlog2 --disable-pylibmount
  mk sfdisk.static
  keep sfdisk.static sfdisk
}
# mkfs.exfat from exfatprogs.
build_exfat() {
  unpack exfatprogs "$B/exfatprogs" && cd "$B/exfatprogs"
  conf
  mk
  keep mkfs/mkfs.exfat mkfs.exfat
}
# mkntfs from ntfs-3g's ntfsprogs, without the FUSE driver, encryption or plugins.
build_ntfs() {
  unpack ntfs-3g "$B/ntfs-3g" && cd "$B/ntfs-3g"
  conf --disable-ntfs-3g --disable-plugins --disable-crypto --disable-mtab --disable-posix-acls --without-uuid --without-hd
  mk -C include
  mk -C libntfs-3g
  mk -C ntfsprogs mkntfs LDFLAGS="-all-static -Wl,--gc-sections"
  keep ntfsprogs/mkntfs mkntfs
}
# mkfs.fat from dosfstools, named mkfs.vfat as webOS names it.
build_vfat() {
  unpack dosfstools "$B/dosfstools" && cd "$B/dosfstools"
  conf --without-udev
  mk -C src mkfs.fat
  keep src/mkfs.fat mkfs.vfat
}

build_one() {
  ARCH="$1"; B="$WORK_DIR/$ARCH"
  arch_vars "$ARCH"
  make_wrapper "$B/bin"
  log "Building the formatting tools for $ARCH ($ZTARGET)"
  ( build_sfdisk ); ( build_exfat ); ( build_ntfs ); ( build_vfat )
  {
    echo "TiviBro's drive formatting tools for $ARCH ($ZTARGET, -mcpu=$ZCPU), built $(date -u +%Y-%m-%d)"
    echo "Statically linked with musl (MIT) by Zig $ZIG_VERSION; built by scripts/fmt/build.sh in https://github.com/ohmybahgosh/TiviBro"
    local s name url want
    for s in "${SOURCES[@]}"; do IFS='|' read -r name url want <<< "$s"; echo "$name (GPL): ${url%% *}  sha256 $want"; done
    echo "Programs: sfdisk (util-linux, GPL-2.0-or-later), mkfs.exfat (exfatprogs, GPL-2.0), mkntfs (ntfs-3g, GPL-2.0), mkfs.vfat (dosfstools, GPL-3.0)"
    echo "To rebuild: scripts/fmt/build.sh $ARCH"
  } > "$OUT_DIR/SOURCE-fmt-$ARCH.txt"
}

# ---------------------------------------------------------------- test on a disk image
qemu_for() { command -v "qemu-$1-static" || command -v "qemu-$1" || die "test needs qemu-user (qemu-$1)"; }
run_for() {   # run_for <arch> <program> <args...>: the built program, through qemu-user for ARM
  local arch="$1" p="$2"; shift 2
  case "$arch" in
    armv7) "$(qemu_for arm)" "$OUT_DIR/$p-armv7" "$@" ;;
    aarch64) "$(qemu_for aarch64)" "$OUT_DIR/$p-aarch64" "$@" ;;
    host) "$OUT_DIR/$p-host" "$@" ;;
  esac
}
test_one() {
  local arch="$1" fails=0 got img="$WORK_DIR/test-$1.img"
  ok() { if [ "$2" = 1 ]; then echo "PASS $arch: $1"; else echo "FAIL $arch: $1  ${3:-}"; fails=$((fails + 1)); fi; }
  command -v blkid >/dev/null || die "test needs blkid (util-linux)"
  rm -f "$img"; truncate -s 256M "$img"
  got="$(printf 'label: dos\nstart=2048, type=7\n' | run_for "$arch" sfdisk -q "$img" 2>&1 && run_for "$arch" sfdisk -d "$img" 2>&1)"
  ok "sfdisk writes one MBR partition" "$([[ "$got" == *'label: dos'* && "$got" == *'start=        2048'*'type=7'* ]] && echo 1)" "$got"
  got="$(printf 'label: gpt\nstart=2048, type=EBD0A0A2-B9E5-4433-87C0-68B6B72699C7\n' | run_for "$arch" sfdisk -q "$img" 2>&1 && run_for "$arch" sfdisk -d "$img" 2>&1)"
  ok "sfdisk writes one GPT partition" "$([[ "$got" == *'label: gpt'* && "$got" == *'EBD0A0A2-B9E5-4433-87C0-68B6B72699C7'* ]] && echo 1)" "$got"
  # Each file system on a file of its own, its label read back by the host's blkid.
  local f="$WORK_DIR/fs-$arch.img"
  rm -f "$f"; truncate -s 128M "$f"; got="$(run_for "$arch" mkfs.exfat -L TIVIBRO "$f" 2>&1)" || true
  ok "mkfs.exfat makes exFAT" "$([ "$(blkid -o value -s TYPE "$f")" = exfat ] && [ "$(blkid -o value -s LABEL "$f")" = TIVIBRO ] && echo 1)" "$got"
  rm -f "$f"; truncate -s 128M "$f"; got="$(run_for "$arch" mkntfs -Q -F -L TIVIBRO "$f" 2>&1)" || true
  ok "mkntfs makes NTFS" "$([ "$(blkid -o value -s TYPE "$f")" = ntfs ] && [ "$(blkid -o value -s LABEL "$f")" = TIVIBRO ] && echo 1)" "$got"
  rm -f "$f"; truncate -s 128M "$f"; got="$(run_for "$arch" mkfs.vfat -F 32 -n TIVIBRO "$f" 2>&1)" || true
  ok "mkfs.vfat makes FAT32" "$([ "$(blkid -o value -s TYPE "$f")" = vfat ] && [ "$(blkid -o value -s LABEL "$f")" = TIVIBRO ] && echo 1)" "$got"
  rm -f "$img" "$f"
  return "$fails"
}

install_zig
fetch_sources
if [ "$MODE" = build ]; then
  for a in "${ARCHES[@]}"; do build_one "$a"; done
else
  for a in "${ARCHES[@]}"; do for p in "${PROGRAMS[@]}"; do [ -x "$OUT_DIR/$p-$a" ] || { build_one "$a"; break; }; done; done
  total=0
  for a in "${ARCHES[@]}"; do test_one "$a" || total=$((total + $?)); done
  [ "$total" = 0 ] && echo "all formatting tool checks passed" || die "$total formatting tool checks failed"
fi
