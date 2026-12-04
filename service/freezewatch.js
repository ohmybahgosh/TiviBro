/* A helper frozen for good is stopped from outside, so webOS can start a fresh one (issues #256, #261, #178).  A webOS 5
   TV's helper stopped answering for good about two minutes after it started: its port took connections and nothing
   came back, for twenty minutes, and every start TiviBro asked for waited behind it.  The helper's own watchdog
   (watchdog.js) can't help then: it runs inside the frozen Node.  So the helper writes a heartbeat (the time, every BEAT
   ms) to a small file in the TV's temporary folder, and a tiny shell loop beside it, started once, stops the helper
   (kill -9) when the heartbeat is older than STUCK seconds.  It leaves a note with how long it was frozen; the next
   helper logs it, so the next report says so.
   If webOS pauses the helper and the loop together (TiviBro in the background), the loop notices it slept far longer
   than it asked, and starts counting again instead of stopping a helper that was only paused.  Ends by itself when the
   helper ends.  Only where /bin/sh is (webOS, Linux).
   The loop also writes the time of each of its own passes (tivibro-helper-watch).  When a helper stops without
   ending, the next one compares the two (describe(), added to lag.js's "stopped without ending"): a loop that
   stopped with the helper says webOS stopped them both, which no watch beside the helper can get past (issue #209:
   a 1 GB webOS 6 TV whose helper froze for seven minutes and the watch never fired).  Plain ES5 for Node 0.12. */
'use strict';
var fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
var BEAT = 15000, STUCK = 180, NAP = 30;

/* The shell loop: $1 the helper's pid, $2 the heartbeat file, $3 the note, $4 how long to sleep, $5 seconds without a
   heartbeat that mean frozen, $6 the file for its own passes.  A sleep that took more than twice as long as asked
   means it was paused too. */
var LOOP = 'P=$1; F=$2; N=$3; S=$4; X=$5; W=$6; L=$(date +%s); echo $L > "$W"; ' +
  'while kill -0 "$P" 2>/dev/null; do sleep "$S"; T=$(date +%s); echo $T > "$W"; ' +
  'if [ $((T - L)) -gt $((S * 2)) ]; then L=$T; continue; fi; L=$T; ' +
  'B=$(cat "$F" 2>/dev/null); case "$B" in ""|*[!0-9]*) continue;; esac; ' +
  'if [ $((T - B)) -gt "$X" ]; then echo $((T - B)) > "$N"; kill -9 "$P"; exit 0; fi; done';

/* o: { log(entry), dir (default the TV's temporary folder), beat, stuck, nap, sh (tests) }.  true when it's watching. */
function start(o) {
  o = o || {};
  var sh = o.sh || '/bin/sh';
  // Said once either way, so a report shows whether a frozen helper had its watch (issues #256, #262).
  if (!fs.existsSync(sh)) { if (o.log) o.log({ lv: 'warn', event: 'freeze watch did not start', e: 'no ' + sh + ' for the helper' }); return false; }
  var dir = o.dir || os.tmpdir(), beat = path.join(dir, 'tivibro-helper-beat'), note = path.join(dir, 'tivibro-helper-stopped'), watch = path.join(dir, 'tivibro-helper-watch');
  // What the helper before and its loop left (their last times), for describe(), before this helper writes its own.
  var secs = function (f) { try { var v = +String(fs.readFileSync(f, 'utf8')).trim(); return v > 0 ? v : 0; } catch (e) { return 0; } };
  before = { beat: secs(beat), watch: secs(watch), now: Math.floor(Date.now() / 1000) };
  try { fs.unlinkSync(watch); } catch (e) {}
  // The helper before froze and this loop stopped it: said once, then the note goes.
  try {
    var secs = +String(fs.readFileSync(note, 'utf8')).trim();
    fs.unlinkSync(note);
    if (o.log) o.log({ lv: 'warn', event: 'the helper before froze and was stopped from outside', frozen: secs + ' s' });
  } catch (e) {}
  // Written straight away to a small file in memory (tmpfs), so it doesn't wait on anything else the helper does.
  function write() { try { fs.writeFileSync(beat, String(Math.floor(Date.now() / 1000))); } catch (e) {} }
  write();
  var t = setInterval(write, o.beat || BEAT); if (t.unref) t.unref();
  try {
    var c = cp.spawn(sh, ['-c', LOOP, 'tivibro-freezewatch', String(process.pid), beat, note, String(o.nap || NAP), String(o.stuck || STUCK), watch], { stdio: 'ignore' });
    c.on('error', function (e) { if (o.log) o.log({ lv: 'warn', event: 'freeze watch did not start', e: e.message }); });
    if (c.unref) c.unref();
    if (o.log) o.log({ lv: 'info', event: 'freeze watch on', pid: c.pid });
  } catch (e) { if (o.log) o.log({ lv: 'warn', event: 'freeze watch did not start', e: e.message }); return false; }
  return true;
}

/* The helper before's last heartbeat and its loop's last pass, in words, for lag.js's "stopped without ending" line:
   '' when this helper didn't start the watch or nothing was left. */
var before = null;
function describe() {
  if (!before || !before.beat) return '';
  var b = before.now - before.beat, w = before.watch ? before.now - before.watch : -1;
  var text = 'freeze watch: its last heartbeat ' + b + ' s ago, ';
  if (w < 0) return text + 'no pass of the watch on record (it was not running)';
  text += 'the watch\'s last pass ' + w + ' s ago';
  // The loop passes every NAP seconds: one that stopped within two passes of the heartbeat stopped with the helper.
  if (Math.abs(b - w) <= NAP * 2 + 15) return text + ' (both stopped together: webOS stopped or paused the helper and its watch)';
  return text + (b - w >= STUCK ? ' (the watch went on after the helper stopped)' : ' (the watch stopped a little after the helper)');
}

module.exports = { start: start, describe: describe };
