#!/bin/sh
# WEBOS-USB-AUDIO: turn on LG's hidden USB sound output on a rooted LG TV.
#
# webOS has a complete "USB headset and USB speaker" sound output (Settings
# > Sound > Sound Out > Use Wired Speaker > USB Device), with automatic
# switching, volume buttons and lip sync, that LG turns on only for the
# 42" OLED Flex.  The sound daemon (audiod) offers it when configd's
# profile.list holds "usbSoundOutput".  This adds that one name, through
# LG's own setConfigs, and nothing else:
#
#   1. It checks first: audiod knows the name, the usb_speaker output is in
#      audiod's config, the kernel has USB audio (built in, or LG's own
#      module, which it loads), and configd answers with a list.
#   2. It reads the live list and writes it back with "usbSoundOutput"
#      added, every other entry kept as it was.  audiod picks it up at
#      once: nothing restarts and nothing playing stops.
#   3. configd saves every setConfigs as a user override in
#      /var/preferences/configd_factory_db.json, which would hold the list
#      forever, even after a firmware update changes LG's own list.  So right
#      after, it takes its one entry out of that file again (backed up,
#      checked, only when the value is exactly what it wrote).  The name then
#      lives in memory only, and the startup hook adds it at every start.  A
#      start without the hook, or removing the app, leaves a stock TV.
#
# webOS 26 moved the switch: audiod there reads audioRenderer's
# enableUsbSoundOutput from systemprofile instead (LG turns it on in the
# OLED Flex's layer, as configd did before).  systemprofile merges the JSON
# files in /var/webos-profile/override into what it answers, but it also
# saves the merged result in that folder, so a file left there stays on.
# So on webOS 26 this copies /var/webos-profile into RAM, adds its one
# override file to the copy, mounts the copy over the folder and asks
# systemprofile to rescan.  Nothing in /var/webos-profile itself changes:
# "off" unmounts it, and a start without the hook is a stock TV.  It's found
# by what audiod reads, not by the webOS version.
#
# It never writes a system partition, restarts a service or kills a
# process.  The only thing it mounts is that RAM copy, on webOS 26.  It never switches the sound to the USB device
# by itself ("use" does, when asked).  "off" puts the sound back to the
# output it had before, first, so nobody is left in silence.
#
# Runs as root under busybox sh, from the TV app (through the Homebrew
# Channel's exec service), from its startup hook, or over SSH.  TiviBro can
# turn the same thing on: the two share the state folder and the hook, and
# each one's "off" only removes its own line in "owners".
#
# Usage: sh usb-audio.sh COMMAND
#   status [--json]   supported?  on?  who turned it on?  the USB device, the
#                     sound output, the last start
#   check [--json]    read-only: would "on" work on this TV, and why not
#   on                turn on now and at every start (adds the startup hook)
#   off               sound back to the previous output, then turn off and
#                     remove the hook (kept on while another app wants it)
#   use               switch the sound to the plugged-in USB device now
#   test [left|right] a 3 second tone through the current sound output
#   report            a short report for asking for help
#   update-check [LANG] | update-install | update-status | changes [VERSION]
#                     a newer USB Audio from GitHub, checked against the
#                     release key before the Homebrew Channel installs it
#   apply             what the startup hook runs
#   watch             runs in the background while it's on: after the USB
#                     device is unplugged, puts back the output you had
#                     before when LG picks plain TV Speaker instead
#   version
#
#   on and off take --owner APP_ID (another app sharing the switch).
#
# Paths can be moved under UA_ROOT for the tests.

VERSION="1.0.4"
R="${UA_ROOT:-}"
HERE=$(cd "$(dirname "$0")" && pwd)
SELF="$HERE/usb-audio.sh"
HELPER="$HERE/ua.js"
APP_ID=org.ohmybahgosh.usbaudio
APPS="$R/media/developer/apps/usr/palm/applications"
APP_DIR="$APPS/$APP_ID"
# The Homebrew Channel, which runs this.  Its app being there shows the
# apps' storage is mounted.
HBC_APP="$APPS/org.webosbrew.hbchannel"

# Shared with TiviBro (the contract in the README):
#   owners       one line per app that wants it on ("ssh" when turned on over SSH)
#   added        there when one of them added usbSoundOutput (LG's own is never removed)
#   prev-output  the last Sound Out that wasn't the USB device
DATA="$R/var/lib/webosbrew/usb-audio"
OWNERS="$DATA/owners"
ADDED="$DATA/added"
PREV="$DATA/prev-output"
# Every change, newest last: "DATE WHAT OLD-VALUE"
LOG="$DATA/log"
# The last start's result, one line
LAST="$DATA/last-apply"
BACKUPS="$DATA/backups"
KEEP_BACKUPS="${UA_KEEP_BACKUPS:-3}"
# The startup hook: the Homebrew Channel runs init.d with run-parts
HOOK="$R/var/lib/webosbrew/init.d/50-usb-audio"
# Per-start files, in RAM, in a folder only root can write
RUN="$R/tmp/usb-audio"
# Updating this app: the last check, the install's state and log
UPD="$RUN/self-update"
RELEASES="${UA_RELEASE_BASE:-https://github.com/ohmybahgosh/WEBOS-USB-AUDIO/releases}"

# configd's saved user overrides
DB="$R/var/preferences/configd_factory_db.json"
AUDIOD="$R/usr/sbin/audiod"
OUT_CONF="$R/etc/palm/audiod/audiod_sound_output_config.json"
SYS_MOD="$R/sys/module/snd_usb_audio"
ASOUND="$R/proc/asound"
OS_INFO="$R/var/run/nyx/os_info.json"
LUNA="${UA_LUNA:-luna-send}"
NODE="${UA_NODE:-}"
MODPROBE="${UA_MODPROBE:-modprobe}"
PAPLAY="${UA_PAPLAY:-paplay}"
NYX="${UA_NYX:-nyx-cmd}"
UNAME="${UA_UNAME:-uname}"
# Seconds the startup hook waits for configd, at most
WAIT="${UA_WAIT:-20}"
# The unplug watcher: its PID, and how many times it reconnects at most
WATCH_PID="$RUN/watch.pid"
WATCH_TRIES="${UA_WATCH_TRIES:-5}"
GONE_WAIT="${UA_GONE_WAIT:-5}"

FLAG=usbSoundOutput
CFG=luna://com.webos.service.config
# webOS 26: systemprofile's override, on a RAM copy of its folder
SPROF=luna://com.webos.service.systemprofile
SP_DIR="$R/var/webos-profile"
SP_RAM="$RUN/webos-profile"
SP_SRC=usb-audio-profile
SP_FILE=override/usb-audio_profile.json
SP_VALUE='{"audioRenderer":{"enableUsbSoundOutput":true}}'
MOUNTS="$R/proc/mounts"
MOUNT="${UA_MOUNT:-mount}"
UMOUNT="${UA_UMOUNT:-umount}"
SET=luna://com.webos.service.settings

# ------------------------------------------------------------- helpers

