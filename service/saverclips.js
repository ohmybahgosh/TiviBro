/* The screensaver's video looks (Settings > Appearance > Screensaver): "From the space station" (NASA's footage from
   the International Space Station, public domain, "Earth Views", JSC 2021, three loops, about 27 MB), and the
   northern lights and the nebula, drawn as video by scripts/saver-loops.js because a TV's graphics chip can't draw
   them smoothly (about 18 MB each).  They aren't in the app: each comes from TiviBro's own GitHub release (tag
   below, checked by SHA-256) onto the TV's storage the first time its look is turned on, and plays from there.

     GET  /saver/status                  { state: none | getting | ready | failed, percent, have: [names], size, error }
     POST /saver/get?names=a,b           download those (all when none are named); answers at once with the status
     POST /saver/remove?names=a,b        delete those (Settings: "Remove downloaded looks")
     GET  /saver/clip/<name>.mp4         one loop, for the TV's player (with Range; no secret, as it can't send one)

   Plain ES5 for Node 0.12 (webOS 4). */
'use strict';
var fs = require('fs'), path = require('path');
var Ffmpeg = require('./ffmpeg'), Storage = require('./storage');

var TAG = 'saver-footage-1';
var BASE = 'https://github.com/ohmybahgosh/TiviBro/releases/download/' + TAG + '/';
// The loops and their checksums (scripts/saver-footage.sh makes the first three from NASA's film, scripts/saver-loops.js
// the last two; the release holds the same files).
var CLIPS = {
  orbit: '1e539a77e79b9e7e22d8b2ea6a55167561516cb9c02c0e58d5ca618b16285d25',
  station: '3db6c48c57cbc2296fcabc68bfd3045a9ce5e68eb1b0327d1d3380eedb8c609a',
  drift: '38b3604069b24ed3d68bbaf357b8811de7b4c990ad1ef6d220f5631e9902142d',
  aurora: 'bce3cde7a18c1696d39b12a34479f63d08292263a1ec7f488445b80bdff6938e',
  nebula: '0320b2ca8068c3e9cdb42f7311e9969fb294be4c5ebfa405c05dbd781411df40'
};
var MAX = 40 * 1024 * 1024;

var cfg = { base: BASE, clips: CLIPS, dir: null };
var dl = { state: 'none', percent: 0, error: '' }, getting = false;

function dir() { return cfg.dir || Storage.sub('saver'); }
function fileOf(name) { return path.join(dir(), name + '.mp4'); }
function names() { return Object.keys(cfg.clips); }
function have() { return names().filter(function (n) { try { return fs.statSync(fileOf(n)).isFile(); } catch (e) { return false; } }); }

/* Where things stand, for Settings and saver.js. */
function status() {
  var h = have(), size = 0;
  h.forEach(function (n) { try { size += fs.statSync(fileOf(n)).size; } catch (e) {} });
  // ready: everything asked for last is here (each look checks its own files in have).
  var state = getting ? 'getting' : dl.state === 'failed' ? 'failed' : h.length ? 'ready' : 'none';
  return { state: state, percent: getting ? dl.percent : state === 'ready' ? 100 : 0, have: h, size: size, error: state === 'failed' ? dl.error : '' };
}

/* The loops still missing of [want] (all of them when not given), one after the other, each checked before it is
   kept.  cb(err) at the end. */
function get(cb, log, want) {
  cb = cb || function () {};
  if (getting) return cb(null);
  var todo = (want && want.length ? want : names()).filter(function (n) { return cfg.clips[n] && have().indexOf(n) < 0; }), total = todo.length, done = 0;
  if (!total) return cb(null);
  getting = true; dl.state = 'getting'; dl.percent = 0; dl.error = '';
  function end(e) {
    getting = false; dl.state = e ? 'failed' : 'ready'; dl.error = e ? e.message : '';
    if (log) log({ lv: e ? 'warn' : 'info', event: e ? 'screensaver footage download failed' : 'screensaver footage ready', e: e ? e.message : undefined });
    cb(e);
  }
  (function next() {
    if (!todo.length) return end(null);
    var n = todo.shift(), file, part;
    try { file = fileOf(n); part = file + '.part'; } catch (e) { return end(e); }
    Ffmpeg.download(cfg.base + n + '.mp4', part, MAX, function (got, size) { if (size) dl.percent = Math.floor((done + got / size) * 100 / total); }, function (e) {
      if (e) { try { fs.unlinkSync(part); } catch (x) {} return end(e); }
      Ffmpeg.sha256(part, function (e2, h) {
        if (e2 || h !== cfg.clips[n]) { try { fs.unlinkSync(part); } catch (x) {} return end(e2 || new Error('the download didn\'t match (checksum)')); }
        try { fs.renameSync(part, file); } catch (e3) { return end(e3); }
        done++; next();
      });
    });
  })();
}

// Deletes [which] loops (all when not given).
function remove(which) { (which && which.length ? which : names()).forEach(function (n) { if (cfg.clips[n]) try { fs.unlinkSync(fileOf(n)); } catch (e) {} }); dl.state = 'none'; dl.error = ''; }
// The names in ?names=a,b, only ours.
function namesIn(url) { var m = /[?&]names=([a-z,]{1,200})/.exec(url); return m ? m[1].split(',').filter(function (n) { return !!cfg.clips[n]; }) : []; }

/* One loop for the TV's player, with Range so it can loop and seek.  Only our own names. */
function serveClip(req, res, ALLOW, name) {
  var file; try { file = fileOf(name); } catch (e) { file = ''; }
  fs.stat(file, function (e, st) {
    if (e || !st.isFile()) { res.writeHead(404, ALLOW); return res.end(); }
    var size = st.size, m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || ''), from = 0, to = size - 1;
    if (m) { if (m[1]) from = +m[1]; if (m[2]) to = Math.min(+m[2], size - 1); if (!m[1] && m[2]) { from = Math.max(0, size - +m[2]); to = size - 1; } }
    if (from > to || from >= size) { res.writeHead(416, Object.assign({ 'Content-Range': 'bytes */' + size }, ALLOW)); return res.end(); }
    var h = Object.assign({ 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': to - from + 1, 'Cache-Control': 'max-age=86400' }, ALLOW);
    if (m) h['Content-Range'] = 'bytes ' + from + '-' + to + '/' + size;
    res.writeHead(m ? 206 : 200, h);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file, { start: from, end: to }).on('error', function () { res.end(); }).pipe(res);
  });
}

/* The helper's routes (proxy.js): the clip itself, and status, get and remove (those behind TiviBro's secret). */
function handle(req, res, ALLOW, log) {
  var u = req.url.split('?')[0], cm = /^\/saver\/clip\/([a-z]{1,20})\.mp4$/.exec(u);
  if (cm) return cfg.clips[cm[1]] ? serveClip(req, res, ALLOW, cm[1]) : (res.writeHead(404, ALLOW), res.end());
  var reply = function (code, o) { res.writeHead(code, Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, ALLOW)); res.end(JSON.stringify(o)); };
  if (u === '/saver/status') return reply(200, status());
  if (u === '/saver/get' && req.method === 'POST') { get(null, log, namesIn(req.url)); return reply(200, status()); }
  if (u === '/saver/remove' && req.method === 'POST') { if (!getting) remove(namesIn(req.url)); return reply(200, status()); }
  reply(404, { error: 'not found' });
}

module.exports = { handle: handle, status: status, get: get, remove: remove, TAG: TAG, CLIPS: CLIPS, _config: function (o) { for (var k in o) cfg[k] = o[k]; } };
