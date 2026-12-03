/* Posters from TheTVDB for the movies and shows a provider sends no picture for, or a broken one (discussion #248:
   a portal whose poster links mostly answer 404; issue #259).  Only titles on screen are asked about, a screenful
   in one ask to TiviBro's metadata relay (meta/worker.js /v1/posters, which keeps every answer at the edge), and
   each answer, a miss too, is kept on the TV for 30 days, so a title is asked about once a month at most.  At most
   DAY_MAX titles a day from one TV.  Off when Show details from / Movie details from is set to TMDB only.
   Metadata provided by TheTVDB.

   want(it, kind): this title has no picture to show (kind 'movie' or 'series').  When a poster is found, it.cover
   becomes it (it.artFill marks it) and onChange's listeners are told, to draw the title again. */
var ArtFill = (function () {
  var META = 'https://tivibro-meta.theboxmod.workers.dev', KEY = 'tivibro.artfill', DAY_KEY = 'tivibro.artfill.day';
  var KEEP = 30 * 86400e3, MAX_KEPT = 3000, DAY_MAX = 400, BATCH = 8, QUEUE = 24, WAIT = 400, PAUSE = 10 * 60000;
  var kept = null, queue = [], queued = {}, busy = false, timer = null, saveT = null, pausedTill = 0, listeners = [];

  // TheTVDB may answer: unless Settings chose TMDB only for this kind.
  function on(kind) {
    return typeof Media === 'undefined' || !Media.tvdbOn || !!Media.tvdbOn(kind === 'series' ? 'show' : 'movie');
  }
  // The name TheTVDB knows it by (no "EN - ", "[4K]", year), and its year: series.js cleans guide and provider names.
  function nameOf(it) {
    var c = typeof Series !== 'undefined' && Series.clean ? Series.clean(it.name) : { t: String(it.name || '').trim(), y: '' };
    return { t: c.t, y: String(it.year || c.y || '').slice(0, 4) };
  }
  function keyOf(kind, n) { return kind + '|' + n.t.toLowerCase() + '|' + n.y; }

  /* ---------- what is kept on the TV ---------- */
  function load() {
    if (kept) return kept;
    try { kept = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { kept = {}; }
    var now = Date.now();
    Object.keys(kept).forEach(function (k) { if (!Array.isArray(kept[k]) || now - kept[k][1] > KEEP) delete kept[k]; });
    return kept;
  }
  // Saved a moment after the last answer; the oldest go first past MAX_KEPT.
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(function () {
      var ks = Object.keys(kept);
      if (ks.length > MAX_KEPT) ks.sort(function (a, b) { return kept[a][1] - kept[b][1]; }).slice(0, ks.length - MAX_KEPT).forEach(function (k) { delete kept[k]; });
      try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch (e) {}
    }, 2000);
  }
  // Titles asked about today, so one TV can't ask about thousands.
  function today() {
    var d = new Date().toISOString().slice(0, 10), v = '';
    try { v = localStorage.getItem(DAY_KEY) || ''; } catch (e) {}
    var m = /^(\d{4}-\d\d-\d\d):(\d+)$/.exec(v);
    return { d: d, n: m && m[1] === d ? +m[2] : 0 };
  }
  function count(n) { var t = today(); try { localStorage.setItem(DAY_KEY, t.d + ':' + (t.n + n)); } catch (e) {} }

  /* ---------- asking ---------- */
  function use(it, url) {
    if (!url || it.cover === url) return;
    it.cover = url; it.artFill = url;
  }
  function want(it, kind) {
    if (!it || !it.name || it.ep || it.artFill || !on(kind)) return;
    var n = nameOf(it);
    if (!n.t) return;
    var k = keyOf(kind, n), hit = load()[k];
    if (hit) { use(it, hit[0]); return; }
    if (queued[k]) { queued[k].items.push(it); return; }
    // The newest on screen first; the oldest asks drop off past QUEUE (scrolled away).
    var job = queued[k] = { k: k, kind: kind, n: n, items: [it] };
    queue.unshift(job);
    queue.splice(QUEUE).forEach(function (j) { delete queued[j.k]; });
    clearTimeout(timer); timer = setTimeout(pump, WAIT);
  }
  // One ask: up to BATCH titles of one kind.
  function pump() {
    if (busy || !queue.length) return;
    if (Date.now() < pausedTill || today().n >= DAY_MAX) { queue.forEach(function (j) { delete queued[j.k]; }); queue = []; return; }
    var kind = queue[0].kind, jobs = queue.filter(function (j) { return j.kind === kind; }).slice(0, BATCH);
    queue = queue.filter(function (j) { return jobs.indexOf(j) < 0; });
    busy = true; count(jobs.length);
    var lang = typeof I18n !== 'undefined' && I18n.lang ? I18n.lang() : 'en';
    var url = META + '/v1/posters?type=' + (kind === 'series' ? 'series' : 'movie') + '&lang=' + encodeURIComponent(lang) +
      '&t=' + encodeURIComponent(JSON.stringify(jobs.map(function (j) { return [j.n.t, j.n.y]; })));
    U.getJSON(url, 15000).then(function (r) {
      var list = r && Array.isArray(r.posters) ? r.posters : [], found = 0, now = Date.now();
      jobs.forEach(function (j, i) {
        var p = /^https:\/\/artworks\.thetvdb\.com\//.test(String(list[i] || '')) ? list[i] : '';
        kept[j.k] = [p, now];
        if (p) { found++; j.items.forEach(function (it) { use(it, p); }); }
      });
      save();
      if (found) listeners.forEach(function (f) { try { f(kind); } catch (e) {} });
    }, function (e) {
      // The relay or TheTVDB is down: try again later, not on every tile.
      pausedTill = Date.now() + PAUSE;
      if (typeof Log !== 'undefined') Log.warn('artfill', 'TheTVDB posters paused: ' + (e && e.message || e));
    }).then(function () {
      jobs.forEach(function (j) { delete queued[j.k]; });
      busy = false; if (queue.length) setTimeout(pump, 350);
    });
  }

  return { want: want, onChange: function (f) { listeners.push(f); },
    _test: { nameOf: nameOf, pump: pump, reset: function () { kept = null; queue = []; queued = {}; busy = false; pausedTill = 0; } } };
})();
