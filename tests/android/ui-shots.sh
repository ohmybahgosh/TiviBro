#!/usr/bin/env bash
# The phone app on an Android emulator, against the stand-in TV (tests/android/fake-tv.js on the host,
# which the emulator reaches as 10.0.2.2): starts it empty, pairs through the tivibro.app/pair link,
# opens the web editor, and saves a screenshot of each.  Fails if the app crashes.
#   bash tests/android/ui-shots.sh <apk> <out dir> <fake-tv line host:port:CODE:TVID>
set -euo pipefail
APK=$1; OUT=$2; IFS=: read -r _ PORT CODE TVID <<< "$3"
PKG=app.tivibro.phone
mkdir -p "$OUT"
shot() { sleep "${2:-4}"; w=$(find_text "Wait"); [ -n "$w" ] && { adb shell input tap $w; sleep 2; }; adb exec-out screencap -p > "$OUT/$1.png"; echo "shot $1"; }
# The emulator's own apps sometimes stall on a slow CI machine ("Pixel Launcher isn't responding"):
# answer Wait, so the dialog doesn't cover TiviBro.
calm() { adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1 || true; }
find_text() {   # centre of the first element whose text is $1, or nothing
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml "$OUT/ui.xml" >/dev/null 2>&1
  python3 - "$1" "$OUT/ui.xml" <<'PY'
import re,sys
t,f=sys.argv[1],open(sys.argv[2]).read()
m=re.search(r'text="'+re.escape(t)+r'"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',f) or re.search(r'content-desc="'+re.escape(t)+r'"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',f)
print('' if not m else '%d %d'%((int(m[1])+int(m[3]))//2,(int(m[2])+int(m[4]))//2))
PY
}
tap() {   # tap the first element whose text is $1
  local b=""
  for i in 1 2 3 4 5; do
    w=$(find_text "Wait"); [ -n "$w" ] && { adb shell input tap $w; sleep 2; }
    calm
    b=$(find_text "$1"); [ -n "$b" ] && break
    sleep 3
  done
  [ -n "$b" ] || { echo "no \"$1\" on screen"; adb exec-out screencap -p > "$OUT/fail.png"; adb shell dumpsys activity activities | grep -E "mResumedActivity|topResumedActivity" | head -3; return 1; }
  adb shell input tap $b
}
sleep 25; calm      # let the freshly booted emulator settle
adb install -r "$APK"
# Notifications allowed up front: the app asks once (for reminders), and the question would cover the screens.
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS || true
adb logcat -c
adb shell am start -W -n $PKG/.MainActivity
shot 1-empty 5
adb shell am start -W -a android.intent.action.VIEW -d "tivibro://pair?v=1\&h=10.0.2.2%3A$PORT\&id=$TVID\&c=$CODE\&n=Living%20room%20TV" $PKG
# A pairing link from outside the app asks first ("Pair with this TV?"), as a person would answer it.
tap "Pair"
shot 2-paired 8
tap "Edit channels"
shot 3-editor 10
# Back closes what is open in the editor and goes back through its pages first, then leaves it.
for i in 1 2 3 4; do adb shell input keyevent KEYCODE_BACK; sleep 4; [ -n "$(find_text "Edit channels")" ] && break; sleep 2; [ -n "$(find_text "Edit channels")" ] && break; done
# The emulator's Google services sometimes die under memory pressure and Android takes the app (and its
# WebView, which uses their font provider) with them: that's the emulator, not TiviBro.  Open it again.
if [ -z "$(find_text "Edit channels")" ] && adb logcat -d | grep -q "Killing .*$PKG.*FontsProvider"; then
  echo "The emulator killed the app with its Google services: opening it again"; adb shell am start -W -n $PKG/.MainActivity >/dev/null; sleep 6
  # The editor's channel list is kept for offline editing while it is open: open it once more to keep it.
  tap "Edit channels"; sleep 15
  for i in 1 2 3 4; do adb shell input keyevent KEYCODE_BACK; sleep 4; [ -n "$(find_text "Edit channels")" ] && break; done
fi
[ -n "$(find_text "Edit channels")" ] || { echo "Back did not return to the TV list"; adb exec-out screencap -p > "$OUT/fail.png"; adb logcat -d > "$OUT/logcat.txt"; grep -E "TiviBroBack|ActivityTaskManager|wm_|$PKG|FATAL" "$OUT/logcat.txt" | tail -60; exit 1; }
echo "Back returns to the TV list"
# The Quick Settings tile opens TiviBro on the TV (it used to do nothing: its work was cancelled as soon
# as Android let go of the tile).
n0=$(grep -c '^LAUNCHED' /tmp/fake-tv.txt || true)
adb shell cmd statusbar add-tile $PKG/.tile.TvTileService >/dev/null 2>&1 || true
sleep 4             # a tile just added is bound a moment later; a click before that is lost
for try in 1 2 3; do
  adb shell cmd statusbar click-tile $PKG/.tile.TvTileService >/dev/null 2>&1
  adb shell cmd statusbar collapse >/dev/null 2>&1 || true
  for i in $(seq 1 10); do [ "$(grep -c '^LAUNCHED' /tmp/fake-tv.txt || true)" -gt "$n0" ] && break 2; sleep 1; done
done
[ "$(grep -c '^LAUNCHED' /tmp/fake-tv.txt || true)" -gt "$n0" ] || { echo "The tile did not open TiviBro on the TV"; adb logcat -d | grep -E "TiviBroTile|TileService" | tail -20; exit 1; }
echo "The tile opens TiviBro on the TV"
# The remote, Play on TV, and Now playing following the TV.
tap "Remote"
shot 4-remote 5
# Channels is a tab of Live (along the bottom); Now playing's full card is on the Remote.
tap "Live"
tap "Channels"
shot 5-channels 5
tap "Gridiron 10"
shot 6-playing 5
tap "Remote"
[ -n "$(find_text "5  Gridiron 10")" ] || { echo "Now playing did not follow the TV"; adb exec-out screencap -p > "$OUT/fail.png"; exit 1; }
echo "Play on TV works, and Now playing follows the TV"
tap "OK"
shot 7-remote-after 3
# The guide, a channel's schedule, Movies and a movie's details, against the stand-in TV's answers.
tap "Live"
tap "Guide"
shot 8-guide 6
tap "World Tonight"
shot 9-details 5
[ -n "$(find_text "Channel schedule")" ] || { echo "Tapping a programme did not open its details"; exit 1; }
echo "Tapping a programme opens its details"
tap "Channel schedule"
shot 9a-schedule 5
[ -n "$(find_text "Today")" ] || { echo "Channel schedule did not open the schedule"; exit 1; }
adb shell input keyevent KEYCODE_BACK; sleep 2
# Press and hold a channel in the guide: its options.
xy=$(find_text "World Tonight"); [ -n "$xy" ] && adb shell input swipe $xy $xy 1000
shot 9b-channel-options 4
[ -n "$(find_text "Your groups")" ] || { echo "Press and hold did not show the channel's options"; exit 1; }
echo "Press and hold shows a channel's options"
# Show or hide channels: the group's channels with ticks (the sheet's last option).
if [ -n "$(find_text "Show or hide channels…")" ]; then
  tap "Show or hide channels…"
  shot 9c-show-hide 4
  [ -n "$(find_text "11 of 12 shown")" ] || { echo "Show or hide channels did not list the group"; exit 1; }
  echo "Show or hide channels lists the group with ticks"
  adb shell input keyevent KEYCODE_BACK; sleep 2
else echo "Show or hide channels not on screen: skipped"; adb shell input keyevent KEYCODE_BACK; sleep 2; fi
# Movies on now: big posters, and a movie's sheet with its channels.
if [ -n "$(find_text "On now")" ]; then
  tap "On now"
  shot 9d-on-now 6
  for i in 1 2 3 4; do [ -n "$(find_text "The Lighthouse Keeper")" ] && break; sleep 3; done
  [ -n "$(find_text "The Lighthouse Keeper")" ] || { echo "On now did not show its shelves"; exit 1; }
  tap "The Lighthouse Keeper" || true
  shot 9e-on-now-movie 5
  [ -n "$(find_text "The Lighthouse Keeper")" ] || { echo "On now did not open the movie"; exit 1; }
  echo "On now shows posters and opens a movie"
  adb shell input keyevent KEYCODE_BACK; sleep 2
else echo "On now tab not on screen: skipped"; fi
tap "Library"   # Movies and Shows are tabs of Library (along the bottom)
tap "Movies"
shot 10-movies 6
tap "Movie 1"
shot 11-movie 5
adb shell input keyevent KEYCODE_BACK; sleep 2
[ -n "$(find_text "Shows")" ] || tap "Library"   # Back may have gone to the Remote
tap "Shows"
shot 12-shows 6
# My media: the TV's own movies, and Play on TV.
if [ -n "$(find_text "My media")" ]; then
  tap "My media"
  shot 12a-my-media 6
  n0=$(grep -c '^MEDIAPLAY' /tmp/fake-tv.txt || true)
  tap "Paper Planes"
  shot 12a-my-media-movie 5
  tap "Resume on TV"; sleep 3
  [ "$(grep -c '^MEDIAPLAY' /tmp/fake-tv.txt || true)" -gt "$n0" ] || { echo "My media did not play on the TV"; exit 1; }
  echo "My media plays a movie on the TV"
else echo "My media tab not on screen (scrolled away): skipped"; fi
# The TV's settings on the phone.
tap "Settings"
shot 12b-settings 5
tap "Appearance"
shot 12c-settings-appearance 5
[ -n "$(find_text "Show clock")" ] || { echo "Settings on the phone did not show the TV's page"; exit 1; }
echo "The TV's settings show on the phone"
# A choice with several values opens a sheet; picking one saves it and closes the sheet.
tap "TV font"
shot 12d-settings-choice 3
[ -n "$(find_text "Tap one to save it.")" ] || { echo "The choice did not open its sheet"; exit 1; }
tap "Even width"; sleep 3
[ -z "$(find_text "Tap one to save it.")" ] || { echo "The sheet stayed open after picking"; exit 1; }
adb shell input keyevent KEYCODE_BACK; sleep 2
# Searching every setting: the hits by section, with their value.
tap "Search all settings"; adb shell input text clock
shot 12e-settings-search 4
[ -n "$(find_text "Appearance  ›  Look")" ] || { echo "Searching Settings found nothing"; exit 1; }
adb shell input keyevent KEYCODE_BACK; sleep 1
# A provider link shared to the app.
adb shell am start -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT "'Your login: http://line.example.com:8080/get.php?username=demo&password=demo&type=m3u_plus'" -n $PKG/.MainActivity
shot 13-share 5
tap "Add to the TV"
shot 14-shared-added 6
tap "Done"
sleep 2
# Backups.  Back goes to the remote tab first, then to the TV list.
for i in 1 2 3 4; do [ -n "$(find_text "Edit channels")" ] && break; adb shell input keyevent KEYCODE_BACK; sleep 4; done
[ -n "$(find_text "Edit channels")" ] || { echo "Back did not return to the TV list after sharing"; adb exec-out screencap -p > "$OUT/fail.png"; adb logcat -d > "$OUT/logcat.txt"; grep -E "Killing .*$PKG|FATAL|$PKG.*died" "$OUT/logcat.txt" | tail -20; exit 1; }
tap "Backups"
tap "Back up now"
shot 15-backups 6
find_text "x" >/dev/null; grep -q 'text="Edit on the phone: ' "$OUT/ui.xml" || { echo "Backups do not say which playlists can be edited on the phone (was the channel list kept?)"; adb logcat -d | grep -E "chromium|TiviBro" | tail -30; exit 1; }
echo "Backups say which playlists can be edited on the phone"
# Editing that backup's channels on the phone, without the TV: the editor copy kept when Edit channels opened above.
tap "More"
tap "Edit channels on the phone"
shot 16-backup-offline-editor 10
[ -n "$(find_text "Overview")" ] || { echo "The offline editor did not open"; adb exec-out screencap -p > "$OUT/fail.png"; adb logcat -d | grep -E "chromium|TiviBro|FATAL" | tail -40; exit 1; }
adb shell input keyevent KEYCODE_BACK; sleep 3
tap "More"
tap "Change settings"
shot 17-backup-settings 4
tap "Cancel"
# Only TiviBro's own crashes: the emulator's UiAutomation (uiautomator dump) dies now and then on its own.
if adb logcat -d | grep -E "AndroidRuntime: Process: $PKG" ; then echo "The app crashed"; adb logcat -d | grep -A30 "Process: $PKG" | head -60; exit 1; fi
echo "no crashes"