# UA_FAKE_ROOT lets the tests run as a normal user
is_root() { [ "${UA_FAKE_ROOT:-}" = 1 ] || [ "$(id -u)" = 0 ]; }

say() { printf '%s\n' "$*"; }
die() { say "$*" >&2; exit 1; }
now() { date +%s; }
stamp() { date '+%Y-%m-%d %H:%M:%S'; }
# luna-send reads its input, so give it none: from a pipe it would eat it
luna() { "$LUNA" "$@" < /dev/null; }
ok_answer() { case "$1" in *'"returnValue":true'*|*'"returnValue": true'*) return 0 ;; esac; return 1; }

js() {
    printf '"%s"' "$(printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g' | tr -d '\000-\010\013-\037' | tr '\t\n' '  ')"
}
jb() { if [ -n "$1" ]; then printf true; else printf false; fi; }
jn() { case "$1" in ''|*[!0-9]*) printf 0 ;; *) printf '%s' "$1" ;; esac; }
# Lines as a JSON array of strings
jl() {
    _jl='' _jf=''
    _old_ifs=$IFS
    IFS='
'
    for _x in $1; do [ -n "$_x" ] && { _jl="$_jl$_jf$(js "$_x")"; _jf=,; }; done
    IFS=$_old_ifs
    printf '[%s]' "$_jl"
}

secure_run() {
    if [ -L "$RUN" ] || { [ -e "$RUN" ] && [ ! -d "$RUN" ]; }; then
        mv -f "$RUN" "$RUN.bad.$$" 2>/dev/null || rm -f "$RUN"
    fi
    if [ -d "$RUN" ] && [ "$(stat -c %u "$RUN" 2>/dev/null)" != "$(id -u)" ]; then
        mv -f "$RUN" "$RUN.bad.$$" 2>/dev/null
    fi
    mkdir -p "$RUN" && chmod 700 "$RUN"
}
secure_data() {
    [ -L "$DATA" ] && die "$DATA is a link, not a folder.  Nothing was changed."
    mkdir -p "$DATA" && chmod 755 "$DATA"
}

# write_file FILE VALUE: a new file, checked, then moved over the old one
write_file() {
    mkdir -p "${1%/*}" || return 1
    printf '%s\n' "$2" > "$1.new" 2>/dev/null && [ "$(cat "$1.new" 2>/dev/null)" = "$2" ] && mv -f "$1.new" "$1" && return 0
    rm -f "$1.new"
    return 1
}

log_change() {
    secure_data
    printf '%s %s %s\n' "$(stamp)" "$1" "${2:-}" >> "$LOG"
}

find_node() {
    [ -n "$NODE" ] && { say "$NODE"; return 0; }
    for _n in /usr/bin/node /usr/local/bin/node; do
        [ -x "$R$_n" ] && { say "$R$_n"; return 0; }
    done
    command -v node 2>/dev/null
}
helper() {
    _hn=$(find_node)
    [ -n "$_hn" ] || return 2
    "$_hn" "$HELPER" "$@"
}

has_line() { printf '%s\n' "$1" | grep -qx -- "$2"; }
# Lines that aren't empty
lines() { printf '%s\n' "$1" | grep -v '^$'; }

# MODE: where this TV's audiod reads the switch.  configd's profile.list
# (webOS 22 to 25), or systemprofile's audioRenderer (webOS 26)
mode() {
    if grep -q enableUsbSoundOutput "$AUDIOD" 2>/dev/null; then MODE=profile; else MODE=configd; fi
}

# ------------------------------------------------------------- systemprofile (webOS 26)
#
# LIVE and STOCK are kept as "lists" here too: they hold the name when the
# switch is on, so everything else reads them the same way.

# sp_live: LIVE from systemprofile; fails without an audioRenderer profile
sp_live() {
    LIVE=''
    _pa=$(luna -n 1 "$SPROF/getProfiles" '{"names":["audioRenderer"]}' 2>/dev/null | tr -d ' \t\r\n')
    ok_answer "$_pa" || return 1
    case "$_pa" in *'"audioRenderer":{'*) ;; *) return 1 ;; esac
    case "$_pa" in *'"enableUsbSoundOutput":true'*) LIVE=$FLAG ;; esac
    return 0
}
sp_mounted() { awk -v s="$SP_SRC" -v d="$SP_DIR" '$1 == s && $2 == d { f = 1 } END { exit !f }' "$MOUNTS" 2>/dev/null; }
sp_rescan() { luna -n 1 "$SPROF/debug/rescan" '{}' >/dev/null 2>&1; }
# sp_wait WANT: systemprofile answers on (1) or off (empty), within 5 seconds
sp_wait() {
    _pw=0
    while :; do
        sp_live && [ "$(jb "$LIVE")" = "$(jb "$1")" ] && return 0
        [ "$_pw" -ge "${UA_SP_WAIT:-5}" ] && return 1
        sleep 1
        _pw=$((_pw + 1))
    done
}
# Every mount of the copy goes: the TV's mounts are shared, so it also shows
# in the apps' sandboxes, and systemprofile keeps the folder open (lazy)
sp_unmount() {
    awk -v s="$SP_SRC" '$1 == s { print length($2), $2 }' "$MOUNTS" 2>/dev/null | sort -rn | cut -d ' ' -f 2- |
        while read -r _m; do "$UMOUNT" -l "$_m" 2>/dev/null; done
    rmdir "$SP_RAM" 2>/dev/null
    ! awk -v s="$SP_SRC" '$1 == s { f = 1 } END { exit !f }' "$MOUNTS" 2>/dev/null
}
sp_on() {
    if ! sp_mounted; then
        [ -d "$SP_DIR" ] && [ ! -L "$SP_DIR" ] || return 1
        secure_run
        mkdir -p "$SP_RAM" || return 1
        "$MOUNT" -t tmpfs -o size=8m,mode=0755 "$SP_SRC" "$SP_RAM" || { rmdir "$SP_RAM" 2>/dev/null; return 1; }
        if ! cp -a "$SP_DIR/." "$SP_RAM/" || ! mkdir -p "$SP_RAM/override" \
            || ! write_file "$SP_RAM/$SP_FILE" "$SP_VALUE" || ! "$MOUNT" -o bind "$SP_RAM" "$SP_DIR"; then
            sp_unmount
            return 1
        fi
        log_change profile-mounted "$SP_DIR"
    fi
    sp_rescan
    sp_wait 1 && return 0
    # systemprofile didn't take it: leave the TV as it was
    sp_unmount && sp_rescan
    return 1
}
sp_off() {
    sp_mounted || return 0
    sp_unmount || return 1
    log_change profile-unmounted "$SP_DIR"
    sp_rescan
    sp_wait ''
}

# ------------------------------------------------------------- configd

