/* Movie and show lists, slimmed by the helper instead of the app.
   A big provider's get_vod_streams answer can be 60 MB or more (160,000 movies, each with a dozen
   fields the lists never use).  Parsing that in the app costs several times its size for a moment,
   on top of the live channels, and webOS closes an app that passes roughly 500 MB.  The helper is a
   separate process, so it downloads and parses the list here and hands the app only what the Movies
   and Shows screens show, as compact rows.

   Route (on the relay, 127.0.0.1 only):
     POST /vod/slim   { kind: 'movie'|'series', u: <relayed player_api address> }
       -> { v: 1, kind, n, rows }   movie  rows: [id, name, cover, rating, ext, cat, added]
                                    series rows: [id, name, cover, plot, rating, year, cat, added]
     POST /vod/list   { pl, sig, kind, u, uc, maxAge, refresh, picked, navLang, hidden }
       -> { v: 2, kind, at, cats, langs, keep, total, adultCat, rows }
       The full list (u: the titles, uc: the categories) is kept on the TV's storage, not in the app,
       so an old TV's small browser storage never fills up and the app never holds every language.
       Each call answers from the copy kept here (memory for a few minutes, then the file) until it
       is maxAge old (0: until refresh), and returns only what shows: the languages picked, without
       hidden categories (vodview.js, shared with the app).  Rows are the slim rows plus
       [lang, q (4K), adult, p (the code taken off the name)].
     POST /vod/list   { pl, sig, kind, m3u: 1, picked, navLang, hidden }
       An M3U playlist's movies and shows: the same answer, from what the helper kept when it read the
       list (saveM3u, called by live.js).  Nothing is downloaded here.
     POST /vod/m3u    { pl, op: 'series', id }  -> the show's episodes, shaped like Xtream's get_series_info
                      { pl, op: 'url', id }     -> { url } for a movie
   The address goes in the body, not the query, so it never shows in a log line.  It must be a relay
   address on this TV, so the download gets the playlist's User-Agent and the relay's DNS cache.
   Plain ES5 and callbacks for Node 0.12 (webOS 4). */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path');
var VodView = (function () {
  try { return require('./editor/vodview.js'); } catch (e) {}
  return require('../app/js/vodview.js');                       // the dev relay, from the repository
})();
var Kv = require('./kv');

var PLOT_MAX = 300;
var BODY_MAX = 64 * 1024;

function str(v) { return v == null ? '' : String(v); }
// One title as a compact row (movie or show), or null for anything that isn't one.
function slimOne(kind, x) {
  if (!x || typeof x !== 'object') return null;
  if (kind === 'series') return [x.series_id, str(x.name), str(x.cover), str(x.plot).slice(0, PLOT_MAX), str(x.rating),
    str(x.releaseDate || x.release_date).slice(0, 4), str(x.category_id), +x.last_modified || 0];
  return [x.stream_id, str(x.name), str(x.stream_icon), str(x.rating), str(x.container_extension) || 'mp4', str(x.category_id), +x.added || 0];
}
function slim(kind, list) {
  var rows = [];
  for (var i = 0; i < list.length; i++) { var r = slimOne(kind, list[i]); if (r) rows.push(r); }
  return rows;
}

function send(res, ALLOW, code, obj) {
  var h = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  for (var k in ALLOW) h[k] = ALLOW[k];
  res.writeHead(code, h);
  res.end(JSON.stringify(obj));
}

// Fetches a relay address on this helper and parses the JSON answer.
function getJSON(url, cb, ms) {
  var done = false;
  function finish(e, v) { if (!done) { done = true; cb(e, v); } }
  var req = http.get(url, function (res) {
    if (res.statusCode !== 200) { res.resume(); return finish(new Error('HTTP ' + res.statusCode)); }
    var parts = [], size = 0;
    res.on('data', function (c) { parts.push(c); size += c.length; });
    res.on('end', function () {
      var text;
      try { text = Buffer.concat(parts, size).toString('utf8'); parts = null; } catch (e) { return finish(new Error('too big to read: ' + e.message)); }
      try { finish(null, JSON.parse(text)); } catch (e2) { finish(new Error('not JSON (' + size + ' bytes)')); }
    });
    res.on('error', function (e) { finish(e); });
  });
  req.on('error', function (e) { finish(e); });
  req.setTimeout(ms || 180000, function () { req.abort(); finish(new Error('timed out')); });
}

