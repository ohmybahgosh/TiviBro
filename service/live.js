/* Live channel lists, downloaded and shaped by the helper instead of the app.
   A big provider's get_live_streams answer (or M3U file) is tens of MB; parsed in the app it costs
   several times that for a moment (a 180,000-channel list took the app to about 270 MB while it
   loaded, and webOS closes an app at about 500 MB).  The helper is a separate process: it downloads
   the list through its own relay, shapes it with the app's own code (app/js/plshape.js, so channel
   keys and every edit stay the same) and hands the app only the channel list it keeps.

   Routes (on the relay, 127.0.0.1 only, with TiviBro's secret like /kv/):
     POST /live/xtream  { u: <relayed get_live_streams address>, uc: <relayed get_live_categories> }
       -> { groups, channels, n, cats }
     POST /live/m3u     { u: <relayed playlist address> }
       -> { groups, channels, epgUrl, bytes, vod: { movies, series } }, or 422 { kind: 'parse' } when it isn't an M3U playlist
     Either with keep: true also answers live: <id>, and the answer is kept for /kv/put?from=<id> (kv.js).
   Any other failure answers 502 and the app loads the list itself, as before.
   Plain ES5 and callbacks for Node 0.12 (webOS 4). */
'use strict';
var M3uFiles = require('./m3ufiles');
var http = require('http');
var PlShape = (function () {
  try { return require('./editor/plshape.js'); } catch (e) {}
  return require('../app/js/plshape.js');                     // the dev relay, from the repository
})();

var BODY_MAX = 64 * 1024, UNPACK_MAX = 30 * 1024 * 1024, TEXT_MAX = 400 * 1024 * 1024;

function send(res, ALLOW, code, obj) {
  var h = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  for (var k in ALLOW) h[k] = ALLOW[k];
  res.writeHead(code, h);
  res.end(JSON.stringify(obj));
}
// A relay address on this helper, read whole as text.
/* A playlist address with a space or a letter outside ASCII in it (a file name with spaces): Node refuses it with
   "Request path contains unescaped characters" thrown at once, not as an error event, and that throw took the whole
   helper down every two minutes while TiviBro asked again (issue #640).  Such characters are percent-encoded;
   anything else Node still refuses comes back as an error. */
function safeUrl(url) { return String(url).replace(/[^\x21-\x7e]/g, function (c) { return encodeURIComponent(c); }); }
function getText(url, cb) {
  var done = false;
  var finish = function (e, v, n) { if (!done) { done = true; cb(e, v, n); } };
  var req;
  try { req = http.get(safeUrl(url), onRes); } catch (e) { return finish(new Error('bad address: ' + e.message)); }
  function onRes(res) {
    if (res.statusCode !== 200) { res.resume(); return finish(new Error('HTTP ' + res.statusCode)); }
    var parts = [], size = 0;
    res.on('data', function (c) { size += c.length; if (size > TEXT_MAX) { req.abort(); return finish(new Error('too big')); } parts.push(c); });
    res.on('end', function () {
      var t;
      try { t = Buffer.concat(parts, size).toString('utf8'); parts = null; } catch (e) { return finish(new Error('too big to read: ' + e.message)); }
      finish(null, t, size);
    });
    res.on('error', finish);
  }
  req.on('error', finish);
  req.setTimeout(180000, function () { req.abort(); finish(new Error('timed out')); });
}
function getJSON(url, cb) {
  getText(url, function (e, t) {
    if (e) return cb(e);
    var j; try { j = JSON.parse(t); } catch (x) { return cb(new Error('not JSON (' + t.length + ' characters)')); }
    cb(null, j);
  });
}

/* The answer, also kept as a file (live~<id>.json beside the kv store) when the app asks (keep), so the
   app can save it as the playlist's cache with /kv/put?from=<id> instead of turning tens of MB of
   channels back into text itself: on a small TV that copy was the moment memory ran out (issues #24,
   #25: 187,000 channels).  The id comes back in the answer (live); no file, no id. */
