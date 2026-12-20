// Watch from the start (fromstart.js): provider movie names read as a title and year, the movie matched by id or by
// name and year, and a movie on a live channel found in Plex and the provider's movies, offered once.
'use strict';
const fs = require('fs'), vm = require('vm');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + x)); if (!c) fails++; };

const H = 3600e3, NOW = 1.8e12;
const ctx = { console, Promise, Math, JSON, RegExp, String, Object, Date: { now: () => ctx.now }, now: NOW, toasts: [], played: [], timers: [], asked: [] };
ctx.window = ctx;
ctx.setTimeout = (f) => { ctx.timers.push(f); return ctx.timers.length; };
ctx.clearTimeout = () => {};
ctx.Log = { info() {}, warn() {} };
ctx.U = { toast: (m, ms, o) => ctx.toasts.push({ m, o }), toastHide() {} };
ctx.Keymap = { colors: () => true };
ctx.Store = { settings: {} };
const chan = { k: 'c1', n: 'Movie Channel' };
const prog = { t: 'The Polar Express', s: NOW - 20 * 60000, e: NOW + 80 * 60000 };
ctx.Epg = { nowNext: () => ({ now: prog }) };
ctx.Movies = { list: () => [], of: () => ({ id: 'tmdb:5255', title: 'The Polar Express', year: 2004 }), strength: () => 'strong', clean: (t) => ({ t, y: '' }) };
ctx.Media = { metaWho: () => 'tmdb' };
const acct = (hubs) => ({ added: () => true, chosen: () => [{ id: 's1' }], libs: () => ['1'], call: (s, path) => { ctx.asked.push(path); return Promise.resolve({ MediaContainer: { Hub: hubs } }); } });
ctx.PlexKit = {
  plex: { acct: acct([{ Metadata: [{ type: 'movie', title: 'The Polar Express', year: 2004, ratingKey: 7421, librarySectionID: 1, Guid: [{ id: 'tmdb://5255' }] }] }]) },
  jellyfin: { acct: { added: () => false } }
};
ctx.Vod = { allItems: () => [{ kind: 'movie', it: { id: 9, name: 'EN - The Polar Express (2004) [4K]' } }], findRemote: () => Promise.resolve([]), openItem: (x) => ctx.played.push('vod:' + x.it.id + ':' + x.fromStart) };
ctx.PlexPage = { playKey: (s, k, fs2) => { ctx.played.push('plex:' + s + ':' + k + ':' + fs2); return Promise.resolve({}); } };
ctx.Player = { current: chan, live: true };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('app/js/fromstart.js', 'utf8') + '\nthis.FromStart = FromStart;', ctx);
const F = ctx.FromStart, t = F._test;
ctx.timers.length = 0;   // the look ahead's first timer

// Provider names.
const tt = (n, want) => { const r = t.titleOf(n); ok('titleOf ' + JSON.stringify(n), r.t === want.t && r.y === want.y, JSON.stringify(r)); };
tt('EN - The Polar Express (2004) [4K]', { t: 'The Polar Express', y: 2004 });
tt('|EN| The Polar Express 2004', { t: 'The Polar Express', y: 2004 });
tt('4K-NF - The Polar Express', { t: 'The Polar Express', y: 0 });
tt('[EN] Elf - 2003 FHD', { t: 'Elf', y: 2003 });
tt('Blade Runner 2049 (2017)', { t: 'Blade Runner 2049', y: 2017 });
tt('2012 (2009)', { t: '2012', y: 2009 });
tt('Home Alone', { t: 'Home Alone', y: 0 });

// The guide's ids as Plex lists them (movies.js keeps "tmdb:5255", TheTVDB "tvdb:movie:123").
ok('guide ids', JSON.stringify(t.guideIds('tmdb:5255')) === '{"tmdb":"5255"}' && JSON.stringify(t.guideIds('tvdb:movie:123')) === '{"tvdb":"123"}' && JSON.stringify(t.guideIds('tmdb:tv:9')) === '{}', '');
// Matching.
ok('id decides', t.sameMovie({ t: 'X', ids: { tmdb: '1' } }, { t: 'Y', ids: { tmdb: '1' } }) && !t.sameMovie({ t: 'X', ids: { tmdb: '1' } }, { t: 'X', ids: { tmdb: '2' } }), '');
ok('name and year one apart', t.sameMovie({ t: 'Polar Express, The', y: 2004 }, { t: 'The Polar Express', y: 2005 }), '');
ok('year two apart is another movie', !t.sameMovie({ t: 'Home Alone', y: 1990 }, { t: 'Home Alone', y: 2018 }), '');

// A live channel: looked up after a few seconds, offered once, Yellow plays it from the start on Plex.
(async () => {
  F.tuned(chan);
  ctx.timers.shift()();
  await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r));
  ok('offered once', ctx.toasts.length === 1 && /Polar Express is in your Plex too/.test(ctx.toasts[0].m) && ctx.toasts[0].o.act === 'Watch from the start', JSON.stringify(ctx.toasts));
  ctx.toasts[0].o.undo();
  ok('Yellow plays it from the start on Plex', ctx.played[0] === 'plex:s1:7421:true', ctx.played.join());
  const its = F.items(chan);
  ok('menu: Plex and the provider', its.length === 2 && its[0].sub === 'From your Plex' && its[1].sub === 'From your provider\'s movies', JSON.stringify(its.map((x) => x.sub)));
  its[1].action();
  ok('the provider\'s from the start', ctx.played[1] === 'vod:9:true', ctx.played.join());
  F.tuned(chan); ctx.timers.shift()();
  await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r));
  ok('not offered again, not asked again', ctx.toasts.length === 1 && ctx.asked.length === 1, ctx.toasts.length + ' ' + ctx.asked.length);
  // Just started: no offer (the menu still has it).
  prog.s = NOW - 60000; prog.t = 'Elf'; ctx.Movies.of = () => ({ id: 'tmdb:10719', title: 'Elf', year: 2003 });
  F.tuned(chan); ctx.timers.shift()();
  await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r));
  ok('a minute in: no offer', ctx.toasts.length === 1, ctx.toasts.length);
  ctx.Store.settings.fromStart = false;
  ok('switched off: no menu item', F.items(chan).length === 0, '');
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
