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

// Finding a foreign film by the guide's English name too.
{
  const was = ctx.Movies.of; ctx.Movies.of = () => ({ id: 'tmdb:637', title: 'Kaunis elämä', o: 'La vita è bella', l: 'fi', year: 1997 });
  const w = t.wantOf(chan, NOW, { t: 'Life Is Beautiful', s: NOW - 1200000, e: NOW + 3600000 });
  ok('both names are looked for', w.t === 'La vita è bella' && w.also === 'Life Is Beautiful', JSON.stringify(w));
  ok('either matches, another year or name doesn\'t', t.sameMovie(w, { t: 'Life Is Beautiful', y: 1997 }) && t.sameMovie(w, { t: 'La Vita E Bella'.replace('E', 'È'), y: 1997 }) && !t.sameMovie(w, { t: 'Life Is Beautiful', y: 2010 }) && !t.sameMovie(w, { t: 'Life', y: 1997 }) && !t.sameMovie(w, { t: '', y: 1997 }), '');
  ctx.wanted = w; ctx.Movies.of = was;
}
// A live channel: looked up after a few seconds, offered once, Yellow plays it from the start on Plex.
(async () => {
  {
    const v = ctx.Vod, said = []; ctx.Vod = { movieItems: () => [{ id: 5, name: 'EN - Life Is Beautiful (1997)' }], movieOk: () => true, allItems: () => [], findRemote: (q) => { said.push(q); return Promise.resolve(q === 'Life Is Beautiful' ? [{ kind: 'movie', it: { id: 6, name: 'Life Is Beautiful (1997)' } }] : []); } };
    const run = async (p) => { let r, done; p.then((x) => { r = x; done = true; }); for (let i = 0; i < 50 && !done; i++) { await new Promise((x) => setImmediate(x)); if (ctx.timers.length) ctx.timers.shift()(); } return r; };
    let r = await run(t.onProvider(ctx.wanted)); ok('the provider\'s list by the English name', r && r.item.it.id === 5, JSON.stringify(r));
    ctx.Vod.movieItems = () => []; r = await run(t.onProvider(ctx.wanted)); ok('and its search', r && r.item.it.id === 6 && said.join() === 'La vita è bella,Life Is Beautiful', said.join());
    ctx.Vod = v; ctx.timers.length = 0;
  }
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
  // Discussion #36 (bl4xor2): the provider has the movie three times; the 4K copy first, a row each, and 1080p first
  // on a TV in memory-safe playback.
  const three = [{ kind: 'movie', it: { id: 21, name: 'EN - Elf (2003) 720p' } }, { kind: 'movie', it: { id: 22, name: 'EN - Elf (2003) [4K]' } }, { kind: 'movie', it: { id: 23, name: 'EN - Elf (2003) FHD' } }];
  ctx.Vod.allItems = () => three;
  let h = await t.onProvider({ t: 'Elf', y: 2003, ids: { tmdb: '10719' } });
  ok('several copies: the 4K one first', h && h.item.it.id === 22 && h.versions.map((v) => v.item.it.id).join() === '22,23,21', h && JSON.stringify(h.versions && h.versions.map((v) => v.item.it.id)));
  ctx.Player.memSafe = 'this TV has 1 GB of memory or less';
  h = await t.onProvider({ t: 'Elf', y: 2003, ids: { tmdb: '10719' } });
  ok('...and 1080p first in memory-safe playback', h && h.item.it.id === 23, h && h.item.it.id);
  delete ctx.Player.memSafe;
  t.found['elf-test'] = { at: NOW, hits: [await t.onProvider({ t: 'Elf', y: 2003, ids: {} })], quick: false };
  const w0 = t.wantOf(chan, NOW);
  t.found[w0.key] = t.found['elf-test'];
  const rows = F.items(chan);
  ok('a menu row for each copy, best first, with its quality', rows.length === 3 && /  ·  4K$/.test(rows[0].sub) && /  ·  1080p$/.test(rows[1].sub) && /  ·  720p$/.test(rows[2].sub), JSON.stringify(rows.map((x) => x.sub)));
  rows[1].action();
  ok('...each plays its own copy', ctx.played[ctx.played.length - 1] === 'vod:23:true', ctx.played.join());
  // Copies that don't say their quality (discussion #36: three rows all "From your provider's movies"): the category
  // and, when the copies are named differently, the provider's name tell them apart.
  ctx.Vod.catName = (it) => ({ 1: 'EN | Action', 2: 'DE | Filme' })[it.cat] || '';
  const vs = [{ item: { it: { name: 'Guns Akimbo (2020)', cat: 1 } }, q: 0 }, { item: { it: { name: 'Guns Akimbo (2020) [MULTI]', cat: 1 } }, q: 0 }, { item: { it: { name: 'Guns Akimbo 2020 FHD', cat: 1 } }, q: 3 }];
  const cw0 = t.copyWords(vs[0], vs).join(' | '), cw2 = t.copyWords(vs[2], vs).join(' | ');
  ok('a copy with no quality shows its category and name', cw0 === 'EN | Action | Guns Akimbo (2020)', cw0);
  ok('a 1080p copy says so first', cw2 === '1080p | EN | Action', cw2);
  const same = [vs[0], { item: { it: { name: 'Guns Akimbo (2020)', cat: 2 } }, q: 0 }];
  ok('copies named alike: the category alone', t.copyWords(same[1], same).join(' | ') === 'DE | Filme', t.copyWords(same[1], same).join(' | '));
  // Issue #531: the movies loaded are looked through an index made once (Vod.movieItems), a slice at a time, not the
  // whole list for every movie on now.  Same answers: by name and year, by TMDB id, adult titles left out.
  const big = [];
  for (let i = 0; i < 7000; i++) big.push({ id: 1000 + i, name: 'EN - Filler Movie ' + i + ' (1999)' });
  big.push({ id: 31, name: 'EN - Elf (2003) [4K]' }, { id: 32, name: 'Der Weihnachtself', tmdb: '10719' }, { id: 33, name: 'EN - Elf (2003)', adult: 1 }, { id: 34, name: 'Blade Runner 2049' });
  let made = 0;
  ctx.Vod.movieItems = () => big;
  ctx.Vod.movieOk = (it) => !it.adult;
  ctx.Vod.allItems = () => { made++; return []; };
  ctx.timers.length = 0;
  const pIdx = t.onProvider({ t: 'Elf', y: 2003, ids: { tmdb: '10719' } });
  ok('the index is made a slice at a time', ctx.timers.length === 1, ctx.timers.length);
  while (ctx.timers.length) ctx.timers.shift()();
  h = await pIdx;
  ok('through the index: the copies by name and by TMDB id, no adult one', h && h.versions && h.versions.map((v) => v.item.it.id).sort().join() === '31,32', h && JSON.stringify(h.versions && h.versions.map((v) => v.item.it.id)));
  h = await t.onProvider({ t: 'Blade Runner 2049', y: 2017, ids: {} });
  ok('...a year that is part of the name still matches', h && h.item.it.id === 34, h && h.item.it.id);
  ok('...and the whole list is never copied', made === 0, made);
  // Issues #562, #571: no look-ups on their own; the guide's focus resting on a movie on now asks once, after a moment.
  ctx.timers.length = 0;
  const p0 = { s: ctx.now - 600000, e: ctx.now + 3600000, t: 'Gremlins' };
  F.rest(chan, p0);
  ok('focus resting on a movie: one timer, nothing asked yet', ctx.timers.length === 1, ctx.timers.length);
  F.rest(chan, { s: ctx.now + 3600000, e: ctx.now + 7200000, t: 'Later' });
  ok('...a programme later on asks nothing', ctx.timers.length === 1, ctx.timers.length);
  ctx.Store.settings.fromStart = false;
  ok('switched off: no menu item', F.items(chan).length === 0, '');
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