// A big list read as it arrives, a title at a time (service/jsonstream.js).
var streamArray = require('./jsonstream').streamArray;

/* ---------- the full lists, kept here ---------- */
/* The lists last read, kept a few minutes for the next screen; one minute on a TV with about 1 GB or less, where
   100,000 titles in the helper's memory weigh on everything else (issue #244). */
/* A 2 GB TV (MID) gets the same minute and a cap a little higher (keep): one with 188,000 movies and 51,000 shows held
   both, 103 MB of heap, and stalled up to 9 s while a channel played through it (issues #531 to #533). */
var TOTAL = require('os').totalmem(), SMALL = TOTAL < 1600 * 1048576, MID = !SMALL && TOTAL < 2600 * 1048576, memo = {}, MEMO_MS = (SMALL || MID ? 1 : 3) * 60000;
function dir() { return Kv.sub('vod'); }
function fileOf(pl, kind) { return path.join(dir(), String(pl || 'p').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) + '-' + kind + '.json'); }
/* Reads a kept list (memory first, then its file).  want: the playlist's sig (its server and login) when only that
   login's list will do.  A list kept for another login (the server or login was changed in the editor) is never
   parsed or held: a 1.3 GB TV parsed the old login's 187,123 titles, the helper stalled 12 s at 145 MB, and the
   TV closed TiviBro while the new login's list downloaded (issue #429). */
function readList(pl, kind, cb, want) {
  var key = pl + '|' + kind, m = memo[key];
  if (m && want != null && m.d.sig !== want) { delete memo[key]; m = null; }
  if (m) { m.used = Date.now(); return cb(m.d); }
  var f; try { f = fileOf(pl, kind); } catch (e) { return cb(null); }
  sigOf(f, function (s) {
    if (want != null && s !== null && s !== want) return cb(null);
    fs.readFile(f, 'utf8', function (e, text) {
      if (e) return cb(null);
      var d = null; try { d = JSON.parse(text); } catch (e2) {}
      text = null;
      if (want != null && d && d.sig !== want) return cb(null);
      cb(d && d.v === 2 && Array.isArray(d.rows) ? keep(pl, kind, d) : null);
    });
  });
}
/* A kept file's sig from its first bytes (writeList saves v, at and sig ahead of the rows), or null when it can't
   be told that way: the file is then read whole. */
function sigOf(f, cb) {
  fs.open(f, 'r', function (e, fd) {
    if (e) return cb(null);
    var b = new Buffer(1024);                                  // eslint-disable-line no-buffer-constructor
    fs.read(fd, b, 0, b.length, 0, function (e2, n) {
      fs.close(fd, function () {});
      var m = !e2 && /^\{"v":2,"at":\d+,"sig":"([^"\\]*)"/.exec(b.toString('utf8', 0, n || 0));
      cb(m ? m[1] : null);
    });
  });
}
// What this keeps in memory now: the lists and their titles, for the helper's own record (service.js lagDoing).
function held() { var n = 0; Object.keys(memo).forEach(function (k) { n += (memo[k].d && memo[k].d.rows || []).length; }); return { lists: Object.keys(memo).length, titles: n }; }
/* Keeps a list in memory for the next ask.  On a TV with about 1 GB, lists asked for longest ago leave memory past
   SMALL_TITLES titles in all (the newest always stays): four playlists of one provider held two lists of 228,078
   titles at once (299 MB) and the TV closed TiviBro (issue #341).  They stay in their files and are read again
   when asked for. */
/* And any TV at most BIG_TITLES: an 86" NANO81 (webOS 25) held four lists of 379,358 titles, 332 MB of heap, stalled
   17 s and closed (issue #536). */
