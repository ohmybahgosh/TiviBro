/* Compare playlists (the web editor, discussion #301): each pasted login checked as a whole by the helper, so the
   provider sees the TV, through the DNS chosen in TiviBro, and nothing goes through the relay or anywhere else.
     scan(item, port, cb)   item from service/editor/plread.js: { kind: 'xtream'|'m3u'|'stalker', server, user, pass,
                            m3u, portal, mac }; port: this helper's, whose /x/ relay makes the requests.
   cb(null, r) with r = { status: 'active'|'expired'|'wrong'|'banned'|'down'|'error', error, ms, exp (ms or 0), max,
   used, live, mov, ser, cu (catch-up channels), ids (with a guide id), q: { uhd, fhd, hd, sd }, keys (cleaned live
   channel names, for the overlap), samples: { tried, ok } }.  Counts no provider sends stay null.
   Light on the TV: the movie and show lists are counted as they arrive, never kept; the live list keeps only short
   names.  At most 5 sample channels start, one at a time, a few seconds each, and none when every connection is in
   use.  Plain ES5 for Node 0.12 (webOS 4). */
'use strict';
var http = require('http');

var SAMPLES = 5, SAMPLE_MS = 8000, KEYS_MAX = 30000, M3U_MAX = 80 * 1024 * 1024;

