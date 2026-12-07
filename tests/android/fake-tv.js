/* A stand-in TV for the Android app's tests: the real phone app connection (service/companion.js) with
   pairing open, the real web editor running (port 18787), and a pretend TiviBro on top: it answers the
   helper's long poll like the TV app does, sends a channel list when asked, plays what a phone picks and
   says so, has a volume, keeps phones registered to turn it on over Bluetooth, and answers the phone's questions (guide, favorites, movies, typing, backups).  Prints "host:port:CODE:TVID" once
   ready, and keeps running.
     node tests/android/fake-tv.js > /tmp/fake-tv.txt & */
'use strict';
const os = require('os'), fs = require('fs'), path = require('path');
const Companion = require('../../service/companion.js');
const editor = require('../../service/editor.js').create(() => {});
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-fake-tv-'));
const vol = { level: 12, muted: false };
const look = { title: 'Appearance', trail: ['Appearance'], rows: [{ i: 0, kind: 'head', label: 'Look' }, { i: 1, kind: 'toggle', label: 'Show clock', sub: '', on: true }, { i: 2, kind: 'choice', label: 'Numbers', sub: 'Even width lines up channel numbers.', options: ['TV font', 'Even width', 'Fixed width, slashed zero'], cur: 0, value: 'TV font' }, { i: 3, kind: 'page', label: 'Manage groups', sub: '', value: '' }] };
const c = Companion.create({ dir, version: 'fake-tv', log: () => {}, launch: (p, cb) => { console.log('LAUNCHED ' + JSON.stringify(p)); cb(null); }, sysinfo: (cb) => cb({ model: 'FAKE', webos: '0', name: 'Living room TV', bt: 'a8:23:fe:6b:4d:2e', woble: true }), app: () => ({ open: true }), editor: () => editor,
  volume: (d, cb) => { if (d === 'up') vol.level++; else if (d === 'down') vol.level--; else vol.muted = !vol.muted; cb(null, Object.assign({}, vol)); },
  // Wake on BLE (service/blewake.js) over a pretend asc service that keeps the registered addresses.
  blewake: require('../../service/blewake.js').create({ log: () => {}, call: (uri, p, cb) => setImmediate(() => {
    const m = uri.split('/').pop();
    if (m === 'registerDevice') { if (!ble.includes(p.address)) ble.push(p.address); return cb({ returnValue: true }); }
    if (m === 'unRegisterDevice') { ble = ble.filter((a) => a !== p.address); return cb({ returnValue: true }); }
    if (m === 'readBleDevices') return cb({ returnValue: true, count: ble.length, devices: ble.map((a) => ({ address: a, name: 'ThinQ' })) });
    cb({ returnValue: true, settings: { bleAdvertisingOnOff: 'on' } });
  }) }).handle });
let ble = [];
function ctl(u, body) {
  return new Promise((resolve) => {
    const res = Object.assign(new (require('events'))(), { writeHead() {}, end(b) { resolve(JSON.parse(b)); } });
    const req = new (require('events'))(); req.method = body ? 'POST' : 'GET'; req.url = u;
    c.control(req, res, u.split('?')[0]);
    process.nextTick(() => { if (body) req.emit('data', Buffer.from(JSON.stringify(body))); req.emit('end'); });
  });
}
(async () => {
  await new Promise((r) => editor.start(18787, 'ABCD-EFGH', r));
  // The editor's channel list (what TiviBro sends it), so it opens on a real page and the phone keeps a copy
  // for editing backups without the TV (OfflineEditorScreen.kt).
  await new Promise((resolve) => {
    const res = Object.assign(new (require('events'))(), { setHeader() {}, writeHead() {}, end() { resolve(); } });
    const req = new (require('events'))(); req.method = 'POST'; req.url = '/editor/snapshot'; req.headers = {};
    editor.control(req, res, '/editor/snapshot');
    const groups = [{ id: 'news', name: 'News' }, { id: 'sports', name: 'Sports' }, { id: 'more', name: 'More' }];
    const channels = Array.from({ length: 40 }, (_, i) => ({ k: 'fake|' + (i + 1), n: ['Nova News 24', 'Metro Report', 'Global Desk', 'Capitol Wire', 'Gridiron 10', 'Gridiron 14', 'Arena Sports', 'Goal Line', 'Kitchen Live', 'Wild Planet'][i % 10], g: groups[i % 10 < 4 ? 0 : i % 10 < 8 ? 1 : 2].id, num: i + 1, logo: '', arch: 0, epg: '', has: false }));
    process.nextTick(() => { req.emit('data', Buffer.from(JSON.stringify({ groups, channels, setup: false, tz: '', playlist: { id: 'p1', name: 'Fake', type: 'xtream' }, playlists: [{ id: 'p1', name: 'Fake', type: 'xtream', host: 'fake.example', active: true }],
      guide: { channels: [], mode: 'short', sources: 0, xml: false, loading: false }, edits: {}, names: null, drafts: {}, appliedRev: 0 }))); req.emit('end'); });
  });
  await require('./posters.js').serve(POSTERS);
  await ctl('/companion/set', { on: true });
  const s = await ctl('/companion/pair', { open: true });
  console.log('127.0.0.1:' + s.port + ':' + s.pairing.code.replace(/-/g, '') + ':' + s.id);
  tivibro();
})();

