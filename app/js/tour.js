/* First-run tour: right after a new playlist connects, TiviBro walks through tidying it up and
   choosing how it looks, one screen at a time, with the remote.  Every step shows what your own
   playlist has (how many countries, East and West copies, local cities, event channels...), so it
   only asks about what applies.  Nothing changes until the last screen; a restore point is saved
   first, so the web editor can undo it.  Run it again any time from Settings > Playlists and accounts >
   the playlist > Set-up tour.
   Steps: welcome, countries, channel names, East and West, local channels, event channels, your teams, clutter,
   logos, guide, watching live TV (pause, rewind, dialogue boost, Multiview), more to watch (Movies and shows, My
   media, Plex, Jellyfin), who's watching (profiles, Kids), look, and a summary with tips.  The last three's
   sign-ins and profiles can't be done inside the tour: a pick there opens that part of Settings once it's applied.
   Several playlists on: it works on one playlist at a time, the one whose page it was opened from
   (opts.pl; the first playlist when not given): its channels (Library.dataOf), names and event settings. */
var Tour = (function () {
  'use strict';
  var root = U.$('viewSetup');
  var st = null, tourPl = '';
  function P() { return (tourPl && Store.byId && Store.byId(tourPl)) || Store.playlist; }
  function DATA() { return Library.dataOf ? Library.dataOf(tourPl) : Library.data; }

  function S() { return Store.settings; }
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function plural(n, a, b) { return fmt(n) + ' ' + (n === 1 ? a : (b || a + 's')); }
  /* Text for the screen.  T marks English that I18n.page translates as the tour is drawn (so scripts/i18n-check.js
     finds it); text with numbers or names in it goes through I18n.t with the parts filled in, whole, so every
     language can order it its own way. */
  function T(s) { return s; }

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function cyc(list, cur, dir) { var i = list.indexOf(cur); if (i < 0) i = 0; return list[(i + dir + list.length) % list.length]; }

  /* ---------- rows (the same kinds the Settings screen uses) ---------- */
  function choice(label, sub, values, labels, get, set, swatch) {
    return { label: label, sub: sub, swatch: swatch, value: function () { var i = values.indexOf(get()); return i >= 0 ? labels[i] : String(get()); },
      cycle: function (d) { set(cyc(values, get(), d)); }, values: values, labels: labels, get: get, set: set };     // values, toggle: the phone shows a picker, a switch
  }
  function toggle(label, sub, get, set, on, off) { return { label: label, sub: sub, value: function () { return get() ? on || 'On' : off || 'Off'; }, cycle: function () { set(!get()); }, toggle: true, get: get, set: set }; }
  function action(label, sub, fn, value) { return { label: label, sub: sub, action: fn, value: value || function () { return ''; } }; }
  function head(t) { return { head: true, label: t }; }
  function info(label, value) { return { label: label, info: true, value: function () { return value || ''; } }; }
  // A short explanation under a choice (what hiding does, what stays a backup).
  function note(text) { var r = info(text, ''); r.note = true; return r; }
  function custom(el) { return { custom: true, el: el }; }

  /* ---------- what the playlist has ---------- */
  function survey() {
    var data = DATA(), t = Tidy.make(data), now = Date.now(), ev = 0, idle = 0, upcoming = [];
    data.channels.forEach(function (c) {
      if (Library.idle(c)) idle++;
      var e = Events.parse(c.n, now);
      if (e) { ev++; if (e.end > now && upcoming.length < 200) upcoming.push({ c: c, e: e }); }
    });
    upcoming.sort(function (a, b) { return a.e.start - b.e.start; });
    var fp = t.feeds(), li = t.locals(), cs = t.countries(), dv = t.dividers(), em = t.empty();
    var dupes = t.dupes({ prefer: 'fhd' }), extra = dupes.reduce(function (n, s) { return n + s.items.length - 1; }, 0);
    return { t: t, channels: data.channels.length, groups: data.groups.length, countries: cs, events: ev, upcoming: upcoming.slice(0, 4), idle: idle,
      feeds: fp, locals: li, dividers: dv, empty: em, dupeSets: dupes.length, dupeExtra: extra, logos: data.channels.filter(function (c) { return c.logo; }).length };
  }

  /* ---------- the plan: what Apply would hide ---------- */
  function plan() {
    var key = JSON.stringify(st.ch) + '|' + Object.keys(Store.edits.hiddenGroups).length + '|' + Object.keys(Store.edits.hiddenChannels).length;
    if (st.planned && st.planned.key === key) return st.planned.v;
    var v = makePlan();
    st.planned = { key: key, v: v };
    return v;
  }
  /* The set-up tour's plan from what was picked: which groups and channels to keep or hide by country and kind, the
     guide and the rest, to apply at the end. */
  function makePlan() {
    var t = st.sv.t, data = DATA(), E = Store.edits, g = {}, c = {}, ch = st.ch;
    var listed = {}; st.sv.countries.forEach(function (x) { listed[x.p] = 1; });
    data.groups.forEach(function (gr) {
      var code = t.groupCountry(gr.id), keep = listed[code] ? ch.cc[code] !== false : ch.ccNone;
      if (!keep) g[gr.id] = 1;
    });
    if (ch.dividers) st.sv.dividers.forEach(function (gr) { g[gr.id] = 1; });
    if (ch.feed !== 'both') {
      var drop = ch.feed === 'east' ? 'west' : 'east';
      st.sv.feeds[drop].forEach(function (x) { c[x.k] = 1; });
      if (ch.feedGroups) t.feedGroups(drop).forEach(function (gr) { g[gr.id] = 1; });
    }
    var cityKeep = [];
    if (Object.keys(ch.cities).length) {
      t.localHide(ch.cities, ch.cityNone).forEach(function (x) { c[x.c.k] = 1; });
      // Your stations together in one group, and the network groups (ABC Locals, CBS Locals...) out of the way.
      if (ch.cityGroup) { cityKeep = t.localKeep(ch.cities, false).map(function (x) { return x.c.k; }); if (ch.cityHideNets) st.sv.locals.groups.forEach(function (gr) { g[gr.id] = 1; }); }
    }
    var words = ch.words.split(',').map(function (w) { return w.trim().toLowerCase(); }).filter(Boolean);
    if (words.length) data.groups.forEach(function (gr) { var n = String(gr.name).toLowerCase(), cn = Names.cleanWith(ch.names, gr.name).toLowerCase(); if (words.some(function (w) { return n.indexOf(w) >= 0 || cn.indexOf(w) >= 0; })) g[gr.id] = 1; });
    if (ch.dupes !== 'off') {
      t.dupes({ prefer: ch.dupes, skip: function (x) { return E.hiddenGroups[x.g] || g[x.g] || E.hiddenChannels[x.k] || c[x.k]; } })
        .forEach(function (s) { s.items.forEach(function (x) { if (x.k !== s.keep) c[x.k] = 1; }); });
    }
    // Groups left with nothing to show.
    var shownIn = {};
    data.channels.forEach(function (x) { if (!E.hiddenChannels[x.k] && !c[x.k]) shownIn[x.g] = 1; });
    if (ch.empty) data.groups.forEach(function (gr) { if (!shownIn[gr.id]) g[gr.id] = 1; });
    // Channels with nothing on stay out of the lists while they say so (not hidden, so not counted as hidden).
    var chans = 0, groups = 0, gs = {}, idle = ch.names.hideIdle, fav = Library.isFav;
    data.groups.forEach(function (gr) { if (!E.hiddenGroups[gr.id] && !g[gr.id]) { gs[gr.id] = 1; groups++; } });
    data.channels.forEach(function (x) { if (gs[x.g] && !E.hiddenChannels[x.k] && !c[x.k] && !(idle && Library.idle(x) && !fav(x.k))) chans++; });
    if (cityKeep.length) { groups++; if (ch.cityHideNets) chans += cityKeep.length; }
    return { g: g, c: c, chans: chans, groups: groups, cityKeep: cityKeep, hidG: Object.keys(g).filter(function (id) { return !E.hiddenGroups[id]; }).length, hidC: Object.keys(c).filter(function (k) { return !E.hiddenChannels[k]; }).length };
  }

  /* ---------- steps ---------- */
  var STEPS = [
    { id: 'welcome', title: 'Welcome', rail: T('Welcome'), rows: welcomeRows },
    { id: 'countries', title: 'Keep the countries you watch', rail: T('Countries'), lead: T('Read from group names, the codes channels start with and the divider sections in the list.  Hide the ones you never watch.'), when: function () { return st.sv.countries.length > 1; }, rows: countryRows },
    { id: 'names', title: 'Clean channel names', rail: T('Channel names'), lead: T('Providers pack names with tags: "USA | ESPN FHD ◉".  TiviBro shows "ESPN" and leaves your playlist alone.'), rows: nameRows },
    { id: 'feeds', title: 'East or West?', rail: T('East and West'), lead: function () { return I18n.t('{n} channels come twice, on East and on West (Pacific) time.  Keep the feed you watch.  Channels that only come in one feed are left alone.', { n: fmt(st.sv.feeds.pairs) }); }, when: function () { return st.sv.feeds.pairs > 0; }, rows: feedRows },
    { id: 'locals', title: 'Your local channels', rail: T('Local channels'), lead: function () { return I18n.t('Your provider carries {x} for {y}.  Tick yours, or a few nearby: the other cities are hidden, and yours can go together in one Local channels group.  ◀ ▶ jump between letters.', { x: I18n.t('{n} local stations', { n: fmt(st.sv.locals.chans.length) }), y: I18n.t('{n} cities', { n: fmt(st.sv.locals.cities.length) }) }); }, when: function () { return st.sv.locals.cities.length > 1; }, rows: localRows },
    { id: 'events', title: 'Sports and pay-per-view', rail: T('Sports and PPV'), lead: function () { return I18n.t('Pay-per-view and sports passes put the game and its time in the channel name.  TiviBro reads it and builds the guide from it.  {n} event channels here.', { n: fmt(st.sv.events) }); }, when: function () { return st.sv.events > 0; }, rows: eventRows },
    { id: 'teams', title: 'Your teams', rail: T('Your teams'), lead: T('TiviBro finds your teams\' games on your channels, puts them in a My teams group and keeps their scores in a corner while you watch something else.  Pick the teams after the tour in Settings > Sports, or hold OK on a team\'s channel.'), when: function () { return typeof Teams !== 'undefined' && Teams.leagues && Teams.leagues().length > 0; }, rows: teamRows },
    { id: 'clutter', title: 'Clear the clutter', rail: T('Clutter'), lead: T('Everything hidden stays one click away: Settings > Channels and groups, or hold OK on a channel.'), rows: clutterRows },
    { id: 'logos', title: 'Channel logos', rail: T('Logos'), lead: T('For channels with no logo, from two open projects, iptv-org and tv-logos, matched by guide id, name and country, and a local station\'s call sign.  TiviBro hosts no images: each logo loads from its project.'), rows: logoRows },
    { id: 'guide', title: 'A guide for every channel', rail: T('Guide'), lead: T('Channels your provider sends no guide for can get one from two free public guides, epg.pw and iptv-epg.org, matched by guide id, a local station\'s call sign or the name.  Your provider\'s guide always comes first.  TiviBro hosts nothing: the TV downloads the files from them.'), rows: guideRows },
    { id: 'watch', title: 'Watching live TV', rail: T('Watching'), lead: T('Pause and rewind what you watch, clearer voices, and two channels at once.  These take effect now.'), rows: watchRows },
    { id: 'more', title: 'More to watch', rail: T('More to watch'), lead: T('Besides your channels, TiviBro plays your provider\'s movies and shows, your own files, and your media server, each in its own place in the menu with posters, progress and Up next.'), rows: moreRows },
    { id: 'people', title: 'Who\'s watching?', rail: T('Profiles'), lead: T('With profiles, everyone keeps their own Favorites, recent channels, progress and look.  A Kids profile sees only the channels and screens you pick, and needs the parental PIN to leave.'), when: function () { return typeof Profiles !== 'undefined' && !Profiles.on(); }, rows: peopleRows },
    { id: 'look', title: 'Make it yours', rail: T('Look and start'), lead: T('Colours, text size and what TiviBro opens on.  Buffering, buttons and parental controls are in Settings.'), rows: lookRows },
    { id: 'done', title: 'All set', rail: T('Summary'), lead: T('Here is what Apply does.  Hidden never means deleted: everything stays one press away in Settings > Channels and groups, and a restore point is saved first so the web editor can undo it all.'), rows: doneRows }
  ];
  // One step on its own (Settings > Channels and groups > Tidy up): that step, then the summary.
  function steps() { return STEPS.filter(function (s) { return (!st || !st.only || s.id === st.only || s.id === 'done') && (!s.when || s.when()); }); }

  /* The set-up tour's first step: the cards with how many channels, groups and countries the playlist has, and what
     the tour will do. */
  function welcomeRows() {
    var sv = st.sv, out = [], p = P(), cards = U.el('div', 'tour-stats');
    function card(v, l) { var d = U.el('div', 'tour-stat'); d.appendChild(U.el('b', '', v)); d.appendChild(U.el('span', '', cardLabel(v, l))); cards.appendChild(d); }
    card(fmt(sv.channels), 'channels');
    card(fmt(sv.groups), 'groups');
    if (sv.countries.length) card(fmt(sv.countries.length), sv.countries.length === 1 ? 'country' : 'countries');
    if (sv.events) card(fmt(sv.events), T('event channels'));
    if (sv.feeds.pairs) card(fmt(sv.feeds.pairs), T('channels in East + West'));
    if (sv.locals.cities.length) card(fmt(sv.locals.cities.length), T('local cities'));
    if (sv.dupeExtra) card(fmt(sv.dupeExtra), T('extra copies'));
    if (p.vod && (p.vod.movies || p.vod.series)) card(p.vod.movies && p.vod.series ? T('Movies + Shows') : p.vod.movies ? T('Movies') : T('Shows'), T('on demand'));
    out.push(custom(cards));
    // Asked before anything else shows (filter.js): on for a new TV until answered.
    out.push(toggle('Hide adult channels', 'Adult, XXX, 18+ and the like, from the guide, lists, Search and the phone app.  Change it, or add your own words, in Settings > Parental controls.',
      function () { return !!Filter.conf().adult; }, function (v) { Filter.setAdult(v); Views.filterChanged(); st.sv = survey(); st.planned = null; draw(); }, T('Yes, hide them'), T('No, show them')));
    out.push(action('Tidy up here, step by step', 'About two minutes with the remote.  Nothing changes until the last screen.', function () { go(1); }, function () { return '›'; }));
    out.push(action('Tidy up on a phone or computer', 'Scan a code with your phone: Smart clean-up, renaming, sorting and backups with a real keyboard.', remote, function () { return '›'; }));
    out.push(action('Skip, start watching', I18n.t('Run this again any time: Settings > Playlists and accounts > {x} > Set-up tour.', { x: p.name || I18n.t('the playlist') }), function () { finish(false); }, function () { return ''; }));
    return out;
  }

  function countryRows() {
    var out = [], ch = st.ch;
    out.push(action('Keep every country', '', function () { st.sv.countries.forEach(function (x) { ch.cc[x.p] = true; }); ch.ccNone = true; draw(); }));
    out.push(action(I18n.t('Keep only {x}', { x: st.sv.countries[0] ? st.sv.countries[0].name : '' }), T('The biggest one in this playlist.'), function () { st.sv.countries.forEach(function (x, i) { ch.cc[x.p] = i === 0; }); draw(); }));
    out.push(head('Countries and regions, biggest first'));
    st.sv.countries.forEach(function (x) {
      out.push(toggle(I18n.raw(x.name), I18n.t('{n} channels', { n: fmt(x.chans) }) + '  ·  ' + I18n.t('{n} groups', { n: fmt(x.groups.length) }), function () { return ch.cc[x.p] !== false; }, function (v) { ch.cc[x.p] = v; draw(); }, T('Keep'), T('Hide')));
    });
    out.push(head('Everything else'));
    out.push(toggle('Groups with no country', 'Sports, pay-per-view and event groups, 24/7 channels and the like.', function () { return ch.ccNone; }, function (v) { ch.ccNone = v; draw(); }, T('Keep'), T('Hide')));
    out.push(note(T('Hidden groups leave the guide, All channels and Search, and nothing is deleted: bring any back in Settings > Channels and groups.')));
    return out;
  }

  function preview() {
    var box = U.el('div', 'prev-table tour-prev'), sample = Library.sample(40);
    box.setAttribute('data-raw', '');              // channel names: never translated
    var changed = sample.filter(function (c) { return Names.cleanWith(st.ch.names, c.n) !== c.n; }).slice(0, 7);
    if (!changed.length) changed = sample.slice(0, 5);
    changed.forEach(function (c) {
      var r = U.el('div');
      r.appendChild(U.el('span', 'a', c.n));
      r.appendChild(U.el('span', 'b', Names.cleanWith(st.ch.names, c.n)));
      box.appendChild(r);
    });
    return box;
  }
  function nameRows() {
    var n = st.ch.names, out = [];
    out.push(toggle('Clean up channel names', 'Takes country tags, package words, quality tags and symbols off names.  Your playlist itself is not changed.', function () { return n.enabled; }, function (v) { n.enabled = v; draw(); }));
    if (n.enabled) {
      out.push(toggle('Clean group names too', '"USA | Sports" becomes "Sports".', function () { return n.groups; }, function (v) { n.groups = v; draw(); }));
      out.push(head('Rules, recommended ones on'));
      Names.RULES.forEach(function (r) {
        var ex = r.ex.slice(0, 2).map(function (e) { return '"' + e[0] + '" → "' + e[1] + '"'; }).join(',  ');
        out.push(toggle(r.label, ex, function () { return n.rules[r.id] != null ? !!n.rules[r.id] : r.on; }, function (v) { n.rules[r.id] = v; draw(); }));
      });
    }
    out.push(head('Your channels, before and after'));
    out.push(custom(preview()));
    out.push(info('Your own prefixes and suffixes are under Settings > Channel and group names.', ''));
    return out;
  }

  function feedRows() {
    var fp = st.sv.feeds, ch = st.ch, out = [];
    out.push(choice('Keep', '', ['east', 'west', 'both'], ['East feeds', 'West feeds', 'Both'],
      function () { return ch.feed; }, function (v) { ch.feed = v; draw(); }));
    var drop = ch.feed === 'east' ? 'west' : 'east', gs = st.sv.t.feedGroups(drop);
    if (ch.feed !== 'both' && gs.length) out.push(toggle(I18n.t(drop === 'west' ? 'Also hide groups named West' : 'Also hide groups named East'), gs.slice(0, 4).map(function (g) { return g.name; }).join(', '), function () { return ch.feedGroups; }, function (v) { ch.feedGroups = v; draw(); }));
    if (ch.feed !== 'both') out.push(note(I18n.t(drop === 'west' ? 'The West feed is not a backup: it runs hours apart, so TiviBro never switches to it by itself.  Your other qualities of the same feed still are.' : 'The East feed is not a backup: it runs hours apart, so TiviBro never switches to it by itself.  Your other qualities of the same feed still are.')));
    out.push(head(I18n.t('{n} channels come in both feeds, for example', { n: fmt(fp.pairs) })));
    fp.examples.forEach(function (x) { out.push(info(I18n.raw(x.east.n + '    ⇄    ' + x.west.n), '')); });
    return out;
  }

  function localRows() {
    var li = st.sv.locals, ch = st.ch, out = [], n = Object.keys(ch.cities).length;
    out.push(toggle('Keep stations with no city', 'National feeds in the local groups.', function () { return ch.cityNone; }, function (v) { ch.cityNone = v; draw(); }, T('Keep'), T('Hide')));
    out.push(toggle('Put them together in "Local channels"', 'One group with your stations, by city and network.', function () { return ch.cityGroup; }, function (v) { ch.cityGroup = v; draw(); }));
    if (ch.cityGroup) out.push(toggle('Then hide the network groups', I18n.t('{x}: your stations show up once.', { x: li.groups.slice(0, 4).map(function (g) { return g.name; }).join(', ') + (li.groups.length > 4 ? '…' : '') }), function () { return ch.cityHideNets; }, function (v) { ch.cityHideNets = v; draw(); }));
    if (ch.cityGroup && ch.cityHideNets) out.push(note(T('Hiding the network groups does not hide your stations: they stay in Local channels.')));
    if (n) out.push(action('Clear my cities', 'Keeps every city again.', function () { ch.cities = {}; draw(); }, function () { return I18n.t('{n} picked', { n: fmt(n) }); }));
    out.push(head(n ? I18n.t('Keeping {x}', { x: Object.keys(ch.cities).map(Tidy.titleCase).join(', ') }) : T('No city picked: every city is kept')));
    li.cities.forEach(function (c) {
      var r = toggle(Tidy.titleCase(c.city) + (c.st ? '  ' + c.st : ''), Object.keys(c.nets).sort().join(' · ') + '  ·  ' + I18n.t('{n} stations', { n: fmt(c.n) }), function () { return !!ch.cities[c.city]; },
        function (v) { if (v) ch.cities[c.city] = 1; else delete ch.cities[c.city]; draw(); });
      r.value = function () { return ch.cities[c.city] ? T('Keep') : n ? T('Hide') : ''; };
      r.letter = c.city.charAt(0);
      r.cycle = null; r.action = function () { if (ch.cities[c.city]) delete ch.cities[c.city]; else ch.cities[c.city] = 1; draw(); };
      out.push(r);
    });
    return out;
  }

  function eventRows() {
    var ev = st.ch.events, n = st.ch.names, out = [];
    out.push(toggle('Read events from channel names', 'The guide shows the event at its time, with "Starts 7:30 PM" before it.  A real guide always wins.', function () { return ev.on !== false; }, function (v) { ev.on = v; draw(); }));
    if (ev.on !== false) {
      out.push(toggle('Short channel names', '"NCAAB 001 | NORTH FLORIDA @ CHARLESTON SOUTHERN | 12.18 11:00 AM" shows as "NCAAB 001", the game under it.', function () { return ev.short !== false; }, function (v) { ev.short = v; draw(); }));
      out.push(toggle('Events by time', 'A group with every event on now or in the next two weeks, soonest first.', function () { return ev.group !== false; }, function (v) { ev.group = v; draw(); }));
      out.push(choice('Times with no time zone are in', 'Names that say ET, PT or UK are read that way.', Events.ZONE_CHOICES, Events.ZONE_LABELS, function () { return ev.tz || 'auto'; }, function (v) { ev.tz = v; draw(); }));
    }
    if (st.sv.idle) out.push(toggle('Hide channels with nothing on', I18n.t('{n} channels have nothing on right now: "Off Air", "No Event Scheduled", an empty slot like "PPV 09 |", or an event that ended hours ago.  They come back by themselves when a new event is named.', { n: fmt(st.sv.idle) }), function () { return !!n.hideIdle; }, function (v) { n.hideIdle = v; draw(); }));
    if (st.sv.upcoming.length) {
      out.push(head('Coming up'));
      st.sv.upcoming.forEach(function (x) { out.push(info(Events.when(x.e.start) + '   ' + x.e.title, x.e.short || '')); });
    }
    return out;
  }

  /* Your teams (teams.js, sportslive.js): the three switches people ask about most.  Teams themselves are picked
     in Settings > Sports, where each league has its own list (too long for here). */
  function teamRows() {
    var sp = st.ch.sports, lgs = Teams.leagues(), out = [];
    out.push(info('Leagues in this playlist', lgs.map(function (l) { return l.name; }).join(', ')));
    out.push(toggle('A My teams group in the guide', 'Their games on now at the top, then the ones starting soon.', function () { return sp.group; }, function (v) { sp.group = v; draw(); }));
    out.push(toggle('Scores in a corner while you watch', 'A live game of one of your teams, while you watch something else full screen.  Never over the game itself.', function () { return sp.bar; }, function (v) { sp.bar = v; draw(); }));
    out.push(toggle('Close game alerts', 'Near the end of a close game: switch to it?  And the final score.', function () { return sp.alerts; }, function (v) { sp.alerts = v; draw(); }));
    return out;
  }

  // DUPE_S: the copy kept, as the summary says it ("extra copies (Full HD shown, ...)").
  var DUPE_S = [T('all'), T('Full HD'), T('the best'), T('HD'), T('SD')];
  var DUPES = ['off', 'fhd', 'best', 'hd', 'sd'], DUPE_L = [T('Keep them all'), T('Keep Full HD'), T('Keep the best (4K first)'), T('Keep HD (lighter)'), T('Keep SD (slow internet)')];
  function clutterRows() {
    var sv = st.sv, ch = st.ch, out = [], S_ = S();
    if (sv.dividers.length) out.push(toggle('Hide divider groups', I18n.t('{x} like "{y}" that only split the list into sections.', { x: I18n.t('{n} groups', { n: fmt(sv.dividers.length) }), y: sv.dividers[0].name }), function () { return ch.dividers; }, function (v) { ch.dividers = v; draw(); }, T('Hide'), T('Keep')));
    out.push(toggle('Hide empty groups', 'Groups with no channels, or none left after the steps before.', function () { return ch.empty; }, function (v) { ch.empty = v; draw(); }, T('Hide'), T('Keep')));
    if (sv.dupeSets) {
      out.push(choice('Same channel more than once', I18n.t('{x} come in several qualities or copies ({y} extra).  Pick which copy shows in your lists.', { x: I18n.t('{n} channels', { n: fmt(sv.dupeSets) }), y: fmt(sv.dupeExtra) }),
        DUPES, DUPE_L, function () { return ch.dupes; }, function (v) { ch.dupes = v; draw(); }));
      if (ch.dupes !== 'off') out.push(note(T('Hidden copies are still your backups.  If the copy you keep stops working, TiviBro switches to another one by itself, and hold OK > Other versions lists them all.')));
    }
    out.push(action('Hide groups with these words…', 'Comma separated, like PPV, 24/7, Radio, Adult.', function () {
      UI.prompt('Hide groups whose name contains', ch.words, function (v) { ch.words = v; draw(); }, 'Comma separated.  Upper and lower case do not matter.');
    }, function () { return ch.words.trim() || T('None'); }));
    out.push(choice('Groups the provider adds later', 'Hide them keeps a tidy list tidy after the provider adds groups.', ['show', 'hide'], ['Show them', 'Hide them'],
      function () { return S_.newGroups === 'hide' ? 'hide' : 'show'; }, function (v) { S_.newGroups = v; Store.saveSettings(); draw(); }));
    return out;
  }

  /* The set-up tour's logo row: how the logo library is doing (off, loading, failed) and how many channels it found
     logos for. */
  function logoStrip() {
    var box = U.el('div', 'tour-logos'), st_ = Logos.status;
    if (Logos.mode() === 'off') { box.appendChild(U.el('div', 'tour-note', T('Off: channels show the playlist\'s and the guide\'s logos only.'))); return box; }
    if (st_.state === 'loading') { box.appendChild(U.el('div', 'tour-note', T('Looking up logos for your channels…'))); return box; }
    if (st_.state === 'error') {
      if (!st.logoWarned) { st.logoWarned = true; Log.warn('tour', 'Logo library: ' + st_.error); }
      box.appendChild(U.el('div', 'tour-note err', T('The logo library could not be reached just now, so channels keep the logos they have.  Check the TV\'s internet; TiviBro tries again each time it starts.')));
      return box;
    }
    var chans = DATA().channels, own = function (c) { return Views.ownLogo(c); };
    var cov = st.cov || (st.cov = Logos.coverage(chans, own));
    box.appendChild(U.el('div', 'tour-note', I18n.t('Found {x} for your {y} channels, {z} of them for channels with none.', { x: I18n.t('{n} logos', { n: fmt(cov.found) }), y: fmt(cov.total), z: fmt(cov.filled) })));
    var row = U.el('div', 'tour-logo-row'), shown = 0, seen = {};
    for (var i = 0; i < chans.length && shown < 8; i += Math.max(1, Math.floor(chans.length / 400))) {
      var c = chans[i], u = Logos.mode() === 'all' || !own(c) ? Logos.url(c) : '';
      if (!u || seen[u]) continue; seen[u] = 1; shown++;
      var cell = U.el('div', 'tour-logo'), img = U.el('img');
      img.src = u; img.onerror = function () { if (!Net.retryImage(this)) this.parentNode.style.display = 'none'; };
      cell.appendChild(img); var cn = U.el('span', '', Library.name(c)); cn.setAttribute('data-raw', ''); cell.appendChild(cn);
      row.appendChild(cell);
    }
    box.appendChild(row);
    return box;
  }
  function relogo() {
    st.cov = null;
    Logos.load(Library.data).then(function () { st.cov = null; if (st && cur().id === 'logos') draw(); });
    draw();
  }
  function logoRows() {
    var s = S(), out = [];
    // First time here on a new playlist: show what filling in missing logos looks like (one press turns it off).
    if (st.first && !st.logoSeen && (!s.logoLib || s.logoLib === 'off')) { st.logoSeen = true; s.logoLib = 'fill'; Store.saveSettings(); relogo(); }
    st.logoSeen = true;
    out.push(choice('Logo library', '', ['off', 'fill', 'all'], ['Off', 'Fill in missing logos', 'Use for every channel it knows'],
      function () { return s.logoLib || 'off'; }, function (v) { s.logoLib = v; Store.saveSettings(); relogo(); }));
    if (s.logoLib && s.logoLib !== 'off') out.push(choice('Style', 'Cleaned up: each channel\'s own logo, made for dark screens.  In colour: the same, in their own colours.  Matching set: one style for all.  Original: each channel\'s own logo as it is.', Logos.STYLES, ['Cleaned up', 'Cleaned up, in colour', 'Matching set', 'Original logos'],
      function () { return Logos.style(); }, function (v) { s.logoStyle = v; Store.saveSettings(); st.cov = null; if (Views.logosChanged) Views.logosChanged(); draw(); }));
    out.push(choice('When the playlist and the guide both have a logo', '', ['playlist', 'guide'], ['Use the playlist\'s', 'Use the guide\'s'],
      function () { return s.logoPref === 'guide' ? 'guide' : 'playlist'; }, function (v) { s.logoPref = v; Store.saveSettings(); st.cov = null; draw(); }));
    out.push(custom(logoStrip()));
    return out;
  }

  function guideRows() {
    var p = P(), out = [], cf = PubEpg.conf(p), ps = Epg.pubStatus;
    out.push(toggle('Fill in from public guides', 'Only for channels with no other guide.', function () { return PubEpg.conf(p).on; }, function (v) { PubEpg.set(p, { on: v }); Store.upsertPlaylist(p); Epg.refresh(Library, false); draw(); }));
    if (cf.on) {
      if (ps && ps.at && !ps.none) out.push(info('Filled in so far', ps.countries.length ? I18n.t('{x} of {y} with no other guide, from the guides for {z}', { x: I18n.t('{n} channels', { n: fmt(ps.filled) }), y: fmt(ps.asked), z: ps.countries.map(PubEpg.name).join(', ') }) : I18n.t('{x} of {y} with no other guide', { x: I18n.t('{n} channels', { n: fmt(ps.filled) }), y: fmt(ps.asked) })));
      else if (ps && ps.none) out.push(info('Nothing to fill in', ps.none));
      else out.push(info('Looking', T('TiviBro looks once your own guide has loaded.  It keeps going in the background.')));
      out.push(note(T('Countries are picked from your channels.  Change them, or turn this off, in Settings > Guide > Public guide fill-in.  A wrong match: hold OK on the channel > Assign guide.')));
    }
    return out;
  }

  /* Watching live TV: pause and the rewind buffer (record.js, views.js), dialogue boost (dialog.js), and Multiview
     (multiview.js).  Like the look, these change at once. */
  function watchRows() {
    var s = S(), out = [];
    out.push(toggle('Pause live TV', 'Pause keeps the channel, and Play carries on from where you paused, with ◀ ▶ to go back and forth in it.', function () { return s.livePause !== false; }, function (v) { s.livePause = v; Store.saveSettings(); draw(); }));
    if (s.livePause !== false && typeof Record !== 'undefined' && Record.canBuffer && Record.canBuffer()) {
      out.push(choice('Rewind buffer', (typeof Platform !== 'undefined' && !!Platform.box) ? T('Keeps the channel you watch fullscreen on the box or a network share the whole time, so ◀ goes back to something you just missed without pausing first.') : T('Keeps the channel you watch fullscreen on the USB drive or network share the whole time, so ◀ goes back to something you just missed without pausing first.'), [0, 30, 60, 120], ['Off', '30 minutes', '1 hour', '2 hours'],
        function () { return +s.rewindBuffer || 0; }, function (v) { s.rewindBuffer = v; Store.saveSettings(); draw(); }));
    }
    if (typeof Dialog !== 'undefined' && Dialog.available) {
      out.push(choice('Dialogue boost', 'Voices clearer over music and effects.  The sound goes through TiviBro\'s converter, so channels take a second longer to start.', ['off', 'low', 'high'], ['Off', 'Low', 'High'],
        function () { return Dialog.level(); }, function (v) { Dialog.set(v); draw(); }));
    }
    out.push(note(T('Multiview: two channels side by side, for two games at once.  OK while watching > Multiview, or hold OK on a channel > Watch in Multiview.')));
    return out;
  }
  /* More to watch: what's there and what's set up (the provider's Movies and Shows, My media, Plex, and Jellyfin
     while it's being tried), and which of them Settings opens on after Apply (st.ch.next). */
  function moreRows() {
    var out = [], ch = st.ch, p = P(), vod = p.vod && (p.vod.movies || p.vod.series);
    out.push(info('Movies and Shows', vod ? (p.vod.movies && p.vod.series ? T('From your provider, in Movies and Shows') : p.vod.movies ? T('From your provider, in Movies') : T('From your provider, in Shows')) : T('Your provider sends none')));
    var ms = typeof MediaStore !== 'undefined' && MediaStore.sources ? MediaStore.sources().length : 0;
    out.push(info('My media', ms ? I18n.t('{n} sources', { n: fmt(ms) }) : T('Not set up')));
    out.push(note(T('My media plays your own movies and shows from a USB drive, a network share (Windows, a NAS, WebDAV), Dropbox or Google Drive, with posters and details from TMDB.')));
    var px = typeof Plex !== 'undefined' && Plex.signedIn();
    out.push(info('Plex', px ? I18n.t('Signed in as {x}', { x: Plex.user().name || 'Plex' }) : T('Not set up')));
    var jf = typeof Jellyfin !== 'undefined';
    if (jf) out.push(info('Jellyfin', Jellyfin.signedIn() ? I18n.t('Signed in as {x}', { x: Jellyfin.user().name || 'Jellyfin' }) : T('Not set up')));
    out.push(note(jf ? T('Plex and Jellyfin: your server\'s libraries in their own tab, with Continue watching, watched marks and progress kept on the server.') : T('Plex: your server\'s libraries in their own tab, with Continue watching, watched marks and progress kept on the server.')));
    var ids = ['', 'media', 'plex'];
    if (jf) ids.push('jellyfin');
    if (vod) ids.push('vod');
    if (typeof Profiles !== 'undefined' && !Profiles.on()) ids.push('profiles', 'kids');
    var names = ids.map(function (k) { return NEXT_L[k] || T('Nothing, start watching'); });
    if (!st.phone) out.push(choice('After Apply, open', 'One of them to set up right after the tour.', ids, names, function () { return ids.indexOf(ch.next) >= 0 ? ch.next : ''; }, function (v) { ch.next = v; draw(); }));
    return out;
  }
  /* Who's watching (profiles.js), while this TV has one profile: whether to set up profiles or a Kids profile after
     Apply (st.ch.next, shared with More to watch: one place to go next). */
  function peopleRows() {
    var ch = st.ch, out = [];
    if (st.phone) { out.push(note(T('Profiles are added on the TV, or in the phone app\'s Settings > Profiles.'))); return out; }
    out.push(choice('Who uses this TV?', '', ['', 'profiles', 'kids'], ['Just me', 'A few of us: set up profiles after Apply', 'Children too: add a Kids profile after Apply'],
      function () { return ch.next === 'profiles' || ch.next === 'kids' ? ch.next : ''; }, function (v) { ch.next = v; draw(); }));
    out.push(note(T('Each profile can have its own PIN, colours and Plex user.  Settings > Profiles, any time; TiviBro asks who\'s watching when it starts once there are two.')));
    return out;
  }
  // Where After Apply goes (st.ch.next): the Settings section, and Add a Kids profile there.
  var NEXT = { media: 'media', plex: 'plex', jellyfin: 'jellyfin', vod: 'vod', profiles: 'profiles', kids: 'profiles' };
  var NEXT_L = { media: T('Settings > My media'), plex: T('Settings > Plex'), jellyfin: T('Settings > Jellyfin'), vod: T('Settings > Movies and shows'), profiles: T('Settings > Profiles'), kids: T('Add a Kids profile') };
  function goNext(next) {
    if (!NEXT[next] || typeof Settings === 'undefined') return;
    setTimeout(function () {
      Views.switchTab('settings');
      Settings.section(NEXT[next]);
      if (next === 'kids' && typeof Profiles !== 'undefined') Profiles.add(function () { if (Settings.redraw) Settings.redraw(); });
    }, 300);
  }

  function lookRows() {
    var s = S(), out = [], K = Settings.LOOK;
    var PIDS = [''].concat(Object.keys(Views.PALETTES)), PNAMES = [T('Your own mix')].concat(Object.keys(Views.PALETTES).map(function (k) { return Views.PALETTE_NAMES[k]; }));
    out.push(choice('Theme', 'Every colour at once.  Your own mix: pick an accent and a background.', PIDS, PNAMES, function () { return Views.PALETTES[s.palette] ? s.palette : ''; },
      function (v) { s.palette = v; Views.applyLook(); Store.saveSettings(); draw(); }, function () { var p = Views.palette(s.palette); return p ? p.accent : s.accent; }));
    if (!Views.PALETTES[s.palette]) out.push(choice('Accent colour', 'The colour of whatever is focused.', K.ACCENTS.slice(0, -1), K.ACCENT_NAMES.slice(0, -1), function () { return s.accent; },
      function (v) { s.accentMode = ''; s.accent = v; Views.applyLook(); Store.saveSettings(); draw(); }, function () { return s.accent; }));
    if (!Views.PALETTES[s.palette]) out.push(choice('Background', '', K.THEMES, K.THEME_NAMES, function () { return s.theme || 'dark'; }, function (v) { s.theme = v; Views.applyLook(); Store.saveSettings(); draw(); },
      function () { return K.THEME_INK[s.theme || 'dark']; }));
    out.push(choice('Text size', '', ['s', 'm', 'l', 'xl'], ['Small', 'Medium', 'Large', 'Extra large'], function () { return s.textSize || 'm'; }, function (v) { s.textSize = v; Views.applyLook(); if (window.Guide && Guide.resize) Guide.resize(); Store.saveSettings(); draw(); }));
    out.push(choice('Start screen', 'What TiviBro opens on.', ['guide', 'live'], ['Guide', 'Channels screen'], function () { return s.startTab === 'live' ? 'live' : 'guide'; }, function (v) { s.startTab = v; Store.saveSettings(); Views.buildTabs(); draw(); }));
    out.push(toggle('Turn on the last channel at launch', '', function () { return !!s.resumeLast; }, function (v) { s.resumeLast = v; Store.saveSettings(); draw(); }));
    out.push(toggle('Preview on the Channels screen', 'Plays the channel you rest on in a corner window.', function () { return s.previewPlay !== false; }, function (v) { s.previewPlay = v; Store.saveSettings(); draw(); }));
    out.push(choice('When a channel stops working', 'Switches to another version of the same channel, like its HD copy.', ['auto', 'ask', 'off'], ['Switch to another version', 'Ask me', 'Keep retrying'],
      function () { return s.backups || 'auto'; }, function (v) { s.backups = v; Store.saveSettings(); draw(); }));
    return out;
  }

  // The summary: what Apply will do in numbers, each choice with a way back to its step, and tips for afterwards.
  function doneRows() {
    var pl = plan(), out = [], cards = U.el('div', 'tour-stats');
    function card(v, l) { var d = U.el('div', 'tour-stat'); d.appendChild(U.el('b', '', v)); d.appendChild(U.el('span', '', cardLabel(v, l))); cards.appendChild(d); }
    card(fmt(pl.chans), T('channels to watch')); card(fmt(pl.groups), T('groups'));
    if (pl.hidC) card(fmt(pl.hidC), T('channels hidden'));
    if (pl.hidG) card(fmt(pl.hidG), T('groups hidden'));
    out.push(custom(cards));
    out.push(head('Your choices: OK on one to change it'));
    choices().forEach(function (x) { out.push(action(x[1], '', function () { jump(x[0]); }, function () { return x[2]; })); });
    out.push(head('Good to know'));
    var tips = U.el('div', 'tour-tips'), box = (typeof Platform !== 'undefined' && !!Platform.box);   // an Android box: its storage and its player, not USB drives and LG's sound
    [[T('Hold OK on a channel'), T('Favorites, other versions, reminders, hide, block, assign a guide.')],
      [T('OK while watching'), T('The quick menu: audio, subtitles, quality, picture, sleep timer, from start.')],
      [T('Catch-up'), T('Channels marked ↺ replay the last days: go back in the guide and press OK.')],
      [T('Pause, record and rewind'), box ? T('OK while watching: pause, record this programme, or ◀ to go back.  Recordings and live pause use the box\'s storage or a network share.') : T('OK while watching: pause, record this programme, or ◀ to go back.  Recordings and live pause use a USB drive or a network share when there is one.')],
      [T('Multiview'), T('Up to four channels at once: OK while watching > Multiview.  OK on a box gives it the sound.')],
      [T('Profiles and Kids'), T('Settings > Profiles: everyone with their own Favorites, progress and look; a Kids profile with only what you pick.')],
      [T('Plex and My media'), T('Your server and your own files, in their own tabs: Settings > Plex, Settings > My media.')],
      [T('Sound'), box ? T('Settings > Audio and subtitles: dialogue boost, Even out the volume and audio language.  Settings > Playback > The box\'s player: surround sound to your receiver and frame rate.') : T('Settings > Audio and subtitles: dialogue boost, Even out the volume, audio language, and USB headphones and speakers on a rooted TV.')],
      [T('The phone app'), T('A remote with a keyboard, the guide, your teams\' scores and every setting: Settings > Phone app and web editor > Pair the TiviBro app….')],
      [T('Your teams'), T('Settings > Sports: pick them by league.  Their games go in My teams.')],
      [T('The web editor'), T('Edit on phone in the side menu: Smart clean-up, renaming, your own groups, guide matching, backups.')],
      [T('Run this again'), I18n.t('Settings > Playlists and accounts > {x} > Set-up tour.', { x: P().name || I18n.t('the playlist') })]].forEach(function (x) {
      var d = U.el('div', 'tour-tip'); d.appendChild(U.el('b', '', x[0])); d.appendChild(U.el('span', '', x[1])); tips.appendChild(d);
    });
    out.push(custom(tips));
    return out;
  }

  /* One line per step for the summary: [step id, label, what it will do].  Each line's parts are translated as they're
     put together (I18n.t), since a line made of several doesn't match one text in the dictionaries. */
  function choices() {
    var ch = st.ch, sv = st.sv, s = S(), out = [], ids = steps().map(function (x) { return x.id; });
    function has(id) { return ids.indexOf(id) >= 0; }
    function list(a) { return a.filter(Boolean).join(', '); }
    if (has('countries')) {
      var keep = sv.countries.filter(function (x) { return ch.cc[x.p] !== false; }).map(function (x) { return x.name; });
      out.push(['countries', T('Countries'), list([keep.length === sv.countries.length ? I18n.t('Every country') : keep.length ? I18n.t('Keep {x}', { x: keep.length > 3 ? I18n.t('{n} countries', { n: fmt(keep.length) }) : keep.join(', ') }) : I18n.t('None'),
        !ch.ccNone && I18n.t('no-country groups hidden')])]);
    }
    var nr = Names.RULES.filter(function (r) { return ch.names.rules[r.id] != null ? !!ch.names.rules[r.id] : r.on; }).length;
    out.push(['names', T('Channel names'), ch.names.enabled ? list([I18n.t('Cleaned, {x} of {y} rules', { x: nr, y: Names.RULES.length }), ch.names.groups && I18n.t('groups too')]) : I18n.t('As the provider sends them')]);
    if (has('feeds')) out.push(['feeds', T('East and West'), ch.feed === 'both' ? I18n.t('Keep both') : list([I18n.t(ch.feed === 'east' ? 'Keep East' : 'Keep West'), ch.feedGroups && I18n.t('other feed\'s groups hidden')])]);
    if (has('locals')) {
      var cs = Object.keys(ch.cities).map(Tidy.titleCase), cities = cs.length > 3 ? I18n.t('{n} cities', { n: fmt(cs.length) }) : cs.join(', ');
      out.push(['locals', T('Local channels'), !cs.length ? I18n.t('Every city') : list([ch.cityGroup ? I18n.t('{x} in Local channels', { x: cities }) : cities, ch.cityGroup && ch.cityHideNets && I18n.t('network groups hidden')])]);
    }
    if (has('events')) out.push(['events', T('Sports and PPV'), st.ch.events.on === false ? I18n.t('Off') : list([I18n.t('Read from names'), st.ch.events.group !== false && I18n.t('Events by time'), ch.names.hideIdle && I18n.t('nothing-on hidden')])]);
    if (has('teams')) { var sp = ch.sports, on = list([sp.group && I18n.t('My teams group'), sp.bar && I18n.t('scores corner'), sp.alerts && I18n.t('alerts')]); out.push(['teams', T('Your teams'), on || I18n.t('All off')]); }
    var cl = [];
    if (sv.dividers.length && ch.dividers) cl.push(I18n.t('dividers'));
    if (ch.empty) cl.push(I18n.t('empty groups'));
    if (sv.dupeSets && ch.dupes !== 'off') cl.push(I18n.t('extra copies ({x} shown, the rest kept as backups)', { x: I18n.t(DUPE_S[DUPES.indexOf(ch.dupes)]) }));
    if (ch.words.trim()) cl.push('"' + ch.words.trim() + '"');
    out.push(['clutter', T('Clutter'), cl.length ? I18n.t('Hide {x}', { x: cl.join(', ') }) : I18n.t('Nothing hidden')]);
    var styleName = { original: T('original logos'), set: T('matching set'), colour: T('cleaned up, in colour') }[Logos.style()] || T('cleaned up');
    out.push(['logos', T('Logos'), !s.logoLib || s.logoLib === 'off' ? I18n.t('Playlist and guide logos only') : list([I18n.t(s.logoLib === 'all' ? 'Library for every channel' : 'Fill in missing'), I18n.t(styleName)])]);
    out.push(['guide', T('Guide'), PubEpg.conf(P()).on ? I18n.t('Public guides fill in channels with no guide') : I18n.t('Your sources and the provider\'s guide only')]);
    var dl = typeof Dialog !== 'undefined' ? Dialog.level() : 'off', rb = +s.rewindBuffer || 0, buf = rb && typeof Record !== 'undefined' && Record.canBuffer && Record.canBuffer();
    var RB = { 30: T('30 minutes'), 60: T('1 hour'), 120: T('2 hours') }, DB = { off: T('Dialogue boost off'), low: T('Dialogue boost low'), high: T('Dialogue boost high') };
    out.push(['watch', T('Watching'), list([s.livePause === false ? I18n.t('No live pause') : buf ? I18n.t('Rewind buffer {x}', { x: I18n.t(RB[rb] || RB[30]) }) : I18n.t('Pause live TV'), I18n.t(DB[dl] || DB.off)])]);
    if (!st.phone) out.push(['more', T('After Apply'), I18n.t(NEXT_L[ch.next] || T('Start watching'))]);
    var K = Settings.LOOK, ai = K.ACCENTS.indexOf(s.accent), ti = K.THEMES.indexOf(s.theme || 'dark');
    var colours = Views.PALETTES[s.palette] ? I18n.t(Views.PALETTE_NAMES[s.palette]) : I18n.t('{x} on {y}', { x: I18n.t(ai >= 0 ? K.ACCENT_NAMES[ai] : T('Custom colour')), y: I18n.t(ti >= 0 ? K.THEME_NAMES[ti] : T('Midnight')) });
    out.push(['look', T('Look and start'), list([colours, I18n.t(s.startTab === 'live' ? 'opens on Channels' : 'opens on Guide')])]);
    return st.only ? out.filter(function (x) { return x[0] === st.only; }) : out;
  }
  function jump(id) {
    var list = steps(), i = list.map(function (x) { return x.id; }).indexOf(id);
    if (i >= 0) go(i - st.step);
  }

  /* ---------- phone or computer ---------- */
  function remote() {
    st.remote = true;
    root.innerHTML = '';
    var wrap = U.el('div', 'tour-remote');
    wrap.appendChild(U.el('h1', '', T('Tidy up on a phone or computer')));
    wrap.appendChild(U.el('p', 'lead', T('Scan the code with your phone\'s camera, or open the address on a computer on the same network.  Smart clean-up opens there, signed in.  Changes show up on the TV as you send them.')));
    var box = U.el('div', 'tour-remote-box'), qr = U.el('div', 'tour-qr'), txt = U.el('div', 'tour-remote-txt');
    box.appendChild(qr); box.appendChild(txt); wrap.appendChild(box);
    var bar = U.el('div', 'tour-foot'), back = U.el('div', 'btn focus', T('Back to the tour')), done = U.el('div', 'btn', T('Done, start watching'));
    bar.appendChild(back); bar.appendChild(done); wrap.appendChild(bar);
    root.appendChild(wrap);
    var f = 0;
    function paintB() { back.classList.toggle('focus', f === 0); done.classList.toggle('focus', f === 1); }
    back.addEventListener('click', function () { f = 0; UI.press('ok'); });
    done.addEventListener('click', function () { f = 1; UI.press('ok'); });
    function show(s) { WebEdit.drawJoin(qr, txt, 'tools', s, T('Waiting for a phone or computer…'), T('Connected.  Send your changes there, then press Done.')); }
    txt.appendChild(U.el('div', 'remote-s', T('Starting the editor…')));
    WebEdit.onStatus = function (s) { if (st && st.remote) show(s); };
    (WebEdit.on ? Promise.resolve(WebEdit.status) : WebEdit.start()).then(show, function (e) { txt.innerHTML = ''; txt.appendChild(U.el('div', 'msg err', e.message)); });
    UI.setHandler(function (a) {
      if (a === 'left' || a === 'right') { f = a === 'left' ? 0 : 1; paintB(); }
      else if (a === 'ok') { leaveRemote(); if (f === 1) finish(false); else draw(); }
      else if (a === 'back') { leaveRemote(); draw(); }
      return true;
    });
  }
  function leaveRemote() { st.remote = false; WebEdit.onStatus = null; UI.setHandler(keys); }

  /* ---------- drawing ---------- */
  function cur() { return steps()[st.step]; }
  /* A card's label in the language, agreeing with its number ("22 группы", "5 групп"): from the plural key
     '{n} groups', the number then left off since the card shows it big. */
  function cardLabel(v, l) {
    var s = String(v).replace(/[^\d]/g, ''), whole = s ? I18n.t(s + ' ' + l) : '';
    return whole && whole !== s + ' ' + l ? whole.replace(s, '').replace(/^[\s:]+|[\s:]+$/g, '') : l;
  }
  function focusable(it) { return it && !it.head && !it.info && !it.custom; }
  /* Draws the current step of the set-up tour: its rows and the Back, Next or Apply buttons.  On the phone the rows
     are asked for by the phone instead. */
  function draw() {
    if (!st) return;
    if (st.phone) { var pl0 = steps(); if (st.step >= pl0.length) st.step = pl0.length - 1; return; }    // the phone asks for the rows itself
    var list = steps(), step = list[st.step];
    st.items = step.rows();
    var foot = [];
    if (step.id !== 'welcome') foot.push({ btn: true, label: 'Back', action: function () { go(-1); } });
    if (step.id !== 'welcome' && step.id !== 'done') foot.push({ btn: true, label: 'Next', primary: true, action: function () { go(1); } });
    if (step.id === 'done') foot.push({ btn: true, label: 'Apply and start watching', primary: true, action: apply });
    if (step.id !== 'welcome' && step.id !== 'done') foot.push({ btn: true, label: 'Skip to the summary', action: function () { st.step = steps().length - 1; st.sel = -1; draw(); } });
    st.foot = foot;
    st.all = st.items.concat(foot);
    if (st.sel < 0 || st.sel >= st.all.length || !focusable(st.all[st.sel])) {
      var want = st.sel === -2 || step.id === 'done' ? 'end' : 'start';
      st.sel = -1;
      if (want === 'start') { for (var i = 0; i < st.all.length; i++) if (focusable(st.all[i]) && !st.all[i].btn) { st.sel = i; break; } }
      if (st.sel < 0) for (var j = 0; j < st.all.length; j++) if (st.all[j].primary) st.sel = j;
      if (st.sel < 0) for (var k = 0; k < st.all.length; k++) if (focusable(st.all[k])) { st.sel = k; break; }
    }
    root.innerHTML = '';
    var wrap = U.el('div', 'tour');
    // Left: the steps.
    var rail = U.el('div', 'tour-rail'), brand = U.el('img', 'tour-brand'); brand.src = 'img/wordmark.png'; brand.alt = 'TiviBro'; rail.appendChild(brand);
    list.forEach(function (s, i) { rail.appendChild(U.el('div', 'tour-step' + (i === st.step ? ' on' : i < st.step ? ' done' : ''), s.rail)); });
    wrap.appendChild(rail);
    // Right: the step.
    var main = U.el('div', 'tour-main');
    var top = U.el('div', 'tour-top');
    top.appendChild(U.el('div', 'tour-kicker', I18n.t('Step {x} of {y}', { x: st.step + 1, y: list.length })));
    if (step.id !== 'welcome') { var pl = plan(); top.appendChild(U.el('div', 'tour-chip', I18n.t('Keeps {x} of {y} channels', { x: fmt(pl.chans), y: fmt(st.sv.channels) }))); }
    main.appendChild(top);
    main.appendChild(U.el('h1', '', step.id === 'welcome' ? (st.first ? T('Your playlist is in') : T('Set-up tour')) : step.title));
    var lead = typeof step.lead === 'function' ? step.lead() : step.lead;
    if (lead) main.appendChild(U.el('p', 'lead', lead));
    if (step.id === 'welcome') main.appendChild(U.el('p', 'lead', st.current ? T('Your setup as it is now is filled in on every step: the countries you kept, your feed, your cities.  Change what you like, then Apply.') :
      I18n.t('{x} loaded.  Here is what it has, and a quick way to make it yours: keep the countries you watch, clean the names, pick East or West and your city, set up pause, your media and profiles, and choose logos and colours.', { x: P().name || I18n.t('Your playlist') })));
    var view = U.el('div', 'tour-view'), scroll = U.el('div', 'tour-scroll');
    st.rowEls = st.items.map(function (it, i) {
      if (it.custom) return it.el;
      var d = U.el('div', 'opt' + (it.head ? ' head' : '') + (it.info ? ' dim' : '') + (it.note ? ' note' : ''));
      var l = U.el('div', 'ol');
      // A name (I18n.raw: a country, a channel) is left as it is; the line under it is translated.
      if (typeof it.label === 'object') { var nm = U.el('span', '', it.label); nm.setAttribute('data-raw', ''); l.appendChild(nm); }
      else l.appendChild(document.createTextNode(it.label));
      if (it.sub) l.appendChild(U.el('small', '', it.sub));
      d.appendChild(l);
      if (!it.head) {
        var v = U.el('div', 'ov');
        if (it.swatch) { var sw = U.el('i', 'sw'); sw.style.background = it.swatch(); v.appendChild(sw); }
        if (it.cycle) v.appendChild(U.el('span', 'ar', '‹'));
        v.appendChild(document.createTextNode(it.value ? it.value() : ''));
        // Rows without ◀ ▶ keep the arrows' room too, so every value lines up.
        var ra = U.el('span', 'ar', '›'); if (!it.cycle) ra.style.visibility = 'hidden'; v.appendChild(ra);
        d.appendChild(v);
      }
      if (focusable(it)) {
        d.addEventListener('mousemove', function () { if (UI.pointer && st.sel !== i) { st.sel = i; paint(); } });
        d.addEventListener('click', function () { st.sel = i; paint(); keys('ok'); });
      }
      return d;
    });
    st.rowEls.forEach(function (e) { scroll.appendChild(e); });
    view.appendChild(scroll);
    main.appendChild(view);
    var bar = U.el('div', 'tour-foot');
    st.footEls = foot.map(function (b, i) {
      var e = U.el('div', 'btn' + (b.primary ? ' primary' : ''), b.label);
      e.addEventListener('click', function () { st.sel = st.items.length + i; paint(); keys('ok'); });
      bar.appendChild(e);
      return e;
    });
    main.appendChild(bar);
    wrap.appendChild(main);
    root.appendChild(wrap);
    I18n.page(wrap);              // in the language chosen; channel names (data-raw) stay as they are
    st.scroll = scroll; st.view = view;
    paint();
  }
  // Moves the set-up tour's focus to the selected row or button and scrolls it into view.
  function paint() {
    var n = st.items.length;
    st.rowEls.forEach(function (e, i) { e.classList.toggle('focus', i === st.sel); });
    st.footEls.forEach(function (e, i) { e.classList.toggle('focus', n + i === st.sel); });
    var f = st.rowEls[st.sel];
    var y = st.scroll._y || 0;
    var h = st.view.clientHeight;
    if (f) {
      var top = f.offsetTop, bottom = top + f.offsetHeight;
      if (top + y < 0) y = -top;
      var room = f === st.rowEls[st.rowEls.length - 1] ? h : h - 40;     // clear of the fade at the bottom
      if (bottom + y > room) y = room - bottom;
      // Near the top of the list, show it from the start when the focused row fits.
      if (bottom <= room) y = 0;
      // Never leave half a row cut off at the top: scroll on to the next whole row (never past the focused one).
      if (y < 0) {
        var snap = top;
        st.rowEls.forEach(function (e) { var t = e.offsetTop; if (t >= -y && t < snap) snap = t; });
        y = -snap;
      }
    }
    y = Math.min(0, y);
    st.scroll._y = y;
    st.scroll.style.transform = 'translateY(' + y + 'px)';
    // A fade at the edge tells you there is more to scroll to.
    st.view.classList.toggle('more-below', st.scroll.offsetHeight + y > h + 2);
    st.view.classList.toggle('more-above', y < 0);
  }

  function go(d) {
    var n = steps().length;
    st.step = U.clamp(st.step + d, 0, n - 1);
    st.sel = d < 0 ? -2 : -1;
    st.scrollY = 0;
    draw();
  }

  // Remote buttons in the set-up tour: up and down the rows, the buttons at the bottom, and OK.
  function keys(a) {
    if (!st) return false;
    var it = st.all[st.sel], n = st.items.length, i;
    if (a === 'up' || a === 'down') {
      var d = a === 'up' ? -1 : 1;
      if (it && it.btn && d === 1) return true;
      if (it && it.btn && d === -1) { for (i = n - 1; i >= 0 && !focusable(st.all[i]); i--); if (i >= 0) st.sel = i; paint(); return true; }
      i = st.sel + d;
      while (i >= 0 && i < n && !focusable(st.all[i])) i += d;
      if (i >= n) { for (i = 0; i < st.foot.length; i++) if (st.foot[i].primary) break; st.sel = n + (i < st.foot.length ? i : 0); }
      else if (i >= 0) st.sel = i;
      paint();
    }
    else if (a === 'chup' || a === 'chdown') { for (var j = 0; j < 8; j++) keys(a === 'chup' ? 'up' : 'down'); }
    else if (a === 'left' || a === 'right') {
      var dir = a === 'left' ? -1 : 1;
      if (it && it.btn) { var k = st.sel - n + dir; if (k >= 0 && k < st.foot.length) { st.sel = n + k; paint(); } }
      else if (it && it.cycle) it.cycle(dir);
      else if (it && it.letter) {
        // Local cities: jump to the next or previous letter.
        for (i = st.sel + dir; i >= 0 && i < n; i += dir) {
          var x = st.all[i];
          if (x.letter && (dir > 0 ? x.letter > it.letter : x.letter < it.letter)) {
            if (dir < 0) while (i > 0 && st.all[i - 1].letter === x.letter) i--;
            st.sel = i; paint(); break;
          }
        }
      }
      else if (a === 'left' && st.step > 0) go(-1);
    }
    else if (a === 'ok') { if (it && it.action) it.action(); else if (it && it.cycle) it.cycle(1); }
    else if (a === 'back') { if (st.step > 0) go(-1); else finish(false); }
    return true;
  }

  /* ---------- apply ---------- */
  function apply() {
    var pl = plan(), p = P(), E = Store.edits;
    var save = WebEdit.snap ? WebEdit.snap('Before the set-up tour').catch(function () {}) : Promise.resolve();
    save.then(function () {
      Object.keys(pl.g).forEach(function (id) { E.hiddenGroups[id] = 1; });
      Object.keys(pl.c).forEach(function (k) { E.hiddenChannels[k] = 1; });
      if (pl.cityKeep.length) {
        var lg = E.custom.filter(function (x) { return x.name === 'Local channels'; })[0];
        if (!lg) { lg = { id: 'c_' + Date.now().toString(36), name: 'Local channels', items: [] }; E.custom.push(lg); }
        pl.cityKeep.forEach(function (k) { if (lg.items.indexOf(k) < 0) lg.items.push(k); });
      }
      if (steps().some(function (x) { return x.id === 'teams'; })) { var sp = st.ch.sports, s0 = S(); s0.teamsGroup = sp.group; s0.sportsBar = sp.bar; s0.sportsAlerts = sp.alerts; Store.saveSettings(); if (Teams.dirty) Teams.dirty(); }
      p.names = st.ch.names; p.events = st.ch.events; if (!st.only) p.tour = Date.now();
      Store.upsertPlaylist(p); Store.saveEdits();
      Names.invalidate(); Events.reset(); Library.dirty();
      Log.info('tour', 'Set-up tour applied: hid ' + pl.hidG + ' groups and ' + pl.hidC + ' channels; ' + pl.chans + ' channels in ' + pl.groups + ' groups shown');
      U.toast(I18n.t('Done.  {x} in {y}.', { x: I18n.t('{n} channels', { n: fmt(pl.chans) }), y: I18n.t('{n} groups', { n: fmt(pl.groups) }) }), 4000);
      var next = !st.phone && st.ch.next;
      finish(true);
      if (next) goNext(next);
    });
  }
  function finish(applied) {
    var p = P(), done = st && st.done, from = st && st.from;
    if (!applied && p && !p.tour && !(st && st.only)) { p.tour = -1; Store.upsertPlaylist(p); }
    if (st && st.phone) {
      phoneDone = { at: Date.now(), applied: applied, only: st.only };
      st = null;
      if (applied) Views.reload(false);
      return;
    }
    if (st && st.remote) WebEdit.onStatus = null;
    st = null;
    root.classList.add('hidden'); root.classList.remove('tourmode'); root.innerHTML = '';
    UI.setHandler(null);
    Views.reload(false);
    Views.switchTab(from === 'settings' ? 'settings' : Views.home());
    if (done) done(applied);
  }

  /* Run again later, the tour opens on what is in effect now, not on first-run defaults: the
     countries whose groups are shown, the feed you kept, the cities in your local group, whether
     dividers and empty groups are hidden.  Then it reads as updating your setup. */
  function fromCurrent() {
    var E = Store.edits, hg = E.hiddenGroups || {}, hc = E.hiddenChannels || {}, sv = st.sv, ch = st.ch;
    if (!Object.keys(hg).length && !Object.keys(hc).length && !(E.custom || []).some(function (g) { return g.items && g.items.length; })) return;    // nothing done yet
    sv.countries.forEach(function (x) { ch.cc[x.p] = x.groups.some(function (id) { return !hg[id]; }); });
    var cm = sv.t.countryMap(), none = DATA().groups.filter(function (g) { return !cm[g.id]; });
    ch.ccNone = !none.length || none.some(function (g) { return !hg[g.id]; });
    var vis = function (c) { return !hc[c.k] && !hg[c.g]; };
    if (sv.feeds.pairs) {
      var w = sv.feeds.west.some(vis), e = sv.feeds.east.some(vis);
      ch.feed = w && e ? 'both' : w ? 'west' : 'east';
      ch.feedGroups = sv.t.feedGroups(ch.feed === 'east' ? 'west' : 'east').some(function (g) { return hg[g.id]; });
    }
    var byKey = {}; sv.locals.chans.forEach(function (x) { byKey[x.c.k] = x; });
    var lg = (E.custom || []).filter(function (g) { return g.items && g.items.length && g.items.every(function (k) { return byKey[k]; }); })[0];
    if (lg) { ch.cities = {}; lg.items.forEach(function (k) { var c = byKey[k].p.city; if (c) ch.cities[c] = 1; }); ch.cityGroup = true; ch.cityHideNets = sv.locals.groups.every(function (g) { return hg[g.id]; }); }
    ch.cityNone = sv.locals.chans.some(function (x) { return !x.p.city && vis(x.c); }) || !sv.locals.chans.some(function (x) { return !x.p.city; });
    if (sv.dividers.length) ch.dividers = sv.dividers.every(function (g) { return hg[g.id]; });
    if (sv.empty.length) ch.empty = sv.empty.every(function (g) { return hg[g.id]; });
    st.current = true;
  }

  /* One step on its own: the other steps hide nothing (every country kept, both feeds, every city, no clutter
     rule), so Apply does only what this one says. */
  function neutral(only) {
    var ch = st.ch;
    if (only !== 'countries') { st.sv.countries.forEach(function (x) { ch.cc[x.p] = true; }); ch.ccNone = true; }
    if (only !== 'feeds') ch.feed = 'both';
    if (only !== 'locals') ch.cities = {};
    if (only !== 'clutter') { ch.dividers = false; ch.empty = false; ch.dupes = 'off'; ch.words = ''; }
  }
  // Whether a step has anything to do for this playlist (East and West needs channels in both feeds...).
  var NONE = { countries: T('This playlist has channels from one country only.'), feeds: T('No channel in this playlist comes in both an East and a West feed.'), locals: T('This playlist has no local stations for more than one city.') };

  /* opts: { first: true right after connecting, done(applied), only: one step's id } */
  function open(opts) {
    if (window.Views && Views.pipStop) Views.pipStop('the set-up tour');       // it covers the screen
    opts = opts || {};
    init(opts);
    if (st.only && steps().length < 2) { var why = NONE[st.only] || T('Nothing to do here for this playlist.'); st = null; U.toast(I18n.t(why), 5000); return; }
    root.classList.remove('hidden', 'kb');
    root.classList.add('tourmode');
    UI.setHandler(keys);
    draw();
  }
  /* Starts the set-up tour for a playlist: looks over its channels, and picks the countries to keep from this TV's
     region. */
  function init(opts) {
    tourPl = opts.pl && Store.settings && opts.pl !== Store.settings.active ? opts.pl : '';
    var p = P();
    st = { step: 0, sel: -1, first: !!opts.first, done: opts.done, from: opts.from, sv: survey(), remote: false, phone: !!opts.phone };
    var region = Tidy.ccOfLocale(navigator.language), cc = {};
    var inList = st.sv.countries.some(function (x) { return x.p === region; });
    // Pre-ticked: the TV's own country when the playlist has it, otherwise every country.
    st.sv.countries.forEach(function (x) { cc[x.p] = inList ? x.p === region : true; });
    st.ch = { cc: cc, ccNone: true, names: clone(p.names || Names.defaults()), events: clone(p.events || {}), feed: st.sv.feeds.pairs ? 'east' : 'both', feedGroups: true,
      cities: {}, cityNone: true, cityGroup: true, cityHideNets: true, dividers: true, empty: true, dupes: st.sv.dupeSets ? 'fhd' : 'off', words: '',
      sports: { group: S().teamsGroup !== false, bar: S().sportsBar !== false, alerts: S().sportsAlerts !== false }, next: '' };
    if (!opts.first) fromCurrent();
    st.only = opts.only || '';
    if (st.only) neutral(st.only);
    if (st.ch.names.enabled === false && opts.first) st.ch.names.enabled = true;
    if (opts.first && st.sv.idle) st.ch.names.hideIdle = true;
    Logos.load(Library.data).then(function () { if (st && cur().id === 'logos') { st.cov = null; draw(); } });
    Log.info('tour', 'Set-up tour opened (' + st.sv.channels + ' channels, ' + st.sv.countries.length + ' countries, ' + st.sv.feeds.pairs + ' East/West pairs, ' + st.sv.locals.cities.length + ' local cities, ' + st.sv.events + ' event channels)');

  }

  /* The tour from the phone app (issue: it only ran on the TV): Settings > Playlists and accounts > the playlist > Set-up
     tour opens it as a page of rows (Settings.phone).  The same steps and choices; nothing shows on the TV,
     and Apply does what it does there.  A box it asks (words to hide groups by) comes to the phone too. */
  var phoneDone = null;
  function textOf(el) {
    var parts = [].map.call(el.children || [], function (c) { return String(c.textContent || '').replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    return parts.length ? parts.join('  ·  ') : String(el.textContent || '').replace(/\s+/g, ' ').trim();
  }
  /* The set-up tour's rows for the phone app (it asks for them instead of the TV drawing them), and what happened
     after it was applied or closed. */
  function phoneRows(pl, only) {
    if (st && st.phone && (st.only || '') !== (only || '')) st = null;          // another step's page
    if (!st && phoneDone && (phoneDone.only || '') !== (only || '')) phoneDone = null;
    if (!st) {
      if (phoneDone && Date.now() - phoneDone.at < 120000) {
        return [note(phoneDone.applied ? T('Applied on the TV.  Everything hidden stays one press away in Settings > Channels and groups.') : T('Closed without changes.')),
          action(only ? 'Again' : 'Run the set-up tour again', '', function () { phoneDone = null; init({ phone: true, pl: pl, only: only }); }, function () { return '›'; })];
      }
      init({ phone: true, pl: pl, only: only });
      if (st.only && steps().length < 2) { var why = NONE[st.only] || T('Nothing to do here for this playlist.'); st = null; return [note(why)]; }
    }
    var list = steps(), step = list[st.step], out = [];
    out.push(head(I18n.t('Step {x} of {y}: {z}', { x: st.step + 1, y: list.length, z: I18n.t(step.id === 'welcome' ? (st.first ? T('Your playlist is in') : T('Set-up tour')) : step.title) })));
    var lead = typeof step.lead === 'function' ? step.lead() : step.lead;
    if (lead) out.push(note(I18n.t(lead)));
    if (step.id !== 'welcome') { var pl = plan(); out.push(info('Keeps', I18n.t('{x} of {y} channels', { x: fmt(pl.chans), y: fmt(st.sv.channels) }))); }
    step.rows().forEach(function (it) {
      if (it.custom) { var t = textOf(it.el); if (t) out.push(note(t)); return; }
      if (it.action === remote || /on a phone or computer/i.test(it.label || '')) return;      // already on the phone
      out.push(it);
    });
    if (step.id !== 'welcome') out.push(head(''));
    if (step.id !== 'welcome' && step.id !== 'done') out.push(action('Next', '', function () { go(1); }, function () { return '›'; }));
    if (step.id === 'done') out.push(action('Apply', 'Hides what the summary says, after saving a restore point.', apply));
    if (step.id !== 'welcome') out.push(action('Back', '', function () { go(-1); }));
    if (step.id !== 'welcome' && step.id !== 'done') out.push(action('Skip to the summary', '', function () { st.step = steps().length - 1; draw(); }));
    if (step.id !== 'welcome') out.push(action('Close without changes', '', function () { finish(false); }));
    return out;
  }

  return { phoneRows: phoneRows, open: open, get isOpen() { return !!st; }, get choices() { return st && st.ch; }, keys: function (a) { return keys(a); }, plan: function () { return st && plan(); }, go: function (d) { go(d); }, get step() { return st && cur().id; } };
})();
