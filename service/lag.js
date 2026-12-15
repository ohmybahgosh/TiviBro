/* What held the helper up (issue #172).  A 1 GB TV's report showed the helper not answering TiviBro for minutes,
   with nothing in its log to say why.  A timer here ticks every second; when it fires late, the helper's own work
   held it up for that long, and it logs how long and what it was doing then: requests in flight, a guide being
   read (and how far), its memory.  Held 20 s or more is logged as an error, so it is also kept in
   helper-errors.json and still in the next problem report after a restart.

   create({ log(o), doing(), every, warn, bad, now })  log and doing are needed; the rest are for tests.
   Returns { tick(), stop() }: tick() is what the timer calls (tests call it with a clock of their own).
   Plain ES5 for Node 0.12 (webOS 4). */
'use strict';

var EVERY = 1000, WARN = 3000, BAD = 20000;
/* Before this the TV's clock isn't set yet: a TV starting up reads 1970 until it has the time from the network, then
   jumps decades ahead.  That jump isn't the helper held up (a report said "held up 124515168 s"). */
var CLOCK_OK = Date.UTC(2020, 0, 1), CLOCK_JUMP = 6 * 3600e3;

function create(o) {
  var every = o.every || EVERY, warn = o.warn || WARN, bad = o.bad || BAD, now = o.now || Date.now;
  var last = now(), timer = null;
  function tick() {
    var t = now(), late = t - last - every, was = last;
    last = t;
    if (late < warn || late > CLOCK_JUMP || (was < CLOCK_OK) !== (t < CLOCK_OK)) return;     // on time, or the clock was set
    var d = {};
    try { d = o.doing() || {}; } catch (e) { d = { error: String(e && e.message || e) }; }
    o.log({ lv: late >= bad ? 'error' : 'warn', event: 'helper was held up', held: Math.round(late / 100) / 10 + ' s', doing: d,
      e: late >= bad ? 'held up ' + Math.round(late / 1000) + ' s: ' + JSON.stringify(d).slice(0, 400) : undefined });
  }
  if (o.timer !== false) { timer = setInterval(tick, every); if (timer.unref) timer.unref(); }
  return { tick: tick, stop: function () { clearInterval(timer); } };
}

// How long ago t was, in words; said plainly when either time came from a TV clock not set yet (1970).
function agoText(n, t) {
  if ((n < CLOCK_OK) !== (t < CLOCK_OK) || n < t) return 'some time ago (the TV\'s clock was not set yet when one of them was noted)';
  return Math.round((n - t) / 1000) + ' s ago';
}

var BOX_EVERY = 15000, BOX_KEEP = 6, BOX_EARLY = 120000, BOX_EARLY_EVERY = 2000, BOX_MARK_GAP = 1000, BOX_MARK_FOR = 600000;
/* The black box (issues #176-#178): a helper that freezes for good never fires its timer again, so it can't say
   what held it up, and webOS ends it without a word.  Every few seconds the helper writes what it is doing (its
   memory, requests, a guide being read, its latest log events) to a small file; a helper that ends normally marks
   the file closed.  The next helper reads it: still open means the one before was killed (frozen and stopped by
   webOS, or the TV losing power), and its last snapshots are logged as an error (so they reach the next problem report), newest first (a shortened report still has the last look before the freeze).

   Every 15 s keeps flash writes low (under 6,000 a day) and still holds the minute before a freeze.  The first two
   minutes look every 2 s, and for its first ten minutes mark() writes at once (at most once a second) when the helper
   logs something: issue #178's helper froze within 15 s of starting, so its box only ever held the look taken as it
   started.  After that only the 15 s looks, to spare the TV's flash while a channel plays for hours.
   blackbox({ file, spare, doing(), recent(), log(o), every, keep, early, earlyEvery, now, fs })  file, doing and
   log are needed; spare is another place to write (or a list of them, tried in turn) for a TV where the first
   can't be written, and the places the helper before may have left its box.
   Returns { write(), tick(), mark(), close(), stop() }: tick() is what the timer calls (it writes when a look is
   due), write() looks now, mark() looks now unless one was just taken, close() on a normal exit. */
