/* Every channel of one list started, one at a time (Compare playlists, discussion #301): the optional check the web
   editor offers behind a warning, after the whole-list check (plscan.js).
     run(item, port, job)   item: plread's { kind: 'xtream'|'m3u', server, user, pass, m3u }; job: the editor's record,
                            filled in as it goes: { phase, total, done, ok, fail, dead, error, stop, ends }.
   - One channel at a time, a pause between, never more than one connection.  Xtream: the account's connections are
     looked at first and every 50 channels; when all are in use it waits (someone is watching) instead of taking one.
   - A channel that doesn't start is tried again an hour later, after the whole list: a channel down for a minute,
     or a provider busy for a moment, isn't called dead.  Dead: failed both times.
   - Stopped at any time (job.stop).  Portals aren't checked: their links are made by the portal for each start.
   Plain ES5 for Node 0.12 (webOS 4). */
'use strict';
var P = require('./plscan');

var MAX = 20000, LOOK_EVERY = 50, BUSY_WAIT = 60000, BUSY_MAX = 30;

function q(s) { return encodeURIComponent(s); }

// The list's live channels as { id (stream id or link), n, url }, at most MAX.
function list(it, port, cb) {
  var out = [];
  if (it.kind === 'xtream') {
    var base = String(it.server).replace(/\/+$/, ''), api = base + '/player_api.php?username=' + q(it.user) + '&password=' + q(it.pass);
    return P.eachInArray(P.relay(port, api + '&action=get_live_streams'), 180000, function (x) {
      if (out.length < MAX && x && x.stream_id != null) out.push({ id: String(x.stream_id), n: String(x.name || ''), url: base + '/live/' + q(it.user) + '/' + q(it.pass) + '/' + x.stream_id + '.ts' });
    }, function (e) { cb(e, out); });
  }
  P.open(P.relay(port, it.m3u), 60000, function (e, res) {
    if (e) return cb(e, out);
    if (res.statusCode !== 200) { res.resume(); return cb(new Error('HTTP ' + res.statusCode), out); }
    var rest = '', info = null;
    function line(l) {
      if (/^#EXTINF/i.test(l)) { info = l; return; }
      if (!info || !/^\s*[a-z]+:\/\//i.test(l)) return;
      var u = l.trim();
      // Live channels only: movies and episodes aren't channels.
      if (!/\/(movie|series)\//i.test(u) && !(/\.(mkv|mp4|avi)(\?|$)/i.test(u) && !/\/live\//i.test(u)) && out.length < MAX) out.push({ id: u, n: info.slice(info.lastIndexOf(',') + 1).trim(), url: u });
      info = null;
    }
    res.setEncoding('utf8');
    res.on('data', function (c) { var lines = (rest + c).split('\n'); rest = lines.pop(); lines.forEach(line); });
    res.on('end', function () { if (rest) line(rest); cb(null, out); });
    res.on('error', function (e2) { cb(e2, out); });
  });
}

// Xtream: are all the account's connections in use?  cb(true) when they are.  Not known (or M3U): false.
function busy(it, port, cb) {
  if (it.kind !== 'xtream') return cb(false);
  var api = String(it.server).replace(/\/+$/, '') + '/player_api.php?username=' + q(it.user) + '&password=' + q(it.pass);
  P.getJSON(P.relay(port, api), 20000, function (e, j) {
    var u = !e && j && j.user_info;
    cb(!!(u && +u.max_connections > 0 && +u.active_cons >= +u.max_connections));
  });
}

/* One pass over chans, one at a time.  done(fails) with the ones that didn't start.  Waits while every connection
   is in use, up to BUSY_MAX minutes, then gives up the pass (job.error says so). */
function pass(it, port, job, chans, onEach, done) {
  var i = 0, fails = [], waited = 0;
  (function next() {
    if (job.stop) return done(fails);
    if (i >= chans.length) return done(fails);
    var look = i % LOOK_EVERY === 0 ? busy : function (a, b, cb) { cb(false); };
    look(it, port, function (full) {
      if (full) {
        job.waiting = 'every connection is in use';
        if (++waited > BUSY_MAX) { job.error = 'every connection stayed in use, so the check stopped'; job.stop = true; return done(fails); }
        return setTimeout(next, module.exports._busyWait);
      }
      job.waiting = ''; waited = 0;
      var c = chans[i++];
      P.tryStart(port, c.url, function (good) {
        if (!good) fails.push(c);
        onEach(good);
        setTimeout(next, module.exports._gap);
      });
    });
  })();
}

/* The whole check: the list, a first pass, an hour's wait, the failed ones again.  Fills job in as it goes and sets
   job.phase 'done' at the end (also when stopped or when the list can't be read). */
function run(it, port, job) {
  job.phase = 'list'; job.total = 0; job.done = 0; job.ok = 0; job.fail = 0; job.dead = []; job.error = ''; job.started = Date.now();
  if (it.kind !== 'xtream' && it.kind !== 'm3u') { job.error = 'only Xtream and M3U lists can be checked channel by channel'; job.phase = 'done'; return; }
  list(it, port, function (e, chans) {
    if (e && !chans.length) { job.error = 'the channel list could not be read: ' + e.message; job.phase = 'done'; return; }
    job.total = chans.length; job.phase = 'first';
    pass(it, port, job, chans, function (good) { job.done++; if (good) job.ok++; else job.fail++; }, function (fails) {
      if (job.stop || !fails.length) { job.phase = 'done'; return; }
      // Tried again an hour after the first try, not straight away.
      job.phase = 'wait'; job.ends = Date.now() + module.exports._retry;
      var t = setInterval(function () {
        if (!job.stop && Date.now() < job.ends) return;
        clearInterval(t);
        if (job.stop) { job.phase = 'done'; return; }
        job.phase = 'second'; job.again = 0; job.back = 0;
        pass(it, port, job, fails, function (good) { job.again++; if (good) job.back++; }, function (still) {
          job.dead = job.stop ? [] : still.map(function (c) { return { id: c.id, n: c.n }; });
          job.phase = 'done';
        });
      }, Math.min(5000, module.exports._retry));
    });
  });
}

module.exports = { run: run, _gap: 1500, _retry: 3600000, _busyWait: BUSY_WAIT };
