/* My media from the phone app, laid out as its Plex tab: the phone asks the same 'plex' question with src 'media'
   (or a title whose server is 'media'), and gets answers in the shape plexphone.js gives, so one set of screens on
   the phone draws both.  Nothing plays on the phone; everything plays on the TV.
     { op: 'libs' }                       -> { libs, views, top }  Movies, TV shows and Favorites (when there are
                                             both movies and shows, and favorites), Recommended and Library
     { op: 'home' } / { op: 'top' }       -> { rows }  My media's Home or Top 10 tab, its shelves as rows
     { op: 'view', key, view }            -> { rows }  a tab's shelves (Recommended)
     { op: 'lib', key, offset }           -> { items, total }  a tab's titles, 60 at a time (Library)
     { op: 'children', key, type }        -> { items }  a show's seasons, a season's episodes
     { op: 'details', key, type }         -> { item, info, rows }  a movie's, a show's, a season's or an episode's page
     { op: 'search', q }                  -> { items }  movies and shows whose name has it
     { op: 'play', key, fromStart }       -> { title }  a movie or an episode played on the TV
     { op: 'next', key }                  -> { title }  a show's or a season's next episode played on the TV
     { op: 'extra', key }                 -> { ok }  the trailer ('yt:' and its YouTube id) on the TV
     { op: 'watched', key, on }           -> { on }  a movie or an episode marked watched or not
   Pictures are whole addresses (TMDB, TheTVDB), so there are no pics to hand over.  Chromium 53-compatible. */
