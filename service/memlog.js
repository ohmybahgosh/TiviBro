/* The TV's memory in the helper's log, on TVs with about 1 GB (issues #207 to #223: nearly every "TiviBro closed
   unexpectedly" comes from these, and their reports had no memory picture unless Detailed logging was on).
   Every 30 seconds it reads /proc/meminfo (what the TV has free) and the size of the TV's web app process
   (WebAppMgr, where TiviBro's page runs), and writes a "memory" line when it moved by 25 MB or more, every five
   minutes otherwise, and every time while the TV is nearly out.  The helper keeps running when the page is closed
   for lack of memory, so the next report (Report a problem, or the one sent after a close) has the last lines
   before it.  Nothing on TVs with more memory.  Cheap: a few small files read twice a minute, never holding up the helper.
   Plain ES5 for Node 0.12 (webOS 4). */
'use strict';
var fs = require('fs');

var EVERY = 30000, STEP = 25, QUIET = 5 * 60000, LOW = 150, SMALL_TV = 1600;
var timer = null, last = null, lastAt = 0, webPid = 0, kept = [];   // kept: the last 40 lines' readings, for reports

// MB from a /proc line like "MemAvailable:   212344 kB".
function kb(text, name) { var m = new RegExp('^' + name + ':\\s+(\\d+)\\s*kB', 'm').exec(text); return m ? Math.round(+m[1] / 1024) : -1; }
/* Every read is asynchronous, and one look at a time (issues #256, #261: a webOS 5 TV's helper stopped answering for
   good about two minutes after it started, its port taking connections and nothing coming back).  A /proc read that
   doesn't come back then holds up this look only, in Node's file thread, never the helper itself. */
function read(f, cb) { fs.readFile(f, 'utf8', function (e, t) { cb(e ? null : t); }); }
function meminfo(cb) {
  read('/proc/meminfo', function (t) {
    if (t == null) return cb(null);
    var avail = kb(t, 'MemAvailable');
    if (avail < 0) avail = kb(t, 'MemFree') + Math.max(0, kb(t, 'Cached'));      // older kernels have no MemAvailable
    cb({ total: kb(t, 'MemTotal'), free: avail });
  });
}
/* The web app process's size (resident, MB): its pid found once by name, looked for again when it's gone.  -1 when
   the TV doesn't let the helper read it. */
function rssOf(pid, cb) { read('/proc/' + pid + '/status', function (t) { cb(t == null ? -1 : kb(t, 'VmRSS')); }); }
function webApp(cb) {
  if (webPid) return rssOf(webPid, function (r) { if (r >= 0) return cb(r); webPid = 0; find(); });
  find();
  // The processes one by one (their names, /proc/<pid>/comm) until WebAppMgr: a few hundred small reads, once.
  function find() {
    fs.readdir('/proc', function (e, names) {
      if (e) return cb(-1);
      names = names.filter(function (n) { return /^\d+$/.test(n); });
      (function next(i) {
        if (i >= names.length) return cb(-1);
        read('/proc/' + names[i] + '/comm', function (c) {
          if (c != null && c.trim() === 'WebAppMgr') { webPid = +names[i]; return rssOf(webPid, cb); }
          next(i + 1);
        });
      })(0);
    });
  }
}

/* One look: cb({ free, total, web, helper } in MB), or cb(null) when the TV doesn't say. */
function sample(cb) {
  meminfo(function (m) {
    if (!m || m.total <= 0) return cb(null);
    webApp(function (web) {
      var s = { free: m.free, total: m.total, web: web, helper: -1 };
      try { s.helper = Math.round(process.memoryUsage().rss / 1048576); } catch (e) {}
      cb(s);
    });
  });
}
function worth(s, now) {
  if (!last) return true;
  return s.free < LOW || Math.abs(s.free - last.free) >= STEP || (s.web >= 0 && last.web >= 0 && Math.abs(s.web - last.web) >= STEP) || now - lastAt >= QUIET;
}

/* Starts the look every 30 s, on a TV with about 1 GB or less (opts.force for tests); log(entry) is the helper's.
   The TV's size from Node (os.totalmem), so deciding reads nothing from /proc. */
function start(log, opts) {
  opts = opts || {};
  if (timer) return true;
  var total = 0; try { total = require('os').totalmem() / 1048576; } catch (e) {}
  if (!(total > 0) || (total > SMALL_TV && !opts.force)) return false;
  var busy = false;
  function tick() {
    if (busy) return;                                  // the last look hasn't come back: never two at once
    busy = true;
    sample(function (s) {
      busy = false;
      var now = Date.now();
      if (!s || !worth(s, now)) return;
      last = s; lastAt = now;
      kept.push({ t: now, free: s.free, total: s.total, web: s.web, helper: s.helper }); if (kept.length > 40) kept.shift();
      log({ lv: s.free < LOW ? 'warn' : 'info', event: 'memory', free: s.free + ' MB free of ' + s.total, web: s.web >= 0 ? s.web + ' MB' : undefined, helper: s.helper >= 0 ? s.helper + ' MB' : undefined });
    });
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