# LIVE: what every service sees now, one name per line
live_get() {
    [ "$MODE" = profile ] && { sp_live; return; }
    _la=$(luna -n 1 "$CFG/getConfigs" '{"configNames":["profile.list"]}' 2>/dev/null)
    LIVE=$(printf '%s' "$_la" | helper list 2>/dev/null)
}
# STOCK: what LG ships, from the last layer that sets it (no user override)
stock_get() {
    if [ "$MODE" = profile ]; then
        # With the copy mounted, LG's own value is the one under it: off,
        # since "on" stops when LG turns it on
        if sp_mounted; then STOCK=''; return 0; fi
        _sl=$LIVE
        sp_live || return 1
        STOCK=$LIVE LIVE=$_sl
        return 0
    fi
    _sa=$(luna -n 1 "$CFG/fullDump" '{}' 2>/dev/null)
    _so=$(printf '%s' "$_sa" | helper stock 2>/dev/null)
    _sr=$?
    [ $_sr = 0 ] || return $_sr
    STOCK=$(printf '%s\n' "$_so" | awk 'NR > 1')
}
# configd_up: answers within WAIT seconds (only the startup hook waits)
configd_up() {
    _cw=0
    while :; do
        live_get && return 0
        [ "$_cw" -ge "${1:-0}" ] && return 1
        sleep 1
        _cw=$((_cw + 1))
    done
}
# list_set LINES: write the whole list, read it back
list_set() {
    if [ "$MODE" = profile ]; then
        if has_line "$1" "$FLAG"; then sp_on; else sp_off; fi || return 1
        live_get
        return 0
    fi
    _lj=$(lines "$1" | helper array) || return 1
    _ls=$(luna -n 1 "$CFG/setConfigs" "{\"configs\":{\"profile.list\":$_lj}}" 2>/dev/null)
    ok_answer "$_ls" || return 1
    _want=$(lines "$1")
    live_get || return 1
    [ "$(lines "$LIVE")" = "$_want" ]
}
with_flag() { lines "$1"; has_line "$1" "$FLAG" || say "$FLAG"; }
without_flag() { lines "$1" | grep -vx -- "$FLAG"; }

# The saved override: OVR is none, ours (stock, or stock plus the name),
# other (someone else's value), nofile or bad
override_state() {
    OVR=nofile
    [ "$MODE" = profile ] && { OVR=none; return 0; }
    [ -f "$DB" ] || return 0
    _oo=$(helper override "$DB" 2>/dev/null) || { OVR=bad; return 0; }
    case "$_oo" in
        none) OVR=none; return 0 ;;
    esac
    _ov=$(printf '%s\n' "$_oo" | awk 'NR == 2')
    _o1=$(with_flag "$STOCK" | helper array 2>/dev/null)
    _o2=$(lines "$STOCK" | helper array 2>/dev/null)
    if [ "$_ov" = "$_o1" ] || [ "$_ov" = "$_o2" ]; then OVR=ours; else OVR=other; fi
}

backup_db() {
    [ "$MODE" = profile ] && return 0
    [ -f "$DB" ] || return 0
    secure_data
    mkdir -p "$BACKUPS" || return 1
    _bn="$BACKUPS/configd_factory_db.$(now).$1.json"
    cp -p "$DB" "$_bn" || return 1
    cmp -s "$DB" "$_bn" || return 1
    # Keep the newest few (the names sort by time)
    _bc=0
    for _b in "$BACKUPS"/configd_factory_db.*; do [ -f "$_b" ] && _bc=$((_bc + 1)); done
    for _b in "$BACKUPS"/configd_factory_db.*; do
        [ "$_bc" -le "$KEEP_BACKUPS" ] && break
        [ -f "$_b" ] && rm -f "$_b" && _bc=$((_bc - 1))
    done
    return 0
}

# clean_override: take this app's profile.list out of configd's saved file,
# only when it's stock (+ the name).  CLEAN says what happened.
clean_override() {
    CLEAN=nofile
    [ "$MODE" = profile ] && return 0
    [ -f "$DB" ] || return 0
    secure_run
    cp -p "$DB" "$RUN/db.read" || { CLEAN=error; return 1; }
    _c1=$(with_flag "$STOCK" | helper array) || { CLEAN=error; return 1; }
    _c2=$(lines "$STOCK" | helper array) || { CLEAN=error; return 1; }
    rm -f "$DB.new"
    _cr=$(helper clean "$RUN/db.read" "$DB.new" "$_c1" "$_c2" 2>"$RUN/clean.err")
    # The copy is only for comparing: compared below, then not kept
    case "$_cr" in
        absent) CLEAN=absent; rm -f "$DB.new" "$RUN/db.read"; return 0 ;;
        other) CLEAN=other; rm -f "$DB.new" "$RUN/db.read"; return 0 ;;
        cleaned) ;;
        *) CLEAN=error; rm -f "$DB.new" "$RUN/db.read"; return 1 ;;
    esac
    # configd rewrites the file whenever any app saves a setting: if it
    # changed while we looked, leave it, and the next start tries again
    if ! cmp -s "$DB" "$RUN/db.read"; then CLEAN=busy; rm -f "$DB.new" "$RUN/db.read"; return 1; fi
    rm -f "$RUN/db.read"
    chmod "$(stat -c %a "$DB" 2>/dev/null || echo 644)" "$DB.new" 2>/dev/null
    backup_db clean || { CLEAN=error; rm -f "$DB.new"; return 1; }
    mv -f "$DB.new" "$DB" || { CLEAN=error; rm -f "$DB.new"; return 1; }
    log_change override-cleaned "$(lines "$LIVE" | tr '\n' ,)"
    CLEAN=cleaned
}

# ------------------------------------------------------------- sound out

sound_get() {
    _sg=$(luna -n 1 "$SET/getSystemSettings" '{"category":"sound","keys":["soundOutput"]}' 2>/dev/null | tr -d '\n')
    printf '%s' "$_sg" | sed -n 's/.*"soundOutput"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | awk 'NR == 1'
}
sound_set() {
    _ss=$(luna -n 1 "$SET/setSystemSettings" "{\"category\":\"sound\",\"settings\":{\"soundOutput\":\"$1\"}}" 2>/dev/null)
    ok_answer "$_ss" || return 1
    _st=0
    while [ "$_st" -lt 5 ]; do
        [ "$(sound_get)" = "$1" ] && return 0
        sleep 1
        _st=$((_st + 1))
    done
    return 1
}
is_usb() { case "$1" in *usb*) return 0 ;; esac; return 1; }
# Remember the output to go back to, when it isn't the USB device
note_prev() {
    _np=$(sound_get)
    [ -n "$_np" ] || return 0
    is_usb "$_np" && return 0
    [ "$(cat "$PREV" 2>/dev/null)" = "$_np" ] && return 0
    secure_data
    write_file "$PREV" "$_np"
}

# ------------------------------------------------------------- the device

