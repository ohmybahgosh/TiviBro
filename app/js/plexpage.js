/* A Plex (or Jellyfin) title's page: a movie's or an episode's (backdrop, facts, badges, scores, summary, cast, More
   like this) with a big Resume or Play and round buttons (actbtns.js: From start, Trailer, Watched, Watchlist,
   Season, Audio and subtitles, More); a show's with its seasons as tabs over that season's episodes; a season's as a
   list of its episodes (OK plays one).  Plays in TiviBro's player (Views.playVod) through the helper's door.
   Playing: the file as it is when the TV plays its video (TiviBro's own converter handles DTS or TrueHD sound);
   otherwise the server converts it (Plex's universal converter, HLS).  Progress goes to Plex every 10 s, so
   stopping here and finishing in Plex's app (or the other way) picks up where you were; 90% counts as watched, as
   in Plex.  Skip intro and Skip credits use Plex's own markers (skipper.js); an episode's end brings Up next.
   Chromium 53-compatible. */
/* Made once for each media server (plexkit.js): K is its kit, K.acct its account. */
function makePlexPage(K) {
  'use strict';
  var Plex = K.acct;
  var T = K.T;   // Plex's words, with Jellyfin's name on the Jellyfin tab
  var RAW = function (s) { return typeof I18n !== 'undefined' && I18n.raw ? I18n.raw(s) : s; };
  var $ = function (id) { return id === 'viewPlex' ? document.getElementById(K.viewId) : document.getElementById(K.el(id)); };   // plexHero is jfHero on the Jellyfin tab
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  var item = null, pageArt = null, back = null, btns = [], btnAt = 0, playing = null, timer = 0, session = '', versionOf = {};
  var DIRECT_VIDEO = /^(h264|hevc|h265|vp9|av1|mpeg4)$/i, DIRECT_BOX = /^(mkv|mp4|mov|m4v|mpegts|ts|webm|avi)$/i;

  function mc(j) { return (j && j.MediaContainer) || {}; }
  function mins(ms) { return ms ? Math.round(ms / 60000) : 0; }
  function clock(ms) { var s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x; }

  /* ---------- The page ---------- */
  /* A page, as in Plex: a movie, an episode, a show or a season.  Its full details first (markers, chapters, extras,
     related, every version; a show's next episode), then its rows (Cast and crew, Seasons or Episodes, More like
     this, the collection's other titles, Extras).  A title opened from a row comes back here with Back (hist). */
  var hist = [], shelf = null, zone = 'btns';
  // Play all or Shuffle: the titles still to come ({ list, at }), played one after another with Up next.
  var queue = null;
  // playKey's "Watch from the start": Back from the movie lands on its page, as if it had been played from there.
  var pageNext = false;
  function open(m, onBack) { back = onBack; hist = []; show(m); }
  // Shows a title's page: its details read first, then drawn (a season as its list), with its rows under it.
  function show(m) {
    item = m; btnAt = 0; zone = 'btns'; shelf = null; if (!sea || sea.m.ratingKey !== m.ratingKey) sea = null;
    var q = m.type === 'show' ? '?includeExtras=1&includeRelated=1&includeOnDeck=1&includeGuids=1' : m.type === 'season' ? '' :
      '?includeMarkers=1&includeChapters=1&includeExtras=1&includeRelated=1&includeGuids=1';
    Plex.call(m.server, '/library/metadata/' + m.ratingKey + q).then(function (j) {
      var full = (mc(j).Metadata || [])[0]; if (!full || item !== m) return;
      full.server = m.server;
      // The library it was opened from, when the server doesn't say (Jellyfin's single titles): the kicker and a person's titles need it.
      if (!full.librarySectionTitle && m.librarySectionTitle) full.librarySectionTitle = m.librarySectionTitle;
      if (full.librarySectionID == null && m.librarySectionID != null) full.librarySectionID = m.librarySectionID;
      item = full; sibs = {}; draw(); UI.pageKeys(keys); theme(full); backTrailer(full); siblings(full); if (full.type !== 'season') pageHints();
      ytButton(full);
      if (full.type === 'season') { loadSeason(full); return; }
      rowsFor(full).then(function (rows) {
        if (item !== full) return;
        var el = $('plexPageRows'); if (!el || !rows.length) return;
        shelf = PlexShelf.make(el, full.server, rows, { kit: K });
        // A show's page: ▼ from the buttons lands on the episode you're up to (the tabs are one more ▲ up).
        if (rows[0].kind === 'tabs' && rows[1]) shelf.focus(1, nextIn(rows[1].items));
      });
    }, function (e) { U.toast(e.message, 6000); });
  }
  // Read the page's title again where it is (marks changed from a menu): its buttons and rows as they now are.
  function refresh() { var el = $('plexPage'); if (item && el && !el.classList.contains('hidden')) { var keep = hist; show(item); hist = keep; } }
  // From inside the page: another title (from a row), Back returns here.
  function openFrom(m) { hist.push(item); m.server = m.server || item.server; show(m); }
  // The badges a version earns: 4K, HDR or Dolby Vision, Atmos, the sound's channels.
  function badges(media) {
    var v = media || {}, out = [];
    if (/4k/i.test(v.videoResolution)) out.push('4K'); else if (v.videoResolution) out.push(String(v.videoResolution).toUpperCase() + (/^\d+$/.test(v.videoResolution) ? 'p' : ''));
    var vs = streamsOf(v, 1)[0] || {};
    if (vs.DOVIPresent) out.push('Dolby Vision'); else if (/smpte2084|arib-std-b67/i.test(vs.colorTrc || '')) out.push('HDR');
    var as = streamsOf(v, 2)[0] || {};
    if (/atmos/i.test(as.displayTitle || as.extendedDisplayTitle || '')) out.push('Atmos');
    if (v.audioChannels) out.push(v.audioChannels > 2 ? (v.audioChannels - 1) + '.1' : T('Stereo'));
    return out;
  }
  function streamsOf(media, type) { var p = media && media.Part && media.Part[0]; return ((p && p.Stream) || []).filter(function (s) { return s.streamType === type; }); }
  function version(m) { m = m || item; var list = m.Media || []; return list[Math.min(versionOf[m.ratingKey] || 0, list.length - 1)] || {}; }
  function facts(m) {
    var ep = m.type === 'episode';
    if (m.type === 'show') return [m.year, m.contentRating, m.childCount ? count(m.childCount, T('1 season'), '{n} seasons') : '', m.leafCount ? count(m.leafCount, T('1 episode'), '{n} episodes') : '', m.studio].filter(Boolean).join('  ·  ');
    if (m.type === 'season') return [m.parentTitle, m.leafCount ? T('{n} episodes', { n: m.leafCount }) : ''].filter(Boolean).join('  ·  ');
    return [ep ? 'S' + m.parentIndex + ' · E' + m.index : '', m.year, m.contentRating, mins(m.duration) ? T('{n} min', { n: mins(m.duration) }) : '', m.duration ? T('Ends {x}', { x: U.hhmm ? U.hhmm(Date.now() + (m.duration - (m.viewOffset || 0))) : '' }) : ''].filter(Boolean).join('  ·  ');
  }
  // Draws the page over the Plex tab: the backdrop (fixed), and a part that scrolls: the top, the buttons, the rows.
  function draw() {
    var el = $('plexPage');
    // Built once: the backdrop's two layers stay, so going from page to page cross-fades between their pictures.
    if (!el) { el = U.el('div', 'plex-page'); el.id = K.id + 'Page'; el.innerHTML = '<div class="plex-shade"></div><div class="plex-page-body" id="' + K.id + 'PageBody"></div>'; $('viewPlex').appendChild(el); pageArt = PlexArt.make(el, { kit: K }); }
    el.classList.remove('hidden');
    var m = item, ep = m.type === 'episode', v = version(), plays = /^(movie|episode)$/.test(m.type);
    el.classList.toggle('season', m.type === 'season');
    if (m.type === 'season') return drawSeason(m);
    var scores = (m.rating ? '<span class="plex-score">' + esc(T('Critics {x}', { x: Math.round(m.rating * 10) + '%' })) + '</span>' : '') + (m.audienceRating ? '<span class="plex-score">' + esc(T('Audience {x}', { x: Math.round(m.audienceRating * 10) + '%' })) + '</span>' : '');
    var people = ((m.Director || []).slice(0, 1).map(function (d) { return T('Directed by {x}', { x: d.tag }); }).concat((m.Genre || []).slice(0, 3).map(function (g) { return g.tag; }))).join('  ·  ');
    btns = buttons();
    var kicker = ep ? m.grandparentTitle : m.type === 'season' ? m.parentTitle : (m.librarySectionTitle || K.name);
    $('plexPageBody').innerHTML =
      '<div class="plex-page-scroll" id="' + K.id + 'PageScroll"><div class="plex-page-top"><div class="media-kicker" id="' + K.id + 'PageKicker">' + esc(kicker) + '</div>' +
      '<div class="media-title" id="' + K.id + 'PageName">' + esc(m.title) + '</div><div class="media-facts">' + esc(facts(m)) + '</div>' +
      '<div class="plex-badges">' + (Plex.edition(m) ? '<span class="plex-badge plex-edition">' + esc(Plex.edition(m)) + '</span>' : '') + (plays ? badges(v).map(function (b) { return '<span class="plex-badge">' + esc(b) + '</span>'; }).join('') : '') + scores + '</div>' +
      '<div class="media-summary plex-summary">' + esc(Plex.spoiler(m) ? '' : m.summary || '') + '</div><div class="plex-people">' + esc(people) + '</div></div>' +
      '<div class="plex-btns" id="' + K.id + 'PageBtns">' + ActBtns.html(btns, btnAt, true) + '</div>' +
      '<div class="plex-page-track">' + (plays ? track() : '') + '</div>' + (ep ? '<div class="plex-sibs" id="' + K.id + 'PageSibs">' + sibsHtml() + '</div>' : '') +
      '<div class="plex-page-rows" id="' + K.id + 'PageRows"></div>' + crumb(m) + '</div>';
    pageArt.show(m.server, m.art || m.grandparentArt || m.parentArt || m.thumb);
    logo(m);
  }
  /* Where you are, above an episode's or a season's page: the show, the season, the episode (Plex's trail). */
  function crumb(m) {
    if (m.type !== 'episode' && m.type !== 'season') return '';
    var bits = m.type === 'episode' ? [m.grandparentTitle, m.parentIndex != null ? T('Season {n}', { n: m.parentIndex }) : m.parentTitle, m.index != null ? T('Episode {n}', { n: m.index }) : '']
      : [m.parentTitle, m.title];
    bits = bits.filter(Boolean).map(function (b) { return esc(RAW(b)); });
    if (bits.length < 2) return '';
    bits[bits.length - 1] = '<b>' + bits[bits.length - 1] + '</b>';
    return '<div class="plex-crumb">' + bits.join('<span class="plex-crumb-sep">›</span>') + '</div>';
  }
  /* ---------- A season's page ---------- */
  /* As in Plex: the season's poster, its facts and buttons on the left, its episodes in a list on the right with a
     line of each one's summary.  The focused episode opens up in place (its whole summary, sound and picture), OK
     plays it from where you stopped, Hold OK has its options (Episode details for its own page), ◀ the buttons. */
  var sea = null, SEA_ROW = 176, SEA_OPEN = 236;
  function loadSeason(m) {
    sea = { m: m, eps: null, at: 0 }; zone = 'eps';
    Plex.call(m.server, '/library/metadata/' + m.ratingKey + '/children').then(function (j) {
      if (item !== m || !sea || sea.m !== m) return;
      var eps = (mc(j).Metadata || []).filter(function (e) { return e.type === 'episode' || e.index != null; });
      eps.forEach(function (e) { e.server = m.server; });
      var at = -1;
      eps.forEach(function (e, i) { if (at < 0 && e.viewOffset > 60000) at = i; });
      if (at < 0) eps.forEach(function (e, i) { if (at < 0 && !(e.viewCount > 0)) at = i; });
      sea.eps = eps; sea.at = Math.max(0, at); sea.next = at;
      if (!eps.length) zone = 'btns';
      drawSeason(m); seasonPaint();
    }, function (e) { U.toast(e.message, 6000); });
  }
  function drawSeason(m) {
    btns = buttons();
    var eps = sea && sea.m === m ? sea.eps : null, seen = eps ? eps.filter(function (e) { return e.viewCount > 0; }).length : m.viewedLeafCount || 0, n = eps ? eps.length : m.leafCount || 0;
    var f2 = [m.year, n ? count(n, T('1 episode'), '{n} episodes') : ''].filter(Boolean).join('  ·  ');
    $('plexPageBody').innerHTML = crumb(m) +
      '<div class="sea-side"><div class="sea-poster"><img class="sea-poster-img" alt=""></div><div class="sea-name">' + esc(RAW(m.title)) + '</div>' +
      '<div class="media-facts">' + esc(f2) + '</div>' + (n ? '<div class="media-facts">' + esc(T('{x} of {y} watched', { x: seen, y: n })) + '</div>' : '') +
      '<div class="plex-btns sea-btns" id="' + K.id + 'PageBtns">' + ActBtns.html(btns, btnAt, zone === 'btns') + '</div></div>' +
      '<div class="sea-list"><div class="sea-track" id="' + K.id + 'SeaTrack">' + (eps ? eps.map(seaRow).join('') : '<div class="sea-wait">' + esc(T('Loading episodes…')) + '</div>') + '</div></div>';
    pageArt.show(m.server, m.art || m.parentArt || m.grandparentArt || m.thumb);
    var pim = document.querySelector('#' + K.id + 'Page .sea-poster-img');
    if (pim && (m.thumb || m.parentThumb)) K.view.picture(m.server, m.thumb || m.parentThumb, 300, 450).then(function (u) { if (u && item === m) { pim.onload = function () { pim.classList.add('on'); }; pim.src = u; } });
    if (eps) seasonPics();
  }
  // One episode's row: its picture, number and name, length and when it aired, how far you are, a line of summary.
  function seaRow(e, i) {
    var w = e.viewCount > 0 && !e.viewOffset, prog = e.viewOffset && e.duration ? Math.min(100, Math.round(100 * e.viewOffset / e.duration)) : 0, hide = Plex.spoiler && Plex.spoiler(e);
    var aired = e.originallyAvailableAt ? T('Aired {x}', { x: airDate(e.originallyAvailableAt) }) : '';
    var left = prog ? T('{n} min left', { n: Math.max(1, Math.round((e.duration - e.viewOffset) / 60000)) }) : w ? T('Watched') : '';
    var med = (e.Media || [])[0] || {}, tech = [med.videoResolution ? (/^\d+$/.test(med.videoResolution) ? med.videoResolution + 'p' : String(med.videoResolution).toUpperCase()) : '', med.audioChannels ? (med.audioChannels > 2 ? (med.audioChannels - 1) + '.1' : T('Stereo')) : '', med.audioCodec ? String(med.audioCodec).toUpperCase() : ''].filter(Boolean).join('  ·  ');
    return '<div class="sea-ep" data-i="' + i + '"><div class="sea-th"><img class="sea-img" alt="">' + (w ? '<span class="media-mark done">✓</span>' : '') + (prog ? '<div class="media-progress"><i style="width:' + prog + '%"></i></div>' : '') + '</div>' +
      '<div class="sea-tx"><div class="sea-tt">' + esc((e.index != null ? e.index + '.  ' : '') + RAW(e.title || '')) + (i === (sea && sea.next) ? '<span class="sea-next">' + esc(T('Up next')) + '</span>' : '') + '</div>' +
      '<div class="sea-mt">' + esc([mins(e.duration) ? T('{n} min', { n: mins(e.duration) }) : '', aired, left].filter(Boolean).join('  ·  ')) + '</div>' +
      '<div class="sea-ds">' + esc(hide ? '' : RAW(e.summary || '')) + '</div>' + (tech ? '<div class="sea-tech">' + esc(tech) + '</div>' : '') + '</div></div>';
  }
  // "Mar 16, 2022" in the TV's language (Plex sends 2022-03-16).
  function airDate(d) {
    var p = String(d).split('-'), t = new Date(+p[0], (+p[1] || 1) - 1, +p[2] || 1);
    try { return t.toLocaleDateString(typeof I18n !== 'undefined' && I18n.locale ? I18n.locale() : undefined, { year: 'numeric', month: 'short', day: 'numeric' }); } catch (x) { return String(d); }
  }
  // Pictures for the episodes near the focus (a long season isn't asked for all at once).
  function seasonPics() {
    var tr = document.getElementById(K.id + 'SeaTrack'); if (!tr || !sea || !sea.eps) return;
    for (var i = Math.max(0, sea.at - 3); i < Math.min(sea.eps.length, sea.at + 6); i++) (function (e, row) {
      var img = row && row.querySelector('.sea-img'); if (!img || img.getAttribute('data-asked')) return;
      img.setAttribute('data-asked', '1');
      var p = (Plex.epPic && Plex.epPic(e)) || e.thumb || e.art; if (!p) return;
      K.view.picture(e.server, p, 384, 216).then(function (u) { if (u) { img.onload = function () { img.classList.add('on'); }; img.src = u; } });
    })(sea.eps[i], tr.children[i]);
  }
  // The focus: the episode open (the rest closed), the list moved so it stays in view; the buttons' ring.
  function seasonPaint() {
    var tr = document.getElementById(K.id + 'SeaTrack'), b = $('plexPageBtns');
    if (b) [].forEach.call(b.children, function (x, i) { x.classList.toggle('sel', zone === 'btns' && i === btnAt); });
    if (!tr || !sea || !sea.eps) return seaHints();
    [].forEach.call(tr.children, function (r, i) { r.classList.toggle('open', i === sea.at); r.classList.toggle('sel', zone === 'eps' && i === sea.at); });
    var top = Math.max(0, Math.min(sea.at - 1, sea.eps.length - 4)) * SEA_ROW;
    tr.style.transform = 'translateY(' + (-top) + 'px)';
    seasonPics(); seaHints();
  }
  function seaHints() {
    var e = sea && sea.eps && sea.eps[sea.at];
    UI.hints(zone === 'eps' && e ? [['', e.viewOffset > 60000 ? T('OK  play from {x}', { x: clock(e.viewOffset) }) : T('OK  play'), 'ok'], ['', T('Hold OK  episode options'), 'hold'], ['', T('◀  season buttons')], ['yellow', T('Watched')], ['', T('Back  {x}', { x: RAW(item.parentTitle || '') }), 'back']]
      : [['', T('OK  choose'), 'ok'], ['', T('◀ ▶  buttons')], sea && sea.eps && sea.eps.length ? ['', T('▶  episodes')] : null, ['', T('Back  close'), 'back']].filter(Boolean));
  }
  // Keys on a season's page: ▲ ▼ along the episodes, OK plays, Hold OK its options, Yellow its mark; ◀ to the buttons.
  function seasonKeys(a) {
    if (a === 'menu') a = 'red';      // a box remote's Menu ≡ (Fire TV, Shield): the options, as Red on an LG remote
    var eps = sea.eps || [];
    if (a === 'back') { if (hist.length) { sea = null; show(hist.pop()); return true; } sea = null; close(); if (back) back(); return true; }
    if (zone === 'btns') {
      if (a === 'left') { if (btnAt > 0) { btnAt--; seasonPaint(); } else Views.tabBar(function () { UI.setHandler(keys); seasonPaint(); }); return true; }
      if (a === 'right') { if (btnAt < btns.length - 1) btnAt++; else if (eps.length) zone = 'eps'; seasonPaint(); return true; }
      if (a === 'ok') { if (btns[btnAt]) btns[btnAt].act(); return true; }
      if (a === 'red' || a === 'hold') { more(); return true; }
      if (a === 'yellow') { var sb = btns.filter(function (b) { return b.id === 'seen'; })[0]; if (sb) sb.act(); return true; }
      return true;
    }
    var e = eps[sea.at];
    if (a === 'up' && sea.at > 0) { sea.at--; seasonPaint(); return true; }
    if (a === 'down' && sea.at < eps.length - 1) { sea.at++; seasonPaint(); return true; }
    if (a === 'left') { zone = 'btns'; seasonPaint(); return true; }
    if (a === 'ok' && e) { playFrom(item.server, eps, sea.at); return true; }
    if ((a === 'hold' || a === 'red') && e) { K.view.itemOptions(e, { open: openFrom }); return true; }
    if (a === 'yellow' && e) {
      var on = !(e.viewCount > 0 && !e.viewOffset);
      Plex.call(item.server, (on ? '/:/scrobble' : '/:/unscrobble') + '?identifier=com.plexapp.plugins.library&key=' + e.ratingKey).then(function () {
        e.viewCount = on ? 1 : 0; e.viewOffset = 0; U.toast(on ? T('Marked as watched') : T('Marked as not watched'));
        if (item === sea.m) { drawSeason(item); seasonPaint(); }
      }, function (x) { U.toast(x.message, 6000); });
      return true;
    }
    return true;
  }
  // "1 season" or "6 seasons" (English has no plural forms in the dictionaries).
  function count(n, one, many) { return n === 1 ? one : T(many, { n: n }); }
  // A key moved the focus: the ring on the button, or the rows scrolled up into view (no redraw of the page).
  function paint() {
    if (sea && item === sea.m) return seasonPaint();
    var b = $('plexPageBtns'), sc = $('plexPageScroll');
    if (b) [].forEach.call(b.children, function (x, i) { x.classList.toggle('sel', zone === 'btns' && i === btnAt); });
    if (sc) sc.style.transform = 'translateY(' + (zone === 'rows' && shelf ? -(SCROLL_TOP + shelf.scroll()) : 0) + 'px)';
    var pg = $('plexPage'); if (pg) pg.classList.toggle('rows', zone === 'rows');   // the art dims behind the rows, as on Plex
    if (shelf) shelf.paint(zone === 'rows');
    pageHints();
  }
  // The keys at the foot: what OK does where the focus is (an episode plays, a tab opens its season).
  function pageHints() {
    if (!item || (Views.tab !== K.tab)) return;
    var f = zone === 'rows' && shelf ? shelf.focused() : null, it = f && f.item;
    if (it) return UI.hints([['', it.type === 'episode' ? T('OK  play') : it.type === 'tab' ? T('OK  open the season') : T('OK  open'), 'ok'], it.type === 'tab' ? ['', T('◀ ▶  seasons')] : ['', T('◀ ▶  move')],
      it.type === 'episode' ? ['', T('Hold OK  episode options'), 'hold'] : f.row.kind !== 'person' ? ['', T('Hold OK  options'), 'hold'] : null, ['', T('Back  buttons'), 'back']].filter(Boolean));
    UI.hints([['', T('OK  choose'), 'ok'], ['', T('◀ ▶  buttons')], shelf ? ['', T('▼  more below')] : null, item.type === 'episode' && (sibs.prev || sibs.next) ? ['', T('CH+ CH−  episodes')] : null, ['red', T('More')], ['', T('Back  close'), 'back']].filter(Boolean));
  }
  var SCROLL_TOP = 770;
  /* The page's rows, read when it opens.  A movie: Cast and crew, Extras, each collection it's in, More like this.
     An episode: the rest of its season, Cast and crew.  A show: Seasons, Cast and crew, Extras, More like this.  A
     season: its Episodes. */
  function rowsFor(m) {
    var out = [], jobs = [], people = (m.Director || []).map(function (d) { return { tag: d.tag, job: T('Director'), thumb: d.thumb, id: d.id, kind: 'director' }; })
      .concat((m.Role || []).map(function (r) { return { tag: r.tag, role: r.role, thumb: r.thumb, id: r.id, kind: 'actor' }; })).slice(0, 30);
    var related = ((m.Related && m.Related.Hub) || []).filter(function (h) { return (h.Metadata || []).length; });
    var extras = ((m.Extras && m.Extras.Metadata) || []);
    // A show: its seasons as tabs, and the episodes of the one you're up to under them (seasonTabs).
    if (m.type === 'show') jobs.push(seasonTabs(m).then(function (two) { if (two) out.push(two[0], two[1]); }, function () {}));
    if (m.type === 'episode' && m.parentRatingKey) jobs.push(Plex.call(m.server, '/library/metadata/' + m.parentRatingKey + '/children').then(function (j) {
      var kids = mc(j).Metadata || []; if (kids.length > 1) out.push({ order: 0, title: m.parentTitle || T('Season {n}', { n: m.parentIndex }), kind: 'wide', items: kids });
    }, function () {}));
    if (people.length) out.push({ order: 1, title: T('Cast and crew'), kind: 'person', items: people });
    if (extras.length) out.push({ order: 2, title: T('Extras'), kind: 'wide', items: extras });
    /* Its collections' other titles.  A title's Collection entries are tags (their id is the tag's, not the collection's
       ratingKey): the library's titles with that tag, as Plex's own filter says (collection=<id>). */
    (m.Collection || []).slice(0, 3).forEach(function (c, n) {
      if (!c.id || m.librarySectionID == null) return;
      jobs.push(Plex.call(m.server, '/library/sections/' + m.librarySectionID + '/all?' + (c.filter || 'collection=' + c.id)).then(function (j) {
        var kids = (mc(j).Metadata || []).filter(function (x) { return String(x.ratingKey) !== String(m.ratingKey); });
        if (kids.length) out.push({ order: 3 + n / 10, title: T('More in {x}', { x: c.tag }), kind: 'poster', items: kids });
      }, function () {}));
    });
    related.slice(0, 3).forEach(function (h, n) { out.push({ order: 4 + n / 10, title: h.title || T('More like this'), kind: 'poster', items: h.Metadata }); });
    if (!related.length && /^(movie|show)$/.test(m.type)) jobs.push(Plex.call(m.server, '/library/metadata/' + m.ratingKey + '/similar').then(function (j) {
      var kids = mc(j).Metadata || []; if (kids.length) out.push({ order: 4, title: T('More like this'), kind: 'poster', items: kids });
    }, function () {}));
    return Promise.all(jobs).then(function () { out.sort(function (a, b) { return a.order - b.order; }); out.forEach(function (r) { r.items.forEach(function (x) { x.server = x.server || m.server; }); }); return out; });
  }
  /* A show's page, as in Plex's apps: its seasons as tabs right under the buttons, and the episodes of the season
     you're up to (the next episode's, else the first not all watched) under them, starting on that episode.  ◀ ▶ on
     the tabs shows another season's episodes; OK on a tab opens that season's page. */
  function seasonTabs(m) {
    return Plex.call(m.server, '/library/metadata/' + m.ratingKey + '/children').then(function (j) {
      var seasons = (mc(j).Metadata || []).filter(function (x) { return x.type === 'season' || x.leafCount != null; });
      if (!seasons.length) return null;
      var nx = m.OnDeck && m.OnDeck.Metadata && m.OnDeck.Metadata[0], cur = -1;
      seasons.forEach(function (x, i) { if (cur < 0 && nx && String(x.ratingKey) === String(nx.parentRatingKey)) cur = i; });
      if (cur < 0) seasons.forEach(function (x, i) { if (cur < 0 && !(x.leafCount && x.viewedLeafCount >= x.leafCount)) cur = i; });
      cur = Math.max(0, cur);
      return seasonEps(m.server, seasons[cur]).then(function (eps) {
        var tabs = { order: 0, kind: 'tabs', title: '', items: tabItems(seasons, cur), seasons: seasons, cur: cur };
        return [tabs, { order: 0.5, kind: 'wide', title: count(eps.length, T('1 episode'), '{n} episodes'), items: eps, under: true }];
      });
    });
  }
  function tabItems(seasons, cur) { return seasons.map(function (x, i) { return { title: x.title || T('Season {n}', { n: x.index }), type: 'tab', on: i === cur, season: x }; }); }
  function seasonEps(server, season) {
    return Plex.call(server, '/library/metadata/' + season.ratingKey + '/children').then(function (j) { var eps = mc(j).Metadata || []; eps.forEach(function (e) { e.server = server; }); return eps; });
  }
  // The episode a season's row starts on: where you are, else the first not watched.
  function nextIn(eps) {
    var at = -1;
    eps.forEach(function (e, i) { if (at < 0 && e.viewOffset > 60000) at = i; });
    if (at < 0) eps.forEach(function (e, i) { if (at < 0 && !(e.viewCount > 0)) at = i; });
    return Math.max(0, at);
  }
  // ◀ ▶ along the tabs: that season's episodes in the row under them (the tab marked as the one shown).
  var tabAsk = 0;
  function tabMoved() {
    var tr = shelf && shelf.rows[0]; if (!tr || tr.kind !== 'tabs') return;
    var i = shelf.col(0), mine = ++tabAsk, m = item;
    if (i === tr.cur) return;
    tr.cur = i; shelf.setItems(0, tabItems(tr.seasons, i)); shelf.paint(zone === 'rows');
    seasonEps(m.server, tr.seasons[i]).then(function (eps) {
      if (mine !== tabAsk || item !== m || !shelf) return;
      shelf.setItems(1, eps, count(eps.length, T('1 episode'), '{n} episodes'), nextIn(eps)); shelf.paint(zone === 'rows');
    }, function (e) { U.toast(e.message, 6000); });
  }
  /* The title logo (Plex's clearLogo) in place of the name: a movie's or a show's own; an episode's or a season's
     show's in place of the show's name above. */
  function logo(m) {
    var small = m.type === 'episode' || m.type === 'season', t = $(small ? 'plexPageKicker' : 'plexPageName');
    if (t) t.classList.add('unseen');   // the name waits unseen until it's known whether a logo takes its place
    var showName = function () { if (t) t.classList.remove('unseen'); };
    // A movie's or show's own list of pictures has its logo (no wait for the details); an episode's is its show's.
    var own = small ? '' : K.view.logoOf(m);
    (own ? Promise.resolve({ logo: own }) : K.view.details(m)).then(function (d) { return d.logo && item === m ? K.view.file(m.server, d.logo) : ''; }).then(function (u) {
      if (!u || !t || item !== m) return showName();
      var lg = U.el('img', 'media-logo' + (small ? ' small' : '')); lg.alt = small ? m.grandparentTitle || m.parentTitle || '' : m.title || '';
      lg.onload = function () { if (t.parentNode) t.parentNode.replaceChild(lg, t); };
      lg.onerror = showName;
      lg.src = u;
    }, showName);
  }
  // The track under the buttons: what's playing in it (the version, its sound and subtitles).
  function track() {
    var v = version(), a = streamsOf(v, 2).filter(function (s) { return s.selected; })[0] || streamsOf(v, 2)[0], s = streamsOf(v, 3).filter(function (x) { return x.selected; })[0];
    var bits = [(item.Media || []).length > 1 ? T('Version: {x}', { x: describeVersion(v) }) : '', a ? T('Audio: {x}', { x: a.displayTitle || a.language || '' }) : '', T('Subtitles: {x}', { x: s ? s.displayTitle || s.language : T('Off') })];
    return esc(bits.filter(Boolean).join('    '));
  }
  function describeVersion(v) { return [String(v.videoResolution || '').toUpperCase(), (v.videoCodec || '').toUpperCase(), v.Part && v.Part[0] && v.Part[0].size ? (v.Part[0].size / 1073741824).toFixed(1) + ' GB' : ''].filter(Boolean).join(' · '); }
  /* The buttons (actbtns.js draws them): one big Play, then round icon buttons with their names.  A movie or an
     episode: Resume (where, how long is left) or Play, From start, Trailer, Watched, Watchlist (a movie), its Season
     (an episode), Audio, subs, More.  A show or a season: Play or Resume the next episode, Shuffle, Watched,
     Watchlist (a show), More.  id names each for the keys (Yellow: Watched). */
  function buttons() {
    var m = item, out = [], left = function (d, at) { var n = Math.max(1, Math.round((d - at) / 60000)); return T('{n} min left', { n: n }); };
    var wl = /^(movie|show)$/.test(m.type) && m.guid && K.top && K.top.onWatch ? K.top.onWatch(m) : null;
    var watchBtn = wl === null ? null : { id: 'list', icon: wl ? 'check' : 'plus', on: wl, label: T('Watchlist'), act: function () { toWatch(!wl); } };
    if (/^(show|season)$/.test(m.type)) {
      var nx = m.OnDeck && m.OnDeck.Metadata && m.OnDeck.Metadata[0], part = nx && nx.viewOffset > 60000 && nx.duration;
      var se = nx ? 'S' + nx.parentIndex + ' · E' + nx.index : '';
      // A season's page has room for round buttons only (its list takes the right): Play is one of them there.
      if (m.type === 'season') out.push({ id: 'play', icon: 'play', label: nx ? T(part ? 'Resume {x}' : 'Play {x}', { x: 'E' + nx.index }) : T('Play'), act: function () { playNext(m); } });
      else out.push({ id: 'play', main: true, label: nx ? T(part ? 'Resume {x}' : 'Play {x}', { x: se }) : T('Play'), sub: nx ? RAW(nx.title || '') + (part ? '  ·  ' + left(nx.duration, nx.viewOffset) : '') : '',
        bar: part ? Math.round(100 * nx.viewOffset / nx.duration) : 0, act: function () { playNext(m); } });
      var allSeen = m.leafCount && m.viewedLeafCount >= m.leafCount;
      out.push({ id: 'shuffle', icon: 'shuffle', label: T('Shuffle'), act: function () { shuffleOf(m); } });
      out.push({ id: 'seen', icon: 'check', on: !!allSeen, label: T('Watched'), act: function () { mark(!allSeen); } });
      if (watchBtn) out.push(watchBtn);
      out.push({ id: 'more', icon: 'more', label: T('More'), act: more });
      return out;
    }
    var resume = m.viewOffset > 60000, part0 = version().Part && version().Part[0];
    var rest = resume && m.duration ? ActBtns.length(Math.max(1, Math.round((m.duration - m.viewOffset) / 60000))) : {};
    if (resume) out.push({ id: 'play', main: true, label: T('Resume'), sub: T('From {x}', { x: clock(m.viewOffset) }) + (rest.sub ? '  ·  ' + T('{x} left', { x: rest.sub }) : ''), small: rest.small,
      bar: m.duration ? Math.round(100 * m.viewOffset / m.duration) : 0, act: function () { play(m.viewOffset); } });
    else { var len = ActBtns.length(mins(m.duration)); out.push({ id: 'play', main: true, label: T('Play'), sub: len.sub || '', small: len.small, act: function () { play(0); } }); }
    if (resume) out.push({ id: 'start', icon: 'restart', label: T('From start'), act: function () { play(0); } });
    var trailer = ((m.Extras && m.Extras.Metadata) || []).filter(function (x) { return x.subtype === 'trailer' || x.extraType === 1; })[0];
    if (trailer) out.push({ id: 'trailer', icon: 'trailer', label: T('Trailer'), act: function () { trailer.server = m.server; playOther(trailer); } });
    else if (m._yt) out.push({ id: 'trailer', icon: 'trailer', label: T('Trailer'), act: function () { ytTrailer(m._yt); } });
    var watched = m.viewCount > 0 && !m.viewOffset;
    out.push({ id: 'seen', icon: 'check', on: watched, label: T('Watched'), act: function () { mark(!watched); } });
    if (watchBtn) out.push(watchBtn);
    if (m.type === 'episode' && m.parentRatingKey) out.push({ id: 'season', icon: 'list', label: m.parentIndex != null ? T('Season {n}', { n: m.parentIndex }) : T('Season'), act: function () { openFrom({ ratingKey: m.parentRatingKey, type: 'season', title: m.parentTitle, server: m.server }); } });
    if (part0 && (part0.Stream || []).some(function (x) { return x.streamType === 2 || x.streamType === 3; })) out.push({ id: 'tracks', icon: 'subs', label: T('Audio, subs'), act: function () { tracks(part0); } });
    out.push({ id: 'more', icon: 'more', label: T('More'), act: more });
    return out;
  }
  // On or off the Watchlist (Plex's, the same in every Plex app), from its button.
  function toWatch(on) {
    var m = item;
    Plex.watch(m.guid, on).then(function () { K.top.changedWatch(); U.toast(on ? T('Added to your Watchlist') : T('Removed from your Watchlist')); redrawButtons(); }, function (e) { U.toast(e.message, 6000); });
  }
  /* Audio and subtitles side by side (UI.columns): the title's sound tracks, Off and its subtitles, and Plex's
     subtitle search at the end.  A pick is kept by Plex for this title, as pickStream does. */
  function tracks(part, after, title) {
    var m = title || item, all = part.Stream || [];
    var row = function (type, s) { return { label: RAW(s.displayTitle || s.extendedDisplayTitle || s.language || '?'), sub: RAW(s.title || ''), current: !!s.selected, action: function () { setStream(m, part, type, s.id, after); } }; };
    var aud = all.filter(function (s) { return s.streamType === 2; }).map(function (s) { return row(2, s); });
    var subs = all.filter(function (s) { return s.streamType === 3; });
    var sr = [{ label: T('Off'), current: !subs.some(function (s) { return s.selected; }), action: function () { setStream(m, part, 3, 0, after); } }].concat(subs.map(function (s) { return row(3, s); }));
    sr.push({ label: T('Search for subtitles'), action: function () { searchSubs(m, part, after, function () { tracks(part, after, title); }); } });
    UI.columns(RAW(m.title), [{ title: T('Audio'), rows: aud }, { title: T('Subtitles'), rows: sr }], function () { UI.setHandler(keys); });
  }
  // One track picked: Plex keeps it for the title; the line under the buttons says so.
  function setStream(m, part, type, id, after) {
    var q = type === 2 ? 'audioStreamID=' + id : 'subtitleStreamID=' + id;
    Plex.call(m.server, '/library/parts/' + part.id + '?allParts=1&' + q, 'put').then(function () {
      (part.Stream || []).forEach(function (s) { if (s.streamType === type) s.selected = s.id === id; });
      if (after) after(id); else { var t = document.querySelector('#' + K.id + 'Page .plex-page-track'); if (t) t.innerHTML = track(); }
    }, function (e) { U.toast(e.message, 6000); });
  }
  // A show's or a season's next episode: the one you're in, else the first not watched, else the first.
  function playNext(m) {
    Plex.call(m.server, '/library/metadata/' + m.ratingKey + '/allLeaves').then(function (j) {
      var eps = mc(j).Metadata || [], nx = eps.filter(function (e) { return e.viewOffset; })[0] || eps.filter(function (e) { return !e.viewCount; })[0] || eps[0];
      if (!nx) return U.toast(T('Nothing to play yet'), 5000);
      playKey(m.server, String(nx.ratingKey), false).catch(function (e) { U.toast(e.message, 6000); });
    }, function (e) { U.toast(e.message, 6000); });
  }
  function mark(on) {
    Plex.call(item.server, (on ? '/:/scrobble' : '/:/unscrobble') + '?identifier=com.plexapp.plugins.library&key=' + item.ratingKey).then(function () {
      if (on) { item.viewCount = (item.viewCount || 0) + 1; item.viewOffset = 0; item.viewedLeafCount = item.leafCount; } else { item.viewCount = 0; item.viewedLeafCount = 0; }
      U.toast(on ? T('Marked as watched') : T('Marked as not watched')); redrawButtons();
      if (sea && item === sea.m) loadSeason(item);   // a season's list shows its ticks again
    }, function (e) { U.toast(e.message, 6000); });
  }
  /* No trailer from the server (Jellyfin's usual case, and Plex titles without extras): the YouTube one, as My media
     finds it (youtube() below), added as a Trailer button once it's known. */
  function ytButton(m) {
    if (!/^(movie|show)$/.test(m.type) || ((m.Extras && m.Extras.Metadata) || []).some(function (x) { return x.subtype === 'trailer' || x.extraType === 1; })) return;
    youtube(m).then(function (y) { if (y && item === m) { m._yt = y; redrawButtons(); } });
  }
  // A YouTube trailer over the page (My media's player); Back returns to the page, or runs after (from the phone).
  function ytTrailer(id, after) {
    if (typeof MediaMoviePage === 'undefined' || !MediaMoviePage.watchTrailer) return;
    stopTheme(); stopTrailer();
    MediaMoviePage.watchTrailer(id, after || function () { if (item) { UI.setHandler(keys); paint(); } });
  }
  // The buttons again (their words changed), the rest of the page as it is.
  function redrawButtons() {
    btns = buttons(); var b = $('plexPageBtns'); if (!b) return;
    btnAt = Math.min(btnAt, btns.length - 1);
    b.innerHTML = ActBtns.html(btns, btnAt, zone === 'btns');
  }
  // More: the rarer things (the version, Continue watching, the show, the episode before and after).
  function more() {
    var m = item, v = version(), rows = [];
    if ((m.Media || []).length > 1) rows.push({ label: T('Version'), sub: RAW(describeVersion(v)), action: function () {
      UI.menu(T('Version'), m.Media.map(function (x, i) { return { label: RAW(describeVersion(x)), sub: RAW(badges(x).join('  ·  ')), action: function () { versionOf[m.ratingKey] = i; draw(); } }; }));
    } });
    if (m.viewOffset) rows.push({ label: T('Remove from Continue watching'), action: function () {
      Plex.call(m.server, '/actions/removeFromContinueWatching?ratingKey=' + m.ratingKey, 'put').then(function () { m.viewOffset = 0; U.toast(T('Removed from Continue watching')); redrawButtons(); }, function (e) { U.toast(e.message, 6000); });
    } });
    if (m.type === 'episode' && sibs.prev) rows.push({ label: T('Previous episode'), sub: 'E' + sibs.prev.index + '  ·  ' + RAW(sibs.prev.title || ''), action: function () { stepEpisode(-1); } });
    if (m.type === 'episode' && sibs.next) rows.push({ label: T('Next episode'), sub: 'E' + sibs.next.index + '  ·  ' + RAW(sibs.next.title || ''), action: function () { stepEpisode(1); } });
    if (m.type === 'episode' && m.grandparentRatingKey) rows.push({ label: T('Go to show'), action: function () { openFrom({ ratingKey: m.grandparentRatingKey, type: 'show', title: m.grandparentTitle, server: m.server }); } });
    if (m.type === 'season' && m.parentRatingKey) rows.push({ label: T('Go to show'), action: function () { openFrom({ ratingKey: m.parentRatingKey, type: 'show', title: m.parentTitle, server: m.server }); } });
    if (!rows.length) rows.push({ label: T('Mark watched'), action: function () { mark(true); } });
    UI.menu(RAW(m.title), rows);
  }
  /* An episode's page: the episodes before and after it in its season (sibs), for the chips under the buttons, More
     and CH+ CH−.  stepEpisode(±1) swaps the page for that episode's (Back still goes where it went before). */
  var sibs = {};
  function siblings(m) {
    sibs = {};
    if (m.type !== 'episode' || !m.parentRatingKey) return;
    Plex.call(m.server, '/library/metadata/' + m.parentRatingKey + '/children').then(function (j) {
      if (item !== m) return;
      var eps = mc(j).Metadata || [], at = -1;
      eps.forEach(function (e, i) { if (String(e.ratingKey) === String(m.ratingKey)) at = i; });
      if (at < 0) return;
      sibs = { prev: eps[at - 1] || null, next: eps[at + 1] || null };
      var el = document.getElementById(K.id + 'PageSibs'); if (el) el.innerHTML = sibsHtml();
    }, function () {});
  }
  function sibsHtml() {
    var chip = function (e, dir) { return e ? '<span class="plex-sib">' + (dir < 0 ? '◀  ' : '') + '<b>E' + esc(e.index) + '</b>  ' + esc(RAW(e.title || '')) + (dir > 0 ? '  ▶' : '') + '</span>' : ''; };
    return sibs.prev || sibs.next ? chip(sibs.prev, -1) + chip(sibs.next, 1) + '<span class="plex-sib-key">' + esc(T('CH+ CH−  episodes')) + '</span>' : '';
  }
  function stepEpisode(d) {
    var e = d < 0 ? sibs.prev : sibs.next; if (!e) return false;
    e.server = item.server; show(e); return true;
  }
  // An audio or subtitle track picked: kept by Plex for this title (and by TiviBro's player while it plays).
  function pickStream(part, type, after, title, up) {
    up = up || (UI.pendingBack ? UI.pendingBack() : null);   // from the player's Options: Back goes back there
    var m = title || item, list = (part.Stream || []).filter(function (s) { return s.streamType === type; });
    var rows = (type === 3 ? [{ label: T('Off'), current: !list.some(function (s) { return s.selected; }), action: function () { choose(0); } }] : []).concat(list.map(function (s) { return { label: RAW(s.displayTitle || s.extendedDisplayTitle || s.language || '?'), sub: RAW(s.title || ''), current: !!s.selected, action: function () { choose(s.id); } }; }));
    // Subtitles: Plex's own search (OpenSubtitles and the others the server has), as Plex's apps have it.
    if (type === 3) rows.push({ label: T('Search for subtitles'), sub: T('Plex looks them up online for this title'), action: function () { searchSubs(m, part, after, function () { pickStream(part, type, after, title, up); }); } });
    function choose(id) {
      var q = type === 2 ? 'audioStreamID=' + id : 'subtitleStreamID=' + id;
      Plex.call(m.server, '/library/parts/' + part.id + '?allParts=1&' + q, 'put').then(function () { list.forEach(function (s) { s.selected = s.id === id; }); if (after) after(id); else { var t = document.querySelector('#plexPage .plex-page-track'); if (t) t.innerHTML = track(); } }, function (e) { U.toast(e.message, 6000); });
    }
    UI.menu(type === 2 ? T('Audio') : T('Subtitles'), rows, up);
  }
  /* Subtitle search through the server: a language (the TV's first, then English and the others TiviBro speaks),
     what Plex found for it, and the one picked is fetched by the server, turned on and (while watching) the title
     starts again from where it was with it.  back(): the Subtitles list again. */
  function searchSubs(m, part, after, back) {
    var mine = (typeof I18n !== 'undefined' && I18n.lang ? I18n.lang() : 'en').split('-')[0], seen = {}, langs = [];
    var all = typeof I18n !== 'undefined' && I18n.langs ? I18n.langs() : [{ code: 'en', name: 'English' }];
    [mine, 'en'].concat(all.map(function (l) { return l.code.split('-')[0]; })).forEach(function (c) {
      if (seen[c]) return; seen[c] = 1;
      var l = all.filter(function (x) { return x.code.split('-')[0] === c; })[0];
      langs.push({ code: c, name: l ? l.name : c });
    });
    function pickLang() { UI.menu(T('Search for subtitles'), langs.map(function (l) { return { label: RAW(l.name), action: function () { look(l); } }; }), back); }
    function look(l) {
      U.toast(T('Looking for subtitles…'), 4000);
      Plex.call(m.server, '/library/metadata/' + m.ratingKey + '/subtitles?language=' + l.code + '&hearingImpaired=0&forced=0').then(function (j) {
        var found = (mc(j).Stream || []).slice(0, 40);
        if (!found.length) { U.toast(T('Plex found no subtitles in {x}', { x: RAW(l.name) }), 6000); return pickLang(); }
        UI.menu(T('Subtitles in {x}', { x: RAW(l.name) }), found.map(function (x) {
          var bits = [x.providerTitle, x.score ? T('match {x}%', { x: Math.round(+x.score) }) : '', x.perfectMatch ? T('made for this file') : '', x.hearingImpaired ? 'SDH' : ''].filter(Boolean).join('  ·  ');
          return { label: RAW(x.title || x.displayTitle || l.name), sub: RAW(bits), action: function () { fetchSub(x, l); } };
        }), pickLang);
      }, function (e) { U.toast(e.message, 6000); });
    }
    // The server fetches it; it shows up among the title's subtitles a moment later, and is turned on.
    function fetchSub(x, l) {
      var had = {}; (part.Stream || []).forEach(function (s) { had[s.id] = 1; });
      var q = '?key=' + encodeURIComponent(x.key || '') + '&codec=' + encodeURIComponent(x.codec || 'srt') + '&language=' + encodeURIComponent(x.languageCode || l.code) +
        '&hearingImpaired=' + (x.hearingImpaired ? 1 : 0) + '&forced=' + (x.forced ? 1 : 0) + '&providerTitle=' + encodeURIComponent(x.providerTitle || '');
      U.toast(T('Getting the subtitles…'), 4000);
      Plex.call(m.server, '/library/metadata/' + m.ratingKey + '/subtitles' + q, 'put').then(function () {
        var tries = 0;
        (function wait() {
          Plex.call(m.server, '/library/metadata/' + m.ratingKey).then(function (j) {
            var md = (mc(j).Metadata || [])[0] || {}, p2 = ((md.Media || [])[0] || {}).Part || [], fresh = null;
            p2.forEach(function (pp) { if (pp.id === part.id) { (pp.Stream || []).forEach(function (s) { if (s.streamType === 3 && !had[s.id]) fresh = fresh || s; }); if (fresh) part.Stream = pp.Stream; } });
            if (!fresh) { if (++tries < 10) return setTimeout(wait, 2000); return U.toast(T('Plex is still getting the subtitles.  Try Subtitles again in a moment.'), 7000); }
            Plex.call(m.server, '/library/parts/' + part.id + '?allParts=1&subtitleStreamID=' + fresh.id, 'put').then(function () {
              part.Stream.forEach(function (s) { if (s.streamType === 3) s.selected = s.id === fresh.id; });
              U.toast(T('Subtitles on'), 3000);
              if (after) after(fresh.id); else { var t = document.querySelector('#plexPage .plex-page-track'); if (t) t.innerHTML = track(); }
            }, function (e) { U.toast(e.message, 6000); });
          }, function () { if (++tries < 10) setTimeout(wait, 2000); });
        })();
      }, function (e) { U.toast(e.message, 6000); });
    }
    pickLang();
  }

  /* Keys: ◀ ▶ along the buttons (◀ from the first opens the side menu), ▼ into the rows (the page scrolls up), OK plays
     or opens, Back goes to the page before (a title opened from a row) or out to the Plex tab.  Hold OK or Red: More.  Yellow: watched or not. */
  function keys(a) {
    if (a === 'menu') a = 'red';      // a box remote's Menu ≡ (Fire TV, Shield): the options, as Red on an LG remote
    if (full) return fullKeys(a);
    if (sea && item === sea.m) return seasonKeys(a);
    if (a === 'up' && zone === 'btns' && trailerVid && trailerVid.classList.contains('on')) { watchFull(true); return true; }
    if (a === 'back') {
      if (zone === 'rows') { zone = 'btns'; paint(); return true; }
      if (hist.length) { show(hist.pop()); return true; }
      close(); if (back) back(); return true;
    }
    if (zone === 'rows' && shelf) {
      if (a === 'up' && shelf.row === 0) { zone = 'btns'; paint(); return true; }
      var f = shelf.focused();
      if (a === 'ok' && f && f.item && f.item.type === 'tab') { openFrom(f.item.season); return true; }
      if (a === 'ok') { if (f && f.item) pick(f.row, f.item); return true; }
      if ((a === 'hold' || a === 'red') && f && f.item && f.item.type === 'tab') { f.item.season.server = item.server; K.view.itemOptions(f.item.season, { open: openFrom }); return true; }
      // Hold OK or Red on a title in a row: its options (play, watched, Watchlist...), as on the Plex tab.
      if ((a === 'hold' || a === 'red') && f && f.item && f.row.kind !== 'person' && /^(movie|episode|show|season)$/.test(f.item.type)) { f.item.server = f.item.server || item.server; K.view.itemOptions(f.item, { open: openFrom }); return true; }
      if (shelf.move(a)) { paint(); if ((a === 'left' || a === 'right') && shelf.rows[shelf.row].kind === 'tabs') tabMoved(); return true; }
      return true;
    }
    // ◀ past the first button: the side menu, as everywhere else (it was only reached from the Plex tab before).
    if (a === 'left') { if (btnAt > 0) { btnAt--; paint(); } else Views.tabBar(function () { UI.setHandler(keys); paint(); }); return true; }
    if (a === 'right') { if (btnAt < btns.length - 1) { btnAt++; paint(); } return true; }
    if (a === 'down') { if (shelf) { zone = 'rows'; paint(); } return true; }
    if (a === 'ok') { if (btns[btnAt]) btns[btnAt].act(); return true; }
    if (a === 'red' || a === 'hold') { more(); return true; }
    // An episode's page: CH+ the next episode, CH− the one before (the chips under the buttons say which).
    if ((a === 'chup' || a === 'chdown') && item && item.type === 'episode') { stepEpisode(a === 'chup' ? 1 : -1); return true; }
    if (a === 'yellow') { var sb = btns.filter(function (b) { return b.id === 'seen'; })[0]; if (sb) sb.act(); return true; }
    return true;
  }
  // OK on a row's tile: a person's titles, an extra or an episode plays, anything else opens its own page.
  function pick(row, x) {
    if (row.kind === 'person') { hide(); K.view.openPerson(item, x); return; }
    if (x.type === 'clip' || x.subtype) { x.server = item.server; playOther(x); return; }
    if (x.type === 'collection' || x.type === 'playlist') { hide(); x.page = true; K.view.openShow(x); return; }
    // An episode plays (from where you stopped), as in Plex's apps; its own page is under Hold OK > Episode details.
    if (x.type === 'episode') { playKey(x.server || item.server, String(x.ratingKey), false).catch(function (e) { U.toast(e.message, 6000); }); return; }
    openFrom(x);
  }
  function close() { hide(); btnAt = 0; zone = 'btns'; }
  // Out of sight while a person's titles or a collection show over the Plex tab; reshow() brings it back as it was.
  function hide() { stopTheme(); stopTrailer(); var el = $('plexPage'); if (el) el.classList.add('hidden'); }
  function reshow() {
    var el = $('plexPage'); if (!el || !item) return false;
    el.classList.remove('hidden'); fresh(); paint(); UI.setHandler(keys); theme(item); backTrailer(item); return true;
  }
  /* Back on the page after watching: its buttons (Resume from where you stopped, Mark watched) and its facts (Ends at)
     from the title as it now is (kept, in report). */
  function fresh() {
    if (!item) return;
    redrawButtons();
    var f = document.querySelector('#' + K.id + 'Page .media-facts'); if (f) f.textContent = facts(item);
  }
  /* "Ends 4:18pm" moves on with the clock while the page stays open: it said a time already past after a while on
     the page (an onn box, a paused episode left on its page). */
  setInterval(function () {
    var el = $(K.id + 'Page'); if (!item || !el || el.classList.contains('hidden')) return;
    var f = el.querySelector('.media-facts'); if (f) f.textContent = facts(item);
  }, 30000);

  /* ---------- Theme music (Settings > Plex > Theme music) ---------- */
  /* A show's theme, quietly, on its page and on its seasons' and episodes' pages: going from one to another keeps it
     playing.  Stopped when the page goes, when something plays, and on a movie's page (movies have none). */
  var themeAudio = null, themeSrc = '';
  function theme(m) {
    var p = m.type === 'show' ? m.theme : m.type === 'season' ? m.parentTheme : m.type === 'episode' ? m.grandparentTheme : '';
    if (!p || !Plex.prefs().theme || (Views.vod && Views.mode === 'vod')) return stopTheme();
    Plex.door(m.server).then(function (key) {
      var src = 'http://127.0.0.1:' + Net.port + K.door + key + p;
      if (item !== m || (themeAudio && themeSrc === src)) return;
      stopTheme();
      themeAudio = new Audio(src); themeAudio.volume = 0.35; themeSrc = src;
      var r = themeAudio.play(); if (r && r.catch) r.catch(function () {});
    }, function () {});
  }
  var trailerVid = null, trailerWait = 0, trailerLast = '';   // trailerLast: the last one started (for tests)
  /* ---------- The trailer behind a movie's page (Settings > Plex > Trailer on a movie's page) ---------- */
  /* As PlxNative does: after a moment on a movie's page, its trailer (from the server's extras, a file the TV plays as
     it is) fades in where the backdrop is, without sound or with it (then the theme stops), and fades out at its end.
     Not on a TV short of memory, nor while anything else plays.  Gone when the page goes or anything starts. */
  function backTrailer(m) {
    stopTrailer();
    var how = Plex.prefs().pageTrailer;
    if (how !== 'quiet' && how !== 'sound') return;
    if (m.type !== 'movie' || Views.mode === 'vod' || Views.playing || (typeof Player !== 'undefined' && Player.memSafe)) return;
    // The trailer the movie names as its main extra (Plex's primaryExtraKey), else its first trailer.
    var trailers = ((m.Extras && m.Extras.Metadata) || []).filter(function (x) { return x.subtype === 'trailer' || x.extraType === 1; });
    var main = /\/([0-9]+)$/.exec(m.primaryExtraKey || ''), t = (main && trailers.filter(function (x) { return String(x.ratingKey) === main[1]; })[0]) || trailers[0] || (main && { ratingKey: main[1] });
    if (!t) return;
    trailerWait = setTimeout(function () {
      Promise.all([Plex.call(m.server, '/library/metadata/' + t.ratingKey), Plex.door(m.server)]).then(function (r) {
        var x = (mc(r[0]).Metadata || [])[0] || {}, v = (x.Media || [])[0] || {}, part = v.Part && v.Part[0], el = $('plexPage');
        if (item !== m || !part || !direct(v) || !el || el.classList.contains('hidden') || Views.mode === 'vod') return;
        var vid = document.createElement('video');
        vid.className = 'plex-trailer'; vid.muted = how !== 'sound'; vid.volume = 0.6; vid.setAttribute('playsinline', '');
        // Plex's own trailers come at 750 kbps unless asked: 5000 is the best they have (8000 falls back to the smallest).
        vid.src = 'http://127.0.0.1:' + Net.port + K.door + r[1] + String(part.key).replace(/([?&]bitrate=)\d+/, '$15000');
        vid.addEventListener('loadedmetadata', function () { fit(vid, false); });
        vid.addEventListener('playing', function () { fit(vid, full); vid.classList.add('on'); hint(true); if (how === 'sound') stopTheme(); });
        vid.addEventListener('timeupdate', function () { if (full) bar(false); });
        vid.addEventListener('ended', function () { stopTrailer(true); });
        vid.addEventListener('error', function () { stopTrailer(); });
        el.insertBefore(vid, el.querySelector('.plex-shade'));
        trailerVid = vid; trailerLast = vid.src;
        var p = vid.play(); if (p && p.catch) p.catch(function () { stopTrailer(); });
      }, function () {});
    }, 2000);
  }
  // The trailer gone (faded out first when it reached its end), its file let go.
  function stopTrailer(fade) {
    clearTimeout(trailerWait); trailerWait = 0;
    var v = trailerVid; trailerVid = null;
    if (full) watchFull(false);
    hint(false);
    if (!v) return;
    var drop = function () { try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} if (v.parentNode) v.parentNode.removeChild(v); };
    v.classList.remove('on');
    if (fade) setTimeout(drop, 900); else drop();
  }
  /* Watching it full screen (▲ on the page's buttons while it plays, as PlxNative does): the page fades away, the
     trailer fills the screen with sound, and a small bar shows "Trailer", the title and where it is.  OK pauses and
     plays, ◀ ▶ go back and forward 10 seconds, Back or ▼ return to the page (as it was, sound as the setting says). */
  var full = false, barTimer = 0;
  function watchFull(on) {
    var el = $('plexPage'), v = trailerVid; if (!el) return;
    full = !!(on && v);
    el.classList.toggle('trailer-full', full);
    if (v) fit(v, full);
    if (v) { v.muted = full ? false : Plex.prefs().pageTrailer !== 'sound'; if (full) stopTheme(); }
    if (full) bar(true); else { var b = $('plexTrailerBar'); if (b) b.classList.remove('show'); }
    if (!full) paint();
  }
  function fullKeys(a) {
    var v = trailerVid;
    if (!v || a === 'back' || a === 'down') { watchFull(false); return true; }
    if (a === 'ok' || a === 'play' || a === 'pause' || a === 'playpause') { if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause(); }
    else if (a === 'left' || a === 'rew') v.currentTime = Math.max(0, v.currentTime - 10);
    else if (a === 'right' || a === 'ff') v.currentTime = Math.min((v.duration || 0) - 0.5, v.currentTime + 10);
    bar(true); return true;
  }
  /* The trailer's size by hand (the TV's player ignores object-fit): behind the page it covers the whole screen
     (cut at the sides or the top and bottom), full screen it fits whole (bars where the shapes differ). */
  function fit(v, whole) {
    var r = v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 16 / 9, W = 1920, H = 1080;
    var wide = r > W / H, w = (wide === !whole) ? Math.round(H * r) : W, h = (wide === !whole) ? H : Math.round(W / r);
    v.style.width = w + 'px'; v.style.height = h + 'px'; v.style.left = Math.round((W - w) / 2) + 'px'; v.style.top = Math.round((H - h) / 2) + 'px';
  }
  // The full-screen trailer's bar, drawn again; [wake] shows it for 4 seconds (any key does).
  function bar(wake) {
    var el = $('plexPage'), v = trailerVid; if (!el || !v) return;
    var b = $('plexTrailerBar');
    if (!b) { b = U.el('div', 'plex-trailer-bar'); b.id = 'plexTrailerBar'; el.appendChild(b); }
    var d = isFinite(v.duration) ? v.duration : 0, t = v.currentTime || 0;
    b.innerHTML = '<div class="media-kicker">' + esc(T('Trailer')) + (v.paused ? '  ·  ' + esc(T('Paused')) : '') + '</div><div class="ptb-title">' + esc(item ? item.title : '') + '</div>' +
      '<div class="ptb-line"><span>' + clock(t * 1000) + '</span><div class="media-progress"><i style="width:' + (d ? Math.min(100, t / d * 100) : 0) + '%"></i></div><span>' + (d ? clock(d * 1000) : '') + '</span></div>';
    if (wake) { b.classList.add('show'); clearTimeout(barTimer); barTimer = setTimeout(function () { if (trailerVid && !trailerVid.paused) b.classList.remove('show'); }, 4000); }
  }
  // "▲ Watch the trailer", in the corner while it plays behind the page.
  function hint(on) {
    var el = $('plexPage'); if (!el) return;
    var h = $('plexTrailerHint');
    if (!h && on) { h = U.el('div', 'plex-trailer-hint', '▲  ' + T('Watch the trailer')); h.id = 'plexTrailerHint'; el.appendChild(h); }
    if (h) h.classList.toggle('show', !!on);
  }
  function stopTheme() {
    if (themeAudio) { try { themeAudio.pause(); themeAudio.removeAttribute('src'); themeAudio.load(); } catch (e) {} }
    themeAudio = null; themeSrc = '';
  }

  /* ---------- Playing ---------- */
  // The TV plays this version's video as it is (sound is TiviBro's converter's job when the TV can't).
  function direct(v) { return DIRECT_VIDEO.test(v.videoCodec || '') && DIRECT_BOX.test(v.container || ''); }
  function newSession() { session = 'tivibro-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); return session; }
  /* The server converts it when the TV can't play its video, when Settings > Plex says always, or when the file is
     bigger than the quality cap (Plex's "play smaller videos at original quality": a file under the cap plays as is). */
  function converts(v) {
    var cap = quality();
    return !Plex.prefs().direct || !direct(v) || needsBoth(v) || !!(cap && v.bitrate && v.bitrate > cap);
  }
  /* Sound the TV can't play goes through TiviBro's own sound converter, which sends the movie on as MPEG-TS: fine
     for H.264 and HEVC, but AV1, VP9 and MPEG-4 video can't go in MPEG-TS, so the picture stayed black with the
     sound playing (an AV1 movie with Opus sound).  Those go to the server's converter instead. */
  var TV_SOUND = /^(aac|ac3|eac3|mp3|mp2)$/i, TS_VIDEO = /^(h264|hevc|h265)$/i;
  function needsBoth(v) { return !!v.audioCodec && !TV_SOUND.test(v.audioCodec) && !TS_VIDEO.test(v.videoCodec || '') && !boxPlays(v); }
  /* An Android box plays the file with its own player, which decodes Opus and Vorbis itself, so only its picture
     matters: VP9 or AV1 the box says it decodes (BoxPlayer.caps vdec; a box app from before alpha 362 doesn't say, so
     VP9 counts, AV1 doesn't).  On the onn 4K Pro a VP9 or AV1 movie with Opus sound went to a far server's converter
     and stuttered. */
  function boxPlays(v) {
    if (typeof Platform === 'undefined' || !Platform.box || !/^(opus|vorbis)$/i.test(v.audioCodec || '')) return false;
    var bv = Caps.boxVideo ? Caps.boxVideo() : null, vc = String(v.videoCodec || '').toLowerCase();
    if (vc === 'vp9') return !bv || bv.vp9 !== false;
    if (vc === 'av1') return !!(bv && bv.av1);
    return false;
  }
  /* Starts the title at ms: the file through the door, or the server's converter.  Plex's preview pictures, its
     chapters and a subtitle file kept beside the video go to the player too (a file played as it is). */
  function play(ms, fromUpNext) {
    stopTheme(); stopTrailer(); watchStalls();
    if (!fromUpNext) { forceCap = null; queue = null; }
    var m = item, v = version(), part = v.Part && v.Part[0];
    if (!part) return U.toast(T('Plex has no file for this one.'), 6000);
    Plex.door(m.server).then(function (key) {
      var base = 'http://127.0.0.1:' + Net.port + K.door + key, url, converting = converts(v), cap = quality(), hevc = converting && hevcOk();
      if (!converting) url = base + part.key;
      else url = base + '/video/:/transcode/universal/start.m3u8?' + (hevc ? 'tbHevc=1&' : '') + 'path=' + encodeURIComponent('/library/metadata/' + m.ratingKey) + '&mediaIndex=' + Math.max(0, (m.Media || []).indexOf(v)) + '&partIndex=0&protocol=hls&fastSeek=1&directPlay=0&directStream=1&directStreamAudio=1&videoQuality=100' + (cap ? '&maxVideoBitrate=' + cap + resFor(cap) : '') + '&subtitles=burn&copyts=1&offset=0&session=' + newSession();
      var meta = { id: K.slug + ':' + m.server + ':' + m.ratingKey, plex: true, kit: K.slug, plexPic: { s: m.server, p: m.type === 'episode' ? m.grandparentThumb || m.thumb || '' : m.thumb || '', k: String(m.ratingKey), t: m.type || '' }, serverConvert: converting,
        // A file played as it is from a server away from home: its upload is often barely faster than the film, so the
        // player waits for the same cushion as for a converted one (Player padConverted).
        farServer: !converting && !!Plex.server(m.server) && !Plex.server(m.server).local, plexNext: m.type === 'episode' ? 'episode' : '', title: m.type === 'episode' ? m.grandparentTitle + '  S' + m.parentIndex + ' · E' + m.index : m.title, sub: m.type === 'episode' ? m.title : [m.year, m.contentRating].filter(Boolean).join('  ·  '), marks: marks(m), chapters: converting ? [] : chapters(m),
        ids: m.type === 'movie' ? guidIds(m) : null };   // for skip times from the databases when the server marks no credits
      if (!converting) meta.audioPick = audioPick(part);
      // HEVC from the converter: the TV's own player, which plays HEVC in HLS and shows its HDR (hls.js 1.5 can't).
      if (hevc) meta.nativeHls = true;
      if (!converting && /(^|,)sd(,|$)/.test(part.indexes || '')) meta.pics = function (t) { return base + '/library/parts/' + part.id + '/indexes/sd/' + Math.round(t * 1000); };
      if (!converting) { var med = mediaOf(part, v); if (med) meta.media = med; }
      // The last title's conversion, when this one replaces it (a restart at another quality, audio or subtitle).
      if (playing) endConversion(playing);
      playing = { item: m, meta: meta, converting: converting, sess: converting ? session : '', last: 0, scrobbled: false };
      lastPlay = describe(m, v, converting, cap);
      if (typeof Log !== 'undefined') { Log.info(K.slug, 'Playing: ' + lastPlay); Log.state(K.slug, 'playing a ' + K.name + ' ' + (m.type || 'title') + (converting ? ', converted by the server' : ', as the file is')); }
      /* The converter's playlist covers the whole title (it converts from wherever the player asks), so both ways
         start the player where you stopped and its times are the title's own (progress to Plex, Skip intro). */
      // Back from watching: to the title's page when it was open (its buttons take the keys again), else the Plex tab.
      var page = $('plexPage'), fromPage = !!(page && !page.classList.contains('hidden')), toPage = pageNext && m.type === 'movie';
      pageNext = false;
      Views.playVod(meta, url, ms / 1000, function () { report('stopped'); stopTimer(); if (typeof Log !== 'undefined') Log.state(K.slug, 'browsing ' + K.name); if (fromPage && item) { var el = $('plexPage'); if (el) el.classList.remove('hidden'); fresh(); paint(); UI.setHandler(keys); } else if (toPage && item) open(item, back); else if (K.view.resume) K.view.resume(); });
      startTimer();
      // The title logo over the timeline (an episode shows its show's), once it's known.
      var own = m.type === 'episode' ? '' : K.view.logoOf(m);
      (own ? Promise.resolve({ logo: own }) : K.view.details(m)).then(function (d) { if (d.logo && playing && playing.meta === meta) { meta.logo = base + d.logo; if (Views.refreshVodMeta) Views.refreshVodMeta(); } }, function () {});
      if (!converting) { sideSubtitle(base, part, playing); inFileSubtitle(part, playing); }
      // Dolby Vision or HDR converted down: the server turns it into an ordinary picture (tone mapping, when it's on
      // in the server's settings), which is heavy work; Original keeps it.
      var vs1 = ((v.Part && v.Part[0] && v.Part[0].Stream) || []).filter(function (x) { return x.streamType === 1; })[0] || {};
      var hdr = vs1.DOVIPresent || /smpte2084|arib-std-b67/i.test(vs1.colorTrc || '') || /HDR|Dolby Vision/i.test(vs1.displayTitle || '');
      // Why it plays at a lower quality (Settings > Notifications > Plex and Jellyfin tips).
      if (Store.settings.serverTips !== false) {
        if (converting && hdr && !hevc) U.toast(T('{x} is converting this {y} movie to a lower quality, so it plays without HDR.  Quality > Original keeps it.', { x: (Plex.server(m.server) || {}).name || K.name, y: vs1.DOVIPresent ? 'Dolby Vision' : 'HDR' }), 8000);
        else if (converting) U.toast(T('{x} is converting this one for the TV', { x: (Plex.server(m.server) || {}).name || K.name }), 5000);
      }
      notices(m);
    }, function (e) { U.toast(e.message, 6000); });
  }
  /* Whether the server's converter may send HEVC: a TV that plays HEVC 10-bit (webOS 4 and later, Caps), or a box
     whose own player has an HEVC Main 10 decoder (Caps.boxVideo, from the box app's BoxPlayer.caps; an older box app
     says nothing, so stays on H.264).  The server keeps HDR in HEVC when it can (service/plex.js CONVERT_HEVC); Plex
     only, Jellyfin's converter is asked differently. */
  function hevcOk() {
    if (K.slug !== 'plex' || typeof Caps === 'undefined') return false;
    if (typeof Platform !== 'undefined' && Platform.box) { var bv = Caps.boxVideo ? Caps.boxVideo() : null; return !!(bv && bv.hevc10); }
    var c = Caps.probe(); return !!(c && c.tv && c.tv.hevc10);
  }
  // Plex's chapters as the player takes them (seconds, with their names).
  function chapters(m) { return (m.Chapter || []).map(function (c) { return { s: c.startTimeOffset / 1000, e: c.endTimeOffset / 1000, t: c.tag || '' }; }).filter(function (c) { return c.e > c.s; }); }
  /* The subtitle picked in Plex, when it's a file beside the video (SRT, ASS, VTT): read through the door and given to
     the player once the movie is really playing.  Subtitles inside the file are the player's own job.  Picked on the
     title's page before Play, it didn't show (Nov 29): from a far server the player started five seconds after Play
     and the file was handed over before there was a video to put it on.  So it waits for the player (up to a
     minute), tries the server twice, and says so in the log if it can't. */
  function sideSubtitle(base, part, p) {
    var s = (part.Stream || []).filter(function (x) { return x.streamType === 3 && x.selected && x.key; })[0];
    if (!s || !/^(srt|ass|ssa|vtt|webvtt|smi|sub)$/i.test(s.codec || 'srt') || typeof Subs === 'undefined') return;
    var tries = 0, polls = 0;
    // The player has this title's file (Subs.addText needs a video to put the lines on; they're kept across a switch of engine).
    function ready() { var v = document.querySelector('video'); return !!(v && Subs.hasPicture(v) && Player.state !== 'idle'); }
    function get() {
      if (playing !== p) return;
      fetch(base + s.key, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).then(function (text) {
        if (!text || playing !== p) return;
        try { Subs.addText((s.language || s.displayTitle || K.name) + '.' + (s.codec || 'srt'), text); } catch (e) { if (typeof Log !== 'undefined') Log.warn(K.slug, 'Plex\'s subtitle file: ' + e.message); }
      }, function (e) {
        if (++tries < 2) return setTimeout(get, 3000);
        if (typeof Log !== 'undefined') Log.warn(K.slug, 'Plex\'s subtitle file could not be read: ' + (e && e.message || e));
      });
    }
    (function look() {
      if (playing !== p) return;
      if (ready()) return setTimeout(get, 1000);
      if (++polls < 120) setTimeout(look, 500);
    })();
  }

  function playOther(x) { var keep = item; item = x; Plex.call(x.server, '/library/metadata/' + x.ratingKey).then(function (j) { item = (mc(j).Metadata || [])[0] || x; item.server = x.server; play(0); item = keep; }, function (e) { item = keep; U.toast(e.message, 6000); }); }
  // The quality cap for the converter (kbps, 0: Original): Settings > Plex, at home and away.
  function quality() {
    var s = Plex.server(item.server) || {}, p = Plex.prefs(), cap = forceCap != null ? forceCap : +(s.local ? p.homeQuality : p.awayQuality) || 0;
    // A far server that couldn't keep up lately (stalled): its titles start at the quality it managed.
    var l = learned[item.server];
    if (forceCap == null && !s.local && l && p.autoQuality === true && Date.now() - l.at < LEARN_MS && (!cap || cap > l.cap)) cap = l.cap;
    // Through Plex's relay (the server can't be reached directly), Plex lets through 2 Mbps at most.
    return s.relay ? Math.min(cap || RELAY, RELAY) : cap;
  }
  var RELAY = 2000;
  // The picture size that goes with a quality (Plex's apps send both): "&videoResolution=1920x1080".
  function resFor(cap) { var q = Plex.qualityOf(cap) || Plex.QUALITY.filter(function (x) { return x.b && x.b <= cap; })[0]; return q && q.w ? '&videoResolution=' + q.w + 'x' + q.h : ''; }
  /* Before playing: away from home without Plex Pass, a word on why it may not play (the server owner's Plex Pass
     counts too, which the TV can't see); through the relay, why it's soft.  Once per server a day. */
  var told = {};
  function notices(m) {
    var s = Plex.server(m.server) || {}, day = new Date().toDateString(), k = m.server + day;
    if (told[k] || K.slug !== 'plex' || Store.settings.serverTips === false) return; told[k] = 1;   // Plex's relay and Plex Pass: nothing like them on Jellyfin
    if (s.relay) U.toast(T('{x} is reached through Plex\'s relay, so video is 2 Mbps at most.  Turning on Remote Access on the server helps.', { x: s.name || K.name }), 8000);
    else if (!s.local && !Plex.user().pass) U.toast(T('Away from home, Plex plays only with Plex Pass (yours or the server owner\'s) or a Remote Watch Pass.'), 8000);
  }
  // Plex's intro and credits markers, as Skip intro and Skip credits take them (seconds).
  /* A film can have several credits markers (the credits broken by scenes, the last one "final"): each is in
     creditsAll as [start, end] (end -1: the file's end), each with its own Skip credits, as on Plex. */
  function marks(m) {
    var out = { intro: null, recap: null, credits: -1, creditsEnd: -1, creditsAll: [] };
    (m.Marker || []).forEach(function (k) {
      if (k.type === 'intro' && !out.intro) out.intro = [k.startTimeOffset / 1000, k.endTimeOffset / 1000];
      if (k.type === 'credits') out.creditsAll.push([k.startTimeOffset / 1000, k.final ? -1 : k.endTimeOffset / 1000]);
    });
    out.creditsAll.sort(function (a, b) { return a[0] - b[0]; });
    if (out.creditsAll.length) { out.credits = out.creditsAll[0][0]; out.creditsEnd = out.creditsAll[0][1]; }
    return out.intro || out.credits >= 0 ? out : null;
  }
  // A title's ids in its server's guids (tmdb://, imdb://, tvdb://): { tmdb, imdb, tvdb }.
  function guidIds(m) {
    var out = {};
    (m.Guid || []).forEach(function (g) { var x = /^(tmdb|imdb|tvdb):\/\/(\w+)$/.exec(String(g.id || '')); if (x && !out[x[1]]) out[x[1]] = x[2]; });
    return out;
  }
  /* Where you are, to Plex every 10 s (and at pause and stop); 90% marks it watched, as Plex does. */
  function startTimer() { stopTimer(); timer = setInterval(function () { report(Player.paused ? 'paused' : 'playing'); }, 10000); }
  function stopTimer() { clearInterval(timer); timer = 0; }
  function report(state) {
    var p = playing; if (!p || typeof Player === 'undefined') return;
    /* Something else plays now (another movie, a channel), without this title's stop coming through: its
       position isn't this title's.  Reporting it marked a Plex movie watched from another file's last minutes. */
    if (state !== 'stopped' && Views.vodMeta !== p.meta) { stopTimer(); endConversion(p); playing = null; return; }
    var at = Math.round((Player.position || 0) * 1000), dur = p.item.duration || Math.round((Player.duration || 0) * 1000);
    /* Playing and nothing moved (a stall): nothing new to say.  Paused, it's said every 10 s all the same: Plex
       takes a player that goes quiet for gone and ends its session, closing the connection under a long pause. */
    if (state === 'playing' && at === p.last) return;
    p.last = at;
    Plex.call(p.item.server, '/:/timeline?ratingKey=' + p.item.ratingKey + '&key=' + encodeURIComponent('/library/metadata/' + p.item.ratingKey) + '&state=' + state + '&time=' + at + '&duration=' + dur + '&identifier=com.plexapp.plugins.library').catch(function () {});
    /* Incognito: no watched mark at 90%.  The timeline above still goes (Plex ends a session that goes quiet), so the
       server itself may keep where you stopped. */
    if (!p.scrobbled && dur && at >= dur * 0.9 && !(Store.incognito && Store.incognito())) { p.scrobbled = true; Plex.call(p.item.server, '/:/scrobble?identifier=com.plexapp.plugins.library&key=' + p.item.ratingKey).catch(function () {}); }
    kept(p, at);
    if (state === 'stopped') { endConversion(p); playing = null; }
  }
  /* The server's conversion of a title no longer watched ends at once, as Plex's own apps end it.  Left running, it
     kept the server's processor busy for a minute or more, so the next title (or this one again at another quality,
     audio or subtitle) started slower beside it, and a far server sent two streams through its upload.  Jellyfin's
     side says the same in its words (service/jellyfin.js). */
  function endConversion(p) {
    if (!p || !p.converting || !p.sess || p.ended) return;
    p.ended = true;
    Plex.call(p.item.server, '/video/:/transcode/universal/stop?session=' + encodeURIComponent(p.sess)).catch(function () {});
  }
  /* What the player needs to know of a file played as it is, from Plex's own details: its one sound track's codec,
     channels and rate.  With these the player doesn't read the file first to learn its sound (the helper's check,
     a few seconds over the internet before the TV's player even opened it): a sound the TV plays starts at once.
     Only a file with one sound track (with several, which one the TV calls first differs from Plex's order, and the
     check sorts that out) and no Dolby Vision (the check finds profile 7 and cropped pictures, convert.js).  null
     otherwise, and the file is checked as before.  Several tracks that this TV all plays (an English and a French
     AC-3, a commentary in AAC) skip the check too: the player picks Plex's track by its language (player.js
     plexTrack), so only a track the TV can't play needs the file read first.  The check cost a second or more over
     the internet before every such film started. */
  function mediaOf(part, v) {
    var all = (part && part.Stream) || [], a = all.filter(function (x) { return x.streamType === 2; }), vs = all.filter(function (x) { return x.streamType === 1; })[0] || {};
    if (!a.length || vs.DOVIPresent || /dolby ?vision/i.test(vs.displayTitle || '') || a.some(function (x) { return !x.codec; })) return null;
    var pick = a.filter(function (x) { return x.selected; })[0] || a[0];
    if (a.length > 1 && (typeof Caps === 'undefined' || a.some(function (x) { return Caps.unplayable(x.codec, +x.channels || 0); }))) return null;
    return { audio: a.length > 1 ? a.map(function (x) { return String(x.codec).toLowerCase(); }) : [String(pick.codec).toLowerCase()], channels: +pick.channels || +v.audioChannels || 0, rate: +pick.samplingRate || 0 };
  }
  /* The title's own copy (and the page's, when it shows the same title) as Plex now has it, so Back to its page
     says Resume from where you stopped, or watched past 90%, without reading it again. */
  function kept(p, at) {
    [p.item, item].forEach(function (m) {
      if (!m || String(m.ratingKey) !== String(p.item.ratingKey) || m.server !== p.item.server) return;
      if (p.scrobbled) { if (m.viewOffset || !m.viewCount) m.viewCount = (m.viewCount || 0) + 1; m.viewOffset = 0; }
      else if (at > 0) m.viewOffset = at;
    });
  }

  /* ---------- Options while watching: the player's Options (Red) open on a Plex tab, as in Plex's player ---------- */
  var forceCap = null;   // a quality picked while watching: kept for this title until another is started by hand

  /* ---------- Keeps stopping to load: a lower quality ---------- */
  /* A server away from home (over the internet), as Plex's own apps adjust quality by themselves: a title that runs
     dry twice within 2 minutes of playing goes down to the next quality at once, with a word on screen, and the
     server's later titles start there for the next 6 hours ("Elf" in 4K at 16.6 Mbps from a server that sends about
     8: it stopped at a third of its cushion again and again).  A quality picked by hand always wins.
     Only with Settings > Plex > Lower the quality by itself (autoQuality, off by default); otherwise far servers are
     left alone too, and at home and away the lower quality is only offered.
     On the home network, Plex's "suggest a better quality": 3 times within 3 minutes and the lower one is offered.
     Asked once per title; OK restarts it there, as Options > Plex > Quality would. */
  var dry = [], asked = false, hooked = false, learned = {}, LEARN_MS = 6 * 3600e3;
  function watchStalls() {
    dry = []; asked = false;
    if (hooked || typeof Player === 'undefined' || !Player.on) return;
    hooked = true;
    var was = '';
    Player.on('state', function (s) {
      if (playing && s === 'buffering' && was === 'playing') stalled();
      was = s;
    });
  }
  // A dry spell while playing: down a quality at once from a far server, or the lower one offered at home (above).
  function stalled() {
    var now = Date.now();
    dry = dry.filter(function (t) { return now - t < 180000; }).concat(now);
    if (asked || !playing) return;
    // Settings > Plex > Lower the quality by itself (off by default): only then does a far server's title step down.
    var srv = Plex.server(playing.item.server) || {}, far = !srv.local && forceCap == null && Plex.prefs().autoQuality === true;
    if (far && dry.filter(function (t) { return now - t < 120000; }).length >= 2) {
      var down = lowerQuality(); if (!down) return;
      asked = true;
      learned[playing.item.server] = { cap: down, at: now };
      if (typeof Log !== 'undefined') Log.info(K.slug, 'Kept stopping to load from a far server: down to ' + down + ' kbps');
      var say = T('This kept stopping to load, so it plays at {x} now, as fast as {y} can send it.  Options > Plex > Quality changes it.', { x: qLabel(down), y: RAW(srv.name || K.name) });
      restart();
      setTimeout(function () { U.toast(say, 9000); }, 2200);      // after restart's "One moment…"
      return;
    }
    if (dry.length < 3) return;
    var lower = lowerQuality(); if (!lower) return;
    asked = true;
    UI.menu(T('This keeps stopping to load'), [
      { label: T('Play at {x}', { x: qLabel(lower) }), sub: T('A smaller picture that the server and your internet can keep up with.'), action: function () { forceCap = lower; restart(); } },
      { label: T('Keep this quality'), current: true }]);
  }
  // The next quality down from what plays now: the cap when the server converts, else the file's own rate.
  function lowerQuality() {
    var p = playing, now = p.converting ? quality() : +(version(p.item).bitrate || 0);
    if (!now) now = 999999;
    var q = Plex.QUALITY.filter(function (x) { return x.b && x.b < now * 0.8; })[0];
    return q ? q.b : 0;
  }
  function qLabel(q) { return Plex.qualityName(q); }
  /* For a report: how the last Plex title played, without its name: what kind of title, the file (container,
     codecs, size, bitrate, Dolby Vision or HDR), and whether the TV played it as it is or the server converted it
     (and why: the TV can't play it, the quality cap, or Settings), with the server's own figures once read. */
  var lastPlay = '';
  function describe(m, v, converting, cap) {
    var vs = ((v.Part && v.Part[0] && v.Part[0].Stream) || []).filter(function (x) { return x.streamType === 1; })[0] || {};
    var why = !converting ? '' : !Plex.prefs().direct ? 'Settings: always convert' : !direct(v) ? 'the TV can\'t play ' + (v.videoCodec || '?') + ' in ' + (v.container || '?') : needsBoth(v) ? 'picture and sound both need converting' : 'quality cap ' + cap + ' kbps';
    return [m.type || 'title', v.container, v.videoCodec, v.videoResolution, v.bitrate ? Math.round(v.bitrate / 100) / 10 + ' Mbps' : '', vs.DOVIPresent ? 'Dolby Vision' + (vs.DOVIProfile ? ' ' + vs.DOVIProfile : '') : /smpte2084|arib-std-b67/i.test(vs.colorTrc || '') ? 'HDR' : '', v.audioCodec, v.audioChannels ? v.audioChannels + ' ch' : ''].filter(Boolean).join(' ') +
      '; ' + (converting ? 'converted by the server (' + why + ')' : 'played as the file is') + (Plex.server(m.server) ? ', server ' + (Plex.server(m.server).relay ? 'through relay' : Plex.server(m.server).local ? 'on the home network' : 'over the internet') : '');
  }
  function diag() { return lastPlay || 'nothing yet'; }
  /* The subtitle picked in Plex when it's a track inside the file: on in the player once the TV has found the file's
     tracks (a few seconds in), so what Plex shows is what plays. */
  function inFileSubtitle(part, p) {
    var s = (part.Stream || []).filter(function (x) { return x.streamType === 3 && x.selected && !x.key; })[0], tries = 0;
    if (!s) return;
    (function look() {
      if (playing !== p) return;
      if (Views.subtitleTracks().length) return subChanged(part, s.id);
      if (++tries < 120) setTimeout(look, 500);           // a far server's file can take a while to open
    })();
  }
  /* A subtitle picked while watching.  Converted by the server: it's burnt into the picture, so the title starts
     again from where it is.  Played as it is: no restart; a file beside it (or one Plex just fetched) is read and
     shown, a track inside the file is turned on in the player (the TV found them in the file), or none for Off. */
  function subChanged(part, id) {
    if (!playing || playing.converting) return restart();
    var s = (part.Stream || []).filter(function (x) { return x.id === id; })[0];
    if (!s) return Views.showText(null);
    if (s.key) return Plex.door(playing.item.server).then(function (k) { sideSubtitle('http://127.0.0.1:' + Net.port + K.door + k, part, playing); });
    var t = fileTrack(part, s);
    if (t) { Views.showText(t); U.toast(T('Subtitles on'), 2500); } else U.toast(T('The TV is still reading the subtitles in this file.  Try again in a moment.'), 6000);
  }
  /* The player's track for one of Plex's subtitles inside the file: the same place among the file's subtitles (the
     ones TiviBro read from the file, else all the player has), else the same name, else the same language, forced
     only when Plex's is.  "14th" has a forced English track before the full one: picked by language alone, every
     English pick turned the forced one on. */
  function fileTrack(part, s) {
    var inFile = (part.Stream || []).filter(function (x) { return x.streamType === 3 && !x.key; }), at = inFile.indexOf(s);
    var all = Views.subtitleTracks(), own = all.filter(function (x) { return x._embedded; }), tracks = own.length ? own : all;
    if (tracks[at] && tracks.length === inFile.length) return tracks[at];
    var lang = String(s.languageCode || s.language || '').slice(0, 2).toLowerCase(), name = String(s.title || '').toLowerCase();
    var forced = function (x) { return !!x._forced || /\bforced\b/i.test(x.label || ''); };
    var same = tracks.filter(function (x) { return lang && String(x.language || x.label || '').toLowerCase().indexOf(lang) === 0; });
    return (name && tracks.filter(function (x) { return String(x.label || '').toLowerCase() === name; })[0]) ||
      same.filter(function (x) { return forced(x) === !!s.forced; })[0] || same[0] || null;
  }
  /* The audio track Plex has for this title, as its place among the file's audio tracks, for the player to play when
     the file plays as it is.  Without it the player chose by itself: with The Grinch's TrueHD, English 5.1 and French,
     picking English 5.1 or TrueHD both played another track.  null when Plex marks none. */
  function audioPick(part) {
    var a = ((part && part.Stream) || []).filter(function (x) { return x.streamType === 2; }).sort(function (x, y) { return (x.index || 0) - (y.index || 0); });
    // n and nth: how many audio tracks, and which of its language it is (player.js plexTrack, when the file isn't probed).
    for (var i = 0; i < a.length; i++) {
      if (!a[i].selected) continue;
      var lc = a[i].languageCode || '', nth = a.slice(0, i).filter(function (x) { return (x.languageCode || '') === lc; }).length;
      return { i: i, n: a.length, nth: nth, exact: true, lang: lc, codec: a[i].codec || '' };
    }
    return null;
  }
  // The title again from where it is now, with a new quality, audio or subtitle (Plex keeps the track choices).
  function restart() { var at = Math.round((Player.position || 0) * 1000); U.toast(T('One moment…'), 2000); play(at, true); }
  /* The rows of the Plex tab in the player's Options: Quality (Plex's list, with plain words), Audio and Subtitles
     (with Plex's subtitle search), Playback info, the next and previous episode, Mark watched.  [] when no Plex
     title is playing. */
  function playerItems() {
    var p = playing; if (!p) return [];
    var m = p.item, v = version(m), part = v.Part && v.Part[0], out = [], cap = quality(), srv = (Plex.server(m.server) || {}).name || K.name;
    var sel = function (type) {
      /* Subtitles playing the file as it is: the one on the TV's screen, as the player has it.  Plex's own choice can
         differ: a title resumed with the subtitle TiviBro remembered for it said Off here while it showed (Dec 2). */
      if (type === 3 && !p.converting) { var on = Views.subtitleTracks().filter(function (t) { return t.mode === 'showing'; })[0]; if (on) return RAW(on.label || on.language || T('On')); }
      var x = (part && part.Stream || []).filter(function (s) { return s.streamType === type && s.selected; })[0];
      return x ? RAW(x.displayTitle || x.language || '') : (type === 3 ? T('Off') : '');
    };
    out.push({ label: T('Quality'), sub: p.converting ? (cap ? qLabel(cap) : T('Converted by {x}', { x: RAW(srv) })) : T('Original  ·  plays as it is'), action: function () {
      // Each with a few plain words (what it looks like, what internet it needs), as Plex lists them.
      var now = forceCap != null ? forceCap : cap;
      // Original and the qualities below the file's own (a higher one would be the same file, converted for nothing).
      var own = v.bitrate || 0, list = Plex.QUALITY.filter(function (q) { return !q.b || !own || q.b < own; });
      UI.menu(T('Quality'), list.map(function (q) { return { label: q.b ? qLabel(q.b) : T('Original') + (own ? '  ·  ' + T('{x} Mbps', { x: Math.round(own / 100) / 10 }) + (v.videoResolution ? '  ·  ' + RAW(/^\d+$/.test(v.videoResolution) ? v.videoResolution + 'p' : String(v.videoResolution).toUpperCase()) : '') : ''), sub: T(q.sub), current: now === q.b, action: function () { forceCap = q.b; restart(); } }; }), null,
        { sub: T('Mbps is how much picture comes each second: higher looks sharper, lower plays smoother on slow internet.') });
    } });
    if (part) {
      out.push({ label: T('Audio'), sub: sel(2), action: function () { pickStream(part, 2, restart, m); } });
      out.push({ label: T('Subtitles'), sub: sel(3), action: function () { pickStream(part, 3, function (id) { subChanged(part, id); }, m); } });
    }
    out.push({ label: T('Playback info'), sub: p.converting ? T('Converted by {x}', { x: RAW(srv) }) : T('Direct play'), action: function () { info(p, v, srv); } });
    if (m.type === 'episode') {
      out.push({ label: T('Next episode'), action: function () { step(m, 1); } }, { label: T('Previous episode'), action: function () { step(m, -1); } });
    }
    out.push({ label: T('Mark watched'), sub: T('and stop'), action: function () { Plex.call(m.server, '/:/scrobble?identifier=com.plexapp.plugins.library&key=' + m.ratingKey).then(function () { if (playing) playing.scrobbled = true; U.toast(T('Marked as watched')); Views.stopAll(); if (K.view.resume) K.view.resume(); }); } });
    return out;
  }
  // What's playing and how, as Plex's Playback info shows it.
  function info(p, v, srv) {
    var s = Plex.server(p.item.server) || {}, a = streamsOf(v, 2).filter(function (x) { return x.selected; })[0] || streamsOf(v, 2)[0] || {}, vs = streamsOf(v, 1)[0] || {};
    var rows = [
      { label: T('Playing'), sub: p.converting ? T('Converted by {x}', { x: RAW(srv) }) : T('Direct play: the file as it is') },
      { label: T('Video'), sub: RAW([String(v.videoResolution || '').toUpperCase(), (vs.codec || v.videoCodec || '').toUpperCase(), vs.DOVIPresent ? 'Dolby Vision' : '', v.bitrate ? (v.bitrate / 1000).toFixed(1) + ' Mbps' : ''].filter(Boolean).join('  ·  ')) },
      { label: T('Audio'), sub: RAW(a.displayTitle || [a.codec, a.channels].filter(Boolean).join(' ')) },
      { label: T('Server'), sub: RAW(srv) + '  ·  ' + (s.relay ? T('through Plex\'s relay') : s.local ? T('on your network') : T('over the internet')) }
    ];
    if (!p.converting) return UI.menu(T('Playback info'), rows);
    // Converting: what the server does with the picture and the sound, and how fast it keeps up (Plex's dashboard).
    Plex.call(p.item.server, '/transcode/sessions').then(function (j) {
      var t = (mc(j).TranscodeSession || []).filter(function (x) { return String(x.key || '').indexOf(session) >= 0; })[0];
      if (t) {
        lastPlay = lastPlay.replace(/; server said: .*$/, '') + '; server said: video ' + t.videoDecision + ', audio ' + t.audioDecision + ', speed ' + t.speed + (t.throttled ? ' (throttled)' : '') + (t.transcodeHwEncoding || t.transcodeHwDecoding ? ', graphics chip' : ', processor');
        if (typeof Log !== 'undefined') Log.info(K.slug, 'Converting: ' + JSON.stringify({ video: t.videoDecision, audio: t.audioDecision, from: t.sourceVideoCodec, to: t.videoCodec, size: t.width + 'x' + t.height, speed: t.speed, throttled: t.throttled, hw: t.transcodeHwRequested, hwDecode: t.transcodeHwDecoding, hwEncode: t.transcodeHwEncoding }));
        var how = function (d) { return d === 'copy' ? T('as it is') : d === 'transcode' ? T('converted') : RAW(d || ''); };
        rows.splice(1, 0,
          { label: T('Picture'), sub: RAW([how(t.videoDecision), t.sourceVideoCodec && t.videoCodec && t.videoDecision === 'transcode' ? String(t.sourceVideoCodec).toUpperCase() + ' → ' + String(t.videoCodec).toUpperCase() : '', t.width ? t.width + '×' + t.height : '', t.transcodeHwEncoding || t.transcodeHwDecoding ? T('by the graphics chip') : t.videoDecision === 'transcode' ? T('by the processor') : ''].filter(Boolean).join('  ·  ')) },
          { label: T('Sound'), sub: RAW([how(t.audioDecision), t.audioCodec ? String(t.audioCodec).toUpperCase() : '', t.audioChannels ? t.audioChannels + ' ch' : ''].filter(Boolean).join('  ·  ')) },
          { label: T('Keeping up'), sub: t.speed ? (t.throttled ? T('ahead, resting') : +t.speed >= 1 ? T('{x}× real time', { x: (+t.speed).toFixed(1) }) : T('{x}× real time: too slow, the picture will stop to load', { x: (+t.speed).toFixed(1) })) : '' });
      }
      UI.menu(T('Playback info'), rows);
    }, function () { UI.menu(T('Playback info'), rows); });
  }
  // The episode after or before this one, from the show's list.
  function step(m, d) {
    Plex.call(m.server, '/library/metadata/' + m.grandparentRatingKey + '/allLeaves').then(function (j) {
      var all = mc(j).Metadata || [], i = -1;
      all.forEach(function (x, n) { if (String(x.ratingKey) === String(m.ratingKey)) i = n; });
      var nx = i >= 0 ? all[i + d] : null;
      if (!nx) return U.toast(d > 0 ? T('This is the last episode') : T('This is the first episode'), 4000);
      report('stopped'); playKey(m.server, String(nx.ratingKey), true);
    }, function (e) { U.toast(e.message, 6000); });
  }

  /* The movie or episode ended (views.js endVod): an episode's next one with Up next, else back to the page. */
  function ended(force) {
    var p = playing; report('stopped'); stopTimer();
    if (!p) return;
    var m = p.item;
    if (queue) {
      var q = queue;
      if (q.at + 1 >= q.list.length) { queue = null; return afterEnd(m); }
      return offerNext(m, q.list[q.at + 1], force, function () { q.at++; }, 0);
    }
    if (m.type !== 'episode' || !m.grandparentRatingKey) return afterEnd(m);
    Plex.call(m.server, '/library/metadata/' + m.grandparentRatingKey + '/allLeaves').then(function (j) {
      var all = mc(j).Metadata || [], i = -1;
      all.forEach(function (x, n) { if (String(x.ratingKey) === String(m.ratingKey)) i = n; });
      var nx = i >= 0 ? all[i + 1] : null;
      if (!nx) return afterEnd(m);
      offerNext(m, nx, force, null, -1);
    }, function () { afterEnd(m); });
  }
  /* Up next for [nx] after [m]: a countdown (or Still watching? after the episodes in a row set in Settings > Plex),
     then it plays; [onGo] runs first (a queue moves on).  [from] is where to start: -1 where you stopped, else 0. */
  function offerNext(m, nx, force, onGo, from) {
    nx.server = nx.server || m.server;
    var kept = queue;   // Still watching? is Up next's own (upnext.js), the same for everything
    var go = function () {
      if (onGo) onGo();
      item = nx;
      Plex.call(nx.server, '/library/metadata/' + nx.ratingKey + '?includeMarkers=1').then(function (k) {
        item = (mc(k).Metadata || [])[0] || nx; item.server = nx.server;
        play(from < 0 && item.viewOffset > 60000 ? item.viewOffset : 0, true); queue = kept;
      });
    };
    if (force) return go();
    if (typeof UpNext !== 'undefined') UpNext.hold();
    Views.stopAll();
    var ep = nx.type === 'episode';
    K.view.picture(nx.server, ep ? Plex.epPic(nx) || nx.thumb : nx.art || nx.thumb, 1280, 720).then(function (img) {
      UpNext.show({ image: img,
        show: ep ? nx.grandparentTitle : nx.title, season: ep ? nx.parentIndex : null, episode: ep ? nx.index : null,
        line: ep ? T('Season {x}, episode {y}', { x: nx.parentIndex, y: nx.index }) : String(nx.year || ''), title: ep ? nx.title : '',
        runtime: mins(nx.duration) ? T('{n} min', { n: mins(nx.duration) }) : '', desc: Plex.spoiler(nx) ? '' : String(nx.summary || '').slice(0, 400), play: go,
        cancel: function () { queue = null; afterEnd(m); } });
    });
  }
  /* Play all, or Shuffle: the movies and episodes of [list] (a collection's, a playlist's, a show's) one after
     another from the start, each with Up next.  Shows inside a collection are left out (their episodes aren't read). */
  function playAll(server, list, shuffle) {
    var l = (list || []).filter(function (x) { return /^(movie|episode)$/.test(x.type); }).map(function (x) { x.server = x.server || server; return x; });
    if (!l.length) return U.toast(T('Nothing to play yet'), 5000);
    if (shuffle) for (var i = l.length - 1; i > 0; i--) { var r = Math.floor(Math.random() * (i + 1)), t = l[i]; l[i] = l[r]; l[r] = t; }
    playKey(l[0].server, String(l[0].ratingKey), true).then(function () { queue = { list: l, at: 0 }; }, function (e) { U.toast(e.message, 6000); });
  }
  /* Play from here: an episode (where you stopped in it), then the ones after it in the list, one after another with
     Up next, as Play all does from the first. */
  function playFrom(server, list, at) {
    var l = (list || []).filter(function (x) { return x.type === 'episode'; }).map(function (x) { x.server = x.server || server; return x; });
    if (!l[at]) return;
    playKey(l[at].server, String(l[at].ratingKey), false).then(function () { queue = { list: l, at: at }; }, function (e) { U.toast(e.message, 6000); });
  }
  // A show's or a season's episodes in a random order.
  function shuffleOf(m) {
    Plex.call(m.server, '/library/metadata/' + m.ratingKey + '/allLeaves').then(function (j) { playAll(m.server, mc(j).Metadata || [], true); }, function (e) { U.toast(e.message, 6000); });
  }
  /* After the last of it, as Plex does: the title's page (a show's for its episode), read again so it shows as
     watched; Back from there goes where the page would have gone (the Plex tab, as it was). */
  function afterEnd(m) {
    Views.stopAll();
    var to = m.type === 'episode' && m.grandparentRatingKey ? { ratingKey: m.grandparentRatingKey, type: 'show', title: m.grandparentTitle, server: m.server } : m;
    open(to, back || function () { if (K.view.resume) K.view.resume(); });
  }

  /* From the phone app (plexphone.js): the Plex tab on the TV, then the title played (where you stopped, unless
     fromStart).  Resolves to { title } once it's starting. */
  /* The helper started again while a Plex title played: its door went with it, so the title starts again where it
     is, through a new door (plex.js forgets the old ones on the same restart). */
  if (typeof Net !== 'undefined' && Net.onRestart) Net.onRestart(function () {
    if (!playing || !item || playing.item !== item || !Player.meta || !Player.meta.plex || PlexKit.of(Player.meta) !== K) return;
    Log.info(K.slug, 'The network helper is back: starting the title again through a new door');
    play(Math.max(0, Math.round((Player.position || 0) * 1000)), true);
  });
  function playKey(server, key, fromStart) {
    if (Views.tab !== K.tab) Views.switchTab(K.tab);
    if (Views.tab !== K.tab) return Promise.reject(new Error('Plex could not be opened on the TV.'));
    if (document.body.classList.contains('nav-open') && Views.closeNav) Views.closeNav();
    return Plex.call(server, '/library/metadata/' + key + '?includeMarkers=1&includeChapters=1&includeGuids=1').then(function (j) {
      var m = (mc(j).Metadata || [])[0];
      if (!m || !/^(movie|episode)$/.test(m.type)) throw new Error('That one doesn\'t play by itself.  Pick a movie or an episode.');
      m.server = server; item = m; back = function () { if (K.view.resume) K.view.resume(); };
      pageNext = !!fromStart;
      play(!fromStart && m.viewOffset > 60000 ? m.viewOffset : 0);
      return { title: m.type === 'episode' ? m.grandparentTitle + ' S' + m.parentIndex + ' · E' + m.index : m.title };
    });
  }

  /* For the phone app (plexphone.js): a title's page as data, what the TV's page shows: the full details and its
     rows (rowsFor), the facts and badges as the page writes them, whether it has a trailer, and for a show or a
     season the label of its Play button (the episode it would play). */
  function pageData(server, key) {
    // Plex's keys are numbers; Jellyfin's are 32 hex digits.
    var k = /^([0-9]{1,12}|[0-9a-f]{32})$/.test(String(key || '')) ? String(key) : '';
    if (!k) return Promise.reject(new Error(T('That isn\'t a Plex title.')));
    return Plex.call(server, '/library/metadata/' + k + '?includeExtras=1&includeRelated=1&includeOnDeck=1&includeGuids=1&includeImages=1').then(function (j) {
      var m = (mc(j).Metadata || [])[0];
      if (!m) throw new Error('Plex has no title by that key.');
      m.server = server;
      var plays = /^(movie|episode)$/.test(m.type), v = (m.Media || [])[0] || {}, nx = m.OnDeck && m.OnDeck.Metadata && m.OnDeck.Metadata[0];
      var trailer = ((m.Extras && m.Extras.Metadata) || []).filter(function (x) { return x.subtype === 'trailer' || x.extraType === 1; })[0];
      var info = {
        kicker: m.type === 'episode' ? m.grandparentTitle : m.type === 'season' ? m.parentTitle : (m.librarySectionTitle || K.name),
        facts: facts(m), badges: (Plex.edition(m) ? [Plex.edition(m)] : []).concat(plays ? badges(v) : []), tagline: m.tagline || '',
        scores: [m.rating ? T('Critics {x}', { x: Math.round(m.rating * 10) + '%' }) : '', m.audienceRating ? T('Audience {x}', { x: Math.round(m.audienceRating * 10) + '%' }) : ''].filter(Boolean),
        people: ((m.Director || []).slice(0, 1).map(function (d) { return T('Directed by {x}', { x: d.tag }); }).concat((m.Genre || []).slice(0, 3).map(function (g) { return g.tag; }))).join('  ·  '),
        trailer: trailer ? String(trailer.ratingKey || '') : '',
        next: /^(show|season)$/.test(m.type) ? (nx ? (nx.viewOffset > 60000 ? T('Resume S{x} · E{y}', { x: nx.parentIndex, y: nx.index }) : T('Play S{x} · E{y}', { x: nx.parentIndex, y: nx.index })) : T('Play')) : '',
        allSeen: !!(m.leafCount && m.viewedLeafCount >= m.leafCount), logo: ''
      };
      var small = m.type === 'episode' || m.type === 'season', own = small ? '' : K.view.logoOf(m);
      return (own ? Promise.resolve({ logo: own }) : K.view.details(m)).then(function (d) { info.logo = d.logo || ''; }, function () {})
        // No trailer from the server: the YouTube one plays on the TV too ('yt:' and its id, playExtra).
        .then(function () { return youtube(m); }).then(function (y) { info.youtube = y || ''; if (!info.trailer && y) info.trailer = 'yt:' + y; }).then(function () { return rowsFor(m); })
        .then(function (rows) { return { m: m, info: info, rows: rows }; });
    });
  }
  /* A movie's or a show's YouTube trailer, from its TMDB or TheTVDB id in Plex's guids, as My media finds one
     (MediaMoviePage.trailerFor: TheTVDB without a token, TMDB with one).  '' when there's none, or after 8 s. */
  function youtube(m) {
    if (!/^(movie|show)$/.test(m.type) || typeof MediaMoviePage === 'undefined' || !MediaMoviePage.trailerFor) return Promise.resolve('');
    var ids = (m.Guid || []).map(function (g) { return String(g.id || ''); }), show = m.type === 'show', id = '';
    ids.forEach(function (g) {
      var t = /^tmdb:\/\/([0-9]+)$/.exec(g), v = /^tvdb:\/\/([0-9]+)$/.exec(g);
      if (t && !/^tmdb/.test(id)) id = 'tmdb:' + (show ? 'tv:' : '') + t[1];
      else if (v && !id) id = show ? 'tvdb:' + v[1] : 'tvdb:movie:' + v[1];
    });
    if (!id) return Promise.resolve('');
    return new Promise(function (resolve) { MediaMoviePage.trailerFor(id, resolve); setTimeout(function () { resolve(''); }, 8000); });
  }
  // From the phone app: a trailer or another extra played on the TV (as Trailer on the page does).
  function playExtra(server, key) {
    if (Views.tab !== K.tab) Views.switchTab(K.tab);
    var yt = /^yt:([A-Za-z0-9_-]{6,20})$/.exec(String(key));
    if (yt) { ytTrailer(yt[1], function () { if (K.view.resume) K.view.resume(); }); return Promise.resolve({ ok: true }); }   // a YouTube trailer (pageData's info.trailer)
    back = function () { if (K.view.resume) K.view.resume(); };
    playOther({ server: server, ratingKey: String(key) });
    return Promise.resolve({ ok: true });
  }
  // From the phone app: a show's or a season's next episode played on the TV (its Play button).
  function playNextKey(server, key) {
    if (Views.tab !== K.tab) Views.switchTab(K.tab);
    playNext({ server: server, ratingKey: String(key) });
    return Promise.resolve({ ok: true });
  }
  // From the phone app: Mark watched or not watched (Plex's own, the same in every Plex app).
  function markKey(server, key, on) {
    return Plex.call(server, (on ? '/:/scrobble' : '/:/unscrobble') + '?identifier=com.plexapp.plugins.library&key=' + encodeURIComponent(String(key))).then(function () { return { on: !!on }; });
  }

  var api = { quiet: function () { stopTheme(); stopTrailer(); }, diag: diag, open: open, refresh: refresh, ended: ended, playAll: playAll, playFrom: playFrom, shuffleOf: shuffleOf, close: close, reshow: reshow, playKey: playKey, playerItems: playerItems, pageData: pageData, playExtra: playExtra, playNextKey: playNextKey, markKey: markKey, _test: { theme: function () { return themeSrc; }, full: function () { return full; }, trailer: function () { return trailerLast; }, stalled: stalled, lowerQuality: lowerQuality, quality: quality, marks: marks, badges: badges, direct: direct, converts: converts, chapters: chapters, mediaOf: mediaOf, item: function () { return item; }, keys: keys, buttons: function () { return btns; }, shelf: function () { return shelf; } } };
  K.page = api;
  return api;
}
var PlexPage = makePlexPage(PlexKit.plex), JellyPage = makePlexPage(PlexKit.jellyfin);
