/* The provider's movies and shows under their titles, and with their posters, in the Metadata language (Settings >
   Movies and shows > Movie and show titles, Movie and show posters; both off at first).  "EN - The Godfather (1972) [4K]" is shown as "EN - Kummisetä (1972) [4K]": only the
   title itself is changed, so the language, year and quality still tell versions apart.  it.name is never touched, as
   favorites, watched marks, categories, downloads and every match go by it.

   Titles are asked for as they come on screen, the newest first, and each answer (none, too) is kept on the TV for
   KEEP days.  With A to Z by the titles shown, a list that is opened is looked up behind it as well (TMDB only, not
   while something plays), so it is in order the next time: a list is never put in another order while it's open.

   shown(it, kind): the title to show, asked for when it isn't known; of(): the same, never asking.  cover(it, kind):
   the poster to show, the provider's (it.cover) until one in the language is known, or when there is none; shown() asks
   for it.  kind is 'movie' or 'series'. */
var VodTitles = (function () {
  'use strict';
  var KEY = 'vodtitles', KEEP = 60, MAX_KEPT = 8000, QUEUE = 40, BACK = 400, GAP = 200, PAUSE = 10 * 60000, TVDB_DAY = 400;
  var kept = null, loading = null, queue = [], queued = {}, busy = false, timer = null, saveT = null, tellT = null, pausedTill = 0, listeners = [], day = { d: 0, n: 0 };

  function today() { return Math.floor(Date.now() / 86400e3); }
  function wanted() { return typeof Store !== 'undefined' && Store.settings.vodTitles === 'local'; }
  function posters() { return typeof Store !== 'undefined' && Store.settings.vodPosters === 'local'; }
  function on(kind) { return (wanted() || posters()) && typeof Media !== 'undefined' && !!Media.metaWho && !!Media.metaWho(kind === 'series' ? 'show' : 'movie'); }
  function lang() { return MediaStore.preferences().language || 'en'; }
  // What the answers kept are for: another language or source starts again.
  function header() { return lang() + '|' + Media.metaWho('movie') + '|' + Media.metaWho('show'); }
  function keyOf(it, kind) { return (kind === 'series' ? 's|' : 'm|') + it.name + '|' + (it.year || ''); }

  /* ---------- what is kept on the TV: { h: header, m: { key: [title shown or '', day, poster or '' (not there: never asked for)] } } ---------- */
  function ready() {
    var h = header();
    if (kept && kept.h === h) return true;
    if (kept) { kept = { h: h, m: {} }; queue = []; queued = {}; save(); return true; }
    if (!loading) loading = Store.bigGet(KEY).catch(function () { return null; }).then(function (x) {
      loading = null; kept = { h: header(), m: {} };
      if (x && x.h === kept.h && x.m) { var t = today(); Object.keys(x.m).forEach(function (k) { if (t - x.m[k][1] < KEEP) kept.m[k] = x.m[k]; }); }
      tell('movie'); tell('series');
    });
    return false;
  }
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(function () {
      if (!kept) return;
      var ks = Object.keys(kept.m);
      ks.slice(0, Math.max(0, ks.length - MAX_KEPT)).forEach(function (k) { delete kept.m[k]; });   // the oldest first
      Promise.resolve(Store.bigSet(KEY, kept)).catch(function () {});
    }, 3000);
  }
  // Once for a screenful.
  var told = {};
  function tell(kind) {
    told[kind] = 1; clearTimeout(tellT);
    tellT = setTimeout(function () { var ks = Object.keys(told); told = {}; ks.forEach(function (k) { listeners.forEach(function (f) { try { f(k); } catch (e) {} }); }); }, 300);
  }

  /* ---------- the title in the name ---------- */
  function clean(it, kind) {
    var c = kind === 'series' ? Series.clean(it.name) : Vod.provTitle(it.name);
    return { t: c.t, y: String(it.year || c.y || '').slice(0, 4) };
  }
  // "EN - ", "|FR| ", "SE: " in front of a name, and its two letters.
  var FRONT = /^\s*[|\[(]?\s*([A-Z]{2,4})(?:-[A-Z]{2,3})?\s*[-|:\]\)\u2022\u00b7\u2502\u2503\u258e]\s+/;
  /* The provider's name with title in the place of its own (t, as clean() read it), or '' when it isn't there as
     written.  Looked for after the language in front, so "IT - It (2017)" keeps its IT. */
  function put(name, t, title) {
    name = String(name || '').replace(/\s+/g, ' ');
    if (!t || !title) return '';
    var m = FRONT.exec(name), at = name.indexOf(t, m ? m[0].length : 0);
    if (at < 0) at = name.indexOf(t);
    return at < 0 ? '' : name.slice(0, at) + title + name.slice(at + t.length);
  }
  // TheTVDB's "Shameless (2011)" and "The Office (US)" without what tells them apart.
  function bare(t) { return String(t || '').replace(/\s*\((?:[A-Z]{2,3}|(?:19|20)\d\d)\)\s*$/, ''); }
  function same(a, b) { return String(a || '').toLowerCase().replace(/[\s.,:;!?'’\-–]+/g, '') === String(b || '').toLowerCase().replace(/[\s.,:;!?'’\-–]+/g, ''); }
  /* The title of an answer when it is surely one in the viewer's language.  Without a translation the services give
     the film's own name, which is no better than the provider's ("The Godfather" over "Der Pate", "千と千尋の神隠し"
     over "Spirited Away"): the same as the original counts only for a film made in that language. */
  function titleOf(m) {
    if (!m || !m.title || (m.fallbackFields || []).indexOf('title') >= 0) return '';
    if (m.originalLanguage !== lang().slice(0, 2) && same(bare(m.title), bare(m.originalTitle))) return '';
    return String(m.title).slice(0, 200);
  }

  // The poster of an answer, when it's one in the viewer's language.
  function posterOf(m) {
    var l = m && m.posterIn;
    return l && String(l).slice(0, 2) === lang().slice(0, 2) && /^https:\/\//.test(m.poster || '') ? String(m.poster).replace('/t/p/w185/', '/t/p/w342/') : '';
  }

  /* ---------- asking ---------- */
  function want(it, kind, back) {
    if (!it || !it.name || it.ep || it.adult || !on(kind) || !ready()) return;
    var k = keyOf(it, kind);
    if (kept.m[k] && (back || !posters() || kept.m[k][2] !== undefined)) return;
    if (back && (Media.metaWho(kind === 'series' ? 'show' : 'movie') !== 'tmdb' || queue.length >= BACK)) return;
    var c = clean(it, kind);
    if (!c.t) return;
    // Versions of one title are one question; for a show the country in front too ("US - The Office", "UK - The Office").
    var cc = (FRONT.exec(it.name) || [])[1] || '';
    var j = kind + '|' + c.t.toLowerCase() + '|' + c.y + (kind === 'series' ? '|' + cc : ''), job = queued[j];
    if (job) { job.names[k] = it.name; if (back || !job.back) return; job.back = false; queue = queue.filter(function (x) { return x !== job; }); }
    else { job = queued[j] = { j: j, kind: kind, t: c.t, y: c.y, back: !!back, names: {}, cc: cc }; job.names[k] = it.name; }
    if (back) queue.push(job);
    else {
      queue.unshift(job);
      // Scrolled away long ago: asked again when it's back on screen.
      var n = 0; queue = queue.filter(function (x) { if (x.back || ++n <= QUEUE) return true; delete queued[x.j]; return false; });
    }
    if (!busy) { clearTimeout(timer); timer = setTimeout(pump, 250); }
  }
  // Nothing on screen waits and something plays: the rest can wait.
  function resting() { return !queue[0] || (queue[0].back && typeof Views !== 'undefined' && !!Views.full); }
  /* Asks for the next title, one at a time: every version of it in the list gets the answer, a miss too.  Stops for
     PAUSE when the service doesn't answer, and for the day past TVDB_DAY titles on TheTVDB. */
  function pump() {
    if (busy || !queue.length) return;
    if (Date.now() < pausedTill) { queue = []; queued = {}; return; }
    if (resting()) { clearTimeout(timer); timer = setTimeout(pump, 15000); return; }
    var job = queue.shift(), kind = job.kind, h = header();
    if (!on(kind) || !kept || kept.h !== h) { delete queued[job.j]; return pump(); }
    if (Media.metaWho(kind === 'series' ? 'show' : 'movie') === 'tvdb') {
      // TiviBro's own service answers for TheTVDB: so many a day from one TV.
      if (day.d !== today()) day = { d: today(), n: 0 };
      if (++day.n > TVDB_DAY) { queue = []; queued = {}; return; }
    }
    busy = true;
    // A whole list looked up for its order needs no pictures.
    var pic = posters() && !job.back;
    Media.titleOf(kind, job.t, job.y, job.cc, pic).then(function (r) {
      if (!kept || kept.h !== h) return;
      var t = titleOf(r && r.metadata), p = posterOf(r && r.metadata), hit = false;
      if (same(t, job.t)) t = '';
      Object.keys(job.names).forEach(function (k) { var s = put(job.names[k], job.t, t); kept.m[k] = pic ? [s, today(), p] : [s, today()]; if (s || (pic && p)) hit = true; });
      save(); if (hit) tell(kind);
    }, function (e) {
      pausedTill = Date.now() + PAUSE;
      if (typeof Log !== 'undefined') Log.warn('vod', 'Titles in your language paused: ' + (e && e.message || e));
    }).then(function () { delete queued[job.j]; busy = false; clearTimeout(timer); timer = setTimeout(pump, GAP); });
  }

  function of(it, kind) {
    if (!it) return '';
    var x = wanted() && it.name && !it.ep && on(kind) && ready() && kept.m[keyOf(it, kind)];
    return x && x[0] || String(it.name || '');
  }
  var broken = {};
  function cover(it, kind) {
    if (!it) return '';
    var x = posters() && it.name && !it.ep && on(kind) && ready() && kept.m[keyOf(it, kind)];
    return x && x[2] && !broken[x[2]] ? x[2] : it.cover || '';
  }
  // A picture that won't load: true when it was one of these, and the provider's is drawn in its place.
  function failed(url, it, kind) {
    if (!url || !it || url === it.cover || broken[url]) return false;
    broken[url] = 1; tell(kind); return true;
  }
  function shown(it, kind) { want(it, kind); return of(it, kind); }
  function byShown() { return wanted() && Store.settings.vodNameSort === 'shown'; }
  /* A list from A to Z, by the provider's titles or the ones shown (A to Z by); the ones not known yet are asked for
     behind it, and count by the provider's until then. */
  function byName(list, kind) {
    var by = byShown() && on(kind) && ready(), o = { sensitivity: 'base', numeric: true };
    var at = list.map(function (it) { return { it: it, n: by ? of(it, kind) : String(it.name) }; });
    at.sort(function (a, b) { return a.n.localeCompare(b.n, undefined, o); });
    at.forEach(function (x, i) { list[i] = x.it; });
    if (by) for (var i = 0; i < list.length && queue.length < BACK; i++) want(list[i], kind, true);
    return list;
  }

  return { shown: shown, of: of, cover: cover, failed: failed, byName: byName, on: on, onChange: function (f) { listeners.push(f); },
    // The setting changed: what's on screen is drawn again.
    changed: function () { pausedTill = 0; tell('movie'); tell('series'); },
    _test: { put: put, titleOf: titleOf, posterOf: posterOf, state: function () { return { kept: kept, queue: queue }; } } };
})();
