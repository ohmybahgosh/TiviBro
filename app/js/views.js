/* Live, Fullscreen and Guide views.
   Speed rules used throughout:
   - Focus changes repaint at most two rows; the preview starts only after the
     remote has rested on a channel (450ms), so scrolling never spins up streams.
   - Zapping in fullscreen updates the OSD instantly but commits the stream after
     300ms, so CH+ CH+ CH+ opens one stream, not three.
   - Guide data is requested only for rows on screen. */
/* A long channel number ("103560") is drawn smaller so it stays out of the logo (discussion #36).  Shared by the
   channel list (Views) and the guide (Guide), which are separate modules: alpha 164 had it only in the first, and
   opening the playlist stopped with "numLen is not defined" in the guide. */
function chanNumLen(el) { var n = String(el.textContent || '').length, l = n >= 6 ? '6' : n === 5 ? '5' : ''; if ((el.getAttribute('data-l') || '') !== l) { if (l) el.setAttribute('data-l', l); else el.removeAttribute('data-l'); } }

/* "Hide channels with no guide information" waits for the whole guide, public fill-in included: while it
   loads, channels it is about to fill have nothing yet and would be hidden for good.  Shared by the channel
   list (Views) and the guide (Guide): it was inside Views, and the guide's Show or hide channels menu
   stopped with "noGuideHide is not defined". */
function noGuideHide(run) {
  var busy = !!Epg.loading;
  return { label: 'Hide channels with no guide information', sub: busy ? 'Once the guide has finished loading' : '', action: function () {
    if (!Epg.loading) return run();
    U.toast('The guide is still loading.  Try again when it has finished, so channels it fills in stay shown.');
  } };
}

var Views = (function () {
  'use strict';
  // A name, never translated (app/js/i18n.js); plain text where there's no I18n (unit tests).
  var RAW = function (s) { return typeof I18n !== 'undefined' ? I18n.raw(s) : s; };
  var $ = U.$, L = Library;
  var stage = $('stage'), video = $('video');
  var tab = 'live', zone = 'channels', full = false, liveZone = 'channels';
  var groupsVL, chansVL, ovVL, curGroup = null, playing = null, lastPlayed = null;
  var osdT = 0, zapBuf = '', zapT = 0, tabSel = 0, tabs = [];
  var mode = 'live';            // fullscreen mode: live | catchup | vod
  var cu = null;                // catch-up: { c, p, off }
  var lw = false;               // behind live inside a DASH channel's own time-shift window (issue #85)
  var vod = null;               // { meta, onExit }
  var pick = null;              // multi-select: Set of chanKeys, or null
  var overlay = false, ovGroup = null;
  var backT = 0, sleepAt = 0, sleepWarned = false, playStart = 0, recentDone = false;

  // In the language chosen (app/js/i18n.js).
  function T(x, v) { return typeof I18n !== 'undefined' ? I18n.t(x, v) : v ? String(x).replace(/\{([a-z]+)\}/g, function (a, k) { return v[k] != null ? v[k] : a; }) : x; }
  var TAB_LABELS = { live: 'Channels', guide: 'Guide', onnow: 'Movies on now', sports: 'Sports', radio: 'Radio', movies: 'Movies', shows: 'Shows', media: 'My media', plex: 'Plex', jellyfin: 'Jellyfin', recordings: 'Recordings', search: 'Search', editor: 'Edit on phone', settings: 'Settings', report: 'Report a problem' };
  // The guide is home: the app opens on it and Back from any other screen comes back to it.
  function home() { return Store.settings.startTab === 'live' ? 'live' : 'guide'; }
  /* The plain channel list in the menu: most people browse with the guide, so it shows only when
     switched on (Settings > Appearance) or when TiviBro starts on it.  Green in the
     guide still opens it. */
  function channelsInMenu() { var s = Store.settings; return s.channelsTab === true || (s.channelsTab == null && s.startTab === 'live') || home() === 'live'; }
  var fullFrom = 'guide';
  // Simple line icons for the side menu (inline SVG, no image files to load).
  var ICONS = {
    guide: '<path d="M3 5h18M3 12h18M3 19h18M9 3v18"/>',
    live: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',
    onnow: '<path d="M4 9h16v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M4 9l1.5-4.5 15 3.5L20 9"/><path d="M9 5.3l1.6 3.4M14 6.4l1.6 2.6"/><path d="M10.5 12.5v5l4-2.5z"/>',
    radio: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M7 8l10-4.5"/><circle cx="15.5" cy="14" r="2.6"/><path d="M6.5 12h4M6.5 16h4"/>',
    sports: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4.5a2.5 2.5 0 0 0 2.6 4M17 6h2.5a2.5 2.5 0 0 1-2.6 4M12 14v3.5M8.5 20.5h7M9.5 17.5h5v3h-5z"/>',
    movies: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    media: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M10 11l5 3-5 3z"/>',
    shows: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 3l4 4 4-4"/>',
    plex: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/><path d="M10 8l4 2.5-4 2.5z"/>',
    jellyfin: '<path d="M12 3L2.5 20h19z"/><path d="M12 10.5l-3.4 6h6.8z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    editor: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    recordings: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4" fill="currentColor"/>',
    report: '<rect x="7" y="8" width="10" height="12" rx="5"/><path d="M9 8a3 3 0 0 1 6 0M12 12v8M3 13h4M17 13h4M4 7l3 2M20 7l-3 2M4 19l3-2M20 19l-3-2"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>'
  };
  // The menu's parts, each under its heading (screens not listed are under Watch).
  var NAV_PART = { onnow: 'watch', sports: 'watch', radio: 'watch', movies: 'library', shows: 'library', media: 'library', plex: 'library', jellyfin: 'library', recordings: 'library', search: 'more', editor: 'more', settings: 'more', report: 'more' };
  var NAV_PART_LABEL = { watch: function () { return T('Watch'); }, library: function () { return T('Library'); }, more: function () { return T('More'); } };
  // Movies and Shows appear only when this playlist actually has them (checked in the background).
  function buildTabs() {
    /* The menu open while it is rebuilt (the movie check or My media adding a screen a few seconds after the start):
       the screen you were on in it stays picked and lit.  Before, the highlight went and the next ▲ ▼ counted
       from a place that had moved, so presses seemed not to register. */
    var navOpen = document.body.classList.contains('nav-open'), was = navOpen && tabs ? tabs[tabSel] : null;
    tabs = home() === 'live' ? ['live', 'guide'] : channelsInMenu() ? ['guide', 'live'] : ['guide'];
    // Movies on now (onnow.js): in the menu while a TMDB token is saved and movie details are on.
    if (typeof Movies !== 'undefined' && Movies.on()) tabs.push('onnow');
    // Sports (sportshub.js): scores and your channels for today's games, unless turned off in Settings > Sports.
    if (typeof SportsHub !== 'undefined' && Store.settings.sportsTab !== false) tabs.push('sports');
    // Radio (radio.js, discussion #621): while a playlist has radio stations and they have a screen of their own.
    if (typeof Radio !== 'undefined' && L.radioApart && L.radioGroups().length) tabs.push('radio');
    // Movies and Shows: an Xtream login's, or an M3U list's own (Vod.m3u: kept by the network helper);
    // several playlists on: any of them (Vod.offered).
    var vk = Vod.offered();
    if (vk.indexOf('movie') >= 0) tabs.push('movies');
    if (vk.indexOf('series') >= 0) tabs.push('shows');
    // My media: in the menu once a media source is added (Settings > My media is the way in before that).
    if (typeof MediaStore !== 'undefined' && MediaStore.sources().length) tabs.push('media');
    // Plex (plexview.js): once a server and a library are added in Settings > Plex, never before.
    if (typeof Plex !== 'undefined' && Plex.added()) tabs.push('plex');
    // Jellyfin (the same screens, jellyfin.js): once a server and a library are added in Settings > Jellyfin.
    if (typeof Jellyfin !== 'undefined' && Jellyfin.added()) tabs.push('jellyfin');
    // Recordings (recordings.js): once a USB drive is in the TV, or something's been recorded.
    if (typeof Record !== 'undefined' && Record.shown()) tabs.push('recordings');
    tabs.push('search', 'editor', 'settings');
    // Test builds: Report a problem one press away (it also stays in Settings > System).
    if (/alpha|beta/i.test(TIVIBRO_VERSION) || Store.settings.reportInMenu) tabs.push('report');
    /* Profiles (profiles.js): the one in use at the top, OK there for Who's watching; a Kids profile only has the
       screens picked for it, never Settings, Edit on phone or Report a problem. */
    if (typeof Profiles !== 'undefined' && Profiles.on()) {
      tabs = tabs.filter(function (t) { return Profiles.tabOk(t) && !(Profiles.kids() && (t === 'editor' || t === 'settings' || t === 'report' || t === 'onnow' || t === 'sports' || t === 'recordings')); });
      tabs.unshift('who');
    }
    var nav = document.querySelector('.tabs'), sec = '';
    nav.innerHTML = '';
    // A long menu (many screens added) draws its rows a little shorter, so it still fits the screen.
    $('sidenav').classList.toggle('dense', tabs.length > 10);
    tabs.forEach(function (t) {
      // A heading before each part of the menu: Watch, Library, More (a short line while the menu is closed).
      var part = NAV_PART[t] || 'watch';
      if (part !== sec) { sec = part; nav.appendChild(U.el('div', 'navsec', NAV_PART_LABEL[part]())); }
      var s = U.el('div', 'tab' + (t === tab ? ' on' : '')); s.setAttribute('data-tab', t);
      if (t === 'who') {
        // The profile in use: its initial in its colour, and its name.
        var pr = Profiles.current(), face = U.el('span', 'ico who-mini', String(pr.name || '?').charAt(0).toUpperCase());
        face.style.background = pr.colour; s.appendChild(face);
        s.appendChild(U.el('span', 'lbl', RAW(pr.name)));
      } else {
        s.innerHTML = '<svg viewBox="0 0 24 24" class="ico">' + ICONS[t] + '</svg>';
        s.appendChild(U.el('span', 'lbl', T(TAB_LABELS[t])));
        s.appendChild(U.el('span', 'nbadge'));   // filled by navBadges() when the menu opens
      }
      s.addEventListener('click', function () { closeNav(); if (full) exitFull(true); UI.close(); if (t === 'who') Profiles.choose(); else if (t === 'editor') WebEdit.showJoin(); else if (t === 'report') Diag.openReport(); else switchTab(t); });
      s.addEventListener('mousemove', function () { if (UI.pointer && !document.body.classList.contains('nav-open') && !full) openNavFromPointer(); });
      nav.appendChild(s);
    });
    setTimeout(navScroll, 0);
    if (navOpen) { var at = was ? tabs.indexOf(was) : -1; tabSel = at >= 0 ? at : Math.min(tabSel, tabs.length - 1); var els = nav.children; if (els[tabSel]) els[tabSel].classList.add('focus'); }
    if (tabs.indexOf(tab) < 0 && tab !== 'live' && ready()) switchTab(home());
  }
  function ready() { return !!chansVL; }
  // Pointer near the menu: expand it so the labels show; it closes when the pointer leaves.
  var navPointerT = 0;
  function openNavFromPointer() {
    document.body.classList.add('nav-open', 'nav-peek');
    clearTimeout(navPointerT);
  }
  document.getElementById('sidenav').addEventListener('mouseleave', function () {
    if (!document.body.classList.contains('nav-peek')) return;
    navPointerT = setTimeout(function () { document.body.classList.remove('nav-open', 'nav-peek'); }, 250);
  });

  /* ---------- rows ---------- */
  // A playlist's heading (several playlists on, Library.groups(true)): its name, never focused.
  function renderGroup(row, g) {
    if (!row._n) {
      row._n = U.el('span', 'name'); row._t = U.el('span', 'tag');
      var box = U.el('div', 'txt'); box.appendChild(row._n);
      row.appendChild(box); row.appendChild(row._t);
    }
    row.classList.toggle('ghead', !!g.head);
    row._n.textContent = g.name;
    if (g.head) { row._t.textContent = ''; row.classList.remove('hid'); return; }
    row._t.textContent = g.hidden ? 'hidden' : g.blocked ? 'locked' : (g.count != null ? String(g.count) : '');
    row.classList.toggle('hid', !!g.hidden);
  }

  // Logo choice (Settings > Appearance): the playlist's logo or the guide's, falling back to the other,
  // and the logo library (logos.js) for channels with neither, or for every channel it knows.
  /* Bumped when the logo settings change (logosChanged): a row keeps the logo it drew while the address is the same,
     and a logo that failed and stands in from the library (logoFailed) has the same address, so the rows look
     at this too, or a new library style never reached them. */
  var logoRev = 0;
  function logosChanged() { logoRev++; refreshLists(true); }      // the guide draws its rows again as it shows (and now, if it's showing)
  function ownLogo(c) { var g = Epg.icon(Epg.epgId(c)); return Store.settings.logoPref === 'guide' ? (g || c.logo) : (c.logo || g); }
  function firstLogo(c) {
    var mine = c && L.customLogo ? L.customLogo(c.k) : '';      // your own, set in the phone app or the web editor
    if (mine) return mine;
    var lib = Logos.mode();
    if (lib === 'all') return Logos.url(c) || ownLogo(c);
    return ownLogo(c) || (lib === 'fill' ? Logos.url(c) : '');
  }
  /* The logo a channel shows: the first of yours, the playlist's, the guide's and the library's (in the order the
     settings say), past any that didn't load lately (deadLogo), then the library's other projects' (Logos.urls). */
  var deadLogos = {}, DEAD_MS = 15 * 60e3;
  function deadLogo(u) { return !!(u && deadLogos[u] && Date.now() - deadLogos[u] < DEAD_MS); }
  function logoOf(c) {
    var lg = firstLogo(c);
    if (!deadLogo(lg)) return lg;
    var alts = Logos.mode() !== 'off' ? [Logos.url(c), ownLogo(c)].concat(Logos.urls ? Logos.urls(c) : []) : [ownLogo(c)];
    for (var i = 0; i < alts.length; i++) if (alts[i] && !deadLogo(alts[i])) return alts[i];
    return '';
  }
  // A logo that fails to load: try the helper, then the library's logo, then hide it.  A hidden one is asked
  // for once more a minute later: a logo host that said "too many requests" (HTTP 429) usually answers by then,
  // and the helper paces its images meanwhile (service/pace.js).
  var viaHelper = {};    // a logo that failed straight and was asked through the helper: its helper address, for next time
  /* Hosts whose logos had to come through the helper (a host saying "too many requests" to the TV, discussion #248),
     kept between starts: their logos go through the helper from the start, which keeps them on the TV
     (service/imgcache.js), so they don't wait to fail first.  Forgotten after a week without one. */
  var HOSTS = 'tivibro.logoHosts', helpedHosts = (function () { try { return JSON.parse(localStorage.getItem(HOSTS) || '{}') || {}; } catch (e) { return {}; } })();
  function hostOf(u) { var m = /^https?:\/\/([^/?#]+)/i.exec(String(u || '')); return m ? m[1].toLowerCase() : ''; }
  function helpHost(u) {
    var h = hostOf(u); if (!h) return;
    var now = Date.now();
    if (helpedHosts[h] && now - helpedHosts[h] < 864e5) return;      // written at most once a day per host
    helpedHosts[h] = now;
    Object.keys(helpedHosts).forEach(function (k) { if (now - helpedHosts[k] > 7 * 864e5) delete helpedHosts[k]; });
    try { localStorage.setItem(HOSTS, JSON.stringify(helpedHosts)); } catch (e) {}
  }
  function plainSrc(lg) {
    if (viaHelper[lg]) return viaHelper[lg];
    var h = /^https:/i.test(lg) ? hostOf(lg) : '';
    if (h && helpedHosts[h] && Net.port) { var w = Net.wrap(lg, { always: true }); if (w !== lg) return (viaHelper[lg] = w); }
    return lg;
  }
  // A logo's own address from the one an image was given (through the helper, or a copy in memory).
  function origOf(src) {
    var k;
    for (k in viaHelper) if (viaHelper[k] === src) return k;
    for (k in keptBlob) if (keptBlob[k] === src) { for (var o in viaHelper) if (viaHelper[o] === k) return o; return k; }
    return src;
  }
  // The address to show a logo from: its kept copy in memory when there is one (keepLogo), else its own.
  function logoSrc(lg) { var s = plainSrc(lg); return keptBlob[s] || s; }
  if (typeof Net !== 'undefined' && Net.onRestart) Net.onRestart(function () { viaHelper = {}; });   // a new helper, new addresses
  function logoFailed(img, c) {
    var was = img.src;
    if (Net.retryImage(img)) { if (img.src !== was) { viaHelper[was] = img.src; helpHost(was); } return; }
    // Not even through the helper: that address is set aside a while, and the next logo for the channel is tried.
    deadLogos[origOf(was)] = Date.now();
    var alt = c ? logoOf(c) : '';
    if (alt && img._alt !== alt && img.src !== alt && img.src !== logoSrc(alt)) { img._alt = alt; img.src = logoSrc(alt); return; }
    img.style.visibility = 'hidden';
    var src = img.src;
    if (!src || img._again === src) return;
    img._again = src;
    setTimeout(function () {
      if (img.src !== src || img.style.visibility !== 'hidden') return;   // the row shows another channel now
      // '' (not 'visible'): back to the row's own, so it stays hidden with the rest of the screen in fullscreen.
      // 'visible' drew the retried logos over the video, on their own (a column of logos over the picture).
      img.style.visibility = '';
      img.removeAttribute('src');
      img.src = src;
    }, 60000);
  }

  /* Logos shown lately, kept in memory (issue #241).  The channel list and the guide reuse their rows, so a group
     switch gives each row another logo; once no row showed a logo, the TV let it go, and showing it again fetched it
     again (a few hundred ms each on a C2, even from hosts that allow hours of caching), so a group's logos came in
     one by one every time.  Each logo that loads is held by an Image kept here, the newest LOGO_KEEP of them (fewer
     on TVs short of memory: kept logos are small files, the TV drops their pictures when they're off screen). */
  /* Still not instant on alpha 261 with the playlist's logos, and fine with the guide's: a kept Image only helps when
     the logo's host lets the TV reuse it.  A host that says no-cache (many providers' panels do) is asked again each
     time a row shows the logo, kept or not.  So a logo that loaded is also read once through the helper into memory
     (a blob: address, keptBlob), and rows show that copy from then on, without asking the host.  Logos over
     BLOB_MAX stay as they are. */
  var keptLogos = {}, keptOrder = [], keptBlob = {}, BLOB_MAX = 300 * 1024;
  function keepLogo(src) {
    if (!src || /^(data|blob):/.test(src)) return;
    var max = Player.memSafe ? 300 : 900;
    if (keptLogos[src]) { var i = keptOrder.indexOf(src); if (i >= 0) keptOrder.splice(i, 1); keptOrder.push(src); return; }
    var im = new Image(); im.decoding = 'async'; im.src = src;
    keptLogos[src] = im; keptOrder.push(src);
    copyLogo(src);
    while (keptOrder.length > max) forgetLogo(keptOrder.shift());
  }
  // The logo's bytes in memory, read through the helper (it answers any host, with CORS), as a blob: address.
  function copyLogo(src) {
    // Not on TVs short of memory (1 GB): there the Image alone, as before.
    if (Player.memSafe || typeof fetch === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL || !Net.port) return;
    var mine = 'http://127.0.0.1:' + Net.port + '/', via = src.indexOf(mine) === 0 ? src : Net.wrap(src, { always: true });
    if (via.indexOf(mine) !== 0) return;
    fetch(via).then(function (r) {
      if (!r.ok || !/^image\//i.test(r.headers.get('content-type') || '')) return null;
      return r.blob();
    }).then(function (b) {
      if (!b || b.size > BLOB_MAX || !keptLogos[src] || keptBlob[src]) return;
      keptBlob[src] = URL.createObjectURL(b);
      keptLogos[src] = true;          // the copy holds it now, not the Image
    }).catch(function () {});
  }
  function forgetLogo(src) {
    if (keptBlob[src]) { try { URL.revokeObjectURL(keptBlob[src]); } catch (e) {} delete keptBlob[src]; }
    delete keptLogos[src];
  }

  /* Logos ready before they're needed (issue #241, on alpha 257: logos came at once on a group seen before, but a
     group seen for the first time still filled in one by one, 300 to 800 ms).  While the remote rests on a group in
     the list, that group's first screenful and the groups either side of it are fetched and kept (keepLogo), so
     the next group opened, or one step further, has its logos already.  list: the group list's items, i: the one
     focused. */
  var WARM_ROWS = 14;
  function warmGroup(gid) {
    if (!gid) return;
    var chans; try { chans = L.channels(gid) || []; } catch (e) { return; }
    for (var k = 0; k < chans.length && k < WARM_ROWS; k++) { var lg = logoOf(chans[k]); if (lg) keepLogo(plainSrc(lg)); }
  }
  var warmDeb = U.debounce(function (list, i) {
    [i, i + 1, i - 1].forEach(function (j) { var g = list && list[j]; if (g && !g.head) warmGroup(g.id); });
  }, 150);
  function warmAround(list, i) { warmDeb(list, i); }

  /* When a recent channel was last watched, in words: "just now", "12 min ago", "3 hours ago", "Yesterday", "Monday".
     And its time this week ("4 h 10 min this week").  For Recent's rows, the strip while watching and its info. */
  function agoText(t) {
    if (!t) return '';
    var m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return T('just now');
    if (m < 60) return T('{n} min ago', { n: m });
    var h = Math.round(m / 60), d0 = new Date(); d0.setHours(0, 0, 0, 0);
    if (t >= d0.getTime()) return h === 1 ? T('an hour ago') : T('{n} hours ago', { n: h });
    if (t >= d0.getTime() - 864e5) return T('Yesterday');
    return new Date(t).toLocaleDateString(U.tvLocale ? U.tvLocale() : undefined, { weekday: 'long' });
  }
  function weekText(sec) { var m = Math.round(sec / 60); return m > 0 ? T('{x} this week', { x: U.runtime(m) }) : ''; }
  // Only what changed: writing the same words again still makes the TV lay the row out again.
  function txt(el, s) { s = s == null ? '' : String(s); if (el.textContent !== s) el.textContent = s; }
  /* Draws one row of the Channels list: number, logo, name, what's on now with its progress, and the marks (favorite,
     catch-up, recording, playing).  Reuses the row's elements. */
  function renderChan(row, c) {
    if (!row._n) {
      row._num = U.el('span', 'num'); row._img = U.el('img', 'logo');
      row._img.decoding = 'async';
      row._img.onerror = function () { logoFailed(this, row._c); };
      row._img.onload = function () { keepLogo(this.src); };
      var box = U.el('div', 'txt');
      row._n = U.el('span', 'name'); row._s = U.el('span', 'sub'); row._p = U.el('div', 'pbar'); row._pi = U.el('i');
      row._p.appendChild(row._pi);
      box.appendChild(row._n); box.appendChild(row._s); box.appendChild(row._p);
      row._t = U.el('span', 'tag'); row._q = U.el('span', 'qtag');
      row._d = U.el('span', 'deadtag'); row._d.style.display = 'none';
      row._r = U.el('span', 'rwhen'); row._r.style.display = 'none';
      row.appendChild(row._num); row.appendChild(row._img); row.appendChild(box); row.appendChild(row._d); row.appendChild(row._r); row.appendChild(row._q); row.appendChild(row._t);
      row.appendChild(U.el('span', 'vbox'));
    }
    var showNum = Store.settings.showNumbers;
    txt(row._num, showNum ? c.num : ''); chanNumLen(row._num);
    row._num.style.display = showNum ? '' : 'none';
    row._c = c;
    var lg = logoOf(c);
    if (row._logo !== lg + '#' + logoRev) {
      row._logo = lg + '#' + logoRev; row._img._alt = '';
      row._img.style.visibility = lg ? '' : 'hidden';
      if (lg) { var ls = logoSrc(lg); row._img.decoding = /^blob:/.test(ls) ? 'sync' : 'async'; row._img.removeAttribute('src'); row._img.src = ls; } else row._img.removeAttribute('src');   // a copy in memory: drawn with the row
    }
    var locked = !Parental.blockedOk(c);
    txt(row._n, L.name(c));
    var nn = locked ? null : Epg.nowNext(c);
    if (locked) { txt(row._s, 'Locked'); row._p.style.display = 'none'; }
    else if (nn && nn.now) {
      // What's on, and until when ("World Tonight  ·  until 9:00pm") while it's on.
      txt(row._s, nn.now.up || nn.now.ended ? nn.now.t : nn.now.t + '  ·  ' + T('until {x}', { x: U.hhmm(nn.now.e) }));
      var w = Math.round(100 * (Date.now() - nn.now.s) / (nn.now.e - nn.now.s)) + '%'; if (row._pi.style.width !== w) row._pi.style.width = w;
      row._p.style.display = nn.now.up || nn.now.ended ? 'none' : '';
    } else { txt(row._s, nn ? '' : ' '); row._p.style.display = 'none'; }
    var qt = L.versionTag(c);
    if (row._qt !== qt) { row._qt = qt; row._q.textContent = qt; row._q.style.display = qt ? '' : 'none'; }
    // Its last tries failed while other channels play (issue #37); gone once it plays again.
    var dead = typeof DeadList !== 'undefined' && DeadList.marked(c) ? T('didn\'t play the last 2 times') : '';     // the text, not a yes: the row outlives a change of language
    if (row._dd !== dead) { row._dd = dead; row._d.textContent = dead; row._d.style.display = dead ? '' : 'none'; }
    // In Recent on the Channels screen: when it was last watched, and Pinned (its time this week is in the info beside).
    var inRecent = this === chansVL && curGroup === L.RECENT, ri = inRecent ? L.recentInfo(c.k) : null;
    var rw = ri ? (playing && playing.k === c.k ? T('Watching now') : agoText(ri.at)) : '';
    if (row._rw !== rw) { row._rw = rw; row._r.textContent = rw; row._r.style.display = rw ? '' : 'none'; }
    var tags = [];
    if (ri && ri.pinned) tags.push(T('Pinned'));
    if (L.isFav(c.k)) tags.push('★');
    if (c.arch && Store.settings.showCatchupMark !== false) tags.push('↺');
    if (L.isBlocked(c)) tags.push('lock');
    if (L.isNew(c)) tags.push('NEW');
    txt(row._t, tags.join(' '));
    row.classList.toggle('playing', !!(playing && playing.k === c.k));
    row.classList.toggle('hid', !!Store.edits.hiddenChannels[c.k]);
    row.classList.toggle('picked', !!(pick && pick.has(c.k)));
    row.classList.toggle('moving', moving === c.k);
    row.classList.toggle('vis', !!lvis);
    row.classList.toggle('vis-off', !!lvis && !lvis.on[c.k]);
  }

  /* ---------- live view ---------- */
  function init() {
    groupsVL = new VList($('groupList'), { render: renderGroup, onSel: onGroupSel, empty: 'No groups', visible: 11,
      onHover: function () { if (zone !== 'groups') setZone('groups'); }, onClick: function () { UI.press('ok'); } });
    chansVL = new VList($('chanList'), { render: renderChan, onSel: onChanSel, empty: EMPTY, visible: 11,
      onHover: function () { if (zone !== 'channels') setZone('channels'); }, onClick: function () { UI.press('ok'); } });
    ovVL = new VList($('ovList'), { render: renderChan, empty: 'No channels', visible: 11, onClick: function () { UI.press('ok'); } });
    ovVL.setActive(true);
    // The group bar (Channels screen layout "bar"): clicking a neighbour's name steps to it.
    $('groupBar').querySelector('.gb-prev').addEventListener('click', function () { barStep(-1); });
    $('groupBar').querySelector('.gb-next').addEventListener('click', function () { barStep(1); });
    Player.bind(video);
    Player.on('state', onPlayerState);
    Player.on('state', function (st) { if (st === 'playing') autoSubs(); });
    Player.on('stats', onStats);
    Player.on('notice', function (m) { if (m) U.toast(m, m.length > 40 ? 6000 : 0); });
    Player.on('trouble', function () { downSoon(); });
    Player.on('nobuffer', noBuffer);
    liftSubtitles();
    // Magic Remote in fullscreen: moving the pointer shows the info panel and its button legend,
    // clicking the picture shows or hides it.
    stage.addEventListener('click', function () { if (!full) { if (pipFull()) return; if (playing && mode === 'live') goFull(); return; } var o = $('osd'); if (o.classList.contains('hidden')) osd(true); else o.classList.add('hidden'); });
    document.addEventListener('mousemove', U.debounce(function () { if (full && UI.pointer && !overlay) osd(true); }, 120));
    // Subtitles on automatically when a stream brings them (Settings > Audio and subtitles), in the chosen language,
    // until the viewer picks in the Subtitles menu: a reconnect's tracks then keep that choice, Off too.
    // Tracks read from MKV and MP4 files (_embedded) are turned on by their reader (embedsubs.js),
    // which also undoes the browser's own pick.
    if (video.textTracks && video.textTracks.addEventListener) video.textTracks.addEventListener('addtrack', function (e) {
      var t = e.track, on = !!(t && !t._embedded && Subs.autoOn(t, video));
      if (t && !t._embedded) trackSeen(t, on);
      if (on) setTimeout(function () { if (!video._subsChoice && subtitleTracks().every(function (x) { return x.mode !== 'showing'; })) t.mode = 'showing'; }, 0);
    });
    Epg.onUpdate(function (k) {
      if (!k) { chansVL.refresh(); if (overlay) ovVL.refresh(); if (tab === 'guide') Guide.draw(); updateInfo(); return; }
      var hit = function (c) { return c && Epg.keyOf(c) === k; };
      chansVL.refreshWhere(hit);
      if (overlay) ovVL.refreshWhere(hit);
      var cur = chansVL.current();
      if (cur && hit(cur)) updateInfo();
      if (playing && hit(playing) && mode === 'live') osd(false);
      if (tab === 'guide') Guide.rowUpdated(k);
    });
    // A channel gets or loses the "not playing lately" mark (deadlist.js): its rows, wherever they show.
    if (typeof DeadList !== 'undefined' && DeadList.onChange) DeadList.onChange(function (k) {
      var hit = function (c) { return c && c.k === k; };
      chansVL.refreshWhere(hit);
      if (overlay) ovVL.refreshWhere(hit);
      if (tab === 'guide') Guide.draw();
    });
    setInterval(function () { if (tab === 'live' && !full) chansVL.refresh(); }, 60000);
    setInterval(idleWatch, 60000);
    incognitoMark();
    setInterval(heartbeat, 5000);
    setInterval(function () {
      if (!full) return;
      slowAsk();
      if (mode !== 'live' && !$('osd').classList.contains('hidden')) osd(false);
      if (mode === 'catchup' && cu) cuTick();
    }, 1000);
    applyLook();
  }

  /* Nobody watching (Settings > Playback > Stop playback when nobody is watching, idleStop hours): after that long
     without a button pressed on the remote or in the phone app (Burnin.last, which both reach), Still watching?, and
     a minute without an answer stops playback.  Frees the provider's connection and spares the screen; recordings are
     the helper's and carry on. */
  var idleAsking = false, IDLE_ANSWER = 60000;
  function idleWatch() {
    var h = +Store.settings.idleStop || 0, last = typeof Burnin !== 'undefined' && Burnin.last ? Burnin.last : UI.lastInput;
    if (!h || idleAsking || !(playing || vod) || Player.state === 'idle' || Player.paused) return;
    if (Date.now() - Math.max(last || 0, UI.lastInput || 0) < h * 3600e3) return;
    idleAsking = true;
    var asked = Date.now(), answered = false;
    Log.info('player', 'Nobody pressed a button for ' + h + ' h: asking if anyone is still watching');
    UI.menu(T('Still watching?'), [{ label: T('Keep watching'), current: true, action: function () { answered = true; } }], function () { answered = true; },
      { sub: T('Playback stops in a minute if nobody answers.') });
    setTimeout(function () {
      idleAsking = false;
      if (answered || (typeof Burnin !== 'undefined' && Burnin.last > asked)) return;
      UI.close();
      stopAll();
      Log.info('player', 'Stopped: nobody was watching');
      U.toast(T('Stopped after {n} hours with no button pressed.  Pick a channel to watch again.', { n: h }), 20000, { big: true });
    }, IDLE_ANSWER);
  }
  /* Incognito (Settings > Playback): a small mark by the clock while it's on, so nobody forgets it is. */
  function incognitoMark() {
    var on = !!(Store.incognito && Store.incognito()), el = document.getElementById('incog');
    if (!on) { if (el) el.remove(); return; }
    if (el) return;
    el = U.el('div', 'incog', T('Incognito')); el.id = 'incog';
    document.body.appendChild(el);
  }

  /* Full themes: every colour from one palette (Settings > Appearance > Theme).  '' is "Your own mix", the
     Background (app.css body.theme-*) and Accent settings.  Colours from each theme's published palette. */
  var V = ['ink', 'panel', 'raised', 'line', 'text', 'muted', 'dim', 'accent', 'accent2', 'warn', 'air', 'ok', 'side'];
  var PALETTES = {
    mono:       ['#000000', '#0e0e0e', '#1c1c1c', '#3a3a3a', '#ffffff', '#c4c4c4', '#8a8a8a', '#ffffff', '#d6d6d6', '#e6e6e6', '#ffffff', '#d6d6d6', '#000000'],
    // Crisp darks: near-black grounds, bright text and one clear accent.
    graphite:   ['#0a0a0c', '#141417', '#1f1f24', '#2e2e35', '#f5f5f7', '#c7c7cc', '#8e8e93', '#0a84ff', '#64d2ff', '#ffd60a', '#ff453a', '#30d158', '#000000'],
    github:     ['#0d1117', '#161b22', '#21262d', '#30363d', '#f0f6fc', '#c9d1d9', '#8b949e', '#2f81f7', '#79c0ff', '#d29922', '#f85149', '#3fb950', '#010409'],
    ayu:        ['#0b0e14', '#11151c', '#191e28', '#262c38', '#e6e1cf', '#b3b1ad', '#6c7380', '#e6b450', '#39bae6', '#ffb454', '#f07178', '#aad94c', '#05070a'],
    tokyo:      ['#1a1b26', '#1f2335', '#292e42', '#3b4261', '#c0caf5', '#a9b1d6', '#565f89', '#7aa2f7', '#7dcfff', '#e0af68', '#f7768e', '#9ece6a', '#16161e'],
    dracula:    ['#282a36', '#303341', '#44475a', '#525670', '#f8f8f2', '#c5c8de', '#6272a4', '#bd93f9', '#ff79c6', '#f1fa8c', '#ff5555', '#50fa7b', '#21222c'],
    nord:       ['#2e3440', '#3b4252', '#434c5e', '#4c566a', '#eceff4', '#d8dee9', '#7b88a1', '#88c0d0', '#81a1c1', '#ebcb8b', '#bf616a', '#a3be8c', '#272c36'],
    gruvbox:    ['#282828', '#32302f', '#3c3836', '#504945', '#ebdbb2', '#bdae93', '#7c6f64', '#fabd2f', '#fe8019', '#fe8019', '#fb4934', '#b8bb26', '#1d2021'],
    catppuccin: ['#1e1e2e', '#262637', '#313244', '#45475a', '#cdd6f4', '#a6adc8', '#6c7086', '#cba6f7', '#89b4fa', '#f9e2af', '#f38ba8', '#a6e3a1', '#181825'],
    solarized:  ['#002b36', '#073642', '#0b4250', '#2a5561', '#eee8d5', '#93a1a1', '#657b83', '#268bd2', '#2aa198', '#b58900', '#dc322f', '#859900', '#00212b'],
    onedark:    ['#282c34', '#2c313a', '#353b45', '#3e4451', '#dcdfe4', '#abb2bf', '#5c6370', '#61afef', '#56b6c2', '#e5c07b', '#e06c75', '#98c379', '#21252b'],
    rosepine:   ['#191724', '#1f1d2e', '#26233a', '#403d52', '#e0def4', '#908caa', '#6e6a86', '#c4a7e7', '#ebbcba', '#f6c177', '#eb6f92', '#9ccfd8', '#13111e'],
    everforest: ['#2d353b', '#343f44', '#3d484d', '#475258', '#d3c6aa', '#9da9a0', '#7a8478', '#a7c080', '#83c092', '#dbbc7f', '#e67e80', '#a7c080', '#272e33'],
    kanagawa:   ['#1f1f28', '#2a2a37', '#363646', '#54546d', '#dcd7ba', '#c8c093', '#727169', '#7e9cd8', '#7fb4ca', '#e6c384', '#ff5d62', '#98bb6c', '#16161d'],
    monokai:    ['#272822', '#2f302a', '#3e3d32', '#49483e', '#f8f8f2', '#cfcfc2', '#75715e', '#a6e22e', '#66d9ef', '#e6db74', '#f92672', '#a6e22e', '#1e1f1c'],
    // TiviBro's own darks: a ground in one hue, a clear focus colour and a second accent that sits apart from it.
    cinema:     ['#0c0a0a', '#171313', '#231c1b', '#3a2e2c', '#f4ece4', '#bfae9f', '#8f8073', '#e3b24f', '#e07a5f', '#f0a43a', '#e5484d', '#6fcf97', '#080606'],
    aurora:     ['#071417', '#0c1f24', '#132c33', '#1f4049', '#e6f6f4', '#96bfbb', '#6c928f', '#4fe3b0', '#9d8cff', '#f2c14e', '#ff6b7a', '#7cc6ff', '#041012'],
    synthwave:  ['#120a24', '#1b1033', '#261747', '#3a2463', '#f5eaff', '#bba6db', '#8a74ad', '#ff4fa3', '#2de2e6', '#ffd166', '#ff5470', '#6bf2a6', '#0c061a'],
    ember:      ['#121010', '#1c1817', '#282220', '#3d3330', '#f2ebe6', '#b8aaa2', '#8a7c74', '#ff7a3d', '#ffb35c', '#ffc857', '#ff4d4d', '#7bd88f', '#0b0909'],
    arctic:     ['#0b1220', '#121b2c', '#1a263b', '#2a3a54', '#eef4fb', '#a3b6cc', '#74869e', '#8fd3ff', '#c9b8ff', '#f4c97a', '#ff7b8a', '#8ee6c0', '#070c16'],
    steel:      ['#121417', '#1a1d21', '#24282d', '#353a41', '#eceff2', '#a9b0b8', '#7c838d', '#ff9f1c', '#4cc9f0', '#ffd60a', '#ef476f', '#06d6a0', '#0c0e10'],
    crimson:    ['#140a0c', '#1f1013', '#2c171b', '#45242a', '#f6eaec', '#c9a7ad', '#977a80', '#ff5c77', '#ffb4a2', '#ffc857', '#ff3b3b', '#7bd88f', '#0d0608'],
    abyss:      ['#000000', '#0a0f10', '#121a1c', '#1f2c2f', '#f0fbfa', '#9cc4c0', '#6d928e', '#2ee6c9', '#5ab0ff', '#ffcf5c', '#ff5c74', '#2ee6c9', '#000000'],
    /* Streaming looks: the colours of well-known streaming apps (their published brand colours for the accent, their
       apps' own dark grounds), under names of TiviBro's own. */
    binge:      ['#141414', '#181818', '#232323', '#333333', '#ffffff', '#b3b3b3', '#808080', '#e50914', '#f5f5f1', '#f5c518', '#e50914', '#46d369', '#000000'],
    limestream: ['#0b0c0f', '#16181d', '#1f2229', '#2c3039', '#ffffff', '#b8bcc6', '#7f8591', '#1ce783', '#3ddbd9', '#ffd166', '#ff5a5f', '#1ce783', '#040405'],
    castle:     ['#0f1014', '#1a1d29', '#252833', '#31343e', '#f9f9f9', '#cacaca', '#8f9098', '#0063e5', '#bcefff', '#f9d64a', '#ff4d6a', '#5fd38d', '#040714'],
    river:      ['#0f171e', '#1a242f', '#232f3e', '#37475a', '#ffffff', '#aab7b8', '#79838d', '#00a8e1', '#0779ff', '#ff9900', '#ff4d4f', '#4cc35e', '#0a1016'],
    ultra:      ['#000000', '#0b0d1a', '#141833', '#222a52', '#ffffff', '#b6bccf', '#7c84a0', '#002be7', '#6a7dff', '#ffcb3d', '#ff3d57', '#2fd58a', '#000000'],
    tube:       ['#0f0f0f', '#1f1f1f', '#272727', '#3f3f3f', '#f1f1f1', '#aaaaaa', '#717171', '#ff0000', '#3ea6ff', '#ffd400', '#ff0000', '#2ba640', '#0a0a0a'],
    plumage:    ['#000000', '#0d0d0d', '#1a1a1a', '#2b2b2b', '#ffffff', '#bdbdbd', '#858585', '#ffc829', '#00a1df', '#ff6a08', '#f5003a', '#00ab49', '#000000'],
    summit:     ['#0b1020', '#111a30', '#19243f', '#2a3756', '#ffffff', '#b5bfd6', '#7d88a6', '#0064ff', '#3fb9ff', '#ffc940', '#ff4d5e', '#36d399', '#070b16'],
    crunch:     ['#000000', '#141519', '#23252b', '#3a3d45', '#ffffff', '#a0a0a0', '#757575', '#f47521', '#2abdbb', '#fab818', '#ff4d4d', '#3bc380', '#000000'],
    popcorn:    ['#0d001e', '#170331', '#220845', '#36145f', '#ffffff', '#c4b5e0', '#8c7aad', '#ffff13', '#7408ff', '#ffd21f', '#ff4f7b', '#3ef3a1', '#08000f'],
    // Terminal: green phosphor on black, with a few extras in app.css (body.pal-terminal).
    terminal:   ['#000000', '#03120a', '#062414', '#0e3a20', '#4dff88', '#2fd16a', '#1d8a46', '#39ff7a', '#00e5ff', '#ffcc33', '#ff4d6d', '#39ff7a', '#000000'],
    // More darks: each a near-black ground in one hue with one clear focus colour.
    obsidian:   ['#0b0b10', '#14141c', '#1e1e29', '#2f2f3d', '#f3f2fa', '#b9b6cc', '#85829a', '#a78bfa', '#f0abfc', '#fbbf24', '#f87171', '#4ade80', '#07070b'],
    deepsea:    ['#06121c', '#0b1c2a', '#12283a', '#1f3d54', '#e8f3fb', '#9cb8cc', '#6d889c', '#ff8a65', '#4dd0e1', '#ffd54f', '#ff5252', '#69f0ae', '#040d15'],
    pine:       ['#0c1410', '#131e18', '#1b2a22', '#2a4033', '#eaf5ee', '#a3bfae', '#74907f', '#6ee7b7', '#fcd34d', '#fbbf24', '#f87171', '#86efac', '#08100c'],
    copper:     ['#14100d', '#1e1814', '#2a211b', '#40332a', '#f6eee7', '#c4b1a2', '#918072', '#e8955a', '#7fc8f8', '#f5c26b', '#ef5b5b', '#8bd17c', '#0f0c09'],
    goldnight:  ['#080c1a', '#0f1526', '#172036', '#26334f', '#edf1fb', '#a7b3cf', '#76829f', '#ffc857', '#7aa2ff', '#ffb347', '#ff6b6b', '#5ee6a8', '#050812'],
    /* Lights: a pale ground, white cards and dark text.  body.pal-light (applyLook) turns the see-through white
       shades meant for dark grounds into dark ones and keeps what sits over the video dark. */
    paper:      ['#f6f4ef', '#ffffff', '#ebe7df', '#d9d3c7', '#1d1a16', '#57504a', '#7a7269', '#2563eb', '#c2410c', '#a16207', '#dc2626', '#15803d', '#ede9e1'],
    daylight:   ['#f2f4f8', '#ffffff', '#e3e8f0', '#cfd6e2', '#111827', '#4b5563', '#6b7280', '#0d6efd', '#7c3aed', '#b45309', '#dc2626', '#15803d', '#e6eaf1'],
    mint:       ['#eff7f4', '#ffffff', '#dcefe8', '#c3ded3', '#0f2a22', '#3f5f55', '#62807a', '#0f9d78', '#2563eb', '#b45309', '#d64545', '#15803d', '#e2f0ea'],
    sand:       ['#f7f1e8', '#fffbf5', '#eee4d6', '#ddcfbc', '#2a2118', '#5e5143', '#837463', '#c2552d', '#0f766e', '#a16207', '#c53030', '#3f7d20', '#efe6d8'],
    lavender:   ['#f4f2fb', '#ffffff', '#e7e3f5', '#d4cdec', '#1e1838', '#544c73', '#766f93', '#6d28d9', '#db2777', '#b45309', '#dc2626', '#15803d', '#ebe8f7']
  };
  var PALETTE_NAMES = { mono: 'Black and white', tokyo: 'Tokyo Night', dracula: 'Dracula', nord: 'Nord', gruvbox: 'Gruvbox', catppuccin: 'Catppuccin Mocha', solarized: 'Solarized Dark',
    onedark: 'One Dark', rosepine: 'Rosé Pine', everforest: 'Everforest', kanagawa: 'Kanagawa', monokai: 'Monokai',
    graphite: 'Graphite', github: 'GitHub Dark', ayu: 'Ayu Dark', terminal: 'Terminal',
    cinema: 'Cinema', aurora: 'Aurora', synthwave: 'Synthwave', ember: 'Ember', arctic: 'Arctic', steel: 'Steel', crimson: 'Crimson', abyss: 'Abyss (OLED)',
    binge: 'Binge Red', limestream: 'Lime Stream', castle: 'Castle Night', river: 'River Blue', ultra: 'Ultra Blue', tube: 'Tube Red',
    plumage: 'Plumage', summit: 'Summit', crunch: 'Crunch Orange', popcorn: 'Popcorn',
    obsidian: 'Obsidian', deepsea: 'Deep Sea', pine: 'Pine Night', copper: 'Copper', goldnight: 'Gold Night',
    paper: 'Paper (light)', daylight: 'Daylight (light)', mint: 'Mint (light)', sand: 'Sand (light)', lavender: 'Lavender (light)' };
  /* Category colours for a theme: the theme's own colours first (its second accent, warning, live and ok
     colours), then a fixed set; each category gets the one whose hue is furthest from the accent (the focused
     programme's colour) and from those already taken, so no two sit close together. */
  var KIND_DEFAULT = ['#b48cff', '#3ddc97', '#f2b33d', '#ff7eb6', '#33c9e1'], KIND_MORE = ['#ff9f43', '#5b8cff', '#a3e635', '#e5484d', '#f472b6', '#14b8a6'];
  function hsl(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); if (!m) return null;
    var n = parseInt(m[1], 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, h = 0, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
    if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: h * 60, s: s, l: l };
  }
  function hueGap(a, b) { var d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }
  /* The colours for programme kinds in the guide (movies, sports, news, kids): the theme's own where they differ
     enough from the accent, else from the default set. */
  function kindColours(pal, acc) {
    var own = pal ? [pal.accent2, pal.warn, pal.air, pal.ok] : [];
    var pool = own.concat(KIND_DEFAULT, KIND_MORE).map(function (c) { return { c: c, x: hsl(c) }; })
      .filter(function (p, i, all) { return p.x && p.x.s > 0.3 && p.x.l > 0.35 && p.x.l < 0.85 && all.findIndex(function (q) { return q.c.toLowerCase() === p.c.toLowerCase(); }) === i; });
    var a = hsl(acc), taken = [], out = [];
    for (var k = 0; k < 5; k++) {
      var best = null, bs = -1;
      // Your own mix: each category keeps its usual colour unless the accent (or one taken) is close to it.
      if (!pal) {
        var d = pool.findIndex(function (p) { return p.c === KIND_DEFAULT[k]; });
        if (d >= 0 && taken.indexOf(d) < 0 && (!a || a.s <= 0.2 || hueGap(pool[d].x.h, a.h) >= 35) && taken.every(function (t) { return hueGap(pool[d].x.h, pool[t].x.h) >= 30; })) { taken.push(d); out.push(pool[d].c); continue; }
      }
      pool.forEach(function (p, i) {
        if (taken.indexOf(i) >= 0) return;
        var gap = Math.min.apply(null, [a && a.s > 0.2 ? hueGap(p.x.h, a.h) : 180].concat(taken.map(function (t) { return hueGap(p.x.h, pool[t].x.h); })));
        var score = Math.min(gap, 60) + (i < own.length ? 8 : 0);       // apart enough; then the theme's own
        if (score > bs) { bs = score; best = i; }
      });
      if (best == null) { out.push(KIND_DEFAULT[k]); continue; }
      taken.push(best); out.push(pool[best].c);
    }
    return out;
  }
  function palette(id) { var p = PALETTES[id]; if (!p) return null; var o = {}; V.forEach(function (k, i) { o[k] = p[i]; }); return legiblePal(o); }
  // How far apart two colours are to the eye (WCAG contrast ratio, 1 to 21).
  function contrast(a, b) { var A = U.luminance(a), B = U.luminance(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); }
  /* fg moved toward white (or black, on a light ground) in small steps until it reads at least min against every
     colour in bgs, so a theme's faint text never goes under what a TV across the room needs. */
  function legible(fg, bgs, min, to, lc) {
    var c = fg, weak = function (b) { return contrast(c, b) < min || (lc && Math.abs(U.apca(c, b)) < lc); };
    for (var t = 0.05; t <= 1.001 && bgs.some(weak); t += 0.05) c = U.mix(fg, to, t);
    return c;
  }
  /* Every theme's text kept readable: the main text at 7:1 on its cards, secondary text at 4.5:1, the faintest
     (times, counts) at 3.2:1, and the accent as text at 4.5:1 on the ground and the cards.  Light themes: 14, 9, 7
     and 6.  Also APCA lightness contrast 75, 58, 42 and 55 for each. */
  function legiblePal(p) {
    var light = U.luminance(p.ink) > 0.5, to = light ? '#000000' : '#ffffff', grounds = [p.ink, p.panel];
    /* A light theme asks for more: a bright TV picture washes pale greys out from the sofa (seen on the C2 with
       Paper, where the second lines and the unselected rows nearly vanished), so its greys are made darker. */
    /* And each by how the eye sees it (APCA, the last number): by the ratio alone a red accent as text, or grey
       channel numbers, passed and still read faintly on a dark ground (the theme audit, Dec 24). */
    p.text = legible(p.text, [p.panel, p.raised], light ? 14 : 7, to, 75);
    p.muted = legible(p.muted, [p.panel, p.raised], light ? 9 : 4.5, to, 58);
    p.dim = legible(p.dim, grounds, light ? 7 : 3.2, to, 36);
    p.accentText = legible(light ? (U.luminance(p.accent) > 0.3 ? U.mix(p.accent, '#000000', 0.35) : p.accent) : p.accent, grounds, light ? 6 : 4.5, to, 48);
    return p;
  }
  // Text size as a scale (app.css --tz): Large and Extra large make every list and the info bar bigger by this much.
  var TEXT_SCALE = { l: 1.2, xl: 1.38 }, ROW_ORDER = ['m', 'l', 'xl'];
  function textScale() { return TEXT_SCALE[Store.settings.textSize] || 1; }
  /* The guide's row size in use: the Guide row size setting, but at least Bigger with Large text and Biggest with
     Extra large, so the bigger names and titles fit their rows. */
  function guideRowSize() {
    var s = Store.settings, g = ROW_ORDER.indexOf(s.guideRows), t = ROW_ORDER.indexOf(s.textSize);
    return ROW_ORDER[Math.max(g, t, 0)];
  }
  /* Applies the look: the theme's colours (or your accent), text size, the background and the other Appearance
     settings, as CSS variables and body classes. */
  function applyLook() {
    var pal = palette(Store.settings.palette), root = document.documentElement.style;
    // A full theme sets every colour; your own mix leaves app.css's (and body.theme-*) to it.
    V.forEach(function (k) { if (k !== 'accent') { if (pal) root.setProperty('--' + k, pal[k]); else root.removeProperty('--' + k); } });
    var acc = pal ? pal.accent : Store.settings.accent || '#5b8cff', on = U.onColor(acc);
    root.setProperty('--accent', acc);
    root.setProperty('--on-accent', on.fg);
    root.setProperty('--on-accent-dim', on.dim);
    /* Words on the red (--air: LIVE in the info panel, a focused Delete): white, or black where a theme's red is pale
       (Black and white's is white, and LIVE was white on white). */
    root.setProperty('--on-air', U.onColor(pal && pal.air || getComputedStyle(document.documentElement).getPropertyValue('--air').trim() || '#ff5b5b').fg);
    /* A light theme (its ground is pale): body.pal-light in app.css swaps the shades made for dark grounds.  The
       accent as text: lifted when very dark on a dark ground, deepened when pale on a light one. */
    // Clock while watching (discussion #603): the clock stays in its corner over fullscreen video, as TiviMate shows it.
    document.body.classList.toggle('clock-full', !!Store.settings.clockFull && Store.settings.showClock !== false);
    var light = !!(pal && U.luminance(pal.ink) > 0.5), wasLight = document.body.classList.contains('pal-light');
    document.body.classList.toggle('pal-light', light);
    if (light !== wasLight && chansVL) logosChanged();             // the default logos switch between white and colour
    // The accent as text over the video or a backdrop (always dark), whatever the theme.
    var onDark = function (c) { return legible(c, ['#0b0e1a', '#141a2e'], 4.5, '#ffffff', 55); };
    root.setProperty('--accent-on-dark', onDark(acc));
    root.setProperty('--accent2-on-dark', onDark(pal ? pal.accent2 : '#33e1ff'));
    root.setProperty('--accent-text', pal ? pal.accentText : U.luminance(acc) < 0.12 ? U.mix(acc, '#ffffff', 0.45) : acc);
    // The accent, see-through, behind an icon or a chosen row (older TVs' browsers know no colour-mix()).
    var am = /^#?([0-9a-f]{6})$/i.exec(acc), an = am ? parseInt(am[1], 16) : 0x5b8cff;
    // Stronger on a light theme: there it marks what's picked (app.css body.pal-light), and a faint tint washes out on a bright picture.
    root.setProperty('--accent-tint', 'rgba(' + (an >> 16 & 255) + ',' + (an >> 8 & 255) + ',' + (an & 255) + ',' + (light ? '.24' : '.16') + ')');
    // The guide's category colours (movies, sports, news, kids, documentaries) from the theme, apart from its accent.
    kindColours(pal, acc).forEach(function (c, i) {
      root.setProperty('--k-' + 'msncd'.charAt(i), c);
      // The same colour, see-through, for a cell's background (My teams' games on now).
      var m = /^#?([0-9a-f]{6})$/i.exec(c), n = m ? parseInt(m[1], 16) : 0;
      if (m) root.setProperty('--k-' + 'msncd'.charAt(i) + '-tint', 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',.22)');
    });
    document.body.classList.toggle('dimpast', !!Store.settings.dimPast);
    document.body.classList.toggle('guide1', Store.settings.guideLines === 1);
    var s = Store.settings, b = document.body.classList;
    document.body.className.split(/\s+/).forEach(function (c) { if (/^theme-/.test(c)) b.remove(c); });
    ['ts-s', 'ts-l', 'ov-l', 'ov-h', 'now-color', 'now-off', 'gr-l', 'gr-xl', 'sub-yellow', 'sub-gold', 'sub-cyan', 'sub-green', 'sub-s', 'sub-l', 'sub-xl', 'sub-box', 'sub-solid', 'lp-grey', 'lp-light', 'lp-dark'].forEach(function (c) { b.remove(c); });
    // Subtitle look (discussion #19): colour, size and a box behind the lines, for subtitles TiviBro draws and the TV's own.
    if (/^(yellow|gold|cyan|green)$/.test(s.subColor)) b.add('sub-' + s.subColor);
    if (/^(s|l|xl)$/.test(s.subSize)) b.add('sub-' + s.subSize);
    if (/^(box|solid)$/.test(s.subBack)) b.add('sub-' + s.subBack);
    // Where the lines sit, how bright they are and how heavy (subtitles TiviBro draws; the TV's own keep theirs).
    var st = document.body.style;
    st.setProperty('--sub-bottom', ({ low: '3%', up1: '14%', up2: '22%', up3: '32%' })[s.subPos] || '7%');
    st.setProperty('--sub-op', ({ 90: '0.9', 75: '0.75', 60: '0.6' })[s.subBright] || '1');
    st.setProperty('--sub-weight', s.subBold ? '700' : '400');
    var gr = guideRowSize();
    if (gr !== 'm') b.add('gr-' + gr);
    /* Room at the screen's edges, for a TV that cuts the edges of the picture off (overscan, seen with an onn box):
       the whole page drawn a little smaller, in the middle (app.css edge-a, edge-b). */
    var he = document.documentElement.classList;
    he.remove('edge-a'); he.remove('edge-b');
    if (s.screenEdge === 'a' || s.screenEdge === 'b') he.add('edge-' + s.screenEdge);
    if (!pal && s.theme && s.theme !== 'dark') b.add('theme-' + s.theme);
    b.toggle('pal', !!pal);
    // Behind channel logos (discussion #248): a grey, light or dark plate behind each logo (app.css lp-*).
    if (/^(grey|light|dark)$/.test(s.logoPlate)) b.add('lp-' + s.logoPlate);
    /* Your own mix (a background and an accent, no theme): its greys and the accent as text kept readable the same
       way as a theme's (legiblePal), from the colours its background gives the page. */
    var bs = document.body.style;
    ['text', 'muted', 'dim'].forEach(function (k) { bs.removeProperty('--' + k); });
    if (!pal) {
      var cs = getComputedStyle(document.body), own = { accent: acc };
      ['ink', 'panel', 'raised', 'text', 'muted', 'dim'].forEach(function (k) { own[k] = cs.getPropertyValue('--' + k).trim(); });
      if (['ink', 'panel', 'raised', 'text', 'muted', 'dim'].every(function (k) { return /^#[0-9a-f]{3,6}$/i.test(own[k]); })) {
        legiblePal(own);
        ['text', 'muted', 'dim'].forEach(function (k) { bs.setProperty('--' + k, own[k]); });
        root.setProperty('--accent-text', own.accentText);
      }
    }
    b.toggle('pal-terminal', s.palette === 'terminal');
    b.toggle('focus-ring', s.focusStyle === 'ring' || (!pal && s.theme === 'contrast'));
    if (s.textSize === 's' || TEXT_SCALE[s.textSize]) b.add('ts-' + s.textSize);
    document.body.style.setProperty('--tz', String(textScale()));
    document.body.style.setProperty('--tzh', String(Math.min(textScale(), 1.2)));   // the hints row: Large at most, so every hint fits
    if (s.overlay === 'l' || s.overlay === 'h') b.add('ov-' + s.overlay);
    // What's on now: the now line and a light shade up to it (as TiviMate draws it; 'off' from before means the
    // same), or also a progress bar in the cell ('fill'), or that and a coloured cell ('color').
    var nst = s.nowStyle === 'fill' || s.nowStyle === 'color' ? s.nowStyle : 'line';
    if (nst === 'line') b.add('now-off'); else if (nst === 'color') b.add('now-color');
    if (chansVL) liveLayout();
    b.toggle('nums-even', s.numFont === 'even');
    b.toggle('nums-mono', s.numFont === 'mono');
    b.toggle('noguidenames', s.guideNames === false);
    b.toggle('twolinenames', !!s.twoLineNames);
    // webOS 6 and older put video on a plane behind the page, and a rounded clip around it can leave
    // the preview window black (reported on a 2019 C9): square corners there.
    var wv = Caps.probe().webos; b.toggle('old-video', !!wv && wv <= 6);
    if (window.Guide && Guide.draw) try { Guide.draw(); } catch (e) {}
    UI.clock();
    keepLook();
  }
  /* The look as it is now (the colour variables and the body's look classes), kept for the next start: index.html
     puts it back before anything is drawn, so the screen after the launch logo is already in the theme rather than
     the default blue for a moment. */
  function keepLook() {
    try {
      var st = document.documentElement.style, v = {};
      for (var i = 0; i < st.length; i++) if (st[i].indexOf('--') === 0) v[st[i]] = st.getPropertyValue(st[i]);
      var c = document.body.className.split(/\s+/).filter(function (x) { return /^(pal|pal-light|pal-terminal|theme-.+|ts-.|focus-ring|old-video)$/.test(x); });
      localStorage.setItem('tivibro.look', JSON.stringify({ v: v, c: c }));
    } catch (e) {}
  }

  // Watch time, recents, reminders and the sleep timer share one slow timer.
  var slowAt = { k: '', next: 0 }, slowOpen = null;
  /* A channel taking longer than usual to start, fullscreen (discussion #36): after 12 seconds without a
     picture, say what TiviBro has seen and ask: keep trying, start over, its other versions, or stop.  Once per
     start, then again a while after "Keep trying".  Off in Settings > Playback > Ask when a channel is slow.
     Not while a same-game chain (playChain) still has channels to try. */
  function slowAsk() {
    if (mode !== 'live' || !playing || UI.modalOpen || Store.settings.slowAsk === false) return;
    if (chain && !chain.ok && chain.i + 1 < chain.list.length) return;   // the next channel with the game comes first
    var s = Player.startStatus, now = Date.now();
    if (!s || s.ms < 12000) return;
    var key = playing.k + '|' + (now - s.ms);           // this start of this channel
    if (slowAt.k === key && now < slowAt.next) return;
    if (slowAt.k !== key) { slowAt.k = key; slowAt.next = 0; }
    if (slowAt.next && now < slowAt.next) return;
    slowAt.next = Infinity;                              // until answered
    var c = playing, seen = s.http ? 'The provider answers with an error (HTTP ' + s.http + ').' : s.data ? 'Video arrives, but this TV shows no picture for it yet.' : 'Nothing has come from the provider yet.';
    var sub = seen + (s.tried.length ? '  Tried: ' + s.tried.join(', ') + '.' : '') + (s.retries ? '  ' + s.retries + ' reconnect' + (s.retries === 1 ? '' : 's') + '.' : '');
    var items = [
      { label: 'Keep trying', sub: 'Asks again in a minute if it still hasn\'t started', action: function () { slowAt.next = Date.now() + 60000; Log.info('player', 'Keep trying picked: carrying on as it was'); } },
      { label: 'Start over', sub: 'From the first player again, as if just picked', action: function () { slowAt.next = Date.now() + 25000; Log.info('player', 'Start over picked: from the first player again, reconnects counted from 0'); Player.retryNow(); } }
    ];
    if (L.versions && L.versions(c).length) items.push({ label: 'Other versions of this channel', sub: L.versions(c).length + ' more', action: function () { slowAt.next = Date.now() + 60000; versionsMenu(c); } });
    items.push({ label: 'Stop', sub: 'Stops trying this channel', action: function () { Player.stop(); U.toast(L.name(c) + ': stopped trying.', 4000); } });
    Log.info('player', 'Still starting after ' + Math.round(s.ms / 1000) + 's: ' + seen + (s.tried.length ? '  tried ' + s.tried.join(', ') : ''));
    slowOpen = c;
    items.forEach(function (it) { var a = it.action; it.action = function () { slowOpen = null; a(); }; });
    // CH +/- go past the card to the next channel, as they would without it (D500).
    UI.menu(I18n.t('Still starting: {x}', { x: L.name(c) }), items, function () { slowOpen = null; slowAt.next = Date.now() + 60000; },
      { sub: sub, notice: true, pass: ['chup', 'chdown'], onPass: function () { slowOpen = null; slowAt.next = Date.now() + 60000; } });
  }
  function heartbeat() {
    var now = Date.now();
    if (playing && mode === 'live' && Player.playing) {
      L.addWatch(playing.k, 5);
      if (!recentDone && now - playStart > 8000) { recentDone = true; L.touchRecent(playing.k); }
    }
    // Reminders are for someone using the TV: they wait while TiviBro is in the background (the TV's
    // own alert covers that, see remind.js), while a menu is open, and when nobody has touched the
    // remote for a while with nothing playing (the TV's screensaver is likely up).  The next press
    // brings the question, with Watch from the start if it began meanwhile.
    var idle = now - UI.lastInput > IDLE && !(playing && Player.playing);
    if (!document.hidden && !UI.modalOpen && !idle) dueReminder(now);
    if (sleepAt) {
      if (now >= sleepAt) { sleepAt = 0; if (full) exitFull(); Player.stop(); playing = null; stage.classList.add('off'); U.toast('Sleep timer: playback stopped'); }
      else if (sleepAt - now < 60000 && !sleepWarned) { sleepWarned = true; U.toast('Sleep timer: stopping in 1 minute'); }
    }
  }

  var IDLE = 10 * 60000;
  // The reminder that's due now (or snoozed until now), taken off the list, or null.
  function dueReminder(now) {
    var rem = Store.edits.reminders, before = (+Store.settings.remindBefore || 0) * 60000;
    for (var i = 0; i < rem.length; i++) {
      var r = rem[i];
      if ((r.snz || r.s - before) > now) continue;          // snz: snoozed until then (remindAsk)
      rem.splice(i, 1); Store.saveEdits();
      if (typeof Watch !== 'undefined' && Watch.doubtful && Watch.doubtful(r)) { Log.info('views', 'Dropped a reminder that was not a programme: ' + r.t); i--; continue; }
      var c = L.find(r.k), p = { s: r.s, e: r.e, t: r.t };
      // A team's game: still on that channel?  Moved: there.  Its slot given to another game: said so.
      var mv = moved(r, now);
      if (mv === 'gone') return;
      if (mv) { c = mv.c; p = mv.p; r = { k: c.k, s: p.s, e: p.e, t: p.t, w: r.w }; }
      if (!c) return;
      var late = r.s < now - 120000;
      // Over while TiviBro was away: offer it from catch-up, otherwise let it go.
      if (r.e <= now) {
        if (c.arch && r.s > now - c.arch * 86400e3 && Store.settings.missedNotice !== false) { UI.menu('You missed it:  ' + r.t, [
          { label: 'Watch it from the start', sub: T('catch-up on {x}, aired {y}', { x: L.name(c), y: U.hhmm(r.s) }), action: function () { playCatchup(c, p, 0); } },
          { label: 'Dismiss' }
        ], null, { notice: true }); closeSoon(r.t); }
        return;
      }
      remindAsk(r, c, p, now);
      return;
    }
  }
  /* A reminder's time, on screen: switch at once (Settings: Switch to the channel) or ask, with Watch from the start
     when it began a while ago and the channel has catch-up.  The question closes by itself (closeSoon). */
  function remindAsk(r, c, p, now) {
    var late = r.s < now - 120000;
    var watchIt = function () { startChannel(c, false, function () { if (!full) goFull(); else osd(true); }); };
    if (Store.settings.remindAction === 'switch' && !late) { U.toast('Reminder: switching to ' + L.name(c) + ' for ' + r.t, 4000); watchIt(); return; }
    UI.menu((late ? T('Started at {x}', { x: U.hhmm(r.s) }) : r.s > now ? T('Starting at {x}', { x: U.hhmm(r.s) }) : T('Starting now')) + ':  ' + r.t, [
      { label: I18n.raw(T('Watch {x}', { x: L.name(c) })), sub: late ? T('live') : '', action: watchIt },
      late && c.arch && { label: 'Watch from the start', sub: 'catch-up', action: function () { playCatchup(c, p, 0); } },
      // Snooze: the same question again in 5 minutes, while there's still something of the programme left by then.
      r.e > now + SNOOZE + 60000 && { label: 'Snooze 5 minutes', sub: I18n.t('asks again at {x}', { x: U.hhmm(now + SNOOZE) }), action: function () { snooze(r, now); } },
      { label: 'Dismiss' }
    ], null, { notice: true });
    closeSoon(r.t);
  }
  /* A reminder put back to ask again in five minutes (snz), here and in the TV's or box's own alerts (remind.js sends
     the snoozed time). */
  var SNOOZE = 5 * 60000;
  function snooze(r, now) {
    var back = { k: r.k, s: r.s, e: r.e, t: r.t, snz: now + SNOOZE };
    if (r.w) back.w = r.w;
    if (r.cn) back.cn = r.cn;
    Store.edits.reminders.push(back); Store.saveEdits();
    if (typeof Remind !== 'undefined') Remind.sync(true);
    U.toast(RAW(I18n.t('Reminder again at {x}', { x: U.hhmm(back.snz) })), 4000);
  }
  // The reminder question closes by itself after "Reminder question stays for" (10 s unless set), if still up.
  function closeSoon(t) {
    setTimeout(function () { var mt = document.getElementById('modalTitle'); if (UI.modalOpen && mt && mt.textContent.indexOf(t) >= 0) UI.close(); }, (+Store.settings.remindTimeout || 10) * 1000);
  }
  /* Watch pressed on the TV's reminder alert (TiviBro opened or brought forward with launch params). */
  /* A team reminder at its time: the game, where it is now (Teams.recheck).  'gone' when the channel lists
     another game and this one is nowhere in the guide (it was said so), else { c, p } or null. */
  function moved(r, now) {
    if (!r || !/^team:/.test(r.w || '') || typeof Teams === 'undefined' || !Teams.recheck) return null;
    var x = null;
    try { x = Teams.recheck(r, now); } catch (e) {}
    if (!x) return null;
    if (x.c) { Log.info('views', 'Reminder: "' + r.t + '" is on ' + L.name(x.c) + ' now'); U.toast(RAW(I18n.t('{x} is on {y} now', { x: x.p.t, y: L.name(x.c) })), 5000); return x; }
    Log.info('views', 'Reminder: "' + r.t + '" is no longer in the guide' + (x.now ? '; its channel lists ' + x.now : ''));
    U.toast(RAW(I18n.t('{x} is no longer in the guide', { x: r.t }) + (x.now ? '.  ' + I18n.t('The channel lists {x} now.', { x: x.now }) : '')), 7000);
    return 'gone';
  }
  // Opens TiviBro on a reminder's channel (from its alert's Watch), taking the reminder off the list.
  function openReminder(q) {
    var now = Date.now(), rem = Store.edits.reminders;
    // A snoozed reminder's alert carries its snoozed time (remind.js alertAt).
    var i = rem.findIndex(function (r) { return r.k === q.k && (r.s === +q.s || (typeof Remind !== 'undefined' && Remind.alertAt(r) === +q.s)); });
    var r = i >= 0 ? rem.splice(i, 1)[0] : null;
    if (r) Store.saveEdits();
    var mv = moved(r, now);
    if (mv === 'gone') return;
    if (mv) { r = { k: mv.c.k, s: mv.p.s, e: mv.p.e, t: mv.p.t, w: r.w }; q = { k: r.k, s: r.s }; }
    var c = L.find(q.k);
    if (!c) { U.toast('That channel is not in this playlist any more'); return; }
    Log.info('views', 'Opened from a reminder: ' + (r ? r.t : q.k));
    var p = r ? { s: r.s, e: r.e, t: r.t } : null;
    if (UI.modalOpen) UI.close();
    /* Brought forward by itself at reminder time (an Android box, q.ask): the question, as when TiviBro is on screen,
       rather than the channel at once (that's for Watch pressed on the alert or the notification). */
    if (q.ask && r && p && p.e > now) return remindAsk(r, c, p, now);
    if (p && p.e <= now && c.arch) return playCatchup(c, p, 0);
    if (p && p.s < now - 120000 && c.arch) {
      playChain(sameShowing(c, p), 'reminder');
      UI.menu(T('Started at {x}', { x: U.hhmm(p.s) }) + ':  ' + p.t, [{ label: 'Keep watching live' }, { label: 'Watch from the start', sub: 'catch-up', action: function () { playCatchup(c, p, 0); } }]);
      return;
    }
    // On several channels (a game on event or league channels): the next one if this one doesn't start.
    playChain(sameShowing(c, p), 'reminder');
  }

  function reload(keepGroup) {
    buildTabs();
    var gs = L.groups(true);
    var gid = keepGroup && curGroup ? curGroup : startGroup(gs);
    if (!gs.some(function (g) { return g.id === gid; })) gid = firstFilled(gs);
    var gi = Math.max(0, gs.findIndex(function (g) { return g.id === gid; }));
    groupsVL.setItems(gs, gi);
    var g0 = groupsVL.current();
    showGroup(g0 ? g0.id : L.ALL, keepGroup);
  }
  /* The group the lists open on (Settings > Appearance > Lists open on): where you left off, the first group with
     channels, or the one picked (the first one with channels when it's gone or empty). */
  function openOn() { var o = Store.settings.openOn; return o === 'first' || o === 'group' ? o : 'last'; }
  function startGroup(gs) {
    var o = openOn(), want = Store.settings.openGroup;
    if (o === 'first') return firstFilled(gs);
    if (o === 'group') return want && gs.some(function (g) { return g.id === want; }) && L.channels(want).length ? want : firstFilled(gs);
    return Store.edits.lastGroup || L.ALL;
  }
  // First group that actually has channels (an empty Favorites should never be the landing group).
  function firstFilled(gs) {
    gs = gs || L.groups();
    for (var i = 0; i < gs.length; i++) if (!gs[i].head && !gs[i].hidden && L.channels(gs[i].id).length) return gs[i].id;
    return gs[0] ? gs[0].id : L.ALL;
  }
  var EMPTY = 'No channels in this group.  Hold OK on any channel and choose "Copy to group" to add some.';
  // An empty group says why, and what to do about it.
  function emptyFor(gid) {
    if (gid === L.TEAMS && typeof Teams !== 'undefined') return Teams.emptyText();
    if (gid === L.MOVIES && typeof Movies !== 'undefined') return Movies.emptyText();
    /* Channels kept in Favorites (or your own group) that the provider's list no longer has (issue #313: a provider
       went from 9,684 channels to 2,322): they're kept, and come back by themselves when the provider sends them
       again, so the group says that rather than "no Favorites yet". */
    var g = L.isCustom(gid) && L.customGroups().filter(function (x) { return x.id === gid; })[0], kept = g && g.items ? g.items.length : 0;
    if (kept && !L.channels(gid, true).length) return T('The channels kept here aren\'t in your provider\'s list right now.  They come back by themselves when the provider sends them again.');
    if (gid === L.FAV) return 'No Favorites yet.  Hold OK on a channel and choose "Add to Favorites".';
    if (L.isCustom(gid)) return EMPTY;
    var all = L.channels(gid, true);
    if (all.length) return 'Every channel in this group is hidden.  Settings > Channels and groups > Hidden channels shows them again.';
    return 'Your provider sends no channels in this group right now.';
  }
  function showGroup(gid, keepSel) {
    var prev = chansVL.current();
    curGroup = gid;
    var list = L.channels(gid);
    var sel = 0;
    var want = keepSel && prev ? prev.k : (playing ? playing.k : null);
    if (want) { var i = list.findIndex(function (c) { return c.k === want; }); if (i >= 0) sel = i; }
    chansVL.empty = emptyFor(gid);
    chansVL.setItems(list, sel);
    chanTitle(L.groupName(gid) + '  ' + list.length);
    updateInfo();
  }
  function groupLocked(g) { return g && g.blocked && !Parental.blockedOk({ k: '', g: g.id }); }
  var groupDeb = U.debounce(function (g) {
    if (!g || g.id === curGroup) return;
    if (groupLocked(g)) { curGroup = g.id; chansVL.setItems([], 0); chanTitle(g.name + '  locked'); return; }
    showGroup(g.id); Store.edits.lastGroup = g.id; Store.saveEdits();
  }, 220);
  /* Settings > Appearance > Show a group's channels: When you press OK (discussion #258) leaves the channels as they are
     while the groups scroll; OK or Right shows the group (the key handler below). */
  function onGroupSel(i, g) { if (!Store.settings.groupsOnOk) groupDeb(g); warmAround(groupsVL.items, i); if (barOn()) drawBar(); }

  /* ---------- groups as a bar over the channels (discussion #250) ----------
     Settings > Appearance > Channels screen layout.  The group column goes (#viewLive.bar, app.css) and a bar over
     the channel list names the group with its neighbours either side; Left and Right on the channels step through
     the groups.  groupsVL still holds the groups and the selection, hidden, so headings are stepped over, holding an
     arrow speeds up, and a locked group or the wait before a group opens work as they do in the column. */
  function barOn() { return Store.settings.liveLayout === 'bar'; }
  // The group dir steps away from the selected one (past the ends round to the other end), or null when it's the same.
  function barNeighbour(dir) {
    var it = groupsVL.items, n = it.length, i = groupsVL.sel;
    for (var k = 1; k < n; k++) { var x = it[((i + dir * k) % n + n) % n]; if (x && !x.head) return x; }
    return null;
  }
  // The bar's three names: the group's in the accent with its channel count (or "locked"), its neighbours dim.
  function drawBar() {
    var bar = $('groupBar'), g = groupsVL.current();
    var prev = barNeighbour(-1), next = barNeighbour(1), one = !prev || prev === g;
    bar.querySelector('.gb-cur b').textContent = g ? g.name : '';
    bar.querySelector('.gb-cur small').textContent = !g ? '' : groupLocked(g) ? T('locked') : g.id === curGroup ? String(chansVL.items.length) : g.count != null ? String(g.count) : '';
    bar.querySelector('.gb-prev span').textContent = one ? '' : prev.name;
    bar.querySelector('.gb-next span').textContent = one ? '' : next.name;
    bar.querySelector('.gb-prev').style.visibility = bar.querySelector('.gb-next').style.visibility = one ? 'hidden' : '';
  }
  // The channel column's title, and the group bar (which shows the same) when it's on.
  function chanTitle(t) {
    var el = $('chanTitle'); el.textContent = t;
    // Recent: what it shows (All, Today, This week, Most watched) as chips, picked in its options or with the pointer.
    if (curGroup === L.RECENT) {
      var box = U.el('span', 'rmodes');
      RECENT_MODES.forEach(function (m) {
        var b = U.el('span', 'rmode' + (L.recentMode === m[0] ? ' on' : ''), T(m[1]));
        b.addEventListener('click', function (ev) { ev.stopPropagation(); setRecentMode(m[0]); });
        box.appendChild(b);
      });
      el.appendChild(box);
    }
    if (barOn()) drawBar();
  }
  var RECENT_MODES = [['all', 'All'], ['today', 'Today'], ['week', 'This week'], ['most', 'Most watched']];
  // Recent shows another selection: the list again from the top, the title's chips with it.
  function setRecentMode(m) { L.setRecentMode(m); if (curGroup === L.RECENT) showGroup(L.RECENT); }
  function recentModeMenu() {
    UI.menu('Show in Recent', RECENT_MODES.map(function (m) { return { label: m[1], sub: L.recentMode === m[0] ? 'on' : m[0] === 'most' ? 'by time watched this week' : '', action: function () { setRecentMode(m[0]); } }; }));
  }
  function barStep(dir) { groupsVL.move(dir, true); drawBar(); }
  /* OK with the group bar on a group that isn't open yet (Groups open "When you press OK", or before the wait has
     passed) opens that group instead of playing the channel under it (issue #586: with Groups open on OK, the bar's
     groups could never be opened).  true when it did. */
  function barOpens() {
    var g = barOn() ? groupsVL.current() : null;
    if (!g || g.head || g.id === curGroup) return false;
    groupDeb.cancel();
    var go = function () { showGroup(g.id); Store.edits.lastGroup = g.id; Store.saveEdits(); drawBar(); };
    if (groupLocked(g)) Parental.gate('channels', { k: '', g: g.id }, go); else go();
    return true;
  }
  /* The layout from the setting, on start and when it changes: the channel rows' height (app.css's --row for the
     bar) and the preview's place follow, and the focus leaves the hidden group column. */
  /* Guide row size Biggest makes the channel lists' rows taller too, for their bigger logos (app.css body.gr-xl .row
     .logo; D248: the guide's logos grew and the Channel list's didn't). */
  function bigRows() { return guideRowSize() === 'xl' ? 24 : 0; }
  function liveLayout() {
    var on = barOn(), v = $('viewLive'), rh = Math.round((on ? 84 : 76) * textScale()) + bigRows();   // rows grow with the text size
    overlayRows();
    if (v.classList.contains('bar') === on && chansVL.rowH === rh) return;
    v.classList.toggle('bar', on);
    $('chanList').style.setProperty('--row', rh + 'px');
    chansVL.rowH = rh; chansVL.fit(); chansVL.top = -1; chansVL.ensure(true); chansVL.draw(true);
    if (on) { if (zone === 'groups') setZone('channels'); drawBar(); }
    if (tab === 'live' && !full) { placePreview(); hintsFor(); }
  }
  /* The channel list over fullscreen video (OK in fullscreen, issue #368): its rows grow with the text size like the
     Channels screen's, so bigger names and programme lines don't overlap. */
  function overlayRows() {
    var rh = Math.round(76 * textScale()) + bigRows();
    if (!ovVL || ovVL.rowH === rh) return;
    $('ovList').style.setProperty('--row', rh + 'px');
    ovVL.rowH = rh; ovVL.fit(); ovVL.top = -1; ovVL.ensure(true); ovVL.draw(true);
  }
  // Back from the channels with the bar, and from the group column: the menu bar, or out of TiviBro when armed.
  function groupsBack() { if (bankedBack()) { /* pressed before the screen caught up */ } else if (exitArmed()) exitApp(true); else tabBar(function () { UI.setHandler(liveKeys); setZone(liveZone); }, true); }

  var previewDeb = U.debounce(function () {
    var c = chansVL.current();
    if (!c || full || tab !== 'live' || zone !== 'channels' || pick) return;
    if (!Parental.blockedOk(c)) return;
    if (Store.settings.previewPlay && (!playing || playing.k !== c.k || mode !== 'live')) startChannel(c, true);
  }, 450);
  // While an arrow is held the info panel waits until the remote rests, so the list keeps up.
  var infoT = 0;
  function onChanSel() {
    clearTimeout(infoT);
    if (UI.repeating) infoT = setTimeout(updateInfo, 120); else updateInfo();
    previewDeb();
  }

  /* The Channels screen's info for the focused channel: the preview card, what's on now with its progress, and the
     next three programmes. */
  function updateInfo() {
    var c = chansVL && chansVL.current();
    var now = $('infoNow'), next = $('infoNext');
    now.innerHTML = ''; next.textContent = '';
    previewCard(c);
    if (!c) return;
    if (!Parental.blockedOk(c)) { now.appendChild(U.el('div', '', L.name(c))); now.appendChild(U.el('small', '', T('Locked.  Press OK and enter the PIN.'))); return; }
    var nn = Epg.nowNext(c);
    now.appendChild(U.el('div', '', nn && nn.now ? nn.now.t : L.name(c)));
    if (nn && nn.now) {
      var pg = Epg.pubSource(c);
      now.appendChild(U.el('small', '', (nn.now.up ? T('Starts {x}', { x: Events.when(nn.now.e) }) : nn.now.ended ? T(nn.now.s <= Date.now() ? 'Ended {x}' : 'Ends {x}', { x: Events.when(nn.now.s) }) : T('{x} to {y}', { x: U.hhmm(nn.now.s), y: U.hhmm(nn.now.e) })) + '   ' + L.name(c) + (c.arch ? '   ' + T('catch-up {n} days', { n: c.arch }) : '') + (pg ? '   ' + T('public guide, {x}', { x: pg.name }) : '')));
      var nd = Epg.desc(c, nn.now); if (nd) now.appendChild(U.el('p', '', nd));
    } else {
      // No guide: what the provider wrote in the channel name (often the game or show) is the next best thing.
      var ex = Search.extra(c);
      if (ex) { now.firstChild.textContent = ex; now.appendChild(U.el('small', '', L.name(c) + '   ' + T('from the channel name, no guide information'))); }
      else now.appendChild(U.el('small', '', Library.noGuide(c) ? '' : nn ? T('No guide information') : T('Loading guide')));
    }
    // What comes later: the next three, each on its own line with its start time.
    Epg.upcoming(c, 3).forEach(function (p) { var l = U.el('div', 'in-row'); l.appendChild(U.el('span', 'in-t', U.hhmm(p.s))); l.appendChild(U.el('span', '', p.t)); next.appendChild(l); });
    // In Recent: when it was last watched, its time this week, and how to pin or remove it.
    if (curGroup === L.RECENT) {
      var ri = L.recentInfo(c.k), bits = [ri.pinned ? T('Pinned') : '', playing && playing.k === c.k ? T('Watching now') : agoText(ri.at), weekText(ri.week)].filter(Boolean);
      next.appendChild(U.el('div', 'in-recent', bits.join('   ·   ')));
      next.appendChild(U.el('div', 'in-recent dim', T('Hold OK: pin, remove, or show Today, This week, Most watched')));
    }
  }
  /* Before anything plays in the window (or while the one picked isn't the one playing, under the picture): the
     channel's logo, or its initials, with how to play it there.  The picture covers it once it plays. */
  function previewCard(c) {
    var slot = $('previewSlot'); if (!slot) return;
    var card = slot._card;
    if (!card) {
      card = slot._card = U.el('div', 'ps-card');
      card._logo = U.el('div', 'ps-logo'); card._hint = U.el('div', 'ps-hint');
      card.appendChild(card._logo); card.appendChild(card._hint); slot.appendChild(card);
    }
    if (!c) { card.style.display = 'none'; return; }
    card.style.display = '';
    var lg = logoOf(c), key = (lg || '') + '|' + c.k;
    if (card._key !== key) {
      card._key = key; card._logo.innerHTML = '';
      if (lg) { var im = U.el('img'); im.alt = ''; im.onerror = function () { card._logo.textContent = initials(L.name(c)); }; im.src = logoSrc(lg); card._logo.appendChild(im); }
      else card._logo.textContent = initials(L.name(c));
    }
    var h = T('OK  plays it here, OK again for fullscreen'), hk = h + I18n.lang();
    if (card._hk !== hk) { card._hk = hk; card._hint.innerHTML = ''; UI.hintBody(card._hint, '', h); }
  }
  // Up to two letters for a channel without a logo: "Nova News 24" -> "NN".
  function initials(name) { return String(name || '').replace(/[|:\-_.\[\]()]+/g, ' ').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('') || '?'; }

  function placePreview() {
    var r = $(tab === 'guide' ? 'guidePreview' : tab === 'settings' ? 'setPreview' : tab === 'search' ? 'searchPreview' : 'previewSlot').getBoundingClientRect();
    stage.style.left = r.left + 'px'; stage.style.top = r.top + 'px';
    stage.style.width = r.width + 'px'; stage.style.height = r.height + 'px';
  }

  // Every way of starting a live channel goes through here, so the PIN check can't be skipped.
  /* buffer: a channel you chose to watch in a window (OK in the guide) starts in the rewind buffer as fullscreen would,
     so going fullscreen after doesn't tune it again; a preview while you move through the lists doesn't. */
  function startChannel(c, preview, then, buffer) {
    Parental.gate('channels', c, function () {
      // Every connection recording another channel: asked first, and what plays now carries on meanwhile.
      var via = viaRecording(c), anyway = tryAnyway === c.k;
      tryAnyway = null;
      if (!via && !anyway && connsFull(c, preview || !!foSwitching || !!chainSwitching)) return;
      if (!foSwitching) fo = null;            // picking a channel yourself ends a backup chain
      if (!chainSwitching && !foSwitching && chain) { clearTimeout(chain.t); chain = null; }   // and the same-game chain
      if (playing && playing.k !== c.k) lastPlayed = playing;
      if (tsh && !tsh.keep) tsEnd();
      // From a movie with subtitles downloaded for it (issue #117: they kept showing over live TV): gone.
      if (vod || mode === 'vod') Subs.reset();
      // A movie's seek previews and chapter marks go with it (Plex to a live channel kept its marks on the bar).
      if (typeof SeekPrev !== 'undefined') SeekPrev.stop();
      playing = c; mode = 'live'; cu = null; vod = null; lw = false;
      if (typeof Radio !== 'undefined') Radio.played(c);      // a radio station's screen, or none for a TV channel
      if (Vod.letGo && !preview) Vod.letGo();                // a TV short of memory: big movie and show lists let go first
      playStart = Date.now(); recentDone = false;
      if (!(Store.incognito && Store.incognito())) { Store.edits.last = c.k; Store.saveEdits(); }
      stage.classList.remove('off');
      if (Store.settings.blackSwitch) stage.classList.add('blank');
      // A new playback: subtitles may turn on by themselves again, or as you last chose on this channel (issue #423).
      video._subsChoice = false; video._subsLogged = {}; video._subsWantKey = null; video._subsMemo = Subs.memoFor ? Subs.memoFor(chanMemo(c)) : null; Subs.forget();
      if (via) startBuffered(c, Math.max(JOIN_MIN, (!preview || buffer) ? tsAlways() : 0));
      else if ((!preview || buffer) && tsAlways(c)) startBuffered(c);
      else Player.play(c, { preview: preview, keepTrying: foSwitching === 'back' });
      chansVL.refreshWhere(function (x) { return x && (x.k === c.k || (lastPlayed && x.k === lastPlayed.k)); });
      if (then) then();
    });
  }

  function setZone(z) {
    if (z === 'groups' && barOn()) z = 'channels';        // no group column to go to with the group bar
    zone = z;
    liveZone = z;
    groupsVL.setActive(z === 'groups');
    chansVL.setActive(z === 'channels');
    hintsFor();
  }
  function hintsFor() {
    if (tab !== 'live') return;
    if (pick) UI.hints([['', 'OK  select or unselect'], ['red', I18n.t('Actions ({n} selected)', { n: pick.size })], ['', 'Back  done']]);
    else if (lvis) UI.hints([['', 'OK  tick or untick', 'ok'], ['', 'CH +/−  a page', 'chup'], ['', 'Back  save and finish', 'back'], ['red', 'All, none, no guide']]);
    else {
      var h = [['', zone === 'groups' ? 'OK  open group' : Store.settings.chanOk === 'preview' ? 'OK  play in the window, OK again for fullscreen' : 'OK  watch fullscreen', 'ok'], ['', 'Hold OK  options', 'hold'],
        barOn() ? ['', '◀ ▶  groups'] : null, zone === 'channels' && !barOn() && pageLR() ? ['', '◀ ▶  a page'] : null,
        ['', barOn() ? 'Back  menu bar' : zone === 'groups' ? 'Back or ◀  menu bar' : pageLR() ? 'Back  groups' : 'Back or ◀  groups', 'back']].filter(Boolean);
      var vlz = zone === 'groups' ? groupsVL : chansVL;
      if (vlz && vlz.items.length > vlz.visible) h.push(['', 'CH +/−  page', 'chup']);
      ['red', 'green', 'yellow', 'blue'].forEach(function (b) {
        var act = Keymap.get('list', b);
        if (act && act !== 'none') h.push([b, /^(chnext|chprev|last)$/.test(act) ? Keymap.SHORT[act] : Keymap.ACTIONS[act]]);
      });
      UI.hints(h);
    }
  }

  var guideSeen = false;
  function switchTab(t) {
    if (tabs.indexOf(t) < 0 && t !== 'live' && t !== 'recordings') t = home();
    if (t === 'who' || (typeof Profiles !== 'undefined' && !Profiles.tabOk(t)) || (t === 'recordings' && typeof Profiles !== 'undefined' && Profiles.kids())) t = home();
    /* Fullscreen is left first: a tivibro:// link (the box's Guide button, launch.js) or a phone asking for a screen
       while a channel played full left the page full with the screen under it, and the remote went nowhere (seen on
       a Shield). */
    if (full) exitFull(true);
    if (t === 'settings' && tab !== 'settings') return Parental.gate('settings', null, function () { doSwitch(t); });
    doSwitch(t);
  }
  /* Changes the screen (tab): leaves the one before (stops its work), builds and shows the new one, and puts the
     remote's buttons on it. */
  function doSwitch(t) {
    if (lvis && t !== 'live') endListVis(true);
    UI.menuKeys(null);                       // the new screen's buttons, not the side menu's
    if (document.body.classList.contains('nav-open') && !document.body.classList.contains('nav-peek')) closeNav();
    if (tab === 'media' && t !== 'media') Media.leave();
    if (tab === 'plex' && t !== 'plex' && typeof PlexView !== 'undefined') PlexView.leave();
    if (tab === 'jellyfin' && t !== 'jellyfin' && typeof JellyView !== 'undefined') JellyView.leave();
    if (tab === 'onnow' && t !== 'onnow') OnNow.leave();
    if (tab === 'sports' && t !== 'sports' && typeof SportsHub !== 'undefined') SportsHub.leave();
    if (tab === 'recordings' && t !== 'recordings' && typeof Recordings !== 'undefined') Recordings.leave();
    // Leaving the Radio screen: the station stops with it (no picture to keep in a window elsewhere).
    if (tab === 'radio' && t !== 'radio' && typeof Radio !== 'undefined') { Radio.leave(); if (playing && L.isRadio(playing) && !full) { Player.stop(); playing = null; } }
    document.body.classList.toggle('media-open', t === 'media' || t === 'plex' || t === 'jellyfin');
    if ((tab === 'movies' || tab === 'shows') && t !== 'movies' && t !== 'shows' && typeof VodHome !== 'undefined') VodHome.hide();                 // the clock over a backdrop gets a shadow
    if ((t === 'settings' || t === 'search') && (tab === 'guide' || tab === 'live')) pipFrom = tab;
    tab = t;
    Keymap.setContext(keyContext(t));
    document.querySelectorAll('.tab').forEach(function (el, i) {
      var on = el.getAttribute('data-tab') === t;
      el.classList.toggle('on', on);
      el.classList.remove('focus');
      if (on) tabSel = i;
    });
    if (t !== 'guide') Guide.leave();
    ['Live', 'Guide', 'Settings', 'Vod', 'Media', 'Plex', 'Jellyfin', 'Onnow', 'Sports', 'Radio', 'Recordings', 'Search'].forEach(function (x) {
      var want = t === 'movies' || t === 'shows' ? 'Vod' : t.charAt(0).toUpperCase() + t.slice(1);
      var v = $('view' + x);
      if (v) v.classList.toggle('hidden', x !== want);
    });
    if (t === 'live' || t === 'guide') {
      // Both keep the picture going: Channels shows it beside the list, the guide in its corner.
      if (playing && mode === 'live') stage.classList.remove('off'); else stage.classList.add('off');
      if (t === 'live') { placePreview(); UI.setHandler(liveKeys); setZone(liveZone); }
      else {
        // First visit after start-up: straight into the grid, on the last channel watched (like
        // TiviMate), so OK previews at once.  Later visits from the menu land on the groups.
        // (Lists open on the first or a picked group: its top, unless a channel already plays.)
        var startKey = playing && mode === 'live' ? playing.k : !guideSeen ? (openOn() === 'last' && Store.edits.last || '-') : null;
        guideSeen = true;
        Guide.open(curGroup, startKey); placePreview();
      }
    } else if ((t === 'settings' || t === 'search') && pipOK() && Store.settings.pipKeep !== false) {
      // Settings and Search: the channel keeps playing in the top corner, like TiviMate (pip, below).  Switched
      // off (Settings > Playback, pipKeep), they stop it like every other screen.
      if (t === 'settings') Settings.open(); else Search.open();
      pipUpdate();
    } else {
      // Other screens get the whole CPU: no preview decoding behind them.
      stage.classList.add('off');
      if (!full) { Player.stop(); playing = null; }
      if (t === 'settings') { Settings.open(); pipUpdate(); }
      else if (t === 'search') { Search.open(); pipUpdate(); }
      else if (t === 'movies' || t === 'shows') Vod.open(t === 'shows' ? 'series' : 'movie');
      else if (t === 'media') Media.open();
      else if (t === 'plex') PlexView.open();
      else if (t === 'jellyfin') JellyView.open();
      else if (t === 'onnow') OnNow.open();
      else if (t === 'sports') SportsHub.open();
      else if (t === 'radio') Radio.open();
      else if (t === 'recordings') Recordings.open();
      else if (t === 'search') Search.open();
    }
  }

  /* Side menu.  Left from the first column of any screen opens it (labels showing); Up and
     Down choose a screen, OK or Right opens it (or returns to the current one), Back goes home.
     onBack restores the screen's own keys. */
  var navOnBack = null;
  function closeNav() { document.body.classList.remove('nav-open', 'nav-peek'); document.querySelectorAll('.tab').forEach(function (t) { t.classList.remove('focus'); }); navScroll(); }
  /* armExit: opened with Back from the home screen's top level.  Then "Press Back again to exit" shows
     at once, and the next Back on the menu bar closes TiviBro (two presses, like TiviMate). */
  function tabBar(onBack, armExit) {
    navOnBack = onBack;
    UI.menuKeys(null);
    if (armExit && tab === home() && Store.settings.exitTwice !== false) { armBack(); }
    tabSel = Math.max(0, tabs.indexOf(tab));
    var tabEls = function () { return document.querySelectorAll('.tab'); };
    var paint = function () { tabEls().forEach(function (t, i) { t.classList.toggle('focus', i === tabSel); }); navScroll(); };
    var hintsEl = $('hints'), before = hintsEl.innerHTML;
    var done = function () { closeNav(); hintsEl.innerHTML = before; };
    var back = function () { done(); UI.menuBack(onBack); };
    document.body.classList.remove('nav-peek');
    document.body.classList.add('nav-open');
    navBadges(); navNow();
    paint();
    UI.hints([['', '▲ ▼  choose a screen'], ['', 'OK or ▶  open it', 'ok'], ['', 'Back  ' + (tab !== home() ? TAB_LABELS[home()] : 'exit TiviBro'), 'back']]);
    UI.menuKeys(function (a) {
      if (a === 'up') { tabSel = Math.max(0, tabSel - 1); paint(); }
      else if (a === 'down') { tabSel = Math.min(tabs.length - 1, tabSel + 1); paint(); }
      else if (a === 'ok' || a === 'right') {
        // Edit on phone is a shortcut, not a screen: it shows the editor's QR code over the screen you are on.
        if (tabs[tabSel] === 'who') { if (a === 'ok') { back(); Profiles.choose(); } }
        else if (tabs[tabSel] === 'editor') { if (a === 'ok') { back(); WebEdit.showJoin(); } }
        else if (tabs[tabSel] === 'report') { if (a === 'ok') { back(); Diag.openReport(); } }
        else if (tabs[tabSel] === tab) back(); else { done(); switchTab(tabs[tabSel]); }
      }
      else if (a === 'back') {
        if (tab !== home()) { done(); switchTab(home()); }
        else if (bankedBack()) { /* pressed before the menu bar and its message showed */ }
        else if (Store.settings.exitTwice !== false && Date.now() - backT > 2500 && !sysAsks()) { armBack(); }
        else { done(); onBack(); askExit(); }          // the screen has its keys back, should the answer be no
      }
      return true;
    });
  }

  /* More screens than the menu has room for (many sources added, a Kids profile's picks, bigger text): the list
     scrolls so the focused row and a row past it stay in sight, and an edge with more past it fades. */
  function navScroll() {
    var box = document.querySelector('.sidenav .tabs'), on = box && (box.querySelector('.tab.focus') || box.querySelector('.tab.on'));
    if (!box) return;
    if (on) {
      var top = on.offsetTop, h = on.offsetHeight, pad = h;
      if (top - pad < box.scrollTop) box.scrollTop = Math.max(0, top - pad);
      else if (top + h + pad > box.scrollTop + box.clientHeight) box.scrollTop = top + h + pad - box.clientHeight;
    }
    box.classList.toggle('more-up', box.scrollTop > 2);
    box.classList.toggle('more-down', box.scrollTop + box.clientHeight < box.scrollHeight - 2);
  }
  /* The small notes beside a menu row, filled each time the menu opens: games live now on Sports, recordings
     running on Recordings, and a dot on Settings when a newer TiviBro is waiting. */
  function navBadges() {
    var put = function (t, text, kind) {
      var b = document.querySelector('.tab[data-tab="' + t + '"] .nbadge'); if (!b) return;
      b.textContent = text || ''; b.className = 'nbadge' + (text || kind === 'dot' ? ' ' + kind : '');
    };
    /* Sports: your teams' games live now; only when you follow no team, every live game in your leagues (a whole
       night of college basketball made "38 live", which said little). */
    var live = 0, all = 0;
    try {
      if (typeof Sports !== 'undefined' && Sports.rows) {
        var seen = {};
        Sports.rows().forEach(function (r) {
          (r.items || []).forEach(function (g) {
            if (!g || g.state !== 'in' || seen[g.id]) return;
            seen[g.id] = 1; all++;
            if (Sports.follows && Sports.follows(g)) live++;
          });
        });
        if (!(typeof Teams !== 'undefined' && Teams.followed && Teams.followed().length)) live = all;
      }
    } catch (e) {}
    put('sports', live ? T('{n} live', { n: live }) : '', 'live');
    var rec = 0;
    try { if (typeof Record !== 'undefined' && Record.recs) rec = Record.recs.filter(function (r) { return r.status === 'recording'; }).length; } catch (e) {}
    put('recordings', rec ? T('REC {n}', { n: rec }) : '', 'rec');
    var upd = typeof Update !== 'undefined' && Update.state && Update.state.state === 'available';
    put('settings', '', upd ? 'dot' : '');
  }
  /* What's playing, at the foot of the open menu: the channel, what's on it and how far along it is.  Left out
     when nothing plays, and in a long menu that needs the room. */
  function navNow() {
    var el = $('navNow'); if (!el) return;
    var c = playing, nn = c && mode === 'live' && Parental.blockedOk(c) ? Epg.nowNext(c) : null, p = nn && nn.now;
    el.innerHTML = '';
    el.classList.toggle('hidden', !c || $('sidenav').classList.contains('dense'));
    if (!c) return;
    el.appendChild(U.el('div', 'nn-k', T('Playing')));
    el.appendChild(U.el('div', 'nn-ch', RAW(Library.name(c))));
    if (p) {
      el.appendChild(U.el('div', 'nn-p', RAW(p.t || '')));
      var bar = U.el('div', 'nn-bar'), fill = U.el('i');
      fill.style.width = Math.max(0, Math.min(100, (Date.now() - p.s) / Math.max(1, p.e - p.s) * 100)) + '%';
      bar.appendChild(fill); el.appendChild(bar);
    }
  }

  // Back to the top of the home screen arms the exit: one more Back closes TiviBro.
  function armExit() { if (tab === home() && Store.settings.exitTwice !== false) { armBack(); } }
  /* With the TV's own "Do you want to exit the app?" coming (webOS 6 and later), that box is the second
     step, so TiviBro shows no "Press Back again" of its own on top of it: the press that would have
     shown it goes straight to the TV's question. */
  /* A Back pressed before "Press Back again to exit" (or the menu bar it comes with) was on screen was
     waiting in the queue while the TV was busy: it doesn't count as the second press (discussion #36).
     The 2.5 seconds start once it shows. */
  var backSeen = 0;
  function armBack() {
    backT = Date.now(); backSeen = Infinity;
    if (!sysAsks()) U.toast('Press Back again to exit', 2500);
    UI.afterPaint(function (t) { backSeen = t; backT = Date.now(); });
  }
  function bankedBack() { return Date.now() - backT < 2500 && UI.keyAt() < backSeen; }
  function sysBack() {
    var sys = window.webOSSystem || window.PalmSystem;
    return window.webOS && webOS.platformBack ? function () { webOS.platformBack(); } : sys && sys.platformBack ? function () { sys.platformBack(); } : null;
  }
  function sysAsks() { var ver = typeof Caps !== 'undefined' && Caps.webosVersion ? Caps.webosVersion(navigator.userAgent) : 0; return ver >= 6 && !!sysBack(); }
  function exitArmed() { return tab === home() && Date.now() - backT < 2500; }
  function exitApp(confirmFirst) {
    if (bankedBack()) return;
    if ((confirmFirst || Store.settings.exitTwice) && Date.now() - backT > 2500 && !sysAsks()) { armBack(); return; }
    askExit();
  }
  /* Leaving from the remote asks first, the way the TV's own apps do.  webOS 6 and later show the TV's
     "Do you want to exit the app?" when the app hands Back to the system (platformBack); on webOS 4 and 5
     that just goes to the home screen, so TiviBro asks the same question itself. */
  function askExit() {
    var back = sysBack();
    if (sysAsks()) {
      Log.info('views', 'Exit from the remote: the TV asks to confirm');
      Log.closing(true);          // if the answer is yes, the TV closes TiviBro without telling it (issue #62)
      try { back(); return; } catch (e) { Log.stillHere(); }
    }
    UI.menu('Exit TiviBro?', [{ label: 'Exit', action: exitNow }, { label: 'Cancel', current: true }]);
  }
  /* Close TiviBro.  window.close() is how a webOS web app quits; if the TV ignores it, hand Back to the
     system (PalmSystem.platformBack), which leaves the app. */
  function exitNow() {
    Log.info('views', 'Exit from the remote');
    Log.closing();
    try { stopAll(); } catch (e) {}
    if (typeof Platform !== 'undefined' && Platform.exit()) return;                     // the Android app closes itself (android/tv)
    try { window.close(); } catch (e) {}
    setTimeout(function () {
      try { if (window.webOS && webOS.platformBack) webOS.platformBack(); else if (window.PalmSystem && PalmSystem.platformBack) PalmSystem.platformBack(); } catch (e) {}
    }, 300);
  }

  /* The remote map's screen for a tab (keymap.js contexts): the Channels screen, the guide, Movies and Shows (its home
     or its lists, as vod.js says), else none of them. */
  function keyContext(t) {
    if (t === 'live') return 'list';
    if (t === 'guide') return 'guide';
    if ((t === 'movies' || t === 'shows') && typeof Vod !== 'undefined' && Vod.keyContext) return Vod.keyContext();
    return 'other';
  }
  // Buttons that follow the remote map in the channel list.  Arrows, OK and Back stay fixed.
  function listMapped(a) {
    var b = a === 'hold' ? 'long:ok' : a;
    if (b.indexOf('long:') !== 0 && Keymap.fixed('list', b)) return null;
    if (b.indexOf('num') === 0) return null;
    return Keymap.get('list', b);
  }
  // Settings > Left and Right in the channel list: a page up and down (chanLR 'page') instead of the groups.
  function pageLR() { return Store.settings.chanLR === 'page'; }
  function openNav() { tabBar(function () { UI.setHandler(liveKeys); setZone(liveZone); }); }
  /* Remote buttons on the Channels screen: the group and channel lists, numbers to zap, the preview, moving a channel
     and the colour buttons. */
  function liveKeys(a) {
    if (pick) return pickKeys(a);
    if (lvis) return listVisKeys(a);
    if (moving) return moveKeys(a);
    if (a.indexOf('num') === 0) return zapDigit(a.slice(3)), true;
    var mapped = listMapped(a);
    if (mapped) { runAction(mapped, 'list'); return true; }
    if (zone === 'groups') {
      if (a === 'up') groupsVL.move(-1, true);              // past the first group: round to the last
      else if (a === 'down') groupsVL.move(1, true);       // past the last group: back to the first
      else if (a === 'left') openNav();
      else if (a === 'chup') groupsVL.page(-1);
      else if (a === 'chdown') groupsVL.page(1);
      else if (a === 'right' || a === 'ok') {
        groupDeb.cancel();
        var g = groupsVL.current();
        if (!g) return true;
        var go = function () { showGroup(g.id); Store.edits.lastGroup = g.id; Store.saveEdits(); setZone('channels'); };
        if (groupLocked(g)) Parental.gate('channels', { k: '', g: g.id }, go);
        else { if (g.id !== curGroup) showGroup(g.id); setZone('channels'); }
      }
      else if (a === 'back') groupsBack();
      return true;
    }
    if (a === 'up') chansVL.move(-1, true);
    else if (a === 'down') chansVL.move(1, true);
    else if (a === 'chup') chansVL.page(-1);
    else if (a === 'chdown') chansVL.page(1);
    else if (a === 'left') { if (barOn()) barStep(-1); else if (pageLR() && chansVL.sel > 0) chansVL.page(-1); else setZone('groups'); }
    else if (a === 'right' && barOn()) barStep(1);
    else if (a === 'right' && pageLR()) chansVL.page(1);
    else if (a === 'ok') {
      previewDeb.cancel();
      if (barOpens()) return true;
      var c = chansVL.current();
      if (!c) return true;
      /* Settings > Appearance > OK on a channel in the Channels screen (discussion #230): "Preview first" plays it in
         the window with the first OK and goes fullscreen with the second, as the Guide can. */
      if (!playing || playing.k !== c.k || mode !== 'live') { if (Store.settings.chanOk === 'preview') startChannel(c, true); else startChannel(c, false, goFull); }
      else goFull();
    }
    else if (a === 'back') { if (barOn()) groupsBack(); else { setZone('groups'); armExit(); } }
    return true;
  }

  /* ---------- remappable actions ---------- */
  function ctxChannel(ctx) { return ctx === 'player' ? playing : (zone === 'channels' ? chansVL.current() : null); }
  function openGroup(gid) {
    if (full) { if (mode !== 'live') return; overlay = true; ovGroup = gid; $('overlay').classList.remove('hidden'); $('osd').classList.add('hidden'); fillOverlay(playing && playing.k); return; }
    var gs = L.groups(true), i = gs.findIndex(function (g) { return g.id === gid; });
    if (i < 0) { U.toast(gid === L.RECENT ? 'No recent channels yet' : 'That group is empty'); return; }
    // The column drawn before this group was there (Recent's first channel): drawn again so the right row lights.
    if (groupsVL.items.length !== gs.length || !groupsVL.items[i] || groupsVL.items[i].id !== gid) groupsVL.setItems(gs, i);
    groupsVL.select(i); showGroup(gid); setZone('channels');
  }
  function leaveTo(t) { if (full) exitFull(true); switchTab(t); }
  /* Does a remote button's action (channel list, quick menu, guide, record, favorite and the rest) on the screen it
     was pressed on. */
  function runAction(act, ctx) {
    var c = ctxChannel(ctx);
    switch (act) {
      case 'none': return;
      case 'list': if (full) openOverlay(); return;
      case 'panel': if (full) openPanel(); return;
      // Info again while the panel is up (a live channel): what's on in full, then back to the short panel.
      case 'osd': if (full) { var ob = $('osd'); if (mode !== 'vod' && mode !== 'catchup' && !ob.classList.contains('hidden') && !ob.classList.contains('more')) { ob.classList.add('more'); osdMore(); osdActs(); } else ob.classList.remove('more'); osd(true); } return;
      case 'menu': if (ctx === 'player') playerMenu(); else if (zone === 'groups') groupMenu(groupsVL.current()); else chanMenu(c, curGroup); return;
      case 'chnext': if (full) zap(1); else chansVL.move(1); return;
      case 'chprev': if (full) zap(-1); else chansVL.move(-1); return;
      case 'last': if (!lastPlayed) { U.toast('No previous channel yet'); return; } if (full) lastChannel(); else startChannel(lastPlayed, false, goFull); return;
      case 'rewind':
        // Playing from the drive (live pause, the rewind buffer): ◀ always rewinds, never changes channel.
        if (playing && full && (Player.tshift || (Store.settings.rewindLeft !== false && (playing.arch || Player.liveWindow())))) rewindLive();
        else if (full) lastChannel();
        return;
      case 'restart': if (c && c.arch) watchFromStart(c); else U.toast('No catch-up on this channel'); return;
      // Recording (record.js): the channel's programme on now, or stop it; the Recordings screen.
      case 'record': recordNow(ctx === 'player' ? playing : c); return;
      case 'forward': forward(); return;
      case 'timeline': if (full && !scrubStart()) U.toast(T('Nothing to go back to on this channel')); return;
      case 'recordings': if (typeof Record !== 'undefined') { if (full) exitFull(true); Record.open(); } return;
      case 'playpause': playPause(); return;
      case 'guide': leaveTo('guide'); return;
      // The phone remote's Home key: the start screen (Settings > Appearance > Start screen), from anywhere.
      case 'home': leaveTo(home()); return;
      case 'search': leaveTo('search'); return;
      case 'settings': leaveTo('settings'); return;
      case 'editor': WebEdit.showJoin(); return;
      case 'movies': if (tabs.indexOf('movies') >= 0) leaveTo('movies'); return;
      case 'shows': if (tabs.indexOf('shows') >= 0) leaveTo('shows'); return;
      case 'live': if (full && (fullFrom === 'onnow' || fullFrom === 'media' || fullFrom === 'sports')) leaveTo('live'); else if (full) exitFull(); else switchTab('live'); return;
      case 'exit': if (full) exitFull(); return;
      case 'fav': if (c) { var on = L.toggleFav(c.k); if (on == null) return; favToast(c, on, function () { if (full) osd(true); }); refreshLists(true); if (full) osd(true); } return;
      case 'favorites': openGroup(L.FAV); return;
      case 'recents': if (full && mode === 'live' && playing) openStrip(); else openGroup(L.RECENT); return;
      case 'picture': cyclePicture(); return;
      case 'audio': audioMenu(); return;
      case 'cc': ccToggle(); return;
      case 'subs': subtitleMenu(); return;
      case 'sync': audioSync(); return;
      // The channel playing (in the window or the corner) fullscreen, from the list or the guide; with nothing playing,
      // the last one (discussion #248).
      case 'nowfull': {
        if (playing && mode === 'live') { if (!full) goFull(); return; }
        var lk = Store.edits.last, lc = lk && L.find(lk);
        if (lc && Parental.blockedOk(lc)) startChannel(lc, false, goFull);
        return;
      }
      case 'dialog': if (typeof Dialog !== 'undefined' && Dialog.available && (playing || mode === 'vod')) dialogMenu(); return;   // discussion #248
      case 'sleep': sleepMenu(); return;
      case 'reconnect': Player.retryNow(); return;
      case 'buffer': peekMeter(); return;
      case 'streaminfo': streamInfo(); return;
    }
  }
  // Play resumes, Pause pauses, a combined button toggles: Play on a playing stream never pauses it.
  function playPause() {
    var k = UI.playKey;
    // Live pause: paused to the USB drive, Play carries on from there.
    if (tsh && !Player.tshift) { if (k !== 'pause') tsResume(); return; }
    if ((k === 'pause' || (k !== 'play' && !Player.paused)) && livePause()) return;
    if (k === 'play') Player.setPaused(false); else if (k === 'pause') Player.setPaused(true); else Player.togglePause();
    if (full) osd(true);
  }
  /* Aspect (discussion #31): remembered for the channel on live TV and for the movie or episode
     (its "vod:<id>" key) when one is playing; elsewhere it changes the default. */
  function aspectTarget() { return mode === 'live' ? playing : mode === 'vod' ? Player.current : null; }
  function cyclePicture() {
    var k = Player.ASPECTS.map(function (a) { return a[0]; });
    var c = aspectTarget(), on = Player.displayFor(c), i = k.indexOf(on), nk = on, first = {}, look = Player.aspectLooks(on);
    // Skip shapes that come out the same on this picture as one before them, or as the one on (Fill, 16:9 and
    // 4:3 to 16:9 on a 4:3 picture, issue #69).
    k.forEach(function (m) { var l = Player.aspectLooks(m); if (l && !first[l]) first[l] = m; });
    for (var n = 0; n < k.length; n++) {
      nk = k[(i + 1 + n) % k.length]; var l = Player.aspectLooks(nk);
      if (!l || (first[l] === nk && l !== look)) break;
    }
    Player.setAspect(nk, c);
    U.toast(!c ? T('Aspect: {x}', { x: T(Player.aspectName(nk)) }) : 'Aspect: ' + Player.aspectName(nk) + (mode === 'vod' ? ' for this video' : ' for this channel'));
  }
  /* Audio track: each track with its language, its sound (Dolby Digital 5.1, DTS-HD MA 7.1, AAC stereo) and its
     name in the file (Commentary, Descriptive audio), read by the TiviBro service for movies and episodes from files
     (the TV's own list only has a language).  A commentary or a described track says so. */
  var CODEC_NAMES = { ac3: 'Dolby Digital', eac3: 'Dolby Digital Plus', truehd: 'Dolby TrueHD', dts: 'DTS', aac: 'AAC', mp3: 'MP3', mp2: 'MP2', flac: 'FLAC', opus: 'Opus', vorbis: 'Vorbis', mlp: 'MLP' };
  function chName(n) { return n >= 8 ? '7.1' : n === 7 ? '6.1' : n === 6 ? '5.1' : n === 2 ? 'stereo' : n === 1 ? 'mono' : n ? n + ' channels' : ''; }
  /* The audio track menu: each track with its language and channels (5.1, stereo), or the file's tracks through the
     converter. */
  function audioMenu() {
    var tracks = Player.audioTracks();
    if (tracks.length < 2) return fileAudio();
    var show = function (info) {
      var a = info && info.audio && info.audio.length === tracks.length ? info.audio : null;
      UI.menu('Audio track', tracks.map(function (t, i) {
        var x = a && a[i], d = Player.describeTrack ? Player.describeTrack({ label: (t.label || '') + ' ' + (x && x.title || ''), lang: t.lang, kind: t.kind, ch: x ? x.channels : t.ch }) : {};
        var lang = Subs.langName ? Subs.langName(U.lang(x && x.lang || t.lang || t.label) || '') : '';
        var sound = x ? [x.codec === 'dts' && /MA/i.test(x.profile) ? 'DTS-HD MA' : x.codec === 'dts' && /HD|X/i.test(x.profile) ? 'DTS-HD' : CODEC_NAMES[x.codec] || String(x.codec || '').toUpperCase(), chName(x.channels)].filter(Boolean).join(' ') : '';
        var what = d.commentary ? 'Commentary' : d.ad ? 'Descriptive audio' : '';
        var label = [lang || t.label, sound].filter(Boolean).join('  ·  ') || t.label;
        var sub = [t.on ? 'playing' : '', what, x && x.title && !/^(stereo|surround|5\.1|7\.1|english|main)$/i.test(x.title) && x.title.toLowerCase() !== (lang || '').toLowerCase() ? x.title : ''].filter(Boolean).join('  ·  ');
        return { label: label, sub: sub, current: t.on, action: function () { Player.setAudio(t.id); if (mode === 'vod' && vod && Subs.rememberAudio) Subs.rememberAudio(vod.meta, t); } };
      }));
    };
    var src = mode === 'vod' && vod && typeof SeekPrev !== 'undefined' ? SeekPrev._source(vod.url) : '';
    if (!src || typeof Convert === 'undefined' || !Convert.probe) return show(null);
    // The file's own track list (cached after the first time), or the plain one if it takes more than 2 s.
    var done = false, t0 = setTimeout(function () { if (!done) { done = true; show(null); } }, 2000);
    Convert.probe(src).then(function (info) { if (done) return; done = true; clearTimeout(t0); show(info); }, function () { if (done) return; done = true; clearTimeout(t0); show(null); });
  }
  /* The TV's own player lists one audio track or none for many MKV movies on webOS 6 and older (issue #251): the
     file's own tracks (Convert.probe, the converter's program), and the one picked plays through the helper
     (Player.fileAudio).  Without the converter it's offered first; a live channel has just what it says. */
  function fileAudio() {
    var src = mode === 'vod' && vod && typeof SeekPrev !== 'undefined' ? SeekPrev._source(vod.url) : '';
    var one = function () { U.toast('This stream has one audio track'); };
    if (!src || typeof Convert === 'undefined' || !Convert.probe || !Player.fileAudio) return one();
    var list = function () {
      Convert.probe(src).then(function (info) {
        var a = info && info.audio || [];
        if (a.length < 2) return one();
        UI.menu('Audio track', a.map(function (x, i) {
          var lang = Subs.langName ? Subs.langName(U.lang(x.lang || '') || '') : '';
          var sound = [CODEC_NAMES[x.codec] || String(x.codec || '').toUpperCase(), chName(x.channels)].filter(Boolean).join(' ');
          return { label: [lang || T('Track {n}', { n: i + 1 }), sound].filter(Boolean).join('  ·  '), sub: i === 0 ? T('playing') : x.title || '', current: i === 0,
            action: function () { if (i) Player.fileAudio(i, info); } };
        }));
      }, one);
    };
    Convert.status(true).then(function (s) {
      if (s && s.state === 'ready') return list();
      Convert.offer('', false, function (got) { if (got) list(); }, T('The TV\'s player doesn\'t list this movie\'s other audio tracks.  The audio converter can read them and play the one you pick.'));
    }, one);
  }
  function sleepMenu() {
    UI.menu('Sleep timer', [15, 30, 45, 60, 90, 120].map(function (m) {
      return { label: m + ' minutes', action: function () { sleepAt = Date.now() + m * 60000; sleepWarned = false; U.toast('Playback stops at ' + U.hhmm(sleepAt)); } };
    }).concat([{ label: 'Off', action: function () { sleepAt = 0; U.toast('Sleep timer off'); } }]));
  }

  /* ---------- multi-select ---------- */
  function startPick(first) {
    pick = new Set(first ? [first] : []);
    chansVL.refresh(); hintsFor();
  }
  /* ---------- moving a channel inside its group ----------
     Up and down carry the channel, Channel +/− a page at a time, OK or Back puts it down.
     Works in your groups and in the provider's (Settings keep "Your order" for that group). */
  var moving = null;
  function startMove(c) {
    if (!c || !L.canReorder(curGroup)) return;
    moving = c.k;
    chansVL.refresh();
    UI.hints([['', '▲ ▼  move    CH +/−  a page'], ['', 'OK or Back  done']]);
    U.toast('Moving ' + L.name(c) + '.  ▲ ▼ to move, OK when done.', 4000);
  }
  function endMove() { moving = null; chansVL.refresh(); hintsFor(); U.toast('Channel order saved'); }
  function moveKeys(a) {
    var step = a === 'up' ? -1 : a === 'down' ? 1 : a === 'chup' ? -(chansVL.visible - 1) : a === 'chdown' ? chansVL.visible - 1 : 0;
    if (step) {
      if (L.moveInGroup(curGroup, moving, step)) {
        var list = L.channels(curGroup), i = list.findIndex(function (x) { return x.k === moving; });
        chansVL.setItems(list, Math.max(0, i));
      }
    }
    else if (a === 'ok' || a === 'back' || a === 'hold') endMove();
    return true;
  }
  /* Remote buttons when picking a channel from the list (for Multiview, a backup or the like): up and down, pages, OK
     to pick. */
  function pickKeys(a) {
    if (a === 'up') chansVL.move(-1, true);
    else if (a === 'down') chansVL.move(1, true);
    else if (a === 'chup') chansVL.page(-1);
    else if (a === 'chdown') chansVL.page(1);
    else if (a === 'ok') {
      var c = chansVL.current();
      if (c) { if (pick.has(c.k)) pick.delete(c.k); else pick.add(c.k); chansVL.refreshWhere(function (x) { return x === c; }); hintsFor(); }
    }
    else if (a === 'red' || a === 'hold') {
      var keys = Array.from(pick);
      UI.menu(pick.size + ' selected', [
        keys.length && { label: 'Copy to group…', action: function () { endPick(); copyMenu(keys, keys.length + ' channels'); } },
        keys.length && movable(curGroup) && { label: 'Move to group…', action: function () { var from = curGroup; endPick(); copyMenu(keys, keys.length + ' channels', from); } },
        keys.length && { label: 'Add to Favorites', action: function () { var n = L.copyTo(L.FAV, keys); U.toast(n + ' added to Favorites'); endPick(); } },
        keys.length && { label: 'Hide selected', action: function () { keys.forEach(function (k) { L.hideChannel(k, true); }); U.toast('Hidden.  Restore them in Settings.'); endPick(); } },
        { label: 'Select all in group', action: function () { chansVL.items.forEach(function (c) { pick.add(c.k); }); chansVL.refresh(); hintsFor(); } },
        { label: 'Clear selection', action: function () { pick.clear(); chansVL.refresh(); hintsFor(); } },
        { label: 'Done', action: endPick }
      ]);
    }
    else if (a === 'back') endPick();
    return true;
  }
  function endPick() { pick = null; refreshLists(true); hintsFor(); }

  /* ---------- fullscreen ---------- */
  // A lone press acts at once; presses in quick succession (surfing, holding the button) wait until
  // the remote rests, so a burst opens one stream instead of many.  Busy answers from providers
  // that allow one connection are retried by the player if surfing still trips them.
  function burstCommit(fn, wait) {
    var last = 0, deb = U.debounce(fn, wait);
    return function () {
      var now = Date.now(), lone = now - last > 700;
      last = now;
      if (lone) { deb.cancel(); fn(); } else deb();
    };
  }
  var zapIdx = -1, zapCommit = burstCommit(function () {
    var list = L.channels(zapGroup()), c = list[zapIdx];
    if (c && (!playing || playing.k !== c.k || mode !== 'live')) startChannel(c, false);
  }, 300);

  /* The group CH + and CH − go through: a radio station playing (discussion #621) goes through the stations of the
     Radio screen's group it was started from, or else its own group's stations; any other channel through the
     channel list's group. */
  function radioGroup() {
    if (!playing || mode !== 'live' || !L.isRadio || !L.radioApart() || !L.isRadio(playing)) return null;
    var g = typeof Radio !== 'undefined' && Radio.group;
    var has = function (gid) { return gid && L.radioChannels(gid).some(function (c) { return c.k === playing.k; }); };
    if (has(g)) return g;
    if (has(L.homeOf(playing))) return L.homeOf(playing);
    return L.RADIO_ALL;
  }
  function zapGroup() { return radioGroup() || curGroup; }
  /* A channel started from somewhere else (Search, Movies on now, the phone, a reminder): the channel list and
     the guide follow it to its own group, so zapping goes through its neighbours and Back lands on it there,
     not on an empty list or a channel from the group looked at before (issue #63). */
  function followPlaying() {
    if (!playing || mode !== 'live') return;
    if (radioGroup()) return;                    // a radio station zaps through the Radio screen's stations, not a channel group
    var k = playing.k, has = function (gid) { return L.channels(gid).some(function (c) { return c.k === k; }); };
    if (curGroup && has(curGroup)) return;
    var g = playing.g && !Store.edits.hiddenGroups[playing.g] && has(playing.g) ? playing.g : L.ALL;
    showGroup(g);
    Store.edits.lastGroup = g; Store.saveEdits();
    var gi = groupsVL.items.findIndex(function (x) { return x && x.id === g; });
    if (gi >= 0) groupsVL.select(gi);
  }
  function goFull() {
    // From another screen (Search...): Back goes to the start screen, the guide or Channels.  From Movies on
    // now, Back goes back to it, on the same movie.
    if (!full) fullFrom = tab === 'live' || tab === 'guide' || tab === 'onnow' || tab === 'media' || tab === 'sports' || tab === 'radio' ? tab : home() === 'live' ? 'live' : 'guide';
    followPlaying();
    full = true;
    document.body.classList.add('full');
    stage.classList.remove('preview', 'off'); stage.classList.add('full');
    Player.upgrade(false);
    // Rewind buffer on: a channel brought to fullscreen from its window plays from the drive from now on.
    if (mode === 'live' && playing && !tsh && !Player.tshift && tsAlways(playing)) startBuffered(playing);
    zapIdx = L.channels(zapGroup()).findIndex(function (c) { return playing && c.k === playing.k; });
    UI.setHandler(fullKeys);
    Keymap.setContext('player');
    osd(true);
  }
  /* away: leaving fullscreen for another screen (the side menu, a button for another screen), not Back. */
  function exitFull(away) {
    if ((fullFrom === 'onnow' || fullFrom === 'media' || fullFrom === 'sports' || fullFrom === 'radio') && (away || tab !== fullFrom)) fullFrom = home() === 'live' ? 'live' : 'guide';
    closePanel(); closeStrip();
    peekUntil = 0; clearTimeout(peekT);
    // The buffer meter called up with its key goes with the full screen (no stats come after a movie stops to hide it).
    if (Store.settings.meter !== 'always' || mode === 'vod') meter.classList.add('hidden');
    full = false; overlay = false;
    // The guide's own buttons again (as switchTab sets them): 'other' here left its Hold Green and friends unmapped
    // after Back from fullscreen, so a held Green ran Green's press over and over (discussion #36).
    Keymap.setContext(keyContext(tab));
    $('overlay').classList.add('hidden');
    document.body.classList.remove('full');
    stage.classList.remove('full'); stage.classList.add('preview');
    $('osd').classList.add('hidden');
    if (mode === 'vod') {
      var v = vod;
      vodSeekCommit();
      // Said in the log: a report showed a movie starting four times in 25 s with nothing between (#369), which
      // was the viewer leaving and opening it again (each resume 5 s before where it stopped), not a fault.
      if (v && v.meta) Log.info('player', 'Stopped "' + (v.meta.title || 'video') + '" at ' + Math.round(Player.position || 0) + 's (left fullscreen)');
      Vod.stopped(); Media.stopped();
      if (typeof SeekPrev !== 'undefined') SeekPrev.stop();
      vod = null; mode = 'live'; Player.stop(); playing = null; stage.classList.add('off'); Subs.reset();
      if (v && v.onExit) v.onExit();
      return;
    }
    /* The rewind buffer keeps playing in the guide's (or Channels') window: before, it was stopped and the channel
       tuned again from the provider every time you left fullscreen, and fullscreen again started a new
       buffer.  A pause you made yourself still ends here, back to live. */
    if (tsh && tsh.always && mode === 'live' && playing && tsh.c.k === playing.k && fullFrom !== 'onnow' && fullFrom !== 'media' && fullFrom !== 'sports') { tsCard(null); if (Player.paused && Player.setPaused) Player.setPaused(false); }
    else if (tsh && mode === 'live') { var tpc = tsh.c; tsEnd(); if (playing && playing.k === tpc.k) { Player.stop(); afterTs(function () { if (playing && playing.k === tpc.k && !full) startChannel(tpc, true); }); } }
    // Back to the Radio screen: the station plays on there (radio.js shows what's playing beside the list).
    if (fullFrom === 'radio' && typeof Radio !== 'undefined') {
      // A TV channel picked from there (a number typed): no picture to keep under the list, so it stops.
      if (playing && !L.isRadio(playing)) { Player.stop(); lastPlayed = playing; playing = null; }
      stage.classList.add('off');
      Keymap.setContext('other');
      Radio.resume();
      return;
    }
    // Back to Movies on now (or My media, after a movie on a live channel): no window for the picture, so the channel stops.
    if (fullFrom === 'onnow' || fullFrom === 'media' || fullFrom === 'sports') {
      if (typeof SeekPrev !== 'undefined') SeekPrev.stop();
      mode = 'live'; cu = null; Player.stop();
      if (playing) lastPlayed = playing;
      playing = null; stage.classList.add('off');
      Keymap.setContext('other');
      if (fullFrom === 'media') Media.open(true); else if (fullFrom === 'sports') SportsHub.resume(); else OnNow.resume();
      return;
    }
    if (mode === 'catchup' && playing) { mode = 'live'; cu = null; Player.play(playing, { preview: true }); }
    Player.upgrade(true);
    // Back from fullscreen returns to where you came from, with the picture still playing there.
    followPlaying();
    if (fullFrom === 'guide') { if (tab !== 'guide') doSwitch('guide'); else { Guide.resume(playing && playing.k); placePreview(); } return; }
    if (tab !== 'live') doSwitch('live');
    placePreview();
    UI.setHandler(liveKeys);
    if (playing) {
      var i = L.channels(curGroup).findIndex(function (c) { return c.k === playing.k; });
      if (i >= 0) chansVL.select(i);
    }
    setZone('channels');
    updateInfo();
  }

  function fmtDur(s) { s = Math.max(0, Math.floor(s)); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + U.pad(m) : m) + ':' + U.pad(x); }

  /* The full details of what's on now (Info pressed twice): the programme's kind, year, season and episode,
     TMDB's movie or series line, and the summary (the guide's, else TMDB's), with Hide spoilers kept. */
  function osdMore() {
    var box = $('osdMore'), c = playing; if (!box) return; box.innerHTML = '';
    var nn = c && Epg.nowNext(c), p = nn && nn.now;
    if (!p) { box.appendChild(U.el('p', 'om-desc', T('No guide information for this channel.'))); return; }
    var d = progDetails(c, p);
    var line = [d.kind].concat(d.meta).filter(Boolean).join('   ·   ');
    if (line) box.appendChild(U.el('div', 'om-meta', line));
    box.appendChild(U.el('p', 'om-desc', d.desc || T('The guide has no summary for this programme.')));
  }
  /* What's known about a programme beyond the guide's title, for the full info panel and the recent channels grid:
     its kind (Movie, Series, Sports, News, Kids, Documentary) and its colour key (the guide's k-m, k-s ...), the
     details after it (year, rating, genre, episode), the summary (TMDB's when the guide's is short; hidden by Hide
     spoilers for a new episode) and the poster TMDB has. */
  function progDetails(c, p) {
    var mv = typeof Movies !== 'undefined' ? Movies.of(c, p) : null, sh = !mv && typeof Series !== 'undefined' ? Series.of(c, p) : null;
    var se = sh && p.ep ? Series.episode(sh, p.ep) : null, gd = Epg.desc(c, p) || '';
    var KIND = { s: 'Sports', n: 'News', c: 'Kids', d: 'Documentary' };
    var kind = mv || p.mv ? 'Movie' : sh ? 'Series' : KIND[p.k] || '';
    var key = mv || p.mv ? 'm' : KIND[p.k] ? p.k : '';
    var meta = mv ? [mv.year, mv.cert, U.runtime(mv.runtime), mv.genre, mv.rating ? '★ ' + mv.rating + ' TMDB' : '']
      : sh ? [p.ep, se && se.t, sh.network, sh.genre, sh.rating ? '★ ' + sh.rating + ' TMDB' : '']
      : [p.y, p.ep, p.n ? T('New') : ''];
    if ((!gd || gd.length < 60) && mv && mv.plot) gd = mv.plot;
    if ((!gd || gd.length < 60) && sh) gd = (se && se.plot) || sh.plot || gd;
    var now = Date.now(), spoil = Store.settings.noSpoilers && !p.up && (p.n || (p.s > now && !!(sh || mv || p.ep) && p.k !== 'n' && p.k !== 's'));
    if (spoil && gd) gd = T('Summary hidden, a new episode (Hide spoilers is on).');
    return { kind: kind ? T(kind) : '', key: key, meta: meta.filter(Boolean).map(String), desc: gd, poster: (mv && mv.poster) || (sh && sh.poster) || '' };
  }
  /* The second OK (or Info) on a live channel shows what's on in full and, under it, the quick actions as a row of
     pills: six of them and More, which opens the whole quick panel.  ◀ ▶ pick one, OK does it, ▼ opens the recent
     channels strip, Back closes.  So the actions are one press away whatever OK is set to. */
  var oa = null;
  var OA_FIRST = ['pause', 'rec', 'start', 'fav', 'audio', 'subs', 'multi'];     // the usual six (the first that the channel has), when the quick menu keeps its own order
  var OA_VALUE = { audio: 1, subs: 1, cc: 1, dialog: 1, sleep: 1 };     // pills that say what's on beside their name
  // Pills that change something and leave the panel up: Pause (and Rewind, Forward) too, so Play is right there after.
  var OA_STAY = { pause: 1, fav: 1, cc: 1, scores: 1, more: 1 };
  // The six pills: the first six of your own order (Settings > Remote and buttons > Quick menu buttons), else the
  // usual six that this channel has, topped up from the rest.
  function oaPick(all) {
    if ((Store.settings.qpOrder || []).length) return all.slice(0, 6);
    var first = OA_FIRST.map(function (id) { return all.filter(function (x) { return x.id === id; })[0]; }).filter(Boolean);
    return first.concat(all.filter(function (x) { return first.indexOf(x) < 0 && x.id !== 'list' && x.id !== 'guide'; })).slice(0, 6);
  }
  // Draws the pills for the channel playing.  keep: the same pill stays lit (after one that leaves the panel up).
  function osdActs(keep) {
    var box = $('osdActs'), o = $('osd'); if (!box) return;
    box.innerHTML = '';
    if (!full || mode !== 'live' || !playing) { oa = null; o.classList.remove('has-acts'); return; }
    // More shows every quick action here as pills (rows of them), in place of the six; the old quick menu isn't used.
    var all = keep && oa && oa.all, items = all ? qpActions() : oaPick(qpActions());
    if (!all) items.push({ id: 'more', label: 'More', icon: 'more', run: function () { if (oa) oa.all = true; } });
    oa = { items: items, all: all, col: keep && oa ? Math.min(oa.col, items.length - 1) : 0, k: playing.k, at: keep && oa ? oa.at : Date.now() };
    box.classList.toggle('all', !!all);
    items.forEach(function (it, i) {
      var b = U.el('div', 'oa-p clickable'); b.setAttribute('data-id', it.id);
      b.innerHTML = '<svg viewBox="0 0 24 24" class="qico">' + (it.icon === 'more' ? '<circle class="fill" cx="5" cy="12" r="1.8"/><circle class="fill" cx="12" cy="12" r="1.8"/><circle class="fill" cx="19" cy="12" r="1.8"/>' : QP_ICONS[it.icon] || '') + '</svg>';
      b.appendChild(U.el('span', '', T(it.label)));
      if (it.v && OA_VALUE[it.id]) b.appendChild(U.el('span', 'v', T(it.v)));
      b.addEventListener('mousemove', function () { if (UI.pointer && oa && oa.col !== i) { oa.col = i; oaFocus(); } });
      b.addEventListener('click', function () { if (!oa) return; oa.col = i; oa.at = 0; oaKeys('ok'); });
      box.appendChild(b);
    });
    if (qpRecents().length) { var h = U.el('span', 'oa-hint'); UI.hintBody(h, '', '▼  ' + T('Recent channels')); box.appendChild(h); }
    o.classList.add('has-acts');
    oaFocus();
  }
  function oaFocus() {
    var ps = $('osdActs').querySelectorAll('.oa-p');
    for (var i = 0; i < ps.length; i++) ps[i].classList.toggle('focus', !!oa && oa.col === i);
  }
  /* With every action shown the pills wrap into rows: dir 1 or -1 moves to the nearest pill in the row below or above
     (by where its middle is).  False when there's no row that way. */
  function oaRow(dir) {
    var ps = $('osdActs').querySelectorAll('.oa-p'), cur = ps[oa.col]; if (!cur) return false;
    var y = cur.offsetTop, x = cur.offsetLeft + cur.offsetWidth / 2, rowY = null, best = -1, bd = 1e9;
    for (var i = 0; i < ps.length; i++) {
      var t = ps[i].offsetTop;
      if (dir > 0 ? t <= y : t >= y) continue;
      if (rowY === null || (dir > 0 ? t < rowY : t > rowY)) { rowY = t; best = -1; bd = 1e9; }
      if (t !== rowY) continue;
      var d = Math.abs(ps[i].offsetLeft + ps[i].offsetWidth / 2 - x);
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) return false;
    oa.col = best; return true;
  }
  /* The pills' keys while the full panel is up; false for a key they leave to the player (Info, ▲, the channel
     buttons).  An OK within 400 ms of the pills appearing is the press that opened them bouncing. */
  function oaKeys(a) {
    var o = $('osd');
    if (!oa || mode !== 'live' || o.classList.contains('hidden') || !o.classList.contains('more')) return false;
    if (playing && oa.k !== playing.k) osdActs();
    if (a === 'left' || a === 'right') { oa.col = U.clamp(oa.col + (a === 'left' ? -1 : 1), 0, oa.items.length - 1); oaFocus(); osd(true); return true; }
    // ▲ ▼ with every action shown: the row above or below.  ▼ from the last row: the recent channels strip (its All
    // recent tile opens them all), not the old quick menu's row.
    if ((a === 'up' || a === 'down') && oa.all && oaRow(a === 'down' ? 1 : -1)) { oaFocus(); osd(true); return true; }
    if (a === 'up' && oa.all) return true;
    if (a === 'down') { if (qpRecents().length) openStrip(); return true; }
    if (a === 'back') { o.classList.add('hidden'); o.classList.remove('more'); return true; }
    if (a !== 'ok') return false;
    if (Date.now() - oa.at < 400) return true;
    var it = oa.items[oa.col]; if (!it) return true;
    if (!OA_STAY[it.id]) { o.classList.add('hidden'); o.classList.remove('more'); }
    it.run();
    if (OA_STAY[it.id] && !o.classList.contains('hidden')) { osdActs(true); osd(true); }
    return true;
  }
  /* The title over the timeline: its title logo (Plex's clear logo) when it has one, else its name.  The picture is
     put in once, not on every refresh of the bar. */
  function osdTitle(m) {
    var nm = $('osdName'), top = nm.parentNode;
    // A logo is taller than a line of text: the episode's name and the chips beside it sit at its middle (app.css).
    if (top) top.classList.toggle('with-logo', !!m.logo);
    if (!m.logo) { nm._logo = ''; nm.textContent = m.title; return; }
    if (nm._logo === m.logo) return;
    nm._logo = m.logo; nm.textContent = '';
    var im = U.el('img', 'osd-logo'); im.alt = m.title || '';
    im.onerror = function () { nm.textContent = m.title; if (top) top.classList.remove('with-logo'); };
    im.src = m.logo; nm.appendChild(im);
  }
  /* Subtitles stay above the player's panel: while it shows, --sub-osd is its height, and the subtitles (text and
     Blu-ray pictures, app.css) move up by that much; back down when it hides.  One observer of the panel's class, no
     timer. */
  function liftSubtitles() {
    var o = $('osd'); if (!o || typeof MutationObserver === 'undefined') return;
    var root = document.documentElement, last = -1;
    function set() {
      var h = full && !o.classList.contains('hidden') ? Math.max(0, o.offsetHeight - 30) : 0;
      if (h !== last) { last = h; root.style.setProperty('--sub-osd', h + 'px'); }
    }
    new MutationObserver(set).observe(o, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(set).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
  /* The channel's logo in the info panel, before its number and name (none for a movie, or when Settings >
     Playback has it off).  A logo that doesn't load hides itself. */
  function osdLogo(c) {
    var im = $('osdChLogo'); if (!im) return;
    var want = c && Store.settings.osdLogo !== false ? logoOf(c) || '' : '';
    if (!want) { im.classList.add('hidden'); im.removeAttribute('src'); return; }
    if (im.getAttribute('src') === want && !im._bad) { im.classList.remove('hidden'); return; }
    im._bad = false; im.onerror = function () { im._bad = true; im.classList.add('hidden'); };
    im.onload = function () { if (!im._bad) im.classList.remove('hidden'); };
    im.src = want;
  }
  /* The live parts of the info panel: start and end times either side of the bar, the minutes left, and Up next
     as a card ([live]: on now and watched live; [nn]: the guide's now and next for the channel shown).  Otherwise
     (a movie, catch-up, behind live, no guide) none of it, and on a channel the plain "Next" line. */
  function osdLive(live, nn) {
    var o = $('osd'), nx = $('osdNext');
    o.classList.toggle('live', !!live);
    $('osdS').textContent = live ? U.hhmm(nn.now.s) : '';
    $('osdE').textContent = live ? U.hhmm(nn.now.e) + '   ·   ' + I18n.t('{n} min left', { n: Math.max(1, Math.round((nn.now.e - Date.now()) / 60000)) }) : '';
    if (mode !== 'live') return;
    nx.innerHTML = '';
    if (!nn || !nn.next) return;
    if (live) { nx.appendChild(U.el('small', '', T('Up next') + '  ·  ' + U.hhmm(nn.next.s))); nx.appendChild(U.el('b', '', nn.next.t)); }
    else nx.textContent = T('Next') + '  ' + U.hhmm(nn.next.s) + '  ' + nn.next.t;
  }
  /* The poster of what's up next (a movie or series TMDB knows, as in the guide), inside the Up next card, when
     the channel is watched live and Settings > Playback > Programme poster in the info panel is on.  c: null hides it.
     A poster that doesn't load hides itself, as the channel's logo does. */
  function osdPoster(c, p) {
    var im = $('osdLivePoster'), o = $('osd'); if (!im) return;
    var want = '';
    if (c && p && Store.settings.osdPoster !== false) {
      var mv = typeof Movies !== 'undefined' ? Movies.of(c, p) : null, sh = !mv && typeof Series !== 'undefined' ? Series.of(c, p) : null;
      want = (mv && mv.poster) || (sh && sh.poster) || '';
      // Not looked up yet (the guide's scan reaches the next three hours in turns): asked now, the panel drawn again after.
      if (!mv && !sh && typeof Movies !== 'undefined' && Movies.ask) Movies.ask(c, p, function () { if (full && !$('osd').classList.contains('hidden')) osd(false); });
    }
    var show = function (on) { im.classList.toggle('hidden', !on); o.classList.toggle('has-lposter', on); };
    if (!want) { show(false); im.removeAttribute('src'); return; }
    if (im.getAttribute('src') === want) { show(!im._bad); return; }
    im._bad = false; show(false);
    im.onerror = function () { im._bad = true; show(false); };
    im.onload = function () { if (!im._bad && im.getAttribute('src') === want) show(true); };
    im.src = want;
  }
  /* The game strip under the programme (field.js): during a football game ESPN is following, the down and distance,
     who has the ball and the last play, with the field beside them.  c and p: the channel and its programme on now,
     watched live; null hides it, as does Settings > Playback > Game drawing in the info panel.  The game's
     league is read again when what's loaded is older than half a minute, and the panel drawn again then. */
  function osdGame(c, p) {
    var box = $('osdGame'); if (!box) return;
    var g = c && p && Store.settings.osdField !== false && typeof Field !== 'undefined' ? Field.gameFor(c, p) : null;
    if (g && g.state === 'in' && Sports.refreshToday && !osdGame.asked) {
      osdGame.asked = true;
      Sports.refreshToday([g.lg], false).then(function () { osdGame.asked = false; });
    }
    // As it stood when the picture on screen was live (field.js asWatched): ESPN runs ahead of the stream.
    if (g) g = Field.asWatched(g, c);
    if (g && typeof Arena !== 'undefined') Arena.want(g);
    var f = g && Field.el(g, 'big');
    box.innerHTML = '';
    box.classList.toggle('hidden', !f);
    if (!f) return;
    if (!g.sit) return osdArena(box, g, f);
    var s = g.sit, say = U.el('div', 'og-say'), down = U.el('div', 'og-down', s.text || s.short);
    if (s.red) down.appendChild(U.el('span', 'og-red', T('RED ZONE')));
    say.appendChild(down);
    var a = g.teams[0], b = g.teams[1];
    var outs = s.outs && s.outs[0] != null ? '   ·   ' + T('Timeouts') + ' ' + a.abbr + ' ' + s.outs[0] + ', ' + b.abbr + ' ' + s.outs[1] : '';
    if (s.poss) say.appendChild(U.el('div', 'og-sub', T('{x} ball', { x: s.poss }) + outs));
    if (s.last) say.appendChild(U.el('div', 'og-last', s.last));
    box.appendChild(say);
    box.appendChild(f);
  }
  /* The info panel's strip for a hockey or basketball game (arena.js): the score and clock as they stood when the
     picture was live, the last shot in ESPN's words, and the rink or court f beside them. */
  function osdArena(box, g, f) {
    var a = g.teams[0], b = g.teams[1], say = U.el('div', 'og-say');
    say.appendChild(U.el('div', 'og-down', a.abbr + ' ' + (a.score != null ? a.score : '') + '   ·   ' + b.abbr + ' ' + (b.score != null ? b.score : '') + (g.detail ? '   ·   ' + g.detail : '')));
    var w = Field.words(g);
    if (w) say.appendChild(U.el('div', 'og-last', w));
    box.appendChild(say);
    box.appendChild(f);
  }
  /* The chip that says dialogue boost, night mode or even volume is on (dialog.js), in place of a message on every
     channel change: in the info panel's top row, and in the number shown while zapping when the panel is off. */
  var FX_ICON = '<svg viewBox="0 0 22 18" aria-hidden="true"><path d="M2 7v4M6 4v10M10 1v16M14 5v8M18 7v4"/></svg>';
  function osdFx(el) {
    if (!el) return;
    var d = typeof Dialog !== 'undefined' && Dialog.available && Dialog.wanted() ? Dialog : null;
    if (!d) { el.classList.add('hidden'); return; }
    var what = d.level() !== 'off' ? T('Dialogue boost') : d.night() ? T('Night mode') : T('Even volume');
    if (el._fx !== what) { el._fx = what; el.innerHTML = FX_ICON; el.appendChild(document.createTextNode(what)); }
    el.classList.remove('hidden');
  }
  /* Shows or hides the info panel over a full screen channel or movie: name, programme, times, progress and the
     buttons.  ch: the channel it's about when not the one playing. */
  function osd(show, ch) {
    if (!full) return;
    if (mode !== 'vod') { $('osdName')._logo = ''; $('osdName').parentNode.classList.remove('with-logo'); }   // a channel's name goes there instead
    if (mode !== 'vod' && typeof SeekPrev !== 'undefined') SeekPrev.hide();
    var o = $('osd'), poster = $('osdPoster');
    o.classList.toggle('vod', mode === 'vod' || mode === 'catchup');
    if (poster) { var want = mode === 'vod' && vod && vod.meta.poster || ''; if ((poster.getAttribute('src') || '') !== want) { if (want) poster.src = want; else poster.removeAttribute('src'); } }
    if (mode === 'vod' && vod) {
      var m = vod.meta;
      $('osdNum').textContent = ''; osdTitle(m); $('osdGroup').textContent = m.sub || ''; osdLogo(null);
      var d = Player.duration, pos = vs.pending != null ? vs.pending : Player.position, jump = vs.pending != null ? vs.pending - Player.position : 0;
      $('osdNow').textContent = fmtDur(pos) + ' / ' + (d ? fmtDur(d) : '--:--') + (vs.pending != null ? '   (' + (jump < 0 ? '−' : '+') + fmtDur(Math.abs(jump)) + ')' : Player.paused ? '   ' + T('paused') : '') + (d ? '   ' + I18n.t('ends {x}', { x: U.hhmm(Date.now() + (d - pos) * 1000) }) : '');
      $('osdBar').style.width = d ? Math.round(100 * pos / d) + '%' : '0';
      $('osdNext').textContent = [Player.media, T('Keep pressing ◀ ▶ to jump further')].filter(Boolean).join('    ');
      // A picture of the movie where the seek will land (seekprev.js).
      if (typeof SeekPrev !== 'undefined') SeekPrev.show(vs.pending != null ? vs.pending : hoverT, d, vs.pending != null ? vs.dir : 0);
    } else if (mode === 'catchup' && cu) {
      var c0 = cu.c, dur = (cu.p.e - cu.p.s) / 1000, at = cu.pending != null ? cu.pending : cu.off + Player.position;
      $('osdNum').textContent = Store.settings.showNumbers ? c0.num : ''; $('osdName').textContent = L.name(c0); $('osdGroup').textContent = T('Catch-up'); osdLogo(c0);
      $('osdNow').textContent = U.hhmm(cu.p.s + at * 1000) + '   ' + cu.p.t + '   (' + fmtDur(at) + ' / ' + fmtDur(dur) + ')';
      $('osdBar').style.width = Math.round(100 * U.clamp(at / dur, 0, 1)) + '%';
      $('osdNext').textContent = I18n.t('Left and right skip {n}s', { n: Store.settings.skip }) + '    ' + T('Yellow or Back returns to live');
    } else {
      var c = ch || playing;
      if (!c) return;
      $('osdNum').textContent = Store.settings.showNumbers ? c.num : '';
      $('osdName').textContent = L.name(c);
      osdLogo(c);
      var st = Player.stats, media = '';
      if (Store.settings.osdMedia !== false && c === playing && video.videoHeight) media = '   ·   ' + (Player.mediaInfo ? Caps.label(Object.assign({}, Player.mediaInfo, { height: video.videoHeight })) : video.videoHeight + 'p') + (st && st.engine ? '  ' + st.engine : '') + (c.arch ? '   ·   ↺ catch-up' : '');
      $('osdGroup').textContent = L.groupName(c.g) + (L.isFav(c.k) ? '   ★' : '') + media;
      var nn = Epg.nowNext(c), win = behindLive();
      // On now and watched live: the programme's name large, its start and end either side of the bar, LIVE by
      // the channel, and what's next as a card on the right (osdLive).
      var onNow = !!(nn && nn.now && !nn.now.up && !nn.now.ended), isLive = onNow && !win;
      if (nn && nn.now) {
        $('osdNow').textContent = isLive ? nn.now.t : (onNow ? T('{x} to {y}', { x: U.hhmm(nn.now.s), y: U.hhmm(nn.now.e) }) + '   ' : '') + nn.now.t;
        $('osdBar').style.width = onNow ? Math.round(100 * (Date.now() - nn.now.s) / (nn.now.e - nn.now.s)) + '%' : '0';
      } else { $('osdNow').textContent = Search.extra(c) || (nn && !Library.noGuide(c) ? T('No guide information') : ''); $('osdBar').style.width = '0'; }
      osdLive(isLive, nn);
      osdPoster(isLive ? c : null, nn && nn.next);
      osdGame(isLive ? c : null, nn && nn.now);
      osdFx($('osdFx'));
      // Behind live (live pause's copy on the drive, or a channel's own window): how far, and where in what's kept.
      if (win) $('osdNow').textContent = T('{t} behind live', { t: fmtDur(win.behind) }) + (Player.paused ? '   ·   ' + T('paused') : '') + (nn && nn.now ? '   ·   ' + nn.now.t : '');
      drawTimeline(c === playing ? timeline() : null);
    }
    if (mode !== 'live') { drawTimeline(null); osdLive(false, null); osdPoster(null, null); osdGame(null, null); osdFx($('osdFx')); }
    // Another channel while the full panel is up: its own pills.
    if (o.classList.contains('more') && oa && playing && oa.k !== playing.k) osdActs();
    osdLegend();
    if (show) {
      if (o.classList.contains('hidden')) o.classList.remove('more');     // shown afresh: the short panel first
      o.classList.remove('hidden');
      clearTimeout(osdT);
      // The full details stay up longer (there's a summary to read); they go with the panel.
      if (ch && ch !== playing) o.classList.remove('more');
      osdT = setTimeout(function () { if (scrub) { scrubEnd(); } o.classList.add('hidden'); o.classList.remove('more'); }, scrub ? 12000 : (+Store.settings.osdTimeout || 5) * (o.classList.contains('more') ? 3 : 1) * 1000);
    }
  }

  /* What every button does right now, at the bottom of the info panel.  Follows the remote map,
     and each chip can be clicked with the Magic Remote pointer. */
  function behindLive() { if (mode !== 'live' || !(lw || Player.tshift)) return null; var w = Player.liveWindow(); return w && w.behind > (Player.tshift ? 10 : 4) ? w : null; }
  /* The button hints along the bottom of the info panel, by what's playing (a channel, a movie, a recording, live
     pause), at most six, then "+N more on Info". */
  function osdLegend() {
    var el = $('osdKeys'), items = [];
    function chip(key, label, color) { items.push([key, label, color]); }
    // Options is Red or Hold OK: a remote with no colour buttons (an onn's, a Fire TV's) is told Hold OK.
    function optsChip() { if (Keymap.has && Keymap.has('red') === false) chip('hold', 'Hold OK  Options'); else chip('red', 'Options', 'red'); }
    if (mode === 'vod') { chip('ok', 'OK  Pause'); chip('left', '◀ ▶  Skip ' + Store.settings.skip + 's'); if (typeof SeekPrev !== 'undefined' && SeekPrev.chapters.length > 1) { chip('down', '▼  Chapters'); chip('chup', 'CH  Next chapter'); } else chip('chup', 'CH  Skip 10 min'); optsChip();
      // A recording: Back goes back to Recordings, and one still recording has its channel, live, on yellow.
      var recm = vod && vod.meta.item && vod.meta.item.recording;
      if (recm && vod.meta.liveCh) chip('yellow', 'Live', 'yellow');
      chip('back', recm ? 'Back  Recordings' : 'Back  Stop'); }
    else if (scrub) { chip('left', '◀ ▶  Move'); chip('ok', 'OK  Watch from here'); chip('back', 'Back  Cancel'); }
    else if (behindLive()) { chip('up', '▲  Timeline'); (function () { var ka = Keymap.get('player', 'ok'); if (ka && ka !== 'none') chip('ok', 'OK  ' + (ka === 'panel' ? 'Pause, record, more' : ka === 'playpause' ? (Player.paused ? 'Play' : 'Pause') : Keymap.SHORT[ka] || Keymap.ACTIONS[ka])); })(); chip('left', '◀ ▶  Skip ' + Store.settings.skip + 's'); chip('back', 'Back  Live'); optsChip(); }
    else if (mode === 'catchup') { chip('ok', 'OK  Pause'); chip('left', '◀ ▶  Skip ' + Store.settings.skip + 's'); chip('up', '▲ ▼  Skip 5 min'); chip('yellow', 'Back to live', 'yellow'); optsChip(); }
    else {
      var g = function (b) { var a = Keymap.get('player', b); return a && a !== 'none' ? Keymap.SHORT[a] || Keymap.ACTIONS[a] : ''; };
      // The quick menu starts with Pause, Rewind and Record: said here, as a Magic Remote has no buttons for them.
      if (g('ok')) chip('ok', 'OK  ' + (Keymap.get('player', 'ok') === 'panel' ? 'Pause, record, more' : g('ok')));
      // With the info bar up, ▲ is the timeline (live pause, the rewind buffer or a recording), whatever ▲ is set to.
      // (The legend is drawn before the bar shows, so this can't wait for it: "▲  Recent" once showed with the dot there.)
      var tlUp = canScrub();
      if (tlUp) chip('up', '▲  Timeline');
      if (!tlUp && Keymap.get('player', 'up') === 'chprev' && Keymap.get('player', 'down') === 'chnext') chip('down', '▲ ▼  Change channel');
      else { if (g('up') && !tlUp) chip('up', '▲  ' + g('up')); if (g('down')) chip('down', '▼  ' + g('down')); }
      // ◀ rewinds what's kept (live pause, the rewind buffer, a DASH window) or catch-up, else it's the last channel.
      // (Settings > Playback > ◀ on a live channel with catch-up: Last channel, issue #128: the hint still said Rewind.)
      var canBack = Player.tshift || (Store.settings.rewindLeft !== false && (!!Player.liveWindow() || (playing && playing.arch)));
      if (g('left')) chip('left', '◀  ' + (Keymap.get('player', 'left') === 'rewind' && !canBack ? 'Last channel' : g('left')));
      if (g('right')) chip('right', '▶  ' + g('right'));
      if (Keymap.colors()) ['red', 'green', 'yellow', 'blue'].forEach(function (b) { if (g(b)) chip(b, g(b), b); });
      chip('back', 'Back  ' + (fullFrom === 'radio' ? 'Radio' : fullFrom === 'live' ? 'Channels' : fullFrom === 'onnow' ? 'Movies on now' : fullFrom === 'sports' ? 'Sports' : fullFrom === 'media' ? 'My media' : 'Guide'));
      items = fewerKeys(items);
    }
    var sig = JSON.stringify(items);
    var lg = typeof I18n !== 'undefined' ? I18n.lang() : '';
    if (el._sig === sig + lg) return;
    el._sig = sig + lg; el.innerHTML = '';
    items.forEach(function (x) {
      var s = U.el('span', 'clickable'); s.setAttribute('data-key', x[0]);
      // The button ("OK", "▲ ▼", "Back") as a key cap and what it does, each in the language (UI.hintBody).
      UI.hintBody(s, x[2] || '', String(x[1]).split('  ').map(function (p) { return T(p); }).join('  '));
      el.appendChild(s);
    });
  }

  /* The short info panel names at most six buttons: OK, the arrows' first three, two colour buttons and Back,
     then "+5  more on Info", the button that opens the full panel, which names them all.  Kept whole when no
     button opens the full panel, or it's open. */
  function fewerKeys(items) {
    if (items.length <= 7 || $('osd').classList.contains('more')) return items;
    var b = Keymap.buttonsFor(['osd'])[0];
    if (!b) return items;
    var COLOR = { red: 1, green: 1, yellow: 1, blue: 1 }, back = items[items.length - 1];
    var keep = items.filter(function (x) { return !x[2] && x !== back; }).slice(0, 3).concat(items.filter(function (x) { return COLOR[x[2]]; }).slice(0, 2));
    var n = items.length - keep.length - 1;
    return n > 0 ? keep.concat([back, ['info', '+' + n + '  ' + I18n.t('more on {x}', { x: I18n.t(b) })]]) : items;
  }

  // Feedback while switching: the full info panel, or just the number and name (Settings).
  function zapShow(c) {
    if (Store.settings.osdOnZap !== false) return osd(true, c);
    var z = $('zapNum'); z.textContent = (Store.settings.showNumbers ? c.num + '  ' : '') + L.name(c);
    var fx = U.el('span', 'osd-fx hidden'); z.appendChild(fx); osdFx(fx);
    z.classList.remove('hidden');
    clearTimeout(zapShow.t); zapShow.t = setTimeout(function () { z.classList.add('hidden'); }, 1500);
  }
  /* Zapping goes from the channel playing (discussion #60: after switching to a recent channel, CH+ went on from the
     channel before it).  Between presses of a burst it goes from the one shown, which hasn't started yet. */
  var zapAt = 0;
  function zap(d) {
    var now = Date.now(), burst = now - zapAt < 1500;
    zapAt = now;
    if (!burst && playing && (mode === 'live' || mode === 'catchup')) {
      followPlaying();
      var at = L.channels(zapGroup()).findIndex(function (c) { return c.k === playing.k; });
      if (at >= 0) zapIdx = at;
    }
    var list = L.channels(zapGroup());
    if (!list.length) return;
    if (zapIdx < 0) zapIdx = 0;
    zapIdx = (zapIdx + d + list.length) % list.length;
    zapShow(list[zapIdx]);
    zapSides(list, zapIdx);
    Epg.request(list[zapIdx]);
    zapCommit();
  }
  /* While zapping (discussion #98): a strip of channel cards above the info panel, the channel shown in the middle
     and two each side in its group (one each side in a group of 3 or 4), so you see where CH + and CH − go next.
     Each with its logo (or initials), number, name and what's on, ★ for a favorite.  It goes 2 s after the last
     press.  Settings > Playback > Channels before and after while zapping (on). */
  function zapSides(list, at) {
    var el = $('zapSides');
    if (Store.settings.zapSides === false || list.length < 3) { if (el) el.classList.add('hidden'); return; }
    if (!el) { el = U.el('div', 'zap-sides hidden'); el.id = 'zapSides'; el.setAttribute('data-raw', ''); document.body.appendChild(el); }
    el.innerHTML = '';
    var span = list.length >= 5 ? 2 : 1;
    for (var d = -span; d <= span; d++) el.appendChild(zapCard(list[(at + d + list.length) % list.length], d));
    el.classList.remove('hidden');
    clearTimeout(zapSides.t); zapSides.t = setTimeout(function () { el.classList.add('hidden'); }, 2000);
  }
  // One card of the zapping strip, [d] places from the channel shown (0: that one, ±1 say CH + / CH −).
  function zapCard(c, d) {
    var nn = Epg.nowNext ? Epg.nowNext(c) : null, card = U.el('div', 'zs-card' + (d ? '' : ' here') + (Math.abs(d) > 1 ? ' far' : ''));
    var lg = U.el('div', 'zs-logo'), url = logoOf(c);
    if (url) { var im = U.el('img'); im.alt = ''; im.onerror = function () { lg.textContent = initials(L.name(c)); }; im.src = logoSrc(url); lg.appendChild(im); }
    else lg.textContent = initials(L.name(c));
    card.appendChild(lg);
    var t = U.el('div', 'zs-txt');
    t.appendChild(U.el('div', 'zs-name', (Store.settings.showNumbers && c.num ? c.num + '  ' : '') + L.name(c) + (L.isFav(c.k) ? '  ★' : '')));
    t.appendChild(U.el('div', 'zs-prog', nn && nn.now ? nn.now.t : ''));
    card.appendChild(t);
    if (Math.abs(d) === 1) card.appendChild(U.el('kbd', 'kc zs-key', d < 0 ? 'CH −' : 'CH +'));
    return card;
  }
  // Pressing Last repeatedly flips between two channels on screen; only the one you stop on starts.
  var lastTarget = null, lastCommit = burstCommit(function () {
    var c = lastTarget; lastTarget = null;
    if (!c || (playing && playing.k === c.k && mode === 'live')) return;
    startChannel(c, false, function () { zapIdx = L.channels(curGroup).findIndex(function (x) { return x.k === playing.k; }); osd(true); });
  }, 350);
  function lastChannel() {
    if (!lastPlayed && !lastTarget) return;
    lastTarget = lastTarget ? (lastTarget.k === (playing && playing.k) ? lastPlayed : playing) : lastPlayed;
    if (!lastTarget) return;
    zapShow(lastTarget);
    lastCommit();
  }

  /* Seeking in movies and shows.  Presses add up on screen and the player jumps once you stop
     (one seek instead of five), and pressing the same way again and again goes further each
     time, so a long jump doesn't take thirty presses. */
  var vs = { pending: null, t: 0, n: 0, dir: 0, last: 0 };
  function seekAccel(dir) {
    var now = Date.now();
    vs.n = vs.dir === dir && now - vs.last < 900 ? vs.n + 1 : 0;
    vs.dir = dir; vs.last = now;
    return vs.n < 3 ? 1 : vs.n < 6 ? 2 : vs.n < 10 ? 4 : 8;
  }
  function vodSeek(delta, accel) {
    if (accel) delta *= seekAccel(delta > 0 ? 1 : -1);
    var d = Player.duration, base = vs.pending != null ? vs.pending : Player.position, t = base + delta;
    t = d ? U.clamp(t, 0, Math.max(0, d - 3)) : Math.max(0, t);
    vs.pending = t;
    clearTimeout(vs.t); vs.t = setTimeout(vodSeekCommit, 650);
    osd(true);
  }
  function vodSeekCommit() { clearTimeout(vs.t); if (vs.pending == null) return; var t = vs.pending; vs.pending = null; if (vod && vod.meta.local && Media.seeking) Media.seeking(t); Player.seekTo(t); osd(true); }
  function vodSeekCancel() { clearTimeout(vs.t); vs.pending = null; vs.n = 0; osd(true); }
  // Magic Remote: over the bar, the picture where a click would land (seekprev.js); click anywhere on it to jump there.
  var hoverT = null;
  $('osdBar').parentNode.addEventListener('mousemove', function (e) {
    if (mode !== 'vod' || !Player.duration) return;
    var r = this.getBoundingClientRect(); hoverT = U.clamp((e.clientX - r.left) / r.width, 0, 1) * Player.duration; osd(true);
  });
  $('osdBar').parentNode.addEventListener('mouseleave', function () { if (hoverT != null) { hoverT = null; osd(true); } });
  $('osdBar').parentNode.addEventListener('click', function (e) {
    e.stopPropagation();
    var r = this.getBoundingClientRect(), f = U.clamp((e.clientX - r.left) / r.width, 0, 1);
    if (mode === 'vod' && Player.duration) { vs.pending = f * Player.duration; vodSeekCommit(); }
    else if (mode === 'catchup' && cu) { var dur = (cu.p.e - cu.p.s) / 1000, base = cu.pending != null ? cu.pending : cu.off + Player.position; cuSeek(f * dur - base); }
  });

  /* Remote buttons while a channel or movie is full screen: zapping, the info panel, the quick menu, live pause,
     seeking, subtitles, audio and the colour buttons, by what each is set to in Settings > Remote and buttons. */
  function fullKeys(a) {
    if (overlay) return overlayKeys(a);
    // A radio station full screen (radio.js): its own buttons; CH + and CH −, Back and Info as for any channel.
    if (mode === 'live' && radioGroup() && typeof Radio !== 'undefined' && Radio.fullKey(a)) return true;
    // Paused to the USB drive (the picture let go): OK or Play carries on, Back or Stop is live again.
    if (tsh && !Player.tshift && mode === 'live') {
      // Not within a second and a half of pausing: a quick second OK carried on at once, from the paused copy
      // (behind live) while the panel still said Paused.
      if (a === 'ok' || a === 'playpause') { if ((a === 'ok' || UI.playKey !== 'pause') && Date.now() - tsh.at > 1500) tsResume(); return true; }
      if (a === 'back' || a === 'stop' || a === 'yellow') { var tc = tsh.c; tsEnd(); afterTs(function () { startChannel(tc, false, function () { osd(true); }); }); return true; }
      if (a === 'chup' || a === 'chdown' || a === 'red' || a === 'hold' || a === 'info') tsEnd();
      else return true;
    }
    // The error message says "Press OK to try again", so OK does exactly that; Hold OK sends a report with the log.
    if (a === 'ok' && !verr.classList.contains('hidden')) { Player.retryNow(); U.toast('Trying again'); return true; }
    if (a === 'hold' && !verr.classList.contains('hidden')) { reportError(); return true; }
    var hidden = $('osd').classList.contains('hidden');
    if (mode === 'vod') {
      // Skip intro or Up next showing (skipper.js): OK does it, Back hides it.
      if (typeof SeekPrev !== 'undefined' && SeekPrev.chapterKey(a)) return true;     // the chapter strip, while open
      if (typeof Skipper !== 'undefined' && vs.pending == null && Skipper.key(a)) return true;
      if (a === 'back') {
        if (vs.pending != null) { vodSeekCancel(); return true; }
        if (!hidden) { $('osd').classList.add('hidden'); return true; }
        if (Date.now() < peekUntil) { peekMeter(); return true; }   // the buffer meter up (its key): Back puts it away first
        exitFull();
      }
      else if (a === 'left') vodSeek(-Store.settings.skip, true);
      else if (a === 'stop') exitFull();       // discussion #36: Stop on the remote stops the movie (where it got to is kept)
      // A recording still recording: yellow goes to the channel, live.
      else if (a === 'yellow' && vod && vod.meta.liveCh) { var lc = vod.meta.liveCh; vod.onExit = null; exitFull(); startChannel(lc, false, goFull); }
      else if (a === 'right') vodSeek(+Store.settings.skip, true);
      // CH+ CH−: the next or previous chapter in a file with chapters, else 10 minutes like ▲ ▼.
      else if ((a === 'chdown' || a === 'chup') && typeof SeekPrev !== 'undefined' && SeekPrev.chapters.length > 1) { var ct = SeekPrev.chapterStep(a === 'chup' ? 1 : -1, vs.pending != null ? vs.pending : Player.position); if (ct >= 0) vodSeek(ct - (vs.pending != null ? vs.pending : Player.position)); }
      /* ▲ ▼ don't seek (people press Down by habit, as on Plex): they bring up the bar, and Down with the bar up
         opens the chapters when the file has them.  CH+ CH− still jump 10 minutes (or a chapter). */
      else if (a === 'up' || a === 'down') {
        if (vs.pending != null) return true;
        if (a === 'down' && !hidden && typeof SeekPrev !== 'undefined' && SeekPrev.chapters.length > 1) SeekPrev.openChapters(function (t) { vs.pending = t; vodSeekCommit(); }, function () { osd(true); });
        else osd(true);
      }
      else if (a === 'chdown') vodSeek(-600);
      else if (a === 'rew') vodSeek(-(+Store.settings.ffStep || 120), true);
      else if (a === 'ff') vodSeek(+Store.settings.ffStep || 120, true);
      else if (a === 'chup') vodSeek(600);
      // The Skip intro button faded (skipper.js): OK brings the controls and it back (a second OK skips), not a pause.
      else if (a === 'ok' && hidden && typeof Skipper !== 'undefined' && Skipper.waiting) osd(true);
      else if (a === 'ok') { Player.togglePause(); osd(true); }
      else if (a === 'playpause') playPause();
      else if (a === 'red' || a === 'hold') playerMenu();
      else if (a === 'info') osd(true);
      else if (Keymap.get('player', a) === 'buffer') peekMeter();
      else if (Keymap.get('player', a) === 'streaminfo') streamInfo();
      return true;
    }
    if (oaKeys(a)) return true;       // the full panel's action pills
    if (scrub && mode === 'live') {
      if (a === 'left') scrubMove(-Store.settings.skip * seekAccel(-1));
      else if (a === 'right') scrubMove(+Store.settings.skip * seekAccel(1));
      else if (a === 'rew') scrubMove(-(+Store.settings.ffStep || 120) * seekAccel(-1));
      else if (a === 'ff') scrubMove((+Store.settings.ffStep || 120) * seekAccel(1));
      else if (a === 'ok' || a === 'playpause') scrubGo();
      else if (a === 'back' || a === 'down' || a === 'up') { scrubEnd(); osd(true); }
      return true;
    }
    /* The info bar up on a channel with something to go back to: ▲ takes the timeline's dot (TiviMate does this).
       When ▲ changes channels, only the bar the viewer opened (barAsked: Info, or ▶ as set): the bar a channel start
       brings up took ▲ too, so ▼ went on to the next channel and ▲ only once, the second press landing on the
       timeline (reported on Reddit: "up button goes only once"). */
    var upZaps = /^ch(prev|next)$/.test(Keymap.get('player', 'up') || '');
    if (a === 'up' && mode === 'live' && !hidden && canScrub() && (!upZaps || barAsked)) { scrubStart(); return true; }
    /* Behind live (a rewind, a pause carried on, the timeline): ◀ ▶ move back and forth whatever they are set to, so
       a Magic Remote (no ⏪ ⏩ buttons) can go forward again; at the live edge ▶ is what it's set to (Info). */
    if ((lw || behindLive()) && mode === 'live') {
      var step = 0;
      if (a === 'left') step = -Store.settings.skip * seekAccel(-1);
      else if (a === 'right') step = +Store.settings.skip * seekAccel(1);
      else if (a === 'rew') step = -(+Store.settings.ffStep || 120) * seekAccel(-1);
      else if (a === 'ff') step = (+Store.settings.ffStep || 120) * seekAccel(1);
      else if (a === 'back' && !hidden) { $('osd').classList.add('hidden'); return true; }
      else if (a === 'back' || a === 'yellow' || a === 'stop') { lwLive(); return true; }
      // OK does what it's set to (Remote and buttons > In the player; the quick menu at first), not always Pause.
      if (step) { lwSeek(step); return true; }
    }
    /* Catch-up: ◀ ▶ and ▲ ▼ move in it; CH+ CH−, the number keys and the player's other buttons (the guide,
       Settings) do what they do live, so a channel change or another screen doesn't need Back to live first (D506). */
    if (mode === 'catchup') {
      var cuDone = true;
      if (a === 'back') { if (!hidden) { $('osd').classList.add('hidden'); return true; } backToLive(); }
      else if (a === 'left') cuSeek(-Store.settings.skip * seekAccel(-1));
      else if (a === 'right') cuSeek(+Store.settings.skip * seekAccel(1));
      else if (a === 'down') cuSeek(-300);
      else if (a === 'rew') cuSeek(-(+Store.settings.ffStep || 120) * seekAccel(-1));
      else if (a === 'ff') cuSeek((+Store.settings.ffStep || 120) * seekAccel(1));
      else if (a === 'up') cuSeek(300);
      else if (a === 'chup' || a === 'chdown') zap(a === 'chup' ? 1 : -1);
      // The Skip intro button faded (skipper.js): OK brings the controls and it back (a second OK skips), not a pause.
      else if (a === 'ok' && hidden && typeof Skipper !== 'undefined' && Skipper.waiting) osd(true);
      else if (a === 'ok') { Player.togglePause(); osd(true); }
      else if (a === 'playpause') playPause();
      else if (a === 'red' || a === 'hold') playerMenu();
      else if (a === 'yellow' || a === 'stop') backToLive();
      else if (a === 'info') osd(true);
      else if (Keymap.get('player', a) === 'buffer') peekMeter();
      else if (Keymap.get('player', a) === 'streaminfo') streamInfo();
      else cuDone = false;
      if (cuDone) return true;
    }
    if (a === 'back') { if (!hidden) { $('osd').classList.add('hidden'); return true; } exitFull(); return true; }
    if (a.indexOf('num') === 0) { zapDigit(a.slice(3)); return true; }
    var act = Keymap.get('player', a === 'hold' ? 'long:ok' : a);
    // The info bar opened on purpose (barAsked above); any other button, a channel change too, and it's not.
    barAsked = act === 'osd';
    if (act) runAction(act, 'player');
    return true;
  }
  var barAsked = false;

  /* ---------- the channel guide over the video (channels with what's on now) ---------- */
  function openOverlay() {
    overlay = true;
    ovGroup = curGroup;
    $('overlay').classList.remove('hidden');
    $('osd').classList.add('hidden');
    fillOverlay(playing && playing.k);
  }
  function fillOverlay(selKey) {
    var list = L.channels(ovGroup);
    var i = selKey ? list.findIndex(function (c) { return c.k === selKey; }) : 0;
    $('ovTitle').textContent = '◀  ' + L.groupName(ovGroup) + '  ▶';
    ovVL.fit();                                   // its rows' count, now it shows (the text size sets their height)
    ovVL.setItems(list, Math.max(0, i));
  }
  /* Remote buttons in the channel list over full screen: up and down the channels, ◀ ▶ through the groups, OK to
     watch. */
  function overlayKeys(a) {
    if (a === 'up') ovVL.move(-1, true);
    else if (a === 'down') ovVL.move(1, true);
    else if (a === 'chup') ovVL.page(-1);
    else if (a === 'chdown') ovVL.page(1);
    else if (a === 'left' || a === 'right') {
      var gs = L.groups().filter(function (g) { return !groupLocked(g); });
      if (!gs.length) return true;
      var gi = gs.findIndex(function (g) { return g.id === ovGroup; });
      gi = (gi + (a === 'left' ? -1 : 1) + gs.length) % gs.length;
      ovGroup = gs[gi].id; fillOverlay(null);
    }
    else if (a === 'ok') {
      // Like TiviMate: OK switches to the channel and keeps the list up so you can keep
      // surfing; OK on the channel that is already playing closes the list.
      var c = ovVL.current();
      if (!c) return true;
      var idx = ovVL.sel;
      if (playing && playing.k === c.k && mode === 'live') { closeOverlay(); osd(true); return true; }
      // Close the list after picking a channel (Settings > Playback, discussion #603): one OK switches and closes it.
      var closeAfter = !!Store.settings.ovClose;
      startChannel(c, false, function () {
        curGroup = ovGroup; zapIdx = idx;
        if (closeAfter) { closeOverlay(); osd(true); } else ovVL.refresh();
      });
    }
    else if (a === 'red' || a === 'hold' || a === 'info') chanMenu(ovVL.current(), ovGroup);
    else if (a === 'back') closeOverlay();
    else if (a === 'playpause') playPause();
    return true;
  }
  function closeOverlay() { overlay = false; $('overlay').classList.add('hidden'); }

  /* ---------- the live timeline (TiviMate's seek dot) ----------
     On a live channel with something to go back to (live pause or the rewind buffer kept on the drive, a DASH
     window, a recording of it running, or the provider's catch-up), the info bar shows the programme as a line:
     what's aired, what's kept (brighter), what's recorded (red underneath), and a dot where you're watching.  With
     the bar up, ▲ takes the dot: ◀ ▶ move it (30 s, faster held; ◀◀ ▶▶ by the bigger step), OK watches from there,
     Back or ▼ leave it.  Past the end is live.  Before what's kept, a recording of the channel plays from there,
     else the provider's catch-up. */
  var scrub = null;
  function recOfPlaying() { var r = typeof Record !== 'undefined' && playing ? Record.of(playing, null) : null; return r && r.status === 'recording' && r.startedAt ? r : null; }
  function timeline() {
    if (mode !== 'live' || !playing) return null;
    var now = Date.now(), w = Player.liveWindow(), rec = recOfPlaying(), arch = playing.arch;
    if (!w && !rec && !arch) return null;
    var lag = w ? Math.max(0, w.behind) * 1000 : 0;
    var keptFrom = w ? now - (w.end - w.start) * 1000 : now, at = w ? now - lag : now;
    var nn = Epg.nowNext(playing), p = nn && nn.now && nn.now.s <= now && nn.now.e > now ? nn.now : null;
    var from = p ? p.s : Math.min(keptFrom, rec ? rec.startedAt : now, now - 30 * 60000), to = p ? p.e : now + 5 * 60000;
    // How far back the dot can go: the kept window, a recording's start, or the programme's start with catch-up.
    var floor = Math.min(keptFrom, rec ? rec.startedAt : keptFrom, arch ? from : keptFrom);
    return { from: Math.min(from, floor), to: Math.max(to, now + 60000), now: now, keptFrom: keptFrom, at: at, rec: rec, floor: floor, p: p, w: w };
  }
  function tlEls() {
    var bar = $('osdBar').parentNode;
    if (!bar._tl) {
      bar._tl = { kept: U.el('i', 'tl-kept'), recd: U.el('i', 'tl-rec'), dot: U.el('b', 'tl-dot'), ghost: U.el('b', 'tl-ghost'), label: U.el('span', 'tl-label') };
      ['kept', 'recd', 'dot', 'ghost', 'label'].forEach(function (k) { bar.appendChild(bar._tl[k]); });
    }
    return bar._tl;
  }
  /* Draws the info panel's timeline for live pause, rewind or a recording: how far back you are, the live edge and
     the scrub point. */
  function drawTimeline(tl) {
    var o = $('osd'), bar = $('osdBar').parentNode, e = tlEls();
    o.classList.toggle('tl', !!tl); o.classList.toggle('scrub', !!(tl && scrub));
    if (!tl) return;
    var span = Math.max(1, tl.to - tl.from), pc = function (t) { return U.clamp((t - tl.from) / span, 0, 1) * 100 + '%'; };
    $('osdBar').style.width = pc(tl.now);
    e.kept.style.left = pc(tl.keptFrom); e.kept.style.width = 'calc(' + pc(tl.now) + ' - ' + pc(tl.keptFrom) + ')';
    e.kept.style.display = tl.w ? '' : 'none';
    e.recd.style.display = tl.rec ? '' : 'none';
    if (tl.rec) { e.recd.style.left = pc(Math.max(tl.from, tl.rec.startedAt)); e.recd.style.width = 'calc(' + pc(tl.now) + ' - ' + pc(Math.max(tl.from, tl.rec.startedAt)) + ')'; }
    e.dot.style.left = pc(tl.at);
    e.ghost.style.display = scrub ? '' : 'none'; e.label.style.display = scrub ? '' : 'none';
    if (scrub) {
      e.ghost.style.left = pc(scrub.t);
      var behind = Math.round((tl.now - scrub.t) / 1000);
      e.label.textContent = behind < 8 ? T('Live') : U.hhmm(scrub.t) + '  ·  ' + T('{t} behind live', { t: fmtDur(behind) });
      // Over the handle, but kept inside the bar at either end (it ran off the screen's edge near the start).
      var bw = bar.clientWidth, lw = e.label.offsetWidth, x = U.clamp((scrub.t - tl.from) / span, 0, 1) * bw;
      e.label.style.left = (bw && lw ? U.clamp(x, lw / 2, Math.max(lw / 2, bw - lw / 2)) + 'px' : pc(scrub.t));
    }
  }
  function canScrub() { return !!timeline(); }
  function scrubStart() { var tl = timeline(); if (!tl) return false; scrub = { t: tl.at }; osd(true); return true; }
  function scrubEnd() { scrub = null; drawTimeline(timeline()); }
  function scrubMove(sec) {
    var tl = timeline(); if (!tl || !scrub) return;
    scrub.t = U.clamp(scrub.t + sec * 1000, tl.floor, tl.now);
    osd(true);
  }
  function scrubGo() {
    var tl = timeline(), t = scrub && scrub.t; scrub = null;
    if (!tl || t == null) return osd(true);
    if (tl.now - t < 8000) { if (Player.tshift || lw) lwLive(); else U.toast(T('Live')); return osd(true); }
    // In what's kept on the drive (or a DASH window): move there.
    if (tl.w && t >= tl.keptFrom - 2000) { lw = true; Player.liveSeek((t - tl.at) / 1000); osd(true); return; }
    // Before it: the recording of this channel, from that point.
    if (tl.rec && t >= tl.rec.startedAt) { Record.watch(tl.rec, false, null, (t - tl.rec.startedAt) / 1000); return; }
    // Else the provider's catch-up, in the programme that was on then.
    if (playing.arch) {
      var list = Epg.request(playing) || [], q = null;
      for (var i = 0; i < list.length; i++) if (list[i].s <= t && list[i].e > t) { q = list[i]; break; }
      q = q || tl.p || { s: t, e: t + 3600e3, t: L.name(playing) };
      playCatchup(playing, q, (t - q.s) / 1000); return;
    }
    if (tl.w) { lw = true; Player.liveSeek(-1e6); }
    osd(true);
  }
  // ▶▶ / Forward: ahead in what's kept; at the end, live.
  function forward() {
    if (cu) { cuSeek(+(Store.settings.skip || 30)); return; }
    if (lwSeek(+(Store.settings.skip || 30))) return;
    U.toast(T('Live'));
  }
  function recordNow(c) {
    if (!c || typeof Record === 'undefined') return;
    if (!Record.base()) { U.toast(T('Recording needs TiviBro\'s helper, which isn\'t running')); return; }
    var nn = Epg.nowNext(c), p = nn && nn.now && nn.now.s <= Date.now() && nn.now.e > Date.now() ? nn.now : null, r = Record.of(c, p);
    if (r && r.status === 'recording') UI.confirm(T('Stop recording "{x}"?', { x: r.title }), 'Stop recording', function () { Record.stop(r.id).then(function () { U.toast(T('Recording stopped')); }); });
    else Record.now(c, p);
  }
  /* ---------- live pause (to a USB drive, a network share or the TV's storage) ----------
     Pause on a live channel, fullscreen, with a USB drive in (Settings > Recording and live pause > Pause live TV): the recording
     agent starts keeping the channel on the drive (timeshift.js), the player lets go of its own connection (one
     connection to the provider, as before), and Play picks up where it was paused from the drive's copy.  From
     there it's like a channel with a window: ◀ ▶ move in what's been kept, pause holds, Back or ▶ to the end is
     live.  Changing channel, catch-up, a movie or stopping lets the copy go (deleted). */
  var tsh = null;
  function tsOn() { return Store.settings.livePause !== false && typeof Record !== 'undefined' && Record.canPause(); }
  /* Where live pause keeps the channel, for the log and messages: 'usb', 'share' (the network share chosen for
     recordings) or 'tv' (the TV's own storage).  r is the helper's answer to a start, which says; without one, the
     same order the helper uses: a USB drive first, then the share. */
  function tsPlace(r) {
    if (r) return r.share ? 'share' : r.small ? 'tv' : 'usb';
    if (Record.space) return 'usb';
    return Record.pauseShare ? 'share' : 'tv';
  }
  var TS_PLACE_TV = { usb: 'the USB drive', share: 'the network share', tv: 'the TV\'s storage' };
  // On an Android box the drive is the box's storage, a USB drive or an SD card: its name from the helper (Record.space).
  var TS_PLACE = { get usb() { return typeof Platform !== 'undefined' && Platform.android && Record.space && Record.space.name ? Record.space.name : TS_PLACE_TV.usb; },
    share: TS_PLACE_TV.share, tv: TS_PLACE_TV.tv };
  /* Rewind buffer (Settings > Playback): minutes kept while watching fullscreen, 0 when off.  The channel then
     plays from its copy on the drive the whole time (a few seconds behind live), so ◀ goes back without pausing
     first.  The first piece is cut a second in (timeshift.js), and the drive's playlist waits for it, so a channel
     starts about as fast as it does directly. */
  /* A rewind buffer that failed (a share that refuses the pieces, issue #180) rests for BUF_REST: channels play
     straight from the provider meanwhile.  Without this, going back to live started the buffer again, it failed
     again, and no channel played at all. */
  var bufBroken = 0, BUF_REST = 10 * 60e3, bufSkip = {};
  // Not while dialogue boost is on: the converter reads the channel itself (dialog.js).
  function tsAlways(c) {
    var m = +Store.settings.rewindBuffer || 0;
    if (c && Player.radioStream && Player.radioStream(c, c.url || '')) return 0;     // a web radio stream isn't MPEG-TS to keep
    return m > 0 && !(window.Dialog && Dialog.fx()) && tsOn() && Record.canBuffer() && Date.now() - bufBroken > BUF_REST && !(c && Date.now() - (bufSkip[c.k] || 0) < BUF_REST) ? m : 0;
  }
  /* The players found nothing in the rewind buffer for this channel (Player 'nobuffer', issue #407): it plays straight
     from the provider, and skips the buffer for the next 10 minutes. */
  function noBuffer(ch) {
    if (!tsh || !ch || tsh.c.k !== ch.k) return;
    var c = tsh.c;
    bufSkip[c.k] = Date.now();
    tsEnd();
    afterTs(function () { if (playing && playing.k === c.k) Player.play(c, { preview: false }); });
  }
  /* Watching a channel that is recording now: it plays from the recording's own connection to the provider (the
     drive's copy joins the recording's feed, service/feed.js), a few seconds behind live, so a provider that allows
     one connection is never asked for a second, and ◀ goes back up to JOIN_MIN minutes.  Needs live pause to have
     somewhere to keep the pieces (tsOn); without it the channel plays directly, as before. */
  var JOIN_MIN = 10, tryAnyway = null;
  function viaRecording(c) {
    return !!(typeof Record !== 'undefined' && Record.recordingOn && Record.recordingOn(c)) && tsOn() && Record.canBuffer() &&
      !(window.Dialog && Dialog.fx()) && Date.now() - bufBroken > BUF_REST;
  }
  /* Every connection the provider allows is recording another channel: a direct start would be refused, or would
     take the connection from a recording (some providers drop the oldest).  Nothing is opened, and what plays now
     carries on; when you chose the
     channel (quiet: a preview while moving through the lists, or a backup or game switch made for you), the choices: watch a channel that's recording, stop a
     recording and watch this one, or try anyway.  True when it held the start back. */
  function connsFull(c, quiet) {
    var f = typeof Record !== 'undefined' && Record.full ? Record.full(c) : null;
    if (!f) return false;
    var names = f.recs.map(function (r) { return r.channel; });
    Log.info('player', 'Not starting ' + L.name(c) + ': the provider allows ' + f.max + ' connection(s) and recordings use them (' + names.join(', ') + ')');
    if (quiet) { U.toast(T('Recording {x} uses your provider\'s connections.  Press OK on the channel for choices.', { x: names.join(', ') }), 5000); return true; }
    var items = [];
    f.recs.forEach(function (r) {
      var rc = r.key && L.find ? L.find(r.key) : null;
      if (rc && viaRecording(rc)) items.push({ raw: true, label: I18n.raw(I18n.t('Watch {x}', { x: L.name(rc) })), sub: T('the channel being recorded, from its recording\'s connection'), icon: 'play', action: function () { startChannel(rc, false, function () { goFull(); }); } });
    });
    f.recs.forEach(function (r) {
      items.push({ raw: true, label: I18n.raw(I18n.t('Stop recording {x}', { x: r.channel })), sub: T('what it recorded so far stays, then this channel plays'), icon: 'stop', action: function () {
        Record.stop(r.id).then(function () { setTimeout(function () { startChannel(c, false, function () { goFull(); }); }, 1500); });
      } });
    });
    items.push({ label: 'Try anyway', sub: T('the provider may refuse it, or stop a recording'), action: function () { tryAnyway = c.k; startChannel(c, false, function () { goFull(); }); } });
    UI.menu(I18n.raw(I18n.t('Your provider allows {n} at once, and recordings use them', { n: f.max })), items);
    return true;
  }
  /* mins: how much the drive's copy keeps (the rewind buffer's setting, or JOIN_MIN watching a channel that's
     recording). */
  function startBuffered(c, mins) {
    var my = tsh = { c: c, at: Date.now(), id: null, always: true, join: !!mins };
    Player.stop();
    Record.tsStart(c, (mins || tsAlways()) * 60).then(function (r) {
      if (tsh !== my) { Record.tsStop(r.id); return; }
      my.id = r.id; my.url = Record.base() + r.playlist;
      // The buffer gone or failing: say so once, rest it, and play the channel directly.
      var broke = function (why) {
        if (tsh !== my) return;
        bufBroken = Date.now();
        Log.warn('player', 'Rewind buffer stopped, playing without it for 10 minutes: ' + why);
        if (why !== 'gone') U.toast(T('Live pause stopped: {e}', { e: why }), 6000);
        backFromPause();
      };
      var check = function () {
        if (tsh !== my) return;
        Record.tsPing(my.id).then(function (st) { if (st && st.error) broke(st.error); }, function (e) { if (e && e.gone) broke('gone'); });
      };
      // Soon after the start (a refused first piece shows within a second or two), then every 10 s.
      my.wait = setTimeout(check, 3000);
      my.ping = setInterval(check, 10000);
      Player.play(c, { url: my.url, tshift: true, tsFrom: -1 });
      Log.info('player', 'Playing ' + L.name(c) + (my.join ? ' from its recording\'s connection, kept on ' : ' from the rewind buffer on ') + TS_PLACE[tsPlace(r)]);
    }, function (e) {
      // No drive or no agent: straight from the provider, as without the buffer.
      Log.warn('player', 'Rewind buffer didn\'t start: ' + (e && e.message || e));
      if (tsh === my) tsh = null;
      if (playing && playing.k === c.k) Player.play(c, { preview: false });
    });
  }
  function tsEnd() {
    if (!tsh) return;
    var t = tsh; tsh = null;
    clearInterval(t.ping); clearTimeout(t.wait);
    tsCard(null);
    // The drive's copy lets go of its provider connection; what's started next waits for that (afterTs), so the
    // provider never sees two at once for a channel going back to live.
    tsStopping = t.id ? Record.tsStop(t.id) : null;
  }
  var tsStopping = null;
  function afterTs(fn) {
    var p = tsStopping; tsStopping = null;
    if (!p) return fn();
    var done = false, go = function () { if (!done) { done = true; fn(); } };
    p.then(go, go); setTimeout(go, 1500);
  }
  function tsCard(c, text) {
    var el = $('tsCard');
    if (!c) { if (el) el.classList.add('hidden'); return; }
    if (!el) { el = U.el('div', 'ts-card hidden'); el.id = 'tsCard'; stage.appendChild(el); }
    if (full) stage.classList.remove('off');             // paused in fullscreen: the card shows, whatever screen it came from
    var logo = logoOf(c);
    el.innerHTML = '';
    if (logo) { var im = U.el('img', 'ts-logo'); im.src = logo; im.onerror = function () { im.remove(); }; el.appendChild(im); }
    el.appendChild(U.el('div', 'ts-title', T('Paused')));
    el.appendChild(U.el('div', 'ts-sub', text || T('{ch}  ·  since {t}', { ch: L.name(c), t: U.hhmm(tsh ? tsh.at : Date.now()) })));
    el.appendChild(U.el('div', 'ts-hint', T('OK or ▶  carry on from here  ·  Back  live')));
    el.classList.remove('hidden');
  }
  /* Pauses a live channel: stops the player, opens the live pause copy on the drive, and shows the paused card until
     it can play from it. */
  function livePause() {
    if (mode !== 'live' || !playing || !full || tsh || Player.tshift || !tsOn()) return false;
    var c = playing;
    /* The player's connection goes first, then the drive's copy opens its own: a provider that allows one connection
       refuses a second (HTTP 418 on some), and the card stands in for the picture meanwhile. */
    Player.stop();
    tsh = { c: c, at: Date.now(), id: null };
    tsCard(c);
    $('osd').classList.add('hidden');
    Record.tsStart(c).then(function (r) {
      if (!tsh || tsh.c !== c) { Record.tsStop(r.id); return; }
      tsh.id = r.id; tsh.url = Record.base() + r.playlist;
      tsh.ping = setInterval(function () {
        if (!tsh) return;
        Record.tsPing(tsh.id).then(function (st) { if (tsh && st && st.error) { U.toast(T('Live pause stopped: {e}', { e: st.error }), 6000); backFromPause(); } },
          function (e) { if (tsh && e && e.gone) backFromPause(); });
      }, 10000);
      Log.info('player', 'Paused to ' + TS_PLACE[tsPlace(r)] + ' (' + L.name(c) + ')');
      if (tsh.resume) tsResume();
    }, function (e) {
      // It didn't start: back to the channel, live, with why.
      var where = tsPlace();
      Log.warn('player', 'Live pause to ' + TS_PLACE[where] + ' didn\'t start: ' + (e && e.message || e));
      // Whole sentences, one for each place, so each translates as a sentence.
      var said = where === 'usb' ? 'Couldn\'t pause to the USB drive: {e}' : where === 'share' ? 'Couldn\'t pause to the network share: {e}' : 'Couldn\'t pause live TV: {e}';
      if (tsh && tsh.c === c) { tsEnd(); U.toast(T(said, { e: e && e.message || '' }), 5000); if (playing && playing.k === c.k) startChannel(c, false, function () { osd(true); }); }
    });
    return true;
  }
  function backFromPause() { var c = tsh && tsh.c; tsEnd(); Player.stop(); afterTs(function () { if (c && playing && playing.k === c.k) startChannel(c, !full, function () { osd(true); }); }); }
  // Carries on a paused live channel from the live pause copy, once its first piece is there.
  function tsResume() {
    if (!tsh) return;
    if (!tsh.id) { tsh.resume = true; return; }
    var my = tsh;
    // The first piece is a few seconds long: wait for it.
    (function ready(n) {
      if (tsh !== my) return;
      Record.tsPing(my.id).then(function (st) {
        if (tsh !== my) return;
        if (st && st.ready) {
          tsCard(null);
          Player.play(my.c, { url: my.url, tshift: true, tsFrom: 0 });
          lw = true; osd(true);
          return;
        }
        if (st && st.error) { U.toast(T('Live pause stopped: {e}', { e: st.error }), 6000); return backFromPause(); }
        if (n === 0) tsCard(my.c, T('Getting the picture back…'));
        if (n > 40) { U.toast(T('The paused copy didn\'t start; back to live'), 5000); return backFromPause(); }
        my.wait = setTimeout(function () { ready(n + 1); }, 500);
      }, function () { backFromPause(); });
    })(0);
  }

  /* ---------- catch-up ---------- */
  function playCatchup(c, p, offSec) {
    if (!c.arch) { U.toast('This channel has no catch-up'); return; }
    if (p.s < Date.now() - c.arch * 86400e3) { U.toast('That programme is older than the archive'); return; }
    Parental.gate('channels', c, function () {
      if (playing && playing.k !== c.k) lastPlayed = playing;
      tsEnd();
      playing = c; mode = 'catchup';
      cu = { c: c, p: p, off: Math.max(0, offSec || 0), first: true, pending: null };
      stage.classList.remove('off');
      video._subsChoice = false; video._subsLogged = {}; video._subsWantKey = null; video._subsMemo = null; Subs.forget();
      Player.play(c, { live: false, timeshift: true, urlFn: function () {
        if (!cu) return '';
        if (!cu.first) cu.off += Player.position;     // a reconnect continues from where playback reached
        cu.first = false;
        return Source.catchupUrl(c, p.s + cu.off * 1000, Math.max(p.e, p.s + cu.off * 1000 + 60000));
      } });
      if (!full) goFull(); else osd(true);
    });
  }
  var cuCommit = U.debounce(function () {
    if (!cu || cu.pending == null) return;
    var c = cu.c, p = cu.p, off = cu.pending;
    cu.pending = null;
    playCatchup(c, p, off);
  }, 600);
  function cuSeek(delta) {
    if (!cu) return;
    var dur = (cu.p.e - cu.p.s) / 1000;
    var base = cu.pending != null ? cu.pending : cu.off + Player.position;
    var target = base + delta;
    if (cu.p.s + target * 1000 > Date.now() - 15000) { backToLive(); return; }   // past "now" means live
    cu.pending = U.clamp(target, 0, Math.max(0, dur - 5));
    osd(true);
    cuCommit();
  }
  function cuTick() {
    var dur = (cu.p.e - cu.p.s) / 1000, at = cu.off + Player.position;
    if (cu.pending == null && at >= dur - 1) {
      // Roll into the next programme while it is still in the past, otherwise back to live.
      var list = Epg.request(cu.c) || [], nx = null;
      for (var i = 0; i < list.length; i++) if (list[i].s >= cu.p.e - 1000) { nx = list[i]; break; }
      if (nx && nx.s < Date.now() - 60000) playCatchup(cu.c, nx, 0);
      else if (cu.p.slot && cu.p.e < Date.now() - 2 * 60000) playCatchup(cu.c, slotAt(cu.p.e), 0);   // no guide: the next block
      else backToLive();
    }
  }
  /* Behind live inside a DASH channel's own window (issue #85): ◀ ▶ (and ⏪ ⏩) move in it, Back, Stop or yellow go
     back to live, and ▶ past the end is live again.  Leaving the window's start falls through to catch-up when the
     channel has it. */
  function lwSeek(delta) {
    if (!playing || mode !== 'live' || !Player.liveWindow()) { lw = false; return false; }
    var w = Player.liveWindow();
    if (delta < 0 && w.at <= w.start + 4 && playing.arch) { lw = false; return false; }
    var r = Player.liveSeek(delta);
    if (!r) { lw = false; return false; }
    lw = !r.edge;
    if (r.edge) U.toast(T('Live'));
    else U.toast(T('{n} s behind live', { n: r.behind }) + (r.first ? '  ·  ' + T('as far back as this channel keeps') : ''), 2500);
    osd(true);
    return true;
  }
  function lwLive() { lw = false; Player.liveSeek(1e6); U.toast(T('Live')); osd(true); }
  function backToLive() {
    var c = cu ? cu.c : playing;
    cu = null; mode = 'live';
    if (c) startChannel(c, !full, function () { osd(true); });
  }
  /* Catch-up the provider wouldn't send (issue #539: ◀ on a live channel asked for its archive, every time came back
     404, and the error said the channel itself wasn't sent): back to live, saying so, and ◀ on that channel stays
     live for a few minutes instead of asking again. */
  var cuNo = {}, CU_NO_MS = 5 * 60e3;
  function cuFailed() {
    var c = cu.c;
    cuNo[c.k] = Date.now();
    Log.warn('catchup', L.name(c) + ': the provider sent nothing for that time; back to live');
    U.toast(T('The provider didn\'t send catch-up for that time.  Back to live.'), 6000);
    backToLive();
  }
  function rewindLive() {
    if (lwSeek(-Store.settings.skip)) return;
    if (Player.tshift) { U.toast(T('Nothing kept to go back to yet')); return; }
    if (playing && Date.now() - (cuNo[playing.k] || 0) < CU_NO_MS) { U.toast(T('This channel\'s catch-up didn\'t answer a moment ago')); return; }
    var nn = Epg.nowNext(playing);
    var p = nn && nn.now ? nn.now : { s: Date.now() - 3600e3, e: Date.now() + 3600e3, t: L.name(playing) };
    var off = Math.max(0, (Date.now() - p.s) / 1000 - Store.settings.skip);
    playCatchup(playing, p, off);
  }
  function watchFromStart(c) {
    var nn = Epg.nowNext(c);
    if (!nn || !nn.now) { U.toast('No guide information to start from'); return; }
    playCatchup(c, nn.now, 0);
  }
  /* Catch-up: the channel's past programmes to pick from.  From the guide; when it has none (a guide that starts at
     the current time, issue #260), asked of the provider (Epg.pastOf) before saying there are none. */
  function catchupList(c) {
    var list = (Epg.request(c) || []).filter(function (p) { return p.e < Date.now() && p.s > Date.now() - c.arch * 86400e3; }).reverse();
    if (list.length) return catchupMenu(c, list, true);
    U.toast('Looking for past programmes…', 4000);
    Epg.pastOf(c).then(function (past) {
      if (past.length) return catchupMenu(c, past, true);
      catchupDays(c);
    });
  }
  /* Catch-up on a channel with no past programmes anywhere (no guide for it, or a guide that starts now): pick a day,
     then an hour, and it plays from there in blocks of Settings' length (catchupAt).  Asked on r/tivibro: a provider keeping 3
     days of catch-up, and only seeking back a couple of hours could reach it. */
  function catchupDays(c) {
    var days = [], d0 = new Date(); d0.setHours(0, 0, 0, 0);
    for (var i = 0; i <= Math.min(c.arch, 7); i++) days.push(d0.getTime() - i * 86400e3);
    UI.menu(T('Catch-up: {x}', { x: L.name(c) }), days.filter(function (d) { return d + 86400e3 > Date.now() - c.arch * 86400e3; }).map(function (d, i) {
      return { label: i === 0 ? T('Today') : i === 1 ? T('Yesterday') : RAW(new Date(d).toLocaleDateString(U.loc ? U.loc() : undefined, { weekday: 'long' })), icon: 'history', sub: T('choose a time'), action: function () { catchupHours(c, d); } };
    }), null, { sub: T('No programmes in the guide for this channel') });
  }
  // One day's hours on a catch-up channel, newest first: only those still in the archive and already over.
  function catchupHours(c, day) {
    var items = [], lo = Date.now() - c.arch * 86400e3;
    for (var h = 23; h >= 0; h--) {
      var t = day + h * 3600e3;
      if (t < lo || t > Date.now() - 5 * 60e3) continue;
      (function (tt) { items.push({ label: RAW(U.hhmm(tt)), icon: 'history', action: function () { catchupAt(c, tt); } }); })(t);
    }
    UI.menu(T('Catch-up: {x}', { x: L.name(c) }), items, function () { catchupDays(c); });
  }
  // Plays a catch-up channel from time t when no programme is known there: a block (cuBlock hours), rolling into the next.
  function catchupAt(c, t) { playCatchup(c, slotAt(t), 0); }
  // An hour or more of catch-up from t (Settings > Playback: Catch-up without a guide plays, 2 hours unless set), never past now.
  function slotAt(t) { var h = +(Store.settings.cuBlock) || 2; return { s: t, e: Math.min(t + h * 3600e3, Date.now() - 60e3), t: T('Catch-up from {x}', { x: U.hhmm(t) }), slot: true }; }
  // The past programmes as a menu, newest first (40 at most); OK plays one from its start.
  /* A guide that starts after the archive does (today's programmes only, while the provider keeps 3 days: D506):
     Pick a day and time at the end reaches the rest, as on a channel with no guide.  gaps: offer it when it applies. */
  function catchupMenu(c, list, gaps) {
    var rows = list.slice(0, 40).map(function (p) {
      return { label: p.t ? RAW(p.t) : 'Programme', sub: new Date(p.s).toLocaleDateString(U.loc ? U.loc() : undefined, { weekday: 'short' }) + ' ' + U.hhmm(p.s), action: function () { playCatchup(c, p, 0); } };
    });
    var first = list.length ? list[list.length - 1].s : Date.now();
    if (gaps && c.arch && first > Date.now() - c.arch * 86400e3 + 3600e3) rows.push({ label: 'Pick a day and time', icon: 'history', sub: T('the guide has nothing before {x}', { x: new Date(first).toLocaleDateString(U.loc ? U.loc() : undefined, { weekday: 'short' }) + ' ' + U.hhmm(first) }), action: function () { catchupDays(c); } });
    UI.menu('Catch-up: ' + L.name(c), rows);
  }

  /* ---------- VOD playback (called by Vod) ---------- */
  function playVod(meta, url, startAt, onExit) {
    vodSeekCancel();
    tsEnd();
    vod = { meta: meta, onExit: onExit, url: url };
    mode = 'vod'; cu = null; playing = null;
    Subs.reset();
    stage.classList.remove('off');
    video._subsChoice = false; video._subsLogged = {}; video._subsWantKey = null; Subs.forget();
    video._subsMemo = Subs.memoFor ? Subs.memoFor(meta) : null;   // on or off, as last time for this title
    Player.play({ k: 'vod:' + meta.id, n: meta.title, num: '', p: meta.p || undefined }, { url: url, live: false, startAt: startAt || 0, meta: meta });
    if (typeof SeekPrev !== 'undefined') SeekPrev.start(meta, url);
    if (typeof Skipper !== 'undefined') Skipper.start(meta);   // skip times from the online databases, for a file without chapters
    Subs.restore(meta);           // subtitles downloaded for it in the last days (discussion #19)
    goFull();
  }

  function zapDigit(d) {
    zapBuf = (zapBuf + d).slice(-5);
    var z = $('zapNum'); z.textContent = zapBuf; z.classList.remove('hidden');
    clearTimeout(zapT);
    // Switch the moment the number can't get any longer; otherwise wait for another digit.
    var done = !L.numberCanGrow(zapBuf);
    zapT = setTimeout(function () {
      if (done) setTimeout(function () { z.classList.add('hidden'); }, 700); else z.classList.add('hidden');
      var n = +zapBuf; zapBuf = '';
      var all = L.data.channels, c = null;
      for (var i = 0; i < all.length; i++) if (all[i].num === n && !Store.edits.hiddenChannels[all[i].k]) { c = all[i]; break; }
      if (!c) { U.toast('No channel ' + n); return; }
      startChannel(c, false, function () {
        if (!L.channels(curGroup).some(function (x) { return x.k === c.k; })) { curGroup = L.ALL; showGroup(L.ALL); }
        if (!full) goFull(); else { zapIdx = L.channels(curGroup).findIndex(function (x) { return x.k === c.k; }); osd(true); }
      });
    }, done ? 0 : 1400);
  }

  /* ---------- a game or programme on several channels ----------
     A launch (a team's game from a launcher, Launch.team), a reminder or a game picked in Sports plays the first
     channel showing it; when that one hasn't started within CHAIN_WAIT, or fails, the next one showing the same
     thing is tried, with a toast, until one plays.  The list stays for the Options menu's "Same game on another
     channel" while it plays.  Picking a channel yourself ends it. */
  var chain = null, chainSwitching = false, CHAIN_WAIT = 12000;
  function playChain(list, why) {
    list = (list || []).filter(Boolean);
    if (!list.length) return;
    chain = { list: list, i: 0, why: why || '', ok: false, t: 0 };
    chainStart();
  }
  function chainStart() {
    var c = chain && chain.list[chain.i]; if (!c) return;
    clearTimeout(chain.t);
    chainSwitching = true;
    try { startChannel(c, false, goFull); } finally { chainSwitching = false; }
    var mine = chain;
    if (chain.list.length > 1) chain.t = setTimeout(function () { if (chain === mine && !mine.ok) chainNext('slow'); }, CHAIN_WAIT);
  }
  function chainNext(why) {
    if (!chain || chain.ok) return;
    var from = chain.list[chain.i];
    if (chain.i + 1 >= chain.list.length) { clearTimeout(chain.t); Log.warn('views', 'None of the ' + chain.list.length + ' channels showing it started'); chain = null; return; }
    chain.i++;
    var to = chain.list[chain.i];
    Log.info('views', L.name(from) + (why === 'slow' ? ' didn\'t start' : ' failed') + '; trying ' + to.n + ' (' + (chain.i + 1) + ' of ' + chain.list.length + ')');
    U.toast(T('{x} isn\'t starting.  Trying {y} ({n} of {m}).', { x: L.name(from), y: L.name(to), n: chain.i + 1, m: chain.list.length }), 6000);
    chainStart();
  }
  // The other channels showing what plays now (from a game or reminder start), for the Options menu.
  function chainOthers() { return chain && playing ? chain.list.filter(function (x) { return x.k !== playing.k; }) : []; }
  /* Channels showing the same programme as c at p (its title, starting within 5 minutes), from the guide:
     a game the provider carries on several event or league channels.  c first, Favorites next. */
  function sameShowing(c, p) {
    var out = [c];
    if (!p || !p.t || typeof Epg === 'undefined' || !Epg.during || !Epg.keyOf) return out;
    var keys = {}, hid = Store.edits.hiddenChannels || {};
    Epg.during(p.s - 60000, p.s + 60000, function (g, x) { if (x.t === p.t && Math.abs(x.s - p.s) <= 5 * 60000) keys[g] = 1; });
    var more = L.data.channels.filter(function (x) { return x.k !== c.k && !hid[x.k] && keys[Epg.keyOf(x)] && (!L.isBlocked || !L.isBlocked(x)); });
    more.sort(function (a, b) { return (L.isFav(b.k) ? 1 : 0) - (L.isFav(a.k) ? 1 : 0); });
    return out.concat(more.slice(0, 11));
  }

  // The other channels showing what plays (chainOthers), to switch to by hand.
  function sameMenu() {
    UI.menu(T('Same game on another channel'), chainOthers().map(function (x) {
      return { label: L.name(x), action: function () { var keep = chain; chainSwitching = true; try { startChannel(x, false, goFull); } finally { chainSwitching = false; } if (keep) { keep.ok = true; keep.i = keep.list.indexOf(x); clearTimeout(keep.t); } } };
    }));
  }

  /* ---------- backup versions ----------
     A live channel that has run out of retries switches to another version of the same channel
     (Library.versions: other qualities, groups and hidden copies), each tried once.  Settings >
     Playback > When a channel stops working: switch, ask, or keep retrying. */
  var fo = null, foSwitching = false, foFailed = {};
  // The player reports from inside its own retry code: act once it has finished with this channel.
  function downSoon() { var c = playing; setTimeout(function () { if (playing === c) channelDown(); }, 0); }
  /* A channel that won't play: tries its other versions (FHD, HD, SD) one after the other when Settings > Playback >
     Backups allows it, and says which one it moved to. */
  function channelDown() {
    var how = Store.settings.backups || 'auto', c = playing, now = Date.now();
    if (how === 'off' || mode !== 'live' || !c || document.body.classList.contains('mv')) return;
    foFailed[c.k] = now;
    if (!fo) fo = { from: c, tried: {} };
    fo.tried[c.k] = 1;
    var next = L.versions(fo.from).concat([fo.from]).filter(function (x) { return !fo.tried[x.k] && !(now - (foFailed[x.k] || 0) < 10 * 60e3); });
    if (!next.length) {
      // Every version failed: most likely the provider itself is down.  Go back to the channel you
      // chose and keep retrying it, so the picture returns by itself when the provider does.
      if (fo.exhausted || Object.keys(fo.tried).length < 2) return;
      fo.exhausted = true;
      Log.warn('player', 'No version of ' + fo.from.n + ' is working; back to it, retrying');
      U.toast('No version of ' + L.name(fo.from) + ' is working right now.  Still trying.', 6000);
      if (c.k !== fo.from.k) {
        var lp0 = lastPlayed;
        foSwitching = 'back';
        try { startChannel(fo.from, !full, function () { if (full) osd(true); else placePreview(); }); }
        finally { foSwitching = false; }
        lastPlayed = lp0;
      }
      return;
    }
    if (how === 'ask' && !UI.modalOpen) {
      UI.menu(L.name(c) + ' stopped working', next.slice(0, 5).map(function (x) {
        return { label: RAW(T('Switch to {x}', { x: L.name(x) })), sub: versionSub(x), action: function () { switchVersion(x, c); } };
      }).concat([{ label: RAW(T('Keep trying {x}', { x: L.name(c) })), action: function () {} }]));
      return;
    }
    if (how === 'auto') switchVersion(next[0], c);
  }
  function versionSub(x) {
    var q = L.qualityLabel(x);
    return [q, L.groupName(x.g), Store.edits.hiddenChannels[x.k] ? 'hidden' : ''].filter(Boolean).join('  ·  ');
  }
  function switchVersion(x, from) {
    if (!fo) fo = { from: from, tried: {} };
    fo.tried[x.k] = 1;
    var lp = lastPlayed, q = L.qualityLabel(x);
    Log.info('player', L.name(from) + ' stopped working; switching to ' + x.n);
    U.toast(L.name(from) + ' isn\'t working.  Switched to ' + L.name(x) + (q ? ' (' + q + ')' : ''), 6000);
    foSwitching = true;
    try { startChannel(x, !full, function () { if (full) osd(true); else placePreview(); }); }
    finally { foSwitching = false; }
    lastPlayed = lp;                          // "last channel" stays the one you chose before
  }
  function versionsSummary(c) {
    var v = L.versions(c), q = v.map(function (x) { return L.qualityLabel(x) || T('copy'); });
    return q.filter(function (x, i) { return q.indexOf(x) === i; }).join(', ');
  }
  function versionsMenu(c) {
    var v = L.versions(c), mine = v.filter(function (x) { return L.linkedVersion(c.k, x.k); });
    UI.menu('Other versions of ' + L.name(c), v.map(function (x) {
      return { label: RAW(L.name(x)), sub: versionSub(x) + (L.linkedVersion(c.k, x.k) ? '  ·  ' + T('linked by you') : ''), action: function () { startChannel(x, false, function () { if (!full) goFull(); else osd(true); }); } };
    }).concat([{ label: 'Link another version…', sub: 'one TiviBro didn\'t find by its name', action: function () { linkVersionMenu(c); } }],
      mine.length ? [{ label: 'Unlink a version…', action: function () {
        UI.menu('Unlink a version', mine.map(function (x) { return { label: RAW(L.name(x)), sub: versionSub(x), action: function () { L.linkVersion(c.k, x.k, false); U.toast(T('Unlinked')); refreshLists(true); } }; }));
      } }] : []));
  }
  /* Other versions linked by hand (discussion #60: "some can't be found by other version even though they exist"):
     type part of its name, pick it.  Linked both ways; the backup switch (failover) uses them too. */
  function linkVersionMenu(c) {
    var guess = L.name(c).replace(/\b(UHD|FHD|HD|SD|4K|HEVC|H\.?265|RAW|BACKUP|\d{3,4}p)\b/gi, ' ').replace(/^[A-Z]{2,3}\s*[:|-]\s*/, '').replace(/\s+/g, ' ').trim();
    UI.prompt('Link another version of ' + L.name(c), guess, function (q) {
      var not = {}; not[c.k] = 1; L.versions(c).forEach(function (x) { not[x.k] = 1; });
      var found = L.findChannels(q, not);
      if (!found.length) { U.toast(T('No channel named like that')); return; }
      UI.menu('Pick the other version', found.map(function (x) {
        return { label: RAW(L.name(x)), sub: versionSub(x), action: function () { L.linkVersion(c.k, x.k, true); U.toast(T('{x} is another version now', { x: L.name(x) })); refreshLists(true); } };
      }));
    }, 'Part of its name is enough', false, 'Find');
  }

  /* ---------- player feedback ---------- */
  var spin = $('spinner'), spinText = $('spinnerText'), verr = $('vidError');
  /* The player's error, and under it how to send a report: a log is what it takes to find the cause (an alpha's
     testers were told "send a report", and reports without a log couldn't be followed), so one press sends it. */
  var errSent = '';
  function errorShown(msg) {
    verr.textContent = msg;
    if (!full) return;
    var what = playing ? L.name(playing) : vod && vod.meta && vod.meta.title || '';
    verr.appendChild(U.el('div', 'vid-error-hint', errSent && errSent === what + '|' + msg ? T('Report sent, thank you') : T('Hold OK  send a report with the log, so it can be fixed')));
  }
  function reportError() {
    var what = playing ? L.name(playing) : vod && vod.meta && vod.meta.title || '', msg = verr.firstChild ? String(verr.firstChild.textContent || '') : '', key = what + '|' + msg;
    if (errSent === key) return U.toast(T('Report sent, thank you'), 3000);
    errSent = key;
    U.toast(T('Sending the report…'), 3000);
    Diag.sendNow('"' + (what || 'A channel') + '" won\'t play', msg, { area: 'Watching fullscreen (quick menu, info panel, zapping)', after: 'from the player\'s error, with Hold OK' }).then(function (j) {
      U.toast(T('Report sent, thank you.  It is issue #{n} on GitHub.  TiviBro will tell you when the developer answers.', { n: j.number }), 8000);
      if (!verr.classList.contains('hidden')) errorShown(msg);
    }, function (e) { errSent = ''; U.toast(T('The report could not be sent ({x}).  Settings > System > Report a problem sends it from your phone.', { x: (e && e.message) || T('no connection') }), 9000); });
  }
  // Shows the player's state on screen: the spinner, Tuning or Loading, the error card and the slow-start question.
  function onPlayerState(s, msg) {
    // The question about a slow start goes once the channel plays, or another one is picked.
    if (slowOpen && (s === 'playing' || playing !== slowOpen)) { slowOpen = null; if (UI.modalOpen) UI.close(); }
    if (s === 'playing' || s === 'error' || s === 'idle') stage.classList.remove('blank');
    spin.classList.toggle('hidden', !(s === 'loading' || s === 'buffering'));
    // "Tuning" is a channel's word: a movie, an episode, a recording or My media is "Loading".
    // The player's reasons are English (its log and its own checks read them): in the language only here.
    if (msg) msg = T(msg);
    spinText.textContent = s === 'loading' ? (msg || (mode === 'vod' ? T('Loading') : T('Tuning'))) : (msg || T('Buffering'));
    spinPlain = s === 'buffering' && (!msg || msg === T('Buffering'));
    if (s === 'error' && mode === 'catchup' && cu) { cuFailed(); return; }
    verr.classList.toggle('hidden', s !== 'error');
    if (s === 'error') errorShown(msg);
    if (s === 'ended' && mode === 'vod') endVod();
    // A same-game chain (playChain): anything playing (a backup version included) ends the trying; an error on
    // the chain's channel moves on to the next one.
    if (chain && !chain.ok && mode === 'live') {
      if (s === 'playing') { chain.ok = true; clearTimeout(chain.t); }
      else if (s === 'error' && playing && chain.list[chain.i] && playing.k === chain.list[chain.i].k) { chainNext('error'); return; }
    }
    if (s === 'error' && mode === 'live') downSoon();
    // Playing again: a later failure is a new incident (recent failures are still skipped for 10 min).
    if (s === 'playing' && fo && playing) { foFailed[playing.k] = 0; fo.tried = {}; fo.exhausted = false; }
  }
  /* The buffer pill (discussion #36) is three parts of fixed width, so changing numbers never move the
     bar: the bar with the seconds written inside it (light on the empty part, dark on the filled part,
     so both read), the picture and engine, and the speed. */
  var meter = $('meter'), mFill = $('meterFill'), mRes = $('meterRes'), mRate = $('meterRate'), mSecs = $('meterSecs'), mSecsIn = $('meterSecsIn'), mMost = $('meterMost'), goodSince = 0, spinPlain = false;
  /* Buffer info on demand (Hold Info by default, or any button set to "Show buffer info"): the meter
     shows whatever its setting, for the time in Settings > Playback, or until pressed again.  Pressing
     it while it shows hides it. */
  var peekUntil = 0, peekT = 0;
  function peekMeter(keep) {
    if (!full) return;
    clearTimeout(peekT);
    if (Date.now() < peekUntil && !keep) { peekUntil = 0; meter.classList.add('hidden'); if (Player.stats) onStats(Player.stats); return; }
    var secs = Store.settings.meterPeek == null ? 10 : +Store.settings.meterPeek;
    peekUntil = secs > 0 ? Date.now() + secs * 1000 : Infinity;
    if (secs > 0) peekT = setTimeout(function () { peekUntil = 0; if (Player.stats) onStats(Player.stats); else meter.classList.add('hidden'); }, secs * 1000 + 50);
    if (Player.stats) onStats(Player.stats); else U.toast('No stream playing');
  }
  // Updates the buffer meter (and Buffering n%) from the player's stats, shown full screen or always as set.
  function onStats(x) {
    // A plain refill shows how far along it is, so a long one doesn't look stuck.
    if (spinPlain && x.state === 'buffering' && x.target) spinText.textContent = T('Buffering  {n}%', { n: Math.min(99, Math.round(100 * x.ahead / x.target)) });
    var m = Store.settings.meter, peek = full && Date.now() < peekUntil;
    if (!peek && (m === 'off' || (!full && m !== 'always'))) { meter.classList.add('hidden'); return; }
    var ratio = x.target ? x.ahead / Math.max(x.target * 2, 4) : 0;
    // Colours (discussion #36): with the Automatic profile a steady stream often runs on a few seconds, so
    // yellow is for under half the refill goal (at least 1.5 s), red for under a second; green above that.
    var low = x.ahead < Math.max(1.5, x.target * 0.5), crit = x.ahead < 1;
    if (peek) meter.classList.toggle('hidden', x.state === 'idle');
    else if (m === 'auto') {
      if (low || x.state === 'buffering') goodSince = 0; else if (!goodSince) goodSince = Date.now();
      var show = !goodSince || Date.now() - goodSince < 3000;
      meter.classList.toggle('hidden', !show || x.state === 'idle');
    } else meter.classList.toggle('hidden', x.state === 'idle');
    mFill.style.width = Math.round(U.clamp(ratio, 0, 1) * 100) + '%';
    meter.classList.toggle('low', low && !crit);
    meter.classList.toggle('crit', crit);
    var secs = x.ahead.toFixed(1) + 's';
    if (mSecs.textContent !== secs) { mSecs.textContent = secs; mSecsIn.textContent = secs; }
    // "most 34s": how far this stream has got, so a buffer that never reaches the profile's read-ahead shows why.
    var most = x.most >= 1 && isFinite(x.most) ? T('most {n}s', { n: Math.round(x.most) }) : '';
    if (mMost && mMost.textContent !== most) mMost.textContent = most;
    mRes.textContent = [x.res, x.engine === 'Native' ? T('Native') : x.engine].filter(Boolean).join('  ');
    mRate.textContent = x.info || '';
    // The TV player never says its speed: no empty box for it.
    mRate.classList.toggle('hidden', !x.info && x.engine === 'Native');
  }

  /* ---------- menus ---------- */
  /* Copy to group, or Move to group (from: the group it's in now): your groups, then the provider's, as the web editor
     has them (a channel the provider put in the wrong group goes to the right one from the TV).  A move takes it out of
     from; a copy leaves it there. */
  function copyMenu(keys, label, from) {
    var move = !!from, verb = move ? 'Moved' : 'Copied';
    var mine = L.customGroups().filter(function (g) { return g.id !== from; }).map(function (g) {
      return { label: RAW(g.name), sub: g.items.length + ' channels', action: function () { place(g.id, g.name); } };
    });
    var theirs = L.allGroups().filter(function (g) { return !g.custom && !g.head && g.id !== from; }).map(function (g) {
      return { label: RAW(g.name), sub: T('Provider\'s group'), action: function () { place(g.id, g.name); } };
    });
    function place(gid, name) {
      var n = L.placeIn(gid, keys, from), left = keys.some(function (k) { var c = L.find(k); return c && !L.canGroup(c); });
      if (n || !left) U.toast(n ? verb + ' ' + (n === 1 ? label : n + ' channels') + ' to ' + name : T('Already in {x}', { x: name }));   // else placeIn said why
      refreshLists(true);
    }
    var items = mine.concat(theirs);
    items.push({ label: 'New group…', action: function () {
      UI.prompt('Name the new group', '', function (name) {
        if (!name.trim()) return;
        var g = L.createGroup(name);
        var n = L.placeIn(g.id, keys, from);
        U.toast('Created ' + g.name + ' with ' + n + (n === 1 ? ' channel' : ' channels'));
        refreshLists(true);
      });
    } });
    UI.menu(move ? T('Move to group') : T('Copy to group'), items);
  }
  // A group a channel can be moved out of: yours or a provider's, not All channels, Recent and the like.
  function movable(gid) { return !!gid && !L.isVirtual(gid); }

  /* Show or hide channels… (Hold OK on a channel or a group): every channel of the group with a tick,
     hidden ones unticked.  Nothing changes until Back; then one save.  Hiding is everywhere, as always. */
  function canManage(gid) { return gid && gid !== L.ALL && gid !== L.RECENT && gid !== L.TEAMS && gid !== L.EVENTS && gid !== L.NEW && gid !== L.MOVIES; }
  function manageVisibility(gid, at) {
    if (!canManage(gid)) return;
    if (!L.channels(gid, true).length) { U.toast('That group is empty'); return; }
    if (tab === 'guide') return Guide.startVis(gid, at);
    startListVis(gid, at);
  }
  /* The same in the channel list (Channels screen): ticks on the rows, OK ticks, Red for all / none /
     no guide, Back saves. */
  var lvis = null;
  function startListVis(gid, at) {
    if (pick) endPick();
    if (curGroup !== gid) { var gi = groupsVL.items.findIndex(function (x) { return x.id === gid; }); if (gi >= 0) { groupsVL.sel = gi; groupsVL.ensure(false); groupsVL.draw(true); } showGroup(gid); }
    lvis = { gid: gid, was: {}, on: {} };
    var all = L.channels(gid, true);
    all.forEach(function (x) { lvis.on[x.k] = lvis.was[x.k] = !L.isHidden(x.k); });
    var i = at ? all.findIndex(function (x) { return x.k === at.k; }) : 0;
    setZone('channels');
    chansVL.setItems(all, Math.max(0, i));
    listVisHead(); hintsFor();
    U.toast('Untick the channels to hide.  Back saves.', 3500);
  }
  function listVisHead() { $('viewLive').classList.add('vis-edit'); var all = chansVL.items; $('chanTitle').textContent = L.groupName(lvis.gid) + '  ' + all.filter(function (c) { return lvis.on[c.k]; }).length + ' of ' + all.length + ' shown'; }
  function endListVis(keep) {
    if (!lvis) return;
    var v = lvis, change = {}, hid = 0, shown = 0, cur = chansVL.current();
    lvis = null;
    $('viewLive').classList.remove('vis-edit');
    if (keep) Object.keys(v.on).forEach(function (k) { if (v.on[k] !== v.was[k]) { change[k] = !v.on[k]; if (v.on[k]) shown++; else hid++; } });
    if (hid || shown) { L.hideChannels(change); U.toast([hid ? hid + ' hidden' : '', shown ? shown + ' shown' : ''].filter(Boolean).join(', ') + '.  Hidden channels are hidden in every group.', 4000); }
    else if (!keep) U.toast('Nothing changed');
    refreshLists(true);
    var list = L.channels(curGroup), i = cur ? list.findIndex(function (x) { return x.k === cur.k; }) : -1;
    chansVL.setItems(list, Math.max(0, i));
    hintsFor();
  }
  function listVisAll(f) { chansVL.items.forEach(function (c) { var on = f(c); if (on != null) lvis.on[c.k] = on; }); chansVL.refresh(); listVisHead(); }
  function listVisKeys(a) {
    if (a === 'up') chansVL.move(-1, true);
    else if (a === 'down') chansVL.move(1, true);
    else if (a === 'chup') chansVL.page(-1);
    else if (a === 'chdown') chansVL.page(1);
    else
    if (a === 'ok') { var c = chansVL.current(); if (c) { lvis.on[c.k] = !lvis.on[c.k]; chansVL.refreshWhere(function (x) { return x === c; }); listVisHead(); } }
    else if (a === 'red' || a === 'hold') UI.menu('Show or hide channels', [
      { label: 'Show all', action: function () { listVisAll(function () { return true; }); } },
      { label: 'Hide all', action: function () { listVisAll(function () { return false; }); } },
      noGuideHide(function () { listVisAll(function (c) { return Epg.hasData(c) ? null : false; }); }),
      { label: 'Save and finish', action: function () { endListVis(true); } },
      { label: 'Leave without saving', action: function () { endListVis(false); } }
    ]);
    else if (a === 'back' || a === 'left') endListVis(true);
    return true;
  }
  /* A channel's own rows, for its menu in the lists and the player's Options.  Each carries its tab (UI.menu shows
     them a tab at a time): Channel (watching it another way), Organize (Favorites aside: groups, names, hiding) and
     Guide.  The player's Options adds Sound and picture in front. */
  // The tab names, for the translation checks (UI.menu translates them as it draws the tabs).
  function TABS_FOR_I18N() { return [T('Sound and picture'), T('Channel'), T('Organize'), T('Guide')]; }
  /* A Kids profile's options for a channel: what it is and how it plays, and Favorites (its own), never the lists'
     order, names, groups or guide. */
  function kidsRows(rows) { return typeof Profiles !== 'undefined' && Profiles.kids() ? rows.filter(function (x) { return x && x.tab !== 'Organize' && x.tab !== 'Guide'; }) : rows; }
  /* "Which game is this?" on a channel whose listing names only its league while its network has more than one game
     on ("Live: NFL Football" on a FOX station during a doubleheader, neither team local): pick it, and the guide, the
     info panel and the field follow that game until it ends (Sports.pin).  null when there's no such choice. */
  function gameChoiceRow(c) {
    var nn = typeof Sports !== 'undefined' && Sports.listingChoices ? Epg.nowNext(c) : null;
    var gs = nn && nn.now ? Sports.listingChoices(c, nn.now) : [];
    if (!gs.length) return null;
    return { tab: 'Channel', label: T('Which game is this?'), sub: T('{n} games on {x} now', { n: gs.length, x: gs[0].nets[0] || '' }), action: function () {
      setTimeout(function () {
        UI.menu(T('Which game is this?'), gs.map(function (g) {
          return { label: Sports.title(g), sub: g.detail || '', action: function () { Sports.pin(c, g); U.toast(T('{x} shows {y}', { x: L.name(c), y: Sports.title(g) })); } };
        }));
      }, 0);
    } };
  }
  /* Hold OK on a channel: its menu rows (favorite, hide, rename, move, lock, guide pick, player, record, remind and
     the rest), by what's true of it and the group it's in. */
  function chanItems(c, gid) {
    var hidden = !!Store.edits.hiddenChannels[c.k];
    var renamed = !!Store.edits.renames[c.k];
    var inCustom = L.isCustom(gid);
    var fav = L.isFav(c.k);
    var blocked = !!Store.edits.blockedChannels[c.k];
    var team = Teams.ofChannel(c), follow = team && Teams.follows(team.id);
    // A movie on now (Movies on now, or any channel the guide shows a matched movie on): its trailer from TMDB.
    var nnM = Epg.nowNext ? Epg.nowNext(c) : null, onM = nnM && typeof Movies !== 'undefined' ? (nnM.now && Movies.of(c, nnM.now)) || (nnM.next && Movies.of(c, nnM.next)) : null;   // on now, or starting next (Movies on now lists both)
    // Watch from the start: the movie on now is in Plex, Jellyfin or the provider's movies too (fromstart.js).
    return kidsRows(recentItems(c, gid, function () { refreshLists(true); }).concat(typeof FromStart !== 'undefined' ? FromStart.items(c) : [], [
      onM && onM.id && typeof MediaMoviePage !== 'undefined' && typeof PalmServiceBridge !== 'undefined' && { tab: 'Channel', label: 'Watch the trailer', sub: RAW(onM.title || ''), action: function () { movieTrailer(onM); } },
      // Another playlist not mixed into Favorites and your groups: neither is offered (one already a favorite can still be taken out).
      (fav || L.canGroup(c)) && { tab: 'Channel', label: fav ? 'Remove from Favorites' : 'Add to Favorites', action: function () { var on = L.toggleFav(c.k); if (on == null) return; favToast(c, on); refreshLists(true); } },
      team && { tab: 'Channel', label: RAW(T(follow ? 'Stop following the {x}' : 'Follow the {x}', { x: team.name })), sub: follow ? '' : 'in My teams, with its games', action: function () {
        Teams.follow(team.id, !follow); refreshLists(true);
        U.toast(follow ? 'Stopped following the ' + team.name : 'Following the ' + team.name + '.  Find them in My teams.');
      } },
      L.canGroup(c) && { tab: 'Organize', label: 'Copy to group…', sub: 'it stays here too', action: function () { copyMenu([c.k], L.name(c)); } },
      L.canGroup(c) && movable(gid) && { tab: 'Organize', label: 'Move to group…', sub: 'out of this group, into another', action: function () { copyMenu([c.k], L.name(c), gid); } },
      !full && tab === 'live' && { tab: 'Organize', label: 'Select multiple…', sub: 'copy, favorite or hide several', action: function () { startPick(c.k); } },
      full && chainOthers().length && { tab: 'Channel', label: T('Same game on another channel…'), sub: T('{n} more', { n: chainOthers().length }), action: function () { sameMenu(); } },
      L.versions(c).length ? { tab: 'Channel', label: 'Other versions…', sub: versionsSummary(c), action: function () { versionsMenu(c); } } : { tab: 'Channel', label: 'Link another version…', sub: 'a copy of this channel TiviBro didn\'t find', action: function () { linkVersionMenu(c); } },
      Player.canSwitchFormat(c) && { tab: 'Channel', label: 'Stream format…', sub: FORMAT_NAMES[Player.streamFormat(c)], action: function () { formatMenu(c); } },
      { tab: 'Channel', label: 'Volume…', sub: volumeSays(Player.channelVolume(c)), action: function () { volumeMenu(c); } },
      !(typeof BoxVideo !== 'undefined' && BoxVideo.on()) && { tab: 'Channel', label: 'Player…', sub: ENGINE_SAYS[Player.channelEngine(c)], action: function () { engineMenu(c); } },
      gameChoiceRow(c),
      typeof Multiview !== 'undefined' && { tab: 'Channel', label: 'Watch in Multiview', sub: playing && playing.k !== c.k ? 'with ' + L.name(playing) : 'with other channels', action: function () { var with_ = playing && playing.k !== c.k ? playing : null; if (with_) Multiview.start(with_, [c]); else Multiview.start(c, lastPlayed ? [lastPlayed] : []); } },
      c.arch && { tab: 'Channel', label: 'Watch from start', action: function () { watchFromStart(c); } },
      c.arch && { tab: 'Channel', label: 'Catch-up…', sub: c.arch + ' days', action: function () { catchupList(c); } },
      inCustom && gid !== L.FAV && { tab: 'Organize', label: RAW(T('Remove from {x}', { x: L.groupName(gid) })), action: function () { L.removeFrom(gid, c.k); refreshLists(true); } },
      !full && tab === 'live' && gid === curGroup && L.canReorder(gid) && { tab: 'Organize', label: 'Move…', sub: 'change its place in ' + L.groupName(gid), action: function () { startMove(c); } },
      { tab: 'Organize', label: 'Rename…', sub: renamed ? 'renamed' : '', action: function () {
        UI.prompt('Rename channel', L.name(c), function (v) { L.renameChannel(c.k, v); refreshLists(true); }, 'Original: ' + c.n);
      } },
      renamed && { tab: 'Organize', label: 'Restore original name', action: function () { L.renameChannel(c.k, ''); refreshLists(true); } },
      { tab: 'Guide', label: 'Assign guide…', sub: Store.edits.epgMap[c.k] ? 'assigned' : Epg.pubSource(c) ? 'from the public guide (' + Epg.pubSource(c).name + ')' : Epg.hasData(c) ? '' : 'no guide yet', action: function () { Settings.assignGuide(c); } },
      !Epg.hasData(c) || Library.noGuide(c) ? { tab: 'Guide', label: Library.noGuide(c) ? 'Look for a guide again' : 'No guide for this channel', sub: Library.noGuide(c) ? 'it shows "No guide information" again, and guide matching includes it' : 'stops "No guide information" here, and guide matching leaves it out', action: function () { Library.setNoGuide(c.k, !Library.noGuide(c)); U.toast(Library.noGuide(c) ? 'No guide for ' + Library.name(c) : 'Looking for a guide for ' + Library.name(c) + ' again'); refreshLists(true); } } : null,
      Parental.enabled() && { tab: 'Organize', label: blocked ? 'Unblock channel' : 'Block channel', sub: 'needs the PIN to watch', action: function () {
        var go = function () { L.block('channel', c.k, !blocked); U.toast(blocked ? 'Unblocked' : 'Blocked'); refreshLists(true); stopIfBlocked(); };
        if (blocked) Parental.gate('channels', c, go); else go();
      } },
      canManage(gid) && { tab: 'Organize', label: 'Show or hide channels…', sub: 'tick the channels to keep in ' + L.groupName(gid), action: function () { manageVisibility(gid, c); } },
      hidden ? { tab: 'Organize', label: 'Show channel', action: function () { L.hideChannel(c.k, false); U.toast('Channel restored'); refreshLists(true); } }
             : { tab: 'Organize', label: 'Hide channel', sub: 'restore from Settings', action: function () { L.hideChannel(c.k, true); U.toast('Hidden.  Restore it in Settings, Channels and groups, Hidden channels.'); refreshLists(true); } },
      { tab: 'Organize', label: 'Hide with the content filter', sub: 'gone from everything, not just this list', action: function () { filterOut('channel', c.n, L.name(c)); } }
    ]));
  }

  /* The content filter (filter.js, Settings > Parental controls): a channel or group taken out of
     everything, the guide, lists, Search and the phone app.  Asked first, since it is a bigger step
     than hiding. */
  function filterOut(kind, raw, label) {
    UI.menu('Hide "' + label + '" with the content filter?', [
      { label: kind === 'group' ? 'Hide the group and its channels' : 'Hide this channel', sub: 'Bring it back in Settings > Parental controls > Content filter', action: function () {
        if (kind === 'group') Filter.addGroup(raw); else Filter.addChannel(raw);
        filterChanged();
        U.toast('"' + label + '" is hidden by the content filter.', 5000);
      } },
      { label: 'Cancel', current: true }
    ]);
  }
  // After the filter changes: the lists again, and leave a channel the filter just took away.
  function filterChanged() {
    L.refilter();
    if (playing && !L.find(playing.k)) { if (full) exitFull(); stopAll(); }
    refreshLists(true);
    if (typeof Movies !== 'undefined' && Movies.poke) Movies.poke();
    if (window.Guide && Guide.refresh && tab === 'guide') Guide.refresh();
  }
  /* Stream format for one channel (Player.streamFormat): HLS for a channel that stutters as MPEG-TS, or the
     other way round.  Playing it now: it starts again in that format. */
  var FORMAT_NAMES = { '': 'Automatic', hls: 'HLS', ts: 'MPEG-TS' };
  function formatMenu(c) {
    var on = Player.streamFormat(c), dflt = Store.settings.format === 'm3u8' ? 'HLS' : 'MPEG-TS';
    function use(v) {
      Player.setStreamFormat(c, v);
      U.toast(v ? T('{x} for this channel', { x: FORMAT_NAMES[v] }) : T('Stream format back to automatic'));
      if (playing && playing.k === c.k && mode === 'live') startChannel(c, !full);
    }
    UI.menu('Stream format', [
      { label: 'Automatic', sub: T('the playlist\'s setting ({x}), and what plays best here', { x: dflt }), current: !on, action: function () { use(''); } },
      { label: 'HLS', sub: 'copes better with a weak connection', current: on === 'hls', action: function () { use('hls'); } },
      { label: 'MPEG-TS', sub: 'usually switches channels faster', current: on === 'ts', action: function () { use('ts'); } }
    ], null, { sub: RAW(L.name(c)) });
  }
  /* Which player this one channel uses (discussion #60: a channel that stalls on TiviBro's player and plays on the
     TV's own, while the rest keep TiviBro's for audio sync).  Not on a box with its own player, which plays everything. */
  var ENGINE_SAYS = { '': 'automatic', native: 'the TV\'s own player', mse: 'TiviBro\'s player' };
  /* A channel louder than the rest (Hold OK > Volume…): brought down by a few dB whenever it plays (player.js
     channelVolume).  Only quieter: the page can't go above the TV's own volume. */
  // Each step's words, as literal calls so they're found and translated.
  function volumeSays(db) { return db === -3 ? T('A little quieter') : db === -6 ? T('Quieter') : db === -9 ? T('Much quieter') : db === -12 ? T('Quietest') : T('As loud as the rest'); }
  function volumeMenu(c) {
    var on = Player.channelVolume(c);
    UI.menu('Volume', Player.VOLUMES.map(function (db) {
      return { label: volumeSays(db), sub: db ? RAW(db + ' dB') : '', current: on === db, action: function () {
        Player.setChannelVolume(c, db);
        U.toast(db ? T('{x} is quieter now, whenever it plays', { x: L.name(c) }) : T('{x} plays at the TV\'s volume', { x: L.name(c) }));
      } };
    }), null, { sub: T('For a channel louder than the others.  It can only go quieter than the TV\'s volume.') });
  }
  function engineMenu(c) {
    var on = Player.channelEngine(c);
    function use(v) {
      Player.setChannelEngine(c, v);
      U.toast(v ? T('{x} for this channel', { x: T(ENGINE_SAYS[v]) }) : T('Player back to automatic'));
      if (playing && playing.k === c.k && mode === 'live') startChannel(c, !full);
    }
    UI.menu('Player', [
      { label: 'Automatic', sub: 'Settings > Playback > Player, and what played this channel before', current: !on, action: function () { use(''); } },
      { label: 'The TV\'s own player', sub: 'often steadier; audio sync and some subtitles don\'t work with it', current: on === 'native', action: function () { use('native'); } },
      { label: 'TiviBro\'s player', sub: 'audio sync, live pause and the rest', current: on === 'mse', action: function () { use('mse'); } }
    ], null, { sub: RAW(L.name(c)) });
  }
  // A movie's TMDB trailer on YouTube (Hold OK on a channel showing it), or a word when TMDB has none.
  function movieTrailer(m) {
    var back = UI.getHandler();                  // the screen the menu was opened on gets the remote back after
    U.toast('Looking for the trailer…', 4000);
    MediaMoviePage.trailerFor(m.id, function (t) {
      if (!t) { U.toast('TMDB has no trailer for ' + (m.title || 'this movie')); return; }
      MediaMoviePage.watchTrailer(t, function () { if (back) UI.setHandler(back); }, m.title || '');
    });
  }
  /* Recent's own rows in a channel's options, in the Recent group or the strip while watching (gid L.RECENT): pin it
     to the front (up to three) or unpin it, and take it out of Recent.  done: after a change. */
  function recentItems(c, gid, done) {
    if (gid !== L.RECENT) return [];
    var pinned = L.recentInfo(c.k).pinned;
    return [
      { tab: 'Channel', label: pinned ? T('Unpin from Recent') : T('Pin to the front of Recent'), sub: pinned ? '' : T('up to 3 channels'), action: function () {
        if (!L.pinRecent(c.k, !pinned)) { U.toast(T('Up to 3 pinned channels.  Unpin one first.'), 5000); return; }
        U.toast(pinned ? T('Unpinned') : T('Pinned to the front of Recent')); if (done) done(); } },
      { tab: 'Channel', label: 'Remove from Recent', action: function () { L.dropRecent(c.k); U.toast(T('Removed from Recent')); if (done) done(); } },
      { tab: 'Channel', label: 'Show in Recent…', sub: T(RECENT_MODES.filter(function (m) { return m[0] === L.recentMode; })[0][1]), action: recentModeMenu }
    ];
  }
  function chanMenu(c, gid) {
    if (!c) return;
    UI.menu(RAW(L.name(c)), [{ label: 'Watch', action: function () { startChannel(c, false, function () { if (!full) goFull(); else osd(true); }); } }].concat(chanItems(c, gid)));
  }

  /* ---------- quick panel (OK in fullscreen, like TiviMate) ----------
     Top: channel and what's on.  Row 1: quick actions.  Row 2: recent channels.
     ◀ ▶ move along a row, ▲ ▼ switch rows, OK picks, Back closes.  Clickable with the pointer. */
  var qp = null;                  // { row, col, rows: [[items]], timer }
  // Quick menu buttons.  Each can be switched off in Settings > Remote and buttons > Quick menu buttons.
  var QP_BUTTONS = [['pause', 'Pause and rewind'], ['rec', 'Record'], ['list', 'Channel guide'], ['start', 'Watch from start'], ['fav', 'Favorite'], ['guide', 'TV guide'], ['versions', 'Other versions'], ['multi', 'Multiview'], ['scores', 'My teams\' scores'], ['audio', 'Audio track'], ['dialog', 'Dialogue boost'], ['sync', 'Audio sync'],
    ['subs', 'Subtitles'], ['cc', 'Closed captions'], ['quality', 'Video quality'], ['picture', 'Aspect'], ['sleep', 'Sleep timer'],
    ['info', 'Stream info'], ['reconnect', 'Reconnect']];
  // Line icons for the quick actions, drawn like the side menu's (24 x 24, stroked).
  var QP_ICONS = {
    list: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    rec: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4" fill="currentColor"/>',
    pause: '<path d="M8 5v14M16 5v14"/>', play: '<path d="M7 5l12 7-12 7z"/>', back10: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v5h5"/>', fwd10: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/>',
    start: '<path d="M6 5v14M19 5l-9 7 9 7z"/>',
    fav: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.5 9.7l5.9-.9z"/>',
    faved: '<path class="fill" d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.5 9.7l5.9-.9z"/>',
    guide: '<path d="M3 5h18M3 12h18M3 19h18M9 3v18"/>',
    versions: '<rect x="3" y="7" width="13" height="10" rx="2"/><path d="M19 9v8a2 2 0 0 1-2 2H8"/><path d="M21 11v6"/>',
    audio: '<path d="M9 18V6l11-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    sync: '<path d="M3 12h3l2-5 3 10 2-7 2 4h6"/>',
    dialog: '<path d="M4 5h16v10H9l-5 4z"/><path d="M9 9v2M12 8v4M15 9v2"/>',
    subs: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15h4M13 15h4M7 11h2M11 11h6"/>',
    cc: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10.5 9.6a2.6 2.6 0 1 0 0 4.8M17 9.6a2.6 2.6 0 1 0 0 4.8"/>',
    quality: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9v6M11 9v6M7 12h4M14 9h2a3 3 0 0 1 0 6h-2z"/>',
    picture: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 9H6v2M16 9h2v2M8 15H6v-2M16 15h2v-2"/>',
    multi: '<rect x="3" y="4" width="8" height="7" rx="1.5"/><rect x="13" y="4" width="8" height="7" rx="1.5"/><rect x="3" y="13" width="8" height="7" rx="1.5"/><rect x="13" y="13" width="8" height="7" rx="1.5"/>',
    sleep: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    scores: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M12 6v12M7 10v4M17 10v4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    reconnect: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>'
  };
  /* The quick menu's buttons for what's playing: pause, rewind, record, from the start, the guides, favorite,
     versions, Multiview, sound, subtitles, picture and the rest, less the ones hidden in Settings. */
  function qpActions() {
    var c = playing, a = [], nn = c && Epg.nowNext(c), now = Date.now(), off = Store.settings.qpHidden || {};
    function add(id, it) { if (!off[id]) { it.id = id; a.push(it); } }
    /* First: Pause (live pause keeps the channel when it's on), Rewind when there's something kept to go back
       to, and Record.  A Magic Remote has no Pause, ◀◀ or REC button, so OK > these is how it gets to them. */
    if (c && mode === 'live') {
      var pz = Player.paused || (tsh && !Player.tshift);
      add('pause', { label: pz ? 'Play' : 'Pause', icon: pz ? 'play' : 'pause', v: pz ? '' : tsOn() ? 'carry on later' : '', run: function () { closePanel(); if (pz) { if (tsh && !Player.tshift) tsResume(); else Player.setPaused(false); } else if (!livePause()) Player.setPaused(true); osd(true); } });
      if (Player.tshift || Player.liveWindow() || c.arch) add('pause', { label: 'Rewind', icon: 'back10', v: I18n.t('{n}s', { n: Store.settings.skip }), run: function () { closePanel(); rewindLive(); } });
      if (behindLive()) add('pause', { label: 'Forward', icon: 'fwd10', v: I18n.t('{n}s', { n: Store.settings.skip }), run: function () { closePanel(); forward(); } });
      if (canScrub()) add('pause', { label: 'Timeline', icon: 'list', v: '◀  ▶', run: function () { closePanel(); scrubStart(); } });
    }
    if (c && mode !== 'vod' && typeof Record !== 'undefined' && Record.base()) {
      var rn = Record.of(c, nn && nn.now), pnow = nn && nn.now && nn.now.s <= now && nn.now.e > now ? nn.now : null;
      add('rec', rn && rn.status === 'recording' ? { label: 'Stop recording', icon: 'rec', v: I18n.t('since {x}', { x: U.hhmm(rn.startedAt || rn.start) }), run: function () { closePanel(); Record.stop(rn.id); } }
        : { label: 'Record', icon: 'rec', v: pnow ? I18n.t('until {x}', { x: U.hhmm(pnow.e) }) : 'an hour', run: function () { closePanel(); Record.now(c, pnow); } });
    }
    add('list', { label: 'Channel guide', icon: 'list', run: function () { closePanel(); openOverlay(); } });
    if (c && c.arch && nn && nn.now && nn.now.s <= now) add('start', { label: 'From start', icon: 'start', v: 'catch-up', run: function () { closePanel(); watchFromStart(c); } });
    if (c) add('fav', { label: L.isFav(c.k) ? 'Favorite' : 'Add favorite', icon: L.isFav(c.k) ? 'faved' : 'fav', run: function () { var on = L.toggleFav(c.k); if (on == null) return; favToast(c, on, renderPanel); refreshLists(true); renderPanel(); } });
    add('guide', { label: 'TV guide', icon: 'guide', run: function () { closePanel(); leaveTo('guide'); } });
    if (c && L.versions(c).length) add('versions', { label: 'Other versions', icon: 'versions', v: versionsSummary(c), run: function () { closePanel(); versionsMenu(c); } });
    if (c && mode === 'live' && typeof Multiview !== 'undefined') add('multi', { label: 'Multiview', icon: 'multi', v: 'more channels', run: function () { closePanel(); Multiview.again(c, lastPlayed); } });
    /* Your teams' score corner, on or off from here (the same switch as Settings > Sports),
       while one of their games is on: the corner can sit over something you want to see. */
    var teamLive = typeof Sports !== 'undefined' && typeof Teams !== 'undefined' && Teams.follows && Sports.all().some(function (g) { return g.state === 'in' && g.teams.some(function (t) { return t.id && Teams.follows(t.id); }); });
    if (teamLive) add('scores', { label: 'Scores', icon: 'scores', v: Store.settings.sportsBar === false ? 'off' : 'on', run: function () {
      Store.settings.sportsBar = Store.settings.sportsBar === false; Store.saveSettings();
      if (typeof SportsLive !== 'undefined' && SportsLive.refresh) SportsLive.refresh();
      U.toast(Store.settings.sportsBar ? 'Your teams\' scores show in the corner' : 'Scores corner off.  OK > Scores, or Settings > Sports, turns it back on.', 5000);
      renderPanel();
    } });
    var tracks = Player.audioTracks();
    if (tracks.length > 1 || Player.moreInFile()) add('audio', { label: 'Audio', icon: 'audio', v: (tracks.filter(function (t) { return t.on; })[0] || {}).label || '', run: function () { closePanel(); audioMenu(); } });
    // Dialogue boost and night mode (dialog.js): one press away, as on the Options list.
    if ((c || mode === 'vod') && typeof Dialog !== 'undefined' && Dialog.available) add('dialog', { label: 'Dialogue boost', icon: 'dialog', v: Dialog.label(), run: function () { closePanel(); dialogMenu(); } });
    if (c || mode === 'vod') add('sync', { label: 'Audio sync', icon: 'sync', v: syncLabel(), run: function () { closePanel(); audioSync(); } });
    // Live captions (CEA-608) have their own switch; Subtitles is for real subtitle tracks.
    var subs = subtitleTracks().filter(function (t) { return mode === 'vod' || t.kind === 'subtitles'; });
    if (subs.length || mode === 'vod') add('subs', { label: 'Subtitles', icon: 'subs', v: (subs.filter(function (t) { return t.mode === 'showing'; })[0] || {}).label || subtitleStatus(), run: function () { closePanel(); subtitleMenu(); } });
    if (mode !== 'vod') add('cc', { label: 'Captions', icon: 'cc', v: ccLabel(), run: function () { ccToggle(); renderPanel(); } });
    if (Player.qualities().length > 1) add('quality', { label: 'Quality', icon: 'quality', v: qualityLabel(), run: function () { closePanel(); qualityMenu(); } });
    add('picture', { label: 'Aspect', icon: 'picture', v: Player.aspectName(Player.displayFor(aspectTarget())), run: function () { closePanel(); pictureMenu(); } });
    add('sleep', { label: 'Sleep timer', icon: 'sleep', v: sleepAt ? U.hhmm(sleepAt) : 'off', run: function () { closePanel(); sleepMenu(); } });
    add('info', { label: 'Stream info', icon: 'info', run: function () { closePanel(); streamInfo(); } });
    add('reconnect', { label: 'Reconnect', icon: 'reconnect', run: function () { closePanel(); Player.retryNow(); U.toast('Reconnecting'); } });
    if (!a.length) a.push({ id: 'list', label: 'Channel guide', icon: 'list', run: function () { closePanel(); openOverlay(); } });
    return qpOrdered(a);
  }
  /* The quick buttons in your order (Settings > Remote and buttons > Quick menu buttons, discussion #36: Stream info
     used often but last).  qpOrder lists button ids; one it doesn't name keeps its usual place among the rest. */
  function qpOrder() {
    var o = (Store.settings.qpOrder || []).filter(function (id) { return QP_BUTTONS.some(function (b) { return b[0] === id; }); });
    QP_BUTTONS.forEach(function (b) { if (o.indexOf(b[0]) < 0) o.push(b[0]); });
    return o;
  }
  function qpOrdered(a) {
    if (!(Store.settings.qpOrder || []).length) return a;
    var o = qpOrder();
    return a.map(function (x, i) { return { x: x, i: i, p: o.indexOf(x.id) }; })
      .sort(function (p, q) { return p.p - q.p || p.i - q.i; }).map(function (y) { return y.x; });
  }
  /* Closed captions: one switch for every channel, like a TV's CC button.  OK on it in the quick menu
     turns them on or off and leaves the menu open, so you can see what changed. */
  function ccLabel() {
    var s = Player.cc;
    if (!s.on) return T('Off');
    if (s.engine && !s.possible) return T('Not with TV player');
    return s.found ? T('On') : s.waited ? T('On, none here') : T('On');
  }
  function ccToggle() {
    var on = !Store.settings.cc;
    Player.setCC(on);
    var s = Player.cc;
    if (!on) U.toast('Closed captions off');
    else if (s.engine && !s.possible) U.toast('Closed captions on.  This channel plays with the TV player, which can\'t show them.  Other channels will.', 7000);
    else if (s.found || !s.waited) U.toast('Closed captions on' + (s.found ? '' : '.  They show when the channel sends them.'), s.found ? 0 : 5000);
    else U.toast('Closed captions on.  This channel doesn\'t send any; channels that do will show them.', 7000);
  }
  function qualityLabel() { if (Player.qualityAuto()) return T('Auto'); var q = Player.qualities().filter(function (x) { return x.on; })[0]; return q ? q.label.split(' ')[0] : T('Auto'); }
  function qualityMenu() {
    var q = Player.qualities();
    UI.menu('Video quality', [{ label: 'Automatic', sub: Player.qualityAuto() ? 'on' : 'adapts to your connection', action: function () { Player.setQuality(-1); } }]
      .concat(q.map(function (x) { return { label: RAW(x.label), sub: x.on ? 'on' : '', action: function () { Player.setQuality(x.id); } }; })));
  }
  /* Aspect for this channel or video only, or for everything (TiviMate's "Apply to all channels").
     The shapes past Zoom scale the picture with CSS; the TV player draws some streams on its own
     video plane, and some TVs then keep the picture as it was, which the menu says. */
  var ASPECT_SUB = { contain: 'the picture\'s own shape', fill: 'stretched to the screen', cover: 'fills the screen, edges cropped', '4:3': 'shown 4:3, bars at the sides',
    '14:9': 'a little wider than 4:3, thin bars at the sides', '16:9': 'a squashed 16:9 picture sent as 4:3', '21:9': 'a 2.35:1 film fills the screen, sides cropped', stretch43: 'a 4:3 picture stretched wide' };
  /* The picture menu (aspect ratio): each shape, how it looks on this picture, and whether it's this channel's own or
     the default. */
  function pictureMenu() {
    var c = aspectTarget(), own = c && Store.edits.display && Store.edits.display[c.k], what = mode === 'vod' ? 'video' : 'channel';
    var tv = Player.engine === 'TV player', on = Player.displayFor(c), looks = {};
    var items = Player.ASPECTS.map(function (a) {
      var k = a[0], shaped = k !== 'contain' && k !== 'fill' && k !== 'cover', look = Player.aspectLooks(k);
      // On this picture some shapes come out the same (a 4:3 picture: Fill, 16:9 and 4:3 to 16:9, issue #69).
      var same = look && looks[look]; if (look && !same) looks[look] = a[1];
      return { label: a[1], sub: k === on ? 'on' + (same ? ', looks the same as ' + same + ' on this picture' : '') : same ? 'looks the same as ' + same + ' on this picture' : tv && shaped ? 'may not change with the TV player' : ASPECT_SUB[k], action: function () {
        Player.setAspect(k, c);
        if (tv && shaped) U.toast(I18n.t('Aspect {x}.  This {y} plays with the TV player, which some TVs keep at its own shape.', { x: T(a[1]), y: T(what) }), 6000);
      } };
    });
    // A film shape of your own: IMAX 1.90, 2.39 scope and so on, cropped to fill the screen (discussion #31).
    var film = Player.filmShape(on);
    items.push({ label: 'Film shape…', sub: film ? 'on: ' + Player.aspectName(on) : 'a wide film inside the picture fills the screen: 1.90 IMAX, 2.39 and others', action: function () { filmMenu(c, tv, what); } });
    // Wider by a factor, the height kept: for a picture squeezed sideways (issue #69).
    var wide = Player.wideBy(on);
    items.push({ label: 'Stretch wider…', sub: wide ? 'on: ' + Player.aspectName(on) : 'each pixel drawn wider, the height kept, for a squeezed picture', action: function () { wideMenu(c, tv, what); } });
    items.push({ label: 'Use this aspect for everything', sub: T('currently {x}', { x: Player.aspectName(Player.displayFor(null)) }), action: function () {
      Store.settings.display = Player.displayFor(c); Store.saveSettings(); Store.edits.display = {}; Store.saveEdits(); Player.setAspect(Store.settings.display, null); U.toast('Aspect set for every channel and video');
    } });
    if (own) items.push({ label: 'Forget this ' + what + '\'s aspect', action: function () { delete Store.edits.display[c.k]; Store.saveEdits(); Player.setAspect(Player.displayFor(null), null); } });
    UI.menu('Aspect' + (c ? ':  ' + (mode === 'vod' ? c.n : L.name(c)) : ''), items);
  }
  function filmMenu(c, tv, what) {
    var on = Player.filmShape(Player.displayFor(c));
    function use(r) {
      Player.setAspect('film:' + r, c);
      if (tv) U.toast('Film ' + r.toFixed(2) + ':1.  This ' + what + ' plays with the TV player, which some TVs keep at its own shape.', 6000);
    }
    UI.menu('Film shape', [[1.85, 'Widescreen films'], [1.9, 'IMAX digital'], [2, 'Many series (2:1)'], [2.2, '70 mm'], [2.39, 'Scope (most wide films)'], [2.76, 'Ultra Panavision']].map(function (x) {
      return { label: x[0].toFixed(2) + ':1', sub: Math.abs(on - x[0]) < 0.001 ? 'on' : x[1], action: function () { use(x[0]); } };
    }).concat([{ label: 'Type a shape…', sub: 'From 1.50 to 3.00, or like 64:27', action: function () {
      UI.prompt('Film shape', on ? on.toFixed(2) : '', function (v) {
        var m = /^\s*(\d+(?:[.,]\d+)?)\s*(?:[:x\/]\s*(\d+(?:[.,]\d+)?))?\s*(?::1)?\s*$/.exec(v), r = m ? parseFloat(m[1].replace(',', '.')) / (m[2] ? parseFloat(m[2].replace(',', '.')) : 1) : 0;
        r = Math.round(r * 100) / 100;
        if (!(r >= 1.5 && r <= 3)) { U.toast('A shape from 1.50 to 3.00, like 2.39 or 64:27', 5000); return; }
        use(r);
      }, 'Width over height: 2.39, 1.90, or 64:27.', false, 'OK');
    } }]));
  }
  function wideMenu(c, tv, what) {
    var on = Player.wideBy(Player.displayFor(c));
    function use(r) {
      Player.setAspect('wide:' + r, c);
      if (tv) U.toast(I18n.t('Wider ×{x}.  This {y} plays with the TV player, which some TVs keep at its own shape.', { x: r.toFixed(2), y: T(what) }), 6000);
    }
    UI.menu('Stretch wider', [[1.1, 'a little'], [1.2, ''], [1.25, ''], [1.33, '4:3 to 16:9'], [1.5, 'a lot: 4:3 becomes 2:1, sides cropped'], [1.78, '']].map(function (x) {
      return { label: '×' + x[0].toFixed(2), sub: Math.abs(on - x[0]) < 0.001 ? 'on' : x[1], action: function () { use(x[0]); } };
    }).concat([{ label: 'Type a factor…', sub: 'From 1.05 to 2.00', action: function () {
      UI.prompt('Stretch wider', on ? on.toFixed(2) : '', function (v) {
        var r = Math.round(parseFloat(String(v).replace(',', '.').replace(/^\s*[x×]/i, '')) * 100) / 100;
        if (!(r >= 1.05 && r <= 2)) { U.toast('A factor from 1.05 to 2.00, like 1.5', 5000); return; }
        use(r);
      }, 'How much wider to draw each pixel: 1.5 makes it half again as wide.', false, 'OK');
    } }]));
  }
  function speedMenu() {
    UI.menu('Playback speed', [0.5, 0.75, 1, 1.25, 1.5, 2].map(function (r) { return { label: r === 1 ? 'Normal' : r + '×', sub: Math.abs(Player.rate - r) < 0.01 ? 'on' : '', action: function () { Player.setRate(r); } }; }));
  }
  function qpRecents() {
    return L.channels(L.RECENT).filter(function (x) { return Parental.blockedOk(x); }).slice(0, 7).map(function (x) {
      return { ch: x, run: function () { closePanel(); if (!playing || playing.k !== x.k) startChannel(x, false, function () { osd(true); }); } };
    });
  }
  function openPanel() {
    if (mode !== 'live' || !playing) { Player.togglePause(); osd(true); return; }
    $('osd').classList.add('hidden');
    qp = { row: 0, col: 0, rows: [qpActions(), qpRecents()], at: Date.now() };
    renderPanel();
    $('qpanel').classList.remove('hidden');
    UI.setHandler(panelKeys);
    armPanel();
  }
  function armPanel() { if (!qp) return; clearTimeout(qp.timer); qp.timer = setTimeout(closePanel, 12000); }

  /* ---------- the recent strip (Hold Yellow while watching, or "Recent channels" on any button) ----------
     Along the bottom: the pinned channels, then the last ones watched (not the one playing), six at most, each with
     what's on, its progress and when it was watched; the one highlighted says what's next.  The first one that isn't
     pinned is the last channel.  ◀ ▶ move, OK watches, Hold OK pins, unpins or removes, Back closes; the tile at the
     end opens all of them in a grid (openGrid).  It closes by itself after 12 seconds untouched. */
  var rs = null;                  // { items: [channels], col, timer, at }
  var STRIP_MAX = 6;
  function stripItems() {
    var pins = L.recentPins(), seen = {}, out = [];
    pins.concat(Store.edits.recent || []).forEach(function (k) {
      if (seen[k] || (playing && playing.k === k) || out.length >= STRIP_MAX) return;
      seen[k] = 1;
      var c = L.find(k); if (c && Parental.blockedOk(c)) out.push(c);
    });
    return out;
  }
  function openStrip() {
    if (!full || mode !== 'live' || !playing) return;
    closePanel(); $('osd').classList.add('hidden');
    rs = { items: stripItems(), col: 0, at: Date.now() };
    renderStrip();
    $('rstrip').classList.remove('hidden');
    UI.setHandler(stripKeys);
    armStrip();
  }
  function armStrip() { if (!rs) return; clearTimeout(rs.timer); rs.timer = setTimeout(closeStrip, 12000); }
  function closeStrip() {
    if (!rs) return;
    clearTimeout(rs.timer); rs = null;
    $('rstrip').classList.add('hidden');
    if (full) UI.setHandler(fullKeys);
  }
  // One card: logo, number and badge, name, what's on with its progress, and when it was watched (what's next when highlighted).
  function stripCard(c, i, firstFree) {
    var pinned = L.recentInfo(c.k).pinned, nn = Epg.nowNext(c), b = U.el('div', 'rs-card');
    var top = U.el('div', 'rs-top'), lg = logoOf(c);
    if (lg) { var im = U.el('img', 'rs-logo'); im.alt = ''; im._c = c; im.onerror = function () { logoFailed(this, this._c); }; im.src = logoSrc(lg); top.appendChild(im); }
    else top.appendChild(U.el('span', 'rs-logo rs-init', initials(L.name(c))));
    if (Store.settings.showNumbers) top.appendChild(U.el('span', 'rs-num', c.num));
    var badge = pinned ? T('Pinned') : i === firstFree ? T('Last') : '';
    if (badge) top.appendChild(U.el('span', 'rs-badge', badge));
    b.appendChild(top);
    b.appendChild(U.el('span', 'rs-name', L.name(c)));
    var on = nn && nn.now && !nn.now.up && !nn.now.ended ? nn.now : null;
    b.appendChild(U.el('span', 'rs-prog', on ? on.t : nn && nn.now ? nn.now.t : L.groupName(c.g)));
    var bar = U.el('div', 'rs-bar'), fill = U.el('i'); fill.style.width = on ? Math.round(100 * (Date.now() - on.s) / (on.e - on.s)) + '%' : '0'; bar.appendChild(fill); b.appendChild(bar);
    var meta = U.el('span', 'rs-meta'); b._meta = meta; b._c = c; b._on = on; b._nn = nn; b.appendChild(meta);
    b.addEventListener('mousemove', function () { if (UI.pointer && rs && rs.col !== i) { rs.col = i; focusStrip(); armStrip(); } });
    b.addEventListener('click', function () { if (!rs) return; rs.col = i; stripKeys('ok'); });
    return b;
  }
  // The meta line under each card: what's next on the highlighted one, else when it was watched (or minutes left).
  function stripMeta(b, focused) {
    if (!b._c) return;
    var ri = L.recentInfo(b._c.k), nx = b._nn && b._nn.next;
    var t = focused && nx ? T('Next') + '  ' + U.hhmm(nx.s) + '  ' + nx.t
      : ri.at ? agoText(ri.at) : b._on ? T('{n} min left', { n: Math.max(1, Math.round((b._on.e - Date.now()) / 60000)) }) : '';
    if (b._meta.textContent !== t) b._meta.textContent = t;
  }
  // Draws the strip: its heading, a card for each channel, the All recent tile and the button hints.
  function renderStrip() {
    if (!rs) return;
    var el = $('rstrip'); el.innerHTML = '';
    var head = U.el('div', 'rs-head');
    head.appendChild(U.el('span', 'rs-title', T('Recent channels')));
    head.appendChild(U.el('span', 'rs-hint', L.recentPins().length ? T('Pinned first, then the last ones you watched') : T('The last ones you watched')));
    el.appendChild(head);
    var row = U.el('div', 'rs-row'), pins = L.recentPins(), firstFree = -1;
    rs.items.forEach(function (c, i) { if (firstFree < 0 && pins.indexOf(c.k) < 0) firstFree = i; });
    rs.items.forEach(function (c, i) { row.appendChild(stripCard(c, i, firstFree)); });
    if (!rs.items.length) row.appendChild(U.el('div', 'rs-empty', T('No recent channels yet')));
    var all = U.el('div', 'rs-card rs-all');
    all.innerHTML = '<svg viewBox="0 0 24 24" class="qico"><path d="M4 6h16M4 12h16M4 18h10"/></svg>';
    all.appendChild(U.el('span', '', T('All recent')));
    var ai = rs.items.length;
    all.addEventListener('mousemove', function () { if (UI.pointer && rs && rs.col !== ai) { rs.col = ai; focusStrip(); armStrip(); } });
    all.addEventListener('click', function () { if (!rs) return; rs.col = ai; stripKeys('ok'); });
    row.appendChild(all);
    el.appendChild(row);
    el.appendChild(U.el('div', 'qp-row-title rs-keys', T('◀ ▶  move      OK  watch      Hold OK  pin or remove      Back  close')));
    rs.col = Math.min(rs.col, rs.items.length);
    focusStrip();
  }
  function focusStrip() {
    if (!rs) return;
    var cards = $('rstrip').querySelectorAll('.rs-card');
    for (var i = 0; i < cards.length; i++) { cards[i].classList.toggle('focus', i === rs.col); stripMeta(cards[i], i === rs.col); }
  }
  /* The strip's buttons: ◀ ▶ move, OK watches (or opens Recent from the last tile), Hold OK or Red the channel's
     pin and remove menu, Back closes, and channel and arrow buttons close it and do what they do in fullscreen. */
  function stripKeys(a) {
    if (!rs) return true;
    if ((a === 'ok' || a === 'hold') && Date.now() - rs.at < 400) return true;
    armStrip();
    var n = rs.items.length, c = rs.items[rs.col];
    if (a === 'left') rs.col = Math.max(0, rs.col - 1);
    else if (a === 'right') rs.col = Math.min(n, rs.col + 1);
    else if (a === 'ok') {
      if (rs.col >= n) { closeStrip(); openGrid(); return true; }
      closeStrip(); if (c && (!playing || playing.k !== c.k)) startChannel(c, false, function () { osd(true); });
      return true;
    }
    else if (a === 'hold' || a === 'red') {
      if (!c) return true;
      clearTimeout(rs.timer);
      UI.menu(RAW(L.name(c)), [{ label: 'Watch', action: function () { closeStrip(); startChannel(c, false, function () { osd(true); }); } }]
        .concat(recentItems(c, L.RECENT, function () { if (!rs) return; rs.items = stripItems(); renderStrip(); armStrip(); }).slice(0, 2)), function () { if (rs) { UI.setHandler(stripKeys); armStrip(); } });
      return true;
    }
    else if (a === 'back' || a === 'info' || a === 'yellow') { closeStrip(); return true; }
    else if (a === 'chup' || a === 'chdown' || a === 'up' || a === 'down') { closeStrip(); fullKeys(a); return true; }
    focusStrip();
    return true;
  }
  /* ---------- all recent channels (the strip's All recent tile) ----------
     The highlighted channel's programme in full at the top, then a grid of cards, four across: the Recent group (the pinned channels, then the ones watched lately),
     the one playing marked.  Each card: logo, name, pinned or when it was watched, what's on, its progress and its end.  The arrows
     move, OK watches, Hold OK (or Red) pins, unpins or removes, Back closes.  It closes by itself after 30 seconds
     untouched. */
  var rg = null;                  // { items: [channels], col, top, timer, at }
  var GRID_COLS = 4, GRID_ROWS = 3;
  // The Recent group as it stands (pins first, in the Recent mode chosen), less channels a PIN keeps out.
  function gridItems() { return L.channels(L.RECENT).filter(function (c) { return Parental.blockedOk(c); }); }
  function openGrid() {
    if (!full || mode !== 'live') return;
    closePanel(); closeStrip(); $('osd').classList.add('hidden');
    rg = { items: gridItems(), col: 0, top: 0, at: Date.now() };
    renderGrid();
    $('rgrid').classList.remove('hidden');
    UI.setHandler(gridKeys);
    armGrid();
  }
  function armGrid() { if (!rg) return; clearTimeout(rg.timer); rg.timer = setTimeout(closeGrid, 30000); }
  function closeGrid() {
    if (!rg) return;
    clearTimeout(rg.timer); rg = null;
    $('rgrid').classList.add('hidden'); $('rgrid').innerHTML = '';
    if (full) UI.setHandler(fullKeys);
  }
  // One card: logo (or initials), name, Playing / Pinned / when watched, the programme's kind, what's on with its bar
  // and minutes left, and what's next.
  function gridCard(c, i) {
    var b = U.el('div', 'rg-card' + (playing && playing.k === c.k ? ' on' : '')), nn = Epg.nowNext(c), ri = L.recentInfo(c.k);
    var on = nn && nn.now && !nn.now.up && !nn.now.ended ? nn.now : null;
    var top = U.el('div', 'rg-top'), tile = U.el('div', 'rg-logo');
    gridLogo(tile, c);
    top.appendChild(tile);
    var nm = U.el('div', 'rg-nm');
    nm.appendChild(U.el('div', 'rg-name', (Store.settings.showNumbers ? c.num + '  ' : '') + L.name(c)));
    nm.appendChild(U.el('div', 'rg-when', gridWhen(c, ri)));
    top.appendChild(nm);
    var d = on ? progDetails(c, on) : null;
    if (d && d.kind) top.appendChild(U.el('span', 'rg-kind' + (d.key ? ' k-' + d.key : ''), d.kind));
    b.appendChild(top);
    b.appendChild(U.el('div', 'rg-prog', on ? on.t : nn && nn.now ? nn.now.t : L.groupName(c.g)));
    var row = U.el('div', 'rg-barrow'), bar = U.el('div', 'rg-bar'), fill = U.el('i');
    fill.style.width = on ? Math.round(100 * (Date.now() - on.s) / (on.e - on.s)) + '%' : '0';
    bar.appendChild(fill); row.appendChild(bar);
    if (on) row.appendChild(U.el('span', 'rg-until', minsLeft(on.e)));
    b.appendChild(row);
    var nx = nn && nn.next;
    b.appendChild(U.el('div', 'rg-next', nx ? T('Next') + '  ' + U.hhmm(nx.s) + '  ' + nx.t : ''));
    b.addEventListener('mousemove', function () { if (UI.pointer && rg && rg.col !== i) { rg.col = i; focusGrid(); armGrid(); } });
    b.addEventListener('click', function () { if (!rg) return; rg.col = i; rg.at = 0; gridKeys('ok'); });
    return b;
  }
  function gridLogo(tile, c) {
    var lg = logoOf(c);
    if (lg) { var im = U.el('img'); im.alt = ''; im._c = c; im.onerror = function () { logoFailed(this, this._c); }; im.src = logoSrc(lg); tile.appendChild(im); }
    else tile.appendChild(U.el('span', 'rg-init', initials(L.name(c))));
  }
  // Playing now, Pinned, or when it was last watched ("27 min ago"), joined.
  function gridWhen(c, ri) {
    var when = playing && playing.k === c.k ? T('Playing now') : ri.at ? agoText(ri.at) : '';
    return ri.pinned ? T('Pinned') + (when ? '  ·  ' + when : '') : when;
  }
  function minsLeft(e) {
    var m = Math.max(1, Math.round((e - Date.now()) / 60000));
    return m >= 60 ? I18n.t('{h} hr {m} min left', { h: Math.floor(m / 60), m: m % 60 }) : T('{n} min left', { n: m });
  }
  /* The highlighted channel's programme over the grid: logo, name and when watched, the title large, its kind,
     details and summary, the bar with its times and minutes left, what's next, and its poster on the right.  A
     programme TMDB hasn't looked up yet is asked for, and the top drawn again when it comes. */
  function drawHero() {
    var el = $('rgrid').querySelector('.rg-hero'), c = rg && rg.items[rg.col]; if (!el) return;
    el.innerHTML = '';
    var main = U.el('div', 'rg-main'), head = U.el('div', 'rg-head');
    head.appendChild(U.el('span', 'rg-title', T('Recent channels')));
    head.appendChild(U.el('span', 'rg-hint', I18n.t('{n} channels', { n: rg.items.length }) + (L.recentPins().length ? '   ·   ' + T('pinned first') : '')));
    main.appendChild(head);
    if (!c) { main.appendChild(U.el('div', 'rg-htitle', T('No recent channels yet'))); el.appendChild(main); return; }
    var nn = Epg.nowNext(c), p = nn && nn.now, on = p && !p.up && !p.ended ? p : null;
    var who = U.el('div', 'rg-who'), tile = U.el('div', 'rg-logo big'); gridLogo(tile, c); who.appendChild(tile);
    var wt = U.el('div', 'rg-wt');
    wt.appendChild(U.el('div', 'rg-hch', [L.name(c), gridWhen(c, L.recentInfo(c.k))].filter(Boolean).join('   ·   ')));
    wt.appendChild(U.el('div', 'rg-htitle', p ? p.t : L.groupName(c.g)));
    who.appendChild(wt); main.appendChild(who);
    var d = p ? progDetails(c, p) : null;
    if (d) {
      var meta = U.el('div', 'rg-meta');
      if (d.kind) meta.appendChild(U.el('span', 'rg-kind' + (d.key ? ' k-' + d.key : ''), d.kind));
      if (d.meta.length) meta.appendChild(U.el('span', '', d.meta.join('   ·   ')));
      main.appendChild(meta);
      if (d.desc) main.appendChild(U.el('div', 'rg-desc', d.desc));
      if (!d.poster && typeof Movies !== 'undefined' && Movies.ask) Movies.ask(c, p, function () { if (rg && rg.items[rg.col] === c) drawHero(); });
    }
    if (on) {
      var row = U.el('div', 'rg-hbar');
      row.appendChild(U.el('span', 'rg-t', U.hhmm(on.s)));
      var bar = U.el('div', 'rg-bar'), fill = U.el('i'); fill.style.width = Math.round(100 * (Date.now() - on.s) / (on.e - on.s)) + '%'; bar.appendChild(fill); row.appendChild(bar);
      row.appendChild(U.el('span', 'rg-t', U.hhmm(on.e) + '   ·   ' + minsLeft(on.e)));
      if (nn.next) { var nx = U.el('span', 'rg-hnext', T('Next') + '  '); nx.appendChild(U.el('b', '', U.hhmm(nn.next.s) + '  ' + nn.next.t)); row.appendChild(nx); }
      main.appendChild(row);
    }
    el.appendChild(main);
    if (d && d.poster) { var im = U.el('img', 'rg-poster'); im.alt = ''; im.onerror = function () { this.remove(); }; im.src = d.poster; el.appendChild(im); }
  }
  // Draws the top (drawHero), the cards (GRID_ROWS rows from rg.top), the button hints and how many more are below.
  function renderGrid() {
    if (!rg) return;
    var el = $('rgrid'); el.innerHTML = '';
    el.appendChild(U.el('div', 'rg-hero'));
    el.appendChild(U.el('div', 'rg-rule'));
    var grid = U.el('div', 'rg-grid');
    rg.items.slice(rg.top * GRID_COLS, (rg.top + GRID_ROWS) * GRID_COLS).forEach(function (c, j) { grid.appendChild(gridCard(c, rg.top * GRID_COLS + j)); });
    el.appendChild(grid);
    var keys = U.el('div', 'rg-keys');
    [['OK', 'Watch'], ['Hold OK', 'Pin or remove'], ['Back', 'Close']].map(function (h) { return T(h[0]) + '  ' + T(h[1]); }).forEach(function (h) { var s = U.el('span'); UI.hintBody(s, '', h); keys.appendChild(s); });
    var below = rg.items.length - (rg.top + GRID_ROWS) * GRID_COLS;
    if (below > 0) keys.appendChild(U.el('span', 'rg-more', '▼  ' + I18n.t('{n} more', { n: below })));
    el.appendChild(keys);
    focusGrid();
  }
  function focusGrid() {
    if (!rg) return;
    var cards = $('rgrid').querySelectorAll('.rg-card');
    for (var i = 0; i < cards.length; i++) cards[i].classList.toggle('focus', rg.top * GRID_COLS + i === rg.col);
    drawHero();
  }
  /* The grid's buttons.  ◀ ▶ ▲ ▼ move (past the last row the rows slide up), OK watches the channel (or closes on
     the one playing), Hold OK or Red its pin and remove menu, Back or Yellow closes. */
  function gridKeys(a) {
    if (!rg) return true;
    if ((a === 'ok' || a === 'hold') && Date.now() - rg.at < 400) return true;
    armGrid();
    var n = rg.items.length, c = rg.items[rg.col], was = rg.top;
    if (a === 'left') rg.col = Math.max(0, rg.col - 1);
    else if (a === 'right') rg.col = Math.min(n - 1, rg.col + 1);
    else if (a === 'up') rg.col = rg.col >= GRID_COLS ? rg.col - GRID_COLS : rg.col;
    else if (a === 'down') rg.col = Math.min(n - 1, rg.col + GRID_COLS);
    else if (a === 'ok') {
      closeGrid(); if (c && (!playing || playing.k !== c.k)) startChannel(c, false, function () { osd(true); });
      return true;
    }
    else if (a === 'hold' || a === 'red') {
      if (!c) return true;
      clearTimeout(rg.timer);
      UI.menu(RAW(L.name(c)), [{ label: 'Watch', action: function () { closeGrid(); startChannel(c, false, function () { osd(true); }); } }]
        .concat(recentItems(c, L.RECENT, function () { if (!rg) return; rg.items = gridItems(); rg.col = Math.min(rg.col, Math.max(0, rg.items.length - 1)); renderGrid(); armGrid(); }).slice(0, 2)), function () { if (rg) { UI.setHandler(gridKeys); armGrid(); } });
      return true;
    }
    else if (a === 'back' || a === 'yellow' || a === 'info') { closeGrid(); return true; }
    var row = Math.floor(Math.max(0, rg.col) / GRID_COLS);
    if (row < rg.top) rg.top = row; else if (row >= rg.top + GRID_ROWS) rg.top = row - GRID_ROWS + 1;
    if (rg.top !== was) renderGrid(); else focusGrid();
    return true;
  }
  function closePanel() {
    if (!qp) return;
    clearTimeout(qp.timer); qp = null;
    $('qpanel').classList.add('hidden');
    if (full) UI.setHandler(fullKeys);
  }
  /* Draws the quick menu (OK while watching): the channel and programme with its progress, the row of quick actions,
     the recent channels and the button hints. */
  function renderPanel() {
    if (!qp) return;
    var el = $('qpanel'), c = playing, nn = c && Epg.nowNext(c), now = Date.now();
    qp.rows[0] = qpActions();
    el.innerHTML = '';
    var head = U.el('div', 'qp-head');
    head.appendChild(U.el('span', 'n', (Store.settings.showNumbers ? c.num + '  ' : '') + L.name(c)));
    head.appendChild(U.el('span', 't', nn && nn.now ? (nn.now.up || nn.now.ended ? '' : U.hhmm(nn.now.s) + ' – ' + U.hhmm(nn.now.e) + '   ') + nn.now.t : L.groupName(c.g)));
    el.appendChild(head);
    var bar = U.el('div', 'qp-bar'), fill = U.el('i'), tl = timeline();
    if (tl) {
      // Live pause, the rewind buffer or a recording: the same timeline as the info bar (what's kept, what's
      // recorded, where you are), and ▲ moves the dot (OK's panel used to have no timeline while ▶'s info bar did).
      var span = Math.max(1, tl.to - tl.from), pc = function (t) { return U.clamp((t - tl.from) / span, 0, 1) * 100; };
      bar.classList.add('tl');
      fill.style.width = pc(tl.now) + '%';
      if (tl.w) { var kp = U.el('i', 'k'); kp.style.left = pc(tl.keptFrom) + '%'; kp.style.width = (pc(tl.now) - pc(tl.keptFrom)) + '%'; bar.appendChild(fill); bar.appendChild(kp); }
      else bar.appendChild(fill);
      if (tl.rec) { var rc = U.el('i', 'r'), r0s = Math.max(tl.from, tl.rec.startedAt); rc.style.left = pc(r0s) + '%'; rc.style.width = (pc(tl.now) - pc(r0s)) + '%'; bar.appendChild(rc); }
      var dot = U.el('b', 'd'); dot.style.left = pc(tl.at) + '%'; bar.appendChild(dot);
    } else {
      fill.style.width = nn && nn.now ? Math.round(100 * (now - nn.now.s) / (nn.now.e - nn.now.s)) + '%' : '0';
      bar.appendChild(fill);
    }
    el.appendChild(bar);
    el.appendChild(U.el('div', 'qp-row-title', T('Quick actions')));
    var r0 = U.el('div', 'qp-actions');
    qp.rows[0].forEach(function (it, i) {
      var b = U.el('div', 'qp-act' + (qp.row === 0 && qp.col === i ? ' focus' : ''));
      var ic = U.el('span', 'i'); ic.innerHTML = '<svg viewBox="0 0 24 24" class="qico">' + (QP_ICONS[it.icon] || '') + '</svg>'; b.appendChild(ic);
      b.appendChild(U.el('span', '', T(it.label)));
      if (it.v) b.appendChild(U.el('span', 'v', T(it.v)));
      hook(b, 0, i);
      r0.appendChild(b);
    });
    el.appendChild(r0);
    if (qp.rows[1].length) {
      el.appendChild(U.el('div', 'qp-row-title', T('Recent channels')));
      var r1 = U.el('div', 'qp-recent');
      qp.rows[1].forEach(function (it, i) {
        var x = it.ch, b = U.el('div', 'qp-ch' + (qp.row === 1 && qp.col === i ? ' focus' : '') + (x.k === c.k ? ' on' : ''));
        var lg = logoOf(x); if (lg) { var im = U.el('img'); im.src = lg; im._c = x; im.onerror = function () { logoFailed(this, this._c); }; b.appendChild(im); }
        b.appendChild(U.el('span', 'nm', L.name(x)));
        var n2 = Epg.nowNext(x); b.appendChild(U.el('span', 'pg', n2 && n2.now ? n2.now.t : L.groupName(x.g)));
        hook(b, 1, i);
        r1.appendChild(b);
      });
      el.appendChild(r1);
    }
    el.appendChild(U.el('div', 'qp-row-title', T(tl ? '◀ ▶  move      ▲ ▼  switch row, ▲ at the top: timeline      OK  choose      Back  close' : '◀ ▶  move      ▲ ▼  switch row      OK  choose      Back  close')));
    focusPanel();
  }
  function hook(b, row, col) {
    b.addEventListener('mousemove', function () { if (UI.pointer && qp && (qp.row !== row || qp.col !== col)) { qp.row = row; qp.col = col; focusPanel(); armPanel(); } });
    b.addEventListener('click', function () { if (!qp) return; qp.row = row; qp.col = col; panelKeys('ok'); });
  }
  /* The quick panel's keys.  An OK within 400 ms of the panel opening is the same press bouncing, or a second press
     before the panel was seen: it doesn't press Pause (the first button) behind the viewer's back. */
  function panelKeys(a) {
    if (!qp) return true;
    if (a === 'ok' && Date.now() - qp.at < 400) return true;
    armPanel();
    var rowItems = qp.rows[qp.row];
    if (a === 'left') qp.col = Math.max(0, qp.col - 1);
    else if (a === 'right') qp.col = Math.min(rowItems.length - 1, qp.col + 1);
    else if (a === 'down' && qp.rows[1].length && qp.row === 0) { qp.row = 1; qp.col = Math.min(qp.col, qp.rows[1].length - 1); }
    else if (a === 'up' && qp.row === 1) { qp.row = 0; qp.col = Math.min(qp.col, qp.rows[0].length - 1); }
    // ▲ on the top row: the timeline (live pause, the rewind buffer or a recording), as ▲ does on the info bar.
    else if (a === 'up' && qp.row === 0 && canScrub()) { closePanel(); scrubStart(); return true; }
    else if (a === 'ok') { var it = rowItems[qp.col]; if (it) it.run(); return true; }
    // Hold OK on a recent channel: pin it, unpin it or take it out of Recent, as in the strip.
    else if (a === 'hold' && qp.row === 1 && rowItems[qp.col]) {
      var rc = rowItems[qp.col].ch; clearTimeout(qp.timer);
      UI.menu(RAW(L.name(rc)), recentItems(rc, L.RECENT, function () { if (!qp) return; qp.rows[1] = qpRecents(); if (!qp.rows[1].length) { qp.row = 0; qp.col = 0; } renderPanel(); armPanel(); }).slice(0, 2), function () { armPanel(); });
      return true;
    }
    else if (a === 'back' || a === 'info') { closePanel(); return true; }
    else if (a === 'chup' || a === 'chdown') { closePanel(); fullKeys(a); return true; }
    focusPanel();
    return true;
  }
  // Moving along the panel only moves the highlight; the panel is built once per opening.
  function focusPanel() {
    var el = $('qpanel'), rs = [el.querySelectorAll('.qp-act'), el.querySelectorAll('.qp-ch')];
    for (var r = 0; r < 2; r++) for (var i = 0; i < rs[r].length; i++) rs[r][i].classList.toggle('focus', qp.row === r && qp.col === i);
    // More buttons than fit across: the row slides to keep the highlighted one in view.
    var f = rs[qp.row][qp.col], box = f && f.parentNode;
    if (box && box.scrollWidth > box.clientWidth) {
      var l = f.offsetLeft - box.offsetLeft, w = f.offsetWidth;
      if (l - box.scrollLeft < 0) box.scrollLeft = Math.max(0, l - 40);
      else if (l + w - box.scrollLeft > box.clientWidth) box.scrollLeft = l + w - box.clientWidth + 40;
    }
  }
  /* The subtitles this video can show.  A captions track only once it has lines: the TV's own player lists the
     closed captions inside a file's video (two "English" ones on a WEB-DL episode) but never hands an app their
     text, so they could be picked and nothing ever showed.  hls.js fills its captions track as they come. */
  /* Once a playback plays: subtitles on by themselves as for a track that just appeared (the addtrack handler).  hls.js
     keeps a channel's text tracks on the video and reuses them for the next channel with the same tracks, so no track
     "appears" and they stayed off from the second channel on (issue #423). */
  function autoSubs() {
    if (video._subsChoice) return;
    var tr = subtitleTracks().filter(function (t) { return !t._embedded && (t.kind === 'subtitles' || t.kind === 'captions'); });
    if (tr.some(function (t) { return t.kind === 'subtitles' && t.mode === 'showing'; })) return;
    var on = tr.filter(function (t) { return Subs.autoOn(t, video); })[0];
    tr.forEach(function (t) { trackSeen(t, t === on); });
    if (on) on.mode = 'showing';
  }
  // A live channel's subtitles as last chosen in its Subtitles menu, kept like a movie's (subs.js memo): on, in that language, or off.
  function chanMemo(c) { return { id: 'ch:' + c.k }; }
  /* A subtitle or captions track a stream brought, in the log with whether it was turned on by itself and why not
     (issue #423: "English only" left a channel's Spanish subtitles off, and the log never said there were any). */
  function trackSeen(t, on) {
    if (t.kind !== 'subtitles' && t.kind !== 'captions') return;
    var lk = subKey(t) + '|' + t.kind, seen = video._subsLogged || (video._subsLogged = {});
    if (seen[lk]) return;
    seen[lk] = 1;
    var st = Store.settings, name = (t.label || t.language || t.kind) + (t.language && t.label ? ' (' + t.language + ')' : '');
    var memo = video._subsMemo && t.kind === 'subtitles';
    var why = on ? (memo ? 'turned on, as last chosen here' : 'turned on') : memo ? 'left off, as last chosen here' : t.kind === 'captions' ? 'closed captions: Settings > Audio and subtitles > Closed captions' + (st.cc ? ' (on)' : ' (off)')
      : !st.autoSubs ? 'Subtitles automatically is off' : video._subsChoice ? 'you chose in the Subtitles menu' : st.subsLang ? 'not ' + st.subsLang + ' (Subtitles automatically: one language only)' : 'left off';
    Log.info('player', 'Subtitles in this stream: ' + name + ', ' + why);
  }
  function subtitleTracks() {
    var t = video && video.textTracks, out = [];
    for (var i = 0; t && i < t.length; i++) {
      var x = t[i];
      if (x.kind === 'captions' && !(x.cues && x.cues.length)) continue;
      if ((x.kind === 'subtitles' || x.kind === 'captions') && !(window.Subs && Subs.gone(x))) out.push(x);
    }
    return out;
  }
  function subtitleStatus() {
    var state = video && video._mkvSubsState;
    return state === 'discovering' ? T('Finding subtitles…') : state === 'error' ? T('Subtitles unavailable') : state === 'unavailable' ? T('No supported subtitles') : T('Off');
  }
  /* Subtitles: the settings first (for movies and shows Find subtitles from OpenSubtitles, subs.js;
     Timing; Line up with another track), under a Settings heading, then what this video has under its
     own heading.  The settings stay at the top however many languages a file carries, and the menu
     opens on the subtitle that is on (or Off). */
  /* Subtitle size, colour and background from the player (as in Settings > Audio and subtitles), the
     change shown on the picture at once.  For every video, like the setting it is. */
  var SUB_SIZE = [['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['xl', 'Extra large']];
  var SUB_COLOR = [['white', 'White'], ['yellow', 'Yellow'], ['gold', 'Gold'], ['cyan', 'Light blue'], ['green', 'Light green']];
  var SUB_BACK = [['outline', 'Outline'], ['box', 'See-through box'], ['solid', 'Black box']];
  var SUB_POS = [['low', 'Lowest'], ['', 'Normal'], ['up1', 'A little higher'], ['up2', 'Higher'], ['up3', 'Highest']];
  var SUB_BRIGHT = [['', 'Full'], ['90', '90 %'], ['75', '75 %'], ['60', '60 %']];
  var SUB_WEIGHT = [['', 'Regular'], ['bold', 'Bold']];
  function nameIn(list, v, d) { var x = list.filter(function (p) { return p[0] === v; })[0]; return (x || list.filter(function (p) { return p[0] === d; })[0])[1]; }
  function subStyleLine() { var s = Store.settings; return [nameIn(SUB_SIZE, s.subSize, 'm'), nameIn(SUB_COLOR, s.subColor, 'white'), nameIn(SUB_BACK, s.subBack, 'outline')].concat(s.subPos ? [nameIn(SUB_POS, s.subPos, '').toLowerCase()] : [], s.subBright ? [s.subBright + ' %'] : [], s.subBold ? ['bold'] : []).join(', '); }
  function subStyleMenu() {
    var s = Store.settings;
    function pick(title, list, key, d) {
      UI.menu(title, list.map(function (p) { return { label: p[1], sub: (s[key] || d) === p[0] ? 'on' : '', current: (s[key] || d) === p[0], action: function () { s[key] = p[0]; applyLook(); Store.saveSettings(); Subs.refresh(); subStyleMenu(); } }; }), subStyleMenu);
    }
    UI.menu('Size and style', [
      { label: 'Size', sub: nameIn(SUB_SIZE, s.subSize, 'm'), action: function () { pick('Subtitle size', SUB_SIZE, 'subSize', 'm'); } },
      { label: 'Colour', sub: nameIn(SUB_COLOR, s.subColor, 'white'), action: function () { pick('Subtitle colour', SUB_COLOR, 'subColor', 'white'); } },
      { label: 'Background', sub: nameIn(SUB_BACK, s.subBack, 'outline'), action: function () { pick('Subtitle background', SUB_BACK, 'subBack', 'outline'); } },
      { label: 'Position', sub: nameIn(SUB_POS, s.subPos || '', ''), action: function () { pick('Subtitle position', SUB_POS, 'subPos', ''); } },
      { label: 'Brightness', sub: nameIn(SUB_BRIGHT, s.subBright || '', ''), action: function () { pick('Subtitle brightness', SUB_BRIGHT, 'subBright', ''); } },
      { label: 'Weight', sub: s.subBold ? 'Bold' : 'Regular', action: function () { UI.menu('Subtitle weight', SUB_WEIGHT.map(function (p) { var on = !!s.subBold === (p[0] === 'bold'); return { label: p[1], sub: on ? 'on' : '', current: on, action: function () { s.subBold = p[0] === 'bold'; applyLook(); Store.saveSettings(); Subs.refresh(); subStyleMenu(); } }; }), subStyleMenu); } }
    ], subtitleMenu);
  }
  /* A subtitle's name for finding it again on a reconnect or a new engine (embedsubs.js keyOf): its name, language
     and whether it's forced, since a film's forced English and full English can both be just "English". */
  function subKey(t) { return (t.label || '') + '|' + (t.language || '') + (t._forced ? '|forced' : ''); }
  /* One subtitle track on (t), or none (null), as the viewer's choice for this playback (Plex's Subtitles uses it
     too, for the tracks inside a file the TV plays as it is). */
  function showText(t) {
    var tr = subtitleTracks();
    video._subsChoice = true; video._subsRev = (video._subsRev || 0) + 1; video._subsWant = t || null; video._subsWantKey = t ? subKey(t) : '';
    tr.forEach(function (x) { x.mode = x === t ? 'showing' : 'disabled'; });
    if (t) Subs.refresh();
    if (mode === 'vod' && vod && Subs.remember) Subs.remember(vod.meta, t || null);
    else if (mode === 'live' && playing && Subs.remember) Subs.remember(chanMemo(playing), t || null);
  }
  /* A subtitle track picked, or none (t null): the viewer's choice for the rest of this playback (see the addtrack
     handler), remembered for the movie or episode.  From the menu here and from the phone app (subsPhone). */
  function pickSubtitle(t, tr) {
    video._subsChoice = true; video._subsRev = (video._subsRev || 0) + 1;
    video._subsWant = t; video._subsWantKey = t ? subKey(t) : '';
    tr.forEach(function (x) { x.mode = x === t ? 'showing' : 'disabled'; });
    if (t) Subs.refresh();
    if (mode === 'vod' && vod && Subs.remember) Subs.remember(vod.meta, t);
    else if (mode === 'live' && playing && Subs.remember) Subs.remember(chanMemo(playing), t);
  }
  /* The phone app's subtitle button (Dec 1: it only sent a file, when most people want the subtitles the video
     already has, or captions on live TV).  With no args: what plays now, its tracks (i, label, on), whether captions
     apply (live) and are on, and whether Find subtitles can be offered (a movie or episode).  With args: pick a track
     (i, or -1 for off), switch captions (cc true or false), or open Find subtitles on the TV (find). */
  function subsPhone(a) {
    a = a || {};
    if (!playing && !vod) return { none: true };
    var tr = subtitleTracks().filter(function (t) { return mode === 'vod' || t.kind === 'subtitles'; });
    if (a.i != null) {
      var i = +a.i;
      if (i >= 0 && !tr[i]) throw new Error('That subtitle isn\'t there any more.');
      pickSubtitle(i >= 0 ? tr[i] : null, tr);
    }
    if (a.cc != null && mode !== 'vod' && !!a.cc !== !!Store.settings.cc) ccToggle();
    if (a.find && mode === 'vod' && vod) Subs.find(vod.meta);
    var cc = Player.cc;
    return {
      live: mode !== 'vod',
      tracks: tr.map(function (t, k) { return { i: k, label: String(t.label || t.language || I18n.t('Track {x}', { x: k + 1 })), on: t.mode === 'showing' }; }),
      // Only a state worth saying (finding them, can't read them); plain Off the phone says in its own words.
      status: tr.length || !(video && video._mkvSubsState) ? '' : String(subtitleStatus()),
      cc: mode !== 'vod' ? { on: !!cc.on, label: String(ccLabel()) } : null,
      find: mode === 'vod' && !!vod
    };
  }
  /* ---------- the phone's quick buttons (phone.js ask "quick") ----------
     The phone's Remote shows the TV's quick actions as buttons, each with its value now (the dialogue boost level,
     the audio track, how far behind live, a recording, the sleep timer...), and opens a sheet of choices for the
     ones that have them.  quickPhone answers with every button that applies to what plays now, in the phone's
     language (phone.js runs it inside I18n.within), after making the change the phone asked for.  Changes go
     through the same functions as the TV's own menus, so the TV shows its usual toast. */
  var QUICK_IDS = ['dialog', 'audio', 'subs', 'sync', 'pause', 'rec', 'multi', 'sleep', 'cc', 'picture', 'quality', 'fav', 'start', 'versions', 'scores', 'info', 'reconnect'];
  // How far behind live the picture is ("−2:10"), or '' at live.
  function behindText() {
    var w = behindLive();
    if (!w) return '';
    var s = Math.round(w.behind), m = Math.floor(s / 60);
    return '−' + m + ':' + ('0' + s % 60).slice(-2);
  }
  // The programme on channel c right now, or null.
  function progNow(c) { var nn = c && Epg.nowNext(c), t = Date.now(); return nn && nn.now && nn.now.s <= t && nn.now.e > t ? nn.now : null; }
  // Whether one of the followed teams is playing now (the quick panel's Scores button).
  function teamPlaying() {
    return typeof Sports !== 'undefined' && typeof Teams !== 'undefined' && !!Teams.follows && Sports.all().some(function (g) { return g.state === 'in' && g.teams.some(function (t) { return t.id && Teams.follows(t.id); }); });
  }
  /* The sound buttons: dialogue boost, audio track, subtitles and audio sync.  { label, v, on } or null when the
     button doesn't apply (one audio track, no subtitles on a live channel). */
  function quickSound(id) {
    if (id === 'dialog') return typeof Dialog === 'undefined' || !Dialog.available ? null : { label: 'Dialogue boost', v: Dialog.label(), on: Dialog.level() !== 'off' || Dialog.night() || Dialog.even() };
    if (id === 'audio') {
      var tr = Player.audioTracks();
      return tr.length > 1 ? { label: 'Audio track', v: (tr.filter(function (t) { return t.on; })[0] || {}).label || '', on: false } : null;
    }
    if (id === 'subs') {
      var st = subtitleTracks().filter(function (t) { return mode === 'vod' || t.kind === 'subtitles'; }), shown = st.filter(function (t) { return t.mode === 'showing'; })[0];
      if (!st.length && mode !== 'vod') return null;
      return { label: 'Subtitles', v: shown ? String(shown.label || shown.language || T('On')) : subtitleStatus(), on: !!shown };
    }
    if (id === 'sync') return { label: 'Audio sync', v: T(syncLabel()), on: typeof AvSync !== 'undefined' && !!AvSync.wanted() };
    return undefined;
  }
  /* The channel's buttons: rewind (live pause and the rewind buffer), record, Multiview, from the start, favorite,
     other versions and the scores corner.  Same shape as quickSound; undefined for an id that isn't one of these. */
  function quickChannel(id, c) {
    var live = c && mode !== 'vod';
    if (id === 'pause') {
      if (!c || (mode !== 'live' && mode !== 'catchup')) return null;
      var pz = Player.paused || (tsh && !Player.tshift), b = behindText();
      return { label: 'Rewind', v: pz ? T('Paused') : mode === 'catchup' ? T('Catch-up') : b || T('Live'), on: !!(pz || b || mode === 'catchup') };
    }
    if (id === 'rec') {
      if (!live || typeof Record === 'undefined' || !Record.base()) return null;
      var p = progNow(c), r = Record.of(c, p);
      if (r && r.status === 'recording') return { label: 'Recording', v: T('since {x}', { x: U.hhmm(r.startedAt || r.start) }), on: true };
      return { label: 'Record', v: p ? T('until {x}', { x: U.hhmm(p.e) }) : T('an hour'), on: false };
    }
    if (id === 'multi') return live && mode === 'live' && typeof Multiview !== 'undefined' ? { label: 'Multiview', v: Multiview.open ? T('On') : T('more channels'), on: !!Multiview.open } : null;
    if (id === 'start') return c && c.arch && progNow(c) && mode === 'live' ? { label: 'From start', v: T('catch-up'), on: false } : null;
    if (id === 'fav') return c ? { label: 'Favorite', v: L.isFav(c.k) ? T('On') : T('Off'), on: L.isFav(c.k) } : null;
    if (id === 'versions') return c && L.versions(c).length ? { label: 'Other versions', v: versionsSummary(c), on: false } : null;
    if (id === 'scores') return teamPlaying() ? { label: 'Scores', v: Store.settings.sportsBar === false ? T('Off') : T('On'), on: Store.settings.sportsBar !== false } : null;
    if (id === 'cc') return live ? { label: 'Closed captions', v: ccLabel(), on: !!Player.cc.on } : null;
    return undefined;
  }
  /* The picture and player buttons: sleep timer, aspect, video quality, stream info and reconnect. */
  function quickPlayer(id) {
    if (id === 'sleep') return { label: 'Sleep timer', v: sleepAt ? U.hhmm(sleepAt) : T('Off'), on: !!sleepAt };
    if (id === 'picture') return { label: 'Aspect', v: T(Player.aspectName(Player.displayFor(aspectTarget()))), on: false };
    if (id === 'quality') return Player.qualities().length > 1 ? { label: 'Video quality', v: qualityLabel(), on: !Player.qualityAuto() } : null;
    if (id === 'info') return { label: 'Stream info', v: String(Player.engine || ''), on: false };
    if (id === 'reconnect') return { label: 'Reconnect', v: '', on: false };
    return null;
  }
  // One quick button, or null when it doesn't apply now.
  function quickItem(id, c) {
    var x = quickSound(id);
    if (x === undefined) x = quickChannel(id, c);
    if (x === undefined) x = quickPlayer(id);
    if (!x) return null;
    return { id: id, label: T(x.label), v: String(x.v || ''), on: !!x.on };
  }
  /* A tap on a button with nothing to choose from: it acts at once (record, Multiview, favorite, captions, from the
     start, reconnect) or opens the TV's own menu for it (other versions, stream info). */
  function quickRun(id, c) {
    if (id === 'rec') { var p = progNow(c), r = Record.of(c, p); if (r && r.status === 'recording') Record.stop(r.id).then(function () { U.toast(T('Recording stopped')); }); else Record.now(c, p); }
    else if (id === 'multi') { if (Multiview.open) Multiview.close(); else Multiview.again(c, lastPlayed); }
    else if (id === 'fav') { var on = L.toggleFav(c.k); if (on != null) { favToast(c, on); refreshLists(true); } }
    else if (id === 'cc') ccToggle();
    else if (id === 'start') watchFromStart(c);
    else if (id === 'reconnect') { Player.retryNow(); U.toast('Reconnecting'); }
    else if (id === 'versions') versionsMenu(c);
    else if (id === 'info') streamInfo();
    else if (id === 'scores') { Store.settings.sportsBar = Store.settings.sportsBar === false; Store.saveSettings(); if (typeof SportsLive !== 'undefined' && SportsLive.refresh) SportsLive.refresh(); }
    else throw new Error('Unknown quick button');
  }
  /* A choice made in one of the phone's sheets: dialogue boost (level, night, even), an audio track (i), audio sync
     (ms, absolute), the sleep timer (min, 0 for off), the rewind sheet (op), the aspect (k) or video quality (q). */
  function quickSet(id, a, c) {
    if (id === 'dialog') {
      var was = Dialog.fx();
      Dialog.set(a.level != null ? String(a.level) : null, a.night != null ? !!a.night : null, a.even != null ? !!a.even : null);
      if (Player.current && JSON.stringify(was) !== JSON.stringify(Dialog.fx())) soundChanged();
      U.toast(T('Dialogue boost: {x}', { x: Dialog.label() }), 3000);
    } else if (id === 'audio') {
      var t = Player.audioTracks()[+a.i];
      if (!t) throw new Error('That audio track isn\'t there any more.');
      Player.setAudio(t.id);
      if (mode === 'vod' && vod && Subs.rememberAudio) Subs.rememberAudio(vod.meta, t);
    } else if (id === 'sync') AvSync.move(+a.ms || 0);
    else if (id === 'sleep') { var m = +a.min || 0; sleepAt = m > 0 ? Date.now() + m * 60000 : 0; sleepWarned = false; U.toast(sleepAt ? T('Playback stops at {x}', { x: U.hhmm(sleepAt) }) : T('Sleep timer off')); }
    else if (id === 'pause') quickRewind(String(a.op || ''), c);
    else if (id === 'picture') Player.setAspect(String(a.k), aspectTarget());
    else if (id === 'quality') Player.setQuality(+a.q);
    else throw new Error('Unknown quick button');
  }
  // The rewind sheet's buttons: pause or play, back or forward by the skip, back to live, from the start.
  function quickRewind(op, c) {
    if (op === 'play') playPause();
    else if (op === 'back') rewindLive();
    else if (op === 'fwd') forward();
    else if (op === 'live') { if (mode === 'catchup') backToLive(); else if (lw) lwLive(); else if (Player.tshift || tsh) { Player.liveSeek(1e6); } }
    else if (op === 'start') watchFromStart(c);
  }
  /* What a sheet shows: the choices and which is on.  Only the buttons with a sheet have one. */
  function quickDetail(id, c) {
    if (id === 'dialog') return { level: Dialog.level(), night: !!Dialog.night(), even: !!Dialog.even() };
    if (id === 'audio') return { tracks: Player.audioTracks().map(function (t, i) { return { i: i, label: String(t.label || T('Track {x}', { x: i + 1 })), on: !!t.on }; }) };
    if (id === 'sync') return { ms: typeof AvSync !== 'undefined' ? AvSync.wanted() : 0, says: typeof AvSync !== 'undefined' ? String(AvSync.says(AvSync.wanted())) : '' };
    if (id === 'sleep') return { at: sleepAt, mins: [15, 30, 45, 60, 90, 120] };
    if (id === 'pause') {
      var pz = Player.paused || (tsh && !Player.tshift), w = behindLive();
      return { paused: !!pz, behind: w ? Math.round(w.behind) : 0, skip: +(Store.settings.skip || 30), catchup: mode === 'catchup',
        back: !!(Player.tshift || Player.liveWindow() || (c && c.arch) || cu), start: !!(c && c.arch && progNow(c)), pause: !!(Player.paused || tsOn() || Player.liveWindow()) };
    }
    if (id === 'picture') { var on = Player.displayFor(aspectTarget()); return { list: Player.ASPECTS.map(function (x) { return { k: x[0], label: T(x[1]), on: x[0] === on }; }) }; }
    if (id === 'quality') return { auto: Player.qualityAuto(), list: Player.qualities().map(function (x) { return { q: x.id, label: String(x.label), on: !!x.on && !Player.qualityAuto() }; }) };
    return null;
  }
  /* The three tiles under the remote: what's next on this channel (Guide), the movies on now (On now, with a TMDB token)
     and a followed team's game (Sports: playing now, else the next one today).  Each { t, sub } or null. */
  function quickGo(c) {
    var out = { guide: null, onnow: null, sports: null }, nn = c && Epg.nowNext(c);
    if (nn && nn.next) out.guide = { t: T('Next: {x}', { x: nn.next.t || '' }), sub: U.hhmm(nn.next.s) + '  ' + L.name(c) };
    if (tabs.indexOf('onnow') >= 0 && typeof Movies !== 'undefined' && Movies.on()) {
      var sh = Movies.shelves(), m = sh.on[0];
      out.onnow = { t: I18n.t('{n} movies on now', { n: sh.on.length }), sub: m ? m.m.title + (m.list[0] ? '  ·  ' + L.name(m.list[0].c) : '') : '' };
    }
    if (tabs.indexOf('sports') >= 0 && typeof Sports !== 'undefined' && typeof Teams !== 'undefined' && Teams.follows) {
      var mine = Sports.all().filter(function (g) { return g.state !== 'post' && g.teams.some(function (t) { return t.id && Teams.follows(t.id); }); })
        .sort(function (a, b) { return (a.state === 'in' ? 0 : 1) - (b.state === 'in' ? 0 : 1) || a.s - b.s; })[0];
      if (mine) out.sports = { t: mine.teams.map(function (t) { return t.abbr + (mine.state === 'in' && !Sports.hidden(mine) && t.score != null ? ' ' + t.score : ''); }).join('  '),
        sub: mine.state === 'in' ? String(mine.detail || T('Live')) : U.hhmm(mine.s) };
    }
    return out;
  }
  /* A press on the phone's quick buttons, made in the TV's own language (its toasts): { id, set: {...} } a choice from
     a sheet, { id, run: true } a tap that acts at once, { go } a tile under the remote (guide, onnow, sports). */
  function quickAct(a) {
    a = a || {};
    var c = mode === 'vod' ? null : playing;
    if (a.go) { if (a.go === 'guide' || tabs.indexOf(a.go) >= 0) leaveTo(a.go); return; }
    if (!a.id) return;
    if (QUICK_IDS.indexOf(a.id) < 0) throw new Error('Unknown quick button');
    if (!playing && !vod) throw new Error('Nothing is playing on the TV.');
    if (a.set) quickSet(a.id, a.set, c);
    else if (a.run) quickRun(a.id, c);
  }
  /* The phone's quick buttons now (see QUICK_IDS above), in the phone's language: { none, go } when nothing plays,
     else { items, go }, and with { detail: id } that button's sheet too. */
  function quickPhone(a) {
    a = a || {};
    var c = mode === 'vod' ? null : playing;
    if (!playing && !vod) return { none: true, items: [], go: quickGo(null) };
    var out = { items: QUICK_IDS.map(function (id) { return quickItem(id, c); }).filter(Boolean), go: quickGo(c) };
    if (a.detail) out.detail = quickDetail(String(a.detail), c);
    return out;
  }
  /* The subtitles menu while watching: the tracks, Find subtitles, Load a subtitle file, size, place, delay and the
     other subtitle settings. */
  function subtitleMenu() {
    var tr = subtitleTracks().filter(function (t) { return mode === 'vod' || t.kind === 'subtitles'; });
    var settings = [], list = [];
    if (mode === 'vod' && vod) settings.push({ label: 'Find subtitles…', sub: Subs.configured ? 'OpenSubtitles, in ' + Subs.langs().map(Subs.langName).join(', ') : 'from OpenSubtitles, with your free API key', action: function () { Subs.find(vod.meta); } });
    // A subtitle file of your own: from a USB drive or a My media library here, or sent from the phone app or web editor.
    settings.push({ label: 'Load a subtitle file…', sub: (typeof Platform !== 'undefined' && !!Platform.box) ? I18n.t('From the box\'s storage or a My media library') : 'From a USB drive or a My media library', action: function () { Subs.pickFile(); } });
    if (tr.length || mode === 'vod') settings.push({ label: 'Size and style', sub: subStyleLine(), action: subStyleMenu });
    if (tr.length) settings.push({ label: 'Timing', sub: Subs.timing, action: Subs.timingMenu });
    if (tr.length > 1) settings.push({ label: 'Line up with another track…', sub: 'match a subtitle that is already in time', action: function () { Subs.lineUpMenu(tr); } });
    if (!tr.length) {
      list.push({ label: subtitleStatus() === 'Off' ? 'No subtitles in this ' + (mode === 'vod' ? 'video' : 'stream') : subtitleStatus() });
      if (video._mkvSubsState === 'discovering') {
        var refresh = setInterval(function () {
          if (subtitleTracks().length || video._mkvSubsState !== 'discovering') {
            clearInterval(refresh); UI.onClose = null; subtitleMenu();
          }
        }, 250);
        UI.onClose = function () { clearInterval(refresh); };
      }
    } else {
      var none = tr.every(function (t) { return t.mode !== 'showing'; });
      // Any choice here (Off too) is the viewer's for the rest of this playback: see the addtrack handler.
      list.push({ label: 'Off', sub: none ? 'on' : '', current: none, action: function () { pickSubtitle(null, tr); } });
      tr.forEach(function (t, i) { list.push({ label: RAW(t.label || t.language || 'Track ' + (i + 1)), sub: t.mode === 'showing' ? 'on' : '', current: t.mode === 'showing', action: function () { pickSubtitle(t, tr); } }); });
    }
    if (!settings.length) return UI.menu('Subtitles', list);
    var it = vod && vod.meta && vod.meta.item || {};
    var here = mode !== 'vod' ? 'In this stream' : it.ep || it.kind === 'episode' ? 'In this episode' : 'In this movie';
    UI.menu('Subtitles', [{ head: true, label: 'Settings' }].concat(settings, [{ head: true, label: here + (tr.length ? ' · ' + tr.length : '') }], list));
  }
  /* Stream info, with buffer info folded in: the rows update every second while it is open, and the
     buffer gauge shows at the top right (as Show buffer info does).  From the quick menu, or any button
     set to "Stream info and buffer", so Magic Remotes without an Info button get there too. */
  function streamInfo() {
    var TT = 'Stream info', live = mode === 'live';
    var rows = {
      name: { label: mode === 'vod' ? 'Playing' : 'Channel' }, engine: { label: 'Player' }, pic: { label: 'Picture' },
      buf: { label: 'Buffered ahead' }, start: { label: 'Started in' }, prof: { label: 'Buffer profile' }, info: { label: 'Details' }, cc: live && { label: 'Closed captions' },
      arch: live && { label: 'Catch-up', sub: playing && playing.arch ? playing.arch + ' days' : 'not available' },
      how: { label: 'Close', sub: Keymap.buttonsFor(['streaminfo', 'buffer']).length ? 'shortcut: ' + Keymap.buttonsFor(['streaminfo', 'buffer'])[0] : '' }
    };
    function fill() {
      var s = Player.stats || {};
      rows.name.sub = mode === 'vod' && vod ? vod.meta.title : playing ? L.name(playing) : '';
      rows.engine.sub = s.engine || '';
      rows.pic.sub = video && video.videoWidth ? video.videoWidth + ' × ' + video.videoHeight : '';
      rows.buf.sub = s.ahead != null ? s.ahead.toFixed(1) + ' s' + (s.target ? ', aiming for ' + Math.round(s.target) + ' s' : '') + (s.most >= 1 && isFinite(s.most) ? ', most ' + Math.round(s.most) + ' s' : '') + (s.state === 'buffering' ? ', refilling' : '') : 'nothing playing';
      rows.info.sub = s.info || '';
      // Where the start went: the first video data, the first picture, then the start-up buffer.
      function sec(ms) { return (ms / 1000).toFixed(1) + ' s'; }
      rows.start.sub = s.startMs ? sec(s.startMs) + (s.dataMs ? ': first data ' + sec(s.dataMs) + ', picture ' + sec(s.picMs || s.dataMs) + ', then buffering' : '') : '';
      rows.prof.sub = s.profile || '';
      if (rows.cc) { var c = Player.cc; rows.cc.sub = (c.found ? 'in this stream' : c.possible ? (c.waited ? 'none in this stream' : 'looking…') : 'not with the TV player') + ', ' + (c.on ? 'shown' : 'off'); }
    }
    fill();
    UI.menu(TT, [rows.name, rows.buf, rows.start, rows.prof, rows.engine, rows.pic, rows.info, rows.arch, rows.cc, rows.how]);
    if (full && Player.stats) peekMeter(true);
    clearInterval(streamInfo.t);
    streamInfo.t = setInterval(function () {
      if (!UI.menuOpen(TT)) { clearInterval(streamInfo.t); return; }
      fill(); UI.redrawMenu();
      if (full && Player.stats && Date.now() >= peekUntil) peekMeter(true);
    }, 1000);
  }

  /* Audio sync (avsync.js): the panel over the picture that moves the sound later or earlier, kept for this channel
     or this movie.  The OSD steps aside while it's open so the lips stay in sight. */
  /* Dialogue boost, night mode and even volume (dialog.js), while something plays: the level, and the two switches.
     Heard at once on TiviBro's own player; from the TV's, the stream starts again on TiviBro's. */
  /* Dialogue boost, night mode or even volume changed: what plays starts again with it.  A live channel in the rewind
     buffer (live pause) starts again from the channel itself, since the converter reads the channel and the buffer
     is off while those are on (tsAlways); turned off again, it goes back into the buffer.  Before, the channel stayed
     in the buffer and the boost never came (seen on a Shield with live pause on). */
  function soundChanged() {
    if (!Player.current) return;
    var buffered = !!(tsh && tsh.always);
    if (mode === 'live' && playing && !(tsh && tsh.keep) && buffered !== !!(tsAlways() || viaRecording(playing))) startChannel(playing, false);
    else Player.resync();
  }
  function dialogMenu() {
    var pick = function (lvl, night, even) {
      var was = Dialog.fx();
      Dialog.set(lvl, night, even);
      // The converter takes the setting when the stream starts, so what plays starts again with it.
      if (Player.current && JSON.stringify(was) !== JSON.stringify(Dialog.fx())) soundChanged();
      U.toast(T('Dialogue boost: {x}', { x: Dialog.label() }), 3000);
    };
    var lvl = Dialog.level(), night = Store.settings.nightMode === true;
    UI.menu('Dialogue boost', [
      // Off is everything off: night mode and even volume too (after night mode, Off left it on).
      { label: 'Off', sub: 'night mode and even volume too', current: lvl === 'off' && !night && !Dialog.even(), action: function () { pick('off', false, false); } },
      { label: 'Low', sub: 'a little clearer', current: lvl === 'low', action: function () { pick('low', null); } },
      { label: 'High', sub: 'voices well forward', current: lvl === 'high', action: function () { pick('high', null); } },
      { label: night ? T('Night mode: on') : T('Night mode: off'), raw: true, sub: 'loud scenes down, quiet talk up', action: function () { pick(null, !night); } },
      { label: Dialog.even() ? T('Even volume: on') : T('Even volume: off'), raw: true, sub: 'loud adverts down, quiet scenes up', action: function () { pick(null, null, !Dialog.even()); } }
    ]);
  }
  function audioSync() {
    if (typeof AvSync === 'undefined') return;
    if (full) osd(false);
    AvSync.open();
  }
  // The quick button's and the Options row's value: "as sent", or "+120 ms" / "−80 ms".
  function syncLabel() {
    var v = typeof AvSync !== 'undefined' ? AvSync.wanted() : 0;
    return v ? (v > 0 ? '+' : '\u2212') + Math.abs(v) + ' ms' : 'as sent';
  }

  /* Hold OK while watching: the player's options as tabs (sound and picture first, then the channel's own rows), plus
     Back to live or Restart for catch-up and movies. */
  function playerMenu() {
    var items = [];
    /* As tabs (UI.menu): Sound and picture first, what you reach for while watching, with Dialogue boost on top;
       then the channel's own rows (chanItems: Channel, Organize, Guide). */
    if (mode === 'catchup') items.push({ label: 'Back to live', action: backToLive });
    // Another time on the same channel, without going back to live first (D506).
    if (mode === 'catchup' && cu && cu.c && cu.c.arch) items.push({ label: 'Catch-up…', sub: T('another time on this channel'), action: function () { catchupList(cu.c); } });
    if (mode === 'vod' && vod) items.push({ label: 'Restart from beginning', action: function () { if (vod.meta.local && Media.seeking) Media.seeking(0); Player.seek(-1e7); } });
    if (typeof Dialog !== 'undefined' && Dialog.available && (playing || vod)) items.push({ label: 'Dialogue boost', sub: Dialog.label() + '  ·  ' + T('voices clearer, night mode'), action: dialogMenu });
    var tracks = Player.audioTracks();
    if (tracks.length > 1 || Player.moreInFile()) items.push({ label: 'Audio track', sub: (tracks.filter(function (t) { return t.on; })[0] || {}).label, action: audioMenu });
    items.push({ label: 'Audio sync', sub: T(syncLabel()) + '  ·  ' + T('when the sound and the lips don\'t match'), action: audioSync });
    items.push({ label: 'Aspect', sub: Player.aspectName(Player.displayFor(aspectTarget())), action: pictureMenu });
    if (Player.qualities().length > 1) items.push({ label: 'Video quality', sub: qualityLabel(), action: qualityMenu });
    if (mode === 'vod' && typeof SeekPrev !== 'undefined' && SeekPrev.chapters.length > 1) items.push({ label: 'Chapters', sub: SeekPrev.chapters.length + ' in this ' + (vod && vod.meta && vod.meta.item && vod.meta.item.kind === 'episode' || vod && vod.meta && vod.meta.seriesKey ? 'episode' : 'movie') + '  ·  CH+ CH− go from one to the next', action: function () { SeekPrev.openChapters(function (t) { vs.pending = t; vodSeekCommit(); }); } });
    if (mode === 'vod' && typeof SeekPrev !== 'undefined') items.push({ label: 'Seek previews', sub: ({ auto: 'Automatic', on: 'On', off: 'Off' })[SeekPrev.setting()] + (SeekPrev.available === false ? '  ·  needs the TiviBro update with the new converter' : ''), action: seekPrevMenu });
    if (mode === 'vod' || mode === 'catchup') items.push({ label: 'Playback speed', sub: Player.rate === 1 ? 'Normal' : Player.rate + '×', action: speedMenu });
    // Live captions (CEA-608) have their own switch; Subtitles is for real subtitle tracks.
    var subs = subtitleTracks().filter(function (t) { return mode === 'vod' || t.kind === 'subtitles'; });
    if (subs.length || mode === 'vod') items.push({ label: 'Subtitles', sub: (subs.filter(function (t) { return t.mode === 'showing'; })[0] || {}).label || subtitleStatus(), action: subtitleMenu });
    if (mode !== 'vod') items.push({ label: 'Closed captions', sub: ccLabel(), action: ccToggle });
    items.push({ label: 'Sleep timer', sub: sleepAt ? T('Stops at {x}', { x: U.hhmm(sleepAt) }) : 'Off', action: sleepMenu });
    items.push({ label: 'Stream info', sub: 'and the buffer', action: function () { streamInfo(); } });
    items.push({ label: 'Reconnect stream', action: function () { Player.retryNow(); } });
    // An Android box: Picture in picture and Watch in another player (boxapp.js).
    if (typeof BoxApp !== 'undefined') items = items.concat(BoxApp.menuItems());
    items.forEach(function (it) { it.tab = 'Sound and picture'; });
    if (mode === 'live' && playing) items = items.concat(chanItems(playing, curGroup).filter(Boolean));
    // A Plex title: Plex's own options first, on their own tab (quality, audio, subtitles, playback info, episodes).
    var kit = vod && vod.meta.plex && typeof PlexKit !== 'undefined' ? PlexKit.of(vod.meta) : null;   // a Plex or Jellyfin title: its own tab first
    var plexRows = mode === 'vod' && kit && kit.page ? kit.page.playerItems() : [];
    plexRows.forEach(function (it) { it.tab = kit.name; });
    UI.menu(mode === 'vod' && vod ? RAW(vod.meta.title) : playing ? RAW(L.name(playing)) : 'Player', plexRows.concat(qpSlots(items)), null, { tab: plexRows.length ? kit.name : 'Sound and picture', nest: true });   // nest: Back in Audio, Subtitles... comes back here
  }
  /* Options (Red) in the order of the quick menu buttons too (discussion #36: Stream info moved to the front there
     stayed near the end here).  They all sit in its Sound and picture tab, so a viewer's order applies there whole.  The rows that are also quick buttons trade places among themselves; the channel's
     own rows and the movie-only ones (Restart, Chapters, Playback speed) keep theirs. */
  var QP_OF_ROW = { 'Dialogue boost': 'dialog', 'Audio track': 'audio', 'Audio sync': 'sync', 'Aspect': 'picture', 'Video quality': 'quality', 'Subtitles': 'subs',
    'Closed captions': 'cc', 'Sleep timer': 'sleep', 'Stream info': 'info', 'Reconnect stream': 'reconnect' };
  function qpSlots(items) {
    if (!(Store.settings.qpOrder || []).length) return items;
    var o = qpOrder(), at = [], mine = [];
    items.forEach(function (it, i) { if (it && QP_OF_ROW[it.label]) { at.push(i); mine.push(it); } });
    mine.sort(function (a, b) { return o.indexOf(QP_OF_ROW[a.label]) - o.indexOf(QP_OF_ROW[b.label]); });
    var out = items.slice();
    at.forEach(function (i, n) { out[i] = mine[n]; });
    return out;
  }

  /* Hold OK on a group: copy its channels to a group, rename, hide, lock, move, delete (your own groups) and the
     guide options. */
  function groupMenu(g) {
    if (!g || (typeof Profiles !== 'undefined' && Profiles.kids())) return;   // a Kids profile changes no groups
    var custom = L.isCustom(g.id), virtual = L.isVirtual(g.id);
    var hidden = !!Store.edits.hiddenGroups[g.id], blocked = !!Store.edits.blockedGroups[g.id];
    UI.menu(RAW(g.name), [
      !virtual && { label: 'Copy all channels to group…', action: function () { copyMenu(L.channels(g.id).map(function (c) { return c.k; }), g.name); } },
      { label: 'New group…', action: function () {
        UI.prompt('Name the new group', '', function (n) { if (n.trim()) { L.createGroup(n); refreshLists(true); U.toast('Group created.  Hold OK on any channel to copy it in.'); } });
      } },
      custom && { label: 'Rename group…', action: function () { UI.prompt('Rename group', g.name, function (n) { L.renameGroup(g.id, n); refreshLists(true); }); } },
      !virtual && !custom && { label: 'Merge groups into this…', sub: 'several provider groups as one, like four NHL groups', action: function () { mergeMenu(g); } },
      !virtual && !custom && L.mergedFrom(g.id).length && { label: 'Split back into ' + (L.mergedFrom(g.id).length + 1) + ' groups', sub: 'undo the merge', action: function () { L.splitGroup(g.id); refreshLists(true); U.toast('Split back into its groups'); } },
      !virtual && { label: 'Move up', action: function () { L.moveGroup(g.id, -1); refreshLists(true); groupsVL.move(-1); } },
      !virtual && { label: 'Move down', action: function () { L.moveGroup(g.id, 1); refreshLists(true); groupsVL.move(1); } },
      !virtual && { label: 'Sort channels…', sub: sortName(L.sortOf(g.id)), action: function () { sortMenu(g); } },
      L.hasOwnOrder(g.id) && { label: 'Back to the provider\'s channel order', sub: 'undo the channels you moved here', action: function () { L.resetOrder(g.id); refreshLists(true); U.toast('Provider order restored'); } },
      g.id === L.EVENTS && { label: 'Turn off Events by time', sub: 'back on in Settings > Channels and groups', action: function () {
        // Several playlists on: off for each of them (each has its own switch).
        (Store.loaded ? Store.loaded() : [Store.playlist]).forEach(function (p) { p.events = Object.assign({}, p.events, { group: false }); Store.upsertPlaylist(p); });
        Events.reset(); refreshLists(); U.toast('Events by time is off');
      } },
      g.id === L.TEAMS && { label: 'Choose teams…', sub: 'Settings > Sports', action: function () { Settings.openTeams(); } },
      g.id === L.TEAMS && { label: 'Turn off My teams', sub: 'back on in Settings > Sports', action: function () {
        Store.settings.teamsGroup = false; Store.saveSettings(); refreshLists(); U.toast('My teams is off');
      } },
      g.id === L.RECENT && { label: 'Show…', sub: T(RECENT_MODES.filter(function (m) { return m[0] === L.recentMode; })[0][1]), action: recentModeMenu },
      g.id === L.RECENT && { label: 'Clear recent channels', action: function () { L.clearRecent(); L.dirty(); refreshLists(); } },
      !virtual && Parental.enabled() && { label: blocked ? 'Unblock group' : 'Block group', action: function () {
        var go = function () { L.block('group', g.id, !blocked); refreshLists(true); stopIfBlocked(); };
        if (blocked) Parental.gate('channels', { k: '', g: g.id }, go); else go();
      } },
      canManage(g.id) && { label: 'Show or hide channels…', sub: 'tick the channels to keep', action: function () { manageVisibility(g.id); } },
      !virtual && (hidden ? { label: 'Show group', action: function () { L.hideGroup(g.id, false); U.toast('Group restored'); refreshLists(true); } }
                          : { label: 'Hide group', sub: 'restore from Settings', action: function () { L.hideGroup(g.id, true); U.toast('Hidden.  Restore it in Settings, Channels and groups, Hidden groups.'); refreshLists(); } }),
      !virtual && !custom && { label: 'Hide with the content filter', sub: 'the group and its channels, gone from everything', action: function () { filterOut('group', g.name, L.groupName(g.id)); } },
      custom && { label: 'Delete group', action: function () { UI.confirm('Delete ' + g.name + '?', 'Delete', function () { L.deleteGroup(g.id); refreshLists(); }); } },
      { label: 'Edit on a phone or computer…', sub: 'scan a QR code: rename, hide and sort with a real keyboard', action: function () { WebEdit.showJoin(); } }
    ]);
  }

  /* A group's own channel order (Hold OK on a group > Sort channels): Next event first suits sports and PPV groups,
     where most channels are off air (on now first, then soonest, the ones with nothing on last). */
  var SORT_NAMES = { '': 'as in Settings', provider: 'Provider order', event: 'Next event first', az: 'A to Z', za: 'Z to A', number: 'Channel number', custom: 'Your order' };
  function sortName(m) { return T(SORT_NAMES[m] || SORT_NAMES['']); }
  function sortMenu(g) {
    var cur = L.sortOf(g.id), modes = ['', 'event', 'provider', 'az', 'za', 'number'];
    if (cur === 'custom') modes.push('custom');
    UI.menu(RAW(T('Sort {x}', { x: L.groupName(g.id) })), modes.map(function (m) {
      return { label: (m === cur ? '✓ ' : '') + sortName(m), sub: m === 'event' ? 'on now first, then the soonest; nothing on last' : m === '' ? 'Settings > Channels and groups > Channel order' : '', current: m === cur,
        action: function () { L.setSort(g.id, m); refreshLists(true); U.toast(L.groupName(g.id) + ': ' + sortName(m)); } };
    }));
  }

  /* Merge groups (Hold OK on a provider group): tick the provider groups to show inside this one.  Groups
     that share a word with it come first ("NHL" for "NHL | Teams").  OK on Merge does it; Back cancels. */
  function mergeMenu(g, picked, at) {
    picked = picked || {};
    var words = {};
    L.groupName(g.id).toLowerCase().split(/[^a-z0-9+]+/).forEach(function (w) { w = w.replace(/s$/, ''); if (w.length > 1 && !/^(us|usa|uk|ca|hd|fhd|tv|the|and|of|en|vip|24\/7)$/.test(w)) words[w] = 1; });
    var like = function (x) { return L.groupName(x.id).toLowerCase().split(/[^a-z0-9+]+/).some(function (w) { return words[w.replace(/s$/, '')]; }); };
    var cands = L.allGroups().filter(function (x) { return !x.head && !L.isCustom(x.id) && x.id !== g.id && !L.mergedInto(x.id) && (x.p || '') === (g.p || ''); });
    cands = cands.filter(like).concat(cands.filter(function (x) { return !like(x); }));
    var n = Object.keys(picked).length;
    UI.menu(RAW(T('Merge into {x}', { x: L.groupName(g.id) })), [
      { label: n ? 'Merge ' + n + (n === 1 ? ' group' : ' groups') + ' into ' + L.groupName(g.id) : 'Tick the groups to merge', sub: n ? 'their channels show here; Split undoes it' : 'groups with the same words come first', current: at == null,
        action: function () { if (!n) { mergeMenu(g, picked); return; } var done = L.mergeGroups(g.id, Object.keys(picked)); refreshLists(true); U.toast(done + (done === 1 ? ' group' : ' groups') + ' merged into ' + L.groupName(g.id)); } }
    ].concat(cands.map(function (x) {
      return { label: RAW((picked[x.id] ? '✓ ' : '') + L.groupName(x.id)), sub: L.channels(x.id, true).length + ' channels' + (x.hidden ? ', hidden' : ''), current: at === x.id,
        action: function () { if (picked[x.id]) delete picked[x.id]; else picked[x.id] = 1; mergeMenu(g, picked, x.id); } };
    })));
  }

  /* "Added to Favorites" or "Removed from Favorites", with Yellow to undo it while it shows (U.toast undo).
     [after]: what the screen redraws once undone, beside the channel lists. */
  function favToast(c, on, after) {
    U.toast(T(on ? 'Added to Favorites' : 'Removed from Favorites'), 5000, { kind: 'ok', undo: function () {
      if (L.toggleFav(c.k) == null) return;
      refreshLists(true); if (after) after();
      U.toast(T(on ? 'Removed from Favorites' : 'Back in Favorites'), 2600, { kind: 'ok' });
    } });
  }
  function refreshLists(keepSel) {
    L.dirty();
    var gs = L.groups(true);
    if (!gs.some(function (x) { return x.id === curGroup && !x.head; })) { var g0 = gs.filter(function (x) { return !x.head; })[0]; curGroup = g0 ? g0.id : L.ALL; }
    var gsel = Math.max(0, gs.findIndex(function (x) { return x.id === curGroup; }));
    groupsVL.setItems(gs, gsel);
    var oldSel = chansVL.sel;
    var list = L.channels(curGroup, !!lvis);
    chansVL.empty = emptyFor(curGroup);
    chansVL.setItems(list, Math.min(oldSel, list.length - 1));
    chanTitle(L.groupName(curGroup) + '  ' + list.length);
    if (lvis) listVisHead();
    if (tab === 'guide' && !UI.modalOpen && !full) Guide.refresh();
    if (tab === 'radio' && !full && typeof Radio !== 'undefined') Radio.refresh();      // a station hidden, renamed or made a favorite
    updateInfo();
  }

  function resume() {
    var k = Store.edits.last, c = k && L.find(k);
    if (c && Store.settings.resumeLast && Parental.blockedOk(c)) {
      var i = L.channels(curGroup).findIndex(function (x) { return x.k === k; });
      if (i >= 0) chansVL.select(i);
      startChannel(c, false, goFull);
    }
  }

  // Blocking what is playing (the preview, say) stops it, so OK can't take it fullscreen without the PIN.
  function stopIfBlocked() { if (playing && mode === 'live' && !Parental.blockedOk(playing)) stopAll(); }
  /* ---------- Settings with the channel still playing ----------
     The same picture as the guide's corner window, moved to the top corner of Settings, with the channel
     and what's on beside it; the settings list sits below it at full width.  Live TV and catch-up only.
     It stops (as Settings always did) when something there needs the whole TV: the set-up screen and
     the tour, the speed test, and on a TV short of memory a channel list or guide reload (pipStop). */
  var pipFrom = '';
  // Hold OK in Settings (or a click on the picture): back to the screen it came from, in fullscreen.
  function pipFull() {
    if (!pipOn()) return false;
    switchTab(pipFrom || (tabs.indexOf('guide') >= 0 ? 'guide' : 'live'));
    if (playing) goFull();
    return true;
  }
  function pipOK() { return !!playing && (mode === 'live' || mode === 'catchup') && !full; }
  function pipTab() { return tab === 'settings' || tab === 'search'; }
  function pipOn() { return pipTab() && pipOK() && !stage.classList.contains('off'); }
  /* Search's corner: right of the search column (1300 px wide), which leaves 400 px at 1920. */
  function searchNow() {
    var v = $('viewSearch'), w = $('srchNow');
    if (!w && v) { w = U.el('div', 'srch-now'); w.id = 'srchNow'; var pv = U.el('div', 'set-preview'); pv.id = 'searchPreview'; w.appendChild(pv); var inf = U.el('div', 'set-now-info'); inf.setAttribute('data-raw', ''); w.appendChild(inf); v.appendChild(w); }
    return w;
  }
  function pipUpdate() {
    ['viewSettings', 'viewSearch'].forEach(function (id) { var e = $(id); if (e) e.classList.toggle('pip', tab === (id === 'viewSearch' ? 'search' : 'settings') && pipOK()); });
    if (full) return;                    // fullscreen (from Settings or Search): the corner box waits, the picture stays
    var on = pipTab() && pipOK(), v = tab === 'search' ? searchNow() : $('viewSettings');
    if (!v) return;
    if (!on) { if (pipTab() && !full) stage.classList.add('off'); return; }
    var c = playing, nn = Epg.nowNext ? Epg.nowNext(c) : null, now = nn && nn.now, box = v.querySelector('.set-now-info');
    var lines = [['sn-l', T(mode === 'catchup' ? 'Catch-up' : 'Now playing')], ['sn-c', (c.num ? c.num + '  ' : '') + L.name(c)]];
    if (now && mode === 'live') lines.push(['sn-p', now.t + '   ' + U.hhmm(now.s) + '–' + U.hhmm(now.e)]);
    lines.push(['sn-h', T(tab === 'search' ? 'Hold OK on the filters  back to fullscreen' : 'Hold OK  back to fullscreen')]);
    var key = JSON.stringify(lines);
    if (box._k !== key) {
      box._k = key; box.innerHTML = '';
      lines.forEach(function (l) { box.appendChild(U.el('div', l[0], l[1])); });
      if (tab === 'settings' && typeof Settings !== 'undefined' && Settings.placeHelp) Settings.placeHelp();   // the help panel goes under the new lines
    }
    stage.classList.remove('off');
    placePreview();
  }
  // Something in Settings needs the whole TV (or the memory): the corner picture stops, as Settings used to.
  function pipStop(why) {
    if (!pipOn()) return false;
    Log.info('views', 'Stopped the channel in Settings' + (why ? ': ' + why : ''));
    stage.classList.add('off'); Player.stop(); playing = null;
    pipUpdate();
    return true;
  }
  /* The screensaver over Settings or Search (saver.js nap): the corner picture stops while it shows, so the
     provider's connection and the TV's decoder are free.  A live channel comes back when it goes, if Settings or
     Search is still open; catch-up stays stopped (Hold OK in the guide plays it again). */
  var pipNapped = null;
  function pipNap() {
    if (!pipOn()) return false;
    pipNapped = mode === 'live' ? playing : null;
    return pipStop('the screensaver');
  }
  function pipWake() {
    var c = pipNapped; pipNapped = null;
    if (!c || !pipTab() || playing) return false;
    startChannel(c, true, function () { pipUpdate(); });
    return true;
  }
  // A player setting changed (buffer profile, engine, format...): the corner picture starts again with it.
  var pipT = 0;
  function pipRestart() {
    if (!pipOn()) return;
    clearTimeout(pipT);
    pipT = setTimeout(function () { if (pipOn()) Player.retryNow(); }, 1500);
  }
  setInterval(function () { if (pipTab()) try { pipUpdate(); } catch (e) {} }, 15000);

  // Red > Seek previews in the player: the same choice as Settings > Playback > Seek previews.
  function seekPrevMenu() {
    var cur = SeekPrev.setting(), set = function (v) { return function () { Store.settings.seekPreviews = v; Store.saveSettings(); if (v !== 'off' && vod) SeekPrev.start(vod.meta, vod.url); else SeekPrev.stop(); U.toast('Seek previews: ' + ({ auto: 'Automatic', on: 'On', off: 'Off' })[v]); }; };
    UI.menu('Seek previews', [
      { label: (cur === 'auto' ? '✓  ' : '') + 'Automatic', sub: 'A picture of the movie as you seek.  On a TV short of memory, only for movies up to 1080p.', current: cur === 'auto', action: set('auto') },
      { label: (cur === 'on' ? '✓  ' : '') + 'On', sub: 'Always, 4K movies too.', current: cur === 'on', action: set('on') },
      { label: (cur === 'off' ? '✓  ' : '') + 'Off', current: cur === 'off', action: set('off') }
    ]);
  }
  // The movie or episode is over (it ended, or Up next at the credits: skipper.js): My media's or the provider's next step.
  function endVod(force) { if (mode !== 'vod') return; if (vod && vod.meta.plex && typeof PlexKit !== 'undefined') PlexKit.of(vod.meta).page.ended(force === true); else if (vod && vod.meta.local) Media.ended(force === true); else Vod.ended(force === true); }
  function stopAll() { tsEnd(); Subs.reset(); if (typeof SeekPrev !== 'undefined') SeekPrev.stop(); if (full) { full = false; document.body.classList.remove('full'); stage.classList.remove('full'); stage.classList.add('preview'); } Player.stop(); playing = null; mode = 'live'; cu = null; vod = null; stage.classList.add('off');  if (pipTab()) pipUpdate(); }

  return {
    endVod: endVod, get vodMeta() { return mode === 'vod' && vod ? vod.meta : null; },
    favToast: favToast, pipUpdate: pipUpdate, pipStop: pipStop, pipNap: pipNap, pipWake: pipWake, pipFull: pipFull, pipRestart: pipRestart, get pipOn() { return pipOn(); },
    textScale: textScale, guideRowSize: guideRowSize,
    init: init, reload: reload, switchTab: switchTab, setZone: setZone, resume: resume, refreshLists: refreshLists,
    closeNav: closeNav, chanMenu: chanMenu, incognitoMark: incognitoMark, _idleWatch: idleWatch, _rewindLive: function () { rewindLive(); }, startChannel: startChannel, openStrip: openStrip, closeStrip: closeStrip, get stripOpen() { return !!rs; }, soundChanged: soundChanged, goFull: goFull, playCatchup: playCatchup, refreshVodMeta:function(){if(mode==='vod')osd(true);}, playVod: playVod, subtitleTracks: subtitleTracks, showText: showText,
    manageVisibility: manageVisibility, canManage: canManage, PALETTES: PALETTES, PALETTE_NAMES: PALETTE_NAMES, palette: palette, kindColours: kindColours, emptyFor: emptyFor, TAB_LABELS: TAB_LABELS, QP_BUTTONS: QP_BUTTONS, qpOrder: qpOrder, movieTrailer: movieTrailer, openReminder: openReminder, playChain: playChain, sameShowing: sameShowing, chainOthers: chainOthers, dueReminder: dueReminder, exitApp: exitApp, armExit: armExit, exitArmed: exitArmed, bankedBack: bankedBack, logoOf: logoOf, initials: initials, exitFull: exitFull, get fullFrom() { return fullFrom; }, ownLogo: ownLogo, keepLogo: keepLogo, logoSrc: logoSrc, warmAround: warmAround, logosChanged: logosChanged, _keptBlob: function () { return keptBlob; }, get logoRev() { return logoRev; }, logoFailed: logoFailed, tabBar: tabBar, firstFilled: firstFilled, groupMenu: groupMenu, catchupList: catchupList, catchupAt: catchupAt, home: home, get mode() { return mode; }, applyLook: applyLook, buildTabs: buildTabs, placePreview: placePreview, stopAll: stopAll,
    filterChanged: filterChanged,
    get group() { return curGroup; }, set group(g) { curGroup = g; },
    get full() { return full; }, get tab() { return tab; }, get zone() { return zone; }, get playing() { return playing; }, get lastPlayed() { return lastPlayed; }, get vod() { return vod; }, runAction: runAction,
    restoreKeys: function () { UI.setHandler(full ? fullKeys : liveKeys); }, subsPhone: subsPhone, quickPhone: quickPhone, quickAct: quickAct,
    // Read-only state for the speed tests (tests/soak/speed.js).
    __sel: function () { return chansVL ? chansVL.sel : 0; }, __gsel: function () { return groupsVL ? groupsVL.sel : 0; }
  };
})();

/* ---------- Guide (home screen) ----------
   Layout: preview window top left, programme details top right, grid below.
   Zones:
   - groups: side-menu icons plus a groups panel over the left of the grid.  ▲▼ change group
     (the grid follows), ▶ or OK goes into the grid, ◀ opens the side menu.  The guide opens here.
   - grid: the menu and groups hide for a clean full-width guide.  ◀ on what's on now opens
     the groups again; ◀ ▶ on other times move through the schedule; ⏪ ⏩ browse catch-up.
   OK on what's on now plays the channel in the window; OK again goes fullscreen.  Wherever you
   browse to afterwards, the Play button or a click on the window takes that channel fullscreen
   (webOS closes apps on a long Back press, so TiviMate's hold-Back can't be used, and plain
   Back always means "up one level" so it never surprises anyone). */
var Guide = (function () {
  'use strict';
  // A name, never translated (app/js/i18n.js); plain text where there's no I18n (unit tests).
  var RAW = function (s) { return typeof I18n !== 'undefined' ? I18n.raw(s) : s; };
  function T(x, v) { return typeof I18n !== 'undefined' ? I18n.t(x, v) : v ? String(x).replace(/\{([a-z]+)\}/g, function (a, k) { return v[k] != null ? v[k] : a; }) : x; }
  var $ = U.$, L = Library;
  var view = $('viewGuide'), body = $('guideBody'), timesEl = $('guideTimes'), detail = $('guideDetail'), ghead = $('guideGroup');
  var PEEK = 0, ROW = 100, VIS = 0, WIN = 2.5 * 3600e3, PXW = 0, CHW = 470, MINCELL = 220;      // narrowest a programme is drawn (px)
  var list = [], gid = null, loaded = null, sel = 0, top = 0, t0 = 0, focusT = 0, rows = [], zone = 'groups', groupsVL = null;
  var moving = null;              // the channel being moved up or down its group (Hold OK > Move…)
  var jumpChip = null, jumpChipT = 0;
  var held = { a: '', since: 0, last: 0 }, stepAt = 0, jumpAt = 0;    // a button held down (keys())
  var vis = null;                 // Show or hide channels, right in the list: { gid, was: { k: shown }, on: { k: shown } }

  /* Guide row size (Settings > Guide): taller rows with bigger text, for smaller TVs and across the room. */
  var ROW_SIZES = { m: 100, l: 112, xl: 124 }, GROUP_ROWS = { m: 70, l: 78, xl: 86 }, built = false;
  var TIME_CH = 10;                              // a cell's time line: the width of one character, measured in build()
  /* The width of a character in a programme's time line at the text size in use, from a hidden cell: a time
     range that won't fit its cell shows only its start (bigger text sizes would cut it off). */
  function measureTime() {
    var g = U.el('div', 'gp'), t = U.el('small', 'gs', '10:00pm – 11:30pm');
    g.style.cssText = 'visibility:hidden;width:auto;left:-9999px'; t.style.display = 'inline-block'; g.appendChild(t); body.appendChild(g);
    TIME_CH = (t.getBoundingClientRect().width / 17) || 10; body.removeChild(g);
  }
  function timeFor(range, start, w) { return range.length * TIME_CH > w - 34 ? start : range; }
  // How much time the guide shows across (Settings > Appearance > Guide time shown): 1.5 to 4 hours, 2.5 unless chosen.
  var SPANS = [1.5, 2, 2.5, 3, 4];
  function span() { var h = +Store.settings.guideSpan; return SPANS.indexOf(h) >= 0 ? h * 3600e3 : 2.5 * 3600e3; }
  // Builds the guide's rows and sizes them for the screen and the Guide row size and Guide time shown settings.
  function build() {
    WIN = span();
    ROW = ROW_SIZES[Views.guideRowSize()] || 100;
    VIS = Math.max(3, Math.floor(body.clientHeight / ROW) || 6);
    PXW = (body.clientWidth || 1808) - CHW;
    measureTime();
    body.innerHTML = '';
    rows = [];
    /* Room left under the last whole row (bigger rows leave most of one): one more row there, cut off and
       faded, so it's clear there are more channels below.  It's never the one you're on. */
    PEEK = body.clientHeight ? body.clientHeight - VIS * ROW : 0;
    body.style.setProperty('--peek', Math.max(0, PEEK) + 'px');
    for (var i = 0; i < VIS + (PEEK > 24 ? 1 : 0); i++) {
      var r = U.el('div', 'grow'), ch = U.el('div', 'gch'), pr = U.el('div', 'gprogs'), pin = U.el('div', 'gpin');
      pr.appendChild(pin);                       // the programmes, in a layer that can slide when the guide scrolls in time
      ch.appendChild(U.el('span', 'num'));
      var img = U.el('img', 'logo'); img.decoding = 'async'; img.onerror = function () { Views.logoFailed(this, this._c); }; img.onload = function () { Views.keepLogo(this.src); }; ch.appendChild(img);
      ch.appendChild(U.el('span', 'n'));
      var chips = U.el('span', 'gchips'), cuEl = U.el('span', 'cu'), qEl = U.el('span', 'qtag'), dEl = U.el('span', 'deadtag');
      dEl.style.display = 'none';
      chips.appendChild(cuEl); chips.appendChild(qEl); chips.appendChild(dEl); ch.appendChild(chips);
      ch.appendChild(U.el('span', 'vbox'));
      r.appendChild(ch); r.appendChild(pr);
      r.style.transform = 'translateY(' + (i * ROW) + 'px)';
      r.setAttribute('data-slot', i);
      body.appendChild(r);
      rows.push({ el: r, ch: ch, pr: pr, pin: pin, img: img, k: null, slot: i, cells: [], cuEl: cuEl, qEl: qEl, dEl: dEl });
    }
    var nowLine = U.el('div', 'gnow'); nowLine.id = 'gnow'; body.appendChild(nowLine);
    if (built) return;
    jumpChip = U.el('div', 'gjump hidden'); view.appendChild(jumpChip);
    // A series' details came back from TMDB: show them if it's the programme you're on.
    if (typeof Series !== 'undefined') Series.onChange(function () {
      if (Views.tab === 'guide' && !Views.full && rows.length) drawDetail();
      if (panelFill && UI.menuOpen(panelTitle)) panelFill();       // an episode's title came in
    });
    /* The details' "44 min left" and LIVE bar, kept current: they were drawn only when the focus moved, so a guide left
       on screen, or TiviBro brought back to the front, said the same minutes for as long as it stayed there. */
    var detailTick = function () { if (Views.tab === 'guide' && !Views.full && rows.length && !document.hidden && !UI.modalOpen) drawDetail(); };
    setInterval(detailTick, 60000);
    document.addEventListener('visibilitychange', detailTick);
    // ESPN's board read (a listing's game, Sports.listingGame): "NFL Football: Bears at Lions" and the score, drawn in.
    if (typeof Sports !== 'undefined' && Sports.onChange) Sports.onChange(function () { if (Views.tab === 'guide' && !Views.full && rows.length && !UI.modalOpen) draw(); });
    built = true;
    // The groups have rows of their own height: compact, so many more show than channels do.
    var gh = GROUP_ROWS[Views.guideRowSize()] || 70;
    $('guideGroups').style.setProperty('--row', (gh - 8) + 'px');
    groupsVL = new VList($('guideGroupList'), { render: renderGroupRow, onSel: onGroupSel, empty: 'No groups', visible: 10, rowH: gh, noMarquee: true,
      onHover: function () { if (zone !== 'groups') setZone('groups'); }, onClick: function () { enterGrid(); } });
    pointerSetup();
    ghead.addEventListener('click', function () { if (mine()) setZone('groups'); });
    $('guidePreview').addEventListener('click', function () { if (mine()) watchPreview(); });
  }

  /* ---------- zones ---------- */
  function setZone(z) {
    zone = z;
    view.classList.toggle('groups-open', z === 'groups');
    document.body.classList.toggle('nav-hidden', z === 'grid');
    marquee();
    if (z === 'groups') {
      // The panel covers the channel column and no more than it has to of the programmes.
      // Bigger text sizes widen the names' column a little (app.css body.ts-l .gch), by the same sum.
    var want = document.body.classList.contains('noguidenames') ? 260 : Math.round(470 + (Views.textScale() - 1) * 180);
      $('guideGroupList').parentNode.style.width = Math.max(want, 420) + 'px';
      var gs = L.groups(true), i = gs.findIndex(function (g) { return g.id === gid; });
      $('guideGroups').querySelector('.col-title').textContent = T('Groups') + '   ' + gs.filter(function (g) { return !g.head; }).length;
      groupsVL.setItems(gs, Math.max(0, i));
      groupsVL.measure();                // built while the panel was hidden: count the rows that really fit
      groupsVL.setActive(true);
    }
    Views.placePreview();
    for (var r = 0; r < rows.length; r++) drawRow(rows[r], top + r);
    drawDetail();
    hints();
  }
  function enterGrid() { if (loaded !== gid) load(gid, null); toNow(); setZone('grid'); draw(); }
  /* Into the programmes from the groups: at what's on now.  A time looked at earlier had often passed by
     then, and the focus landed on a programme that had ended (and Left went nowhere from there). */
  function toNow() {
    var now = Date.now();
    if (focusT > now + 60e3) return;               // looking ahead: still ahead, kept
    focusT = now;
    if (now < t0 || now >= t0 + WIN - 10 * 60e3) t0 = now - (now % (30 * 60e3));
  }
  function leave() { if (vis) endVis(true); document.body.classList.remove('nav-hidden'); view.classList.remove('groups-open'); }

  // The groups TiviBro makes itself get a small icon in front; the provider's groups are names only.
  var GROUP_ICONS = { c_fav: 'star', recent: 'history', all: 'grid', events: 'day', teams: 'trophy', moviesnow: 'film', 'new': 'sparkle' };
  function renderGroupRow(row, g) {
    if (!row._n) {
      row._ic = U.el('i', 'gic'); var nm = U.el('span', 'name'); row._n = U.el('i'); nm.appendChild(row._n); row._t = U.el('span', 'tag');
      var b = U.el('div', 'txt'); b.appendChild(nm); row.appendChild(row._ic); row.appendChild(b); row.appendChild(row._t);
    }
    row.classList.toggle('ghead', !!g.head);
    row._n.textContent = g.name;
    var ic = g.head ? '' : GROUP_ICONS[g.id] || (g.custom ? 'folder' : '');
    if (row._icn !== ic) { row._icn = ic; row._ic.innerHTML = ic ? UI.icon(ic) : ''; row._ic.style.display = ic ? '' : 'none'; }
    if (g.head) { row._t.textContent = ''; row.classList.remove('hid'); return; }
    var n = L.channels(g.id).length;
    row._t.textContent = g.blocked ? 'locked' : String(n);
    row.classList.toggle('hid', !n);
  }
  var groupDeb = U.debounce(function () { if (loaded !== gid) { load(gid, null); draw(); } }, 240);
  // A group name too long for the panel scrolls across while its row is focused.
  var mqT = 0, mqEl = null, mqStop = null;
  function marquee() {
    clearTimeout(mqT);
    if (mqStop) { mqStop(); mqStop = null; }
    if (mqEl) { mqEl.classList.remove('mq'); mqEl = null; }
    if (zone !== 'groups') return;
    mqT = setTimeout(function () {
      var el = $('guideGroupList').querySelector('.row.sel .name i');
      if (!el) return;
      var over = el.scrollWidth - el.clientWidth;
      if (over <= 2) return;
      mqEl = el; el.classList.add('mq');
      mqStop = UI.marquee(el, over, { speed: 80 });
    }, 900);
  }
  function onGroupSel(i, g) {
    marquee();
    if (!g || g.id === gid) return;
    gid = g.id; remember();
    setHead(L.groupName(gid));
    groupDeb();
    Views.warmAround(groupsVL.items, i);
  }
  function remember() { Views.group = gid; Store.edits.lastGroup = gid; Store.saveEdits(); }

  /* ---------- Magic Remote ---------- */
  function hit(e) {
    var r = e.target && e.target.closest ? e.target.closest('.grow') : null;
    if (!r) return null;
    var idx = top + (+r.getAttribute('data-slot'));
    var gp = e.target.closest('.gp');
    return { idx: idx, t: gp && gp.getAttribute('data-s') ? +gp.getAttribute('data-s') + 60e3 : null };
  }
  function pointTo(h) {
    if (!h || h.idx >= list.length) return;
    if (h.idx !== sel) selectIdx(h.idx);
    if (h.t && Math.abs(h.t - focusT) > 1000) { focusT = h.t; drawRow(rows[sel - top], sel); drawDetail(); }
  }
  function mine() { return Views.tab === 'guide' && !Views.full && !UI.modalOpen; }
  function pointerSetup() {
    body.addEventListener('mousemove', function (e) { if (UI.pointer && mine() && zone === 'grid') pointTo(hit(e)); });
    body.addEventListener('click', function (e) {
      if (!mine()) return;
      var h = hit(e); if (!h || h.idx >= list.length) return;
      if (zone !== 'grid') setZone('grid');
      pointTo(h); activate();
    });
  }

  function x(t) { return Math.round((t - t0) / WIN * PXW); }

  /* ---------- open / refresh ---------- */
  function load(groupId, key) {
    var to = groupId || L.ALL;
    /* A group opens on the channel playing (in the window or fullscreen) when it's in it, else at the top:
       not where you last were in that group, which was more confusing than useful. */
    if (!key && loaded !== to) key = Views.playing ? Views.playing.k : (Store.edits.recent && Store.edits.recent[0]) || null;
    gid = to; moving = null;
    if (vis && vis.gid !== gid) vis = null;
    list = L.channels(gid, !!vis);
    if (!list.length && zone === 'grid' && gid !== L.TEAMS && gid !== L.MOVIES && !vis) {      // My teams between games says when the next one is
      var alt = Views.firstFilled();
      if (alt !== gid && L.channels(alt).length) { U.toast(L.groupName(gid) + ' is empty, showing ' + L.groupName(alt)); gid = alt; list = L.channels(gid); remember(); }
    }
    loaded = gid;
    var i = rowOf(key);
    sel = i >= 0 ? i : 0;
    top = U.clamp(sel - 2, 0, Math.max(0, list.length - VIS));
    head();
    body.classList.toggle('empty', !list.length);
    body.setAttribute('data-empty', I18n.t(Views.emptyFor(gid)));
  }
  /* The row of a channel in the group showing.  A version of it that isn't in this group (hidden, or in
     another group) is on the row of the version that is: the channel switched to by itself when the one you
     picked stopped working, so the guide comes back to where you were, not to the top (issue #73). */
  function rowOf(key) {
    if (!key) return -1;
    var i = list.findIndex(function (c) { return c.k === key; });
    if (i >= 0) return i;
    var c = L.find(key), vs = c ? L.versions(c) : [];
    for (var v = 0; v < vs.length; v++) {
      var vk = vs[v].k, j = list.findIndex(function (x) { return x.k === vk; });
      if (j >= 0) return j;
    }
    return -1;
  }
  function head() {
    setHead(L.groupName(gid) + '   ' + (vis ? list.filter(function (c) { return vis.on[c.k]; }).length + ' of ' + list.length + ' shown' : list.length));
  }
  /* Above the channels, as TiviMate has it: the day and time (the day you're looking at when it isn't today),
     and under it the group and how many channels. */
  var ghWhen = null, ghGrp = null;
  function setHead(t) {
    if (!ghWhen || ghWhen.parentNode !== ghead) { ghead.innerHTML = ''; ghWhen = U.el('b', 'gh-when'); ghGrp = U.el('span', 'gh-grp'); ghead.appendChild(ghWhen); ghead.appendChild(ghGrp); }
    ghGrp.textContent = t; headWhen();
  }
  // Dates are slow to write out on a TV (toLocaleDateString), and this runs on every move: once a day is enough.
  var hwKey = '', hwDate = '';
  function headWhen() {
    if (!ghWhen) return;
    var now = Date.now(), at = t0 || now, dn = dayName(at);
    var day = new Date(at); day.setHours(0, 0, 0, 0);
    var key = day.getTime() + '|' + (U.loc ? U.loc() : '');
    if (key !== hwKey) { hwKey = key; hwDate = new Date(at).toLocaleDateString(U.loc ? U.loc() : undefined, { weekday: 'short', day: 'numeric', month: 'short' }); }
    var date = hwDate;
    var t = dn === 'Today' ? date + ', ' + U.hhmm(now) : dn === 'Tomorrow' || dn === 'Yesterday' ? dn + ', ' + date : date;
    if (ghWhen.textContent !== t) ghWhen.textContent = t;
  }
  // From the menu: groups panel first.  With a channel playing: straight into the grid on it.
  /* Rows made while the guide was hidden (a row size changed in Settings, or the guide built before it
     was first shown) were counted from a guess: too many, and the last ones sat under the button hints
     (discussion #36).  Count again now that the guide shows, and make the rows again if it differs. */
  function fit() {
    var h = body.clientHeight; if (!h || !rows.length) return;
    var r = ROW_SIZES[Views.guideRowSize()] || 100;
    if (r === ROW && Math.max(3, Math.floor(h / r)) === VIS) return;
    build();
    top = U.clamp(sel - 2, 0, Math.max(0, list.length - VIS));
  }
  function open(groupId, key) {
    if (!rows.length) build(); else fit();
    var now = Date.now();
    t0 = now - (now % (30 * 60e3));
    focusT = now;
    zone = key ? 'grid' : 'groups';
    load(groupId, key);
    UI.setHandler(keys);
    setZone(zone);
    draw();
  }
  function resume(key) {
    if (!rows.length) return open(Views.group, key);
    fit();
    UI.setHandler(keys);
    if (key) { var i = rowOf(key); if (i >= 0) { sel = i; top = U.clamp(sel - 2, 0, Math.max(0, list.length - VIS)); } }
    focusT = Date.now(); t0 = focusT - (focusT % (30 * 60e3));
    setZone('grid');
    draw();
  }
  // The row size changed: new rows, same channel and time.
  function resize() {
    if (!rows.length) return;
    build();
    top = U.clamp(sel - 2, 0, Math.max(0, list.length - VIS));
    draw();
  }
  function refresh() {
    if (!rows.length) return;
    fit();
    var key = list[sel] && list[sel].k;
    load(gid, key);
    setZone(zone);
    draw();
  }

  /* ---------- drawing ---------- */
  /* A channel's programmes in the guide.  In My teams, a channel that isn't a team's own (a regional sports
     network, ESPN) says what's coming the way team channels do, up to the game: "Next game 9:00pm: Detroit Red
     Wings at Colorado Avalanche", instead of the surfing on before it.  Everywhere else, the guide as it is. */
  var teamCache = {};
  function progsOf(c) {
    var l = Epg.request(c);
    if (gid !== L.TEAMS || !l || !l.length || typeof Teams === 'undefined' || !Teams.gameOn) return l;
    var g = Teams.gameOn(c), now = Date.now();
    if (!g || g.s <= now) return l;
    var hit = teamCache[c.k];
    if (hit && hit.l === l && hit.g === g && now - hit.at < 60000) return hit.out;
    var cur = null, i;
    for (i = 0; i < l.length; i++) if (l[i].s <= now && l[i].e > now) { cur = l[i]; break; }
    if (cur && (cur.up || cur.ev || /^\s*next game/i.test(cur.t || '') || cur === g)) return l;     // a team or event channel already says so
    var out = [], from = cur ? cur.s : now;
    l.forEach(function (p) { if (p.e <= from) out.push(p); });
    var gt = Teams.gameTitle ? Teams.gameTitle(c, g) : g;          // the game's one title and start in My teams
    out.push({ s: from, e: g.s, t: 'Starts ' + Events.when(gt.s) + ': ' + gt.t, k: 's', up: 1, d: 'Then: ' + gt.t + ' on ' + L.name(c) + '.' });
    l.forEach(function (p) { if (p.s >= g.s) out.push(p); else if (p.e > g.s && p.s < g.s && p !== cur) { var q = {}; for (var f in p) q[f] = p[f]; q.s = g.s; out.push(q); } });
    teamCache[c.k] = { l: l, g: g, at: now, out: out };
    return out;
  }
  function progAt(c, t) {
    var l = progsOf(c) || [];
    for (var i = 0; i < l.length; i++) if (l[i].s <= t && l[i].e > t) return { p: l[i], i: i, l: l };
    return { p: null, i: -1, l: l };
  }
  /* A programme's kind (m s n c d) when the guide doesn't say, as on providers' per-channel guides (a local
     channel's): from its title (news; a sport, or a game between two teams), else from what the channel plainly
     is, by its name or its group (ESPN, CNN, Disney Junior, Discovery; a "Sports" or "Kids" group).  Anything
     else stays plain: better no colour than a wrong one. */
  var KIND_NEWS = /\b(news|newscast|noticias|noticiero|nachrichten|journal t[eé]l[eé]vis[eé])\b/i,
    /* News programmes without "news" in the name, from a real US guide with no categories: the networks'
       morning, evening and Sunday shows and the news magazines (not entertainment ones like Inside Edition). */
    KIND_NEWS_SHOWS = /^\s*(good morning america\b|gma3?\b|cbs (saturday|sunday) morning|cbs mornings|today(\s+3rd hour)?\s*$|early today|first look\s*$|nightline|20\/20|dateline|48 hours|60 minutes|face the nation|meet the press|this week with|fox (&|and) friends|morning joe|way too early|squawk box|top story with|hallie jackson now|stay tuned now|livenow from fox|the 11th hour|the last word with|the briefing with|the world today|business today|investigatetv\+|public affairs|world news tonight|nbc nightly)/i,
    KIND_SPORT = /\b(nfl|nba|wnba|nhl|mlb|mls|ncaa[bfmw]?|nascar|ufc|wwe|pga|f1|formula 1|football|f[uú]tbol|basketball|baseball|hockey|soccer|golf|tennis|boxing|cricket|rugby|sportscenter|pregame|postgame|kickoff|grand prix|playoffs?)\b/i,
    KIND_CH = [['n', /\b(news|cnn|msnbc|cnbc|fox news|newsmax|bbc world|sky news|euronews|al jazeera|bloomberg|noticias)\b/i],
      ['s', /\b(sports?|ncaa[bfmw]?|nfl|nba|wnba|nhl|mlb|mls|espn\w*|fs[12]|tsn|sportsnet|bein|dazn|nfl network|nba tv|nhl network|mlb network|golf channel|tennis channel|deportes)\b/i],
      ['c', /\b(kids|children|cartoon|nick(elodeon|jr)?|disney (junior|jr|channel|xd)|boomerang|baby ?tv|pbs kids|universal kids|infantil)\b/i],
      ['m', /\b(movies?|cinema|cin[eé]|films?|cinemax|tcm)\b/i]], kindCh = {};
  function kindOf(c, p) {
    // Documentary isn't coloured: guides file most reality shows under it (Ax Men, American Pickers).
    if (p.k === 'd') return '';
    if (p.k) return p.k;
    var t = p.t || '';
    if (KIND_NEWS.test(t) || KIND_NEWS_SHOWS.test(t)) return 'n';
    if (/^\s*next game\b/i.test(t) || KIND_SPORT.test(t) || (typeof Teams !== 'undefined' && Teams.isGame && Teams.isGame(t, c.n))) return 's';
    if (!(c.k in kindCh)) {
      var n = L.name(c) + ' ' + (c.n || ''), g = L.groupName(c.g) || '', k = '';
      for (var i = 0; i < KIND_CH.length && !k; i++) if (KIND_CH[i][1].test(n)) k = KIND_CH[i][0];
      for (var j = 0; j < KIND_CH.length && !k; j++) if (KIND_CH[j][1].test(g)) k = KIND_CH[j][0];
      kindCh[c.k] = k;
    }
    return kindCh[c.k];
  }
  // Recording now (a red dot) or due to be (a red ring), from the helper's list (Record polls it).
  function recCls(c, p) { var r = window.Record && !p.up && p.e > Date.now() && Record.of(c, p); return r ? (r.status === 'recording' ? ' rec' : ' recsch') : ''; }
  function hasReminder(c, p) { return Store.edits.reminders.some(function (r) { return r.k === c.k && r.s === p.s; }); }
  function isPlaying(c) { var p = Views.playing; return !!(p && c && p.k === c.k && Views.mode === 'live'); }
  function previewing() { var p = Views.playing; return p && Views.mode === 'live' && !Views.full ? p : null; }

  /* Draws one guide row: the channel's number, logo and name, its programmes in the time window with the focused one
     marked, and what's recording or reminded. */
  function drawRow(r, idx) {
    if (!r) return;
    var c = list[idx];
    if (!c) { r.el.style.display = 'none'; r.k = null; return; }
    var focus = idx === sel && zone === 'grid';
    r.el.style.display = '';
    r.k = Epg.keyOf(c);
    r.el.classList.toggle('sel', focus);
    r.el.classList.toggle('moving', moving === c.k);
    r.el.classList.toggle('playing', isPlaying(c));
    r.el.classList.toggle('vis', !!vis);
    r.el.classList.toggle('vis-off', !!vis && !vis.on[c.k]);
    var lg = Views.logoOf(c), cuMark = c.arch && Store.settings.showCatchupMark !== false;
    var qt = L.versionTag(c), dead = typeof DeadList !== 'undefined' && DeadList.marked(c) ? T('didn\'t play the last 2 times') : '';     // the text, so head changes with the language
    var head = (Store.settings.showNumbers ? c.num : '') + '|' + L.name(c) + '|' + (cuMark ? c.arch : '') + '|' + qt + '|' + dead;
    if (r.head !== head) {
      r.head = head;
      r.ch.children[0].textContent = Store.settings.showNumbers ? c.num : ''; chanNumLen(r.ch.children[0]);
      r.ch.children[2].textContent = L.name(c);
      // Catch-up is just the mark here; the days are in the details above the guide.
      r.cuEl.textContent = cuMark ? '↺' : '';
      r.cuEl.style.display = cuMark ? '' : 'none';
      r.qEl.textContent = qt;
      r.qEl.style.display = qt ? '' : 'none';
      r.dEl.textContent = dead;
      r.dEl.style.display = dead ? '' : 'none';         // not playing lately (issue #37)
    }
    r.img._c = c;
    if (r.img._src !== lg + '#' + Views.logoRev) { r.img._src = lg + '#' + Views.logoRev; r.img._alt = ''; r.img.style.visibility = lg ? '' : 'hidden'; if (lg) { r.img.removeAttribute('src'); r.img.src = Views.logoSrc(lg); } }
    var locked = !Parental.blockedOk(c);
    var l = locked ? [] : progsOf(c), t1 = t0 + WIN, n = 0, nowT = Date.now();
    var segs = [];
    // While the guide slides over (draw), the stretch it's leaving is drawn too, so nothing blank slides in.
    var r0 = ext ? ext.a : t0, r1 = ext ? ext.b : t1, xa = x(r0), xb = x(r1);
    if (l) for (var i = 0; i < l.length; i++) {
      var p = l[i];
      if (p.e <= r0 || p.s >= r1 || p.e <= p.s) continue;              // p.e <= p.s: overlapped by the next (Epg.untangle)
      segs.push({ p: p, a: Math.max(xa, x(p.s)), b: Math.min(xb, x(p.e)) });
    }
    // A programme with only minutes showing (one ending just after the guide's start, a short filler)
    // would be a sliver with its title cut to "J…": it borrows width from the next one, which has room.
    for (var q = 0; q < segs.length; q++) {
      var sg = segs[q], need = MINCELL - (sg.b - sg.a), nx2 = segs[q + 1];
      if (need <= 0) continue;
      if (nx2 && nx2.a <= sg.b + 1) { var give = Math.min(need, Math.max(0, nx2.b - nx2.a - MINCELL)); sg.b += give; nx2.a += give; }
      else sg.b = Math.min(xb, sg.b + need);
    }
    var tint = !!Store.settings.guideTint;
    segs.forEach(function (sg) {
      var p = sg.p, a = sg.a, w = Math.max(4, sg.b - sg.a);
      var past = p.e <= nowT, now = p.s <= nowT && p.e > nowT, from = Math.max(p.s, t0);
      var mv = typeof Movies !== 'undefined' && Movies.of(c, p), kind = tint ? (mv ? 'm' : kindOf(c, p)) : '';
      // How much of what's on now has aired, shown inside its cell (by time, as the cell may be wider), up to
      // the window's end for one running on past it, so the bar meets the now line.
      // Running on past either edge of the window: that side is square and its text fades out, so it reads as
      // carrying on rather than cut off.
      var edge = (p.s < t0 && a <= 0 ? ' cl' : '') + (p.e > t1 && sg.b >= PXW ? ' cr' : '');
      // My teams: a game on now stands out in the theme's sports colour; one still to come is quieter.
      if (gid === L.TEAMS) edge += p.up ? ' tm-soon' : now ? ' tm-live' : '';
      // A narrow one (a short filler) whose title won't fit on a line: the title gets both lines, without the times.
      cell(r, n++, 'gp' + (now ? ' now' : past ? ' past' : '') + (focus && p.s <= focusT && p.e > focusT ? ' focus' : '') + (mv ? ' mv' : '') + (kind ? ' k-' + kind : '') + edge + (w < 240 && p.t.length * 12 > w - 40 ? ' nar' : '') + recCls(c, p), a, w,
        (hasReminder(c, p) ? '◷ ' : '') + gameTitle(c, p), past && cuMark, p.up ? T('until {x}', { x: Events.when(p.e) }) : p.ended ? T('from {x}', { x: Events.when(p.s) }) : timeFor(U.hhmm(p.s) + ' – ' + U.hhmm(p.e), U.hhmm(p.s), w), now ? U.clamp(Math.round(w * (nowT - from) / Math.max(1, Math.min(p.e, t1) - from)), 0, w) : -1, p.s);
    });
    /* The focus on a past time with no programme, on a channel with catch-up: a cell for that half hour saying where
       OK starts playing (activate: catchupAt), so moving back on an empty row shows where you are (D506). */
    var slotT = focus && !locked && c.arch && focusT < nowT - 5 * 60e3 && focusT > nowT - c.arch * 86400e3 && !(l || []).some(function (p) { return p.s <= focusT && p.e > focusT; }) ? focusT - focusT % (30 * 60e3) : 0;
    // Nothing to show: still loading (a soft shimmer), or no information (quiet, as TiviMate has it).
    if (!n) cell(r, n++, 'gp none' + (!locked && !Library.noGuide(c) ? (l ? ' nodata' : ' loading') : '') + (focus && !slotT ? ' focus' : ''), 0, PXW, locked ? T('Locked') : Library.noGuide(c) ? Library.name(c) : l ? T('No information') : T('Loading…'), false, null, -1, '');
    if (slotT) { var sa = Math.max(xa, x(slotT)); cell(r, n++, 'gp past focus cuslot', sa, Math.max(MINCELL, Math.min(xb, x(Math.min(slotT + 30 * 60e3, nowT))) - sa), RAW(U.hhmm(focusT - focusT % 60000)), true, T('OK plays from here'), -1, slotT); }
    for (var j = n; j < r.cells.length; j++) if (!r.cells[j].off) { r.cells[j].d.style.display = 'none'; r.cells[j].off = true; }
  }
  // Programme cells are kept per row and reused, so scrolling the guide creates no new elements.
  function cell(r, i, cls, left, w, title, cu, time, fill, start) {
    var c = r.cells[i];
    if (!c) {
      c = { d: U.el('div', 'gp'), f: U.el('i', 'gfill'), t: U.el('span', 'gt'), ti: U.el('b'), s: U.el('small', 'gs') };
      c.t.appendChild(c.ti);                     // the title in its own element, so a long one can scroll (marquee)
      c.d.appendChild(c.f); c.d.appendChild(c.t); c.d.appendChild(c.s);
      r.pin.appendChild(c.d); r.cells[i] = c;
    }
    var d = c.d;
    if (c.off) { d.style.display = ''; c.off = false; }
    if (c.cls !== cls) { d.className = cls; c.cls = cls; }
    if (c.l !== left) { d.style.left = left + 'px'; c.l = left; }
    if (c.w !== w) { d.style.width = w + 'px'; c.w = w; }
    if (c.tt !== title) { c.ti.textContent = title; c.tt = title; }
    if (c.cu !== cu) { c.t.className = cu ? 'gt gcu' : 'gt'; c.cu = cu; }
    if (c.ts !== time) { c.s.textContent = time || ''; c.s.style.display = time == null ? 'none' : ''; c.ts = time; }
    if (c.fw !== fill) { c.f.style.display = fill < 0 ? 'none' : ''; if (fill >= 0) c.f.style.width = fill + 'px'; c.fw = fill; }
    if (c.st !== start) { if (start === '') d.removeAttribute('data-s'); else d.setAttribute('data-s', start); c.st = start; }
  }

  /* Draws the guide: the times along the top, each row's programmes in the time window, the now line and its pill,
     and the details above. */
  function draw() {
    // Logos-only guide (Settings) gives the schedule the room the names used.
    // Bigger text sizes widen the names' column a little (app.css body.ts-l .gch), by the same sum.
    var want = document.body.classList.contains('noguidenames') ? 260 : Math.round(470 + (Views.textScale() - 1) * 180);
    if (want !== CHW || !PXW) { CHW = want; PXW = (body.clientWidth || 1808) - CHW; }
    // Moving along the schedule past the screen's edge: the programmes and times slide over (a short glide
    // from where they were), not a snap.  Not while a button is held, and not for a jump.
    var px = slideFrom != null && !UI.repeating ? (t0 - slideFrom) * PXW / WIN : 0;
    if (Math.abs(px) > PXW / 2) px = 0;
    ext = px ? { a: Math.min(t0, slideFrom), b: Math.max(t0, slideFrom) + WIN } : null;
    slideFrom = null;
    for (var i = 0; i < rows.length; i++) drawRow(rows[i], top + i);
    moreDown();
    var tk = t0 + '|' + CHW + '|' + WIN + '|' + new Date().toDateString() + (ext ? '|s' : '');      // WIN: Guide time shown changed
    if (timesKey !== tk) {
      timesKey = tk;
      if (!timesIn) { timesIn = U.el('div', 'gtin'); timesEl.appendChild(timesIn); }
      timesIn.innerHTML = '';
      for (var t = ext ? ext.a : t0; t < (ext ? ext.b : t0 + WIN); t += 30 * 60e3) {
        // The day in front of the first time when it isn't today, and at midnight (#1 and #2 in the ideas).
        var s = U.el('span'), dt = new Date(t), dn = dayName(t);
        if ((t === t0 && dn !== 'Today') || (dt.getHours() === 0 && dt.getMinutes() === 0)) s.appendChild(U.el('b', 'gday', dn));
        s.appendChild(document.createTextNode(U.hhmm(t)));
        s.style.left = (x(t) + 16) + 'px'; timesIn.appendChild(s);
      }
      if (!$('gnowh')) { var mk = U.el('span', 'gnowh', T('Now')); mk.id = 'gnowh'; timesEl.appendChild(mk); }   // the NOW pill over the now line
      $('gnowh')._half = 0;                                     // measured again (the text size or theme may have changed)
    }
    if (px) {
      var lay = rows.map(function (r) { return r.pin; }).concat([timesIn]);
      lay.forEach(function (e) { e.style.transition = 'none'; e.style.transform = 'translateX(' + px + 'px)'; });
      void getComputedStyle(lay[0]).transform;     // start from there (styles only: no need to lay the page out)
      lay.forEach(function (e) { e.style.transition = 'transform .18s ease-out'; e.style.transform = ''; });
    }
    headWhen();
    // Colour by category: what each colour means, at the right above the guide.
    var lg = $('glegend');
    if (Store.settings.guideTint && !lg) {
      lg = U.el('div', 'glegend'); lg.id = 'glegend';
      [['m', 'Movies'], ['s', 'Sports'], ['n', 'News'], ['c', 'Kids']].forEach(function (k) { lg.appendChild(U.el('em', 'k-' + k[0], k[1])); });
      I18n.page(lg);
      view.appendChild(lg);
    } else if (!Store.settings.guideTint && lg) lg.remove();
    var nl = $('gnow'), nx = x(Date.now());
    if (nl) { nl.style.transition = px ? 'transform .18s ease-out' : 'none'; nl.style.display = nx >= 0 && nx <= PXW ? '' : 'none'; nl.style.transform = 'translateX(' + (CHW + nx) + 'px)'; }
    /* The NOW pill sits centred on the now line, but never past the grid's left edge: just after the hour or half
       hour the line is near the start, and half the pill was cut off there (an LG C2).  Its width is read once. */
    var nh = $('gnowh'), hx = nx;
    if (nh) {
      nh.style.transition = px ? 'left .18s ease-out' : 'none'; nh.style.display = nx >= 0 && nx <= PXW ? '' : 'none';
      if (!nh._half && nh.offsetWidth) nh._half = Math.ceil(nh.offsetWidth / 2) + 2;
      // Drawn before the guide was on screen, it has no width yet: placed again on the next frame.
      if (!nh._half && !nh._again) { nh._again = 1; requestAnimationFrame(function () { nh._again = 0; if (nh.offsetWidth) { nh._half = Math.ceil(nh.offsetWidth / 2) + 2; nh.style.left = Math.max(parseFloat(nh.style.left) || 0, nh._half) + 'px'; } }); }
      hx = Math.max(nx, nh._half || 0); nh.style.left = hx + 'px';
    }
    // A time under the NOW pill steps aside (it would show through it, half covered).
    var nowOn = nh && nx >= 0 && nx <= PXW;
    if (timesIn) [].forEach.call(timesIn.children, function (e) { var l = parseFloat(e.style.left) || 0, hide = nowOn && hx + 40 > l && hx - 40 < l + 110; if (e._under !== hide) { e._under = hide; e.style.visibility = hide ? 'hidden' : ''; } });
    drawDetail();
  }

  var timesKey = '', timesIn = null, slideFrom = null, ext = null;
  function mins(ms) { var m = Math.max(1, Math.round(ms / 60000)); return m >= 60 ? Math.floor(m / 60) + ' ' + T('h') + (m % 60 ? ' ' + (m % 60) + ' ' + T('min') : '') : m + ' ' + T('min'); }

  // What OK will do for the focused cell, in plain words.
  function okMeaning(c, h) {
    var now = Date.now();
    if (!c) return '';
    // A past time with no programme on a catch-up channel: OK plays from it (activate).
    if (!h.p && c.arch && focusT < now - 5 * 60e3 && focusT > now - c.arch * 86400e3) return T('OK  catch-up from {x}', { x: U.hhmm(focusT - focusT % 60000) });
    if (!h.p || (h.p.s <= now && h.p.e > now)) {
      if (isPlaying(c)) return T('OK  watch fullscreen');
      return T(Store.settings.guideOk === 'full' ? 'OK  watch fullscreen' : 'OK  play in the window, OK again for fullscreen');
    }
    if (h.p.e <= now) return T(c.arch ? 'OK  replay this programme' : 'Already aired.  This channel has no catch-up.');
    return T(hasReminder(c, h.p) ? 'OK  cancel the reminder' : 'OK  remind me when it starts');
  }

  /* The preview window before anything plays in it: the channel you're on, its logo large, rather than a
     blank box.  Whatever plays sits over it. */
  var pvIdle = null;
  function previewIdle(c) {
    var box = $('guidePreview'); if (!box) return;
    if (!pvIdle) { box.innerHTML = ''; pvIdle = { el: U.el('div', 'gpv-idle'), img: U.el('img'), n: U.el('b'), h: U.el('small', '', T('OK plays it here, OK again for fullscreen')) }; pvIdle.img.alt = ''; pvIdle.img.onerror = function () { this.style.display = 'none'; }; pvIdle.el.appendChild(pvIdle.img); pvIdle.el.appendChild(pvIdle.n); pvIdle.el.appendChild(pvIdle.h); box.appendChild(pvIdle.el); }
    var lg = c ? Views.logoOf(c) : '', name = c ? L.name(c) : '';
    if (pvIdle.src !== lg) { pvIdle.src = lg; pvIdle.img.style.display = lg ? '' : 'none'; if (lg) pvIdle.img.src = lg; }
    if (pvIdle.n.textContent !== name) pvIdle.n.textContent = name;
    pvIdle.el.classList.toggle('nologo', !lg);
    /* No "OK plays it here" under the name: the details above the grid already say what OK does (okMeaning, worded
       for the setting, catch-up and reminders), and on the groups OK opens a group, so the window's line was a
       second, sometimes wrong, version of it. */
    pvIdle.h.style.display = 'none';
  }
  /* The ESPN game a listing is: a My teams game (Teams.espnOf), else any game the listing can be told to be
     ("NFL Football" on a local station, Sports.listingGame). */
  function gameOf(c, p) {
    if (!c || !p) return null;
    var eg = typeof Teams !== 'undefined' && Teams.espnOf ? Teams.espnOf(c, p) : null;
    if (!eg && typeof Sports !== 'undefined' && Sports.listingGame) eg = Sports.listingGame(c, p);
    // A listing that names both teams ("New York Giants at Seattle Seahawks"), whether or not you follow them.
    if (!eg && typeof Sports !== 'undefined' && Sports.gameNamed) eg = Sports.gameNamed(c, p);
    return eg;
  }
  /* A listing that says only its league ("NFL Football") with the game ESPN says it is: "NFL Football: Bears at
     Lions".  Any other title as it is. */
  function gameTitle(c, p) {
    if (typeof Sports === 'undefined' || !Sports.listingLeague || !Sports.listingLeague(p.t)) return p.t;
    var eg = gameOf(c, p);
    return eg && eg.teams.length === 2 ? p.t + ': ' + (eg.teams[0].name || eg.teams[0].abbr) + ' at ' + (eg.teams[1].name || eg.teams[1].abbr) : p.t;
  }
  /* ESPN's word on a game (Teams.espnOf): "DET 2 – 1 NYI · 2nd 12:31" while it's on, "Final" after, and before it
     both teams with their records and ESPN's start, with the guide's if it says another time. */
  function espnLine(eg, p) {
    var a = eg.teams[0] || {}, b = eg.teams[1] || {};
    // A team whose scores you hide (Sports): the game, not its score.
    if (eg.state !== 'pre' && Sports.hidden && Sports.hidden(eg)) return (a.name || a.abbr) + ' at ' + (b.name || b.abbr) + '   ·   ' + T('Score hidden');
    if (eg.state === 'in') return a.abbr + ' ' + (a.score != null ? a.score : 0) + ' – ' + (b.score != null ? b.score : 0) + ' ' + b.abbr + (eg.detail ? '   ·   ' + eg.detail : '');
    if (eg.state === 'post') return T('Final') + ':  ' + a.abbr + ' ' + a.score + ' – ' + b.score + ' ' + b.abbr;
    var rec = function (t) { return (t.name || t.abbr) + (t.rec ? ' (' + t.rec + ')' : ''); };
    var off = Math.abs(eg.s - p.s) > 10 * 60000 ? '   ·   ' + T('the guide says {x}', { x: U.hhmm(p.s) }) : '';
    return rec(a) + ' at ' + rec(b) + '   ·   ' + T('starts {x}', { x: U.hhmm(eg.s) }) + off;
  }
  /* Draws the guide's details at the top: the focused programme's title, times, badges, description and the channel,
     and what the preview window shows. */
  function drawDetail() {
    detail.innerHTML = '';
    detail.classList.remove('has-field');
    var c = zone === 'grid' || list.length ? list[sel] : null;
    previewIdle(c);
    var pv = previewing();
    if (!c) { detail.appendChild(U.el('b', '', L.groupName(gid))); detail.appendChild(U.el('div', 'gd-meta', T('{n} channels.  ▶ or OK to browse them.', { n: list.length }))); nowLine(pv); return; }
    var h = progAt(c, focusT), now = Date.now();
    detail.appendChild(U.el('b', '', h.p ? gameTitle(c, h.p) : L.name(c)));
    var meta = U.el('div', 'gd-meta');
    function part(t) { meta.appendChild(U.el('span', 'sep', '·')); meta.appendChild(document.createTextNode(t)); }
    if (h.p && (h.p.up || h.p.ended)) {
      // Event channels (events.js): the wait before an event, or the time after it
      meta.appendChild(U.el('span', 'gd-badge', T(h.p.up ? 'UPCOMING' : 'ENDED')));
      meta.appendChild(document.createTextNode(h.p.up ? T('Starts {x}', { x: Events.when(h.p.e) }) : T(h.p.s <= now ? 'Ended {x}' : 'Ends {x}', { x: Events.when(h.p.s) })));
      if (h.p.up && h.p.e > now) part(h.p.e - now > 48 * 3600e3 ? T('in {n} days', { n: Math.round((h.p.e - now) / 86400e3) }) : T('in {x}', { x: mins(h.p.e - now) }));
    } else if (h.p) {
      var live = h.p.s <= now && h.p.e > now, past = h.p.e <= now;
      meta.appendChild(U.el('span', 'gd-badge' + (live ? ' live' : past && c.arch ? ' cu' : ''), T(live ? 'LIVE' : past ? (c.arch ? 'CATCH-UP' : 'AIRED') : 'UPCOMING')));
      // What else the guide says (#9 in the ideas): a new episode, a reminder set, its kind, its episode.
      if (h.p.n && !past) meta.appendChild(U.el('span', 'gd-badge new', T('NEW')));
      var rc = !past && window.Record && Record.of(c, h.p);
      if (rc) meta.appendChild(U.el('span', 'gd-badge rec', T(rc.status === 'recording' ? 'REC' : 'WILL RECORD')));
      if (!past && hasReminder(c, h.p)) meta.appendChild(U.el('span', 'gd-badge rem', T('◷ reminder').toUpperCase()));
      var hk = kindOf(c, h.p), kn = { s: 'Sports', n: 'News', c: 'Kids' }[hk];
      if (kn) meta.appendChild(U.el('span', 'gd-badge kind k-' + hk, T(kn)));
      if (h.p.ep) meta.appendChild(U.el('span', 'gd-ep', h.p.ep));
      meta.appendChild(document.createTextNode((dayName(h.p.s) === 'Today' ? '' : dayName(h.p.s) + '  ') + U.hhmm(h.p.s) + ' – ' + U.hhmm(h.p.e)));
      part(mins(h.p.e - h.p.s));
      // TiviMate style: a short bar between the times and what is left.
      if (live) { var mini = U.el('span', 'gd-mini'), mf = U.el('i'); mf.style.width = Math.round(100 * (now - h.p.s) / (h.p.e - h.p.s)) + '%'; mini.appendChild(mf); meta.appendChild(mini); meta.appendChild(document.createTextNode(T('{x} left', { x: mins(h.p.e - now) }))); }
      else if (!past) part(h.p.s - now < 48 * 3600e3 ? T('starts in {x}', { x: mins(h.p.s - now) }) : T('in {n} days', { n: Math.round((h.p.s - now) / 86400e3) }));
      var ps = Epg.pubSource(c);
      if (ps) part(T('public guide, {x}', { x: ps.name }));
    } else meta.appendChild(document.createTextNode(Library.noGuide(c) ? T('No guide wanted for this channel') : Epg.request(c) ? T('No guide information for this time') : T('Loading guide…')));
    detail.appendChild(meta);
    var meta2 = U.el('div', 'gd-meta');
    var dq = L.versionTag(c);
    meta2.textContent = (Store.settings.showNumbers ? c.num + '  ' : '') + L.name(c) + (dq ? ' ' + dq : '') + '   ·   ' + L.groupName(c.g) + (c.arch ? '   ·   ↺ ' + T('catch-up {n} days', { n: c.arch }) : '');
    detail.appendChild(meta2);
    // A game of a team you follow (My teams): what ESPN says of it, the score while it's on, and its real start.
    var eg = gameOf(c, h.p);
    // The channel you're watching: its game as it stood when the picture was live (field.js asWatched), score and all.
    if (eg && typeof Field !== 'undefined') eg = Field.asWatched(eg, c);
    if (eg) { var m4 = U.el('div', 'gd-meta gd-espn'); m4.textContent = espnLine(eg, h.p); detail.appendChild(m4); }
    // A football game being played: where the ball is, on a field (field.js), with the down and distance.  Hockey and
    // basketball: their shots on a rink or a court (arena.js), read when they're older than half a minute.
    if (eg && typeof Arena !== 'undefined') Arena.want(eg);
    var fd = eg && typeof Field !== 'undefined' ? Field.el(eg, 'mid') : null;
    detail.classList.toggle('has-field', !!fd);
    if (fd) { var fr = U.el('div', 'gd-field'); fr.appendChild(fd); fr.appendChild(U.el('span', '', Field.words(eg))); detail.appendChild(fr); }
    // A movie (movies.js, TMDB): its poster at the right, a line with the year, genres and rating, and
    // TMDB's plot when the guide has little to say.
    var mv = h.p && typeof Movies !== 'undefined' ? Movies.of(c, h.p) : null, gd = h.p ? Epg.desc(c, h.p) : '';
    if (mv && typeof FromStart !== 'undefined' && FromStart.rest) FromStart.rest(c, h.p);      // looked up if the focus stays
    detail.classList.toggle('has-poster', !!(mv && mv.poster));
    if (mv) {
      var m3 = U.el('div', 'gd-meta gd-movie');
      m3.textContent = [T('Movie'), mv.year, mv.cert, U.runtime(mv.runtime), mv.genre, mv.rating ? '★ ' + mv.rating + ' TMDB' : ''].filter(Boolean).join('   ·   ');
      detail.appendChild(m3);
      if (mv.poster) { var pim = U.el('img', 'gd-poster'); pim.src = mv.poster; pim.alt = ''; pim.onerror = function () { this.remove(); detail.classList.remove('has-poster'); }; detail.appendChild(pim); }
      if ((!gd || gd.length < 60) && mv.plot) gd = mv.plot;
    }
    /* A series (series.js, TMDB): its poster, a line with when it started, its network, genres and rating,
       the episode's own title next to its number, and the episode's (else the show's) summary when the
       guide has little to say. */
    var sh = !mv && h.p && typeof Series !== 'undefined' ? Series.of(c, h.p) : null;
    if (sh) {
      var se = h.p.ep ? Series.episode(sh, h.p.ep) : null;
      var m4 = U.el('div', 'gd-meta gd-movie');
      m4.textContent = [T('Series'), sh.year ? T('since {x}', { x: sh.year }) : '', sh.network, sh.genre, sh.rating ? '★ ' + sh.rating + ' TMDB' : ''].filter(Boolean).join('   ·   ');
      detail.appendChild(m4);
      if (sh.poster) { detail.classList.add('has-poster'); var sim = U.el('img', 'gd-poster'); sim.src = sh.poster; sim.alt = ''; sim.onerror = function () { this.remove(); detail.classList.remove('has-poster'); }; detail.appendChild(sim); }
      if (!gd || gd.length < 60) gd = (se && se.plot) || sh.plot || gd;
    }
    /* Hide spoilers (Settings > Movies and shows, discussion #36): a new episode, or anything not aired yet, keeps only its
       title, season and episode, and when it airs; its summary and episode title stay hidden. */
    // Only a story: a series episode or a movie (not news, sport or the like), or anything marked NEW.
    var spoil = Store.settings.noSpoilers && h.p && !h.p.up && (h.p.n || (h.p.s > now && !!(sh || mv || h.p.ep) && h.p.k !== 'n' && h.p.k !== 's'));
    if (spoil && gd) gd = h.p.s > now ? 'Summary hidden until it airs (Hide spoilers is on).' : 'Summary hidden, a new episode (Hide spoilers is on).';
    var gdEl = U.el('p', 'gd-desc' + (spoil ? ' spoil' : ''), gd);
    // The episode's own title from TMDB, in front of the summary (its season and episode are in the line above).
    if (sh && se && se.t && !spoil) {
      // Guides that run the episode's title into the summary ("Love That Lets Go Lilly finally…"): shown once.
      var low = gdEl.textContent.toLowerCase(), et = se.t.toLowerCase();
      if (low.indexOf(et) === 0 && gdEl.textContent.length > et.length + 20) gdEl.textContent = gdEl.textContent.slice(se.t.length).replace(/^[\s:.\-–]+/, '');
      gdEl.insertBefore(U.el('span', 'gd-eptitle', se.t), gdEl.firstChild);
    }
    detail.appendChild(gdEl);
    // On now: the next two after it, so what's coming reads at a glance without moving along the row.
    if (h.p && h.p.s <= now && h.p.e > now && !h.p.up && !h.p.ended) {
      var nx = Epg.upcoming(c, 2);
      if (nx.length) {
        var nl = U.el('div', 'gd-next'); nl.appendChild(U.el('b', '', T('Next')));
        nx.forEach(function (q, i) { if (i) nl.appendChild(U.el('span', 'sep', '·')); nl.appendChild(document.createTextNode(U.hhmm(q.s) + '  ' + q.t)); });
        detail.appendChild(nl);
      }
    }
    if (zone === 'grid') detail.appendChild(U.el('div', 'gd-ok', okMeaning(c, h)));
    // A poster at the right: the colour legend moves to its left rather than under it.
    var lgd = $('glegend'); if (lgd) lgd.classList.toggle('beside', detail.classList.contains('has-poster'));
    nowLine(pv);
    fitSoon(gdEl);
    progMarquee();
  }
  /* The focused programme's title, when it doesn't fit its cell, scrolls across after a moment and
     comes back (#8 in the ideas; ich0x in discussion #36).  Only that one: the rest stay still, cut off with "…". */
  var pmT = 0, pmEl = null, pmStop = null;
  function progMarquee() {
    clearTimeout(pmT);
    if (pmStop) { pmStop(); pmStop = null; }
    if (pmEl) { pmEl.parentNode.classList.remove('mq'); pmEl = null; }
    if (zone !== 'grid' || UI.repeating) return;
    pmT = setTimeout(function () {
      var el = body.querySelector('.grow.sel .gp.focus .gt b');
      if (!el) return;
      var box = el.parentNode, over = box.scrollWidth - box.clientWidth;     // (an inline element's own width reads 0)
      if (over <= 4) return;
      // Cut with "…" while it rests at its start; whole, moving, in between.
      pmEl = el;
      pmStop = UI.marquee(el, over, { speed: 90, pause: 1600, moving: function (on) { box.classList.toggle('mq', on); } });
    }, 1100);
  }
  /* The details above the guide have a fixed height.  With a Series or Movie line, an episode title and
     bigger text, everything doesn't always fit: the summary gives up lines (three, two, one) until it
     does, rather than the bottom lines being cut through the middle. */
  // Measured just before the next frame is drawn, so the page lays out once per frame and not once per move
  // (a held button builds the details many times between two frames on a slow TV).
  var fitEl = null, fitRaf = 0;
  function fitSoon(el) {
    fitEl = el;
    if (!fitRaf) fitRaf = requestAnimationFrame(function () { fitRaf = 0; var e = fitEl; fitEl = null; if (e && e.parentNode === detail) fitDetail(e); });
  }
  function fitDetail(gdEl) {
    var kids = detail.children, last = null, i;
    for (i = kids.length - 1; i >= 0; i--) if (!kids[i].classList.contains('gd-poster')) { last = kids[i]; break; }
    if (!last || !gdEl) return;
    var over = function () { return last.getBoundingClientRect().bottom > detail.getBoundingClientRect().bottom + 1; };
    if (!over()) return;
    for (var n = 2; n >= 1; n--) { gdEl.style.webkitLineClamp = n; gdEl.style.lineClamp = n; if (!over()) return; }
    gdEl.style.display = 'none';
  }
  // What's in the window and how to get to it, whatever is highlighted.
  function nowLine(pv) {
    if (!pv) return;
    var d = U.el('div', 'gd-now');
    d.appendChild(document.createTextNode(T('In the window:') + ' ')); d.appendChild(U.el('b', '', L.name(pv)));
    d.appendChild(document.createTextNode('     ' + T('Play ▶  watch it fullscreen')));
    detail.appendChild(d);
  }

  // The guide's hint bar.  On the groups, ◀ and Back both open the side menu: only Back is named, so the bar has room.
  function hints() {
    if (Views.tab !== 'guide' || Views.full) return;
    if (vis && zone === 'grid') { UI.hints([['', 'OK  tick or untick', 'ok'], ['', 'CH +/−  a page', 'chup'], ['', 'Back  save and finish', 'back'], ['red', 'All, none, no guide']]); return; }
    var pv = previewing();
    if (zone === 'groups') {
      UI.hints([['', '▲ ▼  choose a group'], ['', 'OK or ▶  its channels', 'ok'], typeof Profiles !== 'undefined' && Profiles.kids() ? null : ['', 'Hold OK  group options', 'hold'],
        pv ? ['', I18n.t('Play ▶  watch {x}', { x: L.name(pv) }), 'playpause'] : null, ['', 'Back  menu', 'back']].filter(Boolean));
      return;
    }
    var g = function (b) { var x = Keymap.get('guide', b); return x && x !== 'none' ? x : ''; };
    var full = ['playpause', 'red', 'green', 'yellow', 'blue', 'info', 'stop'].filter(function (b) { return g(b) === 'full'; })[0];
    // Same order everywhere: the moves, Back, then the colour buttons (a coloured square and what it does).
    var grp = g('yellow') === 'groups';
    UI.hints([['', '◀ on now  groups', grp ? 'yellow' : ''], ['', 'Hold ◀  earlier', 'left'], ['', 'Hold OK  options', 'hold'],
      pv && full ? ['', Keymap.label(full) + '  ' + T('watch {x}', { x: L.name(pv) }), full] : null, ['', 'Back  groups', 'back']]
      .concat(['red', 'green', 'yellow', 'blue'].map(function (b) { var a = g(b); return a && a !== 'full' && !(b === 'yellow' && grp) ? [b, Keymap.SHORT[a] || Keymap.ACTIONS[a]] : null; }))
      // A box remote's own buttons (Menu ≡, the star, Hold Back), where it has them (Keymap.has).
      .concat(boxHints('guide')).filter(Boolean));
  }

  /* Hints for the buttons a box remote has instead of colours: [button, what it does], the way UI.hints takes them
     ("≡  Options", "Hold Back  Channels").  Nothing off a box. */
  function boxHints(context) {
    if (!(typeof Platform !== 'undefined' && Platform.android) || !Keymap.has) return [];
    return ['menu', 'star', 'long:back'].map(function (k) {
      var b = k.replace('long:', ''), a = Keymap.get(context, k);
      if (!a || a === 'none' || Keymap.has(b) === false) return null;
      return ['', Keymap.label(k) + '  ' + (Keymap.SHORT[a] || Keymap.ACTIONS[a])];
    });
  }

  function selectIdx(i) {
    var n = list.length; if (!n) return false;
    var s = U.clamp(i, 0, n - 1);
    var old = sel; sel = s;
    var oldTop = top;
    if (sel < top + 1) top = sel - 1;
    if (sel > top + VIS - 2) top = sel - VIS + 2;
    top = U.clamp(top, 0, Math.max(0, n - VIS));
    var d = top - oldTop;
    if (d && Math.abs(d) < VIS) shift(d);
    else if (d) { draw(); return s !== old; }
    if (old >= top && old < top + VIS) drawRow(rows[old - top], old);
    drawRow(rows[sel - top], sel);
    moreDown();
    detailSoon();
    return s !== old;
  }
  // The fade over the cut-off row at the bottom (build PEEK): only while there are channels below.
  function moreDown() { body.classList.toggle('more-down', rows.length > VIS && top + VIS < list.length); }
  // Scrolling by a few rows: the rows that left the screen move to the other end and only they are
  // drawn again.  The rest just move (each row is its own layer, so moving costs no repaint).
  function shift(d) {
    var i;
    if (d > 0) for (i = 0; i < d; i++) rows.push(rows.shift());
    else for (i = 0; i < -d; i++) rows.unshift(rows.pop());
    for (i = 0; i < rows.length; i++) if (rows[i].slot !== i) {
      rows[i].slot = i; rows[i].el.style.transform = 'translateY(' + (i * ROW) + 'px)'; rows[i].el.setAttribute('data-slot', i);
    }
    if (d > 0) for (i = rows.length - d; i < rows.length; i++) drawRow(rows[i], top + i);
    else for (i = 0; i < -d; i++) drawRow(rows[i], top + i);
  }
  // While an arrow is held the details wait until the remote rests: the rows keep up instead.
  var detailT = 0;
  function detailSoon() {
    clearTimeout(detailT);
    if (UI.repeating) detailT = setTimeout(drawDetail, 120);
    else drawDetail();
  }
  /* Down on the last channel goes back to the first, and Up on the first round to the last, like the
     channel list (one press, never while the arrow is held). */
  function moveSel(d) {
    var s2 = sel + d;
    if (s2 >= list.length && d === 1 && list.length > 2 && !UI.repeating) s2 = 0;
    else if (s2 < 0 && d === -1 && list.length > 2 && !UI.repeating) s2 = list.length - 1;
    if (s2 < 0 || s2 >= list.length) return false;
    return selectIdx(s2);
  }

  // Through the schedule.  Programmes that already aired only on channels with catch-up.
  function moveTime(dir, past) {
    var c = list[sel]; if (!c) return false;
    var h = progAt(c, focusT), now = Date.now(), target;
    if (h.p) {
      // The next programme that has time of its own: a guide listing one twice leaves the copy with none, and
      // stepping onto it went nowhere, so Left seemed stuck until you changed rows.  Right also passes a listing
      // inside the one focused (an event channel's "Starts 1:00pm" from 6am with a second from noon, both to 1:00):
      // it landed back on now, inside the first, and Right stayed stuck there.
      var j = h.i + dir, nb = h.l[j];
      while (nb && (nb.e <= nb.s || (dir < 0 ? nb.s >= h.p.s : nb.s <= h.p.s || nb.e <= h.p.e))) { j += dir; nb = h.l[j]; }
      target = nb ? nb.s + 60e3 : (dir > 0 ? h.p.e + 60e3 : h.p.s - 60e3);
      // Back onto what's on now: now, not its start.  A long block (an event channel's "Starts …" from days
      // before) took the guide back to its first day, and Right then Left no longer lined up.
      if (nb && nb.s <= now && nb.e > now) target = now;
    }
    else target = focusT + dir * 30 * 60e3;
    var cur = progAt(c, now).p;
    /* How far back: a channel with catch-up, as far as it keeps; any other only to look at what was on
       (a held Left from now, or already looking back), as far as the guide goes back, at most a day. */
    var back = past || (h.p ? h.p.e <= now : focusT < now - 60e3);
    var earliest = c.arch ? now - c.arch * 86400e3 : back ? now - 86400e3 : (cur ? cur.s : now);
    if (dir < 0 && !c.arch && back && h.p && !h.l[h.i - 1] && target < h.p.s) return false;     // the guide has nothing earlier
    if (target < earliest) return false;
    focusT = target;
    var was = t0;
    if (focusT >= t0 + WIN - 10 * 60e3) t0 += 30 * 60e3 * Math.ceil((focusT - (t0 + WIN - 10 * 60e3)) / (30 * 60e3) + 0.01);
    if (focusT < t0) t0 -= 30 * 60e3 * Math.ceil((t0 - focusT) / (30 * 60e3) + 0.01);
    if (t0 !== was) slideFrom = was;
    draw();
    return true;
  }
  // Where the focus sits in time: 'now', 'future' or 'past'.
  function when() {
    var c = list[sel], now = Date.now(); if (!c) return 'now';
    var h = progAt(c, focusT);
    if (h.p) return h.p.s > now ? 'future' : h.p.e <= now ? 'past' : 'now';
    return focusT > now + 60e3 ? 'future' : focusT < now - 60e3 ? 'past' : 'now';
  }
  function jumpNow() { focusT = Date.now(); t0 = focusT - (focusT % (30 * 60e3)); draw(); }

  /* ---------- jumping through time (Rewind / Fast-forward, Jump to…) ---------- */
  var dnKey = '', dnVal = '';
  function dayName(t) {
    var d = new Date(t), n = new Date(); d.setHours(0, 0, 0, 0); n.setHours(0, 0, 0, 0);
    var diff = Math.round((d.getTime() - n.getTime()) / 86400e3);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    if (diff === -1) return 'Yesterday';
    var key = d.getTime() + '|' + (U.loc ? U.loc() : '');
    if (key !== dnKey) { dnKey = key; dnVal = new Date(t).toLocaleDateString(U.loc ? U.loc() : undefined, { weekday: 'short', day: 'numeric', month: 'short' }); }
    return dnVal;
  }
  // As far ahead as the channels on screen have a guide (at least three hours from now).
  function guideEnd() {
    var end = 0;
    for (var i = 0; i < VIS; i++) { var c = list[top + i], l = c && Parental.blockedOk(c) ? progsOf(c) : null; if (l && l.length) end = Math.max(end, l[l.length - 1].e); }
    return Math.max(end, Date.now() + 3 * 3600e3);
  }
  // A day and time: the focus goes there, with half an hour before it in view.  Never before what the
  // focused channel can play (now, or as far back as its catch-up), never past the guide.
  function jumpTo(t) {
    var c = list[sel], now = Date.now(), half = 30 * 60e3;
    var lo = c && c.arch ? now - c.arch * 86400e3 : now, hi = Math.max(now, guideEnd() - half);
    t = Math.max(lo, Math.min(hi, t));
    if (Math.abs(t - now) < 60e3) { jumpNow(); flashJump(Date.now()); return; }
    focusT = t;
    t0 = t - (t % half) - half;
    if (t >= now && t0 < now - (now % half)) t0 = now - (now % half);
    draw();
    flashJump(t);
  }
  // A whole day on, or back (a held Left or Right): the same time that day, where the guide or catch-up has it.
  var DAY_HOLD = 2500, dayAt = 0;
  function dayJump(dir) {
    var was = focusT;
    jumpTo(focusT + dir * 86400e3);
    if (Math.abs(focusT - was) < 3600e3) U.toast(dir > 0 ? 'That is as far as the guide goes' : 'The guide goes no further back here');
  }
  // Rewind and Fast-forward: a screen of the guide at a time.
  function screenJump(dir) {
    var was = focusT, c = list[sel];
    jumpTo(focusT + dir * WIN);
    if (Math.abs(focusT - was) > 60e3) return;
    if (dir < 0) U.toast(c && c.arch ? 'Catch-up on this channel goes back ' + c.arch + (c.arch === 1 ? ' day' : ' days') : 'This channel has no catch-up');
    else U.toast('That is as far as the guide goes');
  }
  // Where a jump landed, for a moment over the guide.
  function flashJump(t) {
    if (!jumpChip) return;
    jumpChip.textContent = dayName(t) + '   ' + U.hhmm(t);
    jumpChip.classList.remove('hidden');
    clearTimeout(jumpChipT);
    jumpChipT = setTimeout(function () { jumpChip.classList.add('hidden'); }, 1400);
  }
  function at(dayOff, h) { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + dayOff); d.setHours(h, 0, 0, 0); return d.getTime(); }
  // Hold OK > Jump to…: now, tonight, tomorrow, then each day the guide has, and catch-up days.
  function jumpMenu() {
    var now = Date.now(), c = list[sel], end = guideEnd(), items = [], soon = now + 20 * 60e3;
    function go(t) { return function () { jumpTo(t); }; }
    if (Math.abs(focusT - now) > 60e3) items.push({ label: 'Now', icon: 'now', sub: U.hhmm(now), action: function () { jumpNow(); flashJump(Date.now()); } });
    if (at(0, 20) > soon) items.push({ label: 'Tonight', icon: 'moon', sub: U.hhmm(at(0, 20)), action: go(at(0, 20)) });
    if (at(0, 23) > soon && at(0, 23) < end) items.push({ label: 'Late tonight', icon: 'moon', sub: U.hhmm(at(0, 23)), action: go(at(0, 23)) });
    if (at(1, 8) < end) items.push({ label: 'Tomorrow morning', icon: 'sun', sub: U.hhmm(at(1, 8)), action: go(at(1, 8)) });
    if (at(1, 20) < end) items.push({ label: 'Tomorrow night', icon: 'moon', sub: U.hhmm(at(1, 20)), action: go(at(1, 20)) });
    var later = [];
    for (var d = 2; d < 15 && at(d, 0) < end; d++) later.push(d);
    if (later.length) {
      items.push({ head: true, label: 'Later' });
      later.forEach(function (dd) { items.push({ label: dayName(at(dd, 12)), icon: 'day', sub: 'choose a time', action: function () { timesMenu(dd); } }); });
    }
    if (c && c.arch) {
      items.push({ head: true, label: RAW(T('Catch-up on {x}', { x: L.name(c) })) });
      if (now - at(0, 6) > 2 * 3600e3) items.push({ label: 'Earlier today', icon: 'history', sub: 'choose a time', action: function () { timesMenu(0, true); } });
      for (var b = 1; b <= Math.min(c.arch, 7); b++) (function (bb) { items.push({ label: dayName(at(-bb, 12)), icon: 'history', sub: 'choose a time', action: function () { timesMenu(-bb, true); } }); })(b);
    }
    UI.menu('Jump to', items, null, { sub: 'Now showing ' + dayName(focusT) + ', ' + U.hhmm(focusT) });
  }
  // A day's times: morning to late night, only the ones that can be shown (ahead of now, or in catch-up).
  function timesMenu(day, past) {
    var now = Date.now(), c = list[sel], lo = past && c && c.arch ? now - c.arch * 86400e3 : now, end = guideEnd(), items = [];
    [[8, 'Morning', 'sun'], [12, 'Midday', 'sun'], [15, 'Afternoon', 'sun'], [18, 'Evening', 'moon'], [20, 'Prime time', 'moon'], [23, 'Late night', 'moon']].forEach(function (x) {
      var t = at(day, x[0]);
      if (past ? t >= lo && t < now : t > now && t < end) items.push({ label: x[1], icon: x[2], sub: U.hhmm(t), action: function () { jumpTo(t); } });
    });
    UI.menu(dayName(at(day, 12)), items, jumpMenu, { sub: past ? 'catch-up' : 'jump to a time' });
  }

  function toggleReminder(c, p, how) {
    var r = Store.edits.reminders, i = r.findIndex(function (x) { return x.k === c.k && x.s === p.s; });
    if (i >= 0) { r.splice(i, 1); U.toast('Reminder removed'); }
    else { r.push({ k: c.k, s: p.s, e: p.e, t: p.t }); U.toast('Reminder set for ' + U.hhmm(p.s)); }
    // Which press set or removed it, so a reminder nobody remembers setting can be traced in the log.
    Log.info('remind', (i >= 0 ? 'Reminder removed: ' : 'Reminder set: ') + p.t + ' at ' + U.hhmm(p.s) + ' on ' + L.name(c) + ' (' + (how || 'guide menu') + ')');
    Store.saveEdits();
    draw();
  }

  function preview(c, chosen) { Views.startChannel(c, true, function () { Views.placePreview(); draw(); hints(); }, chosen); }
  function watch(c) {
    if (isPlaying(c)) return Views.goFull();
    if (Store.settings.guideOk === 'full') return Views.startChannel(c, false, Views.goFull);
    preview(c, true);
  }
  // The channel in the window, fullscreen, from anywhere in the guide.
  function watchPreview() { if (previewing()) { Views.goFull(); return true; } return false; }
  function activate() {
    var c = list[sel]; if (!c) return;
    if (vis) { vis.on[c.k] = !vis.on[c.k]; head(); draw(); return; }
    var h = progAt(c, focusT), now = Date.now();
    // A time in the past with no programme known, on a channel with catch-up: play from that time (no guide for it).
    if (!h.p && c.arch && focusT < now - 5 * 60e3 && focusT > now - c.arch * 86400e3) return Views.catchupAt(c, focusT - focusT % 60000);
    if (!h.p || (h.p.s <= now && h.p.e > now)) return watch(c);
    if (h.p.e <= now) { if (c.arch) Views.playCatchup(c, h.p, 0); else U.toast('This channel has no catch-up'); return; }
    toggleReminder(c, h.p, 'OK on it in the guide');
  }

  /* Hold OK on a programme in the guide: watch it or its channel, remind, record, catch-up from the start, the
     programme's details and the channel's options. */
  function menu() {
    var c = list[sel]; if (!c) return;
    var h = progAt(c, focusT), now = Date.now(), items = [];
    // The channel in the window when you've moved off it: fullscreen without a Play button (discussion #36).
    var pvc = previewing();
    if (pvc && !isPlaying(c)) items.push({ label: T('Watch {x} fullscreen', { x: L.name(pvc) }), sub: T('in the window now'), icon: 'full', action: function () { Views.goFull(); } });
    if (h.p && h.p.e <= now && c.arch) items.push({ label: 'Replay this programme', icon: 'replay', action: function () { Views.playCatchup(c, h.p, 0); } });
    // A programme that has been on, kept: its catch-up saved to Recordings (record.js saveCatchup).
    if (h.p && h.p.e <= now && c.arch && typeof Record !== 'undefined' && Record.saveCatchup && Net.active) items.push({ label: 'Save to Recordings', icon: 'rec', sub: T('catch-up, downloaded like a movie'), action: function () {
      var p = h.p;
      Record.saveCatchup(c, p).then(function () { U.toast(T('Saving "{x}" to Recordings', { x: p.t || L.name(c) }), 4000); }, function (e) { U.toast(e && e.message || T('Couldn\'t save it'), 6000); });
    } });
    items.push({ label: 'Watch fullscreen', icon: 'full', action: function () { if (isPlaying(c)) Views.goFull(); else Views.startChannel(c, false, Views.goFull); } });
    if (!isPlaying(c)) items.push({ label: 'Play in the window', icon: 'window', action: function () { preview(c, true); } });
    if (h.p && h.p.s <= now && h.p.e > now && c.arch) items.push({ label: 'Watch from the start', icon: 'start', sub: 'catch-up', action: function () { Views.playCatchup(c, h.p, 0); } });
    // The movie on now is in Plex, Jellyfin or the provider's movies too: from the start there (fromstart.js).
    if (h.p && h.p.s <= now && h.p.e > now && typeof FromStart !== 'undefined') FromStart.items(c, h.p).forEach(function (x) { items.push({ label: x.label, icon: 'start', sub: x.sub, action: x.action }); });
    if (c.arch) items.push({ label: 'Earlier programmes…', icon: 'history', sub: T('catch-up {n} days', { n: c.arch }), action: function () { Views.catchupList(c); } });
    // Recording to a USB drive (record.js): the programme on now or later.
    var recIt = typeof Record !== 'undefined' ? Record.menuItem(c, h.p) : null;
    if (recIt) items.push(recIt);
    // Record every episode, and a recording by time (recrules.js).
    if (typeof RecRules !== 'undefined') RecRules.menuItems(c, h.p).forEach(function (x) { items.push(x); });
    // Where new recordings go: the share when one is chosen and there's no drive (or Record to says the share).
    if (typeof Record !== 'undefined' && Record.recs.length) {
      var onShare = !!Record.share && (!Record.space || Store.settings.recTo === 'share');
      // A box records to its own storage (or the drive or card it names), not a USB drive in a TV.
      var box = typeof Platform !== 'undefined' && !!Platform.box;
      items.push({ label: 'Recordings…', icon: 'film', sub: onShare ? 'on the network share' : box ? (Record.space && Record.space.name) || T('The box\'s storage') : 'on the USB drive', action: function () { Record.open(); } });
    }
    if (h.p && h.p.s > now) items.push(hasReminder(c, h.p) ? { label: 'Cancel reminder', icon: 'belloff', sub: U.hhmm(h.p.s), action: function () { toggleReminder(c, h.p); } }
      : { label: 'Remind me', icon: 'bell', sub: U.hhmm(h.p.s), action: function () { toggleReminder(c, h.p); } });
    if (h.p && h.p.t && !h.p.up && !h.p.ended) {
      var title = h.p.t;
      items.push({ label: 'Other showings…', icon: 'search', sub: 'search the guide for "' + title + '"', action: function () { Views.switchTab('search'); Search.open(title); } });
      if (!Watch.has(title)) items.push({ label: 'Add to watchlist', icon: 'watch', sub: 'remind me whenever it is on', action: function () { Watch.add(title); } });
    }
    var shw = h.p && typeof Series !== 'undefined' ? Series.of(c, h.p) : null;
    if (shw) items.splice(Math.min(items.length, isPlaying(c) ? 1 : 2), 0, { label: 'About this show…', icon: 'info', sub: [shw.network, shw.seasons ? shw.seasons + (shw.seasons === 1 ? ' season' : ' seasons') : ''].filter(Boolean).join(', '), action: function () { showPanel(c, h.p, shw); } });
    // A movie TiviBro has matched (Movies on now, discussion #36): its trailer, for the programme in focus, now or later.
    var mvT = h.p && typeof Movies !== 'undefined' ? Movies.of(c, h.p) : null;
    if (mvT && mvT.id && typeof MediaMoviePage !== 'undefined' && typeof PalmServiceBridge !== 'undefined') items.splice(Math.min(items.length, isPlaying(c) ? 1 : 2), 0, { label: 'Watch the trailer', icon: 'film', sub: RAW(mvT.title || ''), action: function () { Views.movieTrailer(mvT); } });
    items.push({ label: 'Jump to…', icon: 'jump', sub: 'a day and time', action: jumpMenu });
    if (Math.abs(focusT - now) > 60e3) items.push({ label: 'Jump to now', icon: 'now', sub: U.hhmm(now), action: function () { jumpNow(); flashJump(Date.now()); } });
    if (previewing()) items.push({ label: 'Stop the window', icon: 'stop', sub: L.name(previewing()), action: function () { Views.stopAll(); draw(); hints(); } });
    if (L.canReorder(gid) && list.length > 1) items.push({ label: 'Move…', icon: 'move', sub: 'change its place in ' + L.groupName(gid), action: function () { startMove(c); } });
    if (Views.canManage(gid)) items.push({ label: 'Show or hide channels…', icon: 'eye', sub: 'tick the channels to keep in ' + L.groupName(gid), action: function () { Views.manageVisibility(gid, c); } });
    items.push({ label: 'Channel options…', icon: 'more', sub: 'favorite, copy to group, hide, rename', action: function () { Views.chanMenu(c, gid); } });
    // What it is about under the title: the channel, and the programme's day and time.
    var when2 = h.p && !h.p.up && !h.p.ended ? (dayName(h.p.s) === 'Today' ? '' : dayName(h.p.s) + '  ') + U.hhmm(h.p.s) + ' – ' + U.hhmm(h.p.e) : '';
    UI.menu(RAW(h.p ? h.p.t : L.name(c)), items, null, { sub: RAW(L.name(c) + (when2 ? '   ·   ' + when2 : '')) });
  }

  /* About this show (Info on a series, or Hold OK > About this show…): TMDB's poster, when it started,
     its network, genres, rating, seasons and whether it's still running, its summary and cast, and its
     next showings on this channel this week, each with its episode and TMDB's title for it.  Watch it
     when it's on, or a reminder for the next one.  Episode titles fill in as their season comes back. */
  var panelFill = null, panelTitle = '';
  function same(a, b) { return Series.clean(a).t.toLowerCase() === Series.clean(b).t.toLowerCase(); }
  /* The show panel from the guide (a show's facts from TMDB): poster, years, network, seasons, description, and its
     next showings on this channel. */
  function showPanel(c, p, sh) {
    var now = Date.now(), list2 = (Epg.request(c) || []).filter(function (q) { return q.e > now && q.s < now + 7 * 86400e3 && same(q.t, p.t); });
    var body = U.el('div', 'sp'), col = U.el('div', 'sp-col');
    if (sh.poster) { var im = U.el('img', 'sp-poster'); im.src = sh.poster; im.alt = ''; im.onerror = function () { this.remove(); }; body.appendChild(im); }
    var status = /ended|canceled/i.test(sh.status || '') ? T('has ended') : /returning|production|planned/i.test(sh.status || '') ? T('still running') : '';
    col.appendChild(U.el('div', 'sp-line', [sh.year ? T('Since {n}', { n: sh.year }) : '', sh.network, sh.seasons ? sh.seasons === 1 ? T('1 season') : T('{n} seasons', { n: sh.seasons }) : '', status, sh.rating ? '★ ' + sh.rating + ' TMDB' : ''].filter(Boolean).join('   ·   ')));
    if (sh.genre) col.appendChild(U.el('div', 'sp-genre', sh.genre));
    col.appendChild(U.el('p', 'sp-plot', sh.plot || T('No summary for this show yet.')));
    var credit = U.tvdbCredit ? U.tvdbCredit(sh) : null; if (credit) col.appendChild(credit);
    if (sh.cast) col.appendChild(U.el('div', 'sp-cast', T('With {x}', { x: sh.cast })));
    col.appendChild(U.el('div', 'sp-head', T('Coming up on {x}', { x: L.name(c) })));
    var eps = U.el('div', 'sp-eps'); col.appendChild(eps);
    body.appendChild(col);
    function fill() {
      eps.innerHTML = '';
      var t = Date.now();
      list2.filter(function (q) { return q.e > t; }).slice(0, 6).forEach(function (q) {
        var se = q.ep ? Series.episode(sh, q.ep) : null, row = U.el('div', 'sp-ep' + (q.s <= t ? ' now' : ''));
        row.appendChild(U.el('span', 'sp-when', q.s <= t ? T('Now') : (dayName(q.s) === 'Today' ? '' : dayName(q.s) + '  ') + U.hhmm(q.s)));
        row.appendChild(U.el('span', 'sp-num', q.ep || ''));
        row.appendChild(U.el('span', 'sp-t', se && se.t && !Store.settings.noSpoilers ? se.t : q.n ? T('New episode') : ''));
        if (hasReminder(c, q)) row.appendChild(U.el('span', 'sp-rem', T('◷ reminder')));
        eps.appendChild(row);
      });
      if (!eps.children.length) eps.appendChild(U.el('div', 'sp-none', T('Nothing more of it in the guide on this channel this week.')));
    }
    fill();
    var onNow = list2.filter(function (q) { return q.s <= now; })[0], next = list2.filter(function (q) { return q.s > now; })[0], buttons = [];
    if (onNow) buttons.push({ label: isPlaying(c) ? 'Watch fullscreen' : 'Watch now', action: function () { watch(c); } });
    if (next) buttons.push({ label: hasReminder(c, next) ? 'Cancel the reminder for ' + U.hhmm(next.s) : T('Remind me: {x}', { x: (dayName(next.s) === 'Today' ? '' : T(dayName(next.s)) + ' ') + U.hhmm(next.s) }), action: function () { toggleReminder(c, next); } });
    buttons.push({ label: 'Close' });
    panelFill = fill; panelTitle = sh.title || p.t;
    UI.panel(panelTitle, body, buttons, null, { sub: RAW(L.name(c) + '   ·   TMDB') });
    UI.onClose = function () { panelFill = null; };
  }
  // Info on a series opens its panel; on anything else, the options menu as before.
  function details() {
    var c = list[sel]; if (!c) return;
    var h = progAt(c, focusT), sh = h.p && typeof Series !== 'undefined' ? Series.of(c, h.p) : null;
    if (sh) showPanel(c, h.p, sh); else menu();
  }

  // Number keys jump to that channel number (1, 2, 3 for 123).
  var numBuf = '', numT = 0;
  function numJump(d) {
    clearTimeout(numT); numBuf = (numBuf + d).slice(-5);
    var z = $('zapNum'); z.textContent = numBuf; z.classList.remove('hidden');
    numT = setTimeout(function () {
      z.classList.add('hidden');
      var n = +numBuf; numBuf = '';
      var i = list.findIndex(function (c) { return +c.num === n; });
      if (i < 0) {
        var c = L.channels(L.ALL).filter(function (x) { return +x.num === n; })[0];
        if (c) { load(c.g, c.k); setZone('grid'); draw(); return; }
        U.toast('No channel ' + n); return;
      }
      if (zone !== 'grid') setZone('grid');
      selectIdx(i);
    }, L.numberCanGrow(numBuf) ? 1200 : 0);
  }

  var leftTap = 0, leftGroups = 0;
  function backToMenu() { Views.tabBar(function () { UI.setHandler(keys); setZone('groups'); }, true); }
  function groupKeys(a) {
    if (a === 'up') groupsVL.move(-1, true);              // past the first group: round to the last
    else if (a === 'down') groupsVL.move(1, true);       // past the last group: back to the first
    else if (a === 'chup') groupsVL.page(-1);
    else if (a === 'chdown') groupsVL.page(1);
    else if (a === 'right' || a === 'ok') enterGrid();
    else if (a === 'left') {
      // Still the Left that opened the groups, held past the wait above (a slow remote): back to the guide,
      // going back in time as a held Left should.
      if (leftGroups && Date.now() - leftGroups < 4000 && heldFor('left') > 0) { leftGroups = 0; setZone('grid'); moveTime(-1, true); return true; }
      leftGroups = 0; backToMenu();
    }
    else if (a === 'back') { if (Views.bankedBack()) { /* pressed before the screen caught up */ } else if (Views.exitArmed()) Views.exitApp(true); else backToMenu(); }
    else if (a === 'hold' || a === 'red' || a === 'info' || a === 'menu') { var g = groupsVL.current(); if (g) Views.groupMenu(g); }
    else if (a === 'playpause') watchPreview();
    else if (a.indexOf('num') === 0) numJump(a.slice(3));
    return true;
  }
  /* Moving a channel: ▲ ▼ move it a row, CH +/− a page, OK, Back or Hold OK when done.  The order is
     saved as it goes (Library.moveInGroup), the same as moving it in the channel list. */
  function startMove(c) {
    if (!c || !L.canReorder(gid)) return;
    moving = c.k;
    draw();
    UI.hints([['', '▲ ▼  move    CH +/−  a page'], ['', 'OK or Back  done', 'ok']]);
    U.toast('Moving ' + L.name(c) + '.  ▲ ▼ to move, OK when done.', 4000);
  }
  function endMove() { moving = null; draw(); hints(); U.toast('Channel order saved'); }
  function moveKeys(a) {
    var step = a === 'up' ? -1 : a === 'down' ? 1 : a === 'chup' ? -(VIS - 1) : a === 'chdown' ? VIS - 1 : 0;
    if (step) {
      if (L.moveInGroup(gid, moving, step)) {
        list = L.channels(gid);
        var i = list.findIndex(function (x) { return x.k === moving; });
        if (i >= 0) { sel = i; top = U.clamp(top, Math.max(0, sel - VIS + 2), Math.max(0, Math.min(sel - 1, list.length - VIS))); }
        draw();
      }
    } else if (a === 'ok' || a === 'back' || a === 'hold') endMove();
    return true;
  }
  /* Show or hide channels, in the guide itself: every channel of the group with a tick (hidden ones
     dimmed), OK ticks or unticks, Red for all / none / no guide, Back saves (one save) and leaves. */
  function startVis(g, c) {
    if (!Views.canManage(g)) return;
    vis = { gid: g, was: {}, on: {} };
    if (zone !== 'grid') setZone('grid');
    load(g, c && c.k);
    L.channels(g, true).forEach(function (x) { vis.on[x.k] = vis.was[x.k] = !L.isHidden(x.k); });
    head(); draw(); hints();
    U.toast('Untick the channels to hide.  Back saves.', 3500);
  }
  function endVis(keep) {
    if (!vis) return;
    var v = vis, change = {}, hid = 0, shown = 0, at = list[sel] && list[sel].k;
    vis = null;
    if (keep) Object.keys(v.on).forEach(function (k) { if (v.on[k] !== v.was[k]) { change[k] = !v.on[k]; if (v.on[k]) shown++; else hid++; } });
    if (hid || shown) { L.hideChannels(change); U.toast([hid ? hid + ' hidden' : '', shown ? shown + ' shown' : ''].filter(Boolean).join(', ') + '.  Hidden channels are hidden in every group.', 4000); }
    else if (!keep) U.toast('Nothing changed');
    Views.refreshLists(true);
    load(gid, at); draw(); hints();
  }
  function visAll(f) { list.forEach(function (c) { var on = f(c); if (on != null) vis.on[c.k] = on; }); head(); draw(); }
  function visKeys(a) {
    if (a === 'up') moveSel(-1);
    else if (a === 'down') moveSel(1);
    else if (a === 'chup') selectIdx(sel - (VIS - 1));
    else if (a === 'chdown') selectIdx(sel + (VIS - 1));
    else if (a === 'ok') { var c = list[sel]; if (c) { vis.on[c.k] = !vis.on[c.k]; head(); draw(); } }
    else if (a === 'red' || a === 'hold') UI.menu('Show or hide channels', [
      { label: 'Show all', action: function () { visAll(function () { return true; }); } },
      { label: 'Hide all', action: function () { visAll(function () { return false; }); } },
      noGuideHide(function () { visAll(function (c) { return Epg.hasData(c) ? null : false; }); }),
      { label: 'Save and finish', action: function () { endVis(true); } },
      { label: 'Leave without saving', action: function () { endVis(false); } }
    ]);
    else if (a === 'back') endVis(true);
    return true;
  }
  /* Remote buttons in the guide: moving through rows and times (faster when held), groups, moving a channel, the
     colour buttons and Hold OK. */
  function keys(a) {
    if (zone === 'groups') return groupKeys(a);
    if (moving) return moveKeys(a);
    if (vis) return visKeys(a);
    if (a === 'up' || a === 'down') {
      // Held: a row at a time, then three at a time after a second and a half (#3 in the ideas).
      var d = a === 'up' ? -1 : 1, ms = heldFor(a);
      if (ms > 1500) selectIdx(sel + d * 3); else moveSel(d);
    }
    else if (a === 'chup') selectIdx(sel - (VIS - 1));
    else if (a === 'chdown') selectIdx(sel + (VIS - 1));
    else if (a === 'left' || a === 'right') {
      // Held: at most about eight programmes a second for the first second, so it can be stopped where
      // you want, then as fast as the remote repeats.  A held Left pauses at now, then keeps going back
      // to what was on (any channel, catch-up or not); only a fresh press at now opens the groups.
      var ms2 = heldFor(a), t = Date.now();
      // A Left still held after the first press: a hold, so the groups it was about to open don't.
      if (ms2 > 0 && leftTap) { clearTimeout(leftTap); leftTap = 0; }
      /* Held past two and a half seconds: a day at a time (the same time the next or previous day), about one a
         second, as far as the guide or the channel's catch-up goes. */
      if (ms2 > DAY_HOLD) { if (t - dayAt < 900) return true; dayAt = t; dayJump(a === 'right' ? 1 : -1); return true; }
      if (ms2 > 0 && ms2 < 1000 && t - stepAt < 120) return true;
      stepAt = t;
      if (a === 'right') moveTime(1);
      else if (when() !== 'now') moveTime(-1);
      else if (ms2 > 400) moveTime(-1, true);      // held at now: back in time, to see what was on
      /* A fresh Left at now: the groups, but only once it's clear it was a press and not the start of a
         hold.  Opened at once, a held Left went
         to the groups and then, with its repeats, on to the side menu, never back in time. */
      else if (!ms2) {
        // A second press before the first was settled: both presses, the groups and then the menu.
        if (leftTap) { clearTimeout(leftTap); leftTap = 0; setZone('groups'); backToMenu(); return true; }
        /* A quarter second on: let go, it was a press (the groups); still down, it's a hold, going back in
           time at once (some TVs' repeats only start after more than half a second). */
        leftTap = setTimeout(function () {
          leftTap = 0;
          if (zone !== 'grid' || when() !== 'now') return;
          if (UI.isDown && UI.isDown('left')) { moveTime(-1, true); return; }
          setZone('groups'); leftGroups = Date.now();
        }, 250);
      }
    }
    // Rewind and Fast-forward: a whole screen of the guide (two and a half hours), not one programme;
    // held, one jump about every third of a second (#1 in the ideas).
    else if (a === 'rew' || a === 'ff') { var tj = Date.now(); if (tj - jumpAt < 320) return true; jumpAt = tj; screenJump(a === 'ff' ? 1 : -1); }
    else if (a === 'ok') activate();
    else if (a !== 'back' && a.indexOf('num') !== 0) {
      // Every other button does what Settings > Remote and buttons > In the guide says.
      var act = Keymap.get('guide', a === 'hold' ? 'long:ok' : a);
      if (act) mapped(act);
    }
    else if (a === 'back') { if (when() !== 'now') jumpNow(); else { setZone('groups'); Views.armExit(); } }
    else if (a.indexOf('num') === 0) numJump(a.slice(3));
    return true;
  }

  // How long this button has been held: 0 for a fresh press, else the time since the hold began.  A
  // repeat is the same button again within a quarter of a second (some TVs don't flag repeats).
  function heldFor(a) {
    var t = Date.now(), fresh = held.a !== a || t - held.last > 250;
    if (fresh) { held.a = a; held.since = t; }
    held.last = t;
    return fresh ? 0 : Math.max(1, t - held.since);
  }
  function mapped(act) {
    var c = list[sel];
    if (act === 'full') { if (!watchPreview()) { if (c) Views.startChannel(c, false, Views.goFull); } }
    else if (act === 'menu') menu();
    else if (act === 'groups') setZone('groups');
    else if (act === 'now') { jumpNow(); flashJump(Date.now()); }
    else if (act === 'jump') jumpMenu();
    else if (act === 'details') details();
    else if (act === 'stopwin') { if (previewing()) { Views.stopAll(); draw(); hints(); } }
    // ● REC on a programme: record it (on now) or schedule it (later); again: stop or cancel.
    else if (act === 'record') { if (c && typeof Record !== 'undefined') { var rp = progAt(c, focusT).p, ri = Record.menuItem(c, rp); if (ri) { ri.action(); setTimeout(draw, 800); } else U.toast(T(Record.base() ? 'That programme is over' : 'Recording needs TiviBro\'s helper, which isn\'t running')); } }
    else if (act === 'favorites' || act === 'recents') { load(act === 'favorites' ? L.FAV : L.RECENT, null); setZone('grid'); draw(); }
    else if (act === 'fav') { if (c && L.toggleFav(c.k) != null) { Views.favToast(c, L.isFav(c.k), draw); draw(); } }
    else if (act !== 'none') Views.runAction(act, 'guide');
  }
  function rowUpdated(k) {
    for (var i = 0; i < rows.length; i++) if (rows[i].k === k) { drawRow(rows[i], top + i); if (top + i === sel) drawDetail(); }
  }

  return { open: open, resume: resume, refresh: refresh, draw: draw, resize: resize, rowUpdated: rowUpdated, leave: leave, hints: hints, startVis: startVis, endVis: endVis, get vis() { return !!vis; },
    __sel: function () { return sel; }, __gsel: function () { return groupsVL ? groupsVL.sel : 0; }, __focusT: function () { return focusT; }, __t0: function () { return t0; }, __gid: function () { return gid; }, __zone: function () { return zone; }, __list: function () { return list; } };
})();
