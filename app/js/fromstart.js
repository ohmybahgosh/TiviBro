/* Watch from the start: a movie on a live channel that you also have in Plex, Jellyfin or your provider's Movies.
   A pseudo catch-up for channels that have none: the guide says what's on, and the same movie is looked up where
   it plays on demand.  Movies only for now.

   When:   a live channel starts playing (player.js play calls tuned) and stays on for a few seconds, and what's on
           now is a movie: one the guide's movie details matched (movies.js Movies.of), or a sure one by its title,
           channel or length (Movies.strength 'strong').
   Where:  Plex and Jellyfin (their own search, /hubs/search, every server picked), then the provider's movies
           (the lists loaded, and the helper's or the portal's search for the ones that aren't, vod.js findRemote).
           Taken by the movie's TMDB or TheTVDB id when both sides have it, else by name and year (a year apart is
           fine: guides and servers disagree by one around New Year).
   Offer:  once per programme, when it began 3 minutes ago or more and has 10 minutes or more left: a message with
           Yellow to watch it from the start.  The channel menu has Watch from the start (items) for as long as it's
           on.  Settings > Movies and shows > Offer movies from the start (fromStart) turns both off.
   Answers, misses too, are kept in memory for the day's session (misses an hour), so zapping back asks nothing.
   Chromium 53-compatible. */