var KEEP_FOR = 15 * 60000;
function reply(res, ALLOW, obj, keep, log) {
  if (!keep) return send(res, ALLOW, 200, obj);
  var dir = null, id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  try { var Kv = require('./kv'); dir = Kv.liveDir(); } catch (e) { dir = null; }
  if (!dir) return send(res, ALLOW, 200, obj);
  obj.live = id;
  var text = JSON.stringify(obj), f = require('path').join(dir, 'live~' + id + '.json');
  obj = null;
  // Old ones nobody claimed (the app closed meanwhile).
  try { require('fs').readdirSync(dir).forEach(function (n) { if (/^live~[a-z0-9]+\.json$/.test(n)) { var q = require('path').join(dir, n); try { if (Date.now() - require('fs').statSync(q).mtime.getTime() > KEEP_FOR) require('fs').unlinkSync(q); } catch (e) {} } }); } catch (e) {}
  require('fs').writeFile(f, text, function (e) {
    if (e) { require('fs').unlink(f, function () {}); if (log) log({ lv: 'warn', event: 'live list not kept', e: e.message }); text = text.replace('"live":"' + id + '"', '"live":""'); }
    var h = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
    for (var k in ALLOW) h[k] = ALLOW[k];
    res.writeHead(200, h);
    res.end(text);
    text = null;
  });
}

var LIVE_ROUTES = { '/live/xtream': 1, '/live/m3u': 1, '/live/forget-file': 1, '/live/keep-files': 1, '/live/file-pack': 1, '/live/file-unpack': 1, '/live/file-picked': 1 };

/* Playlist files (m3ufiles.js) for the app: keep-files lets go of files no playlist uses ({ keep: addresses }),
   file-pack answers a file for a backup ({ u } -> { gz }), file-unpack puts one back from a backup ({ u, gz }). */
function fileRoute(route, q, u, res, ALLOW, log) {
  if (route === '/live/keep-files') {
    return M3uFiles.tidy(Array.isArray(q.keep) ? q.keep : [], function (n) {
      if (n && log) log({ lv: 'info', event: 'playlist files let go', n: n });
      send(res, ALLOW, 200, { ok: true, removed: n });
    });
  }
  if (!M3uFiles.isRef(u)) return send(res, ALLOW, 400, { error: 'not a playlist file' });
  if (route === '/live/file-pack') return M3uFiles.pack(u, function (e, gz) { send(res, ALLOW, e ? 404 : 200, e ? { error: e.message } : { gz: gz }); });
  M3uFiles.unpack(u, q.gz, function (e) { send(res, ALLOW, e ? 400 : 200, e ? { error: e.message } : { ok: true }); });
}

/* An M3U file picked on an Android box (android/tv TvActivity.pickFile copies it to the app's cache, picked/): kept as
   a playlist file like one sent from the phone ({ path } -> { ref, channels }), and the copy let go.  Only a file in
   that folder: never a way to read anything else. */
function picked(q, res, ALLOW, log) {
  var base = process.env.TMPDIR ? require('path').join(process.env.TMPDIR, 'picked') + require('path').sep : '';
  var f = require('path').resolve(String(q && q.path || ''));
  if (!base || f.indexOf(base) !== 0) return send(res, ALLOW, 400, { error: 'not a picked file' });
  require('fs').readFile(f, 'utf8', function (e, text) {
    require('fs').unlink(f, function () {});
    if (e) return send(res, ALLOW, 404, { error: 'The file wasn\'t there any more.  Pick it again.' });
    M3uFiles.save(text, function (e2, r) {
      if (log) log({ lv: e2 ? 'warn' : 'info', event: 'playlist file from the box', channels: r && r.channels, error: e2 ? e2.message : null });
      send(res, ALLOW, e2 ? 400 : 200, e2 ? { error: e2.message } : r);
    });
  });
}

/* The live routes (/live/...): the channel list read by the helper, playlist files sent from the editor or phone, and
   keeping or forgetting them. */