// The helper's relay address for a provider's link (net.js wrap's /x/ form).
function relay(port, url) {
  var m = /^(https?):\/\/([^\/?#]+)([^#]*)/i.exec(url);
  return m ? 'http://127.0.0.1:' + port + '/x/' + m[1].toLowerCase() + '/' + m[2] + (m[3] && m[3].charAt(0) === '/' ? m[3] : '/' + (m[3] || '')) : url;
}
function q(s) { return encodeURIComponent(s); }

// A GET through the relay; cb(err, res) with the response still to be read, after ms a timeout.
function open(url, ms, cb) {
  var done = false, req = http.get(url, function (res) { if (!done) { done = true; cb(null, res, req); } else res.resume(); });
  req.on('error', function (e) { if (!done) { done = true; cb(e); } });
  req.setTimeout(ms, function () { req.abort(); if (!done) { done = true; cb(new Error('timed out')); } });
}
// A small JSON answer, read whole.
function getJSON(url, ms, cb) {
  open(url, ms, function (e, res) {
    if (e) return cb(e);
    var parts = [], size = 0;
    res.on('data', function (c) { size += c.length; if (size < 4 * 1024 * 1024) parts.push(c); });
    res.on('end', function () {
      if (res.statusCode !== 200) return cb(Object.assign(new Error('HTTP ' + res.statusCode), { code: res.statusCode }));
      try { cb(null, JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch (x) { cb(new Error('not JSON')); }
    });
    res.on('error', cb);
  });
}

/* A top-level JSON array read as it arrives, each element cut out at its closing brace.  pick(text) gets the
   element's text only when wanted (the live list); the movie and show lists are only counted. */
function eachInArray(url, ms, onItem, cb) {
  open(url, ms, function (e, res, req) {
    if (e) return cb(e);
    if (res.statusCode !== 200) { res.resume(); return cb(new Error('HTTP ' + res.statusCode)); }
    var depth = 0, inStr = false, esc = false, started = false, n = 0, cur = onItem ? [] : null, start = -1, ended = false;
    res.on('data', function (c) {
      var i = 0;
      if (!started) {
        while (i < c.length && c[i] !== 0x5b && c[i] !== 0x7b) i++;
        if (i >= c.length) return;
        if (c[i] === 0x7b) { ended = true; req.abort(); return cb(null, null); }   // an object: the provider's error, not a list
        started = true; depth = 1; i++;
      }
      for (; i < c.length; i++) {
        var b = c[i];
        if (inStr) { if (esc) esc = false; else if (b === 0x5c) esc = true; else if (b === 0x22) inStr = false; continue; }
        if (b === 0x22) { inStr = true; continue; }
        if (b === 0x7b || b === 0x5b) { if (depth === 1) start = i; depth++; }
        else if (b === 0x7d || b === 0x5d) {
          depth--;
          if (depth === 1) {
            n++;
            if (cur) { cur.push(c.slice(start < 0 ? 0 : start, i + 1)); try { onItem(JSON.parse(Buffer.concat(cur).toString('utf8'))); } catch (x) {} cur = []; }
            start = -1;
          } else if (depth === 0) ended = true;
        }
      }
      if (cur && depth > 1) { cur.push(c.slice(start < 0 ? 0 : start)); start = -1; }
    });
    res.on('end', function () { if (!ended && depth !== 0) return cb(new Error('the list stopped part way')); cb(null, n); });
    res.on('error', cb);
  });
}

// A channel's name made comparable across lists: no country prefix, quality or punctuation.
function cleanName(s) {
  return String(s || '').toLowerCase().replace(/^\s*[a-z]{2,3}\s*[|:\-]\s*/, '').replace(/\b(4k|uhd|fhd|hd|sd|hevc|h265|1080p?|720p?|50fps|60fps|backup|\(\d\))\b/g, ' ')
    .replace(/[^a-z0-9À-ɏ]+/g, ' ').trim();
}
function quality(name, qd) {
  var s = String(name || '');
  if (/\b(4k|uhd|2160p?)\b/i.test(s)) qd.uhd++; else if (/\b(fhd|1080p?)\b/i.test(s)) qd.fhd++; else if (/\b(hd|720p?)\b/i.test(s)) qd.hd++; else if (/\bsd\b/i.test(s)) qd.sd++;
}

/* Whether a channel starts: its first bytes within a few seconds (MPEG-TS sync bytes, or a playlist for HLS).
   The request is closed straight after, so the connection is given back. */
function tryStart(port, url, cb) {
  open(relay(port, url), SAMPLE_MS, function (e, res, req) {
    if (e) return cb(false);
    if (res.statusCode !== 200) { res.resume(); return cb(false); }
    var got = 0, head = null, said = false;
    function end(ok) { if (said) return; said = true; try { req.abort(); } catch (x) {} cb(ok); }
    res.on('data', function (c) { if (!head) head = c; got += c.length; if (got >= 4096) end(head[0] === 0x47 || /#EXTM3U/.test(head.toString('utf8', 0, 16)) || got >= 4096); });
    res.on('end', function () { end(got > 0 && head && /#EXTM3U/.test(head.toString('utf8', 0, 16))); });
    res.on('error', function () { end(false); });
    setTimeout(function () { end(false); }, SAMPLE_MS);
  });
}
// Up to SAMPLES links spread over the list, tried one after another.
function samples(port, links, free, cb) {
  if (!links.length || free === 0) return cb({ tried: 0, ok: 0, skipped: free === 0 ? 'every connection in use' : 'no channels' });
  var pick = [], step = Math.max(1, Math.floor(links.length / SAMPLES));
  for (var i = 0; i < links.length && pick.length < SAMPLES; i += step) pick.push(links[i]);
  var ok = 0, k = 0;
  (function next() {
    if (k >= pick.length) return cb({ tried: pick.length, ok: ok });
    tryStart(port, pick[k++], function (good) { if (good) ok++; setTimeout(next, module.exports._gap); });
  })();
}

function blank() { return { status: 'active', error: '', ms: 0, exp: 0, max: null, used: null, live: null, mov: null, ser: null, cu: null, ids: null, q: { uhd: 0, fhd: 0, hd: 0, sd: 0 }, keys: [], samples: null }; }

/* An Xtream login: the account first (player_api.php), then, if it's active, the live list read for its counts and
   names, the movie and show lists only counted, and a few channels started. */
function xtream(it, port, cb) {
  var base = String(it.server).replace(/\/+$/, ''), api = base + '/player_api.php?username=' + q(it.user) + '&password=' + q(it.pass), r = blank(), t0 = Date.now();
  getJSON(relay(port, api), 20000, function (e, j) {
    r.ms = Date.now() - t0;
    if (e) { r.status = e.code === 401 || e.code === 403 ? 'wrong' : 'down'; r.error = e.message; return cb(null, r); }
    var u = j && j.user_info;
    if (!u || u.auth === 0 || u.auth === '0') { r.status = 'wrong'; r.error = 'the provider refused this login'; return cb(null, r); }
    var st = String(u.status || '').toLowerCase();
    r.exp = +u.exp_date > 0 ? +u.exp_date * 1000 : 0;
    r.max = u.max_connections != null && u.max_connections !== '' ? +u.max_connections : null;
    r.used = u.active_cons != null && u.active_cons !== '' ? +u.active_cons : null;
    r.status = /expired/.test(st) || (r.exp && r.exp < Date.now()) ? 'expired' : /banned/.test(st) ? 'banned' : /disabled/.test(st) ? 'banned' : 'active';
    if (r.status !== 'active') return cb(null, r);
    // The live list: counts, guide ids, catch-up, quality, short names, and the first channel of each category for samples.
    var cats = {}, links = [];
    r.live = 0; r.cu = 0; r.ids = 0;
    eachInArray(relay(port, api + '&action=get_live_streams'), 180000, function (x) {
      r.live++;
      if (+x.tv_archive === 1) r.cu++;
      if (x.epg_channel_id) r.ids++;
      quality(x.name, r.q);
      if (r.keys.length < KEYS_MAX) { var k = cleanName(x.name); if (k) r.keys.push(k); }
      if (!cats[x.category_id] && x.stream_id != null && links.length < 60) { cats[x.category_id] = 1; links.push(base + '/live/' + q(it.user) + '/' + q(it.pass) + '/' + x.stream_id + '.ts'); }
    }, function (e2) {
      if (e2) { r.error = 'channels: ' + e2.message; r.live = null; }
      eachInArray(relay(port, api + '&action=get_vod_streams'), 300000, null, function (e3, nv) {
        r.mov = e3 || nv == null ? null : nv;
        eachInArray(relay(port, api + '&action=get_series'), 300000, null, function (e4, ns) {
          r.ser = e4 || ns == null ? null : ns;
          var free = r.max != null && r.used != null ? Math.max(0, r.max - r.used) : 1;
          samples(port, links, free, function (s) { r.samples = s; cb(null, r); });
        });
      });
    });
  });
}

// An M3U playlist read as it arrives, line by line: never kept whole.
function m3u(it, port, cb) {
  var r = blank(), t0 = Date.now();
  r.live = 0; r.mov = 0; r.ser = 0; r.cu = 0; r.ids = 0;
  open(relay(port, it.m3u), 60000, function (e, res) {
    r.ms = Date.now() - t0;
    if (e) { r.status = 'down'; r.error = e.message; return cb(null, r); }
    if (res.statusCode !== 200) { res.resume(); r.status = res.statusCode === 401 || res.statusCode === 403 || res.statusCode === 404 ? 'wrong' : 'down'; r.error = 'HTTP ' + res.statusCode; return cb(null, r); }
    var rest = '', size = 0, info = null, groups = {}, links = [], first = true;
    function line(l) {
      if (first) { first = false; if (!/^\s*(?:﻿)?#EXTM3U/i.test(l)) r.notM3u = true; }
      if (/^#EXTINF/i.test(l)) { info = l; return; }
      if (!info || !/^\s*[a-z]+:\/\//i.test(l)) return;
      var name = info.slice(info.lastIndexOf(',') + 1), g = (/group-title="([^"]*)"/i.exec(info) || [])[1] || '';
      if (/\/movie\//i.test(l) || (/\.(mkv|mp4|avi)(\?|$)/i.test(l) && !/\/live\//i.test(l))) r.mov++;
      else if (/\/series\//i.test(l)) r.ser++;
      else {
        r.live++;
        if (/catchup|timeshift|tvg-rec/i.test(info)) r.cu++;
        if (/tvg-id="[^"]+"/i.test(info)) r.ids++;
        quality(name, r.q);
        if (r.keys.length < KEYS_MAX) { var k = cleanName(name); if (k) r.keys.push(k); }
        if (!groups[g] && links.length < 60) { groups[g] = 1; links.push(l.trim()); }
      }
      info = null;
    }
    res.setEncoding('utf8');
    res.on('data', function (c) {
      size += c.length;
      if (size > M3U_MAX) { res.destroy(); return; }
      var all = rest + c, lines = all.split('\n'); rest = lines.pop();
      lines.forEach(line);
    });
    res.on('end', function () {
      if (rest) line(rest);
      if (r.notM3u || !(r.live + r.mov + r.ser)) { r.status = 'error'; r.error = 'not an M3U playlist'; return cb(null, r); }
      samples(port, links, 1, function (s) { r.samples = s; cb(null, r); });
    });
    res.on('error', function (e2) { r.status = 'down'; r.error = e2.message; cb(null, r); });
  });
}

// A MAC portal: its live channels and the subscription's end (stalker.js).  Its links are made on the spot, so no samples.
function stalker(it, cb) {
  var S = require('./stalker'), L = S.login({ portal: it.portal, mac: it.mac }), r = blank(), t0 = Date.now();
  if (!L) { r.status = 'error'; r.error = 'not a portal address and MAC'; return cb(null, r); }
  S.channels(L, function (e, d) {
    r.ms = Date.now() - t0;
    if (e) { r.status = e.auth ? 'wrong' : 'down'; r.error = e.message; return cb(null, r); }
    r.live = d.channels.length; r.ids = 0; r.cu = 0;
    d.channels.forEach(function (c) { quality(c.n || c.name, r.q); if (c.cu || c.archive) r.cu++; if (r.keys.length < KEYS_MAX) { var k = cleanName(c.n || c.name); if (k) r.keys.push(k); } });
    S.expiry(L, function (exp) { r.exp = exp || 0; if (r.exp && r.exp < Date.now()) r.status = 'expired'; r.samples = { tried: 0, ok: 0, skipped: 'portal' }; cb(null, r); });
  });
}

function scan(it, port, cb) {
  var done = false, finish = function (e, r) { if (!done) { done = true; cb(e, r); } };
  try {
    if (it.kind === 'xtream' && it.server && it.user && it.pass) return xtream(it, port, finish);
    if (it.kind === 'm3u' && /^https?:\/\//i.test(it.m3u || '')) return m3u(it, port, finish);
    if (it.kind === 'stalker' && it.portal && it.mac) return stalker(it, finish);
    var r = blank(); r.status = 'error'; r.error = 'nothing to check'; finish(null, r);
  } catch (e) { var r2 = blank(); r2.status = 'error'; r2.error = e.message; finish(null, r2); }
}

// The readers and the start test are shared with the every-channel check (pldeep.js).
module.exports = { scan: scan, getJSON: getJSON, eachInArray: eachInArray, open: open, tryStart: tryStart, relay: relay, _cleanName: cleanName, _relay: relay, _gap: 800 };
