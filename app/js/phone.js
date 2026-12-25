/* The TiviBro phone app, from the TV's side (the helper's service/companion.js does the work).
   Settings, Phone app and web editor: switch the connection on, pair a phone with a QR code or a code typed on the
   phone, see and remove paired phones, and name the TV.  While the connection is on, TiviBro checks
   the helper every few seconds: a phone that asked for the web editor gets it started here.  It also
   carries out the phone's remote presses and answers its questions (ASK: the guide, schedules,
   reminders, recordings, favorites, Movies and Shows, typing into text boxes on screen, adding a shared playlist
   link, backups and restores).
   Plain ES5 for the old Chromium on webOS. */
var Phone = (function () {
  'use strict';
  // fn in the language the phone or the web editor asked in (I18n.within), the TV's when it didn't say.
  function inLang(code, fn) { return typeof I18n !== 'undefined' && I18n.within ? I18n.within(code, fn) : fn(); }
  // That language's dictionary loaded first (I18n.need).
  function need(code) { return typeof I18n !== 'undefined' && I18n.need ? I18n.need(code) : Promise.resolve(); }
  // A message or an error the TV made (webedit.js's, often after some waiting) in the phone's language.
  function sayIn(m, code) { return typeof I18n !== 'undefined' && I18n.say ? I18n.say(m, code) : m && m.message ? m.message : m; }
  var st = null, timer = null, fast = null, onChange = null, handled = 0;

  function base() { return Net.port ? 'http://127.0.0.1:' + Net.port : ''; }
  function call(path, body) {
    if (!base()) return Promise.reject(new Error('The network helper is not running, so phones can\'t connect.  See Settings, System.'));
    return Net.ctlFetch(base() + path, { method: body ? 'POST' : 'GET', cache: 'no-store', headers: (body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || U.httpSays(r.status, 'helper')); return j; }); });
  }
  function set(s) {
    var before = st ? JSON.stringify([st.on, st.phones, st.pairing && st.pairing.paired, st.name, st.running]) : '';
    st = s;
    if (s.wantEditor && s.wantEditor !== handled) { handled = s.wantEditor; editorForPhone(); }
    if (onChange && before !== JSON.stringify([s.on, s.phones, s.pairing && s.pairing.paired, s.name, s.running])) { try { onChange(s); } catch (e) {} }
    return s;
  }
  function refresh() { return call('/companion/status').then(set); }

  // A phone asked for the web editor: start it, then tell the helper (which hands the phone a session).
  function editorForPhone() {
    Log.info('phone', 'A phone asked for the web editor');
    (WebEdit.on ? Promise.resolve() : WebEdit.start()).then(function () { return call('/companion/editor-done', {}); }).then(set)
      .catch(function (e) { Log.warn('phone', 'Could not start the editor for the phone: ' + (e && e.message)); });
  }

  function poll() {
    clearInterval(timer);
    timer = setInterval(function () { if (st && st.on) refresh().catch(function () {}); }, 4000);
  }
  // After the helper is up: tell it our version (phones see it), pick up a request from a phone.
  function start() {
    if (!base()) return;
    call('/companion/set', { version: TIVIBRO_VERSION, setup: setupNow }).then(set).then(function (s) {
      if (s.on) { Log.info('phone', 'Phone app connection is on, port ' + s.port + ', ' + s.phones.length + ' phone(s) paired'); loop(); }
    }).catch(function (e) { Log.warn('phone', 'Phone app connection: ' + (e && e.message)); });
    poll();
  }
  // Opened by a phone (launch params) or brought forward by one: look now rather than in a few seconds.
  function launched(p) {
    if (!p || !p.companion) return false;
    Log.info('phone', 'Opened from the phone app' + (p.companion.editor ? ' for the web editor' : ''));
    if (base()) refresh().catch(function () {});
    return true;
  }

  /* ---------- the remote and Play on TV ---------- */
  // Waits with the helper for commands from phones, and carries them out.
  var polling = false, lastSeq = 0, lineupAt = 0;
  function loop() {
    if (polling || !base() || !(st && st.on)) return;
    polling = true;
    Net.ctlFetch(base() + '/companion/next?since=' + lastSeq, { cache: 'no-store', headers: ({}) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        polling = false;
        if (j.seq != null) lastSeq = Math.max(lastSeq, +j.seq || 0);
        (j.cmds || []).forEach(function (c) { lastSeq = Math.max(lastSeq, c.id); run(c); });
        if (j.wantLineup) sendLineup();
        if (j.on === false) { if (st) st.on = false; return; }
        loop();
      }, function () { polling = false; setTimeout(loop, 3000); });
  }
  // Commands wait until TiviBro has its channels (a phone may have opened it a moment ago).  A few
  // questions work on a TV with no playlist yet: adding one, typing into the set-up screen, backups.
  function ready() { return typeof Library !== 'undefined' && Library.count() > 0 && Views.tab; }
  var EARLY = { share: 1, playlist: 1, input: 1, backup: 1, restore: 1, mymedia: 1, reminders: 1, snaps: 1, plex: 1 };
  /* Does what the phone app asked (a key, typing, a setting, a backup and the rest), waiting until TiviBro is ready
     unless it's one of the EARLY asks.  The phone's activity keeps the screensaver away. */
  function run(c, tries) {
    // Anything from the phone (typing into a box, the touchpad, a question) is someone using TiviBro: the TV's
    // screensaver waits, as for a button press (discussion #36: it came up over the set-up screen while typing).
    if (typeof Awake !== 'undefined' && Awake.touch) Awake.touch();
    if (c.type === 'ask' && EARLY[c.what]) return answer(c);
    if (!ready()) {
      if ((tries || 0) < 60) setTimeout(function () { run(c, (tries || 0) + 1); }, 500);
      else if (c.type === 'ask') call('/companion/answer', { id: c.id, ok: false, error: 'TiviBro on the TV has no channels loaded yet.' }).catch(function () {});
      return;
    }
    if (c.type === 'ask') return answer(c);
    /* A button from the phone takes TiviBro's screensaver (or the dimmed screen) away first, as the remote's first
       press does (ui.js), and is used up doing it: it went to the screen under the screensaver, so the phone's
       remote seemed to do nothing while the screensaver showed.  Play on TV goes ahead anyway. */
    var woke = typeof Burnin !== 'undefined' && Burnin.activity && Burnin.activity();
    // On a box, its own screensaver (Daydream) may be over TiviBro: the phone's button ends it, as the remote's would.
    if (typeof Platform !== 'undefined' && Platform.wakeScreen && Platform.wakeScreen()) woke = true;
    if (woke && (c.type === 'key' || c.type === 'action')) { Log.info('phone', 'From ' + (c.from || 'a phone') + ': ' + (c.key || c.action) + ' took the screensaver away'); return; }
    try {
      fromPhone((c.from || 'a phone') + ': ' + c.type + ' ' + (c.key || c.action || c.k || c.text || ''));
      if (c.type === 'key') { UI.press(c.key); }
      else if (c.type === 'action') { if (UI.modalOpen) UI.close(); Views.runAction(c.action, Views.full ? 'player' : 'list'); }
      else if (c.type === 'play' && c.team) {
        // A followed team's game, from the phone's Sports widget: as a launcher's team link (launch.js), its
        // channels tried in turn.
        if (UI.modalOpen) UI.close();
        Launch.handle({ open: { action: 'team', id: String(c.team) } });
      }
      else if (c.type === 'play') {
        var ch = Library.find(c.k);
        if (!ch) { U.toast('That channel isn\'t in this playlist'); return; }
        if (!Parental.blockedOk(ch)) { U.toast(Library.name(ch) + ' is locked.  Open it on the TV with the PIN.'); return; }
        if (UI.modalOpen) UI.close();
        // A reminder's programme (s, from the phone's notification): with the other channels showing it to fall back on.
        var pg = c.s ? (Epg.request(ch) || []).filter(function (x) { return x.s === c.s; })[0] : null;
        if (pg && Views.playChain) Views.playChain(Views.sameShowing(ch, pg), 'phone');
        else Views.startChannel(ch, false, Views.goFull);
        U.toast('Playing ' + Library.name(ch) + (c.from ? ', from ' + c.from : ''));
      }
      else if (c.type === 'text') { if (UI.modalOpen) UI.close(); if (Views.full) Views.runAction('exit', 'player'); Views.switchTab('search'); Search.query(c.text); }
      pushState(true);
    } catch (e) { Log.warn('phone', 'Could not carry out ' + c.type + ': ' + (e && e.message)); }
  }

  /* What the phone sent, in the log once for a run of the same thing (issue #346: typing on the phone sent "input" every
     second or two, and a problem report's log was nothing but those lines, the player's own cut off).  The same line
     again within a minute is counted, and the count is logged when something else comes. */
  var lastFrom = { line: '', at: 0, n: 0 };
  function fromPhone(line) {
    var now = Date.now();
    if (line === lastFrom.line && now - lastFrom.at < 60000) { lastFrom.n++; lastFrom.at = now; return; }
    if (lastFrom.n) Log.info('phone', 'From ' + lastFrom.line + ' (' + (lastFrom.n + 1) + ' times)');
    lastFrom = { line: line, at: now, n: 0 };
    Log.info('phone', 'From ' + line);
  }

  /* ---------- questions from the phone (POST /v1/ask) ---------- */
  function answer(c) {
    fromPhone((c.from || 'a phone') + ': ' + c.what);
    Promise.resolve().then(function () {
      var fn = ASK[c.what];
      if (!fn) throw new Error('This TiviBro can\'t answer "' + c.what + '".  Update TiviBro on the TV.');
      // A Kids profile on the TV (profiles.js): the phone can watch and pick, not change the TV's lists or settings.
      if (typeof Profiles !== 'undefined' && Profiles.kids() && KIDS_NO[c.what]) throw new Error('A Kids profile is in use on the TV.  Switch profile on the TV first.');
      // In the phone's language (c.lang, from translated phone apps): what the answer builds right away, once
      // that language's dictionary is loaded (the TV loads only the ones in use).
      return need(c.lang).then(function () { return inLang(c.lang, function () { return fn(c.args || {}, c); }); });
    }).then(function (data) {
      if (data && typeof data === 'object' && data.msg) data.msg = sayIn(data.msg, c.lang);
      return call('/companion/answer', { id: c.id, ok: true, data: data === undefined ? null : data });
    },
      function (e) {
        Log.warn('phone', c.what + ' for the phone failed: ' + (e && e.message));
        return call('/companion/answer', { id: c.id, ok: false, error: (e && sayIn(e, c.lang)) || 'failed', log: e && e.tried && e.tried.length ? e.tried : undefined });
      })
      .then(function () { pushState(true); }, function () {});
  }
  // A guide programme for the phone: its times and marks, and TMDB's poster, facts, age rating and episode title.
  function prog(p, c) {
    var x = { t: p.t, s: p.s, e: p.e };
    // What the TV's guide marks it with: its kind (m movie, s sports, n news, c kids, d documentary, the theme's
    // colours on the TV), new, and the season and episode.
    if (p.mv || p.k) x.c = p.mv ? 'm' : p.k;
    if (p.n) x.nw = 1;
    if (p.ep) x.ep = p.ep;
    // A movie (movies.js, TMDB): its poster and a few facts for the phone's guide and schedule.
    var m = c && typeof Movies !== 'undefined' ? Movies.of(c, p) : null;
    if (m) x.m = { i: m.poster || '', y: m.year || '', g: m.genre || '', r: m.rating || '', ct: m.cert || '' };
    // Else a TV show TMDB knows (series.js), as the TV's guide shows it: its poster and facts, marked as a series.
    else {
      // Not known yet: asked for in the background (the TV only asks about what its own screen shows), so
      // the phone has the poster when it asks again.
      var sh = c && typeof Series !== 'undefined' ? (Series.known(c, p) || (Series.soon ? Series.soon(c, p) : null)) : null;
      if (sh) x.m = { k: 's', i: sh.poster || '', y: sh.year || '', g: sh.genre || '', r: sh.rating || '', n: sh.network || '', ct: sh.cert || '' };
      // The episode's own title, once TMDB's season is known (asked for in the background, like the show).
      var et = sh && p.ep && Series.episode ? Series.episode(sh, p.ep) : null;
      if (et && et.t) x.et = String(et.t).slice(0, 80);
    }
    return x;
  }
  // TMDB's summary of a movie or show, where the guide says nothing about it.
  function plotOf(c, p) {
    var m = typeof Movies !== 'undefined' ? Movies.of(c, p) : null;
    if (m && m.plot) return m.plot;
    var sh = typeof Series !== 'undefined' && Series.known ? Series.known(c, p) : null;
    return sh && sh.plot || '';
  }
  // Recording or set to record (the phone's Record button on a programme): 'rec', 'sched' or ''.
  function recOf(c, p) { try { var r = typeof Record !== 'undefined' && Record.of ? Record.of(c, p) : null; return r ? (r.status === 'recording' ? 'rec' : 'sched') : ''; } catch (e) { return ''; } }
  function hasReminder(k, s) { return (Store.edits.reminders || []).some(function (r) { return r.k === k && r.s === s; }); }
  function chan(k) {
    var c = Library.find(k);
    if (!c) throw new Error('That channel isn\'t in this playlist.');
    return c;
  }
  function vodKind(a) { return a.kind === 'series' ? 'series' : 'movie'; }
  /* Before the phone starts something on the TV: the menu, fullscreen and the side menu put away.  The side menu left
     open stayed drawn over Movies when a movie was started from the phone's Library (discussion #36). */
  function leaveFull() {
    if (UI.modalOpen) UI.close();
    if (Views.full) Views.runAction('exit', 'player');
    if (document.body.classList.contains('nav-open') && Views.closeNav) Views.closeNav();
  }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
  var found = [];                        // the media servers the last Look for servers found (mymedia)
  var KIDS_NO = { share: 1, settings: 1, chan: 1, vis: 1, recordings: 1, snaps: 1, playlist: 1, restore: 1, mymedia: 1, logs: 1 };
  var ASK = {
    /* The guide for a page of channels: what is on at `at` and the two after it.  Channels whose guide
       isn't loaded yet come back without programmes (and the guide starts loading them); the phone asks
       again for those. */
    guide: function (a) {
      var gid = a.group || Library.ALL, at = +a.at || Date.now(), list = Library.channels(gid), off = Math.max(0, +a.offset || 0), lim = Math.min(200, Math.max(1, +a.limit || 60)), pending = 0;
      var rows = list.slice(off, off + lim).map(function (c) {
        var l = Epg.request(c);
        if (!l) { pending++; return typeof DeadList !== 'undefined' && DeadList.marked(c) ? { k: c.k, dead: 1 } : { k: c.k }; }
        var out = [];
        for (var i = 0; i < l.length && out.length < 3; i++) if (l[i].e > at && l[i].e > l[i].s) { var x = prog(l[i], c); if (hasReminder(c.k, l[i].s)) x.r = 1; if (!out.length) { x._p = l[i]; x._c = c; } out.push(x); }
        var row = { k: c.k, p: out, a: c.arch ? 1 : 0 }, ql = Library.qualityLabel ? Library.qualityLabel(c) : '';
        if (ql) row.q = ql;          // HD, FHD, 4K: the channel's line in the phone's guide
        if (typeof DeadList !== 'undefined' && DeadList.marked(c)) row.dead = 1;      // not playing lately (issue #37)
        return row;
      });
      /* What's on now on each channel gets a few lines of its description (the guide's, else TMDB's summary):
         one helper request for the page, waited for at most 2.5 s (a page asked for again has them). */
      var want = [];
      rows.forEach(function (row) { var x = row.p && row.p[0]; if (x && x._p) want.push({ c: x._c, p: x._p, x: x }); });
      var fill = function () { want.forEach(function (w) { var d = w.p.dx || plotOf(w.c, w.p); if (d) w.x.d = String(d).slice(0, 200); }); };
      var tidy = function () { rows.forEach(function (row) { (row.p || []).forEach(function (x) { delete x._p; delete x._c; }); }); return { total: list.length, offset: off, rows: rows, pending: pending }; };
      if (!want.length || !Epg.snippets) return tidy();
      return Promise.race([Epg.snippets(want, 200), new Promise(function (r) { setTimeout(r, 2500); })]).then(function () { fill(); return tidy(); });
    },
    /* One programme, everything the TV knows (the phone's details sheet): its description in full, TMDB's
       picture and facts for a movie or show (and the episode's own title, summary and still), the channel's
       catch-up, and other showings of it in the next week. */
    prog: function (a) {
      var c = chan(a.k), l = Epg.request(c) || [], s = +a.s, p = null;
      for (var i = 0; i < l.length; i++) if (l[i].s === s) { p = l[i]; break; }
      if (!p) throw new Error('That programme is no longer in the guide.');
      var x = prog(p, c), now = Date.now();
      x.k = c.k; x.ch = Library.name(c); x.arch = c.arch || 0;
      if (hasReminder(c.k, p.s)) x.r = 1;
      var rc = recOf(c, p); if (rc) { x.rec = rc; x.recId = Record.of(c, p).id; }
      // Watch from the start: the channel keeps it (catch-up), and it has started.
      if (c.arch && p.s <= now && p.s > now - c.arch * 86400e3) x.cu = 1;
      var m = typeof Movies !== 'undefined' ? Movies.of(c, p) : null, sh = !m && typeof Series !== 'undefined' ? (Series.known(c, p) || null) : null;
      var t = m || sh;
      if (t) {
        x.tm = { k: m ? 'm' : 's', poster: t.poster || '', backdrop: t.backdropHd || t.backdrop || '', plot: t.plot || '', year: t.year || '', genre: t.genre || '', rating: t.rating || '', runtime: U.runtime(t.runtime) || '', network: t.network || '' };
        if (/^tvdb:/.test(String(t.id || '')) || t.provider === 'TheTVDB') x.tm.tvdb = 1;   // credited on the phone (TheTVDB's terms)
        var e = sh && p.ep && Series.episode ? Series.episode(sh, p.ep) : null;
        if (e) x.tm.ep = { t: e.t || '', plot: e.plot || '', still: e.still || '' };
      }
      // Other showings: the same title on any channel, from now to a week ahead (not this one).
      var others = [], hits = Epg.search ? Epg.search(function (tt) { return tt === p.t; }, 40).filter(function (r) { return r.p.e > now && r.p.s < now + 7 * 86400e3; }) : [];
      if (hits.length) {
        // The guide's ids to channels in the lists (one channel for each).
        var want = {}, byId = {}; hits.forEach(function (r) { want[r.key] = 1; });
        var all = Library.mixList ? Library.mixList('search') : Library.data.channels;
        for (var j = 0; j < all.length; j++) { var id = Epg.epgId(all[j]); if (id && want[id] && !byId[id] && Library.shownAnywhere(all[j])) byId[id] = all[j]; }
        hits.forEach(function (r) {
          var oc = byId[r.key] || Library.find(r.key);
          if (!oc || (oc.k === c.k && r.p.s === p.s) || others.length >= 8) return;
          others.push({ k: oc.k, ch: Library.name(oc), s: r.p.s, e: r.p.e });
        });
      }
      others.sort(function (u, v) { return u.s - v.s; });
      x.more = others;
      var done = function () { var d = p.dl || p.d || plotOf(c, p); if (d) x.d = String(d).slice(0, 2000); x.dp = !d && !!Epg.inHelper ? 1 : 0; return x; };
      if (p.d != null || !Epg.snippets) return done();
      return Promise.race([Epg.snippets([{ c: c, p: p }], 2000), new Promise(function (r) { setTimeout(r, 3000); })]).then(done);
    },
    // Watch a programme from its start on the TV (catch-up): one that's on now, or one that has aired.
    catchup: function (a) {
      var c = chan(a.k), l = Epg.request(c) || [], s = +a.s, p = null;
      for (var i = 0; i < l.length; i++) if (l[i].s === s) { p = l[i]; break; }
      if (!p) throw new Error('That programme is no longer in the guide.');
      if (!c.arch) throw new Error('This channel has no catch-up.');
      if (UI.modalOpen) UI.close();
      Views.playCatchup(c, p, 0);
      return { ok: true };
    },
    // One channel's programmes, from as far back as catch-up goes to a week ahead, with descriptions.
    schedule: function (a) {
      var c = chan(a.k), l = Epg.request(c);
      if (!l) return { k: c.k, pending: true, progs: [] };
      var now = Date.now(), from = now - (c.arch ? c.arch * 86400000 : 3 * 3600000), to = now + 8 * 86400000;
      // Never two programmes at one start (the phone lists them by start): empty ones are left out (epg.js untangle).
      var seen = {}, list = l.filter(function (p) { if (!(p.e > from && p.s < to && p.e > p.s) || seen[p.s]) return false; seen[p.s] = 1; return true; }).slice(0, 700);
      if (list.length) Epg.desc(c, list[0]);
      return { k: c.k, arch: c.arch || 0, descPending: !!Epg.inHelper && list.some(function (p) { return p.d == null; }),
        progs: list.map(function (p) { var x = prog(p, c); if (p.d) x.d = String(p.d).slice(0, 800); if (hasReminder(c.k, p.s)) x.r = 1; var rc = p.e > now ? recOf(c, p) : ''; if (rc) x.rec = rc; return x; }) };
    },
    remind: function (a) {
      var c = chan(a.k), s = +a.s, l = Epg.request(c) || [], p = l.filter(function (x) { return x.s === s; })[0];
      if (!p) throw new Error('That programme is no longer in the guide.');
      var r = Store.edits.reminders, i = r.findIndex(function (x) { return x.k === c.k && x.s === s; }), on = a.on !== false;
      if (on && i < 0) r.push({ k: c.k, s: p.s, e: p.e, t: p.t });
      if (!on && i >= 0) r.splice(i, 1);
      Store.saveEdits();
      Log.info('remind', (on ? 'Reminder set: ' : 'Reminder removed: ') + p.t + ' at ' + U.hhmm(p.s) + ' on ' + Library.name(c) + ' (from the phone app)');
      if (typeof Remind !== 'undefined' && Remind.sync) Remind.sync(true);
      if (Views.tab === 'guide' && typeof Guide !== 'undefined') Guide.draw();
      U.toast(on ? 'Reminder set for ' + p.t + ', ' + U.hhmm(p.s) : 'Reminder removed');
      return { on: on };
    },
    fav: function (a) {
      var c = chan(a.k), want = a.on !== false;
      if (Library.isFav(c.k) !== want && Library.toggleFav(c.k) == null) throw new Error('This playlist isn\'t mixed into Favorites and your groups.  On the TV: Settings > Playlists and accounts > the playlist > Mix into the first playlist.');
      Views.refreshLists(true);
      lineupAt = 0; sendLineup();
      return { on: Library.isFav(c.k) };
    },
    /* Changes to one channel from the phone's long press: what it is now (op 'info'), hide, rename (an
       empty name goes back to the provider's), put in or take out of one of your groups, or a new group
       with it, or follow the team whose channel it is (op 'follow', My teams).  The phone's channel list
       follows (the lineup is sent again). */
    chan: function (a) {
      var c = chan(a.k), op = String(a.op || 'info'), msg = '';
      var E = Store.edits, mine = function () { return Library.customGroups().map(function (g) { return { id: g.id, name: g.name, has: g.items.indexOf(c.k) >= 0 ? 1 : 0 }; }); };
      if (op === 'hide') { Library.hideChannel(c.k, a.on !== false); msg = a.on !== false ? 'Hidden on the TV.  Bring it back in Settings > Channels and groups.' : 'Shown again'; }
      else if (op === 'rename') { var n = String(a.name || '').trim().slice(0, 80); Library.renameChannel(c.k, n); msg = n ? 'Renamed to ' + n : 'Back to the provider\'s name'; }
      else if (op === 'group') {
        var g = Library.customGroups().filter(function (x) { return x.id === a.group; })[0];
        if (!g) throw new Error('That group isn\'t on the TV any more.');
        if (a.on !== false) { if (!Library.canGroup(c)) throw new Error('This playlist isn\'t mixed into Favorites and your groups.  On the TV: Settings > Playlists and accounts > the playlist > Mix into the first playlist.'); Library.copyTo(g.id, [c.k]); msg = I18n.t('Added to {x}', { x: g.name }); } else { Library.removeFrom(g.id, c.k); msg = I18n.t('Taken out of {x}', { x: g.name }); }
      } else if (op === 'newgroup') {
        var nm = String(a.name || '').trim().slice(0, 80); if (!nm) throw new Error('Give the group a name.');
        if (!Library.canGroup(c)) throw new Error('This playlist isn\'t mixed into Favorites and your groups.  On the TV: Settings > Playlists and accounts > the playlist > Mix into the first playlist.');
        var ng = Library.createGroup(nm); Library.copyTo(ng.id, [c.k]); msg = 'New group ' + nm + ', with this channel';
      } else if (op === 'follow') {
        var tm = Teams.ofChannel(c); if (!tm) throw new Error('That isn\'t a team\'s channel.');
        Teams.follow(tm.id, a.on !== false); msg = a.on !== false ? 'Following the ' + tm.name + '.  Find them in My teams.' : 'Stopped following the ' + tm.name;
      } else if (op === 'logo') {
        // A logo of your own: a link, or a small picture the phone made (data:); empty goes back to the provider's.
        var lv = Library.setLogo(c.k, a.url); msg = lv ? I18n.t('New logo for {x}', { x: Library.name(c) }) : 'Back to the provider\'s logo';
      } else if (op !== 'info') throw new Error('Unknown change');
      if (op !== 'info') { Views.refreshLists(true); lineupAt = 0; sendLineup(); }
      var team = Teams.ofChannel(c);
      return { k: c.k, name: Library.name(c), provider: c.n, renamed: !!E.renames[c.k], hidden: !!E.hiddenChannels[c.k], logo: Views.logoOf(c) || '', ownLogo: Library.customLogo(c.k) ? 1 : 0, group: Library.groupName(c.g), groups: mine(), msg: msg,
        team: team ? { id: team.id, name: team.name, on: Teams.follows(team.id) ? 1 : 0 } : null };
    },
    /* Sports (sports.js): the TV's Sports screen for the phone's Sports tab.  op: 'list' (the rows, after a look at
       ESPN, and every row with whether it's shown), 'game' (one game's page: box score, leaders, standings, every
       shot so far for hockey and basketball, your channels), 'remind' (a reminder on the best channel, set or
       cancelled), 'follow' (a team, on or off), 'show' (a hidden score shown), 'rows' (the leagues shown and the
       rows' order, as Blue on the TV's Sports).  A team whose scores you hide comes without them, and without
       where the ball is or the shots.  Documented in docs/wiki/Phone-app-protocol.md. */
    sports: function (a, c) {
      if (typeof Sports === 'undefined') return { off: true, msg: 'Update TiviBro on the TV for Sports.' };
      function team(g, t) { var h = Sports.hidden(g); return { id: t.id || '', eid: t.eid || '', name: t.name, full: t.full, abbr: t.abbr, logo: t.logo, color: t.color, rec: t.rec, rank: t.rank || 0, score: h || g.state === 'pre' || t.score == null || g.text ? null : t.score, txt: !h && g.state !== 'pre' && g.text && t.score != null ? String(t.score) : '', mine: t.id && Teams.follows(t.id) ? 1 : 0 }; }
      function chans(g) { return Sports.channels(g).slice(0, 8).map(function (x) { return { k: x.c.k, n: Library.name(x.c), logo: Views.logoOf(x.c) || '', what: x.p ? x.p.t : x.net ? x.net + ' shows it' : '' }; }); }
      function one(g, full) {
        var cs = full ? chans(g) : chans(g).slice(0, 1);
        var league = (Sports.league(g.lg) || {}).name || '', label = g.alpine ? Sports.alpineLabel(g, I18n.t) : g.session ? I18n.t(g.session) : '';
        return { id: g.id, lg: g.lg, league: I18n.t(league), s: g.s, tbd: g.tbd ? 1 : 0, state: g.state, detail: g.detail, hidden: Sports.hidden(g) ? 1 : 0, name: label ? g.name + ' · ' + label : g.name,
          teams: g.teams.map(function (t) { return team(g, t); }), nets: g.nets, venue: g.venue, note: g.note, chans: cs, r: cs[0] && Sports.reminded(g, Library.find(cs[0].k)) ? 1 : 0,
          // Football being played: where the ball is (field.js draws it); hockey and basketball: 'rink' or 'court'.
          sit: g.sit && !Sports.hidden(g) ? g.sit : null, arena: Sports.arena(g) || '' };
      }
      // Every row the Sports screen can have, in its order, with whether a league's is shown (My teams, Live now and
      // Recent results always are when they have games).
      function allRows() {
        var on = Sports.leagues().map(function (l) { return l.id; });
        return Sports.rowOrder().map(function (r) { return { id: r.id, name: I18n.t(r.name), league: r.league || '', on: !r.league || on.indexOf(r.league) >= 0 ? 1 : 0 }; });
      }
      var op = String(a.op || 'list');
      if (op === 'list') return Sports.refresh(false).then(function () {
        // Refresh finishes outside the phone-language scope set by answer().
        return inLang(c.lang, function () {
          return { rows: Sports.rows(I18n.t).map(function (r) { return { id: r.id, t: r.title, sub: r.sub, games: r.items.map(function (g) { return one(g, false); }) }; }),
            leagues: Sports.leagues().map(function (l) { return I18n.t(l.name); }), all: allRows() };
        });
      });
      // op 'rows': { on: [league ids shown] } and/or { order: [row ids, first to last] }, as Blue on the TV's Sports.
      if (op === 'rows') {
        if (Array.isArray(a.on)) Sports.setLeagues(a.on.map(String).filter(function (id) { return Sports.league(id); }));
        if (Array.isArray(a.order)) {
          var known = Sports.rowOrder().map(function (r) { return r.id; }), ord = a.order.map(String).filter(function (id) { return known.indexOf(id) >= 0; });
          Sports.setOrder(ord.concat(known.filter(function (id) { return ord.indexOf(id) < 0; })));
        }
        return { all: allRows() };
      }
      var g = Sports.byId(String(a.id || ''));
      if (!g) throw new Error('That game isn\'t on the TV\'s Sports any more.  Pull to refresh.');
      if (op === 'game') return Sports.summary(g).then(function (v) {
        return inLang(c.lang, function () { var o = one(g, true); o.sum = Sports.hidden(g) ? null : v; return o; });
      });
      if (op === 'remind') {
        var c = Sports.channels(g)[0];
        if (!c) throw new Error('None of the TV\'s channels has this game.');
        if (g.alpine && (g.state !== 'pre' || g.tbd || g.s <= Date.now())) throw new Error(I18n.t('Reminders are for games that haven\'t started'));
        var on = Sports.remind(g, c.c);
        if (on === null) throw new Error(I18n.t('Reminders are for games that haven\'t started'));
        return { on: on ? 1 : 0 };
      }
      if (op === 'follow') { var id = String(a.team || ''); if (!Teams.team(id)) throw new Error('Unknown team'); Teams.follow(id, a.on !== false); if (Views.refreshLists) Views.refreshLists(true); return { on: Teams.follows(id) ? 1 : 0 }; }
      if (op === 'show') { Sports.reveal(g); return one(g, true); }
      throw new Error('Unknown request');
    },
    /* One search over everything (the phone's Search): channels by name, what's on now and later in the guide (as the
       TV's Search finds it), and the provider's movies and shows.  q: two letters or more.  Programmes carry what the
       guide rows do (prog), so the phone shows them alike; movies and shows are the Library's own items (voditems). */
    find: function (a) {
      var q = String(a.q || '').trim().slice(0, 80), lq = q.toLowerCase(), now = Date.now();
      if (lq.length < 2) return { q: q, chans: [], now: [], later: [], movies: [], shows: [] };
      var chans = [];
      Library.channels(Library.ALL).forEach(function (c) {
        if (chans.length >= 20 || !Library.shownAnywhere(c)) return;
        var n = Library.name(c); if (n.toLowerCase().indexOf(lq) < 0) return;
        var nn = Epg.peek(c), on = nn && nn.now;
        chans.push({ k: c.k, n: n, num: c.num || '', logo: Views.logoOf(c) || '', q: Library.qualityLabel ? Library.qualityLabel(c) || '' : '', t: on ? on.t : '', s: on ? on.s : 0, e: on ? on.e : 0 });
      });
      var nowL = [], later = [];
      (typeof Search !== 'undefined' && Search.find ? Search.find(lq, { limit: 80, mine: true }) : []).forEach(function (r) {
        if (r.p.e <= now) return;
        var x = prog(r.p, r.c); x.k = r.c.k; x.n = Library.name(r.c); x.num = r.c.num || ''; x.logo = Views.logoOf(r.c) || '';
        if (hasReminder(r.c.k, r.p.s)) x.r = 1;
        if (r.p.s <= now) { if (nowL.length < 20) nowL.push(x); } else if (later.length < 25) later.push(x);
      });
      var vod = function (k) {
        if (typeof Vod === 'undefined' || !Vod.phone || !Vod.phone.items) return Promise.resolve([]);
        return Promise.resolve(Vod.phone.items(k, '', lq, 0, 20)).then(function (r) { return (r && r.items) || []; }, function () { return []; });
      };
      return Promise.all([vod('movie'), vod('series')]).then(function (v) { return { q: q, chans: chans, now: nowL, later: later, movies: v[0], shows: v[1] }; });
    },
    /* Movies on now (onnow.js on the TV): the movies on now and starting in the next three hours, each
       once with the channels showing it.  { off } when there's no TMDB token or it's switched off. */
    onnow: function () {
      if (typeof Movies === 'undefined' || !Movies.on()) return { off: true, msg: 'Save a TMDB token (Settings > Online services) to see the movies on now.' };
      var sh = Movies.shelves();
      function one(g) {
        var m = g.m;
        Movies.fill(m);
        return { id: m.id, title: m.title, year: m.year || '', genre: m.genre || '', runtime: U.runtime(m.runtime) || '', rating: m.rating || '', plot: m.plot || '',
          poster: m.poster || '', backdrop: m.backdropHd || m.backdrop || '', logo: m.logo || '', live: g.live ? 1 : 0,
          chans: g.list.map(function (x) { return { k: x.c.k, n: Library.name(x.c), logo: Views.logoOf(x.c) || '', s: x.p.s, e: x.p.e, r: hasReminder(x.c.k, x.p.s) ? 1 : 0 }; }) };
      }
      // The genre shelves (Movies.genres): each movie by its id and whether it's the one on now.
      var genres = Movies.genres(sh).map(function (r) { return { t: r.title, ids: r.items.map(function (g) { return g.m.id + (g.live ? '|on' : '|soon'); }) }; });
      return { on: sh.on.map(one), soon: sh.soon.map(one), genres: genres, looking: Movies.pending > 0 ? 1 : 0 };
    },
    /* Show or hide channels in one group (the channel sheet's "Show or hide channels…"), hidden ones too.
       op list: the group's channels with on (shown); op save: { changes: { key: true (show) | false } }.
       The group: the one the phone is showing, else the channel's own. */
    vis: function (a) {
      var gid = String(a.group || '');
      if (!Views.canManage(gid)) { if (!a.k) throw new Error('Pick a group first.'); gid = chan(a.k).g; }
      var all = Library.channels(gid, true);
      if (String(a.op || 'list') === 'save') {
        var ch = a.changes || {}, change = {}, hid = 0, shown = 0;
        all.forEach(function (c) { if (ch.hasOwnProperty(c.k) && !!ch[c.k] === Library.isHidden(c.k)) { change[c.k] = !ch[c.k]; if (ch[c.k]) shown++; else hid++; } });
        if (hid || shown) { Library.hideChannels(change); Views.refreshLists(true); lineupAt = 0; sendLineup(); }
        return { msg: hid || shown ? [hid ? hid + ' hidden' : '', shown ? shown + ' shown' : ''].filter(Boolean).join(', ') + ' on the TV' : 'Nothing changed' };
      }
      return { group: gid, title: Library.groupName(gid), rows: all.map(function (c) { return { k: c.k, n: Library.name(c), num: c.num || '', logo: Views.logoOf(c) || '', on: Library.isHidden(c.k) ? 0 : 1, g: Epg.hasData(c) ? 1 : 0 }; }), loading: Epg.loading ? 1 : 0 };
    },
    /* TiviBro's Settings on the phone, page by page (see Settings.phone): the list of pages, one page, or a
       change on it (op toggle, choice, cycle, move, action).  Locked with the TV's PIN when Settings is: the
       answer says so ({ locked }) and the phone asks for the PIN. */
    settings: function (a, c) {
      if (typeof SetSnap !== 'undefined' && c) SetSnap.noteLang(c.lang);     // its pages in this language go in the copy for when TiviBro is away
      try { Parental.phoneOk(a.pin); } catch (e) { if (e.code === 'pin') return { locked: true, msg: e.message }; throw e; }
      var op = String(a.op || 'page'), path = Array.isArray(a.path) ? a.path.map(Number) : [];
      // In the phone's language (c.lang, sent by phone apps that are translated), else the TV's: the page is
      // built after ready(), out of answer()'s I18n.within.
      function inLangOf(fn) { return inLang(c && c.lang, fn); }
      if (op === 'sections') return inLangOf(function () { return { sections: Settings.phone.sections() }; });
      if (op === 'find') return inLangOf(function () { return { hits: Settings.phone.find(String(a.q || '').slice(0, 80)) }; });
      return Settings.phone.ready().then(function () {
        if (op === 'page') return Settings.phone.settled(function () { return inLangOf(function () { return Settings.phone.page(String(a.sec || ''), path); }); });
        return inLangOf(function () {
          return Settings.phone.change(String(a.sec || ''), path, +a.i, op, a);
        });
      });
    },
    medialibrary:function (a) { return MediaSeries.phone.query(a); },
    mediashow:function (a) { return MediaSeries.phone.detail('show',a.handle); },
    mediaepisodes:function (a) { var q = {}; Object.keys(a).forEach(function (k) { q[k] = a[k]; }); q.kind = 'episode'; return MediaSeries.phone.query(q); },
    mediaepisode:function (a) { return MediaSeries.phone.detail('episode',a.handle); },
    mediaedit:function (a) { return MediaSeries.phone.edit(a); },
    mediaplay:function (a) { leaveFull(); return MediaSeries.phone.play(a); },
    // kind 'media': My media (Media.phone), the same shape as Movies.
    vodcats: function (a) { return a.kind === 'media' ? Media.phone.cats() : Vod.phone.cats(vodKind(a)); },
    voditems: function (a) { return a.kind === 'media' ? Media.phone.items(a.cat, a.q, a.offset, a.limit) : Vod.phone.items(vodKind(a), a.cat, a.q, a.offset, a.limit); },
    vodinfo: function (a) { return a.kind === 'media' ? Media.phone.info(a.id) : Vod.phone.info(vodKind(a), a.id); },
    // My list and watched marks of Movies and Shows (discussion #430); on: true or false, the same answer when it already was.
    vodmine: function (a) { if (a.kind === 'media') return Promise.reject(new Error('My list is for Movies and Shows')); return Vod.phone.mine(vodKind(a), a.id, a.on !== false && a.on !== 0); },
    vodwatched: function (a) { if (a.kind === 'media') return Promise.reject(new Error('Marking watched is for Movies and Shows')); return Vod.phone.watched(vodKind(a), a.id, a.ep, a.on !== false && a.on !== 0); },
    vodplay: function (a, c) {
      if (typeof MediaSeries !== 'undefined') MediaSeries.leave();
      leaveFull();
      return (a.kind === 'media' ? Media.phone.play(a.id, a.fromStart) : Vod.phone.play(vodKind(a), a.id, a.ep, a.fromStart)).then(function (r) { U.toast('Playing ' + r.title + (c.from ? ', from ' + c.from : '')); return r; });
    },
    /* My media sources from the phone app (Settings > My media there): the list, finding DLNA servers,
       adding one, a WebDAV folder or a Dropbox folder (dbfolders is its folder picker), and each
       source's rescan, content, details and remove, plus the TMDB token.  Sealed: WebDAV logins, the
       Dropbox refresh token and the TMDB token cross here, and none of them ever goes back.  A scan can take minutes: after 25
       seconds the answer says it is still going, and the TV finishes it (and says so on screen). */
    // The phone app's Plex tab (plexphone.js): browsing, and playing on the TV.  Sealed: server tokens cross here.
    // My media's questions come the same way (mediaphone.js), and Jellyfin's (src 'jellyfin', or a title on a Jellyfin
    // server): the phone's Plex screens draw all three.
    plex: function (a) { return typeof MediaPhone !== 'undefined' && MediaPhone.mine(a) ? MediaPhone.answer(a) : (typeof JellyPhone !== 'undefined' && (a.src === 'jellyfin' || (a.server && Jellyfin.server(String(a.server)))) ? JellyPhone : PlexPhone).answer(a); },
    mymedia: function (a) {
      var op = String(a.op || 'sources');
      function src() { var s = MediaStore.source(String(a.id || '')); if (!s) throw new Error('That media source no longer exists.'); return s; }
      function sources() {
        return MediaStore.publicSources().map(function (s) {
          var row = { id: s.id, name: s.name, type: s.type, mode: s.contentMode || 'movies', movies: MediaStore.movies(s.id).length, episodes: s.episodeFiles || 0, scanning: Media.isScanning(s.id) ? 1 : 0 };
          if (s.type === 'dropbox' || s.type === 'gdrive' || s.type === 'smb') { row.root = s.root || ''; row.account = s.account || ''; }
          return row;
        });
      }
      function waitFor(p, still) {
        return Promise.race([p, new Promise(function (ok) { setTimeout(function () { ok({ still: true }); }, 25000); })]).then(function (r) {
          r = r || {};
          if (r.still) return { msg: still, sources: sources() };
          if (r.error) throw new Error(r.message || 'That didn\'t work.  Look at the TV for more.');
          return { msg: r.msg || '', sources: sources() };
        });
      }
      if (op === 'sources') return MediaStore.load().then(function () { return { sources: sources(), token: MediaStore.preferences().tmdbConfigured ? 1 : 0, gdAccounts: MediaStore.gdriveAccounts() }; });
      if (op === 'discover') return Media.discover().then(function (list) { found = list; return { servers: list.map(function (x, i) { return { i: i, name: String(x.name || 'Media server').slice(0, 80) }; }) }; });
      if (op === 'adddlna') {
        var server = found[+a.i];
        if (!server) throw new Error('Look for servers again.');
        return waitFor(Media.addServer(server).then(function (r) { return r && !r.error ? { msg: server.name + ' added: ' + (r.count || 0) + ' movies.' } : r; }), server.name + ' added.  The TV is still looking through it.');
      }
      if (op === 'addwebdav') {
        var address = String(a.address || '').trim();
        if (!/^https?:\/\/[^\s]+$/i.test(address)) throw new Error('Enter the folder\'s full address, starting with https:// or http://.');
        return waitFor(Media.addAddress(address, String(a.user || '').slice(0, 300), String(a.pass || '').slice(0, 2000)).then(function (r) { return r && !r.error ? { msg: 'Added: ' + (r.movies || 0) + ' movies.' + Media.leftOut(r.skipped) } : r; }),
          'Login accepted.  The TV is still looking through the folder.');
      }
      if (op === 'dbfolders' || op === 'adddropbox') {
        var refresh = String(a.refresh || '').trim(), dbPath = String((op === 'dbfolders' ? a.path : a.root) || '').trim();
        var signIn = 'Dropbox didn\'t accept that sign-in.  Sign in again.';
        if (!/^[\x21-\x7e]{8,4096}$/.test(refresh)) throw new Error(signIn);
        if (dbPath.length > 2000 || (dbPath && dbPath !== '/' && dbPath.charAt(0) !== '/')) throw new Error('That isn\'t a Dropbox folder.');
        if (op === 'dbfolders') return Media.dropboxFolders(refresh, dbPath === '/' ? '' : dbPath).then(function (r) {
          if (r.error) throw new Error(r.error === 'login' ? signIn : r.message || 'Dropbox didn\'t answer.  Try again.');
          return { folders: (r.folders || []).map(function (f) { return { name: String(f.name || ''), path: String(f.path || '') }; }), account: String(r.account || '') };
        });
        return waitFor(Media.addDropbox(refresh, dbPath === '/' ? '' : dbPath, String(a.name || '').slice(0, 80)).then(function (r) {
          if (r && r.error === 'login') return { error: 'login', message: signIn };
          return r && !r.error ? { msg: 'Added: ' + plural(r.movies || 0, 'movie') + ' and ' + plural(r.episodes || 0, 'episode') + '.' + Media.leftOut(r.skipped) } : r;
        }), 'Signed in to Dropbox.  The TV is still looking through the folder.');
      }
      /* A Windows or network share (SMB): smbdiscover (the servers on the network), smbshares (the disk shares
         on a server), smbfolders (one folder's folders) and addsmb (the folder picked).  The login comes with each ask and is never sent back. */
      // The libraries on a server whose login can be used again: [{ id, name, user }], never a password.
      if (op === 'smbsaved') return Promise.resolve({ saved: Media.smbSaved(String(a.server || ''), String(a.name0 || '')) });
      // A share's or WebDAV folder's new login, checked with the server first.
      if (op === 'login') return Media.setLogin(String(a.id || ''), String(a.user || '').slice(0, 300), String(a.pass || '').slice(0, 2000), String(a.domain || '').slice(0, 100)).then(function (r) { if (r.error) throw new Error(r.message); return { msg: r.msg, sources: sources() }; });
      if (op === 'smbdiscover') return Media.smbDiscover().then(function (list) { return { servers: list.map(function (x) { return { name: String(x.name || ''), server: String(x.server || '') }; }) }; });
      if (op === 'smbshares' || op === 'smbfolders' || op === 'addsmb') {
        var at = Media.smbAddress(a.server);
        if (!at) throw new Error('Enter the server\'s name or IP address, like NAS or 192.168.1.20.');
        var login = { server: at.server, share: String(a.share || at.share || ''), user: String(a.user || '').slice(0, 300), pass: String(a.pass || '').slice(0, 400), domain: String(a.domain || '').slice(0, 100), name: String(a.name0 || '').slice(0, 80) };
        // saved: a library's id on this server, whose login is used (the phone never has its password).
        if (a.saved) { var kept = Media.smbLoginOf(a.saved); if (!kept) throw new Error('That library is gone from the TV.'); login.user = kept.user; login.pass = kept.pass; login.domain = kept.domain; }
        if (op === 'smbshares') return Media.smbShares(login).then(function (r) {
          if (r.error) throw new Error(r.message || 'The server didn\'t answer.');
          return { shares: (r.shares || []).map(function (x) { return { name: String(x.name || ''), comment: String(x.comment || '') }; }) };
        });
        if (op === 'smbfolders') return Media.smbFolders(login, String(a.path || '/')).then(function (r) {
          if (r.error) throw new Error(r.message || 'The server didn\'t answer.');
          return { folders: (r.folders || []).map(function (f) { return { name: String(f.name || ''), path: String(f.path || '') }; }) };
        });
        login.folder = String(a.folder || at.folder || '/');
        return waitFor(Media.addSmb(login, String(a.name || '').slice(0, 80)).then(function (r) {
          return r && !r.error ? { msg: 'Added: ' + plural(r.movies || 0, 'movie') + ' and ' + plural(r.episodes || 0, 'episode') + '.' + Media.leftOut(r.skipped) } : r;
        }), 'The share accepted the login.  The TV is still looking through the folder.');
      }
      /* Google Drive: the service account's key comes with each ask (gdplaces: its email, shared drives and
         shared folders; gdfolders: one folder's folders; addgdrive: the folder picked).  Never sent back. */
      if (op === 'gdplaces' || op === 'gdfolders' || op === 'addgdrive') {
        var gkey = Media.gdriveKey(a.key), gid = /^[A-Za-z0-9_-]{5,200}$/;
        if (!gkey) throw new Error(/^saved/.test(String(a.key || '')) ? 'No Google Drive key is on the TV yet.  Choose the .json key file.' : 'That isn\'t a service account key.  Use the JSON key file Google Cloud gave you.');
        if (op === 'gdplaces') return Media.gdrivePlaces(gkey).then(function (r) {
          if (r.error) throw new Error(r.message || 'Google Drive didn\'t answer.  Try again.');
          return { account: String(r.account || ''), places: (r.places || []).map(function (p) { return { name: String(p.name || ''), id: String(p.id || ''), driveId: String(p.driveId || ''), kind: p.kind === 'drive' ? 'drive' : 'folder' }; }) };
        });
        if (!gid.test(String(a.parent || a.root || '')) || (a.driveId && !gid.test(String(a.driveId)))) throw new Error('That isn\'t a Google Drive folder.');
        if (op === 'gdfolders') return Media.gdriveFolders(gkey, String(a.parent), String(a.driveId || '')).then(function (r) {
          if (r.error) throw new Error(r.message || 'Google Drive didn\'t answer.  Try again.');
          return { folders: (r.folders || []).map(function (f) { return { name: String(f.name || ''), id: String(f.id || '') }; }) };
        });
        return waitFor(Media.addGdrive(gkey, String(a.root), String(a.driveId || ''), String(a.where || '').slice(0, 300), String(a.name || '').slice(0, 80)).then(function (r) {
          return r && !r.error ? { msg: 'Added: ' + plural(r.movies || 0, 'movie') + ' and ' + plural(r.episodes || 0, 'episode') + '.' + Media.leftOut(r.skipped) } : r;
        }), 'Google Drive accepted the key.  The TV is still looking through the folder.');
      }
      if (op === 'rescan') { var s1 = src(); return waitFor(Media.rescan(s1.id, !!a.restart).then(function (r) { return r && !r.error ? { msg: r.note || r.text || (r.count || 0) + ' movies on ' + s1.name + '.' } : r; }), 'Still scanning ' + s1.name + ' on the TV.'); }
      if (op === 'mode') {
        var s2 = src(), mode = String(a.mode || '');
        if (['automatic', 'movies', 'shows'].indexOf(mode) < 0) throw new Error('Not one of the choices');
        return waitFor(Media.changeSourceMode(s2.id, mode).then(function () { return { msg: s2.name + ' updated.' }; }), s2.name + ' updated.  The TV is scanning it again.');
      }
      if (op === 'details') { var s3 = src(); return waitFor(Media.sourceDetailsNow(s3.id).then(function (r) { var k = s3.contentMode; return { msg: k === 'shows' ? (r && r.shows || 0) + ' shows updated.' : k === 'automatic' ? (r && r.movies || 0) + ' movies and ' + (r && r.shows || 0) + ' shows updated.' : (r && r.updated || 0) + ' movies updated.' }; }), 'The TV is fetching the details.'); }
      if (op === 'remove') return WebEdit.run('mediaRemove', { id: src().id }).then(function (r) { Settings.live(); return { msg: r.msg, sources: sources() }; });
      if (op === 'token') {
        var t = String(a.token || '').trim();
        return Media.setTmdbToken(t).then(function () { Settings.live(); return { msg: t ? 'TMDB token saved on the TV.' : 'TMDB token removed.  Saved details stay.', token: t ? 1 : 0 }; });
      }
      throw new Error('Unknown My media request');
    },
    /* Recordings on the TV's USB drive (the phone's Recordings screen, and Record on a programme or channel): op
       'list' (the default), 'add' (a programme: k, s; on now records from now, later is scheduled), 'now' (a channel
       from now: k), 'stop' (recording or scheduled: id), 'delete' (id), 'convert' (id: to one MP4 with its details), 'watch' (id, from: 'start' or resume).
       'rule' (a recording rule made or changed: rule { id, kind 'series' or 'time', k, title, any, nw, keep, start, dur,
       days }, RecRules.fromPhone) and 'unrule' (a rule stopped: id).
       Every op answers with the list, the drive, the rules and a line to show. */
    recordings: function (a) {
      if (typeof Record === 'undefined' || !Record.base()) throw new Error('TiviBro\'s helper isn\'t running on the TV, and it does the recording.');
      var op = String(a.op || 'list'), id = String(a.id || '');
      var one = function () { var r = Record.recs.filter(function (x) { return x.id === id; })[0]; if (!r) throw new Error('That recording isn\'t on the TV any more.'); return r; };
      var watched = function (r) { var ps = Record.posOf(r.id); return !!(ps && r.dur > 0 && (U.isWatchedAt ? U.isWatchedAt(ps.t, r.dur) : ps.t >= r.dur * 0.9)); };
      var out = function (msg) {
        return Record.drives().catch(function () { return []; }).then(function (dv) {
          var sp = Record.space;
          // box: an Android box records to its own storage (or a card or drive the box has), not a USB drive in a TV.
          return { msg: msg || '', box: typeof Platform !== 'undefined' && Platform.box ? 1 : 0, drive: sp ? { name: sp.name || '', freeMB: sp.freeMB, totalMB: sp.totalMB, low: !!sp.low } : dv.length ? { name: dv[0].name || '', freeMB: -1, totalMB: -1 } : null,
            items: Record.recs.map(function (r) {
              var ps = Record.posOf(r.id), m = r.meta || {};
              return { id: r.id, t: r.title || '', ch: r.channel || '', k: r.key || '', st: r.status, s: r.start, e: r.end, at: r.startedAt || 0, b: r.bytes || 0, dur: r.dur || 0,
                err: r.status !== 'done' && r.error ? String(r.error).slice(0, 200) : '', ep: r.ep || '', d: String(r.desc || m.plot || '').slice(0, 600), logo: r.logo || '', poster: m.poster || '',
                pos: ps && ps.t > 0 ? Math.round(ps.t) : 0, w: watched(r) ? 1 : 0,
                // Convert to MP4: cv 1 when it can be, conv: 'running 40', 'mp4', 'mkv' or the reason it failed; folder: where it is on the drive.
                cv: Record.canConvert && Record.canConvert(r) ? 1 : 0, conv: r.conv ? (r.conv.running ? 'running ' + (r.conv.pct || 0) : r.conv.done || (r.conv.error ? 'error: ' + String(r.conv.error).slice(0, 160) : '')) : '', folder: r.folder || '',
                rule: r.rule || '' };
            }),
            // Recording rules (recrules.js): say is the TV's own line for it; n scheduled now, left over the provider's limit.
            rules: (Record.rules || []).map(function (u) {
              return { id: u.id, kind: u.kind, t: u.title || '', k: u.key || '', ch: u.channel || '', any: u.any ? 1 : 0, nw: u.newOnly ? 1 : 0, keep: u.keep || 0,
                s: u.start || 0, dur: u.dur || 0, days: u.days || [], say: typeof RecRules !== 'undefined' ? RecRules.describe(u) : '',
                n: Record.recs.filter(function (r) { return r.rule === u.id && r.status === 'scheduled'; }).length, left: typeof RecRules !== 'undefined' ? RecRules.skippedOf(u.id) : 0 };
            }) };
        });
      };
      var then = function (msg) { return function () { return Record.list().then(function () { return out(msg); }); }; };
      if (op === 'list') return Record.list().then(function () { return out(''); });
      if (op === 'add') {
        var c = chan(a.k), s = +a.s, l = Epg.request(c) || [], p = l.filter(function (x) { return x.s === s; })[0], t0 = Date.now();
        if (!p) throw new Error('That programme is no longer in the guide.');
        if (p.e <= t0) throw new Error('That programme has already ended.');
        if (Record.of(c, p)) return out('Already ' + (Record.of(c, p).status === 'recording' ? 'recording.' : 'set to record.'));
        if (p.s > t0) return Record.schedule(c, p, true).then(then('Will record ' + p.t + ' at ' + U.hhmm(p.s) + '.'));
        return Record.now(c, p, true).then(then('Recording ' + p.t + ' until ' + U.hhmm(p.e) + '.'));
      }
      if (op === 'now') {
        var c2 = chan(a.k), nn = Epg.nowNext ? Epg.nowNext(c2) : null, t1 = Date.now(), pn = nn && nn.now && nn.now.s <= t1 && nn.now.e > t1 ? nn.now : null, r0 = Record.of(c2, pn);
        if (r0 && r0.status === 'recording') return out('Already recording ' + Library.name(c2) + '.');
        return Record.now(c2, pn, true).then(then('Recording ' + (pn ? pn.t + ' until ' + U.hhmm(pn.e) : Library.name(c2) + ' for an hour') + '.'));
      }
      if (op === 'stop') { var r1 = one(); return Record.stop(r1.id, true).then(then(r1.status === 'scheduled' ? 'Recording cancelled.' : 'Recording stopped.  What was recorded is kept.')); }
      if (op === 'convert') { var r4 = one(); return Record.convert(r4.id, true).then(then('Converting ' + r4.title + ' to MP4 on the TV.  It carries on in the background.')); }
      if (op === 'delete') {
        var r2 = one();
        if (r2.status === 'recording') throw new Error('Stop the recording first.');
        return Record.remove(r2.id, true).then(then('Deleted ' + r2.title + '.'));
      }
      if (op === 'rule' && typeof RecRules !== 'undefined') return RecRules.fromPhone(a.rule || {}).then(function (m) { return out(m); });
      if (op === 'unrule' && typeof RecRules !== 'undefined') return RecRules.stopRule(id).then(function (m) { return out(m); });
      if (op === 'watch') {
        var r3 = one();
        if (!(r3.bytes > 0)) throw new Error('Nothing recorded yet.');
        if (UI.modalOpen) UI.close();
        Record.watch(r3, a.from === 'start');
        return out('Playing on the TV.');
      }
      throw new Error('Unknown recordings request');
    },
    /* Reminders still to come (the phone's Reminders screen): the list, cancelling one, or all. */
    reminders: function (a) {
      var op = String(a.op || 'list');
      return WebEdit.runData('reminders', { op: op, k: a.k, s: a.s }).then(function (r) { return { msg: r.msg || '', items: r.data }; });
    },
    /* Restore points on the TV (the phone's Backups and restore points): list, make, restore, delete. */
    snaps: function (a, c) {
      var op = String(a.op || 'list'), id = String(a.id || '');
      // The names the TV gives its own restore points ("Before restoring ..."), in the phone's language.
      var named = function (x) { return x.kind === 'auto' || /^Before /.test(x.name || '') ? inLang(c && c.lang, function () { return String(I18n.t(x.name || '')); }) : x.name || ''; };
      var run = op === 'make' ? WebEdit.runData('makeSnap', { name: String(a.name || '').slice(0, 60) }) : op === 'restore' ? WebEdit.runData('restoreSnap', { id: id }) : op === 'delete' ? WebEdit.runData('deleteSnap', { id: id }) : Promise.resolve({ msg: '' });
      return run.then(function (r) { return WebEdit.runData('listSnaps', {}).then(function (l) { return { msg: op === 'list' ? '' : r.msg || '', items: (l.data || []).map(function (x) { return { id: x.id, name: named(x), at: x.at || 0, kind: x.kind || '', playlist: x.playlist || '' }; }) }; }); });
    },
    // A provider link shared to the phone app: added like the web editor's Add a playlist.
    playlist: function (a) {
      // Typed in on the phone (Add playlist… in its Settings): the type and its fields as they are.
      // Its connection changed from the phone (Settings > Playlists and accounts > the playlist > Connection): blank keeps what it has.
      if (a.edit) return WebEdit.run('updatePlaylist', { id: String(a.edit), name: String(a.name || '').slice(0, 60), server: String(a.server || '').trim(), user: String(a.user || '').trim(), pass: String(a.pass || ''),
        m3u: String(a.m3u || '').trim(), portal: String(a.portal || '').trim(), mac: String(a.mac || '').trim(), sn: String(a.sn || '').trim(), id1: String(a.id1 || '').trim(), id2: String(a.id2 || '').trim(), added: +a.added || 0 });
      if (a.type === 'stalker') return WebEdit.run('addPlaylist', { type: 'stalker', name: String(a.name || '').slice(0, 60), portal: String(a.portal || '').trim(), mac: String(a.mac || '').trim(), sn: String(a.sn || '').trim(), id1: String(a.id1 || '').trim(), id2: String(a.id2 || '').trim(), model: String(a.model || ''), epg: String(a.epg || ''), use: !!a.use });
      // A Tvheadend server (discussion #509): its address and a user allowed to stream.
      if (a.type === 'tvh') return WebEdit.run('addPlaylist', { type: 'tvh', name: String(a.name || '').slice(0, 60), server: String(a.server || '').trim(), user: String(a.user || '').trim(), pass: String(a.pass || ''), use: !!a.use });
      if (a.type === 'xtream' || a.type === 'm3u') {
        var t = a.type === 'xtream' ? { type: 'xtream', server: String(a.server || '').trim(), user: String(a.user || '').trim(), pass: String(a.pass || '') } : { type: 'm3u', m3u: String(a.m3u || '').trim() };
        if (t.type === 'xtream' && !(t.server && t.user && t.pass)) throw new Error('Fill in the server, username and password.');
        // A file sent first (POST /v1/m3u, service/m3ufiles.js) comes as its "tivibro-file:<id>" address.
        if (t.type === 'm3u' && !/^https?:\/\//i.test(t.m3u) && !/^tivibro-file:[a-f0-9]{16}$/.test(t.m3u)) throw new Error('Enter the whole playlist address, starting with http:// or https://.');
        t.name = String(a.name || '').slice(0, 60); t.epg = String(a.epg || ''); if (a.use) t.use = true;
        return WebEdit.run('addPlaylist', t);
      }
      var l = Links.parse(a.link);
      if (!l) throw new Error('That isn\'t a link TiviBro can use.');
      if (l.type === 'm3u' && l.bare) throw new Error('That is only a server address, without a login.  Share the full link your provider sent.');
      var args = l.type === 'xtream' ? { type: 'xtream', server: l.server, user: l.user, pass: l.pass } : { type: 'm3u', m3u: l.m3u };
      args.name = String(a.name || '').slice(0, 60); args.epg = String(a.epg || ''); if (a.use) args.use = true;
      return WebEdit.run('addPlaylist', args);
    },
    // Typing on the phone into a box on the TV's screen (see inputs()).
    input: function (a) {
      var el = document.querySelector('input[data-tbin="' + String(a.id).replace(/[^0-9]/g, '') + '"]');
      if (!el || el.offsetParent === null) throw new Error('That box is no longer on the TV\'s screen.');
      el.value = String(a.value == null ? '' : a.value).slice(0, 2000);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      if (a.submit && UI.modalOpen && el.closest('#modal')) UI.press('submit');
      return { ok: true };
    },
    /* TiviBro's log for the phone (Settings tab > TiviBro log): the Report a problem text, names taken out, and
       where this session's log is up to (seq).  With since (a seq from before): only the lines written after it,
       so the phone can follow the log live without reading it all every time (names taken out the same way). */
    logs: function (a) {
      if (a && a.since != null) { var t1 = Log.since(a.since); return { seq: t1.seq, lines: Diag.scrub(t1.lines), gap: t1.gap }; }
      var at = Log.seq;
      return Diag.report().then(function (r) { var t = r.text || ''; return { text: t.length > 600000 ? t.slice(-600000) : t, seq: at }; });
    },
    /* Listen on the phone from a box (Platform.listen, android/tv ListenTap): on, the port and one-time token the
       phone connects with; off, the box's own sound back.  An LG TV shares its sound itself (the phone's SoundShare). */
    listen: function (a) {
      if (typeof Platform === 'undefined' || !Platform.listen) throw new Error('This TiviBro can\'t send its sound to a phone.  Update it on the box.');
      var r = Platform.listen(!!(a && a.on));
      if (r && r.error) throw new Error(r.error);
      return r || {};
    },
    // The subtitles of what plays now, and choosing among them (views.js subsPhone): the phone's subtitle button.
    subs: function (a) { return Views.subsPhone(a || {}); },
    /* The Remote's quick buttons (views.js quickPhone): a press first (in the TV's language, for its toasts), then the
       buttons as they are now in the phone's.  A change takes a moment to show (a new audio track, a sound move), so
       the phone asks again shortly after. */
    quick: function (a, c) {
      a = a || {};
      // A quick button pressed (not the phone just looking): the screensaver goes, as for a key.
      if ((a.go || a.id) && typeof Burnin !== 'undefined' && Burnin.activity) Burnin.activity();
      Views.quickAct(a);
      return need(c && c.lang).then(function () { return inLang(c && c.lang, function () { return Views.quickPhone(a); }); });
    },
    // A subtitle file sent from the phone (its text, decoded there): a track on what plays now, switched on.
    subfile: function (a, c) {
      var text = String(a.text || ''), name = String(a.name || 'Subtitles.srt').slice(0, 200);
      if (!text.trim()) throw new Error('That file is empty.');
      if (text.length > 3 * 1048576) throw new Error('That file is too big for subtitles (3 MB at most).');
      var r = Subs.fromAfar(name, text, c && c.from || '');
      return { msg: 'On the TV: ' + r.label + ', ' + r.lines + ' lines.', label: r.label, lines: r.lines };
    },
    // Your set-up shared with your other TVs and boxes from the phone app (share.js): a playlist, a new login, settings.
    share: function (a) { return Share.ask(a || {}); },
    backup: function () {
      return Backup.create().then(function (b) { Store.settings.lastBackup = Date.now(); Store.saveSettings(); return { backup: b }; });
    },
    restore: function (a) {
      return Backup.restore(a.backup).then(function (info) {
        U.toast('Backup restored from your phone: ' + info.playlists + ' playlist' + (info.playlists === 1 ? '' : 's') + '.  Restarting TiviBro…', 4000);
        setTimeout(function () { location.reload(); }, 2000);
        return info;
      });
    }
  };

  /* Text boxes on the TV's screen right now (set-up, search, a rename), so the phone can type into
     them.  Passwords are never sent to the phone: only whether one is filled in. */
  var inSeq = 0;
  function inputs() {
    var out = [];
    [].slice.call(document.querySelectorAll('input')).forEach(function (el) {
      if (el.offsetParent === null || !/^(text|url|password|search|email|)$/.test(el.type)) return;
      var id = el.getAttribute('data-tbin');
      if (!id) { id = String(++inSeq); el.setAttribute('data-tbin', id); }
      var field = el.closest('.field'), modal = el.closest('#modal'), lab = field && field.querySelector('label');
      var label = lab ? lab.textContent : modal ? (document.getElementById('modalTitle') || {}).textContent : el.placeholder || 'Text';
      var secret = el.type === 'password' || (field && field.querySelector('.eye'));
      var x = { id: +id, label: String(label || 'Text').slice(0, 80), type: secret ? 'password' : el.type === 'url' ? 'url' : 'text' };
      if (secret) x.has = el.value ? 1 : 0; else x.value = el.value.slice(0, 500);
      if (modal) x.submit = 1;
      if (document.activeElement === el) x.focus = 1;
      out.push(x);
    });
    return out;
  }

  /* What TiviBro is showing, for the phone's Now playing.  Sent when it changes (checked every second
     and a half, and right after a phone's command). */
  var lastState = '';
  /* What's on the TV right now, for the phone app: the screen, the channel or movie with its picture and progress,
     and what the remote's buttons do. */
  function snapshot() {
    var c = Views.playing, v = Views.vod, video = document.querySelector('video'), out = { tab: Views.tab, full: !!Views.full, mode: Views.mode || '' };
    if (Views.mode === 'vod' && v && v.meta) {
      out.vod = { title: String(v.meta.title || ''), pos: video ? Math.round(Player.position) : 0, dur: Math.round(Player.duration || 0) };
      /* Its picture for the phone's Now on the TV: a poster on the web (TMDB, the provider's), or a Plex title's poster on
         its server, with its key and type so the phone can open its page (the phone asks the server with that server's token, as its Plex tab does).  Never one on this TV. */
      var it = v.meta.item || {}, img = String((it.metadata && it.metadata.poster) || it.cover || it.poster || v.meta.poster || '');
      if (/^https?:\/\//i.test(img) && !/^https?:\/\/(127\.|localhost|\[::1\])/i.test(img)) out.vod.img = img.slice(0, 600);
      if (v.meta.plexPic && v.meta.plexPic.p) out.vod.plex = { s: String(v.meta.plexPic.s || ''), p: String(v.meta.plexPic.p).slice(0, 300), k: String(v.meta.plexPic.k || '').slice(0, 40), t: String(v.meta.plexPic.t || '').slice(0, 20) };
      if (v.meta.plexPic && v.meta.plexPic.p && v.meta.kit && out.vod.plex) out.vod.plex.src = String(v.meta.kit);
      out.paused = !!Player.paused;
    } else if (c) {
      var nn = Epg.peek(c), now = nn && nn.now, next = nn && nn.next;
      out.playing = { k: c.k, name: Library.name(c), num: c.num || '', logo: Views.logoOf(c) || '', group: Library.groupName(c.g) };
      if (now) out.now = { t: now.t, s: now.s, e: now.e };
      // A movie or show on a live channel: its poster (TMDB), as the guide's details show it, for Now on the TV.
      if (now) try {
        var mv = typeof Movies !== 'undefined' && Movies.of ? Movies.of(c, now) : null, sh = !mv && typeof Series !== 'undefined' && Series.of ? Series.of(c, now) : null;
        var pic = String((mv && mv.poster) || (sh && sh.poster) || '');
        if (/^https:\/\//i.test(pic)) out.now.img = pic.slice(0, 600);
      } catch (e) {}
      else { var ex = Search.extra(c); if (ex) out.now = { t: ex }; }
      if (next) out.next = { t: next.t, s: next.s };
      out.paused = !!Player.paused;
    }
    var ins = inputs();
    if (ins.length) out.inputs = ins;
    // Movies and Shows tabs on the phone only when the provider has them.
    var vk = Vod.offered();          // several playlists on: any of them
    out.vod2 = { mediaLibraryVersion:2, movies: vk.indexOf('movie') >= 0, series: vk.indexOf('series') >= 0, media: typeof MediaStore !== 'undefined' && MediaStore.sources().length > 0, onnow: typeof Movies !== 'undefined' && Movies.on(), sports: typeof SportsHub !== 'undefined' && Store.settings.sportsTab !== false, plex: typeof Plex !== 'undefined' && Plex.added(), jellyfin: typeof Jellyfin !== 'undefined' && Jellyfin.added(), mediaRows: typeof MediaPhone !== 'undefined' };
    // Recordings on the phone's home screen: once the TV has a USB drive or recordings, and how many record now.
    if (typeof Record !== 'undefined' && Record.base()) out.rec = { on: Record.shown(), now: Record.recs.filter(function (r) { return r.status === 'recording'; }).length };
    return out;
  }
  function pushState(soon) {
    // "Soon" looks again in 300 ms rather than sending what it sees now: a snapshot taken now and sent
    // later could land after a newer one and leave the phone with the old screen (a box it can't see).
    if (soon) { setTimeout(function () { pushState(false); }, 300); return; }
    if (!base() || !(st && st.on) || !(ready() || document.querySelector('#viewSetup input'))) return;
    var s = snapshot(), k = JSON.stringify(s);
    if (k === lastState) return;
    lastState = k;
    call('/companion/state', { state: s }).catch(function () { if (lastState === k) lastState = ''; });
  }
  setInterval(function () { if (st && st.on) pushState(false); }, 1500);
  /* Channels hidden or shown again, renamed, moved or added to a group, on the TV or from the web editor:
     the phone's channel list follows a couple of seconds later (it reloads when the helper says it's new),
     instead of keeping what it had until you leave and come back. */
  var editsSeen = -1, editsT = 0;
  setInterval(function () {
    if (!(st && st.on && st.phones && st.phones.length) || !base() || !lineupAt) return;     // no phone, or none has asked yet
    if (editsSeen < 0) { editsSeen = Store.editsRev; return; }
    if (Store.editsRev === editsSeen) return;
    editsSeen = Store.editsRev;
    clearTimeout(editsT);
    editsT = setTimeout(function () { lineupAt = 0; sendLineup(); }, 2000);
  }, 1000);

  /* The channel list for the phone: the groups as shown on the TV and every shown channel, with
     what is on now from what the guide already has.  At most once a minute. */
  var LINEUP_MAX = 30000;
  /* Sends the phone app the channel lineup (groups, channels with their logos and numbers, at most LINEUP_MAX), once
     a minute at most, when the channels or edits changed. */
  function sendLineup() {
    if (!ready()) { setTimeout(sendLineup, 1000); return; }
    if (Date.now() - lineupAt < 60000 && lineupAt) return;
    lineupAt = Date.now(); editsSeen = Store.editsRev;
    var groups = [], seen = {}, chans = [], extra = [];
    Library.groups().forEach(function (g) {
      if (g.id === Library.ALL) return;
      var l = Library.channels(g.id);
      if (!l.length) return;
      // Several playlists on: a provider group says whose it is ("Sports" twice would be confusing).
      // pl: the playlist's name, for a phone app that sections them (older ones read the name only).
      var own = Library.multi && !Library.isVirtual(g.id) && !Library.isCustom(g.id), gn = own ? Library.plName(g) + ': ' + g.name : g.name;
      var row = { id: g.id, name: gn, keys: l.map(function (c) { return c.k; }) };
      if (own) row.pl = Library.plName(g);
      groups.push(row);
      extra.push(l);
    });
    // Every channel a group shows, also ones All leaves out (a Local channels group keeps stations
    // whose network groups are hidden), or the phone finds that group empty.
    // A playlist of hundreds of thousands of channels (issues #24, #25) is more than the phone needs, and
    // turning it all into text costs the TV a lot of memory: the first LINEUP_MAX (groups first).
    var full = false, all = Library.channels(Library.ALL), inAll = null;
    // Big: groups first (what the phone browses), then the rest of All; "not in All" from a lookup.
    var lists = all.length > LINEUP_MAX ? extra.concat([all]) : [all].concat(extra);
    if (all.length > LINEUP_MAX) { inAll = {}; all.forEach(function (c) { inAll[c.k] = 1; }); }
    lists.forEach(function (l, j) { var li = inAll ? 0 : j; l.forEach(function (c) {
      if (seen[c.k] || full) return;
      if (chans.length >= LINEUP_MAX) { full = true; return; }
      seen[c.k] = 1;
      var nn = Epg.peek(c), now = nn && nn.now, x = { k: c.k, n: Library.name(c), num: c.num || '', logo: Views.logoOf(c) || '', fav: Library.isFav(c.k) ? 1 : 0 };
      if (inAll ? !inAll[c.k] : li) x.na = 1;            // not in All
      if (typeof DeadList !== 'undefined' && DeadList.marked(c)) x.dead = 1;      // its last tries failed (issue #37)
      if (now) x.now = { t: now.t, s: now.s, e: now.e };
      else { var ex = Search.extra(c); if (ex) x.now = { t: ex }; }
      chans.push(x);
    }); });
    if (full) {
      groups.forEach(function (g) { g.keys = g.keys.filter(function (k) { return seen[k]; }); });
      Log.warn('phone', 'The playlist is too big to send whole to the phone app: sending the first ' + LINEUP_MAX + ' channels');
    }
    call('/companion/lineup', { groups: groups, channels: chans }).then(function (r) {
      Log.info('phone', 'Sent the channel list to the phone app: ' + chans.length + ' channels, ' + groups.length + ' groups');
    }, function (e) { lineupAt = 0; Log.warn('phone', 'Could not send the channel list: ' + (e && e.message)); });
  }

  // A channel got or lost the "not playing lately" mark: the phone's list follows, a few seconds later.
  var deadT = 0;
  if (typeof DeadList !== 'undefined' && DeadList.onChange) DeadList.onChange(function () {
    if (!(st && st.on) || !base() || deadT) return;
    deadT = setTimeout(function () { deadT = 0; lineupAt = 0; sendLineup(); }, 5000);
  });

  /* On the first screen with no playlist (welcome.js), or not any more: the helper tells phones, so the phone app
     offers to set this TV up when it pairs.  Said again by start() after the helper (re)starts. */
  var setupNow = false;
  function setupMode(on) {
    if (setupNow === !!on) return;
    setupNow = !!on;
    if (base()) call('/companion/set', { setup: setupNow }).then(set).catch(function () {});
  }

  function turn(on) {
    return call('/companion/set', { on: !!on }).then(set).then(function (s) {
      Log.info('phone', 'Phone app connection turned ' + (on ? 'on' : 'off'));
      if (on) loop();
      return s;
    });
  }
  function rename(name) { return call('/companion/set', { name: String(name || '').trim() }).then(set); }
  function forget(id) { return call('/companion/forget', { id: id }).then(set); }

  function ago(t) {
    if (!t) return I18n.t('never');
    var m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return I18n.t('just now');
    if (m < 60) return I18n.t('{n} min ago', { n: m });
    var h = Math.round(m / 60);
    if (h < 24) return h === 1 ? I18n.t('an hour ago') : I18n.t('{n} hours ago', { n: h });
    return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  /* Pair a phone: a QR code for the TiviBro phone app (it carries the code), and the code to type.
     A new code comes by itself when one runs out; closing the screen closes pairing. */
  // opts.setup: from the first screen (welcome.js): once paired, the phone app takes over and this screen says so.
  function showPair(after, opts) {
    opts = opts || {};
    Parental.gate('settings', null, function () {
      var wrap = U.el('div', 'pair'), qr = U.el('div', 'join-qr pair-qr'), side = U.el('div', 'pair-side');
      var steps = U.el('ol', 'pair-steps');
      ['Open the TiviBro app on your Android phone', 'Tap Add a TV, then Scan the code', 'Or type the code below'].forEach(function (t) { steps.appendChild(U.el('li', '', I18n.t(t))); });
      var codeL = U.el('div', 'remote-l', I18n.t('Pairing code')), code = U.el('div', 'pair-code', '…');
      var left = U.el('div', 'pair-left', ''), stat = U.el('div', 'pair-stat', I18n.t('Getting a code…'));
      side.appendChild(steps); side.appendChild(codeL); side.appendChild(code); side.appendChild(left); side.appendChild(stat);
      wrap.appendChild(qr); wrap.appendChild(side);
      var lead = U.el('p', 'edit-join-lead', I18n.t('Your phone and this TV must be on the same network.  The code only works while this screen is open.'));
      var box = U.el('div'); box.appendChild(lead); box.appendChild(wrap);
      var shown = '', done = false, opening = false;

      // Draws the phone pairing screen: the QR code and code while waiting, then paired.
      function draw(s) {
        if (!box.parentNode) return;
        var p = s.pairing;
        if (p && p.paired) {
          done = true;
          wrap.classList.add('ok');
          stat.className = 'pair-stat ok';
          stat.textContent = '✓  ' + (opts.setup ? I18n.t('Paired with {x}.  Finish on your phone: copy your settings from another TV or box, restore a backup, or add your playlist.  This screen moves on by itself.', { x: p.paired.name })
            : I18n.t('Paired with {x}.  You can close this screen.', { x: p.paired.name }));
          left.textContent = '';
          return;
        }
        if (!p) {
          if (done || opening) return;
          // Ran out, or too many wrong tries: a fresh code.
          opening = true;
          call('/companion/pair', { open: true }).then(function (n) { opening = false; set(n); draw(n); }, function (e) { opening = false; stat.className = 'pair-stat err'; stat.textContent = e.message; });
          return;
        }
        if (shown !== p.code) {
          shown = p.code;
          code.textContent = p.code;
          try { var q = qrcode(0, 'M'); q.addData(p.link); q.make(); qr.innerHTML = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch (e) { Log.warn('phone', 'QR code: ' + e.message); }
        }
        var secs = Math.max(0, Math.round(p.left / 1000));
        left.textContent = I18n.t('Works for {x}', { x: Math.floor(secs / 60) + ':' + ('0' + secs % 60).slice(-2) });
        stat.className = 'pair-stat';
        stat.textContent = p.tries ? I18n.t('A phone tried a wrong code ({n} of 5).  Waiting for your phone…', { n: p.tries }) : I18n.t('Waiting for your phone…');
      }

      UI.panel(I18n.t('Pair a phone'), box, [{ label: I18n.t('Done') }]);
      UI.onClose = function () {
        clearInterval(fast); fast = null;
        if (!done) call('/companion/pair', { open: false }).then(set).catch(function () {});
        if (after) after();
      };
      call('/companion/pair', { open: true }).then(function (s) {
        set(s); draw(s);
        clearInterval(fast);
        fast = setInterval(function () {
          // Set up from the phone (a playlist added, a backup restored): TiviBro moved on, so this screen goes.
          if (opts.gone && opts.gone()) { UI.close(); return; }
          refresh().then(draw).catch(function () {});
        }, 1000);
      }, function (e) { stat.className = 'pair-stat err'; stat.textContent = e.message; });
    });
  }

  return {
    start: start, refresh: refresh, setupMode: setupMode, sendLineup: function () { lineupAt = 0; sendLineup(); }, launched: launched, turn: turn, rename: rename, forget: forget, showPair: showPair, ago: ago,
    get status() { return st; },
    set onChange(fn) { onChange = fn; }
  };
})();