# DEV_CARD, DEV_NAME, DEV_CH, DEV_RATES, DEV_PLAYING for the first USB card
device() {
    DEV_CARD='' DEV_NAME='' DEV_CH='' DEV_RATES='' DEV_PLAYING=''
    [ -f "$ASOUND/cards" ] || return 1
    _dv=$(awk '/USB-Audio/ { n = $1; sub(/.*USB-Audio - /, ""); print n; print; exit }' "$ASOUND/cards")
    [ -n "$_dv" ] || return 1
    DEV_CARD=$(printf '%s\n' "$_dv" | awk 'NR == 1')
    DEV_NAME=$(printf '%s\n' "$_dv" | awk 'NR == 2')
    _cd="$ASOUND/card$DEV_CARD"
    if [ -f "$_cd/stream0" ]; then
        DEV_CH=$(awk '/^Playback:/ { p = 1; next } /^Capture:/ { p = 0 } p && /Channels:/ && !c { c = $2 } END { print c }' "$_cd/stream0")
        DEV_RATES=$(awk '/^Playback:/ { p = 1; next } /^Capture:/ { p = 0 } p && /Rates:/ && !r { sub(/.*Rates:[ \t]*/, ""); r = $0 } END { print r }' "$_cd/stream0")
    fi
    grep -q RUNNING "$_cd/pcm0p/sub0/status" 2>/dev/null && DEV_PLAYING=1
    return 0
}

# ------------------------------------------------------------- the checks

kernel_mod() {
    _kr=$("$UNAME" -r 2>/dev/null)
    [ -n "$_kr" ] || return 1
    for _kd in "$R/lib/modules/$_kr" "$R/usr/lib/modules/$_kr"; do
        [ -d "$_kd" ] || continue
        _kf=$(find "$_kd" -name 'snd-usb-audio.ko*' 2>/dev/null | awk 'NR == 1')
        [ -n "$_kf" ] && { say "$_kf"; return 0; }
    done
    return 1
}
kernel_state() {
    if [ -d "$SYS_MOD" ]; then KERNEL=ready
    elif kernel_mod >/dev/null; then KERNEL=module
    else KERNEL=none
    fi
}
# Load LG's own module, never another one
kernel_load() {
    kernel_state
    [ "$KERNEL" = module ] || return 0
    "$MODPROBE" snd_usb_audio >/dev/null 2>&1
    if [ ! -d "$SYS_MOD" ]; then
        _km=$(kernel_mod) && insmod "$_km" >/dev/null 2>&1
    fi
    [ -d "$SYS_MOD" ] && log_change module-loaded snd_usb_audio
    [ -d "$SYS_MOD" ]
}

# check_all: FAILS holds one code per line, STATE what "on" would do
check_all() {
    FAILS=''
    _fail() { FAILS="$FAILS$1
"; }
    is_root || _fail root
    if [ -z "$(find_node)" ]; then _fail node; fi
    grep -q "$FLAG" "$AUDIOD" 2>/dev/null || _fail audiod
    grep -q '"usb_speaker"' "$OUT_CONF" 2>/dev/null || _fail output
    kernel_state
    [ "$KERNEL" = none ] && _fail kernel
    LIVE='' STOCK='' LIVE_OK='' STOCK_OK=''
    if [ -n "$(find_node)" ]; then
        if [ "$MODE" = profile ]; then
            if live_get; then LIVE_OK=1; else _fail profile; fi
            if stock_get; then STOCK_OK=1; fi
        else
            if live_get; then LIVE_OK=1; else _fail list; fi
            if stock_get; then STOCK_OK=1; else _fail stock; fi
        fi
    fi
    FAILS=$(lines "$FAILS")
    [ -z "$FAILS" ]
}
why() {
    case "$1" in
        root) say "It isn't running as root.  Root through the Homebrew Channel is needed." ;;
        node) say "This TV has no node, which it needs to read and write configd's settings safely." ;;
        audiod) say "This TV's sound daemon (audiod) doesn't know the USB sound output." ;;
        output) say "This TV's audiod config has no usb_speaker output." ;;
        kernel) say "This TV's kernel has no USB audio driver, and LG didn't ship one as a module." ;;
        list) say "configd didn't answer with profile.list as a list of names." ;;
        stock) say "configd's layers don't say what LG ships in profile.list." ;;
        profile) say "systemprofile didn't answer with the audioRenderer profile (webOS 26)." ;;
        *) say "$1" ;;
    esac
}

# ------------------------------------------------------------- owners

owners() { grep -v '^$' "$OWNERS" 2>/dev/null; }
owner_add() {
    has_line "$(owners)" "$1" && return 0
    secure_data
    { owners; say "$1"; } > "$OWNERS.new" && mv -f "$OWNERS.new" "$OWNERS"
}
owner_del() {
    [ -f "$OWNERS" ] || return 0
    { owners | grep -vx -- "$1"; } > "$OWNERS.new"
    mv -f "$OWNERS.new" "$OWNERS"
}
# Who's asking: this app (run from its folder), --owner, or SSH
default_owner() {
    case "$HERE" in "$APP_DIR"/*|"$APP_DIR") say "$APP_ID" ;; *) say ssh ;; esac
}

# An app folder gone is an uninstall only when the apps' storage is there
# (the Homebrew Channel's app is), the app isn't being updated, and it's
# still gone a few seconds later.  "ssh" is never gone.
app_gone() {
    [ "$1" = ssh ] && return 1
    case "$1" in ''|*/*|.*) return 1 ;; esac
    if [ -f "$DATA/updating.$1" ]; then
        _ui=$(cat "$DATA/updating.$1" 2>/dev/null)
        case "$_ui" in ''|*[!0-9]*) _ui=0 ;; esac
        [ $(($(now) - _ui)) -lt 900 ] && return 1
    fi
    [ -f "$APPS/$1/appinfo.json" ] && return 1
    [ -f "$HBC_APP/appinfo.json" ] || return 1
    sleep "$GONE_WAIT"
    [ ! -f "$APPS/$1/appinfo.json" ] && [ -f "$HBC_APP/appinfo.json" ]
}

# ------------------------------------------------------------- the hook

hook_install() {
    secure_data
    # At a start it runs from the copies here, so it works without the app
    if ! [ "$SELF" -ef "$DATA/usb-audio.sh" ]; then
        cp "$SELF" "$DATA/usb-audio.sh.new" && mv -f "$DATA/usb-audio.sh.new" "$DATA/usb-audio.sh" || return 1
        cp "$HELPER" "$DATA/ua.js.new" && mv -f "$DATA/ua.js.new" "$DATA/ua.js" || return 1
    fi
    mkdir -p "${HOOK%/*}" || return 1
    cat > "$HOOK.new" <<EOF
#!/bin/sh
# Added by USB Audio (or TiviBro): turns on LG's USB sound output at every start.
# Turn it off in the app, or: sh /var/lib/webosbrew/usb-audio/usb-audio.sh off
S=/var/lib/webosbrew/usb-audio/usb-audio.sh
[ -f "\$S" ] && (sh "\$S" apply < /dev/null > /var/lib/webosbrew/usb-audio/boot.log 2>&1 &)
exit 0
EOF
    chmod 755 "$HOOK.new" && mv -f "$HOOK.new" "$HOOK"
}
hook_remove() { rm -f "$HOOK"; }

