/* Stalker (Ministra) portals: the "MAC address" logins of MAG boxes (discussion #60).
   The portal wants a box: a MAG User-Agent, its MAC in a cookie, a token from a handshake.  A browser can't
   send those, so the helper talks to the portal and hands the app channels in the same shape as an M3U list.

   Routes (127.0.0.1 only):
     POST /stalker/channels   { stb: <the login, below> }  (with TiviBro's secret, like /live/)
       -> { groups, channels, portal, exp, model }   model: the box model the portal let in; each channel's url is "stalker:<cmd>"; exp: the subscription's end (ms, 0: not said)
     GET  /stalker/play/<id>.<ext>?stb=<login>&cmd=<cmd>
       -> 302 to the stream, through the relay with the box's User-Agent: the portal makes a fresh link
          (create_link) every time a channel starts, as a box does.
     GET  /stalker/epg?stb=<login>&ch=<channel id>&limit=<n>
       -> the next programmes, in Xtream's get_short_epg shape (epg.js reads it as it is).
     Movies, shows and catch-up: /stalker/xc/, /stalker/vod/ and /stalker/archive/ (below).
   <login> is base64url JSON { portal, mac, sn, id1, id2, sig }: the portal address and the box's MAC,
   with the serial and device ids some portals check.  Logs never carry it (proxy.js and log.js redact
   "stb=").  Plain ES5 for Node 0.12 (webOS 4). */
'use strict';
var http = require('http'), https = require('https'), URL_ = require('url'), crypto = require('crypto'), fs = require('fs'), path = require('path');

var UA = 'Mozilla/5.0 (QtEmbedded; U; Linux; C) AppleWebKit/533.3 (KHTML, like Gecko) MAG200 stbapp ver: 2 rev: 250 Safari/533.3';
var BODY_MAX = 16 * 1024, TEXT_MAX = 200 * 1024 * 1024;
/* The MAG box TiviBro says it is (discussion #248: a portal that only lets in MAG270s).  Portals that check look
   at the model in X-User-Agent and get_profile's stb_type, and some at its firmware line.  A login with no model
   (the playlist's Box model on Automatic) starts as a MAG250 and tries the others in turn when the portal turns
   that one away; the one that got in is kept with the session and told to the app. */
var MODELS = ['MAG250', 'MAG254', 'MAG256', 'MAG270', 'MAG322', 'MAG324', 'MAG351', 'MAG424', 'MAG520'];
var AUTO_TRY = ['MAG250', 'MAG270', 'MAG254', 'MAG322', 'MAG424'];
function box(model) {
  var m = MODELS.indexOf(model) >= 0 ? model : 'MAG250', n = m.slice(3);
  return { model: m, hw: m === 'MAG250' ? '1.7-BD-00' : '2.6-IB-00',
    ver: 'ImageDescription: 0.2.18-r23-' + n + '; ImageDate: Wed Aug 29 10:49:53 EEST 2018; PORTAL version: 5.6.2; API Version: JS API version: 343; STB API version: 146; Player Engine version: 0x58c' };
}

/* One JSON answer.  A second one for the same request is dropped: it threw "write after end" and restarted the
   helper (issue #193: a movie's details read before its list answered twice). */
