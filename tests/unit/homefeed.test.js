/* The launcher feed: app/js/homefeed.js builds what launchers on the TV read (Favorites, recents, what's playing,
   teams' games, reminders, recordings, Continue watching, each with its tivibro:// link) and service/homefeed.js
   keeps it and answers luna://app.tivibro.tv.service/home. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };

const now = Date.now();
const chans = [{ k: 'p1:12', n: 'ESPN', num: 206 }, { k: 'p1:13', n: 'FOX 2', num: 2 }, { k: 'p1:14', n: 'Hidden', num: 5 }, { k: 'p1:15', n: 'Locked', num: 6 }];
global.Store = { edits: { hiddenChannels: { 'p1:14': 1 } }, settings: {} };
global.Library = { FAV: 'c_fav', RECENT: 'recent', count: () => 4, name: c => c.n, isBlocked: c => c.k === 'p1:15',
  channels: g => g === 'c_fav' ? chans : g === 'recent' ? [chans[1]] : [] };
global.Views = { playing: chans[0], full: true, mode: 'live', logoOf: c => c.k === 'p1:12' ? 'https://logos.example/espn.png' : 'http://127.0.0.1:47811/logo/2' };
global.Player = { paused: false, position: 0, duration: 0 };
global.Epg = { peek: c => c.k === 'p1:12' ? { now: { t: 'SportsCenter', s: now - 60000, e: now + 3540000, d: 'long text' }, next: { t: 'NFL Live', s: now + 3540000, e: now + 7140000 } } : null };
global.Teams = { follows: id => id === 'nhl:det' };
global.Sports = { rows: () => [{ id: 'mine', items: [{ id: '401', lg: 'nhl', s: now, state: 'in', detail: '2nd 10:00', teams: [{ id: 'nhl:tor', abbr: 'TOR', name: 'Maple Leafs', logo: 'https://a/tor.png', score: 1 }, { id: 'nhl:det', abbr: 'DET', name: 'Red Wings', logo: 'https://a/det.png', score: 2 }] }] }],
  hidden: () => false, league: () => ({ short: 'NHL' }), title: () => 'Maple Leafs at Red Wings' };
global.Remind = { list: () => [{ t: 'Lions at Bears', ch: 'FOX 2', k: 'p1:13', logo: '', s: now + 3600000, e: now + 7200000, live: 0 }] };
global.Record = { base: () => 'http://127.0.0.1:47811', recs: [
  { id: 'r1', title: 'Old show', channel: 'ESPN', status: 'done', start: now - 9e6, end: now - 8e6, bytes: 9 },
  { id: 'r2', title: 'Later', channel: 'ESPN', status: 'scheduled', start: now + 9e6, end: now + 10e6 },
  { id: 'r3', title: 'Now', channel: 'FOX 2', status: 'recording', start: now - 1e6, end: now + 1e6, bytes: 5 },
  { id: 'r4', title: 'Failed', status: 'failed', start: now - 1e6 }] };
global.BoxApp = { continued: () => [{ k: 'p1:m77', t: 'Heat', kind: 'movie', img: 'https://img/heat.jpg', pos: 600000, dur: 9000000, at: now }] };
const H = require('../../app/js/homefeed.js');
const f = H.build();

ok('links: a tivibro:// link launch.js reads back', H.link('channel', null, { key: 'p1:12' }) === 'tivibro://channel?key=p1%3A12');
ok('favorites: shown ones only, hidden and locked left out', f.favorites.map(x => x.k).join() === 'p1:12,p1:13', f.favorites.map(x => x.k));
const e = f.favorites[0];
ok('a favorite: name, number, logo, now and next, link', e.name === 'ESPN' && e.num === 206 && e.logo === 'https://logos.example/espn.png' && e.now.t === 'SportsCenter' && e.next.t === 'NFL Live' && e.link === 'tivibro://channel?key=p1%3A12', e);
ok('no programme descriptions (kept small)', !('d' in e.now));
ok('the helper\'s own logos are left out (its port changes)', f.favorites[1].logo === '');
ok('recents', f.recents.length === 1 && f.recents[0].k === 'p1:13');
ok('playing: the channel, full screen', f.playing.kind === 'channel' && f.playing.k === 'p1:12' && f.playing.full === true);
ok('teams: the game with scores and both links', f.teams[0].id === '401' && f.teams[0].teams[1].score === 2 && f.teams[0].teams[1].mine === 1 && f.teams[0].play === 'tivibro://game/401?play=1' && f.teams[0].link === 'tivibro://game/401', f.teams[0]);
ok('reminders with a link to the channel', f.reminders[0].link === 'tivibro://channel?key=p1%3A13');
ok('recordings: recording, then scheduled, then done; failed left out', f.recordings.items.map(x => x.id).join() === 'r3,r2,r1' && f.recordings.now === 1 && f.recordings.scheduled === 1, f.recordings);
ok('a scheduled recording has no link yet; the others play', !f.recordings.items[1].link && f.recordings.items[0].link === 'tivibro://recording/r3');
ok('continue watching links to resume', f.continue[0].link === 'tivibro://resume/p1%3Am77' && f.continue[0].pos === 600000);
const text = JSON.stringify(f);
ok('no helper or server addresses in it', !/127\.0\.0\.1|47811/.test(text));
// One part failing leaves the rest.
global.Sports.rows = () => { throw new Error('boom'); };
ok('a part that fails is empty, the rest kept', JSON.stringify(H.build().teams) === '[]' && H.build().favorites.length === 2);

// The helper's side: kept on disk, read back, subscribers told.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hf-'));
require('../../service/storage').keepPath = n => path.join(dir, n);
const S = require('../../service/homefeed.js');
ok('nothing yet', S.feed === null);
const got = [];
const sub = { isSubscription: true, respond: a => got.push(a) }, once = { respond: a => got.push(a) };
S.read(sub, false);
ok('a read: no feed yet, TiviBro closed', got[0].has === false && got[0].open === false && got[0].feed === null, got[0]);
ok('a bad feed is refused', S.set('x', true).returnValue === false && S.set([1], true).returnValue === false);
ok('a huge feed is refused', S.set({ big: 'x'.repeat(500000) }, true).returnValue === false);
ok('a feed kept', S.set(Object.assign({ at: now }, f), true).returnValue === true);
ok('the subscriber gets it, TiviBro open', got.length === 2 && got[1].has && got[1].open === true && got[1].feed.favorites.length === 2, got.length);
S.read(once, true);
ok('a plain read gets it too', got[2].feed.v === 1 && got[2].age >= 0);
S.tell(false);
ok('TiviBro closing tells only the subscriber', got.length === 4 && got[3].open === false, got.length);
S.cancel(sub);
S.tell(true);
ok('a cancelled subscriber hears nothing more', got.length === 4);
setTimeout(() => {
  ok('saved on the TV', JSON.parse(fs.readFileSync(path.join(dir, 'home-feed.json'), 'utf8')).v === 1);
  console.log(fail ? fail + ' failures' : 'all launcher feed tests passed');
  process.exit(fail ? 1 : 0);
}, 200);