ver_of() { sed -n 's/^VERSION="\([^"]*\)".*/\1/p' "$1" 2>/dev/null | awk 'NR == 1'; }
# A >= B, for dotted numbers
ver_ge() {
    awk -v a="$1" -v b="$2" 'BEGIN { n = split(a, x, "."); m = split(b, y, "."); if (m > n) n = m
        for (i = 1; i <= n; i++) { if (x[i] + 0 > y[i] + 0) exit 0; if (x[i] + 0 < y[i] + 0) exit 1 } exit 0 }'
}
# Apps that carry this script and share the switch (the contract in
# docs/shared-switch.md): USB Audio and TiviBro
SHARERS="$APP_ID app.tivibro.tv"

# After an app update, the copy the hook runs gets the newest script any
# sharing app carries, so whichever app was updated last brings its fixes
refresh_copy() {
    [ -f "$DATA/usb-audio.sh" ] || return 0
    _best=$DATA/usb-audio.sh
    for _sa in $SHARERS; do
        _ac="$APPS/$_sa/assets/usb-audio.sh"
        [ -f "$_ac" ] && [ -f "${_ac%/*}/ua.js" ] || continue
        [ "$_ac" -ef "$_best" ] && continue
        cmp -s "$_ac" "$_best" && continue
        ver_ge "$(ver_of "$_ac")" "$(ver_of "$_best")" && _best=$_ac
    done
    [ "$_best" = "$DATA/usb-audio.sh" ] && return 0
    if ! cp "$_best" "$DATA/usb-audio.sh.new" || ! cp "${_best%/*}/ua.js" "$DATA/ua.js.new"; then
        rm -f "$DATA/usb-audio.sh.new" "$DATA/ua.js.new"
        return 0
    fi
    mv -f "$DATA/ua.js.new" "$DATA/ua.js" && mv -f "$DATA/usb-audio.sh.new" "$DATA/usb-audio.sh"
    log_change copy-refreshed "$(ver_of "$DATA/usb-audio.sh")"
    return 0
}

# ------------------------------------------------------------- the unplug watcher
#
# Unplugging the USB device makes LG switch Sound Out back by itself, but
# not always to the output you had: on the C2 it picked plain TV Speaker
# where TV Speaker + HDMI(ARC) had been, so a soundbar went quiet.  While USB
# sound is on, a watcher follows LG's Sound Out setting (a luna subscription,
# so nothing is polled) and:
#   - after a switch away from USB with the USB device gone, puts back the
#     output you had before, if LG picked a different one
#   - after any other switch to a non-USB output (you changed it), remembers
#     that as the one to go back to
# It never switches to the USB device: LG does that when one is plugged in,
# and "use" when asked.

# sound_event OLD NEW: one Sound Out change
sound_event() {
    _so=$1 _sn=$2
    [ -n "$_sn" ] && [ "$_so" != "$_sn" ] || return 0
    # Turned off since (the folder is gone): nothing to remember
    [ -n "$(owners)" ] || return 0
    is_usb "$_sn" && return 0
    if is_usb "$_so"; then
        # Away from USB: unplugged, or chosen by hand with it still plugged in.
        # The device leaves /proc/asound about when LG switches.
        _sw=0
        while device && [ "$_sw" -lt "${UA_UNPLUG_WAIT:-3}" ]; do sleep 1; _sw=$((_sw + 1)); done
        if device; then write_file "$PREV" "$_sn"; return 0; fi
        _sp=$(cat "$PREV" 2>/dev/null)
        if [ -n "$_sp" ] && ! is_usb "$_sp" && [ "$_sp" != "$_sn" ] && [ "$(sound_get)" = "$_sn" ]; then
            if sound_set "$_sp"; then log_change sound-restored "$_sn -> $_sp"
            else log_change sound-restore-failed "$_sn -> $_sp"; fi
        fi
        return 0
    fi
    write_file "$PREV" "$_sn"
}

watch_pid() {
    _wp=$(cat "$WATCH_PID" 2>/dev/null)
    case "$_wp" in ''|*[!0-9]*) return 1 ;; esac
    kill -0 "$_wp" 2>/dev/null || return 1
    case "$(cut -d ' ' -f 3 "/proc/$_wp/stat" 2>/dev/null)" in Z) return 1 ;; esac
    say "$_wp"
}
watch_start() {
    [ -n "${UA_NOWATCH:-}" ] && return 0
    watch_pid >/dev/null && return 0
    secure_run
    _ws="$DATA/usb-audio.sh"
    [ -f "$_ws" ] || _ws=$SELF
    if command -v setsid >/dev/null 2>&1; then
        setsid sh "$_ws" watch < /dev/null > "$RUN/watch.log" 2>&1 &
    else
        sh "$_ws" watch < /dev/null > "$RUN/watch.log" 2>&1 &
    fi
    return 0
}
watch_stop() {
    _wp=$(watch_pid) || { rm -f "$WATCH_PID"; return 0; }
    _wl=$(cat "$RUN/watch.lpid" 2>/dev/null)
    rm -f "$WATCH_PID"
    case "$_wl" in ''|*[!0-9]*) ;; *) kill "$_wl" 2>/dev/null ;; esac
    kill "$_wp" 2>/dev/null
    return 0
}

cmd_watch() {
    secure_run
    watch_pid >/dev/null && return 0
    echo $$ > "$WATCH_PID"
    _wt=0 _wl=''
    while [ -n "$(owners)" ] && [ "$(cat "$WATCH_PID" 2>/dev/null)" = $$ ] && [ "$_wt" -lt "$WATCH_TRIES" ]; do
        _wt=$((_wt + 1))
        rm -f "$RUN/watch.fifo"
        mkfifo "$RUN/watch.fifo" || break
        "$LUNA" -i "$SET/getSystemSettings" '{"category":"sound","keys":["soundOutput"],"subscribe":true}' < /dev/null > "$RUN/watch.fifo" 2>/dev/null &
        echo $! > "$RUN/watch.lpid"
        _wst=$(now)
        while read -r _wline; do
            _wn=$(printf '%s' "$_wline" | sed -n 's/.*"soundOutput"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p')
            [ -n "$_wn" ] || continue
            # The first answer is where it is now, not a change
            [ -n "$_wl" ] && sound_event "$_wl" "$_wn"
            _wl=$_wn
        done < "$RUN/watch.fifo"
        # Followed for a while before it dropped: start the count again
        [ $(($(now) - _wst)) -ge 600 ] && _wt=0
        rm -f "$RUN/watch.fifo" "$RUN/watch.lpid"
        [ "$(cat "$WATCH_PID" 2>/dev/null)" = $$ ] || break
        sleep "${UA_WATCH_RETRY:-5}"
    done
    [ "$(cat "$WATCH_PID" 2>/dev/null)" = $$ ] && rm -f "$WATCH_PID"
    return 0
}

# ------------------------------------------------------------- commands