var FromStart = (function () {
  'use strict';
  var KEEP = 6 * 3600e3, MISS_KEEP = 3600e3, WAIT = 5000, MIN_IN = 3 * 60000, MIN_LEFT = 10 * 60000, OFFER_MS = 12000;
  var found = {}, asking = {}, offered = {}, timer = null;

  function on() { return !(typeof Store !== 'undefined' && Store.settings && Store.settings.fromStart === false); }
  function T(s, v) { return typeof I18n !== 'undefined' ? I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, function (a, k) { return v && k in v ? v[k] : a; }); }
  // Names compared without case, punctuation or a leading "The" ("Polar Express, The" too).
  function norm(t) {
    return String(t || '').toLowerCase().replace(/&/g, 'and').replace(/,\s*the\s*$/, '').replace(/^\s*the\s+/, '').replace(/[^a-z0-9\u00c0-\u024f\u0400-\u04ff]+/g, '');
  }

  /* A provider's movie name as a title and year: "EN - The Polar Express (2004) [4K]", "|EN| The Polar Express 2004",
     "4K-NF - The Polar Express" -> { t: 'The Polar Express', y: 2004 }. */
  var TAGS = /\s*(?:[-|:]\s*)?\b(?:4k|uhd|fhd|hd|sd|hevc|h\.?26[45]|x26[45]|hdr10?\+?|dv|dolby vision|multi(?:-?sub)?|vostfr|subbed|dubbed|sub|dub|remux|imax|2160p|1080p|720p|480p)\b\s*$/i;
  function titleOf(name) {
    var s = String(name || '').replace(/[\u02b0-\u02ff\u1d2c-\u1d6a\u1d9c-\u1dbf\u2070-\u209f]+/g, ' ');
    // A short code first: "EN - ", "4K-NF - ", "|EN| ", "[EN] ", "(US) ".
    s = s.replace(/^\s*(?:[\[|(][^\]|)]{1,12}[\]|)]\s*(?:[-:|]\s*)?|[A-Z0-9+]{2,6}(?:[-\s][A-Z0-9+]{2,6})?\s*[-:|]\s+)/, '');
    s = s.replace(/\[[^\]]*\]/g, ' ');
    for (var i = 0; i < 3; i++) s = s.replace(TAGS, '');
    // The year: "(2004)" anywhere, else a last word ("Elf - 2003"), never the whole name ("2012").
    var m = /\(((?:19|20)\d\d)\)/.exec(s), y = 0;
    if (m) { y = +m[1]; s = s.replace(/\((?:19|20)\d\d\)/g, ' '); }
    else if ((m = /^(.*\S)[\s.\-–]+((?:19|20)\d\d)\s*$/.exec(s))) { y = +m[2]; s = m[1]; }
    for (i = 0; i < 3; i++) s = s.replace(TAGS, '');
    return { t: s.replace(/[\s\-–|:]+$/, '').replace(/\s{2,}/g, ' ').trim(), y: y };
  }

  // The names the movie wanted goes by: its own, and the guide's when that is another (want.also).
  function namesOf(want) { return want.also ? [want.t, want.also] : [want.t]; }
  /* Is cand the movie wanted?  want: { t, also, y, ids: { tmdb, tvdb } }, cand: { t, y, ids }.  An id both have
     decides; else one of its names, and a year at most one apart when both know it. */
  function sameMovie(want, cand) {
    var wi = want.ids || {}, ci = cand.ids || {}, k;
    for (k in wi) if (wi[k] && ci[k]) return String(wi[k]) === String(ci[k]);
    var cn = norm(cand.t);
    if (!cn || !namesOf(want).some(function (t) { return norm(t) === cn; })) return false;
    return !want.y || !cand.y || Math.abs(want.y - cand.y) <= 1;
  }
  // A Plex or Jellyfin item's ids from its Guid list ("tmdb://1234", "tvdb://99").
  function idsOf(m) {
    var out = {};
    (m.Guid || []).forEach(function (g) { var x = /^(tmdb|tvdb|imdb):\/\/(.+)$/.exec(String(g.id || '')); if (x) out[x[1]] = x[2]; });
    return out;
  }

  /* The guide's movie id as the kind and number Plex and Jellyfin list: movies.js keeps "tmdb:5255" (TMDB) or
     "tvdb:movie:123" (TheTVDB), Plex's Guid says tmdb://5255. */
  function guideIds(id) {
    var x = /^(tmdb|tvdb):(?:movie:)?(\d+)$/.exec(String(id || '')), out = {};
    if (x) out[x[1]] = x[2];
    return out;
  }

  /* What's on now on this channel (or the programme p given), as a movie to look for, or null: { key, t, also, y, ids, p }. */
  function wantOf(c, now, p0) {
    if (!c || typeof Epg === 'undefined' || !Epg.nowNext || typeof Movies === 'undefined') return null;
    var nn = p0 ? null : Epg.nowNext(c), p = p0 || (nn && nn.now);
    if (!p || !p.t || !(p.e > now) || !(p.s <= now)) return null;
    var m = Movies.of ? Movies.of(c, p) : null;
    if (!m && !(Movies.strength && Movies.strength(c, p) === 'strong')) return null;
    var ct = Movies.clean(p.t), ids = m ? guideIds(m.id) : {};
    /* Details in another language ("Kummisetä"): the title it was made under, else the guide's.  The guide's own is
       looked for as well: servers and providers often list a foreign film under its English name ("La vita è bella"
       is "Life Is Beautiful"). */
    var known = m && (!m.l || m.l === 'en' ? m.title : norm(m.o) && m.o);
    var t = known || ct.t, y = +((m && m.year) || ct.y || p.y) || 0;
    if (!t) return null;
    return { key: norm(t) + '|' + y, t: t, also: norm(ct.t) && norm(ct.t) !== norm(t) ? ct.t : '', y: y, ids: ids, p: p };
  }

  /* One media server's search (Plex or Jellyfin: K is plexkit's kit) for the movie: the first server, in the order
     picked, that has it in a library shown.  Resolves to a hit or null. */
  function onServers(K, w, src) {
    var acct = K && K.acct;
    if (!acct || !acct.added || !acct.added()) return Promise.resolve(null);
    // Every server by one name, then every server by the other.
    var servers = acct.chosen(), names = namesOf(w);
    function at(i) {
      if (i >= servers.length * names.length) return Promise.resolve(null);
      var s = servers[i % servers.length], name = names[Math.floor(i / servers.length)];
      return acct.call(s.id, '/hubs/search?query=' + encodeURIComponent(name) + '&limit=10&includeGuids=1').then(function (j) {
        var hit = null, libs = acct.libs ? acct.libs(s.id) : null;
        ((j && j.MediaContainer && j.MediaContainer.Hub) || []).forEach(function (h) {
          (h.Metadata || []).forEach(function (m) {
            if (hit || m.type !== 'movie' || (libs && m.librarySectionID != null && libs.indexOf(String(m.librarySectionID)) < 0)) return;
            if (sameMovie(w, { t: m.title, y: +m.year || 0, ids: idsOf(m) })) hit = { src: src, server: s.id, key: String(m.ratingKey), title: m.title, year: +m.year || 0 };
          });
        });
        return hit || at(i + 1);
      }, function () { return at(i + 1); });
    }
    return at(0);
  }

  /* A provider copy's quality from its name or category: 4 (4K), 3 (1080p), 2 (720p), 1 (SD), 0 (not said). */
  var QUAL = [[/(^|[^a-z0-9])(8k|4k|uhd|2160p?)([^a-z0-9]|$)|ᵁᴴᴰ/i, 4], [/(^|[^a-z0-9])(fhd|1080[pi]?|full ?hd)([^a-z0-9]|$)|ᶠᴴᴰ/i, 3], [/(^|[^a-z0-9])(hd|720p?)([^a-z0-9]|$)|ᴴᴰ/i, 2], [/(^|[^a-z0-9])(sd|480p?|576[pi]?)([^a-z0-9]|$)/i, 1]];
  function qualityOf(x) {
    var n = String((x.it && x.it.name) || '') + ' ' + String(x.cat || (x.it && x.it.catName) || catOf(x));
    for (var i = 0; i < QUAL.length; i++) if (QUAL[i][0].test(n)) return QUAL[i][1];
    return 0;
  }
  // The provider's category a copy is in ("Movies 4K", "VOD | Action"), or '' when the lists don't name it.
  function catOf(x) { try { return typeof Vod !== 'undefined' && Vod.catName && x.it ? String(Vod.catName(x.it, 'movie') || '') : ''; } catch (e) { return ''; } }
  /* What tells one copy from another in the menu (bl4xor2 on discussion #36: three rows that all said "From your
     provider's movies"): its quality when the name or category says it, the category, and the provider's own name
     for it when those two leave it looking like another copy. */
  function copyWords(v, all) {
    function nameOf(x) { return String(x.item && x.item.it && x.item.it.name || '').trim(); }
    function told(x) { return qualityWord(x.q) + '|' + catOf(x.item); }
    var out = [], q = qualityWord(v.q), cat = catOf(v.item), name = nameOf(v), mine = told(v);
    if (q) out.push(q);
    if (cat) out.push(cat);
    // The name only when quality and category leave this copy looking like another one.
    var alike = all.some(function (x) { return x !== v && told(x) === mine; }), named = all.some(function (x) { return x !== v && nameOf(x) !== name; });
    if (name && alike && named) out.push(name.length > 48 ? name.slice(0, 47) + '…' : name);
    return out;
  }
  function qualityWord(q) { return { 4: '4K', 3: '1080p', 2: '720p', 1: 'SD' }[q] || ''; }
  /* Best first (bl4xor2 on discussion #36: the 4K copy over the 1080p and 720p ones).  A 1 GB TV in memory-safe
     playback takes 1080p before 4K (a 4K start can close TiviBro there, issue #309); copies that don't say come
     after the ones that do, before SD. */
  function rank(q) {
    var safe = typeof Player !== 'undefined' && Player.memSafe;
    return { 4: safe ? 3 : 5, 3: safe ? 5 : 4, 2: 2, 0: 1.5, 1: 1 }[q] || 0;
  }

  /* The provider's movies: the lists loaded, then its search for the ones that aren't (vod.js findRemote).  Every
     copy of the movie is kept, the best one first (versions). */
  /* The provider's movies by name and by TMDB id, made once for each list loaded (Vod.movieItems), a slice at a time so
     the remote keeps answering: each look-up then reads a few titles instead of the whole list (issue #531: 57,000
     channels and 188,000 movies, a look-up for every movie on now, and presses waited up to 7 s).  Resolves to
     { names: { norm: [items] }, ids: { tmdb: [items] } }, or null without a list. */
  var IDX_SLICE = 3000, idx = null;
  // The index for the list loaded now (made again when the list changes), as a promise.
  function index() {
    var list = typeof Vod !== 'undefined' && Vod.movieItems ? Vod.movieItems() : null;
    if (!list || !list.length) return Promise.resolve(null);
    if (idx && idx.list === list && idx.n === list.length) return idx.ready;
    var me = idx = { list: list, n: list.length, names: {}, ids: {} };
    function add(map, k, it) { if (k) (map[k] || (map[k] = [])).push(it); }
    me.ready = new Promise(function (done) {
      var at = 0;
      (function slice() {
        if (idx !== me) return done(null);               // a newer list took over
        for (var end = Math.min(at + IDX_SLICE, list.length); at < end; at++) {
          var it = list[at], n = titleOf(it && it.name);
          add(me.names, norm(n.t), it);
          if (n.y) add(me.names, norm(n.t + ' ' + n.y), it);      // "Blade Runner 2049": the year may be part of the name
          add(me.ids, String(it.tmdb || it.tmdb_id || ''), it);
        }
        if (at < list.length) setTimeout(slice, 0); else done(me);
      })();
    });
    return me.ready;
  }
  // The titles that may be the movie wanted, from the index: by its TMDB id and by its names, each once.
  function candidates(ix, w) {
    var seen = [], out = [];
    [(w.ids && w.ids.tmdb && ix.ids[String(w.ids.tmdb)]) || []].concat(namesOf(w).map(function (t) { return ix.names[norm(t)] || []; })).forEach(function (l) {
      l.forEach(function (it) { if (seen.indexOf(it) < 0 && Vod.movieOk(it)) { seen.push(it); out.push({ it: it, kind: 'movie' }); } });
    });
    return out;
  }
  // The provider's copies of the movie wanted: the lists loaded (through the index), then its search unless quick.
  function onProvider(w, quick) {
    if (typeof Vod === 'undefined' || !Vod.allItems) return Promise.resolve(null);
    function pick(list) {
      var all = [];
      (list || []).forEach(function (x) {
        if (!x || x.kind !== 'movie' || !x.it) return;
        var n = titleOf(x.it.name), ids = {};
        if (x.it.tmdb || x.it.tmdb_id) ids.tmdb = String(x.it.tmdb || x.it.tmdb_id);
        // "Blade Runner 2049" with no year of its own: its last word read as one, so the whole name is tried too.
        if (sameMovie(w, { t: n.t, y: n.y || +x.it.year || 0, ids: ids }) || (n.y && sameMovie(w, { t: n.t + ' ' + n.y, y: +x.it.year || 0, ids: ids }))) all.push({ src: 'vod', item: x, title: n.t || x.it.name, year: n.y, q: qualityOf(x) });
      });
      if (!all.length) return null;
      all.sort(function (a, b) { return rank(b.q) - rank(a.q); });
      all[0].versions = all.length > 1 ? all : null;
      return all[0];
    }
    // The lists loaded, through the index (older Vod without movieItems: the whole list, as before).
    var local = Vod.movieItems ? index().then(function (ix) { return ix ? pick(candidates(ix, w)) : null; }) : Promise.resolve(pick(Vod.allItems()));
    return local.then(function (hit) {
      if (hit || quick || !Vod.findRemote) return hit;
      return namesOf(w).reduce(function (before, t) {
        return before.then(function (h) { return h || Vod.findRemote(t).then(pick, function () { return null; }); });
      }, Promise.resolve(null));
    });
  }

  /* Looks the movie up (once: kept KEEP, a miss MISS_KEEP), Plex, then Jellyfin, then the provider.
     quick (the look ahead): the provider's lists loaded only, not its search; a quick miss is asked again in full.
     Resolves to the hits: [{ src: 'plex' | 'jellyfin' | 'vod', … }]. */
  function lookUp(w, quick) {
    var now = Date.now(), k = found[w.key];
    if (k && (k.hits.length || !k.quick || quick) && now - k.at < (k.hits.length ? KEEP : MISS_KEEP)) return Promise.resolve(k.hits);
    if (asking[w.key]) return asking[w.key];
    var kit = typeof PlexKit !== 'undefined' ? PlexKit : {};
    var ask = Promise.all([onServers(kit.plex, w, 'plex'), onServers(kit.jellyfin, w, 'jellyfin'), onProvider(w, quick)].map(function (p) { return p.then(null, function () { return null; }); }))
      .then(function (r) {
        var hits = r.filter(Boolean);
        found[w.key] = { at: Date.now(), hits: hits, quick: !!quick };
        delete asking[w.key];
        Log.info('fromstart', hits.length ? w.t + (w.y ? ' (' + w.y + ')' : '') + ': found in ' + hits.map(function (h) { return h.src; }).join(', ') : w.t + ': not found to watch from the start');
        return hits;
      });
    asking[w.key] = ask;
    return ask;
  }

  // Plays a hit from the start: Plex or Jellyfin's own page, or the provider's Movies screen.
  function play(h) {
    Log.info('fromstart', 'Watching ' + h.title + ' from the start (' + h.src + ')');
    if (h.src === 'vod') { Vod.openItem({ it: h.item.it, kind: 'movie', fromStart: true }); return; }
    var page = h.src === 'plex' ? window.PlexPage : window.JellyPage;
    if (page && page.playKey) page.playKey(h.server, h.key, true).then(null, function (e) { U.toast((e && e.message) || T('That movie could not be played.')); });
  }
  // Where it is, under Watch from the start in the menu, and the offer's words (literals, for i18n-check).
  function fromWords(src) { return src === 'plex' ? T('From your Plex') : src === 'jellyfin' ? T('From your Jellyfin') : T('From your provider\'s movies'); }
  function inWords(src, x) { return src === 'plex' ? T('{x} is in your Plex too.', { x: x }) : src === 'jellyfin' ? T('{x} is in your Jellyfin too.', { x: x }) : T('{x} is in your provider\'s movies too.', { x: x }); }

  /* The offer: the movie's place in words, and Yellow to watch it from the start (with no colour buttons, where the
     menu row is). */
  function offer(h) {
    var colors = typeof Keymap !== 'undefined' && Keymap.colors && Keymap.colors();
    var msg = inWords(h.src, h.title) + (colors ? '' : '  ' + T('Watch from the start is in the channel menu.'));
    U.toast(msg, OFFER_MS, { kind: 'info', tag: 'fromstart', undo: function () { play(h); }, act: 'Watch from the start' });
  }

  /* The menus' items for this channel (views.js chanItems and the guide's programme menu, onnow.js): Watch from the
     start, for each place that has the movie on now (or the programme p given, when it's on now).  Only what's known
     already (a menu is drawn at once); an unknown title is looked up now and offered with a message when found. */
  function items(c, p) {
    if (!on()) return [];
    var w = wantOf(c, Date.now(), p);
    if (!w) return [];
    var k = found[w.key];
    if (!k || (k.quick && !k.hits.length)) { lookUp(w).then(function (hits) { if (hits.length) offer(hits[0]); }); return []; }
    var out = [];
    k.hits.forEach(function (h) {
      // A provider with the movie more than once: a row for each copy, best first, its quality beside where it is.
      (h.versions || [h]).forEach(function (v) {
        var more = h.versions ? copyWords(v, h.versions) : [];
        out.push({ tab: 'Channel', label: 'Watch from the start', sub: [fromWords(h.src)].concat(more).join('  ·  '), action: function () { play(v); } });
      });
    });
    return out;
  }

  /* A live channel started (player.js play).  After a few seconds on it, the movie on now is looked up, and offered
     from the start once if enough of it has gone by and enough is left. */
  function tuned(c) {
    clearTimeout(timer);
    if (!on() || !c) return;
    timer = setTimeout(function () {
      if (typeof Player === 'undefined' || Player.current !== c || !Player.live) return;
      var now = Date.now(), w = wantOf(c, now);
      if (!w) return;
      lookUp(w).then(function (hits) {
        var at = Date.now(), ok = Player.current === c && Player.live, okey = (c.k || c.id || c.n) + '|' + w.p.s;
        if (!hits.length || !ok || offered[okey] || at - w.p.s < MIN_IN || w.p.e - at < MIN_LEFT) return;
        offered[okey] = 1;
        offer(hits[0]);
      });
    }, WAIT);
  }
  /* Looking ahead (a minute after start, then every 10 minutes): the movies on now (movies.js list) looked up two
     at a time, so the menus have Watch from the start the first time they open.  Quick lookups only. */
  var AHEAD_MS = 10 * 60000;
  function ahead() {
    setTimeout(ahead, AHEAD_MS);
    if (!on() || typeof Movies === 'undefined' || !Movies.list) return;
    var now = Date.now(), todo = [];
    Movies.list().forEach(function (x) {
      if (!(x.p.s <= now && x.p.e > now)) return;
      var w = wantOf(x.c, now, x.p);
      if (w && !found[w.key] && !asking[w.key] && !todo.some(function (y) { return y.key === w.key; })) todo.push(w);
    });
    // One at a time with a breath between, so a long list of movies on now never keeps the TV busy.
    var at = 0;
    function next() { if (at < todo.length) lookUp(todo[at++], true).then(later, later); }
    function later() { setTimeout(next, 250); }
    next();
  }
  setTimeout(ahead, 60000);

  // Another channel or a movie starts: an offer still showing goes.
  function left() { clearTimeout(timer); if (typeof U !== 'undefined' && U.toastHide) U.toastHide('fromstart'); }

  return { tuned: tuned, left: left, items: items, lookUp: lookUp, _test: { qualityOf: qualityOf, copyWords: copyWords, onProvider: onProvider, guideIds: guideIds, ahead: ahead, titleOf: titleOf, sameMovie: sameMovie, norm: norm, wantOf: wantOf, idsOf: idsOf, found: found, offered: offered } };
})();