function send(res, ALLOW, code, obj) {
  if (res.headersSent || res.finished) return;
  var h = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  for (var k in ALLOW) h[k] = ALLOW[k];
  res.writeHead(code, h);
  res.end(JSON.stringify(obj));
}
function b64urlJSON(s) {
  try { return JSON.parse(buf(String(s || '').replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch (e) { return null; }
}
function err(msg, auth) { var e = new Error(msg); if (auth) e.auth = true; return e; }
function buf(s, enc) { return Buffer.from(s, enc); }      // compat.js gives Node 0.12 Buffer.from
function hex(alg, s) { return crypto.createHash(alg).update(String(s)).digest('hex').toUpperCase(); }

/* The login, checked: a portal address and a MAC like 00:1A:79:12:34:56.  The serial and device ids a box
   would send are made from the MAC when the playlist doesn't give them, the way most players do. */
function login(o) {
  if (!o || typeof o !== 'object') return null;
  var portal = String(o.portal || '').trim(), mac = String(o.mac || '').trim().toUpperCase().replace(/-/g, ':');
  if (!/^https?:\/\/[^\s]+$/i.test(portal) || !/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(mac)) return null;
  return {
    portal: portal.replace(/\/+$/, ''), mac: mac,
    sn: String(o.sn || hex('md5', mac).slice(0, 13)), id1: String(o.id1 || hex('sha256', mac)), id2: String(o.id2 || o.id1 || hex('sha256', mac)),
    sig: String(o.sig || hex('sha256', mac + (o.sn || ''))), tz: String(o.tz || 'UTC'),
    model: MODELS.indexOf(String(o.model || '')) >= 0 ? String(o.model) : ''     // '': Automatic
  };
}
/* Where the portal answers: "http://host/c/" is the box's address for "http://host/server/load.php";
   others answer at /portal.php or /stalker_portal/server/load.php. */
function apis(portal) {
  var m = /^(.*?)\/c\/?$/.exec(portal), base = m ? m[1] : portal.replace(/\/(?:portal\.php|server\/load\.php)$/, '');
  if (/\/(?:portal\.php|server\/load\.php)$/.test(portal)) return [portal];
  var out = [base + '/server/load.php', base + '/portal.php', base + '/stalker_portal/server/load.php'];
  if (/\/stalker_portal$/.test(base)) out.unshift(base + '/server/load.php');
  return out.filter(function (u, i) { return out.indexOf(u) === i; });
}

function headersFor(L, s) {
  var h = { 'User-Agent': UA, 'X-User-Agent': 'Model: ' + box(s && s.model || L.model).model + '; Link: WiFi', 'Accept': '*/*',
    'Cookie': 'mac=' + encodeURIComponent(L.mac) + '; stb_lang=en; timezone=' + encodeURIComponent(L.tz),
    'Referer': (s && s.api ? s.api.replace(/\/(?:server\/load\.php|portal\.php)$/, '') : L.portal) + '/c/' };
  if (s && s.token) h.Authorization = 'Bearer ' + s.token;
  return h;
}
function get(url, headers, cb) {
  var done = false, finish = function (e, t, code, h) { if (!done) { done = true; cb(e, t, code, h); } };
  var u = URL_.parse(url), lib = u.protocol === 'https:' ? https : http;
  var req = lib.request({ protocol: u.protocol, hostname: u.hostname, port: u.port, path: u.path, method: 'GET', headers: headers, rejectUnauthorized: false }, function (res) {
    var parts = [], size = 0;
    res.on('data', function (c) { size += c.length; if (size > TEXT_MAX) { req.abort(); return finish(new Error('too big')); } parts.push(c); });
    res.on('end', function () { finish(null, Buffer.concat(parts, size).toString('utf8'), res.statusCode, res.headers); });
    res.on('error', finish);
  });
  req.on('error', finish);
  req.setTimeout(30000, function () { req.abort(); finish(new Error('timed out')); });
  req.end();
}
/* Not too much at once (issue #113): a portal answers HTTP 429 when a box asks too fast, and then refuses
   lists and channels too.  At most 3 requests at a time per portal (1 for a minute after a 429), and a 429 waits
   (Retry-After, else 2, 4, 8 s) and asks again, three times at most. */
var lanes = {}, LANE_MAX = 3, CALM_MS = 60000;
function lane(L) { var k = L.portal; return lanes[k] || (lanes[k] = { busy: 0, queue: [], calmUntil: 0 }); }
function pumpLane(ln) {
  var max = Date.now() < ln.calmUntil ? 1 : LANE_MAX;
  while (ln.busy < max && ln.queue.length) { ln.busy++; ln.queue.shift()(); }
}
function call(L, s, params, cb) {
  var ln = lane(L), tries = 0;
  function go() {
    rawCall(L, s, params, function (e, js, wait) {
      if (e && e.limited && tries < 3) {
        tries++; ln.calmUntil = Date.now() + CALM_MS;
        return setTimeout(go, module.exports._wait(wait || 1000 * Math.pow(2, tries)));
      }
      ln.busy--; pumpLane(ln);
      cb(e, js);
    });
  }
  ln.queue.push(go); pumpLane(ln);
}
// The portal's answer to one action: its "js" part, or an error saying what went wrong.
function rawCall(L, s, params, cb) {
  var q = []; for (var k in params) q.push(k + '=' + encodeURIComponent(params[k]));
  get(s.api + '?' + q.join('&') + '&JsHttpRequest=1-xml', headersFor(L, s), function (e, t, code, h) {
    if (e) return cb(e);
    if (code === 429) { var x = new Error('the portal answered HTTP 429 (too many requests)'); x.limited = true; var ra = parseInt(h && h['retry-after'], 10); return cb(x, null, ra > 0 ? Math.min(30, ra) * 1000 : 0); }
    if (code === 401 || code === 403) return cb(err('the portal refused this box (HTTP ' + code + ')', true));
    if (code !== 200) return cb(new Error('the portal answered HTTP ' + code));
    var j; try { j = JSON.parse(t); } catch (x) { return cb(err(/authoriz/i.test(t) ? 'the portal refused this box' : 'the portal did not answer like a Stalker portal', /authoriz/i.test(t))); }
    if (j && j.js === undefined && /authoriz/i.test(t)) return cb(err('the portal refused this box', true));
    cb(null, j && j.js !== undefined ? j.js : j);
  });
}

/* A session per portal and MAC: the handshake's token, then get_profile (which many portals need before
   anything else).  Kept 30 minutes, made again when the portal stops taking it.
   Requests at the same moment (the guide asks for many channels at once) share one sign-in: a portal often
   keeps one token per MAC, so parallel handshakes would undo each other.  fresh: the session that failed
   (its time), made again only if no newer one came meanwhile. */
var sessions = {}, pending = {}, SESSION_FOR = 30 * 60000;
function keyOf(L) { return L.portal + '|' + L.mac + '|' + (L.model || ''); }   // a model chosen is another session
function session(L, fresh, cb0) {
  var k = keyOf(L), s = sessions[k];
  if (s && (!fresh || s.at > fresh) && Date.now() - s.at < SESSION_FOR) return cb0(null, s);
  if (pending[k]) return pending[k].push(cb0);
  pending[k] = [cb0];
  function cb(e, t) { var l = pending[k] || []; delete pending[k]; for (var n = 0; n < l.length; n++) l[n](e, t); }
  /* Each address the portal may answer at, and with no model chosen each box model in turn while the portal turns
     the box away (a refusal, or get_profile's "not allowed"), not when it says the subscription expired. */
  var list = s && s.api ? [s.api] : apis(L.portal), models = L.model ? [L.model] : s && s.model ? [s.model].concat(AUTO_TRY.filter(function (x) { return x !== s.model; })) : AUTO_TRY;
  var i = 0, mi = 0, lastErr = null;
  (function next() {
    if (i >= list.length) return cb(lastErr || new Error('no Stalker portal at that address'));
    var t = { api: list[i], token: '', at: Date.now(), model: models[mi] };
    function refused(e) { lastErr = e; if (++mi < models.length) return next(); return cb(e); }
    function nextApi(e) { lastErr = e; i++; mi = 0; next(); }
    call(L, t, { type: 'stb', action: 'handshake', token: '', prehash: '' }, function (e, js) {
      if (e && e.auth && mi + 1 < models.length) return refused(e);
      if (e || !js || !js.token) return nextApi(e || new Error('the portal gave no token'));
      t.token = String(js.token);
      var b = box(t.model);
      call(L, t, { type: 'stb', action: 'get_profile', hd: 1, ver: b.ver,
        num_banks: 2, sn: L.sn, stb_type: b.model, client_type: 'STB', image_version: 218, video_out: 'hdmi', device_id: L.id1, device_id2: L.id2, signature: L.sig,
        auth_second_step: 1, hw_version: b.hw, not_valid_token: 0, api_signature: 262, timestamp: Math.floor(Date.now() / 1000) }, function (e2, prof) {
        if (e2 && e2.auth) return refused(e2);
        var said = String(prof && prof.msg || '');
        if (prof && /expired/i.test(said)) return cb(err('the portal says this box is not allowed: ' + said.slice(0, 120), true));
        if (prof && (prof.status === 2 || /block|disabled|not allowed|stb.?type|model/i.test(said))) return refused(err('the portal says this box is not allowed' + (said ? ': ' + said.slice(0, 120) : ''), true));
        t.prof = prof && typeof prof === 'object' ? { exp: findDate(prof) } : null;
        sessions[k] = t;
        cb(null, t);
      });
    });
  })();
}
// An action, with the session made again once when the portal stopped taking the old token.
function act(L, params, cb) {
  session(L, 0, function (e, s) {
    if (e) return cb(e);
    call(L, s, params, function (e2, js) {
      if (!e2 || !e2.auth) return cb(e2, js);
      session(L, s.at, function (e3, s2) { if (e3) return cb(e3); call(L, s2, params, cb); });
    });
  });
}

// A box command ("ffmpeg http://host/ch/123", sometimes "auto http://...") to the address in it.
function linkOf(cmd) { var m = /(https?:\/\/\S+)/i.exec(String(cmd || '')); return m ? m[1] : ''; }
/* Many Ministra portals answer create_link with the channel left out: "...live.php?mac=...&stream=&extension=ts&
   play_token=...".  That link ends at once ("Stream ended, reconnecting" on every channel, issue #88); other
   players fill in the channel's id, from the command (".../ch/12345") or the channel itself. */
function fillStream(to, cmd, sid) {
  if (!/[?&]stream=(?=&|$)/.test(to)) return to;
  var m = /\/ch\/(\d+)/.exec(String(cmd || '')), id = m ? m[1] : /^\d+$/.test(String(sid || '')) ? String(sid) : '';
  return id ? to.replace(/([?&]stream=)(?=&|$)/, '$1' + id) : to;
}
function hash(s) { var h = 5381; s = String(s); for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); }

/* Channels: every channel (get_all_channels, or page by page with get_ordered_list on portals without it),
   in groups from get_genres. */
function channels(L, cb) {
  act(L, { type: 'itv', action: 'get_genres' }, function (e, genres) {
    if (e) return cb(e);
    var gname = {}; (Array.isArray(genres) ? genres : []).forEach(function (g) { if (g && g.id != null) gname[String(g.id)] = String(g.title || g.name || 'Channels'); });
    act(L, { type: 'itv', action: 'get_all_channels' }, function (e2, all) {
      var list = all && Array.isArray(all.data) ? all.data : Array.isArray(all) ? all : null;
      if (!e2 && list && list.length) return cb(null, shape(list, gname, L));
      var out = [], page = 1;
      (function more() {
        act(L, { type: 'itv', action: 'get_ordered_list', genre: '*', fav: 0, sortby: 'number', p: page }, function (e3, js) {
          if (e3) return out.length ? cb(null, shape(out, gname, L)) : cb(e2 || e3);
          var d = js && Array.isArray(js.data) ? js.data : [];
          out = out.concat(d);
          var total = +(js && js.total_items) || 0, per = +(js && js.max_page_items) || d.length || 1;
          if (!d.length || out.length >= total || page * per >= total || page >= 500) return cb(null, shape(out, gname, L));
          page++; more();
        });
      })();
    });
  });
}
function shape(list, gname, L) {
  var groups = [], gid = {}, chans = [];
  list.forEach(function (c) {
    if (!c || !c.cmd) return;
    var gn = gname[String(c.tv_genre_id)] || 'Channels', g = gid[gn];
    if (!g) { g = gid[gn] = 'k' + hash(gn); groups.push({ id: g, name: gn }); }
    var k = 'k' + hash(String(c.id) + '|' + (c.name || '') + '|' + gn);
    var ch = { k: k, id: k, n: String(c.name || 'Channel'), g: g, logo: logoOf(L, c.logo), num: +c.number || 0,
      epg: String(c.xmltv_id || ''), url: 'stalker:' + String(c.cmd), sid: String(c.id), arch: archDays(c) };
    chans.push(ch);
  });
  return { groups: groups, channels: chans };
}

// Catch-up days: tv_archive_duration is in hours on Ministra portals (168 for a week).
function archDays(c) {
  if (!(+c.tv_archive || +c.enable_tv_archive || c.tv_archive === 'true')) return 0;
  var h = +c.tv_archive_duration || 0;
  return h > 0 ? Math.max(1, Math.min(30, Math.round(h / 24))) : 3;
}

function b64(s) { return buf(String(s || ''), 'utf8').toString('base64'); }
function b64u(s) { return buf(String(s || ''), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function unb64u(s) { try { return buf(String(s || '').replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'); } catch (e) { return ''; } }

/* ---------- Movies, shows and catch-up ----------
   The app reads a portal's movies and shows as an Xtream panel's (vod.js, the helper's service/vod.js): these
   answer Xtream's player_api.php actions from the portal's VOD lists.  A title the portal marks is_series is a
   show; its seasons each carry one command, and an episode is that command with its number (create_link's
   "series"), as on a MAG box.  An episode's id carries its season's command, so it plays without the list.
     GET /stalker/xc/player_api.php?stb=<login>&action=get_vod_categories|get_vod_streams|get_series_categories|
         get_series|get_vod_info&vod_id=|get_series_info&series_id=  [&category_id=]
     GET /stalker/vod/<id>.<ext>?stb=<login>         a movie (its portal id) or an episode ("e<n>x<season cmd>")
     GET /stalker/archive/<channel id>.ts?stb=<login>&start=<unix s>&end=<unix s>   a programme of the archive */
// PAGES_MAX: a portal sends 10 to 20 titles a page; 700 pages left out most of a big portal's movies (issue #111).
var vodMem = {}, VOD_FOR = 3 * 3600e3, PAGES_MAX = 4000;
function vodOf(L) { var k = keyOf(L); return vodMem[k] || (vodMem[k] = { cats: null, catsAt: 0, lists: {}, cmd: {}, tmp: {}, staticAt: {}, seasonOf: {} }); }
function when(s) { var t = Date.parse(String(s || '').replace(' ', 'T')); return isNaN(t) ? (+s || 0) : Math.floor(t / 1000); }
function extOf(cmd) { var m = /\.(mp4|mkv|avi|m4v|mov|ts|m3u8|mpg)(?:[?\s]|$)/i.exec(String(cmd || '')); return m && !/mpg/i.test(m[1]) ? m[1].toLowerCase() : 'mp4'; }
/* A channel's logo: a whole address, a path on the portal's server, or, as Ministra portals often send it, just
   the file's name ("1234.png"), which lives in the portal's misc/logos/320 folder (discussion #248: many logos
   were missing on a portal that sends names only).  The folder sits beside server/load.php, else under
   /stalker_portal on the portal's server. */
function logoOf(L, u) {
  u = String(u || '').trim();
  if (!u || /^https?:\/\//i.test(u) || /^\/[^\/]/.test(u)) return art(L, u);
  if (!/^[\w.%-]+\.(png|jpe?g|gif|webp|svg)$/i.test(u) || !L) return '';
  var s = sessions[keyOf(L)], m = /^(https?:\/\/[^\/]+)/i.exec(L.portal);
  var base = s && s.api && /\/server\/load\.php$/.test(s.api) ? s.api.replace(/\/server\/load\.php$/, '') : m ? m[1] + '/stalker_portal' : '';
  return base ? base + '/misc/logos/320/' + u : '';
}
// A poster: a whole address, or a path on the portal's own server ("/stalker_portal/screenshots/12.jpg", issue #113).
function art(L, u) {
  u = String(u || '');
  if (/^https?:\/\//i.test(u)) return u;
  if (L && /^\/[^\/]/.test(u)) { var m = /^(https?:\/\/[^\/]+)/i.exec(L.portal); return m ? m[1] + u : ''; }
  return '';
}
function slim(x, L) {
  return { id: String(x.id), name: String(x.name || x.o_name || 'Untitled'), cover: art(L, x.screenshot_uri) || art(L, x.cover) || art(L, x.screenshot) || '',
    rating: String(x.rating_imdb || x.rating_kinopoisk || x.rating || ''), cat: String(x.category_id || ''), added: when(x.added), series: +x.is_series === 1 || x.is_series === true,
    year: String(x.year || '').slice(0, 4), plot: String(x.description || '').slice(0, 1500), cmd: String(x.cmd || ''), director: String(x.director || ''), cast: String(x.actors || ''),
    genre: String(x.genres_str || x.genre || ''), mins: +x.time || 0, tmp: tmpOf(x), cg: catGenres(x) };
}
/* The category's folders a title is in (Ministra's cat_genre_id_1 to 4: the ids get_genres_by_category_alias gives,
   subFolders), "5,12", or '' when the portal doesn't say.  With them the app fills a folder from its collection
   already read, instead of reading the folder again (discussion #248). */
function catGenres(x) {
  var out = [];
  for (var i = 1; i <= 4; i++) { var g = x['cat_genre_id_' + i]; if (g != null && g !== '' && String(g) !== '0') out.push(String(g)); }
  return out.join(',');
}
/* Whether a title needs a temporary link from the portal (use_http_tmp_link or use_load_balancing set): 1 yes, 0 no
   (both flags there and off), -1 not said.  The portal's own player calls create_link only for 1. */
function tmpOf(x) {
  if (!x || !('use_http_tmp_link' in x) && !('use_load_balancing' in x)) return -1;
  var on = function (v) { return v === true || v === 1 || v === '1'; };
  return on(x.use_http_tmp_link) || on(x.use_load_balancing) ? 1 : 0;
}
function vodCats(L, cb) {
  var V = vodOf(L);
  if (V.cats && Date.now() - V.catsAt < VOD_FOR) return cb(null, V.cats);
  act(L, { type: 'vod', action: 'get_categories' }, function (e, js) {
    if (e) return cb(e);
    var list = (Array.isArray(js) ? js : []).filter(function (c) { return c && c.id != null && String(c.id) !== '*'; });
    subFolders(L, list, function (subs, whole) {
      var out = [];
      list.forEach(function (c) {
        var id = String(c.id), name = String(c.title || c.name || 'Movies');
        out.push({ category_id: id, category_name: name, parent_id: 0 });
        (subs[id] || []).forEach(function (g) { out.push({ category_id: id + '~' + g.id, category_name: name + ' / ' + g.title, parent_id: id }); });
      });
      // Folders that didn't come in time: the categories are asked for again in a minute, not in three hours.
      V.cats = out; V.catsAt = whole ? Date.now() : Date.now() - VOD_FOR + 60000; cb(null, out);
    });
  });
}
/* A category's folders (discussion #248: "English Collection" holds Romance, Thriller, History... of 999+ movies
   each, which OTT Navigator shows as folders): the portal's genres for the category's alias
   (get_genres_by_category_alias).  They become categories of their own, "English Collection / Romance", id
   "<category>~<genre>", read with category=<category>&genre=<genre>.  Four at once, at most SUB_WAIT ms in all:
   what didn't come by then is asked next time (each answer is kept as long as the categories).  A portal without
   them answers nothing or an error, and nothing changes. */
var SUB_WAIT = 8000, SUB_MAX = 150;
/* type: 'vod' (movies) or 'series' (a shows module of its own).  cb(folders by category id, whole: every category
   answered); V.subNote says how it went, for the log (xc logs it with the categories). */
function subFolders(L, list, cb, type) {
  type = type === 'series' ? 'series' : 'vod';
  var V = vodOf(L), G = V[type === 'series' ? 'sgenres' : 'genres'] || (V[type === 'series' ? 'sgenres' : 'genres'] = {}), out = {}, todo = [], done = false;
  list.slice(0, SUB_MAX).forEach(function (c) {
    if (!c.alias) return;
    var id = String(c.id), kept = G[id];
    if (kept && Date.now() - kept.at < VOD_FOR) out[id] = kept.list; else todo.push(c);
  });
  function finish() {
    if (done) return;
    done = true; clearTimeout(timer);
    var got = Object.keys(out), full = got.filter(function (id) { return out[id].length; }).length, whole = i >= todo.length && !running;
    V.subNote = { type: type, cats: list.length, alias: list.filter(function (c) { return c.alias; }).length, asked: todo.length, answered: got.length, withFolders: full, whole: whole };
    cb(out, whole);
  }
  var timer = setTimeout(finish, todo.length ? SUB_WAIT : 0), i = 0, running = 0;
  (function pump() {
    if (done) return;
    if (i >= todo.length && !running) return finish();
    while (running < 4 && i < todo.length) {
      (function (c) {
        running++;
        act(L, { type: type, action: 'get_genres_by_category_alias', cat_alias: String(c.alias) }, function (e, js) {
          running--;
          var gs = !e && Array.isArray(js) ? js.filter(function (g) { return g && g.id != null && String(g.id) !== '*' && String(g.id) !== String(c.id); })
            .map(function (g) { return { id: String(g.id).replace(/~/g, ''), title: String(g.title || g.name || g.id) }; }) : [];
          if (!e) G[String(c.id)] = { at: Date.now(), list: gs };
          if (!done) { out[String(c.id)] = gs; pump(); }
        });
      })(todo[i++]);
    }
  })();
}
// A category's titles ('*': every one), page by page (a portal sends a dozen or so at a time), four at once.
/* How far a whole list has come ('*' only), for the app's "Loading movies: 4,200 of 34,384" (issue #118: a portal
   with 56,000 titles takes minutes, and nothing said so).  GET /stalker/progress. */
var progress = {};
function progOf(L, type) { var k = keyOf(L); return (progress[k] || (progress[k] = {}))[type === 'series' ? 'series' : 'movie'] || null; }
function setProg(L, type, v) { var k = keyOf(L); (progress[k] || (progress[k] = {}))[type === 'series' ? 'series' : 'movie'] = v; }
/* from: titles to skip first (the next CAT_MAX of a big category, app/js/vod.js moreCat): whole pages before it aren't read. */
function vodPages(L, cat, cb0, type, max, from) {
  /* A category's titles: category=<id> with genre=* (what other players send; issue #118: genre=<the category's
     id> gave every Shows category 0 titles on a big portal).  A portal that files its titles by genre instead
     gets genre=<id> once, when the first answer is empty.  Shows (type=series) also say movie_id=0. */
  var asked = cat || '*', genre = '*', sub = /^([^~]+)~(.+)$/.exec(cat || '');
  if (sub) { cat = sub[1]; genre = sub[2]; }                // a category's folder (subFolders): its genre
  function page(n, then) {
    var q = { type: type || 'vod', action: 'get_ordered_list', category: cat, genre: genre, sortby: 'added', fav: 0, p: n };
    if (type === 'series') { q.movie_id = 0; q.season_id = 0; q.episode_id = 0; }
    act(L, q, then);
  }
  // Any list being read (the whole one, or a category's on a big portal): the newest one says how far it has come.
  // cat: the category (or folder) asked for; all: how many titles the portal says it has in all (the app shows how
  // far it has read, discussion #248).
  var whole = true, P = { got: 0, total: 0, all: 0, at: Date.now(), cat: asked };
  setProg(L, type, P);
  function cb(e, list) { if (whole) { P.done = true; P.failed = !!e; P.got = list ? list.length : P.got; } cb0(e, list); }
  function count(d) { if (P && d) P.got += d.length; }
  page(1, function first1(e, js) {
    if (e) return cb(e);
    if (cat !== '*' && genre === '*' && !sub && !(js && Array.isArray(js.data) && js.data.length)) { genre = cat; return page(1, first1); }
    var first = js && Array.isArray(js.data) ? js.data : [], total = +(js && js.total_items) || first.length, per = +(js && js.max_page_items) || first.length || 1;
    if (P) { P.total = total; P.all = total; count(first); }
    // max: only the newest max titles (a big portal's Recently added, or one category of it, issue #118).
    var skip = from > 0 ? Math.floor(from / per) : 0, cut = from > 0 ? from - skip * per : 0;     // whole pages passed over, then titles
    var pages = Math.min(PAGES_MAX, Math.ceil(total / per), max > 0 ? skip + Math.ceil((max + cut) / per) : Infinity), got = {}, next = skip > 0 ? skip + 1 : 2, running = 0, stop = false, finished = false, fails = 0;
    if (P && max > 0) P.total = Math.min(total, (pages - skip) * per);
    if (skip > 0) { if (P) P.got = 0; first = []; if (next > pages) return cb(null, []); }
    else if (pages <= 1 || !first.length) return cb(null, first.slice(cut));
    (function pump() {
      while (running < 2 && next <= pages && !stop) {
        (function (n) {
          running++;
          // A page that fails is asked once more; only three failing in a row stop the rest (issue #111: one busy moment lost every title after it).
          page(n, function (e2, j2) {
            if (e2) return setTimeout(function () { page(n, function (e3, j3) { running--; if (e3) { if (++fails >= 3) stop = true; } else { fails = 0; got[n] = j3 && Array.isArray(j3.data) ? j3.data : []; count(got[n]); } pump(); }); }, module.exports._retryMs || 1000);
            running--; fails = 0; got[n] = j2 && Array.isArray(j2.data) ? j2.data : []; count(got[n]); pump();
          });
        })(next++);
      }
      if (running || finished || (next <= pages && !stop)) return;
      finished = true;
      var out = first; for (var i = skip > 0 ? skip + 1 : 2; i < next; i++) if (got[i]) out = out.concat(got[i]);   // a page that failed: the rest still count
      cb(null, cut ? out.slice(cut) : out);
    })();
  });
}
/* One reading of a list at a time: a second asker (the app timed out and asked again, the phone app, the
   Movies check) waits for the reading under way instead of starting the portal's thousands of pages over. */
var reading = {};
function shared(k, cb, start) {
  if (reading[k]) return reading[k].push(cb);
  reading[k] = [cb];
  start(function (e, v) { var l = reading[k] || []; delete reading[k]; l.forEach(function (f) { f(e, v); }); });
}
function vodItems(L, cat, cb, max, from) {
  from = from > 0 ? from : 0;
  var V = vodOf(L), key = (cat || '*') + (max > 0 ? '~' + max : '') + (from ? '@' + from : ''), hit = V.lists[key];
  if (hit && Date.now() - hit.at < VOD_FOR) return cb(null, hit.items);
  if (max > 0 && V.lists[cat || '*'] && Date.now() - V.lists[cat || '*'].at < VOD_FOR) return cb(null, V.lists[cat || '*'].items.slice(from, from + max));
  shared(keyOf(L) + '|vod|' + key, cb, function (cb) { vodPages(L, cat || '*', function (e, list) {
    if (e) return cb(e);
    var items = list.filter(function (x) { return x && x.id != null; }).map(function (x) { return slim(x, L); });
    items.forEach(function (x) { if (x.cmd) V.cmd[x.id] = x.cmd; if (x.tmp !== -1) V.tmp[x.id] = x.tmp; });
    keepCmds(L);
    V.lists[key] = { at: Date.now(), items: items };
    cb(null, items);
  }, 'vod', max, from); });
}
/* Shows.  Newer portals keep them in a module of their own (type=series, with its own categories): those are
   the shows other players list, and the movie module has only a few marked as series (issue #113: 58 of a
   category's thousand).  A portal without it (an error or nothing at all) keeps the movie module's shows. */
function seriesOf(L) { var V = vodOf(L); return V.series || (V.series = { own: null, cats: null, catsAt: 0, lists: {} }); }
/* A Stalker portal's shows categories: from its own shows module when it has one, else the movie module's (its shows
   are among the movies).  Kept for a while. */
function seriesCats(L, cb) {
  var S = seriesOf(L);
  if (S.own === false) return vodCats(L, cb);
  if (S.cats && Date.now() - S.catsAt < VOD_FOR) return cb(null, S.cats);
  act(L, { type: 'series', action: 'get_categories' }, function (e, js) {
    var list = !e && Array.isArray(js) ? js.filter(function (c) { return c && c.id != null && String(c.id) !== '*'; }) : [];
    /* Only a portal that answers with no series categories has none of its own (its shows are among the movies).
       One that fails to answer (a timeout on a busy portal) is asked again next time: taking that for "none" put the
       movie categories under Shows until the helper restarted (issue #173). */
    if (e) return cb(e);
    if (!list.length) { S.own = false; return vodCats(L, cb); }
    S.own = true;
    // A shows category's folders too, as the movies' (subFolders; "Hindi Series / Drama"), read by their genre.
    subFolders(L, list, function (subs, whole) {
      var out = [];
      list.forEach(function (c) {
        var id = String(c.id), name = String(c.title || c.name || 'Shows');
        out.push({ category_id: id, category_name: name, parent_id: 0 });
        (subs[id] || []).forEach(function (g) { out.push({ category_id: id + '~' + g.id, category_name: name + ' / ' + g.title, parent_id: id }); });
      });
      S.cats = out; S.catsAt = whole ? Date.now() : Date.now() - VOD_FOR + 60000; cb(null, S.cats);
    }, 'series');
  });
}
/* The shows module's titles that are shows (discussion #248: a portal listed its movie categories under Shows too,
   "ENGLISH MOVIES" with movies in it).  When the portal marks some titles of a read is_series 1 and others 0, its
   marks mean something and the 0 ones are movies: they stay under Movies only.  A portal that marks none (or all)
   keeps every title, as before.  What a read held goes to the log once per category, for a problem report. */
var showsNoted = {};
function onlyShows(list, cat, log) {
  var yes = 0, no = 0;
  list.forEach(function (x) { if (+x.is_series === 1 || x.is_series === true) yes++; else if (x.is_series != null && +x.is_series === 0) no++; });
  var mixed = yes > 0 && no > 0;
  if (log && list.length && !showsNoted[cat]) {
    showsNoted[cat] = 1;
    log({ lv: 'info', event: 'stalker shows', mainInfo: JSON.stringify({ cat: cat, titles: list.length, marked: yes, movies: no, left: mixed ? no : 0 }) });
  }
  return mixed ? list.filter(function (x) { return !(x.is_series != null && +x.is_series === 0); }) : list;
}
function showItems(L, cat, cb, max, from, log) {
  from = from > 0 ? from : 0;
  var S = seriesOf(L);
  function fromVod() { vodItems(L, cat, function (e, items) { cb(e, e ? null : items.filter(function (x) { return x.series; })); }, max, from); }
  if (S.own === null) return seriesCats(L, function (e) { if (S.own === null) return e ? cb(e) : fromVod(); showItems(L, cat, cb, max, from, log); });
  if (!S.own) return fromVod();
  var key = (cat || '*') + (max > 0 ? '~' + max : '') + (from ? '@' + from : ''), hit = S.lists[key];
  if (hit && Date.now() - hit.at < VOD_FOR) return cb(null, hit.items);
  if (max > 0 && S.lists[cat || '*'] && Date.now() - S.lists[cat || '*'].at < VOD_FOR) return cb(null, S.lists[cat || '*'].items.slice(from, from + max));
  shared(keyOf(L) + '|series|' + key, cb, function (cb) { vodPages(L, cat || '*', function (e, list) {
    if (e) return cb(e);
    var items = onlyShows(list.filter(function (x) { return x && x.id != null; }), cat, log).map(function (x) { var y = slim(x, L); y.series = true; y.module = 'series'; return y; });
    S.lists[key] = { at: Date.now(), items: items };
    cb(null, items);
  }, 'series', max, from); });
}
/* A search of the whole portal (Ministra's get_ordered_list with search=): what Search finds on a big portal browsed by
   category, read or not (discussion #248: movies from folders read before weren't found after a restart, and ones in
   folders never read never could be).  The first SEARCH_PAGES pages; kept as a list of their own, so playing one
   finds its link (findItem), and only the last SEARCH_KEEP searches are kept.  type: 'vod' or 'series'. */
var SEARCH_PAGES = 3, SEARCH_KEEP = 8;
// Searches a Stalker portal for movies or shows (its own search, three pages), keeping the last few searches.
function searchItems(L, type, text, cb) {
  var V = type === 'series' ? seriesOf(L) : vodOf(L), key = 'search:' + text.toLowerCase(), hit = V.lists[key], out = [];
  if (hit && Date.now() - hit.at < VOD_FOR) return cb(null, hit.items);
  (function page(p) {
    var q = { type: type, action: 'get_ordered_list', category: '*', genre: '*', sortby: 'added', fav: 0, p: p, search: text };
    if (type === 'series') { q.movie_id = 0; q.season_id = 0; q.episode_id = 0; }
    act(L, q, function (e, js) {
      if (e) return p === 1 ? cb(e) : finish();
      var d = js && Array.isArray(js.data) ? js.data : [], total = +(js && js.total_items) || 0, per = +(js && js.max_page_items) || d.length || 1;
      out = out.concat(d);
      if (d.length && p < SEARCH_PAGES && p * per < total) return page(p + 1);
      finish();
    });
  })(1);
  function finish() {
    var items = out.filter(function (x) { return x && x.id != null; }).map(function (x) { var y = slim(x, L); if (type === 'series') { y.series = true; y.module = 'series'; } return y; });
    if (type !== 'series') { items.forEach(function (x) { if (x.cmd) V.cmd[x.id] = x.cmd; if (x.tmp !== -1) V.tmp[x.id] = x.tmp; }); keepCmds(L); }
    var old = Object.keys(V.lists).filter(function (k) { return k.indexOf('search:') === 0; });
    if (old.length >= SEARCH_KEEP) old.sort(function (a, b) { return V.lists[a].at - V.lists[b].at; }).slice(0, old.length - SEARCH_KEEP + 1).forEach(function (k) { delete V.lists[k]; });
    V.lists[key] = { at: Date.now(), items: items };
    cb(null, items);
  }
}
function findItem(L, id, show) {
  var V = vodOf(L), S = seriesOf(L), hit = null;
  [show ? S.lists : null, V.lists, show ? null : S.lists].forEach(function (lists) {
    if (hit || !lists) return;
    Object.keys(lists).some(function (k) { return lists[k].items.some(function (x) { if (x.id === id && (!show || x.series)) { hit = x; return true; } return false; }); });
  });
  return hit;
}
function asMovie(x) { var o = { stream_id: x.id, num: 0, name: x.name, stream_type: 'movie', stream_icon: x.cover, rating: x.rating, added: String(x.added || ''), category_id: x.cat, container_extension: extOf(x.cmd) }; if (x.cg) o.cat_genres = x.cg; return o; }
function asShow(x) { var o = { series_id: x.id, num: 0, name: x.name, cover: x.cover, plot: x.plot, rating: x.rating, releaseDate: x.year, category_id: x.cat, last_modified: String(x.added || '') }; if (x.cg) o.cat_genres = x.cg; return o; }
function infoOf(x) {
  return { name: x.name, plot: x.plot, description: x.plot, movie_image: x.cover, cover_big: x.cover, cover: x.cover, rating: x.rating, releasedate: x.year, director: x.director, cast: x.cast,
    genre: x.genre, duration_secs: x.mins * 60, duration: x.mins ? Math.floor(x.mins / 60) + ':' + ('0' + x.mins % 60).slice(-2) + ':00' : '' };
}
/* A show's seasons (get_ordered_list with its movie_id), as Xtream's get_series_info.
   Portals differ (issue #118: "this show has no episodes" on a portal with 233,000 shows):
   - a season with its command and its episode numbers (series: [1, 2, ...]): the usual;
   - a season with no command, or no numbers: its episodes are asked for (season_id), each with its own command;
   - the show's episodes straight away, no seasons: one season;
   - nothing under the module guessed for a show not in memory: the other module, once.
   An episode's id says how to play it: "e<n>x<season command>", "e<n>x#<type>:<show>:<season>" (by its
   coordinates, survives the helper starting again) or "k<its own command>". */
/* Every page of a show's list (issue #118: a show with 17 seasons listed 14 to a page, so seasons 1 to 3 were
   missing, and the same for a season's episodes).  Up to 10 pages, one after another. */
function allPages(L, q, cb) {
  var out = [], n = 1;
  (function one() {
    var p = {}; for (var k in q) p[k] = q[k]; p.p = n;
    act(L, p, function (e, js) {
      if (e) return n === 1 ? cb(e) : cb(null, out, js);
      var d = js && Array.isArray(js.data) ? js.data : [];
      out = out.concat(d);
      var total = +(js && js.total_items) || 0, per = +(js && js.max_page_items) || d.length;
      if (!d.length || !total || out.length >= total || !per || n >= Math.min(10, Math.ceil(total / per))) return cb(null, out, js);
      n++; one();
    });
  })();
}
function seasonNo(sz, i) { return +sz.season_number || +((/(\d+)/.exec(String(sz.name || '')) || [])[1]) || i + 1; }
function epNo(r, i) { return +r.series_number || +r.episode_number || +((/(\d+)\s*$/.exec(String(r.name || '')) || /(\d+)/.exec(String(r.name || '')) || [])[1]) || i + 1; }
function epTitle(r, n) { var t = String(r && r.name || '').trim(); return t && !/^(episode|серия|ep\.?)?\s*\d+$/i.test(t) ? t : 'Episode ' + n; }
function epRows(rows, season, where) {
  return rows.filter(function (r) { return r && (r.cmd || r.id != null); }).map(function (r, i) {
    var n = epNo(r, i);
    var id = r.cmd ? 'k' + b64u(String(r.cmd)) : 'e' + n + 'x' + b64u('#' + where.type + ':' + where.video + ':' + where.season);
    return { id: id, episode_num: n, title: epTitle(r, n), container_extension: extOf(r.cmd), season: season, info: { plot: r.description ? String(r.description).slice(0, 600) : '' } };
  });
}
/* A Stalker show's seasons and episodes: from its module's list, or the other module when that one has none, each
   episode with its season's command. */
function seasons(L, x, cb, alt, log) {
  var type = alt || (x.module === 'series' ? 'series' : 'vod');
  allPages(L, { type: type, action: 'get_ordered_list', movie_id: x.id, season_id: 0, episode_id: 0, category: alt ? '*' : x.cat || '*', fav: 0 }, function (e, rows, js) {
    if (e) return cb(e);
    var list = rows.filter(Boolean), eps = {}, out = [], need = [];
    if (!list.length && !alt) return seasons(L, x, cb, type === 'series' ? 'vod' : 'series', log);
    var isEp = function (r) { return r.is_episode || (r.series_number != null && !Array.isArray(r.series) && !r.is_season); };
    if (list.length && list.every(isEp)) {
      out.push({ season_number: 1, name: 'Season 1', cover: x.cover });
      eps[1] = epRows(list, 1, { type: type, video: String(x.id), season: '' });
      return done();
    }
    list.forEach(function (sz, i) {
      var n = seasonNo(sz, i), nums = Array.isArray(sz.series) ? sz.series : [];
      var where = { type: type, video: String(sz.video_id || x.id), season: String(sz.season_id || sz.id || '') };
      if (!sz.cmd && !nums.length && !where.season) return;
      out.push({ season_number: n, name: String(sz.name || 'Season ' + n), cover: x.cover });
      // Where this season is, for an episode its command gives no link for (vodTry: by coordinates).
      if (sz.cmd) vodOf(L).seasonOf[String(sz.cmd)] = where;
      if (sz.cmd && nums.length) {
        eps[n] = nums.map(function (en) {
          en = +en;
          return { id: 'e' + en + 'x' + b64u(sz.cmd), episode_num: en, title: 'Episode ' + en, container_extension: extOf(sz.cmd), season: n, info: {} };
        });
      } else need.push({ n: n, where: where, nums: nums });
    });
    // Seasons that need their episodes asked for: four at a time.
    var k = 0, running = 0, left = need.length;
    if (!left) return done();
    (function more() {
      while (running < 4 && k < need.length) (function (w) {
        running++;
        allPages(L, { type: w.where.type, action: 'get_ordered_list', movie_id: w.where.video, season_id: w.where.season, episode_id: 0, category: '*', fav: 0 }, function (e2, r2) {
          var rows = !e2 && r2 ? r2 : [];
          eps[w.n] = epRows(rows, w.n, w.where);
          // No list, but numbers: by coordinates when played.
          if (!eps[w.n].length && w.nums.length) eps[w.n] = w.nums.map(function (en) { en = +en; return { id: 'e' + en + 'x' + b64u('#' + w.where.type + ':' + w.where.video + ':' + w.where.season), episode_num: en, title: 'Episode ' + en, container_extension: '', season: w.n, info: {} }; });
          running--; left--;
          if (!left) done(); else more();
        });
      })(need[k++]);
    })();
    function done() {
      var n = 0; for (var s in eps) n += eps[s].length;
      if (!n && log) log({ lv: 'warn', event: 'stalker show has no episodes', type: type, rows: list.length, total: js && js.total_items, got: list[0] ? shapeOf(list[0]) : shapeOf(js) });
      cb(null, { seasons: out.filter(function (o) { return (eps[o.season_number] || []).length; }).sort(function (a, b) { return a.season_number - b.season_number; }), info: infoOf(x), episodes: eps });
    }
  });
}
/* Answers Xtream's player_api.php actions from a Stalker portal's movies and shows (categories, lists, search,
   counts, a title's info and a show's seasons), so the app reads a portal as it reads an Xtream panel. */
function xc(L, q, res, ALLOW, log) {
  var a = String(q.action || ''), cat = q.category_id ? String(q.category_id) : '*', max = Math.max(0, Math.min(50000, +q.max | 0)), from = Math.max(0, Math.min(1e6, +q.from | 0));
  function fail(e) { send(res, ALLOW, e.auth ? 401 : 502, { error: e.message }); }
  // With the categories, how their folders went (discussion #248), for a problem report: how many have an alias, answered, have folders.
  var noted = function () { var n = vodOf(L).subNote; if (n && log) { log({ lv: 'info', event: 'stalker folders', mainInfo: JSON.stringify(n) }); vodOf(L).subNote = null; } };
  if (a === 'get_vod_categories') return vodCats(L, function (e, c) { noted(); e ? fail(e) : send(res, ALLOW, 200, c); });
  if (a === 'get_series_categories') return seriesCats(L, function (e, c) { noted(); e ? fail(e) : send(res, ALLOW, 200, c); });
  if (a === 'get_series') return showItems(L, cat, function (e, items) { e ? fail(e) : send(res, ALLOW, 200, items.map(asShow)); }, max, from, log);
  /* search_vod / search_series &q=<words>: the portal's own search (searchItems), as get_vod_streams / get_series rows.
     Shows from a portal with no shows module of its own are its titles marked as shows. */
  if (a === 'search_vod' || a === 'search_series') {
    var text = String(q.q || '').trim().slice(0, 60);
    if (text.length < 2) return send(res, ALLOW, 200, []);
    var shows = a === 'search_series', S2 = seriesOf(L);
    var go = function () {
      searchItems(L, shows && S2.own ? 'series' : 'vod', text, function (e, items) {
        if (e) return fail(e);
        send(res, ALLOW, 200, items.filter(function (x) { return shows ? x.series : !x.series; }).map(shows ? asShow : asMovie));
      });
    };
    if (shows && S2.own === null) return seriesCats(L, function () { go(); });
    return go();
  }
  if (a === 'get_vod_streams') {
    return vodItems(L, cat, function (e, items) {
      if (e) return fail(e);
      send(res, ALLOW, 200, items.filter(function (x) { return !x.series; }).map(asMovie));
    }, max, from);
  }
  /* How many titles the portal has (its first page says): a big one (233,000 shows, issue #118) is browsed by
     category instead of read whole (app/js/vod.js). */
  if (a === 'count') {
    var kind = q.kind === 'series' ? 'series' : 'vod';
    var one = function (type) { act(L, { type: type, action: 'get_ordered_list', category: '*', genre: '*', sortby: 'added', fav: 0, p: 1 }, function (e, js) { e ? fail(e) : send(res, ALLOW, 200, { total: +(js && js.total_items) || 0 }); }); };
    if (kind === 'vod') return one('vod');
    return seriesCats(L, function () { one(seriesOf(L).own ? 'series' : 'vod'); });
  }
  if (a === 'get_vod_info' || a === 'get_series_info') {
    var id = String(q.vod_id || q.series_id || ''), show = a === 'get_series_info', x = findItem(L, id, show);
    var answer = function (it) {
      if (a === 'get_vod_info') return send(res, ALLOW, 200, { info: infoOf(it), movie_data: { stream_id: it.id, name: it.name, container_extension: extOf(it.cmd), category_id: it.cat } });
      seasons(L, it, function (e, d) { e ? fail(e) : send(res, ALLOW, 200, d); }, '', log);
    };
    if (x) return answer(x);
    /* A show not in a list read since the helper started (webOS restarts it on a 1 GB TV; the app keeps its lists):
       its seasons need only its id and module.  Before, every show was read to find it, which on a portal with
       233,000 shows never finished (issue #118: "get_series_info" timed out, Shows empty). */
    var stub = { id: id, name: '', cover: '', plot: '', rating: '', year: '', director: '', cast: '', genre: '', cmd: '', cat: '*', mins: 0, series: show };
    if (show) return seriesCats(L, function () { stub.module = seriesOf(L).own ? 'series' : 'vod'; answer(stub); });
    // A movie the same: its link comes from its own command when it plays (vodPlay), not from this.
    return answer(stub);
  }
  send(res, ALLOW, 400, { error: 'not a Stalker action TiviBro knows' });
}
// An HLS playlist link: .m3u8 in its path (not in a query string's value).
function isHlsLink(to) { return /^[^?]*\.m3u8(?:[?#]|$)/i.test(String(to || '')); }
// To the stream the portal linked, through the relay with the box's User-Agent.
function sendOn(res, ALLOW, port, to) {
  var m = /^(https?):\/\/(.*)$/i.exec(to), ua = b64u(UA);
  var h = { 'Location': 'http://127.0.0.1:' + port + '/ua/' + ua + '/x/' + m[1].toLowerCase() + '/' + m[2], 'Cache-Control': 'no-store' };
  for (var k in ALLOW) h[k] = ALLOW[k];
  res.writeHead(302, h); res.end();
}
/* A live channel's link from the portal (create_link), as a box asks for it when a channel starts.  Some portals
   leave the channel out of it, or answer with none: then the command's own address, when it is a real one. */
function liveLink(L, cmd, sid, log, cb) {
  act(L, { type: 'itv', action: 'create_link', cmd: cmd, series: '', forced_storage: 'undefined', disable_ad: 0, download: 0 }, function (e, js) {
    var to = linkOf(js && js.cmd) || (/^https?:\/\//i.test(linkOf(cmd)) && !/localhost|127\.0\.0\.1/.test(linkOf(cmd)) ? linkOf(cmd) : '');
    if (to) { var was = to; to = fillStream(to, cmd, sid); if (to !== was && log) log({ lv: 'info', event: 'stalker link had no channel; filled it in' }); }
    cb(e, to);
  });
}

/* Live HLS from a portal (issue #228).  Its links carry a token that lasts about a minute (".../mono.m3u8?token=...").
   Sent there with a redirect, the player kept reading that tokened playlist, got 403 once the token ran out, and the
   channel started again from nothing every minute or so (7 to 10 s without a picture each time).  Now the helper
   answers the playlist itself, at the channel's own address: it reads the portal's link through the relay (the box's
   User-Agent), makes the segments' links whole, and keeps the link while the player keeps asking.  A link the server
   turns away is swapped for a fresh one (create_link again) and read again, which the player never sees.  A link
   that turns out not to be HLS goes on as before (a redirect). */
var liveLinks = {};                 // by portal, box and command: { to, at }
var LIVE_KEEP = 30000;              // a link not asked for in 30 s belongs to an earlier start: a fresh one then
function liveHls(L, cmd, sid, res, ALLOW, log, port) {
  var k = keyOf(L) + '|' + cmd, kept = liveLinks[k];
  if (kept && Date.now() - kept.at < LIVE_KEEP) { kept.at = Date.now(); return read(kept.to, true); }
  fresh(false);
  function fresh(again) {
    liveLink(L, cmd, sid, log, function (e, to) {
      if (e || !to) { delete liveLinks[k]; return linkFail(res, ALLOW, log, e, 'link'); }
      if (!isHlsLink(to)) { delete liveLinks[k]; return sendOn(res, ALLOW, port, to); }
      liveLinks[k] = { to: to, at: Date.now() };
      if (again && log) log({ lv: 'info', event: 'stalker live link ran out; a fresh one' });
      read(to, !again);
    });
  }
  function read(to, canRenew) {
    readList(to, port, function (code, text, from) {
      if (code === 200 && text) return answerList(res, ALLOW, wholeLinks(text, from));
      if (canRenew && (code === 401 || code === 403 || code === 404 || code === 410)) { delete liveLinks[k]; return fresh(true); }
      delete liveLinks[k];
      res.writeHead(code >= 400 ? code : 502, ALLOW); res.end();
    });
  }
}
// The playlist, back to the player as text that isn't kept anywhere.
function answerList(res, ALLOW, text) {
  if (res.headersSent || res.finished) return;
  var h = { 'Content-Type': 'application/vnd.apple.mpegurl', 'Cache-Control': 'no-store' };
  for (var hk in ALLOW) h[hk] = ALLOW[hk];
  res.writeHead(200, h); res.end(text);
}
/* A playlist read through the helper's own relay (the box's User-Agent; the relay already makes links with their own
   host relayed), following its redirects.  cb(status, text, the relayed address it came from). */
var LIST_MAX = 2 * 1024 * 1024;
function readList(to, port, cb, hops) {
  var m = /^(https?):\/\/(.*)$/i.exec(to), done = false;
  var at = to.indexOf('http://127.0.0.1:' + port + '/') === 0 ? to : 'http://127.0.0.1:' + port + '/ua/' + b64u(UA) + '/x/' + m[1].toLowerCase() + '/' + m[2];
  function end(code, text) { if (!done) { done = true; cb(code, text, at); } }
  var rq = http.get(at, function (r) {
    var code = r.statusCode;
    if (code >= 300 && code < 400 && r.headers.location && (hops || 0) < 5) { r.resume(); done = true; return readList(URL_.resolve(at, r.headers.location), port, cb, (hops || 0) + 1); }
    if (code !== 200) { r.resume(); return end(code, ''); }
    var parts = [], size = 0;
    r.on('data', function (d) { size += d.length; if (size > LIST_MAX) { rq.abort(); return end(502, ''); } parts.push(d); });
    r.on('end', function () { end(200, Buffer.concat(parts).toString('utf8')); });
    r.on('error', function () { end(502, ''); });
  });
  rq.setTimeout(15000, function () { rq.abort(); end(504, ''); });
  rq.on('error', function () { end(502, ''); });
}
/* Every link in a playlist made whole against where it came from: answered from the channel's own address, a relative
   segment ("2026/12/01/03/19-06006.ts?token=...") would otherwise be looked for under /stalker/play/. */
function wholeLinks(text, from) {
  function whole(u) { return /^[a-z][a-z0-9+.-]*:/i.test(u) ? u : URL_.resolve(from, u); }
  return String(text).split(/\r?\n/).map(function (line) {
    var l = line.trim();
    if (!l) return line;
    if (l.charAt(0) === '#') return line.replace(/URI="([^"]+)"/g, function (x, u) { return 'URI="' + whole(u) + '"'; });
    return whole(l);
  }).join('\n');
}
function linkFail(res, ALLOW, log, e, what) {
  if (log) log({ lv: 'warn', event: 'stalker ' + what + ' failed', e: e ? e.message : 'no link' });
  res.writeHead(e && e.auth ? 403 : e && e.missing ? 404 : 502, ALLOW); res.end(e ? e.message : 'the portal gave no link');
}
/* Movie commands, kept on the TV (issue #118).  A movie plays from its own command (create_link with the
   cmd its list gave), and the helper knew those only while it held the list in memory.  The lists themselves
   are kept on the TV's storage (vod.js), so after the helper started again (webOS stops it on a TV short of
   memory) Movies still showed every title, but each one was asked for with the usual "/media/file_<id>.mpg",
   which a portal built on an Xtream panel doesn't know: "no link" for every movie.  Now the commands that
   aren't that usual one are written next to the lists, and read back when one is missing. */
var cmdDisk = {};
function cmdFile(L) {
  try { var d = require('./kv').liveDir(); return d ? path.join(d, 'stalker-vodcmd-' + hash(keyOf(L)) + '.json') : ''; } catch (e) { return ''; }
}
function keepCmds(L) {
  var f = cmdFile(L), V = vodOf(L); if (!f) return;
  var D = cmdDisk[f] || (cmdDisk[f] = { timer: null });
  clearTimeout(D.timer);
  D.timer = setTimeout(function () {
    var out = {}, n = 0;
    for (var id in V.cmd) if (V.cmd[id] !== '/media/file_' + id + '.mpg') { out[id] = V.cmd[id]; n++; }
    if (!n) return;
    fs.writeFile(f + '.tmp', JSON.stringify(out), function (e) { if (!e) fs.rename(f + '.tmp', f, function () {}); });
  }, module.exports._keepMs || 5000);
}
function cmdOf(L, id, cb) {
  var V = vodOf(L); if (V.cmd[id]) return cb(V.cmd[id]);
  var f = cmdFile(L); if (!f || V.cmdRead) return cb('');
  fs.readFile(f, 'utf8', function (e, t) {
    V.cmdRead = true;
    var m = null; try { m = e ? null : JSON.parse(t); } catch (x) {}
    if (m && typeof m === 'object') for (var k in m) if (!V.cmd[k]) V.cmd[k] = String(m[k]);
    cb(V.cmd[id] || '');
  });
}
// What create_link answered, for the log: its fields, its error, and its command without addresses.
function shapeOf(js) {
  if (js == null) return 'nothing';
  if (Array.isArray(js)) return 'list of ' + js.length + (js.length ? ': ' + shapeOf(js[js.length - 1]) : '');
  if (typeof js !== 'object') return typeof js + ' ' + String(js).replace(/https?:\/\/\S+/gi, '<link>').slice(0, 60);
  var c = js.cmd == null ? '' : String(js.cmd).replace(/https?:\/\/\S+/gi, '<link>').slice(0, 60);
  return '{' + Object.keys(js).slice(0, 12).join(',') + '}' + (js.error ? ' error=' + String(js.error).slice(0, 40) : '') + (c ? ' cmd=' + c : '');
}
function cmdKind(c) { return /^\/media\/file_\d+\.mpg$/.test(c) ? 'usual' : /^\/media\/\d+\.mpg$/.test(c) ? 'id' : /^[A-Za-z0-9+\/=]{16,}$/.test(c) ? 'base64' : /https?:\/\//i.test(c) ? 'link' : 'other'; }
// The link in an answer: its cmd (or url), never one on the box itself ("http://localhost/...": the portal's placeholder).
function vodLinkOf(js) {
  if (Array.isArray(js)) js = js.filter(function (x) { return x && x.cmd && !x.is_advert && !/advert|vclub_ad/.test(String(x.media_type || '')); }).pop() || null;
  var to = js && typeof js === 'object' ? (linkOf(js.cmd) || linkOf(js.url)) : linkOf(js);
  return to && !/^https?:\/\/localhost[:\/]/i.test(to) ? to : '';
}
/* Plays a Stalker portal movie or episode: gets its link from the portal (an episode from its season's command and
   number) and relays it. */
function vodPlay(L, id, res, ALLOW, log, port, ext) {
  var em = /^e(\d+)x([A-Za-z0-9_-]+)$/.exec(id);
  if (em) {
    var sc = unb64u(em[2]), at = /^#(series|vod):([^:]*):(.*)$/.exec(sc);
    // A season with no command of its own: the episode by its coordinates (show, season, number).
    if (at) return vodTry(L, [], em[1], res, ALLOW, log, port, '', ext, '', { type: at[1], video: at[2], season: at[3] });
    return vodTry(L, [sc], em[1], res, ALLOW, log, port, '', ext, '', vodOf(L).seasonOf[sc]);
  }
  // An episode with its own command (its season listed it).
  var ek = /^k([A-Za-z0-9_-]{4,})$/.exec(id);
  if (ek) { var oc = unb64u(ek[1]); return vodTry(L, [oc], '', res, ALLOW, log, port, linkOf(oc), ext, ''); }
  cmdOf(L, id, function (own) {
    /* A title the portal says needs no temporary link (both flags there and off) plays from the address in its list,
       as the portal's own player and IPTVnator do: no create_link, one ask less of the portal.  Only on the first
       try: asked again within two minutes (it didn't play), the portal makes the link. */
    var V = vodOf(L), st = linkOf(own), now = Date.now();
    if (V.tmp[id] === 0 && st && !/^https?:\/\/(localhost|127\.)/i.test(st) && !(now - (V.staticAt[id] || 0) < 120000)) {
      V.staticAt[id] = now;
      if (log) log({ lv: 'info', event: 'stalker movie from its list address (no temporary link needed)' });
      return deliver(res, ALLOW, port, st, ext, log);
    }
    // Without its own command: "/media/<id>.mpg" is the movie by its id (stalker_portal's createLink).
    var byId = '/media/' + id + '.mpg', tries = [];
    if (own) tries.push(own);
    if (!own && /^\d+$/.test(id)) tries.push(byId);
    /* "/media/file_<id>.mpg" only when it is the movie's own command: it is a FILE by that id, and on a portal whose
       file ids aren't its movie ids it is another movie (issue #118: "a different video starts playing").  Its files
       (get_ordered_list with its id, below) are the right way to the file. */
    // A portal built on an Xtream panel: its movies' commands are this, base64 (when the one from the list is gone).
    if (!own && /^\d+$/.test(id)) tries.push(b64('{"type":"movie","stream_id":"' + id + '","stream_source":null,"target_container":"[\\"' + (ext || 'mp4') + '\\"]"}'));
    vodTry(L, tries, '', res, ALLOW, log, port, linkOf(own), ext, /^\d+$/.test(id) ? id : '');
  });
}
// A movie's link to the player: as HLS when it is a playlist and the player asked for a file (415, below).
function deliver(res, ALLOW, port, to, asked, log) {
  if (asked && asked !== 'm3u8' && isHlsLink(to)) {
    if (log) log({ lv: 'info', event: 'stalker movie link is HLS; the player asked for ' + asked });
    var h415 = { 'Content-Type': 'text/plain', 'X-TiviBro-Format': 'm3u8' }; for (var k in ALLOW) h415[k] = ALLOW[k];
    res.writeHead(415, h415); return res.end('hls');
  }
  sendOn(res, ALLOW, port, to);
}
// One episode's file commands by its coordinates (show, season, episode), as IPTVnator does: the episode's own command, else its files.
function episodeCmds(L, ctx, n, cb) {
  allPages(L, { type: ctx.type, action: 'get_ordered_list', movie_id: ctx.video, season_id: ctx.season, episode_id: 0, category: '*', fav: 0 }, function (e, rows) {
    var eps = !e && rows ? rows : [], ep = null, out = [];
    eps.forEach(function (x) { if (!ep && x && (+x.series_number === n || +((/(\d+)/.exec(String(x.name || '')) || [])[1]) === n)) ep = x; });
    // By position only when the portal numbers none of them (a wrong guess plays another episode).
    if (!ep && eps[n - 1] && !eps.some(function (x) { return x && x.series_number != null; })) ep = eps[n - 1];
    if (!ep) return cb(out);
    if (ep.cmd) out.push(String(ep.cmd));
    if (ep.id == null) return cb(out);
    act(L, { type: ctx.type, action: 'get_ordered_list', movie_id: ctx.video, season_id: ctx.season, episode_id: ep.id, category: '*', fav: 0, p: 1 }, function (e2, j2) {
      (!e2 && j2 && Array.isArray(j2.data) ? j2.data : []).forEach(function (f) {
        if (!f || !f.cmd || /\.(srt|vtt|sub|ass|ssa)(\?|$)/i.test(String(f.cmd))) return;
        var c = f.protocol === 'custom' && /^\d+$/.test(String(f.id)) ? '/media/file_' + f.id + '.mpg' : String(f.cmd);
        if (out.indexOf(c) < 0 && out.length < 3) out.push(c);
      });
      cb(out);
    });
  });
}
// create_link with each command in turn until one gives a link; the command's own address as a last resort.
function vodTry(L, tries, series, res, ALLOW, log, port, direct, asked, movieId, epCtx) {
  var i = 0, seen = [], lastE = null, lastJs = null, filesAsked = false, epAsked = false, plain = {};
  (function next() {
    /* An episode its season's command gives no link for: by its coordinates (issue #118), once, without series=. */
    if (i >= tries.length && epCtx && epCtx.season && !epAsked && !lastE) {
      epAsked = true;
      return episodeCmds(L, epCtx, +series, function (cmds) {
        cmds.forEach(function (c) { if (tries.indexOf(c) < 0) { tries.push(c); plain[c] = 1; } });
        if (log) log({ lv: 'info', event: 'stalker episode by its coordinates', using: cmds.length });
        next();
      });
    }
    /* Its files (issue #118): on newer portals a movie can have several files (qualities, languages), each with a
       command of its own, and create_link with the movie's command answers nothing to play.  Other players ask
       for the movie's files (get_ordered_list with its movie_id) and play the first.  Once, after the usual tries,
       and only when the portal answered (not an error, a refusal or HTTP 429). */
    if (i >= tries.length && movieId && !filesAsked && !lastE) {
      filesAsked = true;
      return act(L, { type: 'vod', action: 'get_ordered_list', movie_id: movieId, season_id: 0, episode_id: 0, category: '*', fav: 0, p: 1 }, function (e, js) {
        var d = !e && js && Array.isArray(js.data) ? js.data : [], add = 0;
        /* A file row whose protocol is "custom" carries a raw address; the portal's own player (and IPTVnator after
           it) asks create_link for "/media/file_<the file's id>.mpg" instead.  Subtitle files are left out. */
        d.forEach(function (f) {
          if (add >= 2 || !f || !f.cmd || Array.isArray(f.series) || /\.(srt|vtt|sub|ass|ssa)(\?|$)/i.test(String(f.cmd))) return;
          var c = f.protocol === 'custom' && /^\d+$/.test(String(f.id)) ? '/media/file_' + f.id + '.mpg' : String(f.cmd);
          if (tries.indexOf(c) < 0) { tries.push(c); add++; }
        });
        if (log) log({ lv: 'info', event: 'stalker movie files', n: d.length, using: add });
        next();
      });
    }
    if (i >= tries.length) {
      if (direct && !/^https?:\/\/localhost[:\/]/i.test(direct)) return deliver(res, ALLOW, port, direct, asked, log);
      if (log) log({ lv: 'warn', event: 'stalker movie link failed', e: lastE ? lastE.message : 'no link', tried: seen.join(' '), got: shapeOf(lastJs) });
      if (lastE && lastE.auth) return linkFail(res, ALLOW, null, lastE, 'movie link');
      // The portal answered, without a link: it has nothing to play there, and asking again gets the same (404, the player stops).
      var why = lastJs && lastJs.error ? String(lastJs.error).slice(0, 60) : '';
      var hd = { 'Content-Type': 'text/plain' }; for (var hk in ALLOW) hd[hk] = ALLOW[hk];
      res.writeHead(lastE ? 502 : 404, hd);
      return res.end(lastE ? lastE.message : 'the portal gave no link for this movie' + (why ? ' (' + why + ')' : ''));
    }
    var cmd = tries[i++];
    seen.push(cmdKind(cmd));
    /* forced_storage empty, disable_ad 1 (issue #118).  The reference portal (stalker_portal's Master::play) keeps
       only the storage named in forced_storage when it isn't empty, so "undefined" left none and every movie on
       the portal's own storage answered nothing_to_play; a movie with a custom address skipped that check, which
       is why some portals played.  With ads on, the answer is a list (the ad, then the movie). */
    act(L, { type: 'vod', action: 'create_link', cmd: cmd, series: plain[cmd] ? '' : series, forced_storage: '', disable_ad: 1, download: 0 }, function (e, js) {
      var to = e ? '' : vodLinkOf(js);
      /* Issue #118: a portal whose movie links are HLS playlists (".../playlist.m3u8?token=...") while the player
         asked for the file (".mp4"): the TV's player and the MPEG-TS one both failed on a playlist.  As for
         channels (issue #88), 415 tells the player to ask again for the .m3u8 and play it as HLS. */
      if (to) return deliver(res, ALLOW, port, to, asked, log);
      lastE = e; lastJs = js;
      // Refused, or too many asks (HTTP 429): asking again only makes it worse.
      if (e && (e.auth || /\b429\b/.test(e.message || ''))) i = tries.length;
      next();
    });
  })();
}
/* Catch-up: the programme of the channel's archive that starts at that time (the portal's own guide, by day:
   the day in UTC and the ones each side, since the portal's days are in its own time zone), then its link. */
function archive(L, sid, start, res, ALLOW, log, port) {
  var days = [-1, 0, 1].map(function (d) { return new Date((start + d * 86400) * 1000).toISOString().slice(0, 10); }), i = 0;
  (function day() {
    if (i >= days.length) { var e = err('the portal\'s archive has no programme at that time'); e.missing = true; return linkFail(res, ALLOW, log, e, 'archive'); }
    var date = days[i++], pg = 1;
    (function page() {
      act(L, { type: 'epg', action: 'get_simple_data_table', ch_id: sid, date: date, p: pg }, function (e, js) {
        if (e) return linkFail(res, ALLOW, log, e, 'archive');
        var d = js && Array.isArray(js.data) ? js.data : [], hit = null;
        d.forEach(function (p) { var s = +p.start_timestamp || when(p.time), en = +p.stop_timestamp || when(p.time_to); if (!hit && s <= start + 90 && en > start) hit = p; });
        if (hit) {
          return act(L, { type: 'tv_archive', action: 'create_link', cmd: 'auto /media/' + hit.id + '.mpg', series: '', forced_storage: '', disable_ad: 1, download: 0 }, function (e2, j2) {
            var to = linkOf(j2 && j2.cmd);
            if (e2 || !to) return linkFail(res, ALLOW, log, e2, 'archive');
            sendOn(res, ALLOW, port, to);
          });
        }
        var total = +(js && js.total_items) || 0, per = +(js && js.max_page_items) || d.length || 1;
        if (d.length && pg * per < total && pg < 20) { pg++; return page(); }
        day();
      });
    })();
  })();
}

/* When the subscription ends, as OTT Navigator shows it (discussion #134): the portal says it in get_profile's
   expire_billing_date, or in account_info's get_main_info (end_date, or as text in "phone", which many portals
   use for it: "November 30, 2026, 11:59 pm").  Midnight UTC of that day, or 0 when nothing reads as a date. */
var MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function dateOf(v) {
  var t = String(v == null ? '' : v).trim(), m, y, mo, d;
  if (/^\d{9,10}$/.test(t)) { d = new Date(+t * 1000); y = d.getUTCFullYear(); mo = d.getUTCMonth() + 1; d = d.getUTCDate(); }
  else if ((m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = /(\d{1,2})[.\/\-](\d{1,2})[.\/\-](\d{4})/.exec(t))) { y = +m[3]; mo = +m[2]; d = +m[1]; if (mo > 12 && d <= 12) { mo = +m[1]; d = +m[2]; } }   // 30.11.2026, 30-11-2026; 11-30-2026 when the second can't be a month
  else if ((m = /(\d{4})[\s,]+([A-Za-z]{3,9})\.?\s+(\d{1,2})\b/.exec(t)) && MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) >= 0) { y = +m[1]; mo = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1; d = +m[3]; }   // "Expiration: 2026 Dec 10" (discussion #134)
  else if ((m = /([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/.exec(t)) && MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) >= 0) { y = +m[3]; mo = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1; d = +m[2]; }
  else if ((m = /(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})/.exec(t)) && MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) >= 0) { y = +m[3]; mo = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1; d = +m[1]; }
  else return 0;
  if (!(y > 2015 && y < 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return 0;
  return Date.UTC(y, mo - 1, d);
}
/* The subscription's end in what a portal answered.  Portals put it under many names (end_date,
   expire_billing_date, tariff_expired_date, exp_date, expires...), and resellers often write it into "phone" or
   another free text field ("Expires 25-12-2026").  The named ones first, then any field whose name speaks of an end,
   then any short text holding a date.  Returns the raw value; dateOf reads it. */
var EXP_KEYS = ['end_date', 'expire_billing_date', 'tariff_expired_date', 'exp_date', 'expire_date', 'expiry_date', 'expires', 'expire', 'valid_until', 'phone'];
function findDate(o) {
  if (!o || typeof o !== 'object') return '';
  var i, k, keys = Object.keys(o);
  for (i = 0; i < EXP_KEYS.length; i++) if (dateOf(o[EXP_KEYS[i]])) return String(o[EXP_KEYS[i]]);
  for (i = 0; i < keys.length; i++) { k = keys[i]; if (/end|exp|valid|till|until/i.test(k) && dateOf(o[k])) return String(o[k]); }
  for (i = 0; i < keys.length; i++) { k = keys[i]; var v = o[k]; if (typeof v === 'string' && v.length < 80 && !/^(mac|login|stb_|serial|ip|created|last|added|registered|update)/i.test(k) && /exp|end|valid|till|until|bis|до/i.test(v) && dateOf(v)) return v; }
  return '';
}
var expSaid = {};
function expiry(L, cb, log) {
  var s = sessions[keyOf(L)], fromProfile = s && s.prof ? dateOf(s.prof.exp) : 0;
  if (fromProfile) return cb(fromProfile);
  var done = false, timer = setTimeout(function () { if (!done) { done = true; cb(0); } }, 8000);
  act(L, { type: 'account_info', action: 'get_main_info' }, function (e, js) {
    if (done) return; done = true; clearTimeout(timer);
    js = !e && js && typeof js === 'object' ? js : {};
    var exp = dateOf(findDate(js));
    // None found: which fields the portal gave (names only, once), so a problem report shows where else to look.
    if (!exp && log && !expSaid[keyOf(L)]) { expSaid[keyOf(L)] = 1; log({ lv: 'info', event: 'stalker: no subscription end found', mainInfo: e ? 'failed: ' + e.message : Object.keys(js).slice(0, 30).join(','), profile: s && s.prof ? 'no date' : 'none' }); }
    cb(exp || 0);
  });
}

/* The Stalker routes (/stalker/...): the channel list, a channel's link, the guide, catch-up, movies and shows as
   Xtream answers, and the login progress, each for the login in ?stb=. */
function handle(req, res, ALLOW, log, port) {
  var u = URL_.parse(req.url, true), route = u.pathname;
  if (req.method === 'POST' && route === '/stalker/channels') {
    var body = '', over = false;
    req.on('data', function (c) { if (over) return; body += c; if (body.length > BODY_MAX) { over = true; send(res, ALLOW, 413, { error: 'too large' }); } });
    req.on('end', function () {
      if (over) return;
      var q; try { q = JSON.parse(body); } catch (e) { return send(res, ALLOW, 400, { error: 'bad request' }); }
      var L = login(q && (q.stb && typeof q.stb === 'object' ? q.stb : b64urlJSON(q && q.stb)));
      if (!L) return send(res, ALLOW, 400, { error: 'Enter the portal address (http://...) and the MAC address (00:1A:79:12:34:56).' });
      var t0 = Date.now();
      channels(L, function (e, d) {
        if (e) { if (log) log({ lv: 'warn', event: 'stalker list failed', e: e.message }); return send(res, ALLOW, e.auth ? 401 : 502, { error: e.message, auth: !!e.auth }); }
        if (log) log({ lv: 'info', event: 'stalker list', n: d.channels.length, groups: d.groups.length, ms: Date.now() - t0 });
        expiry(L, function (exp) {
          send(res, ALLOW, 200, { groups: d.groups, channels: d.channels, portal: (sessions[keyOf(L)] || {}).api ? 'found' : '', exp: exp, model: (sessions[keyOf(L)] || {}).model || '' });
        }, log);
      });
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, ALLOW, 405, { error: 'GET' });
  var L2 = login(b64urlJSON(u.query.stb));
  if (!L2) return send(res, ALLOW, 400, { error: 'no portal login' });
  if (/^\/stalker\/play\/[A-Za-z0-9_-]+\.[a-z0-9]{2,5}$/.test(route)) {
    var cmd = String(u.query.cmd || '');
    if (!cmd) return send(res, ALLOW, 400, { error: 'no channel' });
    var asked = (/\.([a-z0-9]{2,5})$/.exec(route) || [])[1], sid = (/^\/stalker\/play\/([A-Za-z0-9_-]+)\./.exec(route) || [])[1];
    if (asked === 'm3u8') return liveHls(L2, cmd, sid, res, ALLOW, log, port);
    liveLink(L2, cmd, sid, log, function (e, to) {
      if (e || !to) {
        if (log) log({ lv: 'warn', event: 'stalker link failed', e: e ? e.message : 'no link' });
        res.writeHead(e && e.auth ? 403 : 502, ALLOW); return res.end(e ? e.message : 'the portal gave no link');
      }
      /* Issue #88: a portal whose links are HLS playlists (".../mono.m3u8?token=...") for channels whose command
         doesn't say so.  The player asked for MPEG-TS and got a playlist, so every channel "ended" at once.
         415 tells it to ask again for the .m3u8 (player.js), which comes back here and goes on as HLS. */
      if (isHlsLink(to)) {
        if (log) log({ lv: 'info', event: 'stalker link is HLS; the player asked for ' + asked });
        var h415 = { 'Content-Type': 'text/plain', 'X-TiviBro-Format': 'm3u8' }; for (var hk in ALLOW) h415[hk] = ALLOW[hk];
        res.writeHead(415, h415); return res.end('hls');
      }
      sendOn(res, ALLOW, port, to);
    });
    return;
  }
  if (route === '/stalker/xc/player_api.php') {
    // A whole list can take minutes (issue #118): older Node closes a quiet connection after 2.
    if (req.socket && req.socket.setTimeout) req.socket.setTimeout(31 * 60000);
    return xc(L2, u.query, res, ALLOW, log);
  }
  var vm = /^\/stalker\/vod\/([A-Za-z0-9_-]{1,1200})\.[a-z0-9]{2,5}$/.exec(route);
  if (vm) return vodPlay(L2, vm[1], res, ALLOW, log, port, (/\.([a-z0-9]{2,5})$/.exec(route) || [])[1]);
  var am = /^\/stalker\/archive\/([A-Za-z0-9_-]{1,40})\.[a-z0-9]{2,5}$/.exec(route);
  if (am) { var st = +u.query.start || 0; if (!st) return send(res, ALLOW, 400, { error: 'no start time' }); return archive(L2, am[1], st, res, ALLOW, log, port); }
  if (route === '/stalker/progress') {
    var pv = function (t) { var x = progOf(L2, t); return x ? { got: x.got, total: x.total, all: x.all || 0, cat: x.cat || '', done: !!x.done, failed: !!x.failed, secs: Math.round((Date.now() - x.at) / 1000) } : null; };
    return send(res, ALLOW, 200, { movie: pv('vod'), series: pv('series') });
  }
  if (route === '/stalker/epg') {
    var limit = Math.max(1, Math.min(48, +u.query.limit || 10));
    act(L2, { type: 'itv', action: 'get_short_epg', ch_id: String(u.query.ch || ''), size: limit }, function (e, js) {
      if (e) return send(res, ALLOW, e.auth ? 401 : 502, { error: e.message });
      var list = Array.isArray(js) ? js : js && Array.isArray(js.data) ? js.data : [];
      send(res, ALLOW, 200, { epg_listings: list.slice(0, limit).map(function (p) {
        var s = +p.start_timestamp || Math.floor(Date.parse(p.time) / 1000) || 0, en = +p.stop_timestamp || Math.floor(Date.parse(p.time_to) / 1000) || 0;
        return { start_timestamp: String(s), stop_timestamp: String(en), title: b64(p.name || p.title || ''), description: b64(p.descr || p.description || '') };
      }).filter(function (p) { return +p.start_timestamp > 0 && +p.stop_timestamp > +p.start_timestamp; }) });
    });
    return;
  }
  send(res, ALLOW, 404, { error: 'unknown stalker route' });
}

module.exports = { login: login, channels: channels, expiry: expiry, MODELS: MODELS, _dateOf: dateOf, _findDate: findDate, _wait: function (ms) { return ms; }, handle: handle, _login: login, _apis: apis, _linkOf: linkOf, _fillStream: fillStream, _archDays: archDays, _isHlsLink: isHlsLink, _wholeLinks: wholeLinks, _liveLinks: function () { return liveLinks; }, _vodLinkOf: vodLinkOf, _shapeOf: shapeOf, _logoOf: logoOf, _onlyShows: onlyShows, _reset: function () { showsNoted = {}; vodMem = {}; progress = {}; } };