cmd_check() {
    if check_all; then
        if has_line "$STOCK" "$FLAG"; then
            say "LG already turned the USB sound output on for this TV.  Nothing to do."
        elif has_line "$LIVE" "$FLAG"; then
            say "Yes: it's supported, and it's on."
        else
            if [ "$MODE" = profile ]; then
                say "Yes: this TV supports it.  \"on\" would turn on audioRenderer's enableUsbSoundOutput in systemprofile, from a RAM copy of its folder."
            else
                say "Yes: this TV supports it.  \"on\" would add $FLAG to profile.list."
            fi
        fi
        [ "$KERNEL" = module ] && say "USB audio is LG's loadable module here: \"on\" loads it."
        return 0
    fi
    say "No, it can't be turned on here:"
    printf '%s\n' "$FAILS" | while read -r _f; do say "  - $(why "$_f")"; done
    return 1
}

cmd_on() {
    _ow=${1:-$(default_owner)}
    is_root || die "$(why root)"
    if ! check_all; then
        say "Not turned on:"
        printf '%s\n' "$FAILS" | while read -r _f; do say "  - $(why "$_f")"; done
        exit 1
    fi
    if has_line "$STOCK" "$FLAG"; then
        say "LG already turned the USB sound output on for this TV.  Nothing was changed."
        return 0
    fi
    secure_data
    note_prev
    if ! kernel_load; then
        die "LG's USB audio module didn't load.  Nothing was changed."
    fi
    if ! has_line "$LIVE" "$FLAG"; then
        backup_db on || die "Could not back up $DB.  Nothing was changed."
        _old=$(lines "$LIVE" | tr '\n' ,)
        if ! list_set "$(with_flag "$LIVE")"; then
            if [ "$MODE" = profile ]; then die "systemprofile didn't take it.  The TV was left as it was."; fi
            die "configd didn't take the new list.  Check \"status\": nothing else was changed."
        fi
        log_change flag-added "$_old"
    else
        log_change flag-adopted "$(lines "$LIVE" | tr '\n' ,)"
    fi
    write_file "$ADDED" 1
    owner_add "$_ow"
    hook_install || say "Warning: the startup hook couldn't be written, so it won't come back after a restart."
    clean_override
    case "$CLEAN" in
        cleaned|absent|nofile) ;;
        other) say "Note: another tool saved its own profile.list in configd, so that was left alone." ;;
        *) say "Note: configd's saved copy couldn't be cleaned ($CLEAN).  It stays on after a restart anyway, and the next start tries again." ;;
    esac
    watch_start
    say "USB sound is on.  Plug in a USB headset, speaker or DAC, or pick it in Settings > Sound > Sound Out > Use Wired Speaker > USB Device."
}

cmd_off() {
    _ow=${1:-}
    is_root || die "$(why root)"
    # Who stays on after this one goes
    if [ -n "$_ow" ]; then _gone=$_ow; else _gone="$APP_ID
ssh"; fi
    _left=''
    for _o in $(owners); do
        has_line "$_gone" "$_o" || _left="$_left$_o
"
    done
    _left=$(lines "$_left")
    if [ -n "$_left" ]; then
        for _g in $_gone; do owner_del "$_g"; done
        say "Still on, for: $(printf '%s' "$_left" | tr '\n' ' ')"
        return 0
    fi
    if ! undo; then watch_start; exit 1; fi
    say "USB sound is off, and the TV is as LG ships it."
}

# undo: sound back first, then the name out of the list, the saved copy
# cleaned, the hook and the state folder removed
undo() {
    watch_stop
    _cur=$(sound_get)
    if is_usb "$_cur"; then
        _to=$(cat "$PREV" 2>/dev/null)
        if [ -z "$_to" ] || is_usb "$_to"; then _to=tv_speaker; fi
        if ! sound_set "$_to"; then
            say "Couldn't move the sound off the USB device (to $_to), so nothing was turned off.  Pick another Sound Out and try again."
            return 1
        fi
        log_change sound-back "$_cur"
    fi
    if configd_up 0 && stock_get; then
        if has_line "$LIVE" "$FLAG" && [ -f "$ADDED" ] && ! has_line "$STOCK" "$FLAG"; then
            backup_db off
            _old=$(lines "$LIVE" | tr '\n' ,)
            if ! list_set "$(without_flag "$LIVE")"; then
                if [ "$MODE" = profile ]; then say "systemprofile still answers with it on.  Nothing else was changed."
                else say "configd didn't take the list without $FLAG.  Nothing else was changed."; fi
                return 1
            fi
            log_change flag-removed "$_old"
        fi
        clean_override
        case "$CLEAN" in
            cleaned|absent|nofile|other) ;;
            *) say "configd's saved copy couldn't be cleaned ($CLEAN), so the startup hook stays to try again."
               return 1 ;;
        esac
    else
        if [ "$MODE" = profile ]; then say "systemprofile didn't answer, so nothing was turned off."
        else say "configd didn't answer, so nothing was turned off."; fi
        return 1
    fi
    hook_remove
    [ -d "$DATA" ] && [ ! -L "$DATA" ] && rm -rf "$DATA"
    [ -d "$RUN" ] && [ ! -L "$RUN" ] && rm -rf "$RUN"
    return 0
}

last() {
    secure_data
    write_file "$LAST" "$(now) $*"
    say "$(date): $*"
}

# At every start, from the hook: one try, never a loop
cmd_apply() {
    [ -n "$(owners)" ] || { say "No owners: nothing to do."; return 0; }
    refresh_copy
    # Owners whose app was uninstalled
    for _o in $(owners); do
        if app_gone "$_o"; then owner_del "$_o"; log_change owner-gone "$_o"; fi
    done
    if [ -z "$(owners)" ]; then
        if undo; then say "$(date): the app that turned it on was removed, so it was turned off."
        else last "uninstalled, but turning off didn't finish: the next start tries again"; fi
        return 0
    fi
    if ! configd_up "$WAIT"; then
        if [ "$MODE" = profile ]; then last "systemprofile didn't answer"; else last "configd didn't answer"; fi
        return 0
    fi
    if ! stock_get; then last "couldn't read LG's list"; return 0; fi
    if has_line "$STOCK" "$FLAG"; then last "LG already turns it on"; return 0; fi
    grep -q "$FLAG" "$AUDIOD" 2>/dev/null || { last "audiod doesn't know $FLAG (firmware changed?)"; return 0; }
    if ! kernel_load; then last "LG's USB audio module didn't load"; return 0; fi
    if ! has_line "$LIVE" "$FLAG"; then
        backup_db apply
        if ! list_set "$(with_flag "$LIVE")"; then
            if [ "$MODE" = profile ]; then last "systemprofile didn't take it"; else last "configd didn't take the list"; fi
            return 0
        fi
        log_change flag-added "boot"
    fi
    write_file "$ADDED" 1
    clean_override
    note_prev
    watch_start
    last "on (saved copy: $CLEAN)"
}