var SMALL_TITLES = 100000, MID_TITLES = 150000, BIG_TITLES = 250000;
function keep(pl, kind, d) {
  var key = pl + '|' + kind, cap = SMALL ? SMALL_TITLES : MID ? MID_TITLES : BIG_TITLES;
  memo[key] = { d: d, used: Date.now() };
  var n = (d.rows || []).length;
  Object.keys(memo).filter(function (k) { return k !== key; }).sort(function (a, b) { return memo[b].used - memo[a].used; })
    .forEach(function (k) { n += (memo[k].d.rows || []).length; if (n > cap) delete memo[k]; });
  return d;
}
function writeList(pl, kind, d, cb) {
  var f;
  try { f = fileOf(pl, kind); } catch (e) { return cb(e); }
  var tmp = f + '.' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.tmp';    // two saves at once never share one
  fs.writeFile(tmp, JSON.stringify(d), function (e) {
    if (e) { fs.unlink(tmp, function () {}); return cb(e); }
    fs.rename(tmp, f, cb);
  });
}
// Lists not asked for in a while leave memory (the file stays).
setInterval(function () { var now = Date.now(); Object.keys(memo).forEach(function (k) { if (now - memo[k].used > MEMO_MS) delete memo[k]; }); }, 60000).unref();
function forget(pl) {
  Object.keys(memo).forEach(function (k) { if (k.indexOf(pl + '|') === 0) delete memo[k]; });
  ['movie', 'series', 'm3u'].forEach(function (kind) { try { fs.unlinkSync(fileOf(pl, kind)); } catch (e) {} });
  delete links[pl];
}

/* An M3U playlist's library (PlShape.parseM3U with { vod: true }): the movie and show lists in the same
   files as an Xtream login's, marked m3u, and the links in a third file, read when a title is opened. */
var links = {};          // pl -> { at, used, urls } for a few minutes
function saveM3u(pl, sig, vod, log, cb) {
  var at = Date.now(), left = 3, failed = null;
  function one(e) { if (e && !failed) failed = e; if (--left === 0) { if (failed && log) log({ lv: 'warn', event: 'm3u library not saved', e: failed.message }); if (cb) cb(failed); } }
  Object.keys(memo).forEach(function (k) { if (k.indexOf(pl + '|') === 0) delete memo[k]; });
  delete links[pl];
  ['movie', 'series'].forEach(function (kind) {
    var d = { v: 2, at: at, sig: sig, m3u: 1, rows: vod[kind].rows, cats: vod[kind].cats };
    writeList(pl, kind, d, one);
    keep(pl, kind, d);
  });
  writeList(pl, 'm3u', { at: at, sig: sig, urls: vod.urls }, one);
}
function readLinks(pl, cb) {
  var c = links[pl];
  if (c) { c.used = Date.now(); return cb(c.urls); }
  var f; try { f = fileOf(pl, 'm3u'); } catch (e) { return cb(null); }
  fs.readFile(f, 'utf8', function (e, text) {
    var d = null; try { d = !e && JSON.parse(text); } catch (x) {}
    if (!d || !d.urls) return cb(null);
    links[pl] = { used: Date.now(), urls: d.urls };
    cb(d.urls);
  });
}
setInterval(function () { var now = Date.now(); Object.keys(links).forEach(function (k) { if (now - links[k].used > MEMO_MS) delete links[k]; }); }, 60000).unref();
// /vod/m3u: a movie or episode's link from a playlist's M3U movies and shows kept on the TV.
function m3u(q, res, ALLOW) {
  var pl = str(q.pl), id = str(q.id);
  if (!pl || !id) return send(res, ALLOW, 400, { error: 'bad request' });
  readLinks(pl, function (u) {
    if (!u) return send(res, ALLOW, 404, { error: 'This playlist\'s movies and shows are not on the TV yet.  Reload the channel list.' });
    function link(x) { return x && u.p[x[0]] != null ? u.p[x[0]] + x[1] : ''; }
    if (q.op === 'url') {
      var url = link(u.m[id]);
      return url ? send(res, ALLOW, 200, { url: url }) : send(res, ALLOW, 404, { error: 'That movie is no longer in this playlist.' });
    }
    var eps = u.s[id];
    if (!eps) return send(res, ALLOW, 404, { error: 'That show is no longer in this playlist.' });
    var by = {}, seen = {};
    eps.forEach(function (e) {
      var r = e[3] || '', m = /\.([a-z0-9]{2,4})(?:\?|$)/i.exec(r), eid = id + '_' + e[0] + '_' + e[1];
      if (seen[eid]) eid += '_' + (seen[eid]++); else seen[eid] = 1;            // the same episode twice: both kept
      (by[e[0]] = by[e[0]] || []).push({ id: eid, episode_num: e[1], title: 'Episode ' + e[1],
        container_extension: m ? m[1].toLowerCase() : 'mp4', direct_source: link([e[2], r]) });
    });
    Object.keys(by).forEach(function (sn) { by[sn].sort(function (a, b) { return a.episode_num - b.episode_num; }); });
    send(res, ALLOW, 200, { info: {}, episodes: by });
  });
}

