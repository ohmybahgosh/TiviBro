/* Tvheadend servers (discussion #509): a home TV server's channels, guide and recordings, read through its HTTP API.
   Tvheadend asks for a login with HTTP Digest (by default it takes nothing else), which a browser's <video> and
   fetch can't send for TiviBro, so the helper talks to the server and hands the app channels in the same shape as
   an M3U list, and plays each channel through itself with the login added.

   Routes (127.0.0.1 only):
     POST /tvh/channels  { tvh: <login> }  (with TiviBro's secret, like /live/)
       -> { groups, channels, server, version }  each channel's url is "tvh:<channel uuid>", its guide id the uuid
     GET  /tvh/play/<uuid>.ts?tvh=<login>[&profile=<name>]   the channel's stream (Tvheadend's /stream/channel/)
     GET  /tvh/xmltv?tvh=<login>                              the server's guide as XMLTV (/xmltv/channels)
     GET  /tvh/img/<n>?tvh=<login>                            a logo from the server's image cache
     Recordings (DVR on the server), with the secret: POST /tvh/dvr { tvh, op: 'list' | 'add' | 'stop' | 'remove' ... }
     GET  /tvh/rec/<uuid>.ts?tvh=<login>                      a finished recording (/dvrfile/)
   <login> is base64url JSON { url: 'http://host:9981', user, pass }.  Logs never carry it (proxy.js and log.js
   redact "tvh=").  Plain ES5 for Node 0.12 (webOS 4). */
'use strict';
var http = require('http'), https = require('https'), URL_ = require('url'), crypto = require('crypto');

var BODY_MAX = 16 * 1024, JSON_MAX = 64 * 1024 * 1024, TIMEOUT = 20000;
// The type, provider and network tags Tvheadend makes by itself: a channel's group is one of its own tags if it has any.
var AUTO_TAG = /^(tv channels|radio channels|sdtv|hdtv|uhdtv|fhdtv|radio|tv)$/i;