// The pretend TiviBro: 40 channels in three groups, a guide entry on each, and Play on TV.  Every name is made up
// (no real channels, leagues or teams): these screens become the Google Play screenshots.
const NAMES = ['Nova News 24', 'Metro Report', 'Global Desk', 'Capitol Wire', 'Gridiron 10', 'Gridiron 14', 'Arena Sports', 'Goal Line', 'Kitchen Live', 'Wild Planet'];
const SHOWS = ['World Tonight', 'Business Hour', 'Morning Briefing', 'The Debate Room', 'Harbor City vs Ridgeback', 'Prairie at Coastline', 'Fourth Quarter', 'Matchday', 'Supper Club', 'River Kings'];
const t0 = Date.now() - 20 * 60000;
const chans = Array.from({ length: 40 }, (_, i) => ({ k: 'fake|' + (i + 1), n: NAMES[i % 10] + (i >= 10 ? ' ' + (Math.floor(i / 10) + 1) : ''), num: i + 1, logo: '', fav: i < 3 ? 1 : 0, now: { t: SHOWS[i % 10], s: t0, e: t0 + 60 * 60000 }, ...(i === 2 ? { dead: 1 } : {}) }));      // one "not playing lately" (issue #37)
const groups = [{ id: 'fav', name: 'Favorites', keys: chans.slice(0, 3).map((x) => x.k) }, { id: 'news', name: 'News', keys: chans.filter((x, i) => i % 10 < 4).map((x) => x.k) }, { id: 'sports', name: 'Sports', keys: chans.filter((x, i) => i % 10 >= 4 && i % 10 < 8).map((x) => x.k) }];
let seq = 0, playing = chans[0], paused = false;
function sendState() { return ctl('/companion/state', { state: { tab: 'live', full: true, playing: { k: playing.k, name: playing.n, num: playing.num, logo: '', group: 'News' }, now: playing.now, next: { t: 'Late Edition', s: t0 + 60 * 60000 }, paused, inputs: [], vod2: { movies: true, series: true, media: true, onnow: true, sports: true } } }); }
async function tivibro() {
  await sendState();
  for (;;) {
    const j = await ctl('/companion/next?since=' + seq);
    seq = Math.max(seq, j.seq || 0);
    if (j.wantLineup) await ctl('/companion/lineup', { groups, channels: chans });
    for (const cmd of j.cmds || []) {
      if (cmd.type === 'ask') { await answer(cmd); continue; }
      if (cmd.type === 'play') playing = chans.find((x) => x.k === cmd.k) || playing;
      if (cmd.type === 'key' && cmd.key === 'chup') playing = chans[(chans.indexOf(playing) + 1) % chans.length];
      if (cmd.type === 'key' && cmd.key === 'playpause') paused = !paused;
      await sendState();
    }
  }
}

