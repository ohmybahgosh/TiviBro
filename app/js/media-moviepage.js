/* My media: a movie's own page, laid out as the Plex one is (plexpage.js), with Plex's own pieces: the backdrop
   sharp top right and blurred across the screen (PlexArt), the title's logo, the facts with when it ends, badges for
   the picture and a score, the summary, a row of round-ended buttons (Resume, Play from the start, Trailer, Mark
   watched, Favorite, More) and under them rows (PlexShelf): Cast and crew with their photos, the rest of the
   collection you have, and More like this from your own library.  A moment after it opens, the movie's trailer can
   play behind it (Settings > My media > Trailer on a movie's page).
   TMDB gives the page's extras in one request (the helper's metadata page lookup), once per movie and session;
   without a TMDB token the rows come from what the details already hold.
   Keys: ◀ ▶ along the buttons, ▼ into the rows (the page scrolls up), ▲ back, OK on a poster opens that movie
   (Back comes back here), Back closes.  Chromium 53-compatible. */
var MediaMoviePage = (function () {
  'use strict';
  var T = function (s, v) { return typeof I18n !== 'undefined' ? I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); };
  var RAW = function (s) { return typeof I18n !== 'undefined' && I18n.raw ? I18n.raw(s) : s; };
  var $ = U.$;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  // The page: { m, back, hist (movies opened from its rows, for Back), zone 'btns' | 'rows', at, more, trailer, extras }
  var pg = null, btns = [], shelf = null, art = null;
  var trailers = {}, extrasOf = {};   // per TMDB id, for this session: the YouTube id, the page's extras
  var alts = {};                       // per YouTube id: TMDB's next best trailers, for when YouTube won't play it here
  var SCROLL_TOP = 770;
  var JOB = { Director: T('Director'), Creator: T('Creator'), Actor: '' };

  function md(m) { return (m && m.metadata) || {}; }
  function rt(min) { var n = parseInt(min, 10); return n > 0 ? (n >= 60 ? Math.floor(n / 60) + ' h ' : '') + (n % 60 ? n % 60 + ' min' : '') : ''; }
  function clock(sec) { sec = Math.max(0, Math.floor(sec)); var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), x = sec % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x; }
  function resumeOf(m) { var r = MediaStore.resume(m.resumeKey || m.id); return r && r.pos > 30 && !(U.isWatchedAt || function (p, d) { return d > 0 && (p >= d * 0.9 || p > d - 60); })(r.pos, r.dur) ? r : null; }
  function tv() { return typeof PalmServiceBridge !== 'undefined'; }
  // A TMDB picture at another size (posters come as w185; the rows show them larger).
  function sized(url, size) { return String(url || '').replace(/\/t\/p\/(w[0-9]+|original)\//, '/t/p/' + size + '/'); }

  // The other movies of its TMDB collection that you have (Mad Max, Mad Max 2, …), oldest first.
  function collection(m) {
    var c = md(m).collection; if (!c || !c.id) return [];
    var seen = {};
    return MediaStore.movies(null).filter(function (x) {
      var xc = md(x).collection, k = md(x).id || x.id;
      if (!xc || xc.id !== c.id || seen[k]) return false; seen[k] = 1; return true;
    }).sort(function (a, b) { return String(md(a).releaseDate || a.year || '') < String(md(b).releaseDate || b.year || '') ? -1 : 1; });
  }

  function open(m, back) {
    pg = { m: m, back: back, hist: [], zone: 'btns', at: 0 };
    $('viewMedia').classList.add('mmp-on');
    UI.setHandler(keys);
    show(m);
  }
  // A movie on the page (the first, or one opened from a row): drawn at once, its extras and trailer as they come.
  function show(m) {
    stopTrailer();
    pg.m = m; pg.zone = 'btns'; pg.at = 0; pg.more = collection(m); pg.trailer = ''; pg.extras = null; shelf = null;
    draw(); rows();
    var id = md(m).id;
    extras(id, function (x) {
      if (!pg || pg.m !== m) return;
      pg.extras = x; if (x && x.trailer) { trailers[id] = x.trailer; pg.trailer = x.trailer; if (x.trailers) alts[x.trailer] = x.trailers; }
      redrawButtons(); rows(); backTrailer();
    });
    // TheTVDB's matches and older answers: the trailer on its own.
    trailerFor(id, function (t) { if (pg && pg.m === m && t && !pg.trailer) { pg.trailer = t; redrawButtons(); backTrailer(); } });
  }
  /* The page's extras from TMDB (cast and crew with photos, similar titles, the trailer), once per movie and
     session.  cb(null) without a TMDB token or a TMDB match. */
  function extras(id, cb) {
    if (!id || !/^tmdb:[0-9]+$/.test(id) || typeof Media === 'undefined' || !MediaStore.tmdbToken()) return cb(null);
    if (extrasOf[id] !== undefined) return cb(extrasOf[id]);
    Media.request('metadata', { credential: MediaStore.tmdbToken(), page: id, language: MediaStore.preferences().language }, 20000).then(function (r) {
      extrasOf[id] = r && !r.error ? r : null; cb(extrasOf[id]);
    }, function () { cb(null); });
  }
  /* TMDB's trailer for a movie ("tmdb:123") or a show ("tmdb:tv:123"), with a TMDB token, or TheTVDB's for one
     matched there ("tvdb:movie:1406", "tvdb:372264"), once per title and session: cb(YouTube id or '').  Only on the TV.  Movies, shows (media-showpage.js) and the provider's shows (vod.js)
     all ask here. */
  function trailerFor(id, cb) {
    if (!tv() || !id || typeof MediaStore === 'undefined' || typeof Media === 'undefined') return cb('');
    if (trailers[id] !== undefined) return cb(trailers[id]);
    // A title matched on TheTVDB: its details carry the trailer (no token needed; the details are kept by the helper).
    if (/^tvdb:(movie:)?[0-9]+$/.test(id)) return Media.request('metadata', { id: id, language: MediaStore.preferences().language }, 20000).then(function (r) {
      trailers[id] = r && r.metadata && r.metadata.trailer || ''; cb(trailers[id]);
    }, function () { cb(''); });
    if (!/^tmdb:(tv:)?[0-9]+$/.test(id) || !MediaStore.tmdbToken()) return cb('');
    Media.request('metadata', { credential: MediaStore.tmdbToken(), videos: id, language: MediaStore.preferences().language }, 20000).then(function (r) {
      trailers[id] = r && r.trailer || ''; if (r && r.trailers && r.trailer) alts[r.trailer] = r.trailers; cb(trailers[id]);
    }, function () { cb(''); });
  }
  function close(keepBack) {
    var was = pg; pg = null; shelf = null;
    stopTrailer();
    var b = $('mediaMovie'); if (b) b.classList.add('hidden');
    $('viewMedia').classList.remove('mmp-on');
    if (was && was.back && !keepBack) was.back();
  }
  function reopen(m, back) { return function () { open(m, back); }; }

  /* ---------- Drawing ---------- */
  // The page's frame, built once: the backdrop's two layers stay, so going from movie to movie cross-fades.
  function box() {
    var b = $('mediaMovie');
    if (!b) {
      b = U.el('div', 'plex-page mmp'); b.id = 'mediaMovie';
      b.innerHTML = '<div class="plex-shade"></div><div class="plex-page-body" id="mmpBody"></div>';
      $('viewMedia').appendChild(b);
      art = PlexArt.make(b, { soft: true, picture: function (path, w, h, blur) { return Promise.resolve(blur ? sized(path, 'w300') : path); } });
    }
    b.classList.remove('hidden');
    return b;
  }
  // "Ends at" moves on with the clock while the page stays open (it went past on a page left open).
  setInterval(function () {
    var b = $('mediaMovie'); if (!pg || !pg.m || !b || b.classList.contains('hidden')) return;
    var f = b.querySelector('.media-facts'); if (f) f.textContent = facts(pg.m);
  }, 30000);
  // The facts line: year, age rating, length and when it would end if started (or resumed) now.
  function facts(m) {
    var d = md(m), min = parseInt(d.runtime, 10) || 0, r = resumeOf(m), left = r ? r.dur - r.pos : min * 60;
    return [d.year || m.year, d.cert, rt(d.runtime), left > 0 && U.hhmm ? T('Ends {x}', { x: U.hhmm(Date.now() + left * 1000) }) : ''].filter(Boolean).join('  ·  ');
  }
  // The badges of the file: 4K, Dolby Vision or HDR (from the file's headers once looked at, else its name), then Atmos.
  function badges(m) {
    var info = m.info || [], vf = m.vf || {}, h = vf.h || 0, w = vf.w || 0, out = [];
    var res = h >= 1600 || w >= 3200 || info.indexOf('2160p') >= 0 ? '4K' : h >= 900 || w >= 1800 || info.indexOf('1080p') >= 0 ? '1080p' : h >= 650 || info.indexOf('720p') >= 0 ? '720p' : '';
    if (res) out.push(res);
    var range = vf.r === 'DV' || info.indexOf('Dolby Vision') >= 0 ? 'Dolby Vision' : vf.r === 'HLG' ? 'HLG' : vf.r || info.indexOf('HDR') >= 0 ? 'HDR' : '';
    if (range) out.push(range);
    info.forEach(function (t) { if (/^(Atmos|DTS:X|DTS-HD MA|TrueHD|IMAX)$/i.test(t)) out.push(t); });
    return out;
  }
  function draw() {
    var b = box(), m = pg.m, d = md(m);
    var people = ((d.directors || []).slice(0, 1).map(function (x) { return T('Directed by {x}', { x: RAW(x) }); }).concat(String(d.genre || '').split(/\s*,\s*/).filter(Boolean).slice(0, 3))).join('  ·  ');
    btns = buttons();
    pg.at = Math.min(pg.at, btns.length - 1);
    $('mmpBody').innerHTML =
      '<div class="plex-page-scroll" id="mmpScroll"><div class="plex-page-top"><div class="media-kicker">' + esc(pg.more.length > 1 && d.collection ? RAW(d.collection.name) : T('Movie')) + '</div>' +
      '<div class="media-title" id="mmpName">' + esc(RAW(d.title || m.title || '')) + '</div><div class="media-facts">' + esc(facts(m)) + '</div>' +
      '<div class="plex-badges">' + badges(m).map(function (x) { return '<span class="plex-badge">' + esc(x) + '</span>'; }).join('') +
      (d.rating ? '<span class="plex-score">' + esc('TMDB ' + d.rating) + '</span>' : '') + (MediaStore.isWatched(m.id) ? '<span class="plex-badge">' + esc(T('Watched')) + '</span>' : '') + '</div>' +
      '<div class="media-summary plex-summary">' + esc(RAW(d.plot || '')) + '</div><div class="plex-people">' + esc(people) + '</div></div>' +
      '<div class="plex-btns" id="mmpBtns">' + btnHtml() + '</div>' +
      '<div class="plex-page-track">' + esc(fileLine(m)) + '</div><div class="plex-page-rows" id="mmpRows"></div></div>';
    var credit = U.tvdbCredit ? U.tvdbCredit(d) : null; if (credit) $('mmpScroll').firstChild.appendChild(credit);
    art.show('', d.backdropHd || d.backdrop || '');
    logo(m);
    paint(); hints();
  }
  // The title's logo in place of its name once it has loaded (the name stays when there's none, or it fails).
  function logo(m) {
    var t = $('mmpName'), src = md(m).logo; if (!t || !src) return;
    t.classList.add('unseen');
    var lg = U.el('img', 'media-logo'); lg.alt = md(m).title || m.title || '';
    lg.onload = function () { if (t.parentNode && pg && pg.m === m) t.parentNode.replaceChild(lg, t); };
    lg.onerror = function () { t.classList.remove('unseen'); };
    lg.src = src;
  }
  // Under the buttons: which file plays (several copies: how many), its size.
  function fileLine(m) {
    var nc = Media.copyCount ? Media.copyCount(m) : 1, gb = m.size > 0 ? (m.size / 1073741824).toFixed(1) + ' GB' : '';
    var name = String(m.path || m.name || '').split('/').pop();
    return [nc > 1 ? T('{n} copies', { n: nc }) : '', name, gb].filter(Boolean).join('    ');
  }
  /* The buttons: Resume from (where you stopped), Play from the start (or Play), the copies, Play the collection,
     Trailer, Mark watched, the Favorites heart and More. */
  function buttons() {
    var m = pg.m, r = resumeOf(m), out = [], fav = MediaStore.isFavorite(m.id), seen = MediaStore.isWatched(m.id) && !r;
    if (r) out.push({ id: 'resume', label: T('Resume from {x}', { x: clock(r.pos) }), main: true, bar: Math.min(100, Math.round(100 * r.pos / r.dur)) });
    out.push({ id: r ? 'start' : 'play', label: r ? T('Play from the start') : T('Play'), main: !r });
    if ((Media.copyCount ? Media.copyCount(m) : 1) > 1) out.push({ id: 'copies', label: T('Choose a copy') });
    if (pg.more.length > 1) out.push({ id: 'all', label: T('Play the collection') });
    if (pg.trailer) out.push({ id: 'trailer', label: T('Trailer') });
    out.push({ id: 'seen', label: seen ? T('Mark not watched') : T('Mark watched') });
    out.push({ id: 'fav', label: fav ? '♥' : '♡', round: true });
    out.push({ id: 'more', label: T('More') });
    return out;
  }
  function btnHtml() {
    return btns.map(function (x, i) {
      return '<div class="plex-btn' + (x.main ? ' main' : '') + (x.round ? ' round' : '') + (pg.zone === 'btns' && i === pg.at ? ' sel' : '') + '">' + esc(x.label) +
        (x.bar ? '<div class="mmp-btn-bar"><i style="width:' + x.bar + '%"></i></div>' : '') + '</div>';
    }).join('');
  }
  function redrawButtons() {
    if (!pg) return;
    var b = $('mmpBtns'); if (!b) return;
    btns = buttons(); pg.at = Math.min(pg.at, btns.length - 1); b.innerHTML = btnHtml(); paint();
  }
  // A key moved the focus: the ring on its button, or the page scrolled to the rows (nothing redrawn).
  function paint() {
    var b = $('mmpBtns'), sc = $('mmpScroll'), page = $('mediaMovie');
    if (b) [].forEach.call(b.children, function (x, i) { x.classList.toggle('sel', pg.zone === 'btns' && i === pg.at); });
    if (sc) sc.style.transform = 'translateY(' + (pg.zone === 'rows' && shelf ? -(SCROLL_TOP + shelf.scroll()) : 0) + 'px)';
    if (page) page.classList.toggle('rows', pg.zone === 'rows');
    if (shelf) shelf.paint(pg.zone === 'rows');
    var on = pg.zone === 'btns' && btns[pg.at];
    if (on && on.id === 'fav') U.toast(MediaStore.isFavorite(pg.m.id) ? T('In Favorites  ·  OK takes it out') : T('Add to Favorites'), 1500);
  }

  /* ---------- The rows ---------- */
  // A movie of yours as a row's tile (the shape PlexShelf draws): its poster, year, how far you are and if it's seen.
  function tileOf(x) {
    var d = md(x), r = MediaStore.resume(x.resumeKey || x.id);
    return { title: RAW(d.title || x.title || ''), thumb: d.poster ? sized(d.poster, 'w342') : '', year: d.year || x.year || '', type: 'movie',
      viewOffset: r && r.pos > 30 ? r.pos : 0, duration: r ? r.dur : 0, viewCount: MediaStore.isWatched(x.id) ? 1 : 0, movie: x };
  }
  /* Cast and crew (TMDB's, with photos; else the names the details hold), the collection, and More like this: TMDB's
     recommendations you have, else your movies of the same first genre, best rated first. */
  function rowsOf(m, x, more) {
    var d = md(m), out = [], mine = MediaStore.movies(null), byId = {};
    var people = x && x.people && x.people.length ? x.people.map(function (p) { return { tag: RAW(p.name), role: (p.role ? RAW(p.role) : JOB[p.job] || ''), thumb: p.photo }; })
      : (d.directors || []).map(function (n) { return { tag: RAW(n), role: T('Director') }; }).concat(String(d.cast || '').split(/\s*,\s*/).filter(Boolean).map(function (n) { return { tag: RAW(n), role: '' }; }));
    if (people.length) out.push({ title: T('Cast and crew'), kind: 'person', items: people });
    var col = (more || []).filter(function (y) { return y !== m; });
    if (col.length) out.push({ title: T('More in {x}', { x: RAW((d.collection && d.collection.name) || T('the collection')) }), kind: 'poster', items: col.map(tileOf) });
    mine.forEach(function (y) { var k = md(y).id; if (k && !byId[k] && y.id !== m.id) byId[k] = y; });
    var skip = {}; col.forEach(function (y) { skip[y.id] = 1; }); skip[m.id] = 1;
    var like = (x && x.similar || []).map(function (k) { return byId[k]; }).filter(function (y) { return y && !skip[y.id]; });
    if (like.length < 4) {
      var g = String(d.genre || '').split(/\s*,\s*/)[0], had = {}; like.forEach(function (y) { had[y.id] = 1; });
      like = like.concat(g ? mine.filter(function (y) { return !skip[y.id] && !had[y.id] && String(md(y).genre || '').split(/\s*,\s*/)[0] === g; })
        .sort(function (a, b) { return (parseFloat(md(b).rating) || 0) - (parseFloat(md(a).rating) || 0); }) : []);
    }
    var once = {};
    like = like.filter(function (y) { var k = md(y).id || y.id; if (once[k]) return false; once[k] = 1; return true; }).slice(0, 20);
    if (like.length) out.push({ title: T('More like this'), kind: 'poster', items: like.map(tileOf) });
    return out;
  }
  function rows() {
    var el = $('mmpRows'); if (!el || !pg) return;
    var r = rowsOf(pg.m, pg.extras, pg.more);
    shelf = r.length ? PlexShelf.make(el, '', r, { picture: function (path) { return Promise.resolve(path); } }) : null;
    if (!shelf) el.innerHTML = '';
    if (pg.zone === 'rows' && !shelf) pg.zone = 'btns';
    paint(); hints();
  }

  /* ---------- The trailer behind the page ---------- */
  /* Two and a half seconds after the page opens, the movie's YouTube trailer through the helper's quiet page
     (service/proxy.js /trailer?bg=), cropped a little so YouTube's title and logo are off the edges.  It fades in
     when the page says it's playing, and out when it ends or fails, the backdrop there again. */
  var trailerWait = 0, trailerEl = null;
  function backTrailer() {
    var how = MediaStore.preferences().pageTrailer, m = pg && pg.m, id = pg && pg.trailer;
    if (trailerEl || trailerWait || !id || (how !== 'quiet' && how !== 'sound') || !tv() || Views.playing || (typeof Player !== 'undefined' && Player.memSafe) || !(typeof Net !== 'undefined' && Net.port && Net.active)) return;
    trailerWait = setTimeout(function () {
      trailerWait = 0;
      var b = $('mediaMovie');
      if (!pg || pg.m !== m || !b || b.classList.contains('hidden') || Views.playing || Views.tab !== 'media') return;
      var f = document.createElement('iframe');
      f.className = 'plex-trailer mmp-bgtrailer'; f.tabIndex = -1; f.setAttribute('allow', 'autoplay; encrypted-media');
      f.src = 'http://127.0.0.1:' + Net.port + '/trailer?v=' + id + '&bg=' + how;
      b.insertBefore(f, b.querySelector('.plex-shade'));
      trailerEl = f;
    }, 2500);
  }
  // The helper's page says how the trailer is doing.
  window.addEventListener('message', function (e) {
    var s = e && e.data && e.data.tivibroTrailer, f = trailerEl;
    if (!s || !f || e.source !== f.contentWindow) return;
    if (s === 'playing') setTimeout(function () { if (trailerEl === f) f.classList.add('on'); }, 1200);
    else stopTrailer(true);
  });
  // The trailer gone (faded out first when it ended), its page let go.
  function stopTrailer(fade) {
    clearTimeout(trailerWait); trailerWait = 0;
    var f = trailerEl; trailerEl = null; if (!f) return;
    var drop = function () { try { f.src = 'about:blank'; } catch (e) {} if (f.parentNode) f.parentNode.removeChild(f); };
    f.classList.remove('on');
    if (fade) setTimeout(drop, 900); else drop();
  }

  /* ---------- Keys and buttons ---------- */
  function hints() {
    if (!pg) return;
    UI.hints(pg.zone === 'rows' ? [['', T('OK  open')], ['', T('▲ ▼ ◀ ▶  move')], ['', T('Back  close'), 'back']]
      : [['', T('OK  choose')], ['', T('◀ ▶  buttons')], shelf ? ['', T('▼  more')] : null, ['', T('Hold OK  options'), 'hold'], ['', T('Back  close'), 'back']].filter(Boolean));
  }
  function press(id) {
    var m = pg.m, back = pg.back;
    // My media's own keys while the movie opens (Back cancels it), then the page again when it ends.
    if (id === 'resume' || id === 'play') { close(true); Media.restore(); Media.playFile(m, false, reopen(m, back)); }
    else if (id === 'start') { close(true); Media.restore(); Media.playFile(m, true, reopen(m, back)); }
    else if (id === 'copies') { close(true); Media.restore(); Media.chooseCopy(m, reopen(m, back)); }
    else if (id === 'all') { var list = pg.more; close(true); Media.restore(); Media.playAll(list, reopen(m, back)); }
    else if (id === 'trailer') { var st = pg; stopTrailer(); watchTrailer(pg.trailer, function () { if (pg === st) { UI.setHandler(keys); hints(); } }, 'the movie'); }
    else if (id === 'seen') {
      var on = !(MediaStore.isWatched(m.id) && !resumeOf(m));
      MediaStore.clearResume(m.resumeKey || m.id); Media.markMovie(m, on);
      U.toast(on ? T('Marked as watched') : T('Marked as not watched')); draw(); rows();
    }
    else if (id === 'fav') { MediaStore.toggleFavorite(m.id); if (Media.refresh) Media.refresh(); redrawButtons(); }
    else if (id === 'more') options();
  }
  function options() { var m = pg.m, back = pg.back; close(true); Media.optionsFor(m, reopen(m, back)); }
  /* The trailer plays inside TiviBro, over the page, through the network helper's small page (YouTube's player
     needs a page with an address: service/proxy.js /trailer).  Back closes it and you are on the movie's page
     again; Yellow opens it in the TV's YouTube app instead.  Without the helper: the YouTube app. */
  var tr = null;
  /* Plays a trailer from YouTube inside TiviBro (an embedded player through the helper), or in the YouTube app when
     the helper isn't there.  back: where Back returns. */
  function watchTrailer(id, back, what) {
    if (!(typeof Net !== 'undefined' && Net.port && Net.active)) return youtubeApp(id);
    what = what || 'the page';
    // One at a time: a trailer asked for again (the phone's button pressed twice) replaces the one showing.
    [].slice.call(document.querySelectorAll('.mmp-trailer')).forEach(function (x) { x.remove(); });
    var box = U.el('div', 'mmp-trailer'), f = U.el('iframe');
    /* YouTube won't play some trailers inside another app (age-restricted, or kept to YouTube by their owner): the
       page says so (service/proxy.js fullTrailerPage), and the next of TMDB's trailers is tried, then the TV's
       YouTube app, which plays it for a signed-in account.  The viewer never sees YouTube's refusal. */
    var tried = [id], list = (alts[id] || [id]).slice();
    function onMsg(e) {
      var d = e && e.data;
      if (!d || !d.tivibroTrailer || !tr || tr.box !== box || e.source !== f.contentWindow) return;
      // YouTube's player can take the focus as it starts: the keys come back to TiviBro, so Back always works.
      try { window.focus(); if (document.activeElement === f) f.blur(); } catch (x) {}
      if (d.tivibroTrailer !== 'error') return;
      var next = list.filter(function (x) { return tried.indexOf(x) < 0; })[0];
      if (typeof Log !== 'undefined') Log.info('media', 'YouTube won\'t play trailer ' + tried[tried.length - 1] + ' here (' + d.code + ')' + (next ? ': trying another' : ': opening the YouTube app'));
      if (next) { tried.push(next); f.src = 'http://127.0.0.1:' + Net.port + '/trailer?v=' + next; return; }
      window.removeEventListener('message', onMsg);
      box.remove(); tr = null;
      U.toast(T('YouTube plays this trailer only in its own app: opening it'), 5000);
      youtubeApp(id);
      if (back) back();
    }
    window.addEventListener('message', onMsg);
    f.src = 'http://127.0.0.1:' + Net.port + '/trailer?v=' + id; f.setAttribute('allow', 'autoplay; encrypted-media; fullscreen'); f.tabIndex = -1;
    box.appendChild(f);
    var tip = U.el('div', 'mmp-trailer-tip', (typeof I18n !== 'undefined' ? I18n.t('Back  returns to {x}      Yellow  open in the YouTube app', { x: I18n.t(what) }) : 'Back  returns to ' + what + '      Yellow  open in the YouTube app'));
    box.appendChild(tip);
    document.body.appendChild(box);
    // The keys stay with TiviBro (the player never takes the focus), so Back always works.
    f.onload = function () { try { window.focus(); if (document.activeElement === f) f.blur(); } catch (e) {} };
    setTimeout(function () { tip.classList.add('fade'); }, 6000);
    tr = { box: box };
    UI.setHandler(function (a) {
      if (a === 'back' || a === 'yellow' || a === 'stop') {
        window.removeEventListener('message', onMsg);
        box.remove(); tr = null;
        if (a === 'yellow') youtubeApp(id);
        if (back) back();
        return true;
      }
      tip.classList.remove('fade'); clearTimeout(tr && tr.t); if (tr) tr.t = setTimeout(function () { tip.classList.add('fade'); }, 4000);
      return true;
    });
    UI.hints([['', I18n.t('Back  {x}', { x: I18n.t(what) }), 'back'], ['yellow', 'YouTube app']]);
  }
  function youtubeApp(id) {
    try {
      var bridge = new PalmServiceBridge();
      bridge.onservicecallback = function (msg) { var r = {}; try { r = JSON.parse(msg); } catch (e) {} if (r.returnValue === false) U.toast('The TV\'s YouTube app didn\'t open'); };
      bridge.call('luna://com.webos.applicationManager/launch', JSON.stringify({ id: 'youtube.leanback.v4', params: { contentTarget: 'https://www.youtube.com/tv?v=' + id } }));
    } catch (e) { U.toast('The TV\'s YouTube app didn\'t open'); }
  }
  // Remote buttons on a My media movie's page: the buttons, the rows below, Back through the pages opened from it.
  function keys(a) {
    if (!pg) return false;
    if (a === 'back') {
      if (pg.zone === 'rows') { pg.zone = 'btns'; paint(); hints(); return true; }
      if (pg.hist.length) { show(pg.hist.pop()); return true; }
      close(); return true;
    }
    if (a === 'red' || a === 'hold' || a === 'info') { options(); return true; }
    if (pg.zone === 'btns') {
      if (a === 'left' && pg.at > 0) pg.at--;
      else if (a === 'right' && pg.at < btns.length - 1) pg.at++;
      else if (a === 'down' && shelf) { pg.zone = 'rows'; hints(); }
      else if (a === 'ok') { press(btns[pg.at].id); return true; }
      paint(); return true;
    }
    if (a === 'up' && shelf.row === 0) { pg.zone = 'btns'; paint(); hints(); return true; }
    if (a === 'ok') {
      var f = shelf.focused(), x = f && f.item && f.item.movie;
      if (x) { pg.hist.push(pg.m); show(x); }
      return true;
    }
    if (shelf.move(a)) paint();
    return true;
  }
  /* A movie's page for the phone (mediaphone.js), from what the TV's page draws: { facts, badges, score, people,
     logo, kicker, trailer, rows } once TMDB's extras and the trailer are in (or not). */
  function pageData(m) {
    var d = md(m), id = d.id, more = collection(m);
    return new Promise(function (done) {
      extras(id, function (x) {
        var finish = function (t) {
          done({ facts: facts(m), badges: badges(m), score: d.rating ? 'TMDB ' + d.rating : '', logo: d.logo || '', trailer: (x && x.trailer) || t || '',
            kicker: more.length > 1 && d.collection ? RAW(d.collection.name) : T('Movie'),
            people: ((d.directors || []).slice(0, 1).map(function (n) { return T('Directed by {x}', { x: RAW(n) }); }).concat(String(d.genre || '').split(/\s*,\s*/).filter(Boolean).slice(0, 3))).join('  ·  '),
            rows: rowsOf(m, x, more) });
        };
        if (x && x.trailer) finish(''); else trailerFor(id, finish);
      });
    });
  }
  return { pageData: pageData, open: open, close: close, isOpen: function () { return !!pg; }, trailerFor: trailerFor, watchTrailer: watchTrailer, quiet: function () { stopTrailer(); } };
})();