function handle(req, res, ALLOW, log, port) {
  var route = req.url.split('?')[0];
  if (req.method !== 'POST' || !LIVE_ROUTES[route]) return send(res, ALLOW, 404, { error: 'unknown live route' });
  var body = '', over = false, max = route === '/live/file-unpack' ? UNPACK_MAX : BODY_MAX;   // a backup's copy of a file can be large
  req.on('data', function (c) { if (over) return; body += c; if (body.length > max) { over = true; send(res, ALLOW, 413, { error: 'too large' }); } });
  req.on('end', function () {
    if (over) return;
    var q; try { q = JSON.parse(body); } catch (e) { return send(res, ALLOW, 400, { error: 'bad request' }); }
    // Only this helper's own relay addresses: never a way to reach anything else.
    var mine = new RegExp('^http://127\\.0\\.0\\.1:' + port + '/(?:ua/[A-Za-z0-9_-]+/)?x/https?/');
    var u = String(q && q.u || ''), uc = String(q && q.uc || '');
    // A playlist sent as a file (m3ufiles.js, discussion #246): read from TiviBro's storage; forget-file: its playlist was removed.
    var isFile = route !== '/live/xtream' && M3uFiles.isRef(u);
    if (route === '/live/file-picked') return picked(q, res, ALLOW, log);
    if (route === '/live/forget-file') { if (isFile) M3uFiles.remove(u); return send(res, ALLOW, 200, { ok: true }); }
    if (route === '/live/keep-files' || route === '/live/file-pack' || route === '/live/file-unpack') return fileRoute(route, q, u, res, ALLOW, log);
    if (!isFile && (!mine.test(u) || (route === '/live/xtream' && !mine.test(uc)))) return send(res, ALLOW, 400, { error: 'not a relay address' });
    var t0 = Date.now();
    if (route === '/live/xtream') {
      getJSON(uc, function (e1, cats) {
        if (e1) return send(res, ALLOW, 502, { error: 'categories: ' + e1.message });
        /* The channels read as they arrive (jsonstream.js): never the provider's whole answer as one string and
           its parse at once (57,000 channels on a 1 GB TV, issues #140 to #171). */
        var streams = [];
        require('./jsonstream').streamArray(u, function (x) { streams.push(x); }, function (e, got) {
          if (e) { if (log) log({ lv: 'warn', event: 'live list failed', e: e.message }); return send(res, ALLOW, 502, { error: e.message }); }
          if (!got.array) return send(res, ALLOW, 502, { error: 'the provider did not send a list' });
          var d = PlShape.xtream(cats, streams), n = streams.length, nc = Array.isArray(cats) ? cats.length : 0;
          streams = null; cats = null;
          if (log) log({ lv: 'info', event: 'live list', n: n, off: d.off || 0, ms: Date.now() - t0 });
          reply(res, ALLOW, { groups: d.groups, channels: d.channels, n: n, cats: nc, off: d.off || 0 }, !!q.keep, log);
        });
      });
      return;
    }
    (isFile ? M3uFiles.read : getText)(u, function (e, t, size) {
      if (e) { if (log) log({ lv: 'warn', event: 'live list failed', e: e.message }); return send(res, ALLOW, 502, { error: e.message }); }
      if (t.indexOf('#EXTM3U') < 0 && t.indexOf('#EXTINF') < 0) return send(res, ALLOW, 422, { kind: 'parse', error: 'not an M3U playlist', head: t.slice(0, 200) });
      // Movies and shows in the list become Movies and Shows (kept here for /vod/, vod.js), not channels.
      var d = PlShape.parseM3U(t, { vod: true });
      t = null;
      var v = d.vod, counts = { movies: v.movie.rows.length, series: v.series.rows.length };
      if (log) log({ lv: 'info', event: 'live m3u', n: d.channels.length, movies: counts.movies, shows: counts.series, ms: Date.now() - t0 });
      if (q.pl && (counts.movies || counts.series)) require('./vod').saveM3u(String(q.pl), String(q.sig || ''), v, log);
      d.vod = null; v = null;
      reply(res, ALLOW, { groups: d.groups, channels: d.channels, epgUrl: d.epgUrl, bytes: size, vod: counts }, !!q.keep, log);
    });
  });
}

module.exports = { handle: handle, safeUrl: safeUrl, _getText: getText };
