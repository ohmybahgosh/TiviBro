/* Movies and Shows (Xtream VOD).  Lists are cached per playlist like live channels;
   details load only for the title you rest on.  Files play through the TV's own player,
   which seeks well and handles MKV/MP4 without any JS demuxing.

   Several playlists on: every playlist that is on and has movies or shows is loaded, one after the
   other, and shown together.  The categories list has a heading per playlist with its categories under
   it (Continue watching, My list and All stay on top, across all of them).  Another playlist's titles
   carry its id (it.pl) and their category ids get "<playlist id>:" in front; their keys for resume
   points, ✓ and My list ("pB:m123") are kept in that playlist's own edits by Store, as channel edits
   are.  Languages apply to all of them; hiding a category is kept by its own playlist.  With one
   playlist on, everything is as before (data[k] is that playlist's list itself). */
var Vod = (function () {
  'use strict';
  // A name, never translated (app/js/i18n.js); plain text where there's no I18n (unit tests).
  var RAW = function (s) { return typeof I18n !== 'undefined' ? I18n.raw(s) : s; };
  var T = function (s, v) { return typeof I18n !== 'undefined' ? I18n.t(s, v) : String(s).replace(/\{([a-z]+)\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); };
  var $ = U.$;
  var kind = 'movie', built = false, zone = 'items';
  var catsVL, itemsVL;
  var data = { movie: null, series: null };
  var raw = { movie: null, series: null };   // without the helper: the whole list, so a language change needs no reload
  var info = new Map();
  var episodes = null, series = null;      // drill-down into a show
  /* ---------- the show page (issue #110's P.S., like TiviMate's) ----------
     A show opens full screen: its backdrop and details at the top, its seasons as tabs, and the season's
     episodes as wide cards with their picture, progress and a ✓ when watched.  Up and Down move between the
     tabs and the cards, Left and Right along them, OK plays (or goes from a tab to its episodes), Hold OK has
     the episode's options and Back closes the show.  The season's episodes are itemsVL's items, so playing,
     the menu and Continue watching work as they did with the list. */
  var sp = null;        // { s: the show, rows: seasons, at: season index, zone: 'tabs'|'eps', loading }
  function seasonRows(eps) {
    var by = {}, order = [];
    eps.forEach(function (e) { if (!(e.season in by)) { by[e.season] = 0; order.push(e.season); } by[e.season]++; });
    return order.map(function (sn) { return { season: sn, name: +sn === 0 ? 'Specials' : 'Season ' + sn, count: by[sn] }; });
  }
  function seasonEps(sn) { return (episodes || []).filter(function (e) { return e.season === sn; }); }
  function pageBox() {
    var box = $('vodShow');
    if (!box) { box = U.el('div', 'shp-page'); box.id = 'vodShow'; $('viewVod').appendChild(box); }
    return box;
  }
  // Open the page on a show (loading, while its episodes come), or on an episode of the open one.
  function spStart(s) { sp = { s: s, rows: [], at: 0, zone: 'eps', loading: true }; $('viewVod').classList.add('show-on'); document.body.classList.add('vod-show-open'); spDraw(); }
  function showSeason(ep) {
    if (!episodes) return;
    if (!sp || sp.s !== series) sp = { s: series, rows: [], at: 0, zone: 'eps' };
    sp.loading = false; sp.rows = seasonRows(episodes);
    var sn = ep ? ep.season : sp.rows.length ? sp.rows[0].season : 0;
    sp.at = Math.max(0, sp.rows.findIndex(function (r) { return r.season === sn; }));
    var list = seasonEps(sn);
    itemsVL.setItems(list, Math.max(0, ep ? list.indexOf(ep) : 0));
    $('viewVod').classList.add('show-on'); document.body.classList.add('vod-show-open');
    spDraw();
  }
  function spClose() { var was = sp; sp = null; if (!was) return; var b = $('vodShow'); if (b) b.innerHTML = ''; if ($('viewVod')) $('viewVod').classList.remove('show-on'); document.body.classList.remove('vod-show-open'); }
  /* The show page's right side: the episode you're part-way through (where you stopped, with a line), else the
     next one, and the cast as names with their initials (the provider's, else TMDB's).  OK on that episode's card
     below resumes it. */
  function spSide(box, s, tv) {
    var side = U.el('div', 'shp-side'), r = resumeOf(idOf(s)), er = r && r.ep ? resumeOf(r.ep) : null;
    if (r && r.l) {
      var rs = U.el('div', 'shp-resume');
      rs.appendChild(U.el('small', '', er && er.dur ? T('Continue') : T('Up next')));
      rs.appendChild(U.el('b', '', er && er.dur ? T('{x}, stopped at {y}', { x: r.l, y: clockOf(er.pos) }) : r.l));
      if (er && er.dur) { var bar = U.el('i', 'shp-rbar'), f = U.el('b'); f.style.width = Math.min(100, Math.round(100 * er.pos / er.dur)) + '%'; bar.appendChild(f); rs.appendChild(bar); }
      side.appendChild(rs);
    }
    var cast = String(s.cast || (tv && tv.cast) || '').split(/\s*,\s*/).filter(Boolean).slice(0, 6);
    if (cast.length) {
      side.appendChild(U.el('small', 'shp-casth', T('Cast')));
      var row = U.el('div', 'shp-cast');
      cast.forEach(function (n) {
        var p = U.el('div', 'shp-person');
        p.appendChild(U.el('span', 'shp-face', n.split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('')));
        p.appendChild(U.el('span', 'shp-pname', RAW(n)));
        row.appendChild(p);
      });
      side.appendChild(row);
    }
    if (side.firstChild) box.appendChild(side);
  }
  // 42:10 or 1:02:10, for where you stopped.
  function clockOf(sec) { sec = Math.max(0, Math.floor(sec || 0)); var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), x = sec % 60; return (h ? h + ':' + U.pad(m) : m) + ':' + U.pad(x); }
  /* Draws a provider show's page: the backdrop, title, facts, buttons, the side with where you stopped and the cast,
     the seasons and their episodes. */
  function spDraw() {
    if (!sp) return;
    var box = pageBox(), s = sp.s, tv = typeof Series !== 'undefined' ? Series.show(s.name, s.year, 'strong') : null;
    box.innerHTML = '';
    var bd = (tv && (tv.backdropHd || tv.backdrop)) || s.cover || '';
    if (bd) { var b = U.el('div', 'shp-bd'); b.style.backgroundImage = 'url("' + String(bd).replace(/"/g, '%22') + '")'; box.appendChild(b); }
    box.appendChild(U.el('div', 'shp-fade'));
    var info = U.el('div', 'shp-info');
    info.appendChild(U.el('div', 'media-kicker', T('TV show')));
    info.appendChild(U.el('div', 'media-title', RAW(VodTitles.shown(s, 'series'))));
    var n = sp.rows.filter(function (r) { return +r.season !== 0; }).length;
    var facts = [s.year || (tv && tv.year), tv && tv.cert || '', n ? n === 1 ? T('1 season') : T('{n} seasons', { n: n }) : '', episodes && episodes.length ? T('{n} episodes', { n: episodes.length }) : '', stars(s.rating) || (tv && tv.rating ? '★ ' + tv.rating : ''), tv && tv.genre].filter(Boolean).join('   ·   ');
    if (facts) info.appendChild(U.el('div', 'media-facts', facts));
    var plot = plotOf(s.plot, tv);
    if (plot) info.appendChild(U.el('div', 'media-summary shp-plot', plot));
    var credit = U.tvdbCredit ? U.tvdbCredit(tv) : null; if (credit) info.appendChild(credit);
    // The show's trailer, like a movie's page: ▲ from the seasons, OK plays it.
    var trl = trailerOf(s);
    if (trl) { var tb = U.el('div', 'mmp-btn shp-trl' + (sp.zone === 'trl' ? ' sel' : ''), T('▶  Trailer')); tb.onclick = function () { watchTrailer(trl); }; info.appendChild(tb); }
    else if (sp.zone === 'trl') sp.zone = 'tabs';
    box.appendChild(info);
    spSide(box, s, tv);
    if (sp.loading) { box.appendChild(U.el('div', 'shp-empty', T('Loading episodes…'))); return; }
    if (!episodes || !episodes.length) { box.appendChild(U.el('div', 'shp-empty', T('This show has no episodes from the provider.'))); return; }
    // Season tabs: the picked one stays in view.
    var tabs = U.el('div', 'shp-tabs'), first = Math.max(0, Math.min(sp.at - 3, sp.rows.length - 7));
    sp.rows.slice(first, first + 7).forEach(function (r, i) {
      var t = U.el('div', 'shp-tab' + (first + i === sp.at ? ' on' : '') + (sp.zone === 'tabs' && first + i === sp.at ? ' sel' : ''), T(r.name));
      t.onclick = function () { spSeason(first + i); sp.zone = 'eps'; spDraw(); };
      tabs.appendChild(t);
    });
    if (first > 0) tabs.insertBefore(U.el('div', 'shp-more', '‹'), tabs.firstChild);
    if (first + 7 < sp.rows.length) tabs.appendChild(U.el('div', 'shp-more', '›'));
    box.appendChild(tabs);
    // The season's episodes as cards, the focused one in view, only those near it drawn.
    var list = itemsVL.items, sel = itemsVL.sel, track = U.el('div', 'shp-track'), from = Math.max(0, sel - 2), to = Math.min(list.length, from + 8);
    var shown = tv;
    for (var i = from; i < to; i++) (function (e, i) {
      var id = idOf(e), r = resumeOf(id), w = isWatched(id), te = shown ? Series.episode(shown, e.season, e.num) : null;
      var spoil = !!(Store.settings.noSpoilers && !w && !r);
      var pic = spoil ? s.cover : (e.cover && e.cover !== s.cover ? e.cover : (te && te.still) || e.cover || s.cover);
      var c = U.el('div', 'shp-card' + (sp.zone === 'eps' && i === sel ? ' sel' : '')), art = U.el('div', 'shp-art');
      if (pic) { var img = U.el('img', 'shp-pic' + (pic === s.cover ? ' cover' : '')); img.decoding = 'async'; img.src = pic; img.onerror = function () { if (!Net.retryImage(this, true)) this.remove(); }; art.appendChild(img); }
      art.appendChild(U.el('span', 'shp-num', 'E' + (e.num || '?')));
      if (w && !r) art.appendChild(U.el('span', 'shp-done', '✓'));
      if (r && r.dur) { var bar = U.el('div', 'shp-bar'), fill = U.el('i'); fill.style.width = Math.min(100, Math.round(100 * r.pos / r.dur)) + '%'; bar.appendChild(fill); art.appendChild(bar); }
      c.appendChild(art);
      // The provider's own title always; TMDB's only once you've watched it, with Hide spoilers on.
      var t = e.label.replace(/^S\d+ E[\d?]+\s*/, '').trim() || (!spoil && te && te.t) || '';
      c.appendChild(U.el('div', 'shp-name', t || T('Episode {n}', { n: e.num || '?' })));
      var sub = [niceDur(e.dur), te && te.air ? new Date(te.air + 'T12:00:00').toLocaleDateString(U.loc ? U.loc() : undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : ''].filter(Boolean).join('   ·   ');
      if (sub) c.appendChild(U.el('div', 'shp-sub', sub));
      c.onclick = function () { sp.zone = 'eps'; itemsVL.setItems(list, i); onItem(); play(e, false); };
      track.appendChild(c);
    })(list[i], i);
    box.appendChild(track);
    // The focused episode's summary under the cards.
    var cur = itemsVL.current();
    if (cur && sp.zone === 'eps') {
      var cte = shown ? Series.episode(shown, cur.season, cur.num) : null, cspoil = !!(Store.settings.noSpoilers && !isWatched(idOf(cur)) && !resumeOf(idOf(cur)));
      var cp = cspoil ? 'Summary hidden until you watch it (Hide spoilers is on).' : plotOf(cur.plotEp, cte);
      var foot = U.el('div', 'shp-foot');
      foot.appendChild(U.el('b', '', 'S' + cur.season + ' E' + (cur.num || '?') + '   '));
      foot.appendChild(document.createTextNode(cp || whereOf(cur) || ''));
      box.appendChild(foot);
    }
    box.appendChild(U.el('div', 'shp-pos', T('{n} of {y}', { n: sel + 1, y: list.length }) + '   ·   ' + (sp.rows[sp.at] ? T(sp.rows[sp.at].name) : '')));
  }
  function spSeason(i) {
    if (!sp || !sp.rows[i]) return;
    sp.at = i;
    var list = seasonEps(sp.rows[i].season), r = E().resume, at = 0;
    // On the season's next episode to watch, as the show opens on.
    for (var j = list.length - 1; j >= 0; j--) { var x = r[idOf(list[j])]; if (x && !finished(x.pos, x.dur)) { at = j; break; } if (x || isWatched(idOf(list[j]))) { at = Math.min(j + 1, list.length - 1); break; } }
    itemsVL.setItems(list, at); onItem();
  }
  // Remote buttons on a provider show's page: the trailer, the seasons, the episodes, and Back to where it came from.
  function spKeys(a) {
    if (a === 'back') { closeSeries(); if (showFromHome) toHome(); return true; }
    if (a === 'green') { if (homeOn()) toHome(); else Views.switchTab('guide'); return true; }
    if (a === 'blue') { Views.switchTab('settings'); return true; }
    if (!sp || sp.loading || !episodes || !episodes.length) return true;
    if (sp.zone === 'trl') {
      if (a === 'down') sp.zone = 'tabs';
      else if (a === 'ok') { watchTrailer(trailerOf(sp.s)); return true; }
    } else if (sp.zone === 'tabs') {
      if (a === 'up' && trailerOf(sp.s)) sp.zone = 'trl';
      else if (a === 'left' && sp.at > 0) spSeason(sp.at - 1);
      else if (a === 'right' && sp.at < sp.rows.length - 1) spSeason(sp.at + 1);
      else if (a === 'down' || a === 'ok') sp.zone = 'eps';
    } else {
      var n = itemsVL.items.length, i = itemsVL.sel;
      if (a === 'left') { if (i > 0) { itemsVL.setItems(itemsVL.items, i - 1); onItem(); } }
      else if (a === 'right') { if (i < n - 1) { itemsVL.setItems(itemsVL.items, i + 1); onItem(); } }
      else if (a === 'chup' || a === 'chdown') { itemsVL.setItems(itemsVL.items, Math.max(0, Math.min(n - 1, i + (a === 'chup' ? -5 : 5)))); onItem(); }
      else if (a === 'up') sp.zone = 'tabs';
      else if (a === 'ok') { var it = itemsVL.current(); if (it) play(it, false); }
      else if (a === 'red' || a === 'hold' || a === 'info') { itemMenu(itemsVL.current()); return true; }
      else if (a === 'yellow') { quickMark(itemsVL.current()); return true; }
    }
    spDraw(); hints();
    return true;
  }
  var homeMode = false, showFromHome = false, opens = 0;   // the home with poster shelves (vodhome.js) is on screen; a show was opened from it
  var playingMeta = null;

  var CW = '_cw', MY = '_my', ALL = '_all', LANGS = '_langs', NEW = '_new', WATCHED = '_watched';

  function E() { return Store.edits; }
  function pre(it) { return it && it.pl ? it.pl + ':' : ''; }
  function key(it) { return pre(it) + (kind === 'series' && !it.ep ? 's' : 'm') + it.id; }
  function resumeOf(id) { return E().resume[id]; }
  function idOf(it) { return it.ep ? pre(it) + 'e' + it.id : key(it); }
  /* The playlist a title is from.  The first playlist that offers its kind carries nothing (it.pl), so its titles
     keep their resume and watched keys; that is the default playlist only when the default has movies and shows.
     Issue #323: an M3U list with none as the default and an Xtream list beside it, every title was asked of the M3U
     list and played a black screen. */
  function plOf(it, k) { return (it && it.pl && Store.byId && Store.byId(it.pl)) || firstPl(k || (it && it.ep ? 'series' : kind)); }
  // The first playlist in use that offers this kind (movie or series), as load() lists them; else the default.
  function firstPl(k) { var l = k === 'movie' || k === 'series' ? sources(k) : []; return l[0] || Store.playlist; }
  /* Watched: a movie or episode played to its last minute (or marked) keeps a ✓, so a finished one never
     looks like one never started.  id -> 1, in the playlist's edits beside resume, so backups carry it. */
  function seen() { var e = E(); if (!e.watched || typeof e.watched !== 'object') e.watched = {}; return e.watched; }
  function isWatched(id) { return !!seen()[id]; }
  // Watched at 90% (Plex and Jellyfin's default, so a movie stopped at its credits counts), or in a short
  // clip's last minute.  The one rule for the ✓, Continue watching and where a show opens.
  function finished(pos, dur) { return (U.isWatchedAt || function (p, d) { return d > 0 && (p >= d * 0.9 || p > d - 60); })(pos, dur); }
  // Where playback stopped: finished is watched, part-way is a place to resume, the first 30 s is nothing.
  // True when this made it watched (it wasn't before): Trakt hears of it once (toTrakt).
  function done(id, pos, dur) {
    if (!(dur > 60) || (Store.incognito && Store.incognito())) return false;      // incognito: no resume point or watched mark
    var r = E().resume;
    if (finished(pos, dur)) { var was = isWatched(id); delete r[id]; seen()[id] = Date.now(); return !was; }
    if (pos > 30) r[id] = { pos: pos, dur: dur, at: Date.now() };
    return false;
  }
  /* Watched or not on Trakt too (issue #401: the provider's Movies and Shows never reached it), signed in and with
     Settings > Online services > Trakt sending watched (trakt.js).  By TMDB id, never the title, so a provider's
     Portuguese or German names don't matter: a movie's from the provider's details, else TMDB by its name and year;
     a show's from its details or TMDB (as for its trailer, showTmdbId).  Nothing is sent without one. */
  function toTrakt(it, on, show) {
    if (!it || typeof Trakt === 'undefined' || !Trakt.markMovie || !Trakt.connected || !Trakt.connected()) return;
    if (!it.ep) {
      movieTmdb(it).then(function (t) {
        if (t || !Media.guideLookup || !MediaStore.tmdbToken()) return t;
        // None from the provider: TMDB by the movie's name and year, sure matches only ('strong').
        var c = provTitle(it.name);
        return Media.guideLookup(c.t, it.year || c.y, 'strong').then(function (r) { var m = /^tmdb:([0-9]+)$/.exec(String(r && r.metadata && r.metadata.id || '')); return m ? m[1] : ''; }, function () { return ''; });
      }).then(function (t) { if (t) Trakt.markMovie('tmdb:' + t, on); else Log.info('trakt', 'Not sent to Trakt: no TMDB id for the movie "' + it.name + '"'); }, function () {});
      return;
    }
    if (!show || it.season == null || !(+it.num)) return;
    showTmdbId(show).then(function (id) {
      var m = /^tmdb:tv:([0-9]+)$/.exec(String(id || ''));
      if (m) Trakt.markEpisodes(id, [[+it.season, +it.num]], on); else Log.info('trakt', 'Not sent to Trakt: no TMDB id for the show "' + show.name + '"');
    }, function () {});
  }
  // Marks carry when they were made (older ones are 1), so the Watched shelf can show the newest first.
  function mark(id, on) { delete E().resume[id]; if (on) seen()[id] = Date.now(); else delete seen()[id]; Store.saveEdits(); }
  /* A show remembers the episode you're on, for Continue watching and its row: the one you stopped in,
     or the next one once that's finished.  pos/dur only keep it in Continue watching; ep and l are what shows. */
  function markShow(k, it, eps) {
    if (Store.incognito && Store.incognito()) return;
    var i = eps ? eps.indexOf(it) : -1, cur = !E().resume['e' + it.id] && isWatched('e' + it.id) && i >= 0 && eps[i + 1] ? eps[i + 1] : it;
    E().resume[k] = { pos: 61, dur: 1e6, at: Date.now(), ep: idOf(cur), l: 'S' + cur.season + ' E' + (cur.num || '?') };
    // The shows watched, and when last, for the Watched shelf: it keeps a show taken off Continue watching.
    var sw = E().showsWatched || (E().showsWatched = {}); sw[k] = Date.now();
  }
  // A show opens on the episode after the last one watched or started, or on the one in progress.
  function openAt(eps) {
    var res = E().resume;
    for (var i = eps.length - 1; i >= 0; i--) {
      var id = idOf(eps[i]), x = res[id];
      if (x && !finished(x.pos, x.dur)) return i;
      if (x || isWatched(id)) return Math.min(i + 1, eps.length - 1);
    }
    return 0;
  }

  /* Lists.  The full list (every language) is cached per playlist; only what is shown stays in memory,
     so a 160,000-title library with a dozen languages costs the TV what one language does.  On a TV the
     helper downloads and slims the provider's list (service/vod.js), so the app never parses the
     provider's full answer; without the helper (a browser) the app does it itself. */
  function cacheKey(k, p) { return 'vod:' + (p || Store.playlist).id + ':' + k; }
  // On a TV the helper keeps the full lists on the TV's storage and answers with what shows (issue #18:
  // a full list didn't fit an old TV's browser storage).  In a browser the app keeps them itself.
  function helped(p) { p = p || Store.playlist; return !!(Net.active && Net.port && Net.info && Net.info.vod >= 2 && p && (p.type === 'xtream' || p.type === 'stalker' || Source.m3uVod(p))); }
  // The playlists in use that have this kind (the first one first).
  function sources(k) { var ls = Store.loaded ? Store.loaded() : [Store.playlist]; return ls.filter(function (p) { return offeredBy(p).indexOf(k) >= 0; }); }
  var asking = { movie: null, series: null }, sets = { movie: {}, series: {} }, gen = 0;
  /* Several playlists: at most this many titles of one kind in memory together (the first playlist's
     always load, as before); fewer on a TV with 1 GB, or memory-safe after closing while playing. */
  function vodMax() { return window.Player && Player.memSafe ? 60000 : 200000; }
  /* A big portal's titles held in memory while browsing by category.  Less than vodMax on a 1 GB TV (issue #266: it
     closed with 130 MB free while folders read on during playback): a category let go comes back from the TV's
     storage (saveNow), not from the portal. */
  function browseMax() { return window.Player && Player.memSafe ? 30000 : vodMax(); }
  /* Loads a kind's titles (movies or shows) from every playlist that has them, taken in order (asked for all at once
     unless the TV is short of memory).  again: read again. */
  function load(k, again) {
    if (data[k] && !again) return Promise.resolve(data[k]);
    if (asking[k] && !again) return asking[k];
    var g = gen;                                  // reset() meanwhile (a playlist added or taken out): load again
    var list = sources(k);
    if (!list.length) list = [Store.playlist];
    /* One after the other on a TV short of memory: two big lists at once could run it out.  Elsewhere every playlist's
       list is asked for at once and taken in order (discussion #36: two playlists' movies took 16 s on a 2 GB TV, the
       second only asked once the first had come, as each provider answered in 4 to 8 s). */
    var chain = Promise.resolve(), got = {}, held = 0, cap = vodMax();
    var early = list.length > 1 && !(window.Player && Player.memSafe) ? list.map(function (p) { var q = loadOne(k, p, again); q.catch(function () {}); return q; }) : null;
    list.forEach(function (p, n) {
      chain = chain.then(function () {
        // Another playlist's list only while all of them together stay under vodMax() titles.
        if (n && held >= cap) { Log.warn('vod', 'Left out the ' + (k === 'series' ? 'shows' : 'movies') + ' of ' + (p.name || 'another playlist') + ': ' + held + ' titles are already in memory (at most ' + cap + ' on this TV)'); return; }
        return (early ? early[n] : loadOne(k, p, again)).then(function (d) {
          if (n && held + d.items.length > cap) { Log.warn('vod', 'Left out the ' + d.items.length + ' ' + (k === 'series' ? 'shows' : 'movies') + ' of ' + (p.name || 'another playlist') + ': with them ' + (held + d.items.length) + ' titles would be in memory (at most ' + cap + ')'); U.toast('Not every playlist\'s ' + (k === 'series' ? 'shows are' : 'movies are') + ' shown: together they are too many for this TV.', 7000); return; }
          held += d.items.length; got[p.id] = d;
          if (list.length > 1) Log.info('vod', (p.name || 'Playlist') + ': ' + d.items.length + ' ' + (k === 'series' ? 'shows' : 'movies') + ' (' + held + ' in all)');
        }, function (e) { if (!n) throw e; Log.warn('vod', 'The ' + (k === 'series' ? 'shows' : 'movies') + ' of ' + (p.name || 'another playlist') + ' did not load: ' + (e && e.message || e)); });
      });
    });
    var job = asking[k] = chain.then(function () {
      if (asking[k] === job) asking[k] = null;
      if (g !== gen) return load(k);
      sets[k] = got;
      return (data[k] = merge(k, list.filter(function (p) { return got[p.id]; })));
    }, function (e) { if (asking[k] === job) asking[k] = null; throw e; });
    return job;
  }
  /* The lists of several playlists as one: the others' titles marked with their playlist (it.pl) and
     their categories' ids prefixed, so the same category id from two providers stays two categories. */
  function merge(k, list) {
    if (list.length < 2) return list.length ? sets[k][list[0].id] : null;
    var out = { at: 0, cats: [], items: [], langs: {}, keep: {}, total: 0, adultCat: {}, multi: true }, anyAll = false;
    list.forEach(function (p, n) {
      var d = sets[k][p.id], pfx = n ? p.id + ':' : '';
      out.at = Math.max(out.at, d.at || 0); out.total += +d.total || d.items.length;
      d.cats.forEach(function (c) { out.cats.push({ id: pfx + c.id, name: c.name, pl: n ? p.id : '' }); });
      if (d.adultCat) for (var a in d.adultCat) out.adultCat[pfx + a] = d.adultCat[a];
      for (var l in d.langs || {}) out.langs[l] = (out.langs[l] || 0) + d.langs[l];
      if (!d.keep) anyAll = true; else for (var q in d.keep) out.keep[q] = d.keep[q];
      d.items.forEach(function (it) {
        if (n && it.pl !== p.id) { it.pl = p.id; it.cat = pfx + it.cat; }
        out.items.push(it);
      });
    });
    if (anyAll) out.keep = null;
    return out;
  }
  /* Loads one playlist's movies or shows: from the helper's copy or the provider, a big portal by category, and keeps
     it for this session.  again: read again even if kept. */
  function loadOne(k, p, again) {
    var old = sets[k][p.id];
    if (old && !again) return Promise.resolve(old);
    if (old && old.browse) return Promise.resolve(old);          // a big portal browsed by category stays so
    var rk = raw[k] && raw[k][p.id];
    if (rk && again) return Promise.resolve(view(k, rk, p));
    // A Stalker portal: how big first.  Over BIG titles it's browsed by category, not read whole (issue #118).
    if (p.type === 'stalker' && helped(p) && sources(k).length <= 1) {
      /* The playlist loaded again (at the start when it's due, on its schedule): the categories read so far stay, and
         only the portal's category list and newest titles are read again (discussion #248: each of those reloads threw
         every folder read away, so after an update, a restart with the playlist due, all of them were scanned again).
         Reload movies and shows (hard) starts over. */
      var fresh = wantFresh(k, p), hard = wantHard(k, p), hk = k + ':' + p.id, had = heldBrowse[hk];
      if (had && !hard && Source.sig(had.p) === Source.sig(p)) { had.p = p; if (fresh) refreshBrowse(k, p, had, 20000); return Promise.resolve(had); }
      delete heldBrowse[hk];
      return (hard ? Promise.resolve(null) : Store.bigGet(browseKey(k, p)).catch(function () { return null; })).then(function (c) {
        var kept = keptBrowse(k, p, c);
        if (kept) {
          heldBrowse[hk] = kept;
          if (kept.stale || fresh) refreshBrowse(k, p, kept, fresh ? 20000 : 60000);
          if (Object.keys(kept.dirty).length) saveBrowse(k, kept);            // an older copy, written the new way
          loadKept(k, kept);
          return kept;
        }
        if (Store.bigDrop) Store.bigDrop(browseKey(k, p) + ':c:');               // categories of a copy too old, or another login's
        return U.getJSON(Source.api(p, 'count', '&kind=' + k), 30000).then(function (j) {
          var n = +(j && j.total) || 0;
          return n > bigPortal() ? browse(k, p, n).then(function (d) { heldBrowse[hk] = d; saveBrowse(k, d); return d; }) : full();
        }, function () { return full(); });
      });
    }
    return full().catch(function (e) { return byCategory(k, p, e); });
    /* Loads a playlist's movies or shows whole: through the helper (which keeps them), or here when the helper has
       none, then makes them into the list. */
    function full() {
    if (helped(p)) {
      return fromHelper(k, p).then(function (d) {
        /* None at all from the helper (before any filter): get the list here once instead, as without the helper.
           A helper that kept an empty list from a provider's outage showed "Nothing" for days (issue #110; the idea
           and a tested patch came from abada89).  A list hidden by filters (total > 0) is left alone. */
        if (!Source.m3uVod(p) && !(+d.total) && !d.items.length) {
          Log.warn('vod', 'The helper has no ' + (k === 'series' ? 'shows' : 'movies') + ' for this playlist; loading the list here');
          return own(k, p, true).then(function (o) { return o && o.items && o.items.length ? o : d; }, function () { return d; });
        }
        Store.idbSet(cacheKey(k, p), null);         // an older copy in the browser's storage: not needed now
        return d;
      }, function (e) {
        if (Source.m3uVod(p)) throw e;               // an M3U list's library lives with the helper only
        if (p.type === 'stalker') throw e;           // a portal's titles come through the helper anyway (issue #118)
        Log.warn('vod', 'The helper could not give the ' + (k === 'series' ? 'show' : 'movie') + ' list (' + (e && e.message || e) + '), loading it here');
        return own(k, p);
      });
    }
    if (Source.m3uVod(p)) return Promise.reject(new Error('Movies and shows from an M3U list need the network helper.'));
    return own(k, p);
    }
  }
  /* An Xtream provider that won't send its whole movie or show list (issue #485: its server cut the connection about
     five seconds into get_vod_streams while the channels loaded, and another app that reads a category at a time
     played them): its categories, each read when it's opened (browseCat), as a big portal's.  Not kept (noKeep): the
     next start tries the whole list again.  The first error stands when the categories can't be read either. */
  function byCategory(k, p, first) {
    if (p.type !== 'xtream' || Source.m3uVod(p)) return Promise.reject(first);
    return Source.vodCats(k, p).then(function (list) {
      var cats = (list || []).map(function (x) { return { id: String(x.category_id), name: x.category_name || 'Other' }; });
      if (!cats.length) throw first;
      Log.warn('vod', 'The provider did not send its whole ' + (k === 'series' ? 'show' : 'movie') + ' list (' + (first && first.message || first) + '): ' + cats.length + ' categories, each read when opened');
      var adultCat = {}; cats.forEach(function (c) { if (VodView.ADULT.test(c.name)) adultCat[c.id] = 1; });
      return { browse: true, noKeep: true, p: p, at: Date.now(), cats: cats, items: [], recent: [], langs: {}, keep: null, total: 0, adultCat: adultCat, catItems: {}, catOrder: [], catNext: {}, catAll: {}, disk: {}, diskOrder: [], dirty: {}, catsV: CATS_V };
    }, function () { throw first; });
  }
  /* ---------- a big portal, browsed by category (issue #118) ----------
     A Stalker portal sends a dozen titles a page: 233,000 shows would take hours to read and more memory than a
     TV has.  So, as other players do: its categories at once, the newest titles (Recently added, the home),
     and a category's titles when you open it (its newest CAT_MAX), kept while you browse. */
  var RECENT_MAX = 300, CAT_MAX = 2000;
  function bigPortal() { return +Store.settings.portalBrowseOver || (window.Player && Player.memSafe ? 20000 : 40000); }   // the setting: tests only
  function browse(k, p, total) {
    var action = k === 'series' ? 'get_series' : 'get_vod_streams';
    Log.info('vod', 'A big portal: ' + total + ' ' + (k === 'series' ? 'shows' : 'movies') + ', so they are browsed by category');
    var stop = watchPortal(k, p);
    return Promise.all([Source.vodCats(k, p), U.getJSON(Source.api(p, action, '&max=' + RECENT_MAX), 10 * 60000)]).then(function (r) {
      stop();
      var cats = (r[0] || []).map(function (x) { return { id: String(x.category_id), name: x.category_name || 'Other' }; });
      var adultCat = {}; cats.forEach(function (c) { if (VodView.ADULT.test(c.name)) adultCat[c.id] = 1; });
      var items = rowsOf(k, r[1] || [], adultCat);
      return { browse: true, p: p, at: Date.now(), cats: cats, items: items, recent: items.slice(), langs: {}, keep: null, total: total, adultCat: adultCat, catItems: {}, catOrder: [], catNext: {}, catAll: {}, disk: {}, diskOrder: [], dirty: {}, catsV: CATS_V };
    }, function (e) { stop(); throw e; });
  }
  /* A big portal kept on the TV (issue #118: "after the update all movies and series scanning again"; discussion #248:
     "after update again old scanning lost").  Two parts:
       - its main record (browseKey): the categories, the newest titles, and an index of the categories read, disk
         ({ category: titles }) and diskOrder (opened longest ago first), with where each one's reading had got to;
       - each category read, in a record of its own (catKey), written only when it changed.
     Before, one record held the categories read last up to 12,000 titles on a 1 GB TV, so one folder of 18,000 pushed
     all the others out and they were scanned again after every restart.  Now up to diskMax() titles stay, the category
     opened longest ago going first, and only what changed is turned into text (a category, not the whole copy).
     Used again for a month; past the playlist's refresh (a day when it has none) its categories and newest titles are
     read again behind it.  Another login, or Reload movies and shows, starts over. */
  function browseKey(k, p) { return 'vodbrowse:' + String(p.id).replace(/[^A-Za-z0-9_-]/g, '') + ':' + k; }
  // A category's own record: its id as is when it's plain and short, else shortened with a hash (the helper's keys are plain).
  function catKey(k, p, cid) {
    var s = String(cid), safe = s.replace(/[^A-Za-z0-9_-]/g, '_');
    if (safe !== s || safe.length > 24) {
      var h = 0;
      for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
      safe = safe.slice(0, 12) + '_' + (h >>> 0).toString(36);
    }
    return browseKey(k, p) + ':c:' + safe;
  }
  function browseAge(p) { var h = +p.plRefresh; return (h > 0 ? h : 24) * 3600e3; }
  var BROWSE_KEEP = 30 * 24 * 3600e3, KEEP_V = 2;
  /* What a category list is made of, as TiviBro reads it now: 2 has a portal's folders (discussion #248).  A copy kept
     with an older one is read again behind it as a stale one is, even when it's young: else the folders a new version
     brings didn't show until the copy was a day old. */
  var CATS_V = 2;
  /* A big portal's lists in memory, by kind and playlist, kept through a reload of the playlist (loadOne): only a
     reset for another reason (a playlist added or taken out) lets them go. */
  var heldBrowse = {};
  /* The copy from the TV, ready to browse: the newest titles at once, the categories read later (loadKept).  A copy
     from before (v 1) still holds its categories itself: they're taken in, and written each on its own at the next save. */
  function keptBrowse(k, p, c) {
    if (!c || (c.v !== 1 && c.v !== KEEP_V) || c.sig !== Source.sig(p) || !Array.isArray(c.cats) || !(Date.now() - c.at < BROWSE_KEEP)) return null;
    var d = { browse: true, p: p, at: c.at, cats: c.cats, items: (c.recent || []).slice(), recent: c.recent || [], langs: {}, keep: null, total: c.total, adultCat: c.adultCat || {},
      catItems: {}, catOrder: [], catNext: c.catNext || {}, catAll: c.catAll || {}, disk: c.disk || {}, diskOrder: (c.diskOrder || []).slice(), dirty: {},
      catsV: c.catsV || 1, stale: !(Date.now() - c.at < browseAge(p)) || c.catsV !== CATS_V };
    if (c.v === 1) (c.catOrder || []).forEach(function (cid) {
      var l = c.catItems && c.catItems[cid];
      if (Array.isArray(l)) { d.catItems[cid] = l; d.catOrder.push(cid); d.dirty[cid] = 1; addItems(d, l); }
    });
    Log.info('vod', 'A big portal: its ' + (k === 'series' ? 'shows' : 'movies') + ' as kept on the TV (' + Math.round((Date.now() - c.at) / 60000) + ' min old, ' + d.diskOrder.length + ' categories read), no new read');
    return d;
  }
  /* A stale copy's categories and newest titles, read again a while after it's shown (so the start isn't slowed), and
     put into it: new titles come in, the categories read before stay as they were. */
  function refreshBrowse(k, p, d, wait) {
    d.stale = false;
    setTimeout(function () {
      browse(k, p, d.total).then(function (f) {
        var have = haveOf(d), add = [];
        d.cats = f.cats; d.adultCat = f.adultCat; d.recent = f.recent; d.at = f.at; d.catsV = CATS_V;
        f.recent.forEach(function (it) { if (!have[it.id]) { have[it.id] = 1; add.push(it); } });
        d.items = add.concat(d.items); d.haveLen = d.items.length;
        saveBrowse(k, d);
        catsChanged(d, k);
        Log.info('vod', 'A big portal: its ' + (k === 'series' ? 'shows' : 'movies') + ' categories and newest titles read again');
      }, function (e) { Log.warn('vod', 'A big portal: reading its categories again failed: ' + (e && e.message || e)); });
    }, wait == null ? 60000 : wait);
  }
  /* How many titles of the kept categories come back into memory by themselves after a start (the ones opened last),
     so Search, My list and Continue watching find them as before; the others are read from the TV when opened. */
  function keepMax(d) { return d.keepMax || (window.Player && Player.memSafe ? 12000 : 40000); }
  /* How many titles stay on the TV's storage, all categories together: about 30 MB on a 1 GB TV.  A save the TV
     refuses halves it (saveNow). */
  function diskMax(d) { return d.diskMax || (window.Player && Player.memSafe ? 100000 : 300000); }
  // A category read from the TV's storage: its titles, or null when its record is gone or isn't this category's.
  function fromDisk(d, k, cid) {
    if (d.disk[cid] === 0) return Promise.resolve([]);                  // found empty: no record of its own
    return Promise.resolve(Store.bigGet(catKey(k, d.p, cid))).then(function (r) {
      return r && String(r.cid) === String(cid) && Array.isArray(r.items) ? r.items : null;
    }, function () { return null; });
  }
  // The categories kept, back into memory a few seconds after the start, opened last first, up to keepMax titles.
  function loadKept(k, d) {
    var order = d.diskOrder.slice().reverse(), n = 0, max = keepMax(d), g = gen;
    setTimeout(function next() {
      if (g !== gen && heldBrowse[k + ':' + d.p.id] !== d) return;              // let go meanwhile
      var cid = order.shift();
      if (cid == null || n >= max) return catsChanged(d, k);
      if (d.catItems[cid] !== undefined || d.disk[cid] == null) return next();
      if (d.reading) return setTimeout(next, 1000);                       // a category asked for goes first
      fromDisk(d, k, cid).then(function (items) {
        if (items && d.catItems[cid] === undefined) { d.catItems[cid] = items; d.catOrder.unshift(cid); addItems(d, items); n += items.length; }
        else if (!items) delete d.disk[cid];
        setTimeout(next, 0);
      });
    }, 5000);
  }
  // The category list again, its counts with it, staying on the category you're on.
  function catsChanged(d, k) {
    if (kind !== k || data[k] !== d || !catsVL) return;
    var c = catsVL.current(), cl = catList();
    catsVL.setItems(cl, Math.max(0, cl.findIndex(function (x) { return c && x.id === c.id; })));
  }
  /* A category opened: last in both orders (memory's and the TV's), so it's the last to be let go.  True when that
     changed something to save. */
  function touch(d, cid) {
    var moved = false;
    [d.catOrder, d.diskOrder].forEach(function (o) {
      var i = o ? o.indexOf(cid) : -1;
      if (i >= 0 && i < o.length - 1) { o.splice(i, 1); o.push(cid); moved = true; }
    });
    return moved;
  }
  /* Which titles a big portal's list already has, by id: kept with it and added to as titles come, so opening a
     category doesn't go through all of them again (60,000 on a 1 GB TV took about a third of a second there).
     Made again whenever the list was changed some other way (haveLen no longer its length). */
  function haveOf(d) {
    if (!d.have || d.haveLen !== d.items.length) {
      d.have = {};
      d.items.forEach(function (it) { d.have[it.id] = 1; });
      d.haveLen = d.items.length;
    }
    return d.have;
  }
  // Titles added to a big portal's list, each once.
  function addItems(d, items) {
    var have = haveOf(d);
    items.forEach(function (it) { if (!have[it.id]) { have[it.id] = 1; d.items.push(it); } });
    d.haveLen = d.items.length;
  }
  var saveT = {};
  /* The copy kept on the TV, a few seconds after the last change and only once the remote has rested for a moment
     (discussion #248: turning the copy into text took up to two seconds on a 1 GB TV, and it came while the next
     category was being picked, so presses waited).  A minute at most, so a long browse still gets saved. */
  var REST_MS = 2500, REST_MAX = 60000;
  function remoteRested() { return !(typeof UI !== 'undefined' && UI.lastKeyTime && Date.now() - UI.lastKeyTime < REST_MS); }
  function saveBrowse(k, d) {
    if (!d || !d.browse || !d.p || d.noKeep) return;
    var key = browseKey(k, d.p), since = Date.now();
    clearTimeout(saveT[key]);
    var later = function () {
      if (!remoteRested() && Date.now() - since < REST_MAX) { saveT[key] = setTimeout(later, 1500); return; }
      saveNow(k, d, key);
    };
    saveT[key] = setTimeout(later, 3000);
  }
  /* The save itself: the categories that changed, one at a time (only one category's text made at once), then the
     oldest ones past diskMax let go, then the main record.  A category the TV refuses halves what's kept; refused at
     the smallest size, saving stops until the next start. */
  function saveNow(k, d, key) {
    var what = k === 'series' ? 'shows' : 'movies', cids = Object.keys(d.dirty || {}), refused = 0, chain = Promise.resolve();
    d.dirty = {}; d.disk = d.disk || {}; d.diskOrder = d.diskOrder || [];
    cids.forEach(function (cid) {
      var items = Array.isArray(d.catItems[cid]) ? d.catItems[cid] : d.unsaved && d.unsaved[cid];
      if (!items) return;
      chain = chain.then(function () {
        if (d.noKeep) return;
        var put = items.length ? Store.bigSet(catKey(k, d.p, cid), { v: KEEP_V, cid: cid, items: items }) : true;     // an empty one: in the index only
        return Promise.resolve(put).then(function (ok) {
          if (ok === false) { refused++; return; }
          d.disk[cid] = items.length;
          if (d.diskOrder.indexOf(cid) < 0) d.diskOrder.push(cid);
          if (d.unsaved) delete d.unsaved[cid];
        }, function () { refused++; });
      });
    });
    return chain.then(function () {
      trimKept(k, d);
      if (refused) {
        if (diskMax(d) <= 4 * CAT_MAX) { d.noKeep = true; Log.warn('vod', 'A big portal: its ' + what + ' could not be kept on the TV; not trying again until TiviBro starts again'); }
        else { d.diskMax = Math.max(4 * CAT_MAX, Math.floor(diskMax(d) / 2)); trimKept(k, d); Log.warn('vod', 'A big portal: the TV refused to keep more of its ' + what + '; keeping at most ' + d.diskMax); }
      }
      /* With each kept category, where its reading had got to and how many the portal has (discussion #248: after a
         restart or an update, a folder read to 18,000 started again from its newest 2,000, and the corner note had no
         total).  Not for one being read right now: its place is "asking" (0), which would read as finished. */
      var next = {}, all = {};
      d.diskOrder.forEach(function (cid) {
        if (d.catNext && d.catNext[cid] != null && d.reading !== cid) next[cid] = d.catNext[cid];
        if (d.catAll && d.catAll[cid] > 0) all[cid] = d.catAll[cid];
      });
      return Store.bigSet(key, { v: KEEP_V, sig: Source.sig(d.p), at: d.at, cats: d.cats, recent: d.recent, total: d.total, adultCat: d.adultCat, disk: d.disk, diskOrder: d.diskOrder, catNext: next, catAll: all, catsV: d.catsV || 1 });
    }).then(function (ok) {
      if (ok === false && !d.noKeep) { d.noKeep = true; Log.warn('vod', 'A big portal: its ' + what + ' could not be kept on the TV; not trying again until TiviBro starts again'); }
    }, function () {});
  }
  /* The categories on the TV past diskMax, opened longest ago first, let go (the last one opened always stays, even
     when it alone is bigger).  Answers how many titles stay. */
  function trimKept(k, d) {
    var n = 0, max = diskMax(d);
    for (var c in d.disk) n += d.disk[c];
    d.diskOrder = d.diskOrder.filter(function (cid) { return d.disk[cid] != null; });
    while (n > max && d.diskOrder.length > 1) {
      var gone = d.diskOrder.shift();
      n -= d.disk[gone];
      if (d.disk[gone]) Store.bigSet(catKey(k, d.p, gone), null);
      delete d.disk[gone];
    }
    return n;
  }
  // Xtream-shaped titles from the helper to the app's own items.
  function rowsOf(k, list, adultCat) {
    return (list || []).map(function (x) {
      var it = k === 'series'
        ? seriesRow([x.series_id, x.name || '', seriesArt(x), String(x.plot || '').slice(0, 300), x.rating || '', (x.releaseDate || x.release_date || '').slice(0, 4), String(x.category_id), +x.last_modified || 0, ytId(x.youtube_trailer || x.trailer), firstOf(x.backdrop_path)])
        : movieRow([x.stream_id, x.name || '', x.stream_icon || '', x.rating || '', x.container_extension || 'mp4', String(x.category_id), +x.added || 0]);
      if (adultCat && adultCat[it.cat]) it.adult = 1;
      if (x.cat_genres) it.cg = String(x.cat_genres);          // the collection's folders it's in (fromCollection)
      return it;
    });
  }
  /* A category's titles, once (the newest CAT_MAX); shown when they come if it's still the one picked.  One kept on
     the TV comes from there, with no read of the portal (discussion #248), and reads on from where it had got to. */
  /* One category read at a time (issue #249: scrolling a Stalker portal's categories on a 1 GB TV started one read
     and one progress watcher per category passed, about 40 at once; the helper stopped answering and the TV
     closed).  A category asked for while another is read waits, and only the newest one asked for is kept. */
  function browseCat(d, k, cid) {
    if (d.catItems[cid] || d.catItems[cid] === null) return;
    if (d.reading) { d.nextCat = cid; return; }
    d.catItems[cid] = null;                                   // being read
    d.reading = cid;
    var watching = null, stop = function () {
      if (watching) watching();
      d.reading = null;
      var n = d.nextCat; d.nextCat = null;
      if (n) setTimeout(function () { browseCat(d, k, n); }, 0);
    };
    var portal = function () {
      watching = watchPortal(k, d.p);
      return U.getJSON(Source.api(d.p, k === 'series' ? 'get_series' : 'get_vod_streams', '&category_id=' + encodeURIComponent(cid) + '&max=' + CAT_MAX), 15 * 60000)
        .then(function (list) { return { items: rowsOf(k, list, d.adultCat) }; });
    };
    var kept = d.disk && d.disk[cid] != null, mine = fromCollection(d, cid);
    if (mine) { watching = null; Promise.resolve({ items: mine, whole: true }).then(done, failed); return; }
    (kept ? fromDisk(d, k, cid).then(function (items) {
      if (items) return { items: items, kept: true };
      delete d.disk[cid];                                     // its record is gone: from the portal after all
      return portal();
    }) : portal()).then(done, failed);
    // The titles in: kept, shown if it's still the category picked, and saved.
    function done(r) {
      stop();
      var items = r.items;
      d.catItems[cid] = items; d.catOrder.push(cid);
      if (r.kept) touch(d, cid); else (d.dirty || (d.dirty = {}))[cid] = 1;
      // Filled from its whole collection: nothing more to read, and the count is all of it.
      if (r.whole) { (d.catNext || (d.catNext = {}))[cid] = 0; (d.catAll || (d.catAll = {}))[cid] = items.length; }
      // Kept for My list, Continue watching and Search too, within what this TV holds (the category opened longest ago goes first).
      addItems(d, items);
      while (d.items.length > browseMax() && d.catOrder.length > 1) {
        var gone = d.catOrder.shift(), drop = {}, keep = {}; (d.catItems[gone] || []).forEach(function (it) { drop[it.id] = 1; });
        d.recent.forEach(function (it) { keep[it.id] = 1; });
        // Not saved yet: kept aside until the save (it stays on the TV's storage, read from there when opened again).
        if (d.dirty && d.dirty[gone]) (d.unsaved || (d.unsaved = {}))[gone] = d.catItems[gone];
        delete d.catItems[gone];
        d.items = d.items.filter(function (it) { return !drop[it.id] || keep[it.id]; });
        d.have = null;                                          // made again when next needed
      }
      saveBrowse(k, d);
      Log.info('vod', 'Category ' + cid + ': ' + items.length + (!r.kept && !r.whole && items.length >= CAT_MAX ? ' (the newest ' + CAT_MAX + ')' : '') + ' ' + (k === 'series' ? 'shows' : 'movies') + (r.kept ? ', kept on the TV' : r.whole ? ', from its collection already read' : ''));
      if (items.length >= CAT_MAX && !r.kept && !r.whole) allOf(d, k, cid);
      if (kind === k && data[k] === d && catsVL) {
        var c = catsVL.current();
        catsChanged(d, k);
        if (c && c.id === cid && zone !== 'items') { itemsVL.empty = 'Nothing here'; itemsVL.setItems(itemsFor(cid), 0); onItem(); }
        // The corner note follows the category you're on now (another may have been picked while this one read).
        readOn();
      }
    }
    function failed(e) {
      stop(); delete d.catItems[cid];
      if (kind === k && data[k] === d) { itemsVL.empty = 'Could not load this category: ' + (e && e.message || e); itemsVL.refresh(); }
    }
  }
  /* A collection's folder ("English Collection / Action", id "<collection>~<folder>") from the collection itself, when
     that has been read to its end and the portal says which folders each title is in (it.cg, service/stalker.js
     catGenres): no read of the portal (discussion #248: "the scanning starts all over again from zero" for each
     folder of a collection of 16,714 already read).  null when it can't be told. */
  function fromCollection(d, cid) {
    var m = /^(.+)~([^~]+)$/.exec(String(cid));
    if (!m) return null;
    var p = m[1], g = m[2], l = d.catItems[p], all = d.catAll && d.catAll[p];
    if (!Array.isArray(l) || d.reading === p || !l.length) return null;
    var whole = (d.catNext && d.catNext[p] === 0) || (all > 0 && l.length >= all) || l.length < CAT_MAX;
    if (!whole || !l.some(function (it) { return it.cg; })) return null;
    return l.filter(function (it) { return it.cg && (',' + it.cg + ',').indexOf(',' + g + ',') >= 0; });
  }
  /* A big category past its newest CAT_MAX (discussion #248: 999+ titles in each folder of a portal's collection):
     resting near the end of its list reads the next CAT_MAX of the portal's titles (&from=, service/stalker.js),
     and so on while the portal has more.  catNext: where the next read starts (counted in the portal's titles,
     shows among them, so a read can overlap the last one: titles already there aren't added twice).  then: called once
     new titles are in (the poster wall grows with them).  quiet: read in the background (readOn), without a toast. */
  function moreCat(d, k, cid, then, quiet) {
    var have = d.catItems[cid], next = d.catNext || (d.catNext = {});
    if (!Array.isArray(have) || d.reading || !d.p || d.p.type !== 'stalker') return;          // only a portal reads from a place
    /* Where to go on: as asked last time, else past what's already here (whole reads of CAT_MAX: the portal counts
       its shows among them, so this can overlap the last read, never skip any). */
    var from = next[cid] != null ? next[cid] : have.length >= CAT_MAX ? Math.floor(have.length / CAT_MAX) * CAT_MAX : 0;
    if (!from) return;
    next[cid] = 0;                                            // asked; set again when more may come
    d.reading = cid;
    var done = function () { d.reading = null; var n = d.nextCat; d.nextCat = null; if (n) setTimeout(function () { browseCat(d, k, n); }, 0); };
    if (!quiet) U.toast(I18n.t('Loading more of this category…'), 3000);
    readChip(d, k, cid, true);
    U.getJSON(Source.api(d.p, k === 'series' ? 'get_series' : 'get_vod_streams', '&category_id=' + encodeURIComponent(cid) + '&max=' + CAT_MAX + '&from=' + from), 15 * 60000).then(function (list) {
      done();
      readOn();                                                 // the next part, if this one is still open
      allOf(d, k, cid);
      var seen = {}; have.forEach(function (it) { seen[it.id] = 1; });
      var add = rowsOf(k, list || [], d.adultCat).filter(function (it) { return !seen[it.id]; });
      if ((list || []).length) next[cid] = from + CAT_MAX;      // a full read or a part: there may be more past it
      if (!add.length) { if (!(list || []).length) { next[cid] = 0; saveBrowse(k, d); } countRow(d, k, cid); readChip(d, k, cid, false); return; }
      d.catItems[cid] = have.concat(add);
      (d.dirty || (d.dirty = {}))[cid] = 1;
      addItems(d, add);
      saveBrowse(k, d);
      if (then) then();
      Log.info('vod', 'Category ' + cid + ': ' + add.length + ' more, ' + d.catItems[cid].length + ' in all');
      // Still on it: the list grows under the title you're on.
      if (kind === k && data[k] === d && catsVL && catsVL.current() && catsVL.current().id === cid) {
        var at = itemsVL.current(), l = itemsFor(cid);
        itemsVL.setItems(l, Math.max(0, l.indexOf(at)));
      }
      countRow(d, k, cid);
    }, function () { done(); next[cid] = from; readChip(d, k, cid, false); });
  }
  /* The category you're on reads on by itself (discussion #248: a folder looked stuck at 2,000, because more was read
     only at the very end of its list, and the list is in A to Z order, so the rest belonged all through it).  While
     it's open, the portal's next CAT_MAX come in the background, one part at a time and only while the remote rests,
     until the portal has no more or the category holds READ_MAX (fewer on a TV with 1 GB of memory). */
  // 16,000 on a 1 GB TV: about 6 MB of titles (discussion #248: a folder of 13,366 stopped short at 12,000).
  var READ_MAX = { safe: 16000, full: 40000 }, REST = 2500, readT = null;
  function readOn() {
    clearTimeout(readT);
    readT = setTimeout(function () {
      var d = data[kind], c = catsVL && catsVL.current();
      if (d && d.reading) return;                               // a read under way calls readOn again when it ends
      if (!d || !d.browse || !c || !mayGrow(d, c.id)) return readChip(null, kind);
      /* Also while something plays (discussion #248: reading on while watching), but not while the remote is in use or
         a channel or movie is starting or catching up: the helper's work is then the picture's. */
      var ps = window.Player && Player.state;
      if (Date.now() - (UI.lastKeyTime || 0) < REST || ps === 'loading' || ps === 'buffering') return readOn();
      var max = window.Player && Player.memSafe ? READ_MAX.safe : READ_MAX.full;
      if (d.catItems[c.id].length >= max) return readChip(null, kind);
      moreCat(d, kind, c.id, function () { if (typeof VodHome !== 'undefined' && VodHome.wallGrow) VodHome.wallGrow(c.id, itemsFor(c.id)); }, true);
    }, REST);
  }
  /* A category's count as the list shows it: how many are read, and while more may come, how many the portal has
     ("4000/9812"), or "+" until that is known. */
  function countText(d, cid) {
    var l = d.catItems[cid], kept = d.disk && d.disk[cid];
    // Kept on the TV, not in memory now: how many are kept, "+" while more may come.
    if (!Array.isArray(l)) return kept ? (kept >= CAT_MAX && (d.catNext || {})[cid] !== 0 ? kept + '+' : kept) : '';
    var n = l.length, all = d.catAll && d.catAll[cid];
    return mayGrow(d, cid) ? (all > n ? n + '/' + all : n + '+') : n;
  }
  // A category's count in the list as it grows, the list staying where it is.
  function countRow(d, k, cid) {
    if (kind !== k || data[k] !== d || !catsVL) return;
    catsVL.items.forEach(function (r) { if (r.id === cid) r.count = countText(d, cid); });
    catsVL.refresh();
  }
  /* How many titles the portal has in a category, from the helper's count of its last read (stalker.js
     /stalker/progress: the portal's own total), asked once a read of CAT_MAX or more is in. */
  function allOf(d, k, cid) {
    if (!d.p || d.p.type !== 'stalker' || !Net.port) return;
    U.getJSON('http://127.0.0.1:' + Net.port + '/stalker/progress?stb=' + Source.stb(d.p), 5000).then(function (j) {
      var x = j && (k === 'series' ? j.series : j.movie);
      if (!x || String(x.cat) !== String(cid) || !(x.all > 0)) return;
      (d.catAll || (d.catAll = {}))[cid] = x.all;
      countRow(d, k, cid); readChip(d, k, cid, !!d.reading);
    }, function () {});
  }
  /* The corner chip (activity.js) while a category reads on: on every screen, so it's seen while watching too
     (discussion #248: "not showing scanning bar so I am confused").  reading: a part of this category is being read
     now (a read of another one doesn't count: a folder left while its total came in kept its note up for good,
     "Reading Comedy: 2,002 of 7,491" over Settings, discussion #248).  d null: the reading has stopped (another
     category, the end, or as much as this TV keeps), and the chip goes. */
  function readChip(d, k, cid, reading) {
    if (typeof Activity === 'undefined') return;
    var id = 'vod-read';
    reading = reading && !!d && d.reading === cid;
    if (!d || !mayGrow(d, cid) || (!reading && !(catsVL && catsVL.current() && catsVL.current().id === cid))) return Activity.set(id, '');
    var n = d.catItems[cid].length, all = d.catAll && d.catAll[cid], c = catsVL && catsVL.current(), name = c && c.id === cid ? c.name : catName({ cat: cid }) || '';
    var max = window.Player && Player.memSafe ? READ_MAX.safe : READ_MAX.full;
    if (n >= max) return Activity.set(id, '');
    var fmt = function (v) { return Number(v).toLocaleString(); };
    Activity.set(id, all > n ? I18n.t('Reading {x}: {n} of {all} ({p}%)', { x: name, n: fmt(n), all: fmt(all), p: Math.floor(n * 100 / all) })
      : I18n.t('Reading {x}: {n} so far', { x: name, n: fmt(n) }));
  }
  /* A big portal's category that may have more than it holds: read CAT_MAX or more and not yet found to end, or being
     read on right now (moreCat sets catNext to 0 while it asks: before, the corner note and the count's total went
     away for the whole of every read, and it looked as if reading had stopped, discussion #248). */
  function mayGrow(d, cid) {
    var have = d.catItems && d.catItems[cid], next = d.catNext || {};
    return Array.isArray(have) && have.length >= CAT_MAX && (next[cid] !== 0 || d.reading === cid) && !!d.p && d.p.type === 'stalker';
  }
  /* The playlist was loaded again from the provider (when TiviBro starts, on its schedule, or Reload channels
     now): its movies and shows are fetched again too, once each.  Before, a playlist set to reload at every
     start (or only when asked) kept the first movie list it ever got (issue #110). */
  var freshAt = 0, freshDone = {};
  function wantFresh(k, p) { var key = k + ':' + p.id; if (!freshAt || freshDone[key] >= freshAt) return false; freshDone[key] = freshAt; return true; }
  // Reload movies and shows asked for (reloadNow): a big portal starts over too, its categories read again.
  var hardAt = 0, hardDone = {};
  function wantHard(k, p) { var key = k + ':' + p.id; if (!hardAt || hardDone[key] >= hardAt) return false; hardDone[key] = hardAt; return true; }
  function fromHelper(k, p) {
    var t0 = Date.now(), body = listBody(k, p, wantFresh(k, p)), portal = p.type === 'stalker';
    // A Stalker portal sends a dozen titles a page: a big one takes minutes the first time (issue #118), so wait, and say how far it has come.
    var stop = portal ? watchPortal(k, p) : function () {};
    return postJSON('http://127.0.0.1:' + Net.port + '/vod/list', body, portal ? 30 * 60000 : 240000).then(function (j) {
      stop();
      return gotList(k, p, j, t0);
    }, function (e) { stop(); throw e; });
  }
  /* "Loading movies from the portal: 4,200 of 34,384": on the Movies or Shows screen while it waits, and in the
     corner (activity.js) on every other screen, from the helper's count (stalker.js /stalker/progress). */
  var loadingNow = {}, watchers = {};
  /* One watcher per kind and playlist, shared by every read that wants it (a refcount): several reads at once
     asked the helper several times every 3 s.  The returned function lets go; the last one stops it. */
  function watchPortal(k, p) {
    var key = k + ':' + p.id, w = watchers[key], done = false;
    if (!w) w = watchers[key] = { n: 0, stop: watchOne(k, p) };
    w.n++;
    return function () { if (done) return; done = true; if (--w.n <= 0) { w.stop(); if (watchers[key] === w) delete watchers[key]; } };
  }
  /* Shows how far a big portal's list has come while it loads (counted by the helper), on screen and in the activity
     row. */
  function watchOne(k, p) {
    var id = 'portal-' + k, what = k === 'series' ? 'shows' : 'movies', stopped = false, timer = null;
    var fmt = function (n) { return Number(n).toLocaleString(); };
    function say(t, short) {
      loadingNow[k] = t;
      if (typeof Activity !== 'undefined') Activity.set(id, short || '');
      // (itemsVL is only made when Movies or Shows is first opened: a big portal's categories read again behind the
      // start came here before it, and the read failed on it, issue #233.)
      if (kind === k && (!data[k] || (data[k].browse && !(itemsVL && itemsVL.items.length)))) {
        if (itemsVL) { itemsVL.empty = t || 'Loading…'; itemsVL.refresh(); }
        var sum = document.querySelector('#vodHomeInfo .media-summary'); if (sum) sum.textContent = t || I18n.t('Loading…');
      }
    }
    function tick() {
      if (stopped) return;
      if (Net.busy) { timer = setTimeout(tick, 3000); return; }      // the helper is busy: don't add to it
      U.getJSON('http://127.0.0.1:' + Net.port + '/stalker/progress?stb=' + Source.stb(p), 5000).then(function (j) {
        if (stopped) return;
        var x = j && (k === 'series' ? j.series || j.movie : j.movie);
        if (!x || x.done || !(x.total > 0)) return;
        var short = I18n.t('Loading {x} from the portal', { x: I18n.t(what) }) + ': ' + I18n.t('{x} of {y}', { x: fmt(Math.min(x.got, x.total)), y: fmt(x.total) });
        say(short + (x.secs > 20 ? '.  ' + I18n.t('A big portal takes a few minutes the first time.') : ''), short);
      }, function () {}).then(function () { if (!stopped) timer = setTimeout(tick, 3000); });
    }
    timer = setTimeout(tick, 1500);
    return function () { stopped = true; clearTimeout(timer); say(''); };
  }
  // What /vod/list and /vod/find are asked with: the playlist's list, and what of it shows.
  function listBody(k, p, again) {
    var h = +p.plRefresh;
    return Source.m3uVod(p) ? { pl: p.id, sig: Source.sig(p), kind: k, m3u: 1, picked: prefs(p).langs, navLang: navigator.language, hidden: hiddenCats(k, p) } : {
      pl: p.id, sig: Source.sig(p), kind: k, maxAge: h > 0 ? h * 3600e3 : 0, refresh: again,
      u: Net.wrap(Source.api(p, k === 'series' ? 'get_series' : 'get_vod_streams'), { pl: p }),
      uc: Net.wrap(Source.api(p, k === 'series' ? 'get_series_categories' : 'get_vod_categories'), { pl: p }),
      picked: prefs(p).langs, navLang: navigator.language, hidden: hiddenCats(k, p)
    };
  }
  function rowItem(k, r) {
    var base = k === 'series' ? 8 : 7, it = (k === 'series' ? seriesRow : movieRow)(r);
    it.lang = r[base] || ''; if (r[base + 1]) it.q = r[base + 1]; if (r[base + 2]) it.adult = 1; if (r[base + 3]) it.p = r[base + 3];
    return it;
  }
  function gotList(k, p, j, t0) {
      if (!j || !Array.isArray(j.rows)) throw new Error((j && j.error) || 'no list');
      var items = j.rows.map(function (r) { return rowItem(k, r); });
      Log.info('vod', 'The helper gave ' + items.length + ' of ' + j.total + ' ' + (k === 'series' ? 'shows' : 'movies') + (p.id !== Store.playlist.id ? ' of ' + (p.name || 'another playlist') : '') + ' in ' + (Date.now() - t0) + ' ms');
      return { at: j.at, cats: j.cats, items: items, langs: j.langs, keep: j.keep, total: j.total, adultCat: j.adultCat };
  }
  /* Search on a TV short of memory (issue #116): the movie and show lists not loaded yet are searched by the
     helper (/vod/find), which hands over only the titles with every word, instead of the app holding every
     title (30,000 movies and 11,000 shows closed a 1 GB TV).  Lists already loaded are searched here. */
  // How many titles each list has (Memwatch: lists big for the TV's memory), whether loaded here or only searched.
  var sizes = {};
  /* How many movies and shows a playlist has, as far as TiviBro knows (discussion #134): the list it has, or what
     the helper said when it searched it.  null for a kind not loaded yet. */
  function countsFor(pid) {
    var out = {};
    ['movie', 'series'].forEach(function (k) {
      var d = sets[k] && sets[k][pid];
      out[k] = d ? (+d.total || d.items.length) : (sizes[k + ':' + pid] != null ? sizes[k + ':' + pid] : null);
    });
    return out;
  }
  function titleCount() {
    var n = 0;
    ['movie', 'series'].forEach(function (k) { if (data[k]) n += data[k].items.length; else Object.keys(sizes).forEach(function (x) { if (x.indexOf(k + ':') === 0) n += sizes[x]; }); });
    return n;
  }
  /* A live channel starting on a TV in memory-safe mode, with Movies and Shows not open (issues #309, #310: a 1 GB TV
     closed on a 4K channel, and a minute after Shows loaded, with 26,000 movies and 7,000 shows held in the page): a
     big list the helper keeps is let go here, and read from the helper again when Movies or Shows opens.  Search
     asks the helper meanwhile (lean).  Returns how many titles were let go. */
  var LET_GO_OVER = 5000;
  function letGoOver() { return +Store.settings.letGoOver || LET_GO_OVER; }   // the setting: tests only
  function letGo() {
    if (!(window.Player && Player.memSafe) || (typeof Views !== 'undefined' && Views.tab && Views.tab !== 'live')) return 0;
    var n = 0;
    ['movie', 'series'].forEach(function (k) {
      var d = data[k];
      if (!d || d.browse || !d.items || d.items.length < letGoOver() || !helped(d.p)) return;
      n += d.items.length;
      sizes[k + ':' + ((d.p && d.p.id) || '')] = +d.total || d.items.length;   // still counted (Memwatch, Search)
      data[k] = null; raw[k] = null; sets[k] = {}; asking[k] = null;
    });
    if (n) { gen++; info.clear(); Log.info('vod', 'Let go of ' + n + ' movies and shows to keep memory for the channel (read from the helper again when opened)'); }
    return n;
  }
  function lean() {
    if (!(window.Player && Player.memSafe) || !(Net.info && Net.info.vod >= 3)) return false;
    var ks = offered().filter(function (k) { return !data[k]; });
    return ks.length > 0 && ks.every(function (k) { var ps = sources(k); return ps.length > 0 && ps.every(function (p) { return helped(p) && p.type !== 'stalker'; }); });   // a portal: loaded (or browsed by category, issue #118), never read whole to search
  }
  /* A big portal browsed by category is loaded (issue #118): Search asks the portal itself as well (findRemote),
     since only the categories opened are in memory (discussion #248: movies from folders read before a restart, or
     never read, weren't found). */
  function portalSearch() { return ['movie', 'series'].some(function (k) { var d = data[k]; return !!(d && d.browse && d.p && d.p.type === 'stalker'); }); }
  // The portal's own search (service/stalker.js search_vod / search_series): its titles with every word in the name.
  function portalFind(k, words, out) {
    var d = data[k];
    if (!d || !d.browse || !d.p || d.p.type !== 'stalker') return Promise.resolve();
    return U.getJSON(Source.api(d.p, k === 'series' ? 'search_series' : 'search_vod', '&q=' + encodeURIComponent(words.join(' '))), 60000).then(function (list) {
      rowsOf(k, list || [], d.adultCat).forEach(function (it) {
        var n = String(it.name || '').toLowerCase();
        if (it.adult || (kidsOn() && !Profiles.catOk(k, it.cat)) || !words.every(function (w) { return n.indexOf(w) >= 0; })) return;
        out.push({ it: it, kind: k });
      });
    }, function (e) { Log.warn('vod', 'Search on the portal: ' + (e && e.message || e)); });
  }
  /* What Search's last helper or portal matches were for besides the words (PR #328): the lists loaded, the playlists
     and the reset count.  A list let go or loaded, or another playlist, makes those matches stale. */
  function searchKey() { return gen + ':' + offered().map(function (k) { return k + (data[k] ? '+' : '-') + sources(k).map(function (p) { return p.id; }).join('|'); }).join(','); }
  function findRemote(text) {
    var words = String(text || '').toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
    var ks = offered().filter(function (k) { return !data[k]; }), out = [];
    return Promise.all(['movie', 'series'].map(function (k) { return portalFind(k, words, out); }).concat(ks.map(function (k) {
      return Promise.all(sources(k).map(function (p, n) {
        var body = listBody(k, p, false); body.words = words; body.max = 200;
        return postJSON('http://127.0.0.1:' + Net.port + '/vod/find', body, 120000).then(function (j) {
          if (j && j.of) sizes[k + ':' + p.id] = j.of;
          // As allItems and portalFind: never an adult title, nor one the Kids profile can't see (PR #328).
          (j && j.rows || []).forEach(function (r) { var it = rowItem(k, r); if (it.adult || (kidsOn() && !Profiles.catOk(k, it.cat))) return; if (n) it.pl = p.id; out.push({ it: it, kind: k }); });
        }, function (e) { Log.warn('vod', 'Search through the helper: ' + (e && e.message || e)); });
      }));
    }))).then(function () { return out; });
  }
  // Without the helper: the full list is cached in the browser's storage and kept in memory.
  // force: ask the provider even when a copy is kept (the helper had none).  An empty copy is never kept as fresh.
  function own(k, p, force) {
    var ck = cacheKey(k, p);
    function keepRaw(c) { (raw[k] || (raw[k] = {}))[p.id] = c; return view(k, c, p); }
    return Store.idbGet(ck).then(function (c) {
      var h = +p.plRefresh, fresh = !force && c && c.v === 3 && c.items && c.items.length && !wantFresh(k, p) && (h <= 0 || Date.now() - c.at < h * 3600e3);
      if (c && fresh) return keepRaw(c);
      return Promise.all([Source.vodCats(k, p), fetchItems(k, p)]).then(function (r) {
        var cats = (r[0] || []).map(function (x) { return { id: String(x.category_id), name: x.category_name || 'Other' }; });
        var d = { v: 3, at: Date.now(), cats: cats, items: r[1] };
        Store.idbSet(ck, d);
        return keepRaw(d);
      }).catch(function (e) { if (c) return keepRaw(c); throw e; });
    });
  }
  function movieRow(x) { return ({ id: x[0], name: x[1], cover: x[2], rating: x[3], ext: x[4] || 'mp4', cat: x[5], added: x[6] }); }
  function seriesRow(x) { return ({ id: x[0], name: x[1], cover: x[2], plot: x[3], rating: x[4], year: x[5], cat: x[6], added: x[7], trailer: x[8] || '', bd: x[9] || '' }); }
  // A title's poster in the viewer's language, '' when it's the provider's (vodtitles.js).
  function ownCover(it, k) { var c = VodTitles.cover(it, k); return c === (it.cover || '') ? '' : c; }
  // A title of this screen with no picture to show: TheTVDB's poster, when it has one (artfill.js).
  function artFill(it) { if (it && !it.ep && typeof ArtFill !== 'undefined') ArtFill.want(it, kind); }
  // A poster found: the titles on screen are drawn again (VodHome draws its own).
  if (typeof VodTitles !== 'undefined') VodTitles.onChange(function (k) {
    if (k !== kind || !itemsVL) return;
    itemsVL.refresh(); if (sp) spDraw(); else showInfo();
  });
  if (typeof ArtFill !== 'undefined') ArtFill.onChange(function (k) { if (k === kind && itemsVL) { itemsVL.refresh(); showInfo(); } });
  // A show's poster: providers differ in where they put it.  Most send cover; some leave it empty and send the picture
  // as cover_big, stream_icon or only a backdrop (a list or a single link).
  function seriesArt(x) { return String(x.cover || x.cover_big || x.stream_icon || firstOf(x.backdrop_path)).trim(); }
  // The first of a provider's backdrops (sent as a list or a single link), or ''.
  function firstOf(v) { return String([].concat(v || [])[0] || '').trim(); }
  // A YouTube id from what a provider sends: the id itself or a whole YouTube link.
  function ytId(v) { var yt = String(v || '').trim(), m = /(?:v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{11})/.exec(yt); return m ? m[1] : /^[A-Za-z0-9_-]{11}$/.test(yt) ? yt : ''; }
  // Reads a playlist's movies or shows straight from the provider (Xtream's lists), into the list's items.
  function fetchItems(k, p) {
    var api = Source.api(p, k === 'series' ? 'get_series' : 'get_vod_streams');
    function direct() {
      return Source.vodList(k, p).then(function (list) {
        return (list || []).map(function (x) {
          return k === 'series'
            ? seriesRow([x.series_id, x.name || '', seriesArt(x), String(x.plot || '').slice(0, 300), x.rating || '', (x.releaseDate || x.release_date || '').slice(0, 4), String(x.category_id), +x.last_modified || 0, ytId(x.youtube_trailer || x.trailer), firstOf(x.backdrop_path)])
            : movieRow([x.stream_id, x.name || '', x.stream_icon || '', x.rating || '', x.container_extension || 'mp4', String(x.category_id), +x.added || 0]);
        });
      });
    }
    if (!Net.active || !Net.port || !(Net.info && Net.info.vod)) return direct();
    var t0 = Date.now();
    return postJSON('http://127.0.0.1:' + Net.port + '/vod/slim', { kind: k, u: Net.wrap(api, { pl: p }) }, 240000).then(function (j) {
      if (!j || !Array.isArray(j.rows)) throw new Error((j && j.error) || 'no list');
      Log.info('vod', 'The helper slimmed the ' + (k === 'series' ? 'show' : 'movie') + ' list: ' + j.rows.length + ' in ' + (Date.now() - t0) + ' ms');
      return j.rows.map(k === 'series' ? seriesRow : movieRow);
    }).catch(function (e) {
      Log.warn('vod', 'The helper could not load the ' + (k === 'series' ? 'show' : 'movie') + ' list (' + (e && e.message || e) + '), loading it directly');
      return direct();
    });
  }
  function postJSON(url, body, ms) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, ms);
    return fetch(url, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' }, signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.json(); })
      .then(function (j) { clearTimeout(t); return j; }, function (e) { clearTimeout(t); throw e; });
  }

  function prefs(p) { p = p || Store.playlist; return p.vodPrefs || (p.vodPrefs = {}); }
  function hiddenCats(k, p) { var h = prefs(p).hide || {}; return h[k] || []; }
  var tag = VodView.tag, langName = VodView.langName;
  function view(k, d, p) { return VodView.view(d, { picked: prefs(p).langs, navLang: navigator.language, hidden: hiddenCats(k, p) }); }
  // A category's playlist and its id there (several playlists on: "<playlist id>:<id>").
  function catHome(id) { var w = Store.ownerOf ? Store.ownerOf(String(id)) : ''; return w ? { p: Store.byId(w), id: String(id).slice(w.length + 1) } : { p: firstPl(kind), id: String(id) }; }
  // Languages are chosen once for every playlist with movies or shows.
  function vodPls() { var l = sources(kind); return l.length ? l : [Store.playlist]; }
  function saveLangs(next) { vodPls().forEach(function (p) { if (next) prefs(p).langs = next; else delete prefs(p).langs; Store.upsertPlaylist(p); }); }

  // After a language or category change: rebuild from the cache, keep the selected category.
  function reshow() {
    var was = catsVL.current(), wasId = was && was.id;
    // The helper (or the list in memory) answers again for the new choice.  The shown list stays until
    // then, so a button pressed meanwhile never finds it missing (issue #18).
    var other = kind === 'movie' ? 'series' : 'movie';
    if (data[other]) load(other, true).catch(function () {});
    load(kind, true).then(function () {
      var cl = catList(), at = Math.max(0, cl.findIndex(function (c) { return c.id === wasId; }));
      catsVL.setItems(cl, at);
      var c = catsVL.current();
      if (c && c.id !== LANGS) itemsVL.setItems(itemsFor(c.id), 0);
      onItem(); homeChanged();
    }).catch(function (e) { U.toast('Could not reload the list: ' + (e && e.message || e), 4000); });
  }
  // Movies or Shows > Languages: which languages' titles show, picked from the ones the titles carry.
  function langMenu() {
    var d = data[kind]; if (!d) return;
    var counts = d.langs, keep = d.keep;
    var cur = {};
    Object.keys(counts).forEach(function (c) { if (!keep || keep[c]) cur[c] = 1; });
    function save(next) { saveLangs(next); reshow(); }
    var items = [
      { label: 'Automatic', sub: 'your TV\'s language and untagged titles' + (Array.isArray(prefs().langs) ? '' : '   (now)'), action: function () { saveLangs(null); reshow(); } },
      { label: 'Show every language', action: function () { save(Object.keys(counts)); } }
    ];
    Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).forEach(function (c) {
      items.push({ label: (cur[c] ? '✓ ' : '    ') + langName(c), sub: counts[c].toLocaleString() + (kind === 'series' ? ' shows' : ' movies'), current: c === langMenu.last,
        action: function () {
          if (cur[c]) delete cur[c]; else cur[c] = 1;
          if (!Object.keys(cur).length) { U.toast('Keep at least one language'); cur[c] = 1; }
          langMenu.last = c; save(Object.keys(cur)); setTimeout(langMenu, 50);
        } });
    });
    UI.menu('Languages', items, function () { langMenu.last = null; });
  }
  /* Hold OK on a category: pin it to the home, rename it, put the categories in your own order, hide it, pick
     languages, or bring the hidden ones back.  Continue watching, My list, All and Recently added have none of
     the first four. */
  function catMenu(c) {
    if (kidsOn()) return;                     // a Kids profile hides and pins nothing
    if (c && c.folder) return folderMenu(c);
    if (!c || c.head || c.up || c.subUp || c.elseRow) return;
    if (c.subOf) return catMenu(Object.assign({}, c, { id: c.subOf, subOf: null }));   // a collection's row: the collection's own menu
    // Hidden by the category's own playlist (several playlists on).
    var home = catHome(c.id), p = prefs(home.p), h = p.hide || (p.hide = {}), list = h[kind] || (h[kind] = []);
    var items = [];
    if (c.id !== CW && c.id !== MY && c.id !== ALL && c.id !== NEW && c.id !== LANGS) {
      if (homeOn()) items.push({ label: 'Pin to the ' + (kind === 'series' ? 'Shows' : 'Movies') + ' home', sub: 'a shelf of its own on the home screen', action: function () { if (VodHome.pin(c.id)) U.toast(c.name + ' is a shelf on the home now'); else U.toast(c.name + ' is already on the home'); } });
      items.push({ label: 'Rename', sub: ownName(c.id) ? T('the provider calls it {x}', { x: RAW((d0(c.id) || c).name) }) : '', action: function () { renameCat(c); } });
      if (Store.settings.vodCatSort !== 'name') items.push({ label: 'Move', sub: 'put the categories in your own order', action: function () { moveCats(String(c.id)); } });
      items.push({ label: 'Hide this category', sub: 'its titles leave All and Search too', action: function () { list.push(home.id); Store.upsertPlaylist(home.p); U.toast(c.name + ' hidden'); reshow(); } });
    }
    if (data[kind] && Object.keys(data[kind].langs).filter(Boolean).length > 1) items.push({ label: 'Languages…', action: langMenu });
    var hidAll = 0; vodPls().forEach(function (q) { hidAll += hiddenCats(kind, q).length; });
    if (hidAll) items.push({ label: 'Show hidden categories (' + hidAll + ')', action: function () { vodPls().forEach(function (q) { var x = prefs(q).hide; if (x && x[kind] && x[kind].length) { x[kind] = []; Store.upsertPlaylist(q); } }); U.toast('Hidden categories are back'); reshow(); } });
    if (!items.length) return;
    UI.menu(RAW(c.name), items);
  }

  /* Red on a language folder (issue #173): hide the whole language, every category in it, each in its own playlist's
     hidden list as Hide this category does.  Show hidden categories brings them back. */
  function folderMenu(f) {
    var cats = (f.cats || []).filter(function (c) { return c && c.id != null && !c.head; }), items = [];
    if (cats.length) items.push({ label: 'Hide this language', sub: T('its {n} categories, and their titles leave All and Search too', { n: cats.length }), action: function () {
      var touched = [];
      cats.forEach(function (c) {
        var home = catHome(c.id), p = prefs(home.p), h = p.hide || (p.hide = {}), list = h[kind] || (h[kind] = []);
        if (list.indexOf(home.id) < 0) list.push(home.id);
        if (touched.indexOf(home.p) < 0) touched.push(home.p);
      });
      touched.forEach(function (q) { Store.upsertPlaylist(q); });
      U.toast(T('{x} hidden', { x: f.name }));
      reshow();
    } });
    var hidAll = 0; vodPls().forEach(function (q) { hidAll += hiddenCats(kind, q).length; });
    if (hidAll) items.push({ label: 'Show hidden categories (' + hidAll + ')', action: function () { vodPls().forEach(function (q) { var x = prefs(q).hide; if (x && x[kind] && x[kind].length) { x[kind] = []; Store.upsertPlaylist(q); } }); reshow(); } });
    if (items.length) UI.menu(RAW(f.name), items);
  }

  // Providers send 01:25:00, 85 (minutes) or 0; show 1 h 25 min, 43 min, or nothing.
  function niceDur(d) {
    if (!d) return '';
    var p = String(d).split(':').map(Number), secs = p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : +d * 60;
    if (!(secs >= 60)) return '';
    var h = Math.floor(secs / 3600), m = Math.round(secs % 3600 / 60);
    return T(h ? h + ' h' + (m ? ' ' + m + ' min' : '') : m + ' min');
  }
  // 7.634 -> ★ 7.6; nothing for 0 or a missing rating.
  function stars(r) { r = Math.round(parseFloat(r) * 10) / 10; return r > 0 ? '★ ' + r : ''; }
  // Each category's name as shown: cleaned by the name rules, unless that makes it the same as another's (then the provider's own).
  function catLabels(d) {
    // Made again when your own names change (Rename, or a restored backup): they're part of the key.
    var own = JSON.stringify(vodPls().map(function (q) { var n = prefs(q).names; return n && n[kind] || 0; }));
    if (d._labels && d._labelsOwn === own) return d._labels;
    d._labelsOwn = own;
    var clean = {}, same = {}, out = {}, key = function (c) { return (c.pl || '') + '|' + String(clean[c.id]).toLowerCase(); };
    d.cats.forEach(function (c) { clean[c.id] = cleanCat(c.name, c.pl); same[key(c)] = (same[key(c)] || 0) + 1; });
    d.cats.forEach(function (c) { out[c.id] = same[key(c)] > 1 ? c.name : clean[c.id]; });
    // A name you gave a category (Hold OK > Rename, discussion #276) wins over the provider's and the name rules.
    d.cats.forEach(function (c) { var own = ownName(c.id); if (own) out[c.id] = own; });
    return (d._labels = out);
  }
  /* Your own names and order for categories (discussion #276), kept with the category's playlist as the hidden ones
     are: vodPrefs.names[kind][id] and vodPrefs.order[kind] (ids, first to last). */
  // The provider's own category (its name before yours).
  function d0(id) { var d = data[kind]; return d ? d.cats.filter(function (x) { return String(x.id) === String(id); })[0] : null; }
  function ownName(id) { var home = catHome(id), n = prefs(home.p).names; return n && n[kind] && n[kind][home.id] || ''; }
  function ownOrder(cats, d) {
    var at = {}, any = false;
    cats.forEach(function (c) { var home = catHome(c.id), o = (prefs(home.p).order || {})[kind]; if (o && o.length) { var i = o.indexOf(home.id); if (i >= 0) { at[c.id] = i; any = true; } } });
    if (!any) return cats;
    // Categories you placed in their saved order; the rest keep their place after them (each playlist apart).
    return cats.map(function (c, i) { return { c: c, i: i }; }).sort(function (a, b) {
      if (d.multi && (a.c.pl || '') !== (b.c.pl || '')) return a.i - b.i;
      var x = a.c.id in at ? at[a.c.id] : 1e6 + a.i, y = b.c.id in at ? at[b.c.id] : 1e6 + b.i;
      return x - y;
    }).map(function (x) { return x.c; });
  }
  function renameCat(c) {
    var home = catHome(c.id);
    UI.prompt(T('Name for {x}', { x: RAW(c.name) }), ownName(c.id) || '', function (v) {
      var p = prefs(home.p), n = p.names || (p.names = {}), m = n[kind] || (n[kind] = {});
      v = String(v || '').trim();
      if (v) m[home.id] = v; else delete m[home.id];          // empty: back to the provider's name
      Store.upsertPlaylist(home.p);
      reshow();
    });
  }
  // Move: every category of this kind in the Arrange list (OK picks one up, Up and Down move it).
  function moveCats(focus) {
    var d = data[kind]; if (!d || typeof Arrange === 'undefined') return;
    var labels = catLabels(d), cats = ownOrder(d.cats.filter(function (c) { return !c.head; }), d);
    Arrange.open({ title: kind === 'series' ? T('Order show categories') : T('Order movie categories'), focus: focus,
      rows: cats.map(function (c) { return { key: String(c.id), name: RAW(labels[c.id] || c.name) }; }),
      save: function (order) {
        var by = {};
        order.forEach(function (id) { var home = catHome(id), p = prefs(home.p), o = p.order || (p.order = {}); (by[home.p.id] = by[home.p.id] || { p: home.p, ids: [] }).ids.push(home.id); o[kind] = by[home.p.id].ids; });
        Object.keys(by).forEach(function (k) { Store.upsertPlaylist(by[k].p); });
      },
      reset: function () { vodPls().forEach(function (q) { var o = prefs(q).order; if (o && o[kind]) { delete o[kind]; Store.upsertPlaylist(q); } }); },
      done: function () { reshow(); } });
  }
  function cleanCat(n, pl) { var p = pl && Store.byId ? Store.byId(pl) : null; return p && p.names ? Names.cleanGroupWith(p.names, n) : Names.cleanGroup(n); }

  function renderCat(row, c) {
    if (!row._n) { row._n = U.el('span', 'name'); row._t = U.el('span', 'tag'); var b = U.el('div', 'txt'); b.appendChild(row._n); row.appendChild(b); row.appendChild(row._t); }
    row.classList.toggle('ghead', !!c.head);                    // a playlist's heading (several playlists on)
    row._n.textContent = String(c.id).charAt(0) === '_' ? T(c.name) : c.name;      // My list, All movies...: TiviBro's own; the rest are the provider's
    row._t.textContent = c.count != null ? String(c.count) : '';
  }
  /* Draws one row of the Movies or Shows list: poster (TheTVDB's when the provider's won't load), name, year, rating
     and progress. */
  function renderItem(row, it) {
    if (!row._n) {
      // A picture that won't load: TheTVDB's poster instead, if it has one (artfill.js).
      row._img = U.el('img', 'poster'); row._img.decoding = 'async'; row._img.onerror = function () { if (!Net.retryImage(this, true)) { this.style.visibility = 'hidden'; if (!VodTitles.failed(row._src, row._it, kind)) artFill(row._it); } };
      var b = U.el('div', 'txt'); row._n = U.el('span', 'name'); row._s = U.el('span', 'sub'); row._p = U.el('div', 'pbar'); row._pi = U.el('i'); row._p.appendChild(row._pi);
      b.appendChild(row._n); b.appendChild(row._s); b.appendChild(row._p);
      row._t = U.el('span', 'tag');
      row.appendChild(row._img); row.appendChild(b); row.appendChild(row._t);
    }
    var img = it.ep ? it.cover || '' : VodTitles.cover(it, kind);
    row._it = it;
    if (!img) artFill(it);
    // '' (not 'visible') shows the picture: 'visible' overrides the hidden screen, and on a box stays drawn over the
    // picture in fullscreen (a column of posters, issue #319).
    if (row._src !== img) {
      row._src = img; row._img._tries = 0;
      // A poster that already failed every try this session isn't asked for again: straight to the stand-in (artFill).
      var dead = img && Net.imageDead && Net.imageDead(img);
      row._img.style.visibility = img && !dead ? '' : 'hidden';
      if (img && !dead) row._img.src = img; else { row._img.removeAttribute('src'); if (dead) artFill(row._it); }
    }
    row._n.textContent = it.ep ? it.label : VodTitles.shown(it, kind);
    var d = data[kind], many = d && (!d.keep || Object.keys(d.keep).length > 2) && Object.keys(d.langs || {}).length > 2;
    var id = idOf(it), r = resumeOf(id), show = kind === 'series' && !it.ep;
    // A show's row: the episode you're on, and that episode's progress (none before you start it).
    var at = show ? r && r.l : '', bar = show ? r && r.ep && resumeOf(r.ep) : r;
    var cc = catsVL && catsVL.current(), mixed = !it.ep && cc && (cc.id === ALL || cc.id === NEW || cc.id === MY || cc.id === CW);
    row._s.textContent = it.ep ? niceDur(it.dur) : [at, it.year, stars(it.rating), it.q, many && it.lang, mixed && catName(it)].filter(Boolean).join('   ');
    if (bar && bar.dur) { row._p.style.display = ''; row._pi.style.width = Math.round(100 * bar.pos / bar.dur) + '%'; } else row._p.style.display = 'none';
    // ✓ for watched (not while it's being watched again: the bar shows then), ★ for My list.
    row._t.textContent = [!r && isWatched(id) && '✓', !it.ep && E().myList.indexOf(key(it)) >= 0 && '★'].filter(Boolean).join('  ');
  }

  function build() {
    // TMDB's answer for a show came in (series.js): shown if that show is on screen, on its page, the home or the list.
    if (typeof Series !== 'undefined') Series.onChange(function () {
      if (kind !== 'series' || Views.tab !== 'shows' || Views.full || !itemsVL) return;
      if (sp) spDraw(); else if (typeof VodHome !== 'undefined' && VodHome.open) VodHome.details(); else showInfo();
    });
    catsVL = new VList($('vodCats'), { render: renderCat, onSel: onCat, empty: 'No categories', visible: 11,
      onHover: function () { if (zone !== 'cats') setZone('cats'); }, onClick: function () { UI.press('ok'); } });
    itemsVL = new VList($('vodItems'), { render: renderItem, onSel: onItem, empty: 'Nothing here', visible: 11,
      onHover: function () { if (zone !== 'items') setZone('items'); }, onClick: function () { UI.press('ok'); } });
    built = true;
  }

  /* A big portal lists every category under Movies and Shows alike, and one is only known to be empty here once
     it's been read (issue #173: "series folders in Movies", read for a minute to show 0).  One that looks like the
     other kind goes to the end, under Probably shows / Probably movies, until it's opened: its name says so
     ("HINDI SERIES", "WEB SERIES", "DIZI"), or it has titles in the other list already. */
  var SHOWISH = /\b(series|serie|serial|serials|shows?|tv\s?shows?|web\s?series|dizi|dizileri|novelas?|seasons?|episodes?|s[eé]ries)\b/i;
  var MOVIEISH = /\b(movies?|films?|cinema|kino|filmes?|pel[ií]culas?)\b/i;
  function otherKind(d, c) {
    if (!d.browse || d.catItems[c.id] || (d.disk && d.disk[c.id] != null)) return false;          // read: its own count says
    var o = data[kind === 'series' ? 'movie' : 'series'];
    if (o && o.browse && ((o.catItems && o.catItems[c.id] && o.catItems[c.id].length) || (o.disk && o.disk[c.id] > 0))) return true;
    return nameSays(kind === 'series' ? 'movie' : 'series', c.name);
  }
  // The category's name says it's this kind only ("WEB SERIES" for series, "HINDI MOVIES" for movie).
  function nameSays(k, name) { var n = String(name || ''); return k === 'series' ? SHOWISH.test(n) && !MOVIEISH.test(n) : MOVIEISH.test(n) && !SHOWISH.test(n); }
  /* A category's language from its name, for a big portal's headings (issue #173: "by language folder"):
     "HINDI | MOVIES", "TAMIL SERIES", "|EN| ...", "DE - ...".  '' when the name doesn't say. */
  var LANG_WORDS = /^\W*(hindi|english|tamil|telugu|malayalam|kannada|marathi|bengali|bangla|gujarati|punjabi|urdu|odia|nepali|sinhala|arabic|turkish|persian|farsi|kurdish|spanish|french|german|italian|portuguese|dutch|polish|russian|ukrainian|romanian|greek|albanian|serbian|croatian|bosnian|bulgarian|hungarian|czech|swedish|norwegian|danish|finnish|korean|japanese|chinese|thai|vietnamese|filipino|tagalog|indonesian|malay)\b/i;
  /* The same words anywhere in a name ("BOLLYWOOD HINDI", "NEW TAMIL MOVIES", "AMAZON PRIME TELUGU"; issue #173), for
     folders by language, where a word later in the name is as good a sign. */
  var LANG_ANY = new RegExp('\\b' + LANG_WORDS.source.slice(4), 'i');
  function catLang(name, any) {
    var n = String(name || ''), w = LANG_WORDS.exec(n) || (any ? LANG_ANY.exec(n) : null);
    if (w) return w[1].charAt(0).toUpperCase() + w[1].slice(1).toLowerCase();
    var m = /^\s*[|\[]\s*([A-Za-z]{2,4})\s*[|\]]/.exec(n) || /^\s*([A-Z]{2,3})\s*(?:[|:]|\s[-–])\s/.exec(n);
    var code = m && m[1].toUpperCase();
    return code && VodView.known(code) ? VodView.langName(code) : '';
  }
  // A big portal's categories by language, each language where its first category was, with a heading each.
  // any: a language word anywhere in a name counts (folders by language).
  function byLang(cats, any) {
    var groups = [], at = {};
    cats.forEach(function (c) { var l = catLang(c.name, any); if (at[l] === undefined) { at[l] = groups.length; groups.push({ l: l, cats: [] }); } groups[at[l]].cats.push(c); });
    if (groups.filter(function (g) { return g.l && g.cats.length > 1; }).length < 2) return cats;
    var out = [];
    groups.forEach(function (g) { if (g.l) out.push({ id: '@lang:' + g.l, head: true, name: g.l }); else if (out.length) out.push({ id: '@lang:', head: true, name: I18n.t('Other categories') }); out = out.concat(g.cats); });
    return out;
  }
  /* Folders by language (Settings > Movies and shows > Categories by language, off at first; issue #173: "separate
     folders for movies and TV shows based on language").  The language headings above, each turned into one row that
     opens its categories, with a row back to every language.  Only rows change: nothing more is read or kept, so a
     1 GB TV with a 60,000-title portal is no worse off.  The open folder is kept per kind, like the category. */
  var FOLDER = '@folder:', UP = '@up';
  /* A Stalker portal's folders (discussion #248: "English collection" with Horror, Comedy... in it).  Its subfolders come
     as categories "158~4496" named "English collection / Horror" (service/stalker.js subFolders): the list shows the
     collection once, as a row that opens it, and inside it the collection's own titles and its subfolders by their
     short names, under a row back.  SUB + parent id: the row that opens one; SUBUP: the row back. */
  var SUB = '@sub:';
  var SUBUP = '@subup';
  function subOpen() { try { return localStorage.getItem('tivibro.vodSub.' + kind) || ''; } catch (e) { return ''; } }
  function setSub(v) { try { if (v) localStorage.setItem('tivibro.vodSub.' + kind, v); else localStorage.removeItem('tivibro.vodSub.' + kind); } catch (e) {} }
  function parentOf(id) { var m = /^(.+)~[^~]+$/.exec(String(id)); return m ? m[1] : ''; }
  // The categories (rows of a big portal) with subfolders put in their collections; labels: the names shown.
  function bySub(cats, labels) {
    var kids = {};
    cats.forEach(function (c) { var pid = !c.head && parentOf(c.id); if (pid) (kids[pid] || (kids[pid] = [])).push(c); });
    if (!Object.keys(kids).length) return cats;
    var open = subOpen();
    if (open && kids[open]) {
      var parent = cats.filter(function (c) { return String(c.id) === open; })[0];
      colTitle(parent ? labels[parent.id] || parent.name : '');
      return [{ id: SUBUP, name: '‹ ' + I18n.t('Categories'), subUp: true }].concat(parent ? [parent] : [], kids[open]);
    }
    return cats.filter(function (c) { return c.head || !parentOf(c.id); }).map(function (c) {
      var k = kids[String(c.id)];
      return k ? { id: SUB + c.id, name: labels[c.id] || c.name, subOf: String(c.id), count: k.length, pl: c.pl || '' } : c;
    });
  }
  // A subfolder's name inside its collection: "Horror", not "English collection / Horror".
  function shortName(name) { var at = String(name).lastIndexOf(' / '); return at > 0 ? String(name).slice(at + 3) : name; }
  // Into a collection (its row) or back out of it (the row back), on the row it came from.
  function openSub(c) {
    var left = subOpen();
    setSub(c.subUp ? '' : c.subOf);
    var cl = catList(), at = c.subUp ? cl.findIndex(function (x) { return x.subOf === left; }) : cl.findIndex(function (x) { return !x.subUp && !x.head; });
    catsVL.setItems(cl, Math.max(0, at)); onCat(catsVL.sel, catsVL.current()); hints();
  }
  function folderOpen() { try { return localStorage.getItem('tivibro.vodFolder.' + kind) || ''; } catch (e) { return ''; } }
  function setFolder(f) { try { if (f) localStorage.setItem('tivibro.vodFolder.' + kind, f); else localStorage.removeItem('tivibro.vodFolder.' + kind); } catch (e) {} }
  // With categories ordered by name too: each folder's categories then come from A to Z.
  function foldersOn() { return !!Store.settings.vodLangFolders && !kidsOn(); }
  // A Kids profile (profiles.js): only the categories picked for it, Continue watching and its own My list.
  function kidsOn() { return typeof Profiles !== 'undefined' && Profiles.kids(); }
  /* The column's heading names the language folder that's open (issue #173), so it stays in sight while the
     list scrolls; "Categories" otherwise. */
  function colTitle(name) {
    var list = typeof document !== 'undefined' && document.getElementById && document.getElementById('vodCats');
    var t = list && list.parentNode.querySelector('.col-title');
    if (t) t.textContent = name || I18n.t('Categories');
  }
  // The categories (after byLang) as folders, or one folder's categories when it's open.
  function inFolders(cats) {
    if (!cats.some(function (c) { return c.head; })) return cats;     // no languages found: the plain list
    var groups = [], g = null;
    cats.forEach(function (c) { if (c.head) { g = { name: c.name, cats: [] }; groups.push(g); } else if (g) g.cats.push(c); });
    var open = folderOpen(), mine = groups.filter(function (x) { return x.name === open; })[0];
    colTitle(mine ? mine.name : '');
    if (mine) return [{ id: UP, name: '‹ ' + I18n.t('Every language'), up: true }].concat(mine.cats);
    return groups.map(function (x) { return { id: FOLDER + x.name, name: x.name, folder: x.name, count: x.cats.length, cats: x.cats }; });
  }
  /* The categories by language for the folders, the hidden ones (hid: { id: 1 }) left out first, so a language
     hidden whole (Hide this language) has no folder left, and a folder counts only what it shows (issue #173). */
  function forFolders(cats, hid) { return byLang(cats.filter(function (c) { return !hid[c.id]; }), true); }
  // Settings' Hide adult channels hides adult movie and show categories too (not only listed last behind the PIN).
  function hideAdult() { return typeof Filter !== 'undefined' && !!(Filter.conf && Filter.conf().adult); }
  // The Probably movies / Probably shows row (catList), folded or open, per kind until TiviBro restarts.
  var ELSE = '@elsewhere', elseOpen = {};
  function toggleElse() {
    elseOpen[kind] = !elseOpen[kind];
    var cl = catList(), at = cl.findIndex(function (x) { return x.id === ELSE; });
    catsVL.setItems(cl, Math.max(0, at)); onCat(catsVL.sel, catsVL.current()); hints();
  }
  /* The category list on the left of Movies or Shows: Continue watching, My list, Newest, Recently added, then the
     playlist's categories in your order, with a big portal's languages and collections, and the other kind's
     categories folded into one row at the end. */
  function catList() {
    var d = data[kind];
    if (!d) return [];
    var counts = memo(d, 'counts', function () { var n = {}; d.items.forEach(function (it) { n[it.cat] = (n[it.cat] || 0) + 1; }); return n; });
    // My list's count is what it shows: a title the provider no longer lists isn't counted (issue #496: 3, with 1 shown).
    var mine = byKeys(d, E().myList).length;
    var cw = continueList().length;
    var out = [];
    var codes = Object.keys(d.langs || {}).filter(Boolean);
    if (codes.length > 1) {
      var on = d.keep ? Object.keys(d.keep).filter(function (c) { return c && d.langs[c]; }) : codes;
      out.push({ id: LANGS, name: 'Languages', count: on.length === codes.length ? 'all' : on.slice(0, 2).join(', ') + (on.length > 2 ? ' +' + (on.length - 2) : '') + (on.length ? '' : 'untagged') });
    }
    // Continue watching and All can be left out of the list (Settings > Movies and shows, discussion #275).
    var st = Store.settings;
    if (cw && st.vodListCW !== false) out.push({ id: CW, name: 'Continue watching', count: cw });
    out.push({ id: MY, name: 'My list', count: mine });
    if (st.vodListAll !== false) out.push(d.browse ? { id: ALL, name: kind === 'series' ? 'Newest shows' : 'Newest movies', count: d.recent.filter(function (it) { return !it.adult; }).length }
      : { id: ALL, name: kind === 'series' ? 'All shows' : 'All movies', count: memo(d, 'grown', function () { return d.items.filter(function (it) { return !it.adult; }).length; }) });
    // Recently added (discussion #60): the newest titles across every category, when the provider says when each was added.
    var fresh = recentList().length;
    if (fresh) out.push({ id: NEW, name: 'Recently added', count: fresh });
    var hid = {}; vodPls().forEach(function (q, n) { hiddenCats(kind, q).forEach(function (c) { hid[(n && d.multi ? q.id + ':' : '') + c] = 1; }); });
    var later = [], section = null;
    /* The name rules take "HINDI | " off a category, which on a big provider leaves "UPCOMING MOVIES" four
       times, one per language (issue #118).  Names that would come out the same keep the provider's own. */
    var labels = catLabels(d), cats = d.cats;
    // Settings > Movies and shows > Order categories: by name (each playlist's own, several playlists on).
    if (Store.settings.vodCatSort !== 'name') cats = ownOrder(cats, d);
    if (Store.settings.vodCatSort === 'name') cats = d.cats.slice().sort(function (a, b) { return d.multi && (a.pl || '') !== (b.pl || '') ? 0 : String(labels[a.id] || a.name).localeCompare(String(labels[b.id] || b.name), undefined, { sensitivity: 'base', numeric: true }); });
    var elsewhere = [];
    // A big portal by language, when its category names say (no playlist headings then: one portal).
    if (!d.multi && foldersOn()) cats = forFolders(cats, hid);
    else if (!d.multi && Store.settings.vodCatSort !== 'name' && d.browse) cats = byLang(cats);
    colTitle('');
    if (!d.multi && foldersOn()) cats = inFolders(cats);
    var inSub = false;
    if (!d.multi && d.browse && !kidsOn()) { cats = bySub(cats, labels); inSub = cats.some(function (c) { return c.subUp; }); }
    // Inside an opened collection its folders all stay in view (the folding row is for the top list only).
    var inSubOpen = inSub;
    cats.forEach(function (c) {
      // A collection's row goes with the other kind's categories too, when the collection looks like the other kind.
      if (c.subOf && !inSubOpen && !hid[c.subOf] && otherKind(d, { id: c.subOf, name: c.name }) && !(catsVL && catsVL.current() && catsVL.current().id === c.id)) { elsewhere.push(c); return; }
      /* A collection read and found empty of this kind leaves the list as a category does (discussion #248: a movie
         collection read under Shows stayed there, empty). */
      if (c.subOf && !inSubOpen && d.browse && (d.catItems[c.subOf] ? !d.catItems[c.subOf].length : d.disk && d.disk[c.subOf] === 0) && !(catsVL && catsVL.current() && catsVL.current().id === c.id)) return;
      if (c.head || c.folder || c.up || c.subOf || c.subUp) { out.push(c); return; }
      if ((!counts[c.id] && !d.browse) || hid[c.id]) return;
      /* A big portal lists every category under both Movies and Shows (issue #118: "ENGLISH | SERIES" in Movies, with
         0 movies, its shows in Shows only): one found empty leaves the list, unless it's the one you're on. */
      if (d.browse && (d.catItems[c.id] ? !d.catItems[c.id].length : d.disk && d.disk[c.id] === 0) && !(catsVL && catsVL.current() && catsVL.current().id === c.id)) return;
      var name = inSub ? shortName(labels[c.id] || c.name) : labels[c.id];
      // A big portal browsed by category: every category, its count once it's been opened.
      var n = d.browse ? countText(d, c.id) : counts[c.id];
      // Adult by the provider's list as read, or by its name now (a list kept from before the word list grew).
      var adult = !!(d.adultCat && d.adultCat[c.id]) || VodView.ADULT.test(c.name || ''), row = { id: c.id, name: name, count: n, adult: adult, pl: c.pl || '' };
      if (adult) { if (!hideAdult()) later.push(row); return; }
      if (!inSubOpen && otherKind(d, c) && !(catsVL && catsVL.current() && catsVL.current().id === c.id)) { elsewhere.push(row); return; }
      // Several playlists: a heading with the playlist's name above its categories.
      if (d.multi && (c.pl || '') !== section) { section = c.pl || ''; var pp = section ? Store.byId(section) : Store.playlist; out.push({ id: '@' + (section || 'first'), head: true, name: (pp && pp.name) || 'Playlist' }); }
      out.push(row);
    });
    // A heading left with nothing under it (its categories hidden, empty or elsewhere) goes.
    out = out.filter(function (r, i) { return !r.head || (out[i + 1] && !out[i + 1].head); });
    /* The other kind's categories (discussion #248: a portal with no shows of its own listed every movie category
       under Shows) are one row at the end, folded until OK opens them; OK on it again folds them back. */
    if (elsewhere.length) {
      var open = !!elseOpen[kind];
      out.push({ id: ELSE, elseRow: true, name: (open ? '▾ ' : '▸ ') + (kind === 'series' ? I18n.t('Probably movies') : I18n.t('Probably shows')), count: elsewhere.length });
      if (open) out = out.concat(elsewhere);
    }
    out = out.concat(later);
    if (kidsOn()) out = out.filter(function (r) { return r.id === CW || r.id === MY || (!r.head && !r.folder && !r.up && !r.subOf && !r.subUp && !r.adult && r.id !== LANGS && r.id !== ALL && r.id !== NEW && Profiles.catOk(kind, r.id)); });
    return out;
  }
  /* What a list works out from all its titles, kept with it until its titles change (another array or another count):
     the title by key, the count per category, the newest.  With 100,000 titles on a 1 GB TV, working them out at every
     opening of Movies held the remote for seconds (issue #226). */
  function memo(d, name, fn) {
    var c = d._memo;
    if (!c || c.arr !== d.items || c.n !== d.items.length) c = d._memo = { arr: d.items, n: d.items.length };
    return name in c ? c[name] : (c[name] = fn());
  }
  // Each title's place in the list, by its key: Continue watching and My list look up their few keys.
  /* Grown, not made again, when titles were only added at the end (a big portal's category read: making it again
     over 60,000 titles took more than a quarter of a second on a 1 GB TV, discussion #248). */
  function placeOf(d) {
    var c = d._place;
    if (!c || c.arr !== d.items || c.n > d.items.length) c = d._place = { arr: d.items, n: 0, m: {} };
    for (var i = c.n; i < d.items.length; i++) c.m[key(d.items[i])] = i;
    c.n = d.items.length;
    return c.m;
  }
  // Titles for some keys, in the list's own order.
  function byKeys(d, keys) {
    var m = placeOf(d), at = [];
    keys.forEach(function (k) { if (m[k] != null) at.push(m[k]); });
    return at.sort(function (a, b) { return a - b; }).map(function (i) { return d.items[i]; });
  }
  function continueList() {
    var d = data[kind]; if (!d) return [];
    var r = E().resume, out = [];
    byKeys(d, Object.keys(r)).forEach(function (it) { var x = r[key(it)]; if (x && x.pos > 60 && !finished(x.pos, x.dur)) out.push({ it: it, at: x.at }); });
    return out.sort(function (a, b) { return b.at - a.at; }).map(function (x) { return x.it; });
  }
  /* A category as a full-screen wall of posters (Hitesh, issue #118).  On a big portal a category not read yet is
     read first (up to a minute); Back on the wall comes back here, on the same category. */
  function asWall(c) {
    var d = data[kind], k = kind, tries = 0;
    (function when() {
      var list = itemsFor(c.id);
      if (!list.length && d && d.browse && d.catItems[c.id] === null && tries++ < 200 && data[k] === d) {
        if (tries === 1) U.toast('Loading ' + c.name + '…');
        return setTimeout(when, 300);
      }
      if (kind !== k || !catsVL || catsVL.current() !== c) return;
      if (!list.length) { itemsVL.empty = 'Nothing here'; itemsVL.setItems([], 0); setZone('items'); return; }
      homeMode = true; showFromHome = false;
      // A big portal's category past its newest 2,000: the wall reads on near its end too (discussion #248).
      var more = d && d.browse ? function () { moreCat(d, k, c.id, function () { VodHome.wallGrow(c.id, itemsFor(c.id)); }); } : null;
      VodHome.wallOf(k, homeApi, c, list, function () {
        homeMode = false; VodHome.hide(); listHandler();
        // Back on the same category (opening a show from the wall builds the list again).
        var i = catsVL.items.findIndex(function (x) { return x.id === c.id; });
        if (i >= 0 && catsVL.current() !== catsVL.items[i]) catsVL.select(i);
        var cc = catsVL.current(); if (cc && cc.id === c.id) { itemsVL.setItems(itemsFor(c.id), 0); onItem(); }
        setZone('cats'); hints();
      }, more);
    })();
  }
  // A folder row or the row back out of one: rows that open other rows, not titles.
  function isNav(cid) { return cid === UP || cid === SUBUP || cid === ELSE || String(cid).indexOf(FOLDER) === 0 || String(cid).indexOf(SUB) === 0; }
  function itemsFor(cid) {
    var d = data[kind];
    if (!d) return [];
    if (cid === CW) return continueList();
    if (cid === LANGS || isNav(cid)) return [];
    if (cid === NEW) return recentList();
    if (cid === WATCHED) return watchedList();
    if (cid === MY) return sorted(byKeys(d, E().myList));
    if (cid === ALL) return sorted((d.browse ? d.recent : d.items).filter(function (it) { return !it.adult; }), 'added');
    if (d.browse) {
      if (d.catItems[cid]) { if (touch(d, cid)) saveBrowse(kind, d); return sorted(d.catItems[cid].slice()); }
      browseCat(d, kind, cid);
      itemsVL.empty = 'Loading this category from the portal…';
      return [];
    }
    var byCat = memo(d, 'byCat', function () { var m = {}; d.items.forEach(function (it) { (m[it.cat] || (m[it.cat] = [])).push(it); }); return m; });
    return sorted((byCat[cid] || []).slice());
  }
  /* The n newest titles (not adult, with a date), newest first, in one pass: sorting all of a big portal's titles
     for them took about half a second on a 1 GB TV after every category read (discussion #248).  Titles added at
     the same time keep the list's order, as the sort did. */
  function newest(items, n) {
    var top = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.adult || !(it.added > 0) || (top.length === n && it.added <= top[n - 1].added)) continue;
      var j = top.length < n ? top.length : n - 1;
      while (j > 0 && top[j - 1].added < it.added) { top[j] = top[j - 1]; j--; }
      top[j] = it;
    }
    return top;
  }
  // The newest 100 titles, newest first: what Recently added shows.
  /* The Watched shelf (discussion #36): movies with a ✓, or shows with an episode watched (and the shows in Continue
     watching, from before the shelf), the latest first.  Marks made before the shelf have no time and come last, in
     the list's order. */
  function watchedList() {
    var d = data[kind]; if (!d) return [];
    var when = {}, out = [];
    if (kind === 'series') {
      var r = E().resume, sw = E().showsWatched || {};
      Object.keys(r).forEach(function (k) { if (r[k] && r[k].ep) when[k] = r[k].at || 1; });
      Object.keys(sw).forEach(function (k) { when[k] = Math.max(+sw[k] || 1, +when[k] || 0); });
    } else when = seen();
    byKeys(d, Object.keys(when)).forEach(function (it, i) { var t = when[key(it)]; if (t) out.push({ it: it, t: +t || 0, i: i }); });
    return out.sort(function (a, b) { return b.t - a.t || a.i - b.i; }).map(function (x) { return x.it; });
  }
  function recentList() {
    var d = data[kind]; if (!d) return [];
    return memo(d, 'recent', function () { return newest(d.items, 100); }).slice();
  }
  /* Settings > Movies and shows > Order movies and shows (discussion #60): the provider's own order (All:
     newest first, as always), recently added, A to Z, or rating. */
  function sorted(list, dflt) {
    var how = Store.settings.vodSort || 'provider';
    if (how === 'provider') how = dflt || '';
    if (how === 'added') list.sort(function (a, b) { return (b.added || 0) - (a.added || 0); });
    else if (how === 'name') VodTitles.byName(list, kind);      // by the provider's titles, or the ones shown
    else if (how === 'rating') list.sort(function (a, b) { return (+b.rating || 0) - (+a.rating || 0); });
    else if (how === 'year') list.sort(function (a, b) { return yearOf(b) - yearOf(a); });
    // Reverse the order (Settings > Movies and shows, or Red on the home): any of them turned round.
    if (Store.settings.vodSortReverse) list.reverse();
    return list;
  }
  function yearOf(it) { var m = /\((19|20)\d\d\)/.exec(it.name || ''); return +(it.year || (m ? m[0].slice(1, 5) : 0)) || 0; }
  /* A title's category name, shown on its row in All, Recently added, My list and Continue watching (discussion #60)
     and in Search (discussion #36: several versions of one film told apart).  k: 'movie' or 'series', else the kind open. */
  var catNames = null, catNamesFor = null;
  function catName(it, k) {
    var d = data[k || kind], id = it && it.cat; if (id == null) return '';
    // A title from the helper's search on another playlist keeps its provider's id; the merged list prefixes it.
    if (d && d.multi && it.pl && String(id).indexOf(it.pl + ':') !== 0) id = it.pl + ':' + id;
    // That kind isn't loaded (a lean TV searching through the helper): its playlist's own list, if kept this session.
    if (!d) { var one = sets[k || kind] && sets[k || kind][it.pl || (Store.playlist && Store.playlist.id)]; return one ? nameIn(one.cats, it.cat) : ''; }
    // The other kind (Search): its category's own name (your renames are kept per kind and apply when it's open).
    if (k && k !== kind) return nameIn(d.cats, id);
    if (catNamesFor !== d || catNames !== d._labels) { catNames = catLabels(d); catNamesFor = d; }
    return catNames[id] || '';
  }
  function nameIn(cats, id) { var c = (cats || []).filter(function (x) { return String(x.id) === String(id); })[0]; return c ? c.name : ''; }

  // Movies and shows for Search: whatever is loaded (prepare() loads them when Search opens).
  /* The movies loaded, as they are (no copy: allItems makes an object for each title, and FromStart looking up every
     movie on now through it made the TV wait seconds for each press on a 188,000-title list), and whether one may be
     shown here (not adult, a Kids profile's categories). */
  function movieItems() { return data.movie ? data.movie.items : null; }
  function movieOk(it) { return !!it && !it.adult && (!kidsOn() || Profiles.catOk('movie', it.cat)); }
  function allItems() {
    var out = [];
    ['movie', 'series'].forEach(function (k) {
      var d = data[k];
      if (d) d.items.forEach(function (it) { if (!it.adult && (!kidsOn() || Profiles.catOk(k, it.cat))) out.push({ it: it, kind: k }); });
    });
    return out;
  }
  /* Search looks inside Movies and Shows without opening them first: the lists load from the TV's
     cache (or the provider, once) when Search opens.  Only the kinds the provider offers. */
  var preparing = null;
  function offeredBy(p) { p = p || {}; var v = p.vod || {}; return p.type === 'xtream' || p.type === 'stalker' || v.m3u ? ['movie', 'series'].filter(function (k) { return k === 'movie' ? v.movies : v.series; }) : []; }
  // What any playlist in use offers (several playlists on: all of them together).
  function offered() {
    var out = [], ls = Store.loaded ? Store.loaded() : [Store.playlist || {}];
    ls.forEach(function (p) { offeredBy(p).forEach(function (k) { if (out.indexOf(k) < 0) out.push(k); }); });
    return ['movie', 'series'].filter(function (k) { return out.indexOf(k) >= 0; });
  }
  function prepare() {
    var want = offered().filter(function (k) { return !data[k]; });
    if (!want.length) return Promise.resolve(false);
    if (preparing) return preparing;
    preparing = Promise.all(want.map(function (k) { return load(k).catch(function (e) { Log.warn('vod', 'Search could not load ' + k + ': ' + (e && e.message || e)); }); }))
      .then(function () { preparing = null; return true; });
    return preparing;
  }
  // For Search's empty message: 'none' (the provider has no movies or shows), 'loading' or 'ready'.
  function searchState() { var o = offered(); return !o.length ? 'none' : lean() ? 'ready' : o.some(function (k) { return !data[k]; }) ? (preparing ? 'loading' : 'none') : 'ready'; }
  /* Open a movie or show found in Search the way the Movies or Shows screen would: that screen opens on
     All, on the title, then a movie plays (Back returns to it there) or a show lists its episodes. */
  var pending = null;
  function openItem(x) {
    pending = x;
    Views.switchTab(x.kind === 'series' ? 'shows' : 'movies');
  }
  function openPending(k) {
    var x = pending;
    if (!x || x.kind !== k) return;
    pending = null;
    var cats = catsVL.items, ai = cats.findIndex(function (c) { return c.id === ALL; });
    if (ai >= 0) { catsVL.setItems(cats, ai); itemsVL.setItems(itemsFor(ALL), 0); }
    var at = itemsVL.items.findIndex(function (it) { return it === x.it || (it.id === x.it.id && (it.pl || '') === (x.it.pl || '')); });
    if (at >= 0) itemsVL.setItems(itemsVL.items, at);
    setZone('items'); onItem();
    if (k === 'series') openSeries(x.it, x.ep ? function (eps) {
      var e = eps.filter(function (y) { return String(y.id) === String(x.ep); })[0];
      if (e) { showSeason(e); onItem(); play(e, !!x.fromStart); }
    } : null);
    else play(x.it, !!x.fromStart);
  }

  var catDeb = U.debounce(function (c) {
    if (episodes) { if (c && c.season != null) { itemsVL.setItems(seasonEps(c.season), 0); onItem(); } return; }
    if (!c || c.head) return;
    var shut = c.adult && !adultOpen();
    itemsVL.empty = c.id === LANGS ? 'Press OK to pick which languages show' : c.folder ? T('OK opens this language\'s categories') : c.up ? T('OK goes back to every language') : c.subOf ? T('OK opens its folders') : c.subUp ? T('OK goes back to every category') : c.elseRow ? (elseOpen[kind] ? T('OK folds them away') : T('Categories that look like the other kind.  OK shows them.')) : shut ? 'Press OK and enter the PIN' : 'Nothing here';
    itemsVL.setItems(shut ? [] : itemsFor(c.id), 0); onItem();
    readOn();
  }, 200);
  // With a PIN set (Settings > Parental controls, for channels), adult categories open only after it.
  var adultUnlocked = false;
  function adultOpen() { return adultUnlocked || !Parental.enabled() || (Store.settings.pinScope !== 'channels' && Store.settings.pinScope !== 'both'); }
  // The category you're on, kept for the next time Movies or Shows opens (issue #173).
  // Settings > Appearance > Show a group's channels: When you press OK (discussion #258): OK or Right shows the category.
  function onCat(i, c) { if (!Store.settings.groupsOnOk || !c || isNav(c.id) || c.id === LANGS) catDeb(c); if (zone === 'cats') hints(); try { if (c && c.id != null) localStorage.setItem('tivibro.vodCat.' + kind, String(c.id)); } catch (e) {} }
  function keptCat() { try { return localStorage.getItem('tivibro.vodCat.' + kind); } catch (e) { return null; } }
  var infoDeb = U.debounce(fetchInfo, 400);
  function onItem() {
    showInfo(); infoDeb();
    // Near the end of a big portal's category (its newest CAT_MAX shown): the next ones (moreCat).
    var d = data[kind], c = catsVL && catsVL.current();
    if (d && d.browse && c && Array.isArray(d.catItems[c.id]) && itemsVL.sel >= itemsVL.items.length - 30) moreCat(d, kind, c.id);
  }

  /* A provider's show with no trailer of its own: TMDB's, with your token (series.js finds the show). */
  var tmdbTr = {}, tmdbTrP = {};
  var saidNoToken = false;
  /* The TMDB token as of the last trailer look-up.  One added or changed since (Settings > Online services, the phone or
     the web editor) clears what was found without it, so titles with no trailer look again without a restart
     (discussion #36: trailers only showed up after restarting the app). */
  var trTok = null;
  /* Summaries and genres in the viewer's language (Metadata language: Automatic is TiviBro's own): from TMDB or
     TheTVDB when they have them in it, else the provider's stay.  English on Automatic keeps the provider's, which
     are nearly always English already, and asks only TMDB, with the viewer's own token, for the pictures (fillIn). */
  var mvLocal = {}, mvLocalN = 0, detLang = null;
  function metaLang() { return typeof MediaStore !== 'undefined' && MediaStore.preferences ? MediaStore.preferences() : { language: 'en', languageSet: 'auto' }; }
  function wantLocal(kindOf) {
    var p = metaLang();
    return (p.language !== 'en' || (p.languageSet && p.languageSet !== 'auto')) && typeof Media !== 'undefined' && !!Media.metaWho && !!Media.metaWho(kindOf);
  }
  // Who gives a kind's details now (Movies: details from, Shows: details from), or ''.
  function whoOf(kindOf) { return typeof Media !== 'undefined' && Media.metaWho && Media.metaWho(kindOf) || ''; }
  // Another language or source now: every movie's details are read again, in it.
  function langCheck() {
    var p = metaLang(), l = p.language + '|' + p.languageSet + '|' + whoOf('movie') + '|' + whoOf('show');
    if (l === detLang) return;
    if (detLang !== null) { info.clear(); mvLocal = {}; mvLocalN = 0; tmdbTr = {}; tmdbTrP = {}; tmdbMv = {}; }
    detLang = l;
  }
  /* A provider's movie's details in the viewer's language: by the TMDB id the provider gives, else by its name and year.  A
     promise of its details, or null; asked once per title. */
  function localMovie(tmdbId, name, year) {
    if (typeof Media === 'undefined' || !Media.metaWho || !Media.movieById || !Media.guideLookup || !(wantLocal('movie') || Media.metaWho('movie') === 'tmdb')) return Promise.resolve(null);
    var c = provTitle(name), id = tmdbOf(tmdbId), byId = id && Media.metaWho('movie') === 'tmdb';
    // The phone asks here too, without langCheck: the language and the source are part of what is kept.
    var k = metaLang().language + '|' + whoOf('movie') + '|' + (byId ? id : c.t + '|' + (year || c.y || ''));
    if (mvLocal[k]) return mvLocal[k];
    if (!byId && !c.t) return Promise.resolve(null);
    if (++mvLocalN > 500) { mvLocal = {}; mvLocalN = 1; }
    var p = (byId ? Media.movieById('tmdb:' + id) : Media.guideLookup(c.t, year || c.y, 'strong', '', ['en'])).then(function (r) { return r && r.metadata || null; }, function () { if (mvLocal[k] === p) delete mvLocal[k]; return null; });
    return (mvLocal[k] = p);
  }
  // What of them goes over the provider's own (m: plot, genre).  TheTVDB names genres in English only.
  function putLocal(m, x) {
    if (!x) return m;
    if (x.plot && (x.plotIn === metaLang().language || !m.plot)) { m.plot = x.plot; m.from = { id: x.id }; }
    if (x.genre && (!m.genre || (x.provider === 'TMDB' && (x.fallbackFields || []).indexOf('genre') < 0))) m.genre = x.genre;
    return m;
  }
  /* What the home's top has besides, as on Movies on now and for a show: the title as artwork and a large backdrop
     (the provider's is often missing, or a dead link), and the facts the provider leaves out. */
  function fillIn(m, x) {
    m.logo = x.logo || ''; m.bd = x.backdropHd || x.backdrop || '';
    if (!m.plot && x.plot) { m.plot = x.plot; m.from = { id: x.id }; }
    if (!m.year) m.year = x.year || '';
    if (!parseInt(m.dur, 10) && x.runtime) m.dur = x.runtime;
    if (!m.genre) m.genre = x.genre || '';
    if (!m.cast) m.cast = x.cast || '';
    if (!m.director) m.director = (x.directors || []).join(', ');
    m.rating = x.rating || '';
    if (/^tvdb:/.test(x.id || '')) m.from = { id: x.id };          // its pictures are credited too
  }
  /* A show's or an episode's summary: t (series.js) when it's in the viewer's language, else the provider's own, else
     t's again when the provider has next to nothing. */
  function plotOf(own, t) {
    own = own || '';
    if (t && t.plot && t.pin && t.pin === metaLang().language && wantLocal('show')) return t.plot;
    return own.length >= 40 ? own : (t && t.plot) || own;
  }
  function tokenCheck() {
    langCheck();
    var t = typeof MediaStore !== 'undefined' && MediaStore.tmdbToken ? MediaStore.tmdbToken() : '';
    if (t === trTok) return;
    if (trTok !== null) {
      tmdbTr = {}; tmdbTrP = {}; tmdbMv = {}; trSaid = {}; saidNoToken = false;
      info.forEach(function (m, k) { if (m && !m.trailer) info.delete(k); });
      Log.info('vod', 'TMDB token ' + (t ? 'changed' : 'removed') + ': trailers will be looked up again');
    }
    trTok = t;
  }
  function tmdbOn() {
    tokenCheck();
    // TMDB's or TheTVDB's, as Movies/Shows: details from say (media.js metaWho).
    var on = typeof MediaMoviePage !== 'undefined' && typeof MediaStore !== 'undefined' && typeof Media !== 'undefined' && !!Media.metaWho && !!Media.metaWho();
    // Said once in the log, so a report shows why a title has no trailer (discussion #36).
    if (!on && !saidNoToken) { saidNoToken = true; Log.info('vod', 'Trailers: no TMDB token and TheTVDB off, so only the provider\'s own trailers show'); }
    return on;
  }
  // Why a title has no trailer, in the log (once per title), for problem reports.
  var trSaid = {};
  function trNote(name, why) { if (trSaid[name]) return; trSaid[name] = 1; Log.info('vod', 'No trailer for "' + name + '": ' + why); }
  /* A provider's show with no trailer of its own: TMDB's, with your token.  By the TMDB id the provider gives in
     the show's details, else the one series.js knows, else asked now by name and year (discussion #36: missing on
     some shows, when the name hadn't been looked up yet).  A promise of the YouTube id or ''. */
  function showTrailer(it, passive) {
    if (!it) return Promise.resolve('');
    if (it.trailer) return Promise.resolve(it.trailer);
    var k = it.name + '|' + (it.year || '');
    if (tmdbTr[k]) return Promise.resolve(tmdbTr[k]);
    if (tmdbTrP[k] && !(it.tmdb && !tmdbTrP[k].byId)) return tmdbTrP[k];
    if (!tmdbOn()) return Promise.resolve('');
    // Only moving past a show (the list, the home): no new TMDB search for it, just the id already known.
    if (passive && !/^[0-9]+$/.test(String(it.tmdb || '')) && !(typeof Series !== 'undefined' && (Series.show(it.name, it.year, 'strong') || {}).id)) return Promise.resolve('');
    var p = showTmdbId(it).then(function (id) {
      if (!id) { trNote(it.name, 'the provider has none, and TMDB found no show by that name' + (it.year ? ' and year (' + it.year + ')' : '')); return ''; }
      return new Promise(function (res) { MediaMoviePage.trailerFor(/^(tmdb|tvdb):/.test(id) ? id : 'tmdb:tv:' + id, function (t) { if (!t) trNote(it.name, 'the provider has none, and TMDB has no YouTube trailer for ' + id); res(t || ''); }); });
    }).then(function (t) { tmdbTr[k] = t; if (!t && tmdbTrP[k] === p) setTimeout(function () { if (tmdbTrP[k] === p) delete tmdbTrP[k]; }, 600000); return t; }, function () { return ''; });
    p.byId = !!it.tmdb;
    return (tmdbTrP[k] = p);
  }
  /* A provider show's id on TMDB ('tmdb:tv:123', or another source's): the TMDB id in its details, else the show
     series.js matched, else asked now by name and year.  A promise ('' when none). */
  function showTmdbId(it) {
    if (/^[0-9]+$/.test(String(it.tmdb || '')) && MediaStore.tmdbToken()) return Promise.resolve('tmdb:tv:' + it.tmdb);
    var tv = typeof Series !== 'undefined' ? Series.show(it.name, it.year, 'strong') : null;
    if (tv && tv.id) return Promise.resolve(tv.id);
    var c = typeof Series !== 'undefined' && Series.clean ? Series.clean(it.name) : { t: it.name, y: '' };
    if (!c.t || !Media.tvByName) return Promise.resolve('');
    return Media.tvByName(c.t, it.year || c.y, 'strong').then(function (r) { return (r && r.metadata && r.metadata.id) || ''; }, function () { return ''; });
  }
  function fetchInfo() {
    var it = itemsVL.current();
    tokenCheck();
    if (it && !it.ep && kind === 'series') showTrailer(it, true);
    if (!it || it.ep || kind !== 'movie' || info.has(key(it))) return;
    loadInfo(it, function () { if (itemsVL.current() === it) showInfo(); });
  }
  /* A movie's details from the provider (its trailer, plot, cast…), then(): for the list, the home and the wall
     alike.  A movie with no trailer from the provider: TMDB's, with your token (discussion #36: none on Recently added). */
  function loadInfo(it, then) {
    var k = key(it), nm = it.name, yr = it.year;
    info.set(k, null);
    return Source.vodInfo(it.id, plOf(it, 'movie')).then(function (r) {
      var i = (r && r.info) || {}, md = (r && r.movie_data) || {};
      // The provider's trailer: a YouTube id, or a whole YouTube link.
      var m = { trailer: ytId(i.youtube_trailer || i.trailer), plot: i.plot || i.description || '', genre: i.genre || '', cast: i.cast || i.actors || '', director: i.director || '', dur: i.duration || '', year: (i.releasedate || i.release_date || '').slice(0, 4), cert: certOf(i), poster: i.movie_image || i.cover_big || '', backdrop: [].concat(i.backdrop_path || [])[0] || '', media: Caps.fromXtream(i), tmdb: tmdbOf(i.tmdb_id || i.tmdb || md.tmdb_id) };
      info.set(k, m);
      if (then) then();
      if (!it.adult) localMovie(m.tmdb, nm, m.year || yr).then(function (x) { if (x && info.get(k) === m) { if (wantLocal('movie')) putLocal(m, x); fillIn(m, x); if (then) then(); } });
      if (!m.trailer) m.tr = new Promise(function (res) { movieTrailer(i.tmdb_id || i.tmdb || md.tmdb_id, nm, m.year || yr, function (t) { if (t && info.get(k) === m) { m.trailer = t; if (then) then(); } res(t || ''); }); });
    }).catch(function () {});
  }
  /* A provider's show's ids for skip times (skipper.js): its TMDB id from the provider, else the show series.js
     matched (TMDB, or TheTVDB with its links). */
  function showIdsOf(series) {
    var t = tmdbOf(series.tmdb);
    if (t) return { tmdb: t };
    var sh = typeof Series !== 'undefined' && series.name ? Series.show(series.name, series.year, 'strong') : null;
    return sh && Media.idsOfMeta ? Media.idsOfMeta(sh) : {};
  }
  // A TMDB id as a provider gives it (a number, a string, sometimes "0" or a link): the number, or ''.
  // The age rating some providers give a movie (mpaa_rating, age): "PG-13", "16+"; nothing for 0, N/A or a long text.
  function certOf(i) { var c = String(i.mpaa_rating || i.mpaa || i.age || i.certification || '').trim(); return c && c.length <= 8 && !/^(0|n\/?a|none|not rated|-)$/i.test(c) ? c : ''; }
  function tmdbOf(v) { var m = /^\s*([1-9][0-9]{0,9})\s*$/.exec(String(v == null ? '' : v)); return m ? m[1] : ''; }
  /* A provider's movie's TMDB id, for skip times (skipper.js): from its row in the list, its details already
     loaded, or its details asked for now.  '' when the provider doesn't say. */
  function movieTmdb(it) {
    var known = tmdbOf(it.tmdb || it.tmdb_id) || (info.get(key(it)) || {}).tmdb;
    if (known) return Promise.resolve(known);
    return Source.vodInfo(it.id, plOf(it, 'movie')).then(function (r) { var i = (r && r.info) || {}, md = (r && r.movie_data) || {}; return tmdbOf(i.tmdb_id || i.tmdb || md.tmdb_id); }, function () { return ''; });
  }
  var tmdbMv = {};
  function movieTrailer(tmdbId, name, year, cb) {
    if (!tmdbOn()) return cb('');
    var noted = function (id) { return function (t) { if (!t) trNote(name, 'the provider has none, and TMDB has no YouTube trailer for ' + id); cb(t); }; };
    if (/^[0-9]+$/.test(String(tmdbId || '')) && MediaStore.tmdbToken()) return MediaMoviePage.trailerFor('tmdb:' + tmdbId, noted('tmdb:' + tmdbId));
    var c = provTitle(name);
    var k = c.t + '|' + (year || c.y || '');
    if (!c.t || !Media.guideLookup) return cb('');
    if (tmdbMv[k] !== undefined) return tmdbMv[k] ? MediaMoviePage.trailerFor(tmdbMv[k], noted(tmdbMv[k])) : cb('');
    tmdbMv[k] = '';
    Media.guideLookup(c.t, year || c.y, 'strong').then(function (r) {
      var id = r && r.metadata && r.metadata.id; if (!/^(tmdb|tvdb:movie):[0-9]+$/.test(id || '')) { trNote(name, 'the provider has none, and TMDB found no movie "' + c.t + '"' + (year || c.y ? ' (' + (year || c.y) + ')' : '')); return cb(''); }
      tmdbMv[k] = id; MediaMoviePage.trailerFor(id, noted(id));
    }, function () { cb(''); });
  }

  function mediaOf(it) { var m = it.ep ? null : (kind === 'movie' ? info.get(key(it)) : null); return it.ep ? it.media : m && m.media; }
  /* The info on the right of Movies or Shows for the focused title: its picture, facts, description, cast, rating and
     progress, from the provider and TMDB. */
  function showInfo() {
    var it = itemsVL.current(), box = $('vodInfo');
    box.innerHTML = '';
    if (!it) return;
    var m = it.ep ? null : (kind === 'movie' ? info.get(key(it)) : null);
    /* A show and its episodes, from TMDB (series.js) when you have a token: only what the provider's
       details leave out (a poster, a summary, the rating, genres, cast, an episode's title, summary and
       picture), and the summary in the viewer's language (plotOf).  The provider's own come first otherwise. */
    var tv = typeof Series !== 'undefined' && kind === 'series' ? (it.ep ? (series ? Series.show(series.name, series.year, 'strong') : null) : Series.show(it.name, it.year, 'strong')) : null;
    var te = tv && it.ep ? Series.episode(tv, it.season, it.num) : null;
    /* Hide spoilers (Settings > Movies and shows, discussion #36): an episode you haven't started keeps its number and air
       date, without its summary, its own title from TMDB, or a picture from it (the show's cover instead). */
    var spoil = !!(Store.settings.noSpoilers && it.ep && !isWatched(idOf(it)) && !resumeOf(idOf(it)));
    if (spoil && te) te = { air: te.air };
    var showCover = series && series.cover;
    // One in the viewer's language goes first.
    var poster = (!it.ep && ownCover(it, kind)) || (m && m.poster) || (it.ep ? (spoil ? showCover || (tv && tv.poster) : it.cover && it.cover !== showCover ? it.cover : (te && te.still) || it.cover) : it.cover || (tv && tv.poster)) || showCover || (tv && tv.poster);
    if (poster) { var img = U.el('img', 'vod-poster' + (it.ep && te && poster === te.still ? ' still' : '')); img.src = poster; img.onerror = function () { if (!Net.retryImage(this, true)) this.remove(); }; box.appendChild(img); }
    box.appendChild(U.el('h2', '', it.ep ? (te && te.t && /^S\d+ E[\d?]+\s*$/.test(it.label) ? it.label + '   ' + te.t : it.label) : VodTitles.of(it, kind)));
    var rating = stars(it.rating) || (tv && !it.ep && tv.rating ? '★ ' + tv.rating + ' TMDB' : '');
    var meta = [m && m.year || it.year || (!it.ep && tv && tv.year), (m && m.cert) || (!it.ep && tv && tv.cert) || '', niceDur(m && m.dur || it.dur), m && m.genre || (!it.ep && tv && tv.genre), !it.ep && tv && tv.network, it.ep && te && te.air ? T('aired {x}', { x: new Date(te.air + 'T12:00:00').toLocaleDateString(U.loc ? U.loc() : undefined, { year: 'numeric', month: 'short', day: 'numeric' }) }) : '', rating].filter(Boolean).join('   ');
    if (meta) box.appendChild(U.el('div', 'vod-meta', meta));
    // What the file is, from the provider's own scan of it: 4K, HDR or Dolby Vision, sound format.
    var md = mediaOf(it);
    if (md) {
      var lbl = Caps.label(md);
      if (lbl) box.appendChild(U.el('div', 'vod-media', lbl));
      var w = Caps.route(md, Store.settings.hdrRoute || 'auto').warn;
      if (w) box.appendChild(U.el('div', 'vod-meta warn', w));
    }
    var plot = (m && m.plot) || it.plot || (it.ep && it.plotEp) || '';
    if (tv) plot = plotOf(plot, it.ep ? te : tv);
    if (spoil && plot) plot = 'Summary hidden until you watch it (Hide spoilers is on).';
    if (plot) box.appendChild(U.el('p', 'vod-plot' + (spoil ? ' spoil' : ''), plot));
    var credit = U.tvdbCredit ? U.tvdbCredit(tv || (m && m.from)) : null; if (credit) box.appendChild(credit);
    if (m && m.cast) box.appendChild(U.el('div', 'vod-meta', T('Cast: {x}', { x: m.cast })));
    else if (tv && !it.ep && tv.cast) box.appendChild(U.el('div', 'vod-meta', T('Cast: {x}', { x: tv.cast })));
    if (m && m.director) box.appendChild(U.el('div', 'vod-meta', T('Director: {x}', { x: m.director })));
    var id = idOf(it), r = resumeOf(id);
    // A show: the episode you're on (its own resume point is only there for Continue watching).
    if (kind === 'series' && !it.ep) {
      var er = r && r.ep && resumeOf(r.ep);
      if (er) box.appendChild(U.el('div', 'vod-meta', stoppedAt(er, r.l)));
      else if (r && r.l) box.appendChild(U.el('div', 'vod-meta', T('Up next: {x}', { x: r.l })));
      r = null;
    }
    if (r && r.dur) box.appendChild(U.el('div', 'vod-meta', stoppedAt(r)));
    else if (isWatched(id)) box.appendChild(U.el('div', 'vod-meta', T('✓  Watched')));
  }

  /* ---------- series drill-down ---------- */
  var seriesAsk = 0;
  /* Opens a provider show: its page with seasons and episodes from the provider, and TMDB's details when there's a
     token.  then: called once it's open. */
  function openSeries(s, then) {
    if (homeMode) { toList(null, s); showFromHome = true; setZone('items'); }   // from the home's menu: the episodes are in the list
    $('vodTitle').textContent = T('Loading {x}', { x: VodTitles.of(s, 'series') });
    var mine = ++seriesAsk;
    series = s; episodes = null; spStart(s); hints();
    Source.seriesInfo(s.id, plOf(s, 'series')).then(function (r) {
      if (mine !== seriesAsk) return;                 // closed, or another show opened meanwhile
      if (!s.trailer) s.trailer = ytId(((r && r.info) || {}).youtube_trailer || ((r && r.info) || {}).trailer);   // a show's trailer, from its details
      var sin = (r && r.info) || {}; if (!s.tmdb && /^[0-9]+$/.test(String(sin.tmdb || sin.tmdb_id || ''))) s.tmdb = String(sin.tmdb || sin.tmdb_id);
      if (!s.trailer) showTrailer(s).then(function (t) { if (t && sp && sp.s === s) { spDraw(); hints(); } });
      var eps = [], byS = (r && r.episodes) || {};
      Object.keys(byS).sort(function (a, b) { return +a - +b; }).forEach(function (sn) {
        (byS[sn] || []).forEach(function (e) {
          var inf = e.info || {};
          eps.push({ ep: true, pl: s.pl, id: e.id, ext: e.container_extension || 'mp4', url: e.direct_source && Source.m3uVod(plOf(s, 'series')) ? e.direct_source : '', season: +sn, num: +e.episode_num || 0, media: Caps.fromXtream(inf),
            label: 'S' + sn + ' E' + (e.episode_num || '?') + '   ' + (e.title || '').replace(/^.*? - S\d+E\d+ - /i, ''),
            dur: inf.duration || '', plotEp: inf.plot || '', cover: inf.movie_image || s.cover });
        });
      });
      series = s; episodes = eps;
      $('vodTitle').textContent = VodTitles.of(s, 'series') + '   ' + T('{n} episodes', { n: eps.length });
      showSeason(eps[openAt(eps)] || null);
      onItem();
      hints();
      if (then) then(eps);
    }).catch(function () { if (mine !== seriesAsk) return; U.toast('Could not load that show'); $('vodTitle').textContent = VodTitles.of(s, 'series'); episodes = []; if (sp) { sp.loading = false; spDraw(); } });
  }
  // Open a show's episodes on one of them ('e' + id) and play it from where it stopped.
  function playEpisode(s, epId) {
    openSeries(s, function (eps) {
      var e = eps.filter(function (y) { return idOf(y) === epId; })[0];
      if (e) { showSeason(e); onItem(); play(e, false); }
    });
  }
  function closeSeries() {
    var s = series; episodes = null; series = null; seriesAsk++;
    spClose();
    var c = catsVL.current();
    var list = itemsFor(c ? c.id : ALL);
    itemsVL.setItems(list, Math.max(0, s ? list.findIndex(function (x) { return x === s || (x.id === s.id && (x.pl || '') === (s.pl || '')); }) : 0));
    $('vodTitle').textContent = kind === 'series' ? T('Shows') : T('Movies');
    onItem(); hints();
  }

  /* ---------- playback ---------- */
  function play(it, fromStart) {
    var id = idOf(it);
    var r = resumeOf(id), startAt = !fromStart && r && r.pos > 30 && !(U.isWatchedAt || function (p, d) { return d > 0 && (p >= d * 0.9 || p > d - 60); })(r.pos, r.dur) ? r.pos - 5 : 0;
    var meta = { id: id, media: mediaOf(it), title: it.ep ? (series ? VodTitles.of(series, 'series') : '') + '   ' + it.label : VodTitles.of(it, 'movie'), sub: it.ep ? '' : it.year || '', item: it, seriesKey: series ? pre(series) + 's' + series.id : null, showTmdb: it.ep && series ? tmdbOf(series.tmdb) : '', showIds: it.ep && series ? showIdsOf(series) : null, show: it.ep ? series : null, p: plOf(it, it.ep ? 'series' : 'movie').id || '', provider: true,
      show: it.ep ? series : null, kind: kind };     // show and kind: to open it again from the box's home screen (boxapp.js)
    // An M3U list's episodes carry their own link, and its movies' links are asked for (Source.movieLink).
    var link = it.ep ? Promise.resolve(it.url || Source.episodeUrl(it.id, it.ext, plOf(it))) : Source.movieLink(it.id, it.ext, plOf(it, 'movie'));
    link.then(function (url) {
      playingMeta = meta;
      Views.playVod(meta, url, startAt, function () { open(kind, true); });
    }, function (e) { U.toast((e && e.message) || 'Could not play that', 5000); });
  }
  // Save where playback is without stopping (the app going to the background).
  function checkpoint() {
    if (!playingMeta) return;
    var pos = Player.position, dur = Player.duration;
    // In the credits counts as watched too: webOS may close the app in the background, so stopped() never runs.
    if (dur > 60) { if (done(playingMeta.id, pos, dur)) toTrakt(playingMeta.item, true, playingMeta.show); if (playingMeta.seriesKey) markShow(playingMeta.seriesKey, playingMeta.item, episodes); Store.saveEdits(); }
  }
  function stopped() {
    if (!playingMeta) return;
    var pos = Player.position, dur = Player.duration;
    if (dur > 60) {
      if (done(playingMeta.id, pos, dur)) toTrakt(playingMeta.item, true, playingMeta.show);
      // A show tracks its latest episode too, for Continue watching.
      if (playingMeta.seriesKey) markShow(playingMeta.seriesKey, playingMeta.item, episodes);
      Store.saveEdits();
    }
    playingMeta = null;
  }
  /* An episode ended: the next one, as on Plex (upnext.js), with its picture, number, title and summary, counting
     down (or waiting, with Play the next one automatically off).  force: Next episode chosen at the credits
     (skipper.js): straight to it. */
  function ended(force) {
    var m = playingMeta, nx = null;
    if (m && m.item && m.item.ep && episodes) { var i = episodes.indexOf(m.item); nx = i >= 0 ? episodes[i + 1] : null; }
    if (nx) mark(m.id, true);
    var playNext = function () {
      if (!episodes || episodes.indexOf(nx) < 0) return;          // left the show meanwhile
      playingMeta = null;
      if (nx.season !== m.item.season) showSeason(nx); else itemsVL.setItems(itemsVL.items, Math.max(0, itemsVL.items.indexOf(nx)));
      play(nx, true);
    };
    if (nx && force) return playNext();
    stopped();
    if (nx) UpNext.hold();   // the curtain (upnext.js): no flash of the page before Up next
    Views.stopAll();
    open(kind, true);
    if (nx) upNext(nx, playNext);
  }
  /* Up next for a provider's episode (upnext.js, full screen): its picture and summary (TMDB's where the provider has
     none) with the show's logo art from TMDB (with your token; else its name in type), or the show's backdrop and no
     summary for one not seen yet with Hide spoilers on. */
  function upNext(nx, playNext) {
    var s = series || {}, tv = typeof Series !== 'undefined' && s.name ? Series.show(s.name, s.year, 'strong') : null, te = tv ? Series.episode(tv, nx.season, nx.num) : null;
    var spoil = !!(Store.settings.noSpoilers && !isWatched(idOf(nx)) && !resumeOf(idOf(nx)));
    var still = spoil ? '' : (nx.cover && nx.cover !== s.cover ? nx.cover : (te && te.still) || '');
    // The provider's label is often the file's name ("S01E10 Show"); UpNext keeps only a real episode name, else TMDB's.
    var own = String(nx.label || '').replace(/^S\d+ E\S*\s+/, ''), title = UpNext._ownTitle(own, (tv && tv.title) || s.name, '') || (!spoil && te && te.t) || '';
    UpNext.show({ image: still || (tv && (tv.backdropHd || tv.backdrop)) || s.cover || '', logo: (tv && tv.logo) || '', show: (tv && tv.title) || s.name || '', season: nx.season, episode: nx.num || null,
      line: T('Season {x}, episode {y}', { x: nx.season, y: nx.num || '?' }), title: title, runtime: nx.dur || '', aired: (te && te.air) || '', desc: spoil ? '' : String(te && te.pin ? plotOf(nx.plotEp, te) : nx.plotEp || (te && te.plot) || '').slice(0, 400), play: playNext, cancel: function () {}, cancelLabel: 'Back to episodes' });
  }

  /* Yellow: watched or not watched in one press, for a movie or an episode (no menu to open and close each time). */
  function quickMark(it) {
    if (!it || !(kind === 'movie' || it.ep)) return U.toast('Yellow marks a movie or an episode watched');
    var id = idOf(it), on = !isWatched(id) || !!resumeOf(id);
    mark(id, on); relist(); if (sp) spDraw(); toTrakt(it, on, series);
    U.toast(on ? 'Marked as watched' : 'Marked as not watched');
  }
  /* Hold OK on a movie or show: play, from the start, trailer, My list, watched, download, details, and the
     category's options.  Reads a movie's details first so its trailer can be offered. */
  function itemMenu(it, fresh) {
    if (!it) return;
    // A movie whose details aren't read yet (the home, the wall): read them first, so its trailer is offered (up to 3 seconds).
    if (!fresh && !trailerOf(it) && typeof PalmServiceBridge !== 'undefined' && tmdbOn()) { findTrailer(it, function () { itemMenu(it, true); }); return; }
    if (!fresh && kind === 'movie' && !it.ep && !info.has(key(it)) && typeof PalmServiceBridge !== 'undefined') { var done = false, go = function () { if (!done) { done = true; itemMenu(it, true); } }; loadInfo(it, null).then(go); setTimeout(go, 3000); return; }
    var id = idOf(it);
    var r = resumeOf(id), mine = E().myList.indexOf(key(it)) >= 0, playable = kind === 'movie' || it.ep, w = isWatched(id);
    var er = !playable && r && r.ep ? resumeOf(r.ep) : null, dl = playable ? downloadedOf(it) : null;
    UI.menu(RAW(it.ep ? it.label : VodTitles.of(it, kind)), [
      playable && r && { label: 'Resume', sub: Math.floor(r.pos / 60) + ' min', action: function () { play(it, false); } },
      // A show: straight into the episode you're on, or the next one.
      !playable && r && r.ep && { label: (er ? 'Resume ' : 'Play ') + r.l, sub: er ? Math.floor(er.pos / 60) + ' min' : '', action: function () { playEpisode(it, r.ep); } },
      playable ? { label: r ? 'Play from beginning' : 'Play', action: function () { play(it, true); } } : { label: 'Open episodes', action: function () { openSeries(it); } },
      trailerOf(it) && { label: 'Watch the trailer', sub: 'YouTube', action: function () { watchTrailer(trailerOf(it)); } },
      !it.ep && { label: mine ? 'Remove from My list' : 'Add to My list', action: function () { toggleMine(it); } },
      playable && (r || !w) && { label: 'Mark as watched', action: function () { mark(id, true); relist(); homeChanged(); toTrakt(it, true, series); } },
      /* Off Continue watching without marking it watched (rogerinho131, discussion #36: a few titles started just to
         look); on a show, the show's place.  And not watched, also for one part-way through: it starts from the
         beginning next time, as Plex has. */
      r && { label: 'Remove from Continue watching', action: function () { delete E().resume[id]; Store.saveEdits(); relist(); homeChanged(); U.toast(T('Removed from Continue watching')); } },
      playable && (w || r) && { label: 'Mark unwatched', sub: r && !w ? 'Starts from the beginning next time' : '', action: function () { mark(id, false); relist(); homeChanged(); toTrakt(it, false, series); } },
      // Already downloaded (discussion #36): its copy in Recordings plays from here; one on its way says how far it is.
      dl && dl.status === 'done' && { label: 'Play the downloaded copy', sub: T('in Recordings, no provider connection'), action: function () { Record.watch(dl, false, function () { open(kind, true); }); } },
      dl && dl.status === 'recording' && { label: dl.waiting ? T('Waiting to download') : T('Downloading'), sub: T('in Recordings') },
      // To the USB drive (discussion #94), through the helper; an episode can take the rest of its season along.
      playable && canDownload() && !(dl && (dl.status === 'done' || dl.status === 'recording')) && { label: dlShare() ? T('Download to the network share') : dlBox() ? T('Download to this box') : T('Download to the USB drive'),
        sub: dlShare() || dlBox() ? T('Into {x}.  Uses one of your connections while it downloads.', { x: dlPlace() }) : T('Uses one of your connections while it downloads'), action: function () { download([it]); } },
      it.ep && canDownload() && restOfSeason(it).length > 1 && { label: 'Download the rest of this season', sub: T('{n} episodes, one at a time', { n: restOfSeason(it).length }), action: function () { download(restOfSeason(it)); } }
    ]);
  }

  /* ---------- downloads to the USB drive (discussion #94; Record.download, service/record.js) ---------- */
  // The helper does the downloading (a portal's movie too: its link is made as the download starts).
  function canDownload() { return typeof Record !== 'undefined' && !!Record.download && !!Record.base(); }
  // On an Android box downloads go to its own storage (or the drive picked in Settings > Recording), not a USB drive.
  function dlBox() { return typeof Platform !== 'undefined' && !!Platform.box; }
  /* To the network share (Settings > Recording > Network share): when Record to says so, or there's no drive (a TV
     that isn't rooted).  The helper decides the same way (service/record.js beginDl). */
  function dlShare() { return !!Record.share && (Store.settings.recTo === 'share' || !Record.space); }
  // Where a box's or the share's download goes, as the box names it ("Internal shared storage · Movies") or the share.
  function dlPlace() {
    var sh = Record.share, sp = Record.space;
    if (dlShare()) return sh.name || sh.host || T('the network share');
    return sp && sp.name || T('the box\'s storage');
  }
  /* The download of this movie or episode in Recordings, if any (finished first, then one on its way): matched by the
     names the download was given (download() below), as the helper keeps no provider ids. */
  function downloadedOf(it) {
    if (typeof Record === 'undefined' || !Record.recs) return null;
    var sh = series, t = it.ep ? (sh && sh.name ? cleanTitle(sh) : 'Show') : cleanTitle(it), ep = it.ep ? 'S' + pad2(it.season) + 'E' + pad2(it.num) : '';
    var mine = Record.recs.filter(function (r) { return r.dl && r.dl !== 'programme' && r.title === t && (r.ep || '') === ep && (it.ep || !it.year || !r.year || String(r.year) === String(it.year)); });
    return mine.filter(function (r) { return r.status === 'done'; })[0] || mine.filter(function (r) { return r.status === 'recording'; })[0] || null;
  }
  // This episode and the ones after it in its season, as the list has them.
  function restOfSeason(it) {
    var l = (episodes || []).filter(function (e) { return e.season === it.season; }), at = l.indexOf(it);
    return at < 0 ? [it] : l.slice(at);
  }
  // What's known about a movie, for its file's details before TMDB is asked (the helper's .nfo, the MP4's tags).
  function dlMeta(it) {
    var m = !it.ep ? info.get(key(it)) : null;
    if (!m || !m.plot) return null;
    return { title: cleanTitle(it), year: it.year || m.year || '', plot: m.plot, genre: m.genre || '' };
  }
  function cleanTitle(it) { return provTitle(it.name).t || String(it.name || ''); }
  /* A provider's movie name as a title and year for TMDB: "EN - Elf (2003) [4K]", and names in fields, "Undefeatable |
     1993 | TR-ENG" (ich0x on issue #499: TMDB was asked for the whole of it).  The fields after the first that are a
     year give the year; language, quality and other short tags are left out. */
  var FIELD = /\s*[|\u2502\u2503\u258f\u258e\u258d\u258c\u2595\u2758\uff5c]\s*/;
  var TAG_FIELD = /^(?:[A-Z]{2,3}(?:[-\/+][A-Z]{2,3})*|multi(?:-?sub)?|vostfr|sub|dub|(?:u|f)?hd|sd|4k|uhd|hdr\d*|hevc|[0-9]{3,4}p)$/i;
  function provTitle(name) {
    var n = String(name || '').replace(/^\s*(?=[A-Z0-9]*[A-Z])[A-Z0-9]{2,4}(?:-[A-Z]{2,3})?\s*[-|:\u2502\u2503\u258f\u258e\u258d\u258c\u2595\u2758\uff5c\u2022\u00b7]\s+/, '');
    var parts = n.split(FIELD).filter(function (x) { return x.trim(); }), years = [], t = '', y;
    parts.forEach(function (x) {
      x = x.trim();
      var m = /^\(?((?:19|20)\d\d)\)?$/.exec(x);
      if (m) { years.push(m[1]); return; }
      if (!t && !TAG_FIELD.test(x)) t = x;
    });
    // "1917 | 2019": a title that is a number like a year, then the year.
    if (!t && years.length > 1) t = years.shift();
    y = years[0] || '';
    // A year in brackets and [tags] in the title itself: "Elf (2003) [4K]".
    var m2 = /\(((?:19|20)\d\d)\)/.exec(t || '');
    if (m2) { if (!y) y = m2[1]; t = t.replace(m2[0], ' '); }
    if (t) t = t.replace(/\[[^\]]*\]/g, ' ').replace(/\s{2,}/g, ' ').trim();
    var c = typeof Movies !== 'undefined' && Movies.clean ? Movies.clean(t || n) : { t: t || n, y: '' };
    return { t: c.t || t || n, y: y || c.y || '' };
  }
  function pad2(n) { n = +n || 0; return (n < 10 ? '0' : '') + n; }
  /* Each one asked for in turn (its link, then the helper), so a season goes in as several downloads, one list.
     The helper downloads them as they come. */
  function download(list) {
    var sh = series, n = 0, fails = [];
    U.toast(list.length > 1 ? T('Adding {n} episodes to Downloads…', { n: list.length }) : 'Adding it to Downloads…');
    list.reduce(function (pr, it) {
      return pr.then(function () {
        var link = it.ep ? Promise.resolve(it.url || Source.episodeUrl(it.id, it.ext, plOf(it))) : Source.movieLink(it.id, it.ext, plOf(it, 'movie'));
        return link.then(function (url) {
          return Record.download({ url: url, pl: plOf(it, it.ep ? 'series' : 'movie'), kind: it.ep ? 'episode' : 'movie', ext: it.ext || '',
            title: it.ep ? (sh && sh.name ? cleanTitle(sh) : 'Show') : cleanTitle(it), year: it.ep ? (sh && sh.year) || '' : it.year || '',
            ep: it.ep ? 'S' + pad2(it.season) + 'E' + pad2(it.num) : '', meta: dlMeta(it), desc: it.ep ? String(it.plotEp || '').slice(0, 1000) : '' });
        }).then(function () { n++; }, function (e) { fails.push((e && e.message) || 'it failed'); });
      });
    }, Promise.resolve()).then(function () {
      if (fails.length && !n) U.toast(T('Not downloaded: {x}', { x: fails[0] }), 6000);
      else if (dlShare()) U.toast(n > 1 ? T('Downloading {n} to the network share.  They\'re in Recordings.', { n: n }) : T('Downloading to the network share.  It\'s in Recordings.'), 5000);
      else if (dlBox()) U.toast(n > 1 ? T('Downloading {n} to this box.  They\'re in Recordings.', { n: n }) : T('Downloading to this box.  It\'s in Recordings.'), 5000);
      else U.toast(n > 1 ? T('Downloading {n} to the USB drive.  They\'re in Recordings.', { n: n }) : T('Downloading to the USB drive.  It\'s in Recordings.'), 5000);
    });
  }

  /* Trailers (discussion #60): the provider's YouTube trailer, opened in the TV's YouTube app; TiviBro comes back
     with the Back button there.  Only on the TV, where TiviBro can ask webOS to open another app. */
  // A movie's (its details), or a show's (the list or its details; on an episode, its show's).
  function trailerOf(it) {
    if (!it || typeof PalmServiceBridge === 'undefined') return '';
    if (kind === 'series') { var sh = it.ep ? series : it; return (sh && (sh.trailer || tmdbTr[sh.name + '|' + (sh.year || '')])) || ''; }
    var m = !it.ep && kind === 'movie' ? info.get(key(it)) : null; return m && m.trailer ? m.trailer : '';
  }
  /* The trailer, looked up now when it isn't known yet (up to 4 seconds): for the options. */
  function findTrailer(it, cb) {
    var t = trailerOf(it), done = false, fin = function (x) { if (!done) { done = true; cb(x || ''); } };
    if (t || !it || typeof PalmServiceBridge === 'undefined' || !tmdbOn()) return cb(t);
    setTimeout(function () { fin(trailerOf(it)); }, 4000);
    if (kind === 'series') { showTrailer(it.ep ? series : it).then(fin); return; }
    if (it.ep) return fin('');
    var k = key(it);
    var wait = function () { var m = info.get(k); if (m && m.trailer) return fin(m.trailer); if (m && m.tr) m.tr.then(fin); else fin(''); };
    if (!info.has(k)) loadInfo(it, null).then(wait); else if (info.get(k) === null) setTimeout(function () { wait(); }, 1500); else wait();
  }
  // The trailer in the TV's YouTube app, or the one picked in Settings (ytapp.js).
  function watchTrailer(id) { YtApp.open(id); }


  // After marking: Continue watching and its count follow (a title marked watched leaves it).
  function homeChanged() { if (homeMode && typeof VodHome !== 'undefined') VodHome.changed(); }
  function relist() {
    homeChanged();
    if (!episodes) {
      var was = catsVL.current(), cl = catList(), sel = itemsVL.sel;
      catsVL.setItems(cl, Math.max(0, cl.findIndex(function (c) { return was && c.id === was.id; })));
      if (was && was.id === CW) itemsVL.setItems(itemsFor(CW), sel);
    }
    itemsVL.refresh(); onItem(); spDraw();
  }
  function setZone(z) { zone = z; catsVL.setActive(z === 'cats'); itemsVL.setActive(z === 'items'); hints(); }
  // The list's hints, with any colour button changed under Settings > Remote and buttons saying what it does now.
  function vodHints(list) { UI.hints(typeof Keymap !== 'undefined' && Keymap.hintsFor ? Keymap.hintsFor('vod', list) : list); }
  function hints() {
    if (sp) return vodHints(sp.zone === 'trl' ? [['', 'OK  play the trailer', 'ok'], ['', 'Down  seasons'], ['', 'Back  ' + (showFromHome ? 'home' : 'all shows'), 'back']] : sp.zone === 'tabs' ? [['', '◀ ▶  season'], ['', 'Down  episodes'], trailerOf(sp.s) ? ['', 'Up  trailer'] : null, ['', 'Back  ' + (showFromHome ? 'home' : 'all shows'), 'back']] : [['', 'OK  play'], ['', 'Up  seasons'], ['', 'Hold OK  options', 'hold'], ['yellow', 'Watched'], ['', 'Back  ' + (showFromHome ? 'home' : 'all shows'), 'back']]);
    if (zone === 'cats') {
      var c = catsVL && catsVL.current();
      return vodHints(c && c.id === LANGS ? [['', 'OK  pick languages'], ['', homeOn() ? 'Back  home' : 'Back  menu bar', 'back'], ['green', homeOn() ? 'Home' : 'Guide'], ['blue', 'Settings']]
        // A language folder (issue #173): Red hides the whole language.
        // The folded Probably movies / Probably shows row.
        : c && c.elseRow ? [elseOpen[kind] ? ['', 'OK  fold away', 'ok'] : ['', 'OK  show them', 'ok'], ['', homeOn() ? 'Back  home' : 'Back  menu bar', 'back'], ['green', homeOn() ? 'Home' : 'Guide'], ['blue', 'Settings']]
        : c && c.folder ? [['', 'OK  open'], ['', 'Hold OK  hide language', 'hold'], ['', homeOn() ? 'Back  home' : 'Back  menu bar', 'back'], ['red', 'Hide language'], ['green', homeOn() ? 'Home' : 'Guide'], ['blue', 'Settings']]
        : [['', 'OK  open'], ['', homeOn() ? 'Hold OK  pin or hide' : 'Hold OK  hide category', 'hold'], ['', homeOn() ? 'Back  home' : 'Back  menu bar', 'back'], ['red', homeOn() ? 'Pin or hide' : 'Hide category'], ['green', homeOn() ? 'Home' : 'Guide'], ['blue', 'Settings']]);
    }
    vodHints([['', 'OK  ' + (kind === 'series' ? 'open' : 'play')], ['', 'Hold OK  options', 'hold'], ['', episodes && showFromHome ? 'Back  home' : 'Back  categories', 'back'], ['red', 'Options'], kind === 'movie' || episodes ? ['yellow', 'Watched'] : null, ['green', homeOn() ? 'Home' : 'Guide'], ['blue', 'Settings']]);
  }

  /* Remote buttons on Movies or Shows: the categories, the titles, a show's seasons and episodes, and the colour
     buttons, by which part has the focus. */
  function keys(a) {
    var m = typeof Keymap !== 'undefined' ? Keymap.mapped('vod', a) : null;
    if (m) { run(m, sp || zone !== 'cats' || episodes ? itemsVL.current() : null); return true; }
    if (sp) return spKeys(a);
    if (zone === 'cats' && episodes) {
      if (a === 'up') catsVL.move(-1, true);
      else if (a === 'down') catsVL.move(1, true);
      else if (a === 'right' || a === 'ok') { catDeb.cancel(); var sc = catsVL.current(); if (sc && sc.season != null && (!itemsVL.items.length || itemsVL.items[0].season !== sc.season)) itemsVL.setItems(seasonEps(sc.season), 0); onItem(); setZone('items'); }
      else if (a === 'back' || a === 'left') { closeSeries(); setZone('items'); if (showFromHome) toHome(); }
      else if (a === 'green') { if (homeOn()) toHome(); else Views.switchTab('guide'); }
      else if (a === 'blue') Views.switchTab('settings');
      return true;
    }
    if (zone === 'cats') {
      if (a === 'up') catsVL.move(-1, true);
      else if (a === 'down') catsVL.move(1, true);
      else if (a === 'chup') catsVL.page(-1);
      else if (a === 'chdown') catsVL.page(1);
      else if ((a === 'ok' || a === 'right') && catsVL.current() && catsVL.current().id === LANGS) { if (a === 'ok') langMenu(); }
      else if ((a === 'ok' || a === 'right') && catsVL.current() && (catsVL.current().folder || catsVL.current().up)) openFolder(catsVL.current());
      else if ((a === 'ok' || a === 'right') && catsVL.current() && (catsVL.current().subOf || catsVL.current().subUp)) openSub(catsVL.current());
      else if (a === 'ok' && catsVL.current() && catsVL.current().elseRow) toggleElse();
      else if (a === 'right' && catsVL.current() && catsVL.current().elseRow) { if (!elseOpen[kind]) toggleElse(); }
      else if (a === 'right' || a === 'ok') {
        catDeb.cancel(); var c = catsVL.current();
        var go = function () {
          if (c && Store.settings.vodCatWall && typeof VodHome !== 'undefined' && !c.head && [LANGS, CW].indexOf(c.id) < 0) return asWall(c);
          if (c) { itemsVL.empty = 'Nothing here'; itemsVL.setItems(itemsFor(c.id), 0); onItem(); } setZone('items');
        };
        if (c && c.adult && !adultOpen()) Parental.gate('channels', null, function () { adultUnlocked = true; go(); }); else go();
      }
      else if (a === 'red' || a === 'hold' || a === 'info') catMenu(catsVL.current());
      else if (a === 'back' && subOpen() && catList().some(function (x) { return x.subUp; })) openSub({ subUp: true });   // out of a portal's collection first
      else if (a === 'back' && foldersOn() && folderOpen() && catList().some(function (x) { return x.up; })) openFolder({ up: true });   // out of a language's folder first
      else if (a === 'back' || a === 'left') { if (homeOn()) toHome(); else Views.tabBar(restore); }
      else if (a === 'green') { if (homeOn()) toHome(); else Views.switchTab('guide'); }
      else if (a === 'blue') Views.switchTab('settings');
      return true;
    }
    if (a === 'up') itemsVL.move(-1, true);
    else if (a === 'down') itemsVL.move(1, true);
    else if (a === 'chup') itemsVL.page(-1);
    else if (a === 'chdown') itemsVL.page(1);
    else if (a === 'left') setZone('cats');                   // a show's seasons, or the categories
    else if (a === 'ok') {
      var it = itemsVL.current();
      if (!it) return true;
      if (kind === 'series' && !it.ep) openSeries(it); else play(it, false);
    }
    else if (a === 'red' || a === 'hold' || a === 'info') itemMenu(itemsVL.current());
    else if (a === 'yellow') quickMark(itemsVL.current());
    else if (a === 'back') { if (episodes) { closeSeries(); if (showFromHome) toHome(); } else setZone('cats'); }
    else if (a === 'green') { if (homeOn()) toHome(); else Views.switchTab('guide'); }
    else if (a === 'blue') Views.switchTab('settings');
    return true;
  }
  // Back from the side menu: the home or the list, whichever is on the screen now (the titles may have come in meanwhile).
  function restore() { if (homeMode && homeOn() && VodHome.open) { VodHome.restore(); return; } listHandler(); setZone(zone); }
  // The list's own keys, and its buttons from Settings > Remote and buttons (keymap.js "vod", read for held buttons too).
  function listHandler() { UI.pageKeys(keys, 'vod'); }
  /* Which button set Movies and Shows is on (views.js asks when it comes back from fullscreen): the home's or the
     lists'. */
  function keyContext() { return homeMode && homeOn() ? 'vodhome' : 'vod'; }

  /* ---------- a remote button's action on Movies and Shows (keymap.js "vod" and "vodhome"; discussion #36) ----------
     it: the highlighted title (a movie, a show or an episode), null on a category. */
  function run(act, it) {
    switch (act) {
      case 'vmenu': if (it) itemMenu(it); else if (zone === 'cats' && !episodes) catMenu(catsVL.current()); return;
      case 'vhome': if (homeOn()) { if (sp) closeSeries(); toHome(); } else Views.switchTab('guide'); return;
      case 'vcats': if (homeMode) toList(null, it); else setZone('cats'); return;
      case 'vwatched': quickMark(it); homeChanged(); return;
      case 'vmine': toggleMine(it); return;
      case 'vsearch': Views.switchTab('search'); Search.open(undefined, kind === 'series' ? 'shows' : 'movies'); return;
      case 'settings': if (homeMode) Settings.openFrom('vod'); else Views.switchTab('settings'); return;   // from the home Back comes back to it
      case 'movies': case 'shows': if ((act === 'shows') !== (kind === 'series')) Views.runAction(act, 'other'); return;   // the other kind
      case 'none': return;
      default: Views.runAction(act, 'other');            // the guide, Channels, Search, Recordings, the phone editor
    }
  }
  // On My list or off it (Hold OK's Add to My list): a movie or a show, not an episode.
  function toggleMine(it) {
    if (!it || it.ep) { U.toast(T('My list takes a movie or a show')); return; }
    var l = E().myList, k = key(it), mine = l.indexOf(k) >= 0;
    if (mine) E().myList = l.filter(function (x) { return x !== k; }); else l.push(k);
    Store.saveEdits(); itemsVL.refresh(); homeChanged(); U.toast(mine ? 'Removed from My list' : 'Added to My list');
  }

  /* ---------- the home (vodhome.js): poster shelves, the list above is All categories ---------- */
  function homeOn() { return typeof VodHome !== 'undefined' && VodHome.on() && !kidsOn(); }
  function progressOf(it) {
    var r = resumeOf(idOf(it)), bar = kind === 'series' && !it.ep ? r && r.ep && resumeOf(r.ep) : r;
    return bar && bar.dur ? Math.round(100 * bar.pos / bar.dur) : 0;
  }
  // "Stopped at 12 of 95 min", or "S1 E3: stopped at ..." with an episode's name, translated.
  function stoppedAt(r, ep) {
    var at = Math.floor(r.pos / 60), of = Math.floor(r.dur / 60);
    return ep ? T('{x}: stopped at {n} of {y} min', { x: ep, n: at, y: of }) : T('Stopped at {n} of {x} min', { n: at, x: of });
  }
  function whereOf(it) {
    var r = resumeOf(idOf(it));
    if (kind === 'series' && !it.ep) { var er = r && r.ep && resumeOf(r.ep); return er ? stoppedAt(er, r.l) : r && r.l ? T('Up next: {x}', { x: r.l }) : ''; }
    return r && r.dur ? stoppedAt(r) : isWatched(idOf(it)) ? T('✓  Watched') : '';
  }
  // What the home's top shows: the provider's details for a movie (asked for once) with TMDB's pictures, TMDB's for a show.  The picture
  // behind it falls back to the provider's backdrop, then the poster, so it isn't black without one (issue #259).
  function detailsOf(it, then) {
    if (kind === 'series') {
      if (then) showTrailer(it, true);                  // its trailer from TMDB for the options, as in the list
      var tv = typeof Series !== 'undefined' ? Series.show(it.name, it.year, 'strong') : null;
      return { plot: plotOf(it.plot, tv), genre: tv && tv.genre, year: it.year || (tv && tv.year), rating: tv && tv.rating, backdrop: (tv && (tv.backdropHd || tv.backdrop)) || it.bd || it.cover || '', logo: tv && tv.logo || '', cast: tv && tv.cast, from: tv };
    }
    tokenCheck();
    var k = key(it), m = info.get(k);
    if (m === undefined && then) loadInfo(it, then);
    if (!m) return { plot: it.plot || '' };
    return { plot: m.plot, genre: m.genre, cast: m.cast, director: m.director, dur: niceDur(m.dur), year: m.year, rating: m.rating, logo: m.logo, backdrop: m.bd || m.backdrop || it.cover || '', media: m.media ? Caps.label(m.media) : '', from: m.from };
  }
  // Leave the home for the list: on a category (or All), on a title.
  function toList(cid, it) {
    homeMode = false; if (typeof VodHome !== 'undefined') VodHome.hide();
    listHandler();
    var cats = catList(), ci = cats.findIndex(function (c) { return c.id === (cid || ALL); });
    if (ci < 0) ci = Math.max(0, cats.findIndex(function (c) { return c.id === ALL; }));
    catsVL.setItems(cats, ci);
    var list = itemsFor(cats[ci] ? cats[ci].id : ALL), at = it ? list.indexOf(it) : -1;
    itemsVL.setItems(list, Math.max(0, at)); onItem();
    setZone(it && at >= 0 ? 'items' : 'cats');
  }
  function toHome() { if (episodes) closeSeries(); showFromHome = false; homeMode = true; VodHome.show(kind, homeApi, false); }
  var homeApi = {
    restore: function () { restore(); },
    CW: CW, MY: MY, NEW: NEW, ALL: ALL, WATCHED: WATCHED,
    data: function () { return data[kind]; }, loading: function () { return loadingNow[kind] || ''; }, cats: function () { return catList(); }, items: function (id) { return itemsFor(id); },
    key: function (it) { return key(it); }, adultOpen: function () { return adultOpen(); }, catName: function (it, k) { return catName(it, k); }, stars: function (it) { return stars(it.rating); },
    progress: function (it) { return progressOf(it); }, where: function (it) { return whereOf(it); }, details: function (it, then) { return detailsOf(it, then); },
    isMine: function (it) { return E().myList.indexOf(key(it)) >= 0; }, isWatched: function (it) { return isWatched(idOf(it)); },
    open: function (it) { if (kind === 'series' && !it.ep) { toList(null, it); showFromHome = true; openSeries(it); setZone('items'); } else play(it, false); },
    menu: function (it) { itemMenu(it); }, list: function (cid, it) { toList(cid, it); }, reload: function () { reloadNow(); },
    // A button set under Settings > Remote and buttons, pressed on the home (vodhome.js keys).
    run: function (act, it) { run(act, it); },
    // The hero's Trailer button (vodhome.js heroButtons): the title's trailer when it has one, and playing it.
    trailer: function (it) { return trailerOf(it); }, playTrailer: function (t) { watchTrailer(t); }
  };

  /* Reload movies and shows now (discussion #36): both lists again from the provider, past the helper's and this
     TV's saved copies, without reloading the channels.  The screen you're on shows them when they're in. */
  var reloading = false;
  function reloadNow() {
    if (reloading) { U.toast('Already reloading movies and shows'); return; }
    var kinds = ['movie', 'series'].filter(function (k) { return sources(k).length; });
    if (!kinds.length) { U.toast('No playlist with movies or shows'); return; }
    reloading = true; hardAt = Date.now(); Vod.reset(true); U.toast('Reloading movies and shows');
    var counts = [];
    kinds.reduce(function (pr, k) {
      return pr.then(function () { return load(k).then(function (d) { counts.push((d ? d.browse ? d.total : d.items.length : 0) + (k === 'series' ? ' shows' : ' movies')); }, function (e) { Log.warn('vod', 'Reload of the ' + (k === 'series' ? 'shows' : 'movies') + ' failed: ' + (e && e.message || e)); }); });
    }, Promise.resolve()).then(function () {
      reloading = false;
      U.toast(counts.length ? counts.join(' and ') + ' loaded' : 'Movies and shows did not load.  Try again in a moment.');
      var t = typeof Views !== 'undefined' && Views.tab;
      if ((t === 'movies' || t === 'shows') && !UI.modalOpen) open(t === 'shows' ? 'series' : 'movie');
    });
  }
  /* Opens Movies (k 'movie') or Shows (k 'series'): the home or the category list, loading the playlists' titles when
     they aren't in yet.  keepState: come back where it was. */
  function open(k, keepState) {
    if (!built) build();
    var changed = k !== kind;
    kind = k;
    listHandler();
    if (homeOn() && keepState && homeMode && data[k] && !changed && !pending) { VodHome.show(k, homeApi, false); return; }
    if (changed) { episodes = null; series = null; seriesAsk++; spClose(); }
    $('vodTitle').textContent = episodes && series ? VodTitles.of(series, 'series') : (k === 'series' ? T('Shows') : T('Movies'));
    if (keepState && data[k] && !changed && !pending && episodes) { itemsVL.refresh(); showInfo(); setZone(zone); if (series) showSeason(itemsVL.current()); return; }
    if (keepState && data[k] && !changed && !pending) { var was = catsVL.current(), cl = catList(); catsVL.setItems(cl, Math.max(0, cl.findIndex(function (c) { return was && c.id === was.id; }))); itemsVL.refresh(); showInfo(); setZone(zone); return; }
    catsVL.setItems([], 0); itemsVL.setItems([], 0);
    itemsVL.empty = 'Loading…'; itemsVL.refresh();
    setZone('cats');
    var mine = ++opens;                                       // only the latest opening sets up the screen
    // The home straight away (Loading… at the top), not the list first.
    if (homeOn() && !(pending && pending.kind === k)) { homeMode = true; showFromHome = false; VodHome.show(k, homeApi, true); }
    load(k).then(function () {
      if (kind !== k || mine !== opens) return;
      var cats = catList();
      // The category you were on last time, else the first with something in it (skip an empty My list).
      var kc = keptCat(), at = kc == null ? -1 : cats.findIndex(function (c) { return String(c.id) === kc; });
      var first = at >= 0 ? at : Math.max(0, cats.findIndex(function (c) { return c.count > 0; }));
      catsVL.setItems(cats, first);
      itemsVL.empty = data[k].items.length ? 'Nothing here' : data[k].total ? 'Nothing in the languages picked.  Choose Languages on the left.' : 'This provider has no ' + (k === 'series' ? 'shows' : 'movies') + ' right now';
      itemsVL.setItems(itemsFor(cats[first].id), 0);
      setZone('items');
      onItem();
      if (homeOn() && !(pending && pending.kind === k)) { homeMode = true; showFromHome = false; VodHome.show(k, homeApi, true); }
      else { homeMode = false; if (typeof VodHome !== 'undefined') VodHome.hide(); }
      openPending(k);
    }).catch(function (e) { itemsVL.empty = 'Could not load ' + (k === 'series' ? 'shows' : 'movies') + ': ' + (e.message || e); itemsVL.setItems([], 0); if (homeMode && mine === opens) { homeMode = false; VodHome.hide(); listHandler(); } });
  }

  /* ---------- the phone app (app/js/phone.js) ----------
     Movies and Shows on the phone: categories, titles (a page at a time), details with episodes, and
     playing one on the TV.  Same lists, languages, hidden categories and PIN as the TV shows. */
  function withKind(k, fn) { var was = kind; kind = k; try { return fn(); } finally { kind = was; } }
  // A title's id for the phone: another playlist's carries "<playlist id>:" (several playlists on).
  function phoneId(it) { return it.pl ? it.pl + ':' + it.id : it.id; }
  function byPhoneId(k, id) { return data[k].items.filter(function (x) { return String(phoneId(x)) === String(id); })[0]; }
  function slimItem(k, it) {
    var r = resumeOf(pre(it) + (k === 'series' ? 's' : 'm') + it.id), x = { id: phoneId(it), n: VodTitles.shown(it, k), c: VodTitles.cover(it, k), r: stars(it.rating).replace('★ ', '') };
    if (it.year) x.y = String(it.year).slice(0, 4);
    if (r && r.dur && k === 'movie') x.p = Math.round(100 * r.pos / r.dur);
    if (E().myList.indexOf(pre(it) + (k === 'series' ? 's' : 'm') + it.id) >= 0) x.mine = 1;      // on My list
    if (k === 'movie' && isWatched(pre(it) + 'm' + it.id)) x.w = 1;                                  // watched
    return x;
  }
  /* My list from the phone or a script (POST /v1/ask vodmine, discussion #430): on (true) or off, the same as Hold OK's
     Add to My list, and the same answer when it already was.  A title behind the PIN stays as it is. */
  function phoneMine(k, id, on) {
    return load(k).then(function () {
      var it = byPhoneId(k, id);
      if (!it) throw new Error('That title is no longer in this playlist.');
      if (it.adult && !adultOpen()) throw new Error('That title is locked.  Open it on the TV with the PIN.');
      var l = E().myList, key = pre(it) + (k === 'series' ? 's' : 'm') + it.id, was = l.indexOf(key) >= 0;
      if (on && !was) l.push(key);
      if (!on && was) E().myList = l.filter(function (x) { return x !== key; });
      if (!!on !== was) { Store.saveEdits(); if (kind === k && itemsVL) itemsVL.refresh(); homeChanged(); }
      return { mine: !!on, changed: !!on !== was };
    });
  }
  /* Watched or not from the phone or a script (vodwatched, discussion #430): a movie, or one episode of a show (ep),
     as Mark as watched on the TV.  Either reaches Trakt too when the TV sends watched there. */
  function phoneWatched(k, id, ep, on) {
    return load(k).then(function () {
      var it = byPhoneId(k, id);
      if (!it) throw new Error('That title is no longer in this playlist.');
      if (it.adult && !adultOpen()) throw new Error('That title is locked.  Open it on the TV with the PIN.');
      if (k === 'series' && !ep) throw new Error('Name the episode (ep) to mark in a show.');
      var mid = k === 'series' ? pre(it) + 'e' + ep : pre(it) + 'm' + it.id, was = isWatched(mid);
      mark(mid, !!on);
      if (k === 'movie' && !!on !== was) toTrakt(it, !!on);
      if (k === 'series' && !!on !== was) epToTrakt(it, ep, !!on);
      if (kind === k && itemsVL) relist();
      homeChanged();
      return { watched: !!on, changed: !!on !== was };
    });
  }
  /* An episode marked from the phone or a script reaches Trakt too: Trakt needs its season and number and the show's
     TMDB id, which only the show's details have, so they are read here (the answer to the phone doesn't wait). */
  function epToTrakt(show, ep, on) {
    if (typeof Trakt === 'undefined' || !Trakt.connected || !Trakt.connected()) return;
    Source.seriesInfo(show.id, plOf(show, 'series')).then(function (r) {
      var sin = (r && r.info) || {}, byS = (r && r.episodes) || {}, hit = null;
      if (!show.tmdb && /^[0-9]+$/.test(String(sin.tmdb || sin.tmdb_id || ''))) show.tmdb = String(sin.tmdb || sin.tmdb_id);
      Object.keys(byS).forEach(function (sn) { (byS[sn] || []).forEach(function (e) { if (!hit && String(e.id) === String(ep)) hit = { ep: true, pl: show.pl, id: e.id, season: +sn, num: +e.episode_num || 0 }; }); });
      if (hit) toTrakt(hit, on, show); else Log.info('trakt', 'Not sent to Trakt: episode ' + ep + ' is not in the show\'s details');
    }, function (e) { Log.info('trakt', 'Not sent to Trakt: the show\'s details did not load (' + (e && e.message || e) + ')'); });
  }
  function phoneKind(k) { if (k !== 'movie' && k !== 'series') throw new Error('Unknown kind'); if (offered().indexOf(k) < 0) return null; return k; }
  var ForPhone = {
    cats: function (k) {
      if (!phoneKind(k)) return Promise.resolve({ none: true, cats: [] });
      return load(k).then(function () {
        // Several playlists: no heading rows; another playlist's categories say whose they are.
        return { cats: withKind(k, catList).filter(function (c) { return c.id !== LANGS && !c.head; }).map(function (c) {
          var pp = c.pl && Store.byId(c.pl);
          return { id: c.id, n: pp ? (pp.name || 'Playlist') + ': ' + c.name : c.name, count: c.count, adult: c.adult ? 1 : 0, locked: c.adult && !adultOpen() ? 1 : 0 };
        }) };
      });
    },
    items: function (k, cid, q, off, lim) {
      if (!phoneKind(k)) return Promise.resolve({ total: 0, items: [] });
      return load(k).then(function () {
        return withKind(k, function () {
          var list;
          q = String(q || '').trim().toLowerCase();
          if (q) {
            list = data[k].items.filter(function (it) { return !it.adult && (String(it.name).toLowerCase().indexOf(q) >= 0 || VodTitles.of(it, k).toLowerCase().indexOf(q) >= 0); });
            list.sort(function (a, b) { return (String(a.name).toLowerCase().indexOf(q) === 0 ? 0 : 1) - (String(b.name).toLowerCase().indexOf(q) === 0 ? 0 : 1); });
          } else {
            var c = catList().filter(function (x) { return x.id === (cid || ALL); })[0];
            if (c && c.adult && !adultOpen()) return { total: 0, items: [], locked: true };
            list = itemsFor(cid || ALL);
          }
          off = Math.max(0, +off || 0); lim = Math.min(300, Math.max(1, +lim || 120));
          return { total: list.length, offset: off, items: list.slice(off, off + lim).map(function (it) { return slimItem(k, it); }) };
        });
      });
    },
    info: function (k, id) {
      if (!phoneKind(k)) return Promise.reject(new Error('This playlist has no ' + (k === 'series' ? 'shows' : 'movies') + '.'));
      return load(k).then(function () {
        var it = byPhoneId(k, id);
        if (!it) throw new Error('That title is no longer in this playlist.');
        var res = E().resume, px = pre(it);
        if (k === 'movie') {
          return Source.vodInfo(it.id, plOf(it, 'movie')).then(function (r) {
            var i = (r && r.info) || {}, rr = res[px + 'm' + it.id];
            var out = { id: phoneId(it), n: VodTitles.of(it, k), c: ownCover(it, k) || i.movie_image || i.cover_big || it.cover || '', plot: i.plot || i.description || '', genre: i.genre || '', cast: i.cast || i.actors || '',
              year: (i.releasedate || i.release_date || '').slice(0, 4), dur: niceDur(i.duration || ''), r: stars(it.rating).replace('★ ', ''), media: Caps.label(Caps.fromXtream(i)) || '',
              pos: rr ? Math.round(rr.pos) : 0, len: rr ? Math.round(rr.dur) : 0, mine: E().myList.indexOf(px + 'm' + it.id) >= 0, w: isWatched(px + 'm' + it.id) };
            // In the viewer's language too, when that comes within 4 seconds.
            return Promise.race([it.adult || !wantLocal('movie') ? null : localMovie(i.tmdb_id || i.tmdb || (r && r.movie_data || {}).tmdb_id, it.name, out.year || it.year), new Promise(function (res) { setTimeout(res, 4000); })]).then(function (x) {
              putLocal(out, x); if (out.from && /^tvdb:/.test(out.from.id || '')) out.tvdb = 1; delete out.from;
              return out;
            });
          }, function () { return { id: phoneId(it), n: VodTitles.of(it, k), c: VodTitles.cover(it, k), plot: '', r: stars(it.rating).replace('★ ', '') }; });
        }
        return Source.seriesInfo(it.id, plOf(it, 'series')).then(function (r) {
          var byS = (r && r.episodes) || {}, seasons = [], inf = (r && r.info) || {};
          Object.keys(byS).sort(function (a, b) { return +a - +b; }).forEach(function (sn) {
            seasons.push({ s: +sn, eps: (byS[sn] || []).map(function (e) {
              var ei = e.info || {}, rr = res[px + 'e' + e.id];
              return { id: e.id, e: +e.episode_num || 0, t: String(e.title || '').replace(/^.*? - S\d+E\d+ - /i, ''), dur: niceDur(ei.duration || ''), plot: ei.plot || '', c: ei.movie_image || '',
                pos: rr ? Math.round(rr.pos) : 0, len: rr ? Math.round(rr.dur) : 0, w: isWatched(px + 'e' + e.id) };
            }) });
          });
          var out = { id: phoneId(it), n: VodTitles.of(it, k), c: ownCover(it, k) || inf.cover || it.cover || '', plot: inf.plot || it.plot || '', genre: inf.genre || '', cast: inf.cast || '', year: String(it.year || inf.releaseDate || '').slice(0, 4),
            r: stars(it.rating).replace('★ ', ''), seasons: seasons, mine: E().myList.indexOf(px + 's' + it.id) >= 0 };
          // What the provider leaves out, from TMDB when it is already known (series.js): no waiting here.
          var tv = typeof Series !== 'undefined' ? Series.show(it.name, it.year, 'strong') : null;
          if (tv) {
            if (/^tvdb:/.test(String(tv.id || ''))) out.tvdb = 1;   // the phone credits TheTVDB under these details
            out.c = out.c || tv.poster || ''; out.plot = plotOf(out.plot, tv); out.genre = (/^tmdb:/.test(tv.id || '') && wantLocal('show') && tv.genre) || out.genre || tv.genre || ''; out.cast = out.cast || tv.cast || ''; out.r = out.r || tv.rating || '';
            seasons.forEach(function (sn) { sn.eps.forEach(function (e) { var te = Series.episode(tv, sn.s, e.e); if (!te) return; e.t = e.t || te.t; e.plot = te.pin ? plotOf(e.plot, te) : e.plot || te.plot; e.c = e.c || te.still; }); });
          }
          return out;
        });
      });
    },
    mine: function (k, id, on) {
      if (!phoneKind(k)) return Promise.reject(new Error('This playlist has no ' + (k === 'series' ? 'shows' : 'movies') + '.'));
      return phoneMine(k, id, on);
    },
    watched: function (k, id, ep, on) {
      if (!phoneKind(k)) return Promise.reject(new Error('This playlist has no ' + (k === 'series' ? 'shows' : 'movies') + '.'));
      return phoneWatched(k, id, ep, on);
    },
    play: function (k, id, ep, fromStart) {
      if (!phoneKind(k)) return Promise.reject(new Error('This playlist has no ' + (k === 'series' ? 'shows' : 'movies') + '.'));
      return load(k).then(function () {
        var it = byPhoneId(k, id);
        if (!it) throw new Error('That title is no longer in this playlist.');
        if (it.adult && !adultOpen()) throw new Error('That title is locked.  Open it on the TV with the PIN.');
        openItem({ it: it, kind: k, ep: ep || null, fromStart: !!fromStart });
        return { title: VodTitles.of(it, k) };
      });
    }
  };

  function arrange(k) { U.toast('Loading ' + (k === 'series' ? 'shows' : 'movies') + '…'); load(k).then(function () { kind = k; VodHome.arrange(k, homeApi); }, function (e) { U.toast('Could not load the list: ' + (e && e.message || e), 5000); }); }
  // Settings > Movies and shows > Order categories changed: the list again, on the same category.
  // Into a language's folder (its first category), or back out to the folders (on the one just left).
  function openFolder(c) {
    var left = folderOpen();
    setFolder(c.up ? '' : c.folder);
    var cl = catList(), at = c.up ? cl.findIndex(function (x) { return x.folder === left; }) : cl.findIndex(function (x) { return !x.up && !x.head; });
    catsVL.setItems(cl, Math.max(0, at)); onCat(catsVL.sel, catsVL.current());
  }
  /* Settings > Movies and shows > Movie categories / Show categories (discussion #119): each category of a kind
     with whether it's hidden, for a switch apiece on the TV, the phone and in the web editor.  null until that
     kind has loaded (loadCats loads it).  Hidden as Hide this category does: in the category's own playlist. */
  function catsFor(k) {
    var d = data[k]; if (!d) return null;
    var hid = {}; vodPls().forEach(function (q, n) { hiddenCats(k, q).forEach(function (c) { hid[(n && d.multi ? q.id + ':' : '') + c] = 1; }); });
    var names = catLabels(d);
    return d.cats.filter(function (c) { return c && c.id != null; }).map(function (c) { return { id: String(c.id), name: names[c.id] || c.name, hidden: !!hid[c.id] }; });
  }
  function loadCats(k) { return load(k); }
  function setCatHidden(k, id, hide) {
    var home = catHome(id), p = prefs(home.p), h = p.hide || (p.hide = {}), list = h[k] || (h[k] = []), at = list.indexOf(home.id);
    if (hide && at < 0) list.push(home.id); else if (!hide && at >= 0) list.splice(at, 1); else return;
    Store.upsertPlaylist(home.p);
    if (kind === k && catsVL && data[k]) reshow();
  }
  function recats() { if (!catsVL || !data[kind]) return; var c = catsVL.current(), cl = catList(); catsVL.setItems(cl, Math.max(0, cl.findIndex(function (x) { return c && x.id === c.id; }))); }
  return { provTitle: provTitle, movieItems: movieItems, movieOk: movieOk, withKind: withKind, catName: catName, arrange: arrange, movieTmdb: movieTmdb, recats: recats, catsFor: catsFor, loadCats: loadCats, setCatHidden: setCatHidden, reloadNow: reloadNow, homeApi: function () { return homeApi; }, keyContext: keyContext, _test: { provTitle: provTitle, plOf: plOf, readOn: readOn, readChip: readChip, mayGrow: mayGrow, countText: countText, moreCat: moreCat, seriesArt: seriesArt, seriesRow: seriesRow, detailsOf: detailsOf, bySub: bySub, shortName: shortName, saveBrowse: saveBrowse, saveNow: saveNow, keptBrowse: keptBrowse, loadKept: loadKept, browseCat: browseCat, trimKept: trimKept, catKey: catKey, touch: touch, loadOne: loadOne, newest: newest, addItems: addItems, placeOf: placeOf, catLang: catLang, byLang: byLang, inFolders: inFolders, forFolders: forFolders, nameSays: nameSays, curCat: function () { var c = catsVL && catsVL.current(); return c ? String(c.id) : ''; }, homeApi: function () { return homeApi; }, catList: catList, itemsFor: itemsFor, catName: catName, trailerOf: trailerOf, tag: tag, view: view, done: done, mark: mark, isWatched: isWatched, openAt: openAt, renderItem: renderItem, itemMenu: itemMenu, markShow: markShow, withKind: withKind }, phone: ForPhone, open: open, stopped: stopped, checkpoint: checkpoint, ended: ended, allItems: allItems, openItem: openItem, prepare: prepare, lean: lean, letGo: letGo, findRemote: findRemote, searchKey: searchKey, portalSearch: portalSearch, titleCount: titleCount, countsFor: countsFor, get searchState() { return searchState(); }, offered: offered, reset: function (fresh) { if (fresh) freshAt = Date.now(); else heldBrowse = {}; gen++; data = { movie: null, series: null }; raw = { movie: null, series: null }; sets = { movie: {}, series: {} }; asking = { movie: null, series: null }; info.clear(); episodes = null; series = null; seriesAsk++; spClose(); } };
})();
