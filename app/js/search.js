/* Search across channel names and every programme the guide has loaded, now and to come.
   find() is shared with the watchlist (watch.js). */
var Search = (function () {
  'use strict';
  var $ = U.$, L = Library;
  var input, vl, chipBox, zone = 'input', built = false, filter = 'all';
  /* Results as rows of cards (Settings > Appearance > Search, discussion #438): searchrows.js draws them in rowsEl and
     sr moves around them; the list (vl) still holds the same results underneath, so picking and coming back work
     the same either way.  sr is null while the list shows (nothing typed, nothing found, or the setting off). */
  var listEl, rowsEl, sr = null;
  function rowsOn() { return !!(Store.settings && Store.settings.searchRows) && typeof SearchRows !== 'undefined'; }
  var ALL_FILTERS = [['all', 'Everything'], ['now', 'On now'], ['later', 'Coming up'], ['replay', 'Replays'], ['channels', 'Channels'], ['movies', 'Movies'], ['shows', 'Shows']];
  /* What Search looks through (Settings > Appearance > Search, discussion #277): channels and the guide, movies, shows.
     The filters for what's off are left out. */
  function on(kind) { var s = Store.settings || {}; return kind === 'live' ? s.searchLive !== false : kind === 'movie' ? s.searchMovies !== false : s.searchShows !== false; }
  function filters() {
    return ALL_FILTERS.filter(function (f) {
      if (f[0] === 'movies') return on('movie');
      if (f[0] === 'shows') return on('series');
      if (f[0] === 'all') return true;
      return on('live');
    });
  }
  var FILTERS = filters();

  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  // Whole words for the watchlist ("Cars" is not "Oscars"), anywhere for typed searches.
  function matcher(q, word) {
    q = String(q || '').trim().toLowerCase();
    if (!word) return function (t) { return t.toLowerCase().indexOf(q) >= 0; };
    var rx = new RegExp('(^|[^a-z0-9À-￿])' + esc(q) + '($|[^a-z0-9À-￿])', 'i');
    return function (t) { return rx.test(t); };
  }
  /* In the lists somewhere: its group shown, or in one of your groups (Library.shownAnywhere), and not
     behind the parental lock.  An adult channel (its name or group says so) whose own group is hidden stays
     out even with Show hidden on: hiding the Adult group in Cleanup takes it out of Search too. */
  var ADULT = typeof Filter !== 'undefined' && Filter.ADULT ? Filter.ADULT : /\b(?:adults?(?!\s*swim)|xxx+|porn\w*)\b|(?:^|[^\w])18\s*\+/i;
  function adult(c) { return !!(c.adult || ADULT.test(c.n || '') || ADULT.test(L.groupName(c.g) || '')); }
  function visible(c) {
    if (!c || !L.shownAnywhere(c)) return false;
    if (L.mixed && !L.mixed(c, 'search')) return false;          // a playlist not mixed into Search
    if (typeof Parental !== 'undefined' && Parental.blockedOk && !Parental.blockedOk(c)) return false;
    if (Store.settings.showHidden && adult(c) && Store.edits.hiddenGroups[c.g]) return false;
    return true;
  }
  // Yours: a Favorite or in one of your groups.  Ahead of the same programme on channels you never watch.
  var mineSet = null, mineAt = 0;
  function mine(c) {
    if (!mineSet || Date.now() - mineAt > 5000) {
      mineSet = {}; mineAt = Date.now();
      (Store.edits.custom || []).forEach(function (g) { (g.items || []).forEach(function (k) { mineSet[k] = 1; }); });
    }
    return !!(c && (mineSet[c.k] || L.isFav(c.k)));
  }

  /* Programmes whose title matches q: [{ c, p }], one per programme even when several channels
     carry it (the HD and SD copies share a start time; East and West do not), on now first, then
     soonest first, then replays newest first.  opts: word, from, to (ms), limit. */
  function find(q, opts) {
    opts = opts || {};
    var test = matcher(q, opts.word), now = Date.now(), out = [], seen = {};
    var all = (L.mixList ? L.mixList('search') : L.data.channels), byEpg = {};
    if (Epg.xml) for (var i = 0; i < all.length; i++) { var id = Epg.epgId(all[i]); if (id && (!byEpg[id] || (!visible(byEpg[id]) && visible(all[i])))) byEpg[id] = all[i]; }   // one in the lists, if any
    function take(c, p) {
      if (!c || !visible(c) || !p.t) return;
      if (p.e <= now && !c.arch) return;          // past without catch-up is not watchable
      if (opts.from && p.s < opts.from) return;
      if (opts.to && p.s > opts.to) return;
      var key = p.t.toLowerCase() + '|' + p.s, had = seen[key];
      if (had) { if (L.isFav(c.k) && !L.isFav(had.c.k)) had.c = c; return; }    // a Favorite carries it best
      seen[key] = { c: c, p: p };
      out.push(seen[key]);
    }
    Epg.search(test, 4000).forEach(function (r) {
      var c = L.find(r.key) || byEpg[r.key];
      take(c, r.p);
    });
    // Event channels (pay-per-view, league passes): the event in the channel name is the programme.
    if (Events.groupOnAny ? Events.groupOnAny() : Events.groupOn()) L.channels(L.EVENTS).forEach(function (c) {
      var ev = Events.of(c);
      if (ev && test(ev.title)) take(c, { s: ev.start, e: ev.end, t: ev.title, ev: 1 });
    });
    // On now first, then soonest, then replays newest first.  opts.mine (Search): your channels ahead within
    // each, so a long list ("Family Feud" airs on dozens of channels) keeps the one on BET when it's cut short.
    var rank = function (x) { return x.p.s <= now && x.p.e > now ? 0 : x.p.s > now ? 1 : 2; };
    out.sort(function (a, b) { var d = rank(a) - rank(b); return d || (opts.mine ? mine(b.c) - mine(a.c) : 0) || (rank(a) === 2 ? b.p.s - a.p.s : a.p.s - b.p.s); });
    return opts.limit ? out.slice(0, opts.limit) : out;
  }

  /* What the provider's own channel name says beyond the name TiviBro shows: the game or show that
     providers write into names ("BIG10 10: Michigan vs Ohio State 12:00 PM").  Empty when the raw
     name only adds a country, a quality tag or a number. */
  var TAGS = /^(us|usa|uk|ca|au|de|fr|es|it|hd|fhd|uhd|sd|4k|hevc|h265|raw|live|backup|east|west|ppv|vip|plus|tv|the|and)$/;
  function extra(c) {
    if (!c || !c.n) return '';
    var shown = {}, raw = String(c.n);
    L.name(c).toLowerCase().split(/[^a-z0-9]+/).forEach(function (w) { if (w) shown[w] = 1; });
    var more = raw.toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length >= 3 && !shown[w] && !TAGS.test(w) && !/^\d+$/.test(w); });
    if (!more.length) return '';
    var m = /\s*[:|\u2013\u2014]\s*(.{3,})$|\s+-\s+(.{3,})$/.exec(raw);
    return (m ? m[1] || m[2] : raw).replace(/\s+/g, ' ').trim();
  }

  function hasReminder(c, p) { return Store.edits.reminders.some(function (x) { return x.k === c.k && x.s === p.s; }); }

  /* Draws one Search result row: logo or poster, name, what it is and when, and its tag (Channel, On now, Movie,
     Show). */
  function render(row, it) {
    if (!row._n) {
      row._img = U.el('img', 'logo'); row._img.onerror = function () { if (Net.retryImage(this)) return; this.style.visibility = 'hidden'; if (row._v) VodTitles.failed(row._src, row._v, row._vk); };
      var box = U.el('div', 'txt'); row._n = U.el('span', 'name'); row._s = U.el('span', 'sub');
      box.appendChild(row._n); box.appendChild(row._s);
      row._t = U.el('span', 'tag');
      row.appendChild(row._img); row.appendChild(box); row.appendChild(row._t);
    }
    // A heading over a part of the results (On now, Channels, ...): never focused (vlist.js steps over it).
    row.classList.toggle('ghead', !!it.head);
    if (row._bar) row._bar.style.display = 'none';
    row._v = it.v || null; row._vk = it.vkind; row._src = '';
    if (it.head) { row._img.style.visibility = 'hidden'; row._n.textContent = it.head; row._s.textContent = ''; row._t.textContent = it.count || ''; return; }
    if (it.hist) { row._img.style.visibility = 'hidden'; row._n.textContent = it.hist; row._s.textContent = I18n.t('Recent search'); row._t.textContent = ''; return; }
    if (it.v) {
      var v = it.v, img = VodTitles.cover(v, it.vkind);
      row._img.style.visibility = img ? '' : 'hidden';
      row._src = img;
      if (img && row._img.getAttribute('src') !== img) row._img.src = img;
      row._n.textContent = VodTitles.shown(v, it.vkind);
      var rt = Math.round(parseFloat(v.rating) * 10) / 10;
      // Its category too, so versions of one film (4K, dubbed, another edition) can be told apart (discussion #36).
      row._s.textContent = [v.year, rt > 0 ? '★ ' + rt : '', v.q, Vod.catName(v, it.vkind)].filter(Boolean).join('   ');
      row._t.textContent = it.vkind === 'series' ? I18n.t('show') : I18n.t('movie');
      return;
    }
    var c = it.c, lg = c.logo || Epg.icon(Epg.epgId(c));
    row._img.style.visibility = lg ? '' : 'hidden';
    if (lg && row._img.getAttribute('src') !== lg) row._img.src = lg;
    if (it.raw) {
      row._n.textContent = it.raw;
      row._s.textContent = L.name(c) + '   ' + L.groupName(c.g);
      row._t.textContent = I18n.t('in the name');
    } else if (it.p) {
      var now = Date.now(), p = it.p;
      row._n.textContent = p.t;
      row._s.textContent = U.day(p.s) + ' ' + U.hhmm(p.s) + '   ' + L.name(c) + (it.inDesc ? '   ·   ' + it.inDesc : '');
      row._t.textContent = I18n.t(p.s <= now && p.e > now ? 'on now' : p.e <= now ? 'replay' : hasReminder(c, p) ? 'reminder set' : 'upcoming');
      // On now: how far along it is, and the minutes left.
      if (p.s <= now && p.e > now && p.e > p.s) {
        if (!row._bar) { row._bar = U.el('i', 'sbar'); row._bar.appendChild(U.el('i')); row._s.parentNode.appendChild(row._bar); }
        row._bar.style.display = ''; row._bar.firstChild.style.width = Math.round(100 * (now - p.s) / (p.e - p.s)) + '%';
        row._s.textContent += '   ·   ' + I18n.t('{n} min left', { n: Math.max(1, Math.round((p.e - now) / 60000)) });
      }
    } else {
      row._n.textContent = L.name(c);
      row._s.textContent = L.groupName(c.g);
      row._t.textContent = I18n.t('channel');
    }
  }

  // The filter chips, for what Search looks through now (drawn again when Settings changes it).
  function chips() {
    FILTERS = filters();
    if (!FILTERS.some(function (f) { return f[0] === filter; })) filter = 'all';
    chipBox.innerHTML = '';
    FILTERS.forEach(function (f) {
      var b = U.el('span', 'schip', I18n.t(f[1])); b.setAttribute('data-f', f[0]); b.appendChild(U.el('small', 'sc'));
      b.addEventListener('click', function () { zone = 'chips'; setFilter(f[0]); paint(); });
      chipBox.appendChild(b);
    });
  }
  // Draws Search once: the box to type in, the filter chips, the results' list and the place for their rows of cards.
  function build() {
    var v = $('viewSearch');
    v.innerHTML = '';
    var wrap = U.el('div', 'search-wrap');
    input = U.el('input', 'search-input');
    input.type = 'text'; input.placeholder = I18n.t('Channel, movie, show, team or name'); input.spellcheck = false;
    wrap.appendChild(input);
    // Voice: on an LG TV the remote's mic button types into this box; on a box its mic button (or OK, then the
    // keyboard's mic) does, when the box has a speech recogniser.
    var box = typeof Platform !== 'undefined' && !!Platform.box;
    if (!box || (Platform.canListen && Platform.canListen())) wrap.appendChild(U.el('div', 'search-voice', I18n.t('Press the mic button on your remote to search by voice.')));
    chipBox = U.el('div', 'search-chips');
    chips();
    wrap.appendChild(chipBox);
    var list = listEl = U.el('div', 'vlist search-list');
    wrap.appendChild(list);
    rowsEl = U.el('div', 'search-rows hidden');
    wrap.appendChild(rowsEl);
    v.appendChild(wrap);
    vl = new VList(list, { render: render, empty: 'Type a channel, a programme, a movie or show, an actor or a team.', visible: 9,
      onHover: function () { if (zone !== 'list') { zone = 'list'; paint(); } }, onClick: function () { UI.press('ok'); } });
    input.addEventListener('input', function () { picked = -1; });
    input.addEventListener('input', U.debounce(run, 300));
    // A title or poster in the viewer's language came in, or a poster didn't load: the results are drawn again where they are.
    VodTitles.onChange(function () { if (Views.tab === 'search' && !Views.full) { if (sr) sr.refresh(); else vl.refresh(); } });
    built = true;
  }

  /* Before anything is typed: your past searches, then what's on now on your Favorites (up to 8), so there is
     something to pick straight away. */
  function history() {
    var h = Store.settings.searchHistory || [], items = h.map(function (x) { return { hist: x }; });
    if (on('live')) {
      var favs = L.FAV ? L.channels(L.FAV) : [], n = 0;
      for (var i = 0; i < favs.length && n < 8; i++) {
        var c = favs[i], nn = visible(c) ? Epg.nowNext(c) : null;
        if (nn && nn.now && !nn.now.up && !nn.now.ended) { items.push({ c: c, p: nn.now }); n++; }
      }
    }
    vl.empty = 'Type a channel, a programme, a movie or show, an actor or a team.';
    show(items, 0, false);
  }
  /* The results in the list, or as rows of cards when Settings asks for them (asRows: typed results, not the past
     searches before anything is typed).  keep: the item to keep the focus on. */
  function show(items, sel, asRows, keep) {
    vl.setItems(items, sel);
    var rows = asRows && rowsOn() && items.some(function (it) { return !it.head && !it.hist; });
    sr = rows ? SearchRows.make(rowsEl, items, { describe: describe, failed: function (it, url) { if (it.v) VodTitles.failed(url, it.v, it.vkind); }, keep: keep, title: filterName(), onClick: function (it) { zone = 'list'; paint(); activate(it); } }) : null;
    if (!rows && rowsEl) rowsEl.innerHTML = '';
    rowsEl.classList.toggle('hidden', !rows);
    listEl.classList.toggle('hidden', !!rows);
    if (sr) sr.setActive(zone === 'list');
  }
  function filterName() { var f = FILTERS.filter(function (x) { return x[0] === filter; })[0]; return f ? I18n.t(f[1]) : ''; }
  // The focused result, in the rows or the list.
  function current() { return sr ? sr.current() : vl.current(); }
  /* How a result looks as a card (searchrows.js): a movie's or show's poster, else the channel's logo; its title, and
     under it the year and rating, when it's on and where, or what's on the channel now; a tag in the corner. */
  function describe(it) {
    var now = Date.now();
    if (it.v) {
      var v = it.v, rt = Math.round(parseFloat(v.rating) * 10) / 10;
      return { pic: VodTitles.cover(v, it.vkind), title: VodTitles.shown(v, it.vkind), sub: [v.year, rt > 0 ? '★ ' + rt : ''].filter(Boolean).join(' · '), tag: v.q || '' };
    }
    var c = it.c, lg = c.logo || Epg.icon(Epg.epgId(c)) || '';
    if (it.raw) return { pic: lg, title: it.raw, sub: L.name(c), tag: I18n.t('in the name') };
    if (it.p) {
      var p = it.p, on = p.s <= now && p.e > now;
      return { pic: lg, title: p.t, sub: (on ? I18n.t('{n} min left', { n: Math.max(1, Math.round((p.e - now) / 60000)) }) : U.day(p.s) + ' ' + U.hhmm(p.s)) + ' · ' + L.name(c),
        tag: I18n.t(on ? 'on now' : p.e <= now ? 'replay' : hasReminder(c, p) ? 'reminder set' : 'upcoming'), live: on, prog: on && p.e > p.s ? Math.round(100 * (now - p.s) / (p.e - p.s)) : 0 };
    }
    var nn = Epg.nowNext ? Epg.nowNext(c) : null, nw = nn && nn.now && !nn.now.up && !nn.now.ended ? nn.now : null;
    return { pic: lg, title: L.name(c), sub: nw ? nw.t : L.groupName(c.g) };
  }

  function setFilter(f) { filter = f; paintChips(); if (input.value.trim().length >= 2) run(); }

  /* How well a title matches what was typed: 0 the whole title (a year or 4K after it doesn't count),
     1 it starts with it, 2 a word starts with it, 3 somewhere inside. */
  function quality(name, q, word) {
    var n = String(name || '').toLowerCase().trim(), at = n.indexOf(q);
    if (at < 0) return -1;
    var core = n.replace(/(\s*(\(\d{4}\)|\[\d{4}\]|\d{4}|4k|uhd|hd))+\s*$/, '').replace(/^(the|a|an)\s+/, '');
    if (core === q || n === q) return 0;
    if (at === 0 || core.indexOf(q) === 0) return 1;
    return word.test(n) ? 2 : 3;
  }
  /* Everything, ranked by how well each title matches, then by what you most likely want: something on
     now, a movie or show you can start, a channel, something coming up, a channel whose provider name
     carries it, a replay.  So "batman" shows Batman films before "24/7 Batman" channels, and "CNN"
     still shows the channel first. */
  var TYPE = { now: 0, vod: 1, channel: 2, later: 3, inname: 4, replay: 5 };
  var remoteVod = { q: null, items: [] }, vodTimer = null;
  /* One search through the helper at a time (issue #132): the first one can take a minute while the helper
     downloads a big list, and asking again with every letter only piled up.  The newest words wait their turn. */
  var vodBusy = false, vodNext = null;
  function askVod(q) {
    clearTimeout(vodTimer);
    vodTimer = setTimeout(function () {
      if (vodBusy) { vodNext = q; return; }
      vodBusy = true;
      var key = Vod.searchKey ? Vod.searchKey() : '';
      Vod.findRemote(q).then(function (items) {
        vodBusy = false;
        remoteVod = { q: q, key: key, items: items };
        if (input.value.trim().toLowerCase() === q) run();
        var next = vodNext; vodNext = null;
        if (next && next !== q && input.value.trim().toLowerCase() === next) askVod(next);
      });
    }, 350);
  }
  // The helper's or portal's matches are for these words and for the lists and playlists as they are now (PR #328).
  function fresh(remote, q) { return remote.q === q && (!Vod.searchKey || remote.key === Vod.searchKey()); }
  /* The movies and shows a search looks through: the lists loaded here, and what the helper (a TV short of memory)
     or a big portal's own search found for these words a moment later.  The helper searches only the lists not
     loaded (Vod.findRemote), so the loaded ones are searched here too: shows opened once stay in Search. */
  function vodPool(q, lean, portal, remote) {
    var pool = Vod.allItems();
    if ((lean || portal) && fresh(remote, q)) {
      var seen = {}; pool.forEach(function (x) { seen[x.kind + ':' + x.it.id] = 1; });
      pool = pool.concat(remote.items.filter(function (x) { return !seen[x.kind + ':' + x.it.id]; }));
    }
    return pool;
  }
  /* Search as you type: channels, programmes on now and later, movies and shows, each scored by how well it matches,
     the best first. */
  function run() {
    var q = input.value.trim().toLowerCase();
    if (q.length < 2) return history();
    var now = Date.now(), word = new RegExp('(^|[^a-z0-9À-￿])' + esc(q), 'i'), cand = [], n = 0;
    function add(item, title, type, sub) {
      var m = quality(title, q, word);
      if (m < 0) m = 3;                         // matched on the provider's name or a cleaned word: weakest
      /* b: the title exactly, or something on now on one of your channels with the words in its title
         ("Celebrity Family Feud" on BET right now, for "family feud"); then the rest that has the words; then
         a match inside a word. */
      var own = item.c && mine(item.c) ? 0 : 1;
      var b = m === 0 || (type === 'now' && m <= 2 && !own) ? 0 : m <= 2 ? 1 : 2;
      cand.push({ it: item, b: b, m: m, t: TYPE[type], own: own, sub: sub || 0, i: n++ });
    }
    /* Channels by the name shown, then channels whose provider name carries what you typed (a game in
       "BIG10 10: Michigan vs Ohio State"): those show that text, and its time when the name has one,
       so it is clear why they matched. */
    var seenEv = {}, nCh = 0, nIn = 0;
    if ((filter === 'all' || filter === 'channels') && on('live')) {
      var all = (L.mixList ? L.mixList('search') : L.data.channels);
      for (var i = 0; i < all.length && nCh + nIn < 300; i++) {
        var c = all[i];
        if (!visible(c)) continue;                // hidden groups (Adult), hidden channels, the parental lock
        var nm = L.name(c);
        if (nm.toLowerCase().indexOf(q) >= 0) { if (nCh < 150) { nCh++; add({ c: c }, nm, 'channel'); } continue; }
        if (c.n.toLowerCase().indexOf(q) < 0) continue;
        var ev = Events.of(c), x = extra(c);
        nIn++;
        if (ev && ev.title && ev.start) {
          seenEv[ev.title.toLowerCase() + '|' + ev.start] = 1;
          add({ c: c, p: { s: ev.start, e: ev.end, t: ev.title, ev: 1 } }, ev.title, ev.start <= now && ev.end > now ? 'now' : 'inname', ev.start);
        } else add({ c: c, raw: x || c.n }, x || c.n, 'inname');
      }
    }
    var vodOnly = filter === 'movies' || filter === 'shows';
    if (filter !== 'channels' && !vodOnly && on('live')) {
      find(q, { mine: true }).slice(0, 600).forEach(function (r) {
        if (r.p.ev && seenEv[r.p.t.toLowerCase() + '|' + r.p.s]) return;
        var p = r.p, on = p.s <= now && p.e > now;
        if (filter === 'now' && !on) return;
        if (filter === 'later' && p.s <= now) return;
        if (filter === 'replay' && p.e > now) return;
        add(r, p.t, on ? 'now' : p.s > now ? 'later' : 'replay', p.e <= now ? -p.s : p.s);
      });
    }
    // Movies, shows or both: what the filter asks for, of what Search looks through.
    var kinds = { movie: on('movie') && filter !== 'shows', series: on('series') && filter !== 'movies' };
    if ((filter === 'all' || vodOnly) && (kinds.movie || kinds.series)) {
      var vs = [];
      // A TV short of memory: the helper searches the lists not loaded yet (its matches arrive a moment later).
      var lean = Vod.lean && Vod.lean(), portal = !lean && Vod.portalSearch && Vod.portalSearch();
      if ((lean || portal) && !fresh(remoteVod, q)) askVod(q);
      vodPool(q, lean, portal, remoteVod).forEach(function (x) {
        if (!kinds[x.kind]) return;
        var t = x.it.name || '', m = quality(t, q, word);
        // Its title in the viewer's language as well (vodtitles.js): the closer of the two.
        var own = VodTitles.of(x.it, x.kind), m2 = own === t ? -1 : quality(own, q, word);
        if (m2 >= 0 && (m < 0 || m2 < m)) { t = own; m = m2; }
        if (m >= 0) vs.push({ x: x, m: m, len: t.length, t: t });
      });
      // The best 200: closest match, then the shortest title (the film itself before its sequels and specials).
      vs.sort(function (a, b) { return a.m - b.m || a.len - b.len; });
      vs.slice(0, 200).forEach(function (v) { add({ v: v.x.it, vkind: v.x.kind }, v.t, 'vod', v.len); });
    }
    cand.sort(function (a, b) { return a.b - b.b || a.t - b.t || a.own - b.own || a.m - b.m || a.sub - b.sub || a.i - b.i; });
    var out = cand.slice(0, 500).map(function (x) { return x.it; });
    if (filter === 'all') { counts = countOf(out, now); out = grouped(out, now); } else if (countsQ !== q) counts = null;
    countsQ = q; paintChips();
    var vst = Vod.searchState;
    vl.empty = filter === 'channels' ? 'No channel has that name.' :
      vodOnly ? (vst === 'loading' ? 'Loading your movies and shows…' : vst === 'none' ? 'This provider has no movies or shows.' : filter === 'shows' ? 'No show has that name.' : 'No movie has that name.') :
      (Epg.xml ? 'Nothing found.  Programmes are searchable once the guide has loaded them.' : 'Nothing found.  Programmes are searchable once the guide has loaded them (add an XMLTV guide in Settings > Guide to search every channel).');
    show(out, 0, true);
    if (zone === 'list' && !out.length) { zone = 'chips'; paint(); }
    if (filter !== 'channels' && !vodOnly && on('live')) inDescriptions(q, out);
  }
  // Which part of the results an item goes under: on now, a channel, coming up, a movie or show, or a replay.
  function partOf(it, now, split) {
    if (it.v) return split ? (it.vkind === 'series' ? 'shows' : 'movies') : 'vod';
    if (it.p) return it.p.s <= now && it.p.e > now ? 'now' : it.p.s > now ? 'later' : 'replay';
    return 'channels';
  }
  var PART_NAME = { now: 'On now', channels: 'Channels', later: 'Coming up', vod: 'Movies and shows', movies: 'Movies', shows: 'Shows', replay: 'Replays' };
  var PART_ORDER = ['now', 'channels', 'later', 'vod', 'movies', 'shows', 'replay'];
  // How many results each filter chip has, from an Everything search.
  var counts = null, countsQ = '';
  function countOf(out, now) {
    var n = { all: out.length, now: 0, later: 0, replay: 0, channels: 0, movies: 0, shows: 0 };
    out.forEach(function (it) { var p = partOf(it, now); if (p === 'vod') n[it.vkind === 'series' ? 'shows' : 'movies']++; else n[p]++; });
    return n;
  }
  /* Everything's results in parts, each under a heading: the parts in the order of their best match (an exact title
     still comes first), then On now, Channels, Coming up, Movies and shows, Replays; within a part, the order as
     ranked.  Only when there is more than one part.  As rows of cards, movies and shows each get their own. */
  function grouped(out, now) {
    var parts = {}, first = {}, split = rowsOn();
    out.forEach(function (it, i) { var p = partOf(it, now, split); if (!parts[p]) { parts[p] = []; first[p] = i; } parts[p].push(it); });
    var keys = Object.keys(parts);
    if (keys.length < 2) return out;
    keys.sort(function (a, b) { return Math.min(first[a], 6) - Math.min(first[b], 6) || PART_ORDER.indexOf(a) - PART_ORDER.indexOf(b); });
    var res = [];
    keys.forEach(function (k) { res.push({ head: I18n.t(PART_NAME[k]), count: String(parts[k].length) }); res = res.concat(parts[k]); });
    return res;
  }
  /* Then programmes that have it only in their description (a local station's "NFL Football" says
     "Minnesota Vikings at Detroit Lions" there).  Found a moment later, and added after the rest. */
  var descGen = 0;
  /* Search in guide descriptions too (after the titles): adds programmes whose description has the words, below the
     other results. */
  function inDescriptions(q, shown) {
    var gen = ++descGen, now = Date.now();
    Epg.findDesc([q], 300).then(function (res) {
      if (gen !== descGen || input.value.trim().toLowerCase() !== q) return;
      var seen = {}, more = [], all = (L.mixList ? L.mixList('search') : L.data.channels), byEpg = {};
      shown.forEach(function (it) { if (it.p) seen[it.p.t.toLowerCase() + '|' + it.p.s] = 1; });
      if (Epg.xml) for (var i = 0; i < all.length; i++) { var id = Epg.epgId(all[i]); if (id && (!byEpg[id] || (!visible(byEpg[id]) && visible(all[i])))) byEpg[id] = all[i]; }   // one in the lists, if any
      res.forEach(function (r) {
        var c = L.find(r.key) || byEpg[r.key], p = r.p;
        if (!c || !visible(c) || !p.t) return;
        if (p.e <= now && !c.arch) return;
        var on = p.s <= now && p.e > now;
        if (filter === 'now' && !on) return;
        if (filter === 'later' && p.s <= now) return;
        if (filter === 'replay' && p.e > now) return;
        var k = p.t.toLowerCase() + '|' + p.s;
        if (seen[k]) return;
        seen[k] = 1;
        more.push({ c: c, p: p, d: r.d, on: on });
      });
      if (!more.length) return;
      // On now first, then the next ones, then replays (newest first).
      var rank = function (x) { return x.on ? 0 : x.p.s > now ? 1 : 2; };
      more.sort(function (a, b) { return rank(a) - rank(b) || (rank(a) === 2 ? b.p.s - a.p.s : a.p.s - b.p.s); });
      var keep = vl.sel, keepIt = current();
      var found = more.slice(0, 150).map(function (x) { return { c: x.c, p: x.p, inDesc: snippet(x.d, q) }; });
      // Under their own heading when the results are in parts.
      if (shown.some(function (it) { return it.head; })) found.unshift({ head: I18n.t('In the description'), count: String(found.length) });
      show(shown.concat(found), Math.max(0, keep), true, keepIt);
      if (zone === 'chips' && !shown.length) paint();
    });
  }
  // The words around the match: "...Minnesota Vikings at Detroit Lions in a key..."
  function snippet(d, q) {
    d = String(d || '').replace(/\s+/g, ' ');
    var i = d.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return d.slice(0, 70);
    var a = Math.max(0, i - 30), b = Math.min(d.length, i + q.length + 40);
    return (a > 0 ? '…' : '') + d.slice(a, b).trim() + (b < d.length ? '…' : '');
  }

  /* Red (or Hold OK) on a past search (discussion #36): take that one off the list, or clear the whole list. */
  function histMenu(q) {
    function save(h) { Store.settings.searchHistory = h; Store.saveSettings(); history(); hints(); }
    UI.menu(typeof I18n !== 'undefined' ? I18n.raw(q) : q, [
      { label: 'Remove from recent searches', action: function () { save((Store.settings.searchHistory || []).filter(function (x) { return x !== q; })); } },
      { label: 'Clear recent searches', action: function () { save([]); U.toast('Recent searches cleared'); } }
    ]);
  }
  function remember(q) {
    if (!q || (Store.incognito && Store.incognito())) return;
    var h = (Store.settings.searchHistory || []).filter(function (x) { return x !== q; });
    h.unshift(q);
    Store.settings.searchHistory = h.slice(0, 10);
    Store.saveSettings();
  }

  var picked = -1;
  function activate(it) {
    if (it.hist) { input.value = it.hist; run(); return; }
    picked = vl.items.indexOf(it);
    if (sr) vl.sel = picked;
    remember(input.value.trim());
    if (it.v) { Vod.openItem({ it: it.v, kind: it.vkind }); return; }
    var c = it.c, p = it.p, now = Date.now();
    if (!p || (p.s <= now && p.e > now)) { Views.startChannel(c, false, Views.goFull); return; }
    if (p.e <= now) { Views.playCatchup(c, p, 0); return; }
    var r = Store.edits.reminders, i = r.findIndex(function (x) { return x.k === c.k && x.s === p.s; });
    if (i < 0) { r.push({ k: c.k, s: p.s, e: p.e, t: p.t }); U.toast(I18n.t('Reminder set for {x}', { x: U.day(p.s).toLowerCase() + ' ' + U.hhmm(p.s) })); Log.info('remind', 'Reminder set: ' + p.t + ' at ' + U.hhmm(p.s) + ' (Search)'); }
    else { r.splice(i, 1); U.toast(I18n.t('Reminder cancelled')); }
    Store.saveEdits();
    vl.refresh(); hints();
  }

  function addWatch() {
    var q = input.value.trim();
    if (q.length < 2) { U.toast(I18n.t('Type a show, team or name first')); return; }
    remember(q);
    Watch.add(q);
  }

  function paintChips() {
    if (!chipBox) return;
    Array.prototype.forEach.call(chipBox.children, function (b) {
      var on = b.getAttribute('data-f') === filter, n = counts && counts[b.getAttribute('data-f')];
      b.lastChild.textContent = n ? '  ' + (n > 99 ? '99+' : n) : '';    // how many of each, from the last Everything search
      b.classList.toggle('on', on);
      b.classList.toggle('focus', zone === 'chips' && on);
    });
  }
  function paint() {
    vl.setActive(zone === 'list'); input.classList.toggle('focus', zone === 'input');
    if (sr) sr.setActive(zone === 'list');
    paintChips();
    if (zone === 'input' && !onBox()) input.focus(); else input.blur();
    hints();
  }
  /* On an Android box a focused search box takes OK itself: the box's keyboard comes up on the press and then
     types its first key ("q") when OK is let go.  So on a box the search box is focused only once OK has been let
     go (UI dispatches OK on release), with the keyboard brought up by the app, and lets go of focus again when
     the keyboard goes away (TvActivity's 'tivibro-keyboard-gone'). */
  function onBox() { return typeof Platform !== 'undefined' && !!Platform.box; }
  function typeNow() {
    input.focus();
    if (onBox() && Platform.keyboard) Platform.keyboard();
  }
  window.addEventListener('tivibro-keyboard-gone', function () { if (document.activeElement === input) input.blur(); });
  function hints() {
    var it = zone === 'list' && current(), now = Date.now(), ok = 'OK  type';
    if (zone === 'chips') ok = '◀ ▶  what to show';
    else if (it && it.hist) ok = 'OK  search again';
    else if (it && it.p && it.p.s > now) ok = hasReminder(it.c, it.p) ? 'OK  cancel the reminder' : 'OK  remind me';
    else if (it && it.p && it.p.e <= now) ok = 'OK  replay';
    else if (it) ok = 'OK  watch';
    var h = [['', ok], ['yellow', 'Add to watchlist']];
    if (it && it.c) h.push(['', 'Hold OK  channel options']);
    else if (it && it.hist) h.push(['red', 'Remove or clear']);
    UI.hints(h);
  }
  function cycle(d) {
    var i = FILTERS.findIndex(function (f) { return f[0] === filter; });
    setFilter(FILTERS[(i + d + FILTERS.length) % FILTERS.length][0]);
  }

  /* Remote buttons in Search: typing, the filters, the results, Yellow to add to the watchlist, and Hold OK back to
     the corner channel. */
  function keys(a) {
    if (a === 'menu') a = 'red';      // a box remote's Menu ≡ (Fire TV, Shield): the options, as Red on an LG remote
    if (a === 'yellow') { addWatch(); return true; }
    /* The channel playing in the corner (views.js pip): Hold OK on the filters (or a past search) goes back to
       it in fullscreen.  Not in the box: OK there types (the TV keyboard), and on a channel or programme
       result Hold OK stays its options. */
    if (a === 'hold' && Views.pipOn && (zone !== 'list' || !(current() && current().c))) { Views.pipFull(); return true; }
    if (zone === 'input') {
      if (a === 'down' || a === 'submit') { zone = 'chips'; paint(); }
      else if (a === 'up') { input.blur(); Views.tabBar(function () { UI.setHandler(keys); zone = 'input'; paint(); }); }
      else if (a === 'ok') typeNow();
      else if (a === 'back') Views.tabBar(function () { UI.setHandler(keys); zone = 'input'; paint(); });
      return true;
    }
    if (zone === 'chips') {
      if (a === 'left') cycle(-1);
      else if (a === 'right') cycle(1);
      else if (a === 'down' || a === 'ok') { if (vl.items.length) { zone = 'list'; paint(); } }
      else if (a === 'up' || a === 'back') { zone = 'input'; paint(); }
      return true;
    }
    // The rows: ◀ ▶ along a row, ▲ ▼ between rows, ▲ on the top row back to the filters.
    if (sr && /^(left|right|up|down|chup|chdown)$/.test(a)) { if (!sr.move(a) && a === 'up') { zone = 'chips'; paint(); } else hints(); return true; }
    if (a === 'up') { if (!vl.move(-1)) { zone = 'chips'; paint(); } else hints(); }
    else if (a === 'down') { vl.move(1); hints(); }
    else if (a === 'chup') { vl.page(-1); hints(); }
    else if (a === 'chdown') { vl.page(1); hints(); }
    else if (a === 'ok') { var it = current(); if (it) activate(it); }
    else if (a === 'red' || a === 'hold') { var x = current(); if (x && x.c) Views.chanMenu(x.c, Views.group); else if (x && x.hist) histMenu(x.hist); }
    else if (a === 'back') { zone = 'chips'; paint(); }
    return true;
  }

  /* q: open with this search already typed (the watchlist's "Show in search").  only: one filter to open on
     ('movies' or 'shows' from Yellow on their home), with the box ready to type. */
  function open(q, only) {
    if (!built) build();
    chips();
    zone = 'input';
    UI.setHandler(keys);
    if (typeof q === 'string') { input.value = q; filter = 'later'; zone = 'list'; }
    if (only && FILTERS.some(function (f) { return f[0] === only; })) { filter = only; if (typeof q !== 'string') input.value = ''; }
    if (!input.value) history(); else run();
    // Back to Search after watching something from it: on the results, at the one picked, not in the
    // keyboard again (issue #63).
    if (typeof q !== 'string' && input.value && picked >= 0 && vl.items.length) { zone = 'list'; vl.select(Math.min(picked, vl.items.length - 1)); if (sr) sr.focus(vl.items[Math.min(picked, vl.items.length - 1)]); }
    if (zone === 'list' && !vl.items.length) zone = 'chips';
    paint();
    // Movies and shows load in the background; results update when they arrive.
    if (!(Vod.lean && Vod.lean())) Vod.prepare().then(function (got) { if (got && input.value.trim().length >= 2) run(); });
  }

  // Text typed on the phone: searches everything for it.
  function query(q) { open(); input.value = String(q || ''); filter = 'all'; paintChips(); run(); zone = vl.items.length ? 'list' : 'input'; paint(); }

  return { open: open, query: query, find: find, matcher: matcher, extra: extra, visible: visible, _test: { vodPool: vodPool } };
})();