// Questions from the phone (POST /v1/ask), answered like app/js/phone.js does.
const progs = (i) => [0, 1, 2].map((n) => ({ t: SHOWS[(i + n) % 10], s: t0 + n * 60 * 60000, e: t0 + (n + 1) * 60 * 60000 }));
// What's on now in the guide: a few lines of its description and the guide's marks, as TiviBro sends them.
const withNow = (l, i) => l.map((p, n) => n ? p : Object.assign({ d: 'Tonight on ' + p.t + ': the day\'s stories, explained by the people who were there, with the weather after.', c: i % 3 ? 'n' : 'd', ep: i % 2 ? 'S2 E5' : '' }, i % 4 === 1 ? { nw: 1 } : {}, p));
// Posters (posters.js) from this machine, which the emulator reaches as 10.0.2.2.
const POSTERS = 18788, art = (n) => 'http://10.0.2.2:' + POSTERS + '/p/' + n + '.png';
const movies = Array.from({ length: 30 }, (_, i) => ({ id: 5000 + i, n: 'Movie ' + (i + 1), c: art(i), r: '7.1', y: '2024' }));
// My media (the TV's own movies): made-up titles, the shelves as categories.
const FILMS = [
  ['The Lighthouse Keeper', 2025, 'Thriller', '1h 58m', 'A keeper on a remote island starts receiving signals from a ship that sank forty years ago.', 62],
  ['Midnight Express Lane', 2024, 'Action', '1h 46m', 'A night courier has one hour to cross the city with a package everyone wants.', 0],
  ['Paper Planes', 2025, 'Comedy, Drama', '1h 39m', 'Two rival grandfathers enter the national paper plane championship.', 22],
  ['Iron Orchard', 2023, 'Drama', '2h 04m', 'A family fights to keep its orchard through the hardest winter in a century.', 0],
  ['The Last Matinee', 2024, 'Family', '1h 41m', 'Kids stage one last show to save their small-town cinema.', 0],
  ['Signal Lost', 2025, 'Sci-Fi', '1h 52m', 'A deep-space crew loses contact with Earth and must decide whether to turn back.', 40],
  ['Copper Canyon', 2022, 'Western', '1h 55m', 'A retired marshal rides out for one last job in the canyon country.', 0],
  ['Two Left Feet', 2023, 'Comedy', '1h 34m', 'A clumsy accountant is mistaken for a famous dance coach.', 0],
  ['The Kite Festival', 2025, 'Family', '1h 37m', 'A boy builds the biggest kite his seaside town has ever seen.', 0]];
