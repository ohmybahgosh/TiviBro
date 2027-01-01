/* Settings.  Left/right changes a value in place, OK opens or cycles, Back goes up a page. */
var Settings = (function () {
  'use strict';
  var $ = U.$, S = function () { return Store.settings; }, L = Library;
  // Shown in the language chosen (app/js/i18n.js); the rows themselves are written in English.
  function T(x, v) { return x && typeof x === 'string' && typeof I18n !== 'undefined' ? I18n.t(x, v) : x; }
  // A Stalker portal's Box model: '' is Automatic (service/stalker.js MODELS).
  var BOX_MODELS = ['', 'MAG250', 'MAG254', 'MAG256', 'MAG270', 'MAG322', 'MAG324', 'MAG351', 'MAG424', 'MAG520'];
  var nav = $('setNav'), body = $('setBody');
  /* The sections (the second Settings overhaul: things were "2-3 nested clicks" away): every setting is in a
     section, at most one page down, and a page only holds a list (each playlist, Manage groups, hidden channels, Fix
     a problem).  What used to be a page inside another section (API keys, Audio and subtitles, Remote and buttons,
     Recording, Channel names, Backups) is a section of its own, and a page's advanced settings sit at its bottom
     under an Advanced heading instead of behind another row.  PAGES: old ids that are pages now (none left);
     ALIAS: old ids, so links, older phone apps and tests still land somewhere sensible. */
  var SECTIONS = [['language', 'Language'], ['playlists', 'Playlists and accounts'], ['connect', 'Phone app and web editor'], ['guide', 'Guide'], ['channels', 'Channels and groups'],
    ['sports', 'Sports'], ['names', 'Channel and group names'], ['servers', 'Servers and storage'], ['playback', 'Playback'], ['audio', 'Audio and subtitles'], ['recording', 'Recording and live pause'], ['remote', 'Remote and buttons'],
    ['vod', 'Movies and shows'], ['media', 'My media'], ['plex', 'Plex'], ['jellyfin', 'Jellyfin'], ['reminders', 'Reminders and watchlist'], ['profiles', 'Profiles'], ['parental', 'Parental controls'], ['look', 'Appearance'], ['notices', 'Notifications'], ['keys', 'Online services'],
    ['backups', 'Backups and restore points'], ['about', 'System']];
  /* Pages that open by an id of their own (Settings.section, and the phone app's and web editor's "settings" with sec):
     [section, the row's label, or other labels it goes by].  The Arrange pages, from the phone's Movies, Shows, My
     media and Plex tabs. */
  var PAGES = { 'arrange-movies': ['vod', 'Arrange Movies shelves'], 'arrange-shows': ['vod', 'Arrange Shows shelves'],
    'arrange-media': ['media', 'Arrange Home shelves', 'Arrange shelves'], 'arrange-plex': ['plex', 'Arrange Home shelves'], 'arrange-jellyfin': ['jellyfin', 'Arrange Home shelves'] };
  var ALIAS = { lang: 'language', groups: 'channels', updates: 'about', diag: 'about', system: 'about', phone: 'connect', editor: 'connect', watchlist: 'reminders', notifications: 'notices', alerts: 'notices', popups: 'notices', apikeys: 'keys', tokens: 'keys', services: 'keys', subtitles: 'audio',
    movies: 'vod', shows: 'vod', libraries: 'media', accounts: 'playlists', appearance: 'look', trakt: 'media', buttons: 'remote', livepause: 'recording', teams: 'sports', scores: 'sports', storage: 'servers', cloud: 'servers' };
  var sec = 1, zone = 'nav', sel = 0, items = [], scrollEl = null, rowEls = [];
  /* Phone app: test builds only while the Android app is in the works (release builds show the web editor alone).
     Always on an Android box: it is the Android app, and its page carries the plain version (a Shield showed no
     Pair the TiviBro app). */
  function phoneOK() { return /alpha|beta/i.test(TIVIBRO_VERSION) || onBox(); }
  // Every section is offered (Settings > Jellyfin was hidden while it was being built).
  function shown(i) { return !!SECTIONS[i] && !(onBox() && BOX_HIDDEN.indexOf(SECTIONS[i][0]) >= 0); }
  /* The Android app's TV face (platform.js, android/tv): what only LG TVs and webOS have stays out of its Settings,
     and so does what isn't built for a box yet.  On webOS, onBox() is false and nothing here changes. */
  function onBox() { return typeof Platform !== 'undefined' && Platform.android; }
  // The box's frame-rate matching: 'off', 'play' (back when the video stops) or 'stay'; boxMatchRate was its first form.
  function boxRate() { var s = Store.settings; return s.boxRate || (s.boxMatchRate ? 'play' : 'off'); }
  /* Settings > Playback > The box's player: what an Android box's own player (BoxPlayer.kt) can be told, as box
     players offer it.  Each change opens the video again (Views.pipRestart). */
  function boxPlayerPage() {
    var s = Store.settings, out = [], save = function () { Store.saveSettings(); Views.pipRestart(); };
    out.push(head('Picture'));
    out.push(choice('Match the video\'s frame rate', 'The box switches the TV to the video\'s frame rate (24 for most films, 50 or 60 for TV), so motion is smooth.  The screen may go black for a moment when it switches.  Stay switched doesn\'t switch back between channels, so changing channels is quicker.',
      ['off', 'play', 'stay'], ['Off', 'While playing', 'Stay switched'], boxRate, function (v) { s.boxRate = v; delete s.boxMatchRate; save(); }));
    if (boxRate() !== 'off') out.push(choice('Wait after switching', 'Some TVs and receivers take a moment to show the picture and play the sound after the frame rate changes.  The video waits this long, so the start isn\'t missed.',
      [0, 1, 2, 3, 5], ['No wait', '1 second', '2 seconds', '3 seconds', '5 seconds'], function () { return +s.boxRateWait || 0; }, function (v) { s.boxRateWait = v; save(); }));
    // issue #565: doubling 25 and 30 fps defeats a TV's motion smoothing, so it can be turned off.
    if (boxRate() !== 'off') out.push(toggle('Double 25 and 30 fps', 'Plays 25 and 30 fps channels at 50 and 60 Hz.  Turn it off if your TV smooths motion itself: it then gets 25 or 30 Hz, as the channel is.',
      function () { return s.boxRateDouble !== false; }, function (v) { s.boxRateDouble = v; save(); }));
    out.push(choice('Video decoder', 'Hardware is the box\'s own video chip: smooth 4K and HDR.  Software can play a channel the chip shows wrong (green or broken pictures), with more work for the box.',
      ['hw', 'sw'], ['Hardware first', 'Software first'], function () { return s.boxDecoder || 'hw'; }, function (v) { s.boxDecoder = v; save(); }));
    out.push(toggle('Tunneled playback', 'The video chip keeps sound and picture together itself: smoother 4K on some boxes, like the Shield.  Not used while dialogue boost, night mode or even volume is on.  Turn it off if channels stutter or have no sound.',
      function () { return !!s.boxTunnel; }, function (v) { s.boxTunnel = v; save(); }));
    out.push(head('Sound'));
    out.push(toggle('Surround sound to the receiver', 'Dolby and DTS go to your soundbar or receiver as they are (passthrough).  Off: the box makes stereo sound itself, for TVs and soundbars that go silent with surround.',
      function () { return s.boxPass !== false; }, function (v) { s.boxPass = v; save(); }));
    out.push(toggle('Decoded surround as stereo', 'Surround the box decodes itself (AAC, Opus or FLAC with more than two channels, from Plex or My media) goes out as stereo, which every TV and soundbar takes.  Off: every channel, for a receiver on the box\'s HDMI that takes multichannel sound; on a TV it can crackle.',
      function () { return s.boxStereo !== false; }, function (v) { s.boxStereo = v; save(); }));
    out.push(head('The box'));
    // Open at power-on (BootReceiver): Android 10 and later need Display over other apps for it, asked here.
    out.push(toggle('Open TiviBro when the box turns on', 'Like a TV box\'s own app: TiviBro comes up by itself after the box starts.  It needs Display over other apps allowed for TiviBro; turning this on opens that setting if it isn\'t yet.',
      function () { return !!s.bootOpen; }, function (v) { s.bootOpen = v; Store.saveSettings(); Platform.setBootOpen(v); if (v && Platform.overlay() === false && !Platform.askOverlay()) U.toast(T('This box has no such setting')); }));
    // Open on waking from standby (HelperService.wokeUp, discussion #624): most boxes sleep rather than power off.
    out.push(toggle('Open TiviBro when the box wakes from standby', 'TiviBro comes up by itself when you wake the box with the remote, over the home screen.  The same Display over other apps permission as above.',
      function () { return !!s.wakeOpen; }, function (v) { s.wakeOpen = v; Store.saveSettings(); Platform.setWakeOpen(v); if (v && Platform.overlay() === false && !Platform.askOverlay()) U.toast(T('This box has no such setting')); }));
    out.push(head('Buffer'));
    // Each size's numbers are BoxPlayer.kt's load control (normal: ExoPlayer's own defaults).
    out.push(noted(choice('Buffer before playing', 'How much video the box keeps ahead.  Larger rides out a shaky connection; smaller starts channels sooner.',
      ['small', 'normal', 'large'], ['Smaller', 'Normal', 'Larger'], function () { return s.boxBuffer || 'normal'; }, function (v) { s.boxBuffer = v; save(); }), [
      'Starts after about a second and holds up to 30 seconds.  For a wired or fast, steady connection.',
      'Starts after about 2½ seconds and holds up to 50.  The usual balance of a quick start and a steady picture.',
      'Starts after about 4 seconds and holds up to 2 minutes.  Fewer freezes on Wi-Fi or a shaky provider.'
    ]));
    return out;
  }
  // Sections a box leaves out for now (none: recording goes to the box's storage, its USB drives or a share).
  var BOX_HIDDEN = [];
  /* Advanced settings (was Appearance > Advanced view, and before that Settings shown): the ones people set once or
     only to troubleshoot sit at the bottom of their page under an Advanced heading, always there, never behind
     another row.  The phone and the web editor see the same rows (rowsOf). */
  var ADV = ['Profile details', 'Start learning again', 'Start-up buffer', 'Read-ahead', 'Keep behind playhead', 'Freeze detection', 'Reconnect attempts',
    'Player engine', 'Channels with their own player', 'Stream format', 'Channels with their own format', 'Connection', 'Network helper', 'Buffer meter', 'Buffer info on demand',
    'Memory-safe playback', 'Fallback audio language',
    'Keep downloaded subtitles', 'Audio converter', 'Learn a button', 'Button tester', 'Reset every button', 'Detailed logging', 'User-Agent', 'Provider guide time offset',
    'Reset watch time', 'View network helper log', 'Clear log', 'What this TV can play', 'What this box can play', 'Report a problem in the menu', 'Count this TV in the install numbers', 'Count this box in the install numbers'];
  function advanced(it) { return !!(it && !it.head && !it.preview && !it.keep && ADV.indexOf(it.label) >= 0); }
  /* Headings added before a row, so no part of a page runs long on the TV (where each heading is a part of its
     own in the list on the left).  Only headings: every row stays where it was, and the phone and the web
     editor show the same headings. */
  var SPLIT = { 'Audio language': 'Sound', 'Subtitles automatically': 'Subtitles', 'Subtitle colour': 'How subtitles look',
    'Order categories': 'Categories', 'Reload movies and shows now': 'New titles', 'Play the next one automatically': 'While watching',
    'Text size': 'Text and panels', 'Channel logos': 'Logos and numbers', 'Show clock': 'Clock and info panel',
    'Arrange Home shelves': 'Shelves', 'Groups in the list': 'Special groups' };
  function split(list) {
    var out = [];
    list.forEach(function (it, i) {
      var h = it && !it.head && !it.raw && SPLIT[it.label], prev = out[out.length - 1];
      if (h && !(prev && prev.head)) out.push(head(h));
      out.push(it);
    });
    return out;
  }
  /* Find in this list: a page with more than 25 settings (82 cricket teams, Merge groups, Hidden channels) starts with
     a row to type a few letters; only the rows with them in their name stay, under their headings, until Show all.
     Kept by the page's title (the TV, the phone and the web editor share it), cleared when the TV leaves the page. */
  var FIND = {}, FIND_AT = 25;
  function findable(list, title) {
    var key = String(title || ''), rows = list.filter(function (it) { return !it.head && !it.info && !it.preview; });
    if (rows.length <= FIND_AT) return list;
    var q = FIND[key] || '', out = [action('Find in this list…', '', function () {
      UI.prompt(T('Find in this list'), q, function (t) { FIND[key] = String(t || '').trim(); build(); }, T('A few letters of a name.'));
    }, function () { return q ? I18n.raw(q) : ''; })];
    if (!q) return out.concat(list);
    var low = q.toLowerCase(), hd = null, kept = [];
    list.forEach(function (it) {
      if (it.head) { hd = it; return; }
      if (it.info || it.preview) return;
      if (String(T(it.label)).toLowerCase().indexOf(low) < 0 && String(it.label && it.label.s != null ? it.label.s : it.label).toLowerCase().indexOf(low) < 0) return;
      if (hd) { kept.push(hd); hd = null; }
      kept.push(it);
    });
    out.push(action('Show all', '', function () { FIND[key] = ''; build(); }));
    return out.concat(kept.length ? kept : [info('Nothing here has that in its name.', '')]);
  }
  // A page's rows as shown: headings added (split), Find on a long list inside a section (sub), Advanced last.
  function shape(fn, title, sub) {
    var list = split((fn() || []).filter(Boolean));
    if (sub) list = findable(list, title);
    if (fn.adv) return list;
    var out = [], adv = [];
    list.forEach(function (it) { if (advanced(it)) adv.push(it); else out.push(it); });
    if (!adv.length) return list;
    // A heading left with nothing under it goes.
    out = out.filter(function (it, i) { if (!it.head) return true; var nx = out[i + 1]; return !!(it.label === '' || (nx && !nx.head)); });
    return out.concat([head('Advanced')], adv);
  }
  function title(sct) { if (sct[0] === 'connect' && !phoneOK()) return 'Web editor'; return sct[0] === 'about' && typeof Update !== 'undefined' && Update.state && Update.state.state === 'available' ? sct[1] + '  ·  update ready' : sct[1]; }
  /* In the menu: the section's name in the language, and Language always says "Language" in English too,
     so whoever can't read the language TiviBro is in can still find it. */
  function navTitle(s) {
    var tr = title(s).split('  ·  ').map(T).join('  ·  ');
    return s[0] === 'language' && tr.indexOf('Language') !== 0 ? tr + '  ·  Language' : tr;
  }
  /* sec -1: Search settings, the first row of the menu (findPage). */
  var stack = [];               // sub-pages: [{ title, fn, sel }]

  function cyc(list, cur, dir) { var i = list.indexOf(cur); if (i < 0) i = 0; return list[(i + dir + list.length) % list.length]; }
  function choice(label, sub, values, labels, get, set) {
    return { label: label, sub: sub, value: function () { var i = values.indexOf(get()); return i >= 0 ? labels[i] : String(get()); },
      cycle: function (d) { set(cyc(values, get(), d)); }, values: values, labels: labels, get: get, set: set };
  }
  /* A choice with a note for each option (the buffer profiles, the player engines): what that one does and when to
     pick it.  The TV's panel shows the note of the option in use under it, so cycling through them reads each in
     turn; the phone's list and the web editor show them too (rowData's notes). */
  function noted(it, notes) { it.notes = notes; return it; }
  function toggle(label, sub, get, set) {
    return { label: label, sub: sub, value: function () { return get() ? 'On' : 'Off'; }, cycle: function () { set(!get()); }, toggle: true, get: get, set: set };
  }
  function action(label, sub, fn, value) { return { label: label, sub: sub, action: fn, value: value || function () { return ''; } }; }
  // A heading.  phone: its words on the phone and in the web editor, for one that names the remote's buttons.
  function head(t, phone) { return phone != null ? { head: true, label: t, phoneLabel: phone } : { head: true, label: t }; }
  /* A reload or rescan while the channel plays in Settings' corner (views.js pip): on a TV short of memory
     (Player.memSafe) the channel stops first, as Settings always did, so the two never fill it together. */
  function heavy(fn) { return function () { if (Player.memSafe && Views.pipOn) Views.pipStop('a reload, on a TV short of memory'); return fn.apply(this, arguments); }; }
  function info(label, value) { return { label: label, info: true, value: function () { return value; } }; }
  /* A row that opens another section: the one place a setting lives (the TMDB token is under Online services, not in four
     places).  On the phone it opens that section there (rowData's go). */
  function link(label, sub, id, value) { var it = action(label, sub, function () { jumpTo(id); }, value || function () { return '›'; }); it.go = id; it.cls = 'jump'; return it; }
  /* Where links between sections came from: Back from the section a link opened goes back to the page and row it was
     opened from (Sports' Notifications link went to Notifications, and Back went to the Settings home).  Opening a
     section any other way (the home, the list, Search settings) starts it over.  At most 8 deep. */
  var trail = [], jumping = false;
  function jumpTo(id) {
    var from = { sec: sec, stack: stack.slice(), sel: sel, grp: grp };
    jumping = true;
    var ok = false;
    try { ok = section(id); } finally { jumping = false; }
    if (ok) { from.depth = stack.length; trail.push(from); if (trail.length > 8) trail.shift(); }
    return ok;
  }
  // The link to go back through, when Back would otherwise leave the section a link opened.
  function trailBack() { var t = trail[trail.length - 1]; return t && stack.length <= t.depth ? t : null; }
  /* Rows that live in another section, linked from here, where people look for them too (the logo library from
     Guide, live pause from Playback).  Every setting has one home: here it is a link with its name, what it is set
     to now and where it lives, and OK opens that section on that row (the phone too, through go and lit).  The
     row is found by label in that section's own list; a label that section doesn't show right now (Logo library
     style with the library off) is left out.  Never nested, so two sections can link both ways. */
  var alsoBusy = false;
  function also(id, labels) {
    var fn = SEC_FNS[id] || BY_ID[id];
    if (alsoBusy || !fn) return [];
    var list = [];
    alsoBusy = true;
    try { list = (fn() || []).filter(Boolean); } catch (e) { list = []; }
    alsoBusy = false;
    return labels.map(function (l) { return list.filter(function (it) { return !it.head && it.label === l; })[0]; }).filter(Boolean).map(function (it) { return homeLink(id, it); });
  }
  // A link to a setting's home (also): its name, its value now, "In Playback", and OK opens Playback on it.
  function homeLink(id, it) {
    var where = SECTIONS.filter(function (x) { return x[0] === id; })[0], name = where ? title(where) : id;
    var r = link(it.label, I18n.raw(T('In {x}', { x: T(name) })), id, function () { var v = ''; try { v = it.value ? String(it.value() || '') : ''; } catch (e) {} return v && v !== '›' ? v : '›'; });
    r.action = function () { if (jumpTo(id)) showRow(it.label); };
    r.lit = it.label;
    return r;
  }
  function page(label, sub, title, fn, value) { var it = action(label, sub, function () { push(title, fn); }, value || function () { return '›'; }); it.page = { title: title, fn: fn }; return it; }
  // A setting changed: kept, the page drawn again, and the phone's copy of Settings made again soon (setsnap.js).
  function save(rebuild) { Store.saveSettings(); if (typeof SetSnap !== 'undefined') SetSnap.soon(); if (rebuild) build(); else paint(); }
  function push(title, fn) { stack.push({ title: title, fn: fn, sel: sel }); sel = 0; build(); }
  function pop() { var p = stack.pop(); if (p) FIND[String(p.title || '')] = ''; sel = p ? p.sel : 0; build(); }
  function relist() { L.dirty(); Views.refreshLists(true); }
  function when(t) { if (!t) return 'never'; var d = new Date(t); return d.toLocaleDateString(U.loc ? U.loc() : undefined, { month: 'short', day: 'numeric' }) + ' ' + U.hhmm(t); }

  var REFRESH = [-1, 6, 12, 24, 48, 168, 0], REFRESH_L = ['Every app start', 'Every 6 hours', 'Every 12 hours', 'Every day', 'Every 2 days', 'Every week', 'Only when I ask'];

  /* ---------- playback ---------- */
  function playback() {
    var s = S(), out = [];
    var P = Player.PRESETS;
    out.push(head('Buffering'));          // every page starts under a heading, as the rest do
    /* Each profile's note gives its numbers (Player.PRESETS: start, the most held ahead, a freeze recovered after)
       and when to pick it.  tests/unit/settings-help.test.js keeps the numbers in step with PRESETS. */
    out.push(noted(choice('Buffer profile',
      'How much video TiviBro holds before and while it plays.  More means fewer freezes on a shaky stream; less means channels start sooner.  A live channel only banks what the provider sends ahead of real time, often 10 to 40 seconds, so the bigger profiles mostly start safer rather than hold more.  Not sure?  Keep Automatic.  Buffer info shows the most a channel has reached.',
      ['auto', 'low', 'balanced', 'stable', 'max', 'custom'], ['Automatic', P.low.label, P.balanced.label, P.stable.label, P.max.label, 'Custom'],
      function () { return s.buffer; }, function (v) { s.buffer = v; save(true); Views.pipRestart(); }), [
      'Recommended.  Learns each provider as you watch: a quick start where its streams are steady, a bigger cushion where they run dry.  Nothing to tune.',
      'Starts in half a second and holds up to 10 seconds, staying close to live.  For a fast, steady connection and lots of channel flipping.  A hiccup is more likely to freeze the picture.',
      'Starts after 2 seconds and holds up to 30.  A good middle for most homes and providers.',
      'Starts after 4 seconds and holds up to 45, and waits longer before treating a pause as a freeze.  For Wi-Fi, or a provider that drops now and then.',
      'Starts after 8 seconds and holds up to 60, with the most reconnect tries.  For a weak connection, or a game you can\'t miss.  Channels take the longest to start.',
      'Set each number yourself, under Advanced at the bottom of this page: the start-up buffer, read-ahead, what stays behind, freeze detection and reconnect tries.'
    ]));
    var cur = s.buffer === 'custom' || s.buffer === 'auto' ? null : P[s.buffer];
    if (s.buffer === 'auto' && window.PlayMemo) {
      var known = PlayMemo.summary();
      out.push(info('Profile details', known.length ? known.slice(0, 3).map(function (k) {
        return k.host.replace(/:\d+$/, '') + ': ' + k.why + ', starts at ' + k.prebuffer + 's (' + (k.hours < 1 ? Math.round(k.hours * 60) + ' min' : Math.round(k.hours) + ' h') + ' watched)';
      }).join('; ') : 'Learns as you watch: starts at ' + PlayMemo.LEARNING.prebuffer + 's until a provider has shown how steady it is'));
      out.push(action('Start learning again', 'Forget what TiviBro learned about your providers and channels: how steady each provider is, the cushion each channel earned, and which player each channel needs.', function () { PlayMemo.reset(); U.toast('TiviBro will learn your providers again'); build(); }));
    }
    if (cur) out.push(info('Profile details', 'starts at ' + cur.prebuffer + 's, holds up to ' + cur.ahead + 's, refills to ' + Math.max(2, cur.prebuffer * 1.5) + 's'));
    // Memory-safe changes what a profile can hold: say so here, where the profiles are picked (issue #121).
    if (Player.memSafe) out.push(info('Memory-safe playback is on', Player.memSafe + '.  Each channel holds about 24 MB of video ahead: the full profile on most channels, less on a heavy 4K one.  Settings > Playback > Memory-safe playback.'));
    if (s.buffer === 'custom') {
      var c = s.custom;
      out.push(choice('Start-up buffer', 'Seconds buffered before a channel starts playing.', [0.5, 1, 2, 3, 4, 6, 8, 10, 15], ['0.5 seconds', '1 second', '2 seconds', '3 seconds', '4 seconds', '6 seconds', '8 seconds', '10 seconds', '15 seconds'], function () { return +c.prebuffer; }, function (v) { c.prebuffer = v; save(); Views.pipRestart(); }));
      out.push(choice('Read-ahead', 'The most the player downloads ahead while playing.  Movies can fill it; live channels usually stay lower, since the provider only sends a little ahead of real time.', [10, 20, 30, 45, 60, 90, 120], ['10 seconds', '20 seconds', '30 seconds', '45 seconds', '60 seconds', '90 seconds', '120 seconds'], function () { return +c.ahead; }, function (v) { c.ahead = v; save(); Views.pipRestart(); }));
      out.push(choice('Keep behind playhead', 'Lower saves TV memory on long sessions.', [2, 4, 8, 12, 20, 30], ['2 seconds', '4 seconds', '8 seconds', '12 seconds', '20 seconds', '30 seconds'], function () { return +c.back; }, function (v) { c.back = v; save(); Views.pipRestart(); }));
      out.push(choice('Freeze detection', 'How long a frozen picture is tolerated before the player recovers it.', [3, 4, 6, 8, 10, 15, 20], ['3 seconds', '4 seconds', '6 seconds', '8 seconds', '10 seconds', '15 seconds', '20 seconds'], function () { return +c.stall; }, function (v) { c.stall = v; save(); Views.pipRestart(); }));
      out.push(choice('Reconnect attempts', 'Tries before giving up on a channel.  The budget resets after 30 seconds of clean playback.', [3, 5, 8, 12, 20, 50], ['3', '5', '8', '12', '20', '50'], function () { return +c.retries; }, function (v) { c.retries = v; save(); Views.pipRestart(); }));
    }
    out.push(choice('Buffer meter', 'Shows how many seconds of video are banked, in fullscreen.', ['auto', 'always', 'off'], ['When low', 'Always', 'Off'], function () { return s.meter; }, function (v) { s.meter = v; save(); }));
    out.push(choice('Buffer info on demand', Keymap.bufferHint() + ' shows the buffer meter and stream info, even with the meter off.  Press again to hide it.  Any button can do this: Settings > Remote and buttons.',
      [5, 10, 30, 0], ['5 seconds', '10 seconds', '30 seconds', 'Until pressed again'], function () { return s.meterPeek == null ? 10 : +s.meterPeek; }, function (v) { s.meterPeek = v; save(); }));
    // The player itself: everything here but the box's own rows sits under Advanced (ADV), so the heading is the box's.
    if (onBox()) out.push(head('Player'));
    out.push(noted(choice('Player engine',
      'Automatic uses the built-in demuxer for fine buffer control and falls back to the TV player when a server blocks it.  TV player uses the least CPU but ignores buffer settings.  One channel can have its own: hold OK on it > Player.',
      ['auto', 'mse', 'native'], ['Automatic', 'Built-in demuxer', 'TV player'], function () { return s.engine; }, function (v) { s.engine = v; save(); Views.pipRestart(); }), [
      'Recommended.  The built-in demuxer where it can, the TV player where a server or a stream needs it.',
      'Always TiviBro\'s own player: the buffer profile, Keep the picture while reconnecting and the buffer meter all work.  A server that blocks it won\'t play.',
      'The TV\'s own player: the least work for the TV and the widest support, but the buffer profile doesn\'t apply.  Try it when one channel stutters or won\'t start.'
    ]));
    // Channels with a player of their own (Hold OK on a channel > Player).
    var ownP = Object.keys(Store.edits.engineFor || {});
    if (ownP.length) out.push(action('Channels with their own player', ownP.slice(0, 4).map(function (k) { var c = L.find(k); return c ? L.name(c) + ': ' + (Store.edits.engineFor[k] === 'native' ? T('TV player') : T('Built-in demuxer')) : ''; }).filter(Boolean).join(',  ') + (ownP.length > 4 ? '  …' : ''), function () {
      UI.confirm('Use the Player engine above for every channel?', 'Clear ' + ownP.length + (ownP.length === 1 ? ' channel' : ' channels'), function () { Store.edits.engineFor = {}; Store.saveEdits(); build(); U.toast('Every channel uses the Player engine above'); });
    }, function () { return String(ownP.length); }));
    // An Android box: its own player (app/js/boxvideo.js), for surround sound to the receiver and HDR.  On by default (store.js).
    if (onBox() && Platform.box) out.push(toggle('Use the box\'s own player', 'Plays with the box\'s own player: Dolby and DTS sound go to your soundbar or receiver, and HDR shows as the TV can.  New: if something won\'t play, turn it off.',
      function () { return !!s.boxPlayer; }, function (v) { s.boxPlayer = v; save(); Views.pipRestart(); }));
    // Home while something plays full screen: keep it playing in a small window (boxapp.js).  On unless turned off; not
    // in the Google Play build, where only Options > Picture in picture makes it small (BoxApp.pipAutoCan).
    if (onBox() && typeof BoxApp !== 'undefined' && BoxApp.pipCan() && (!BoxApp.pipAutoCan || BoxApp.pipAutoCan())) out.push(toggle('Picture in picture on Home', 'Home while a channel or video plays full screen keeps it playing in a corner over the box\'s home screen and other apps.  OK on it there brings TiviBro back.',
      function () { return s.boxPip !== false; }, function (v) { s.boxPip = v; save(); }));
    // Continue watching and Favorites on the box's own home screen (boxapp.js).  On unless turned off.
    if (onBox() && typeof BoxApp !== 'undefined' && BoxApp.homeCan()) out.push(toggle('Rows on the box\'s home screen', 'Movies and episodes you\'re part-way through in the box\'s Continue watching, and your Favorites in a row of their own on Android TV\'s home screen.',
      function () { return s.boxHome !== false; }, function (v) { s.boxHome = v; save(); BoxApp.sendHome(); }));
    if (onBox() && Platform.box && s.boxPlayer) out.push(page('The box\'s player', 'Frame rate, surround sound, tunneled playback, decoders and buffer, for the box\'s own player.', 'The box\'s player', boxPlayerPage, function () { return boxRate() === 'off' ? T('Frame rate off') : T('Frame rate on'); }));
    if (Store.playlist.type === 'xtream') out.push(noted(choice('Stream format', 'MPEG-TS usually switches channels faster.  HLS copes better with a weak connection.  One channel can have its own: hold OK on it > Stream format.',
      ['ts', 'm3u8'], ['MPEG-TS', 'HLS'], function () { return s.format; }, function (v) { s.format = v; save(); Views.pipRestart(); }), [
      'One long stream: channels switch faster and use less of the provider.  The usual choice.',
      'Short pieces fetched one by one: rides out a weak or busy connection better, and some providers only send HLS.  Channels take a moment longer to start.'
    ]));
    // Channels with a stream format of their own (Hold OK on a channel > Stream format).
    var own = Object.keys(Store.edits.streamFmt || {});
    if (own.length) out.push(action('Channels with their own format', own.slice(0, 4).map(function (k) { var c = L.find(k); return c ? L.name(c) + ': ' + (Store.edits.streamFmt[k] === 'hls' ? 'HLS' : 'MPEG-TS') : ''; }).filter(Boolean).join(',  ') + (own.length > 4 ? '  …' : ''), function () {
      UI.confirm('Use the setting above for every channel?', 'Clear ' + own.length + (own.length === 1 ? ' channel' : ' channels'), function () { Store.edits.streamFmt = {}; Store.saveEdits(); build(); U.toast('Every channel uses the setting above'); });
    }, function () { return String(own.length); }));
    // A box needs no word about webOS (two literal texts, so both are translated).
    out.push(noted(choice('Connection', onBox() ? T('Automatic uses the network helper: a part of TiviBro that runs in the background on the box and fetches your channels, guide and streams for the app.  Direct asks the provider straight from the app, which only works with servers that allow it.  Channel lists still load through the helper when it runs, so a big one can\'t close TiviBro.')
      : T('Automatic uses the network helper: a part of TiviBro that runs in the background on the TV and fetches your channels, guide and streams for the app.  webOS needs it for most providers.  Direct asks the provider straight from the app, which only works with servers that allow it.  Channel lists still load through the helper when it runs, so a big one can\'t close TiviBro.'),
      ['auto', 'direct'], ['Automatic (recommended)', 'Direct'], function () { return s.network || 'auto'; }, function (v) { s.network = v; save(); Views.pipRestart(); }), [
      'The network helper fetches for the app: it works with nearly every provider.',
      'The app asks the provider itself.  Only for servers that allow it, or to test whether the helper is the problem.'
    ]));
    out.push(info('Network helper', Net.port ? 'running' : 'not running'));
    out.push(head('Picture'));
    // A film shape set from the quick menu (Aspect > Film shape…) shows by its name and stays in the cycle.
    var aspV = Player.ASPECTS.map(function (a) { return a[0]; }), aspL = Player.ASPECTS.map(function (a) { return a[1]; }), aspOn = Player.displayFor(null);
    if (Player.filmShape(aspOn) || Player.wideBy(aspOn)) { aspV.push(aspOn); aspL.push(Player.aspectName(aspOn)); }
    out.push(choice('Aspect', 'The shape of the picture for every channel and video: Original, Fill (stretched to the screen), Zoom (fills it, edges cropped), 4:3, 14:9 (a little wider than 4:3), 16:9 (for a squashed picture), 21:9 (a 2.35:1 film fills the screen) or 4:3 to 16:9.  A channel or video can have its own from the quick menu, which also has Film shape for any wide film (IMAX 1.90, 2.39 and so on) and Stretch wider for a picture squeezed sideways.',
      aspV, aspL, function () { return Player.displayFor(null); }, function (v) { Player.setAspect(v, null); save(); }));
    out.push(choice('HDR and Dolby Vision', 'Automatic plays Dolby Vision through the TV player, which switches the screen into Dolby Vision itself, and keeps HDR10 and HLG on the built-in player for its steadier buffering.  Choose TV player for all HDR if HDR pictures look washed out or grey.',
      ['auto', 'tv', 'builtin'], ['Automatic', 'TV player for all HDR', 'Built-in player'], function () { return s.hdrRoute || 'auto'; }, function (v) { s.hdrRoute = v; save(); Views.pipRestart(); }));
    // How LG TVs show a UHD Blu-ray's Dolby Vision: not a box's question.
    if (!onBox()) out.push(choice('Dolby Vision 7 (UHD Blu-ray)', 'A UHD Blu-ray remux\'s Dolby Vision (profile 7) shows only as HDR10 on LG TVs.  Automatic: played as profile 8.1 through the converter, in Dolby Vision (the base picture with its Dolby Vision brightness data, as dovi_tool makes it).  Off: HDR10, as before.',
      ['auto', 'off'], ['Automatic, in Dolby Vision', 'Off, HDR10'], function () { return s.dv7 === 'off' ? 'off' : 'auto'; }, function (v) { s.dv7 = v; save(); }));
    out.push(head('Switching channels'));
    out.push(toggle('Close the channel list after picking a channel', 'In fullscreen, OK on a channel in the list over the picture switches to it and closes the list.  Off, the list stays up to keep surfing, and OK on the channel playing closes it.', function () { return !!s.ovClose; }, function (v) { s.ovClose = v; save(); }));
    out.push(toggle('Channels before and after while zapping', 'With CH + and CH −, the channel before and after the one shown, on the right, with what\'s on.', function () { return s.zapSides !== false; }, function (v) { s.zapSides = v; save(); }));
    // Which way Up and Down change channel (Remote and buttons).
    out = out.concat(also('remote', ['Up and Down in fullscreen']));
    out.push(toggle('Black screen while switching', 'Hides the last picture until the next channel starts.', function () { return !!s.blackSwitch; }, function (v) { s.blackSwitch = v; save(); }));
    // The info panel: whether it comes up when switching, how long it stays (Appearance) and what it shows.
    out.push(head('Info panel'));
    out.push(toggle('Info panel when switching channels', 'Off shows just the number and name.', function () { return s.osdOnZap !== false; }, function (v) { s.osdOnZap = v; save(); }));
    out = out.concat(also('look', ['Info panel stays for']));
    out.push(toggle('Channel logo in the info panel', 'Before the channel\'s number and name.', function () { return s.osdLogo !== false; }, function (v) { s.osdLogo = v; save(); }));
    out.push(toggle('Game drawing in the info panel', 'Football: the down, the last play and where the ball is, on a field.  Hockey and basketball: the shots so far, on a rink or court.', function () { return s.osdField !== false; }, function (v) { s.osdField = v; save(); }));
    out.push(toggle('Up next poster in the info panel', 'The poster of what\'s up next, in its card, for a movie or series TMDB knows.', function () { return s.osdPoster !== false; }, function (v) { s.osdPoster = v; save(); }));
    out.push(toggle('Show stream details in the info panel', 'Resolution and which player is in use.', function () { return s.osdMedia !== false; }, function (v) { s.osdMedia = v; save(); }));
    // A channel that drops or won't play: the picture kept, another version, and the question after 12 seconds (Notifications).
    out.push(head('When a channel has trouble'));
    out.push(toggle('Keep the picture while reconnecting', 'When a channel drops for a moment, the last picture stays on screen with a small Reconnecting notice instead of going black.  Not every stream allows it (the TV player draws some itself).', function () { return s.holdFrame !== false; }, function (v) { s.holdFrame = v; save(); }));
    out.push(noted(choice('When a channel stops working', 'Switches to another version of the same channel, such as the HD copy of a Full HD channel, or one you hid.  It only happens once the player has run out of retries.',
      ['auto', 'ask', 'off'], ['Switch to another version', 'Ask me', 'Keep retrying'], function () { return s.backups || 'auto'; }, function (v) { s.backups = v; save(); }), [
      'Goes to another version by itself and says which.',
      'Asks before going to another version, so you can stay and wait.',
      'Stays on this channel and keeps trying to reconnect.'
    ]));
    out = out.concat(also('notices', ['Ask when a channel is slow to start']));
    out.push(head('Catch-up and seeking'));
    out.push(choice('Skip step', 'For Left and Right while watching catch-up or a movie.', [10, 15, 30, 60, 120], ['10 seconds', '15 seconds', '30 seconds', '1 minute', '2 minutes'], function () { return +s.skip; }, function (v) { s.skip = v; save(); }));
    out.push(choice('Rewind / fast forward step', 'For the ◀◀ and ▶▶ buttons while watching catch-up or a movie.', [30, 60, 120, 300, 600], ['30 seconds', '1 minute', '2 minutes', '5 minutes', '10 minutes'], function () { return +s.ffStep || 120; }, function (v) { s.ffStep = v; save(); }));
    // Catch-up on a channel with no programmes (views.js slotAt, discussion #506): how long each piece asked of the provider runs.
    out.push(choice('Catch-up without a guide plays', 'On a channel with no programmes in the guide, catch-up is asked of your provider in pieces of this length.  A longer piece means fewer changeovers in the middle of a show, where a few seconds can be lost.',
      [1, 2, 3], ['1 hour at a time', '2 hours at a time', '3 hours at a time'], function () { return +s.cuBlock || 2; }, function (v) { s.cuBlock = v; save(); }));
    out.push(choice('◀ on a live channel with catch-up', 'Without catch-up, ◀ always goes to the last channel.', ['rewind', 'last'], ['Rewind', 'Last channel'], function () { return s.rewindLeft === false ? 'last' : 'rewind'; }, function (v) { s.rewindLeft = v === 'rewind'; save(); }));
    // An idea from the GUI thread (discussion #36): the memory-safe mode set by hand, not only when TiviBro decides.
    out.push(noted(choice('Memory-safe playback', 'Holds at most about 24 MB of video ahead (the full buffer profile on most channels, less on a heavy 4K one) so TiviBro doesn\'t close on TVs with 1 or 2 GB.  Automatic turns it on for TVs with 1 GB, and for a few days after TiviBro closed while playing.',
      ['auto', 'on', 'off'], ['Automatic', 'Always on', 'Off'], function () { return s.memSafe || 'auto'; }, function (v) { s.memSafe = v; save(); }), [
      'On for TVs with 1 GB, and for a few days after TiviBro closed while playing.',
      'Always holds less, on any TV.  For a TV where TiviBro has closed by itself during 4K or long sessions.',
      'The buffer profile holds all it can.  Only for TVs with 2 GB or more.'
    ]));
    out.push(choice('Seek previews', 'A picture of the movie or episode where you\'re seeking to, over the bar, made on the TV from what plays (nothing of your library is read).  Automatic: with Memory-safe playback on, only for movies up to 1080p and nothing made ahead.  Red in the player too.',
      ['auto', 'on', 'off'], ['Automatic', 'On, 4K too', 'Off'], function () { return s.seekPreviews || 'auto'; }, function (v) { s.seekPreviews = v; save(); }));
    out.push(head('Intros and credits'));
    /* Skip intro and Skip credits (skipper.js), each a button, by itself or off, as Plex Pass has them.  Before
       these, one switch (skipIntro) turned both off: Off there is Off here. */
    var skipMode = function (key) { var v = s[key]; return v === 'button' || v === 'auto' || v === 'off' ? v : s.skipIntro === false ? 'off' : 'button'; };
    out.push(choice('Skip intro', 'An intro or a recap marked in the file\'s chapters or by the online databases below.  Show a button: "Skip intro" while it plays, OK skips it.  Automatically: skipped by itself, once (seek back to watch it).',
      ['button', 'auto', 'off'], ['Show a button', 'Skip automatically', 'Off'], function () { return skipMode('skipIntroMode'); }, function (v) { s.skipIntroMode = v; save(); }));
    out.push(choice('Skip credits', 'End credits marked the same way.  Skipping them brings up Up next with its countdown (the next episode, or the next movie of a collection you play), jumps to a scene after the credits, or ends the movie.  Automatically: only in the last quarter of a movie or episode.',
      ['button', 'auto', 'off'], ['Show a button', 'Skip automatically', 'Off'], function () { return skipMode('skipCreditsMode'); }, function (v) { s.skipCreditsMode = v; save(); }));
    // The intro, recap and credits of a file without chapters, from TheIntroDB and IntroDB (skipper.js, service/skipdb.js).
    out.push(toggle('Skip times from online databases', 'For a movie or episode whose file has no chapters: where its intro, recap and credits are, from TheIntroDB and IntroDB, two free community databases.  Only the title\'s TMDB or IMDb number, season and episode are sent.', function () { return s.skipOnline !== false; }, function (v) { s.skipOnline = v; save(); }));
    // Live pause and the rewind buffer, from Recording and live pause: people look for them under Playback too.
    out.push(head('Live pause'));
    out = out.concat(also('recording', ['Pause live TV', 'Live pause on the network share', 'Rewind buffer']));
    // Nobody watching (views.js idleWatch): after hours without a button press, Still watching?, then it stops.
    out.push(head('While you watch'));
    out.push(choice('Stop playback when nobody is watching', 'After this long without a button pressed (the remote or the phone app), TiviBro asks if you\'re still watching and stops a minute later if nobody answers.  It frees your provider\'s connection and spares the screen.  Recordings carry on.',
      [0, 2, 3, 4, 6], ['Never', '2 hours', '3 hours', '4 hours', '6 hours'], function () { return +s.idleStop || 0; }, function (v) { s.idleStop = v; save(); }));
    // views.js doSwitch: off, Settings and Search stop the channel instead of keeping it in their corner.
    out.push(toggle('Keep the channel playing in Settings and Search', 'The channel carries on in a corner while you look through Settings or Search.  Off, it stops when you leave the guide or Channels.  Movies, Shows and the other screens always stop it.',
      function () { return s.pipKeep !== false; }, function (v) { s.pipKeep = v; save(); }));
    out.push(toggle('Incognito', 'Nothing you watch is remembered while this is on: no Recent channels, last channel, search history, resume points or watched marks, and nothing sent to Trakt.  Plex and Jellyfin may still keep where you stopped on their server.  Turns off only here.',
      function () { return !!s.incognito; }, function (v) { s.incognito = v; save(); if (Views.incognitoMark) Views.incognitoMark(); U.toast(v ? T('Incognito on: nothing you watch is remembered') : T('Incognito off')); }));
    return out;
  }

  /* ---------- Audio and subtitles (out of Playback in the reorganisation) ---------- */
  function audioSubs() {
    var s = S(), out = [];
    out.push(action('Audio language', 'Try this language first when a channel or movie has several audio tracks.  If it is missing, the fallback language below, else the stream\'s own track.  Track language labels must be supplied by the file or stream.', function () {
      langMenu('Audio language', 'The stream\'s own choice', s.audioLang, function (v) { s.audioLang = v; save(); }, true);
    }, function () { return langName(s.audioLang, 'Stream\'s choice'); }));
    out.push(action('Fallback audio language', 'Used when your preferred audio language is missing.  Off keeps the stream\'s own track.', function () {
      langMenu('Fallback audio language', 'Off (the stream\'s own track)', s.audioFallback, function (v) { s.audioFallback = v; save(); });
    }, function () { return langName(s.audioFallback, 'Off'); }));
    out.push(toggle('Prefer surround sound', 'Picks the 5.1 or Dolby track when there is one in that language.  Your soundbar or TV needs to support it.', function () { return !!s.audioSurround; }, function (v) { s.audioSurround = v; save(); }));
    out = out.concat(converterRows());
    out.push(action('Subtitles automatically', 'Turns subtitles on when a stream includes them.  You can still switch them from OK in fullscreen.', function () {
      UI.menu('Subtitles automatically', [{ label: 'Off', sub: !s.autoSubs ? 'on' : '', action: function () { s.autoSubs = false; save(); } },
        { label: 'Any language', sub: s.autoSubs && !s.subsLang ? 'on' : '', action: function () { s.autoSubs = true; s.subsLang = ''; save(); } }]
        .concat(U.LANGS.map(function (l) { return { label: l[1] + ' only', sub: s.autoSubs && s.subsLang === l[0] ? 'on' : '', action: function () { s.autoSubs = true; s.subsLang = l[0]; save(); } }; })));
    }, function () { return !s.autoSubs ? 'Off' : s.subsLang ? langName(s.subsLang) : 'Any language'; }));
    out.push(toggle('Closed captions', 'Live TV in fullscreen, when the channel sends them (most US channels do).  Also in the quick menu (OK in fullscreen), for every channel at once.  Not with the TV player.', function () { return !!s.cc; }, function (v) { Player.setCC(v); }));
    out.push(choice('Caption size', 'The size of closed captions sent with live TV channels.  Subtitles have their own size below.', ['s', 'm', 'l'], ['Small', 'Medium', 'Large'], function () { return s.ccSize || 'm'; }, function (v) { s.ccSize = v; save(); }));
    out.push(choice('Subtitle colour', 'For subtitles in movies, shows and channels.  Closed captions keep the channel\'s own colours.', ['white', 'yellow', 'gold', 'cyan', 'green'], ['White', 'Yellow', 'Gold', 'Light blue', 'Light green'],
      function () { return s.subColor || 'white'; }, function (v) { s.subColor = v; Views.applyLook(); save(); }));
    out.push(choice('Subtitle size', 'For subtitles in movies, shows and recordings, and those from OpenSubtitles.', ['s', 'm', 'l', 'xl'], ['Small', 'Medium', 'Large', 'Extra large'], function () { return s.subSize || 'm'; }, function (v) { s.subSize = v; Views.applyLook(); save(); }));
    out.push(choice('Subtitle background', 'Outline keeps the picture clear; a box is easier to read over bright scenes.', ['outline', 'box', 'solid'], ['Outline', 'See-through box', 'Black box'],
      function () { return s.subBack || 'outline'; }, function (v) { s.subBack = v; Views.applyLook(); save(); }));
    out.push(choice('Subtitle position', 'Higher keeps the lines clear of a picture\'s own captions or a score bar.  For subtitles TiviBro draws (most of them); the TV\'s own keep their place.  Also in the player: Subtitles > Size and style.', ['low', '', 'up1', 'up2', 'up3'], ['Lowest', 'Normal', 'A little higher', 'Higher', 'Highest'], function () { return s.subPos || ''; }, function (v) { s.subPos = v; Views.applyLook(); save(); }));
    out.push(choice('Subtitle brightness', 'Dimmer white lines are easier on the eyes in a dark room, and on an OLED.', ['', '90', '75', '60'], ['Full', '90 %', '75 %', '60 %'], function () { return s.subBright || ''; }, function (v) { s.subBright = v; Views.applyLook(); save(); }));
    out.push(toggle('Bold subtitles', 'Thicker letters, easier to read from across the room or over a busy picture.', function () { return !!s.subBold; }, function (v) { s.subBold = v; Views.applyLook(); save(); }));
    out.push(toggle('Leave out sound notes', 'Hearing-impaired notes such as [door slams] and (music), and speakers\' names in capitals, are left out.  For subtitles TiviBro draws (most of them).', function () { return !!s.subSdh; }, function (v) { s.subSdh = v; save(); }));
    out.push(head('Subtitles from OpenSubtitles'));
    out.push(action('Subtitle languages', 'For Find subtitles (Subtitles in a movie or show\'s menu).  Several at once: English and Spanish (Latin America), say.', function () { Subs.langMenu(function () { build(); }); },
      function () { return Subs.langs().map(Subs.langName).join(', '); }));
    // The key and sign-in are under Settings > Online services, with TMDB's token.
    out.push(serviceLink('OpenSubtitles', Subs.configured ? 'OpenSubtitles key saved' : 'Set up OpenSubtitles…', function () { return Subs.configured ? (Subs.user ? T('Signed in') : T('Set up')) : T('Not set up'); }));
    out.push(choice('Keep downloaded subtitles', 'A movie or episode you come back to gets its subtitles and timing again, without another download.  Kept on this TV only.', [0, 1, 3, 7], ['Off', '1 day', '3 days', 'A week'],
      function () { return s.keepSubs === 0 ? 0 : +s.keepSubs > 0 ? +s.keepSubs : 7; }, function (v) { s.keepSubs = v; if (!v) Subs.forgetKept(); save(); }));
    // Audio sync (avsync.js): last on the page, so the rows above keep their places for the phone app.
    if (typeof AvSync !== 'undefined') {
      out.push(head('Audio sync'));
      var how = info('Sound ahead of or behind the picture', AvSync.count() ? '' : 'None set');
      how.sub = 'While it plays: OK > Audio sync, or Options (Red) > Audio sync.  ◀ ▶ move the sound 20 ms at a time, ▲ ▼ 100 ms, while you watch someone talk.  Kept for that channel, movie or episode.  The Red, Green or Yellow button can open it too (Remote and buttons).';
      out.push(how);
      var n = AvSync.count();
      if (n) out.push(action(I18n.raw(I18n.t('Forget audio sync for {n} channels and movies', { n: n })), 'Every one plays its sound as sent again.', function () { AvSync.forgetAll(); U.toast('Audio sync forgotten'); build(); }));
    }
    /* Turned on while the TV's player has the sound: the stream starts again on TiviBro's (Player.resync).  On
       TiviBro's player already, Dialog.set changed it in place. */
    // The converter takes the setting when the stream starts: what plays starts again with it.
    // Through Views when it's there: a channel in the rewind buffer has to leave it for the boost (Views.soundChanged).
    function dialogMoved() { if (typeof Views !== 'undefined' && Views.soundChanged) Views.soundChanged(); else if (typeof Player !== 'undefined' && Player.current && Player.resync) Player.resync(); }
    // Dialogue boost, night mode and even volume (dialog.js): last, after Audio sync, so the rows above keep their places for the phone app.
    if (typeof Dialog !== 'undefined') {
      out.push(head('Dialogue'));
      out.push(choice('Dialogue boost', 'Voices clearer over music and effects: what both speakers share (where voices are) is lifted, the low boom trimmed and the voice band brought forward.  While it\'s on, the sound goes through the audio converter and comes back as stereo Dolby Digital: a channel takes a second or two longer to start, the rewind buffer isn\'t used, and sound isn\'t sent straight to a soundbar (passthrough).',
        ['off', 'low', 'high'], ['Off', 'Low', 'High'], function () { return Dialog.level(); }, function (v) { Dialog.set(v, null); dialogMoved(); }));
      out.push(toggle('Night mode', 'Loud scenes brought down and quiet talk brought up, for watching with the volume low.  Works with or without dialogue boost.',
        function () { return S().nightMode === true; }, function (v) { Dialog.set(null, v); dialogMoved(); }));
      out.push(toggle('Even out the volume', 'A loud advert or explosion is brought down and a quiet scene brought up, over a few seconds, so the volume can stay where it is.  Works with or without the two above, through the audio converter in the same way (stereo Dolby Digital).',
        function () { return S().levelVolume === true; }, function (v) { Dialog.set(null, null, v); dialogMoved(); }));
    }
    // DTS and TrueHD decoded on a rooted TV: last of all, so the rows above keep their places for the phone app.
    out = out.concat(tvDecoderRows());
    // USB headphones and speakers on a rooted TV: after those, for the same reason.
    out = out.concat(usbRows());
    return out;
  }

  /* ---------- DTS and TrueHD on a rooted TV (helper: soundpack.js, the DTS Restore Plus project's package) ----------
     A toggle and where it stands.  Turning it on downloads their package, runs their firmware check and their
     install in the background: asked again every 3 s until it's done. */
  var decSt = { st: null, at: 0, polls: 0 };
  function decAsk(body) {
    return Convert.tvDecoders(body).then(function (j) {
      decSt.st = j; decSt.at = Date.now(); paint();
      // Still working (download, install or removal): ask again shortly, for up to 3 minutes.
      if ((j.state === 'busy' || j.state === 'getting') && decSt.polls++ < 60) setTimeout(function () { decAsk(null).catch(function () {}); }, 3000);
      else decSt.polls = 0;
      return j;
    });
  }
  function decLine() {
    var j = decSt.st || {};
    if (j.state === 'getting') return T('Downloading it: {n}%', { n: j.percent || 0 });
    if (j.state === 'busy') return T('Working on it (the TV\'s video player restarts for a moment)');
    if (j.state === 'on') return j.by === 'other' ? T('On, turned on by the DTS Enabler app (turn it off there)') : T('On: DTS and TrueHD play as they are');
    if (j.refused) return T('Not for this TV: {x}', { x: j.reason || j.verdict || '' });
    if (j.result === 'failed') return T('It didn\'t turn on: {x}', { x: j.verdict || '' });
    if (j.error) return T('Couldn\'t get it: {x}', { x: j.error });
    return j.state ? T('Off: DTS and TrueHD are converted to Dolby Digital') : T('Checking…');
  }
  function tvDecoderRows() {
    // LG's decoders and the Homebrew Channel: nothing of it on an Android box (platform.js, android/tv).
    if (typeof Convert === 'undefined' || !Convert.tvDecoders || onBox()) return [];
    var rooted = typeof Update !== 'undefined' && Update.state && Update.state.installer === 'hbchannel', out = [head('DTS and TrueHD on this TV')];
    if (!rooted) return out.concat([info('DTS and TrueHD decoders', 'On a rooted TV (the Homebrew Channel), TiviBro can put back the DTS and Dolby TrueHD decoders LG left out.  On this TV they\'re converted to Dolby Digital instead.')]);
    if (Date.now() - decSt.at > 30000) { decSt.at = Date.now(); decAsk(null).catch(function () {}); }
    out.push(toggle('Decode DTS and TrueHD on the TV', 'Puts back the decoders LG left out, so DTS (DTS-HD MA too) and Dolby TrueHD play at full quality, 7.1 included, instead of being converted to Dolby Digital.  Only on TV firmware it has been checked on.  It is the DTS Restore Plus project\'s work (josippapez on GitHub), which TiviBro downloads (about 31 MB) and turns on for you.  Turning it on or off restarts the TV\'s video player for a moment.  Off: everything as LG made it again.',
      function () { return !!(decSt.st && decSt.st.state === 'on'); }, function (v) {
        U.toast(v ? T('Turning on DTS and TrueHD…') : T('Turning off DTS and TrueHD…'));
        decAsk({ on: v }).catch(function (e) { decSt.at = Date.now(); paint(); U.toast(T('Couldn\'t change DTS and TrueHD: {x}', { x: e && e.message || '' }), 8000); });
      }));
    var line = info('Status', ''); line.value = decLine; out.push(line);
    return out;
  }

  /* ---------- USB headphones and speakers on a rooted TV (helper: usbaudio.js, USB Audio's own script) ----------
     LG's own "USB Device" sound output, which it offers on one model only, shared with the USB Audio app: either
     turns it on, and it stays on while either wants it.  Asked again every 30 s while the page is open (a device
     plugged in or out). */
  /* Settings > System > Storage (service/usage.js): each kind of thing TiviBro keeps on the TV and its size, what
     playlists that are gone left (rogerinho131, Dec 1: a deleted playlist's movie lists never gave their space back),
     and clearing the pictures and guides it keeps, which come back by themselves. */
  var useSt = { u: null, at: 0, busy: false };
  // Each area's name (written out with T so the text finder sees them).
  function useName(id) {
    return { guide: T('Guides'), kv: T('Playlists, lists and restore points'), vod: T('Movie and show lists'), 'media-v3': T('My media libraries'),
      plexpics: T('Pictures kept for Plex'), convert: T('Audio converter\'s working space'), saver: T('Screensaver videos'), bin: T('Audio converter and SMB programs') }[id] || id;
  }
  function useAsk(what) {
    if (typeof Net === 'undefined' || !Net.port || !Net.ctlFetch) return Promise.reject(new Error(T('The network helper is not running')));
    var keep = Store.settings.playlists.map(function (p) { return encodeURIComponent(p.id); }).join(',');
    var url = 'http://127.0.0.1:' + Net.port + '/storage/' + (what ? 'clear?what=' + what + '&' : 'usage?') + 'keep=' + keep;
    return Net.ctlFetch(url, { method: what ? 'POST' : 'GET', cache: 'no-store' }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); useSt.u = j; useSt.at = Date.now(); if (stack.length && stack[stack.length - 1].fn === storagePage) build(); if (typeof SetSnap !== 'undefined') SetSnap.soon(); return j; }); });
  }
  // A size in words: "12 MB", "1.4 GB".
  function mbText(n) { return n >= 1024 ? T('{x} GB', { x: (Math.round(n / 102.4) / 10).toLocaleString() }) : T('{x} MB', { x: Math.round(n).toLocaleString() }); }
  function storagePage() {
    if (Date.now() - useSt.at > 20000 && !useSt.busy) { useSt.at = Date.now(); useAsk('').catch(function () {}); }
    var u = useSt.u, out = [];
    if (!u) return [info('Storage', T('Checking…'))];
    out.push(head('On this TV'), info('Kept on', u.where + (u.freeMB >= 0 ? ', ' + T('{x} free', { x: mbText(u.freeMB) }) : '')));
    u.areas.forEach(function (a) { out.push(info(useName(a.id), mbText(a.mb))); });
    out.push(head('Clear'));
    var left = u.leftovers || { mb: 0, n: 0 };
    out.push(action('Clear leftovers…', left.n ? T('{x} from playlists that are gone, and work an earlier session didn\'t finish', { x: mbText(left.mb) }) : T('Nothing left over'), function () {
      if (!left.n) { U.toast(T('Nothing left over')); return; }
      UI.confirm(T('Clear {x} that TiviBro no longer uses?', { x: mbText(left.mb) }), 'Clear', function () { clearUse('leftovers'); });
    }));
    out.push(action('Clear kept pictures and guides…', 'Pictures kept for Plex and every guide.  They come back by themselves: the guide at the next start, which takes a while on a big playlist.', function () {
      UI.confirm('Clear the pictures and guides kept on this TV?', 'Clear', function () { clearUse('kept'); });
    }));
    out.push(info('Posters for Movies and shows', onBox() ? T('In the box\'s web cache, which Android keeps to a set size by itself') : T('In the TV\'s own web cache, which webOS keeps to a set size by itself')));
    return out;
  }
  function clearUse(what) {
    useSt.busy = true; U.toast(T('Clearing…'));
    useAsk(what).then(function (j) { useSt.busy = false; U.toast(T('{x} cleared', { x: mbText(j.freed || 0) })); }, function (e) { useSt.busy = false; U.toast(e.message, 6000); });
  }
  var usbSt = { st: null, at: 0 };
  function usbAsk(body) {
    if (typeof Net === 'undefined' || !Net.port || !Net.ctlFetch) return Promise.reject(new Error(T('The network helper is not running')));
    return Net.ctlFetch('http://127.0.0.1:' + Net.port + '/companion/usbaudio', body ? { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (j.status) { usbSt.st = j.status; usbSt.at = Date.now(); paint(); } if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); return j; }); })
      .then(function (j) { usbSt.st = j; usbSt.at = Date.now(); paint(); return j; });
  }
  // Why it can't be turned on here, from the script's reasons.
  function usbWhy(f) {
    var w = { root: T('it needs root through the Homebrew Channel'), node: T('this TV has no node'), audiod: T('this TV\'s sound system has no USB output'),
      output: T('this TV\'s sound settings have no USB output'), kernel: T('this TV has no USB audio driver'), list: T('the TV\'s model settings can\'t be read'), stock: T('LG\'s own model settings can\'t be read'),
      // USB Audio 1.0.4: on webOS 26 the switch goes through systemprofile, which has to answer with the sound profile.
      profile: T('the TV\'s sound settings service didn\'t answer') };
    return (f || []).map(function (x) { return w[x] || x; }).join(', ');
  }
  function usbLine() {
    var j = usbSt.st || {}, d = j.device || {};
    if (!j.state) return T('Checking…');
    if (j.state === 'unavailable') return j.error && !(j.fails || []).length ? T('Couldn\'t check: {x}', { x: j.error }) : T('Not on this TV: {x}', { x: usbWhy(j.fails) });
    if (j.state === 'off') return T('Off');
    var on = j.state === 'lg' ? T('On (LG turned it on for this TV)') : j.others && j.others.length ? T('On, also used by USB Audio') : T('On');
    // The script's way of turning it on (status --json "mode"): webOS 26 reads the switch from systemprofile, not configd.
    if (j.mode === 'profile' && j.state !== 'lg') on = T('{x} (webOS 26 method)', { x: on });
    if (!d.present) return T('{x}: plug in USB headphones, a headset or a USB speaker', { x: on });
    return j.usbOutput ? T('{x}: playing through {y}', { x: on, y: d.name }) : T('{x}: {y} plugged in', { x: on, y: d.name });
  }
  /* The rows at the end of Settings > Audio and subtitles: on a rooted TV the switch, where it stands, Send sound to the
     USB device and a test tone; on any other TV, a line saying what root would give. */
  function usbRows() {
    if (onBox()) return [];                 // LG's USB sound output: webOS only
    var rooted = typeof Update !== 'undefined' && Update.state && Update.state.installer === 'hbchannel', out = [head('USB headphones and speakers')];
    if (!rooted) return out.concat([info('USB sound', 'On a rooted TV (the Homebrew Channel), TiviBro can turn on the USB sound output LG built into the TV, for USB headphones, headsets and speakers.')]);
    if (Date.now() - usbSt.at > 30000) { usbSt.at = Date.now(); usbAsk(null).catch(function () {}); }
    out.push(toggle('USB sound output', 'Turns on the "USB Device" sound output LG built into the TV but offers on one model only.  Plug in USB headphones, a headset or a USB speaker and the TV plays through it, in LG\'s own Sound Out menu, with the volume buttons, the device\'s own buttons and lip sync working.  Unplug it and the sound goes back to where it was.  USB sound is stereo, with no surround and no passthrough to a soundbar, and some USB devices may not work, as LG says.  The USB Audio app uses the same switch: while either wants it, it stays on.  Off: the TV as LG made it again.',
      function () { var j = usbSt.st; return !!(j && (j.state === 'lg' || (j.state === 'on' && j.mine))); }, function (v) {
        var j = usbSt.st || {};
        if (!v && j.state === 'lg') { U.toast(T('LG turned it on for this TV: it stays on')); return; }
        if (v && j.state === 'unavailable') { U.toast(T('Not on this TV: {x}', { x: usbWhy(j.fails) || j.error || '' }), 6000); return; }
        U.toast(v ? T('Turning on USB sound…') : (j.others && j.others.length ? T('Turning off USB sound for TiviBro (it stays on for USB Audio)…') : T('Turning off USB sound…')));
        usbAsk({ on: v }).catch(function (e) { usbSt.at = Date.now(); paint(); U.toast(T('Couldn\'t change USB sound: {x}', { x: e && e.message || '' }), 8000); });
      }));
    var line = info('Status', ''); line.value = usbLine; out.push(line);
    // Always the same rows (the phone app finds them by place): each says when there's nothing to do.
    out.push(action('Send sound to the USB device', 'Only when you ask: LG switches to a USB device by itself when one is plugged in with this on.  LG\'s Sound Out menu switches back.', function () {
      var j = usbSt.st || {};
      if (!(j.device && j.device.present)) { U.toast(T('No USB sound device is plugged in')); return; }
      if (j.usbOutput) { U.toast(T('The sound already goes to the USB device')); return; }
      usbAsk({ use: true }).then(function () { U.toast(T('Playing through the USB device')); }, function (e) { U.toast(T('Couldn\'t switch: {x}', { x: e && e.message || '' }), 6000); });
    }));
    out.push(action('Play a test tone', 'Three seconds through the sound output in use, to check the left and right sides.', function () {
      UI.menu('Play a test tone', [['', 'Both sides'], ['left', 'Left'], ['right', 'Right']].map(function (x) {
        return { label: x[1], action: function () { usbAsk({ test: x[0] }).catch(function (e) { U.toast(e && e.message || '', 5000); }); } };
      }));
    }));
    return out;
  }

  /* ---------- the audio converter (convert.js) ---------- */
  var convSt = null, convAt = 0;
  function convFresh() {
    if (typeof Convert === 'undefined' || (convAt && Date.now() - convAt < 5000)) return;
    convAt = Date.now();
    Convert.status(true).then(function (x) { convSt = x; live(); });
  }
  function convLine() { var r = info('Audio converter', ''); r.value = function () { return Net.port ? Convert.describe(convSt) : 'needs the network helper'; }; return r; }
  // Settings > Audio and subtitles > Audio converter: when to convert sound, what it can do here, and its status.
  function converterRows() {
    if (typeof Convert === 'undefined') return [];
    var s = S(), out = [];
    convFresh();
    out.push(choice(onBox() ? T('Convert audio the box can\'t play') : T('Convert audio the TV can\'t play'), onBox() ? T('Some movies and channels have sound this box can\'t decode or pass on to your TV or soundbar (often DTS, Dolby TrueHD, or Dolby Digital with dialogue boost on).  Automatic turns that sound into AAC while it plays, with a small audio converter kept on the box.  The picture is not touched.  Off plays them as they are, often without sound.') : T('Some movies have only sound this TV can\'t decode: DTS on LG TVs from 2020 to 2022, Dolby TrueHD on every LG TV, and FLAC surround.  Automatic turns that sound into Dolby Digital while the movie plays, with a small audio converter kept on the TV.  The picture is not touched.  Off plays them as they are, often without sound.'),
      ['auto', 'off'], ['Automatic', 'Off'], function () { return s.convertAudio === 'off' ? 'off' : 'auto'; }, function (v) { s.convertAudio = v; save(); }));
    out.push(convLine());
    var ready = convSt && convSt.state === 'ready';
    if (ready && !convSt.bundled && !/TIVIBRO_FFMPEG/.test(convSt.where || '')) out.push(action('Remove the converter', 'Frees about 3 MB of the TV\'s storage.  TiviBro offers it again when a movie needs it.', function () {
      Convert.remove().then(function (x) { convSt = x; s.convertAsked = false; s.convertNever = false; save(); U.toast('Audio converter removed'); build(); }, function (e) { U.toast(e.message, 5000); });
    }));
    else if (!ready && !(convSt && convSt.bundled) && !onBox()) out.push(   // a box carries its converter in the app
      action('Get the converter now', 'Downloads it (about 2 MB) from TiviBro\'s releases on GitHub, checks its fingerprint and keeps it on the TV\'s storage, so movies don\'t wait for it.', function () {
      if (!Net.port) { U.toast('The network helper is not running', 4000); return; }
      U.toast('Getting the audio converter…', 30000);
      Convert.get(function (pc) { convSt = { state: 'downloading', percent: pc }; paint(); }).then(function (x) { convSt = x; U.toast('Audio converter ready', 3000); build(); },
        function (e) { convAt = 0; convFresh(); U.toast(e.message, 7000); build(); });
    }));
    // Always three rows, whatever the converter's state (it is read in the background): the phone app opens
    // the pages further down this page by their place in it.
    else out.push(info('The converter comes with TiviBro', ''));
    return out;
  }

  /* A button the phone app does on the phone itself (a form there instead of boxes on the TV), when it
     knows how: rowData sends the name.  Older phone apps run it on the TV as before. */
  function phoneDoes(name, it) { it.phone = name; return it; }
  // A button that only makes sense on the TV's own screen (it waits for a remote button, or shows a QR code).
  function tvOnly(it) { it.tv = 1; return it; }
  /* A row only the phone app has (it reaches your other TVs and boxes: share.js): left off the TV's own Settings. */
  function phoneOnly(name, it) { it.phone = name; it.phoneOnly = 1; return it; }
  // Pressed in a phone app too old to have it: it says so.
  function needPhone() { U.toast(T('Update the TiviBro phone app for this.'), 5000); }
  /* OpenSubtitles: set up step by step, or the saved key (replace, test, remove) and the sign-in. */
  function osRows() {
    var out = [];
    // Not set up yet: the step-by-step setup (subs.js setup()), which also comes to the phone app.
    if (!Subs.configured) out.push(action('Set up OpenSubtitles…', 'Free, about two minutes: an account, a key for TiviBro, and you\'re done.  Easiest with the TiviBro phone app open on this page.', function () { Subs.setup(0, function () { build(); }); }, function () { return 'Not set up'; }));
    else out.push(action('OpenSubtitles key saved', 'Select to replace it.  Backups carry it, encrypted.', function () {
      UI.prompt('OpenSubtitles API key', '', function (k) { try { Subs.setKey(k); U.toast(k.trim() ? 'API key saved' : 'API key removed'); build(); } catch (e) { U.toast(e.message, 7000); } }, I18n.t('Empty removes it.  Typing is easier from the phone app.'), true);
    }, function () { return Subs.configured ? 'Saved' : 'Not set'; }));
    if (Subs.configured) out.push(action('Test OpenSubtitles key', 'Asks OpenSubtitles now whether the saved key (and your sign-in) work.', function () { U.toast('Checking with OpenSubtitles…'); Subs.test().then(function (m) { U.toast(m, 7000); live(); }, function (e) { U.toast(e.message, 8000); }); }));
    if (Subs.configured) out.push(action(Subs.user ? 'Signed in as ' + Subs.user : 'Sign in to OpenSubtitles…', 'Without an account OpenSubtitles allows 5 downloads a day; with a free one, 20.', function () {
      UI.prompt('OpenSubtitles username', Subs.user, function (u) {
        if (!u.trim()) { Subs.signIn('', ''); U.toast('Signed out'); build(); return; }
        UI.prompt('Password for ' + u.trim(), '', function (p) {
          U.toast('Signing in…');
          Subs.signIn(u, p).then(function (n) { U.toast('Signed in' + (n ? ': ' + n + ' downloads a day' : '')); build(); }, function (e) { U.toast(e.message, 6000); build(); });
        }, T('Kept on this TV only, to sign in again each day.'), true);
      }, T('Empty signs out.'));
    }, function () { return Subs.user ? (Subs.allowed ? Subs.allowed + ' a day' : 'Signed in') : '5 a day'; }));
    if (Subs.configured) out.push(action('Remove OpenSubtitles key', 'Downloaded subtitles stay where they are.', function () { Subs.setKey(''); Subs.signIn('', ''); U.toast('OpenSubtitles key removed'); build(); }));
    return out;
  }
  /* Settings > Online services: every outside account TiviBro can use, in one place and one pattern: what it is
     for, set it up (Add, Set up or Connect), Test, then Remove or Disconnect.  TMDB's token for posters and details,
     OpenSubtitles for Find subtitles, Trakt for watch history and lists, and Plex (its sign-in stays on the Plex
     page, linked here).  The sections that use one link here (serviceLink).  Typing is easiest from the phone. */
  function apiKeys() {
    var out = [info('Each is optional.  Keys are easiest to paste from the TiviBro phone app or the web editor.', '')]
      .concat([head('TMDB: details and posters')]).concat(tmdbRows().filter(Boolean))
      .concat([head('OpenSubtitles: subtitles')]).concat(osRows())
      // Trakt has no key to paste (a code on trakt.tv/activate).  What goes to it and comes back, and its lists, stay on My media.
      .concat(typeof Trakt === 'undefined' ? [] : [head('Trakt: watch history and lists')].concat(traktAccount(), [link('Trakt history and lists', 'What goes to Trakt and comes back, and its lists as shelves.', 'media', function () { return T('In {x}', { x: T('My media') }); })]));
    if (typeof Plex !== 'undefined') out.push(head(typeof Jellyfin !== 'undefined' ? 'Plex and Jellyfin: your own servers' : 'Plex: your own server'), link('Plex account', 'Sign in, choose servers and libraries.', 'plex', function () { return Plex.signedIn() ? T('Signed in') : T('Not signed in'); }));
    // Jellyfin's servers live in Settings > Jellyfin.
    if (typeof Jellyfin !== 'undefined') out.push(link('Jellyfin', 'Find one on your network or add it by its address, then sign in.', 'jellyfin', function () { return Jellyfin.signedIn() ? T('Signed in') : T('Not signed in'); }));
    return out;
  }
  /* A section's row for an online service (TMDB from Movies and shows, OpenSubtitles from Audio and subtitles):
     its name and whether it is set up, opening Online services on it. */
  function serviceLink(name, label, state) {
    var r = link(name, I18n.raw(T('In {x}', { x: T('Online services') })), 'keys', state);
    r.action = function () { if (jumpTo('keys')) showRow(label); };
    r.lit = label;
    return r;
  }
  /* Your TMDB token: in Settings > Online services, linked from My media and Movies and shows (Movies on now uses it too). */
  function tmdbRows() {
    var hasToken = MediaStore.preferences().tmdbConfigured;
    return [
      phoneDoes('tmdb-token', action(hasToken ? 'TMDB token saved' : 'Add TMDB token…', hasToken ? 'Token saved on this TV.  Select to replace it, or use the web editor.' : 'Create your own free API key or Read Access Token at themoviedb.org/settings/api.  The web editor is easier for pasting it.  It gives My media its posters and details, and finds the movies in your guide.', function () { UI.prompt(hasToken ? 'Replace TMDB token' : 'TMDB API key or Read Access Token', '', function (token) { if (!token.trim()) return; U.toast('Checking TMDB access…'); Media.setTmdbToken(token).then(function () { U.toast('TMDB token saved on this TV'); if (typeof Movies !== 'undefined') Movies.poke(); live(); }, function (e) { U.toast(e.message, 6000); }); }, T('The token stays on this TV and is excluded from backups.'), true); }, function () { return MediaStore.preferences().tmdbConfigured ? 'Saved' : 'Not set'; })),
      hasToken && action('Test TMDB token', 'Asks TMDB now whether the saved token works.', function () { U.toast('Checking the TMDB token…'); Media.testTmdbToken().then(function (m) { U.toast(m, 5000); }, function (e) { U.toast(e.message, 7000); }); }),
      hasToken && action('Remove TMDB token', 'Saved movie details remain available.', function () { Media.setTmdbToken('').then(function () { if (typeof Movies !== 'undefined') Movies.poke(); live(); }); })
    ].filter(Boolean);
  }
  // My media and Movies and shows point to the one place the token lives (Online services).
  function tmdbLink() {
    var has = MediaStore.preferences().tmdbConfigured;
    return serviceLink('TMDB', has ? 'TMDB token saved' : 'Add TMDB token…', function () { return MediaStore.preferences().tmdbConfigured ? T('Set up') : T('Not set up'); });
  }
  /* ---------- My media: source management and preferences live outside the movie browser ---------- */
  var mediaLoaded = false;
  /* Settings > My media: the libraries (each a folder on a server, share or cloud), adding one, and the My media
     options. */
  function media() {
    if (!mediaLoaded) { mediaLoaded = true; MediaStore.load().then(live); }
    var out = [head('Libraries'),
      info('Each library is one folder on a media server (DLNA / UPnP, a Windows share, WebDAV, Dropbox or Google Drive) holding movies or TV shows, like Plex\'s libraries.  Select one to scan it, fix what didn\'t match, choose whether it shows on Home, or remove it.', '')];
    MediaStore.publicSources().forEach(function (s) {
      var row = page(I18n.raw(s.name), libraryLine(s), I18n.raw(s.name), function () { return library(s.id); }, function () { return libraryValue(s.id); });
      row.sid = s.id; out.push(row);
    });
    if (!MediaStore.sources().length) out.push(info('No libraries yet', 'Choose Add a library below'));
    out.push(phoneDoes('media-add', action('Add a library…', 'Movies or TV shows from a DLNA / UPnP server, a Windows or network share (name and login), a WebDAV folder (address and login), Dropbox (signs in from the phone app) or Google Drive (the web editor or the phone app).  Subfolders are scanned too.', function () { Media.addMenu(); })));
    out.push(head('All libraries'),
      action('Scan all libraries', 'Look for added and removed movies and episodes.  Green on the My media screen.', heavy(function () { Media.rescanAll(); })),
      action('Fetch details for all', 'Look up movies, shows and owned episodes on TMDB, and refresh details in another language.  Yellow on My media.', heavy(function () { Media.fetchMissingDetails(); })),
      choice('Look for new files', 'A quick look at each library for files added or removed, like Plex, scanning only one that changed.  Also when TiviBro starts and when My media opens.  Green on My media scans everything now.', [15, 60, 360, 0], ['Every 15 minutes', 'Every hour', 'Every 6 hours', 'Only when I press Green'], function () { return MediaStore.preferences().checkEvery; }, function (v) { Media.updatePreferences({ checkEvery: v }); Media.newMediaSoon(); paint(); }),
      (function () { var it = info('Fetching details now', ''); it.value = function () { return Media.busyText ? (Media.busyText().replace(/^Fetching details: /, '') || 'Nothing running') : ''; }; return it; })(),
      tvOnly(action('Edit on a computer', 'Shows a code for a computer or phone browser: the web editor\'s My media page, for typing server logins, fixing many matches at once and TV show episodes.', function () { WebEdit.showJoin('media'); })),
      tmdbLink());
    out = out.concat(also('notices', ['Background work in the corner', 'New files in My media', 'Show matches in My media']));
    // Display and Trakt in place (they were pages of their own).
    out = out.concat(mediaDisplay());
    if (typeof Trakt !== 'undefined') out = out.concat(trakt().map(function (it) { return it && it.head && it.label === 'Account' ? head('Trakt') : it; }));
    return out;
  }
  function kindName(k) { return k === 'shows' ? 'Shows' : k === 'automatic' ? 'Movies and shows' : 'Movies'; }
  function where(s) { return (s.type === 'dlna' ? 'DLNA / UPnP' : s.type === 'dropbox' ? 'Dropbox' : s.type === 'gdrive' ? 'Google Drive' : s.type === 'smb' ? 'Windows share' : 'WebDAV') + (s.type === 'dropbox' || s.type === 'gdrive' ? (s.root ? '  ·  ' + s.root : '') : s.type === 'smb' && (s.root || s.where) ? '  ·  ' + (s.root || s.where) : ''); }
  function libraryLine(s) {
    var st = Media.libraryStats ? Media.libraryStats(s.id) : null;
    if (!st) return kindName(s.contentMode) + '  ·  ' + where(s);
    var bits = [kindName(st.kind), where(s)];
    if (st.homeOff) bits.push('not on Home');
    return bits.join('  ·  ');
  }
  function libraryValue(id) {
    var st = Media.libraryStats(id);
    if (st.scanning) return 'Scanning…';
    var parts = [];
    if (st.kind !== 'shows') parts.push(st.movies + ' movies' + (st.unmatched.length ? ', ' + st.unmatched.length + ' unmatched' : ''));
    if (st.kind !== 'movies') parts.push((st.showsLoading ? 'Counting shows' : st.shows + ' shows') + (st.episodes ? ', ' + st.episodes + ' files' : ''));
    return parts.join('  ·  ');
  }
  // One library's page: what it holds, scanning, matching, Home and removing.
  function library(id) {
    var s = MediaStore.source(id);
    if (!s) return [info('This library was removed.', '')];
    var st = Media.libraryStats(id), pub = MediaStore.publicSources().filter(function (x) { return x.id === id; })[0] || {}, out = [];
    out.push(info(where(pub) + (pub.address ? '  ·  ' + I18n.raw(String(pub.address).replace(/\/\/[^@\/]*@/, '//')) : ''), ''));
    if (st.kind !== 'shows') out.push(info('Movies', st.movies + (st.fourK ? '  (' + st.fourK + ' in 4K)' : '') + '  ·  ' + (st.movies - st.unmatched.length) + ' matched' + (st.waiting ? '  ·  ' + st.waiting + ' not looked up yet' : '')));
    if (st.kind !== 'movies') out.push(info('Shows', st.shows + ' shows  ·  ' + st.episodes + ' episode files' + (st.unmatchedShows ? '  ·  ' + st.unmatchedShows + ' unmatched' : '')));
    out.push(head('Library'),
      choice('Holds', 'Movies or Shows decides how files are read and which tab they go to.  Movies and shows sorts each file by its name.', ['movies', 'shows', 'automatic'], ['Movies', 'Shows', 'Movies and shows'], function () { return (MediaStore.source(id) || {}).contentMode || 'movies'; }, function (v) { Media.changeSourceMode(id, v).then(function () { live(); }, function (e) { U.toast(e.message, 6000); }); }),
      action('Name', 'What My media and Settings call it.', function () { UI.prompt('Library name', s.name, function (n) { if (!n.trim()) return; try { MediaStore.sourceUpdate(id, { name: n }); Media.refresh(); build(); } catch (e) { U.toast(e.message, 6000); } }); }, function () { return I18n.raw((MediaStore.source(id) || {}).name || ''); }),
      toggle('Show on Home', 'Its Recently added, Continue watching and favorites on My media\'s Home.  Off: only on the Movies and Shows tabs.', function () { return !(MediaStore.source(id) || {}).homeOff; }, function (v) { try { MediaStore.sourceUpdate(id, { homeOff: !v }); Media.refresh(); paint(); } catch (e) { U.toast(e.message, 6000); } }),
      Media.isScanning(id) ? action('Pause scan', 'Stops after the current request.', function () { Media.sourceMenu(s); }) : action('Scan now', 'Look for added or removed files.', heavy(function () { Media.rescan(id); U.toast('Scanning ' + s.name + '…'); })),
      Media.isScanning(id) ? null : action('Restart scan', 'Starts over from the first folder.', heavy(function () { Media.rescan(id, true); })),
      action(Media.detailsLabel(s), 'From TMDB, with your saved API token.', heavy(function () { Media.libraryDetails(id); })),
      // A share's or WebDAV folder's login, typed with the remote (the phone app and web editor have their own form).
      s.type === 'smb' || s.type === 'webdav' ? tvOnly(action('Change login', 'When its password changed.  Checked with the server before it\'s saved; the library and its matches stay.', function () { Media.changeLogin(MediaStore.source(id)); }, function () { return I18n.raw(s.user || 'Guest'); })) : null,
      (function () { var c = phoneDoes('media-source', action('More for this library', 'Its folder, Dropbox sign-in, pause or restart a scan.  On the phone: its own form.', function () { Media.sourceMenu(s); })); c.sid = id; return c; })(),
      head('Needs attention'));
    if (st.kind !== 'shows' && st.waiting) out.push(action('Not looked up yet', 'Movies TMDB hasn\'t been asked about yet (a lookup that stopped, or no token then).  OK looks them up now; it also happens by itself.', heavy(function () { Media.lookUpWaiting(id); }), function () { return String(st.waiting); }));
    if (st.kind !== 'shows') out.push(page('Unmatched movies', 'Movies TMDB didn\'t recognise.  Fix match searches by the title you type.', 'Unmatched in ' + I18n.raw(s.name), function () { return unmatched(id); }, function () { var x = Media.libraryStats(id); return String(x.unmatched.length - (x.waiting || 0)); }));
    if (st.kind !== 'movies') out.push(action('Shows that need review', 'Episodes TiviBro couldn\'t place, and shows without a match.  Opens Shows on My media.', function () { MediaSeries.review(); }, function () { return st.unmatchedShows ? String(st.unmatchedShows) : ''; }));
    if (st.kind !== 'shows') out.push(page('Excluded movies', 'Movies you left out of My media by hand.  Include one back from here.', 'Excluded in ' + I18n.raw(s.name), function () { return excludedMovies(id); }, function () { return String(MediaStore.excludedMovies(id).length); }));
    out.push(action('Excluded files', 'Trailers, extras and samples left out.  Include one back from here.', function () { MediaSeries.excluded(regain); }, function () { return '›'; }),
      head('Remove'),
      action('Remove library', 'Takes it off My media.  Your files stay where they are.', function () { Media.removeLibrary(s); }));
    return out.filter(Boolean);
  }
  // A library's movies excluded by hand (Media.excludeMovie), each with Include to bring it back.
  function excludedMovies(id) {
    var list = MediaStore.excludedMovies(id);
    if (!list.length) return [info('No movies excluded.  Exclude one from Unmatched movies, or from a movie\'s options on My media.', '')];
    return list.slice(0, 200).map(function (m) { return action(I18n.raw(m.title || m.file || '?'), I18n.raw(m.file || m.path || ''), function () { Media.includeMovie(m); paint(); }, function () { return 'Include'; }); });
  }
  function unmatched(id) {
    var list = Media.libraryStats(id).unmatched;
    if (!list.length) return [info('Everything in this library matched.', '')];
    // Each one: Fix match (search TMDB by the title you type), or Exclude (not a movie you want in My media).
    return list.slice(0, 200).map(function (m) { return action(I18n.raw(m.title || m.file || '?'), I18n.raw(m.file || m.path || ''), function () {
      UI.menu(I18n.raw(m.title || m.file || '?'), [
        { label: 'Fix match', sub: 'Search TMDB by the title you type', action: function () { Media.findDetails(m); } },
        { label: 'Exclude from My media', sub: 'Not a movie you want here (a sample, a clip).  Excluded movies brings it back.', action: function () { Media.excludeMovie(m); paint(); } }
      ]);
    }, function () { return 'Fix match'; }); })
      .concat(list.length > 200 ? [info(list.length - 200 + ' more', 'The web editor lists them all.')] : []);
  }
  // One setting, in Movies and shows and in My media: the next episode, or the next movie of a collection you play.
  function autoNextRow() {
    var s = S();
    return toggle('Play the next one automatically', 'When an episode ends, Up next shows the next one (its picture, title and summary) and starts it when the countdown ends; the same for the next movie of a collection you play.  Back cancels it.  Off: Up next waits for OK.', function () { return s.autoNext !== false; }, function (v) { s.autoNext = v; save(); paint(); });
  }
  // How long Up next counts down (upnext.js), with Play the next one automatically on.
  function upNextRow() {
    var s = S();
    if (s.autoNext === false) return null;
    return choice('Up next countdown', 'Seconds before the next episode or movie starts by itself.', [5, 10, 15, 20], ['5 seconds', '10 seconds', '15 seconds', '20 seconds'],
      function () { return [5, 10, 15, 20].indexOf(+s.upNextSecs) >= 0 ? +s.upNextSecs : 10; }, function (v) { s.upNextSecs = v; save(); });
  }
  /* Settings shared by Movies and shows, My media and Plex: one setting each, shown on all three pages in the same
     place (the Playing and Movie and show pages headings), so the three read alike. */
  function stillRow() {
    return choice('Still watching?', 'After this many episodes in a row with no button pressed, Up next waits for OK instead of counting down, so a show doesn\'t play on all night.  The same in Movies and shows, My media and Plex.',
      [0, 2, 3, 5, 8], ['Never', '2 episodes', '3 episodes', '5 episodes', '8 episodes'], function () { return UpNext.stillAfter(); }, function (v) { S().stillAfter = v; save(); });
  }
  function spoilersRow() {
    var s = S();
    return toggle('Hide spoilers', 'Episodes you haven\'t watched, and new episodes and movies in the guide that haven\'t aired yet (not news or sport), keep only their title, season and episode: no summary, episode title or picture of their own.  The same in Movies and shows, My media, Plex and the phone.',
      function () { return !!s.noSpoilers; }, function (v) { s.noSpoilers = v; save(); if (window.Guide && Guide.draw) Guide.draw(); });
  }
  function watchedAtRow() {
    var s = S();
    return choice('Count as watched at', 'A movie, an episode or a recording stopped this far in (or in its last minute) is marked watched and leaves Continue watching.  Plex\'s server counts its own, at 90%.',
      ['85', '90', '95', '98'], ['85%', '90% (as Plex)', '95%', '98%'], function () { return String(+s.watchedAt || 90); }, function (v) { s.watchedAt = +v; save(); });
  }
  // My media's rows, under the same headings as Movies and shows and Plex: Browsing, Home shelves, Movie and show pages, Playing, Details.
  function mediaDisplay() {
    return [
      head('Browsing'),
      choice('Opens on', 'Home, or the tab and library grid you were last on.', ['home', 'last'], ['Home', 'Where I left off'], function () { return S().mediaResume !== false ? 'last' : 'home'; }, function (v) { S().mediaResume = v === 'last'; save(); }),
      choice('Order movies by', 'Applies to Movies, Favorites and the genre shelves.  Continue watching stays ordered by recent playback.  Red on My media too.', ['name', 'release', 'added', 'rating', 'runtime'], ['Name (A–Z)', 'Release date (newest first)', 'Date added (newest first)', 'Rating (highest first)', 'Running time (longest first)'], function () { return MediaStore.preferences().sort; }, function (v) { Media.updatePreferences({ sort: v }); paint(); }),
      toggle('Reverse the movie order', 'Turns the movie order round: Z to A, oldest, lowest or shortest first.', function () { return MediaStore.preferences().sortReverse; }, function (v) { Media.updatePreferences({ sortReverse: v }); paint(); }),
      choice('Order shows by', 'Applies to Shows and favorite shows, on the TV and the phone.  Continue watching stays ordered by recent playback.', ['name', 'release', 'added', 'rating'], ['Name (A–Z)', 'First aired (newest first)', 'Date added (newest first)', 'Rating (highest first)'], function () { return MediaStore.preferences().showSort; }, function (v) { Media.updatePreferences({ showSort: v }); paint(); }),
      toggle('Reverse the show order', 'Turns the show order round: Z to A, oldest or lowest first.', function () { return MediaStore.preferences().showSortReverse; }, function (v) { Media.updatePreferences({ showSortReverse: v }); paint(); }),
      choice('Poster size', 'All movies, All shows and Collections.  Red there too.', ['small', 'medium', 'large', 'xl'], ['Small (11 to a row)', 'Medium (9 to a row)', 'Large (7 to a row)', 'Extra large (5 to a row)'], function () { return S().mediaGridSize || 'medium'; }, function (v) { S().mediaGridSize = v; save(); }),
      toggle('Watched marks on posters', 'As Plex: a show\'s episodes not watched yet in its corner, and ✓ on what you\'ve watched.', function () { return S().mediaMarks !== false; }, function (v) { S().mediaMarks = v; save(); Media.refresh(); }),
      toggle('Mark what\'s new', 'A small dot by what came in since your last visit, and a shelf of them.  Gone once you open it.', function () { return S().mediaNew !== false; }, function (v) { S().mediaNew = v; save(); Media.refresh(); }),
      toggle('Favorites also in lists', 'On: a favorite movie or show is in Favorites and also in Movies or Shows.  Off: only in Favorites.', function () { return MediaStore.preferences().favoritesInLists; }, function (v) { Media.updatePreferences({ favoritesInLists: v }); paint(); }),
      head('Home shelves'),
      Media.bothKinds && Media.bothKinds() ? page('Arrange Home shelves', 'Continue watching, Browse, holiday lists, Recently added, Pick of the day, Trending and mixed Trakt lists.  Red on My media too.', 'Arrange Home shelves', function () { return mediaArrange('home'); }) : null,
      Media.bothKinds && Media.bothKinds() ? page('Arrange Movies shelves', 'Recently added movies, collections, genres, decades, directors, 4K and HDR, TMDB\'s and Trakt\'s movie lists.', 'Arrange Movies shelves', function () { return mediaArrange('movies'); }) : null,
      Media.bothKinds && Media.bothKinds() ? page('Arrange Shows shelves', 'Next up, every show, Needs review, TMDB\'s and Trakt\'s TV lists.', 'Arrange Shows shelves', function () { return mediaArrange('shows'); }) : null,
      Media.bothKinds && Media.bothKinds() ? null : page('Arrange shelves', 'Move My media\'s shelves up or down and switch off the ones you don\'t want: Continue watching, holiday lists, Favorites, Recently added, TMDB\'s and Trakt\'s lists, Movies, Shows, genres and more.  Red on My media too.', 'Arrange shelves', function () { return mediaArrange(''); }, function () { var p = MediaStore.preferences(); return p.shelfOrder.length || Object.keys(p.shelfOff).length ? 'Your order' : 'As it comes'; }),
      page('A Top 10 row for each service', 'Pick services (Netflix, Max, Prime Video and more): each gets a row of its own on Home, "Top 10 on Netflix", in that service\'s order, with the titles you have.  Apart from Streaming Top 10s you have, which mixes them all.', 'A Top 10 row for each service', mediaTopPick, function () { var n = MediaStore.preferences().topServices.length; return n ? String(n) : T('Off'); }),
      head('Movie and show pages'),
      choice('Trailer on a movie\'s page', 'A moment after a movie\'s page opens, its trailer (from YouTube, through TMDB) plays behind it.  Needs your TMDB token.  Not on TVs with 1 GB of memory.', ['off', 'quiet', 'sound'], ['Off', 'Without sound', 'With sound'], function () { return MediaStore.preferences().pageTrailer; }, function (v) { Media.updatePreferences({ pageTrailer: v }); paint(); }),
      spoilersRow(),
      head('Playing'),
      autoNextRow(),
      upNextRow(),
      stillRow(),
      watchedAtRow()].concat(also('playback', ['Skip intro', 'Skip credits', 'Skip times from online databases'])).concat([head('Details')], also('vod', ['Metadata language'])).filter(Boolean);
  }
  /* ---------- Plex: sign in, servers, libraries, who's watching (plex.js) ----------
     Before a server and a library are added, this section is the only place Plex shows. */
  function plexErr(e) { if (e && e.message !== 'Stopped.') U.toast(e.message || 'Plex did not answer.', 7000); }
  // Asks Plex for a sign-in code; the page shows it (plexSignIn) and updates when Plex says it was entered.
  function plexStart() {
    U.toast('Asking Plex for a code…');
    Plex.connect(function () { build(); }).then(function (u) { U.toast(T('Signed in to Plex as {x}', { x: u }), 5000); build(); }, function (e) { plexErr(e); build(); });
  }
  // The sign-in: a code for plex.tv/link (and a QR with it filled in), or the button that asks for one.
  function plexSignIn() {
    var code = Plex.pendingCode(), out = [];
    if (!code) {
      out.push(action('Sign in to Plex', 'Shows a code to enter at plex.tv/link on your phone or computer.  No password is typed on the TV.', plexStart));
      return out;
    }
    if (typeof qrcode !== 'undefined') {
      var qb = U.el('div', 'trakt-qr'), qi = U.el('div', 'trakt-qr-img');
      try { var q = qrcode(0, 'M'); q.addData('https://plex.tv/link/?pin=' + encodeURIComponent(code.code)); q.make(); qi.innerHTML = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch (e) { qi = null; }
      if (qi) { qb.appendChild(qi); var qt = U.el('div', 'trakt-qr-t'); qt.appendChild(U.el('b', '', T('Scan with your phone\'s camera'))); qt.appendChild(U.el('span', '', T('Plex opens with the code filled in.  Sign in to finish.'))); qb.appendChild(qt); out.push({ preview: true, el: qb }); }
    }
    var cd = info('2.  Enter this code', code.code); cd.cls = 'trakt-code';
    var go = action('1.  On a phone or computer, open', 'Then sign in to Plex.  In the phone app, select this to open it with the code filled in.', function () { U.toast(T('Open plex.tv/link and enter {x}', { x: code.code }), 8000); }, function () { return 'plex.tv/link'; });
    go.phone = 'open-url'; go.epage = 'https://plex.tv/link/?pin=' + encodeURIComponent(code.code);   // the phone app and the web editor open Plex's page
    out.push(go, cd, info('Waiting for Plex…', 'This page updates by itself'), action('Stop signing in', '', function () { Plex.cancel(); build(); }));
    return out;
  }
  // A server's line: who owns it and how it's reached.
  function plexServerSub(sv) {
    var bits = [sv.owned ? T('Yours') : T('Shared with you'), sv.online ? (sv.uri ? (sv.relay ? T('Through Plex Relay (slow)') : sv.local ? T('On your network') : T('Over the internet')) : T('Online')) : T('Off or unreachable')];
    if (!sv.owned && !Plex.user().pass) bits.push(T('Away from home it needs Plex Pass'));
    return I18n.raw(bits.join('  ·  '));
  }
  // Servers: on or off each (a page, so the phone app shows them too).
  function plexServers() {
    var out = [];
    if (!Plex.servers().length) out.push(info('No Plex servers on this account yet.', ''));
    Plex.servers().forEach(function (sv) {
      out.push(toggle(I18n.raw(sv.name), plexServerSub(sv), function () { return Plex.chosen().indexOf(sv) >= 0; }, function (v) { Plex.choose(sv.id, v); }));
    });
    out.push(action('Look for servers again', 'After adding a server, or when a friend shares one with you.', function () { U.toast('Asking Plex…'); Plex.loadServers().then(function () { build(); }, plexErr); }));
    return out;
  }
  /* Reads a page starts (a server's libraries, its people, Plex's Home rows).  The TV draws the page again when one
     comes back; the phone app and the web editor ask for a page once, so they wait for these first (forPhone.settled),
     else they kept "Reading the libraries…" for good (issue #240). */
  var reads = [];
  function reading(p) { reads.push(p); return p; }
  var plexSecCache = {};
  function secKey(A, sv) { return (A.kind || 'plex') + ':' + sv.id; }   // Plex's and Jellyfin's servers kept apart
  // A server's movie and TV libraries, on or off each; read once when the page opens.  A: Plex, or Jellyfin's account.
  function plexLibraries(sv, A) {
    A = A || Plex;
    var list = plexSecCache[secKey(A, sv)];
    if (!list) {
      reading(A.sections(sv.id)).then(function (l) { plexSecCache[secKey(A, sv)] = l; build(); }, function (e) { plexSecCache[secKey(A, sv)] = []; (A === Plex ? plexErr : jfErr)(e); build(); });
      return [info(T('Reading the libraries on {x}…', { x: sv.name }), '')];
    }
    if (!list.length) return [info('No movie or TV libraries on this server.', '')];
    return list.map(function (l) {
      return toggle(I18n.raw(l.title), l.type === 'movie' ? 'Movies' : 'Shows', function () { return A.libs(sv.id).indexOf(l.key) >= 0; }, function (v) {
        A.setLib(sv.id, l.key, v);
        var keep = A.shownLibraries().filter(function (x) { return !(x.server === sv.id && x.key === l.key); });
        if (v) keep.push(l);
        A.rememberLibraries(keep);
        if (typeof Views !== 'undefined' && Views.buildTabs) Views.buildTabs();
      });
    });
  }
  // Plex Home: everyone on the account, and signing in as one of them (with their PIN when they have one).
  var plexPeople = null;
  function plexHome() {
    if (!plexPeople) { reading(Plex.homeUsers()).then(function (u) { plexPeople = u; build(); }, function (e) { plexPeople = []; plexErr(e); build(); }); return [info('Reading who\'s on this Plex Home…', '')]; }
    return plexPeople.map(function (u) {
      var me = u.name === Plex.user().name;
      return action(I18n.raw(u.name), I18n.raw((me ? T('Watching now') : u.pin ? T('Has a PIN') : '') + (u.restricted ? (me || u.pin ? '  ·  ' : '') + T('Managed') : '')), function () {
        if (me) return;
        function go(pin) { U.toast(T('Switching to {x}…', { x: u.name })); Plex.switchUser(u.uuid, pin).then(function (n) { U.toast(T('Watching as {x}', { x: n }), 5000); plexPeople = null; build(); }, plexErr); }
        if (u.pin) UI.prompt(T('{x}\'s PIN', { x: u.name }), '', function (p) { go(String(p || '').trim()); }, T('Four numbers.  The number keys on the remote work.'), true); else go();
      }, function () { return me ? '✓' : ''; });
    });
  }
  /* Settings > Plex: its movie and show pages (theme music, the trailer, Hide spoilers), then Playing: the most the server
     sends when it converts (at home, away), playing files as they are, and the rows Plex titles share with everything
     else TiviBro plays (Up next, Still watching?, Skip intro, Seek previews). */
  function plexPlaying(K) {
    K = K || PlexKit.plex; var A = K.acct;   // Settings > Plex, or Settings > Jellyfin with its kit
    // The same list as Options > Plex > Quality while watching (plex.js QUALITY).
    var PLEX_Q = A.QUALITY.map(function (q) { return q.b; }), PLEX_QL = PLEX_Q.map(function (b) { return A.qualityName(b); });
    var pr = function (k) { return function () { return A.prefs()[k]; }; }, set = function (k) { return function (v) { A.setPref(k, v); paint(); }; };
    return [head('Movie and show pages'),
      toggle('Theme music', 'A show\'s theme plays quietly on its page, and its seasons\' and episodes\', while you look around.', pr('theme'), set('theme')),
      choice('Trailer on a movie\'s page', 'A moment after a movie\'s page opens, its trailer plays behind it, if the server has one.  Not on TVs with 1 GB of memory.', ['off', 'quiet', 'sound'], ['Off', 'Without sound', 'With sound'], pr('pageTrailer'), set('pageTrailer')),
      spoilersRow(),
      head('Playing'),
      choice('Quality at home', 'When the server converts a movie or an episode for the TV on your home network.  Original: as good as the file.  A file smaller than this plays as it is.', PLEX_Q, PLEX_QL, pr('homeQuality'), set('homeQuality')),
      choice('Quality away from home', 'The same, when the server is somewhere else (a friend\'s, or yours from away).  Lower plays smoother on slow internet.', PLEX_Q, PLEX_QL, pr('awayQuality'), set('awayQuality')),
      toggle('Lower the quality by itself', 'A server away from home that keeps stopping to load goes down a quality at once, and its next titles start there for a few hours.  Off: it stays at the quality above, and the lower one is only offered.', pr('autoQuality'), set('autoQuality')),
      toggle('Play files as they are', 'The TV plays the file itself when it can, at full quality, with the server doing nothing.  Off: the server always converts it (for a file that stutters).', pr('direct'), set('direct')),
      autoNextRow(), upNextRow(),
      stillRow()].concat(also('playback', ['Skip intro', 'Skip credits', 'Seek previews'])).filter(Boolean);
  }
  /* Settings > Plex > Home shelves: Plex's own rows on or off, and the streaming Top 10 rows (plextop.js). */
  function plexRows(K) {
    K = K || PlexKit.plex; var A = K.acct;   // Settings > Plex, or Settings > Jellyfin with its kit
    var p = A.prefs();
    // Browsing first, as on Movies and shows and My media: how big the posters are on Home and in the libraries.
    return [head('Browsing'),
      choice('Poster size', 'On Home and in each library.  Smaller fits more to a row.', ['large', 'medium', 'small'], ['Large (6 to a row)', 'Medium (7 to a row)', 'Small (8 to a row)'],
        function () { return A.prefs().posterSize || 'large'; }, function (v) { A.setPref('posterSize', v); paint(); if (K.view && K.view.resized) K.view.resized(); }),
      head('Home shelves'),
      page('Arrange Home shelves', 'Move the rows of your Plex home up or down and switch any off.  Plex\'s own order until you move one.  Red on the Plex tab\'s Home too.', 'Arrange Home shelves', function () { return plexArrange(K); }, function () { var q = A.prefs(), n = Object.keys(q.hiddenRows || {}).length; return (q.rowOrder || []).length ? T('Your order') : n ? T('Rows off: {x}', { x: n }) : T('As in Plex'); }),
      K.slug !== 'plex' ? null : toggle('Watchlist row', 'Your Plex Watchlist on Home, with the titles your servers have.  More > Add to Watchlist on a movie\'s page.', function () { return A.prefs().watchRow; }, function (v) { A.setPref('watchRow', v); paint(); }),
      toggle('Streaming Top 10s you have', 'One row for all the services together: yesterday\'s Top 10s in your country (FlixPatrol), only the movies and shows your Plex has, best place first, with "#3 on Netflix" under each.  On Home.', function () { return A.prefs().topMixed; }, function (v) { A.setPref('topMixed', v); paint(); }),
      page('A Top 10 row for each service', 'Pick services (Netflix, Max, Prime Video and more): each gets a row of its own, "Top 10 on Netflix", in that service\'s order, with the titles your Plex has.  On Home and in each library\'s Recommended.  Apart from the row above.', 'A Top 10 row for each service', function () { return plexTopPick(K); }, function () { var n = A.prefs().topServices.length; return n ? String(n) : T('None'); })].filter(Boolean);
  }
  // My media's: the services with a chart today (FlixPatrol, vodhome.js), each a row on My media's Home or not.
  function mediaTopPick() {
    var tt = typeof VodHome !== 'undefined' && VodHome.top10 ? VodHome.top10(function () { paint(); }) : { charts: [] }, svcs = (tt.charts || []).map(function (c) { return c.service; }).filter(Boolean);
    if (!svcs.length) return [info('No Top 10s yet.  They come once a day; look again in a minute.', '')];
    return [info('Each one you turn on gets a row of its own on Home, in that service\'s order.  Streaming Top 10s you have mixes them all in one row.', '')].concat(svcs.map(function (svc) {
      return toggle(T('Top 10 on {x}', { x: I18n.raw(svc) }), '', function () { return MediaStore.preferences().topServices.indexOf(svc) >= 0; }, function (v) {
        var l = MediaStore.preferences().topServices.filter(function (x) { return x !== svc; }); if (v) l.push(svc); Media.updatePreferences({ topServices: l }); paint();
      });
    }));
  }
  // The services with a chart today, each a row on or off.
  function plexTopPick(K) {
    K = K || PlexKit.plex; var A = K.acct;   // Settings > Plex, or Settings > Jellyfin with its kit
    var svcs = K.top ? K.top.services() : [];
    if (!svcs.length) return [info('No Top 10s yet.  They come once a day; look again in a minute.', '')];
    return [info('Each one you turn on gets a row of its own on Home, in that service\'s order.  Streaming Top 10s you have mixes them all in one row.', '')].concat(svcs.map(function (svc) {
      return toggle(T('Top 10 on {x}', { x: I18n.raw(svc) }), '', function () { return A.prefs().topServices.indexOf(svc) >= 0; }, function (v) {
        var l = A.prefs().topServices.filter(function (x) { return x !== svc; }); if (v) l.push(svc); A.setPref('topServices', l); paint();
      });
    }));
  }
  function plexSection() {
    var out = [info('Your Plex movies and shows in TiviBro, with their posters, collections, playlists and watched marks.  Once a server and a library are added, Plex gets its own place in the menu, the phone app and the web editor.', '')];
    if (!Plex.signedIn()) return out.concat(head('Sign in'), plexSignIn());
    out.push(head('Account'), info('Signed in as', I18n.raw(Plex.describe())));
    if (Plex.user().home) out.push(page('Who\'s watching', 'Switch to another person on your Plex Home.  Each keeps their own watched marks and limits.', 'Who\'s watching', plexHome, function () { return Plex.user().name; }));
    out.push(head('Servers and libraries'), page('Servers', 'Yours, and the ones friends share with you.', 'Plex servers', plexServers, function () { return Plex.chosen().length + ' / ' + Plex.servers().length; }));
    Plex.chosen().forEach(function (sv) {
      out.push(page(T('Libraries on {x}', { x: sv.name }), 'Which libraries show in TiviBro.  Music and photos stay in Plex\'s own apps.', I18n.raw(sv.name), function () { return plexLibraries(sv); }, function () { return String(Plex.libs(sv.id).length); }));
    });
    out = out.concat(plexRows(), plexPlaying());
    out.push(head('Plex Pass'), info(Plex.user().pass ? T('You have Plex Pass: your servers play anywhere.') : T('Away from home, Plex plays video only when you or the server\'s owner have Plex Pass (or a Remote Watch Pass).  At home it\'s free.'), ''));
    out.push(head('Sign out'), action('Sign out of Plex', 'Plex leaves the menu, the phone app and the web editor until you sign in again.', function () { UI.confirm('Sign out of Plex on this TV?', 'Sign out', function () { Plex.signOut(); plexSecCache = {}; plexPeople = null; build(); if (typeof Views !== 'undefined' && Views.buildTabs) Views.buildTabs(); }); }));
    return out;
  }

  /* ---------- Jellyfin: servers, signing in to each, libraries, who's watching (jellyfin.js) ----------
     The same rows as Settings > Plex where they mean the same (Browsing, Home shelves, pages, Playing), with
     Jellyfin's name in them (jfWords).  Each server signs in by itself: Quick Connect (a code approved in a
     Jellyfin app) or a name and password.  Before a server and a library are added, only here. */
  function jfErr(e) { if (e && e.message !== 'Stopped.') U.toast(e.message || T('Jellyfin did not answer.'), 7000); }
  // Plex's rows said with Jellyfin's name: a label or a line that names Plex becomes the Jellyfin sentence, translated.
  function jfWords(list) {
    var K = PlexKit.jellyfin;
    list.forEach(function (it) {
      if (!it) return;
      if (typeof it.label === 'string' && /Plex/.test(it.label)) it.label = I18n.raw(K.T(it.label));
      if (typeof it.sub === 'string' && /Plex/.test(it.sub)) it.sub = I18n.raw(K.T(it.sub));
    });
    return list;
  }
  // A server picked by its address (typed: "192.168.1.20:8096" or "https://jellyfin.example.org").
  // then: what to do with the server once it answered (Servers and storage opens its page to sign in); else the page is drawn again.
  function jfAddByAddress(then) {
    UI.prompt(T('Jellyfin server address'), '', function (a) {
      a = String(a || '').trim(); if (!a) return;
      U.toast(T('Asking the server…'));
      Jellyfin.addServer(a).then(function (sv) { U.toast(T('Found {x}', { x: sv.name }), 4000); if (typeof then === 'function') then(sv); else build(); }, jfErr);
    }, T('Its address and port, as in its Dashboard > Networking.  8096 when no port is given.'));
  }
  // Servers that answered on the home network, each one added with OK.
  function jfFind() {
    U.toast(T('Looking on your network…'));
    Jellyfin.find().then(function (list) {
      if (!list.length) return U.toast(T('No Jellyfin server answered on your network.  Add one by its address.'), 7000);
      UI.menu(T('Jellyfin servers on your network'), list.map(function (f) {
        return { label: I18n.raw(f.name || f.base), sub: I18n.raw(f.base || ''), action: function () { Jellyfin.addServer(f.base).then(function () { build(); }, jfErr); } };
      }));
    }, jfErr);
  }
  // Signing in to one server: Quick Connect's code while it waits, else the two ways in.
  function jfSignIn(sv) {
    var code = Jellyfin.pendingCode();
    if (code && code.url === sv.base) {
      var cd = info('2.  Enter this code', code.code); cd.code = true;
      return [info('1.  In a Jellyfin app where you\'re signed in, open', T('Settings > Quick Connect')), cd, info('Waiting for Jellyfin…', 'This page updates by itself'),
        action('Stop signing in', '', function () { Jellyfin.cancel(); build(); })];
    }
    return [action('Sign in with Quick Connect', 'Shows a code to approve in a Jellyfin app (its Settings > Quick Connect).  No password is typed on the TV.', function () {
      Jellyfin.connect(sv.id, function () { build(); }).then(function (u) { U.toast(T('Signed in to {x} as {y}', { x: sv.name, y: u }), 5000); build(); if (Views.buildTabs) Views.buildTabs(); }, function (e) { jfErr(e); build(); });
    }), action('Sign in with a name and password', 'As on the server\'s own sign-in page.', function () {
      UI.prompt(T('Jellyfin user name'), '', function (name) {
        name = String(name || '').trim(); if (!name) return;
        UI.prompt(T('Password'), '', function (pw) {
          Jellyfin.login(sv.id, name, pw || '').then(function (u) { U.toast(T('Signed in to {x} as {y}', { x: sv.name, y: u }), 5000); build(); if (Views.buildTabs) Views.buildTabs(); }, jfErr);
        }, T('Leave it empty for a user without one.'), true);
      });
    })];
  }
  // One server's page: signed in or the ways in, on in TiviBro or not, its libraries, sign out, remove.
  function jfServer(sv) {
    sv = Jellyfin.server(sv.id) || sv;
    var out = [info('Address', I18n.raw(sv.base)), info('Version', I18n.raw(sv.version || '?'))];
    if (!sv.token) return out.concat(head('Sign in'), jfSignIn(sv), head('Remove'), jfRemove(sv));
    out.push(info('Signed in as', I18n.raw((sv.user && sv.user.name) || '')),
      toggle('Show in TiviBro', 'Its libraries on the Jellyfin tab.', function () { return Jellyfin.chosen().indexOf(sv) >= 0; }, function (v) { Jellyfin.choose(sv.id, v); if (Views.buildTabs) Views.buildTabs(); paint(); }));
    if (Jellyfin.chosen().indexOf(sv) >= 0) out.push(head('Libraries'), page(T('Libraries on {x}', { x: sv.name }), 'Which libraries show in TiviBro.  Music and photos stay in Jellyfin\'s own apps.', I18n.raw(sv.name), function () { return plexLibraries(sv, Jellyfin); }, function () { return String(Jellyfin.libs(sv.id).length); }));
    out.push(head('Sign out'), action('Sign out of this server', 'It stays in the list, to sign in again.', function () { Jellyfin.signOut(false, sv.id); build(); if (Views.buildTabs) Views.buildTabs(); }));
    return out.concat(jfRemove(sv));
  }
  function jfRemove(sv) {
    return [action('Remove this server', '', function () { UI.confirm(T('Remove {x} from TiviBro?', { x: sv.name }), 'Remove', function () { Jellyfin.removeServer(sv.id); delete plexSecCache[secKey(Jellyfin, sv)]; pop(); if (Views.buildTabs) Views.buildTabs(); }); })];
  }
  function jfServers() {
    var out = [];
    if (!Jellyfin.servers().length) out.push(info('No Jellyfin servers yet.', ''));
    Jellyfin.servers().forEach(function (sv) {
      out.push(page(I18n.raw(sv.name), sv.token ? I18n.raw(T('Signed in as {x}', { x: (sv.user && sv.user.name) || '' })) : 'Not signed in', I18n.raw(sv.name), function () { return jfServer(sv); }, function () { return Jellyfin.chosen().indexOf(sv) >= 0 ? T('On') : '›'; }));
    });
    return out.concat(action('Find servers on my network', 'Jellyfin servers on the same network answer at once.', jfFind), action('Add a server by its address', 'One somewhere else, or one that didn\'t answer.', function () { jfAddByAddress(); }));
  }
  // The users of the first picked server: signing in as another, with their password when they have one.
  var jfPeople = null;
  function jfHome() {
    if (!jfPeople) { reading(Jellyfin.homeUsers()).then(function (u) { jfPeople = u; build(); }, function (e) { jfPeople = []; jfErr(e); build(); }); return [info('Reading the server\'s users…', '')]; }
    return jfPeople.map(function (u) {
      var me = u.name === Jellyfin.user().name;
      return action(I18n.raw(u.name), me ? T('Watching now') : u.pin ? T('Has a password') : '', function () {
        if (me) return;
        function go(pw) { U.toast(T('Switching to {x}…', { x: u.name })); Jellyfin.switchUser(u.uuid, pw).then(function (n) { U.toast(T('Watching as {x}', { x: n }), 5000); jfPeople = null; build(); }, jfErr); }
        if (u.pin) UI.prompt(T('{x}\'s password', { x: u.name }), '', function (p) { go(String(p || '')); }, '', true); else go('');
      }, function () { return me ? '✓' : ''; });
    });
  }
  /* Settings > Jellyfin: the servers, who's watching, then the same rows as Settings > Plex. */
  function jellyfinSection() {
    var out = [info('Your Jellyfin movies and shows in TiviBro, laid out as the Plex tab, with watched marks and progress kept on the server.  Once a server and a library are added, Jellyfin gets its own place in the menu, the phone app and the web editor.', '')];
    out.push(head('Servers and libraries'), page('Servers', 'Find one on your network or add it by its address, then sign in.', 'Jellyfin servers', jfServers, function () { return Jellyfin.chosen().length + ' / ' + Jellyfin.servers().length; }));
    if (!Jellyfin.signedIn()) return out;
    out.push(head('Account'), info('Signed in as', I18n.raw(Jellyfin.describe())));
    if (Jellyfin.chosen().length) out.push(page('Who\'s watching', 'Switch to another user on the server.  Each keeps their own watched marks and limits.', 'Who\'s watching', jfHome, function () { return Jellyfin.user().name || ''; }));
    out = out.concat(jfWords(plexRows(PlexKit.jellyfin)), jfWords(plexPlaying(PlexKit.jellyfin)));
    out.push(head('Sign out'), action('Sign out of Jellyfin', 'Every server here: Jellyfin leaves the menu, the phone app and the web editor until you sign in again.', function () { UI.confirm('Sign out of Jellyfin on this TV?', 'Sign out', function () { Jellyfin.signOut(); jfPeople = null; build(); if (typeof Views !== 'undefined' && Views.buildTabs) Views.buildTabs(); }); }));
    return out;
  }

  /* ---------- Servers and storage: everything TiviBro reads from outside the playlist, in one place ----------
     Dec 2: one box in Settings where people add their Plex, Jellyfin and cloud storage, easy to find, with room
     for several servers of each.  Its rows: Add (the card picker on the TV, addpick.js; a page of the same choices on
     the phone and in the web editor), then every Plex server, Jellyfin server and My media library, each opening its
     own page.  Plex, Jellyfin and My media keep their own sections for how things look (shelves, order, quality). */
  var JF_TINT = '#a78bfa', PLEX_TINT = '#f5a524', MEDIA_TINT = '#3ddc97';
  function libCount(n) { return n === 1 ? T('{n} library', { n: n }) : T('{n} libraries', { n: n }); }
  // The home tile's line: what's connected, or what can be.
  function serversLine() {
    var bits = [], p = typeof Plex !== 'undefined' && Plex.signedIn() ? Plex.chosen().length : 0, j = typeof Jellyfin !== 'undefined' ? Jellyfin.chosen().length : 0;
    var m = typeof MediaStore !== 'undefined' ? MediaStore.sources().length : 0;
    if (p) bits.push(p === 1 ? T('{n} Plex server', { n: p }) : T('{n} Plex servers', { n: p }));
    if (j) bits.push(j === 1 ? T('{n} Jellyfin server', { n: j }) : T('{n} Jellyfin servers', { n: j }));
    if (m) bits.push(libCount(m));
    return bits.length ? bits.join('  ·  ') : T('Plex, Jellyfin, shares, Dropbox and Google Drive');
  }
  // One Plex server's page: on in TiviBro or not, and which of its libraries show.
  function plexServerPage(sv) {
    var on = Plex.chosen().indexOf(sv) >= 0;
    var out = [info(plexServerSub(sv), ''), toggle('Show in TiviBro', 'Its libraries on the Plex tab.', function () { return Plex.chosen().indexOf(sv) >= 0; }, function (v) { Plex.choose(sv.id, v); if (Views.buildTabs) Views.buildTabs(); build(); })];
    return on ? out.concat(head('Libraries'), plexLibraries(sv)) : out;
  }
  // Plex's rows: signing in, or each server on the account (several, yours and friends').
  function serverRowsPlex() {
    if (typeof Plex === 'undefined') return [];
    var out = [head('Plex')];
    if (!Plex.signedIn()) return out.concat(page('Sign in to Plex', 'Your Plex servers, and the ones friends share with you.', 'Plex', plexSignIn));
    if (!Plex.servers().length) out.push(info('No Plex servers on this account yet.', ''));
    Plex.servers().forEach(function (sv) {
      out.push(page(I18n.raw(sv.name), plexServerSub(sv), I18n.raw(sv.name), function () { return plexServerPage(sv); },
        function () { return Plex.chosen().indexOf(sv) >= 0 ? libCount(Plex.libs(sv.id).length) : T('Off'); }));
    });
    return out.concat(link('More Plex settings', 'Who\'s watching, Home shelves, quality and signing out.', 'plex'));
  }
  // Jellyfin's rows: each server added (several, each signed in by itself).
  function serverRowsJf() {
    if (typeof Jellyfin === 'undefined') return [];
    var out = [head('Jellyfin')];
    if (!Jellyfin.servers().length) out.push(info('No Jellyfin servers yet.', ''));
    Jellyfin.servers().forEach(function (sv) {
      out.push(page(I18n.raw(sv.name), sv.token ? I18n.raw(T('Signed in as {x}', { x: (sv.user && sv.user.name) || '' })) : 'Not signed in', I18n.raw(sv.name), function () { return jfServer(sv); },
        function () { return !sv.token ? T('Sign in') : Jellyfin.chosen().indexOf(sv) >= 0 ? libCount(Jellyfin.libs(sv.id).length) : T('Off'); }));
    });
    return Jellyfin.signedIn() ? out.concat(link('More Jellyfin settings', 'Who\'s watching, Home shelves, quality and signing out.', 'jellyfin')) : out;
  }
  // My media's libraries: a folder each on a share, a media server, WebDAV, Dropbox or Google Drive.
  function serverRowsMedia() {
    if (typeof MediaStore === 'undefined') return [];
    if (!mediaLoaded) { mediaLoaded = true; MediaStore.load().then(live); }
    var out = [head('My media libraries')];
    if (!MediaStore.sources().length) out.push(info('No libraries yet', 'Your own movies and shows, from a share, a media server or cloud storage.'));
    MediaStore.publicSources().forEach(function (s) {
      var row = page(I18n.raw(s.name), libraryLine(s), I18n.raw(s.name), function () { return library(s.id); }, function () { return libraryValue(s.id); });
      row.sid = s.id; out.push(row);
    });
    return MediaStore.sources().length ? out.concat(link('More My media settings', 'Home shelves, details from TMDB, Trakt and scanning.', 'media')) : out;
  }
  // The choices to add, as rows: the phone app's and the web editor's Add page (the TV shows them as cards, tvAdd).
  function addRows() {
    return [info('Add as many as you like.  Each one can be removed again from its own page.', ''),
      link('Plex', 'Your Plex libraries, and ones friends share with you.  Sign in with a code at plex.tv/link.', 'plex'),
      link('Jellyfin', 'A Jellyfin server at home or elsewhere.  Found on your network, or by its address.', 'jellyfin'),
      phoneDoes('media-add', action('Your own files (My media)', 'A media server (DLNA), a Windows or network share, WebDAV, Dropbox or Google Drive.', function () { Media.addMenu(); }))];
  }
  // Plex from the picker: its sign-in started at once, or its servers when already signed in.
  function plexAdd() {
    if (Plex.signedIn()) { push('Plex servers', plexServers); return; }
    push('Plex', plexSignIn);
    if (!Plex.pendingCode()) plexStart();
  }
  // A Jellyfin server picked or typed: added, then its own page, where it signs in (step 2).
  function jfAdded(sv) { push(I18n.raw(sv.name), function () { return jfServer(sv); }); }
  function jfAddBase(base) { U.toast(T('Asking the server…')); Jellyfin.addServer(base).then(jfAdded, jfErr); }
  /* Jellyfin from the picker, step 1: the servers that answered on the home network as cards, and Type its address.
     Ones already added say so and open their page. */
  function jfAdd() {
    U.toast(T('Looking on your network…'));
    var show = function (found) {
      var have = Jellyfin.servers();
      AddPick.open({ title: T('Add a Jellyfin server'), sub: T('Step 1 of 2: which server'),
        sections: [
          { head: T('Found on your network'), cols: 1, cards: found.map(function (f) {
            var mine = have.filter(function (x) { return x.base === f.base || (f.id && x.id === f.id); })[0];
            return { name: I18n.raw(f.name || f.base), line: I18n.raw(f.base || ''), how: mine ? T('Added already: opens its page') : T('Next: sign in'), mark: 'J', tint: JF_TINT,
              run: mine ? function () { jfAdded(mine); } : function () { jfAddBase(f.base); } };
          }) },
          { head: found.length ? T('Not listed?') : T('None answered on your network'), cols: 1, cards: [{ name: T('Type its address…'), line: T('Like 192.168.1.20:8096 or jellyfin.example.com'), run: function () { jfAddByAddress(jfAdded); } }] }],
        foot: T('Step 2 signs in: Quick Connect (a code you approve in a Jellyfin app) or a name and password.  Then pick which of its libraries show.') });
    };
    Jellyfin.find().then(show, function () { show([]); });
  }
  // On the TV, Add opens the cards: media servers, then your own files (My media's kinds of library).
  function tvAdd() {
    var media = function (k) { return function () { Media.addKind(k); }; };
    AddPick.open({ title: T('Add a server or storage'), sub: T('What do you want TiviBro to read?  You can add more than one of each.'),
      sections: [
        { head: T('Media servers'), cols: 3, cards: [
          { name: 'Plex', line: T('Your Plex libraries, and ones friends share with you.'), how: T('Sign in with a code at plex.tv/link'), mark: 'P', tint: PLEX_TINT, run: plexAdd },
          { name: 'Jellyfin', line: T('A Jellyfin server at home or elsewhere.'), how: T('Found on your network, or type its address'), mark: 'J', tint: JF_TINT, run: jfAdd },
          { name: T('Media server (DLNA)'), line: T('A NAS, router or computer that shares media on your network.'), how: T('Found on your network'), mark: 'D', tint: '#33e1ff', run: media('dlna') }] },
        { head: T('Your own files (My media)'), color: MEDIA_TINT, cols: 4, cards: [
          { name: T('Windows or network share'), line: T('A folder on a computer or NAS.'), how: T('Its name and login'), run: media('smb') },
          { name: 'WebDAV', line: T('A WebDAV folder, like premiumize.'), how: T('Address and login'), run: media('webdav') },
          { name: 'Dropbox', line: T('Movies and shows in your Dropbox.'), how: T('Sign in on your phone'), run: media('dropbox') },
          { name: 'Google Drive', line: T('Movies and shows in your Drive.'), how: T('Add its key on your phone'), run: media('gdrive') }] }],
      at: 1, foot: T('◀ ▶ ▲ ▼ pick   OK next   Back cancel.  Typing is easier in the phone app: Settings > Servers and storage.') });
  }
  function serversSection() {
    var add = page('Add a server or storage…', 'Plex, Jellyfin, a media server (DLNA), a Windows or network share, WebDAV, Dropbox or Google Drive.', 'Add a server or storage', addRows);
    add.action = tvAdd;          // the TV opens the cards; the phone and the web editor open the page (rowData's kind page)
    return [info('Everything TiviBro reads from outside your playlist.  Add as many servers as you like: two Plex servers, a Jellyfin at a friend\'s, a share on your computer.', ''), add]
      .concat(serverRowsPlex(), serverRowsJf(), serverRowsMedia());
  }

  /* ---------- Trakt: watch history both ways, and its lists as My media shelves ---------- */
  var KIND_V = ['both', 'movies', 'shows'], KIND_L = ['Movies and shows (Home)', 'Movies (Movies tab)', 'Shows (Shows tab)'];
  function traktErr(e) { if (e && e.message !== 'Stopped.') U.toast(e.message || 'Trakt did not answer.', 7000); }
  /* Trakt's sign-in (connect with a code, sync, disconnect): under Online services, linked from My media. */
  function traktAccount() {
    var out = [], code = Trakt.pendingCode();
    if (code) {
      var go = action('1.  On a phone or computer, open', 'Then sign in to Trakt.  In the phone app, select this to open it.', function () { U.toast('Open ' + code.url.replace(/^https?:\/\//, '') + ' and enter ' + code.user, 8000); }, function () { return code.url.replace(/^https?:\/\//, ''); });
      var link = code.url.replace(/\/+$/, '') + '/' + encodeURIComponent(code.user);   // Trakt fills the code in from this
      go.phone = 'open-url'; go.epage = link;
      // On the TV: a QR code for the phone's camera, opening Trakt with the code already in.
      if (typeof qrcode !== 'undefined') {
        var qb = U.el('div', 'trakt-qr'), qi = U.el('div', 'trakt-qr-img');
        try { var q = qrcode(0, 'M'); q.addData(link); q.make(); qi.innerHTML = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch (e) { qi = null; }
        if (qi) { qb.appendChild(qi); var qt = U.el('div', 'trakt-qr-t'); qt.appendChild(U.el('b', '', T('Scan with your phone\'s camera'))); qt.appendChild(U.el('span', '', T('Trakt opens with the code filled in.  Sign in and choose Yes.'))); qb.appendChild(qt); out.push({ preview: true, el: qb }); }
      }
      out.push(go);
      var cd = info('2.  Enter this code', code.user); cd.cls = 'trakt-code'; out.push(cd, info('Waiting for Trakt…', 'This page updates by itself'),
        action('Stop connecting', '', function () { Trakt.cancel(); build(); }));
    } else if (!Trakt.connected()) {
      out.push(action('Connect Trakt', 'Shows a code to enter at trakt.tv/activate on your phone or computer.  No password is typed on the TV.', function () {
        U.toast('Asking Trakt for a code…');
        Trakt.connect(function () { build(); }).then(function (u) { U.toast('Trakt connected as ' + u, 5000); build(); }, function (e) { traktErr(e); build(); });
      }));
    } else {
      out.push(info('Connected as', Trakt.user()),
        action('Sync now', 'Sends what you\'ve watched and brings in what you watched elsewhere.', function () { U.toast('Syncing with Trakt…'); Trakt.syncNow(true).then(function () { U.toast('Synced with Trakt', 4000); paint(); }, traktErr); }, function () { return Trakt.describe().replace(/^Connected as [^·]*·?\s*/, ''); }),
        action('Disconnect Trakt', 'Signs this TV out of Trakt.  Your lists stay on My media without your private ones.', function () { UI.confirm('Disconnect Trakt from this TV?', 'Disconnect', function () { Trakt.disconnect(); build(); }); }));
    }
    return out;
  }
  function trakt() {
    if (typeof Trakt === 'undefined') return [info('Trakt is not available in this version.', '')];
    var out = [info('Trakt keeps what you\'ve watched in step across TiviBro, your phone and other apps, and its lists (your watchlist, your own lists, anyone\'s public list, trending and popular) become shelves on My media that show only what you can watch.  Your Trakt sign-in stays on this TV.  TiviBro uses Trakt but is not endorsed or certified by Trakt.', '')];
    // Connecting lives in Online services with the other accounts; what Trakt does lives here.
    out.push(head('Account'), serviceLink('Trakt account', Trakt.connected() ? 'Sync now' : 'Connect Trakt', function () { return Trakt.connected() ? I18n.raw(Trakt.user()) : T('Not connected'); }));
    out.push(head('Watch history'),
      toggle('Mark as watched on Trakt', 'When you finish a movie or episode on My media, it goes on your Trakt history (kept and sent later if Trakt can\'t be reached).  Where you stop partway goes to Trakt too, so other apps can continue from there.', function () { return Trakt.settings().watchedOut; }, function (v) { Trakt.setSettings({ watchedOut: v }); paint(); }),
      toggle('Bring my Trakt history in', 'What you watched on other apps shows as watched here, so Next up and Not watched yet follow along, and what you paused elsewhere is in Continue watching.', function () { return Trakt.settings().historyIn; }, function (v) { Trakt.setSettings({ historyIn: v }); paint(); }));
    out.push(head('Lists on My media'));
    var ls = Trakt.lists();
    if (!ls.length) out.push(info('No Trakt lists yet.  Add one below.', ''));
    ls.forEach(function (l) {
      out.push(page(I18n.raw(l.name), (l.on === false ? 'Off  ·  ' : '') + KIND_L[Math.max(0, KIND_V.indexOf(l.kind))] + '  ·  ' + Trakt.itemsOf(l.id).length + ' titles on Trakt', I18n.raw(l.name), function () { return traktList(l.id); }));
    });
    out.push(page('Add a Trakt list', 'Your watchlist, Trakt\'s charts, popular lists, a search, or a list\'s link (like Radarr and Sonarr).  Each goes on the tab for what it holds.', 'Add a Trakt list', traktAdd));
    return out.filter(Boolean);
  }
  // Adding a list: everything in one place, what's on My media already marked, and the tab worked out for you.
  function traktAdded(r) { U.toast(r.message, 6000); build(); }
  function traktFoundMenu(title, found) {
    if (!found.length) return U.toast('No lists found.  Try other words.', 5000);
    UI.menu(title, found.map(function (x) {
      return { label: I18n.raw((x.added ? '✓  ' : '') + x.name), sub: I18n.raw((x.added ? 'On My media  ·  ' : '') + (x.holds || x.count + ' titles') + '  ·  by ' + x.user + (x.kind && !x.added ? '  ·  goes on ' + Trakt.tabName(x.kind) : '')),
        action: x.added ? function () { U.toast(x.name + ' is already on My media'); } : function () { U.toast('Adding ' + x.name + '…'); Trakt.addFound(x).then(traktAdded, traktErr); } };
    }));
  }
  function traktLook(what, fn) { U.toast(what + '…', 8000); fn().then(function (found) { traktFoundMenu(what.replace(/^Looking (up|for) /, ''), found); }, traktErr); }
  /* Settings > My media > Trakt lists: the lists from your Trakt account and Trakt's own (trending, popular), each on
     or off. */
  function traktAdd() {
    if (typeof Trakt === 'undefined') return [];
    var out = [info('A list goes on the tab for what it holds: movies on Movies, TV shows on TV shows, both on Home.  You can change that on the list\'s page.', '')];
    var row = function (label, sub, on, fn) { return action((on ? '✓  ' : '') + label, on ? 'On My media' : sub, on ? function () { U.toast(label + ' is already on My media'); } : fn); };
    if (Trakt.connected()) {
      out.push(head('From your Trakt account'),
        row('Recently watched', 'What you watched lately, here and in other apps, newest first.  Home.', Trakt.has({ type: 'history' }), function () { try { Trakt.addHistory(); U.toast('Recently watched is on Home'); build(); } catch (e) { traktErr(e); } }),
        row('Your watchlist', 'Movies and shows you saved to watch.  Home.', Trakt.has({ type: 'watchlist' }), function () { try { Trakt.addWatchlist(); U.toast('Your watchlist is on Home'); build(); } catch (e) { traktErr(e); } }),
        row('Movies Trakt recommends for you', 'Movies tab.', Trakt.has({ type: 'recommended', of: 'movies' }), function () { try { Trakt.addRecommended('movies'); build(); } catch (e) { traktErr(e); } }),
        row('Shows Trakt recommends for you', 'TV shows tab.', Trakt.has({ type: 'recommended', of: 'shows' }), function () { try { Trakt.addRecommended('shows'); build(); } catch (e) { traktErr(e); } }));
    }
    ['movies', 'shows'].forEach(function (of) {
      out.push(head(of === 'movies' ? 'Trakt charts: movies' : 'Trakt charts: TV shows'));
      Trakt.CHARTS.filter(function (c) { return c[1] === of; }).forEach(function (c) {
        out.push(row(c[2], of === 'movies' ? 'Movies tab.' : 'TV shows tab.', Trakt.hasChart(c[0], c[1]), function () { try { Trakt.addChart(c[0], c[1]); build(); } catch (e) { traktErr(e); } }));
      });
    });
    out.push(head('Lists other people made'),
      action('Search lists by name…', 'Christmas, A24, Oscar winners, 80s horror…  Each result says what it holds.', function () { UI.prompt('Search Trakt lists', '', function (q) { if (q.trim()) traktLook('Looking for "' + q.trim() + '"', function () { return Trakt.search(q, true); }); }, T('Typing is easier from the phone app or the web editor.')); }),
      action('Popular lists', 'The lists most liked on Trakt.', function () { traktLook('Looking up popular lists', function () { return Trakt.browse('popular', true); }); }),
      action('Trending lists', 'Lists people are liking this week.', function () { traktLook('Looking up trending lists', function () { return Trakt.browse('trending', true); }); }),
      action('Paste a list\'s link…', 'Like Radarr and Sonarr: a trakt.tv/users/NAME/lists/LIST link, or NAME/LIST.  The list must be public, or yours.', function () {
        UI.prompt('Trakt list link or NAME/LIST', '', function (v) { if (!v.trim()) return; U.toast('Looking up the list…'); Trakt.addTyped(v).then(traktAdded, traktErr); }, T('For example trakt.tv/users/garycrawfordgc/lists/latest-releases.  Typing is easier from the phone app or the web editor.'));
      }));
    return out;
  }
  function traktList(id) {
    var l = Trakt.lists().filter(function (x) { return x.id === id; })[0];
    if (!l) return [info('This list was removed.', '')];
    return [
      toggle('On My media', 'Off keeps the list here without its shelf.', function () { var x = Trakt.lists().filter(function (y) { return y.id === id; })[0]; return !!x && x.on !== false; }, function (v) { Trakt.update(id, { on: v }); paint(); }),
      choice('Holds', 'Which titles the shelf shows, and the tab it goes on.', KIND_V, KIND_L, function () { var x = Trakt.lists().filter(function (y) { return y.id === id; })[0]; return x ? x.kind : 'both'; }, function (v) { Trakt.update(id, { kind: v }); paint(); }),
      action('Name', 'The shelf\'s title.', function () { UI.prompt('Shelf name', l.name, function (n) { if (n.trim()) { Trakt.update(id, { name: n.trim().slice(0, 80) }); build(); } }); }, function () { return I18n.raw(l.name); }),
      info('On Trakt', Trakt.itemsOf(id).length + ' titles.  The shelf shows the ones you can watch.'),
      action('Refresh now', 'Lists refresh by themselves every 6 hours.', function () { Trakt.itemsSoon(true); U.toast('Refreshing Trakt lists…'); }),
      action('Remove from My media', 'The list stays on Trakt.', function () { Trakt.remove(id); pop(); })
    ];
  }

  /* ---------- remote ---------- */
  function remote() {
    var out = [head('Your remote')];
    /* Remote profiles (keymap.js profiles): a whole set of buttons for one kind of remote, in the order that suits
       this device.  Picking one asks first when buttons were changed by hand, since every button is replaced. */
    out.push(remoteProfileRow());
    // Which way Up and Down change channel in fullscreen (discussion #60): the two buttons of In the player, swapped.
    out.push(choice('Up and Down in fullscreen', 'Up goes to the channel above in the list (a lower number) unless you change it here.  In the player lets you set each button yourself.',
      ['prev', 'next'], ['Up: the channel above', 'Up: the channel below'],
      function () { return Keymap.get('player', 'up') === 'chnext' ? 'next' : 'prev'; },
      function (v) { Keymap.set('player', 'up', v === 'next' ? 'chnext' : 'chprev'); Keymap.set('player', 'down', v === 'next' ? 'chprev' : 'chnext'); }));
    // Each screen's buttons in place (they were four pages).
    out.push(head('In the player')); out = out.concat(keysPage('player'));
    out.push(head('In the guide')); out = out.concat(keysPage('guide'));
    out.push(head('On the Channels screen')); out = out.concat(keysPage('list'));
    // Movies and Shows (discussion #36): the poster shelves and the lists each have their own.
    out.push(head('Movies and Shows home')); out = out.concat(keysPage('vodhome'));
    out.push(head('Movies and Shows lists')); out = out.concat(keysPage('vod'));
    out.push(page('Quick menu buttons', 'Which buttons show when you press OK in fullscreen, and in what order.', 'Quick menu buttons', quickButtons));
    out.push(head('Extra buttons'));
    out = out.concat(guideKeyRows());
    out.push(tvOnly(action('Learn a button', onBox() ? T('For keys the app does not know yet.  Press this, then press the button.  Some buttons belong to the box (Home, the Google Assistant, Input): Android acts on them before TiviBro hears them, so they can\'t be learned.') : T('For keys the app does not know yet.  Press this, then press the button.  Some buttons belong to the TV (Home, Live TV, the TV\'s own Guide, Input, Settings): webOS acts on them before TiviBro hears them, so they leave TiviBro and can\'t be learned.'), function () {
      U.toast('Press the button to learn', 5000);
      UI.captureNext(function (code, known) {
        if (known && Keymap.BUTTONS.some(function (b) { return b[0] === known; })) { U.toast('That is ' + Keymap.label(known) + ', already supported'); return; }
        Keymap.learn(code); U.toast('Learned button ' + code + '.  Assign it under In the player, In the guide or On the Channels screen.'); build();
      });
    })));
    out.push(tvOnly(action('Button tester', onBox() ? T('Shows what the app sees when you press a button.  The box\'s Home button never reaches TiviBro.') : T('Shows what the app sees when you press a button.  The TV\'s own buttons (Home, Live TV, Guide, Input) never reach TiviBro.'), function () {
      U.toast('Press any button', 5000);
      UI.captureNext(function (code, known) { U.toast('Key code ' + code + (known ? ':  ' + Keymap.label(known) : ':  not assigned'), 4000); });
    })));
    out.push(head('Reset'));
    out.push(action('Reset every button', 'Puts every button on every screen back as TiviBro came.  It asks first.', function () { UI.confirm('Put every button back as it came?', 'Reset', function () { Keymap.reset(); U.toast('Default buttons restored'); build(); }); }));
    return out;
  }
  /* The TV's Guide button (service/guidekey.sh): webOS opens its own guide before any app hears the button, so on
     a rooted TV the helper watches for that as root and opens TiviBro's guide instead, after restarts too.  The
     state is the helper's (asked when the page is drawn); a TV without the Homebrew Channel gets a line saying so. */
  var guideKey = { on: null, at: 0 };
  function guideKeyAsk(body) {
    if (typeof Net === 'undefined' || !Net.port) return Promise.reject(new Error('The network helper is not running'));
    return Net.ctlFetch('http://127.0.0.1:' + Net.port + '/companion/guidekey', body ? { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); return j; }); });
  }
  function guideKeyRows() {
    if (onBox()) return [];                 // the TV's own Guide button belongs to webOS
    var rooted = typeof Update !== 'undefined' && Update.state && Update.state.installer === 'hbchannel';
    if (!rooted) return [info('The TV\'s Guide button', 'Can open TiviBro\'s guide on a rooted TV (the Homebrew Channel).  Elsewhere it belongs to the TV.')];
    if (Date.now() - guideKey.at > 30000) {
      guideKey.at = Date.now();
      guideKeyAsk(null).then(function (j) { if (guideKey.on !== !!j.on) { guideKey.on = !!j.on; paint(); } }, function () {});
    }
    return [toggle('The TV\'s Guide button opens TiviBro', 'The remote\'s Guide button opens TiviBro\'s guide instead of the TV\'s, from anywhere, and still after the TV restarts.  Rooted TVs only (the Homebrew Channel).  Off: the TV\'s own guide again.',
      function () { return !!guideKey.on; }, function (v) {
        guideKey.on = v; paint();
        guideKeyAsk({ on: v }).then(function (j) { guideKey.on = !!j.on; guideKey.at = Date.now(); paint(); U.toast(j.on ? T('The Guide button opens TiviBro now') : T('The Guide button opens the TV\'s guide again')); },
          function (e) { guideKey.on = !v; paint(); U.toast(T('Couldn\'t change the Guide button: {x}', { x: e && e.message || '' }), 6000); });
      })];
  }
  // The Remote profile row: the one in use (and whether buttons changed since), and a menu to pick another.
  function remoteProfileRow() {
    var all = Keymap.profiles(), cur = Keymap.profile();
    function nameOf(id) { var p = all.filter(function (x) { return x.id === id; })[0]; return p ? T(p.label) : ''; }
    function pick(p) {
      function go() { Keymap.useProfile(p.id); build(); U.toast(T('Buttons set for {x}', { x: T(p.label) })); }
      if (p.id !== cur && Keymap.changed()) UI.confirm(T('Replace your changes?  Every button is set for {x}.', { x: T(p.label) }), T('Replace'), go);
      else if (Keymap.changed()) UI.confirm(T('Put back {x} as it came?  Your changes go.', { x: T(p.label) }), T('Put back'), go);
      else go();
    }
    return action('Remote profile', T('The buttons for the remote you use.  The phone app\'s remote works with any of them.'), function () {
      UI.menu(T('Remote profile'), all.map(function (p) {
        var notes = p.id === cur && p.fits ? T('In use, and suits your remote') : p.id === cur ? T('In use') : p.fits ? T('Suits your remote') : '';
        return { label: T(p.label), sub: (notes ? notes + '.  ' : '') + T(p.sub), current: p.id === cur, action: function () { pick(p); } };
      }));
    }, function () { var n = nameOf(cur); return Keymap.changed() ? T('{x}, changed', { x: n }) : n; });
  }
  /* Settings > Remote and buttons > one screen's buttons: each button and its long press, what it does there, and
     which other button already does the same. */
  function keysPage(ctx) {
    var out = [];
    var acts = Keymap.CONTEXT_ACTIONS[ctx];
    // The other buttons on this screen that already do action a (a button and its long press are two).
    function usedBy(a, btn) {
      var out = [];
      if (!a || a === 'none') return out;
      Keymap.allButtons().forEach(function (b) {
        [b[0], 'long:' + b[0]].forEach(function (k) { if (k !== btn && !Keymap.fixed(ctx, k) && Keymap.get(ctx, k) === a) out.push(k); });
      });
      return out;
    }
    // A button's name in the language, to put in a sentence: a value given to T() goes in as it is.
    function btnName(k) { return k.indexOf('long:') === 0 ? T('Hold {x}', { x: T(Keymap.label(k.slice(5))) }) : T(Keymap.label(k)); }
    /* One button's action on this screen.  The list says which actions another button already does, and picking one
       of those asks first: keep both buttons doing it, or move it here (the other button then does nothing), so the
       same action doesn't end up on two buttons by mistake. */
    function slot(btn, label) {
      // A button a Magic Remote doesn't have says so (with one in use): its action is best kept on another button too.
      return action(label, Keymap.magicRemote() && Keymap.missing(btn) ? 'Not on a Magic Remote' : '', function () {
        UI.menu(label, acts.map(function (a) {
          var cur = Keymap.get(ctx, btn) === a, others = cur ? [] : usedBy(a, btn), names = others.map(btnName).join(', ');
          // Its own action out of the box is marked recommended, so a button changed by mistake is easy to put back.
          var rec = Keymap.defaultOf && Keymap.defaultOf(ctx, btn) === a && a !== 'none';
          var notes = [cur ? T('current') : '', rec ? T('recommended') : '', others.length ? T('already on {x}', { x: names }) : ''].filter(Boolean).join(', ');
          return { label: Keymap.ACTIONS[a], sub: notes, current: cur, action: function () {
            if (!others.length) { Keymap.set(ctx, btn, a); paint(); return; }
            UI.menu(T('{x} is already on {y}', { x: T(Keymap.ACTIONS[a]), y: names }), [
              { label: T('Move it to {x}', { x: btnName(btn) }), sub: names + ' will do nothing', action: function () { others.forEach(function (k) { Keymap.set(ctx, k, 'none'); }); Keymap.set(ctx, btn, a); paint(); U.toast(T('{x} moved to {y}', { x: T(Keymap.ACTIONS[a]), y: btnName(btn) })); } },
              { label: 'Keep it on both', sub: 'either button does it', action: function () { Keymap.set(ctx, btn, a); paint(); } },
              { label: 'Cancel', action: function () {} }
            ]);
          } };
        }));
      }, function () { var a = Keymap.get(ctx, btn); return Keymap.ACTIONS[a || 'none']; });
    }
    // On a box, the remote Android says is connected, and only the buttons it has (Keymap.buttonsHere).
    var rn = onBox() && Keymap.remoteName ? Keymap.remoteName() : '';
    if (rn) out.push(info(T('Your remote: {x}', { x: rn }), T('Only the buttons it has are listed.  Hold Back, Hold OK and the Menu and star buttons, where it has them, do what colour buttons do on an LG remote.')));
    Keymap.buttonsHere().forEach(function (b) {
      var arrowish = { up: 1, down: 1, left: 1, right: 1, chup: 1, chdown: 1, back: 1 };
      if (!Keymap.fixed(ctx, b[0])) out.push(slot(b[0], b[1]));
      /* Long presses on arrows would break held scrolling in lists.  Hold Back only on a box, where its remote may
         have little else (Back itself then goes back as it's let go). */
      if ((b[0] !== 'back' || onBox()) && !(ctx !== 'player' && arrowish[b[0]] && !(b[0] === 'back' && onBox())) && !(ctx === 'guide' && (b[0] === 'rew' || b[0] === 'ff'))) out.push(slot('long:' + b[0], I18n.raw(I18n.t('Hold {x}', { x: I18n.t(b[1]) }))));
    });
    out.push(action('Reset this screen', '', function () { UI.confirm('Put this screen\'s buttons back as they came?', 'Reset', function () { Keymap.reset(ctx); U.toast('Defaults restored'); build(); }); }));
    return out;
  }

  /* ---------- playlists ---------- */
  function playlists() {
    var s = S(), out = [head('Your playlists')];
    // Several playlists on: all of them are used at once, the first one's groups first.
    var multi = L.multi;
    s.playlists.forEach(function (raw) {
      var p = Store.normalize(raw), active = p.id === s.active, part = !active && L.partOf(p.id);
      var use = active ? (multi && L.main ? 'first, ' + L.main.channels.length + ' channels' : 'in use, ' + L.count() + ' channels') : part ? 'on, ' + part.channels.length + ' channels' : '';
      var down = notResponding(p), kind = p.type === 'xtream' ? 'Xtream Codes' : p.type === 'stalker' ? 'Stalker portal' : p.type === 'tvh' ? 'Tvheadend server' : 'M3U playlist';
      var row = page(I18n.raw(p.name || (p.type === 'xtream' ? p.user : 'M3U')), [p.off ? 'Switched off' : '', down ? 'Not responding' : '', Store.expiry(p), kind, use].filter(Boolean).join('   '),
        p.name ? I18n.raw(p.name) : 'Playlist', function () { return playlistPage(p); });
      row.chips = playlistChips(p, active, part, down, kind);
      out.push(row);
      // Not responding: marked in red, with its delete right under it (discussion #36).
      if (down) {
        out[out.length - 1].attn = true;
        out.push(action(I18n.raw(I18n.t('Delete {x}…', { x: p.name || 'this playlist' })), I18n.raw(I18n.t('Not responding: {x}.  Or open it above to change its login or address.', { x: I18n.t(down.why) })), function () { deletePlaylist(p); }));
      }
    });
    // From the phone app: its own Add a playlist form (AddPlaylistDialog), with the playlist type to pick.
    var addPl = phoneDoes('add-playlist', action('Add playlist…', 'Each playlist keeps its own groups, favorites, hidden items, guide and name rules.  Adding one from the phone app is easier: share your provider\'s link to it.', function () { App.setup('new'); }));
    out.push(addPl);
    /* Compare playlists (discussion #301) lives in the web editor: the TV shows its code, the phone app opens it there.
       Several logins pasted at once, each checked, compared, and the ones you want added on or off. */
    var cmp = phoneDoes('editor', action('Compare playlists…', 'Paste several of your logins, however they came.  The TV checks each one, you compare them side by side, and add the ones you want, with clean-up rules.  In the web editor or the phone app.', function () { WebEdit.showJoin('compare'); }, function () { return '›'; }));
    cmp.epage = 'compare'; out.push(cmp);
    // An Android box: an M3U file from its storage or a USB stick, with the box's own file picker (boxapp.js).
    if (onBox() && Platform.pickFile) out.push(action('Add a playlist file from the box…', 'An M3U file on the box\'s storage or a USB stick.  The box\'s file picker opens to choose it.', function () { BoxApp.pickPlaylist(); }));
    // Several playlists: each one's switch here too, without opening its page (discussion #36).
    if (s.playlists.length > 1) {
      out.push(head('Playlists on or off'));
      s.playlists.forEach(function (raw) { var p = Store.normalize(raw); out.push(onSwitch(p, I18n.raw(p.name || (p.type === 'xtream' ? p.user : 'M3U')))); });
    }
    // A warning on the TV before a subscription ends (subwarn.js), and once it has ended.
    out = out.concat(also('notices', ['Warn before a subscription ends']));
    // Several playlists on: where the others' channels show up (mixPage).
    if (mixable().length) out.push(page('Mixing playlists', 'Where your other playlists\' channels show up: All channels, Favorites and your groups, My teams, Events by time, Movies on now, Recently added and Search.',
      'Mixing playlists', mixOverview, function () { return mixSummary(); }));
    /* How the helper finds your providers' servers (service/dns.js, discussion #60): the TV's DNS, a public one,
       one you type, or DNS over HTTPS, for a provider the TV's DNS doesn't find or blocks. */
    out.push(head('Finding your provider'));
    out.push(choice('DNS', 'Which DNS finds your providers\' servers.  The TV\'s own is right for most.  Try another when a provider\'s address isn\'t found, or is blocked by your internet provider.  Over HTTPS also hides the names you look up from it.  Needs the network helper.',
      DNS_IDS, DNS_NAMES,
      function () { return s.dns || 'tv'; },
      function (v) { if (v === 'custom' && !s.dnsServer) return askDns(); s.dns = v; save(); Net.setDns(); build(); }));
    if (s.dns === 'custom') out.push(action('DNS server', 'One or two addresses, IPv4 or IPv6 (192.168.1.1, 2001:de4::101), or a DNS-over-HTTPS link (https://dns.example/dns-query).', askDns, function () { return s.dnsServer || 'Not set'; }));
    out.push(info(s.playlists.length > 1 ? 'Every playlist that is on is used at once: each has its own section in the group list, under its name.  The first playlist comes first, and your Favorites, your groups and reminders belong to it.  The guide, names and channels of the first playlist are under Guide, Channel and group names, and Channels and groups.'
      : 'The guide, names and channels of the playlist in use are under Guide, Channel and group names, and Channels and groups.', ''));
    return out;
  }

  /* Deleting a playlist, after asking: from its own page, or from the row beside one that isn't responding (discussion
     #36).  The only playlist: TiviBro starts again on the screen that adds one, as on a new TV. */
  function deletePlaylist(p) {
    var s = S(), only = s.playlists.length < 2, active = p.id === s.active;
    UI.confirm('Delete ' + (p.name || 'this playlist') + '?' + (only ? '  It is your only one.' : ''), 'Delete', function () {
      stack = [];
      Store.removePlaylist(p.id);
      if (only) { if (window.Views && Views.stopAll) Views.stopAll(); setTimeout(function () { location.reload(); }, 1500); return; }      // after the settings are written (300 ms)
      if (active) App.switchPlaylist(Store.settings.active); else { App.playlistsChanged(); build(); }
    });
  }
  /* A playlist that isn't responding (discussion #36): its last load failed (app.js loadFailure), or its server keeps
     failing right now (provstatus.js).  { why } in plain words, or null.  An off playlist isn't asked. */
  /* A playlist's row as parts you can tell apart across the room (ich0x on discussion #500: one long line, and "On"
     and "Off" read "Sí" and "No" in Spanish): whether it's in use, with a dot, how soon it ends, coloured by how
     close that is, and its kind.  Shown in place of the line under the name (drawRow, rowData's chips). */
  function playlistChips(p, active, part, down, kind) {
    var out = [];
    if (down) out.push({ t: 'Not responding', tone: 'bad' });
    else if (p.off) out.push({ t: 'Switched off', tone: 'bad' });
    else if (active) out.push({ t: L.multi && L.main ? 'First playlist' : 'In use', tone: 'ok' });
    else if (part) out.push({ t: 'Switched on', tone: 'ok' });
    else out.push({ t: 'Not in use', tone: '' });
    var n = active ? (L.multi && L.main ? L.main.channels.length : L.count()) : part ? part.channels.length : 0;
    if (n) out.push({ t: I18n.raw(I18n.t('{n} channels', { n: n.toLocaleString(U.loc ? U.loc() : undefined) })), tone: '' });
    var ex = Store.expiry(p), days = +p.exp ? (+p.exp - Date.now()) / 86400000 : null;
    if (ex) out.push({ t: ex, tone: days < 2 ? 'bad' : days < 7 ? 'warn' : 'ok', when: true });
    out.push({ t: kind, tone: 'info' });
    return out;
  }
  function notResponding(p) {
    if (p.off) return null;
    var f = typeof App !== 'undefined' && App.loadFailure ? App.loadFailure(p.id) : null;
    if (f) return { why: f.msg || 'Its last load failed' };
    if (typeof ProvStatus === 'undefined' || !ProvStatus.now) return null;
    var hosts = [p.server, p.m3u, p.portal, p.url].map(ProvStatus.hostOf).filter(Boolean);
    var hit = ProvStatus.now().filter(function (d) { return hosts.indexOf(d.host) >= 0; })[0];
    return hit ? { why: hit.title } : null;
  }
  /* A playlist's on/off switch: on its own page (Playlist on) and, with several playlists, under Playlists and
     accounts > Playlists on or off, so a list can be switched without opening it (discussion #36).  Off keeps its login,
     groups, favorites and names; the one in use being turned off hands over to the next one that is on. */
  // A playlist one place up (-1) or down (1) in the list, saved at once; the lists follow when you leave (plLater).
  function movePlaylist(id, d) {
    var l = S().playlists, i = l.findIndex(function (x) { return x.id === id; }), j = i + d;
    if (i < 0 || j < 0 || j >= l.length) return;
    var x = l[i]; l[i] = l[j]; l[j] = x;
    save(true);
    plLater();
  }
  function onSwitch(p, label) {
    return toggle(label, p.off ? 'Off: kept with everything you set, out of the way.  Turn it on to use it again.' : 'Turn it off to keep it, with its login and everything you set, without deleting it.',
      function () { return !p.off; }, function (v) {
        var s = S();
        // The last one on stays on, whichever it is: turning the one in use off first, then the rest, left every
        // playlist off with nothing to hand over to (discussion #36).
        if (!v && !s.playlists.some(function (x) { return x.id !== p.id && !x.off; })) { U.toast('This is the only playlist that is on.  Turn another one on (or add one) first.', 6000); return paint(); }
        p.off = !v; persist(p); build();
        plLater();                       // its channels join the lists, or leave them, once you're done here
      });
  }
  /* Playlists switched on or off are saved at once, but the lists change once you're done (discussion #36: switch
     several, then act on them, and not straight to the channel list).  The others' channels join or leave when you
     leave this page; the one in use being off hands over to the next one that is on only when you leave Settings,
     since that starts TiviBro again on the playlist (App.switchPlaylist). */
  var plPending = null;
  function plLater() {
    if (plPending) { plPending.others = false; plPending.key = lastKey; return; }       // another switch: the lists again
    U.toast(T('Saved.  Your channels change when you leave this page.'), 4000);
    plPending = { key: lastKey, others: false, t: setInterval(function () {
      var g = plPending, s = S(), inSettings = typeof Views !== 'undefined' && Views.tab === 'settings' && !document.getElementById('viewSettings').classList.contains('hidden');
      if (inSettings && lastKey === g.key) return;
      if (!g.others) { g.others = true; App.playlistsChanged(); }
      var act = s.playlists.filter(function (x) { return x.id === s.active; })[0], next = s.playlists.filter(function (x) { return !x.off; })[0];
      if (act && act.off && next) {
        if (inSettings) return;                                       // the hand-over waits until you leave Settings
        clearInterval(g.t); plPending = null;
        U.toast(I18n.t('"{x}" is off.  Switching to "{y}".', { x: act.name || I18n.t('Playlist'), y: next.name || I18n.t('the next playlist') }), 5000);
        return App.switchPlaylist(next.id, true);             // on the screen you went to (discussion #36)
      }
      // Every playlist off (saved before the last one had to stay on): the one in use comes back on.
      if (act && act.off && !next) { delete act.off; persist(act); if (inSettings) build(); }
      clearInterval(g.t); plPending = null;
    }, 500) };
  }

  /* The DNS choices (Settings > Playlists and accounts > DNS, and the first setup screen, discussion #60). */
  var DNS_IDS = ['tv', 'cloudflare', 'google', 'quad9', 'quad101', 'controld', 'controld-uncensored', 'doh-cloudflare', 'doh-google', 'doh-controld', 'doh-controld-uncensored', 'custom'];
  var DNS_NAMES = ['The TV\'s own', 'Cloudflare (1.1.1.1, 1.0.0.1)', 'Google (8.8.8.8)', 'Quad9 (9.9.9.9)', 'Quad101, Taiwan (101.101.101.101)', 'ControlD Unfiltered (76.76.2.0)', 'ControlD Uncensored (76.76.2.5)', 'Cloudflare over HTTPS', 'Google over HTTPS', 'ControlD Unfiltered over HTTPS', 'ControlD Uncensored over HTTPS', 'A DNS server I type (IPv4, IPv6 or over HTTPS)'];
  // after: what to redraw once it is saved (the settings page, or the setup screen).
  function askDns(after) {
    var s = S(); if (typeof after !== 'function') after = build;
    UI.prompt('DNS server', s.dnsServer || '', function (v) {
      v = String(v || '').trim();
      // One or two IPv4 or IPv6 addresses, or a DNS-over-HTTPS link (discussion #60).
      var v4 = function (x) { return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(x) && x.split('.').every(function (n) { return +n <= 255; }); };
      var v6 = function (x) { return /^[0-9a-f:.]*:[0-9a-f:.]*$/i.test(x); };
      var doh = /^https:\/\/[^\s\/?#]+(\/\S*)?$/i.test(v), parts = v.split(/[\s,;]+/).filter(Boolean);
      if (!doh && !(parts.length && parts.length <= 3 && parts.every(function (x) { return v4(x) || v6(x); }))) { U.toast('That isn\'t a DNS address (192.168.1.1, 2001:de4::101) or an https:// link', 6000); return; }
      s.dnsServer = doh ? v : parts.join(', '); s.dns = 'custom'; save(); Net.setDns(); after();
    }, T('Like 192.168.1.1, 2001:de4::101 or https://dns.example/dns-query'));
  }
  /* A setting that changes the guide reloads it, but not on every press (discussion #36: stepping Keep past days
     from 1 to 7 started six guide downloads).  It waits until you've moved off that row (or left Settings) and a
     couple of seconds have passed, or 20 seconds at most. */
  var guidePending = null;
  function persist(p, reloadGuide) {
    Store.upsertPlaylist(p);
    if (!((p.id === S().active || L.otherIds().indexOf(p.id) >= 0) && reloadGuide)) return;
    var row = items[sel] && items[sel].label;
    if (guidePending) { guidePending.at = Date.now(); guidePending.row = row; return; }
    guidePending = { at: Date.now(), first: Date.now(), row: row, t: setInterval(function () {
      var g = guidePending, now = Date.now(), here = typeof Views !== 'undefined' && Views.tab === 'settings', cur = items[sel] && items[sel].label;
      if (!g || now - g.at < 2000) return;
      if (here && cur === g.row && now - g.first < 20000) return;
      clearInterval(g.t); guidePending = null;
      Epg.refresh(L, true);
    }, 1000) };
  }

  /* ---------- mixing playlists (library.js mixList) ---------- */
  var MIX_ROWS = [
    ['all', 'In All channels', 'Its channels are in All channels, with the first playlist\'s.  Off: All channels has only the first playlist\'s channels.'],
    ['groups', 'In Favorites and your groups', 'Its channels can go into Favorites and the groups you made.  Off: they can\'t be added, and any already there are kept but not shown until this is on again.'],
    ['teams', 'In My teams', 'Your teams\' games on its channels are in My teams, with one title for each game.'],
    ['events', 'In Events by time', 'The games and pay-per-view on its event channels are in Events by time.'],
    ['movies', 'In Movies on now', 'Movies on its channels are on the Movies on now screen.'],
    ['added', 'In Recently added', 'Channels it added lately are in Recently added.'],
    ['search', 'In Search', 'Search looks through its channels and guide too.']];
  // The other playlists that are on (the first playlist is what they mix into).
  function mixable() { var s = S(); return s.playlists.filter(function (p) { return !p.off && p.id !== s.active; }).length && s.playlists.filter(function (p) { return !p.off; }).length > 1 ? s.playlists.filter(function (p) { return !p.off && p.id !== s.active; }) : []; }
  function mixCount(p) { return MIX_ROWS.filter(function (r) { return !(p.mix && p.mix[r[0]] === false); }).length; }
  function mixValue(p) { var n = mixCount(p); return n === MIX_ROWS.length ? 'All' : n ? I18n.t('{n} of {y}', { n: n, y: MIX_ROWS.length }) : 'Off'; }
  function mixSummary() {
    var l = mixable(), full = l.filter(function (p) { return mixCount(p) === MIX_ROWS.length; }).length, none = l.filter(function (p) { return !mixCount(p); }).length;
    return full === l.length ? 'All mixed in' : none === l.length ? 'Not mixed in' : 'Partly mixed in';
  }
  function mixOverview() {
    var first = Store.byId(S().active), out = [];
    out.push(info(I18n.t('Your other playlists\' channels always have their own section in the group list, under each playlist\'s name.  Here you choose where else they show up, with the channels of your first playlist, {x}.', { x: (first && first.name) || 'Playlist' }), ''));
    mixable().forEach(function (p) { out.push(page(I18n.raw(p.name || 'Playlist'), 'Where its channels show up', I18n.raw(p.name || 'Playlist'), function () { return mixRows(p); }, function () { return mixValue(p); })); });
    return out;
  }
  function mixRows(p) {
    var out = [];
    out.push(info(I18n.t('{x}\'s channels always have their own section in the group list, under its name.  These switches choose where else they show up.  Off only leaves them out: nothing is deleted.', { x: p.name || 'Playlist' }), ''));
    MIX_ROWS.forEach(function (r) {
      out.push(toggle(r[1], r[2], function () { return !(p.mix && p.mix[r[0]] === false); }, function (v) {
        p.mix = p.mix || {};
        if (v) delete p.mix[r[0]]; else p.mix[r[0]] = false;
        if (!Object.keys(p.mix).length) delete p.mix;
        Store.upsertPlaylist(p);
        L.mixChanged(); Views.refreshLists(true); paint();
      }));
    });
    return out;
  }

  /* Settings > Playlists > one playlist's page: use it or make it first, its login or address, guide sources, channel
     list options, reload, turn off and delete. */
  function playlistPage(p) {
    var s = S(), out = [], only = s.playlists.length < 2, active = p.id === s.active, xc = p.type === 'xtream', part = !active && L.partOf(p.id);
    // Every playlist that is on is in use: this makes it the first one (its groups first, and your
    // Favorites, groups and reminders are its own).  With only one on, it is the old "Use this playlist".
    if (!active && !p.off) out.push(Store.others().length > 1 || L.multi
      ? action('Make this the first playlist', 'Its groups come first.  Your Favorites, your own groups and reminders are kept with each first playlist.', function () { stack = []; App.switchPlaylist(p.id); })
      : action('Use this playlist', '', function () { stack = []; App.switchPlaylist(p.id); }));
    /* Off (instead of Delete): its login, groups, favorites and names are all kept, but it is left out of
       everything (switching, the menus offering another playlist) until it is turned on again. */
    out.push(onSwitch(p, 'Playlist on'));
    out.push(action('Name', '', function () { UI.prompt('Playlist name', p.name, function (v) { if (v.trim()) { p.name = v.trim(); persist(p); build(); } }); }, function () { return I18n.raw(p.name); }));
    /* Its place in the list of playlists (rogerinho131, discussions #36 and #500): Settings' list, the phone app and the
       web editor show them in this order, and the other playlists' groups follow it once you leave this page. */
    if (s.playlists.length > 1) {
      var at = s.playlists.findIndex(function (x) { return x.id === p.id; });
      if (at > 0) out.push(action('Move up', T('Number {x} of {y} in your playlists', { x: at + 1, y: s.playlists.length }), function () { movePlaylist(p.id, -1); }));
      if (at >= 0 && at < s.playlists.length - 1) out.push(action('Move down', T('Number {x} of {y} in your playlists', { x: at + 1, y: s.playlists.length }), function () { movePlaylist(p.id, 1); }));
    }
    var stk = p.type === 'stalker';
    // On the phone: its own form (AddPlaylistDialog in edit mode), not the TV's setup screen.
    var file = Store.isFile(p.m3u);
    /* A playlist sent as a file (discussion #246): replaced, or another file added to it, from the phone app or the
       web editor (a TV has no files to pick); the phone gets its address (pref) for adding another file. */
    var conn = phoneDoes('edit-playlist', file
      ? action('Playlist file', 'Sent from a phone or computer.  To replace it or add another file to it: the phone app (this page) or the web editor (Playlists > Edit).', function () { U.toast('Replace it or add another file from the phone app or the web editor.'); }, function () { return T('A file on this TV'); })
      : action('Connection', xc || p.type === 'tvh' ? 'Server, username and password' : stk ? 'Portal address and MAC address' : 'Playlist address', function () { App.setup(p.id); }, function () { return xc || p.type === 'tvh' ? p.server : stk ? p.portal : p.m3u; }));
    conn.sid = p.id; conn.ptype = file ? 'file' : p.type; if (file) conn.pref = p.m3u;
    out.push(conn);
    /* A Stalker portal's Box model (discussion #248): the MAG box TiviBro says it is.  Automatic tries the common
       ones until the portal lets one in (service/stalker.js); a portal set up for one box takes only that one. */
    if (stk) out.push(choice('Box model', 'The MAG box your provider set this portal up for.  Automatic tries the common ones until the portal lets one in.', BOX_MODELS, BOX_MODELS.map(function (m, i) { return i ? m : 'Automatic'; }),
      function () { return p.model || ''; }, function (v) {
        p.model = v; persist(p); paint();
        if (!p.off) App.refresh(true, active ? undefined : p.id);
      }));
    /* A Tvheadend server's stream profile (service/tvh.js /tvh/play): pass sends channels as they come; the server's
       H.264 profile converts them, for channels the TV won't play (MPEG-2 from an antenna or satellite).  The Matroska
       one: its MPEG-TS twin fails on Tvheadend 4.3 builds with a newer ffmpeg ("mpegts_flags nit", seen on the
       linuxserver image).  Next channel started uses it. */
    if (p.type === 'tvh') out.push(choice('Stream profile', T('How the server sends channels.  Converted to H.264 needs a server that can convert, and is for channels the TV won\'t play, like MPEG-2 from an antenna or satellite.'),
      ['', 'webtv-h264-aac-matroska'], [T('As the server sends it (pass)'), T('Converted to H.264 by the server')],
      function () { return p.tvhProfile || ''; }, function (v) { if (v) p.tvhProfile = v; else delete p.tvhProfile; persist(p); paint(); }));
    /* What else a box sends besides the MAC (discussion #248): a portal that checks them needs the ones the provider
       gave.  Empty: made from the MAC (service/stalker.js login), as most players do. */
    if (stk) [['sn', T('Serial number')], ['id1', T('Device ID 1')], ['id2', T('Device ID 2')]].forEach(function (f) {
      out.push(action(f[1], T('Only if your provider gave you one.  Empty: made from the MAC address.'), function () {
        UI.prompt(f[1], p[f[0]] || '', function (v) {
          v = v.trim();
          if (/\s/.test(v) || v.length > 128) { U.toast('That has spaces in it or is too long'); return; }
          if (v === (p[f[0]] || '')) return;
          if (v) p[f[0]] = v; else delete p[f[0]];
          persist(p); build();
          if (!p.off) App.refresh(true, active ? undefined : p.id);
        }, T('Empty: made from the MAC address.  Typing is easier from the phone app.'));
      }, function () { return p[f[0]] ? (p[f[0]].length > 20 ? p[f[0]].slice(0, 20) + '…' : p[f[0]]) : T('From the MAC'); }));
    });
    out.push(action('User-Agent', 'Only if your provider asks for a specific one.  Sent by the network helper for this playlist.', function () {
      UI.prompt('User-Agent (empty = default)', p.ua || '', function (v) { p.ua = v.trim(); persist(p); build(); U.toast(p.ua ? 'User-Agent set.  Reload channels to use it everywhere.' : 'Default User-Agent'); });
    }, function () { return p.ua ? p.ua.slice(0, 28) + (p.ua.length > 28 ? '…' : '') : 'Default'; }));
    out.push(head('Channel list updates'));
    out.push(choice('Reload channel list', '', REFRESH, REFRESH_L, function () { return +p.plRefresh; }, function (v) { p.plRefresh = v; persist(p); paint(); }));
    if (active) {
      if (App.reloading) out.push(action('Stop reloading', 'The channels from the last load stay.', function () { App.stopReload(); }));
      else out.push(action('Reload channels now', 'Your groups, renames and hidden items are kept.', heavy(function () { App.refresh(true); })));
      out.push(info('Last reloaded', when(L.data.at)));
      if (L.data.exp) out.push(info('Subscription expires', new Date(L.data.exp).toLocaleDateString() + (Store.expiry(p) ? '  (' + Store.expiry(p).replace(/^Expire[sd] /, '') + ')' : '')));
      if (L.data.maxConn) out.push(info('Connections allowed', String(L.data.maxConn)));
      vodCount(p);
    } else if (part) {
      if (App.reloading) out.push(action('Stop reloading', 'The channels from the last load stay.', function () { App.stopReload(); }));
      else out.push(action('Reload channels now', 'Your hidden items and renames are kept.', heavy(function () { App.refresh(true, p.id); })));
      out.push(info('Last reloaded', when(part.at)));
      if (part.exp) out.push(info('Subscription expires', new Date(part.exp).toLocaleDateString() + (Store.expiry(p) ? '  (' + Store.expiry(p).replace(/^Expire[sd] /, '') + ')' : '')));
      if (part.maxConn) out.push(info('Connections allowed', String(part.maxConn)));
      vodCount(p);
    }
    // Its movies and shows, once they've loaded (discussion #134).
    function vodCount(p) {
      var n = typeof Vod !== 'undefined' && Vod.countsFor ? Vod.countsFor(p.id) : null, fmt = function (x) { return Number(x).toLocaleString(); };
      if (!n || (n.movie == null && n.series == null)) return;
      out.push(info('Movies and shows', [n.movie != null ? I18n.t('{x} movies', { x: fmt(n.movie) }) : '', n.series != null ? I18n.t('{x} shows', { x: fmt(n.series) }) : ''].filter(Boolean).join('   ')));
    }
    // Another playlist that is on: where its channels show up besides its own groups (mixRows).
    if (!active && !p.off && mixable().some(function (x) { return x.id === p.id; })) {
      out.push(head('Mix into the first playlist'));
      out = out.concat(mixRows(p));
    }
    out.push(head('This playlist\'s guide, names and events'));
    // The playlist in use: its guide and names are the Guide and Channel and group names sections; another one has its own page.
    if (active) out.push(link('Guide', 'The provider\'s guide, your guide sources and public fill-in: the Guide section', 'guide'));
    else out.push(page('Guide', 'The provider\'s guide, your guide sources and public fill-in for this playlist', 'Guide: ' + (p.name || 'playlist'), function () { return guideRows(p); }));
    // On the phone it is a page of its own (Tour.phoneRows), the same steps without the TV's screen.
    // Several playlists on: each playlist that is on has its own tour, for its own channels.
    if (active || part) { var tourRow = action('Set-up tour', 'Countries, channel names, East or West, your city, event channels, clutter, logos, pause and rewind, your media, profiles and look, one screen at a time.', function () { Tour.open({ from: 'settings', pl: p.id }); }, function () { return p.tour > 0 ? 'done ' + when(p.tour) : '›'; });
      // live: built from the whole channel list each time (Tour's survey), so not in the copy kept for when TiviBro is away (setsnap.js).
      tourRow.phonePage = { title: 'Set-up tour', live: true, fn: function () { return Tour.phoneRows(p.id); } }; out.push(tourRow); }
    if (active) out.push(link('Channel and group names', p.names && p.names.enabled ? 'On' : 'Off', 'names'));
    else out.push(page('Channel and group names', p.names && p.names.enabled ? 'On' : 'Off', 'Channel and group names', function () { return namesPage(p); }));
    out.push(page('Event channels', p.events && p.events.on === false ? 'Off' : 'On', 'Event channels', function () { return eventsPage(p); }));
    /* Your other TVs and boxes, from the phone app (share.js): this playlist with its groups, favorites and names
       copied to them, or deleted from them. */
    var cp = phoneOnly('pl-copy', action('Copy to another TV or box…', 'This playlist with its login, groups, favorites, hidden channels, names and clean-up rules, to the TVs and boxes paired with your phone.', needPhone));
    cp.sid = p.id; out.push(cp);
    out.push(head('Delete'));
    var rmo = phoneOnly('pl-remove', action('Delete from other TVs and boxes…', 'The same playlist on the other TVs and boxes paired with your phone.', needPhone));
    rmo.sid = p.id; out.push(rmo);
    /* The only playlist too (an expired one, discussion #36): TiviBro then starts again on the screen that
       adds a playlist, as on a new TV. */
    out.push(action('Delete this playlist', only ? 'It is your only playlist: removes it with its groups, favorites, hidden items and cached data, and TiviBro starts again on the screen that adds a playlist.' : 'Removes its groups, favorites, hidden items and cached data.  Turning it off (above) keeps them instead.', function () { deletePlaylist(p); }));
    return out;
  }

  /* One playlist's guide (the Guide section shows the one in use; each playlist's page has its own). */
  /* One playlist's guide.  Several playlists on: every one that is on is in use, so each shows its own
     status (Epg.statusFor) and its own channels; Reload guide now reloads every playlist's guide. */
  function guideRows(p) {
    var out = [], active = p.id === S().active, xc = p.type === 'xtream';
    var inUse = active || L.otherIds().indexOf(p.id) >= 0, mine = L.dataOf(active ? '' : p.id).channels;
    var stk = p.type === 'stalker';
    /* A Tvheadend server's guide is its own XMLTV (tvh.js /tvh/xmltv): From the server, or off. */
    var tvhP = p.type === 'tvh';
    out.push(choice('Provider guide', tvhP ? T('The Tvheadend server\'s own guide, the whole of it.') : xc ? 'Per channel is light and loads as you browse.  The full file also enables guide search and manual assignment.' : stk ? 'The portal\'s own guide, per channel as you browse.  Your guide sources and the public guide fill in the rest.' : 'The guide address inside the playlist, if it has one.',
      xc ? ['short', 'xmltv', 'off'] : stk ? ['short', 'off'] : ['xmltv', 'off'], xc ? ['Per channel', 'Full XMLTV file', 'Off'] : stk ? ['Per channel', 'Off'] : tvhP ? ['From the server', 'Off'] : ['From playlist', 'Off'],
      function () { return p.providerEpg; }, function (v) { p.providerEpg = v; persist(p, true); build(); }));
    var offs = [], offl = [];
    for (var m = -720; m <= 720; m += 30) { offs.push(m); offl.push((m > 0 ? '+' : m < 0 ? '-' : '') + Math.floor(Math.abs(m) / 60) + ':' + U.pad(Math.abs(m) % 60)); }
    if (p.providerEpg !== 'off') out.push(choice('Provider guide time offset', 'Use when every programme is too early or too late.', offs, offl, function () { return +p.epgOffset; }, function (v) { p.epgOffset = v; persist(p, true); paint(); }));
    // The full guide's time zone, worked out from the provider's per-channel times (epg.js tzCheck, discussion #36).
    if (xc && p.providerEpg === 'xmltv') {
      var fix = +p.epgXmlFix || 0, fixText = Math.floor(Math.abs(fix) / 60) + ':' + U.pad(Math.abs(fix) % 60);
      out.push(toggle('Fix the guide\'s time zone', p.epgTzAuto === false ? 'Off: the full guide\'s times are used as they come.'
        : fix ? I18n.raw(I18n.t('On: the full guide was {x} {y}, and is corrected.', { x: fixText, y: I18n.t(fix < 0 ? 'ahead' : 'behind') }))
        : 'On: compares the full guide with your provider\'s per-channel times as you browse, and moves it when it is hours off (a guide in the server\'s time zone).  Your own offset still applies on top.',
        function () { return p.epgTzAuto !== false; }, function (v) { p.epgTzAuto = v; if (!v) p.epgXmlFix = 0; persist(p, true); build(); }));
    }
    var srcRows = sourcesPage(p);
    out.push(choice('Reload guide', 'How often this playlist\'s guide is downloaded again.  More often keeps late changes, such as sports events, up to date; less often saves the provider and the TV\'s memory.', REFRESH, REFRESH_L, function () { return +p.epgRefresh; }, function (v) { p.epgRefresh = v; persist(p); paint(); }));
    out.push(choice('Keep past days', 'For catch-up browsing.  More days use more TV memory.', [1, 2, 3, 5, 7], ['1 day', '2 days', '3 days', '5 days', '7 days'], function () { return +p.epgDays; }, function (v) { p.epgDays = v; persist(p, true); paint(); }));
    out.push(toggle('Match guide by channel name', 'Links channels that have no guide id to a guide channel with the same name.', function () { return p.nameMatch; }, function (v) { p.nameMatch = v; persist(p, true); paint(); }));
    var pubRows = pubPage(p);
    if (inUse) {
      out.push(action('Reload guide now', L.multi ? 'Every playlist\'s guide loads again.' : 'Downloads the guide again right away.  The guide stays as it is until the new one is in.', heavy(function () { Epg.refresh(L, true); U.toast('Reloading guide'); live(); })));
      var st = active ? Epg.status : Epg.statusFor(p.id) || { at: 0, sources: [] };
      if (Epg.xml) {
        out.push(info('Guide last loaded', Epg.loading || (Epg.progress && Epg.progress.active) ? 'loading now' : st.at ? when(st.at) : (active || sourcesOf(p) ? 'not yet' : 'only the per-channel guide')));
        (st.sources || []).forEach(function (r) { out.push(info(r.url.replace(/(password|pass)=[^&]+/i, '$1=…'), r.ok ? r.channels + ' channels, ' + r.programmes + ' programmes' : 'failed: ' + r.error)); });
        var all = mine, n = 0, missing = [];
        all.forEach(function (c) { if (Epg.hasData(c)) n++; else if (!L.noGuide(c) && missing.length < 300) missing.push(c); });
        out.push(info('Channels with guide data', n + ' of ' + all.length));
        if (missing.length) out.push(action('Assign guide to channels without one', 'One channel after the other, each with the guide channels whose names fit best: OK takes the first, or skip it.  Or hold OK on any channel and choose Assign guide.',
          function () {
            UI.menu('Channels without guide', [{ label: 'Go through them all', icon: 'play', sub: I18n.t('{n} channels, one after the other', { n: missing.length }), action: function () { assignRun(missing, 0); } }]
              .concat(missing.map(function (c, i) { return { label: I18n.raw(L.name(c)), sub: I18n.raw(L.groupName(c.g)), action: function () { assignGuide(c, function () { assignRun(missing, i + 1); }); } }; })));
          }));
      }
      // Channels you said need no guide (Hold OK > No guide for this channel, or Ignore in the web editor).
      var none = mine.filter(function (c) { return L.noGuide(c); });
      if (none.length) out.push(page('Channels with no guide wanted', 'Left out of guide matching and public fill-in, and they don\'t say "No guide information".', 'No guide wanted', function () {
        var o = [info('Select one to look for a guide for it again.', '')];
        mine.filter(function (c) { return L.noGuide(c); }).forEach(function (c) {
          o.push(action(I18n.raw(L.name(c)), I18n.raw(L.groupName(c.g)), function () { L.setNoGuide(c.k, false); relist(); U.toast('Looking for a guide for ' + L.name(c) + ' again'); build(); }, function () { return 'Look again'; }));
        });
        return o;
      }, function () { return none.length + ' ›'; }));
    }
    // Your guide sources and public fill-in in place (they were pages of their own).
    out = out.concat([head('Guide sources'), info((p.epgSources || []).length + ' XMLTV address' + ((p.epgSources || []).length === 1 ? '' : 'es') + ', after the provider guide.  The first one comes first.', '')], srcRows);
    out = out.concat([head('Public guide fill-in')], pubRows);
    return out;
  }

  // Does a playlist have guide files of its own (its sources, or the provider's full XMLTV)?
  function sourcesOf(p) { return (p.epgSources || []).length > 0 || p.providerEpg === 'xmltv'; }
  /* Public guide fill-in (pubepg.js): on or off, which countries, and how the last look went.  Several
     playlists on: one look covers every playlist that has it on, so each shows the same status. */
  function pubPage(p) {
    var inUse = p.id === S().active || L.otherIds().indexOf(p.id) >= 0;
    var out = [], active = inUse, cf = PubEpg.conf(p), st = active ? Epg.pubStatus : null;
    function apply(patch) { PubEpg.set(p, patch); Store.upsertPlaylist(p); if (active) Epg.refresh(L, false); build(); }
    out.push(toggle('Fill in from public guides', 'For channels with no guide from your sources or your provider.  Those always come first.', function () { return PubEpg.conf(p).on; }, function (v) { apply({ on: v }); }));
    if (cf.on) {
      var auto = st && st.countries && st.countries.length && !cf.cc.length ? st.countries.map(PubEpg.name).join(', ') : '';
      out.push(action('Countries', cf.cc.length ? 'Your choice' : 'Automatic: the countries of the channels that need a guide' + (auto ? ' (' + auto + ')' : ''), function () { countryMenu(p); },
        function () { return cf.cc.length ? cf.cc.map(PubEpg.name).join(', ') : 'Automatic'; }));
      out.push(toggle('Sports guides', 'US sports networks (Big Ten, SEC, ACC, ESPN, FS1, regional sports networks) and team channels, from EPGTalk and epgshare01.  They also stand in for a sports channel\'s own guide when theirs reaches further ahead.  Needs the helper.',
        function () { return PubEpg.sportsOn(p); }, function (v) { apply({ sports: v }); }));
      if (active) {
        if (Epg.loading && (!st || !st.at)) out.push(info('Looking', 'after your own guide loads'));
        else if (st && st.none) out.push(info('Last look', st.none));
        else if (st && st.at) {
          out.push(info('Channels filled in', st.filled + ' of ' + st.asked + ' with no other guide'));
          out.push(info('Last looked', when(st.at) + (st.took ? ', took ' + Math.max(1, Math.round(st.took / 1000)) + ' s' : '')));
          (st.sources || []).forEach(function (r) { out.push(info(r.url, r.skipped ? 'not needed' : r.ok ? r.filled + ' channels' : 'failed: ' + r.error)); });
          if (!Net.active) out.push(info('iptv-epg.org and the sports guides', 'need Settings > Playback > Connection set to Automatic'));
        }
        out.push(action('Look again now', 'Downloads the public guides again.', function () { Epg.pubAgain(); U.toast('Looking in the public guides'); live(); }));
      }
    }
    out.push(action('About these guides', 'Free, community-run guides.  TiviBro hosts nothing and sends no logins: the TV downloads the files straight from them, at most twice a day.  A wrong match?  Hold OK on the channel and choose Assign guide.', function () {}));
    return out;
  }
  function countryMenu(p) {
    var cf = PubEpg.conf(p), pick = {};
    cf.cc.forEach(function (c) { pick[c] = 1; });
    function save() { PubEpg.set(p, { cc: Object.keys(pick) }); Store.upsertPlaylist(p); if (p.id === S().active || L.otherIds().indexOf(p.id) >= 0) Epg.refresh(L, false); build(); }
    var items = [{ label: 'Automatic', sub: cf.cc.length ? '' : 'current', action: function () { pick = {}; save(); } }];
    PubEpg.all().forEach(function (c) {
      items.push({ label: (pick[c] ? '✓ ' : '') + PubEpg.name(c), sub: PubEpg.SOURCES.filter(function (s) { return s.cc.indexOf(c) >= 0; }).map(function (s) { return s.name; }).join(', '),
        action: function () { if (pick[c]) delete pick[c]; else if (Object.keys(pick).length < 8) pick[c] = 1; else { U.toast('Up to 8 countries'); return; } save(); countryMenu(p); } });
    });
    UI.menu('Public guide countries', items);
  }

  // Settings > Playlists > one playlist's guide sources: each address with its priority and offset, and adding one.
  function sourcesPage(p) {
    var out = [], list = p.epgSources || (p.epgSources = []);
    if (!list.length) out.push(info('No guide sources yet', ''));
    list.forEach(function (src, i) {
      out.push(action(src.url, 'Priority ' + (i + 1) + (src.offset ? '   offset ' + (src.offset > 0 ? '+' : '') + src.offset + ' min' : ''), function () {
        UI.menu('Guide source ' + (i + 1), [
          { label: 'Edit address…', action: function () { UI.prompt('XMLTV address', src.url, function (v) { if (v.trim()) { src.url = v.trim(); persist(p, true); build(); } }); } },
          { label: 'Time offset…', action: function () {
            var opts = [];
            for (var m = -720; m <= 720; m += 30) opts.push(m);
            UI.menu('Time offset', opts.map(function (m) { return { label: (m > 0 ? '+' : m < 0 ? '-' : '') + Math.floor(Math.abs(m) / 60) + ':' + U.pad(Math.abs(m) % 60), sub: m === (+src.offset || 0) ? 'current' : '', action: function () { src.offset = m; persist(p, true); build(); } }; }));
          } },
          i > 0 && { label: 'Move up', action: function () { list.splice(i - 1, 0, list.splice(i, 1)[0]); persist(p, true); build(); } },
          i < list.length - 1 && { label: 'Move down', action: function () { list.splice(i + 1, 0, list.splice(i, 1)[0]); persist(p, true); build(); } },
          { label: 'Remove', action: function () { list.splice(i, 1); persist(p, true); build(); } }
        ]);
      }));
    });
    // On the phone: its own form, which can add it to your other TVs and boxes too (share.js guide).
    var addSrc = phoneDoes('guide-add', action('Add guide source…', 'XMLTV format.  .xml and .xml.gz both work.', function () {
      UI.prompt('XMLTV address', 'http://', function (v) { v = v.trim(); if (v && v !== 'http://') { list.push({ url: v, offset: 0 }); persist(p, true); build(); U.toast('Guide source added'); } });
    }));
    addSrc.sid = p.id; out.push(addSrc);
    return out;
  }

  /* Pick a guide channel for a channel.  It opens on the guide channels whose names fit the channel's best, each
     with what it has on now, so most channels take one press; Search by name… finds any other.  next: going
     through several (Assign guide to channels without one), called after one is assigned or skipped, so the next
     channel's choices come up at once. */
  function assignGuide(c, next) {
    if (!Epg.xml) { U.toast('Add a guide source or turn on the full provider guide first'); return; }
    var cur = Store.edits.epgMap[c.k], all = Epg.guideChannels();
    function row(id, name) {
      var ps = PubEpg.sourceOf(id), on = Epg.nowOn(id);
      var where = ps ? I18n.t('public guide, {x}', { x: ps.name + ' ' + id.split(':')[1].slice(0, 2) }) : id;
      return { label: I18n.raw(name), raw: true, current: id === cur, sub: I18n.raw((id === cur ? '✓  ' : '') + (on ? I18n.t('now: {x}', { x: on }) + '   ' : '') + where), action: function () { pick(id, name); } };
    }
    function pick(id, name) {
      var later = Epg.assign(c, id);
      U.toast(later ? I18n.t('{x}: its guide loads in a moment', { x: L.name(c) }) : I18n.t('Guide assigned: {x}', { x: name }));
      Views.refreshLists(true);
      if (next) next();
    }
    function search() {
      UI.prompt('Search guide channels', L.name(c), function (q) {
        var nq = Epg.norm(q), raw = q.toLowerCase().trim();
        var hits = all.filter(function (x) { return Epg.norm(x[1]).indexOf(nq) >= 0 || x[0].toLowerCase().indexOf(raw) >= 0; }).slice(0, 200);
        if (!hits.length) { U.toast(I18n.t('No guide channels match "{x}"', { x: q })); return; }
        UI.menu(I18n.raw(I18n.t('Guide for {x}', { x: L.name(c) })), hits.map(function (x) { return row(x[0], x[1]); }));
      }, 'Part of a name is enough.');
    }
    var best = Epg.rankGuide(L.name(c), all, 30), items = [];
    items.push({ label: 'Search by name…', icon: 'search', sub: best.length ? '' : 'no guide channel has a name like it', action: search });
    if (cur) items.push({ label: 'Remove assignment', sub: I18n.raw(cur), action: function () { Epg.assign(c, ''); Views.refreshLists(true); if (next) next(); } });
    if (next) {
      items.push({ label: 'Skip this channel', action: next });
      items.push({ label: 'No guide for this channel', sub: 'it stops saying "No guide information"', action: function () { L.setNoGuide(c.k, true); relist(); if (next) next(); } });
    }
    if (best.length) items.push({ head: true, label: 'Closest names' });
    best.forEach(function (x) { items.push(row(x.id, x.name)); });
    // The best fit is selected, so OK takes it; the current assignment when there is one.
    if (!cur && best.length) items[items.length - best.length].current = true;
    UI.menu(I18n.raw(I18n.t('Guide for {x}', { x: L.name(c) })), items);
  }
  /* Going through channels with no guide, one after the other: each one's choices (assignGuide) come up when the
     one before is assigned or skipped.  Back leaves at any point; what was assigned stays. */
  function assignRun(list, i) {
    while (i < list.length && (Epg.hasData(list[i]) || Store.edits.epgMap[list[i].k] || L.noGuide(list[i]))) i++;
    if (i >= list.length) { U.toast('That was the last channel without a guide'); build(); return; }
    assignGuide(list[i], function () { assignRun(list, i + 1); });
  }

  /* ---------- channel name editor ---------- */
  function namesPage(p) {
    var n = p.names || (p.names = Names.defaults()), out = [], active = p.id === S().active;
    var inUse = active || L.otherIds().indexOf(p.id) >= 0;          // several playlists on: its channels are in the lists too
    function changed(rebuild) { persist(p); Names.invalidate(); if (inUse) relist(); if (rebuild) build(); else paint(); }
    out.push(toggle('Clean up channel names', 'Your playlist is not changed.  Turn off to see the original names.', function () { return n.enabled; }, function (v) { n.enabled = v; changed(true); }));
    out.push(toggle('Hide channels with nothing on', 'Channels named "Off Air", "Offline" or "No Event Scheduled", empty slots like "PPV 09 |", and events that ended hours ago stay out of the lists until the provider names a new event on them.  Favorites keep theirs.',
      function () { return !!n.hideIdle; }, function (v) { n.hideIdle = v; changed(); }));
    if (!n.enabled) return out.concat([preview(n, active)]);
    out.push(toggle('Clean group names too', 'The rules below also tidy group names: "USA | Sports" becomes "Sports".  Your group prefixes and suffixes (further down) apply either way.', function () { return n.groups; }, function (v) { n.groups = v; changed(); }));
    out.push(head('Default rules, preloaded'));
    out.push(action('Enable recommended defaults', 'Turns on the default rules below.  Your own lists are kept.', function () {
      var d = Names.defaults().rules; n.rules = d; changed(true); U.toast('Recommended defaults on');
    }));
    out.push(action('Turn all default rules off', 'Only your own lists will apply.', function () {
      Names.RULES.forEach(function (r) { n.rules[r.id] = false; }); changed(true);
    }));
    Names.RULES.forEach(function (r) {
      var ex = r.ex.map(function (e) { return '"' + e[0] + '" → "' + e[1] + '"'; }).join(',  ');
      out.push(toggle(r.label, ex + (r.note ? '.  ' + r.note : ''), function () { return n.rules[r.id] != null ? !!n.rules[r.id] : r.on; }, function (v) { n.rules[r.id] = v; changed(); }));
    });
    listSection(out, 'Your prefixes', 'prefix', n.prefixes, changed, 'Removed from the start of a channel name, any capitalisation.  Example: NOW: ');
    listSection(out, 'Your suffixes', 'suffix', n.suffixes, changed, 'Removed from the end of a channel name.  A leading space counts, so " HD" will not touch "WHD".');
    out.push(preview(n, active));
    // Group names: their own lists, for words only groups carry ("USA ", " Channels").
    if (!n.gprefixes) n.gprefixes = [];
    if (!n.gsuffixes) n.gsuffixes = [];
    listSection(out, 'Group prefixes', 'group prefix', n.gprefixes, changed, 'Removed from the start of a group name only.  Example: USA ');
    listSection(out, 'Group suffixes', 'group suffix', n.gsuffixes, changed, 'Removed from the end of a group name only.  Example: " Channels"');
    out.push(groupPreview(n, active));
    return out;
  }
  /* ---------- event channels ---------- */
  function eventsPage(p) {
    var ev = p.events || (p.events = {}), out = [], active = p.id === S().active;
    var inUse = active || L.otherIds().indexOf(p.id) >= 0;          // several playlists on: its channels are in the lists too
    function changed(rebuild) { persist(p); Events.reset(); if (inUse) relist(); if (rebuild) build(); else paint(); }
    out.push(toggle('Read events from channel names', 'For pay-per-view, league passes and one-off games whose name carries the matchup, date and time.  The guide shows the event at its time, with "Starts 7:30 PM" before it.  A real guide for the channel always wins.',
      function () { return ev.on !== false; }, function (v) { ev.on = v; changed(true); }));
    if (ev.on === false) return out;
    out.push(toggle('Short channel names', '"NCAAB 001 | NORTH FLORIDA @ CHARLESTON SOUTHERN (M) | 12.18 11:00 AM" shows as "NCAAB 001"; the game is in the guide line under it.',
      function () { return ev.short !== false; }, function (v) { ev.short = v; changed(); }));
    out.push(toggle('Events by time', 'A group with every event channel that is on now or starts in the next two weeks, soonest first.',
      function () { return ev.group !== false; }, function (v) { ev.group = v; changed(); }));
    var labels = Events.ZONE_LABELS.slice();
    if (active) labels[0] += ' (' + ({ ET: 'US Eastern', CT: 'US Central', MT: 'US Mountain', PT: 'US Pacific', UK: 'UK', CET: 'Central Europe', UTC: 'UTC', local: 'this TV' })[Events.zone()] + ')';
    out.push(choice('Times with no time zone are in', 'Names that say ET, PT or UK are read that way.  This is for the rest.  Shown in this TV\'s own time.',
      Events.ZONE_CHOICES, labels, function () { return ev.tz || 'auto'; }, function (v) { ev.tz = v; changed(true); }));
    if (active) {
      var now = Date.now(), list = L.data.channels.map(function (c) { return { c: c, e: Events.parse(c.n, now) }; }).filter(function (x) { return x.e; });
      out.push(head(list.length ? list.length + ' event channels in this playlist' : 'No event channels found in this playlist'));
      list.filter(function (x) { return x.e.end > now; }).sort(function (a, b) { return a.e.start - b.e.start; }).slice(0, 8).forEach(function (x) {
        out.push(info(Events.when(x.e.start) + '   ' + x.e.title, x.e.short || ''));
      });
    }
    return out;
  }
  function show(e) { return '"' + e.replace(/ /g, '·') + '"'; }    // make meaningful spaces visible
  function listSection(out, title, kind, arr, changed, hint) {
    out.push(head(title + ' (' + arr.length + ')'));
    out.push(action('Add a ' + kind + '…', hint, function () {
      UI.prompt('Add a ' + kind, '', function (v) { if (v.trim()) { arr.push(/prefix/.test(kind) ? v.replace(/^\s+/, '') : v.replace(/\s+$/, '')); changed(true); } }, T('Spaces count.  Shown with · in the list.'));
    }));
    arr.forEach(function (e, i) {
      out.push(action(show(e), '', function () {
        UI.menu(I18n.raw(show(e)), [
          { label: 'Edit…', action: function () { UI.prompt('Edit ' + kind, e, function (v) { if (v.trim()) arr[i] = v; else arr.splice(i, 1); changed(true); }); } },
          { label: 'Delete', action: function () { arr.splice(i, 1); changed(true); } }
        ]);
      }, function () { return 'Edit'; }));
    });
    out.push(action('Paste a comma separated list…', 'Comma separated, for example: US: , UK: , NOW | ', function () {
      UI.prompt(title + ', comma separated', Names.joinList(arr), function (v) { arr.length = 0; Names.parseList(v).forEach(function (x) { arr.push(x); }); changed(true); });
    }));
    if (arr.length) out.push(action('Clear ' + title.toLowerCase(), '', function () { UI.confirm('Clear all ' + title.toLowerCase() + '?', 'Clear', function () { arr.length = 0; changed(true); }); }));
  }
  function groupPreview(cfg, active) {
    var box = U.el('div', 'prev-table');
    box.appendChild(U.el('div', 'opt head', active ? T('Group names with your rules') : T('Group names (switch to this playlist to see its groups)')));
    var gs = active ? L.data.groups.slice(0, 400) : [];
    var changed = gs.filter(function (g) { return Names.cleanGroupWith(cfg, g.name) !== g.name; });
    changed.concat(gs.filter(function (g) { return changed.indexOf(g) < 0; })).slice(0, 8).forEach(function (g) {
      var r = U.el('div'), raw = g.name;
      r.appendChild(U.el('span', 'a', raw));
      r.appendChild(U.el('span', 'b', Names.cleanGroupWith(cfg, raw)));
      box.appendChild(r);
    });
    return { preview: true, el: box };
  }
  function preview(cfg, active) {
    var box = U.el('div', 'prev-table');
    box.appendChild(U.el('div', 'opt head', active ? T('Preview with your channels') : T('Preview (switch to this playlist to see its channels)')));
    var sample = active ? L.sample(14) : [];
    // Prefer names that actually change, so the preview shows the rules working.
    var changed = sample.filter(function (c) { return Names.cleanWith(cfg, c.n) !== c.n; });
    var rest = sample.filter(function (c) { return changed.indexOf(c) < 0; });
    changed.concat(rest).slice(0, 12).forEach(function (c) {
      var r = U.el('div');
      r.appendChild(U.el('span', 'a', c.n));
      r.appendChild(U.el('span', 'b', Names.cleanWith(cfg, c.n)));
      box.appendChild(r);
    });
    return { preview: true, el: box };
  }

  /* ---------- manage groups: one switch per group ---------- */
  /* Group g moved by places within the list it's shown in (Manage groups: the shown or the hidden ones).  The groups
     it passes in that list may have others between them in the real order (hidden ones among shown, your groups and
     a playlist's), so it goes one step at a time (Library.moveGroup) until it is past the group it was dropped on. */
  function moveAmong(g, list, by) {
    var i = list.indexOf(g), j = Math.max(0, Math.min(list.length - 1, i + by));
    if (i < 0 || i === j) return;
    var target = list[j].id, dir = j < i ? -1 : 1;
    function at(id) { var a = L.allGroups(); for (var n = 0; n < a.length; n++) if (a[n].id === id) return n; return -1; }
    for (var step = 0; step < 2000; step++) {
      var a = at(g.id), b = at(target);
      if (a < 0 || b < 0 || (dir < 0 ? a <= b : a >= b)) break;
      L.moveGroup(g.id, dir);
      if (at(g.id) === a) break;            // can't go further (the start of its own playlist's groups, say)
    }
    relist(); build();
  }
  // Manage groups: show all, hide all, then a switch per group, the shown ones first (and draggable on the phone).
  function manageGroups() {
    var out = [], all = L.allGroups();
    function set(g, show) { L.hideGroup(g.id, !show); }
    var shown = all.filter(function (g) { return !Store.edits.hiddenGroups[g.id]; }).length;
    out.push(info('Groups shown', shown + ' of ' + all.length));
    out.push(action('Show all groups', '', function () { L.hideGroups(all.map(function (g) { return g.id; }), false); relist(); build(); U.toast('All groups shown'); }));
    out.push(action('Hide all groups', 'Then switch on just the ones you watch.', function () {
      UI.confirm('Hide all ' + all.length + ' groups?  You can switch them back on here.', 'Hide all', function () { L.hideGroups(all.map(function (g) { return g.id; }), true); relist(); build(); });
    }));
    /* The groups shown first, then the hidden ones, each in their own order: with most groups hidden, the ones you
       watch are together at the top instead of spread among the rest.  A group switched on or off moves to the
       other list when the page is drawn again. */
    var on = all.filter(function (g) { return !Store.edits.hiddenGroups[g.id]; }), off = all.filter(function (g) { return !!Store.edits.hiddenGroups[g.id]; });
    function rows(list) {
      list.forEach(function (g) {
        out.push({ label: I18n.raw(g.name), sub: g.custom ? 'your group' : '',
          value: function () { return Store.edits.hiddenGroups[g.id] ? 'Hidden' : 'Shown'; },
          cycle: function () { set(g, !!Store.edits.hiddenGroups[g.id]); relist(); paint(); },
          // On the phone: a switch, on for shown.
          toggle: true, get: function () { return !Store.edits.hiddenGroups[g.id]; }, set: function (v) { if (v === !!Store.edits.hiddenGroups[g.id]) { set(g, v); relist(); paint(); } },
          // On the phone and in the web editor: dragged up or down by places in this list (op "move").
          move: function (by) { moveAmong(g, list, by); } });
      });
    }
    var tip = info('OK shows or hides a group.  Hold OK on one to move it.', ''); tip.phoneLabel = 'Switch a group on or off.  Drag ≡ to move it.';
    out.push(tip);
    if (on.length) { out.push(head('Shown (' + on.length + ')')); rows(on); }
    if (off.length) { out.push(head('Hidden (' + off.length + ')')); rows(off); }
    return out;
  }

  /* Quick menu buttons (Settings > Remote and buttons): each one on or off, in the order they show when you press OK
     in fullscreen.  Hold OK on one (or drag ≡ on the phone) moves it, so the one you use most can come first
     (discussion #36: Stream info, last). */
  function quickButtons() {
    var out = [], off = S().qpHidden || (S().qpHidden = {}), order = Views.qpOrder();
    var name = {}; Views.QP_BUTTONS.forEach(function (b) { name[b[0]] = b[1]; });
    // A box records to its own storage, so Record needs no USB drive there (two literal texts each, so both are translated).
    var tip = info(onBox() ? T('OK turns a button on or off.  Hold OK on one to move it.  Buttons only appear when they apply: Audio needs two or more tracks.') : T('OK turns a button on or off.  Hold OK on one to move it.  Buttons only appear when they apply: Audio needs two or more tracks, Record a USB drive or share.'), '');
    tip.phoneLabel = onBox() ? T('Switch a button on or off.  Drag ≡ to move it.  Buttons only appear when they apply: Audio needs two or more tracks.') : T('Switch a button on or off.  Drag ≡ to move it.  Buttons only appear when they apply: Audio needs two or more tracks, Record a USB drive or share.');
    out.push(tip);
    out.push(head('In this order'));
    order.forEach(function (id, i) {
      var it = toggle(name[id], '', function () { return !off[id]; }, function (v) { if (v) delete off[id]; else off[id] = 1; save(); });
      it.move = function (by) {
        var o = Views.qpOrder(), a = o.indexOf(id), b = Math.max(0, Math.min(o.length - 1, a + by));
        if (a < 0 || a === b) return;
        o.splice(b, 0, o.splice(a, 1)[0]); S().qpOrder = o; save(); build();
      };
      out.push(it);
    });
    out.push(action('Reset to default', 'Every button on, in the usual order.', function () { UI.confirm('Put the quick menu buttons back as they came?', 'Reset', function () { S().qpOrder = []; S().qpHidden = {}; save(); build(); U.toast('Quick menu buttons in the usual order'); }); }));
    return out;
  }

  /* ---------- rename groups: a name of your own for any group ---------- */
  /* Rename groups (Settings > Channels and groups): every group, the shown ones first.  OK asks for the new name (the
     phone types it); an empty name goes back to the provider's.  A renamed provider group says what the provider
     calls it, so it can be found again.  Favorites keeps its name (it's translated). */
  function renamePage() {
    var out = [], gs = L.allGroups().filter(function (g) { return g.id !== L.FAV; });
    var renamed = gs.filter(function (g) { return !L.isCustom(g.id) && L.providerName(g.id) && L.groupName(g.id) !== L.providerName(g.id); }).length;
    out.push(info('Renamed', renamed + ' of ' + gs.length));
    out.push(info('OK on a group to type its new name.  Leave the name empty to go back to the provider\'s.', ''));
    function rows(list) {
      list.forEach(function (g) {
        var own = function () { return L.isCustom(g.id) ? '' : L.providerName(g.id); };
        out.push(action(I18n.raw(L.groupName(g.id)), L.isCustom(g.id) ? 'your group' : (L.groupName(g.id) !== own() ? 'renamed, the provider calls it ' + own() : ''), function () {
          UI.prompt(T('New name for {x}', { x: L.groupName(g.id) }), L.groupName(g.id), function (n) {
            n = String(n || '').trim();
            if (L.isCustom(g.id) && !n) return;
            L.setGroupName(g.id, n === own() ? '' : n.slice(0, 80));
            relist(); build();
            U.toast(n ? 'Renamed to ' + n : 'Back to ' + own());
          }, L.isCustom(g.id) ? T('Typing is easier from the phone app.') : T('Empty goes back to "{x}".  Typing is easier from the phone app.', { x: own() }));
        }, function () { return '›'; }));
      });
    }
    var shown = gs.filter(function (g) { return !g.hidden; }), hidden = gs.filter(function (g) { return g.hidden; });
    if (shown.length) { out.push(head('Shown (' + shown.length + ')')); rows(shown); }
    if (hidden.length) { out.push(head('Hidden (' + hidden.length + ')')); rows(hidden); }
    return out;
  }

  /* ---------- each group's channel order ---------- */
  /* Sort each group (Settings > Channels and groups): the order of the channels in each shown group, the same as Hold
     OK on a group > Sort channels on the TV.  Next event first suits sports and PPV groups.  "As in Settings" follows
     Channel order above; a group whose channels you moved by hand says so and keeps that until it's changed here. */
  function groupSortPage() {
    var out = [], gs = L.allGroups().filter(function (g) { return !g.hidden && g.id !== L.FAV; });
    var vals = ['', 'event', 'provider', 'az', 'za', 'number'], labels = ['As in Settings', 'Next event first', 'Provider order', 'A to Z', 'Z to A', 'Channel number'];
    out.push(info('Next event first puts what\'s on now first, then what starts soonest, and channels with nothing on last: for sports and PPV groups.', ''));
    out.push(head('Shown groups (' + gs.length + ')'));
    gs.forEach(function (g) {
      var mine = L.sortOf(g.id) === 'custom';
      out.push(choice(I18n.raw(L.groupName(g.id)), mine ? 'Your own order now (channels you moved)' : '', mine ? vals.concat('custom') : vals, mine ? labels.concat('Your order') : labels,
        function () { return L.sortOf(g.id); }, function (v) { L.setSort(g.id, v); relist(); build(); }));
    });
    return out;
  }

  /* ---------- merge groups: tick several, then show them as one ---------- */
  var mergePick = {};                         // the groups ticked on the Merge groups page, by id
  /* Merge groups (Settings > Channels and groups): tick provider groups, then merge them into a new group (the first
     one ticked, given the new name), into one of them, or into another group of the same playlist.  The groups
     merged now are listed first, each with Split.  Your own groups aren't merged (they hold channels you picked). */
  function mergePage() {
    var out = [], prov = L.allGroups().filter(function (g) { return !L.isCustom(g.id); });
    var free = prov.filter(function (g) { return !L.mergedInto(g.id); });
    Object.keys(mergePick).forEach(function (id) { if (!free.some(function (g) { return g.id === id; })) delete mergePick[id]; });
    var ticked = free.filter(function (g) { return mergePick[g.id]; });
    var nameOf = function (g) { return L.groupName(g.id); };
    var targets = prov.filter(function (g) { return L.mergedFrom(g.id).length; });
    if (targets.length) {
      out.push(head('Merged now'));
      targets.forEach(function (t) {
        out.push(action('Split ' + nameOf(t), 'Holds ' + L.mergedFrom(t.id).map(function (id) { return L.groupName(id); }).join(', ') + '.  Split puts them back as they were.', function () {
          // Back as they were, the provider's name too (a merge into a new group named it).
          var was = nameOf(t); L.splitGroup(t.id); L.setGroupName(t.id, ''); relist(); build(); U.toast(was + ' split');
        }));
      });
    }
    out.push(head('Merge the ticked groups (' + ticked.length + ')'));
    if (!ticked.length) out.push(info('Tick the groups to merge below, then choose here where they go.', ''));
    else {
      out.push(action('Into a new group…', 'Name it, and the ticked groups show as that one group.', function () {
        UI.prompt('Name for the merged group', '', function (n) { if (n && n.trim()) mergeTicked(ticked[0], ticked, n.trim()); }, T('Typing is easier from the phone app.'));
      }));
      if (ticked.length > 1) out.push(action('Into one of them…', 'Pick which ticked group the others go into.', function () {
        UI.menu('Merge into', ticked.map(function (g) { return { label: I18n.raw(nameOf(g)), action: function () { mergeTicked(g, ticked, ''); } }; }));
      }));
      out.push(action('Into another group…', 'Pick a group that isn\'t ticked; the ticked ones go into it.', function () {
        var p0 = ticked[0].p || '';
        var others = free.filter(function (g) { return !mergePick[g.id] && (g.p || '') === p0; });
        UI.menu('Merge into', others.map(function (g) { return { label: I18n.raw(nameOf(g)), sub: g.hidden ? 'hidden' : '', action: function () { mergeTicked(g, ticked, ''); } }; }));
      }));
      out.push(action('Clear the ticks', '', function () { mergePick = {}; build(); }));
    }
    var shown = free.filter(function (g) { return !g.hidden; }), hidden = free.filter(function (g) { return g.hidden; });
    out.push(head('Groups'));
    shown.concat(hidden).forEach(function (g) {
      var on = function () { return !!mergePick[g.id]; }, set = function (v) { if (v) mergePick[g.id] = 1; else delete mergePick[g.id]; build(); };
      out.push({ label: I18n.raw(nameOf(g)), sub: g.hidden ? 'hidden' : '', toggle: true, get: on, set: set,
        value: function () { return on() ? 'Ticked' : ''; }, cycle: function () { set(!on()); } });
    });
    return out;
  }
  /* The ticked groups merged into target (a ticked one or not), which takes the new name when given.  Only groups of
     one playlist go together.  A hidden target is shown again when any shown group went into it. */
  function mergeTicked(target, ticked, name) {
    var p0 = target.p || '';
    if (ticked.some(function (g) { return (g.p || '') !== p0; })) { U.toast('Groups from different playlists can\'t be merged', 5000); return; }
    var n = L.mergeGroups(target.id, ticked.map(function (g) { return g.id; }).filter(function (id) { return id !== target.id; }));
    if (name) L.setGroupName(target.id, name);
    if (target.hidden && ticked.some(function (g) { return !g.hidden; })) L.hideGroup(target.id, false);
    mergePick = {}; relist(); build();
    U.toast(n + (n === 1 ? ' group' : ' groups') + ' merged into ' + L.groupName(target.id));
  }

  /* ---------- channels and groups ---------- */
  function groups() {
    var s = S(), out = [], hid = L.hiddenItems();
    function apply() { Store.saveSettings(); relist(); build(); }
    out.push(head('Groups'));
    out.push(page('Manage groups', 'Show or hide each group in one list.  ' + hid.groups.length + ' hidden now.', 'Manage groups', manageGroups));
    out.push(page('Sort each group', 'The order of the channels in each group, Next event first for sports and PPV included.', 'Sort each group', groupSortPage));
    out.push(page('Rename groups', 'Give any group a name of your own, typed on the TV or the phone.', 'Rename groups', renamePage));
    var merged = L.allGroups().filter(function (g) { return L.mergedFrom(g.id).length; }).length;
    out.push(page('Merge groups', 'Tick several groups and show them as one: in a new group, one of them or another group.' + (merged ? '  ' + merged + ' merged now.' : ''), 'Merge groups', mergePage));
    out.push(toggle('Show hidden items in lists', 'Hidden groups and channels appear dimmed so you can unhide them from their menu.', function () { return s.showHidden; }, function (v) { s.showHidden = v; apply(); }));
    out.push(head('Sorting'));
    out.push(choice('Channel order', 'For provider groups and All channels.  Your own groups keep the order you set.', ['playlist', 'number', 'name', 'watch'], ['Playlist order', 'Channel number', 'Name', 'Most watched'], function () { return s.sortChannels; }, function (v) { s.sortChannels = v; apply(); }));
    out.push(choice('Group order', 'Groups you moved by hand stay where you put them.', ['playlist', 'name'], ['Playlist order', 'Name'], function () { return s.sortGroups; }, function (v) { s.sortGroups = v; apply(); }));
    out.push(toggle('Your groups first', 'Favorites and your groups above the provider groups.', function () { return s.favFirst; }, function (v) { s.favFirst = v; apply(); }));
    function inList() {
      var out = [];
      out.push(toggle('Show All channels', '', function () { return s.showAll; }, function (v) { s.showAll = v; apply(); }));
      out.push(toggle('Show Recent channels', '', function () { return s.showRecent; }, function (v) { s.showRecent = v; apply(); }));
      out.push(choice('Recent channels kept', '', [10, 20, 30, 50], ['10', '20', '30', '50'], function () { return +s.recentCount; }, function (v) { s.recentCount = v; save(); }));
      out.push(action('Clear recent channels', 'Pinned ones stay.', function () { L.clearRecent(); relist(); U.toast(T('Recent channels cleared')); }));
      out.push(toggle('Show Favorites group', '', function () { return s.showFav !== false; }, function (v) { s.showFav = v; apply(); }));
      out.push(toggle('Show Movies on now', 'A group of the movies on now, most left first, then the ones starting within the hour.  Needs a TMDB token, or TheTVDB under Movies: details from (Settings > Movies and shows).',
        function () { return s.moviesGroup !== false; }, function (v) { s.moviesGroup = v; apply(); if (typeof Movies !== 'undefined') Movies.poke(); }));
      if (Events.onAny()) out.push(toggle('Show Events by time', 'The group of event channels on now or starting in the next two weeks, soonest first.  The same switch as in Event channels.',
        // Several playlists on: the same switch for each of them (each playlist's Event channels page has its own).
        function () { return Events.groupOnAny(); }, function (v) { Store.loaded().forEach(function (p) { p.events = Object.assign({}, p.events, { group: v }); Store.upsertPlaylist(p); }); Events.reset(); apply(); }));
      out.push(choice('Recently added channels', 'A group of channels that are new in your playlist since it last loaded, newest first, with a NEW tag in the lists.', [0, 3, 7, 14], ['Off', '3 days', '7 days', '14 days'], function () { return s.newDays == null ? 7 : +s.newDays; }, function (v) { s.newDays = v; L.dirty(); apply(); }));
      out.push(choice('Groups your provider adds later', 'Hide keeps a tidy list tidy after "Hide all groups".', ['show', 'hide'], ['Show them', 'Hide them'], function () { return s.newGroups === 'hide' ? 'hide' : 'show'; }, function (v) { s.newGroups = v; save(); }));
      out.push(toggle('All channels includes hidden groups', 'Channels from groups you hid still appear in All channels.', function () { return !!s.allHidden; }, function (v) { s.allHidden = v; apply(); }));
      return out;
    }
    out.push(page('Groups in the list', 'All channels, Recent, Favorites, Movies on now, events by time and new channels: which show, and how.', 'Groups in the list', inList));
    // Radio stations (radio.js, discussion #621): their own screen in the side menu, or in the lists like any channel.
    out.push(toggle('Radio stations in their own screen', 'Your playlist\'s radio stations (marked as radio, web radio links, and groups named Radio) are listed under Radio in the side menu, not in the channel lists and the guide.' + (L.radioCount ? '  ' + T('{n} stations now.', { n: L.radioCount }) : ''),
      function () { return s.radioApart !== false; }, function (v) { s.radioApart = v; apply(); Views.buildTabs(); }));
    out.push(link('My teams', 'Your teams, their scores while you watch, alerts and the My teams group: Settings > Sports.', 'sports', function () { var n = Teams.followed().length; return n ? n + ' ›' : '›'; }));
    out.push(page('Event channels', 'Pay-per-view and league pass channels whose names carry the game and its time: read into the guide.', 'Event channels', function () { return eventsPage(Store.playlist); }, function () { var ev = Store.playlist.events; return ev && ev.on === false ? 'Off' : 'On'; }));
    out.push(action('Reset watch time', 'Clears the "Most watched" statistics.', function () { UI.confirm('Reset watch time for every channel?', 'Reset', function () { Store.edits.watch = {}; Store.saveEdits(); relist(); U.toast('Watch time reset'); }); }));
    // Lists that can run to hundreds of rows (your groups, what's hidden) are pages of their own, so this
    // page stays short enough to scroll past them, on the TV and in the phone app.
    out.push(head('Your groups'));
    out.push(action('New group…', 'Then hold OK on any channel and choose Copy to group.', function () {
      UI.prompt('Name the new group', '', function (n) { if (n.trim()) { L.createGroup(n); relist(); build(); } });
    }));
    out.push(page('Your groups', 'Rename, move, empty or delete them.', 'Your groups', yourGroups, function () { return L.customGroups().length + ' ›'; }));
    out.push(head('Hidden'));
    out.push(page('Hidden groups', hid.groups.length ? 'Restore them one by one, or all at once.' : 'None hidden.', 'Hidden groups', hiddenGroupsPage, function () { return L.hiddenItems().groups.length + ' ›'; }));
    out.push(page('Hidden channels', hid.channels.length ? 'Restore them one by one, or all at once.' : 'None hidden.', 'Hidden channels', hiddenChannelsPage, function () { return L.hiddenItems().channels.length + ' ›'; }));
    // Hiding channels by what's on them or what they are: Channel and group names, and Parental controls.
    out = out.concat(also('names', ['Hide channels with nothing on']), also('parental', ['Hide adult channels']));
    tidyRows(out);
    out.push(head('Channels screen'));
    channelsScreen(out);
    out.push(head('Reset'));
    out.push(page('Reset this playlist\'s edits', 'One kind at a time, or everything.', 'Reset', resetPage));
    return out;
  }

  /* Settings > Channels and groups > Reset: each kind of edit on its own (Store.resetPart), and everything
     (Store.resetEdits), which says plainly that Favorites and watch progress go too. */
  function resetPage() {
    var out = [];
    function part(label, sub, ask, key) {
      out.push(action(label, sub, function () {
        UI.confirm(ask, 'Reset', function () { Store.resetPart(key); relist(); build(); U.toast('Reset'); });
      }));
    }
    part('Reset guide assignments', 'Guide channels you chose by hand, and channels set to no guide.', 'Clear the guide channels you chose by hand?', 'guide');
    part('Reset renames and logos', 'Channel and group names you changed, and logos you set.', 'Clear your renames and logos?', 'names');
    part('Reset hidden channels and groups', 'Everything you or your clean-up rules hid.  The rules themselves stay.', 'Show every hidden channel and group again?', 'hidden');
    part('Reset your groups and order', 'Groups you made, channels moved or copied, merged groups and your sort orders.  Favorites stays.', 'Clear your groups and orders?', 'groups');
    out.push(action('Reset everything', 'All of the above, and also Favorites, Recent, watch history, movie and show progress, My List, reminders and blocked channels, for every profile.', function () {
      UI.confirm('Clear every edit for this playlist, including Favorites and watch progress?', 'Reset everything', function () { Store.resetEdits(); relist(); build(); });
    }));
    return out;
  }

  function yourGroups() {
    var out = [];
    out.push(action('New group…', 'Then hold OK on any channel and choose Copy to group.', function () {
      UI.prompt('Name the new group', '', function (n) { if (n.trim()) { L.createGroup(n); relist(); build(); } });
    }));
    L.customGroups().forEach(function (g) {
      out.push(action(I18n.raw(g.name), g.items.length + ' channels', function () {
        UI.menu(I18n.raw(g.name), [
          g.id !== L.FAV && { label: 'Rename…', action: function () { UI.prompt('Rename group', g.name, function (n) { L.renameGroup(g.id, n); relist(); build(); }); } },
          { label: 'Move up', action: function () { L.moveGroup(g.id, -1); relist(); build(); } },
          { label: 'Move down', action: function () { L.moveGroup(g.id, 1); relist(); build(); } },
          { label: 'Empty this group', action: function () { g.items = []; Store.saveEdits(); relist(); build(); } },
          g.id !== L.FAV && { label: 'Delete group', action: function () { UI.confirm('Delete ' + g.name + '?', 'Delete', function () { L.deleteGroup(g.id); relist(); build(); }); } }
        ]);
      }, function () { return Store.edits.hiddenGroups[g.id] ? 'hidden' : ''; }));
    });
    return out;
  }
  function hiddenGroupsPage() {
    var out = [], hid = L.hiddenItems();
    if (!hid.groups.length) return [info('No hidden groups', '')];
    out.push(action('Restore all groups', hid.groups.length + ' hidden', function () { hid.groups.forEach(function (g) { L.hideGroup(g.id, false); }); relist(); build(); }));
    out.push(head('Hidden groups'));
    hid.groups.forEach(function (g) { out.push(action(I18n.raw(g.name), '', function () { L.hideGroup(g.id, false); U.toast(g.name + ' restored'); relist(); build(); }, function () { return 'Restore'; })); });
    return out;
  }
  function hiddenChannelsPage() {
    var out = [], hid = L.hiddenItems();
    if (!hid.channels.length) return [info('No hidden channels', '')];
    out.push(action('Restore all channels', hid.channels.length + ' hidden', function () { hid.channels.forEach(function (c) { L.hideChannel(c.k, false); }); relist(); build(); }));
    out.push(head('Hidden channels'));
    hid.channels.forEach(function (c) { out.push(action(I18n.raw(L.name(c)), I18n.raw(L.groupName(c.g)), function () { L.hideChannel(c.k, false); U.toast(L.name(c) + ' restored'); relist(); build(); }, function () { return 'Restore'; })); });
    return out;
  }
  /* The set-up tour's clean-up steps, one at a time, any time (they were only in the tour): each opens that
     step and its summary, and Apply hides only what that step says.  On the phone each is a page. */
  var TIDY = [['countries', 'Keep the countries you watch', 'Hide the groups of countries you never watch.'],
    ['feeds', 'East or West feeds', 'Channels that come twice, on East and West time: keep the one you watch.'],
    ['locals', 'Your local channels', 'Keep your city\'s stations, together in one Local channels group.'],
    ['clutter', 'Clear the clutter', 'Divider and empty groups, extra copies of the same channel, groups with words you pick.']];
  function tidyRows(out) {
    var p = Store.playlist;
    out.push(head('Tidy up'));
    TIDY.forEach(function (t) {
      var it = action(t[1], t[2], function () { Tour.open({ from: 'settings', pl: p.id, only: t[0] }); }, function () { return '›'; });
      it.phonePage = { title: t[1], live: true, fn: function () { return Tour.phoneRows(p.id, t[0]); } };
      out.push(it);
    });
  }

  /* ---------- My teams (app/js/teams.js) ---------- */
  /* Sports (app/js/teams.js, sports.js, sportslive.js): your teams first, then what shows while you watch,
     then the My teams group in the guide, then the Sports screen.  Its own section so it's easy to find on the
     TV, the phone and the web editor (it used to be a page inside Channels and groups). */
  function teamsPage() {
    var s = S(), out = [], lgs = Teams.leagues(), mine = Teams.followed();
    function apply() { Teams.dirty(); Store.saveSettings(); relist(); paint(); }
    out.push(head('Your teams'));
    if (!lgs.length) out.push(info('No NFL, NBA, NHL, MLB, WNBA, MLS, college football or college basketball channels found in this playlist.', ''));
    // Formula 1 followed: which sessions count (teams.js wanted).
    if (Teams.F1 && Teams.follows(Teams.F1)) out.push(choice('Formula 1 sessions', 'Which sessions of a race weekend go to My teams, with reminders when they\'re on.', ['race', 'qual', 'all'], ['The race only', 'Qualifying, sprints and the race', 'Every session'],
      function () { return /^(race|qual|all)$/.test(s.f1Sessions || '') ? s.f1Sessions : 'qual'; }, function (v) { s.f1Sessions = v; apply(); if (s.teamsRemind) Watch.scan(true); }));
    lgs.forEach(function (lg) {
      if (lg.id === 'mls') return;                 // under Soccer (soccerPage)
      var n = Teams.inLeague(lg.id).filter(function (x) { return Teams.follows(x.id); }).length;
      // Soccer: the clubs by league, the national teams by region and MLS, a page each (discussion #581).
      if (lg.id === 'soccer') {
        n += Teams.inLeague('nations').concat(Teams.inLeague('mls')).filter(function (x) { return Teams.follows(x.id); }).length;
        out.push(page(lg.name, T('Europe\'s clubs, the national teams and MLS'), lg.name, soccerPage, function () { return n ? n + ' followed ›' : '›'; }));
        // The TV's language decides whether to offer the switch.  A phone in another language needs the same row numbers for queued changes.
        if (I18n.own() === 'en') out.push(toggle('Show Football instead of Soccer', '',
          function () { return s.useFootball; }, function (v) { s.useFootball = v; findIx = null; I18n.within('en', function () { save(true); }); }));
        return;
      }
      out.push(page(lg.name, lg.own ? lg.own + ' teams have their own channel' : 'Games only, no team channels', I18n.raw(I18n.t('{x} teams', { x: I18n.t(lg.name) })), function () { return leaguePage(lg.id); },
        function () { return n ? n + ' followed ›' : '›'; }));
    });
    mine.concat(Teams.missingClubs()).forEach(function (x) {
      var name = x.name || Teams.soccerText(T('Soccer club #{x}', { x: x.eid }));
      var sub = x.league ? I18n.t(Teams.placeOf(x)) + (Teams.hasChannel(x.id) ? '' : '   ·   no channel of its own here, games only') : T("Not in this season's lists");
      out.push(action(I18n.raw(name), sub, function () {
        Teams.follow(x.id, false); U.toast('Stopped following the ' + name); relist(); build();
      }, function () { return 'Unfollow'; }));
    });
    out.push(info(Teams.soccerText(T('The main North American leagues (NFL, NBA, NHL, MLB, WNBA and MLS), college football (the FBS schools), men\'s college basketball (those schools and the main Division I ones without FBS football), cricket (the national sides, men\'s and women\'s, and the big T20 leagues\' teams), Formula 1, and soccer (the clubs of Europe\'s big leagues and cups, and the national teams).  Other college sports, women\'s college games, junior and minor league teams, and other leagues aren\'t in it yet.')), ''));
    out.push(head('While you watch'));
    out = out.concat(also('notices', ['My teams\' scores while watching']));
    if (s.sportsBar !== false) out.push(choice('Where the scores go', 'The corner of the screen.  Pick one your channels\' own logos and scores don\'t use.', ['tl', 'tr', 'bl', 'br'], ['Top left', 'Top right', 'Bottom left', 'Bottom right'],
      function () { return /^(tl|tr|bl|br)$/.test(s.sportsBarAt || '') ? s.sportsBarAt : 'tr'; }, function (v) { s.sportsBarAt = v; Store.saveSettings(); paint(); }));
    out = out.concat(also('notices', ['Alerts for my teams']));
    if (mine.length) out.push(page('Each team', 'Its score in the corner, alerts, reminders, or no scores at all', 'Each team', function () { return eachTeam(mine); }));
    out.push(head('In the guide'));
    out.push(toggle('Show the My teams group', 'Near the top of the guide: their games on now at the top, then the ones starting within the time below.  A team\'s own channel is there while it shows a game.',
      function () { return s.teamsGroup !== false; }, function (v) { s.teamsGroup = v; apply(); }));
    out.push(choice('Games starting within', 'How soon a game has to start to be in the group.', [3, 6, 12, 24], ['3 hours', '6 hours', '12 hours', '24 hours'],
      function () { return +s.teamsAhead || 6; }, function (v) { s.teamsAhead = v; apply(); }));
    out.push(toggle('Remind me before their games', 'Like the watchlist: how far ahead it looks, and a reminder or just a message, are set in Settings > Reminders and watchlist > Watchlist.',
      function () { return !!s.teamsRemind; }, function (v) {
        s.teamsRemind = v;
        if (!v) { Store.edits.reminders = Store.edits.reminders.filter(function (r) { return !/^team:/.test(r.w || ''); }); Store.saveEdits(); }
        Store.saveSettings(); if (v) Watch.scan(false); paint();
      }));
    // The sports guides, from Guide > Public guide fill-in: more days of sports networks' and teams' games.
    out = out.concat(also('guide', ['Sports guides']));
    out.push(head('Sports screen'));
    // The leagues and rows on Sports from here too, for a remote without the Blue button (issue #546).
    if (typeof SportsHub !== 'undefined' && SportsHub.leagues) out.push(tvOnly(action('Rows and leagues', 'Which leagues Sports shows, and the order of its rows.  On Sports itself: Blue, or Hold OK on a game.', function () { SportsHub.leagues(); })));
    out.push(toggle('Sports in the menu', 'Today\'s sports, with scores from ESPN and the Alpine skiing schedule from FIS.  See which of your channels show them.  Blue (or Hold OK on a game) picks the leagues.',
      function () { return s.sportsTab !== false; }, function (v) { s.sportsTab = v; Store.saveSettings(); Views.buildTabs(); paint(); }));
    return out;
  }
  /* Each followed team on its own page, every switch for it in one place: its games in the corner while you watch
     (sportsBarOff), the close-game question (sportsCloseOff), the final score (sportsFinalOff), reminders before its
     games (teamsRemindOff) and Hide scores (Sports.hideTeam).  The lists hold the teams turned off, so a team followed
     later has everything on.  A switch shows only while its setting for every team is on. */
  function eachTeam(mine) {
    var s = S();
    function off(key, id) { return (s[key] || []).indexOf(id) >= 0; }
    function setOff(key, id, v) {
      var l = (s[key] || []).filter(function (x) { return x !== id; });
      if (v) l.push(id);
      s[key] = l; Store.saveSettings(); paint();
      if (key === 'sportsBarOff' && typeof SportsLive !== 'undefined') SportsLive.refresh();
      if (key === 'teamsRemindOff') { if (v) { Store.edits.reminders = (Store.edits.reminders || []).filter(function (r) { return r.w !== 'team:' + id; }); Store.saveEdits(); } else Watch.scan(true); }
    }
    // The switches a team has now (settings keys): each only while its setting for every team is on.
    function keys() {
      var l = [];
      if (s.sportsBar !== false) l.push('sportsBarOff');
      if (s.sportsAlerts !== false) l.push('sportsCloseOff', 'sportsFinalOff');
      if (s.teamsRemind) l.push('teamsRemindOff');
      return l;
    }
    function summary(t) {
      if (Sports.hidesTeam(t.id)) return T('Scores hidden');
      var l = keys(), on = l.filter(function (k) { return !off(k, t.id); }).length;
      return l.length ? T('{x} of {y} on', { x: on, y: l.length }) : '';
    }
    // One team's page: its switches, then Hide scores.
    function teamPage(t) {
      var k = keys(), rows = [info(Teams.placeOf(t), '')];
      function get(key) { return function () { return !off(key, t.id); }; }
      function set(key) { return function (v) { setOff(key, t.id, !v); }; }
      if (k.indexOf('sportsBarOff') >= 0) rows.push(toggle('Score in the corner', 'While you watch another channel full screen.', get('sportsBarOff'), set('sportsBarOff')));
      if (k.indexOf('sportsCloseOff') >= 0) rows.push(toggle('Close-game alerts', 'Near the end of a close game, asks whether to switch to it.', get('sportsCloseOff'), set('sportsCloseOff')));
      if (k.indexOf('sportsFinalOff') >= 0) rows.push(toggle('Final score', 'Says the final score when the game ends.', get('sportsFinalOff'), set('sportsFinalOff')));
      if (k.indexOf('teamsRemindOff') >= 0) rows.push(toggle('Reminders before its games', 'How far ahead, and a reminder or a message: Settings > Reminders and watchlist > Watchlist.', get('teamsRemindOff'), set('teamsRemindOff')));
      rows.push(toggle('Hide scores', 'No scores for this team anywhere (Sports, the corner, alerts) until you show them: for a game you\'ll watch later.  On a game\'s page, Show the score shows that one.',
        function () { return Sports.hidesTeam(t.id); }, function (v) { Sports.hideTeam(t.id, v); paint(); }));
      return rows;
    }
    return [info('Every switch for one team.  Turning one off leaves the others, and your other teams, as they are.', '')].concat(mine.map(function (t) {
      return page(I18n.raw(t.name), I18n.raw(summary(t)), I18n.raw(t.name), function () { return teamPage(t); });
    }));
  }
  /* Soccer (discussion #581): National teams (a page per region), then a page per league of clubs.  A club followed
     once has all its games: its league, its country's cups and Europe's. */
  function soccerPage() {
    function count(list) { var n = list.filter(function (x) { return Teams.follows(x.id); }).length; return function () { return n ? n + ' followed ›' : '›'; }; }
    var out = [info('Follow a club once for all its games: its league, its country\'s cups and Europe\'s cups.', '')];
    out.push(page('National teams', 'By region, and the women\'s national teams', 'National teams', function () {
      return Teams.NATION_ZONES.map(function (z) {
        return page(z[1], '', z[1], function () { return teamList(Teams.inGroup('nations', z[0])); }, count(Teams.inGroup('nations', z[0])));
      });
    }, count(Teams.inLeague('nations'))));
    Teams.SOCCER_COMPS.forEach(function (c) {
      out.push(page(c[1], '', c[1], function () { return teamList(Teams.inGroup('soccer', c[0])); }, count(Teams.inGroup('soccer', c[0]))));
    });
    // MLS here too, whatever the playlist's channels (its own ids, mls:atl, as before).
    out.push(page('MLS', '', 'MLS', function () { return leaguePage('mls'); }, count(Teams.inLeague('mls'))));
    return out;
  }
  function leaguePage(lg) { return teamList(Teams.inLeague(lg)); }
  // A list of teams to tick, by name.
  function teamList(list) {
    var out = [];
    out.push(info('Tick the teams you follow.  Teams with their own channel in this playlist say so.', ''));
    list.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (x) {
      out.push(toggle(I18n.raw(x.name), Teams.hasChannel(x.id) ? 'Has its own channel' : '', function () { return Teams.follows(x.id); }, function (v) {
        Teams.follow(x.id, v); relist();
        if (v && Store.settings.teamsRemind) Watch.scan(true);
        paint();
      }));
    });
    return out;
  }
  // Straight to My teams (the My teams group's menu).
  function openTeams() {
    Views.switchTab('settings');
    if (Views.tab !== 'settings') return;
    section('sports');
  }

  /* ---------- the guide: how it's built, then the playlist in use's guide settings ---------- */
  function guide() {
    var s = S(), p = Store.playlist, out = [];
    out.push(head('How your guide is built, in this order'));
    out.push(info('1.  Your provider\'s guide.', ''));
    out.push(info('2.  Your own guide sources, the first one first.  They fill the channels your provider\'s guide leaves empty, and take over one it has only where their programmes agree.', ''));
    out.push(info('3.  Public fill-in, only for channels nothing else covers: epg.pw, iptv-epg.org, epgshare01, and the Pluto TV, Samsung TV Plus, Plex and Roku guides from i.mjh.nz for their channels.', ''));
    out.push(info('4.  Matching: each channel is linked to a guide channel by its guide id, then its name.  A wrong one: Hold OK > Assign guide.', ''));
    out.push(info('A channel that will never have a guide (a radio stream, a camera, an event slot): Hold OK > No guide for this channel.  It drops out of matching and stops saying "No guide information".  The web editor\'s Guide page does many at once (Ignore).', ''));
    out.push(head(I18n.raw(p.name ? I18n.t('Guide for {x}', { x: p.name }) : I18n.t('Guide for this playlist'))));
    out = out.concat(guideRows(p));
    // Several playlists on: each other one's guide, a page each (the same rows as on its own page).
    Store.others().filter(function (q) { return L.otherIds().indexOf(q.id) >= 0; }).forEach(function (q, i) {
      if (!i) out.push(head('The other playlists\' guides'));
      out.push(page(I18n.raw(I18n.t('Guide for {x}', { x: q.name || I18n.t('playlist') })), (q.type === 'xtream' ? { short: 'Per channel', xmltv: 'Full XMLTV file', off: 'Provider guide off' } : { xmltv: 'From playlist', off: 'Provider guide off' })[q.providerEpg] + ', ' + (q.epgSources || []).length + ' source(s), public fill-in ' + (PubEpg.conf(q).on ? 'on' : 'off'),
        'Guide: ' + (q.name || 'playlist'), function () { return guideRows(q); }));
    });
    out.push(head('How it looks'));
    out.push(choice('OK on a channel in the Guide', 'Preview first: the first OK plays it in the corner window, the second goes fullscreen.',
      ['preview', 'full'], ['Preview first, then fullscreen', 'Fullscreen right away'], function () { return s.guideOk === 'full' ? 'full' : 'preview'; }, function (v) { s.guideOk = v; save(); }));
    out.push(choice('Guide row size', 'A little taller rows with bigger channel names and titles, for smaller TVs or reading from across the room.  One channel fewer fits at once.', ['m', 'l', 'xl'], ['Normal', 'Bigger', 'Biggest'],
      function () { return s.guideRows || 'm'; }, function (v) { s.guideRows = v; Views.applyLook(); if (window.Guide && Guide.resize) Guide.resize(); save(); }));
    // How much time across (views.js Guide span): fewer hours give each programme more room for its title.
    out.push(choice('Guide time shown', 'How many hours fit across the guide.  Fewer give each programme more room for its name; more show further ahead.  Holding ◀ or ▶ moves a day at a time after a couple of seconds.', [1.5, 2, 2.5, 3, 4], ['1½ hours', '2 hours', '2½ hours', '3 hours', '4 hours'],
      function () { return +s.guideSpan || 2.5; }, function (v) { s.guideSpan = v; save(); if (window.Guide && Guide.resize) Guide.resize(); }));
    out.push(toggle('Two-line programmes', 'Shows each programme\'s time under its title in the grid.', function () { return s.guideLines !== 1; }, function (v) { s.guideLines = v ? 2 : 1; Views.applyLook(); save(); }));
    out.push(toggle('Dim past programmes', 'Programmes that have ended are drawn fainter in the guide, so what\'s on now stands out.  With catch-up they can still be played.', function () { return s.dimPast; }, function (v) { s.dimPast = v; Views.applyLook(); save(); }));
    out.push(choice('Mark what\'s on now', 'How the guide shows programmes airing right now.', ['line', 'fill', 'color'], ['Line and shade', 'Line, shade and progress bar', 'Coloured cell, shade and bar'], function () { return s.nowStyle === 'fill' || s.nowStyle === 'color' ? s.nowStyle : 'line'; }, function (v) { s.nowStyle = v; Views.applyLook(); save(); }));
    out.push(toggle('Colour by category', 'A coloured bar on movies, sports, news and kids\' programmes, from what your guide says each programme is, or its title or channel.  Anything else stays plain.',
      function () { return !!s.guideTint; }, function (v) { s.guideTint = v; save(); if (window.Guide && Guide.draw) Guide.draw(); }));
    out.push(toggle('Channel names in the guide', 'Off shows logos only, leaving more room.', function () { return s.guideNames !== false; }, function (v) { s.guideNames = v; Views.applyLook(); save(); }));
    out.push(toggle('Two-line channel names', 'Long names wrap instead of being cut off.', function () { return !!s.twoLineNames; }, function (v) { s.twoLineNames = v; Views.applyLook(); save(); }));
    out.push(toggle('Mark catch-up channels', 'Shows ↺ on channels and programmes you can replay.', function () { return s.showCatchupMark !== false; }, function (v) { s.showCatchupMark = v; save(); relist(); }));
    // Logos and numbers, from Appearance: the guide is where people look for them.
    out = out.concat(also('look', ['Channel logos', 'Behind channel logos', 'Logo library', 'Logo library style', 'Show channel numbers']));
    out.push(head('Notices'));
    out = out.concat(also('notices', ['Guide loading notices']));
    return out;
  }

  /* ---------- Arrange shelves: one page for Movies and shows, My media and Plex ----------
     Every shelf a switch, in the order it shows, like Manage groups: on the phone and in the web editor drag ≡ to
     move one, on the TV hold OK on it.  get() gives the shelves now (vodhome.js, media.js or plexview.js
     shelfSource: rows of { key, name, off }, save(order, offMap), reset()), or null while they aren't read yet;
     notYet is the page then. */
  function arrangePage(get, notYet) {
    var src = get();
    if (!src) return notYet;
    /* The shelves as read for this drawing of the page: a switch reads its shelf from here, and a change saves and
       draws the page again (reading the shelves once per row made a page of 30 shelves on a provider with 100,000
       shows take minutes, issue #226). */
    function now(key) { var r = src.rows.filter(function (x) { return x.key === key; })[0]; return { s2: src, r: r }; }
    var tip = info('OK switches a shelf on or off.  Hold OK on one to move it.', ''); tip.phoneLabel = 'Switch a shelf on or off.  Drag ≡ to move it.';
    var out = [tip, head('In this order')];
    src.rows.forEach(function (r) {
      var it = toggle(src.raw ? I18n.raw(r.name) : r.name, '', function () { var n = now(r.key); return !!n.r && !n.r.off; }, function (v) {
        var n = now(r.key); if (!n.s2) return; var off = {}; off[r.key] = !v; n.s2.save(n.s2.rows.map(function (x) { return x.key; }), off); build();
      });
      it.raw = src.raw;
      it.move = function (by) {
        var s2 = src;
        var o = s2.rows.map(function (x) { return x.key; }), a = o.indexOf(r.key), b = Math.max(0, Math.min(o.length - 1, a + by));
        if (a < 0 || a === b) return;
        o.splice(b, 0, o.splice(a, 1)[0]); s2.save(o, {}); build();
      };
      out.push(it);
    });
    out.push(head('Add shelves'));
    if (src.pin) out.push(action('Pin a category…', 'A category of yours as a shelf of its own.', function () { src.pin(); }));
    out.push(action('Reset to default', src.resetSub || '', function () { UI.confirm('Put these shelves back as they came?', 'Reset', function () { src.reset(); build(); }); }));
    return out;
  }
  // Movies and shows: a kind's home shelves, once its list is loaded.
  function vodArrange(k) {
    return arrangePage(function () { return VodHome.shelfSource(k); }, [info(k === 'series' ? 'The shows haven\'t loaded yet.' : 'The movies haven\'t loaded yet.', ''),
      action('Load them now', 'From your provider, as opening Movies or Shows does.', function () { U.toast(T('Loading…')); Vod.loadCats(k).then(function () { build(); }, function (e) { U.toast(e.message || String(e), 6000); }); })]);
  }
  // My media: a section's shelves (home, movies, shows; '' with only one kind).
  function mediaArrange(sec) { return arrangePage(function () { return Media.shelfSource(sec); }, [info('Nothing to arrange yet.', '')]); }
  /* Plex: Home's rows.  Not read yet since TiviBro started (the Plex tab not opened): read from the servers by
     themselves as the page opens, once, the page showing them when they come (a "Read it now" button looked like
     Plex wasn't connected). */
  var plexReading = {};
  function plexArrange(K) {
    K = K || PlexKit.plex;   // Plex's, or Jellyfin's (its own Home rows)
    var V = K.view, src = V.shelfSource();
    if (!src && !plexReading[K.slug]) { plexReading[K.slug] = true; reading(new Promise(function (done) { V.readHome(function () { plexReading[K.slug] = false; live(); done(); }); })); }
    return arrangePage(function () { return V.shelfSource(); }, [info(K.slug === 'plex' ? 'Reading your Plex Home…' : I18n.raw(K.T('Reading your Plex Home…')), '')]);
  }
  /* Movies and shows' Top 10 page, as My media's and Plex's: each service with a chart today, a shelf on the
     Movies home and on the Shows home, each a switch. */
  function vodTopPick() {
    var out = [info('Each one you turn on gets a shelf of its own on that home, in the service\'s order, with the titles your provider has.', '')], any = false;
    [['movie', 'On the Movies home'], ['series', 'On the Shows home']].forEach(function (x) {
      var l = VodHome.topSource(x[0]);
      if (!l || !l.length) return;
      any = true; out.push(head(x[1]));
      l.forEach(function (t) { out.push(toggle(T('Top 10 on {x}', { x: I18n.raw(t.service) }), '', t.on, function (v) { t.set(v); build(); })); });
    });
    return any ? out : [info('No Top 10s yet, or Movies and Shows haven\'t loaded.  The charts come once a day; look again in a minute.', '')];
  }

  /* A kind's categories, each a switch (on: shown), with Show all and Hide all; the list loads first if it hasn't. */
  function vodCatRows(k) {
    var l = Vod.catsFor(k);
    if (!l) return [info(k === 'series' ? 'The shows haven\'t loaded yet.' : 'The movies haven\'t loaded yet.', ''),
      action('Load them now', 'From your provider, as opening Movies or Shows does.', function () { U.toast(T('Loading…')); Vod.loadCats(k).then(function () { build(); }, function (e) { U.toast(e.message || String(e), 6000); }); })];
    var out = [info('Shown', (l.length - l.filter(function (c) { return c.hidden; }).length) + ' / ' + l.length)];
    out.push(action('Show all categories', '', function () { Vod.catsFor(k).forEach(function (c) { if (c.hidden) Vod.setCatHidden(k, c.id, false); }); build(); }));
    out.push(action('Hide all categories', 'Then switch on just the ones you watch.', function () {
      UI.confirm(T('Hide all {n} categories?  You can switch them back on here.', { n: l.length }), 'Hide all', function () { Vod.catsFor(k).forEach(function (c) { if (!c.hidden) Vod.setCatHidden(k, c.id, true); }); build(); });
    }));
    l.forEach(function (c) {
      out.push(toggle(I18n.raw(c.name), '', function () { return !c.hidden; }, function (v) { Vod.setCatHidden(k, c.id, !v); c.hidden = !v; paint(); }));
    });
    return out;
  }
  /* ---------- Movies and shows: the Movies and Shows screens, and TMDB details for them and the guide ---------- */
  function vodSettings() {
    var s = S(), out = [];
    // The same headings, in the same order, as My media and Plex: Browsing, Home shelves, Movie and show pages, Playing, Details.
    out.push(head('Browsing'));
    out.push(choice('Opens on', 'Home: the title you\'re on large at the top, with poster shelves (Continue watching, My list, Recently added, TMDB\'s lists of your provider\'s titles, and the categories you pin).  Green there opens all categories.  Categories: the list of categories, as before.',
      ['home', 'list'], ['Home', 'Categories'], function () { return s.vodHome === false ? 'list' : 'home'; }, function (v) { s.vodHome = v === 'home'; save(); }));
    out.push(choice('Order movies and shows by', 'In each category, My list and the home\'s category shelves.  All movies and All shows are newest first in the provider\'s order.  Recently added is always newest first.  Red on the home too.',
      ['provider', 'added', 'name', 'year', 'rating'], ['The provider\'s order', 'Recently added first', 'Name (A–Z)', 'Release year (newest first)', 'Rating (highest first)'],
      function () { return s.vodSort || 'provider'; }, function (v) { s.vodSort = v; save(); if (typeof VodHome !== 'undefined') VodHome.changed(); }));
    out.push(toggle('Reverse the order', 'Turns the order round: Z to A, oldest, lowest or added longest ago first.', function () { return !!s.vodSortReverse; }, function (v) { s.vodSortReverse = v; save(); if (typeof VodHome !== 'undefined') VodHome.changed(); }));
    // Discussion #184: smaller posters so more shelves fit on the home (Red there too).
    out.push(choice('Poster size', 'On the Movies and Shows homes.  Large: one shelf at a time.  Medium: a shelf and half the next.  Small: about two shelves, with a shorter title block at the top.  Also in Red on the home.',
      ['large', 'medium', 'small'], ['Large', 'Medium', 'Small'], function () { return s.vodPosterSize || 'large'; }, function (v) { s.vodPosterSize = v; save(); if (typeof VodHome !== 'undefined') VodHome.changed(); }));
    // Discussion #144: the category on every poster of a shelf that mixes categories, not only above the one you're on.
    out.push(toggle('Category under each poster', 'On shelves that mix categories (Recently added, Continue watching, My list, TMDB\'s lists), each poster says which category it\'s in, after its year and rating.  Long names are cut short.', function () { return !!s.vodPosterCat; }, function (v) { s.vodPosterCat = v; save(); if (typeof VodHome !== 'undefined') VodHome.changed(); }));
    out.push(choice('Order categories', 'The provider\'s order (or your own: Hold OK on a category > Move), or by name from A to Z.  Continue watching, My list and the newest titles stay at the top.  Hold OK on a category > Rename gives it your own name.',
      ['provider', 'name'], ['The provider\'s order', 'Name (A–Z)'], function () { return s.vodCatSort === 'name' ? 'name' : 'provider'; }, function (v) { s.vodCatSort = v; save(); if (typeof Vod !== 'undefined' && Vod.recats) Vod.recats(); }));
    // Discussion #275: Continue watching and All movies / All shows in the category list, or not (the home's shelves: Red > Arrange shelves there).
    out.push(toggle('Continue watching in the categories', 'At the top of the category list.  Off leaves it out of the list; the title still remembers where you stopped.  The home\'s shelves have their own switches (Red there > Arrange shelves).',
      function () { return s.vodListCW !== false; }, function (v) { s.vodListCW = v; save(); if (typeof Vod !== 'undefined' && Vod.recats) Vod.recats(); }));
    out.push(toggle('All movies and All shows in the categories', 'At the top of the category list, every title in one place.  Search still finds them all.',
      function () { return s.vodListAll !== false; }, function (v) { s.vodListAll = v; save(); if (typeof Vod !== 'undefined' && Vod.recats) Vod.recats(); }));
    // Discussion #119: every category of each kind with a switch, here, on the phone and in the web editor.
    if (typeof Vod !== 'undefined' && Vod.catsFor) [['movie', 'Movie categories'], ['series', 'Show categories']].forEach(function (x) {
      out.push(page(x[1], 'Switch off the categories you never watch (other languages, kids, sport): they and their titles leave the list, All and Search.  Hold OK on a category in the list does the same.', x[1], function () { return vodCatRows(x[0]); },
        function () { var l = Vod.catsFor(x[0]); if (!l) return '›'; var n = l.filter(function (c) { return c.hidden; }).length; return n ? T('{n} hidden', { n: n }) : T('All shown'); }));
    });
    out.push(toggle('Categories by language', 'A folder for each language, when your provider\'s category names say the language ("HINDI MOVIES", "|EN| Action"): open a language to see its categories.  Nothing more is loaded, so it suits TVs with little memory too.',
      function () { return !!s.vodLangFolders; }, function (v) { s.vodLangFolders = v; save(); if (typeof Vod !== 'undefined' && Vod.recats) Vod.recats(); }));
    out.push(choice('Open a category as', 'A list beside the categories, or a full-screen wall of posters (Back goes to the categories).',
      ['list', 'wall'], ['List', 'Posters, full screen'], function () { return s.vodCatWall ? 'wall' : 'list'; }, function (v) { s.vodCatWall = v === 'wall'; save(); }));
    out.push(action('Reload movies and shows now', 'Both lists again from your provider, for titles added since they last loaded.  Your channels stay as they are.  Red on the Movies or Shows home too.', function () { Vod.reloadNow(); }));
    out.push(head('Home shelves'));
    out.push(page('Arrange Movies shelves', 'Move its shelves up or down, switch them off, and pin categories.  Red on the Movies home too.', 'Arrange Movies shelves', function () { return vodArrange('movie'); }));
    out.push(page('Arrange Shows shelves', 'Move its shelves up or down, switch them off, and pin categories.  Red on the Shows home too.', 'Arrange Shows shelves', function () { return vodArrange('series'); }));
    out.push(page('A Top 10 row for each service', 'Pick services (Netflix, Max, Prime Video and more): each gets a shelf of its own, "Top 10 on Netflix", in that service\'s order, with the titles your provider has.', 'A Top 10 row for each service', vodTopPick));
    out.push(head('Movie and show pages'), spoilersRow());
    out.push(head('Playing'));
    out.push(autoNextRow());
    if (upNextRow()) out.push(upNextRow());
    out.push(stillRow(), watchedAtRow());
    out = out.concat(also('playback', ['Skip intro', 'Skip credits', 'Skip times from online databases']));          // the credits' Up next button, from Playback
    /* Where details come from, per kind, like Plex's agents (media.js metaPref): TMDB with a token else TheTVDB, TheTVDB
       always (TiviBro's metadata relay, service/tvdb.js), or TMDB only.  A change moves the guide's answers and My
       media's matches to the new source on their own (Media.sourcesChanged). */
    function srcSet(key) {
      return function (v) { var was = { movie: Media.metaWho('movie'), show: Media.metaWho('show') }; s[key] = v; save(true); if (Media.sourcesChanged) Media.sourcesChanged(was); };
    }
    out.push(head('Details'));
    out.push(choice('Movies: details from', 'Posters, details, trailers and skip times for movies: in the guide (Movies on now), your provider\'s Movies and My media.  TMDB needs your token.  TheTVDB needs nothing: it comes through TiviBro\'s own service, and only titles leave the TV.  Metadata provided by TheTVDB (thetvdb.com).',
      ['auto', 'tvdb', 'tmdb'], ['TMDB, else TheTVDB', 'TheTVDB', 'TMDB only'], function () { return Media.metaPref('movie'); }, srcSet('metaMovies')));
    out.push(choice('Shows: details from', 'Posters, details, episodes, trailers and skip times for shows: in the guide, your provider\'s Shows, My media and Up next.  TMDB needs your token.  TheTVDB needs nothing: it comes through TiviBro\'s own service, and only titles leave the TV.  Metadata provided by TheTVDB (thetvdb.com).',
      ['auto', 'tvdb', 'tmdb'], ['TMDB, else TheTVDB', 'TheTVDB', 'TMDB only'], function () { return Media.metaPref('show'); }, srcSet('metaShows')));
    // Automatic is TiviBro's own language; a change looks up what's known again in the new one (Media.languageChanged).
    var tongues = MediaStore.languages();
    out.push(choice('Metadata language', 'The language of movie and show details: in the guide, Movies on now, your provider\'s Movies and Shows, and My media.  What isn\'t translated stays as your provider has it, or in English.',
      ['auto'].concat(tongues.map(function (l) { return l.code; })), [T('Automatic (TiviBro\'s language)')].concat(tongues.map(function (l) { return I18n.raw(l.name); })),
      function () { return MediaStore.preferences().languageSet; }, function (v) { Media.updatePreferences({ language: v }); paint(); }));
    // vodtitles.js: the titles and posters in the provider's lists, and what A to Z goes by when they are translated.
    var redrawn = function () { VodTitles.changed(); if (typeof VodHome !== 'undefined') VodHome.changed(); paint(); };
    out.push(choice('Movie and show titles', 'On your provider\'s Movies and Shows, here and on the phone.  In the metadata language: titles are looked up as they come on screen, and kept.  The language, year and quality in the provider\'s name stay, and so does a title without a translation.  Search finds both.',
      ['provider', 'local'], ['As your provider has them', 'In the metadata language'], function () { return s.vodTitles || 'provider'; }, function (v) { s.vodTitles = v; save(true); redrawn(); }));
    out.push(choice('Movie and show posters', 'On your provider\'s Movies and Shows, here and on the phone.  In the metadata language: posters are looked up as titles come on screen, and kept.  A title with no poster in the language keeps your provider\'s.',
      ['provider', 'local'], ['As your provider has them', 'In the metadata language'], function () { return s.vodPosters || 'provider'; }, function (v) { s.vodPosters = v; save(true); redrawn(); }));
    if (s.vodTitles === 'local') out.push(choice('A to Z by', 'For Order movies and shows by: Name.  The titles shown: a list is looked up after you open it, so it\'s in the new order the next time.  The other orders don\'t go by title.',
      ['provider', 'shown'], ['Your provider\'s titles', 'The titles shown'], function () { return s.vodNameSort || 'provider'; }, function (v) { s.vodNameSort = v; save(true); redrawn(); }));
    // ytapp.js: which app plays a trailer, on an LG TV and on a box whose app can list them (Platform.ytApps).
    var boxYt = onBox() && typeof Platform !== 'undefined' && !!Platform.ytApps;
    if ((!onBox() || boxYt) && typeof YtApp !== 'undefined') {
      if (!YtApp.apps().length) YtApp.look(function (l) { if (l.length) paint(); });
      var yt = YtApp.apps().filter(function (a) { return a.id !== YtApp.LG; });
      out.push(choice('Trailers open in', boxYt ? T('The app that plays a trailer from YouTube.  Automatic uses the box\'s own choice for YouTube links.') : 'The app that plays a trailer from YouTube.  Automatic tries LG\'s YouTube app first, then any other YouTube app on the TV.',
        ['auto'].concat(boxYt ? [] : [YtApp.LG], yt.map(function (a) { return a.id; })), ['Automatic'].concat(boxYt ? [] : [T('LG\'s YouTube app')], yt.map(function (a) { return typeof I18n !== 'undefined' && I18n.raw ? I18n.raw(a.title) : a.title; })),
        function () { return s.trailerApp || 'auto'; }, function (v) { s.trailerApp = v === 'auto' ? '' : v; save(true); }));
    }
    out.push(head('Details in the guide'));
    out.push(toggle('Movie details in the guide', 'Finds the movies in your guide: a poster, year, genres and rating in the guide, a Movie tag on them, the Movies on now group and the Movies on now screen.  From TMDB or TheTVDB, as set above.  Only programme titles leave the TV.',
      function () { return s.guideMovies !== false; }, function (v) { s.guideMovies = v; save(true); if (typeof Movies !== 'undefined') Movies.poke(); }));
    // fromstart.js: a movie on now that Plex, Jellyfin or the provider has too, offered from the start.
    out.push(toggle('Offer movies from the start', 'A movie on a channel that is also in your Plex, Jellyfin or your provider\'s movies: TiviBro offers to watch it from the start there (Yellow), and the channel menu has Watch from the start.  When your provider has it more than once, Yellow plays the best copy and the menu lists each one.',
      function () { return s.fromStart !== false; }, function (v) { s.fromStart = v; save(true); }));
    out.push(toggle('Series details in the guide', 'For the series in your guide and on the Shows screen: a poster, when it started, its network, genres and rating, and each episode\'s own title and summary (in the guide when it gives the season and episode).  On the Shows screen it fills in what your provider\'s details leave out.  From TMDB or TheTVDB, as set above.  Only a show\'s name and episode numbers leave the TV.',
      function () { return s.guideSeries !== false; }, function (v) { s.guideSeries = v; save(true); if (typeof Series !== 'undefined') Series.poke(); }));
    out.push(tmdbLink());
    if (!MediaStore.preferences().tmdbConfigured && (Media.metaPref('movie') === 'tmdb' || Media.metaPref('show') === 'tmdb')) out.push(info('Needs a TMDB token: add one under Online services (TMDB, above), free from themoviedb.org.  The same token gives My media its posters.', ''));
    return out;
  }

  /* ---------- reminders and watchlist ---------- */
  function reminders() {
    var s = S(), out = [head('When a reminder comes')], rem = Remind.list();
    out.push(choice('Remind me before start', 'How long before a programme you set a reminder for TiviBro tells you.', [0, 1, 2, 5, 10], ['At start', '1 minute', '2 minutes', '5 minutes', '10 minutes'], function () { return +s.remindBefore; }, function (v) { s.remindBefore = v; save(); }));
    out.push(choice('When a reminder starts', 'Ask me shows the programme with Watch, Snooze and Dismiss.  Switch to the channel goes there by itself, unless the programme started a while ago.', ['ask', 'switch'], ['Ask me', 'Switch to the channel'], function () { return s.remindAction === 'switch' ? 'switch' : 'ask'; }, function (v) { s.remindAction = v; save(); }));
    out.push(choice('Reminder question stays for', onBox() ? T('Then it closes by itself.  When TiviBro isn\'t on screen, the box shows a notification instead, which stays until you open or clear it.') : T('Then it closes by itself, in TiviBro and on the TV\'s own alert when TiviBro isn\'t on screen.'), [10, 20, 30, 60], ['10 seconds', '20 seconds', '30 seconds', '1 minute'], function () { return +s.remindTimeout || 10; }, function (v) { s.remindTimeout = v; save(); }));
    /* On a box: Android lets a reminder open TiviBro over another app only with "Display over other apps" on for it
       (android/tv Reminders.kt); else the reminder is only a notification, which Google TV doesn't pop up. */
    if (onBox() && Platform.overlay() !== null) out.push(tvOnly(action('Open TiviBro for reminders', 'When TiviBro isn\'t on screen, a reminder can open it on the channel only with Display over other apps allowed for TiviBro.  Press OK to open that setting.',
      function () { if (!Platform.askOverlay()) U.toast(I18n.t('This box has no such setting')); }, function () { return Platform.overlay() ? I18n.t('Allowed') : I18n.t('Not allowed'); })));
    out = out.concat(also('notices', ['Hold notices during movies']));
    // Reminders for your teams' games, from Sports.
    out = out.concat(also('sports', ['Remind me before their games']));
    out.push(head('Watchlist'));
    out.push(page('Watchlist', 'Shows, teams and names to look for in the guide.  TiviBro sets a reminder when one is coming up.', 'Watchlist', watchlist, function () { var n = Watch.list().length; return n ? n + ' ›' : '›'; }));
    out.push(head('Coming up  (' + rem.length + ')'));
    if (!rem.length) out.push(info('No reminders.  Pick a future programme in the Guide and press OK, or add to the watchlist.  The phone app and the web editor list them too.', ''));
    rem.forEach(function (r) {
      out.push(action(r.t ? I18n.raw(r.t) : 'Programme', U.day(r.s) + ' ' + U.hhmm(r.s) + '   ' + r.ch + (r.live ? '   on now' : '') + (r.w ? '   from your watchlist: ' + r.w.replace(/^team:/, 'team ') : ''), function () {
        UI.confirm('Cancel the reminder for ' + (r.t || 'this programme') + '?', 'Cancel the reminder', function () { Remind.cancel(r.k, r.s); U.toast('Reminder cancelled'); build(); });
      }, function () { return 'Cancel'; }));
    });
    if (rem.length > 1) out.push(action('Cancel all reminders', rem.length + ' set', function () {
      UI.confirm('Cancel all ' + rem.length + ' reminders?', 'Cancel them all', function () { Remind.clear(); U.toast('All reminders cancelled'); build(); });
    }));
    return out;
  }

  function langName(code, none) { if (code === 'orig') return 'Original language'; for (var i = 0; i < U.LANGS.length; i++) if (U.LANGS[i][0] === code) return U.LANGS[i][1]; return none || code || ''; }
  // orig: also "Original language" (Audio language: each movie's own, never a dub or a commentary).
  function langMenu(title, noneLabel, cur, set, orig) {
    UI.menu(title, [{ label: noneLabel, sub: !cur ? 'on' : '', action: function () { set(''); } }]
      .concat(orig ? [{ label: 'Original language', sub: cur === 'orig' ? 'on' : 'the movie or show\'s own: no dub, no commentary', action: function () { set('orig'); } }] : [])
      .concat(U.LANGS.map(function (l) { return { label: l[1], sub: cur === l[0] ? 'on' : '', action: function () { set(l[0]); } }; })));
  }
  // Settings > Reminders and watchlist: your words and teams, how far ahead to look, and the reminder options.
  function watchlist() {
    var s = S(), out = [], words = Watch.list();
    out.push(action('Add a show, team or name…', 'Matched as whole words in programme titles: "Cars" does not find "Oscars".  Yellow in Search adds what you typed.', function () {
      UI.prompt('Look for', '', function (v) { if (Watch.add(v)) build(); }, T('For example Yankees, Bluey, Premier League or Gordon Ramsay'));
    }));
    out.push(choice('Look ahead', 'How far into the guide to look.', [6, 12, 24, 48], ['6 hours', '12 hours', '24 hours', '2 days'], function () { return +s.watchAhead || 24; }, function (v) { s.watchAhead = v; save(); Watch.scan(true); build(); }));
    out.push(choice('When something is found', '', ['remind', 'tell'], ['Set a reminder', 'Just tell me'], function () { return s.watchAction === 'tell' ? 'tell' : 'remind'; }, function (v) { s.watchAction = v; save(); }));
    if (!Epg.xml) out.push(info('Tip: with only the provider\'s per-channel guide, TiviBro only knows programmes on channels you have looked at.  An XMLTV guide (Settings > Guide: the full provider guide or a guide source) lets the watchlist see every channel.', ''));
    if (!words.length) { out.push(info('Nothing on your watchlist yet.', '')); return out; }
    out.push(head('Your watchlist'));
    words.forEach(function (w) {
      var n = Watch.upcoming(w.q).length;
      var how = [w.d ? I18n.t('descriptions too') : '', w.fav ? I18n.t('Favorites only') : ''].filter(Boolean).join(', ');
      out.push(action(I18n.raw(w.q), (n ? n + ' coming up' : 'nothing coming up yet') + (how ? '   ' + how : ''), function () {
        UI.menu(I18n.raw(w.q), [
          { label: 'Show in Search', action: function () { Views.switchTab('search'); Search.open(w.q); } },
          { label: 'Look in descriptions too', sub: w.d ? 'on' : 'off: titles only', action: function () { Watch.setOpt(w.q, 'd', !w.d); U.toast(I18n.t(w.d ? 'Descriptions too, for "{x}"' : 'Titles only, for "{x}"', { x: w.q })); build(); } },
          { label: 'Only on my Favorites', sub: w.fav ? 'on' : 'off: every channel', action: function () { Watch.setOpt(w.q, 'fav', !w.fav); U.toast(I18n.t(w.fav ? 'Favorites only, for "{x}"' : 'Every channel, for "{x}"', { x: w.q })); build(); } },
          { label: 'Remove from watchlist', sub: 'and the reminders it set', action: function () { Watch.remove(w.q); U.toast('Removed "' + w.q + '"'); build(); } }
        ]);
      }, function () { return '›'; }));
    });
    var up = Watch.upcoming().slice(0, 30);
    if (up.length) {
      out.push(head('Coming up'));
      up.forEach(function (r) {
        var set = Store.edits.reminders.some(function (x) { return x.k === r.c.k && x.s === r.p.s; });
        out.push(action(I18n.raw(r.p.t), U.day(r.p.s) + ' ' + U.hhmm(r.p.s) + '   ' + L.name(r.c), function () {
          var rem = Store.edits.reminders, i = rem.findIndex(function (x) { return x.k === r.c.k && x.s === r.p.s; });
          if (i >= 0) { rem.splice(i, 1); Store.edits.watchSeen = Store.edits.watchSeen || {}; Store.edits.watchSeen[r.p.t.toLowerCase() + '|' + r.p.s] = r.p.e; U.toast('Reminder cancelled'); } else { rem.push({ k: r.c.k, s: r.p.s, e: r.p.e, t: r.p.t, w: r.w, g: /^team:/.test(r.w || '') ? 1 : undefined }); U.toast('Reminder set'); }
          Store.saveEdits(); build();
        }, function () { return set ? 'Reminder set' : 'Remind me'; }));
      });
    }
    return out;
  }

  /* Colours.  Backgrounds are whole palettes in app.css (body.theme-*); the accent is one colour
     that focus, progress and highlights share.  "Custom" builds an accent from a hue and a
     brightness, both changed with ◀ ▶, so any colour is reachable from the remote. */
  var ACCENTS = ['#5b8cff', '#33e1ff', '#8b5cf6', '#c084fc', '#ff5ca8', '#3ddc97', '#14b8a6', '#a3e635', '#f2b33d', '#ff6a3d', '#e5484d', '#e8ecf8', 'custom'];
  var ACCENT_NAMES = ['Electric blue', 'Cyan', 'Violet', 'Lavender', 'Pink', 'Mint', 'Teal', 'Lime', 'Amber', 'Ember', 'Red', 'White', 'Custom'];
  var THEMES = ['dark', 'black', 'slate', 'ocean', 'forest', 'plum', 'mocha', 'contrast', 'classic'];
  var THEME_NAMES = ['Midnight', 'Black (OLED)', 'Slate', 'Ocean', 'Forest', 'Plum', 'Mocha', 'High contrast', 'Classic (1.0)'];
  var THEME_INK = { dark: '#141a2e', black: '#000', slate: '#263342', ocean: '#0f2a3a', forest: '#14271d', plum: '#2a1830', mocha: '#2b2019', contrast: '#000', classic: '#18222e' };
  // The group the lists open on (Lists open on > A group I pick): any group shown, Favorites and All channels too.
  function pickOpenGroup() {
    var s = S(), gs = L.groups().filter(function (g) { return !g.head && !g.hidden; });
    UI.menu('Group to open on', gs.map(function (g) {
      return { label: I18n.raw(g.name), sub: L.channels(g.id).length + ' channels', current: g.id === s.openGroup, action: function () { s.openGroup = g.id; s.openOn = 'group'; save(); build(); } };
    }));
  }
  /* Settings > Appearance > Screensaver (saver.js): its own page.  On or off and when it starts, the looks (each on
     or off, the space station's footage downloaded when it's turned on), how bright and how long each look stays,
     what happens an hour in, and a preview of all of them or one.  Shown on the phone and in the editor too. */
  // The looks in Settings' order: the name saver.js knows, and the row's label (the rows themselves are in saverPage).
  var SAVER_LOOKS = [
    ['space', 'From the space station'],
    ['globe', 'Earth at night'],
    ['horizon', 'Sunrise from space'],
    ['aurora', 'Northern lights'],
    ['nebula', 'Nebula'],
    ['glass', 'Glass'],
    ['clock', 'Clock'],
    ['teams', 'My teams'],
    ['library', 'From your Plex'],
    ['bounce', 'Bouncing logo']
  ];
  // The Screensaver page itself (see above): its switches, the looks, how it looks, and the previews.
  function saverPage() {
    var s = S(), out = [];
    var looks = function () { return s.saverLooks || {}; };
    var getLook = function (k) { return function () { return typeof Saver !== 'undefined' && Saver.lookOn ? Saver.lookOn(k) : looks()[k] !== false; }; };
    var setLook = function (k) { return function (v) { var o = looks(); o[k] = v; s.saverLooks = o; save(); if (typeof Saver !== 'undefined' && Saver.missing) Saver.footageDo(!v, function () { paint(); }); }; };
    out.push(toggle('Screensaver', 'After a while with no button pressed (never over a video that plays), a moving picture or a slow clock comes on, so an OLED screen doesn\'t wear in.  Any button brings TiviBro back.', function () { return s.saver !== 'off'; }, function (v) { s.saver = v ? 'on' : 'off'; save(); build(); if (!v && typeof Saver !== 'undefined' && Saver.unused) Saver.footage(function () { Saver.footageDo(true); }); }));
    // Weather under the screensaver's clock (weather.js): its own switch, following Weather by the clock until set.
    if (s.saver !== 'off') {
      out.push(toggle('Weather on the screensaver', 'The temperature and the sky under the screensaver\'s clock, from Open-Meteo.', function () { return s.saverWeather != null ? !!s.saverWeather : !!s.weather; },
        function (v) { s.saverWeather = v; save(); if (v && !s.weatherPlace) weatherPlace(); else Weather.refresh(true, true); }));
      if ((s.saverWeather != null ? s.saverWeather : s.weather)) out.push(action('Weather for…', 'A town or city, by name.', weatherPlace, function () { var p = s.weatherPlace; return p ? I18n.raw(p.name) : T('Not set'); }));
    }
    if (s.saver === 'off') return out;
    out.push(choice('Starts after', 'How long without a button press before it comes on.', [2, 5, 10, 15, 30], ['2 minutes', '5 minutes', '10 minutes', '15 minutes', '30 minutes'], function () { return +s.saverAfter || 5; }, function (v) { s.saverAfter = v; save(); }));
    // Just dim the screen (discussion #184): no clock or pictures, only a dark veil, as before the screensaver came in.
    out.push(choice('What it shows', 'Just dim the screen: no clock or pictures, TiviBro stays faintly visible behind a dark veil.  Over a paused video the looks still show.', ['looks', 'dim'], ['The looks below', 'Just dim the screen'], function () { return s.saverShow === 'dim' ? 'dim' : 'looks'; }, function (v) { s.saverShow = v; save(); }));
    // Only a rooted TV lets TiviBro turn its screen off (discussion #184): elsewhere the row says so.
    var rootedTv = typeof Update !== 'undefined' && Update.state && Update.state.installer === 'hbchannel';
    // Not on an Android box (platform.js): the box's own screensaver and sleep handle the screen there.
    if (!onBox()) out.push(toggle('Turn the screen off instead', rootedTv ? 'With nothing playing, the screen goes off as the TV\'s own Screen off does, rather than show a look.  Any button turns it back on.  Over a paused video the looks still show.'
      : T('Needs a rooted TV (the Homebrew Channel): other TVs don\'t let an app turn their screen off, so the screen dims instead.'), function () { return !!s.saverScreenOff; }, function (v) { s.saverScreenOff = v; save(); }));
    out.push(choice('Over a paused video', 'A paused picture is the hardest on an OLED screen.', [0, 2, 5, 10], ['Never', 'After 2 minutes', 'After 5 minutes', 'After 10 minutes'], function () { return s.saverPaused === 0 || s.saverPaused === '0' ? 0 : +s.saverPaused || 5; }, function (v) { s.saverPaused = v; save(); }));
    out.push(head('Looks'));
    out.push(toggle('From the space station', 'NASA\'s footage of the Earth from the International Space Station, three seamless scenes.  Downloads about 27 MB to the TV the first time (needs the network helper).', getLook('space'), setLook('space')));
    // The space station, turned on: how its download is going, under its switch.

    out.push(toggle('Earth at night', 'The Earth turning slowly, city lights on the dark side and a thin edge of daylight.', getLook('globe'), setLook('globe')));
    out.push(toggle('Sunrise from space', 'The sun coming up over the edge of the Earth, the clock above it.', getLook('horizon'), setLook('horizon')));
    out.push(toggle('Northern lights', 'Curtains of light over mountains, mirrored in a lake.  A video: downloads about 18 MB to the TV the first time (needs the network helper).', getLook('aurora'), setLook('aurora')));
    out.push(toggle('Nebula', 'A cloud of gas and stars drifting slowly.  A video: downloads about 18 MB to the TV the first time (needs the network helper).', getLook('nebula'), setLook('nebula')));
    out.push(toggle('Glass', 'Slow colour behind a frosted card with the clock and your next game.', getLook('glass'), setLook('glass')));
    out.push(toggle('Clock', 'One big thin clock, the seconds beside it and a line filling across each minute.', getLook('clock'), setLook('clock')));
    out.push(toggle('My teams', 'Your teams\' scores and next games on a card that glides slowly, each with its sport, when they have one.', getLook('teams'), setLook('teams')));
    out.push(toggle('From your Plex', 'A picture from your Plex home, dimmed and slowly moving, with its title.', getLook('library'), setLook('library')));
    if (getLook('library')()) out.push(toggle('Family-friendly pictures only', 'Leaves out titles rated R, NC-17 or TV-MA, and ones with no rating.', function () { return s.saverRated !== false; }, function (v) { s.saverRated = v; save(); }));
    out.push(toggle('Bouncing logo', 'The TiviBro V gliding from wall to wall like the old DVD screensaver, a new colour each time it hits one.', getLook('bounce'), setLook('bounce')));
    // The video looks turned on: how their download is going.  Ones turned off still on the TV: a way to free the space.
    if (['space', 'aurora', 'nebula'].some(function (k) { return getLook(k)(); })) { var fr = info('Downloaded looks', ''); fr.value = saverFootageNote; out.push(fr); }
    if (typeof Saver !== 'undefined' && Saver.unused && Saver.unused().length) out.push(action('Remove downloaded looks', 'Frees the space taken by the video looks that are turned off.  Turning one on again downloads it again.', function () { Saver.footageDo(true, function () { build(); }); }));
    out.push(head('How it looks'));
    out.push(choice('Brightness', 'How bright the pictures and the clock are.  Dimmer is easier on an OLED screen overnight.', ['low', 'mid', 'full'], ['Dim', 'Medium', 'Full'], function () { return s.saverBright === 'low' || s.saverBright === 'full' ? s.saverBright : 'mid'; }, function (v) { s.saverBright = v; save(); }));
    out.push(choice('Change the look', 'How long each look stays before the next one, when several are on.', [2, 5, 10, 30, 0], ['Every 2 minutes', 'Every 5 minutes', 'Every 10 minutes', 'Every 30 minutes', 'Stay on one'], function () { return s.saverMix === 0 || s.saverMix === '0' ? 0 : +s.saverMix || 5; }, function (v) { s.saverMix = v; save(); }));
    out.push(choice('After an hour', 'When nobody has come back.', ['tv', 'keep'], ['Let the TV take over', 'Keep going'], function () { return s.saverHour === 'keep' ? 'keep' : 'tv'; }, function (v) { s.saverHour = v; save(); }));
    // On the TV's screen, also when pressed in the phone app or the web editor (they say so).
    out.push(tvOnly(action('Preview', 'Shows the looks now, in turn.  Any button comes back here.', function () { if (typeof Saver !== 'undefined') Saver.preview(); }, function () { return 'OK'; })));
    out.push(tvOnly(action('Preview one look', 'Pick one to see it on its own.', saverPreviewMenu, function () { return '›'; })));
    return out;
  }
  /* The space station footage's state for its row: downloading (with how far), ready, or why it failed.  While it
     downloads, asked again every 3 seconds and the page painted, until it's done. */
  var footageTimer = 0;
  function saverFootageNote() {
    var c = typeof Saver !== 'undefined' && Saver.clips;
    if (!c || !(typeof Net !== 'undefined' && Net.port)) return T('Needs the network helper');
    if (c.state === 'getting' && !footageTimer) footageTimer = setTimeout(function () { footageTimer = 0; Saver.footage(function () { paint(); }); }, 3000);
    if (c.state === 'getting') return T('Downloading… {n}%', { n: c.percent | 0 });
    if (Saver.missing && Saver.missing().length && c.state !== 'failed') return T('Waiting to download');
    if (c.state === 'ready') return T('Downloaded');
    if (c.state === 'failed') return T('Download failed: {x}', { x: c.error || '' });
    return '';
  }
  // Preview one look: the looks this TV can show now, each shown alone.
  function saverPreviewMenu() {
    if (typeof Saver === 'undefined') return;
    UI.menu('Preview one look', SAVER_LOOKS.filter(function (l) { return Saver.can(l[0]); }).map(function (l) {
      return { label: l[1], action: function () { Saver.preview(l[0]); } };
    }));
  }
  // The Screensaver row on Appearance: what it's set to, and its page.
  function saverRows() {
    var s = S();
    if (typeof Saver !== 'undefined' && Saver.footage) Saver.footage(function () {});
    return [head('Screensaver'), page('Screensaver', 'The looks (the Earth from space, northern lights, a nebula, your teams and more), when it starts and how bright it is.', 'Screensaver', saverPage,
      function () { return s.saver === 'off' ? T('Off') : s.saverShow === 'dim' ? T('Dim only') : T('{n} looks', { n: SAVER_LOOKS.filter(function (l) { return typeof Saver !== 'undefined' && Saver.lookOn ? Saver.lookOn(l[0]) : true; }).length }); })];
  }
  /* Settings > Appearance: themes and colours, the screen, burn-in protection, the screensaver, start screen and
     navigation, clock, text size and the other look rows. */
  function look() {
    var s = S(), out = [];
    // The theme first: it's what most people open Appearance for.
    out.push(head('Colours'));
    var PIDS = [''].concat(Object.keys(Views.PALETTES)), PNAMES = ['Your own mix'].concat(Object.keys(Views.PALETTES).map(function (k) { return Views.PALETTE_NAMES[k]; }));
    var th = choice('Theme', 'Every colour at once: Black and white, Tokyo Night, Dracula, Nord, Gruvbox and more.  Your own mix: choose a background and an accent below.', PIDS, PNAMES,
      function () { return Views.PALETTES[s.palette] ? s.palette : ''; }, function (v) { s.palette = v; Views.applyLook(); save(true); });
    th.swatch = function () { var p = Views.palette(s.palette); return p ? p.accent : s.accent; };
    out.push(th);
    if (Views.PALETTES[s.palette]) {
      out.push(info('Background and accent', 'From the theme'));
    } else {
    var custom = s.accentMode === 'custom';
    var acc = choice('Accent colour', 'The colour of whatever is focused, and of progress bars.', ACCENTS, ACCENT_NAMES,
      function () { return custom ? 'custom' : s.accent; },
      function (v) {
        if (v === 'custom') { s.accentMode = 'custom'; s.accent = U.hsl(s.accentHue == null ? 210 : s.accentHue, s.accentLight || 62); }
        else { s.accentMode = ''; s.accent = v; }
        Views.applyLook(); save(true);
      });
    acc.swatch = function () { return s.accent; };
    out.push(acc);
    if (custom) {
      var hues = [], hueNames = [];
      // Each hue with a plain name next to its number (discussion #36): "210°  Azure".
      var HUE_NAMES = ['Red', 'Vermilion', 'Red-orange', 'Orange', 'Amber', 'Gold', 'Yellow', 'Lemon-lime', 'Chartreuse', 'Lime', 'Bright green', 'Leaf green',
        'Green', 'Kelly green', 'Emerald', 'Spring green', 'Mint', 'Aquamarine', 'Cyan', 'Sky cyan', 'Sky blue', 'Azure', 'Cornflower', 'Royal blue',
        'Blue', 'Indigo', 'Blue violet', 'Violet', 'Purple', 'Orchid', 'Magenta', 'Fuchsia', 'Hot pink', 'Rose', 'Raspberry', 'Crimson'];
      for (var h = 0; h < 360; h += 10) { hues.push(h); hueNames.push(h + '°  ' + HUE_NAMES[h / 10]); }
      var hu = choice('Custom hue', 'Around the colour wheel: red, yellow, green, cyan, blue, magenta.', hues, hueNames, function () { return s.accentHue == null ? 210 : s.accentHue; },
        function (v) { s.accentHue = v; s.accent = U.hsl(v, s.accentLight || 62); Views.applyLook(); save(); });
      hu.swatch = function () { return s.accent; };
      out.push(hu);
      out.push(choice('Custom brightness', '', [45, 55, 62, 72, 82], ['Deep', 'Rich', 'Normal', 'Light', 'Pastel'], function () { return s.accentLight || 62; },
        function (v) { s.accentLight = v; s.accent = U.hsl(s.accentHue == null ? 210 : s.accentHue, v); Views.applyLook(); save(); }));
    }
    var bg = choice('Background', 'The colour behind everything.  Black (OLED) is pure black, which suits OLED screens; High contrast makes text and edges stand out most.', THEMES, THEME_NAMES, function () { return s.theme || 'dark'; }, function (v) { s.theme = v; Views.applyLook(); save(); });
    bg.swatch = function () { return THEME_INK[s.theme || 'dark'] || THEME_INK.dark; };
    out.push(bg);
    }
    out.push(choice('Focus style', 'How the selected item stands out.  Outline adds a white ring, easier to spot from across the room.', ['fill', 'ring'], ['Filled', 'Filled with outline'], function () { return s.focusStyle || 'fill'; }, function (v) { s.focusStyle = v; Views.applyLook(); save(); }));
    out.push(toggle('Coloured icons', 'Each Settings section\'s icon in a colour of its own, instead of one soft grey.', function () { return !!s.iconColour; }, function (v) { s.iconColour = v; save(); }));
    out.push(head('Screen'));
    out.push(choice('Burn-in protection', 'For OLED TVs left on the guide or a menu: every 90 seconds the screen moves a few pixels, and after 10 minutes without a key press it dims until you press one.  Fullscreen video is left alone.',
      ['on', 'shift', 'off'], ['Pixel shift and dimming', 'Pixel shift only', 'Off'], function () { return s.burnin === 'shift' || s.burnin === 'off' ? s.burnin : 'on'; }, function (v) { s.burnin = v; save(); if (typeof Burnin !== 'undefined') Burnin._tick(); }));
    out = out.concat(saverRows());
    out.push(head('Start and navigation'));
    out.push(choice('Start screen', 'What TiviBro opens on, and where Back from other screens leads.', ['guide', 'live'], ['Guide', 'Channels screen'],
      function () { return s.startTab === 'live' ? 'live' : 'guide'; }, function (v) { s.startTab = v; save(); Views.buildTabs(); }));
    out.push(toggle('Turn on last channel at launch', 'TiviBro starts playing the channel you watched last as soon as it opens.', function () { return s.resumeLast; }, function (v) { s.resumeLast = v; save(); }));
    // The Channels screen's own settings live on Channels and groups > Channels screen (channelsScreen).
    out = out.concat(also('channels', ['Channels screen in the menu', 'Lists open on']));
    out.push(toggle('Press Back twice to exit', 'Then the TV asks whether to exit.', function () { return s.exitTwice; }, function (v) { s.exitTwice = v; save(); }));
    /* Discussion #277: what Search looks through, each on its own.  Yellow on the Movies or Shows home searches just
       that kind (search.js open's filter). */
    out.push(head('Search'));
    out.push(toggle('Channels and the guide in Search', 'Channel names and every programme the guide has loaded.  Off, Search finds only movies and shows.',
      function () { return s.searchLive !== false; }, function (v) { s.searchLive = v; save(); }));
    out.push(toggle('Movies in Search', 'Your provider\'s movies.  Yellow on the Movies home searches only movies.',
      function () { return s.searchMovies !== false; }, function (v) { s.searchMovies = v; save(); }));
    out.push(toggle('Shows in Search', 'Your provider\'s shows.  Yellow on the Shows home searches only shows.',
      function () { return s.searchShows !== false; }, function (v) { s.searchShows = v; save(); }));
    // Discussion #438: the results as rows of cards (searchrows.js) instead of one list.
    out.push(toggle('Results as rows of cards', 'Each kind of result in a row of its own: posters for movies and shows, logos for channels and programmes.  Off, one list.',
      function () { return !!s.searchRows; }, function (v) { s.searchRows = v; save(); }));
    out.push(choice('Text size', 'Guide, channel lists and the info bar.', ['s', 'm', 'l', 'xl'], ['Small', 'Medium', 'Large', 'Extra large'], function () { return s.textSize || 'm'; }, function (v) { s.textSize = v; Views.applyLook(); if (window.Guide && Guide.resize) Guide.resize(); save(); }));
    out.push(choice('Room at the screen\'s edges', 'For a TV that cuts off the edges of the picture: everything moves in a little, video too.  Better still, if the TV has it, set its picture size to Just Scan or Screen Fit.', ['', 'a', 'b'], ['None', 'A little', 'More'], function () { return s.screenEdge || ''; }, function (v) { s.screenEdge = v; Views.applyLook(); save(); }));
    out.push(choice('Panels over video', 'How see-through the info panel, quick menu and channel guide are in fullscreen.', ['l', 'm', 'h'], ['Solid', 'Normal', 'See-through'], function () { return s.overlay || 'm'; }, function (v) { s.overlay = v; Views.applyLook(); save(); }));
    out.push(choice('Channel logos', 'Which logo to use when both the playlist and the guide have one.', ['playlist', 'guide'], ['From the playlist', 'From the guide'], function () { return s.logoPref === 'guide' ? 'guide' : 'playlist'; }, function (v) { s.logoPref = v; save(); Views.logosChanged(); }));
    // A plate behind each logo (discussion #248): a black logo on a dark theme, or a white one on a light theme, stays readable.
    out.push(choice('Behind channel logos', 'A plate behind every channel logo, so a black logo shows on a dark theme and a white logo on a light one.  Grey keeps both black and white logos readable; light or dark suits logos that are mostly one or the other.',
      ['off', 'grey', 'light', 'dark'], ['Nothing', 'Grey plate', 'Light plate', 'Dark plate'], function () { return /^(grey|light|dark)$/.test(s.logoPlate) ? s.logoPlate : 'off'; }, function (v) { s.logoPlate = v; Views.applyLook(); save(); }));
    out.push(choice('Logo library', 'Logos from three open projects, Worldwide TV Logos, tv-logos and iptv-org, matched to your channels by guide id, name and country.  Fill in missing logos only changes channels with no logo of their own (or one that doesn\'t load).  Use for every channel it knows gives them all the library\'s style.  TiviBro hosts no images: each logo loads from its project.',
      ['off', 'fill', 'all'], ['Off', 'Fill in missing logos', 'Use for every channel it knows'], function () { return s.logoLib || 'off'; },
      function (v) { s.logoLib = v; save(true); Views.logosChanged(); Logos.load(L.data).then(function () { Views.logosChanged(); build(); }); }));
    if (s.logoLib && s.logoLib !== 'off') {
      var sty = choice('Logo library style', 'Cleaned up: each channel\'s own logo, trimmed, in white where it needs it for dark screens (Worldwide TV Logos).  In colour: the same logos in their own colours.  Matching set: one style (tv-logos).  Original: as iptv-org has it.',
        Logos.STYLES, ['Cleaned up', 'Cleaned up, in colour', 'Matching set', 'Original logos'], function () { return Logos.style(); }, function (v) { s.logoStyle = v; save(); Views.logosChanged(); });
      sty.extra = logoPreview;
      out.push(sty);
      var ls = Logos.status;
      out.push(info('Logo library status', ls.state === 'ready' ? ls.entries + ' names for ' + ls.countries.join(', ') : ls.state === 'loading' ? 'loading' : ls.state === 'error' ? 'not reachable: ' + ls.error : 'off'));
    }
    out.push(toggle('Show channel numbers', 'Numbers before channel names in the guide and the lists.  The number keys work either way.', function () { return s.showNumbers; }, function (v) { s.showNumbers = v; Store.saveSettings(); relist(); build(); }));
    out.push(choice('Numbers', 'Even width lines up channel numbers and times and keeps the buffer info steady.  Fixed width also crosses the zero.', ['tv', 'even', 'mono'], ['TV font', 'Even width', 'Fixed width, slashed zero'], function () { return s.numFont || 'tv'; }, function (v) { s.numFont = v; Views.applyLook(); save(); }));
    out.push(toggle('Show clock', 'The time in a corner of the screen.', function () { return s.showClock; }, function (v) { s.showClock = v; Views.applyLook(); save(); }));
    out.push(toggle('Clock while watching', 'The clock stays in its corner over a channel or movie in fullscreen.', function () { return !!s.clockFull; }, function (v) { s.clockFull = v; Views.applyLook(); save(); }));
    out.push(toggle('Show the date with the clock', 'The day and date beside the time.', function () { return !!s.clockDate; }, function (v) { s.clockDate = v; UI.clock(); save(); }));
    out.push(choice('Clock', 'How times show everywhere in TiviBro: the guide, the info panel, reminders.  Automatic follows the TV\'s region.', ['auto', '12', '24'], ['Automatic', '12 hours (7:30pm)', '24 hours (19:30)'],
      function () { return s.clock === '12' || s.clock === '24' ? s.clock : 'auto'; }, function (v) { s.clock = v; save(); if (window.Guide && Guide.draw) Guide.draw(); relist(); }));
    // Weather by the clock (weather.js): TiviBro's clock and the screensaver's, for a place picked by name.
    out.push(toggle('Weather by the clock', 'Beside the clock and the screensaver\'s clock, from Open-Meteo.', function () { return !!s.weather; },
      function (v) { s.weather = v; save(); if (v && !s.weatherPlace) weatherPlace(); else { Weather.refresh(true); UI.clock(); } }));
    if (s.weather) {
      out.push(action('Weather for…', 'A town or city, by name.', weatherPlace, function () { var p = s.weatherPlace; return p ? I18n.raw(p.name) : T('Not set'); }));
      out.push(choice('Temperature', 'Automatic follows the TV\'s region.', ['auto', 'f', 'c'], ['Automatic', '°F', '°C'], function () { return s.weatherUnit === 'f' || s.weatherUnit === 'c' ? s.weatherUnit : 'auto'; },
        function (v) { s.weatherUnit = v; save(); Weather.refresh(true); }));
    }
    out.push(choice('Info panel stays for', '', [3, 5, 8, 12], ['3 seconds', '5 seconds', '8 seconds', '12 seconds'], function () { return +s.osdTimeout; }, function (v) { s.osdTimeout = v; save(); }));
    out.push(head('Notices'));
    out.push(link('Notifications', T('Everything TiviBro shows by itself, in one place'), 'notices'));
    return out;
  }
  /* ---------- Settings > Notifications ----------
     Every note, alert and question TiviBro shows by itself, on or off in one place, and this is their home: the pages
     they concern (Guide, Sports, Playlists, Playback, My media, the phone's) link here with each one's value.  What
     answers something you did ("Saved", "Removed") always shows.  The first few were spread over those pages; the
     sound converter's notes, channel notes, watchlist finds, missed programmes, new files and show matches in My
     media, Plex and Jellyfin tips and provider trouble had no switch before (all on, the converter's once a session). */
  function notices() {
    var s = S(), out = [];
    out.push(info('Everything TiviBro shows by itself.  Answers to what you did, like Saved, always show.', ''));
    out.push(head('While you watch'));
    out.push(toggle('Hold notices during movies', 'Watchlist finds and the like wait while a movie or episode plays full screen, and show when you stop or leave full screen.  Reminders you set still come on time.', function () { return s.holdNotices !== false; }, function (v) { s.holdNotices = v; save(); }));
    out.push(choice('Sound converter notes', 'Such as "Dialogue boost: the sound goes through the audio converter".  Once a session: each one the first time only.  The info panel shows a chip while dialogue boost is on.',
      ['session', 'always', 'off'], ['Once a session', 'Every time', 'Never'], function () { return s.convNotice === 'always' || s.convNotice === 'off' ? s.convNotice : 'session'; }, function (v) { s.convNotice = v; save(); }));
    out.push(toggle('Channel notes', '"Back on air" when a stalled channel plays again, and when a movie skips a part that won\'t play.', function () { return s.playNotice !== false; }, function (v) { s.playNotice = v; save(); }));
    out.push(toggle('Ask when a channel is slow to start', 'After 12 seconds without a picture: says what TiviBro has seen, and asks whether to keep trying, start over, try another version or stop.', function () { return s.slowAsk !== false; }, function (v) { s.slowAsk = v; save(); }));
    out.push(head('Sports'));
    out.push(toggle('My teams\' scores while watching', 'While you watch another channel full screen, a live game of a team you follow shows its score in a corner of the screen, kept up to date (several take turns).  Not the game you\'re watching (its broadcast has its own), and never over movies, shows, Plex or your own media.',
      function () { return s.sportsBar !== false; }, function (v) { s.sportsBar = v; save(); }));
    out.push(toggle('Alerts for my teams', 'A close game near the end asks whether to switch to it, and a final score says so, wherever you are in TiviBro.  Never for the game you\'re watching.',
      function () { return s.sportsAlerts !== false; }, function (v) { s.sportsAlerts = v; save(); }));
    out.push(head('Guide and reminders'));
    out.push(choice('Guide loading notices', 'The small note in the corner while the guide loads ("Loading guide 45%", then "Guide loaded"), and the message when a guide source fails.  Only when it fails keeps the failures; Off shows neither.  The guide\'s status above still says how it went.',
      ['all', 'problems', 'off'], ['Always', 'Only when it fails', 'Off'], function () { return s.guideNotice === 'off' || s.guideNotice === 'problems' ? s.guideNotice : 'all'; }, function (v) { s.guideNotice = v; save(); }));
    out.push(toggle('Watchlist finds', 'A note when the watchlist finds something in the guide.  The reminder it sets still comes.', function () { return s.watchNotice !== false; }, function (v) { s.watchNotice = v; save(); }));
    out.push(toggle('Programmes you missed', 'A reminder\'s programme that ended while TiviBro was closed: watch it from catch-up.', function () { return s.missedNotice !== false; }, function (v) { s.missedNotice = v; save(); }));
    out = out.concat(also('reminders', ['When a reminder starts']));
    out.push(head('Libraries'));
    out.push(activityRow());
    out.push(toggle('New files in My media', '"3 new movies" when a library\'s quick look finds files.', function () { return s.mediaNewNotice !== false; }, function (v) { s.mediaNewNotice = v; save(); }));
    out.push(toggle('Show matches in My media', '"5 shows updated" or "posters added for 3 movies" after details are fetched by themselves.', function () { return s.mediaMatchNotice !== false; }, function (v) { s.mediaMatchNotice = v; save(); }));
    out.push(toggle('Plex and Jellyfin tips', 'Why a movie plays at a lower quality, such as the server converting it.', function () { return s.serverTips !== false; }, function (v) { s.serverTips = v; save(); }));
    out.push(head('Your provider and devices'));
    out.push(choice('Warn before a subscription ends', 'A message on the TV when a playlist\'s subscription ends within this many days, and once it has ended.  Once a day at most.  Your provider has to say when it ends (most Xtream Codes and Stalker providers do).',
      [0, 1, 3, 7, 14], ['Off', '1 day', '3 days', '7 days', '14 days'],
      function () { return +s.subWarnDays || 0; },
      function (v) { s.subWarnDays = v; save(); SubWarn.check(); }));
    out.push(toggle('Provider trouble', 'A message when your provider stops answering or turns logins away.', function () { return s.provNotice !== false; }, function (v) { s.provNotice = v; save(); }));
    out.push(toggle('Say when changes arrive', 'A short note on the TV when changes from the web editor are applied, or when settings changed on the phone while TiviBro was closed are made.  Off: they are made quietly.',
      function () { return s.syncNotice !== false; }, function (v) { s.syncNotice = v; save(); }));
    return out;
  }
  // The corner note while something runs in the background (activity.js): a My media scan, details, a portal's list.
  function activityRow() {
    return toggle('Background work in the corner', 'The small note in the bottom right corner while TiviBro scans My media, fetches movie and show details or loads a portal\'s movies.  Off hides it; My media still shows its own progress under its tabs.',
      function () { return S().activityNotice !== false; }, function (v) { S().activityNotice = v; save(); if (typeof Activity !== 'undefined') Activity.redraw(); });
  }

  /* Channels and groups > Channels screen: the Channels screen's own settings (they were in Appearance > Start and
     navigation, which links here): whether it's in the menu, where the lists open, its preview, OK, Left and Right,
     its layout and when a group's channels show. */
  function channelsScreen(out) {
    var s = S();
    // Where the lists open (views.js startGroup): where you left off, the top of the first group, or a group you pick.
    out.push(choice('Lists open on', 'Where the selection is when TiviBro opens: the group and channel you were on last, the top of the first group, or the top of a group you pick.',
      ['last', 'first', 'group'], ['Where I left off', 'The first group', 'A group I pick'], function () { return s.openOn === 'first' || s.openOn === 'group' ? s.openOn : 'last'; },
      function (v) { s.openOn = v; save(); if (v === 'group' && !s.openGroup) pickOpenGroup(); else build(); }));
    if (s.openOn === 'group') out.push(action('Group to open on', 'TiviBro opens on the top of this group.', pickOpenGroup, function () { var g = s.openGroup && L.groups().filter(function (x) { return x.id === s.openGroup; })[0]; return g ? I18n.raw(g.name) : 'Pick one'; }));
    out.push(toggle('Channels screen in the menu', s.startTab === 'live' ? 'Always there while TiviBro starts on it.' : 'The plain list of channels, without the guide.  Off, it stays one press away: Green in the guide.',
      function () { return s.startTab === 'live' || s.channelsTab === true; }, function (v) { if (s.startTab === 'live') { U.toast('TiviBro starts on the Channels screen, so it stays in the menu'); return; } s.channelsTab = v; save(); Views.buildTabs(); }));
    out.push(toggle('Preview on the Channels screen', 'Plays the channel you rest on.  Turn off on very slow TVs for the snappiest list.', function () { return s.previewPlay; }, function (v) { s.previewPlay = v; save(); }));
    // Discussion #230: the Channels screen's OK like the Guide's (guideOk).
    out.push(choice('OK on a channel in the Channels screen', 'Preview first plays it in the window with the first OK and goes fullscreen with the second, as the Guide can.  With Preview on the Channels screen on, the channel you rest on already plays there.',
      ['full', 'preview'], ['Fullscreen right away', 'Preview first, then fullscreen'], function () { return s.chanOk === 'preview' ? 'preview' : 'full'; }, function (v) { s.chanOk = v; save(); }));
    // Left and Right as a page up and down, like a satellite box's channel list (remotes without CH +/−, a Fire TV's).
    out.push(choice('Left and Right in the channel list', 'A page down and up: Right goes a page down, Left a page up, and Left at the top or Back goes to the groups.  Not with the groups as a bar, where they change the group.',
      ['groups', 'page'], ['Groups and back', 'A page down and up'], function () { return s.chanLR === 'page' ? 'page' : 'groups'; }, function (v) { s.chanLR = v; save(); }));
    // Discussion #250: the groups as a bar over the channel list (views.js liveLayout), Left and Right change the group.
    out.push(choice('Channels screen layout', 'As a bar: no group column, so the channels are larger, with the group\'s name over them.  Left and Right change the group, and Back opens the menu bar.',
      ['columns', 'bar'], ['Groups beside the channels', 'Groups as a bar over the channels'], function () { return s.liveLayout === 'bar' ? 'bar' : 'columns'; }, function (v) { s.liveLayout = v; save(); Views.applyLook(); }));
    // Discussion #258: on a slow TV, a group's channels (or a category's titles) only when OK is pressed on it.
    out.push(choice('Show a group\'s channels', 'When you press OK: moving through the groups only moves, for faster scrolling on slow TVs, and OK shows the group.  Categories in Movies and Shows work the same way.',
      ['move', 'ok'], ['As you move', 'When you press OK'], function () { return s.groupsOnOk ? 'ok' : 'move'; }, function (v) { s.groupsOnOk = v === 'ok'; save(); }));
    return out;
  }
  /* Weather for… (Appearance): a town typed on the TV or the phone, Open-Meteo's places with that name to pick from,
     and the weather looked up for it at once. */
  function weatherPlace() {
    UI.prompt('Weather for', (S().weatherPlace || {}).name || '', function (q) {
      if (!q.trim()) return;
      U.toast(T('Looking for {x}…', { x: q.trim() }));
      Weather.search(q).then(function (list) {
        if (!list.length) { U.toast(T('No place called {x}.  Try the nearest city.', { x: q.trim() }), 5000); return; }
        UI.menu('Which one?', list.map(function (p) { return { label: I18n.raw(p.name), sub: I18n.raw([p.area, p.country].filter(Boolean).join(', ')), action: function () {
          S().weatherPlace = { name: p.name, lat: p.lat, lon: p.lon }; if (S().saverWeather !== true) S().weather = true; save(true);
          Weather.refresh(true).then(function () { UI.clock(); });
        } }; }));
      }, function (e) { U.toast(e && e.message || T('Open-Meteo did not answer'), 6000); });
    }, T('A town or city, by name.'));
  }
  // A release's notes: a line that names where the ones after it apply ("*Everywhere*"), and the first real change.
  var NOTE_HEAD = /^\*([^*]+)\*$/;
  function firstNote(r) { return ((r && r.notes) || []).filter(function (n) { return n && !NOTE_HEAD.test(n); })[0] || ''; }
  /* Content filter (filter.js): separate from the PIN, so it comes first. */
  function filterRows(out) {
    var f = Filter.conf();
    out.push(head('Content filter'));
    out.push(toggle('Hide adult channels', 'Channels and groups named Adult, XXX, 18+, Porn, Erotic and the like, in several languages ("Adult Swim" stays).  Gone from the guide, every list, Search and the phone app.  No PIN needed.',
      function () { return !!Filter.conf().adult; }, function (v) { Filter.setAdult(v); Views.filterChanged(); build(); }));
    out.push(action('Add a word or call sign…', 'Hides every channel and group with it in the name, as a whole word: "WXYZ", "Shopping".', function () {
      UI.prompt('Hide channels and groups with this word', '', function (w) { if (!w.trim()) return; Filter.addWord(w); Views.filterChanged(); build(); U.toast(Filter.last.channels + ' channels and ' + Filter.last.groups + ' groups left out now', 5000); },
        T('A word, a call sign or a few words together.  Upper or lower case doesn\'t matter.'));
    }, function () { return '›'; }));
    // What the filter hides by name: a page of its own when there's more than a few (it can be a long list).
    var fl = function () { var g = Filter.conf(), o = [];
      (g.words || []).forEach(function (w) { o.push(action('Word: ' + w, 'Select to stop hiding it', function () { Filter.remove('words', w); Views.filterChanged(); build(); }, function () { return 'Remove'; })); });
      (g.groups || []).forEach(function (n) { o.push(action('Group: ' + n, 'Hidden with the filter.  Select to bring it back', function () { Filter.remove('groups', n); Views.filterChanged(); build(); }, function () { return 'Remove'; })); });
      (g.chans || []).forEach(function (n) { o.push(action('Channel: ' + n, 'Hidden with the filter.  Select to bring it back', function () { Filter.remove('chans', n); Views.filterChanged(); build(); }, function () { return 'Remove'; })); });
      return o; };
    var nf = (f.words || []).length + (f.groups || []).length + (f.chans || []).length;
    if (nf > 3) out.push(page('Words, groups and channels in the filter', 'Select one to stop hiding it.', 'In the filter', function () { var o = fl(); return o.length ? o : [info('Nothing in the filter', '')]; }, function () { var g = Filter.conf(); return ((g.words || []).length + (g.groups || []).length + (g.chans || []).length) + ' ›'; }));
    else fl().forEach(function (x) { out.push(x); });
    var l = Filter.last;
    out.push(info('Left out of this playlist', Filter.active() ? l.channels.toLocaleString() + ' channels, ' + l.groups.toLocaleString() + ' groups' : 'nothing, the filter is off'));
    out.push(info('Hide a channel or group while watching', 'Its options (Red, or hold OK) > Hide with the content filter'));
    out.push(head('PIN'));
  }
  // Settings > Parental controls: the PIN, what it's for, and the filters.
  function parental() {
    var s = S(), out = [], on = Parental.enabled();
    filterRows(out);
    out.push(action(on ? 'Change PIN…' : 'Set a PIN…', 'Then hold OK on a channel or group and choose Block.', function () { Parental.change(build); }));
    if (!on) return out;
    out.push(choice('PIN required for', 'Blocked channels asks for the PIN on a blocked channel or group.  Settings asks before Settings opens, so nobody can change them.  Both does both.', ['channels', 'settings', 'both'], ['Blocked channels', 'Settings', 'Both'], function () { return s.pinScope; }, function (v) { s.pinScope = v; save(); }));
    out.push(toggle('Stay unlocked until the app restarts', 'Off asks for the PIN every time.', function () { return s.pinStay; }, function (v) { s.pinStay = v; Parental.lock(); save(); }));
    out.push(action('Lock now', 'Asks for the PIN again from now on, without restarting TiviBro.', function () { Parental.lock(); relist(); U.toast('Locked'); }));
    var e = Store.edits;
    out.push(head('Blocked in this playlist'));
    var blocked = function () { var o = [];
      Object.keys(e.blockedGroups).forEach(function (id) { o.push(action(I18n.raw(L.groupName(id) || id), 'group', function () { L.block('group', id, false); relist(); build(); }, function () { return 'Unblock'; })); });
      Object.keys(e.blockedChannels).forEach(function (k) { var c = L.find(k); if (!c) return; o.push(action(I18n.raw(L.name(c)), 'channel', function () { L.block('channel', k, false); relist(); build(); }, function () { return 'Unblock'; })); });
      return o; };
    var bl = blocked();
    if (!bl.length) out.push(info('Nothing blocked yet', ''));
    else if (bl.length > 3) out.push(page('Blocked groups and channels', 'Select one to unblock it.', 'Blocked', function () { var o = blocked(); return o.length ? o : [info('Nothing blocked yet', '')]; }, function () { return blocked().length + ' ›'; }));
    else bl.forEach(function (x) { out.push(x); });
    out.push(head('Turn off'));
    out.push(action('Remove PIN', 'Turns parental controls off.', function () { Parental.remove(build); }));
    return out;
  }

  /* Settings > Profiles (profiles.js): nothing but Add a profile until there is a second one; then each profile's
     page (watch as, name, colour, PIN, Plex user, and a Kids profile's picks), and Who's watching at start. */
  function profilesPage() {
    var P = Profiles, out = [];
    if (!P.on()) {
      out.push(info('One TV, a few people', T('Each profile keeps its own Favorites, recent channels, movie and show progress, and colours.  A Kids profile sees only what you pick.')));
      out.push(action('Add a profile…', 'Someone else on this TV gets their own Favorites, recent channels, movie and show progress, look and Plex user.  A profile can be for a child, with only the channels and screens you pick.', function () { P.add(function () { build(); Views.buildTabs(); }); }));
      return out;
    }
    P.all().forEach(function (p) {
      var inUse = p.id === P.current().id;
      var it = page(I18n.raw(p.name), (p.kids ? T('Kids') : '') + (inUse ? (p.kids ? '  ·  ' : '') + T('In use') : ''), I18n.raw(p.name), function () { return profileRows(p.id); });
      // Another profile's page, from a profile that isn't the first: the first profile's PIN first (discussion #184).
      if (!inUse) { var open0 = it.action; it.action = function () { P.asAdmin(open0); }; }
      out.push(it);
    });
    if (P.all().length < P.MAX) out.push(action('Add a profile…', 'Someone else on this TV gets their own Favorites, recent channels, movie and show progress, look and Plex user.  A profile can be for a child, with only the channels and screens you pick.', function () { P.add(function () { build(); Views.buildTabs(); }); }));
    out.push(toggle('Ask who\'s watching at start', 'Off: TiviBro opens in the profile used last, unless that profile has a PIN.  The top of the menu switches either way.', function () { return S().profileAsk !== false; }, function (v) { S().profileAsk = v; save(); }));
    return out;
  }
  // One profile's page.  The profile is read again for every row, so a rename or a new colour shows at once.
  function profileRows(id) {
    var P = Profiles, p = P.byId(id), out = [];
    if (!p) return [info('This profile was deleted', '')];
    var inUse = p.id === P.current().id;
    out.push(action(inUse ? T('In use now') : T('Watch as this profile'), '', function () { if (!inUse) P.switchTo(p.id, function () { build(); }); }, function () { return inUse ? '✓' : '›'; }));
    out.push(action('Name', '', function () { UI.prompt('Profile name', P.byId(id).name, function (n) { P.rename(id, n); build(); Views.buildTabs(); }); }, function () { return I18n.raw(P.byId(id).name); }));
    out.push(choice('Colour', '', P.COLOURS, P.COLOUR_NAMES, function () { return P.byId(id).colour; }, function (v) { P.setColour(id, v); save(true); Views.buildTabs(); }));
    // Kids profiles can have one too: asked when someone picks it (leaving it still asks for the parental PIN).
    out.push(action(p.pin ? T('Change PIN…') : T('Set a PIN…'), T('Asked whenever someone picks this profile, at start too.  Optional.'), function () { P.setPin(id, build); }));
    if (p.pin) out.push(action('Remove PIN', '', function () { P.clearPin(id); build(); }));
    if (typeof Plex !== 'undefined' && Plex.signedIn && Plex.signedIn()) out.push(action('Plex user', 'Who this profile watches Plex as, with their own watched marks and limits.', function () { plexFor(id); },
      function () { return I18n.raw(Plex.userOf(id) || (inUse ? Plex.user().name || '' : T('The one in use'))); }));
    // The same for Jellyfin, in Plex's words with Jellyfin's name.
    if (typeof Jellyfin !== 'undefined' && Jellyfin.signedIn()) out.push(action(I18n.raw(PlexKit.jellyfin.T('Plex user')), I18n.raw(PlexKit.jellyfin.T('Who this profile watches Plex as, with their own watched marks and limits.')), function () { jfFor(id); },
      function () { return I18n.raw(Jellyfin.userOf(id) || (inUse ? Jellyfin.user().name || '' : T('The one in use'))); }));
    if (p.id && !inUse) out.push(action('Delete profile', 'Its Favorites, recent channels and progress go with it.', function () {
      UI.confirm(T('Delete {x}?', { x: I18n.raw(p.name) }), 'Delete', function () { P.remove(id); pop(); build(); });
    }));
    if (p.kids) out = out.concat(kidRows(id));
    return out;
  }
  // A Kids profile's picks: its channel groups, movie and show categories, and screens.
  function kidRows(id) {
    var P = Profiles, out = [head('What this profile can watch')], a = function () { return (P.byId(id) || {}).allow || {}; };
    var count = function (k) { return Object.keys(a()[k] || {}).length; };
    out.push(page('Channel groups', 'Only the groups ticked here.  Groups the provider adds later stay out.', 'Channel groups', function () {
      return L.allGroups().filter(function (g) { return !g.head && g.id !== L.FAV; }).map(function (g) {
        return toggle(I18n.raw(g.name), '', function () { return !!(a().groups || {})[g.id]; }, function (v) { P.setAllow(id, 'groups', g.id, v); paint(); });
      });
    }, function () { return count('groups') + ' ›'; }));
    [['movie', 'Movie categories', T('Only these show in Movies, with its own Continue watching and My list.')], ['series', 'Show categories', T('Only these show in Shows, with its own Continue watching and My list.')]].forEach(function (k) {
      if (typeof Vod === 'undefined' || Vod.offered().indexOf(k[0]) < 0) return;
      out.push(page(k[1], k[2], k[1], function () {
        var cats = Vod.catsFor(k[0]);
        if (!cats) { Vod.loadCats(k[0]).then(function () { build(); }, function () {}); return [info('Loading categories…', '')]; }
        return cats.filter(function (c) { return !c.hidden; }).map(function (c) {
          var key = k[0] + ':' + c.id;
          return toggle(I18n.raw(c.name), '', function () { return !!(a().cats || {})[key]; }, function (v) { P.setAllow(id, 'cats', key, v); paint(); });
        });
      }, function () { return Object.keys(a().cats || {}).filter(function (x) { return x.indexOf(k[0] + ':') === 0; }).length + ' ›'; }));
    });
    P.KID_TABS.forEach(function (t) {
      if (t[0] === 'jellyfin' && typeof Jellyfin === 'undefined') return;
      out.push(toggle(T('{x} in the menu', { x: T(t[1]) }), t[0] === 'plex' ? T('Pick a Plex user for this profile above, so it watches as them.') : '', function () { return !!(a().tabs || {})[t[0]]; }, function (v) { P.setAllow(id, 'tabs', t[0], v); paint(); }));
    });
    out.push(info('Leaving this profile asks for the parental PIN.', ''));
    return out;
  }
  // Settings > Profiles > a profile > Plex user: the Plex Home people, with their PIN when they have one.
  // Settings > Profiles > a profile > Jellyfin user: the server's users, with their password when they have one.
  function jfFor(id) {
    U.toast(T('Reading the server\'s users…'), 2000);
    Jellyfin.homeUsers().then(function (people) {
      UI.menu(I18n.raw(PlexKit.jellyfin.T('Plex user')), people.map(function (u) {
        return { label: I18n.raw(u.name), sub: u.pin ? T('Has a password') : '', action: function () {
          function go(pw) {
            var mine = id === Profiles.current().id, job = mine ? Jellyfin.switchUser(u.uuid, pw) : Jellyfin.userFor(id, u.uuid, pw);
            job.then(function () { U.toast(PlexKit.jellyfin.T('{x} watches Plex as {y}', { x: Profiles.byId(id).name, y: u.name }), 4000); build(); }, jfErr);
          }
          if (u.pin) UI.prompt(T('{x}\'s password', { x: u.name }), '', function (pw) { go(String(pw || '')); }, '', true); else go('');
        } };
      }));
    }, jfErr);
  }
  function plexFor(id) {
    U.toast(T('Reading who\'s on this Plex Home…'), 2000);
    Plex.homeUsers().then(function (people) {
      UI.menu('Plex user', people.map(function (u) {
        return { label: I18n.raw(u.name), sub: u.restricted ? T('Managed') : '', action: function () {
          function go(pin) {
            var mine = id === Profiles.current().id, job = mine ? Plex.switchUser(u.uuid, pin) : Plex.userFor(id, u.uuid, pin);
            job.then(function () { U.toast(T('{x} watches Plex as {y}', { x: I18n.raw(Profiles.byId(id).name), y: u.name }), 4000); build(); }, plexErr);
          }
          if (u.pin) UI.prompt(T('{x}\'s PIN', { x: u.name }), '', function (pn) { go(String(pn || '').trim()); }, T('Four numbers.  The number keys on the remote work.'), true); else go();
        } };
      }));
    }, plexErr);
  }

  /* Settings > System > Help and problems: report a problem, test the connection, speed test, provider status and the
     log. */
  function diag() {
    var out = [];
    var rp = phoneDoes('editor', action('Report a problem', 'Scan a QR code: your phone fills in a GitHub issue with this TV\'s details and log, logins and server names taken out.  In the phone app it opens the report page there.', function () {
      Diag.openReport();
    }, function () { return '›'; }));
    rp.epage = 'report'; out.push(rp);
    if (Reports.list.length) out.push(page('Your problem reports', 'The reports this TV sent, and whether the developer has answered.  TiviBro also tells you when one gets a reply.', 'Your problem reports', function () {
      // Open ones first, then the closed ones under their own heading (discussion #101).
      var row = function (r) { return action('#' + r.n + '  ' + (r.title || 'Problem report'), 'Sent ' + Reports.when(r.sent) + ' from ' + (r.version || '?') + '.  ' + Reports.statusText(r), function () { Reports.show(r.n); }, function () { return '›'; }); };
      var shut = function (r) { return r.state === 'closed' || r.gone; };
      var o = Reports.list.filter(function (r) { return !shut(r); }).map(row), cl = Reports.list.filter(shut);
      if (!o.length) o.push(head('No open reports'));
      if (cl.length) { o.push(head('Closed')); o = o.concat(cl.map(row)); }
      o.push(action('Check now', 'Asks GitHub, through the report relay, for news on these reports.  Only the report numbers are sent.', function () {
        U.toast('Checking…', 2000);
        Reports.check(true).then(function () { build(); U.toast('Checked', 2000); });
      }));
      return o;
    }));
    out.push(action('Run connection test', 'Checks the helper, login, channel list, a stream and the guide, step by step.', function () { Diag.run(); }));
    out.push(action('Speed test', 'Your internet speed and your provider\'s, and what that is enough for.  Stops playback while it runs.', function () { Diag.speedTest(); }));
    out.push(phoneDoes('log', action('View app log', 'This session.  The phone app shows it as text you can read and share.', function () { Diag.showLog(false); })));
    out.push(action('View app log with earlier sessions', 'Useful after a crash or restart.', function () { Diag.showLog(true); }));
    out.push(action('View network helper log', 'Every request the helper made: status, time, size, and the network error if any.', function () { Diag.showHelperLog(); }));
    // Release builds: Report a problem in the menu bar too (test builds always have it).
    if (!/alpha|beta/i.test(TIVIBRO_VERSION)) out.push(toggle('Report a problem in the menu', 'Puts Report a problem at the bottom of the menu bar, one press from anywhere.', function () { return !!S().reportInMenu; }, function (v) { S().reportInMenu = v; save(); Views.buildTabs(); }));
    out.push(toggle('Detailed logging', 'Also logs every request and buffer event.  Turn on while chasing a problem.', function () { return Log.verbose; }, function (v) { Log.verbose = v; paint(); }));
    out.push(action('Clear log', 'Empties the app log.  Handy before reproducing a problem, so the next report only has what happens after.', function () { Log.clear(); U.toast('Log cleared'); }));
    var canPlay = onBox() ? 'What this box can play' : 'What this TV can play';
    out.push(page(onBox() ? 'What this box can play' : 'What this TV can play', onBox() ? T('Video, HDR and sound formats, for the built-in player, the TV player and the box\'s own player.') : T('Video, HDR and sound formats, for the built-in player and the TV player.'), canPlay, function () {
      var o = [info(onBox() ? T('From the box\'s own answers: the built-in player and the TV player are the box\'s web view, the box\'s player is its own (Settings > Playback).') : T('From the TV\'s own answers plus what LG TVs are known to do.  Dolby Vision and DTS are not always reported correctly, so the known rules win.'), '')];
      Caps.report().forEach(function (r) { o.push(info(r[0], r[1])); });
      if (typeof Convert !== 'undefined') { convFresh(); o.push(convLine()); }
      return o;
    }));
    if (Player.current) out.push(info('Playing now', [Player.media, Player.engine].filter(Boolean).join('   ') || 'details not known yet'));
    out.push(head('Status'));
    out.push(info('Network helper', Net.status()));
    // Where playlists, guides and libraries are kept (service/storage.js), and the room left there.
    var st = Net.info && Net.info.store;
    out.push(page('Storage', 'What TiviBro keeps on the TV, and clearing what it no longer needs.', 'Storage', storagePage, function () { return st ? st.where + (st.freeMB >= 0 ? ', ' + T('{x} MB free', { x: st.freeMB.toLocaleString() }) : '') : T('the TV app\'s own'); }));
    out.push(info('Network setting', (S().network || 'auto') === 'direct' ? 'Direct' : 'Automatic'));
    if (typeof Convert !== 'undefined') { convFresh(); out.push(convLine()); }
    out.push(info('TiviBro', TIVIBRO_VERSION));
    out.push(info('Browser engine', (/Chrome\/([\d.]+)/.exec(navigator.userAgent) || [])[1] || navigator.userAgent.slice(0, 60)));
    out.push(info('Channels loaded', String(L.count())));
    // On a box: adb, then chrome://inspect in Chrome on the computer (the page is a WebView).
    out.push(info('Debug from a computer', onBox() ? 'adb connect <box>, then chrome://inspect' : 'ares-inspect --device <tv> --app app.tivibro.tv --open'));
    return out;
  }

  /* ---------- render ---------- */
  /* ---------- edit on a computer ---------- */
  function editor(out) {
    var s = S(), on = WebEdit.on, st = WebEdit.status;
    WebEdit.onStatus = function () { if (Views.tab === 'settings' && (SECTIONS[sec] || [])[0] === 'connect' && !stack.length) build(); };
    out.push(head('Web editor  ·  any browser'));
    out.push(info('Groups, channels, names, Smart clean-up, guide matching, reminders and backups from a web browser on a computer, tablet or phone, with a real keyboard.  ' +
      (phoneOK() ? 'The TiviBro app opens it for you (Edit channels) and switches it on by itself: this switch is only for a browser.' : ''), ''));
    out.push(tvOnly(action('Open it in a phone\'s browser (QR code)', 'Turns the editor on and shows a code for the phone\'s camera.  It does not pair the TiviBro app.  Also in the side menu: Edit on phone.', function () { WebEdit.showJoin('', build); }, function () { return '›'; })));
    out.push(toggle('Web editor for browsers', on ? 'Running.  Changes appear on the TV within a few seconds.' : (s.editorKeep ? T('Off.  Keep it on starts it again when TiviBro starts.') : T('Off.  It also switches off whenever TiviBro closes.')) + (phoneOK() ? '  The phone app works either way.' : ''), function () { return WebEdit.on; }, function (v) {
      (v ? WebEdit.start() : WebEdit.stop()).then(function () { build(); if (v) U.toast('Web editor is on'); }, function (e) { U.toast(e.message, 5000); build(); });
    }));
    // Keep it on (#365): the editor starts by itself whenever TiviBro starts, after updates too.  Its password stays.
    out.push(toggle('Keep it on', 'Starts the web editor by itself whenever TiviBro starts, after updates too.  Browsers still need its password.', function () { return !!s.editorKeep; }, function (v) {
      s.editorKeep = v; save();
      if (v && !WebEdit.on) WebEdit.start().then(build, function (e) { U.toast(e.message, 5000); build(); }); else build();
    }));
    if (on && st) {
      var addrs = WebEdit.addresses();
      if (!addrs.length) out.push(info('Open', 'http://<this TV\'s address>:' + st.port + '   (the TV reported no network address)'));
      addrs.forEach(function (a, i) { var x = info(i ? 'or' : 'Open this address', a); x.big = true; out.push(x); });
      var pw = info('Password', WebEdit.password()); pw.big = true; out.push(pw);
      out.push(info('Browsers connected', String(st.clients || 0)));
      out.push(info('The computer must be on the same network as the TV.', ''));
    }
    out.push(action('New password', 'Logs out every browser.', function () { WebEdit.newPassword().then(function () { build(); U.toast('New password: ' + WebEdit.password(), 5000); }); }, function () { return on ? '' : WebEdit.password(); }));
    // The high ports and the random one are for networks that block the common ports.
    var restartEd = function () { WebEdit.restart().then(build, function (e) { U.toast(e.message, 5000); build(); }); };
    var rnd = s.editorPort === 'random';
    out.push(choice('Port', 'Change it if another device on your network already uses this one, or if your network blocks it: the high ones (18787 and up) or a random high port often get through.',
      WebEdit.PORTS.concat(['random']), WebEdit.PORTS.map(String).concat([rnd ? 'Random: ' + WebEdit.port() : 'Random high port']),
      function () { return rnd ? 'random' : WebEdit.port(); },
      function (v) { s.editorPort = v; Store.saveSettings(); if (v === 'random') WebEdit.port(); restartEd(); }));
    if (rnd) out.push(action('New random port', 'This TV keeps ' + WebEdit.port() + ' until you choose this.  Saved addresses and bookmarks stop working.', function () { WebEdit.newRandomPort(); restartEd(); }, function () { return String(WebEdit.port()); }));
    return out;
  }

  /* ---------- phone app and web editor: one page ----------
     Two different things that both involve a phone, so they sit together and say which is which:
     the TiviBro app (pair once with its own QR code; a remote, the guide, Movies and Shows, typing,
     backups) and the web editor (any browser).  The app does not need the editor switch on. */
  function connect() {
    var out = [];
    if (phoneOK()) {
      out.push(info('Two ways to use a phone with TiviBro.  The TiviBro app for Android is a remote with the guide, On now, Movies, Shows, My media, reminders, backups and all of these settings; pair it once below.  The web editor works in any browser, for bigger clean-up jobs.  Each works without the other.', ''));
      phone(out);
    }
    editor(out);
    out.push(head('Notices'));
    out = out.concat(also('notices', ['Say when changes arrive']));
    return out;
  }

  /* Pages show what is true now.  When the guide or the channel list finishes loading (or starts),
     the page on screen is drawn again, so Guide last loaded, Last reloaded, each guide source's
     result, Channels with guide data and the public guide's status never show an old value. */
  var liveT = null, lastProg = '';
  function live() {
    if (Views.tab !== 'settings' || UI.modalOpen) return;
    clearTimeout(liveT);
    liveT = setTimeout(function () { if (Views.tab === 'settings' && !UI.modalOpen) build(); }, 250);
  }
  Epg.onUpdate(function (k) { if (!k) live(); });
  Epg.onProgress(function (p) { var k = (p.active ? 1 : 0) + '|' + p.phase; if (k !== lastProg) { lastProg = k; live(); } });

  /* ---------- the TiviBro phone app ---------- */
  function phone(out) {
    var ps = Phone.status, on = !!(ps && ps.on);
    Phone.onChange = function () { if (Views.tab === 'settings' && (SECTIONS[sec] || [])[0] === 'connect' && !stack.length) build(); };
    out.push(head('TiviBro phone app  ·  Android'));
    if (!ps) { Phone.refresh().catch(function (e) { U.toast(e.message, 5000); }); out.push(info('Checking…', '')); return out; }
    out.push(info('Finds this TV, works as a remote with the guide, On now, Movies, Shows and My media, changes every setting here (questions are asked on the phone), lists and cancels reminders, keeps backups, types into the TV, opens the web editor and wakes the TV.  Pair a phone once; it stays paired.', ''));
    out.push(toggle('Phone app connection', on ? 'On.  Paired phones can reach this TV on your network, even when TiviBro is closed.' : 'Off.  Phones can\'t find or reach this TV.', function () { return !!(Phone.status && Phone.status.on); }, function (v) {
      var go = function () { Phone.turn(v).then(function () { build(); U.toast(v ? 'Phone app connection is on' : 'Phone app connection is off'); }, function (e) { U.toast(e.message, 5000); build(); }); };
      if (v || !ps.phones.length) return go();
      UI.confirm('Turn off the phone app connection?  Paired phones stay paired, but can\'t reach this TV until you turn it back on.', 'Turn off', go);
    }));
    // Pairing is the first thing people look for, so it's there even while the connection is off (it turns it on).
    out.push(tvOnly(action('Pair the TiviBro app…', 'Shows the QR code and the code to scan in the TiviBro app (not the phone\'s camera).' + (on ? '' : '  Turns the connection on.'), function () {
      if (on) return Phone.showPair(build);
      Phone.turn(true).then(function () { build(); Phone.showPair(build); }, function (e) { U.toast(e.message, 5000); build(); });
    }, function () { return '›'; })));
    if (on) {
      if (!ps.phones.length) out.push(info('Paired phones', 'none yet'));
      ps.phones.forEach(function (p) {
        out.push(action(I18n.raw(p.name), (p.model ? p.model + '  ·  ' : '') + 'Added ' + when(p.added) + '  ·  Last seen ' + Phone.ago(p.seen), function () {
          UI.menu(I18n.raw(p.name), [
            { label: 'Remove this phone', sub: 'it can no longer reach this TV, until you pair it again', action: function () {
              Phone.forget(p.id).then(function () { build(); U.toast(p.name + ' removed'); }, function (e) { U.toast(e.message, 5000); });
            } },
            { label: 'Cancel', current: true }
          ]);
        }, function () { return '›'; }));
      });
      out.push(action(onBox() ? 'This box\'s name' : 'This TV\'s name', onBox() ? T('How phones show this box.') : T('How phones show this TV.'), function () {
        UI.prompt(onBox() ? T('Name this box') : 'Name this TV', ps.ownName || ps.name, function (n) { Phone.rename(n).then(build, function (e) { U.toast(e.message, 5000); }); });
      }, function () { return Phone.status ? Phone.status.name : ''; }));
      out.push(info('Address', (ps.ips && ps.ips.length ? ps.ips.join(', ') : 'no network address') + ', port ' + ps.port));
      // Turning the TV on from the phone is LG's (Wi-Fi and Bluetooth wake): not a box's.
      if (!onBox()) out.push(info('To turn this TV on from the phone, switch on Turn on via Wi-Fi in the TV\'s settings (General, Devices, External devices, or Connection, depending on the model).', ''));
      out.push(info('Only phones you pair here can connect.  The pairing code never crosses the network, and everything a phone sends is signed with a key only that phone and this TV have.', ''));
    }
    return out;
  }

  /* ---------- updates and about ---------- */
  var lastUpd = '';
  Update.onChange(function (st) {
    if (Views.tab !== 'settings' || (SECTIONS[sec] || [])[0] !== 'about' || stack.length) return;
    var k = st.state + '|' + st.installer;
    if (k !== lastUpd) { lastUpd = k; build(); } else paint();
  });
  var olderCache = null, olderErr = '';
  function rollbackPage() {
    var out = [];
    out.push(info('Pick a release to go back to.  It\'s checked like an update (its fingerprint and TiviBro\'s signature) and installed through the Homebrew Channel.  Before that, everything TiviBro keeps on this TV (settings, channel edits, favorites, reminders) is saved, and a restore point is made.  Recordings, your playlist and My media stay as they are.  Automatic update checks turn off, so the newer version isn\'t offered straight back.', ''));
    if (Update.state.installer === '') { out.push(info('This TV can\'t install by itself', 'Going back needs a rooted TV with the Homebrew Channel.  The releases page on GitHub has every version.')); return out; }
    if (olderCache === null) {
      out.push(info('Looking for earlier releases…', ''));
      Update.earlier().then(function (l) { olderCache = l; olderErr = ''; build(); }, function (e) { olderCache = []; olderErr = e.message; build(); });
      return out;
    }
    if (olderErr) out.push(info('Couldn\'t list them', olderErr));
    else if (!olderCache.length) out.push(info('No earlier releases to go back to', ''));
    olderCache.slice(0, 15).forEach(function (r) {
      out.push(action('TiviBro ' + r.version + (r.pre ? '  (test version)' : ''), (r.published ? when(Date.parse(r.published)) : '') + (firstNote(r) ? '   ·   ' + firstNote(r) : ''), function () {
        UI.confirm(T('Go back to TiviBro {v}?', { v: r.version }), 'Go back and restart', function () { U.toast(T('Saving your settings, then installing {v}…', { v: r.version }), 6000); Update.rollback(r).catch(function (e) { U.toast(e.message, 8000); }); });
      }, function () { return '›'; }));
    });
    out.push(action('Look again', '', function () { olderCache = null; build(); }));
    return out;
  }
  /* Settings > System > Updates: the version running, the newest one, and how to get it (install here, the Homebrew
     Channel, the box's updater or Google Play), plus test versions and going back. */
  function updates() {
    var s = S(), out = [], st = Update.state, r = st.latest, cur = Update.current;
    // On a box from Google Play, Play updates it: TiviBro's version only.  Otherwise the Android app's own updater
    // (update.js boxInstall): the same rows as on a TV, less the Homebrew Channel's.
    if (onBox() && Update.state.installer === '' && Update.state.installerWhy === 'Google Play') return [info('TiviBro', cur + (Update.isPre(cur) ? '   (test version)' : ''))];
    Update.installer();          // finds out once whether this TV can install by itself
    out.push(info('TiviBro', cur + (Update.isPre(cur) ? '   (test version)' : '')));
    var stat = info('Status', ''); stat.value = function () { return Update.describe(); }; out.push(stat);
    if (st.state !== 'installing' && st.state !== 'installed') out.push(action('Check for updates', 'Looks for a newer release on GitHub.', function () { Update.check(false); }));
    if ((st.state === 'available' || st.state === 'installing') && r) {
      out.push(head('TiviBro ' + r.version + (r.pre ? '  (test version)' : '')));
      out.push(info('Released', (r.published ? when(Date.parse(r.published)) : '') + (r.size ? '   ' + (r.size / 1048576).toFixed(1) + ' MB' : '')));
      if (st.state === 'available') {
        // The one thing to do here: in the theme's "go" colour, with a NEW badge, so it isn't missed among the rows.
        if (st.installer === 'hbchannel' || st.installer === 'android' || (onBox() && st.installerWhy !== 'Google Play')) { var go = action('Install ' + r.version + ' now', onBox() ? '' : 'Downloads it, checks its fingerprint and installs it through the Homebrew Channel.  TiviBro then restarts by itself, with all your settings.', function () {
          UI.confirm('Install TiviBro ' + r.version + '?', 'Install and restart', function () { Update.install().catch(function (e) { U.toast(e.message, 6000); }); });
        }, function () { return 'NEW'; }); go.attn = true; out.push(go); }
        else if (st.installer === '' && !onBox()) out.push((function (x) { x.attn = true; return x; })(info('Install it from a computer or the Homebrew Channel', 'This TV can\'t install updates by itself (that needs a rooted TV with the Homebrew Channel).  The release page has the IPK and instructions: github.com/' + Update.REPO + '/releases')));
      }
      out.push(page('What\'s new', '', 'What\'s new in ' + r.version, function () {
        // "*Everywhere*", "*LG webOS TVs*" (release-notes.js): where the lines after them apply, as headings.
        return (r.notes && r.notes.length ? r.notes : ['No notes for this release.']).map(function (n) { var h = NOTE_HEAD.exec(n); return h ? head(h[1]) : info(n, ''); });
      }));
    }
    out.push(head('Update options'));
    out.push(toggle('Check automatically', 'When TiviBro starts and every 6 hours while it is open.  Nothing is installed without asking you.', function () { return s.updateAuto !== false; }, function (v) { s.updateAuto = v; save(); }));
    // On a box: the APK's releases have no test-version choice, the count is in a box's words (update.js countMe), and
    // Android installs: those rows and going back are webOS's.
    // A box counts itself too (update.js countMe): said in a box's words.
    if (onBox()) out.push(toggle('Count this box in the install numbers', 'Once a day, and when a new version first starts, TiviBro says which version it is (and whether it is new or an update), whether this is an Android TV or Fire TV box, and its Android version.  The count also notes the country it came from, to see which languages to add next.  Nothing else: no address is kept, no ID, nothing about your channels or playlists.', function () { return s.countMe !== false; }, function (v) { s.countMe = v; save(); }));
    if (!onBox()) out.push(toggle('Count this TV in the install numbers', 'Once a day, and when a new version first starts, TiviBro says which version it is (and whether it is new or an update) and which webOS this TV has.  The count also notes the country it came from, to see which languages to add next.  Nothing else: no address is kept, no ID, nothing about your channels or playlists.', function () { return s.countMe !== false; }, function (v) { s.countMe = v; save(); }));
    /* Update channel (update.js channel): Beta or Alpha, on TVs and boxes alike (the box's app follows it too).  Release,
       full releases only, is offered once it's the one in use (a full release, or the old switch turned off). */
    var chans = Update.channel === 'release' ? ['beta', 'alpha', 'release'] : ['beta', 'alpha'];
    out.push(choice('Update channel', 'Beta: tested builds that change less often.  Alpha: every new build as it comes out, with new features first and some rough edges.', chans, [T('Beta'), T('Alpha'), T('Full releases only')].slice(0, chans.length), function () { return Update.channel; }, function (v) { Update.setChannel(v); paint(); Update.check(false); }));
    var how = info('Installing on this TV', ''); how.value = function () { var i = Update.state.installer; return i === 'hbchannel' ? 'Yes, through the Homebrew Channel' : i === '' ? 'From a computer only (not rooted)' : 'Checking…'; }; if (!onBox()) out.push(how);
    // Going back (update.js): an earlier release, installed the same checked way, with your settings saved first.
    if (st.state !== 'installing' && st.state !== 'installed' && !onBox()) out.push(page('Go back to an earlier version', 'If an update caused trouble.  Your settings and edits are saved first; recordings and your playlist aren\'t touched.', 'Go back to an earlier version', rollbackPage));
    var sv = Update.snaps();
    if (sv.length) {
      out.push(head('Settings saved before going back'));
      sv.forEach(function (x) {
        // Put back, or delete it (D500: there was no way to clear one).
        out.push(action(T('From {v}', { v: x.from }), when(x.at) + '   ·   ' + T('saved before going back to {v}', { v: x.to }), function () {
          UI.menu(T('From {v}', { v: x.from }), [
            { label: 'Put back and restart', icon: 'history', action: function () { UI.confirm(T('Put back the settings you had in {v}?', { v: x.from }), 'Put back and restart', function () { Update.restore(x).catch(function (e) { U.toast(e.message, 6000); }); }); } },
            { label: 'Delete', icon: 'trash', action: function () { Update.forget(x); U.toast(T('Deleted')); build(); } }
          ]);
        }, function () { return T('Put back') + ' ›'; }));
      });
    }
    out.push(head('About'));
    var credit = U.el('div', 'tmdb-credit'), logo = U.el('img');
    logo.src = 'img/tmdb.svg'; logo.alt = 'TMDB'; logo.width = 120;
    credit.appendChild(logo); credit.appendChild(U.el('span', '', T('This product uses the TMDB API but is not endorsed or certified by TMDB.')));
    out.push({ preview: true, el: credit });
    out.push(info('Made by OhMyBahGosh', 'github.com/' + Update.REPO));
    out.push(page('Open-source licenses and credits', 'TiviBro is MIT licensed.  What it is built with, and the services it uses.', 'Open-source licenses and credits', licenses));
    return out;
  }

  /* What TiviBro is built with and their licenses, the same list as THIRD-PARTY-NOTICES.md (which ships beside
     index.html with the license texts it names). */
  function licenses() {
    var L2 = function (name, lic) { var it = info(I18n.raw(name), ''); it.value = function () { return lic; }; it.raw = true; return it; };
    return [
      info('TiviBro is free software under the MIT License, copyright (c) 2026 OhMyBahGosh.  The full texts of every license below are in the app\'s package (THIRD-PARTY-NOTICES.md) and at github.com/' + Update.REPO + '.', ''),
      head('In the app'),
      L2('hls.js ' + (window.Hls && Hls.version || '1.6.19'), 'Apache-2.0'),
      L2('mpegts.js 1.8.0 (with TiviBro\'s changes)', 'Apache-2.0'),
      L2('dash.js 4.7.4', 'BSD-3-Clause'),
      L2('QR Code Generator, Kazuhiko Arase', 'MIT'),
      L2('Roboto and Roboto Mono (digits)', 'Apache-2.0'),
      L2('DejaVu Sans (symbols)', 'Bitstream Vera')
    ].concat(onBox() ? [
      // The Android app around the page on a box: the box's own player and the helper's Node.
      head('In the Android app'),
      L2('AndroidX Media3 1.11.1 (the box\'s player)', 'Apache-2.0'),
      L2('Node.js 18.20.4 (nodejs-mobile, runs the network helper)', 'MIT'),
      L2('AndroidX and Kotlin', 'Apache-2.0')
    ] : []).concat([
      head('In the network helper'),
      L2('FFmpeg 7.1.1 (the audio converter)', 'LGPL v3+'),
      L2('Mbed TLS 3.6.5', 'Apache-2.0'),
      info('FFmpeg is unmodified, built from ffmpeg.org/releases/ffmpeg-7.1.1.tar.xz by scripts/ffmpeg/build.sh in TiviBro\'s repository.  It runs as a separate program, which you can replace with your own build.', ''),
    ]).concat(onBox() ? [] : [
      // LG TVs only (rooted ones), so not on a box.
      L2('DTS Restore Plus, by josippapez', 'LGPL-2.1'),
      info('DTS and TrueHD on a rooted TV come from the DTS Restore Plus project (github.com/josippapez/dts_restore_plus), with big thanks to josippapez and everyone who tested it.  Downloaded only when you turn it on, unchanged, with its licenses and source offer.', '')
    ]).concat([
      head('Services and data, with thanks'),
      L2('TMDB', 'Movie and show details and posters'),
      info('This product uses the TMDB API but is not endorsed or certified by TMDB.', ''),
      L2('TheTVDB', 'Show details without a TMDB token'),
      info('Metadata provided by TheTVDB.  Please consider adding missing information or subscribing (thetvdb.com).', ''),
      L2('Trakt', 'Watched history and lists'),
      info('TiviBro uses Trakt but is not endorsed or certified by Trakt.', ''),
      L2('OpenSubtitles.com', 'Subtitles'),
      L2('Open-Meteo', 'Weather by the clock, CC BY 4.0'),
      info('Weather data by Open-Meteo.com (open-meteo.com), under CC BY 4.0.', ''),
      L2('FlixPatrol', 'Top 10s of the streaming services'),
      info('Top 10 data from FlixPatrol (flixpatrol.com), used with their permission.', ''),
      L2('FIS', 'The Alpine skiing schedule'),
      info('Alpine skiing World Cup schedule from FIS, the International Ski and Snowboard Federation (fis-ski.com).', ''),
      L2('TheIntroDB', 'Skip times'),
      L2('IntroDB', 'Skip times, ODbL'),
      info('Contains information from IntroDB (introdb.app), made available under the Open Database License (ODbL).', ''),
      L2('tv-logo/tv-logos', 'Logos, CC BY-SA / BY-NC-SA'),
      L2('iptv-org/database', 'Logos, Unlicense'),
      info('Channel logos are trademarks of their owners.', ''),
      L2('epg.pw, iptv-epg.org, epgshare01, i.mjh.nz, EPGTalk', 'Public guides')
    ]);
  }

  // Each section's page, by id, so reordering SECTIONS can never show one section under another's name.
  /* ---------- channel and group names (the playlist in use) ---------- */
  function names() {
    var p = Store.playlist, out = [info('For ' + (p.name || 'this playlist') + '.  Each playlist has its own rules (Playlists > the playlist).  The provider\'s names stay as they are: TiviBro only changes how they show.', '')];
    return out.concat(namesPage(p));
  }

  /* ---------- backups and restore points ---------- */
  var snapsCache = null, snapsAt = 0;
  function loadSnaps() {
    if (snapsAt && Date.now() - snapsAt < 3000) return;
    snapsAt = Date.now();
    WebEdit.runData('listSnaps', {}).then(function (r) { snapsCache = r.data || []; live(); }, function () { snapsCache = []; live(); });
  }
  /* Backups on a USB drive in the TV (service/usbbackup.js): the same locked file the web editor downloads, in
     "TiviBro Backups" on the drive, so it can go back on this TV, another one, or through the web editor.  The helper
     reaches USB drives on a rooted TV only, so the rows show when it sees one. */
  var usbBk = null, usbBkAt = 0;
  function usbBkCall(body) {
    var u = 'http://127.0.0.1:' + Net.port + '/companion/usbbackup';
    return Net.ctlFetch(u, body ? { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); return j; }); });
  }
  function loadUsbBk(force) {
    if (!Net.port || !Net.ctlFetch || (!force && usbBkAt && Date.now() - usbBkAt < 5000)) return;
    usbBkAt = Date.now();
    usbBkCall().then(function (j) { usbBk = j; live(); }, function () { usbBk = { drives: [], files: [] }; live(); });
  }
  // Save: a passphrase (asked twice), then the backup locked and written by the helper.
  function usbBkSave() {
    UI.prompt(T('Passphrase for this backup'), '', function (pass) {
      if (!pass || pass.length < 8) return U.toast(T('Pick a passphrase of at least 8 characters to protect the backup.'), 6000);
      UI.prompt(T('The same passphrase again'), '', function (again) {
        if (again !== pass) return U.toast(T('The two passphrases are not the same.  Nothing was saved.'), 6000);
        U.toast(T('Saving the backup to the USB drive…'), 4000);
        Backup.create().then(function (b) { return usbBkCall({ save: b, pass: pass }); }).then(function (r) {
          Store.settings.lastBackup = Date.now(); Store.saveSettings();
          U.toast(I18n.raw(I18n.t('Saved on the USB drive: {x}', { x: r.name })), 6000); loadUsbBk(true); build();
        }, function (e) { U.toast(e.message, 7000); });
      }, '', true);
    }, T('It locks the backup, which holds your logins.  You need it to restore.'), true);
  }
  // Restore: its passphrase, then Backup.restore as the web editor's does (TiviBro starts again).
  function usbBkRestore(f) {
    UI.prompt(T('Passphrase for this backup'), '', function (pass) {
      U.toast(T('Opening the backup…'), 3000);
      usbBkCall({ read: f.name, drive: f.drive, pass: pass }).then(function (r) {
        UI.confirm(I18n.raw(I18n.t('Put back the backup from {x}?', { x: when(f.at) })), T('Restore'), function () {
          Backup.restore(r.data).then(function () { U.toast(T('Backup restored.  TiviBro is restarting…'), 4000); setTimeout(function () { location.reload(); }, 1500); },
            function (e) { U.toast(e.message, 7000); });
        });
      }, function (e) { U.toast(e.message, 7000); });
    }, '', true);
  }
  function usbBackupRows() {
    loadUsbBk(false);
    if (!usbBk || !usbBk.drives || !usbBk.drives.length) return [];
    var out = [head('On a USB drive')];
    out.push(action('Save a backup to the USB drive', 'Locked with a passphrase you pick, in the TiviBro Backups folder on the drive.  It can go back on this TV or another one, or through the web editor from a computer.', usbBkSave));
    (usbBk.files || []).slice(0, 10).forEach(function (f) {
      out.push(action(I18n.raw(f.name.replace(/\.tivibro$/, '')), when(f.at) + (usbBk.drives.length > 1 ? '   ·   ' + f.drive : ''), function () { usbBkRestore(f); }, function () { return T('Restore') + ' ›'; }));
    });
    return out;
  }
  /* Settings > Backups: backups (the phone app, the web editor, a USB drive) and restore points on the TV, with what
     each holds. */
  function backups() {
    var out = [];
    loadSnaps();
    out.push(info('Two kinds of safety net.  A backup holds everything (playlists with their logins, groups, favorites, names, guide matches, settings, and your accounts: My media, Plex, Jellyfin, Trakt, OpenSubtitles) and lives off the TV, always encrypted: in the TiviBro phone app, or as a locked file from the web editor.  A restore point lives on this TV and puts back your channel edits (groups, hidden items, names, guide matches) for this playlist.', ''));
    out.push(head('Backups'));
    out.push(phoneDoes('backups', action('In the TiviBro phone app', 'Backups > Back up now, or every week by itself.  Restore puts one back on this TV or a new one.', function () { U.toast('Open the TiviBro app on your phone, then Backups', 5000); })));
    out.push(phoneDoes('editor', action('As a file, from the web editor', 'Backups and restore points > Download a locked backup.  It needs a passphrase you choose.', function () { WebEdit.showJoin('backup', build); }, function () { return '›'; })));
    out[out.length - 1].epage = 'backup';
    out.push(info('Last backup', Store.settings.lastBackup ? when(Store.settings.lastBackup) : 'none yet'));
    // Some parts of Settings to your other TVs and boxes (share.js settings-out / settings-in), from the phone app.
    out.push(phoneOnly('copy-settings', action('Copy settings to another TV or box…', 'Pick the parts (Appearance, Playback, Audio and subtitles, the guide, Movies and shows, notifications, parental controls, the remote\'s buttons, language) and the TVs and boxes paired with your phone.  Playlists stay as they are.', needPhone)));
    out = out.concat(usbBackupRows());
    out.push(head('Restore points on this TV'));
    out.push(action('Save a restore point now', 'TiviBro also saves one before big changes: Smart clean-up, the set-up tour, changes sent from the web editor.', saveSnapNow));
    if (snapsCache === null) out.push(info('Loading…', ''));
    else if (!snapsCache.length) out.push(info('No restore points yet', ''));
    else snapsCache.slice(0, 40).forEach(function (x) {
      out.push(action(x.name ? I18n.raw(x.name) : 'Restore point', when(x.at) + (x.kind === 'auto' ? '   saved by itself' : ''), function () {
        UI.menu(x.name ? I18n.raw(x.name) : 'Restore point', [
          { label: 'Restore it', sub: 'your current edits are saved as a restore point first', action: function () {
            UI.confirm('Put back "' + (x.name || 'this restore point') + '"?', 'Restore', function () { WebEdit.runData('restoreSnap', { id: x.id }).then(function (r) { U.toast(r.msg, 5000); snapsAt = 0; loadSnaps(); }, function (e) { U.toast(e.message, 5000); }); });
          } },
          { label: 'Delete it', action: function () { WebEdit.runData('deleteSnap', { id: x.id }).then(function (r) { U.toast(r.msg); snapsAt = 0; loadSnaps(); }, function (e) { U.toast(e.message, 5000); }); } },
          { label: 'Cancel', current: true }
        ]);
      }, function () { return '›'; }));
    });
    return out;
  }

  /* Save a restore point now: OK on the first row saves it under a name made up here (the date and time, and how many
     channels), so nothing needs typing with the remote (discussion #36); Type a name… opens the keyboard. */
  function saveSnapNow() {
    var n = typeof Library !== 'undefined' && Library.count ? Library.count() : 0;
    var auto = when(Date.now()) + (n ? '  ·  ' + I18n.t('{n} channels', { n: n.toLocaleString(U.loc ? U.loc() : undefined) }) : '');
    function make(v) { WebEdit.runData('makeSnap', { name: v }).then(function (r) { U.toast(r.msg); snapsAt = 0; loadSnaps(); }, function (e) { U.toast(e.message, 5000); }); }
    UI.menu('Save a restore point now', [
      { label: 'Save it', sub: I18n.raw(auto), current: true, action: function () { make(auto); } },
      { label: 'Type a name…', action: function () { UI.prompt('Name the restore point', '', function (v) { make(v || auto); }, 'For example: Before hiding sports'); } },
      { label: 'Cancel' }
    ]);
  }

  /* ---------- updates, about and diagnostics ---------- */
  /* ---------- Language (app/js/i18n.js) ----------
     Automatic is the TV's menu language.  The languages are listed in their own names (and in English), so
     the right one can be found whatever TiviBro is showing. */
  function language() {
    var out = [], d = I18n.detected(), cur = I18n.setting();
    function pickIt(code) {
      I18n.use(code, function () {
        U.toast(code === 'auto' ? (onBox() ? T('Language: automatic, the box\'s language') : T('Language: automatic, the TV\'s language')) : I18n.t('Language: {x}', { x: I18n.name(code) }));     // by its code: asked from a phone, lang() is the phone's here
        build();
      });
    }
    out.push(info(onBox() ? T('TiviBro is in the box\'s own language unless you choose one here.  Anything not translated yet shows in English.') : T('TiviBro is in the TV\'s own language unless you choose one here.  Anything not translated yet shows in English.'), ''));
    var tvName = d.supported ? I18n.name(d.code) : d.locale + ' (English: not in TiviBro yet)';
    var auto = action(onBox() ? 'Automatic: the box\'s language' : 'Automatic: the TV\'s language', onBox() ? T('The box is set to {x}.', { x: tvName }) : T('The TV is set to {x}.', { x: tvName }), function () { pickIt('auto'); }, function () { return cur === 'auto' ? '✓' : ''; });
    out.push(auto);
    out.push(head('Languages'));
    I18n.langs().forEach(function (l) {
      var it = action(l.name, l.code === I18n.lang() ? '' : T(l.english), function () { pickIt(l.code); }, function () { return cur === l.code ? '✓' : ''; });
      it.raw = true;                  // "Español" stays "Español" whatever TiviBro is in
      out.push(it);
    });
    out.push(info('Something reads wrong, or you\'d like TiviBro in your language?  Settings > System > Report a problem, or a discussion on GitHub.', ''));
    return out;
  }

  function about() {
    var out = updates();
    out.push(head('Diagnostics'));
    return out.concat(diag(), [provRow()]);
  }
  /* Provider status (provstatus.js): is it the provider?  What's wrong with it in plain words, and what to send
     them.  Last on the page: the phone app opens the pages above it by their place. */
  function provRow() {
    return page('Provider status', 'Whether your provider\'s server answers, and what to tell them when it doesn\'t.', 'Provider status', provPage, function () {
      return typeof ProvStatus !== 'undefined' && ProvStatus.now().length ? 'Problem' : 'OK';
    });
  }
  function provPage() {
    var out = [], list = typeof ProvStatus !== 'undefined' ? ProvStatus.now() : [];
    if (!list.length) out.push(info('Your provider answers normally', 'Nothing failing in the last few minutes'));
    list.forEach(function (d) {
      out.push(head(I18n.raw(d.host)));
      out.push(info(d.title, U.hhmm(d.since)));
      out.push({ label: d.text, sub: (d.netOk ? T('Other sites answer, so the TV\'s internet works: this is on your provider\'s side.') : T('Other sites haven\'t been checked yet: Check now looks.')) + '  ' + d.n + ' ' + T('failed requests'), info: true, value: function () { return ''; } });
      out.push({ label: 'What to tell your provider', sub: I18n.raw(d.tell), info: true, value: function () { return ''; } });
    });
    out.push(action('Check now', 'Asks your provider\'s server and another site on the internet, then says what it found.', function () {
      U.toast('Checking…', 3000);
      ProvStatus.checkNow().then(function (r) {
        var bad = r.providers.filter(function (x) { return !x.ok; });
        U.toast(bad.length ? (r.internet ? T('Your internet works; your provider\'s server doesn\'t answer') + ' (' + bad.map(function (x) { return x.code; }).join(', ') + ')' : T('Neither your provider nor other sites answer: check the TV\'s internet connection')) : T('Your provider answers normally'), 7000);
        build();
      });
    }));
    return out;
  }

  /* Fix a problem (System, first row): the common problems in plain words, what to try first, and the
     settings that matter for each, one press away (jump: the setting's own row, found like Search finds it). */
  function jump(label, why) {
    var it = action(label, why, function () { var r = findIndex().filter(function (x) { return x.label === label; })[0]; if (r) goFound(r); else U.toast(T('That setting isn\'t on this TV.')); }, function () { return '›'; });
    it.cls = 'jump'; return it;
  }
  function tip(text) { return { label: text, info: true, cls: 'tip', value: function () { return ''; } }; }
  /* Settings > Fixes: what to try for each common problem (channels freezing, no sound, the guide, the helper and the
     rest), each under its own heading. */
  function fixes() {
    // Its rows are what to try, advanced or not: none moves to the Advanced heading here (fixes.adv).
    // Each problem in place, under its own heading (they were a page each).
    function prob(label, sub, rows) { return [head(label)].concat(rows()); }
    return [].concat.apply([], [
      prob('Channels freeze or buffer', 'Pictures stop, or the circle spins.', function () { return [
        tip('Most freezes are the stream itself: try the same channel in another app, or another version of it (HD, FHD, backup).  Then the settings below, one at a time.'),
        jump('Buffer profile', 'More buffer: fewer freezes, a little slower to start.'), jump('Stream format', 'HLS copes better with a weak connection, MPEG-TS switches faster.'),
        jump('Memory-safe playback', 'On a TV with 1 or 2 GB, or when TiviBro closes while playing.'),
        action('Speed test', 'Your internet and your provider\'s speed, and what that is enough for.', function () { Diag.speedTest(); }),
        action('Run connection test', 'Checks the helper, the login, the channel list, a stream and the guide, step by step.', function () { Diag.run(); })]; }),
      prob('A channel won\'t play', 'A black screen, an error, or it keeps reconnecting.', function () { return [
        tip('If several channels fail at once, it is usually the provider: Provider status says so, and what to tell them.'),
        jump('Provider status', 'Whether your provider answers, right now.'), jump('When a channel stops working', 'Switch to another version of the channel by itself.'),
        jump('Player engine', 'The TV player plays some streams the built-in one can\'t, and the other way round.'), jump('Connection', 'Through the network helper (most providers) or straight from the TV.'),
        action('Run connection test', 'Checks the helper, the login, the channel list, a stream and the guide, step by step.', function () { Diag.run(); })]; }),
      prob('No guide, or the wrong programmes', 'Empty rows, or programmes from another channel or time.', function () { return [
        tip('A channel with the wrong programmes: Hold OK on it in the Guide > Choose guide channel.  Every programme too early or late: the time offset below.'),
        jump('Provider guide', 'Per channel, or the full file.'), jump('Guide sources', 'Add an XMLTV address when your provider has none.'), jump('Public guide fill-in', 'Free guides for channels nothing else covers.'),
        jump('Provider guide time offset', 'When every programme is too early or too late.'), jump('Reload guide now', 'Read the guide again now.')]; }),
      // The tip speaks of LG TVs: a box gets the rows without it.
      prob('No sound, or the wrong language', 'Silence, or another language than you want.', function () { return [
        onBox() ? null : tip('In fullscreen, OK > Audio picks another track for what is playing.  Movies with DTS sound have no sound on many LG TVs: the converter below fixes that.'),
        jump('Audio language', 'The language tried first.'), jump('Prefer surround sound', 'The 5.1 or Dolby track when there is one.'), jump(onBox() ? 'Convert audio the box can\'t play' : 'Convert audio the TV can\'t play', onBox() ? T('DTS and TrueHD the box can\'t play or pass on.') : T('DTS and TrueHD on LG TVs.'))].filter(Boolean); }),
      prob('Subtitles or captions', 'Missing, too small, or out of time.', function () { return [
        tip('In fullscreen, OK > Subtitles picks a track, Find subtitles gets them from OpenSubtitles, and Timing moves them earlier or later.'),
        jump('Subtitles automatically', 'On whenever a stream has them.'), jump('Closed captions', 'For live TV channels that send them.'), jump('Subtitle size', 'Bigger or smaller.'),
        jump(Subs.configured ? 'OpenSubtitles key saved' : 'Set up OpenSubtitles…', 'Needed for Find subtitles.')]; }),
      prob('Movies or shows are missing', 'Movies and Shows, or My media, are empty or not all there.', function () { return [
        tip('Movies and Shows come from your provider and load again with the playlist, or on their own with Reload movies and shows now.  My media scans your own libraries: Green on My media scans again.'),
        jump('Reload movies and shows now', 'Titles added since they last loaded.'), jump('Opens on', 'Home, or the list of categories.'), jump('Scan all libraries', 'Look for added and removed movies and episodes.'), jump('Fetch details for all', 'Posters and details from TMDB.')]; }),
      prob('TiviBro closed by itself, or is slow', 'It quits while playing, or the screens are slow.', function () { return [
        tip('TiviBro says what it was doing when it closed, and offers to send a report.  On TVs with 1 or 2 GB, these settings help most.'),
        jump('Memory-safe playback', 'Holds less video in memory.'), jump('Seek previews', 'Off frees the memory a 4K movie\'s pictures take.'), jump('Public guide fill-in', 'Fewer countries means less to read.'), jump('Keep past days', 'Fewer days of catch-up guide.'),
        jump('Preview on the Channels screen', 'Off for the snappiest list on slow TVs.'), jump('Report a problem', 'Sends this TV\'s details and log, logins taken out.')]; })
    ]);
  }
  fixes.adv = true;
  /* The twelve sections, from the pages they hold (see SECTIONS and PAGES). */
  function playlistsSection() { return playlists(); }
  function channelsSection() { return groups(); }

  function playbackSection() { return playback(); }

  /* ---------- recording and live pause (record.js, recordings.js, service/record.js, timeshift.js) ---------- */
  /* Format a USB drive (Record.format; service/record.js formatDrive): which drive, which format (each with what it's
     good and bad at, exFAT recommended), a last warning, then its progress.  The helper has webOS mount it again by
     itself; when that doesn't take, the end says to unplug it and plug it back in. */
  var FORMATS = [
    { id: 'exfat', label: 'exFAT (recommended)', sub: 'Big files, and Windows, Mac and most TVs read it.  Unplugging it while it writes can damage what was being written.' },
    { id: 'ntfs', label: 'NTFS', sub: 'Big files, and copes best with a power cut.  For big hard drives used with Windows.  A Mac reads it but can\'t write to it.' },
    { id: 'vfat', label: 'FAT32', sub: 'Nearly everything reads it, old devices too.  Files stop at 4 GB: big films won\'t download, and recordings come in parts.' }
  ];
  // The steps above, from Settings > Recording > Format a USB drive.  gb: the page's size words.
  function formatDrive(R, gb) {
    var FS = { exfat: 'exFAT', ntfs: 'NTFS', vfat: 'FAT32', fuseblk: 'NTFS', msdos: 'FAT', ext4: 'ext4' };
    var name = function (d) { return (d.model ? d.model + ' (' + d.name + ')' : d.name + '  ·  ' + gb(d.sizeMB)) + (d.fs ? '  ·  ' + (FS[d.fs] || d.fs) : ''); };
    R.formatInfo().then(function (j) {
      if (!j.can) return U.toast(T('Formatting a drive needs a rooted TV (the Homebrew Channel).'), 7000);
      if (!j.drives.length) return U.toast(T('No USB drive TiviBro can format is plugged in.'), 6000);
      var pick = function (d) {
        UI.menu(I18n.raw(T('Format {x} as', { x: name(d) })), FORMATS.map(function (f) { return { label: f.label, sub: f.sub, current: f.id === 'exfat', action: function () { sure(d, f); } }; }));
      };
      if (j.drives.length === 1) pick(j.drives[0]);
      else UI.menu('Which drive?', j.drives.map(function (d) { return { label: I18n.raw(name(d)), action: function () { pick(d); } }; }));
    }, function (e) { U.toast(e && e.message || 'No answer from the helper', 6000); });
    function sure(d, f) {
      UI.menu(I18n.raw(T('Erase everything on {x}?', { x: name(d) })), [
        { label: 'Cancel', current: true },
        { label: I18n.raw(T('Erase it and format as {x}', { x: FS[f.id] })), sub: 'Everything on it is gone for good, TiviBro\'s recordings and downloads too.', action: function () { go(d, f); } }
      ]);
    }
    function go(d, f) {
      U.toast(T('Formatting {x}…', { x: d.name }), 4000);
      R.format(d.name, f.id).then(function () { watch(0); }, function (e) { U.toast(e && e.message || 'No answer from the helper', 7000); });
      function watch(n) {
        R.formatInfo().then(function (j) {
          var job = j.job || {};
          if (job.status === 'running' && n < 400) return setTimeout(function () { watch(n + 1); }, 1500);
          // Mounted again by itself (the TV may ask whether to browse its files), or, if not, a replug by hand.
          if (job.status === 'done') UI.menu(I18n.raw(T('Formatted as {x}', { x: FS[f.id] })), [{ label: 'OK', sub: I18n.raw(job.mounted ? T('It\'s ready for recordings and downloads.  If the TV asks whether to browse its files, press Back.') : T('Unplug the drive and plug it back in, so the TV uses it again.')), current: true }]);
          else U.toast(T('Formatting didn\'t finish: {x}', { x: job.error || T('no answer from the helper') }), 8000);
          R.drives().then(build, function () {});
          // After a failure the helper plugs the drive in again (up to about 25 s): the list once more when it's back.
          if (job.status === 'failed') setTimeout(function () { R.drives().then(build, function () {}); }, 26000);
        }, function () { if (n < 400) setTimeout(function () { watch(n + 1); }, 3000); });
      }
    }
  }
  // Settings > Recording and live pause: where it records, the drive and share, padding, live pause and the rest.
  function recordingPage() {
    var s = S(), out = [], R = typeof Record !== 'undefined' ? Record : null, sp = R && R.space;
    var gb = function (mb) { return mb >= 1024 ? (mb / 1024).toFixed(1) + ' GB' : Math.max(0, mb) + ' MB'; };
    out.push(head('Where it records'), info('Where', ''));
    out[out.length - 1].value = function () {
      var x = R && R.space, sh = R && R.share, shName = sh ? sh.name || sh.host : '';
      var shText = sh ? T('Network share: {x}', { x: shName }) + (sh.freeMB > 0 ? ', ' + T('{x} free', { x: gb(sh.freeMB) }) : '') : '';
      // On a box: the drive by its own name (the box's storage, a USB drive, an SD card; record.js drives()).
      if (x && onBox()) return T('{d}, {x} free of {y}', { d: x.name || T('The box\'s storage'), x: gb(x.freeMB), y: gb(x.totalMB) }) + (sh ? '  ·  ' + shText : '');
      return x ? T('USB drive, {x} free of {y}', { x: gb(x.freeMB), y: gb(x.totalMB) }) + (sh ? '  ·  ' + shText : '') : sh ? shText : R && R.canPause() ? T('No USB drive: pause uses the TV\'s own storage (10 minutes)') : T('No USB drive');
    };
    // webOS words for a TV with no drive or share yet: a box always has its own storage (TIVIBRO_DRIVES), so not there.
    if (!sp && !(R && R.share) && !onBox()) out.push(info('Record to a USB drive on a rooted TV, or to a network share on any TV.  webOS keeps USB drives from apps installed in developer mode; on a rooted TV (the Homebrew Channel) TiviBro\'s helper reaches them.  A network share works without root: a Windows or Samba share (a PC, Mac, NAS or router) or WebDAV (Synology, QNAP, TrueNAS, Unraid, Nextcloud).  Add it as a library in My media, then choose it below.  Live pause then goes there too, for hours.  Without either, live pause keeps up to 10 minutes in the TV\'s own storage.', ''));
    // A network share: a WebDAV or Windows (SMB) library from My media (its address and login).
    if (R) out.push(action('Network share', onBox() ? T('Record to a share on your network (a PC, Mac or NAS) instead of the box.  Choose one of your My media libraries on a Windows share or WebDAV.  Live pause goes there too.') : T('Record to a share on your network (a PC, Mac or NAS): no USB drive or root needed.  Choose one of your My media libraries on a Windows share or WebDAV.  Live pause goes there too.'), function () {
      var libs = typeof MediaStore !== 'undefined' ? MediaStore.sources().filter(function (x) { return x.type === 'webdav' || x.type === 'smb'; }) : [];
      var items = libs.map(function (x) { var where = x.type === 'smb' ? '\\\\' + (x.host || x.server) + '\\' + x.share : x.address; return { label: x.name || where, icon: 'folder', sub: where, action: function () {
        U.toast(T('Checking that TiviBro can write there…'), 3000);
        R.setShare(MediaStore.source(x.id)).then(function () { U.toast(T('Recording to {x}', { x: x.name || x.address }), 4000); build(); }, function (e) { U.toast(e && e.message || 'No answer from the helper', 7000); });
      } }; });
      if (!libs.length) items.push({ label: 'No network library yet', sub: 'Settings > My media > Add a library > Windows or network share (or WebDAV), then come back here.' });
      if (R.share) items.push({ label: 'Stop recording to a share', icon: 'stop', action: function () { R.setShare(null).then(build, function () {}); } });
      UI.menu('Network share', items);
    }, function () { var sh = R.share; return sh ? (sh.name || sh.host) + ' ›' : T('None') + ' ›'; }));
    /* A drive with two or more partitions (discussion #199): which one recordings and live pause use.  The list is
       what the helper last said; the first partition is used until one is picked. */
    if (R && R.parts && R.parts.length > 1) out.push(choice(onBox() ? T('Drive') : T('USB drive'), onBox() ? T('Where on the box recordings go: its own storage, a USB drive or an SD card.  In a Movies folder they stay if TiviBro is removed, and Plex or Kodi on the box can see them; live pause then uses TiviBro\'s own folder.') : T('The drive\'s partition recordings and live pause go to.'), R.parts.map(function (d) { return d.name; }),
      R.parts.map(function (d) { return (d.model ? d.model + ' (' + d.name + ')' : d.name) + (d.freeMB >= 0 ? '  ·  ' + T('{x} free', { x: gb(d.freeMB) }) : ''); }),
      function () { return R.pick && R.parts.some(function (d) { return d.name === R.pick; }) ? R.pick : R.parts[0].name; },
      function (v) { R.setDrive(v).then(build, function (e) { U.toast(e && e.message || 'No answer from the helper', 6000); }); }));
    // Formatting a drive for recordings and downloads (a rooted TV; on a box, Android's own Settings > Storage does it).
    if (R && R.formatInfo && !onBox()) out.push(action('Format a USB drive…', 'Erases a drive and makes it ready for recordings and downloads, in the format you pick (exFAT is recommended).  Needs a rooted TV.', function () { formatDrive(R, gb); }, function () { return '›'; }));
    /* On a box, Android formats drives itself (Settings > Storage, or the Fire TV's Settings) and mounts them again
       on its own, so TiviBro opens that page and says what to pick there. */
    if (R && onBox() && Platform.storage) out.push(action('Format a USB drive…', 'Android formats drives itself: this opens the box\'s storage settings.  Pick the drive there, then Format or Erase (as portable storage, for recordings and downloads you can take to another device).', function () {
      if (!Platform.storage()) U.toast(T('This box didn\'t open its settings.  Open Settings > Storage on the box yourself.'), 6000);
    }, function () { return '›'; }));
    if (R && R.share && sp) out.push(choice('Record to', onBox() ? T('With both the box\'s drive and a network share, where new recordings go.') : T('With both a USB drive and a network share, where new recordings go.'), ['', 'share'], [onBox() ? T('The box') : T('USB drive'), T('Network share')],
      function () { return s.recTo === 'share' ? 'share' : ''; }, function (v) { s.recTo = v; save(); }));
    if (R) out.push(action('Open Recordings', 'Watch, stop, cancel or delete recordings.', function () { Views.switchTab('recordings'); }, function () { var n = R.recs.length; return n ? n + ' ›' : '›'; }));
    out.push(head('Recording'));
    out.push(choice('Start early', 'Minutes before a scheduled programme\'s start, in case it starts early or the guide is off.', [0, 1, 2, 5, 10], ['On time', '1 minute', '2 minutes', '5 minutes', '10 minutes'],
      function () { return s.recPadBefore == null ? 2 : +s.recPadBefore; }, function (v) { s.recPadBefore = v; save(); }));
    out.push(choice('Keep going after', 'Minutes after the programme\'s end, for a game or show that runs late.', [0, 2, 5, 10, 15, 30], ['On time', '2 minutes', '5 minutes', '10 minutes', '15 minutes', '30 minutes'],
      function () { return s.recPadAfter == null ? 5 : +s.recPadAfter; }, function (v) { s.recPadAfter = v; save(); }));
    if (R) out.push(action('Delete watched recordings', 'The ones you\'ve watched (Settings > Movies and shows > Count as watched at).', function () {
      var done = R.recs.filter(function (r) { var p = R.posOf(r.id); return r.status === 'done' && p && p.d && (U.isWatchedAt || function (p, d) { return d > 0 && (p >= d * 0.9 || p > d - 60); })(p.t, p.d); });
      if (!done.length) { U.toast(T('Nothing watched to the end yet')); return; }
      UI.confirm(T('Delete {n} watched recordings?', { n: done.length }), 'Delete', function () { (function one(i) { if (i >= done.length) { U.toast(T('Deleted {n} recordings', { n: done.length })); return build(); } R.remove(done[i].id).then(function () { one(i + 1); }, function () { one(i + 1); }); })(0); });
    }));
    out.push(head('Live pause'));
    out.push(toggle('Pause live TV', onBox() ? T('Pause keeps the channel, and Play carries on from where you paused, with ◀ ▶ to go back and forth in it, up to 2 hours on the box or a network share.  Off: pause holds for as long as the player\'s buffer, then Play is live.') : T('Pause keeps the channel, and Play carries on from where you paused, with ◀ ▶ to go back and forth in it.  On a USB drive (a rooted TV) or a network share it keeps up to 2 hours; without either, up to 10 minutes in the TV\'s own storage.  Off: pause holds for as long as the player\'s buffer, then Play is live.'),
      function () { return s.livePause !== false; }, function (v) { s.livePause = v; save(); }));
    if (R && R.share && !sp) out.push(toggle('Live pause on the network share', 'Keeps paused TV on the share chosen for recordings, up to 2 hours.  Off: the TV\'s own storage, 10 minutes.',
      function () { return R.pauseShare; }, function (v) { R.setSharePause(v).then(build, function (e) { U.toast(e && e.message || 'No answer from the helper', 6000); }); }));
    out.push(choice('Rewind buffer', onBox() ? T('Keeps the channel you watch fullscreen on the box or a network share the whole time, so ◀ goes back to something you just missed without pausing first (like a DVR).  Channels start a second or two slower.  Needs Pause live TV on.') : T('Keeps the channel you watch fullscreen on the USB drive or network share the whole time, so ◀ goes back to something you just missed without pausing first (like a DVR).  Channels start a second or two slower, and the drive or share is written all the time.  Needs Pause live TV on, and a USB drive or a network share.'),
      [0, 30, 60, 120], ['Off', '30 minutes', '1 hour', '2 hours'], function () { return +s.rewindBuffer || 0; }, function (v) { s.rewindBuffer = v; save(); }));
    out.push(head('Buttons'));
    // A Magic Remote's words: an LG TV's remote, not a box's.
    if (!onBox()) out.push(info('A Magic Remote has no Pause or REC button: in fullscreen, OK opens the quick menu, which starts with Pause, Rewind and Record, and in the guide Hold OK has Record.  On a remote with ● REC, it records what\'s on (in the guide, the programme you\'re on).  Any button can be set to Record or Recordings: Remote and buttons.', ''));
    out.push(link('Remote and buttons', 'What each button does in the player, the guide and the lists.', 'remote'));
    return out;
  }
  function systemSection() {
    // An update ready: first thing on the page, in the "go" colour, so it can't be missed (it was one row among many).
    var st = typeof Update !== 'undefined' ? Update.state : null, top = [];
    if (st && st.state === 'available' && st.latest) {
      /* A box installs with its own updater (installer 'android'), as a rooted TV does with the Homebrew Channel; it
         said "Install it from a computer or the Homebrew Channel" on a Shield, as that line's value pill. */
      var v = st.latest.version, self = st.installer === 'hbchannel' || st.installer === 'android' || (onBox() && st.installerWhy !== 'Google Play');   // a box not from Google Play installs itself, known or not yet
      var ready = self
        ? action('TiviBro ' + v + ' is ready to install', onBox() ? T('Press OK to install it.  The box asks you to confirm, then TiviBro starts again with all your settings.') : 'Press OK to install it.  TiviBro restarts by itself, with all your settings.',
          function () { UI.confirm('Install TiviBro ' + v + '?', 'Install and restart', function () { Update.install().catch(function (e) { U.toast(e.message, 6000); }); }); }, function () { return 'NEW'; })
        : action('TiviBro ' + v + ' is out', onBox() ? T('Google Play updates TiviBro on this box.') : T('Install it from a computer or the Homebrew Channel'), function () {}, function () { return 'NEW'; });
      ready.attn = true; ready.keep = true; top.push(ready);
    }
    return top.concat([page('Fix a problem', 'Channels freeze, no guide, no sound, TiviBro closed or is slow: what to try first.', 'Fix a problem', fixes)].concat(about(),
      [head('Backups'), link('Backups and restore points', 'Everything saved, to put back on this TV or another one.', 'backups')]));
  }
  var BY_ID = { sports: teamsPage, language: language, playlists: playlists, guide: guide, channels: groups, names: names, reminders: reminders, playback: playback, audio: audioSubs, vod: vodSettings, media: media, servers: serversSection, plex: plexSection, jellyfin: jellyfinSection, keys: apiKeys, remote: remote, recording: recordingPage, look: look, notices: notices, profiles: profilesPage, parental: parental, backups: backups, connect: connect, about: about };
  var SEC_FNS = { playlists: playlistsSection, channels: channelsSection, playback: playbackSection, about: systemSection };
  var FNS = SECTIONS.map(function (x) { return SEC_FNS[x[0]] || BY_ID[x[0]]; });
  // An old section that is now a page: its section, and the row's place in it (or -1).
  function pageOf(id) {
    var p = PAGES[id]; if (!p) return null;
    var i = -1; for (var x = 0; x < SECTIONS.length; x++) if (SECTIONS[x][0] === p[0]) i = x;
    if (i < 0) return null;
    var list = shape(FNS[i], SECTIONS[i][1]), n = -1;
    for (var k = 0; k < list.length; k++) if (list[k] && list[k].page && p.indexOf(list[k].label, 1) > 0) { n = k; break; }
    return { i: i, n: n, it: list[n] };
  }
  /* A page's parts (the overhaul): its headings split it, and the list on the left shows those parts instead
     of every section, so a long page is a few short ones.  Only the part you're in is drawn; moving past its
     last row goes on into the next part.  Every row is still there, in the same order (the phone and the web
     editor get the whole page, as before).  Rows before the first heading are the first part. */
  var parts = [], grp = 0, navSel = 0;
  function groupsOf(list) {
    var out = [], cur = null;
    list.forEach(function (it, i) {
      if (it && it.head && it.label) { cur = { title: it.raw ? it.label : T(it.label), start: i + 1, end: i + 1 }; out.push(cur); return; }
      if (!cur) { cur = { title: '', start: i, end: i }; out.push(cur); }
      cur.end = i + 1;
    });
    return out.filter(function (g) { return g.end > g.start; });
  }
  function groupOf(i) { for (var g = 0; g < parts.length; g++) if (i >= parts[g].start && i < parts[g].end) return g; return 0; }
  function firstIn(g, back) {
    var G = parts[g]; if (!G) return 0;
    if (back) { for (var i = G.end - 1; i >= G.start; i--) if (focusable(i)) return i; return G.end - 1; }
    for (var j = G.start; j < G.end; j++) if (focusable(j)) return j; return G.start;
  }
  // Back to the part titled was.title, on the row with the same label, else as far down the part as before.
  function keepPlace(was) {
    for (var g = 0; g < parts.length; g++) {
      if (parts[g].title !== was.title) continue;
      var G = parts[g];
      for (var r = G.start; r < G.end; r++) if (items[r] && items[r].label === was.label && focusable(r)) { sel = r; return; }
      sel = Math.min(G.start + Math.max(0, was.off), G.end - 1);
      return;
    }
  }
  function pageTitle() { var top = stack[stack.length - 1]; return top ? T(top.title) : sec < 0 ? T('Search settings') : navTitle(SECTIONS[sec]); }
  var lastKey = '';
  /* Draws the Settings page on screen (a section or a sub-page), keeping the focus on the same row when the page is
     drawn again. */
  function build() {
    var top = stack[stack.length - 1], key = top ? 'p:' + top.title : 's:' + sec;
    /* The same page drawn again (the guide loading, a value changed): what's focused now, so it stays in the same
       part and on the same row though rows above it came or went.  Look again now on Public guide fill-in reloads
       the guide, and its page lost rows meanwhile, which put the focus back in the first part. */
    // The part from the row (sel), not grp: a caller may have just moved sel (to a setting found) without grp.
    var g0 = parts[groupOf(sel)], was = key === lastKey && g0 ? { title: g0.title, label: items[sel] && items[sel].label, off: sel - g0.start } : null;
    lastKey = key;
    items = top ? shape(top.fn, top.title, true) : sec < 0 ? findPage() : shape(FNS[sec], SECTIONS[sec][1]);
    items = items.filter(function (it) { return !it.phoneOnly; });     // the phone app's own rows (phoneOnly)
    items = items.filter(Boolean);
    parts = sec < 0 && !top ? [{ title: '', start: 0, end: items.length }] : groupsOf(items);
    if (!parts.length) parts = [{ title: '', start: 0, end: items.length }];
    if (was && was.title) keepPlace(was);
    sel = U.clamp(sel, 0, Math.max(0, items.length - 1));
    grp = groupOf(sel);
    var G = parts[grp];
    if (!focusable(sel) || sel < G.start || sel >= G.end) sel = firstIn(grp);
    if (zone === 'nav') navSel = grp;
    // Search settings drawn again with every letter: its box stays where it is (taken out, it would lose the focus
    // and the TV would close its keyboard), and only the rows under it change.
    if (finding() && findEl && scrollEl && scrollEl.parentNode === body && findEl.parentNode === scrollEl) {
      while (scrollEl.lastChild !== findEl) scrollEl.removeChild(scrollEl.lastChild);
    } else {
      body.innerHTML = '';
      scrollEl = U.el('div', 'set-scroll');
      body.appendChild(scrollEl);
    }
    scrollEl._y = 0;
    rowEls = [];
    items.forEach(function (it, i) {
      if (i < G.start || i >= G.end) return;
      rowEls[i] = drawRow(it, i);
    });
    rowEls.forEach(function (e) { if (e && e.parentNode !== scrollEl) scrollEl.appendChild(e); });
    paint();
  }
  // One row of the page, with its value, switch or ◀ ▶, and the mouse (Magic Remote) wired to it.
  function drawRow(it, i) {
    if (it.preview) return it.el;
    if (it.find) return findBox();
    var k = kindOf(it), tone = k === 'action' && !it.go && !it.raw ? actionTone(it.label) : '';
    var d = U.el('div', 'opt k-' + k + (it.head ? ' head' : '') + (it.big ? ' big' : it.info ? ' dim' : '') + (it.attn ? ' attn' : '') + (it.cls ? ' ' + it.cls : '') + (tone ? ' tone-' + tone : ''));
    var l = U.el('div', 'ol', it.raw ? it.label : T(it.label));
    // Under the name, its first sentence; the whole note, and what the buttons do, show in the panel on the right.
    d._title = it.raw ? it.label : T(it.label); d._how = howTo(k, tone, it);
    if (it.sub) { var full = it.raw ? it.sub : T(it.sub), short = brief(full); if (!it.chips) l.appendChild(U.el('small', '', short)); d._help = full; }
    // Parts as pills in place of that line (playlistChips): each its own colour.
    if (it.chips) { var cw = U.el('div', 'chips'); it.chips.forEach(function (c) { cw.appendChild(U.el('span', 'chip' + (c.tone ? ' c-' + c.tone : '') + (c.when ? ' c-when' : ''), T(c.t))); }); l.appendChild(cw); }
    d.appendChild(l);
    if (!it.head) {
      d._v = U.el('div', 'ov'); d.appendChild(d._v);
      // On / Off as a switch.
      if (it.toggle) { d._tg = U.el('span', 'tgl'); d._tg.appendChild(U.el('i', '')); d.appendChild(d._tg); }
      // A value you change with ◀ ▶ shows the arrows on the focused row, and with the Magic
      // Remote each arrow can be clicked.
      if (it.cycle && !it.toggle) {
        d.classList.add('cyc');
        var al = U.el('span', 'ar', '‹'), ar = U.el('span', 'ar', '›');
        d._sw = U.el('i', 'sw hidden'); d._t = U.el('span', '');
        [al, d._sw, d._t, ar].forEach(function (x) { d._v.appendChild(x); });
        al.addEventListener('click', function (e) { e.stopPropagation(); zone = 'body'; sel = i; turn(it, -1); });
        ar.addEventListener('click', function (e) { e.stopPropagation(); zone = 'body'; sel = i; turn(it, 1); });
      }
    }
    // Magic Remote: hover focuses a row, click is OK (or changes the value).
    if (focusable(i)) {
      d.addEventListener('mousemove', function () { if (UI.pointer && (zone !== 'body' || sel !== i)) { zone = 'body'; sel = i; paint(); } });
      d.addEventListener('click', function () { zone = 'body'; sel = i; paint(); keys('ok'); });
    }
    return d;
  }
  var navKey = '';
  /* A switch or choice changed with ◀ ▶ or OK: drawn again at once.  Not every setter redraws the page itself
     (Closed captions only tells the player), and its switch stayed as it was until the focus moved (discussion #36). */
  function turn(it, d) { it.cycle(d); if (UI.getHandler && UI.getHandler() === keys && !onHome) paint(); }
  function paint() {
    // The list on the left only changes with the page, its part or the language: rebuilding it on every move
    // made the page lay out again each time (slow on a TV).
    var key = [sec, stack.length, grp, navSel, zone, parts.length, cameFrom, typeof I18n !== 'undefined' ? I18n.lang() : '', pageTitle()].join('|');
    if (key !== navKey || !nav.firstChild) { navKey = key; navList(); }
    nav.classList.toggle('active', zone === 'nav');
    rows();
    findFocus();
  }
  /* The list on the left: back (to the page before, or to the Settings home), the page's name, then its parts.
     navSel -1 is back. */
  function navList() {
    nav.innerHTML = '';
    // Opened with Blue from another screen (openFrom): the way back names that screen.
    var home = cameFrom && stack.length <= cameDepth ? T((Views.TAB_LABELS || {})[cameFrom] || 'Back') : '';
    var tb = !home && trailBack(), tbName = tb ? (tb.stack.length ? T(tb.stack[tb.stack.length - 1].title) : SECTIONS[tb.sec] ? navTitle(SECTIONS[tb.sec]) : '') : '';
    var back = U.el('div', 'nav-back' + (zone === 'nav' && navSel === backAt() ? ' on' : ''), '‹  ' + (home || tbName || (stack.length ? (stack.length > 1 ? T(stack[stack.length - 2].title) : SECTIONS[sec] ? navTitle(SECTIONS[sec]) : T('Search settings')) : T('All settings'))));
    back.addEventListener('click', function () { navBack(); });
    nav.appendChild(back);
    // Opened with Blue from another screen: a second way out, to every other section (discussion #36).
    if (home) {
      var all = U.el('div', 'nav-back' + (zone === 'nav' && navSel === -1 ? ' on' : ''), '≡  ' + T('All settings'));
      all.addEventListener('click', function () { toAll(); });
      nav.appendChild(all);
    }
    // The page's name with its section's icon, as on the Settings home.
    var ttl = U.el('div', 'nav-title'), sid = sec >= 0 && SECTIONS[sec] ? SECTIONS[sec][0] : '';
    if (sid && TILE_ICON[sid]) ttl.appendChild(tileIcon(sid));
    ttl.appendChild(U.el('span', '', pageTitle()));
    nav.appendChild(ttl);
    if (parts.length > 1) parts.forEach(function (g, i) {
      var n = U.el('div', i === grp ? 'on' : '', g.title || T('Overview'));
      n.addEventListener('click', function () { openGroup(i); zone = 'body'; build(); });
      nav.appendChild(n);
    });
  }
  // Back from the list on the left: the page before, or the Settings home.
  /* Back from the list on the left: the page before, or the screen Settings was opened from with its Blue button
     (Movies on now, My media, Movies and shows: cameFrom), else the Settings home. */
  function navBack() {
    if (cameFrom && stack.length <= cameDepth) { var t = cameFrom; cameFrom = ''; Views.switchTab(t); return; }
    var tb = trailBack();
    if (tb) { trail.pop(); homeShow(false); sec = tb.sec; stack = tb.stack; sel = tb.sel; grp = tb.grp; zone = 'body'; build(); return; }
    if (stack.length) { pop(); zone = 'nav'; navSel = grp; paint(); return; }
    zone = 'nav'; homeShow(true);
  }
  var cameFrom = '', cameDepth = 0;            // the screen Settings was opened from, and how deep that page was
  /* Opened with Blue from Movies, Shows or My media (openFrom), the list on the left has two ways out: back to that
     screen (navSel -2) and All settings (-1).  Otherwise back alone (-1). */
  function twoWays() { return !!cameFrom && stack.length <= cameDepth; }
  function backAt() { return twoWays() ? -2 : -1; }
  // From there to the Settings home, with every section.
  function toAll() { cameFrom = ''; trail = []; stack.length = 0; zone = 'nav'; navSel = -1; homeShow(true); }
  // Settings opened on a section from another screen (its Blue button): Back from that section goes back there.
  function openFrom(id) {
    var from = Views.tab;
    Views.switchTab('settings');
    cameFrom = from && from !== 'settings' ? from : ''; cameDepth = 99;
    section(id);
    cameDepth = stack.length;
    paint();                                 // the way back named after that screen
  }
  function openGroup(i) { grp = U.clamp(i, 0, parts.length - 1); sel = firstIn(grp); navSel = grp; }
  /* The part of the open page holding the row named label, drawn with that row focused (a link to one setting,
     and tests reading a row the TV only draws in its part).  False when the page has no such row. */
  function showRow(label) {
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it && it.label && !it.head && (it.label === label || String(T(it.label)) === label)) { openGroup(groupOf(i)); if (focusable(i)) sel = i; zone = 'body'; build(); return true; }
    }
    return false;
  }
  function put(el, s) { s = s == null ? '' : String(s); if (el.textContent !== s) el.textContent = s; }
  /* What kind of row it is, for its look (and the phone's and the web editor's): a setting with choices, an On / Off
     switch, a page, a button, a fact (status), a note or tip, or a heading. */
  function kindOf(it) {
    if (it.head) return 'head';
    if (it.preview) return 'preview';
    if (it.info) { var v = ''; try { v = it.value ? String(it.value() || '') : ''; } catch (e) {} return v && v !== '›' ? 'status' : 'note'; }
    if (it.toggle) return 'toggle';
    if (it.values || it.cycle) return 'choice';
    if (it.page || it.phonePage) return 'page';
    return 'action';
  }
  /* How an action row looks on the phone and in the web editor, from its English label: 'go' for one that
     does its job right now (Reload guide now, Check for updates), 'danger' for one that deletes, clears or
     resets.  Labels are English before translation, so this works in every language. */
  function actionTone(label) {
    if (/^(Delete|Clear|Remove|Reset|Forget|Erase|Unpair|Sign out|Log out|Stop following|Start learning again)\b/i.test(label)) return 'danger';
    if (/\bnow$|^(Check for updates|Install|Reload|Refresh|Update|Scan|Sync|Back up)\b/i.test(label)) return 'go';
    return '';
  }
  // A note's first sentence (sentences end with ".  "), for under the name.
  function brief(t) { t = String(t || ''); var i = t.indexOf('.  '); return i > 0 && i < t.length - 3 ? t.slice(0, i + 1) : t; }
  /* A logo that failed is left out of later previews (lpDead, for the session), and the same preview is shown again
     rather than built anew while nothing in it changed (lpKept): the page is drawn again as the guide loads, and each
     new preview asked for its logos again, so one that wouldn't load flickered on and off (discussion #36, ich0x). */
  var lpDead = {}, lpKept = null;
  /* Logo library style's preview, in the panel beside the page: a few of your channels in each style, the one
     chosen marked, on the guide's own background.  Their logos load from the projects as the row is focused. */
  function logoPreview() {
    var ch = Logos.samples(L.channels(L.ALL), 4), names = { clean: 'Cleaned up', colour: 'Cleaned up, in colour', set: 'Matching set', original: 'Original logos' };
    if (!ch.length) return U.el('p', 'lp-none', T(Logos.ready ? 'None of your channels is in the library yet.' : 'The preview shows once the library has loaded.'));
    var sig = Logos.style() + '|' + ch.map(function (c) { return c.k; }).join();
    if (lpKept && lpKept._sig === sig) return lpKept;
    var box = U.el('div', 'logo-prev');
    box._sig = sig; lpKept = box;
    Logos.STYLES.forEach(function (st) {
      var line = U.el('div', 'lp-line' + (st === Logos.style() ? ' on' : ''));
      line.appendChild(U.el('div', 'lp-name', T(names[st])));
      var strip = U.el('div', 'lp-strip');
      ch.forEach(function (c) {
        var u = Logos.urlOf(Logos.match(c), st), im = U.el('img');
        im.onerror = function () { if (!Net.retryImage(this)) { lpDead[u] = 1; this.style.visibility = 'hidden'; } };
        if (u && !lpDead[u]) im.src = u; else im.style.visibility = 'hidden';
        strip.appendChild(im);
      });
      line.appendChild(strip); box.appendChild(line);
    });
    return box;
  }
  /* The panel beside the page: the focused setting's name, its whole note, and what the remote does on it,
     so the rows can stay short and anyone can tell what a press will do. */
  function help(e) {
    var h = document.getElementById('setHelp'); if (!h) return;
    var on = e && zone === 'body' && e._title;
    h.classList.toggle('empty', !on);
    if (!on) { if (h._t !== '') { h.innerHTML = ''; h._t = ''; } return; }
    underNow(h);
    var it = items[rowEls.indexOf(e)], extra = it && it.extra;
    // A setting with a few fixed choices lists them in the panel, the one in use ticked.
    var opts = !extra && it && it.values && it.labels && it.labels.length > 1 && it.labels.length <= 8 ? it : null;
    var key = e._title + '|' + (e._help || '') + '|' + e._how + (extra ? '|' + (it.get ? it.get() : it.value && it.value()) + Logos.status.at : '') + (opts ? '|' + opts.get() : '');
    if (h._t === key) return;
    h._t = key; h.innerHTML = '';
    h.appendChild(U.el('div', 'sh-k', T('About this')));
    h.appendChild(U.el('b', '', e._title));
    // A row with a preview shows it in place of its long note (the note is under the row's name too): beside the
    // playing channel's picture the panel has room for one or the other.
    h.classList.toggle('has-opts', !!opts);
    if (opts) {
      var ol = U.el('div', 'sh-opts'), cur = opts.get();
      opts.values.forEach(function (v, i) {
        ol.appendChild(U.el('div', v === cur ? 'on' : '', T(opts.labels[i])));
        // The option in use says what it does (noted): cycling with Left and Right reads each in turn.
        if (v === cur && opts.notes && opts.notes[i]) ol.appendChild(U.el('small', 'sh-note', T(opts.notes[i])));
      });
      h.appendChild(ol);
    }
    if (e._help && !extra) h.appendChild(U.el('p', '', e._help));
    if (e._how) h.appendChild(U.el('div', 'sh-how', e._how));
    if (extra) try { h.appendChild(extra()); } catch (x) {}
    fitHelp(h);
  }
  /* A long note set smaller, a step at a time, until the whole of it fits the panel: under the playing channel's
     picture the panel is short, and Buffer profile's note ran out of the bottom of it. */
  var FIT = ['fit1', 'fit2', 'fit3'];
  function fitHelp(h) {
    FIT.forEach(function (c) { h.classList.remove(c); });
    for (var i = 0; i < FIT.length && h.scrollHeight > h.clientHeight + 2; i++) { if (i) h.classList.remove(FIT[i - 1]); h.classList.add(FIT[i]); }
  }
  /* With a channel playing in the corner, the panel goes just under its name and programme, wherever they end: a
     long programme name on two lines ran under a fixed spot (392 px), and the panel covered its last lines. */
  function underNow(h) {
    var v = document.getElementById('viewSettings'), info = v && v.classList.contains('pip') && v.querySelector('.set-now-info');
    var last = info && info.lastElementChild, box = h.offsetParent;
    if (!last || !box) { h.style.top = ''; h.style.maxHeight = ''; return; }
    var top = Math.round(last.getBoundingClientRect().bottom - box.getBoundingClientRect().top + 20);
    if (top < 0) { h.style.top = ''; h.style.maxHeight = ''; return; }
    h.style.top = top + 'px'; h.style.maxHeight = 'calc(100% - ' + top + 'px)';
    fitHelp(h);
  }
  // What the remote does on a row, in plain words, for the panel.
  function howTo(k, tone, it) {
    if (tone === 'danger') return T('OK asks first, then does it.');
    if (tone === 'go') return T('OK does it now.');
    if (k === 'toggle') return T('OK or ◀ ▶ switches it on or off.');
    if (k === 'choice') return T('◀ ▶ changes it.');
    if (k === 'page') return T('OK opens it.  Back comes back here.');
    if (k === 'action') return it && it.go ? T('OK goes there.') : T('OK opens it.');
    return '';
  }
  /* Writes the Settings rows' changing parts (value, check, sub-line) without building them again, so a move doesn't
     lay the page out again. */
  function rows() {
    rowEls.forEach(function (e, i) {
      var it = items[i];
      if (!e) return;
      // Only the words that changed: writing them all again on every move made the page lay out again.
      if (e._t) {
        put(e._t, it.value ? T(it.value()) : '');
        var sw = it.swatch && it.swatch();
        e._sw.classList.toggle('hidden', !sw);
        if (sw && e._swc !== sw) { e._sw.style.background = sw; e._swc = sw; }
      } else if (e._tg) { var on = !!it.get(); e._tg.classList.toggle('on', on); put(e._v, T(on ? 'On' : 'Off')); }
      else if (e._v) { var tv = it.value ? (it.raw ? it.value() : T(it.value())) : ''; if (it.page || it.cls === 'jump') tv = String(tv).replace(/\s*›$/, ''); put(e._v, tv); }
      e.classList.toggle('focus', zone === 'body' && i === sel && focusable(i));
      // With the list on the left focused (just come into a section, or to a setting found): where ▶ goes, marked.
      e.classList.toggle('here', zone === 'nav' && i === sel && focusable(i));
    });
    help(rowEls[sel]);
    var f = rowEls[sel];
    valueMarquee(zone === 'body' && f && focusable(sel) ? f : null);
    if (f && scrollEl) {
      var y = f.offsetTop, h = body.clientHeight, cur = scrollEl._y || 0;
      if (y + cur < 40) cur = -y + 40;
      if (y + f.offsetHeight + cur > h - 40) cur = h - 40 - y - f.offsetHeight;
      if (zone === 'nav' || sel <= parts[grp].start + 1) cur = 0;
      // On the last row you can pick, show what comes after it too (notes, results): otherwise text
      // under the last choice could never be scrolled into view.
      if (zone === 'body' && lastFocusable() === sel) cur = Math.min(cur, scrollMin());
      setScroll(cur);
    }
  }
  var mq = { hosts: [], texts: [], stops: [], t: 0 };            // what scrollText() is moving now
  /* Words too long for their place ("…") scroll across while focused, as names do in the lists and the guide
     (discussion #36): the focused row's value here, and the focused tile's name and line on the Settings home.  The
     words go in a span of their own to move; put() leaves them alone while they stay the same, and new words start
     it again. */
  function scrollText(hosts) {
    hosts = hosts.filter(Boolean);
    var texts = hosts.map(function (h) { return h.textContent; });
    if (hosts.length === mq.hosts.length && hosts.every(function (h, n) { return h === mq.hosts[n] && texts[n] === mq.texts[n]; })) return;
    mq.stops.forEach(function (f) { f(); });
    mq.hosts.forEach(function (h) { h.classList.remove('mq'); });
    clearTimeout(mq.t);
    mq = { hosts: hosts, texts: texts, stops: [], t: 0 };
    if (!hosts.length) return;
    var mine = mq;
    // Measured once laid out as focused (a ◀ ▶ value's arrows show only then).
    mq.t = setTimeout(function () {
      if (mq !== mine) return;
      hosts.forEach(function (host) {
        var over = host.scrollWidth - host.clientWidth;
        if (over <= 4 || !host.textContent) return;
        var span = host.childNodes.length === 1 && host.firstChild.className === 'mqi' ? host.firstChild : null;
        if (!span) { span = U.el('span', 'mqi', host.textContent); host.textContent = ''; host.appendChild(span); }
        host.classList.add('mq');
        mine.stops.push(UI.marquee(span, over + 8, { speed: 80, delay: 600 }));
      });
    }, 50);
  }
  function valueMarquee(f) { scrollText(f ? [f._t || f._v] : []); }
  function scrollMin() { return Math.min(0, body.clientHeight - 24 - scrollEl.scrollHeight); }
  function setScroll(y) { y = Math.max(scrollMin(), Math.min(0, y)); scrollEl._y = y; scrollEl.style.transform = 'translateY(' + y + 'px)'; scrollHint(y); }
  /* That a page goes on (asked for after the overhaul): a scroll bar down the right side, and "More below" /
     "More above" with a fade where rows are out of view. */
  function scrollHint(y) {
    var full = scrollEl.scrollHeight, h = body.clientHeight, min = scrollMin(), bar = body._bar;
    if (!bar || bar.parentNode !== body) {
      bar = body._bar = U.el('div', 'set-sbar'); bar.appendChild(U.el('i'));
      body._below = U.el('div', 'set-more below'); body._above = U.el('div', 'set-more above');
      body.appendChild(bar); body.appendChild(body._below); body.appendChild(body._above);
    }
    var long = min < -8;
    bar.classList.toggle('hidden', !long); body._below.classList.toggle('on', long && y > min + 8); body._above.classList.toggle('on', long && y < -8);
    put(body._below, '▼  ' + T('More below')); put(body._above, '▲  ' + T('More above'));
    if (!long) return;
    var th = Math.max(36, Math.round(h * h / full)), top = Math.round((h - th) * (y / min));
    bar.firstChild.style.height = th + 'px'; bar.firstChild.style.transform = 'translateY(' + top + 'px)';
  }
  function lastFocusable() { var G = parts[grp] || { start: 0, end: items.length }; for (var i = G.end - 1; i >= G.start; i--) if (focusable(i)) return i; return -1; }
  function focusable(i) { var it = items[i]; return !!(it && !it.head && !it.info && !it.preview); }

  // Move a row (Hold OK on it): one place up or down, or to the top or bottom of its list.
  function moveMenu(it) {
    UI.menu(T('Move'), [
      { label: 'Up one', action: function () { it.move(-1); } },
      { label: 'Down one', action: function () { it.move(1); } },
      { label: 'To the top', action: function () { it.move(-1000); } },
      { label: 'To the bottom', action: function () { it.move(1000); } }
    ], null, { sub: it.label });
  }
  /* Remote buttons in Settings: the home's sections, a page's rows, moving a row, the nav on the left, and Hold OK
     where a row has more. */
  function keys(a) {
    // Hold OK on a row that can be moved (a group in Manage groups, a quick menu button): where to.
    if (a === 'hold' && !onHome && zone === 'body' && items[sel] && items[sel].move) { moveMenu(items[sel]); return true; }
    // The channel playing in the corner (views.js pip): Hold OK goes back to it in fullscreen.
    if (a === 'hold' && Views.pipOn) { Views.pipFull(); return true; }
    if (onHome) return homeKeys(a);
    if (zone === 'nav') {
      var many = parts.length > 1;
      if (a === 'up') { if (navSel >= 0) { navSel--; if (navSel >= 0) { openGroup(navSel); build(); } else paint(); } else if (navSel > backAt()) { navSel--; paint(); } else Views.tabBar(function () { UI.setHandler(keys); paint(); }); }
      else if (a === 'down') { if (navSel < -1) { navSel++; paint(); } else if (navSel < 0 && many) { openGroup(0); build(); } else if (navSel < 0) { zone = 'body'; paint(); } else if (navSel < parts.length - 1) { openGroup(navSel + 1); build(); } }
      else if (a === 'ok' && navSel === -1 && twoWays()) toAll();
      else if (a === 'ok' && navSel < 0) navBack();
      else if (a === 'right' || a === 'ok') { zone = 'body'; paint(); }      // pages of facts only scroll
      else if (a === 'left' || a === 'back') navBack();
      else if (a === 'green') Views.switchTab('live');
      else if (a === 'yellow' || a === 'search') openFind();
      return true;
    }
    if (a === 'yellow' || a === 'search') { openFind(); return true; }
    if (finding() && sel === 0 && findKeys(a)) return true;
    var it = items[sel];
    if (a === 'up' || a === 'down') {
      var d = a === 'up' ? -1 : 1, i = sel + d, G = parts[grp];
      while (i >= G.start && i < G.end && !focusable(i)) i += d;
      if (i >= G.start && i < G.end) { sel = i; paint(); }
      // Nothing more to pick that way in this part: notes still below are scrolled to first, then the next part.
      else if (scrollEl && d > 0 && (scrollEl._y || 0) > scrollMin() + 4) setScroll((scrollEl._y || 0) - Math.round(body.clientHeight * 0.6));
      else if (grp + d >= 0 && grp + d < parts.length) { grp += d; sel = firstIn(grp, d < 0); navSel = grp; build(); }
      else if (scrollEl) setScroll((scrollEl._y || 0) - d * Math.round(body.clientHeight * 0.6));
    }
    else if (a === 'chup') { for (var j = 0; j < 8; j++) keys('up'); }
    else if (a === 'chdown') { for (var k = 0; k < 8; k++) keys('down'); }
    else if (a === 'left') { if (it && it.cycle) turn(it, -1); else { zone = 'nav'; navSel = parts.length > 1 ? grp : backAt(); paint(); } }
    else if (a === 'right') { if (it && it.cycle) turn(it, 1); }
    else if (a === 'ok') { if (it && it.action) it.action(); else if (it && it.cycle) turn(it, 1); }
    else if (a === 'back') { if (trailBack()) navBack(); else { zone = 'nav'; navSel = parts.length > 1 ? grp : backAt(); paint(); } }
    return true;
  }

  /* ---------- Search settings (discussion #60) ----------
     Yellow anywhere in Settings: a box to type in, and under it, as you type, every setting whose name or note
     has the words, with where it lives; OK on one goes there, focused.  Every section and the pages in them are looked
     through (what the phone app sees too), in your language and in English.  Long lists of your own
     things (groups, reminders, sources) are left out: they're not settings. */
  var findQ = '', findIx = null, findAt = 0, findLang = '', findEl = null, findT = 0, FIND_MIN = 2;
  // Every Settings row as a list to search (Settings > Find a setting), with the path to each, kept for a minute (or until the
  // language changes: the names are kept in it).
  function findIndex() {
    if (findIx && findLang === I18n.lang() && Date.now() - findAt < 60000) return findIx;
    findLang = I18n.lang();
    var out = [];
    function walk(secId, list, chain, trail, depth) {
      list = (list || []).filter(Boolean);
      if (list.length > 80 && depth > 0) return;             // a page of your own things (channels, groups), not settings; a section's own long list (Remote and buttons) is still read
      list.forEach(function (it) {
        if (it.head || it.info || it.preview || it.raw || !it.label) return;
        /* Only TiviBro's own settings: a row named after one of your channels, teams, sources or groups (a page
           of them, like No guide wanted or a league's teams) isn't one (I18n.known: the translations have it). */
        var own = typeof it.label === 'string' && (!I18n.known || I18n.known(it.label));
        if (own) out.push({ sec: secId, chain: chain, trail: trail, label: it.label, sub: it.sub || '' });
        // A page that is another section (Online services from My media) is found under that section, once.
        if (it.page && depth < 3 && own && FNS.indexOf(it.page.fn) < 0) { var l2; try { l2 = it.page.fn(); } catch (e) { l2 = null; } walk(secId, l2, chain.concat([it.page]), trail.concat([it.page.title]), depth + 1); }
      });
    }
    SECTIONS.forEach(function (x, i) { if (!shown(i)) return; var l; try { l = FNS[i](); } catch (e) { l = null; } walk(x[0], l, [], [title(x)], 0); });
    findIx = out; findAt = Date.now();
    return out;
  }
  /* Words to compare, a space around each: small letters without their marks, so "aani" finds "Ääni" on a
     keyboard without the letter.  The letters that aren't a letter with a mark are swapped (ł, ı,
     đ, ß), Arabic's forms of one letter are made one, and Hindi's vowel signs are left out. */
  var FOLD = { '\u0142': 'l', '\u0131': 'i', '\u0111': 'd', '\u00df': 'ss', '\u00f8': 'o', '\u00e6': 'ae', '\u0153': 'oe', '\u0629': '\u0647', '\u0649': '\u064a' };
  function norm1(t) {
    return ' ' + String(t || '').toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f\u0621\u0640\u064b-\u065f\u0670\u0900-\u0903\u093a-\u094f]/g, '')
      .replace(/[\u0142\u0131\u0111\u00df\u00f8\u00e6\u0153\u0629\u0649]/g, function (c) { return FOLD[c]; })
      .replace(/[^0-9a-z\u00c0-\u024f\u0400-\u04ff\u0620-\u06ff\u0904-\u097f]+/g, ' ').trim() + ' ';
  }
  /* Settings > Find a setting: the box, then the rows that match the words typed, each a way to its page.  Names
     that start with them first, then a word in the name that does, then the words anywhere in a name, then in a note; the shortest way
     to a setting first within each. */
  function findPage() {
    var box = action('Search for', '', typeFind), out = [box];
    box.find = true;
    if (findQ.length < FIND_MIN) return out;
    var q = norm1(findQ).trim(), hits = [], seen = {};
    // The shortest way to each first (Guide before a playlist's own guide page).
    findIndex().slice().sort(function (a, b) { return a.trail.length - b.trail.length; }).forEach(function (r) {
      var key = r.label + '|' + r.sub;
      if (!q || seen[key]) return;
      // Kept on the row: this runs with every letter.
      if (r.name == null) { r.name = norm1(T(r.label)) + norm1(r.label); r.note = norm1(r.sub ? T(r.sub) : '') + norm1(r.sub); }
      // (Two spaces: where the English name starts, after the one in your language.)
      var w = r.name.indexOf(' ' + q) === 0 || r.name.indexOf('  ' + q) >= 0 ? 0 : r.name.indexOf(' ' + q) >= 0 ? 1 : r.name.indexOf(q) >= 0 ? 2 : r.note.indexOf(q) >= 0 ? 3 : -1;
      if (w < 0) return;
      seen[key] = 1; hits.push({ r: r, w: w });
    });
    hits.sort(function (a, b) { return a.w - b.w || a.r.trail.length - b.r.trail.length; });
    out.push(head(I18n.raw(I18n.t(hits.length === 1 ? '{n} setting' : '{n} settings', { n: hits.length }))));
    if (!hits.length) out.push(info('No setting has that in its name or its note.', ''));
    hits.slice(0, 60).forEach(function (h) {
      var r = h.r, it = action(I18n.raw(T(r.label)), I18n.raw(r.trail.map(function (x) { return T(x); }).join('  ›  ')), function () { goFound(r); }, function () { return '›'; });
      it.raw = true; out.push(it);
    });
    return out;
  }
  // Search settings is the page on screen (not a page opened from it, and not the Settings home).
  function finding() { return sec < 0 && !stack.length && !onHome; }
  function onBox() { return typeof Platform !== 'undefined' && !!Platform.box; }
  /* The box to type in, made once and kept: the results are looked up again a moment after the last letter. */
  function findBox() {
    if (!findEl) {
      findEl = U.el('div', 'opt find-box');
      var inp = findEl._in = U.el('input', 'search-input');
      inp.type = 'text'; inp.spellcheck = false; inp.maxLength = 60;
      inp.addEventListener('input', function () { clearTimeout(findT); findT = setTimeout(findNow, 120); });
      findEl.addEventListener('click', function () { zone = 'body'; sel = 0; paint(); typeFind(); });
      window.addEventListener('tivibro-keyboard-gone', function () { if (document.activeElement === inp) inp.blur(); });
      findEl.appendChild(inp);
    }
    findEl._title = T('Search settings');
    findEl._in.placeholder = T('Search: subtitles, buffer, clock…');
    if (findEl._in.value.trim() !== findQ && !findT) findEl._in.value = findQ;
    return findEl;
  }
  // What's typed, looked up now.
  function findNow() {
    clearTimeout(findT); findT = 0;
    if (!finding()) return;
    findQ = findEl._in.value.trim(); sel = 0; build();
  }
  /* The box has the TV's own focus while it's the focused row, so letters go into it; an Android box waits for OK
     (typeFind), as the Search screen does.  Never while a menu or the tabs have the remote. */
  function findFocus() {
    if (!findEl) return;
    var inp = findEl._in, on = finding() && zone === 'body' && sel === 0 && UI.getHandler() === keys && !UI.modalOpen;
    if (!on) inp.blur(); else if (!onBox() && document.activeElement !== inp) inp.focus();
  }
  function typeFind() { findEl._in.focus(); if (onBox() && Platform.keyboard) Platform.keyboard(); }
  /* The remote on the box: Down, or the keyboard's Enter, to the first result (letters typed a moment ago are
     looked up first).  False for what the page itself answers. */
  function findKeys(a) {
    if (a !== 'down' && a !== 'submit' && a !== 'up') return false;
    if (findT) findNow();
    if (a !== 'up') for (var i = 1; i < items.length; i++) if (focusable(i)) { sel = i; break; }
    paint();
    return true;
  }
  function openFind() {
    findIx = null; stack = []; sec = -1; sel = 0; zone = 'body'; build();
  }
  // To a setting found: its section, the pages above it, and the row itself focused.
  function goFound(r) {
    if (!section(r.sec)) return;
    r.chain.forEach(function (pg) { push(pg.title, pg.fn); });
    function at() { for (var i = 0; i < items.length; i++) if (items[i] && items[i].label === r.label && focusable(i)) return i; return -1; }
    var n = at();
    // An advanced setting with Advanced view off: into the page's Advanced row.
    if (n < 0) for (var j = 0; j < items.length; j++) if (items[j] && items[j].cls === 'adv-row' && items[j].page) { push(items[j].page.title, items[j].page.fn); n = at(); break; }
    if (n >= 0) sel = n;
    zone = 'nav'; build();               // the row chosen, the list on the left focused (see section())
  }

  /* ---------- Settings home (the overhaul): what needs you, the everyday sections as tiles with their
     current value, and every other section as a chip under them.  Every section shown in the list is on
     it (TILES first, the rest as chips, in SECTIONS order), so nothing is harder to reach than before.
     OK opens a section's page; Back from a section's list comes back here. ---------- */
  var homeEl = null, onHome = false, hsel = -1, hitems = [];
  var TILES = ['guide', 'sports', 'playback', 'audio', 'recording', 'reminders', 'servers', 'vod', 'media'];
  /* The sections in four groups, in this order, on the TV's Settings home, the phone app's and the web editor's
     (sections() sends each one's group): the same places everywhere.  A section no group names goes in the last. */
  var GROUPS = [['Watching', ['guide', 'sports', 'reminders', 'playback', 'audio', 'recording']],
    ['Library', ['servers', 'playlists', 'channels', 'names', 'vod', 'media', 'plex', 'jellyfin']],
    ['Personal', ['profiles', 'parental', 'look', 'notices', 'remote', 'language']],
    ['System', ['connect', 'keys', 'backups', 'about']]];
  // A group's name in the viewer's language (written out so the text finder sees each one).
  function groupName(g) { return [T('Watching'), T('Library'), T('Personal'), T('System')][g] || T(GROUPS[g][0]); }
  // Section ids in their groups' order (the ones shown), each with its group's number.
  function grouped(ids) {
    var out = [];
    GROUPS.forEach(function (g, gi) { g[1].forEach(function (id) { if (ids.indexOf(id) >= 0) out.push({ id: id, g: gi }); }); });
    ids.forEach(function (id) { if (!out.some(function (x) { return x.id === id; })) out.push({ id: id, g: GROUPS.length - 1 }); });
    return out;
  }
  var TILE_ICON = { guide: 'guide', sports: 'sports', playback: 'play', audio: 'audio', recording: 'rec', reminders: 'bell', vod: 'movies', media: 'media',
    // Everything else: small cards with an icon too, so they don't read as tags (discussion #36).
    language: 'globe', playlists: 'list', connect: 'phone', channels: 'grid', names: 'text', remote: 'remote', parental: 'lock', look: 'palette', notices: 'note', keys: 'key', backups: 'box', about: 'gear', plex: 'server', jellyfin: 'server', servers: 'servers', profiles: 'person' };
  /* Each tile's line icon (inline SVG on a 24 grid, drawn in the tile colour), the same shapes as the side menu's
     where there's one.  They were CSS boxes before, and four of them came out as plain squares. */
  var TILE_SVG = {
    guide: '<path d="M3 5h18M3 12h18M3 19h18M9 3v18"/>',
    sports: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4.5a2.5 2.5 0 0 0 2.6 4M17 6h2.5a2.5 2.5 0 0 1-2.6 4M12 14v3.5M8.5 20.5h7M9.5 17.5h5v3h-5z"/>',
    play: '<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
    list: '<path d="M4 6h12M4 12h12M4 18h8M18 15v6M15 18h6"/>',
    phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
    grid: '<rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="13" width="7" height="7" rx="1.5"/><rect x="14" y="13" width="7" height="7" rx="1.5"/>',
    text: '<path d="M4 7V5h16v2M12 5v14M9 19h6"/>',
    remote: '<rect x="7" y="2" width="10" height="20" rx="4"/><circle cx="12" cy="8" r="2"/><path d="M10 14h4M10 17h4"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    note: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5S14 15 15 15h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>',
    box: '<path d="M4 7h16v13H4zM3 4h18v3H3zM10 11h4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    audio: '<path d="M4 9.5h4l5-4.5v14l-5-4.5H4z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>',
    rec: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4" fill="currentColor"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    movies: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    media: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M10 11l5 3-5 3z"/>',
    person: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    servers: '<rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01M11 7h6M11 17h6"/>',
    server: '<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01M11 6v3l3-1.5zM11 15v3l3-1.5z"/>'
  };
  /* Each section's own icon colour, the same in every theme (all themes are dark; these light pastels read on each),
     so a section is found by its colour as well as its name.  Spread round the colour wheel; a few match their meaning
     (Guide blue, Recording red, Sports amber, System grey).  The tile itself still follows the theme. */
  /* A section's tile icon: its line drawing in one soft grey for every section (the focused tile's in the accent,
     app.css), so the home reads as one set rather than a box of colours; Recording keeps its red (it records). */
  /* Coloured icons (Settings > Appearance, iconColour, off by default; discussion #500): each section's icon in a
     colour of its own, as before alpha 373.  Darker on light themes so the lines still read. */
  var TILE_COLOR = { guide: '#688af2', sports: '#f2bd68', reminders: '#f584b4', playback: '#84dbf5', audio: '#68f2ca', recording: '#f58f84',
    servers: '#84bdf5', playlists: '#84f599', channels: '#baf268', names: '#f29968', vod: '#c084f5', media: '#f268eb', plex: '#e5f584', jellyfin: '#8d68f2',
    profiles: '#f5e784', parental: '#f58496', look: '#68f2ee', remote: '#dd84f5', language: '#72f268',
    connect: '#84f5b6', keys: '#6968f2', backups: '#f268c7', about: '#aab4c8' };
  function tileIcon(id) {
    var i = U.el('i', 'sh-ico' + (id === 'recording' ? ' rec' : ''));
    var c = S().iconColour && TILE_COLOR[id];
    if (c) i.style.color = document.body.classList.contains('pal-light') && U.mix ? U.mix(c, '#000000', 0.45) : c;
    i.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + (TILE_SVG[TILE_ICON[id]] || '') + '</svg>';
    return i;
  }
  // One line under a tile: what it's set to now.  Anything that fails says nothing rather than something wrong.
  function tileLine(id) {
    var s = S(), out = '';
    try {
      if (id === 'guide') { var st = Epg.status || {}; out = Epg.loading ? T('Loading now') : st.at ? T('Loaded {x}', { x: when(st.at) }) : ''; }
      else if (id === 'sports') { var n = Teams.followed().length + Teams.missingClubs().length; out = n ? (n === 1 ? T('{n} team', { n: n }) : T('{n} teams', { n: n })) + (s.sportsBar !== false ? '  ·  ' + T('scores on') : '') : T('No teams yet'); }
      else if (id === 'playback') out = s.memSafe ? T('Memory-safe') : '';
      else if (id === 'audio') out = s.autoSubs ? T('Subtitles automatically') : T('Subtitles off');
      else if (id === 'recording') { var sp = typeof Record !== 'undefined' && Record.space; out = sp && onBox() ? T('{d}, {x} free', { d: sp.name || T('The box\'s storage'), x: Math.round(sp.freeMB / 1024) + ' GB' }) : sp ? T('USB drive, {x} free', { x: Math.round(sp.freeMB / 1024) + ' GB' }) : (typeof Record !== 'undefined' && Record.share ? T('Network share') : T('No USB drive')); }
      else if (id === 'reminders') { var r = (Store.edits.reminders || []).length; out = r ? (r === 1 ? T('{n} reminder', { n: r }) : T('{n} reminders', { n: r })) : T('None set'); }
      else if (id === 'servers') out = serversLine();
      // Every tile says something: which playlist (or how many), and how many channels the guide shows.
      else if (id === 'playlists') { var pls = s.playlists || []; out = pls.length === 1 ? String(pls[0].name || '') : pls.length ? T('{n} playlists', { n: pls.length }) : T('None yet'); }
      else if (id === 'channels') { var nc = L.count(); out = nc ? T('{n} channels', { n: nc }) : ''; }
      else if (id === 'media') { var m = typeof MediaStore !== 'undefined' ? MediaStore.sources().length : 0; out = m ? (m === 1 ? T('{n} library', { n: m }) : T('{n} libraries', { n: m })) : T('No libraries yet'); }
    } catch (e) { out = ''; }
    return out;
  }
  // What needs you: an update ready, else a short "all good" with the channel count.
  function homeStatus() {
    var up = typeof Update !== 'undefined' && Update.state && Update.state.state === 'available' && Update.state.latest;
    if (up) return { attn: true, title: T('Update ready: {x}', { x: Update.state.latest.version }), sub: T('OK opens it.  TiviBro restarts with all your settings.'), go: 'about' };
    var n = 0; try { n = L.count(); } catch (e) {}
    return { attn: false, title: T('Everything looks good'), sub: n ? T('{n} channels', { n: n }) + (tileLine('guide') ? '  ·  ' + T('Guide') + ': ' + tileLine('guide') : '') : '' };
  }
  function shownIds() { var out = []; SECTIONS.forEach(function (x, i) { if (shown(i)) out.push(x[0]); }); return out; }
  // Draws the home: search, what needs you, the tiles and the chips, each one a stop for the remote (hitems, by row and column).
  function homeBuild() {
    if (!homeEl) { homeEl = U.el('div', 'set-home hidden'); $('viewSettings').appendChild(homeEl); }
    homeEl.innerHTML = ''; hitems = [];
    var ids = shownIds(), st = homeStatus(), row = 0;
    var top = U.el('div', 'sh-top');
    top.appendChild(U.el('div', 'sh-title', T('Settings')));
    var find = U.el('div', 'sh-find'); find.appendChild(U.el('span', '', T('Search: subtitles, buffer, clock…')));
    // Yellow on a remote that has it; on one without (most Android boxes), OK on the box itself (hitems below).
    if (Keymap.colors()) { find.appendChild(U.el('b', 'k-yellow')); find.appendChild(U.el('em', '', T('Yellow'))); }
    top.appendChild(find); homeEl.appendChild(top);
    // OK on the box: the home steps aside first, as Yellow does (it stayed over the results and took no keys).
    hitems.push({ el: find, row: row, col: 0, go: function () { homeShow(false); openFind(); } });
    row++;
    var card = U.el('div', 'sh-status' + (st.attn ? ' attn' : ''));
    card.appendChild(U.el('b', '', st.title)); if (st.sub) card.appendChild(U.el('span', '', st.sub));
    homeEl.appendChild(card);
    if (st.go) { hitems.push({ el: card, row: row, col: 0, go: function () { goSection(st.go); } }); row++; }
    // Each group under its heading: its everyday sections as tiles with what they're set to, the rest as chips.
    var list = grouped(ids);
    GROUPS.forEach(function (g, gi) {
      var mine = list.filter(function (x) { return x.g === gi; }).map(function (x) { return x.id; });
      if (!mine.length) return;
      var hd = U.el('div', 'sh-head', groupName(gi)); hd.setAttribute('data-group', g[0]); homeEl.appendChild(hd);
      /* Every section a tile of the same size (Dec 1: the small chips under the tiles were hard to read from the
         couch).  The phone keeps its tiles and chips (sections() sends tile). */
      var tiles = mine, rest = [];
      if (tiles.length) {
        var grid = U.el('div', 'sh-grid'), col = 0;
        tiles.forEach(function (id) {
          var i = -1; SECTIONS.forEach(function (x, k) { if (x[0] === id) i = k; });
          // Servers and storage is twice as wide, first in Library: where every server and cloud folder is added.
          // The icon beside the section's name, what it's set to under them.
          var wide = id === 'servers', t = U.el('div', 'sh-tile' + (wide ? ' wide' : '')), hd = U.el('div', 'sh-tile-hd');
          hd.appendChild(tileIcon(id)); hd.appendChild(U.el('b', '', navTitle(SECTIONS[i]))); t.appendChild(hd);
          t.appendChild(U.el('span', '', tileLine(id)));
          grid.appendChild(t);
          hitems.push({ el: t, row: row + Math.floor(col / 4), col: col % 4, go: function () { goSection(id); } }); col += wide ? 2 : 1;
        });
        homeEl.appendChild(grid); row += Math.ceil(col / 4);
      }
      if (rest.length) {
        var chips = U.el('div', 'sh-chips'), c0 = 0;
        rest.forEach(function (id) {
          var i = -1; SECTIONS.forEach(function (x, k) { if (x[0] === id) i = k; });
          var c = U.el('div', 'sh-chip'); if (TILE_ICON[id]) c.appendChild(tileIcon(id)); c.appendChild(U.el('span', '', navTitle(SECTIONS[i]))); chips.appendChild(c);
          hitems.push({ el: c, chip: true, row: row + Math.floor(c0 / 6), col: c0 % 6, go: function () { goSection(id); } }); c0++;
        });
        homeEl.appendChild(chips); row += Math.ceil(c0 / 6);
      }
    });
    hitems.forEach(function (h, n) { h.el.addEventListener('click', function () { hsel = n; homePaint(); h.go(); }); h.el.addEventListener('mousemove', function () { if (UI.pointer && hsel !== n) { hsel = n; homePaint(); } }); });
    // First time: on the first tile (the search box is one press up).
    if (hsel < 0) hsel = hitems.findIndex(function (h) { return h.el.classList.contains('sh-tile'); });
    hsel = U.clamp(hsel, 0, hitems.length - 1);
    homePaint();
  }
  // The focus lit, and kept in view: the home scrolls when it's taller than the screen (the corner picture
  // narrows it and the chips wrap to more lines), the search box and the top back in view on the way up.
  function homePaint() {
    hitems.forEach(function (h, n) { h.el.classList.toggle('focus', n === hsel); });
    var h = hitems[hsel];
    scrollText(h && onHome ? [h.el.querySelector('b'), h.el.querySelector('b + span'), h.chip ? h.el.querySelector('span') : null] : []);
    if (!h || !homeEl) return;
    var top = hsel === 0 ? 0 : h.el.offsetTop - 16, bottom = h.el.offsetTop + h.el.offsetHeight + 24;
    if (bottom > homeEl.scrollTop + homeEl.clientHeight) homeEl.scrollTop = bottom - homeEl.clientHeight;
    else if (top < homeEl.scrollTop) homeEl.scrollTop = Math.max(0, top);
    moreCue();
  }
  /* More below (Dec 1: the home's last groups sat under the screen's edge and nothing said so).  While part of
     the home is below the screen, its bottom fades out and a cue above the hint bar names the next group down
     ("▼ More settings: System"), or just "More settings" when the rest is in a group already begun.  Gone at the bottom. */
  var moreEl = null;
  function moreCue() {
    if (!homeEl) return;
    if (!moreEl) { moreEl = U.el('div', 'sh-more hidden'); $('viewSettings').appendChild(moreEl); }
    var edge = homeEl.scrollTop + homeEl.clientHeight, below = onHome && !homeEl.classList.contains('hidden') && homeEl.scrollHeight - edge > 8;
    homeEl.classList.toggle('more', below);
    moreEl.classList.toggle('hidden', !below);
    if (!below) return;
    var next = Array.prototype.filter.call(homeEl.querySelectorAll('.sh-head'), function (h) { return h.offsetTop + 20 > edge - 60; })[0];
    moreEl.innerHTML = '';
    moreEl.appendChild(U.el('b', '', '▼'));
    moreEl.appendChild(U.el('span', '', next ? T('More settings: {x}', { x: next.textContent }) : T('More settings')));
  }
  function homeShow(on) {
    onHome = on;
    if (on) cameFrom = '';
    if (on) homeBuild(); else if (homeEl) homeEl.classList.add('hidden');
    if (homeEl && on) homeEl.classList.remove('hidden');
    if (typeof UI !== 'undefined' && UI.hints && (on || homeEl)) { if (on) homeHints(); else pageHints(); }
    moreCue();
    $('viewSettings').classList.toggle('home', on);
    // The corner picture keeps its place between the home and a page, laid out again with the new screen.
    if (typeof Views !== 'undefined' && Views.pipUpdate) try { Views.pipUpdate(); } catch (e) {}
  }
  function goSection(id) { trail = []; homeShow(false); for (var i = 0; i < SECTIONS.length; i++) if (SECTIONS[i][0] === id && shown(i)) { sec = i; stack = []; sel = 0; zone = 'nav'; build(); return; } }
  /* The remote on the home: arrows move by where things are on the screen (the chips wrap to as many lines as
     their words need, discussion #36: ▶ stopped at the end of a line and ▼ jumped to the wrong chip), OK opens,
     Back goes to the menu bar.  ▶ at the end of a line of chips goes on to the next line, ◀ at its start back. */
  function homeKeys(a) {
    var h = hitems[hsel]; if (!h) return true;
    var at = hitems.map(function (x, n) { var r = x.el.getBoundingClientRect(); return { n: n, top: Math.round(r.top), cx: r.left + r.width / 2 }; });
    var me = at[hsel], line = at.filter(function (x) { return Math.abs(x.top - me.top) < 12; }).sort(function (p, q) { return p.cx - q.cx; });
    if (a === 'left' || a === 'right') {
      var k = line.map(function (x) { return x.n; }).indexOf(hsel) + (a === 'left' ? -1 : 1), nx = a === 'left' ? hsel - 1 : hsel + 1;
      if (k >= 0 && k < line.length) hsel = line[k].n;
      else if (h.chip && hitems[nx] && hitems[nx].chip) hsel = nx;                 // the next or last line of chips
      else if (a === 'left') Views.tabBar(function () { UI.setHandler(keys); homePaint(); });
    } else if (a === 'up' || a === 'down') {
      var tops = at.map(function (x) { return x.top; }).filter(function (t, i, l) { return l.indexOf(t) === i && (a === 'up' ? t < me.top - 11 : t > me.top + 11); })
        .sort(function (p, q) { return a === 'up' ? q - p : p - q; });
      if (tops.length) {
        var best = null;
        at.forEach(function (x) { if (Math.abs(x.top - tops[0]) < 12 && (!best || Math.abs(x.cx - me.cx) < Math.abs(best.cx - me.cx))) best = x; });
        hsel = best.n;
      } else if (a === 'up') Views.tabBar(function () { UI.setHandler(keys); homePaint(); });
    } else if (a === 'ok') { h.go(); return true; }
    else if (a === 'yellow' || a === 'search') { homeShow(false); openFind(); return true; }
    else if (a === 'back') {
      // Further down the page: back to its first tile first; from there, the menu.
      var first = hitems.findIndex(function (x) { return x.el.classList.contains('sh-tile'); });
      if (first >= 0 && hsel > first) { hsel = first; homePaint(); return true; }
      Views.tabBar(function () { UI.setHandler(keys); homePaint(); }); return true;
    }
    else if (a === 'green') { Views.switchTab('live'); return true; }
    homePaint();
    return true;
  }

  /* The bottom hints: on the home the arrows move between tiles and OK opens one (it said "◀ ▶ change value" there,
     which only a page's rows do); on a page, the rows' own. */
  function pageHints() { UI.hints([['', '◀ ▶  change value'], ['', 'OK  select'], ['', 'Back  the list on the left, then Settings'], ['yellow', 'Search settings']]); }
  function homeHints() { UI.hints([['', '▲ ▼ ◀ ▶  move'], ['', 'OK  open'], ['', 'Back  menu'], ['yellow', 'Search settings']]); }
  function open() {
    if (!stack.length) zone = 'nav';
    UI.setHandler(keys);
    pageHints();
    build();
    // Coming to Settings from the menu: the home first.  A section opened by name (section(), always called
    // after switching to Settings) hides it again.
    if (!stack.length && zone === 'nav') homeShow(true);
  }

  // One playlist's page (after it closed TiviBro, or most of its channels fail; issue #25).
  function openPlaylist(id) {
    var raw = S().playlists.filter(function (x) { return x.id === id; })[0];
    if (!raw || !section('playlists')) return false;
    var p = Store.normalize(raw);
    push(p.name ? I18n.raw(p.name) : 'Playlist', function () { return playlistPage(p); });
    return true;
  }

  // Straight to one section (the phone app's own shortcut, and tests).
  /* Into a section (from the home, a link, Fix a problem, Search or another screen's Blue): the list on the left is
     focused, on the part holding the row picked.  ◀ there goes back, as people press it at once; landing on a row
     instead, ◀ changed a setting with choices on it.  ▶ or OK goes on to the row. */
  function section(id) {
    if (id === 'phone' && !phoneOK()) return false;
    if (!jumping) trail = [];
    homeShow(false);
    if (ALIAS[id]) id = ALIAS[id];
    var pg = pageOf(id);
    if (pg && pg.it) { sec = pg.i; stack = []; sel = pg.n; zone = 'nav'; push(pg.it.page.title, pg.it.page.fn); return true; }
    for (var i = 0; i < SECTIONS.length; i++) if (SECTIONS[i][0] === id && shown(i)) { sec = i; stack = []; sel = 0; zone = 'nav'; build(); return true; } return false; }

  /* Settings from the phone app (ask "settings" in phone.js): the same pages, built by the same code, as
     data the phone draws.  A page is a section plus the page rows followed into it (path, by row).  Each
     row: head, info, toggle, choice (with its choices), cycle (◀ ▶ only), page, or action (which runs on
     the TV, so a box or menu it opens shows there; the phone can type into boxes).  After a change the
     page is built again and sent back, so rows that depend on others appear or go. */
  function rowsOf(secId, path) {
    if (ALIAS[secId]) secId = ALIAS[secId];
    var pg0 = pageOf(secId);
    if (pg0 && pg0.n >= 0) { secId = SECTIONS[pg0.i][0]; path = [pg0.n].concat(path || []); }
    var i = -1; for (var x = 0; x < SECTIONS.length; x++) if (SECTIONS[x][0] === secId) i = x;
    if (i < 0) throw new Error('No such settings page');
    var list = shape(FNS[i], SECTIONS[i][1]), title = title0(SECTIONS[i]), trail = [title], shown0 = title;
    (path || []).forEach(function (n) {
      var it = list[n];
      var pg = it && (it.page || it.phonePage);
      if (!pg) throw new Error('That page has changed on the TV.  Go back and open it again.');
      var named = pg.title && typeof pg.title === 'object' && pg.title.s != null;   // a name kept as written (I18n.raw)
      title = named ? String(pg.title.s) : pg.title;
      trail.push(named ? pg.title : title); list = shape(pg.fn, title, true);
      shown0 = named ? pg.title : title;
    });
    return { title: title, shown: shown0, trail: trail, list: list };     // shown: the title, a name still marked as one
  }
  function title0(sct) { return title(sct); }
  /* One Settings row as the phone app and web editor get it: its label, value, kind and what it can do, in the
     language they asked in. */
  function rowData(it, n) {
    var v = '';
    try { v = it.value ? String(T(it.value() || '')) : ''; } catch (e) {}
    /* In the language the phone or the web editor asked in (I18n.within around Settings.phone): the TV draws its
       own rows through I18n.t, so here the same.  A name (I18n.raw) stays as it is.  The English label is kept
       for actionTone below. */
    var en = String(it.phoneLabel != null ? it.phoneLabel : it.label || '');
    // A row marked raw (a language's own name: "English" stays "English" in Spanish) keeps its name, as on the TV.
    var r = { i: n, label: it.raw && it.phoneLabel == null ? en : String(T(it.phoneLabel != null ? it.phoneLabel : it.label || '')), sub: it.sub ? String(T(it.sub)) : '' };
    if (it.head) r.kind = 'head';
    else if (it.info) { r.kind = 'info'; r.value = v; }
    else if (it.toggle) { r.kind = 'toggle'; r.on = !!it.get(); }
    else if (it.values) {
      r.kind = 'choice'; r.options = it.labels.map(String); r.cur = it.values.indexOf(it.get()); r.value = v;
      if (it.notes) r.notes = it.notes.map(function (x) { return x ? String(T(x)) : ''; });   // each option's note (noted)
    }
    else if (it.cycle) { r.kind = 'cycle'; r.value = v; }
    else if (it.page || it.phonePage) { r.kind = 'page'; r.value = v === '›' ? '' : v; if ((it.page || it.phonePage).live) r.live = 1; }
    else if (it.action) { r.kind = 'action'; r.value = v; }
    else { r.kind = 'info'; r.value = v; }
    if (it.swatch) try { r.swatch = it.swatch() || ''; } catch (e) {}
    if (it.chips) r.chips = it.chips.map(function (c) { return { t: String(T(c.t)), tone: c.tone || '' }; });   // pills (playlistChips)
    if (it.phone) { r.phone = it.phone; if (it.sid) r.sid = it.sid; if (it.epage) r.epage = it.epage; if (it.ptype) r.ptype = it.ptype; if (it.pref) r.pref = it.pref; }
    if (it.tv) r.tv = 1;
    if (it.move) r.move = 1;              // can be dragged to another place (op "move")
    if (it.go) r.go = it.go;                // a row that opens another section (link): the phone opens it there
    if (it.lit) r.lit = String(T(it.lit));  // ...on this row (a setting's home, also): lit up as a search hit is
    // The row's look (the Settings overhaul): its kind, whether it wants you, a tip or a jump, the first sentence.
    r.look = kindOf(it);
    if (it.attn) r.attn = 1;
    if (it.cls === 'tip' || it.cls === 'jump' || it.cls === 'adv-row') r.style = it.cls;
    // Buttons that do something right away look like buttons on the phone and in the web editor: a "now"
    // (Reload guide now) is the main one on its page; one that deletes or resets is red and asks first.
    if (r.look === 'action' && !it.go) { var t = actionTone(en); if (t) r.tone = t; }
    if (r.sub) { var b1 = brief(r.sub); if (b1 !== r.sub) r.brief = b1; }
    return r;
  }
  /* A button pressed on the phone asks its questions on the phone.  While it runs (and for a while
     after, as answers can take a moment), a box, menu or "are you sure" it opens, and the toasts it
     shows, go to the phone instead of the TV's screen: the answer carries { dialog } and the phone
     shows it, then answers with op "answer".  Nothing appears on the TV.  Rows the phone does all by
     itself carry phone (phoneDoes); rows that only make sense on the TV's screen carry tv: 1. */
  var cap = null, dlgN = 0, asked = {};          // asked: recent questions by id, to answer one that timed out
  function startCapture() {
    endCapture();
    var c = cap = { dialog: null, toasts: [], last: Date.now(), wake: null, orig: { menu: UI.menu, prompt: UI.prompt, confirm: UI.confirm, toast: U.toast } };
    function got(d) {
      if (cap !== c) return false;
      d.id = 'd' + (++dlgN); c.dialog = d; c.last = Date.now();
      var t = Date.now(); Object.keys(asked).forEach(function (k) { if (t - asked[k].at > 3600e3) delete asked[k]; });
      asked[d.id] = { kind: d.kind, title: d.title, from: c.from, at: t };
      if (c.wake) c.wake(); return true;
    }
    UI.menu = function (title, items, onBack) { var list = (items || []).filter(Boolean); if (!got({ kind: 'menu', title: String(title || ''), items: list.map(function (x) { return { label: String(x.label || ''), sub: x.sub ? String(x.sub) : '', current: !!x.current }; }), _items: list, _back: onBack })) c.orig.menu.apply(UI, arguments); };
    UI.prompt = function (title, value, done, hint, secret, okLabel) { if (!got({ kind: 'prompt', title: String(title || ''), value: String(value == null ? '' : value), hint: hint ? String(hint) : '', secret: !!secret, ok: okLabel ? String(okLabel) : '', _done: done })) c.orig.prompt.apply(UI, arguments); };
    UI.confirm = function (title, yesLabel, yes) { if (!got({ kind: 'confirm', title: String(title || ''), ok: String(yesLabel || 'OK'), _yes: yes })) c.orig.confirm.apply(UI, arguments); };
    U.toast = function (m) { if (cap !== c) return c.orig.toast.apply(U, arguments); c.toasts.push(String(m)); c.last = Date.now(); if (c.wake) c.wake(); };
    c.timer = setTimeout(endCapture, 60000);                       // nobody answered: back to normal
    return c;
  }
  function endCapture() {
    if (!cap) return;
    var o = cap.orig; clearTimeout(cap.timer);
    UI.menu = o.menu; UI.prompt = o.prompt; UI.confirm = o.confirm; U.toast = o.toast;
    cap = null;
  }
  // After a step: wait for a box or menu, or for the toasts to settle (up to 8 s for slow checks).
  function settle(c, secId, path) {
    var started = Date.now();
    return new Promise(function (resolve) {
      function check() {
        c.wake = null;
        var quiet = Date.now() - c.last;
        if (c.dialog || (quiet > 700 && (c.toasts.length || Date.now() - started > 1500)) || Date.now() - started > 8000) return done();
        c.wake = check; setTimeout(check, 250);
      }
      function done() {
        c.wake = null;
        var d = c.dialog, out = { msg: c.toasts.join('  '), page: null };
        c.toasts = [];
        try { out.page = forPhone.page(secId, path); } catch (e) {}
        if (d) out.dialog = { id: d.id, kind: d.kind, title: d.title, items: d.items, value: d.value, hint: d.hint, secret: d.secret, ok: d.ok };
        else endCapture();
        resolve(out);
      }
      setTimeout(check, 120);
    });
  }
  /* A search hit's current value, for the phone's results: On or Off for a switch, the choice's name for a choice,
     nothing for the rest (pages and buttons have no value worth showing there).  [list]: the hit's own page. */
  function hitValue(list, label) {
    var it = (list || []).filter(function (x) { return x && x.label === label; })[0];
    if (!it) return '';
    try {
      if (it.toggle) return String(T(it.get() ? 'On' : 'Off'));
      if (it.values && it.value) return String(T(it.value() || ''));
    } catch (e) {}
    return '';
  }
  var forPhone = {
    _timeout: function () { endCapture(); },          // tests: as if a minute passed
    _convUnknown: function () { convSt = null; convAt = 0; },     // tests: as if Settings had just started
    /* Before a page goes to the phone: the audio converter's state, read in the background, is known (up to 3 s).
       Without it the phone got "checking…" for good and a "Get the converter now" that, by the time it was
       pressed, had become "The converter comes with TiviBro": "That can't be changed that way". */
    ready: function () {
      if (typeof Convert === 'undefined' || convSt || typeof Net === 'undefined' || !Net.port) return Promise.resolve();
      return Promise.race([Convert.status(true).then(function (x) { convSt = x; convAt = Date.now(); }), new Promise(function (r) { setTimeout(r, 3000); })]);
    },
    /* A page for the phone or the web editor, made by make() (in the asker's language): when drawing it started reads
       (a server's libraries, say), wait for them, up to 20 s, and make it again with what they found. */
    settled: function (make) {
      reads = [];
      var first = make(), w = reads; reads = [];
      if (!w.length) return Promise.resolve(first);
      var all = Promise.all(w.map(function (p) { return Promise.resolve(p).catch(function () {}); }));
      return Promise.race([all, new Promise(function (r) { setTimeout(r, 20000); })]).then(function () { return make(); });
    },
    /* Each section with its title, and for the everyday ones (the home's tiles) the one line saying what it's set to
       now (tileLine), which the phone puts under its big cards.  Blank for the rest. */
    sections: function () {
      // In their groups' order, each with its group's name and whether it's an everyday one (a tile on the TV).
      return grouped(shownIds()).map(function (g) {
        var x = SECTIONS.filter(function (y) { return y[0] === g.id; })[0];
        var o = { id: x[0], title: String(T(title(x))), group: String(groupName(g.g)) };
        if (TILES.indexOf(x[0]) >= 0) { o.tile = 1; var l = tileLine(x[0]); if (l) o.line = String(l); }
        return o;
      });
    },
    /* Search every setting, for the phone and the web editor's search box: each hit with its section and the rows
       to follow to its page (the same path page() takes), best matches first (name before note). */
    find: function (q) {
      q = norm1(q).trim(); if (q.length < 2) return [];
      var hits = [], seen = {};
      findIndex().forEach(function (r) {
        var name = norm1(T(r.label)) + norm1(r.label), note = norm1(r.sub ? T(r.sub) : '') + norm1(r.sub), key = r.label + '|' + r.sub;
        var w = name.indexOf(q) >= 0 ? 0 : note.indexOf(q) >= 0 ? 1 : -1;
        if (w < 0 || seen[key]) return;
        seen[key] = 1; hits.push({ r: r, w: w });
      });
      hits.sort(function (a, b) { return a.w - b.w || a.r.trail.length - b.r.trail.length; });
      return hits.slice(0, 40).map(function (h) {
        var r = h.r, path = [], list = null, i = -1;
        for (var x = 0; x < SECTIONS.length; x++) if (SECTIONS[x][0] === r.sec) i = x;
        try {
          list = shape(FNS[i], SECTIONS[i][1]);
          r.chain.forEach(function (pg) {
            var n = list.findIndex(function (it) { var p = it && (it.page || it.phonePage); return p && p.fn === pg.fn; });
            if (n < 0) throw new Error('moved');
            path.push(n); list = shape(pg.fn, pg.title, true);
          });
        } catch (e) { return null; }
        return { label: String(T(r.label)), sub: r.sub ? brief(String(T(r.sub))) : '', trail: r.trail.map(function (t) { return String(T(t)); }).join('  ›  '), sec: r.sec, path: path, value: hitValue(list, r.label) };
      }).filter(Boolean);
    },
    page: function (secId, path) { var p = rowsOf(secId, path); return { title: String(T(p.shown)), trail: p.trail.map(function (x) { return String(T(x)); }), rows: p.list.map(rowData).filter(function (r, n) { return !p.list[n].preview; }) }; },   // pictures (a preview, the TMDB credit) stay on the TV
    // op: 'toggle' (on), 'choice' (v: the choice's index), 'cycle' (dir), 'action', 'answer' (to a dialog).
    change: function (secId, path, n, op, a) {
      if (op === 'answer') {
        var c = cap, d = c && c.dialog;
        if (!d || d.id !== String(a.dialog || '')) {
          /* The TV stopped waiting after a minute (someone took longer to copy an API key, say): ask the
             same question again behind the scenes and give it this answer, so it isn't lost. */
          var was = asked[String(a.dialog || '')];
          endCapture();
          if (was && was.from && !a.cancel) {
            var again = rowsOf(was.from.sec, was.from.path).list[was.from.n];
            if (again && again.action && !again.page && !again.tv) {
              var c4 = startCapture(); c4.from = was.from;
              try { again.action(); } catch (e) { endCapture(); throw e; }
              var d4 = c4.dialog;
              if (d4 && d4.kind === was.kind && d4.title === was.title) { a.dialog = d4.id; return forPhone.change(secId, path, n, 'answer', a); }
              endCapture();
            }
          }
          throw new Error('The TV stopped waiting for that answer.  Press the button again.');
        }
        c.dialog = null;
        if (!a.cancel) {
          if (d.kind === 'prompt') d._done(String(a.value == null ? '' : a.value).slice(0, 4000));
          else if (d.kind === 'confirm') d._yes();
          else { var it = d._items[+a.choice]; if (!it) throw new Error('Not one of the choices'); if (it.action) it.action(); }
        } else if (d.kind === 'menu' && d._back) d._back();
        Store.saveSettings();
        return settle(c, secId, path);
      }
      var p = rowsOf(secId, path), it2 = p.list[n], msg = '';
      if (!it2) throw new Error('That setting has changed on the TV.  Look again.');
      if (op === 'toggle' && it2.toggle) { if (!!it2.get() !== (a.on !== false)) it2.set(a.on !== false); }
      else if (op === 'choice' && it2.values) { var v = it2.values[+a.v]; if (v === undefined) throw new Error('Not one of the choices'); if (it2.get() !== v) it2.set(v); }
      else if (op === 'cycle' && it2.cycle) it2.cycle(+a.dir < 0 ? -1 : 1);
      else if (op === 'move' && it2.move) it2.move(Math.max(-500, Math.min(500, Math.round(+a.by) || 0)));
      else if (op === 'action' && it2.action && !it2.page) {
        if (it2.tv) { it2.action(); Store.saveSettings(); return { msg: 'On the TV\'s screen now', page: forPhone.page(secId, path) }; }
        var c2 = startCapture(); c2.from = { sec: secId, path: path, n: n };
        try { it2.action(); } catch (e) { endCapture(); throw e; }
        Store.saveSettings();
        return settle(c2, secId, path);
      }
      // The row isn't what the phone showed (it changed on the TV meanwhile): the page as it is now.
      else return { msg: 'That changed on the TV.  Here it is now.', page: forPhone.page(secId, path) };
      Store.saveSettings();
      return { msg: msg, page: forPhone.page(secId, path) };
    }
  };

  // Drawn again in a new language (I18n.onChange in app.js).
  // Settings has the remote again after something opened from it (My media's Excluded files) gave it away.
  function regain() { UI.setHandler(keys); build(); }
  // The home too when it's showing (the language can change while it is: the TV's own, or a dictionary still loading).
  function redraw() { if (document.getElementById('viewSettings').classList.contains('hidden')) return; if (onHome) homeBuild(); else build(); }
  return { BOX_MODELS: BOX_MODELS, capturing: function () { return !!cap; }, dns: { ids: DNS_IDS, names: DNS_NAMES, ask: askDns }, open: open, openFrom: openFrom, redraw: redraw, regain: regain, assignGuide: assignGuide, section: section, showRow: showRow, openPlaylist: openPlaylist, openTeams: openTeams, live: live, reset: function () { stack = []; sel = 0; }, phone: forPhone, placeHelp: function () { var h = document.getElementById('setHelp'); if (h && !h.classList.contains('empty')) underNow(h); },
    LOOK: { ACCENTS: ACCENTS, ACCENT_NAMES: ACCENT_NAMES, THEMES: THEMES, THEME_NAMES: THEME_NAMES, THEME_INK: THEME_INK } };
})();