function buf(s, enc) { return Buffer.from ? Buffer.from(s, enc) : new Buffer(s, enc); }
function md5(s) { return crypto.createHash('md5').update(s).digest('hex'); }
function sha256(s) { return crypto.createHash('sha256').update(s).digest('hex'); }
function b64urlJSON(s) { try { return JSON.parse(buf(String(s || '').replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch (e) { return null; } }

// The login, checked: the server's address (http or https, a port of its own) and the user and password, if any.
function login(o) {
  if (!o || typeof o !== 'object') return null;
  var url = String(o.url || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^\/\s]+(\/[^\s]*)?$/i.test(url)) return null;
  return { url: url, user: String(o.user || '').slice(0, 200), pass: String(o.pass || '').slice(0, 200) };
}
function keyOf(L) { return L.url + '|' + L.user; }

/* ---------- HTTP Digest (RFC 7616) ----------
   The server's last challenge is kept per login, so only the first request of a session is turned away and asked
   again; later ones carry the answer at once, with the count going up as the RFC asks. */
var chals = {};
function parseChallenge(h) {
  var m = /^\s*Digest\s+(.*)$/i.exec(String(h || ''));
  if (!m) return null;
  var o = {}, rx = /(\w+)=(?:"([^"]*)"|([^\s,]*))/g, x;
  while ((x = rx.exec(m[1]))) o[x[1].toLowerCase()] = x[2] != null ? x[2] : x[3];
  if (!o.nonce) return null;
  o.nc = 0;
  return o;
}
// The Authorization header for one request: Digest when the server sent a challenge, else Basic (servers set to plain).
function authFor(L, method, path) {
  var c = chals[keyOf(L)];
  if (!L.user) return '';
  if (!c) return 'Basic ' + buf(L.user + ':' + L.pass, 'utf8').toString('base64');
  var H = /sha-?256/i.test(c.algorithm || '') ? sha256 : md5;
  c.nc++;
  var nc = ('0000000' + c.nc.toString(16)).slice(-8), cnonce = crypto.randomBytes(8).toString('hex');
  var ha1 = H(L.user + ':' + (c.realm || '') + ':' + L.pass), ha2 = H(method + ':' + path);
  var qop = c.qop ? (/\bauth\b/.test(c.qop) ? 'auth' : c.qop.split(',')[0].trim()) : '';
  var resp = qop ? H(ha1 + ':' + c.nonce + ':' + nc + ':' + cnonce + ':' + qop + ':' + ha2) : H(ha1 + ':' + c.nonce + ':' + ha2);
  var parts = ['username="' + L.user.replace(/"/g, '') + '"', 'realm="' + (c.realm || '') + '"', 'nonce="' + c.nonce + '"', 'uri="' + path + '"', 'response="' + resp + '"'];
  if (c.algorithm) parts.push('algorithm=' + c.algorithm);
  if (c.opaque) parts.push('opaque="' + c.opaque + '"');
  if (qop) parts.push('qop=' + qop, 'nc=' + nc, 'cnonce="' + cnonce + '"');
  return 'Digest ' + parts.join(', ');
}

/* One request to the server with the login added.  A 401 with a new challenge (the first one, or a nonce gone stale)
   is answered once.  cb(err, res, req): the response, unread, for streams; or use getJSON below.  range: the player's
   Range header, passed on (a recording can be seeked).  Returns { abort() }: the request given up on before its answer
   came (the player left while Tvheadend was still tuning), the one asked again after a 401 included. */
function request(L, method, path, body, cb, tries, range, handle) {
  var u = URL_.parse(L.url + path), lib = u.protocol === 'https:' ? https : http, done = false;
  handle = handle || { aborted: false, req: null, abort: function () { this.aborted = true; try { if (this.req) this.req.abort(); } catch (e) {} } };
  var headers = { 'User-Agent': 'TiviBro', 'Accept': '*/*' };
  var a = authFor(L, method, u.path);
  if (a) headers.Authorization = a;
  if (range) headers.Range = range;
  if (body != null) { headers['Content-Type'] = 'application/x-www-form-urlencoded'; headers['Content-Length'] = buf(body, 'utf8').length; }
  var req = lib.request({ hostname: u.hostname, port: u.port, path: u.path, method: method, headers: headers, rejectUnauthorized: false, agent: false }, function (res) {
    if (done) { res.resume(); return; }
    if (res.statusCode === 401 && !(tries > 0)) {
      var c = parseChallenge(res.headers['www-authenticate']);
      res.resume();
      if (c && L.user) { done = true; chals[keyOf(L)] = c; if (handle.aborted) return; request(L, method, path, body, cb, 1, range, handle); return; }
    }
    done = true; clearTimeout(t); cb(null, res, req);
  });
  var t = setTimeout(function () { if (done) return; done = true; try { req.abort(); } catch (e) {} cb(new Error('the server did not answer')); }, TIMEOUT);
  req.on('error', function (e) { if (done) return; done = true; clearTimeout(t); cb(handle.aborted ? new Error('given up') : e); });
  handle.req = req;
  if (body != null) req.write(body);
  req.end();
  return handle;
}
// A JSON answer from the API.  401 and 403 are a refused login (e.auth), anything else not 200 an error.
function getJSON(L, path, body, cb) {
  request(L, body != null ? 'POST' : 'GET', path, body, function (e, res) {
    if (e) return cb(e);
    var chunks = [], n = 0, over = false;
    res.on('data', function (d) { if (over) return; n += d.length; if (n > JSON_MAX) { over = true; res.destroy(); return cb(new Error('the server\'s answer is too big')); } chunks.push(d); });
    res.on('error', function (e2) { if (!over) { over = true; cb(e2); } });
    res.on('end', function () {
      if (over) return;
      if (res.statusCode === 401 || res.statusCode === 403) { var a = new Error(L.user ? 'the server turned the username or password down' : 'the server wants a username and password'); a.auth = true; return cb(a); }
      if (res.statusCode !== 200) return cb(new Error('the server answered ' + res.statusCode));
      var s = Buffer.concat(chunks).toString('utf8');
      try { cb(null, s ? JSON.parse(s) : {}); } catch (e3) { cb(new Error('the server did not answer with Tvheadend\'s API (is it the right address and port?)')); }
    });
  });
}
function form(o) { return Object.keys(o).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(typeof o[k] === 'string' ? o[k] : JSON.stringify(o[k])); }).join('&'); }
function hash(s) { return md5(String(s)).slice(0, 10); }

/* A channel's group: one of its tags.  The tags Tvheadend adds by itself (TV channels, HDTV, the network's and
   provider's) are passed over when it has one of its own, and of several the one with the fewest channels is the
   most telling ("Sports" before "US").  Hidden tags (internal) are never groups. */
function groupOf(c, tags, sizes) {
  var own = (c.tags || []).filter(function (id) { var t = tags[id]; return t && t.enabled !== false && !t.internal; });
  if (!own.length) return '';
  var mine = own.filter(function (id) { return !AUTO_TAG.test(tags[id].name) && !tags[id].auto; });
  // None of its own: a type tag (TV channels, Radio channels) before a network's or provider's.
  var types = own.filter(function (id) { return !tags[id].auto; });
  var list = mine.length ? mine : types.length ? types : own;
  list.sort(function (a, b) { return (sizes[a] || 0) - (sizes[b] || 0) || (tags[a].index || 0) - (tags[b].index || 0) || tags[a].name.localeCompare(tags[b].name); });
  return list[0];
}
/* The tags the server made itself: a network's tag is named after the network, a provider's after the provider, and
   both hold every channel of it.  Read from the networks and the services' providers, when the login may read them
   (an ordinary user can't: then only the type tags are known). */
function autoTags(L, tags, cb) {
  var names = {};
  getJSON(L, '/api/mpegts/network/grid?limit=500', null, function (e, n) {
    ((n && n.entries) || []).forEach(function (x) { if (x.networkname) names[String(x.networkname).trim().toLowerCase()] = 1; });
    Object.keys(tags).forEach(function (id) { if (names[String(tags[id].name).trim().toLowerCase()]) tags[id].auto = true; });
    cb();
  });
}

// Channels, in the app's M3U shape, with groups from the tags.  port: the helper's own, for logos the server keeps.
function channels(L, port, tvhParam, cb) {
  getJSON(L, '/api/channeltag/grid?limit=10000', null, function (e, tg) {
    if (e) return cb(e);
    var tags = {};
    ((tg && tg.entries) || []).forEach(function (t) { if (t && t.uuid) tags[t.uuid] = { name: String(t.name || '').trim() || 'Channels', index: +t.index || 0, internal: !!t.internal, enabled: t.enabled !== false }; });
    autoTags(L, tags, function () {
      getJSON(L, '/api/channel/grid?limit=100000&sort=number&dir=ASC', null, function (e2, cg) {
        if (e2) return cb(e2);
        var list = ((cg && cg.entries) || []).filter(function (c) { return c && c.uuid && c.enabled !== false; });
        var sizes = {};
        list.forEach(function (c) { (c.tags || []).forEach(function (id) { sizes[id] = (sizes[id] || 0) + 1; }); });
        var groups = [], gid = {}, chans = [];
        list.forEach(function (c) {
          var tagId = groupOf(c, tags, sizes), gn = tagId ? tags[tagId].name : 'Channels', g = gid[gn];
          if (!g) { g = gid[gn] = 'k' + hash('tvh|' + gn); groups.push({ id: g, name: gn }); }
          var k = 'k' + hash('tvh|' + c.uuid);
          chans.push({ k: k, id: k, n: String(c.name || 'Channel'), g: g, num: +c.number || 0, epg: String(c.uuid), url: 'tvh:' + c.uuid, sid: String(c.uuid),
            logo: logoOf(c.icon_public_url || c.icon, port, tvhParam) });
          // A channel with the server's own Radio channels tag is a radio station (the Radio screen, app/js/radio.js).
          if ((c.tags || []).some(function (id) { return tags[id] && /^radio( channels)?$/i.test(tags[id].name); })) chans[chans.length - 1].radio = 1;
        });
        cb(null, { groups: groups, channels: chans });
      });
    });
  });
}
// A logo: an address of its own as it is, one in the server's image cache through the helper (it needs the login).
function logoOf(icon, port, tvhParam) {
  icon = String(icon || '');
  if (/^https?:\/\//i.test(icon)) return icon;
  var m = /^\/?imagecache\/(\d+)/.exec(icon);
  return m && port ? 'http://127.0.0.1:' + port + '/tvh/img/' + m[1] + '?tvh=' + tvhParam : '';
}

/* ---------- recordings (Tvheadend's DVR) ----------
   The server records, so the TV can be off.  list: upcoming, finished and failed, newest first; add: a guide
   programme by its time and channel (the server's own event when it has one, else a timer); stop: an upcoming one
   cancelled (a running one stopped); remove: a finished or failed one deleted. */
function dvrItem(x, kind) {
  return { id: String(x.uuid), t: String(x.disp_title || x.title && (x.title.eng || x.title[Object.keys(x.title)[0]]) || 'Recording'),
    sub: String(x.disp_subtitle || ''), desc: String(x.disp_description || x.disp_summary || '').slice(0, 2000), ch: String(x.channelname || ''), chId: String(x.channel || ''),
    s: (+x.start || 0) * 1000, e: (+x.stop || 0) * 1000, st: kind === 'upcoming' ? (x.sched_status === 'recording' ? 'recording' : 'scheduled') : kind === 'failed' ? 'failed' : 'done',
    err: String(x.status || ''), size: +x.filesize || 0, file: kind !== 'upcoming' || x.sched_status === 'recording', auto: /^[a-f0-9]{32}$/i.test(String(x.autorec || '')) ? String(x.autorec) : '' };
}
// One recordings ask (q.op: list, add, stop, remove or test) against the server's DVR; cb(err, answer).
function dvr(L, q, cb) {
  var op = q.op;
  if (op === 'list') {
    var out = [], kinds = ['upcoming', 'finished', 'failed'], i = 0;
    return (function next() {
      if (i >= kinds.length) { out.sort(function (a, b) { return b.s - a.s; }); return cb(null, { items: out }); }
      var kind = kinds[i++];
      getJSON(L, '/api/dvr/entry/grid_' + kind + '?limit=2000&sort=start&dir=DESC', null, function (e, j) {
        if (e) return cb(e);
        ((j && j.entries) || []).forEach(function (x) { out.push(dvrItem(x, kind)); });
        next();
      });
    })();
  }
  if (op === 'add') {
    var ch = String(q.ch || ''), s = Math.floor(+q.s / 1000), e = Math.floor(+q.e / 1000);
    if (!/^[a-f0-9]{32}$/i.test(ch) || !(s > 0) || !(e > s)) return cb(new Error('no programme'));
    // The server's own programme at that time on that channel, so it records by its guide (and follows a late start).
    return getJSON(L, '/api/epg/events/grid?limit=20&channel=' + encodeURIComponent(ch), null, function (er, ev) {
      var hit = ((ev && ev.entries) || []).filter(function (x) { return Math.abs((+x.start || 0) - s) < 300; })[0];
      if (hit && hit.eventId) return getJSON(L, '/api/dvr/entry/create_by_event', form({ event_id: String(hit.eventId), config_uuid: '' }), function (e2, r) { cb(e2, { ok: !e2, by: 'event', id: r && r.uuid && r.uuid[0] }); });
      var conf = { channel: ch, start: s, stop: e, title: { eng: String(q.t || 'Recording').slice(0, 200) }, comment: 'TiviBro' };
      if (q.desc) conf.description = { eng: String(q.desc).slice(0, 2000) };
      getJSON(L, '/api/dvr/entry/create', form({ conf: conf }), function (e3, r) { cb(e3, { ok: !e3, by: 'timer', id: r && r.uuid }); });
    });
  }
  if (op === 'stop' || op === 'remove') {
    var id = String(q.id || '');
    if (!/^[a-f0-9]{32}$/i.test(id)) return cb(new Error('no recording'));
    // An upcoming one is cancelled, a running one stopped and kept (q.running); a finished or failed one removed with its file.
    return getJSON(L, '/api/dvr/entry/' + (op === 'remove' ? 'remove' : q.running ? 'stop' : 'cancel'), form({ uuid: [id] }), function (e4) { cb(e4, { ok: !e4 }); });
  }
  /* A series rule kept by the server (its autorec), so it records new episodes with TiviBro closed: the title as a
     whole (any case), on one channel or any; new episodes only = a different episode number; keep the last N. */
  if (op === 'autorec') {
    var title = String(q.title || '').trim().slice(0, 200), on = String(q.ch || '');
    if (!title || (on && !/^[a-f0-9]{32}$/i.test(on))) return cb(new Error('no programme'));
    var ac = { enabled: true, name: title, title: '^' + title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', fulltext: false, channel: on, record: q.newOnly ? 1 : 0, maxcount: Math.max(0, Math.min(50, +q.keep || 0)), comment: 'TiviBro' };
    return getJSON(L, '/api/dvr/autorec/create', form({ conf: ac }), function (e6, r) { cb(e6, { ok: !e6, id: r && r.uuid }); });
  }
  // A series rule gone: the server's autorec deleted (it cancels what it had scheduled).
  if (op === 'unautorec') {
    if (!/^[a-f0-9]{32}$/i.test(String(q.id || ''))) return cb(new Error('no rule'));
    return getJSON(L, '/api/idnode/delete', form({ uuid: [String(q.id)] }), function (e7) { cb(e7, { ok: !e7 }); });
  }
  if (op === 'test') return getJSON(L, '/api/serverinfo', null, function (e5, j) { cb(e5, { name: j && j.name, version: j && j.sw_version, api: j && j.api_version }); });
  cb(new Error('unknown op'));
}

function send(res, ALLOW, code, obj) {
  if (res.headersSent || res.finished) return;
  var h = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  for (var k in ALLOW) h[k] = ALLOW[k];
  res.writeHead(code, h);
  res.end(JSON.stringify(obj));
}
/* A live channel asked while the server still holds the channel before on its tuner (zapping, or the audio converter
   starting after the last one): Tvheadend answers 503 (no free tuner) until that subscription goes, a second or two
   later.  Asked again every BUSY_WAIT ms, up to BUSY_TRIES times, instead of failing at once (issue #630: SD
   channels on another multiplex failed the first time, then played on the retry 17 s later). */
var BUSY_TRIES = 6, BUSY_WAIT = 700;
/* A stream or file from the server passed on as it comes, its type and length kept, Range passed through (a
   recording can be seeked).  The server's connection ends when the player hangs up: a Tvheadend subscription that
   stayed open held a tuner. */
/* A stream, recording, logo or the guide from the server, passed on as it comes.  The player leaving (the connection
   closed) ends the request to the server, also while the server is still tuning and hasn't answered: left open, each
   try held a tuner and a subscription on Tvheadend for 20 s, so the next try found no free tuner and the server never
   answered again (issue #525: satellite channels, "the server did not answer" over and over). */
function pipe(L, path, req, res, ALLOW, log, what, tried) {
  var headers = {}, gone = false, h = null;
  tried = tried || 0;
  function leave() { if (gone) return; gone = true; if (h) h.abort(); }
  res.on('close', leave); req.on('close', leave);
  h = request(L, 'GET', path, null, function (e, up, upReq) {
    if (gone) { if (up) { try { up.destroy(); } catch (x) {} try { upReq.abort(); } catch (x2) {} } return; }
    if (e) { if (log) log({ lv: 'warn', event: 'tvh ' + what + ' failed', e: e.message }); return send(res, ALLOW, 502, { error: e.message }); }
    if (what === 'stream' && (up.statusCode === 503 || up.statusCode === 502) && tried < BUSY_TRIES) {
      up.resume();
      if (!tried && log) log({ lv: 'info', event: 'tvh tuner busy, asking again', s: up.statusCode });
      res.removeListener('close', leave); req.removeListener('close', leave);
      var t = setTimeout(function () { if (!gone) pipe(L, path, req, res, ALLOW, log, what, tried + 1); }, BUSY_WAIT);
      res.on('close', function () { gone = true; clearTimeout(t); });
      return;
    }
    if (up.statusCode >= 400) { up.resume(); if (log) log({ lv: 'warn', event: 'tvh ' + what + ' refused', s: up.statusCode }); return send(res, ALLOW, up.statusCode === 401 || up.statusCode === 403 ? 403 : up.statusCode, { error: 'the server answered ' + up.statusCode }); }
    ['content-type', 'content-length', 'content-range', 'accept-ranges'].forEach(function (k) { if (up.headers[k]) headers[k] = up.headers[k]; });
    for (var k in ALLOW) headers[k] = ALLOW[k];
    headers['Cache-Control'] = 'no-store';
    res.writeHead(up.statusCode, headers);
    up.pipe(res);
    function close() { try { upReq.abort(); } catch (x) {} try { up.destroy(); } catch (x2) {} }
    res.on('close', close); req.on('close', close);
  }, 0, req.headers.range);
  if (gone) h.abort();
}

// /tvh/... from the app (and, without the secret, the TV's player for streams, logos and the guide).
function handle(req, res, ALLOW, log, port) {
  var u = URL_.parse(req.url, true), route = u.pathname;
  if (req.method === 'POST' && (route === '/tvh/channels' || route === '/tvh/dvr')) {
    var body = '', over = false;
    req.on('data', function (c) { if (over) return; body += c; if (body.length > BODY_MAX) { over = true; send(res, ALLOW, 413, { error: 'too large' }); } });
    req.on('end', function () {
      if (over) return;
      var q; try { q = JSON.parse(body); } catch (e) { return send(res, ALLOW, 400, { error: 'bad request' }); }
      var param = typeof q.tvh === 'string' ? q.tvh : '', L = login(b64urlJSON(param));
      if (!L) return send(res, ALLOW, 400, { error: 'Enter the server\'s address, like http://192.168.1.20:9981' });
      var t0 = Date.now();
      if (route === '/tvh/dvr') return dvr(L, q, function (e, d) {
        if (e) { if (log) log({ lv: 'warn', event: 'tvh dvr failed', op: q.op, e: e.message }); return send(res, ALLOW, e.auth ? 401 : 502, { error: e.message, auth: !!e.auth }); }
        send(res, ALLOW, 200, d);
      });
      getJSON(L, '/api/serverinfo', null, function (e0, info) {
        if (e0) { if (log) log({ lv: 'warn', event: 'tvh list failed', e: e0.message }); return send(res, ALLOW, e0.auth ? 401 : 502, { error: e0.message, auth: !!e0.auth }); }
        channels(L, port, param, function (e, d) {
          if (e) { if (log) log({ lv: 'warn', event: 'tvh list failed', e: e.message }); return send(res, ALLOW, e.auth ? 401 : 502, { error: e.message, auth: !!e.auth }); }
          if (log) log({ lv: 'info', event: 'tvh list', n: d.channels.length, groups: d.groups.length, version: info && info.sw_version, ms: Date.now() - t0 });
          send(res, ALLOW, 200, { groups: d.groups, channels: d.channels, server: info && info.name || 'Tvheadend', version: info && info.sw_version || '' });
        });
      });
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, ALLOW, 405, { error: 'GET' });
  var L2 = login(b64urlJSON(u.query.tvh));
  if (!L2) return send(res, ALLOW, 400, { error: 'no server login' });
  var m;
  if ((m = /^\/tvh\/play\/([a-f0-9]{32})\.(ts|mkv)$/i.exec(route))) {
    var profile = /^[A-Za-z0-9 _.-]{1,40}$/.test(u.query.profile || '') ? u.query.profile : 'pass';
    if (log) log({ lv: 'info', event: 'tvh play', profile: profile });
    // A converted channel left a moment ago, whose ffmpeg still holds the tuner: let it go first (issue #630).
    try { require('./convert').dropIdleLive('/tvh/play/' + m[1], log); } catch (e) {}
    return pipe(L2, '/stream/channel/' + m[1] + '?profile=' + encodeURIComponent(profile), req, res, ALLOW, log, 'stream');
  }
  if ((m = /^\/tvh\/rec\/([a-f0-9]{32})\.(ts|mkv|mp4)$/i.exec(route))) return pipe(L2, '/dvrfile/' + m[1], req, res, ALLOW, log, 'recording');
  if ((m = /^\/tvh\/img\/(\d{1,9})$/.exec(route))) return pipe(L2, '/imagecache/' + m[1], req, res, ALLOW, log, 'logo');
  if (route === '/tvh/xmltv') return pipe(L2, '/xmltv/channels', req, res, ALLOW, log, 'guide');
  send(res, ALLOW, 404, { error: 'unknown' });
}

module.exports = { handle: handle, _test: { parseChallenge: parseChallenge, authFor: authFor, groupOf: groupOf, login: login, logoOf: logoOf, dvrItem: dvrItem, chals: chals } };
