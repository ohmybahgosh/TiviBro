/* A small stand-in for a Jellyfin server, for tests: sign-in by password and Quick Connect, two users, a movie
   library and a show library with invented titles, Continue watching, Next up, watched marks and progress, and
   pictures.  Its answers have Jellyfin 10.10 / 12's shape (checked against a real 12.4 server).  Everything on
   127.0.0.1.  start(cb) -> { port, close, state }: state.approved = true approves the Quick Connect code; state.played
   and state.pos hold what TiviBro told it. */
'use strict';
var http = require('http');

var TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90', KID_TOKEN = 'f0e1d2c3b4a5968778695a4b3c2d1e0f', SERVER_ID = '9f8e7d6c5b4a39281706f5e4d3c2b1a0';
var USERS = [{ Id: 'u0000000000000000000000000000001', Name: 'Sam', HasPassword: true, pw: 'secret1' }, { Id: 'u0000000000000000000000000000002', Name: 'Kids', HasPassword: false, pw: '' }];
var MOVIES = ['Northbound', 'Paper Kingdoms', 'The Quiet Orchard', 'Saltwater Days', 'Glass Harbor'];
var LIB_M = 'lib00000000000000000000000000mov', LIB_S = 'lib00000000000000000000000000tvs';
function id(kind, n) { var s = kind + String(n); while (s.length < 32) s = '0' + s; return s; }
// The library, made once: five movies, one show with a season of three episodes.
function catalogue() {
  var items = [];
  MOVIES.forEach(function (t, n) {
    items.push({ Id: id('m', n), Name: t, SortName: t.toLowerCase(), Type: 'Movie', ProductionYear: 2010 + n, Overview: 'An invented film for tests.', RunTimeTicks: 6e10 + n * 1e9,
      CommunityRating: 6 + n / 2, OfficialRating: 'PG', Genres: n % 2 ? ['Drama'] : ['Comedy', 'Drama'], ProviderIds: { Tmdb: String(1000 + n) }, ImageTags: { Primary: 'p', Logo: n === 0 ? 'l' : undefined },
      BackdropImageTags: ['b'], DateCreated: new Date(Date.UTC(2026, 0, 1 + n)).toISOString(), PremiereDate: (2010 + n) + '-05-01T00:00:00.0000000Z', _lib: LIB_M,
      People: [{ Name: 'Ann Director', Type: 'Director', Id: 'p1' }, { Name: 'Bo Actor', Type: 'Actor', Role: 'Lead', Id: 'p2' }] });
  });
  items.push({ Id: id('s', 1), Name: 'Lighthouse Keepers', SortName: 'lighthouse keepers', Type: 'Series', ProductionYear: 2024, Overview: 'An invented show.', ImageTags: { Primary: 'p' }, BackdropImageTags: ['b'],
    Genres: ['Drama'], RecursiveItemCount: 3, ChildCount: 1, DateCreated: '2026-02-01T00:00:00.0000000Z', _lib: LIB_S });
  items.push({ Id: id('season', 1), Name: 'Season 1', Type: 'Season', IndexNumber: 1, SeriesId: id('s', 1), SeriesName: 'Lighthouse Keepers', ParentId: id('s', 1), RecursiveItemCount: 3, ChildCount: 3, ImageTags: { Primary: 'p' }, _lib: LIB_S });
  [1, 2, 3].forEach(function (e) {
    items.push({ Id: id('e', e), Name: 'Chapter ' + e, Type: 'Episode', IndexNumber: e, ParentIndexNumber: 1, SeriesId: id('s', 1), SeriesName: 'Lighthouse Keepers', SeasonId: id('season', 1), SeasonName: 'Season 1',
      ParentId: id('season', 1), RunTimeTicks: 2.4e10, ImageTags: { Primary: 'p' }, ParentBackdropItemId: id('s', 1), DateCreated: '2026-02-0' + (1 + e) + 'T00:00:00.0000000Z', _lib: LIB_S });
  });
  items.forEach(function (i) {
    if (i.Type === 'Movie' || i.Type === 'Episode') i.MediaSources = [{ Id: i.Id, Container: 'mkv', Path: '/media/' + i.Name + '.mkv', Size: 1e9, RunTimeTicks: i.RunTimeTicks, Bitrate: 8e6, DefaultAudioStreamIndex: 1,
      MediaStreams: [{ Index: 0, Type: 'Video', Codec: 'h264', Width: 1920, Height: 1080 }, { Index: 1, Type: 'Audio', Codec: 'eac3', Channels: 6, Language: 'eng', DisplayTitle: 'English - Dolby Digital+ - 5.1' },
        { Index: 2, Type: 'Subtitle', Codec: 'subrip', Language: 'eng', DisplayTitle: 'English', IsExternal: true, IsTextSubtitleStream: true }] }];
  });
  return items;
}