var MediaPhone = (function () {
  'use strict';
  var PAGE = 60, SERVER = 'media';
  var T = function (s, v) { return typeof I18n !== 'undefined' ? I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); };
  // Names as plain text: the TV marks its untranslatable names (I18n.raw gives { s }), which the phone takes as they are.
  function RAW(v) { return v && typeof v === 'object' && v.s != null ? String(v.s) : v == null ? '' : String(v); }
  function R() { return Media.phoneRows; }
  function md(m) { return (m && m.metadata) || {}; }
  function str(v) { return v == null ? '' : String(v); }
  // Something drawn on the TV's shelves that isn't a title (Browse's tab cards, Library tiles, live channels).
  function notTitle(m) { return !m || m.kind === 'live' || m.kind === 'section' || m.libArt || m.grid || m.collage; }

  // A movie or a show as the phone's Plex screens take it (PlexItem): picture addresses whole, times in ms.
  // wide: an episode part-way (or next up) shows its own picture; next up's stays hidden with Hide spoilers on.
  function slim(m, line) {
    var d = md(m), show = R().isShow(m), key = show ? str(m.handle || m.showId || m.id) : str(m.id);
    var out = { server: SERVER, key: key, type: show ? 'show' : 'movie', title: RAW(d.title || m.title || ''), sub: line || (show && m.continueEpisode && m.label) || str(m.year || d.year),
      thumb: d.poster || '', wide: (m.epStill && !(m.nextUp && typeof Store !== 'undefined' && Store.settings.noSpoilers) ? m.epStill : '') || d.still || d.backdrop || d.backdropHd || '', art: d.backdropHd || d.backdrop || '', offset: 0, duration: 0, watched: 0, left: 0,
      summary: String(RAW(d.plot || '')).slice(0, 600) };
    if (show) {
      if (m.eps > 0 && m.seen != null) { out.left = Math.max(0, m.eps - m.seen); out.watched = m.seen >= m.eps ? 1 : 0; }
    } else {
      var r = MediaStore.resume(m.id);
      if (r && r.dur > 0 && r.pos > 30) { out.offset = Math.round(r.pos * 1000); out.duration = Math.round(r.dur * 1000); }
      out.watched = MediaStore.isWatched(m.id) && !out.offset ? 1 : 0;
    }
    return out;
  }
  /* A shelf as a row: Continue watching and episode shelves wide, as on the TV; the rest posters.  The TV's own cards
     (Browse, Library, Needs review) and live channels are left out. */
  function row(s) {
    var items = (s.movies || []).filter(function (m) { return !notTitle(m); }).slice(0, 40);
    var wide = s.id === 'continue';
    return { title: T(s.title), wide: wide, kind: wide ? 'wide' : 'poster', note: '', genre: '', items: items.map(function (m) { return slim(m, s.line ? s.line(m) : ''); }) };
  }
  function rows(sec) {
    return R().ready().then(function () {
      return { rows: R().shelves(sec).filter(function (s) { return !/^(browse|library|library-shows|review)$/.test(s.id); }).map(row).filter(function (r) { return r.items.length; }) };
    });
  }
  // The tabs as the Plex tab's libraries: only with both movies and shows (else Home has every shelf, as on the TV).
  function libs() {
    return R().ready().then(function () {
      var t = R().tabs(), out = [];
      if (t.split) { out.push({ server: SERVER, key: 'movies', title: T('Movies'), type: 'movie' }); out.push({ server: SERVER, key: 'shows', title: T('Shows'), type: 'show' }); }
      if (t.favorites) out.push({ server: SERVER, key: 'favorites', title: T('Favorites'), type: 'movie' });
      return { libs: out, top: !!t.top, views: [{ id: 'recommended', title: T('Recommended') }, { id: 'library', title: T('Library') }] };
    });
  }
  function tab(k) { if (!/^(movies|shows|favorites)$/.test(str(k))) throw new Error('That isn\'t a My media tab.'); return k; }
  // A tab's titles, A to Z as sorted on the TV, a page at a time.
  function libPage(k, off) {
    return R().ready().then(function () {
      var L = R().lists(), list = k === 'movies' ? L.movies : k === 'shows' ? L.shows
        : L.movies.filter(function (m) { return MediaStore.isFavorite(m.id); }).concat(L.shows.filter(function (s) { return s.favourite || s.favorite; }));
      return { items: list.slice(off, off + PAGE).map(function (m) { return slim(m); }), total: list.length };
    });
  }
  function search(q) {
    q = str(q).trim().toLowerCase();
    return R().ready().then(function () {
      var L = R().lists(), has = function (m) { return String(md(m).title || m.title || '').toLowerCase().indexOf(q) >= 0 || String(m.title || '').toLowerCase().indexOf(q) >= 0; };
      return { items: q ? L.movies.filter(has).concat(L.shows.filter(has)).slice(0, 60).map(function (m) { return slim(m); }) : [] };
    });
  }

  function movieOf(id) {
    var m = MediaStore.movies(null).filter(function (x) { return x.id === str(id); })[0];
    if (!m) throw new Error('That movie is no longer in My media.  Rescan on the TV.');
    return m;
  }
  function lib(route, q) { return Media.request('library/' + route, q, 30000).then(function (r) { if (r && r.error) throw new Error(r.message || r.error); return r; }); }
  // A season as a title of its own: the show's handle and the season's key, with a bar between.
  function seasonKey(show, bucket) { return show + '|' + bucket; }
  function seasonOf(key) { var i = str(key).lastIndexOf('|'); if (i < 1) throw new Error('That isn\'t a season.'); return { show: key.slice(0, i), bucket: key.slice(i + 1) }; }
  function seasonName(b) { return b.title || (b.key === '0' ? T('Specials') : /^[0-9]{1,3}$/.test(b.key) ? T('Season {n}', { n: b.key }) : b.key); }
  function seasons(handle) {
    return lib('detail', { kind: 'show', handle: handle }).then(function (sh) {
      var sd = sh.metadata || {};
      return { show: sh, items: (sh.buckets || []).map(function (b) {
        return { server: SERVER, key: seasonKey(handle, b.key), type: 'season', title: seasonName(b), sub: T('{n} episodes', { n: b.count || 0 }), thumb: b.poster || sd.poster || '',
          wide: '', art: sd.backdropHd || sd.backdrop || '', offset: 0, duration: 0, watched: 0, left: 0, summary: '' };
      }) };
    });
  }
  function episodeItem(e) {
    var d = e.metadata || {}, num = e.label || ('S' + (e.season || 0) + ' · E' + (e.number || 0));
    return { server: SERVER, key: str(e.handle), type: 'episode', title: RAW(d.title || e.title || num), sub: num, thumb: d.still || '', wide: d.still || '', art: d.still || '',
      offset: 0, duration: 0, watched: e.watchState === 'watched' ? 1 : 0, left: 0, summary: String(RAW(d.plot || '')).slice(0, 600) };
  }
  function episodes(key) {
    var s = seasonOf(key);
    return lib('query', { kind: 'episode', show: s.show, bucket: s.bucket, limit: 100 }).then(function (r) { return { items: (r.items || []).map(episodeItem) }; });
  }
  // The episode a show (or one season) goes on with: the one part-way through, else the first not watched.
  function nextOf(handle, bucket) {
    var going = !bucket && R().going(handle);
    if (going && going.continueEpisode) return Promise.resolve(going.continueEpisode);
    return seasons(handle).then(function (s) {
      var keys = (s.show.buckets || []).map(function (b) { return b.key; }).filter(function (k) { return bucket ? k === bucket : k !== '0'; });
      function look(i) {
        if (i >= keys.length) return '';
        return lib('query', { kind: 'episode', show: handle, bucket: keys[i], limit: 100 }).then(function (r) {
          var e = (r.items || []).filter(function (x) { return x.watchState !== 'watched'; })[0];
          return e ? e.handle : look(i + 1);
        });
      }
      return look(0);
    });
  }

  /* A title's page, in the shape the Plex page has (item, info, rows): a movie's from the TV's own movie page
     (media-moviepage.js), a show's with its seasons, a season's with its episodes, an episode on its own. */
  function details(a) {
    var key = str(a.key), type = str(a.type);
    if (type === 'episode') return lib('detail', { kind: 'episode', handle: key }).then(function (e) {
      var it = episodeItem(e), d = e.metadata || {};
      return { item: it, info: { kicker: RAW(e.showTitle || ''), facts: [it.sub, d.airDate, d.runtime ? T('{n} min', { n: d.runtime }) : ''].filter(Boolean).join('  ·  '), canMark: true, revision: e.revision || 0 }, rows: [] };
    });
    if (type === 'season') { var s = seasonOf(key); return Promise.all([seasons(s.show), episodes(key)]).then(function (x) {
      var sd = x[0].show.metadata || {}, me = x[0].items.filter(function (i) { return i.key === key; })[0] || {};
      return { item: { server: SERVER, key: key, type: 'season', title: me.title || '', sub: me.sub || '', thumb: me.thumb || '', wide: '', art: sd.backdropHd || sd.backdrop || '', offset: 0, duration: 0, watched: 0, left: 0, summary: '' },
        info: { kicker: RAW(sd.title || ''), facts: me.sub || '', canMark: false }, rows: [{ title: T('Episodes'), kind: 'wide', wide: true, items: x[1].items }] };
    }); }
    if (type === 'show') return seasons(key).then(function (x) {
      var sd = x.show.metadata || {};
      return { item: { server: SERVER, key: key, type: 'show', title: RAW(sd.title || x.show.title || ''), sub: str(sd.year), thumb: sd.poster || '', wide: '', art: sd.backdropHd || sd.backdrop || '', offset: 0, duration: 0, watched: 0, left: 0, summary: String(RAW(sd.plot || '')).slice(0, 600) },
        info: { kicker: T('TV show'), facts: [sd.year, sd.genre].filter(Boolean).join('  ·  '), scores: sd.rating ? ['TMDB ' + sd.rating] : [], logo: sd.logo || '', canMark: false }, rows: x.items.length ? [{ title: T('Seasons'), kind: 'poster', wide: false, items: x.items }] : [] };
    });
    var m = movieOf(key);
    return MediaMoviePage.pageData(m).then(function (p) {
      return { item: slim(m), info: { kicker: RAW(p.kicker), facts: p.facts, badges: p.badges, scores: p.score ? [p.score] : [], people: RAW(p.people), logo: p.logo, youtube: p.trailer, trailer: p.trailer ? 'yt:' + p.trailer : '', canMark: true },
        rows: p.rows.map(function (r) {
          if (r.kind === 'person') return { title: r.title, kind: 'person', wide: false, items: [], people: r.items.map(function (x) { return { tag: RAW(x.tag), role: RAW(x.role), thumb: x.thumb || '', id: '', field: '', sec: '' }; }) };
          return { title: r.title, kind: 'poster', wide: false, items: r.items.map(function (t) { return slim(t.movie); }) };
        }) };
    });
  }
  // Plays a movie (its id) or an episode (its handle) on the TV, where it stopped or from the start.
  function play(a) {
    if (a.type === 'episode' || !MediaStore.movies(null).some(function (x) { return x.id === str(a.key); })) return MediaSeries.phone.play({ handle: str(a.key), fromStart: !!a.fromStart });
    return Media.phone.play(str(a.key), !!a.fromStart);
  }
  function next(a) {
    var key = str(a.key), s = key.indexOf('|') > 0 ? seasonOf(key) : { show: key, bucket: '' };
    return nextOf(s.show, s.bucket).then(function (h) { if (!h) throw new Error('Every episode is watched.'); return MediaSeries.phone.play({ handle: h, fromStart: false }); });
  }
  function watched(a) {
    var on = !!a.on, key = str(a.key);
    if (a.type === 'episode') return lib('detail', { kind: 'episode', handle: key }).then(function (e) {
      return MediaSeries.phone.edit({ handle: key, expectedRevision: e.revision, operation: 'setWatched', watched: on });
    }).then(function () { return { on: on }; });
    var m = movieOf(key);
    if (!on) MediaStore.clearResume(m.id);
    Media.markMovie(m, on);
    return Promise.resolve({ on: on });
  }

  /* One question from the phone (phone.js sends 'plex' questions with src 'media' or a title of server 'media'
     here); answers with what this resolves to, or the error's message. */
  function answer(a) {
    if (typeof Media === 'undefined' || !Media.phoneRows || !MediaStore.sources().length) return Promise.reject(new Error('My media has no libraries on the TV yet.  Add one in Settings > My media.'));
    var op = str(a.op || 'libs');
    try {
      if (op === 'libs') return libs();
      if (op === 'home') return rows('home');
      if (op === 'top') return rows('top');
      if (op === 'view') return rows(tab(a.key));
      if (op === 'lib') return libPage(tab(a.key), Math.max(0, +a.offset || 0));
      if (op === 'children') return R().ready().then(function () { return a.type === 'season' ? episodes(str(a.key)) : seasons(str(a.key)); });
      if (op === 'details') return R().ready().then(function () { return details(a); });
      if (op === 'search') return search(a.q);
      if (op === 'play') return R().ready().then(function () { return play(a); });
      if (op === 'next') return R().ready().then(function () { return next(a); });
      if (op === 'extra') { var yt = /^yt:([A-Za-z0-9_-]{6,20})$/.exec(str(a.key)); if (!yt) throw new Error('That isn\'t a trailer.'); MediaMoviePage.watchTrailer(yt[1]); return Promise.resolve({ ok: true }); }
      if (op === 'watched') return R().ready().then(function () { return watched(a); });
    } catch (e) { return Promise.reject(e); }
    return Promise.reject(new Error('The TV doesn\'t know that question.'));
  }
  // Whether a 'plex' question is for My media.
  function mine(a) { return !!a && (a.src === 'media' || a.server === SERVER); }
  return { answer: answer, mine: mine, _test: { slim: slim, seasonOf: seasonOf, seasonKey: seasonKey } };
})();
if (typeof module !== 'undefined') module.exports = MediaPhone;
