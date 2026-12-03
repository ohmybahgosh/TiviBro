#!/bin/sh
# DTS and Dolby TrueHD on a rooted LG TV (Settings > Audio and subtitles), run as root by the helper through the
# Homebrew Channel.  The work is the DTS Restore Plus project's (github.com/josippapez/dts_restore_plus, LGPL-2.1),
# carried unchanged: its install.sh checks that this TV's firmware is one it was verified on, stages its GStreamer
# plugins under /var/lib/webosbrew and binds them over LG's at every start; its uninstall.sh undoes all of it.
# TiviBro only unpacks its package, runs those two scripts in the background and reports what they said.
#
#   unpack <tgz> <dir>   the package into <dir> (its restore/ folder)     check <dir>   its read-only firmware check
#   install <dir>        turn it on (background)                           remove <dir>  turn it off (background)
#   status               state=on|off|busy, by=tivibro|other|, last=<what the last run said>
R="${TIVIBRO_SP_ROOT:-}"          # tests: everything under a folder of their own
HOOK=$R/var/lib/webosbrew/init.d/restore_dts25
MOUNTS=${TIVIBRO_SP_MOUNTS:-/proc/mounts}
MARK=$R/var/lib/webosbrew/tivibro-soundpack     # TiviBro turned it on (not the DTS Enabler app)
PIDFILE=$R/tmp/tivibro-soundpack.pid
OUT=$R/tmp/tivibro-soundpack.out
LAST=$R/var/lib/webosbrew/tivibro-soundpack.last

busy() { [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; }
# Its plugins are live: the boot hook is linked and LG's libgstlibav has theirs bound over it.
live() { { [ -e "$HOOK" ] || [ -L "$HOOK" ]; } && grep -q ' /usr/lib/gstreamer-1.0/libgstlibav.so ' "$MOUNTS" 2>/dev/null; }
pkg() { [ -f "$1/restore/install.sh" ] && [ -f "$1/restore/uninstall.sh" ] || { echo "failed: the package isn't unpacked"; exit 1; }; }

# Run install.sh or uninstall.sh in the background; its last APPLIED=, REFUSED= or the removal is kept in $LAST.
background() {
  busy && { echo "state=busy"; exit 0; }
  (
    if [ "$1" = install ]; then
      (cd "$2/restore" && sh install.sh) > "$OUT" 2>&1
      r=$(grep -E '^(APPLIED|REFUSED)=' "$OUT" | tail -1)
      [ -n "$r" ] || r="FAILED=$(tail -1 "$OUT" | tr -d '\r' | cut -c1-160)"
      # Their newer release (webos25-2.86.8) ends with "install complete" and no APPLIED= line: on is on.  Without the
      # mark, Settings took it for another app's and wouldn't turn it off (Bob's C2, Dec 2).
      case "$r" in FAILED=*) live && r="APPLIED=${r#FAILED=}" ;; esac
      case "$r" in APPLIED=*) : > "$MARK" ;; esac
    else
      (cd "$2/restore" && sh uninstall.sh) > "$OUT" 2>&1
      r="REMOVED=$(live && echo still-on || echo off)"
      live || rm -f "$MARK"
    fi
    echo "$r" > "$LAST"
    rm -f "$PIDFILE"
  ) > /dev/null 2>&1 &
  echo $! > "$PIDFILE"         # the background run's own pid ($$ in a subshell is this script's)
  echo "state=busy"
}

case "$1" in
unpack)
  [ -f "$2" ] && [ -n "$3" ] || { echo "failed: usage"; exit 2; }
  rm -rf "$3" && mkdir -p "$3" && tar xzf "$2" -C "$3" 2>/dev/null || { echo "failed: could not unpack"; exit 1; }
  pkg "$3"; echo unpacked
  ;;
check)
  pkg "$2"
  (cd "$2/restore" && W25_CHECK=1 sh init_dts25.sh) 2>/dev/null | grep -E '^(VERDICT|REASON|LABEL|CANFORCE|LOADER)='
  ;;
install) pkg "$2"; background install "$2" ;;
remove)
  pkg "$2"
  # Turned on by the DTS Enabler app, not TiviBro: that app turns it off, so the two never disagree.
  live && [ ! -f "$MARK" ] && { echo "failed: turned on by another app"; exit 1; }
  background remove "$2"
  ;;
status)
  if busy; then s=busy; elif live; then s=on; else s=off; fi
  by=""; live && { [ -f "$MARK" ] && by=tivibro || by=other; }
  echo "state=$s"; echo "by=$by"; echo "last=$(cat "$LAST" 2>/dev/null)"
  ;;
*) echo "usage: $0 unpack <tgz> <dir> | check <dir> | install <dir> | remove <dir> | status"; exit 2 ;;
esac
