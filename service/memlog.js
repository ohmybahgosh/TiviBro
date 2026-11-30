/* The TV's memory in the helper's log, on TVs with about 1 GB (issues #207 to #223: nearly every "TiviBro closed
   unexpectedly" comes from these, and their reports had no memory picture unless Detailed logging was on).
   Every 30 seconds it reads /proc/meminfo (what the TV has free) and the size of the TV's web app process
   (WebAppMgr, where TiviBro's page runs), and writes a "memory" line when it moved by 25 MB or more, every five
   minutes otherwise, and every time while the TV is nearly out.  The helper keeps running when the page is closed
   for lack of memory, so the next report (Report a problem, or the one sent after a close) has the last lines
   before it.  Nothing on TVs with more memory.  Cheap: a few small files read twice a minute.
   Plain ES5 for Node 0.12 (webOS 4). */
'use strict';
var fs = require('fs');

var EVERY = 30000, STEP = 25, QUIET = 5 * 60000, LOW = 150, SMALL_TV = 1600;
var timer = null, last = null, lastAt = 0, webPid = 0, kept = [];   // kept: the last 40 lines' readings, for reports

// MB from a /proc line like "MemAvailable:   212344 kB".
function kb(text, name) { var m = new RegExp('^' + name + ':\\s+(\\d+)\\s*kB', 'm').exec(text); return m ? Math.round(+m[1] / 1024) : -1; }
function meminfo() {
  try {
    var t = fs.readFileSync('/proc/meminfo', 'utf8'), avail = kb(t, 'MemAvailable');
    if (avail < 0) avail = kb(t, 'MemFree') + Math.max(0, kb(t, 'Cached'));      // older kernels have no MemAvailable
    return { total: kb(t, 'MemTotal'), free: avail };
  } catch (e) { return null; }
}
/* The web app process's size (resident, MB): its pid found once by name, looked for again when it's gone.  -1 when
   the TV doesn't let the helper read it. */
function rssOf(pid) { try { return kb(fs.readFileSync('/proc/' + pid + '/status', 'utf8'), 'VmRSS'); } catch (e) { return -1; } }
function webApp() {
  if (webPid) { var r = rssOf(webPid); if (r >= 0) return r; webPid = 0; }
  var names;
  try { names = fs.readdirSync('/proc'); } catch (e) { return -1; }
  for (var i = 0; i < names.length; i++) {
    if (!/^\d+$/.test(names[i])) continue;
    var comm = '';
    try { comm = fs.readFileSync('/proc/' + names[i] + '/comm', 'utf8').trim(); } catch (e) { continue; }
    if (comm === 'WebAppMgr') { webPid = +names[i]; return rssOf(webPid); }
  }
  return -1;
}

/* One look: { free, total, web, helper } in MB, and whether it's worth a line (see above). */
function sample() {
  var m = meminfo();
  if (!m || m.total <= 0) return null;
  var s = { free: m.free, total: m.total, web: webApp(), helper: -1 };
  try { s.helper = Math.round(process.memoryUsage().rss / 1048576); } catch (e) {}
  return s;
}
function worth(s, now) {
  if (!last) return true;
  return s.free < LOW || Math.abs(s.free - last.free) >= STEP || (s.web >= 0 && last.web >= 0 && Math.abs(s.web - last.web) >= STEP) || now - lastAt >= QUIET;
}

/* Starts the look every 30 s, on a TV with about 1 GB or less (opts.force for tests); log(entry) is the helper's. */
function start(log, opts) {
  opts = opts || {};
  if (timer) return true;
  var first = sample();
  if (!first || (first.total > SMALL_TV && !opts.force)) return false;
  function tick() {
    var s = sample(), now = Date.now();
    if (!s || !worth(s, now)) return;
    last = s; lastAt = now;
    kept.push({ t: now, free: s.free, total: s.total, web: s.web, helper: s.helper }); if (kept.length > 40) kept.shift();
    log({ lv: s.free < LOW ? 'warn' : 'info', event: 'memory', free: s.free + ' MB free of ' + s.total, web: s.web >= 0 ? s.web + ' MB' : undefined, helper: s.helper >= 0 ? s.helper + ' MB' : undefined });
  }
  tick();
  timer = setInterval(tick, opts.every || EVERY);
  if (timer.unref) timer.unref();
  return true;
}
function stop() { if (timer) clearInterval(timer); timer = null; last = null; lastAt = 0; kept = []; }
// The last look, for /ping.
function now() { return last; }
/* The readings behind the last 40 lines (an hour or more): reports show them on their own (/log), as the helper's
   log of requests can push the lines out while a channel plays. */
function history() { return kept.slice(); }

module.exports = { start: start, stop: stop, now: now, history: history, _sample: sample, _worth: worth, _kb: kb };