// What shows: the shared view over objects made from the rows, then back to rows with the tags.
function shown(kind, d, q) {
  var base = kind === 'series' ? 8 : 7, items = d.items;
  if (!items) {
    items = d.items = d.rows.map(function (r) { return { r: r, name: r[1], cat: String(r[base - 2]) }; });
  }
  var v = VodView.view({ cats: d.cats, items: items }, { picked: Array.isArray(q.picked) ? q.picked : undefined, navLang: str(q.navLang), hidden: Array.isArray(q.hidden) ? q.hidden.map(String) : [] });
  return { v: 2, kind: kind, at: d.at, cats: d.cats, langs: v.langs, keep: v.keep, total: v.total, adultCat: v.adultCat,
    rows: v.items.map(function (it) { var r = it.r.slice(0, base); r[1] = it.name; r.push(it.lang || '', it.q || '', it.adult ? 1 : 0, it.p || ''); return r; }) };
}

/* /vod/list: a playlist's movies or shows as the helper keeps them (read from the provider or an M3U), sent to the
   app in pieces, or that they need reading again. */
function list(q, res, ALLOW, log, port) {
  var kind = q.kind === 'series' ? 'series' : 'movie', pl = str(q.pl), sig = str(q.sig), maxAge = +q.maxAge || 0;
  if (q.m3u) {
    if (!pl) return send(res, ALLOW, 400, { error: 'bad request' });
    return readList(pl, kind, function (d) {
      if (!d || !d.m3u) return send(res, ALLOW, 404, { error: 'This playlist\'s movies and shows are not on the TV yet.  Reload the channel list.' });
      send(res, ALLOW, 200, shown(kind, d, q));
    });
  }
  var mine = new RegExp('^http://127\\.0\\.0\\.1:' + port + '/(?:(?:ua/[A-Za-z0-9_-]+/)?x/https?/|stalker/xc/player_api\\.php\\?)');   // a Stalker portal's, as Xtream (stalker.js)
  if (!pl || !mine.test(str(q.u)) || !mine.test(str(q.uc))) return send(res, ALLOW, 400, { error: 'not a relay address' });
  readList(pl, kind, function (d) { got(d && d.sig === sig ? d : null); }, sig);
  /* Sends a movie or show list the helper keeps when it is fresh, or reads it from the provider (one read per list at
     a time) and keeps it. */
  function got(d) {
  // An empty copy is never fresh: one saved during a provider's outage was kept for good (issue #110).
  var fresh = d && d.rows && d.rows.length && !q.refresh && (maxAge <= 0 || Date.now() - d.at < maxAge);
  if (fresh) return send(res, ALLOW, 200, shown(kind, d, q));
  /* One download per list at a time (issue #132): Search asks again with each letter typed (/vod/find), and a
     provider with 160,000 movies took 45 to 85 s a time, so "ab" and "abc" fetched and parsed it twice at once,
     the helper stopped answering, and a 1 GB TV closed TiviBro.  A second ask waits for the first one's list. */
  var key = pl + '|' + kind + '|' + sig;
  if (fetching[key]) return fetching[key].push(answer);
  fetching[key] = [answer];
  fetchList(function (e, nd) { var ws = fetching[key] || []; delete fetching[key]; ws.forEach(function (w) { w(e, nd); }); });
  function answer(e, nd) {
    if (!e) return send(res, ALLOW, 200, shown(kind, nd, q));
    // The copy kept here, however old, unless it is empty: then the reason shows instead of "Nothing to show yet" (issue #110).
    if (d && d.rows && d.rows.length) return send(res, ALLOW, 200, shown(kind, d, q));
    send(res, ALLOW, 502, { error: e.message });
  }
  /* Reads a movie or show list from the provider (an Xtream panel or a Stalker portal through the helper), waiting
     longer for a slow portal, then parses and keeps it. */
  function fetchList(done) {
  var t0 = Date.now();
  /* A Stalker portal sends a dozen titles a page: 34,000 movies took several minutes (issue #118), and the app
     shows how far it has come (stalker.js /stalker/progress), so wait for it.  Its silent connection is the
     helper's own, here on the TV. */
  var slow = /\/stalker\/xc\//.test(str(q.u)) ? 30 * 60000 : 0;
  getJSON(str(q.uc), function (e1, cats) {
    // The titles, slimmed one by one as they arrive (streamArray): never the whole answer in memory at once.
    var rows = [];
    streamArray(str(q.u), function (x) { var r = slimOne(kind, x); if (r) rows.push(r); }, function (e, got) {
      if (e || !got.array) {
        var why = e ? e.message : 'the provider did not send a list';
        if (log) log({ lv: 'warn', event: 'vod list failed', kind: kind, e: why });
        return done(new Error(why));
      }
      // An empty answer (a provider mid-outage) never replaces a list that had something: the next load tries again.
      if (!got.n && d && d.rows && d.rows.length) {
        if (log) log({ lv: 'warn', event: 'vod list empty, kept the last one', kind: kind, n: d.rows.length });
        return done(null, d);
      }
      var nd = { v: 2, at: Date.now(), sig: sig, rows: rows,
        cats: (Array.isArray(cats) ? cats : []).map(function (x) { return { id: str(x && x.category_id), name: str(x && x.category_name) || 'Other' }; }) };
      rows = null;
      if (e1 && d) nd.cats = d.cats;                                          // keep the old categories over none
      if (log) log({ lv: 'info', event: 'vod list', kind: kind, n: nd.rows.length, ms: Date.now() - t0 });
      writeList(pl, kind, { v: 2, at: nd.at, sig: sig, rows: nd.rows, cats: nd.cats }, function (we) { if (we && log) log({ lv: 'warn', event: 'vod list not saved', kind: kind, e: we.message }); });
      keep(pl, kind, nd);
      done(null, nd);
    }, slow);
  }, slow);
  }
  }
}
var fetching = {};