cmd_use() {
    is_root || die "$(why root)"
    device || die "No USB sound device is plugged in."
    if ! live_get || ! has_line "$LIVE" "$FLAG"; then die "USB sound is off.  Turn it on first."; fi
    _cur=$(sound_get)
    is_usb "$_cur" && { say "The sound already goes to $DEV_NAME."; return 0; }
    note_prev
    sound_set usb_speaker || die "webOS didn't switch to the USB device."
    log_change sound-usb "$_cur"
    say "The sound now goes to $DEV_NAME."
}

cmd_test() {
    _side=${1:-both}
    case "$_side" in both|left|right) ;; *) die "Usage: sh usb-audio.sh test [left|right]" ;; esac
    secure_run
    helper tone "$RUN/tone.wav" 3 "$_side" || die "Couldn't make the test tone."
    "$PAPLAY" "$RUN/tone.wav" < /dev/null || die "paplay couldn't play it."
    say "Played a 3 second tone ($_side) through $(sound_get)."
}

# ------------------------------------------------------------- updating this app
#
# update-check asks GitHub for the latest release (update.js), which only
# accepts a Homebrew Channel manifest signed with the project's release key
# (or its backup key).  update-install hands that release's IPK and SHA-256
# to the Homebrew Channel, which downloads, checks and installs it (closing
# the app), then opens the app again with {"updated": VERSION}.  It runs
# from a copy in /tmp, detached, since the install replaces this script.
# USB Audio makes no other network request, and none at all unless asked.
# Ported from WEBOS-FW-BLOCK.

upd_state() {
    mkdir -p "$UPD"
    printf '{"state":%s,"version":%s,"error":%s}\n' "$(js "$1")" "$(js "${2:-}")" "$(js "${3:-}")" > "$UPD/state.json.tmp"
    mv "$UPD/state.json.tmp" "$UPD/state.json"
}
upd_get() { sed -n "s/.*\"$1\":\"\([^\"]*\)\".*/\1/p" "$UPD/check.json" 2>/dev/null | awk 'NR == 1'; }

update_check() {
    _n=$(find_node)
    [ -n "$_n" ] || die '{"error":"no-node"}'
    secure_run
    mkdir -p "$UPD"
    # The app's language, for the new version's notes in it
    case "${1:-}" in es|ru) _ul=$1 ;; *) _ul='' ;; esac
    "$_n" "$HERE/update.js" check "$VERSION" "$_ul" > "$UPD/check.json.tmp" 2>/dev/null
    if grep -q '"latest"' "$UPD/check.json.tmp" 2>/dev/null; then
        mv "$UPD/check.json.tmp" "$UPD/check.json"
        cat "$UPD/check.json"
    else
        _e=$(cat "$UPD/check.json.tmp" 2>/dev/null)
        rm -f "$UPD/check.json.tmp"
        say "${_e:-{\"error\":\"no-answer\"\}}"
        return 1
    fi
}

# The last check's answer is what goes to the Homebrew Channel: an address
# with no quotes or spaces, a SHA-256 and a version number, nothing else
upd_valid() {
    _vu=$(upd_get ipkUrl); _vh=$(upd_get sha256); _vv=$(upd_get latest)
    case "$_vu" in https://*|http://127.0.0.1:*) ;; *) return 1 ;; esac
    case "$_vu" in *[!A-Za-z0-9:/._-]*) return 1 ;; esac
    printf '%s' "$_vh" | grep -Eq '^[0-9a-f]{64}$' || return 1
    printf '%s' "$_vv" | grep -Eq '^[0-9]+(\.[0-9]+)+$' || return 1
    # Exactly this app's own IPK for that version, from its own releases
    # (update.js checks this too; checked again here, as it's what installs)
    [ "$_vu" = "$RELEASES/download/v$_vv/${APP_ID}_${_vv}_all.ipk" ]
}

update_install() {
    grep -q '"newer":true' "$UPD/check.json" 2>/dev/null || die '{"error":"nothing-newer"}'
    upd_valid || die '{"error":"bad-check"}'
    cp "$SELF" "$UPD/run.sh"
    upd_state starting "$(upd_get latest)"
    if command -v setsid >/dev/null 2>&1; then
        setsid sh "$UPD/run.sh" update-run < /dev/null > "$UPD/log" 2>&1 &
    else
        sh "$UPD/run.sh" update-run < /dev/null > "$UPD/log" 2>&1 &
    fi
    cat "$UPD/state.json"
}