function json(res, code, o) { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(o == null ? '' : JSON.stringify(o)); }
function tokenOf(req) { var m = /Token="([^"]+)"/.exec(req.headers.authorization || ''); return m ? m[1] : ''; }
// A user's view of an item: their watched mark and where they stopped.
function withUser(state, uid, i) {
  var o = {}; Object.keys(i).forEach(function (k) { if (k !== '_lib') o[k] = i[k]; });
  var played = !!state.played[uid + i.Id], pos = state.pos[uid + i.Id] || 0;
  if (i.Type === 'Series' || i.Type === 'Season') { var eps = state.items.filter(function (e) { return e.Type === 'Episode' && (e.SeriesId === i.Id || e.SeasonId === i.Id); }); o.UserData = { UnplayedItemCount: eps.filter(function (e) { return !state.played[uid + e.Id]; }).length, Played: false }; }
  else o.UserData = { Played: played, PlayCount: played ? 1 : 0, PlaybackPositionTicks: pos, LastPlayedDate: state.when[uid + i.Id] || undefined };
  return o;
}
function route(state, req, res, body) {
  var u = require('url').parse(req.url, true), p = u.pathname, q = u.query, tok = tokenOf(req), m;
  if (p === '/System/Info/Public') return json(res, 200, { Id: SERVER_ID, ServerName: 'Test Jellyfin', Version: '12.4.0', LocalAddress: 'http://127.0.0.1:' + state.port, StartupWizardCompleted: true });
  if (p === '/Users/Public') return json(res, 200, USERS.map(function (x) { return { Id: x.Id, Name: x.Name, HasPassword: x.HasPassword }; }));
  if (p === '/Users/AuthenticateByName' && req.method === 'POST') {
    var who = USERS.filter(function (x) { return x.Name === body.Username && x.pw === (body.Pw || ''); })[0];
    return who ? json(res, 200, { AccessToken: who.Id === USERS[1].Id ? KID_TOKEN : TOKEN, User: { Id: who.Id, Name: who.Name } }) : json(res, 401, null);
  }
  if (p === '/QuickConnect/Initiate' && req.method === 'POST') return json(res, 200, { Code: '123456', Secret: 'qcsecret000000000000000000000001', Authenticated: false });
  if (p === '/QuickConnect/Connect') return json(res, 200, { Code: '123456', Secret: q.secret, Authenticated: !!state.approved });
  if (p === '/Users/AuthenticateWithQuickConnect' && req.method === 'POST') return state.approved ? json(res, 200, { AccessToken: TOKEN, User: { Id: USERS[0].Id, Name: USERS[0].Name } }) : json(res, 401, null);
  if (tok !== TOKEN && tok !== KID_TOKEN) return json(res, 401, null);
  var uid = tok === KID_TOKEN ? USERS[1].Id : USERS[0].Id;
  if (p === '/Users') return tok === TOKEN ? json(res, 200, USERS.map(function (x) { return { Id: x.Id, Name: x.Name, HasPassword: x.HasPassword, Policy: { IsDisabled: false } }; })) : json(res, 403, null);
  if ((m = /^\/Items\/([0-9a-z]+)\/Images\/(\w+)/.exec(p))) { state.pics.push(p + '?' + (u.search || '').slice(1)); res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="30"><rect width="20" height="30" fill="#36c"/></svg>'); }
  if ((m = /^\/Videos\/([0-9a-z]+)\/stream/.exec(p))) { state.streamed.push(m[1]); res.writeHead(200, { 'Content-Type': 'video/x-matroska', 'Content-Length': 4 }); return res.end('MKV!'); }
  if ((m = /^\/Videos\/([0-9a-z]+)\/master\.m3u8$/.exec(p))) { state.converted.push(u.search); res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' }); return res.end('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=4000000\nmain.m3u8?' + (u.search || '').slice(1) + '\n'); }
  var items = state.items.filter(function (i) { return !(uid === USERS[1].Id && i._lib === LIB_M && i.Name !== MOVIES[1]); });   // Kids sees one movie
  var mine = function (i) { return withUser(state, uid, i); };
  if ((m = /^\/Users\/(\w+)\/Views$/.exec(p))) return json(res, 200, { Items: [{ Id: LIB_M, Name: 'Movies', CollectionType: 'movies' }, { Id: LIB_S, Name: 'Shows', CollectionType: 'tvshows' }, { Id: 'lib0music', Name: 'Music', CollectionType: 'music' }] });
  if ((m = /^\/Users\/(\w+)\/Items\/Resume$/.exec(p))) return json(res, 200, { Items: items.filter(function (i) { return (!q.ParentId || i._lib === q.ParentId) && state.pos[uid + i.Id] > 0; }).map(mine) });
  if ((m = /^\/Users\/(\w+)\/Items\/Latest$/.exec(p))) return json(res, 200, items.filter(function (i) { return i._lib === q.ParentId && (i.Type === 'Movie' || i.Type === 'Series'); }).map(mine));
  if (p === '/Shows/NextUp') { var nx = items.filter(function (i) { return i.Type === 'Episode' && !state.played[uid + i.Id] && (!q.SeriesId || i.SeriesId === q.SeriesId) && (!q.ParentId || i._lib === q.ParentId); })[0]; return json(res, 200, { Items: nx && items.some(function (i) { return i.Type === 'Episode' && state.played[uid + i.Id]; }) ? [mine(nx)] : [] }); }
  if ((m = /^\/Items\/(\w+)\/Similar$/.exec(p))) return json(res, 200, { Items: items.filter(function (i) { return i.Type === 'Movie' && i.Id !== m[1]; }).slice(0, 2).map(mine) });
  if (p === '/Genres') return json(res, 200, { Items: [{ Name: 'Comedy' }, { Name: 'Drama' }] });
  if ((m = /^\/Users\/(\w+)\/Items\/(\w+)\/SpecialFeatures$/.exec(p))) return json(res, 200, []);
  if ((m = /^\/MediaSegments\/(\w+)$/.exec(p))) return json(res, 200, { Items: m[1] === id('e', 1) ? [{ Type: 'Intro', StartTicks: 3e8, EndTicks: 9e8 }] : [] });
  if ((m = /^\/Users\/(\w+)\/Items\/(\w+)\/UserData$/.exec(p)) && req.method === 'POST') { state.pos[uid + m[2]] = body.PlaybackPositionTicks || 0; return json(res, 200, {}); }
  if ((m = /^\/Users\/(\w+)\/Items\/(\w+)$/.exec(p))) { var one = items.filter(function (i) { return i.Id === m[2]; })[0]; return one ? json(res, 200, mine(one)) : json(res, 404, null); }
  if ((m = /^\/Users\/(\w+)\/PlayedItems\/(\w+)$/.exec(p))) { state.played[uid + m[2]] = req.method === 'POST'; if (req.method === 'POST') state.when[uid + m[2]] = new Date().toISOString(); return json(res, 200, {}); }
  // A conversion ended (DELETE /Videos/ActiveEncodings): which session, for the tests.
  if (p === '/Videos/ActiveEncodings' && req.method === 'DELETE') { state.ended.push(q.DeviceId + ':' + q.PlaySessionId); return json(res, 204, null); }
  if (p === '/Sessions/Playing/Progress' || p === '/Sessions/Playing/Stopped') { state.pos[uid + body.ItemId] = body.PositionTicks; state.when[uid + body.ItemId] = new Date().toISOString(); state.reports.push(p.split('/').pop() + ':' + body.PositionTicks); return json(res, 204, null); }
  if ((m = /^\/Users\/(\w+)\/Items$/.exec(p))) {
    var types = String(q.IncludeItemTypes || '').split(',').filter(Boolean);
    var list = items.filter(function (i) {
      if (types.length && types.indexOf(i.Type) < 0) return false;
      if (q.ParentId) { var inLib = i._lib === q.ParentId, child = i.ParentId === q.ParentId, under = child || i.SeriesId === q.ParentId; if (q.Recursive === 'true' ? !(inLib || under) : !child && !(inLib && (i.Type === 'Movie' || i.Type === 'Series'))) return false; }
      if (q.SearchTerm && i.Name.toLowerCase().indexOf(String(q.SearchTerm).toLowerCase()) < 0) return false;
      if (q.Genres && (i.Genres || []).indexOf(q.Genres) < 0) return false;
      if (q.PersonIds && !(i.People || []).some(function (p) { return p.Id === q.PersonIds; })) return false;
      if (q.Filters === 'IsUnplayed' && state.played[uid + i.Id]) return false;
      if (q.Filters === 'IsPlayed' && !state.played[uid + i.Id]) return false;
      if (q.AnyProviderIdEquals) { var pv = String(q.AnyProviderIdEquals).split('.'); if (!i.ProviderIds || i.ProviderIds[pv[0]] !== pv[1]) return false; }
      return true;
    });
    if (/^SortName/.test(q.SortBy || '')) list.sort(function (a, b) { return (a.SortName || a.Name).localeCompare(b.SortName || b.Name); });
    if (/^DateCreated/.test(q.SortBy || '')) list.sort(function (a, b) { return a.DateCreated < b.DateCreated ? -1 : 1; });
    if (q.SortOrder === 'Descending') list.reverse();
    var start = +q.StartIndex || 0, lim = +q.Limit || list.length;
    return json(res, 200, { Items: list.slice(start, start + lim).map(mine), TotalRecordCount: list.length });
  }
  json(res, 404, null);
}
function start(cb) {
  var state = { items: catalogue(), played: {}, pos: {}, when: {}, pics: [], streamed: [], converted: [], reports: [], ended: [], approved: false };
  var srv = http.createServer(function (req, res) {
    var b = ''; req.on('data', function (c) { b += c; });
    req.on('end', function () { var j = {}; try { j = b ? JSON.parse(b) : {}; } catch (e) {} route(state, req, res, j); });
  });
  srv.listen(0, '127.0.0.1', function () { state.port = srv.address().port; cb({ port: state.port, state: state, close: function () { srv.close(); } }); });
}
module.exports = { start: start, TOKEN: TOKEN, KID_TOKEN: KID_TOKEN, USERS: USERS, SERVER_ID: SERVER_ID, LIB_M: LIB_M, LIB_S: LIB_S, id: id };
if (require.main === module) start(function (s) { console.log('mock Jellyfin on http://127.0.0.1:' + s.port + '  (Sam / secret1, Kids / no password; Quick Connect code 123456, approve with POST /approve not needed: set state.approved)'); });
