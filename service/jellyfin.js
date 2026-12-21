/* Jellyfin through the helper, answered in Plex's shape.  The Plex tab's screens (plexview.js, plexpage.js and the
   rest) are drawn once more for Jellyfin, so the Jellyfin tab looks and works like the Plex one: they make the same
   calls (/hubs, /library/sections/<id>/all, /library/metadata/<id>, /:/scrobble ...) and this file asks the Jellyfin
   server the matching questions and answers with a MediaContainer of Metadata and Hubs, as a Plex server would.
     POST /media/jellyfin { op: 'find' }                                   -> { servers }  Jellyfin servers on the network (UDP 7359)
     POST /media/jellyfin { op: 'info', base }                             -> { id, name, version }  a server's public details
     POST /media/jellyfin { op: 'qc', cid, base }                          -> { code, secret }  Quick Connect: the code to approve
     POST /media/jellyfin { op: 'qcpoll', cid, base, secret }              -> { token, user } once approved, { pending: true } until then
     POST /media/jellyfin { op: 'login', cid, base, user, pw }             -> { token, user }  user name and password
     POST /media/jellyfin { op: 'users', cid, base }                       -> { users }  the server's users (Who's watching)
     POST /media/jellyfin { op: 'get'|'put'|'post'|'delete', cid, base, token, uid, path } -> { status, data }  a Plex call
     POST /media/jellyfin { op: 'door', cid, base, token }                 -> { key }  a door for pictures and video
     GET  /jf/<key>/<path>                                                 pictures and video from that server, the
                                                                          token kept here (as /plex/<key>/ for Plex)
   user is { id, name }.  cid is the TV's own device id (made once by the app).  Tokens and passwords pass through and
   are never logged.  ES5 / Node 0.12. */
'use strict';
require('./compat');
var http = require('http');
var https = require('https');
var URL = require('url');
var crypto = require('crypto');
var CA = require('./media-ca');

var VERSION = '0.6.0';
try { VERSION = require('../package.json').version; } catch (e) {}
var LOOPBACK = false;    // tests only: the cloud's own Jellyfin server on 127.0.0.1
var TICK = 10000;        // Jellyfin counts time in ticks of 100 ns: ms = ticks / 10000