update_run() {
    upd_valid || { upd_state failed '' bad-check; return 1; }
    _u=$(upd_get ipkUrl); _h=$(upd_get sha256); _v=$(upd_get latest)
    upd_state installing "$_v"
    # So the next start doesn't take the replaced folder for an uninstall
    [ -d "$DATA" ] && now > "$DATA/updating.$APP_ID"
    # The Homebrew Channel downloads it, checks the SHA-256 and installs it,
    # telling us as it goes.  It ends with "finished" or an error, but keeps
    # the subscription open, so watch its output and stop it then.
    rm -f "$UPD/result"
    "$LUNA" -i -w 600000 luna://org.webosbrew.hbchannel.service/install "{\"ipkUrl\":\"$_u\",\"ipkHash\":\"$_h\",\"subscribe\":true}" < /dev/null > "$UPD/install.log" 2>&1 &
    _lp=$!
    _i=0
    while [ $_i -lt 600 ]; do
        if grep -q '"finished" *: *true' "$UPD/install.log" 2>/dev/null; then echo ok > "$UPD/result"; break; fi
        if grep -q '"returnValue" *: *false' "$UPD/install.log" 2>/dev/null; then grep '"returnValue" *: *false' "$UPD/install.log" | awk 'NR == 1' > "$UPD/result"; break; fi
        if ! kill -0 "$_lp" 2>/dev/null; then
            sleep 1
            grep -q '"finished" *: *true' "$UPD/install.log" && echo ok > "$UPD/result"
            break
        fi
        sleep 1
        _i=$((_i + 1))
    done
    kill "$_lp" 2>/dev/null
    rm -f "$DATA/updating.$APP_ID"
    if [ "$(cat "$UPD/result" 2>/dev/null)" != ok ]; then
        upd_state failed "$_v" "$(sed -n 's/.*"errorText" *: *"\([^"]*\)".*/\1/p' "$UPD/result" 2>/dev/null | awk 'NR == 1')"
        return 1
    fi
    upd_state 'done' "$_v"
    [ -d "$DATA" ] && log_change app-updated "$_v"
    rm -f "$UPD/check.json"
    # The copy the startup hook runs gets the new script now
    refresh_copy
    sleep 2
    # Open the app again, to show what's new
    luna -n 1 luna://com.webos.applicationManager/launch "{\"id\":\"$APP_ID\",\"params\":{\"updated\":\"$_v\"}}" > /dev/null 2>&1
    return 0
}

update_status() { if [ -f "$UPD/state.json" ]; then cat "$UPD/state.json"; else say '{"state":"none"}'; fi; }

# What changed in VERSION (this one by default), from the bundled changelog
changes() {
    _cv=${1:-$VERSION}
    awk -v v="$_cv" '
        index($0, "## [" v "]") == 1 { on = 1; next }
        on && /^## / { on = 0 }
        on { print }' "$HERE/CHANGELOG.md" 2>/dev/null | sed '/./,$!d'
}

# ------------------------------------------------------------- status

firmware() { sed -n 's/.*"webos_manufacturing_version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$OS_INFO" 2>/dev/null | awk 'NR == 1'; }
webos() { sed -n 's/.*"webos_release"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$OS_INFO" 2>/dev/null | awk 'NR == 1'; }
chip() { "$NYX" DeviceInfo query device_name 2>/dev/null | awk 'NR == 1'; }

# STATE: on, off, lg (LG turns it on), unavailable
gather() {
    check_all
    _cok=$?
    SOUND=$(sound_get)
    device
    if [ -n "$STOCK_OK" ] && has_line "$STOCK" "$FLAG"; then STATE=lg
    elif [ -n "$LIVE_OK" ] && has_line "$LIVE" "$FLAG"; then STATE=on
    elif [ $_cok = 0 ]; then STATE=off
    else STATE=unavailable
    fi
    if [ -n "$STOCK_OK" ]; then override_state; else OVR=unknown; fi
}

status_json() {
    gather
    _lr=$(cat "$LAST" 2>/dev/null)
    printf '{"version":%s,"state":%s,"supported":%s,"fails":%s,' \
        "$(js "$VERSION")" "$(js "$STATE")" "$(jb "$( [ -z "$FAILS" ] && echo 1)")" "$(jl "$FAILS")"
    printf '"flagLive":%s,"flagStock":%s,"owners":%s,"added":%s,"hook":%s,"override":%s,"kernel":%s,"watching":%s,' \
        "$(jb "$( has_line "$LIVE" "$FLAG" && echo 1)")" "$(jb "$( has_line "$STOCK" "$FLAG" && echo 1)")" \
        "$(jl "$(owners)")" "$(jb "$( [ -f "$ADDED" ] && echo 1)")" "$(jb "$( [ -f "$HOOK" ] && echo 1)")" \
        "$(js "$OVR")" "$(js "$KERNEL")" "$(jb "$(watch_pid)")"
    printf '"soundOutput":%s,"usbOutput":%s,"prevOutput":%s,' \
        "$(js "$SOUND")" "$(jb "$(is_usb "$SOUND" && echo 1)")" "$(js "$(cat "$PREV" 2>/dev/null)")"
    printf '"device":{"present":%s,"card":%s,"name":%s,"channels":%s,"rates":%s,"playing":%s},' \
        "$(jb "$DEV_NAME")" "$(js "$DEV_CARD")" "$(js "$DEV_NAME")" "$(js "$DEV_CH")" "$(js "$DEV_RATES")" "$(jb "$DEV_PLAYING")"
    printf '"lastApply":{"time":%s,"result":%s},' "$(jn "${_lr%% *}")" "$(js "${_lr#* }")"
    printf '"mode":%s,"webos":%s,"firmware":%s}\n' "$(js "$MODE")" "$(js "$(webos)")" "$(js "$(firmware)")"
}

status_text() {
    gather
    case "$STATE" in
        on) say "USB sound: On" ;;
        off) say "USB sound: Off" ;;
        lg) say "USB sound: On (LG turns it on for this TV)" ;;
        *) say "USB sound: Not available on this TV"
           printf '%s\n' "$FAILS" | while read -r _f; do say "  - $(why "$_f")"; done ;;
    esac
    [ -n "$(owners)" ] && say "Turned on by: $(owners | tr '\n' ' ')"
    if [ -n "$DEV_NAME" ]; then
        _pl=''; [ -n "$DEV_PLAYING" ] && _pl=', playing'
        say "USB device: $DEV_NAME (card $DEV_CARD, $DEV_CH channels, $DEV_RATES Hz$_pl)"
    else
        say "USB device: none plugged in"
    fi
    say "Sound Out: ${SOUND:-unknown}"
    case "$OVR" in
        ours) if [ -f "$HOOK" ]; then say "configd's saved copy: has the list (the next start cleans it)"
              else say "configd's saved copy: has the list, so it stays on after a restart (\"on\" takes over and cleans it)"; fi ;;
        other) say "configd's saved copy: another tool's profile.list, left alone" ;;
        bad) say "configd's saved copy: can't be read" ;;
    esac
    [ "$KERNEL" = module ] && say "USB audio: LG's loadable module (not loaded yet)"
    _lr=$(cat "$LAST" 2>/dev/null)
    [ -n "$_lr" ] && say "Last start: $(date -d "@${_lr%% *}" 2>/dev/null || echo "${_lr%% *}"): ${_lr#* }"
    return 0
}

report() {
    _mi=$(luna -n 1 luna://com.webos.service.tv.systemproperty/getSystemInfo '{"keys":["modelName","sdkVersion"]}' 2>/dev/null | tr -d '\n')
    say "USB Audio $VERSION report, $(stamp)"
    say "Model: $(printf '%s' "$_mi" | sed -n 's/.*"modelName"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p')"
    say "webOS: $(webos)  firmware: $(firmware)  chip: $(chip)  kernel: $("$UNAME" -r 2>/dev/null)"
    say "node: $("$(find_node)" -v 2>/dev/null)"
    say ""
    status_text
    say ""
    if [ "$MODE" = profile ]; then
        say "Switch: systemprofile audioRenderer (webOS 26)  copy mounted: $(sp_mounted && echo yes || echo no)"
        say "Live: $(jb "$LIVE")  LG's: $(jb "$STOCK")"
    else
        say "Live list: $(lines "$LIVE" | tr '\n' ' ')"
        say "LG's list: $(lines "$STOCK" | tr '\n' ' ')"
    fi
    say ""
    say "Sound cards:"
    cat "$ASOUND/cards" 2>/dev/null
    say ""
    say "Changes:"
    tail -n 20 "$LOG" 2>/dev/null
    return 0
}

# ------------------------------------------------------------- main

_owner=''
case "${2:-}" in --owner) _owner=${3:-}; [ -n "$_owner" ] || die "--owner needs an app id" ;; esac
case "$_owner" in *[!A-Za-z0-9._-]*) die "That isn't an app id: $_owner" ;; esac

mode

case "${1:-status}" in
    status) if [ "${2:-}" = --json ]; then status_json; else status_text; fi ;;
    check) if [ "${2:-}" = --json ]; then status_json; else cmd_check; fi ;;
    on) cmd_on "$_owner" ;;
    off) cmd_off "$_owner" ;;
    use) cmd_use ;;
    test) cmd_test "${2:-}" ;;
    report) report ;;
    apply) cmd_apply ;;
    watch) cmd_watch ;;
    sound-event) sound_event "${2:-}" "${3:-}" ;;
    update-check) update_check "${2:-}" ;;
    update-install) update_install ;;
    update-run) update_run ;;
    update-status) update_status ;;
    changes) changes "${2:-}" ;;
    version) say "$VERSION" ;;
    *) die "Usage: sh usb-audio.sh status|check|on|off|use|test|report|apply|update-check|update-install|update-status|changes|version" ;;
esac
