/* My media: a show's own page, in the Plex tab's style (as the movie page, media-moviepage.js): the backdrop sharp
   top right and softly blurred across the screen (PlexArt), the show's logo or name, its facts and summary, round
   buttons (Play the next episode, Trailer, Mark watched, More), then its Seasons as a row of posters (PlexShelf).
   OK on a season opens the season's page the same way: its own buttons (Play its next episode, Mark the season
   watched) and its Episodes as wide cards, the focus on the next one to watch.  OK on an episode plays it.
   A show with one season opens straight on it.  Red or Hold OK: the focused season's or episode's options (on the
   buttons, the open season's, or the show's).  Yellow: the focused episode or season watched or not, in one press.
   Back: from the rows to the buttons, from a season to its show, then closes.  Opened from Recently aired or
   Recently added episodes, it lands on that episode; with opts.play (▶ on a show's poster) it plays the next one.
   Plain ES5 for the old Chromium on webOS. */
var MediaShowPage = (function () {
  'use strict';
  var T = function (s, v) { return typeof I18n !== 'undefined' ? I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); };
  var RAW = function (s) { return typeof I18n !== 'undefined' && I18n.raw ? I18n.raw(s) : s; };
  var $ = U.$, SCROLL_TOP = 770;
  /* pg: { card, show, seasons, at (season), eps, epAt, level: 'show' | 'season', zone: 'btns' | 'rows', bat (button),
     loading, back, autoplay, focus (an episode to land on), trailer } */
  var pg = null, art = null, shelf = null, btns = [];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  // A name as text (RAW keeps it untranslated on the TV; the page's HTML wants it as a string).
  function txt(v) { return v && typeof v === 'object' && v.s != null ? String(v.s) : v == null ? '' : String(v); }
  function md(x) { return (x && x.metadata) || {}; }
  function sized(url, size) { return String(url || '').replace(/\/t\/p\/(w[0-9]+|original)\//, '/t/p/' + size + '/'); }
  function spoilers() { return typeof Store !== 'undefined' && Store.settings && Store.settings.noSpoilers; }

  // "Season 13" as Plex says it; TMDB's own name for it ("Murder House") goes in its facts.
  function seasonName(show, b) {
    var aired = show.order === 'aired' && (!show.displayOrder || show.displayOrder === 'aired');
    return aired && /^\d+$/.test(b.key) ? (b.key === '0' ? T('Specials') : T('Season {n}', { n: b.key })) : txt(RAW(b.title || b.key));
  }
  function seasonOwn(show, b) { var n = seasonName(show, b); return b.title && b.title !== n && !/^(season|specials)\b/i.test(b.title) ? txt(RAW(b.title)) : ''; }
  function sortSeasons(list) { return (list || []).slice().sort(function (a, b) { return (a.key === '0') - (b.key === '0'); }); }
  function done(b) { return b.watched != null && b.count > 0 && b.watched >= b.count; }

  /* ---------- Opening ---------- */
  function open(card, back, opts) {
    pg = { card: card, show: null, seasons: [], at: 0, eps: [], epAt: 0, level: 'show', zone: 'btns', bat: 0, loading: true, back: back, autoplay: !!(opts && opts.play) };
    $('viewMedia').classList.add('mshp-on');
    UI.setHandler(keys); draw();
    MediaSeries.showDetail(card.handle || card.id, function (r) {
      if (!pg || pg.card !== card) return;
      pg.show = r; pg.loading = false; pg.seasons = sortSeasons(r.buckets);
      // The show's trailer (TMDB, with your token): a button of its own.
      var cur = pg; if (typeof MediaMoviePage !== 'undefined') MediaMoviePage.trailerFor(md(r).id, function (t) { if (pg === cur && t) { pg.trailer = t; redrawButtons(); } });
      // From Recently aired or Recently added episodes: on that episode ("S1E5"), as Plex does.
      var fm = /^S(\d+)E(\d+)/i.exec(card.focusEp || ''); pg.focus = fm ? { s: +fm[1], e: +fm[2] } : null;
      var want = pg.focus ? String(pg.focus.s) : card.continueSeason != null ? String(card.continueSeason) : null;
      var wi = want ? pg.seasons.map(function (b) { return b.key; }).indexOf(want) : -1;
      pg.at = wi >= 0 ? wi : nextSeason();
      if (pg.seasons.length === 1 || pg.autoplay || pg.focus) return season(pg.at);
      draw();
    });
  }
  // The season you're up to: the first with an episode not watched (Specials last), else the first.
  function nextSeason() {
    for (var i = 0; i < pg.seasons.length; i++) if (pg.seasons[i].key !== '0' && !done(pg.seasons[i])) return i;
    return 0;
  }
  // A season's page: its episodes read, the focus on the first not watched (or the one it was opened for).
  function season(i) {
    if (!pg || !pg.seasons[i]) return;
    pg.at = i; pg.level = 'season'; pg.eps = []; pg.loading = true; pg.zone = 'btns'; pg.bat = 0; draw();
    var want = pg;
    MediaSeries.episodes({ kind: 'episode', show: pg.show.handle, bucket: pg.seasons[i].key, limit: 200, full: true }, function (r) {
      if (pg !== want || pg.level !== 'season') return;
      pg.eps = r.items || []; pg.loading = false;
      var k = firstUnwatched();
      if (pg.focus) { for (var f = 0; f < pg.eps.length; f++) if (+pg.eps[f].season === pg.focus.s && +pg.eps[f].number === pg.focus.e) { k = f; break; } pg.focus = null; pg.zone = 'rows'; }
      pg.epAt = k; draw();
      if (pg.autoplay) { pg.autoplay = false; if (pg.eps.length) play(pg.eps[k]); }
    });
  }
  function firstUnwatched() { for (var j = 0; j < pg.eps.length; j++) if (pg.eps[j].watchState !== 'watched') return j; return 0; }
  function close() {
    var was = pg; pg = null; shelf = null;
    var b = $('mediaShow'); if (b) b.classList.add('hidden');
    $('viewMedia').classList.remove('mshp-on');
    if (was && was.back) was.back();
  }
  // Back here after an episode ends or an options menu closes.
  function reopen(state) { return function () { pg = state; $('viewMedia').classList.add('mshp-on'); UI.setHandler(keys); if (pg.level === 'season') season(pg.at); else { refresh(pg); draw(); } }; }
  // The show read again (after marking a season watched): the seasons' corners follow.
  function refresh(state) {
    MediaSeries.showDetail(state.show.handle, function (r) {
      if (pg !== state || !r || !r.buckets) return;
      var key = pg.seasons[pg.at] && pg.seasons[pg.at].key;
      pg.show = r; pg.seasons = sortSeasons(r.buckets);
      var k = pg.seasons.map(function (b) { return b.key; }).indexOf(key); if (k >= 0) pg.at = k;
      if (pg.level === 'show') draw();
    });
  }

  /* ---------- Drawing ---------- */
  // The page's frame, built once: the backdrop's two layers stay, so going from show to season cross-fades.
  function box() {
    var b = $('mediaShow');
    if (!b) {
      b = U.el('div', 'plex-page mshp'); b.id = 'mediaShow';
      b.innerHTML = '<div class="plex-shade"></div><div class="plex-page-body" id="mshpBody"></div>';
      $('viewMedia').appendChild(b);
      art = typeof PlexArt !== 'undefined' ? PlexArt.make(b, { soft: true, picture: function (path, w, h, blur) { return Promise.resolve(blur ? sized(path, 'w300') : path); } }) : null;
    }
    b.classList.remove('hidden');
    return b;
  }
  /* The words at the top and the buttons; the row under them once the seasons or episodes are read. */
  function draw() {
    if (!pg) return;
    box();
    var s = pg.show || pg.card, m = md(s), cm = md(pg.card), cur = pg.level === 'season' ? pg.seasons[pg.at] : null;
    var name = txt(RAW(m.title || s.title || '')), n = pg.seasons.filter(function (x) { return x.key !== '0'; }).length;
    var facts = cur ? [seasonOwn(s, cur), cur.count === 1 ? T('1 episode') : T('{n} episodes', { n: cur.count })]
      : [m.year, n ? (n === 1 ? T('1 season') : T('{n} seasons', { n: n })) : '', m.cert];
    var who = String(m.genre || '').split(/\s*,\s*/).filter(Boolean).slice(0, 3).join('  ·  ');
    var plot = txt(RAW((cur && cur.plot) || m.plot || ''));
    btns = buttons();
    pg.bat = Math.min(pg.bat, btns.length - 1);
    $('mshpBody').innerHTML =
      '<div class="plex-page-scroll" id="mshpScroll"><div class="plex-page-top"><div class="media-kicker">' + esc(cur ? name : T('TV show')) + '</div>' +
      '<div class="media-title" id="mshpName">' + esc(cur ? seasonName(s, cur) : name) + '</div>' +
      '<div class="media-facts">' + esc(facts.filter(Boolean).join('  ·  ')) + '</div>' +
      '<div class="plex-badges">' + (m.rating ? '<span class="plex-score">' + esc('TMDB ' + m.rating) + '</span>' : '') +
      (cur && done(cur) ? '<span class="plex-badge">' + esc(T('Watched')) + '</span>' : '') + '</div>' +
      '<div class="media-summary plex-summary">' + esc(plot) + '</div><div class="plex-people">' + esc(who) + '</div></div>' +
      '<div class="plex-btns" id="mshpBtns">' + btnHtml() + '</div><div class="plex-page-track">' + esc(pg.loading ? (cur ? T('Loading episodes…') : T('Loading seasons…')) : '') + '</div>' +
      '<div class="plex-page-rows" id="mshpRows"></div></div>';
    if (art) art.show('', m.backdropHd || m.backdrop || cm.backdropHd || cm.backdrop || '');
    if (!cur) logo(m, name);
    rows();
  }
  // The show's logo in place of its name once it has loaded (the name stays when there's none, or it fails).
  function logo(m, name) {
    var t = $('mshpName'); if (!t || !m.logo) return;
    t.classList.add('unseen');
    var lg = U.el('img', 'media-logo'); lg.alt = name; var mine = pg;
    lg.onload = function () { if (pg === mine && t.parentNode) t.parentNode.replaceChild(lg, t); };
    lg.onerror = function () { t.classList.remove('unseen'); };
    lg.src = m.logo;
  }
  // The buttons: Play (the next episode, named), Trailer, Mark watched (the show, or the season), More.
  function buttons() {
    var out = [], cur = pg.level === 'season' ? pg.seasons[pg.at] : null, nx = nextLabel();
    // An episode part-way through (Continue watching): Resume it, with how far you got as a line under the label.
    var part = pg.level !== 'season' && pg.card.continueEpisode && !pg.card.nextUp && pg.card.progressPercent > 0 ? pg.card.progressPercent : 0;
    if (!pg.loading) out.push({ id: 'play', label: part && nx ? T('Resume {x}', { x: nx }) : nx ? T('Play {x}', { x: nx }) : T('Play'), main: true, bar: part });
    if (pg.trailer) out.push({ id: 'trailer', label: T('Trailer') });
    if (pg.show) out.push({ id: 'seen', label: (cur ? done(cur) : allDone()) ? T('Mark not watched') : T('Mark watched') });
    out.push({ id: 'more', label: T('More') });
    return out;
  }
  function allDone() { return pg.seasons.length > 0 && pg.seasons.every(done); }
  // "S2 · E3" for the next episode: the one part-way (Continue watching), else the season's first not watched.
  function nextLabel() {
    if (pg.level === 'season') { var e = pg.eps[firstUnwatched()]; return e && e.number != null ? (e.season != null ? 'S' + e.season + ' · ' : '') + 'E' + e.number : ''; }
    if (pg.card.continueEpisode && pg.card.label) return txt(pg.card.label);
    var b = pg.seasons[nextSeason()]; return b && /^\d+$/.test(b.key) && b.key !== '0' ? T('Season {n}', { n: b.key }) : '';
  }
  function btnHtml() {
    return btns.map(function (x, i) { return '<div class="plex-btn' + (x.main ? ' main' : '') + (pg.zone === 'btns' && i === pg.bat ? ' sel' : '') + '">' + esc(x.label) + (x.bar ? '<div class="mmp-btn-bar"><i style="width:' + x.bar + '%"></i></div>' : '') + '</div>'; }).join('');
  }
  function redrawButtons() { if (!pg) return; var b = $('mshpBtns'); if (!b) return; btns = buttons(); pg.bat = Math.min(pg.bat, btns.length - 1); b.innerHTML = btnHtml(); paint(); }
  // A key moved the focus: the ring on its button, or the page scrolled to the row (nothing redrawn).
  function paint() {
    if (!pg) return;
    var b = $('mshpBtns'), sc = $('mshpScroll'), page = $('mediaShow');
    if (b) [].forEach.call(b.children, function (x, i) { x.classList.toggle('sel', pg.zone === 'btns' && i === pg.bat); });
    if (sc) sc.style.transform = 'translateY(' + (pg.zone === 'rows' && shelf ? -(SCROLL_TOP + shelf.scroll()) : 0) + 'px)';
    if (page) page.classList.toggle('rows', pg.zone === 'rows');
    if (shelf) shelf.paint(pg.zone === 'rows');
    hints();
  }
  /* The row under the buttons: the show's seasons as posters (✓ or the episodes left in the corner), or the season's
     episodes as wide cards (their picture, S1 · E2 and length, ✓ once watched; with Hide spoilers, a picture and a
     name only for those watched). */
  function rows() {
    var el = $('mshpRows'); shelf = null;
    if (!el || !pg || pg.loading) { if (el) el.innerHTML = ''; paint(); return; }
    var s = pg.show, m = md(s), hide = spoilers(), list;
    if (pg.level === 'show') {
      list = [{ title: T('Seasons'), kind: 'poster', items: pg.seasons.map(function (b) {
        return { title: seasonName(s, b), thumb: b.poster || m.poster || '', type: 'season', leafCount: b.count, viewedLeafCount: b.watched, bucket: b };
      }) }];
    } else {
      list = [{ title: T('Episodes'), kind: 'wide', items: pg.eps.map(function (e) {
        var em = md(e), w = e.watchState === 'watched', h = hide && !w;
        return { title: txt(RAW((!h && em.title) || e.title || T('Episode {n}', { n: e.number || '?' }))), thumb: (!h && em.still) || m.backdrop || m.poster || '', type: 'episode',
          parentIndex: e.season, index: e.number, duration: em.runtime ? em.runtime * 60000 : 0, viewCount: w ? 1 : 0, ep: e };
      }) }];
    }
    if (!list[0].items.length) { el.innerHTML = '<div class="plex-page-track">' + esc(pg.level === 'show' ? T('No episodes found for this show.') : T('No episodes in this season.')) + '</div>'; paint(); return; }
    shelf = PlexShelf.make(el, '', list, { picture: function (path) { return Promise.resolve(path); } });
    shelf.focus(0, pg.level === 'show' ? pg.at : pg.epAt);
    paint();
  }
  function hints() {
    if (!pg) return;
    var onEp = pg.level === 'season';
    UI.hints(pg.zone === 'rows' ? [['', onEp ? T('OK  play') : T('OK  open')], ['', T('◀ ▶  move')], ['', T('Hold OK  options'), 'hold'], ['yellow', T('Watched')], ['', T('Back  buttons'), 'back']]
      : [['', T('OK  choose')], ['', T('◀ ▶  buttons')], shelf ? ['', onEp ? T('▼  episodes') : T('▼  seasons')] : null, ['', onEp && pg.seasons.length > 1 ? T('Back  the show') : T('Back  close'), 'back']].filter(Boolean));
  }

  /* ---------- Doing ---------- */
  function play(e) { if (e) MediaSeries.playEpisode(e, reopen(pg)); }
  function press(id) {
    var state = pg, cur = pg.level === 'season' ? pg.seasons[pg.at] : null;
    if (id === 'play') {
      if (pg.level === 'season') play(pg.eps[firstUnwatched()]);
      else if (pg.card.continueEpisode && MediaSeries.resume) MediaSeries.resume(pg.card);
      else { pg.autoplay = true; season(nextSeason()); }
    } else if (id === 'trailer') trailer(state);
    else if (id === 'seen') {
      var all = cur ? done(cur) : allDone();
      MediaSeries.markShow(pg.show, cur ? cur.key : undefined, !all, function () {
        U.toast(all ? T('Marked as not watched') : T('Marked as watched'));
        if (pg !== state) return;
        if (state.level === 'season') season(state.at);
        refresh(state);
      });
    } else if (id === 'more') options(true);
  }
  function trailer(state) { if (state.trailer && typeof MediaMoviePage !== 'undefined') MediaMoviePage.watchTrailer(state.trailer, function () { if (pg === state) { UI.setHandler(keys); hints(); } }, 'the show'); }
  // The focused season (on the show's row) or episode (on a season's row), when the row has the focus.
  function focused() { var f = shelf && pg.zone === 'rows' && shelf.focused(); return f && f.item || null; }
  /* Options: the focused episode's, or a season's (mark it watched or not, the trailer, the show's options).
     showOnly (More): the open season's, or the show's own. */
  function options(showOnly) {
    if (!pg || pg.loading) return;
    var state = pg, it = showOnly ? null : focused();
    if (it && it.ep) { MediaSeries.episodeMenu(it.ep, reopen(state)); return; }
    var b = (it && it.bucket) || (pg.level === 'season' ? pg.seasons[pg.at] : null), sh = pg.show;
    if (!b) return MediaSeries.showItem({ handle: sh.handle }, reopen(state));
    MediaSeries.episodes({ kind: 'episode', show: sh.handle, bucket: b.key, limit: 200 }, function (r) {
      if (pg !== state) return;
      var items = r.items || [], w = items.filter(function (x) { return x.watchState === 'watched'; }).length;
      var menu = MediaSeries.markItems(sh, b.key, { watched: w, unwatched: items.length - w }).map(function (o) { return { label: o.label, action: function () { o.action(function () { reopen(state)(); }); } }; });
      if (state.trailer) menu.push({ label: 'Watch the trailer', icon: 'play', action: function () { trailer(state); } });
      menu.push({ label: 'Show options', sub: 'Favorite, details, episode order and more', action: function () { MediaSeries.showItem({ handle: sh.handle }, reopen(state)); } });
      UI.menu(seasonName(sh, b), menu, reopen(state));
    });
  }
  // Yellow: the focused episode, or the focused (or open) season, watched or not watched in one press.
  function quickMark() {
    if (!pg || pg.loading) return;
    var state = pg, it = focused();
    if (it && it.ep) {
      var on = it.ep.watchState !== 'watched';
      MediaSeries.setWatched(it.ep, on, function () { U.toast(on ? T('Marked as watched') : T('Marked as not watched')); if (pg === state) { pg.epAt = pg.eps.indexOf(it.ep); draw(); } });
      return;
    }
    var b = (it && it.bucket) || (pg.level === 'season' ? pg.seasons[pg.at] : null); if (!b) return;
    MediaSeries.markShow(pg.show, b.key, !done(b), function () { if (pg !== state) return; if (state.level === 'season') season(state.at); refresh(state); });
  }
  // Keys on the buttons, then on the row (▼ from the buttons, ▲ back up from it).
  function keys(a) {
    if (!pg) return false;
    if (a === 'yellow') { quickMark(); return true; }
    if (a === 'back') {
      if (pg.zone === 'rows') { pg.zone = 'btns'; paint(); return true; }
      if (pg.level === 'season' && pg.seasons.length > 1) { pg.level = 'show'; pg.zone = 'rows'; pg.loading = false; draw(); refresh(pg); return true; }
      close(); return true;
    }
    if (a === 'red' || a === 'hold' || a === 'info') { options(false); return true; }
    if (pg.loading) return true;
    if (pg.zone === 'btns') {
      if (a === 'left' && pg.bat > 0) pg.bat--;
      else if (a === 'right' && pg.bat < btns.length - 1) pg.bat++;
      else if (a === 'down' && shelf) pg.zone = 'rows';
      else if (a === 'ok' && btns[pg.bat]) { press(btns[pg.bat].id); return true; }
      else if (a === 'playpause') { press('play'); return true; }
      paint(); return true;
    }
    if (a === 'up' && shelf.row === 0) { pg.zone = 'btns'; paint(); return true; }
    var it = focused();
    if ((a === 'ok' || a === 'playpause') && it) {
      if (it.ep) { pg.epAt = pg.eps.indexOf(it.ep); play(it.ep); }
      else if (it.bucket) { if (a === 'playpause') pg.autoplay = true; season(pg.seasons.indexOf(it.bucket)); }
      return true;
    }
    if (shelf.move(a)) { var f = focused(); if (f && f.bucket) pg.at = pg.seasons.indexOf(f.bucket); if (f && f.ep) pg.epAt = pg.eps.indexOf(f.ep); paint(); }
    return true;
  }
  return { open: open, close: close, isOpen: function () { return !!pg; } };
})();