/* ---------- Talking to a server ---------- */
function cleanName(v) { return v == null ? '' : String(v).replace(/[^\w .'()-]/g, '').slice(0, 64); }
function validCid(v) { return typeof v === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(v); }
function validToken(v) { return typeof v === 'string' && /^[A-Za-z0-9]{16,128}$/.test(v); }
function validId(v) { return typeof v === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(v); }
/* Jellyfin's sign-in header (Jellyfin 10.8 to 12 take it; 12 refused the older X-Emby-Authorization at sign-in). */
function headers(q, token) {
  var a = 'MediaBrowser Client="TiviBro", Device="' + (cleanName(q.name) || 'LG TV') + '", DeviceId="' + (validCid(q.cid) ? q.cid : 'tivibro') + '", Version="' + VERSION + '"';
  if (token) a += ', Token="' + token + '"';
  return { Authorization: a, Accept: 'application/json' };
}
/* Any server the user names, by http or https, but never the TV itself (the helper and its secrets live there). */
function allowedBase(uri) {
  var u = URL.parse(String(uri || ''));
  if (!/^https?:$/.test(u.protocol || '') || !u.hostname || u.auth) return false;
  var h = u.hostname.toLowerCase();
  if (!LOOPBACK && (h === 'localhost' || /^127\./.test(h) || h === '::1' || h === '[::1]' || h === '0.0.0.0')) return false;
  return true;
}
function baseOf(q) { return String(q.base || '').replace(/\/+$/, ''); }
/* One call.  cb(err, { status, json }).  A certificate the TV's list can't check is tried once more against
   media-ca.js.  Answers over 16 MB are refused. */
function call(method, url, h, body, cb, tried) {
  var u = URL.parse(url), lib = u.protocol === 'http:' ? http : https, done = false, data = body != null ? JSON.stringify(body) : null;
  var opts = { hostname: u.hostname, port: u.port, path: u.path, method: method, headers: h };
  if (data) { h['Content-Type'] = 'application/json'; h['Content-Length'] = Buffer.byteLength(data); }
  else if (method === 'POST') h['Content-Length'] = 0;
  if (tried && lib === https) opts.ca = CA;
  function finish(e, r) { if (!done) { done = true; cb(e, r); } }
  var req = lib.request(opts, function (res) {
    var chunks = [], n = 0;
    res.on('data', function (b) { n += b.length; if (n > 16e6) { req.abort(); return finish(new Error('too much')); } chunks.push(b); });
    res.on('end', function () { var text = Buffer.concat(chunks).toString('utf8'), json = null; try { json = text ? JSON.parse(text) : null; } catch (e) {} finish(null, { status: res.statusCode, json: json }); });
    res.on('error', finish);
  });
  req.on('error', function (e) {
    var c = (e && e.code) || '';
    if (!tried && lib === https && /CERT|UNABLE_TO_GET_ISSUER|UNABLE_TO_VERIFY|SELF_SIGNED|DEPTH_ZERO/i.test(c)) { done = true; return call(method, url, h, body, cb, true); }
    finish(e);
  });
  req.setTimeout(20000, function () { req.abort(); finish(new Error('timeout')); });
  if (data) req.write(data);
  req.end();
}
function failure(kind, status) { return { error: kind, status: status || 0 }; }
// A call to the server as the signed-in user: cb(failure) or cb(null, json).
function api(q, method, path, body, cb) {
  call(method, baseOf(q) + path, headers(q, q.token), body, function (e, r) {
    if (e) return cb(failure('unreachable'));
    if (r.status === 401 || r.status === 403) return cb(failure('login', r.status));
    if (r.status >= 400) return cb(failure('jellyfin', r.status));
    cb(null, r.json);
  });
}
function qs(o) { var a = []; Object.keys(o).forEach(function (k) { if (o[k] != null && o[k] !== '') a.push(k + '=' + encodeURIComponent(o[k])); }); return a.join('&'); }

/* ---------- Finding servers and signing in ---------- */
/* Servers on the network: Jellyfin answers "who is JellyfinServer?" sent to UDP 7359 (its own discovery).  Two
   seconds of answers. */
function find(q, cb) {
  var dgram; try { dgram = require('dgram'); } catch (e) { return cb({ servers: [] }); }
  var sock, out = {}, done = false;
  function end() { if (done) return; done = true; try { sock.close(); } catch (e) {} cb({ servers: Object.keys(out).map(function (k) { return out[k]; }) }); }
  try { sock = dgram.createSocket('udp4'); } catch (e) { return cb({ servers: [] }); }
  sock.on('error', end);
  sock.on('message', function (m) {
    var j = null; try { j = JSON.parse(m.toString('utf8')); } catch (e) {}
    if (j && j.Id && j.Address && allowedBase(j.Address)) out[j.Id] = { id: String(j.Id), name: String(j.Name || 'Jellyfin'), base: String(j.Address).replace(/\/+$/, '') };
  });
  sock.bind(function () {
    try { sock.setBroadcast(true); var b = Buffer.from('who is JellyfinServer?'); sock.send(b, 0, b.length, 7359, '255.255.255.255'); } catch (e) {}
    setTimeout(end, 2000);
  });
}
function info(q, cb) {
  call('GET', baseOf(q) + '/System/Info/Public', headers(q), null, function (e, r) {
    if (e || !r.json || !r.json.Id) return cb(failure('unreachable'));
    cb({ id: String(r.json.Id), name: String(r.json.ServerName || 'Jellyfin'), version: String(r.json.Version || '') });
  });
}
function signedIn(j) { return j && j.AccessToken && j.User ? { token: j.AccessToken, user: { id: j.User.Id, name: j.User.Name } } : failure('login'); }
/* Quick Connect: a code the user approves in a Jellyfin app where they're signed in (Settings > Quick Connect). */
function qc(q, cb) {
  call('POST', baseOf(q) + '/QuickConnect/Initiate', headers(q), null, function (e, r) {
    if (e) return cb(failure('unreachable'));
    if (r.status === 401 || r.status === 403 || !r.json || !r.json.Code) return cb(failure('noquick', r.status));
    cb({ code: String(r.json.Code), secret: String(r.json.Secret) });
  });
}
function qcpoll(q, cb) {
  var secret = String(q.secret || '');
  if (!/^[A-Za-z0-9]{8,128}$/.test(secret)) return cb(failure('bad'));
  call('GET', baseOf(q) + '/QuickConnect/Connect?' + qs({ secret: secret }), headers(q), null, function (e, r) {
    if (e) return cb(failure('unreachable'));
    if (!r.json || !r.json.Authenticated) return cb(r.status >= 400 ? failure('expired', r.status) : { pending: true });
    call('POST', baseOf(q) + '/Users/AuthenticateWithQuickConnect', headers(q), { Secret: secret }, function (e2, r2) { cb(e2 ? failure('unreachable') : signedIn(r2.json)); });
  });
}
function login(q, cb) {
  call('POST', baseOf(q) + '/Users/AuthenticateByName', headers(q), { Username: String(q.user || '').slice(0, 128), Pw: String(q.pw || '').slice(0, 256) }, function (e, r) {
    if (e) return cb(failure('unreachable'));
    if (r.status === 401 || r.status === 403) return cb(failure('password', r.status));
    cb(signedIn(r.json));
  });
}
// The users a server shows at sign-in (hidden ones aren't listed), as Plex Home people.
// Signed in as the server's administrator (token): every user, the hidden ones too.
function users(q, cb) {
  var who = function (list) { return { users: (list || []).filter(function (u) { return !(u.Policy && u.Policy.IsDisabled); }).map(function (u) { return { uuid: u.Id, name: u.Name || '', thumb: u.PrimaryImageTag ? '/Users/' + u.Id + '/Images/Primary' : '', pin: !!u.HasPassword }; }) }; };
  var pub = function () { call('GET', baseOf(q) + '/Users/Public', headers(q), null, function (e, r) { cb(e ? failure('unreachable') : who(r.json)); }); };
  if (!validToken(q.token)) return pub();
  call('GET', baseOf(q) + '/Users', headers(q, q.token), null, function (e, r) { if (e || r.status >= 400 || !Array.isArray(r.json)) return pub(); cb(who(r.json)); });
}

/* ---------- Jellyfin items in Plex's shape ---------- */
var FIELDS = 'Overview,Genres,People,Studios,Taglines,ProviderIds,MediaSources,MediaStreams,Chapters,DateCreated,PremiereDate,RecursiveItemCount,ChildCount,OfficialRating,CommunityRating,CriticRating,ParentId,Path,DateLastMediaAdded';
var TYPES = { Movie: 'movie', Series: 'show', Season: 'season', Episode: 'episode', BoxSet: 'collection', Video: 'clip', Trailer: 'clip' };
// A date as Plex's seconds; Jellyfin's "no date" (year 1) is none.
function sec(d) { var t = d ? Date.parse(d) : NaN; return isNaN(t) || t < 0 ? undefined : Math.round(t / 1000); }
function img(id, type) { return '/Items/' + id + '/Images/' + type; }
// Plex's names for a picture's size: "4k", "1080", "720", "sd".
function resolution(w, h) { return w >= 3200 || h >= 2000 ? '4k' : w >= 1800 || h >= 1000 ? '1080' : w >= 1200 || h >= 700 ? '720' : 'sd'; }
/* An item's streams as Plex's Stream list: 1 video, 2 sound, 3 subtitles; id is Jellyfin's stream index plus one
   (Plex's screens take id 0 for subtitles off, and an outside subtitle file is Jellyfin's index 0), index is its own. */
function streams(i, ms) {
  return (ms.MediaStreams || []).map(function (s) {
    var t = s.Type === 'Video' ? 1 : s.Type === 'Audio' ? 2 : s.Type === 'Subtitle' ? 3 : 0;
    if (!t) return null;
    var o = { id: s.Index + 1, streamType: t, index: s.Index, codec: String(s.Codec || '').toLowerCase(), displayTitle: s.DisplayTitle || '', extendedDisplayTitle: s.DisplayTitle || '', language: s.Language || '', languageCode: s.Language || '', title: s.Title || '' };
    if (t === 1) { o.width = s.Width; o.height = s.Height; o.bitrate = s.BitRate ? Math.round(s.BitRate / 1000) : undefined; if (s.VideoRangeType && /DOVI/i.test(s.VideoRangeType)) o.DOVIPresent = true; }
    if (t === 2) { o.channels = s.Channels; o.audioChannelLayout = s.ChannelLayout || ''; o.selected = s.Index === ms.DefaultAudioStreamIndex; }
    if (t === 3) {
      o.forced = !!s.IsForced; o.hearingImpaired = !!s.IsHearingImpaired; o.selected = s.Index === ms.DefaultSubtitleStreamIndex;
      if (s.IsExternal || s.IsTextSubtitleStream) o.key = '/Videos/' + i.Id + '/' + ms.Id + '/Subtitles/' + s.Index + '/0/Stream.srt';
    }
    return o;
  }).filter(Boolean);
}
// A playable item's files as Plex's Media and Part: a Part's key is where its file is read (the door adds the token).
function media(i) {
  return (i.MediaSources || []).map(function (ms) {
    var v = (ms.MediaStreams || []).filter(function (s) { return s.Type === 'Video'; })[0] || {}, a = (ms.MediaStreams || []).filter(function (s) { return s.Type === 'Audio'; })[0] || {};
    var ext = String(ms.Container || 'mkv').split(',')[0];
    return { id: ms.Id, duration: ms.RunTimeTicks ? Math.round(ms.RunTimeTicks / TICK) : undefined, bitrate: ms.Bitrate ? Math.round(ms.Bitrate / 1000) : undefined, width: v.Width, height: v.Height,
      videoResolution: v.Width ? resolution(v.Width, v.Height) : undefined, container: ext, videoCodec: String(v.Codec || '').toLowerCase(), audioCodec: String(a.Codec || '').toLowerCase(), audioChannels: a.Channels,
      Part: [{ id: ms.Id, key: '/Videos/' + i.Id + '/stream.' + ext + '?' + qs({ static: 'true', mediaSourceId: ms.Id }), file: ms.Path || '', size: ms.Size, container: ext, duration: ms.RunTimeTicks ? Math.round(ms.RunTimeTicks / TICK) : undefined, Stream: streams(i, ms) }] };
  });
}
/* One Jellyfin item as a Plex Metadata.  lib: the library it was read from (Plex's librarySectionID), when known. */
function plexItem(i, lib) {
  var t = TYPES[i.Type] || 'clip', u = i.UserData || {}, tags = i.ImageTags || {}, m = {
    ratingKey: i.Id, key: '/library/metadata/' + i.Id + (t === 'show' || t === 'season' || t === 'collection' ? '/children' : ''), type: t, title: i.Name || '', titleSort: i.SortName,
    summary: i.Overview || '', year: i.ProductionYear, tagline: (i.Taglines || [])[0], studio: ((i.Studios || [])[0] || {}).Name, contentRating: i.OfficialRating,
    audienceRating: i.CommunityRating, rating: i.CriticRating != null ? i.CriticRating / 10 : undefined, duration: i.RunTimeTicks ? Math.round(i.RunTimeTicks / TICK) : undefined,
    viewOffset: u.PlaybackPositionTicks ? Math.round(u.PlaybackPositionTicks / TICK) : undefined, viewCount: u.Played ? Math.max(1, u.PlayCount || 0) : 0, lastViewedAt: sec(u.LastPlayedDate),
    addedAt: sec(i.DateCreated), updatedAt: sec(i.DateLastMediaAdded || i.DateCreated), originallyAvailableAt: i.PremiereDate ? String(i.PremiereDate).slice(0, 10) : undefined,
    thumb: tags.Primary ? img(i.Id, 'Primary') : t === 'episode' && i.SeriesId ? img(i.SeriesId, 'Primary') : undefined,
    art: (i.BackdropImageTags || []).length ? img(i.Id, 'Backdrop') : i.ParentBackdropItemId ? img(i.ParentBackdropItemId, 'Backdrop') : undefined,
    Genre: (i.Genres || []).map(function (g) { return { tag: g }; }),
    Director: (i.People || []).filter(function (p) { return p.Type === 'Director'; }).map(function (p) { return { tag: p.Name, id: p.Id, thumb: p.PrimaryImageTag ? img(p.Id, 'Primary') : '' }; }),
    Writer: (i.People || []).filter(function (p) { return p.Type === 'Writer'; }).map(function (p) { return { tag: p.Name }; }),
    Role: (i.People || []).filter(function (p) { return p.Type === 'Actor' || p.Type === 'GuestStar'; }).slice(0, 30).map(function (p) { return { tag: p.Name, id: p.Id, role: p.Role || '', thumb: p.PrimaryImageTag ? img(p.Id, 'Primary') : '' }; }),
    Guid: Object.keys(i.ProviderIds || {}).map(function (k) { return { id: k.toLowerCase() + '://' + i.ProviderIds[k] }; })
  };
  if (tags.Logo) m.Image = [{ type: 'clearLogo', url: img(i.Id, 'Logo') }];
  if (lib) { m.librarySectionID = lib.id; m.librarySectionTitle = lib.title; }
  if (t === 'episode' || t === 'season') {
    m.grandparentTitle = i.SeriesName; m.grandparentRatingKey = i.SeriesId; m.grandparentThumb = i.SeriesId ? img(i.SeriesId, 'Primary') : undefined;
    m.grandparentArt = i.SeriesId ? img(i.ParentBackdropItemId || i.SeriesId, 'Backdrop') : undefined;
    if (t === 'episode') { m.parentRatingKey = i.SeasonId || i.ParentId; m.parentTitle = i.SeasonName; m.parentIndex = i.ParentIndexNumber; m.index = i.IndexNumber; }
    else { m.parentRatingKey = i.SeriesId; m.parentTitle = i.SeriesName; m.index = i.IndexNumber; }
  }
  if (t === 'show' || t === 'season') {
    var all = i.RecursiveItemCount || 0, left = u.UnplayedItemCount != null ? u.UnplayedItemCount : all;
    m.leafCount = all; m.viewedLeafCount = Math.max(0, all - left); m.childCount = i.ChildCount;
  }
  if (t === 'collection') { m.childCount = i.ChildCount; m.subtype = 'movie'; }
  if (i.MediaSources) m.Media = media(i);
  if (i.Chapters && i.Chapters.length) m.Chapter = i.Chapters.map(function (c, n) { var s = Math.round(c.StartPositionTicks / TICK), nx = i.Chapters[n + 1]; return { tag: c.Name || '', startTimeOffset: s, endTimeOffset: nx ? Math.round(nx.StartPositionTicks / TICK) : m.duration }; });
  return m;
}
function container(items, extra) { var o = { size: items.length, Metadata: items }; for (var k in extra || {}) o[k] = extra[k]; return { MediaContainer: o }; }
function hub(id, title, items, type) { return { hubIdentifier: id, title: title, type: type || ((items[0] || {}).type) || 'mixed', size: items.length, Metadata: items }; }

/* ---------- The libraries (Plex's sections): the user's views that hold movies or shows ---------- */
var viewsMemo = {};
function views(q, cb) {
  var k = baseOf(q) + '|' + q.uid + '|' + q.token, v = viewsMemo[k];
  if (v && Date.now() - v.at < 60000) return cb(null, v.list);
  api(q, 'GET', '/Users/' + q.uid + '/Views', null, function (f, j) {
    if (f) return cb(f);
    var list = ((j && j.Items) || []).filter(function (x) { return x.CollectionType === 'movies' || x.CollectionType === 'tvshows'; })
      .map(function (x) { return { id: x.Id, title: x.Name, type: x.CollectionType === 'tvshows' ? 'show' : 'movie', updatedAt: sec(x.DateLastMediaAdded || x.DateCreated) }; });
    viewsMemo[k] = { at: Date.now(), list: list };
    cb(null, list);
  });
}
function libOf(list, id) { return list.filter(function (l) { return l.id === id; })[0] || null; }
// Items of the user: /Users/<uid>/Items with the fields every screen needs.
function items(q, o, lib, cb) {
  o.Fields = FIELDS; o.EnableImageTypes = 'Primary,Backdrop,Logo,Thumb';
  api(q, 'GET', '/Users/' + q.uid + '/Items?' + qs(o), null, function (f, j) {
    if (f) return cb(f);
    cb(null, ((j && j.Items) || []).map(function (i) { return plexItem(i, lib); }), (j && j.TotalRecordCount) || 0);
  });
}
// Every library's answer to one question, put together (Continue watching, Next up, Search), each item knowing its library.
function perLib(q, ask, cb) {
  views(q, function (f, list) {
    if (f) return cb(f);
    var left = list.length, out = [];
    if (!left) return cb(null, []);
    list.forEach(function (l) { ask(l, function (f2, got) { if (!f2) out = out.concat(got || []); if (--left === 0) cb(null, out); }); });
  });
}
// Plex's sort names ("addedAt:desc") as Jellyfin's SortBy and SortOrder.
var SORTS = { addedAt: 'DateCreated', titleSort: 'SortName', title: 'SortName', originallyAvailableAt: 'PremiereDate', rating: 'CriticRating', audienceRating: 'CommunityRating', lastViewedAt: 'DatePlayed', viewCount: 'PlayCount', duration: 'Runtime', random: 'Random', year: 'ProductionYear' };
function sortOf(s) { var p = String(s || 'titleSort').split(':'); return { SortBy: (SORTS[p[0]] || 'SortName') + ',SortName', SortOrder: p[1] === 'desc' ? 'Descending' : 'Ascending' }; }

/* ---------- Plex's calls, answered ---------- */
function parse(path) { var u = URL.parse(String(path || ''), true); return { p: u.pathname || '', q: u.query || {} }; }
function nOf(v, d) { var n = parseInt(v, 10); return isNaN(n) ? d : n; }
/* GET calls.  cb(failure) or cb(null, Plex json). */
function get(q, path, cb) {
  var x = parse(path), p = x.p, a = x.q, m;
  var count = nOf(a.count || a['X-Plex-Container-Size'], 20), start = nOf(a['X-Plex-Container-Start'], 0);
  if (p === '/identity') return info(q, function (r) { cb(r.error ? r : null, { MediaContainer: { machineIdentifier: r.id, version: r.version } }); });
  if (p === '/library/sections') return views(q, function (f, list) { cb(f, f ? null : { MediaContainer: { size: list.length, Directory: list.map(function (l) { return { key: l.id, title: l.title, type: l.type, updatedAt: l.updatedAt, contentChangedAt: l.updatedAt }; }) } }); });
  if ((m = /^\/library\/sections\/([A-Za-z0-9-]+)\/all$/.exec(p))) return views(q, function (f, list) {
    if (f) return cb(f);
    var lib = libOf(list, m[1]), o = sortOf(a.sort);
    o.ParentId = a.collection || m[1]; o.Recursive = 'true'; o.StartIndex = start; o.Limit = count;
    o.IncludeItemTypes = a.collection ? '' : a.type === '2' || (lib && lib.type === 'show' && a.type !== '1') ? 'Series' : 'Movie';
    if (a.unwatched === '1') o.Filters = 'IsUnplayed';
    if (a.genre) o.Genres = a.genre;
    // A person's titles (Cast and crew on a page): Plex's actor= or director= with the person's id.
    var who = String(a.actor || a.director || ''); if (who) { if (!validId(who)) return cb(failure('bad')); o.PersonIds = who; }
    if (a.guid) { var g = /^([a-z]+):\/\/(.+)$/.exec(a.guid); if (!g) return cb(null, container([])); o.AnyProviderIdEquals = g[1].charAt(0).toUpperCase() + g[1].slice(1) + '.' + g[2]; }
    items(q, o, lib, function (f2, list2, total) { cb(f2, f2 ? null : container(list2, { totalSize: total, offset: start, librarySectionID: m[1] })); });
  });
  if ((m = /^\/library\/sections\/([A-Za-z0-9-]+)\/genre$/.exec(p))) return api(q, 'GET', '/Genres?' + qs({ ParentId: m[1], UserId: q.uid, SortBy: 'SortName' }), null, function (f, j) {
    cb(f, f ? null : { MediaContainer: { Directory: ((j && j.Items) || []).map(function (g) { return { key: g.Name, title: g.Name }; }) } });
  });
  if ((m = /^\/library\/sections\/([A-Za-z0-9-]+)\/collections$/.exec(p))) return views(q, function (f, list) {
    if (f) return cb(f);
    items(q, { IncludeItemTypes: 'BoxSet', Recursive: 'true', SortBy: 'SortName', Limit: 100 }, libOf(list, m[1]), function (f2, l2) { cb(f2, f2 ? null : container(l2)); });
  });
  if ((m = /^\/library\/metadata\/([A-Za-z0-9-]+)$/.exec(p))) return one(q, m[1], a, cb);
  if ((m = /^\/library\/metadata\/([A-Za-z0-9-]+)\/children$/.exec(p))) return items(q, { ParentId: m[1], SortBy: 'ParentIndexNumber,IndexNumber,SortName' }, null, function (f, l) { cb(f, f ? null : container(l)); });
  if ((m = /^\/library\/metadata\/([A-Za-z0-9-]+)\/allLeaves$/.exec(p))) return items(q, { ParentId: m[1], Recursive: 'true', IncludeItemTypes: 'Episode', SortBy: 'ParentIndexNumber,IndexNumber' }, null, function (f, l) { cb(f, f ? null : container(l)); });
  if ((m = /^\/library\/metadata\/([A-Za-z0-9-]+)\/(similar|related)$/.exec(p))) return api(q, 'GET', '/Items/' + m[1] + '/Similar?' + qs({ UserId: q.uid, Limit: 20, Fields: FIELDS }), null, function (f, j) { cb(f, f ? null : container(((j && j.Items) || []).map(function (i) { return plexItem(i); }))); });
  if (p === '/hubs/continueWatching') return continueWatching(q, count, function (f, l) { cb(f, f ? null : { MediaContainer: { Hub: [hub('home.continue', 'Continue watching', l)] } }); });
  if (p === '/hubs') return homeHubs(q, count, cb);
  if ((m = /^\/hubs\/sections\/([A-Za-z0-9-]+)$/.exec(p))) return libHubs(q, m[1], count, cb);
  if (p === '/hubs/search') return search(q, String(a.query || ''), nOf(a.limit, 20), cb);
  if (p === '/status/sessions/history/all') return items(q, { Recursive: 'true', Filters: 'IsPlayed', SortBy: 'DatePlayed', SortOrder: 'Descending', Limit: 1, IncludeItemTypes: 'Movie,Episode' }, null, function (f, l) {
    cb(f, f ? null : container(l.map(function (i) { return { ratingKey: i.ratingKey, viewedAt: i.lastViewedAt }; })));
  });
  if (p === '/transcode/sessions') return cb(null, { MediaContainer: { size: 0 } });
  cb(failure('bad'));
}
// One title, with what its page shows: for a show, the episode to watch next (Plex's OnDeck); extras and similar.
function one(q, id, a, cb) {
  api(q, 'GET', '/Users/' + q.uid + '/Items/' + id + '?' + qs({ Fields: FIELDS }), null, function (f, i) {
    if (f || !i) return cb(f || failure('jellyfin'));
    var m = plexItem(i), jobs = [];
    if (a.includeOnDeck === '1' && m.type === 'show') jobs.push(function (done) {
      api(q, 'GET', '/Shows/NextUp?' + qs({ UserId: q.uid, SeriesId: id, Fields: FIELDS, Limit: 1 }), null, function (f2, j) { var n = ((j && j.Items) || [])[0]; if (n) m.OnDeck = { Metadata: [plexItem(n)] }; done(); });
    });
    if (a.includeExtras === '1') jobs.push(function (done) {
      api(q, 'GET', '/Users/' + q.uid + '/Items/' + id + '/SpecialFeatures', null, function (f2, j) {
        var l = (j || []).map(function (x) { var e = plexItem(x); e.extraType = /trailer/i.test(x.ExtraType || x.Type || '') ? 1 : 2; e.subtype = /trailer/i.test(x.ExtraType || '') ? 'trailer' : 'behindTheScenes'; return e; });
        if (l.length) m.Extras = { size: l.length, Metadata: l };
        done();
      });
    });
    if (a.includeRelated === '1') jobs.push(function (done) {
      api(q, 'GET', '/Items/' + id + '/Similar?' + qs({ UserId: q.uid, Limit: 20, Fields: FIELDS }), null, function (f2, j) { var l = ((j && j.Items) || []).map(function (x) { return plexItem(x); }); if (l.length) m.Related = { Hub: [hub('related.similar', 'More like this', l)] }; done(); });
    });
    if (a.includeMarkers === '1' && (m.type === 'episode' || m.type === 'movie')) jobs.push(function (done) {
      // Intros and credits (Jellyfin 10.10 and later: media segments); older servers have none, and that's fine.
      api(q, 'GET', '/MediaSegments/' + id, null, function (f2, j) {
        var l = ((j && j.Items) || []).filter(function (s) { return s.Type === 'Intro' || s.Type === 'Outro'; });
        if (l.length) m.Marker = l.map(function (s) { return { type: s.Type === 'Intro' ? 'intro' : 'credits', startTimeOffset: Math.round(s.StartTicks / TICK), endTimeOffset: Math.round(s.EndTicks / TICK) }; });
        done();
      });
    });
    var left = jobs.length;
    if (!left) return cb(null, container([m]));
    jobs.forEach(function (job) { job(function () { if (--left === 0) cb(null, container([m])); }); });
  });
}
/* Continue watching: what's part watched, then each show's next episode (Next up), newest first, each knowing its
   library (Plex keeps Continue watching to the libraries picked). */
function continueWatching(q, count, cb) {
  perLib(q, function (l, done) {
    var o = { ParentId: l.id, Limit: count, Fields: FIELDS, EnableImageTypes: 'Primary,Backdrop,Logo,Thumb', MediaTypes: 'Video' };
    api(q, 'GET', '/Users/' + q.uid + '/Items/Resume?' + qs(o), null, function (f, j) {
      var got = f ? [] : ((j && j.Items) || []).map(function (i) { return plexItem(i, l); });
      if (l.type !== 'show') return done(null, got);
      api(q, 'GET', '/Shows/NextUp?' + qs({ UserId: q.uid, ParentId: l.id, Limit: count, Fields: FIELDS, EnableResumable: 'false' }), null, function (f2, j2) {
        var have = {}; got.forEach(function (x) { have[x.grandparentRatingKey || x.ratingKey] = 1; });
        ((j2 && j2.Items) || []).forEach(function (i) { var x = plexItem(i, l); if (!have[x.grandparentRatingKey]) { x.lastViewedAt = x.lastViewedAt || sec(i.UserData && i.UserData.LastPlayedDate) || 0; got.push(x); } });
        done(null, got);
      });
    });
  }, function (f, l) { if (f) return cb(f); cb(null, l.sort(function (x, y) { return (y.lastViewedAt || 0) - (x.lastViewedAt || 0); }).slice(0, count)); });
}
// The newest titles of one library (Plex's "Recently added in ..."), as Jellyfin's home shows them.
function latest(q, l, count, cb) {
  api(q, 'GET', '/Users/' + q.uid + '/Items/Latest?' + qs({ ParentId: l.id, Limit: count, Fields: FIELDS, EnableImageTypes: 'Primary,Backdrop,Logo,Thumb', GroupItems: 'true' }), null, function (f, j) {
    cb(f, f ? [] : (j || []).map(function (i) { return plexItem(i, l); }));
  });
}
// Home: Continue watching (asked apart by plexview), then Recently added in each library, in the server's order.
function homeHubs(q, count, cb) {
  views(q, function (f, list) {
    if (f) return cb(f);
    var hubs = new Array(list.length), left = list.length;
    if (!left) return cb(null, { MediaContainer: { Hub: [] } });
    list.forEach(function (l, n) { latest(q, l, count, function (f2, got) { hubs[n] = hub('home.latest.' + l.id, 'Recently added in ' + l.title, got); if (--left === 0) cb(null, { MediaContainer: { Hub: hubs.filter(function (h) { return h.size; }) } }); }); });
  });
}
// A library's Recommended: Continue watching and Next up in it, Recently added, Top rated, Not watched yet.
function libHubs(q, id, count, cb) {
  views(q, function (f, list) {
    if (f) return cb(f);
    var l = libOf(list, id); if (!l) return cb(failure('jellyfin', 404));
    var kind = l.type === 'show' ? 'Series' : 'Movie', out = [], jobs = [
      function (done) { latest(q, l, count, function (f2, got) { out[0] = hub('library.recent', l.type === 'show' ? 'Recently added episodes' : 'Recently added', got); done(); }); },
      function (done) { items(q, { ParentId: id, Recursive: 'true', IncludeItemTypes: kind, SortBy: 'CommunityRating,SortName', SortOrder: 'Descending', Limit: count }, l, function (f2, got) { out[2] = hub('library.top', 'Top rated', got || []); done(); }); },
      function (done) { items(q, { ParentId: id, Recursive: 'true', IncludeItemTypes: kind, Filters: 'IsUnplayed', SortBy: 'Random', Limit: count }, l, function (f2, got) { out[3] = hub('library.unwatched', l.type === 'show' ? 'Shows to start' : 'Not watched yet', got || []); done(); }); }
    ];
    if (l.type === 'show') jobs.push(function (done) { api(q, 'GET', '/Shows/NextUp?' + qs({ UserId: q.uid, ParentId: id, Limit: count, Fields: FIELDS }), null, function (f2, j) { out[1] = hub('library.nextup', 'Next up', ((j && j.Items) || []).map(function (i) { return plexItem(i, l); })); done(); }); });
    var left = jobs.length;
    jobs.forEach(function (job) { job(function () { if (--left === 0) cb(null, { MediaContainer: { Hub: out.filter(function (h) { return h && h.size; }) } }); }); });
  });
}
// Search: a row each for movies, shows and episodes, as Plex's search hubs.
function search(q, text, limit, cb) {
  if (!text.trim()) return cb(null, { MediaContainer: { Hub: [] } });
  perLib(q, function (l, done) { items(q, { ParentId: l.id, Recursive: 'true', SearchTerm: text, IncludeItemTypes: 'Movie,Series,Episode', Limit: limit }, l, function (f, got) { done(null, f ? [] : got); }); }, function (f, all) {
    if (f) return cb(f);
    var by = { movie: [], show: [], episode: [] };
    all.forEach(function (m) { if (by[m.type]) by[m.type].push(m); });
    cb(null, { MediaContainer: { Hub: [hub('search.movie', 'Movies', by.movie, 'movie'), hub('search.show', 'Shows', by.show, 'show'), hub('search.episode', 'Episodes', by.episode, 'episode')].filter(function (h) { return h.size; }) } });
  });
}
/* Changes: watched, unwatched, where playback is, Continue watching cleared.  Stream picks (/library/parts) are the
   player's own here (it asks the converter for them), so the server is told nothing. */
function change(q, method, path, cb) {
  var x = parse(path), p = x.p, a = x.q, id;
  var ok = function (f) { cb(f, f ? null : {}); };
  if (p === '/:/scrobble' || p === '/:/unscrobble') { id = String(a.key || ''); if (!validId(id)) return cb(failure('bad')); return api(q, p === '/:/scrobble' ? 'POST' : 'DELETE', '/Users/' + q.uid + '/PlayedItems/' + id, null, ok); }
  if (p === '/:/timeline') {
    id = String(a.ratingKey || ''); if (!validId(id)) return cb(failure('bad'));
    var body = { ItemId: id, PositionTicks: Math.round(nOf(a.time, 0) * TICK), IsPaused: a.state === 'paused', PlaySessionId: a.session || undefined, CanSeek: true };
    return api(q, 'POST', a.state === 'stopped' ? '/Sessions/Playing/Stopped' : '/Sessions/Playing/Progress', body, ok);
  }
  if (p === '/actions/removeFromContinueWatching') {
    id = String(a.ratingKey || ''); if (!validId(id)) return cb(failure('bad'));
    return api(q, 'POST', '/Users/' + q.uid + '/Items/' + id + '/UserData', { PlaybackPositionTicks: 0 }, ok);
  }
  // The conversion of a title no longer watched (plexpage.js endConversion): ended, as the start named it.
  if (p === '/video/:/transcode/universal/stop') {
    var sess = String(a.session || ''); if (!/^[A-Za-z0-9-]{1,64}$/.test(sess)) return cb(failure('bad'));
    return api(q, 'DELETE', '/Videos/ActiveEncodings?' + qs({ DeviceId: 'tivibro', PlaySessionId: sess }), null, ok);
  }
  if (/^\/library\/parts\/[A-Za-z0-9-]+$/.test(p)) return cb(null, {});
  cb(failure('bad'));
}
function server(q, cb) {
  if (!allowedBase(q.base) || !validToken(q.token) || !validId(String(q.uid || ''))) return cb(failure('bad'));
  var path = String(q.path || '');
  if (/(^|\/)\.\.?(\/|$)|%2e|%2f/i.test(path.split('?')[0])) return cb(failure('bad'));
  var fin = function (f, data) { cb(f || { status: 200, data: data }); };
  // Plex marks and reports with GET (/:/scrobble, /:/timeline): those are changes, whatever the method.
  if (q.op === 'get' && !/^\/(:\/(scrobble|unscrobble|timeline)|actions\/|video\/:\/transcode\/universal\/stop)/.test(path)) return get(q, path, fin);
  change(q, String(q.op).toUpperCase(), path, fin);
}

/* ---------- Doors: pictures and video by a random key, the token kept here (as service/plex.js) ---------- */
var doors = {}, DOOR_TTL = 24 * 3600000, DOOR_MAX = 16;
function door(q, cb) {
  if (!allowedBase(q.base) || !validToken(q.token)) return cb(failure('bad'));
  var base = baseOf(q), now = Date.now(), have = null;
  Object.keys(doors).forEach(function (k) { if (doors[k].until < now) delete doors[k]; else if (doors[k].base === base && doors[k].token === q.token) have = k; });
  if (have) { doors[have].until = now + DOOR_TTL; return cb({ key: have }); }
  var keys = Object.keys(doors).sort(function (a, b) { return doors[a].until - doors[b].until; });
  while (keys.length >= DOOR_MAX) delete doors[keys.shift()];
  var key = crypto.randomBytes(24).toString('hex');
  doors[key] = { base: base, token: q.token, cid: q.cid, name: q.name, until: now + DOOR_TTL };
  cb({ key: key });
}
// What a door passes on: pictures, a file, the converter's playlists and pieces, subtitles.
var DOOR_PATHS = /^\/(Items\/[A-Za-z0-9-]+\/Images\/(Primary|Backdrop|Logo|Thumb)(\/[0-9]+)?|Users\/[A-Za-z0-9-]+\/Images\/Primary|Videos\/[A-Za-z0-9-]+\/(stream(\.[a-z0-9]+)?|master\.m3u8|main\.m3u8|hls1\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+|[A-Za-z0-9-]+\/Subtitles\/[0-9]+\/[0-9]+\/Stream\.(srt|vtt)))$/i;
/* Plex's paths the screens use, said in Jellyfin's words: a picture at a size (/photo/:/transcode?url=...), and the
   converter's start (/video/:/transcode/universal/start.m3u8?path=/library/metadata/<id>...), which is sent to
   Jellyfin's own HLS playlist (a redirect, so the playlist's own links come back through this door). */
function translate(rest, key) {
  var x = parse(rest), a = x.q;
  if (x.p === '/photo/:/transcode') {
    var u = parse(String(a.url || ''));
    if (!DOOR_PATHS.test(u.p)) return null;
    return { path: u.p + '?' + qs({ maxWidth: a.width, maxHeight: a.height, quality: 90 }) };
  }
  if (x.p === '/video/:/transcode/universal/start.m3u8') {
    var m = /^\/library\/metadata\/([A-Za-z0-9-]+)$/.exec(String(a.path || ''));
    if (!m) return null;
    var o = { MediaSourceId: a.mediaSourceId || m[1], VideoCodec: 'h264', AudioCodec: 'aac,ac3,eac3', TranscodingMaxAudioChannels: 6, SegmentContainer: 'ts', MinSegments: 1,
      PlaySessionId: a.session || crypto.randomBytes(8).toString('hex'), DeviceId: 'tivibro' };
    /* A quality cap: the picture really made smaller (Jellyfin copies an H.264 picture as it is unless told not to),
       at most that rate and size, with pieces cut where the playlist says (so a seek lands where it should).  No cap:
       the picture copied when it can, cut at its own keyframes. */
    var cap = nOf(a.maxVideoBitrate, 0), size = /^(\d+)x(\d+)$/.exec(String(a.videoResolution || ''));
    if (cap > 0) {
      o.MaxStreamingBitrate = cap * 1000; o.VideoBitrate = Math.max(300000, cap * 1000 - 192000); o.EnableAutoStreamCopy = 'false'; o.AllowVideoStreamCopy = 'false'; o.BreakOnNonKeyFrames = 'true';
      if (size) { o.MaxWidth = +size[1]; o.MaxHeight = +size[2]; }
    } else { o.MaxStreamingBitrate = 120000000; o.BreakOnNonKeyFrames = 'false'; }
    if (a.offset && +a.offset > 0) o.StartTimeTicks = Math.round(+a.offset * 1e7);
    // The screens' stream ids are Jellyfin's index plus one (streams()).
    if (+a.audioStreamID > 0) o.AudioStreamIndex = +a.audioStreamID - 1;
    if (+a.subtitleStreamID > 0) { o.SubtitleStreamIndex = +a.subtitleStreamID - 1; o.SubtitleMethod = 'Encode'; }
    return { redirect: '/jf/' + key + '/Videos/' + m[1] + '/master.m3u8?' + qs(o) };
  }
  return DOOR_PATHS.test(x.p) ? { path: rest } : null;
}
function isDoor(url) { return String(url || '').indexOf('/jf/') === 0; }
/* GET /jf/<key>/<path>: passed on to the server with the token in a header, the answer streamed back as it comes
   (Range for seeking). */
function doorGet(req, res, ALLOW) {
  var m = /^\/jf\/([a-f0-9]{48})(\/.*)$/.exec(req.url || ''), d = m && doors[m[1]], t = d && translate(m[2], m[1]);
  if (!d || d.until < Date.now() || !t) { res.writeHead(404, ALLOW); return res.end(); }
  if (t.redirect) { res.writeHead(302, Object.assign({ Location: t.redirect }, ALLOW)); return res.end(); }
  var u = URL.parse(d.base + t.path), lib = u.protocol === 'http:' ? http : https, h = headers({ cid: d.cid, name: d.name }, d.token);
  delete h.Accept;
  if (req.headers.range) h.Range = req.headers.range;
  // The system's certificates first, then TiviBro's own (media-ca: older webOS lacks newer roots), as call() does.
  var up = null, gone = false;
  function send(withCa) {
    up = lib.request({ hostname: u.hostname, port: u.port, path: u.path, method: req.method, headers: h, ca: withCa ? CA : undefined }, function (r) {
      var out = {}; ['content-type', 'content-length', 'content-range', 'accept-ranges', 'cache-control'].forEach(function (k) { if (r.headers[k]) out[k] = r.headers[k]; });
      res.writeHead(r.statusCode, Object.assign(out, ALLOW));
      r.pipe(res);
    });
    up.on('error', function () {
      if (!withCa && lib === https && !res.headersSent && !gone) return send(true);
      if (!res.headersSent) res.writeHead(502, ALLOW);
      res.end();
    });
    up.end();
  }
  req.on('close', function () { gone = true; if (up) up.abort(); });
  send(false);
}

/* The /media/jellyfin route. */
function handle(q, cb) {
  q = q || {};
  if (q.op === 'find') return find(q, cb);
  if (!allowedBase(q.base)) return cb(failure('bad'));
  switch (q.op) {
    case 'info': return info(q, cb);
    case 'qc': return qc(q, cb);
    case 'qcpoll': return qcpoll(q, cb);
    case 'login': return login(q, cb);
    case 'users': return users(q, cb);
    case 'door': return door(q, cb);
    case 'get': case 'put': case 'post': case 'delete': return server(q, cb);
  }
  cb(failure('bad'));
}

module.exports = { handle: handle, isDoor: isDoor, doorGet: doorGet, _test: { allowedBase: allowedBase, plexItem: plexItem, translate: translate, loopback: function (on) { LOOPBACK = !!on; } } };
