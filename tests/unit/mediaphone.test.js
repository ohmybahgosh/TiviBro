/* My media on the phone in the Plex tab's shape (app/js/mediaphone.js): titles as the phone's Plex screens take them,
   the shelves as rows (the TV's own cards left out), the tabs as libraries, seasons and episodes, and which
   questions are My media's. */
'use strict';
const vm = require('vm'), fs = require('fs'), path = require('path');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };

const movie = { id: 'f1', title: 'heat.1995.mkv', year: 1995, metadata: { title: 'Heat', poster: 'https://image.tmdb.org/t/p/w185/p.jpg', backdropHd: 'https://image.tmdb.org/t/p/w1280/b.jpg', plot: 'A heist.' } };
const seen = { id: 'f2', title: 'Alien', metadata: { title: 'Alien' } };
const show = { id: 'sh1', handle: 'sh1', kind: 'show', eps: 10, seen: 4, metadata: { title: 'The Bear', poster: 'https://x/bear.jpg' } };
const going = { id: 'sh1', handle: 'sh1', kind: 'show', continueEpisode: 'ep5', label: 'S1 · E5', metadata: { title: 'The Bear', still: 'https://x/still.jpg' } };
const asked = [];
const ctx = {
  console, Promise, setTimeout,
  I18n: { t: (s, v) => String(s).replace(/\{(\w+)\}/g, (a, k) => v && v[k] != null ? v[k] : a), raw: (s) => ({ s }) },  // as the TV's: a name not to translate comes back wrapped
  MediaStore: {
    sources: () => [{ id: 's' }], movies: () => [movie, seen],
    resume: (id) => id === 'f1' ? { pos: 600, dur: 6000 } : null, isWatched: (id) => id === 'f2', isFavorite: (id) => id === 'f2',
  },
  Media: {
    phoneRows: {
      ready: () => Promise.resolve(), isShow: (m) => m.kind === 'show' || !!m.continueEpisode,
      shelves: (sec) => [
        { id: 'continue', title: 'Continue watching', movies: [movie, going] },
        { id: 'browse', title: 'Browse', movies: [{ id: 'section:movies', kind: 'section' }] },
        { id: 'recent', title: 'Recently added', movies: [seen, { id: 'live1', kind: 'live' }], line: () => 'added today' },
        { id: 'top10:netflix', title: 'Top 10 on Netflix', movies: sec === 'top' ? [movie] : [], line: () => '#3' },
      ],
      tabs: () => ({ split: true, favorites: true, top: true }),
      lists: () => ({ movies: [movie, seen], shows: [show] }), going: () => null,
    },
    request: (route, q) => { asked.push([route, q]); return Promise.resolve(route === 'library/detail' ? { buckets: [{ key: '1', count: 8 }, { key: '0', count: 2 }], metadata: { title: 'The Bear' } } : { items: [] }); },
  },
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/mediaphone.js'), 'utf8') + '\nthis.MediaPhone = MediaPhone;', ctx);
const P = ctx.MediaPhone;

(async () => {
  const a = P._test.slim(movie), b = P._test.slim(seen), c = P._test.slim(show), d = P._test.slim(going);
  ok('a movie: its name, year, whole picture addresses, where it stopped in ms', a.server === 'media' && a.key === 'f1' && a.type === 'movie' && a.title === 'Heat' && typeof a.title === 'string' && a.sub === '1995' && a.thumb.startsWith('https://') && a.offset === 600000 && a.duration === 6000000 && !a.watched, a);
  ok('a watched movie has its mark', b.watched === 1 && b.offset === 0);
  ok('a show: episodes left, by its handle', c.type === 'show' && c.key === 'sh1' && c.left === 6 && !c.watched, c);
  ok('a show part-way through says which episode, with its picture for a wide card', d.sub === 'S1 · E5' && d.wide === 'https://x/still.jpg');

  const home = await P.answer({ src: 'media', op: 'home' });
  const titles = home.rows.map((r) => r.title);
  ok('Home: the shelves as rows, the TV\'s own cards and live channels left out, empty rows too', titles.join('|') === 'Continue watching|Recently added' && home.rows[1].items.length === 1, titles);
  ok('Continue watching is wide, the rest posters; a shelf\'s line is the sub', home.rows[0].wide && !home.rows[1].wide && home.rows[1].items[0].sub === 'added today');
  const top = await P.answer({ src: 'media', op: 'top' });
  ok('Top 10: the place under each poster', top.rows.some((r) => r.title === 'Top 10 on Netflix' && r.items[0].sub === '#3'));

  const libs = await P.answer({ src: 'media', op: 'libs' });
  ok('the tabs as libraries, with Recommended and Library', libs.libs.map((l) => l.key).join() === 'movies,shows,favorites' && libs.top === true && libs.views.map((v) => v.id).join() === 'recommended,library');
  const fav = await P.answer({ src: 'media', op: 'lib', server: 'media', key: 'favorites', offset: 0 });
  ok('Favorites\' library: the favorite movies', fav.total === 1 && fav.items[0].key === 'f2');
  const found = await P.answer({ src: 'media', op: 'search', q: 'bear' });
  ok('search finds shows as well as movies', found.items.length === 1 && found.items[0].type === 'show');

  const kids = await P.answer({ server: 'media', op: 'children', key: 'sh1', type: 'show' });
  ok('a show\'s seasons, each its own title (show|season)', kids.items.map((x) => x.key).join() === 'sh1|1,sh1|0' && kids.items[0].title === 'Season 1' && kids.items[1].title === 'Specials' && kids.items[0].sub === '8 episodes', kids.items);
  ok('a season key splits back, a handle with bars in it too', P._test.seasonOf('a|b|2').show === 'a|b' && P._test.seasonOf('a|b|2').bucket === '2');
  await P.answer({ server: 'media', op: 'children', key: 'sh1|1', type: 'season' });
  ok('a season\'s episodes are asked by show and season', asked.some(([r, q]) => r === 'library/query' && q.kind === 'episode' && q.show === 'sh1' && q.bucket === '1'));

  ok('My media\'s questions: by src or by a title\'s server; Plex\'s are not', P.mine({ src: 'media' }) && P.mine({ server: 'media' }) && !P.mine({ server: 'abc123' }) && !P.mine({}));
  let bad = '';
  try { await P.answer({ src: 'media', op: 'view', key: '../x' }); } catch (e) { bad = e.message; }
  ok('an unknown tab is refused', /tab/.test(bad), bad);
  bad = '';
  try { await P.answer({ server: 'media', op: 'extra', key: 'javascript:1' }); } catch (e) { bad = e.message; }
  ok('only a YouTube id plays as a trailer', /trailer/.test(bad), bad);

  console.log(fail ? fail + ' My media phone test(s) failed' : 'all My media phone tests passed');
  process.exit(fail ? 1 : 0);
})();