const FAVS = ['Copper Canyon', 'The Kite Festival'];
const mine = FILMS.map((f, i) => ({ id: 'w:/Movies/' + i, n: f[0], c: art(i), r: '', y: String(f[1]), p: f[5], g: f[2], d: f[3], plot: f[4], fav: FAVS.includes(f[0]) }));
let typed = '';
async function answer(cmd) {
  const a = cmd.args || {}, say = (data) => ctl('/companion/answer', { id: cmd.id, ok: true, data }), no = (error) => ctl('/companion/answer', { id: cmd.id, ok: false, error });
  if (cmd.what === 'guide') { const list = a.group ? (groups.find((g) => g.id === a.group) || { keys: [] }).keys : chans.map((c) => c.k); const off = a.offset || 0, lim = a.limit || 60; return say({ total: list.length, offset: off, pending: 0, rows: list.slice(off, off + lim).map((k) => { const i = chans.findIndex((c) => c.k === k); return { k, p: withNow(progs(i), i), a: 1 }; }) }); }
  // One programme in full (the phone's details sheet).
  if (cmd.what === 'prog') { const i = Math.max(0, chans.findIndex((c) => c.k === a.k)), p = withNow(progs(i), i).find((x) => x.s === a.s); if (!p) return no('That programme is no longer in the guide.');
    return say(Object.assign({}, p, { k: a.k, ch: chans[i].n, arch: 3, cu: p.s <= Date.now() ? 1 : 0, d: (p.d || 'About ' + p.t) + '  A longer description, as the guide has it, with everything the programme covers tonight.',
      more: [{ k: chans[(i + 1) % chans.length].k, ch: chans[(i + 1) % chans.length].n, s: p.s + 3 * 3600e3, e: p.e + 3 * 3600e3 }] })); }
  if (cmd.what === 'catchup') { console.log('CATCHUP ' + a.k + ' ' + a.s); return say({ ok: true }); }
  if (cmd.what === 'schedule') return say({ k: a.k, arch: 3, progs: progs(1).map((p) => Object.assign({ d: 'About ' + p.t }, p)) });
  if (cmd.what === 'fav') { const c = chans.find((x) => x.k === a.k); if (!c) return no('That channel isn\'t in this playlist.'); c.fav = a.on ? 1 : 0; return say({ on: !!c.fav }); }
  if (cmd.what === 'remind') return say({ on: a.on !== false });
  if (cmd.what === 'settings') {
    // The four everyday sections (the phone's big cards, each with what it's set to now) and one more.
    if (a.op === 'sections') return say({ sections: [{ id: 'guide', title: 'Guide', line: 'Loaded 12:55 PM' }, { id: 'sports', title: 'Sports', line: '3 teams' },
      { id: 'playback', title: 'Playback' }, { id: 'audio', title: 'Audio and subtitles', line: 'Subtitles off' }, { id: 'look', title: 'Appearance' }] });
    if (a.op === 'find') return say({ hits: /clo/i.test(a.q) ? [{ label: 'Show clock', sub: '', trail: 'Appearance  ›  Look', sec: 'look', path: [], value: look.rows[1].on ? 'On' : 'Off' }] : [] });
    look.rows[1].on = a.op === 'toggle' && a.i === 1 ? a.on : look.rows[1].on;
    if (a.op === 'choice' && a.i === 2) { look.rows[2].cur = a.v; look.rows[2].value = look.rows[2].options[a.v]; }
    return a.op === 'page' ? say(look) : say({ msg: '', page: look });
  }
  // Sports: two made-up games, one on now on a made-up channel.
  if (cmd.what === 'sports') {
    const now = Date.now(), team = (id, name, abbr, score, mine) => ({ id, name, full: 'Demo ' + name, abbr, logo: '', color: '1d428a', rec: '7-3', rank: 0, score, mine });
    const live = { id: 'g1', lg: 'nhl', league: 'Pro Hockey', s: now - 3600e3, state: 'in', detail: '4:10 - 3rd', hidden: 0, name: 'Owls at Hawks', teams: [team('nhl:a', 'Owls', 'OWL', 2, 1), team('nhl:b', 'Hawks', 'HWK', 3, 0)], nets: ['Arena Sports'], venue: 'Demo Arena', note: '', chans: [{ k: chans[0].k, n: chans[0].n, logo: '', what: 'Hockey: Owls at Hawks' }], r: 0 };
    const later = Object.assign({}, live, { id: 'g2', s: now + 3 * 3600e3, state: 'pre', detail: '', teams: [team('nhl:c', 'Bears', 'BRS', null, 0), team('nhl:d', 'Foxes', 'FOX', null, 0)], chans: [] });
    if (a.op === 'game') return say(Object.assign({}, a.id === 'g2' ? later : live, { sum: { lines: [{ abbr: 'OWL', home: false, score: 2, periods: ['1', '1', '0'] }, { abbr: 'HWK', home: true, score: 3, periods: ['0', '2', '1'] }], leaders: [], standings: [], venue: 'Demo Arena' } }));
    if (a.op === 'remind') return say({ on: 1 });
    if (a.op === 'follow') return say({ on: a.on !== false ? 1 : 0 });
    return say({ rows: [{ id: 'mine', t: 'My teams', sub: 'on now first, then what\'s next', games: [live] }, { id: 'lg:nhl', t: 'Pro Hockey', sub: '2 games', games: [live, later] }], leagues: ['Pro Hockey'] });
  }
  // Movies on now: made-up films on the made-up channels, with posters and backdrops from posters.js.
  if (cmd.what === 'onnow') {
    const now = Date.now(), H = 3600e3;
    const one = (f, n, live) => ({ id: 'tmdb:' + (100 + n), title: f[0], year: String(f[1]), genre: f[2], runtime: f[3], rating: (6.5 + (n % 5) / 4).toFixed(1), plot: f[4],
      poster: art(n), backdrop: 'http://10.0.2.2:' + POSTERS + '/b/' + n + '.png', logo: '', live: live ? 1 : 0,
      chans: chans.slice(n * 2, n * 2 + (n % 3) + 1).map((c) => ({ k: c.k, n: c.n, logo: '', s: live ? now - (20 + n * 9) * 60000 : now + (25 + n * 20) * 60000, e: live ? now + (40 + n * 11) * 60000 : now + (25 + n * 20) * 60000 + 1.8 * H, r: 0 })) });
    return say({ on: FILMS.slice(0, 5).map((f, n) => one(f, n, true)), soon: FILMS.slice(5).map((f, n) => one(f, n + 5, false)), looking: 0 });
  }
  if (cmd.what === 'vis') {
    if (a.op === 'save') { const n = Object.keys(a.changes || {}).length; return say({ msg: n ? n + ' changed on the TV' : 'Nothing changed' }); }
    return say({ group: 'news', title: 'News', rows: chans.slice(0, 12).map((c, i) => ({ k: c.k, n: c.n, num: c.num || '', logo: c.logo || '', on: i === 3 ? 0 : 1, g: i % 4 ? 1 : 0 })) });
  }
  if (cmd.what === 'chan') { const c = chans.find((x) => x.k === a.k); if (!c) return no('That channel isn\'t in this playlist.'); return say({ k: c.k, name: c.n, provider: c.n, renamed: false, hidden: false, group: 'News', groups: [{ id: 'c_mine', name: 'My sports', has: 0 }], team: { id: 'nfl:det', name: 'Harbor City Gulls', on: a.op === 'follow' && a.on !== false ? 1 : 0 }, msg: a.op === 'info' ? '' : 'Done' }); }
  if (a.kind === 'media') {
    const shelf = (id) => id === 'continue' ? mine.filter((m) => m.p) : id === 'favorites' ? mine.filter((m) => m.fav) : mine;
    if (cmd.what === 'vodcats') return say({ cats: ['continue', 'favorites', 'all'].map((id, i) => ({ id, n: ['Continue watching', 'Favorites', 'All movies'][i], count: shelf(id).length })) });
    if (cmd.what === 'voditems') { const l = a.q ? mine.filter((m) => m.n.toLowerCase().includes(String(a.q).toLowerCase())) : shelf(a.cat); return say({ total: l.length, offset: 0, items: l.map((m) => ({ id: m.id, n: m.n, c: m.c, y: m.y, p: m.p })) }); }
    if (cmd.what === 'vodinfo') { const m = mine.find((x) => x.id === a.id) || mine[0]; return say({ id: m.id, n: m.n, c: m.c, year: m.y, plot: m.plot, genre: m.g, dur: m.d, media: '1080p   HEVC   MKV   ·   8.2 GB   ·   Living room NAS', pos: m.p ? Math.round(m.p * 60) : 0, len: m.p ? 6000 : 0 }); }
    if (cmd.what === 'vodplay') { console.log('MEDIAPLAY ' + a.id + (a.fromStart ? ' fromStart' : '')); return say({ title: (mine.find((x) => x.id === a.id) || mine[0]).n }); }
  }
  if (cmd.what === 'vodcats') return say({ cats: [{ id: '_all', n: 'All movies', count: movies.length }, { id: '100', n: 'Action', count: 10 }] });
  if (cmd.what === 'voditems') { const off = a.offset || 0, lim = a.limit || 120; const l = a.q ? movies.filter((m) => m.n.toLowerCase().includes(String(a.q).toLowerCase())) : movies; return say({ total: l.length, offset: off, items: l.slice(off, off + lim) }); }
  if (cmd.what === 'vodinfo') return say(a.kind === 'series' ? { id: a.id, n: 'A Show', plot: 'Things happen.', seasons: [{ s: 1, eps: [{ id: 9001, e: 1, t: 'Pilot', dur: '45 min', pos: 600, len: 2700 }] }] } : { id: a.id, n: 'Movie 1', plot: 'A film.', year: '2024', pos: 0, len: 0 });
  if (cmd.what === 'vodplay') return say({ title: 'Movie 1' });
  if (cmd.what === 'input') { typed = a.value; return say({ ok: true }); }
  if (cmd.what === 'playlist') return a.link && a.link.includes('password=') ? say({ msg: 'Added "Shared" with 40 channels' }) : no('That is only a server address.');
  if (cmd.what === 'backup') return say({ backup: { app: 'TiviBro', kind: 'backup', format: 2, version: 'fake-tv', created: new Date().toISOString(), settings: { playlists: [{ id: 'p1', name: 'Fake', type: 'xtream', pass: 'secret' }] }, edits: {}, snaps: {} } });
  if (cmd.what === 'restore') return a.backup && a.backup.kind === 'backup' ? say({ playlists: a.backup.settings.playlists.length }) : no('This is not a TiviBro backup file.');
  return no('unknown');
}