/* POST /vod/find { the same as /vod/list, plus words: ['lord', 'rings'], max }  ->  { v: 2, kind, total, rows }
   Search on a TV short of memory (issue #116): the helper looks through the list it keeps (fetching it first
   like /vod/list when it has none) and hands the app only the titles that have every word, at most max (200),
   instead of the app holding 30,000 movies and 11,000 shows to search them. */
function fold(v) { return str(v).toLowerCase().replace(/[\u00e0-\u00e5]/g, 'a').replace(/[\u00e8-\u00eb]/g, 'e').replace(/[\u00ec-\u00ef]/g, 'i').replace(/[\u00f2-\u00f6]/g, 'o').replace(/[\u00f9-\u00fc]/g, 'u').replace(/\u00f1/g, 'n').replace(/\u00e7/g, 'c'); }
function find(q, res, ALLOW, log, port) {
  var words = (Array.isArray(q.words) ? q.words : []).map(fold).filter(Boolean).slice(0, 8), max = Math.min(Math.max(+q.max || 200, 1), 500);
  if (!words.length) return send(res, ALLOW, 400, { error: 'nothing to look for' });
  // The list as /vod/list would answer it (languages picked, hidden categories left out), caught on its way out.
  var out = { writeHead: function (code) { this.code = code; }, end: function (body) {
    var d; try { d = JSON.parse(body); } catch (e) { return send(res, ALLOW, 500, { error: 'bad list' }); }
    if (this.code !== 200) return send(res, ALLOW, this.code, d);
    body = null;
    var hit = [];
    (d.rows || []).forEach(function (r) { var n = fold(r[1]); for (var i = 0; i < words.length; i++) if (n.indexOf(words[i]) < 0) return; hit.push(r); });
    send(res, ALLOW, 200, { v: 2, kind: d.kind, total: hit.length, of: (d.rows || []).length, rows: hit.slice(0, max) });
  } };
  list(q, out, ALLOW, log, port);
}

