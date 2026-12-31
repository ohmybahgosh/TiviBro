/* The Plex tab (in the menu once Plex.added()): Home with the rows of your Plex home in Plex's order, then a tab
   per library, in the order picked, each with Plex's own tabs (Recommended, Library, Collections, Categories,
   Playlists), and Search.  Posters come through the helper's door (service/plex.js), sized by the server.
   Drawn with My media's shelf and poster styles (app.css .media-*).
   Keys: ▲ ▼ between rows (and up to the tabs), ◀ ▶ along a row and between tabs, OK opens, Red: filter and sort
   (Library) or rows (Home), Left at a row's start or Back: the side menu.  Chromium 53-compatible. */
/* Made once for each media server (plexkit.js): K is its kit, K.acct its account. */
function makePlexView(K) {
  'use strict';
  var Plex = K.acct;
  var T = K.T;   // Plex's words, with Jellyfin's name on the Jellyfin tab
  var $ = function (id) { return id === 'viewPlex' ? document.getElementById(K.viewId) : document.getElementById(K.el(id)); };   // plexHero is jfHero on the Jellyfin tab
  var SUBS = [['recommended', 'Recommended'], ['library', 'Library'], ['collections', 'Collections'], ['categories', 'Categories'], ['playlists', 'Playlists']];
  var TILE = 244, TH = 366, GAP = 28, ROW_H = 540, PAGE = 60, COLS = 6;
  /* Poster size (Settings > Plex > Browsing, as on Movies and shows and My media): each poster's width and height
     and how many make a library row.  A row is the poster plus room for its row's title and its own two lines. */
  var SIZES = { large: [244, 366, 6], medium: [206, 309, 7], small: [178, 267, 8] };
  function sizeUp() { var z = SIZES[Plex.prefs().posterSize] || SIZES.large; TILE = z[0]; TH = z[1]; COLS = z[2]; ROW_H = TH + 174; }
  var built = false, pad = null, findT = 0, art = null, open_ = false, tabsList = [], tabAt = 0, subAt = 0, zone = 'rows', rows = [], rowAt = 0, colAt = {}, stack = [], loadSeq = 0, prefs = readPrefs();

  function readPrefs() { try { return JSON.parse(localStorage.getItem(K.key('View')) || '{}') || {}; } catch (e) { return {}; } }
  function savePrefs() { try { localStorage.setItem(K.key('View'), JSON.stringify(prefs)); } catch (e) {} }
  function esc(s) { return U.esc ? U.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  // The tab drawn once: backdrop, tabs, hero, shelves and Search's box (with Speak on a box that can listen).
  function build() {
    if (built) return;
    built = true;
    var v = $('viewPlex');
    // Behind everything the backdrop blurred across the whole screen, the sharp one on the right fading into it,
    // and a shade on the left and bottom for the words: no picture with hard edges.
    v.innerHTML = '<div class="plex-shade"></div>' +
      // One line, as Plex's own TV app: the tabs as words, and a library's views after a thin line (plex-nav).
      '<div class="plex-nav"><div class="media-tabs" id="' + K.id + 'Tabs"></div><div class="media-tabs plex-subs" id="' + K.id + 'Subs"></div></div>' +
      '<div class="media-hero" id="' + K.id + 'Hero"></div>' +
      '<div class="media-shelves" id="' + K.id + 'Rows"><div class="media-shelf-stage" id="' + K.id + 'Stage"></div></div><div class="plex-empty hidden" id="' + K.id + 'Empty"></div>' +
      // Search's box on the left (searchpad.js), shown on the Search tab.
      '<div class="plex-find hidden" id="' + K.id + 'Find"></div>';
    art = PlexArt.make(v, { kit: K });
    /* A box with a speech recogniser gets a Speak key (Platform.listen); on an LG TV the keyboard key is Speak or type,
       since the TV's keyboard has a mic and the remote's mic button types into it. */
    var box = typeof Platform !== 'undefined' && !!Platform.box, voice = box && Platform.canListen && Platform.canListen();
    pad = SearchPad.make({ T: T, typed: typed, picked: picked, keyboard: tvKeyboard, voice: voice ? function () { Platform.listen(); } : null, keyLabel: box ? 'Keyboard' : 'Speak or type' });
    // The box's voice search (the Speak key, or the remote's mic button) while this Search shows: the words go in the box.
    if (box && Platform.onVoice) Platform.onVoice(function (t) {
      if (!open_ || Views.tab !== K.tab || !searching() || !t) return false;
      pad.setText(t); typed(pad.text()); return true;
    });
    $('plexFind').appendChild(pad.el);
  }

  /* ---------- What the tabs are ---------- */
  // Home, the libraries picked in Settings > Plex, Search.
  function makeTabs() {
    tabsList = [{ id: 'home', label: T('Home') }].concat(Plex.shownLibraries().filter(function (l) { return Plex.libs(l.server).indexOf(l.key) >= 0 && Plex.chosen().some(function (s) { return s.id === l.server; }); })
      .map(function (l) { return { id: 'lib', lib: l, label: l.title }; }),
      // Top 10: each streaming service's chart (FlixPatrol) with the titles your Plex has, all on one page.
      K.top && K.top.services().length ? [{ id: 'top', label: T('Top 10') }] : [],
      [{ id: 'search', label: T('Search') }]);
    if (tabAt >= tabsList.length) tabAt = 0;
  }
  /* The second row of pills: a library's Plex tabs. */
  function subList() {
    var t = tabNow();
    if (t.id === 'lib') return SUBS;
    return [];
  }
  // Where a tab's pills start: the one picked last time there.
  function firstSub() {
    var t = tabNow(), ids = subList().map(function (x) { return x[0]; });
    if (t.lib) return Math.max(0, ids.indexOf(libPrefs(t.lib).sub || 'recommended'));
    return 0;
  }
  function tabNow() { return tabsList[tabAt] || tabsList[0]; }

  /* ---------- Pictures: through the door to each server ---------- */
  // A poster (or a wide picture) sized for the screen by the server, so the TV never holds a full-size picture.
  // more: Plex's own extras for the resizer, as "&blur=40" (a blurred backdrop).
  function pic(server, path, w, h, more) {
    if (!path || !Net.port) return Promise.resolve('');
    return Plex.door(server).then(function (k) {
      return 'http://127.0.0.1:' + Net.port + K.door + k + '/photo/:/transcode?width=' + w + '&height=' + h + '&minSize=1&upscale=1' + (more || '') + '&url=' + encodeURIComponent(path);
    }, function () { return ''; });
  }
  // A file the server keeps for a title (its title logo, a PNG with a clear background), through the door as it is.
  function raw(server, path) {
    if (!path || !Net.port) return Promise.resolve('');
    return Plex.door(server).then(function (k) { return 'http://127.0.0.1:' + Net.port + K.door + k + path; }, function () { return ''; });
  }
  /* A title's details the rows don't carry (the Top 10's, a hub's short entries): summary, rating, length, and its
     title logo (Plex's clearLogo; an episode's is its show's).  Read once a title, when it's first focused. */
  var details = {};
  function logoOf(m) { var l = (m && m.Image || []).filter(function (x) { return x.type === 'clearLogo'; })[0]; return l ? l.url : ''; }
  function more(m) {
    var k = m.server + ':' + m.ratingKey;
    if (details[k]) return details[k];
    var showKey = m.type === 'episode' ? m.grandparentRatingKey : m.type === 'season' ? m.parentRatingKey : null;
    details[k] = Promise.all([
      Plex.call(m.server, '/library/metadata/' + m.ratingKey).then(function (j) { return (mc(j).Metadata || [])[0] || {}; }, function () { return {}; }),
      showKey ? Plex.call(m.server, '/library/metadata/' + showKey).then(function (j) { return (mc(j).Metadata || [])[0] || {}; }, function () { return {}; }) : Promise.resolve(null)
    ]).then(function (r) { var d = r[0]; d.logo = logoOf(r[1] || d) || logoOf(d); return d; });
    return details[k];
  }

  /* ---------- Reading rows from the servers ---------- */
  function mc(j) { return (j && j.MediaContainer) || {}; }
  // Rows are read with each title's list of pictures, so its title logo is known at once (no second read).
  function rowsCall(server, path) { return Plex.call(server, path + (path.indexOf('?') < 0 ? '?' : '&') + 'includeImages=1'); }
  function itemsOf(j, server) { return (mc(j).Metadata || []).map(function (m) { m.server = server; return m; }); }
  function shownLib(server, key) { return Plex.libs(server).indexOf(String(key)) >= 0; }
  /* Home: Continue watching across every server, then each server's own home rows in Plex's order, kept to the
     libraries picked. */
  function homeRows() {
    var servers = Plex.chosen();
    var cont = Promise.all(servers.map(function (s) { return rowsCall(s.id, '/hubs/continueWatching?count=20').then(function (j) { return (mc(j).Hub || []).reduce(function (a, h) { return a.concat(itemsOf({ MediaContainer: h }, s.id)); }, []); }, function () { return []; }); }));
    var hubs = Promise.all(servers.map(function (s) { return rowsCall(s.id, '/hubs?count=20&includeGuids=1').then(function (j) { return (mc(j).Hub || []).map(function (h) { return { title: h.title, id: h.hubIdentifier, items: itemsOf({ MediaContainer: h }, s.id) }; }); }, function () { return []; }); }));
    return Promise.all([cont, hubs]).then(function (r) {
      var out = [], seen = {};
      var c = [].concat.apply([], r[0]).filter(function (m) { return shownLib(m.server, m.librarySectionID); }).sort(function (a, b) { return (b.lastViewedAt || 0) - (a.lastViewedAt || 0); });
      if (c.length) out.push({ title: T('Continue watching'), items: c, wide: true });
      var again = function () { if (open_ && tabNow().id === 'home' && !stack.length) load(); };
      if (K.top) out = out.concat(K.top.watchRow(again), K.top.rows(null, again));
      [].concat.apply([], r[1]).forEach(function (h) {
        if (/continue|ondeck/i.test(h.id || '')) return;
        var items = h.items.filter(function (m) { return m.librarySectionID == null || shownLib(m.server, m.librarySectionID); });
        if (!items.length || seen[h.title]) return;
        // Recently added rows are posters, as on Plex's own apps; other episode rows keep the wide picture.
        seen[h.title] = 1; out.push({ title: h.title, items: items, wide: /episode/.test((items[0] || {}).type) && !/recent/i.test((h.id || '') + ' ' + h.title) });
      });
      out = ordered(out);
      lastHome = out.map(function (x) { return x.title; });
      var off = Plex.prefs().hiddenRows || {};
      return out.filter(function (x) { return !off[x.title]; });
    });
  }
  /* Your order for Home's rows (Arrange home shelves), by title: the rows you placed in that order, and a row new
     since keeps its place in Plex's order among them.  No order saved: Plex's own. */
  function ordered(rows) {
    var order = Plex.prefs().rowOrder || [];
    if (!order.length) return rows;
    var known = rows.filter(function (r) { return order.indexOf(r.title) >= 0; }).sort(function (a, b) { return order.indexOf(a.title) - order.indexOf(b.title); });
    rows.forEach(function (r, i) { if (order.indexOf(r.title) < 0) known.splice(Math.min(i, known.length), 0, r); });
    return known;
  }
  /* Home's rows for Arrange (the TV's board from Red, and Settings' Arrange page on the TV, the phone and the web
     editor): each with its title and whether it's off; saving the order and the switches.  Null until Home has
     been read once (readHome). */
  function shelfSource() {
    if (!lastHome.length) return null;
    var off = Plex.prefs().hiddenRows || {};
    return { title: 'Arrange home shelves', raw: true, rows: lastHome.map(function (t) { return { key: t, name: t, off: !!off[t] }; }),
      save: function (order, offMap) { var o = {}; Object.keys(Plex.prefs().hiddenRows || {}).forEach(function (x) { o[x] = 1; }); Object.keys(offMap).forEach(function (x) { if (offMap[x]) o[x] = 1; else delete o[x]; }); Plex.setPref('rowOrder', order); Plex.setPref('hiddenRows', o); lastHome = order.slice(); },
      reset: function () { Plex.setPref('rowOrder', []); Plex.setPref('hiddenRows', {}); lastHome = []; }, resetSub: 'Plex\'s own order, every row on' };
  }
  // Home's rows read now (for Arrange before the Plex tab was opened), then [then].
  function readHome(then) { homeRows().then(function () { if (then) then(); }, function () { if (then) then(); }); }
  // A library's Recommended tab: the server's own rows for it (as set in Plex's Manage Recommendations).
  function recommendedRows(l) {
    return rowsCall(l.server, '/hubs/sections/' + l.key + '?count=20&includeGuids=1').then(function (j) {
      var own = (mc(j).Hub || []).map(function (h) { return { title: h.title, items: itemsOf({ MediaContainer: h }, l.server) }; }).filter(function (r) { return r.items.length; });
      // The Top 10 rows too, kept to this library.
      var tops = K.top ? K.top.rows(function (m) { return m.server === l.server && String(m.librarySectionID) === String(l.key); }, function () { if (open_ && tabNow().lib === l && SUBS[subAt][0] === 'recommended' && !stack.length) load(); }) : [];
      return tops.concat(own);
    });
  }
  // Sorts and filters as Plex names them; kept per library.
  var SORTS = [['addedAt:desc', 'Date added'], ['titleSort', 'Title'], ['originallyAvailableAt:desc', 'Release date'], ['rating:desc', 'Critic rating'], ['audienceRating:desc', 'Audience rating'], ['lastViewedAt:desc', 'Last watched'], ['viewCount:desc', 'Plays'], ['duration:desc', 'Length'], ['random', 'Random']];
  function libPrefs(l) { var k = l.server + ':' + l.key; prefs[k] = prefs[k] || {}; return prefs[k]; }
  // Library: everything, in rows of six (the grid), a page at a time.
  function libraryRows(l) {
    var p = libPrefs(l), q = '/library/sections/' + l.key + '/all?type=' + (l.type === 'show' ? 2 : 1) + '&sort=' + encodeURIComponent(p.sort || 'addedAt:desc') + '&X-Plex-Container-Start=0&X-Plex-Container-Size=' + PAGE * 4;
    if (p.unwatched) q += '&unwatched=1';
    if (p.genre) q += '&genre=' + encodeURIComponent(p.genre);
    return rowsCall(l.server, q).then(function (j) {
      var all = itemsOf(j, l.server), out = [];
      for (var i = 0; i < all.length; i += COLS) out.push({ title: i ? '' : T('{n} titles', { n: mc(j).totalSize || all.length }), items: all.slice(i, i + COLS) });
      return out;
    });
  }
  function collectionRows(l) {
    return rowsCall(l.server, '/library/sections/' + l.key + '/collections').then(function (j) {
      var all = itemsOf(j, l.server), out = [];
      for (var i = 0; i < all.length; i += COLS) out.push({ title: i ? '' : T('{n} collections', { n: all.length }), items: all.slice(i, i + COLS) });
      return out;
    });
  }
  // Categories: the library's genres, each a row of its titles (read when the row is reached).
  function categoryRows(l) {
    return Plex.call(l.server, '/library/sections/' + l.key + '/genre').then(function (j) {
      return (mc(j).Directory || []).slice(0, 30).map(function (g) { return { title: g.title, genre: g.title, lib: l, items: [], lazy: true }; });
    });
  }
  function playlistRows() {
    var servers = Plex.chosen();
    return Promise.all(servers.map(function (s) { return rowsCall(s.id, '/playlists?playlistType=video').then(function (j) { return itemsOf(j, s.id); }, function () { return []; }); }))
      .then(function (r) { var all = [].concat.apply([], r); return all.length ? [{ title: T('Playlists'), items: all }] : []; });
  }
  // A show, a season, a collection or a playlist opened: its children as rows.
  function childRows(m) {
    var path = m.type === 'collection' ? '/library/collections/' + m.ratingKey + '/children' : m.type === 'playlist' ? '/playlists/' + m.ratingKey + '/items' :
      m.type === 'filter' ? '/library/sections/' + m.sec + '/all?' + m.field + '=' + encodeURIComponent(m.id) : '/library/metadata/' + m.ratingKey + '/children';
    return rowsCall(m.server, path).then(function (j) {
      var all = itemsOf(j, m.server), out = [];
      for (var i = 0; i < all.length; i += COLS) out.push({ title: i ? '' : m.title, items: all.slice(i, i + COLS), wide: /episode/.test((all[0] || {}).type) });
      return out;
    });
  }
  var lastSearch = '', lastHome = [];
  /* Arrange home shelves (Red on Home): the board shared with Movies and shows and My media (arrange.js), moving
     rows and switching them off.  Settings > Plex has the same as a page. */
  function editRows(after) {
    var src = shelfSource();
    if (!src) return U.toast(T('Open the Plex tab\'s Home first.'), 5000);
    if (typeof Arrange === 'undefined') return;
    Arrange.open({ title: T(src.title), rows: src.rows.map(function (r) { return { key: r.key, name: I18n.raw(r.name), off: r.off }; }), save: src.save, reset: src.reset,
      done: after || function () { if (open_) load(); } });
  }
  /* The shelf you're on, from Red or a box remote's Menu ≡ on Home: moved up or down a place, or hidden, without the
     Arrange board (a Fire TV remote has no Red, and moving one shelf there took a dozen presses).  Saved in the same
     order and switches as Arrange; the focus stays on the shelf where it lands. */
  function shelfItems() {
    var r = zone === 'rows' && rows[rowAt], title = r && r.title;
    if (!title || lastHome.indexOf(title) < 0) return [];
    var shown = rows.map(function (x) { return x.title; }).filter(function (x) { return lastHome.indexOf(x) >= 0; }), at = shown.indexOf(title);
    var out = [];
    if (at > 0) out.push({ label: T('Move this shelf up'), sub: I18n.raw(title), action: function () { moveShelf(title, shown[at - 1]); } });
    if (at >= 0 && at < shown.length - 1) out.push({ label: T('Move this shelf down'), sub: I18n.raw(title), action: function () { moveShelf(title, shown[at + 1]); } });
    out.push({ label: T('Hide this shelf'), sub: I18n.raw(title), action: function () { hideShelf(title); } });
    return out;
  }
  // The shelf [title] swapped with the shown shelf [other] in your order (Plex's own order to start from).
  function moveShelf(title, other) {
    var order = lastHome.slice(), a = order.indexOf(title), b = order.indexOf(other);
    if (a < 0 || b < 0) return;
    order[a] = other; order[b] = title;
    Plex.setPref('rowOrder', order);
    var keepCol = colAt[rowAt] || 0;
    load().then(function () {
      var i = rows.findIndex(function (x) { return x.title === title; });
      if (i >= 0) { rowAt = i; colAt = {}; colAt[i] = keepCol; moved(); }
    });
  }
  // The shelf [title] switched off (Arrange or Settings brings it back); Yellow undoes it while the message shows.
  function hideShelf(title) {
    var off = Object.assign({}, Plex.prefs().hiddenRows || {}); off[title] = 1;
    Plex.setPref('hiddenRows', off);
    load();
    U.toast(T('Shelf hidden.  Arrange home shelves brings it back.'), 6000, { kind: 'ok', undo: function () {
      var o = Object.assign({}, Plex.prefs().hiddenRows || {}); delete o[title]; Plex.setPref('hiddenRows', o); load();
    } });
  }
  function searchRows(text) {
    if (!text) return Promise.resolve([]);
    return Promise.all(Plex.chosen().map(function (s) { return rowsCall(s.id, '/hubs/search?query=' + encodeURIComponent(text) + '&limit=20').then(function (j) { return (mc(j).Hub || []).map(function (h) { return { title: h.title, items: itemsOf({ MediaContainer: h }, s.id) }; }); }, function () { return []; }); }))
      .then(function (r) { return [].concat.apply([], r).filter(function (h) { return h.items.length && /movie|show|episode|collection|season/.test(h.items[0].type); }); });
  }

  /* ---------- Search: the box on the left (searchpad.js), the results on the right as you type ---------- */
  var FIND_MIN = 3;
  function searching() { return tabNow().id === 'search' && !stack.length; }
  /* Typed on the box's keys: from the third letter on, the results are read again a moment after the last key;
     fewer letters clear them. */
  function typed(text) {
    lastSearch = String(text || '').trim();
    clearTimeout(findT);
    if (lastSearch.length < FIND_MIN) { loadSeq++; rows = []; rowAt = 0; colAt = {}; pad.suggest([]); empty(T('Type 3 letters or more')); draw(); return; }
    findT = setTimeout(function () { rowAt = 0; colAt = {}; load(); }, 400);
  }
  // A suggestion picked: its title searched, and the focus on the results.
  function picked(sg) {
    if (!sg) return;
    clearTimeout(findT);
    lastSearch = sg.t; pad.setText(sg.t);
    zone = 'rows'; rowAt = 0; colAt = {}; rows = [];
    draw(); load();
  }
  // The TV's own keyboard (and its voice search), for longer words: what it gives is searched.
  function tvKeyboard() {
    var box = typeof Platform !== 'undefined' && !!Platform.box;
    UI.prompt(K.slug === 'jellyfin' ? T('Search Jellyfin') : T('Search Plex'), lastSearch, function (t) { pad.setText(String(t || '').trim()); typed(pad.text()); }, box ? null : T('Press the mic button on your remote and speak, or type.'), false, 'Search');
  }
  /* The suggestions under the box: the movies and shows found, each once, in the order Plex ranked them. */
  function suggestions(list) {
    var seen = {}, out = [];
    list.forEach(function (r) {
      r.items.forEach(function (m) {
        var k = String(m.title || '').toLowerCase();
        if (!k || seen[k] || !/^(movie|show)$/.test(m.type)) return;
        seen[k] = 1;
        out.push({ t: m.title, sub: [m.type === 'movie' ? T('Movie') : T('TV show'), m.year || ''].filter(Boolean).join(' · ') });
      });
    });
    return out;
  }
  // Into the box from the results or the tabs (from the right: the keys' last column).
  function toFind(fromRight) { zone = 'find'; pad.enter(fromRight); moved(); }
  // The remote in the box; at its edges up to the tabs, left to the menu, right into the results.
  function findKeys(a) {
    var out = pad.key(a);
    if (out === 'up' || out === 'back') { zone = 'tabs'; pad.paint(false); moved(); }
    else if (out === 'left') Views.tabBar(restore);
    else if (out === 'right' && rows.length) { zone = 'rows'; pad.paint(false); moved(); }
    return true;
  }
  // The box shown on the Search tab (the results move right of it), with the words searched.
  function drawFind() {
    var on = searching();
    $('viewPlex').classList.toggle('plex-searching', on);
    $('plexFind').classList.toggle('hidden', !on);
    if (!on || !pad) return;
    if (pad.text().trim() !== lastSearch) pad.setText(lastSearch);
    pad.paint(zone === 'find');
  }

  /* ---------- Loading what the current tab shows ---------- */
  function load(quiet) {
    sizeUp();
    if (Object.keys(picCache).length > 1500) picCache = {};
    if (Object.keys(details).length > 600) { details = {}; logos = {}; }   // links to old pictures, let go now and then
    var seq = ++loadSeq, t = tabNow(), top = stack[stack.length - 1], sub = (subList()[subAt] || [])[0];
    var p = top ? childRows(top) : t.id === 'home' ? homeRows() : t.id === 'search' ? searchRows(lastSearch) :
      // Top 10: every service's chart on one page, its movies then its shows, the services in FlixPatrol's order.
      t.id === 'top' ? Promise.resolve([].concat.apply([], K.top.services().map(function (svc) { return K.top.chartRows(svc, function () { if (open_ && tabNow().id === 'top' && !stack.length) load(); }); }))) :
      sub === 'recommended' ? recommendedRows(t.lib) : sub === 'library' ? libraryRows(t.lib) : sub === 'collections' ? collectionRows(t.lib) : sub === 'categories' ? categoryRows(t.lib) : playlistRows();
    if (!rows.length) empty(T('Loading…'));   // reading again over rows already drawn: no "Loading" on top of them
    var kept = quiet ? colAt : {};          // a quiet read (live updates) keeps where you are in each row
    return p.then(function (r) { if (seq !== loadSeq) return; rows = r; rowAt = Math.min(rowAt, Math.max(0, rows.length - 1)); colAt = {};
      Object.keys(kept).forEach(function (k) { if (rows[k]) colAt[k] = Math.min(kept[k], Math.max(0, rows[k].items.length - 1)); }); if (t.id === 'search' && !top) pad.suggest(suggestions(rows));
      empty(rows.length ? '' : t.id === 'search' ? (lastSearch.length < FIND_MIN ? T('Type 3 letters or more') : T('Nothing found for {x}', { x: lastSearch })) : T('Nothing here yet')); draw(); },
      function (e) { if (seq !== loadSeq) return; rows = []; empty(e && e.message || T('Plex did not answer.')); draw(); });
  }
  function empty(text) { var el = $('plexEmpty'); el.textContent = text; el.classList.toggle('hidden', !text); }
  // A category's titles (the phone app reads a category's row this way when it comes into view).
  function genreItems(l, genre) {
    return rowsCall(l.server, '/library/sections/' + l.key + '/all?type=' + (l.type === 'show' ? 2 : 1) + '&genre=' + encodeURIComponent(genre) + '&sort=rating:desc&X-Plex-Container-Start=0&X-Plex-Container-Size=30')
      .then(function (j) { return itemsOf(j, l.server); });
  }
  // A category's row: its titles read when it's first reached.
  function fillLazy(r) {
    if (!r.lazy || r.loading) return;
    r.loading = true;
    rowsCall(r.lib.server, '/library/sections/' + r.lib.key + '/all?type=' + (r.lib.type === 'show' ? 2 : 1) + '&genre=' + encodeURIComponent(r.genre) + '&sort=rating:desc&X-Plex-Container-Start=0&X-Plex-Container-Size=30')
      .then(function (j) { r.items = itemsOf(j, r.lib.server); r.lazy = false; draw(); }, function () { r.loading = false; });
  }

  /* ---------- Drawing ---------- */
  /* draw(): everything, after rows are read.  moved(): after a key press, only what changed (the focus, the
     row's slide, the hero), so moving along a row doesn't rebuild 40 rows of posters and fetch them again. */
  function draw() { drawTabs(); tabsZone = zone; drawFind(); drawRows(); hero(); }
  /* Along a row only the ring and the words change at once; the tabs are drawn again only when they had or get
     the focus, and the backdrop and the details wait for the focus to rest (heroSoon). */
  var tabsZone = '';
  function moved() {
    if (zone !== 'rows' || tabsZone !== 'rows') drawTabs();
    tabsZone = zone;
    if (pad && searching()) pad.paint(zone === 'find');
    paintFocus();
    var m = focused();
    if (m) heroText(m, m);
    if (art) art.dim();   // until the new title's backdrop is in (hero, a moment after the focus rests)
    heroSoon();
  }
  function drawTabs() {
    var tabsEl = $('plexTabs'), subsEl = $('plexSubs'), t = tabNow();
    tabsEl.innerHTML = tabsList.map(function (x, i) { return '<div class="media-tab' + (i === tabAt ? ' on' : '') + '">' + esc(x.label) + '</div>'; }).join('');
    tabsEl.classList.toggle('focus', zone === 'tabs');
    var list = subList(), showSubs = list.length && !stack.length;
    subsEl.classList.toggle('hidden', !showSubs);
    subsEl.innerHTML = showSubs ? list.map(function (x, i) { return '<div class="media-tab' + (i === subAt ? ' on' : '') + '">' + esc(t.id === 'lib' ? T(x[1]) : x[1]) + '</div>'; }).join('') : '';
    subsEl.classList.toggle('focus', zone === 'subs');
  }
  var INSET_W = 126, INSET_H = 189;   // the poster on a wide card, 2:3
  function tileHtml(m, i, r, sel) {
    var wide = r.wide, w = wide ? 400 : TILE, h = wide ? 225 : TH;
    var watched = m.viewCount > 0 && !m.viewOffset, left = m.leafCount && m.viewedLeafCount != null ? m.leafCount - m.viewedLeafCount : 0;
    var prog = m.viewOffset && m.duration ? Math.min(100, Math.round(m.viewOffset / m.duration * 100)) : 0;
    var rank = r.line ? r.line(m) : '';
    /* A wide card shows the title itself: an episode's own picture (Plex's art on an episode is its show's backdrop),
       else the backdrop with the poster over its left side.  Hide spoilers swaps an unwatched episode's picture. */
    var ep = m.type === 'episode', pic0 = ep ? (Plex.epPic(m) || m.thumb || m.art || '') : (m.art || m.thumb || ''), inset = wide && !ep && m.art && m.thumb ? m.thumb : '';
    var name = m.type === 'episode' ? (m.grandparentTitle || m.title) : m.title, sub = rank ? rank : m.type === 'episode' ? 'S' + (m.parentIndex || 0) + ' · E' + (m.index || 0) + '  ' + (m.title || '') : m.type === 'season' ? (m.leafCount ? T('{n} episodes', { n: m.leafCount }) : '') : (m.year || (m.childCount ? T('{n} titles', { n: m.childCount }) : ''));
    return '<div class="media-tile' + (sel ? ' sel' : '') + '" style="left:' + (14 + i * ((wide ? 400 : TILE) + GAP)) + 'px;width:' + w + 'px">' +
      '<div class="media-art" style="width:' + w + 'px;height:' + h + 'px"><img class="media-cover wait' + (inset ? ' media-dim' : '') + '" data-pk="' + esc(m.server) + '" data-pp="' + esc(wide ? pic0 : (m.grandparentThumb && m.type === 'episode' ? m.grandparentThumb : m.thumb || '')) + '" data-w="' + w + '" data-h="' + h + '" alt="">' +
      (inset ? '<img class="media-inset media-cover wait" data-pk="' + esc(m.server) + '" data-pp="' + esc(inset) + '" data-w="' + INSET_W + '" data-h="' + INSET_H + '" alt="">' : '') +
      (left > 0 ? '<span class="media-mark">' + left + '</span>' : watched ? '<span class="media-mark done">✓</span>' : '') +
      Plex.editionTag(m) +
      (/^#\d+/.test(rank) ? '<span class="plex-rank">' + esc(/^#(\d+)/.exec(rank)[1]) + '</span>' : '') +   // a chart's place, big on the poster
      (prog ? '<div class="media-progress"><i style="width:' + prog + '%"></i></div>' : '') + '</div>' +
      '<div class="media-tile-title">' + esc(name) + '</div><div class="media-tile-year">' + esc(sub) + '</div></div>';
  }
  /* The focus ring: one per row, after its tiles, that glides from poster to poster (it moves on the graphics
     chip, where a ring drawn on each poster made the TV paint the poster again for every step of its growing). */
  function ring(w, h) { return '<div class="plex-ring" style="width:' + (w + 14) + 'px;height:' + (h + 14) + 'px"></div>'; }
  /* The rows, built once per read, as shells (a title and an empty track).  Only the rows near the focus have
     their posters in the page (paintFocus fills them as they come near and empties them far away): with every
     row's posters in it the TV spent most of each key press sorting out what to draw. */
  function trackHtml(r) { return r.items.map(function (m, i) { return tileHtml(m, i, r, false); }).join('') + ring(r.wide ? 400 : TILE, r.wide ? 225 : TH); }
  function drawRows() {
    var stage = $('plexStage');
    stage.innerHTML = rows.map(function (r, ri) {
      return '<div class="media-shelf" style="top:' + (ri * ROW_H) + 'px">' +
        '<div class="media-shelf-title"><h2>' + esc(r.title || '') + '</h2>' + (r.note ? '<span class="media-shelf-count">' + esc(r.note) + '</span>' : '') + '</div><div class="media-track"></div></div>';
    }).join('');
    paintFocus();
  }
  /* The focus moved: the old tile loses its ring and the new one gets it, the row slides, rows above the focused
     one fade out (their names and lines peeked over the next row), and pictures load for what's near. */
  function paintFocus() {
    var stage = $('plexStage'), shelves = stage.children;
    stage.style.transform = 'translateY(' + (-Math.max(0, rowAt) * ROW_H) + 'px)';
    var old = stage.querySelector('.media-tile.sel'); if (old) old.classList.remove('sel');
    for (var ri = 0; ri < shelves.length; ri++) {
      var sh = shelves[ri], r = rows[ri], c = colAt[ri] || 0, step = (r && r.wide ? 400 : TILE) + GAP, track = sh.lastChild;
      sh.classList.toggle('active', ri === rowAt && zone === 'rows');
      sh.classList.toggle('gone', ri < rowAt);
      sh.classList.toggle('far', ri < rowAt - 2 || ri > rowAt + 4);   // off the screen: not drawn at all (fewer layers)
      // Posters in for the rows from two above to three below, out again beyond four and five.
      if (ri >= rowAt - 2 && ri <= rowAt + 3 && !sh._built && r) { track.innerHTML = trackHtml(r); sh._built = true; }
      else if ((ri < rowAt - 4 || ri > rowAt + 5) && sh._built) { track.innerHTML = ''; sh._built = false; }
      if (ri < rowAt - 1 || ri > rowAt + 2 || !sh._built) continue;
      track.style.transform = 'translateX(' + (-Math.max(0, c - 2) * step) + 'px)';
      if (ri === rowAt && zone === 'rows' && track.children[c]) track.children[c].classList.add('sel');
      track.lastChild.style.transform = 'translate3d(' + (14 + c * step) + 'px,0,0)';   // the ring glides to it
      pictures(track, c);
    }
    if (rows[rowAt]) fillLazy(rows[rowAt]);
    if (rows[rowAt + 1]) fillLazy(rows[rowAt + 1]);
    preloadLogos();
  }
  // A row's pictures from just left of what shows to a screen ahead, each fetched once (picCache keeps the link).
  var picCache = {};
  function pictures(track, c) {
    var tiles = track.children;
    for (var i = Math.max(0, c - 3); i < Math.min(tiles.length, c + 9); i++) {
      var imgs = tiles[i].querySelectorAll('img[data-pp]');      // a wide card's backdrop and its poster
      for (var j = 0; j < imgs.length; j++) {
        var img = imgs[j];
        if (img._asked) continue;
        img._asked = true;
        (function (img) {
          var k = img.getAttribute('data-pk') + '|' + img.getAttribute('data-pp') + '|' + img.getAttribute('data-w');
          var got = picCache[k] || (picCache[k] = pic(img.getAttribute('data-pk'), img.getAttribute('data-pp'), +img.getAttribute('data-w'), +img.getAttribute('data-h')));
          got.then(function (u) { if (u) { img.onload = function () { img.classList.remove('wait'); }; img.src = u; } });
        })(img);
      }
    }
  }
  function focused() { var r = rows[rowAt]; return r && r.items[colAt[rowAt] || 0]; }
  // The focused title at the top: its name, year, rating, length and summary, its backdrop behind.
  // The hero follows the focus a moment later, so holding ◀ ▶ doesn't fetch a backdrop for every poster passed.
  /* The backdrop waits until the row's slide (220ms) is over: drawing a new full-screen picture is the TV's
     heaviest work, and done during the slide it made the slide stutter. */
  var heroTimer = 0, HERO_WAIT = 300;
  function heroSoon() { clearTimeout(heroTimer); heroTimer = setTimeout(hero, HERO_WAIT); }
  /* The focused title at the top: its logo (or name), year, rating, length and summary, its backdrop on the right
     and blurred behind.  What the row didn't carry is read once (more()) and filled in. */
  function hero() {
    var m = focused(), el = $('plexHero');   // on the tabs too: the row's title in focus, so the top isn't empty
    if (!m) { el.innerHTML = ''; heroKey = ''; art.clear(); return; }
    heroText(m, m);
    more(m).then(function (d) { if (focused() === m) heroText(m, d); });
    art.show(m.server, m.art || m.grandparentArt || m.thumb);
    // The titles either side, and the one below, ahead of time.
    var r = rows[rowAt], c = colAt[rowAt] || 0, below = rows[rowAt + 1];
    [r && r.items[c + 1], r && r.items[c - 1], below && below.items[colAt[rowAt + 1] || 0]].forEach(function (x) { if (x) art.preload(x.server, x.art || x.grandparentArt || x.thumb); });
  }
  /* The words, and the title logo in place of the name.  The name waits unseen until the logo is known (it
     flashed up and then turned into the logo).  Rows are read with each title's pictures, so the logo is usually
     known at once, and the logos of the titles around the focus are fetched ahead (preloadLogos).  The details
     read later only change the facts and the summary, never the logo. */
  var logos = {}, logoImgs = {}, logoCount = 0, heroKey = '';
  function heroText(m, d) {
    var el = $('plexHero'), ep = m.type === 'episode', name = ep ? m.grandparentTitle : m.title, k = m.server + ':' + m.ratingKey;
    if (!(k in logos) && m.Image) logos[k] = logoOf(m);   // the row's own list of pictures
    if (d !== m && !(k in logos)) logos[k] = d.logo || '';
    var facts = [Plex.edition(d) || Plex.edition(m), d.year || m.year, d.contentRating || m.contentRating, (d.duration || m.duration) ? Math.round((d.duration || m.duration) / 60000) + ' ' + T('min') : '', (d.leafCount || m.leafCount) ? T('{n} episodes', { n: d.leafCount || m.leafCount }) : ''].filter(Boolean).join('  ·  ');
    var sum = Plex.spoiler(m) ? '' : d.summary || m.summary || '';   // Hide spoilers: no unwatched episode's story
    if (heroKey !== k) {
      heroKey = k;
      el.innerHTML = '<div class="media-kicker">' + esc(ep ? 'S' + m.parentIndex + ' · E' + m.index + '  ' + (m.title || '') : (rows[rowAt].title || '')) + '</div>' +
        '<div class="media-title unseen" id="' + K.id + 'HeroName">' + esc(name) + '</div><div class="media-facts" id="' + K.id + 'HeroFacts">' + esc(facts) + '</div>' +
        '<div class="media-summary" id="' + K.id + 'HeroSum">' + esc(sum) + '</div>';
    } else { $('plexHeroFacts').textContent = facts; $('plexHeroSum').textContent = sum; }
    if (k in logos) placeLogo(m.server, k, name);
  }
  // The logo in the name's place once it's loaded (at once when it was fetched ahead), or the name when there's none.
  function placeLogo(server, k, name) {
    var t = $('plexHeroName');
    if (!t || t.getAttribute('data-done')) return;
    t.setAttribute('data-done', '1');
    if (!logos[k]) { t.classList.remove('unseen'); return; }
    raw(server, logos[k]).then(function (u) {
      var t2 = $('plexHeroName'); if (!t2 || heroKey !== k) return;
      if (!u) { t2.classList.remove('unseen'); return; }
      var lg = U.el('img', 'media-logo'); lg.alt = name || '';
      lg.onload = function () { if (t2.parentNode) t2.parentNode.replaceChild(lg, t2); };
      lg.onerror = function () { t2.classList.remove('unseen'); };
      lg.src = u;
    });
  }
  // The logos of the titles beside the focus and in the rows above and below, fetched ahead (once each).
  function preloadLogos() {
    var c = colAt[rowAt] || 0, near = [];
    [[rowAt, c - 2, c + 6], [rowAt + 1, (colAt[rowAt + 1] || 0), (colAt[rowAt + 1] || 0) + 3], [rowAt - 1, (colAt[rowAt - 1] || 0), (colAt[rowAt - 1] || 0) + 2]].forEach(function (x) {
      var r = rows[x[0]]; if (!r) return;
      near = near.concat(r.items.slice(Math.max(0, x[1]), x[2] + 1));
    });
    if (logoCount > 300) { logoImgs = {}; logoCount = 0; }
    near.forEach(function (m) {
      var k = m.server + ':' + m.ratingKey;
      if (!(k in logos) && m.Image) logos[k] = logoOf(m);
      if (!logos[k] || logoImgs[k]) return;
      logoImgs[k] = 1; logoCount++;
      raw(m.server, logos[k]).then(function (u) { if (u) { var i = new Image(); i.src = u; logoImgs[k] = i; } });
    });
  }

  /* A box remote without colour buttons (Fire TV, Shield): once, the first time Home shows, where the shelf options are. */
  function shelfTip() {
    if (typeof Keymap === 'undefined' || !Keymap.colors || Keymap.colors() || tabNow().id !== 'home') return;
    var k = 'tivibro.shelfTip.' + K.slug;
    try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch (e) { return; }
    U.toast(T('Menu ≡ on a shelf: move it up or down, hide it, or arrange them all'), 7000);
  }
  /* ---------- Keys ---------- */
  function keys(a) {
    if (a === 'menu') a = 'red';      // a box remote's Menu ≡ (Fire TV, Shield): the options, as Red on an LG remote
    /* Back: out of a collection or a show first; then, from the rows, up to the bar above them (the library's own
       tabs, like Collections, or the top tabs) with the list back at its start; from a bar, the menu. */
    if (zone === 'find') return findKeys(a);
    if (a === 'back') {
      if (stack.length) { pop(); return true; }
      if (zone === 'rows' && searching()) { toFind(false); return true; }
      if (zone === 'rows') { rowAt = 0; colAt = {}; zone = subList().length ? 'subs' : 'tabs'; moved(); return true; }
      Views.tabBar(restore); return true;
    }
    if (zone === 'tabs') return tabKeys(a);
    if (zone === 'subs') return subKeys(a);
    var r = rows[rowAt], c = colAt[rowAt] || 0;
    if (a === 'left') { if (c > 0) { colAt[rowAt] = c - 1; moved(); } else if (searching()) toFind(true); else Views.tabBar(restore); return true; }
    if (a === 'right') { if (r && c < r.items.length - 1) { colAt[rowAt] = c + 1; moved(); } return true; }
    if (a === 'up') { if (rowAt > 0) { rowAt--; colAt[rowAt] = Math.min(colAt[rowAt] || 0, c); } else zone = subList().length && !stack.length ? 'subs' : 'tabs'; moved(); return true; }
    if (a === 'down') { if (rowAt < rows.length - 1) { rowAt++; if (!r || r.title === '' || rows[rowAt].title === '') colAt[rowAt] = Math.min(c, rows[rowAt].items.length - 1); moved(); } return true; }
    if (a === 'ok') { var m = focused(); if (m) openItem(m); else if (searching()) toFind(false); return true; }
    if (a === 'hold') { if (focused()) itemOptions(focused()); else options(); return true; }
    if (a === 'red') { options(); return true; }
    return true;
  }
  function tabKeys(a) {
    if (a === 'left') { if (tabAt > 0) { tabAt--; switched(); } else Views.tabBar(restore); return true; }
    if (a === 'right') { if (tabAt < tabsList.length - 1) { tabAt++; switched(); } return true; }
    if (a === 'down' || a === 'ok') { if (searching()) toFind(false); else { zone = a === 'down' && subList().length ? 'subs' : 'rows'; moved(); } return true; }
    return true;
  }
  function subKeys(a) {
    if (a === 'left') { if (subAt > 0) { subAt--; subSwitched(); } return true; }
    if (a === 'right') { if (subAt < subList().length - 1) { subAt++; subSwitched(); } return true; }
    if (a === 'up') { zone = 'tabs'; moved(); return true; }
    if (a === 'down' || a === 'ok') { zone = 'rows'; moved(); return true; }
    return true;
  }
  function switched() { stack = []; rowAt = 0; colAt = {}; rows = []; subAt = firstSub(); if (zone === 'subs' && !subList().length) zone = 'rows'; prefs.tab = tabNow().id === 'lib' ? tabNow().lib.server + ':' + tabNow().lib.key : tabNow().id; savePrefs(); draw(); load(); }
  function subSwitched() { var l = tabNow().lib; if (l) { libPrefs(l).sub = SUBS[subAt][0]; savePrefs(); } rowAt = 0; colAt = {}; rows = []; draw(); load(); }

  // OK on a title: a show, season, collection or playlist opens in place; a movie or episode opens its page.
  /* Into a collection, a playlist or a person's titles, and back out: the rows and the place you were come back
     as they were (no reading again), and a person opened from a title's page goes back to that page. */
  function push(m) { m._was = { rows: rows, row: rowAt, col: colAt }; stack.push(m); rowAt = 0; colAt = {}; rows = []; }
  function pop() {
    var m = stack.pop(), w = m._was;
    if (w && w.rows.length) { rows = w.rows; rowAt = w.row; colAt = w.col; empty(''); draw(); } else load();
    if (m.page && K.page && K.page.reshow()) return;
    UI.setHandler(keys);
  }
  function openItem(m) {
    if (/^(collection|playlist|filter)$/.test(m.type)) { push(m); load(); return; }
    // An episode plays from where you stopped, as in Plex's apps (Hold OK > Episode details has its page).
    if (m.type === 'episode' && K.page) { K.page.playKey(m.server, String(m.ratingKey), false).catch(function (e) { U.toast(e.message, 6000); }); return; }
    // A movie, a show or a season: its own page, as in Plex.
    if (K.page) K.page.open(m, restore);
  }
  /* A person from a page's Cast and crew: their titles in that title's library, in place on the Plex tab. */
  function openPerson(from, p) {
    var m = { type: 'filter', server: from.server, title: p.tag, ratingKey: '', sec: from.librarySectionID, field: p.kind === 'director' ? 'director' : 'actor', id: p.id };
    if (!m.sec || !m.id) return U.toast(T('Plex has no list of titles for {x}', { x: p.tag }), 5000);
    m.page = true; push(m); zone = 'rows'; UI.setHandler(keys); draw(); load();
  }
  // Red: on Library, how it's sorted and filtered (kept per library); elsewhere, the rows' refresh.
  function options() {
    var t = tabNow(), sub = SUBS[subAt][0], top = stack[stack.length - 1];
    if (top && /^(show|season)$/.test(top.type)) return showOptions(top);
    var top = stack[stack.length - 1];
    if (t.id !== 'lib' || sub !== 'library' || stack.length) return UI.menu(T('Plex'), (top && /^(collection|playlist)$/.test(top.type) ? allRows(top) : []).concat([{ label: T('Refresh'), action: function () { load(); } }]).concat(t.id === 'home' && !stack.length ? shelfItems().concat([{ label: T('Arrange home shelves'), action: function () { editRows(); } }]) : []).concat([sizeItem()]));
    var p = libPrefs(t.lib);
    UI.menu(t.lib.title, [
      { label: T('Sort'), sub: T((SORTS.filter(function (s) { return s[0] === (p.sort || 'addedAt:desc'); })[0] || SORTS[0])[1]), action: function () {
        UI.menu(T('Sort'), SORTS.map(function (s) { return { label: T(s[1]), action: function () { p.sort = s[0]; savePrefs(); rowAt = 0; load(); } }; }));
      } },
      { label: T('Unwatched only'), sub: p.unwatched ? T('On') : T('Off'), action: function () { p.unwatched = !p.unwatched; savePrefs(); rowAt = 0; load(); } },
      { label: T('Genre'), sub: p.genre || T('Any'), action: function () { genres(t.lib, p); } },
      { label: T('Clear filters'), action: function () { delete p.unwatched; delete p.genre; savePrefs(); rowAt = 0; load(); } },
      sizeItem()
    ]);
  }
  // Red > Poster size, as on Movies and shows and My media (Settings > Plex > Browsing too).
  function sizeItem() {
    var names = { large: 'Large (6 to a row)', medium: 'Medium (7 to a row)', small: 'Small (8 to a row)' }, cur = SIZES[Plex.prefs().posterSize] ? Plex.prefs().posterSize : 'large';
    return { label: T('Poster size'), sub: T(names[cur]), action: function () {
      UI.menu(T('Poster size'), ['large', 'medium', 'small'].map(function (k) { return { label: T(names[k]), current: k === cur, action: function () { Plex.setPref('posterSize', k); rowAt = 0; load(); } }; }));
    } };
  }
  function clock(ms) { var t = Math.floor(ms / 1000), h = Math.floor(t / 3600), mm = Math.floor(t % 3600 / 60), x = t % 60; return (h ? h + ':' + (mm < 10 ? '0' : '') : '') + mm + ':' + (x < 10 ? '0' : '') + x; }
  /* Hold OK on a title: what Plex offers for it.  A movie or an episode: Resume, Play from the start, Details,
     Mark watched, Remove from Continue watching, Add to Watchlist (a movie), Go to show and Go to season (an
     episode).  A show or a season: Red's menu for it (Play the next episode, Mark all watched).  A collection or
     a playlist: Open. */
  function itemOptions(m, opts) {
    if (/^(movie|episode)$/.test(m.type) && !m._full) return more(m).then(function (d) { m.guid = m.guid || d.guid; m._full = true; itemOptions(m, opts); }, function () { m._full = true; itemOptions(m, opts); });
    // A title's page opened from here: over the tab (Back returns to it), or, from a page, inside it (opts.open: Back returns to that page).
    var openPage = (opts && opts.open) || function (x) { K.page.open(x, restore); };
    if (m.type === 'episode') return episodeOptions(m, openPage);
    if (/^(show|season)$/.test(m.type)) return showOptions(m);
    if (/^(collection|playlist)$/.test(m.type)) return UI.menu(I18n.raw(m.title), [{ label: T('Open'), action: function () { openItem(m); } }].concat(allRows(m)));
    if (!/^(movie|episode)$/.test(m.type)) return UI.menu(I18n.raw(m.title), [{ label: T('Open'), action: function () { openItem(m); } }]);
    var list = [], watched = m.viewCount > 0 && !m.viewOffset, play = function (fromStart) { return function () { K.page.playKey(m.server, String(m.ratingKey), fromStart).catch(function (e) { U.toast(e.message, 6000); }); }; };
    if (m.viewOffset > 60000) list.push({ label: T('Resume from {x}', { x: clock(m.viewOffset) }), action: play(false) });
    list.push({ label: m.viewOffset > 60000 ? T('Play from the start') : T('Play'), action: play(true) });
    list.push({ label: T('Details'), action: function () { openPage(m); } });
    list.push({ label: watched ? T('Mark not watched') : T('Mark watched'), action: function () { markOne(m, !watched); } });
    if (m.viewOffset) list.push({ label: T('Remove from Continue watching'), action: function () {
      Plex.call(m.server, '/actions/removeFromContinueWatching?ratingKey=' + m.ratingKey, 'put').then(function () { U.toast(T('Removed from Continue watching')); load(); }, function (e) { U.toast(e.message, 6000); });
    } });
    if (m.type === 'movie' && m.guid && K.top && K.slug === 'plex') {
      var on = K.top.onWatch(m);
      list.push({ label: on ? T('Remove from Watchlist') : T('Add to Watchlist'), action: function () { Plex.watch(m.guid, !on).then(function () { K.top.changedWatch(); U.toast(on ? T('Removed from your Watchlist') : T('Added to your Watchlist')); }, function (e) { U.toast(e.message, 6000); }); } });
    }
    if (m.type === 'episode' && m.grandparentRatingKey) list.push({ label: T('Go to show'), action: function () { K.page.open({ ratingKey: m.grandparentRatingKey, type: 'show', title: m.grandparentTitle, server: m.server }, restore); } });
    if (m.type === 'episode' && m.parentRatingKey) list.push({ label: T('Go to season'), action: function () { K.page.open({ ratingKey: m.parentRatingKey, type: 'season', title: m.parentTitle, server: m.server }, restore); } });
    UI.menu(I18n.raw(m.type === 'episode' ? (m.grandparentTitle || '') + '  ·  ' + (m.title || '') : m.title), list);
  }
  /* Hold OK on an episode, as Plex's apps have it: Resume, Play from the start, Play from here (it and the rest of
     its season), its details, all of its season, its show, Mark watched, Mark watched up to here (the season's
     episodes before it too), Remove from Continue watching. */
  function episodeOptions(m, openPage) {
    var list = [], watched = m.viewCount > 0 && !m.viewOffset, play = function (fromStart) { return function () { K.page.playKey(m.server, String(m.ratingKey), fromStart).catch(function (e) { U.toast(e.message, 6000); }); }; };
    var season = function (then) { Plex.call(m.server, '/library/metadata/' + m.parentRatingKey + '/children').then(function (j) { var eps = mc(j).Metadata || [], at = -1; eps.forEach(function (e, i) { if (String(e.ratingKey) === String(m.ratingKey)) at = i; }); then(eps, at); }, function (e) { U.toast(e.message, 6000); }); };
    if (m.viewOffset > 60000) list.push({ label: T('Resume from {x}', { x: clock(m.viewOffset) }), action: play(false) });
    list.push({ label: m.viewOffset > 60000 ? T('Play from the start') : T('Play'), action: play(true) });
    if (m.parentRatingKey) list.push({ label: T('Play from here'), sub: T('Then the rest of the season'), action: function () { season(function (eps, at) { if (at >= 0) K.page.playFrom(m.server, eps, at); }); } });
    list.push({ label: T('Episode details'), action: function () { openPage(m); } });
    if (m.parentRatingKey) list.push({ label: m.parentIndex != null ? T('See all of Season {x}', { x: m.parentIndex }) : T('See the whole season'), action: function () { openPage({ ratingKey: m.parentRatingKey, type: 'season', title: m.parentTitle, server: m.server }); } });
    if (m.grandparentRatingKey) list.push({ label: m.grandparentTitle ? T('Go to {x}', { x: I18n.raw(m.grandparentTitle) }) : T('Go to show'), action: function () { openPage({ ratingKey: m.grandparentRatingKey, type: 'show', title: m.grandparentTitle, server: m.server }); } });
    list.push({ label: watched ? T('Mark not watched') : T('Mark watched'), action: function () { markOne(m, !watched); } });
    if (m.parentRatingKey && m.index > 1) list.push({ label: T('Mark watched up to here'), sub: 'E1 – E' + m.index, action: function () {
      season(function (eps, at) {
        var upto = eps.slice(0, at + 1).filter(function (e) { return !(e.viewCount > 0); });
        Promise.all(upto.map(function (e) { return Plex.call(m.server, '/:/scrobble?identifier=com.plexapp.plugins.library&key=' + e.ratingKey); })).then(function () { U.toast(T('Marked as watched')); load(); if (K.page.refresh) K.page.refresh(); }, function (e) { U.toast(e.message, 6000); });
      });
    } });
    if (m.viewOffset) list.push({ label: T('Remove from Continue watching'), action: function () {
      Plex.call(m.server, '/actions/removeFromContinueWatching?ratingKey=' + m.ratingKey, 'put').then(function () { U.toast(T('Removed from Continue watching')); load(); }, function (e) { U.toast(e.message, 6000); });
    } });
    UI.menu(I18n.raw((m.grandparentTitle ? m.grandparentTitle + '  ·  ' : '') + (m.parentIndex != null ? 'S' + m.parentIndex + ' · E' + m.index + '  ·  ' : '') + (m.title || '')), list);
  }
  // One movie or episode watched or not, on the server.
  function markOne(m, on) {
    Plex.call(m.server, (on ? '/:/scrobble' : '/:/unscrobble') + '?identifier=com.plexapp.plugins.library&key=' + m.ratingKey).then(function () { U.toast(on ? T('Marked as watched') : T('Marked as not watched')); load(); }, function (e) { U.toast(e.message, 6000); });
  }
  /* Red on a show or a season: play the next episode (the one you're in, else the first not watched), or mark it
     all watched or not watched, as Plex does. */
  function showOptions(m) {
    Plex.call(m.server, '/library/metadata/' + m.ratingKey + '/allLeaves').then(function (j) {
      var eps = mc(j).Metadata || [], next = eps.filter(function (e) { return e.viewOffset; })[0] || eps.filter(function (e) { return !e.viewCount; })[0];
      var rows = [];
      if (next) rows.push({ label: T('Play S{x} · E{y}', { x: next.parentIndex, y: next.index }), sub: I18n.raw(next.title || ''), action: function () { K.page.playKey(m.server, String(next.ratingKey), false).catch(function (e) { U.toast(e.message, 6000); }); } });
      if (eps.length > 1) rows.push({ label: T('Shuffle'), action: function () { K.page.playAll(m.server, eps, true); } });
      rows.push({ label: T('Mark all watched'), action: function () { markAll(m, true); } }, { label: T('Mark all not watched'), action: function () { markAll(m, false); } }, { label: T('Refresh'), action: function () { load(); } });
      UI.menu(I18n.raw(m.title), rows);
    }, function (e) { U.toast(e.message, 6000); });
  }
  // Play all and Shuffle for a collection or a playlist: its titles read, then played in order or mixed up.
  function allRows(m) {
    var go = function (shuffle) { return function () { childRows(m).then(function (rs) { K.page.playAll(m.server, [].concat.apply([], rs.map(function (r) { return r.items; })), shuffle); }, function (e) { U.toast(e.message, 6000); }); }; };
    return [{ label: T('Play all'), action: go(false) }, { label: T('Shuffle'), action: go(true) }];
  }
  /* ---------- Live updates ---------- */
  /* While the Plex tab shows (not a title's page, nothing playing), once a minute: each server's libraries' change
     times and the newest thing watched anywhere (Plex's history, readable by the server's owner).  When either moved,
     the rows are read again quietly, where you are kept: a new title or a mark from another app shows up by itself. */
  var liveTimer = 0, liveStamp = '';
  function live() {
    if (liveTimer) return;
    liveStamp = '';
    liveTimer = setInterval(function () {
      var pg = $('plexPage');
      if (!open_ || Views.tab !== K.tab || (pg && !pg.classList.contains('hidden')) || Views.mode === 'vod' || document.hidden) return;
      stampNow().then(function (s) {
        var was = liveStamp; liveStamp = s;
        if (was && s !== was && open_ && tabNow().id !== 'search') { Log.info(K.slug, 'Something changed on the server: rows read again'); load(true); }
      });
    }, 60000);
  }
  // What changes when the libraries or watched marks change, on every server picked, as one string.
  function stampNow() {
    return Promise.all(Plex.chosen().map(function (s) {
      var libs = Plex.call(s.id, '/library/sections').then(function (j) { return ((j.MediaContainer || {}).Directory || []).map(function (d) { return d.key + ':' + (d.updatedAt || 0) + ':' + (d.contentChangedAt || 0); }).join(','); }, function () { return ''; });
      var seen = Plex.call(s.id, '/status/sessions/history/all?sort=viewedAt:desc&X-Plex-Container-Start=0&X-Plex-Container-Size=1').then(function (j) { var h = ((j.MediaContainer || {}).Metadata || [])[0]; return h ? h.ratingKey + '@' + h.viewedAt : ''; }, function () { return ''; });
      return Promise.all([libs, seen]).then(function (x) { return s.id + '=' + x.join('|'); });
    })).then(function (l) { return l.join(';'); });
  }
  function markAll(m, on) {
    Plex.call(m.server, (on ? '/:/scrobble' : '/:/unscrobble') + '?identifier=com.plexapp.plugins.library&key=' + m.ratingKey).then(function () { U.toast(on ? T('Marked as watched') : T('Marked as not watched')); load(); }, function (e) { U.toast(e.message, 6000); });
  }
  function genres(l, p) {
    Plex.call(l.server, '/library/sections/' + l.key + '/genre').then(function (j) {
      UI.menu(T('Genre'), [{ label: T('Any'), action: function () { delete p.genre; savePrefs(); rowAt = 0; load(); } }].concat((mc(j).Directory || []).map(function (g) {
        return { label: I18n.raw(g.title), action: function () { p.genre = g.title; savePrefs(); rowAt = 0; load(); } };
      })));
    }, function (e) { U.toast(e.message, 6000); });
  }

  function restore() { UI.setHandler(keys); }
  // Opened from the menu: where you were last (the tab), from the top.
  function open() {
    // A title's page left open when another screen was picked from the side menu: the tab starts without it.
    if (K.page && K.page.close) K.page.close();
    build(); open_ = true; makeTabs();
    if (typeof Log !== 'undefined') Log.state(K.slug, 'browsing ' + K.name);   // a report sent from here says Plex (or Jellyfin)
    if (prefs.tab) tabsList.forEach(function (x, i) { if ((x.id === 'lib' ? x.lib.server + ':' + x.lib.key : x.id) === prefs.tab) tabAt = i; });
    if (tabNow().id === 'search' && !lastSearch) tabAt = 0;      // an empty Search opens on Home
    subAt = firstSub();
    zone = 'rows'; stack = []; rowAt = 0; colAt = {};
    UI.setHandler(keys); draw(); load(); live();
    setTimeout(shelfTip, 2500);
  }
  // Back from a title or from watching: the same place, the rows read again (watched marks, Continue watching).
  function resume() {
    if (!open_) return open();
    live();
    // Search with nothing searched (a title played from the phone's search) is a blank page: Home instead.
    if (tabNow().id === 'search' && !lastSearch && !stack.length) { tabAt = 0; zone = 'rows'; UI.setHandler(keys); switched(); return; }
    UI.setHandler(keys); draw(); load();
  }
  // Off the Plex tab: a report sent now isn't about Plex, unless a Plex title is still playing.
  function leave() { open_ = false; loadSeq++; clearInterval(liveTimer); liveTimer = 0; if (K.page && K.page.quiet) K.page.quiet(); if (typeof Log !== 'undefined' && !(Views.vod && Views.vod.meta && Views.vod.meta.plex && PlexKit.of(Views.vod.meta) === K)) Log.state(K.slug, ''); }

  // A collection (or a show's seasons) from elsewhere: from a title's page it goes on top, so Back returns there.
  function openShow(m) { if (!m.page) stack = []; push(m); zone = 'rows'; UI.setHandler(keys); draw(); load(); }

  // Settings changed the poster size: the rows again, at the new size, when the Plex tab is open.
  function resized() { if (open_) load(true); }
  var api = { shelfSource: shelfSource, readHome: readHome, resized: resized, ring: ring, logoOf: logoOf, open: open, resume: resume, leave: leave, picture: pic, file: raw, details: more, openShow: openShow, openPerson: openPerson, itemOptions: itemOptions, editRows: editRows, read: { home: homeRows, children: childRows, search: searchRows, recommended: recommendedRows, collections: collectionRows, categories: categoryRows, genre: genreItems, playlists: playlistRows, libPrefs: libPrefs, SUBS: SUBS }, homeTitles: function () { return lastHome; }, _test: { stamp: stampNow, zone: function () { return zone + ':' + rowAt + ':' + (colAt[rowAt] || 0) + '/' + (rows[rowAt] ? rows[rowAt].items.length : -1); }, more: more, tab: function (i) { tabAt = i; switched(); }, home: function () { tabAt = 0; switched(); }, tabs: function () { return tabsList; }, rows: function () { return rows; }, keys: keys, focused: focused } };
  K.view = api;
  return api;
}
var PlexView = makePlexView(PlexKit.plex), JellyView = makePlexView(PlexKit.jellyfin);