function blackbox(o) {
  var fs = o.fs || require('fs'), every = o.every || BOX_EVERY, keep = o.keep || BOX_KEEP, now = o.now || Date.now, shots = [], timer = null, started = now();
  var early = o.early != null ? o.early : BOX_EARLY, earlyEvery = o.earlyEvery || BOX_EARLY_EVERY, lastWrite = 0, closed = false;
  // What the helper before left: open (it didn't end normally) with its last snapshots.
  var file = o.file, places = [o.file].concat(o.spare || []);
  try {
    var was = null;
    // The newest of what's there (an older helper may have left one elsewhere).
    places.forEach(function (f) { if (!f) return; try { var b = JSON.parse(fs.readFileSync(f, 'utf8')); if (!was || (b.at || 0) > (was.at || 0)) was = b; } catch (e) {} });
    /* Open, but the helper's files changed since (o.build): an update replaced it while it ran (the Homebrew Channel
       stops it to install), not a freeze.  Said as that, not as an error that reached the next problem report. */
    if (was && was.open && o.build && was.build && was.build !== o.build) {
      o.log({ lv: 'info', event: 'helper before stopped for an update', e: 'the helper before was stopped to install a new version (its files changed since it started)' });
    } else if (was && was.open && Array.isArray(was.shots) && was.shots.length) {
      var last = was.shots[was.shots.length - 1];
      o.log({ lv: 'error', event: 'helper before stopped without ending', shots: was.shots,
        e: 'the helper before ended without closing (frozen and stopped by webOS, or the TV lost power) ' + agoText(now(), last.t) + '; ' +
          // What the freeze watch saw (freezewatch.js describe): whether its loop stopped with the helper.  First, so a
          // report that shortens the line still has it.
          (o.watch ? (function () { try { var w = o.watch(); return w ? w + '; ' : ''; } catch (e) { return ''; } })() : '') +
          // Newest first: a report shortens the line, and the look just before the freeze is the one that counts
          // (issue #256: oldest first, only the look 10 s before the end got through).
          'its last ' + was.shots.length + ' looks, newest first: ' +
          JSON.stringify(was.shots.slice().reverse().map(function (x) { var c = {}; Object.keys(x).forEach(function (k) { if (k !== 't') c[k] = x[k]; }); c.ago = Math.round((last.t - x.t) / 1000) + ' s before'; return c; })).slice(0, 1500) });
    }
  } catch (e) {}
  /* Write where it can: the first place, else the next that takes it (once moved, it stays).  'at': when written.
     Older copies in the other places are told as closed, so one left by an older helper isn't told again. */
  function save(open) {
    var body = JSON.stringify({ open: open, at: now(), build: o.build || '', shots: shots });
    for (var i = places.indexOf(file); i < places.length; i++) {
      try { fs.writeFileSync(places[i], body); file = places[i]; return; } catch (e) {}
    }
  }
  places.forEach(function (f) { if (f && f !== o.file) { try { if (JSON.parse(fs.readFileSync(f, 'utf8')).open) fs.writeFileSync(f, JSON.stringify({ open: false })); } catch (e) {} } });
  function write() {
    if (closed) return;
    var d = {};
    try { d = o.doing() || {}; } catch (e) { d = { error: String(e && e.message || e) }; }
    d.t = now(); d.up = Math.round((d.t - started) / 1000);
    try { if (o.recent) d.last = o.recent(); } catch (e) {}
    shots.push(d); if (shots.length > keep) shots.shift();
    lastWrite = d.t;
    save(true);
  }
  // The timer's look: every 2 s in the first two minutes, every 15 s after.
  function tick() { var t = now(); if (t - lastWrite >= (t - started < early ? earlyEvery : every) - 50) write(); }
  // Something was logged: a look now, so the last one before a freeze names the job that was running.
  function mark() { var t = now(); if (t - started < BOX_MARK_FOR && t - lastWrite >= BOX_MARK_GAP) write(); }
  write();                                   // this helper's own first look at once: what came before is told only once
  if (o.timer !== false) { timer = setInterval(tick, Math.min(earlyEvery, every)); if (timer.unref) timer.unref(); }
  return { write: write, tick: tick, mark: mark, file: function () { return file; },
    close: function () { closed = true; clearInterval(timer); save(false); }, stop: function () { clearInterval(timer); } };
}

// Memory now, in MB (heap and the whole process), for what the helper was doing.
function mem() {
  try { var m = process.memoryUsage(); return { heapMB: Math.round(m.heapUsed / 1048576), rssMB: Math.round(m.rss / 1048576) }; } catch (e) { return {}; }
}

module.exports = { create: create, blackbox: blackbox, mem: mem, EVERY: EVERY, WARN: WARN, BAD: BAD };