// The movies and shows routes (/vod/list, /vod/find, /vod/info and the rest), with a long timeout for a slow portal.
function handle(req, res, ALLOW, log, port) {
  var route = req.url.split('?')[0];
  // A Stalker portal's list can take minutes (issue #118): older Node closes a quiet connection after 2.
  if (req.method === 'POST' && (route === '/vod/list' || route === '/vod/find') && req.socket && req.socket.setTimeout) req.socket.setTimeout(31 * 60000);
  if (req.method === 'POST' && route === '/vod/find') return readBody(req, res, ALLOW, function (q) { find(q || {}, res, ALLOW, log, port); });
  // A big portal's list read and answered: its garbage let go of on 1 GB TVs (relieve.js).
  if (req.method === 'POST' && /^\/vod\/(list|find|slim)$/.test(route)) res.on('finish', function () { require('./relieve').soon('vod list'); });
  if (req.method === 'POST' && route === '/vod/list') return readBody(req, res, ALLOW, function (q) { list(q || {}, res, ALLOW, log, port); });
  if (req.method === 'POST' && route === '/vod/m3u') return readBody(req, res, ALLOW, function (q) { m3u(q || {}, res, ALLOW); });
  if (req.method === 'POST' && route === '/vod/forget') return readBody(req, res, ALLOW, function (q) { if (q && q.pl) forget(str(q.pl)); send(res, ALLOW, 200, { ok: true }); });
  if (req.method !== 'POST' || route !== '/vod/slim') return send(res, ALLOW, 404, { error: 'unknown vod route' });
  var body = '', over = false;
  req.on('data', function (c) { if (over) return; body += c; if (body.length > BODY_MAX) { over = true; send(res, ALLOW, 413, { error: 'too large' }); } });
  req.on('end', function () {
    if (over) return;
    var q;
    try { q = JSON.parse(body); } catch (e) { return send(res, ALLOW, 400, { error: 'bad request' }); }
    var kind = q && q.kind === 'series' ? 'series' : 'movie', u = str(q && q.u);
    // Only this helper's own relay addresses: never a way to reach anything else.
    var mine = new RegExp('^http://127\\.0\\.0\\.1:' + port + '/(?:(?:ua/[A-Za-z0-9_-]+/)?x/https?/|stalker/xc/player_api\\.php\\?)');   // a Stalker portal's, as Xtream (stalker.js)
    if (!mine.test(u)) return send(res, ALLOW, 400, { error: 'not a relay address' });
    var t0 = Date.now();
    var rows = [];
    streamArray(u, function (x) { var r = slimOne(kind, x); if (r) rows.push(r); }, function (e, got) {
      if (e) { if (log) log({ lv: 'warn', event: 'vod list failed', kind: kind, e: e.message }); return send(res, ALLOW, 502, { error: e.message }); }
      if (!got.array) return send(res, ALLOW, 502, { error: 'the provider did not send a list' });
      if (log) log({ lv: 'info', event: 'vod list', kind: kind, n: rows.length, ms: Date.now() - t0 });
      send(res, ALLOW, 200, { v: 1, kind: kind, n: rows.length, rows: rows });
    });
  });
}

function readBody(req, res, ALLOW, cb) {
  var b = '', over = false;
  req.on('data', function (c) { if (over) return; b += c; if (b.length > BODY_MAX) { over = true; send(res, ALLOW, 413, { error: 'too large' }); } });
  req.on('end', function () {
    if (over) return;
    var q; try { q = JSON.parse(b); } catch (e) { return send(res, ALLOW, 400, { error: 'bad request' }); }
    cb(q);
  });
}

module.exports = { held: held, _keep: keep, _readList: readList, _fileOf: fileOf, handle: handle, find: find, slim: slim, shown: shown, forget: forget, saveM3u: saveM3u, _streamArray: streamArray };
