/* TiviBro's own screensaver (Settings > Appearance > Screensaver).  After some minutes without a key press while
   nothing plays (and, on its own clock, over a paused video), the looks turned on in Settings take turns, a new one
   every few minutes (saverMix):
     space    NASA's footage from the space station: three seamless loops, downloaded once by the helper
              (service/saverclips.js) when the look is turned on, with the clock in the dark part of the picture;
     globe    the Earth at night turning slowly, city lights and a thin daylight edge (saverfx.js draws the moving
     horizon  sunrise over the edge of the Earth                                 pictures, with WebGL);
     aurora   northern lights over a mountain lake, and
     nebula   a slowly drifting nebula: both drawn ahead as video loops (scripts/saver-loops.js), downloaded when
              turned on like the space station, since a TV's graphics chip can't draw them smoothly;
     glass    slow colour behind a frosted card with the clock and your next game;
     clock    one big thin clock with the seconds and a line filling across each minute;
     teams    your teams' games on a scoreboard card, each with its sport's badge, over the teams' colours;
     library  a backdrop from your Plex home, dimmed and slowly zooming, with its title;
     bounce   the TiviBro V gliding corner to corner like the old DVD screensaver, a new colour at each wall.
   A look with nothing to show (no Plex, no game, no footage yet, no WebGL) is skipped; the clock when none is left.
   Settings: saver ('off' turns it off), saverLooks ({ name: false } leaves one out; the video looks are off until turned on),
   saverMix (minutes per look, 0: stay on one), saverBright ('low' | 'mid' | 'full': how much of the looks shows through a black veil),
   saverAfter and saverPaused (minutes; saverPaused 0: never over a paused video), saverHour ('keep': never hand over
   to the TV).
   Nothing stands still: the pictures move, the clock and cards glide on slow paths (drift, every frame, by fractions
   of a pixel on a composited layer, so the movement is smooth), and the whole layer moves a few pixels every minute.
   The first key press only takes it away (Burnin.activity drops it).  While it shows, and while it waits to start,
   the TV's own screensaver is held off (Awake asks Saver.holds); after an hour, with "Let the TV take over" (the
   default), TiviBro stops holding it, so the TV's screensaver or screen-off takes over for the night.
   'off' leaves the older behaviour: the screen just dims (Burnin).
   saverScreenOff: instead of a look, with nothing playing, the screen is turned off as the TV's own "Screen off" does
   (the helper asks the TV, service.js screen); the first button turns it on again.  Over a paused video the looks
   still show.  Where the TV refuses, the screen dims instead (and stays that way for the session).
   saverShow 'dim' (Just dim the screen, discussion #184): no look at all with nothing playing, only a dark veil over
   whatever TiviBro shows, like the dimming before the screensaver came in, but after "Starts after".  Over a paused
   video the looks still show. */
var Saver = (function () {
  'use strict';
  var T = function (s, v) { return typeof I18n !== 'undefined' ? I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); };
  var homeRated = true, HOUR = 3600000, TIDY_MS = 600000, SHIFT = [[0, 0], [6, 2], [8, -4], [2, -8], [-4, -6], [-8, 0], [-6, 6], [0, 8]];
  var LOOKS = ['space', 'globe', 'horizon', 'aurora', 'nebula', 'glass', 'clock', 'teams', 'library', 'bounce'];
  // The video looks and their files (saverclips.js): downloaded when the look is turned on, so off until then.
  var FILES = { space: ['orbit', 'station', 'drift'], aurora: ['aurora'], nebula: ['nebula'] };
  var OFF_UNTIL_ASKED = FILES, BRIGHT = { low: .55, mid: .8, full: 1 };
  var last = Date.now(), dark = false, refused = false, dimShown = false, refusedSaid = false, el = null, on = false, since = 0, look = '', lookAt = 0, ticks = [], shiftAt = 0, handed = false, home = null, homeAt = 0;
  var fx = null, only = '', broken = {}, skipSaid = {}, watch = 0, scene = -1, clips = { state: 'none', percent: 0, have: [], size: 0 }, clipsAt = 0, failedAt = 0;

  function S() { return (typeof Store !== 'undefined' && Store.settings) || {}; }
  function enabled() { return S().saver !== 'off'; }
  // "Just dim the screen" chosen instead of the looks.
  function dimOnly() { return S().saverShow === 'dim'; }
  // Whether a look is turned on in Settings: all are unless turned off, but the space station waits to be asked for.
  function lookOn(k) { var o = S().saverLooks || {}; return OFF_UNTIL_ASKED[k] ? o[k] === true : o[k] !== false; }
  // The looks turned on in Settings (never none: the clock then).
  function looksOn() { var l = LOOKS.filter(lookOn); return l.length ? l : ['clock']; }
  // How long each look stays before the next (0: it stays).
  function mixMs() { var v = S().saverMix; return v === 0 || v === '0' ? 0 : (+v || 5) * 60000; }
  function bright() { return BRIGHT[S().saverBright] || BRIGHT.mid; }
  function after() { return (+S().saverAfter || 5) * 60000; }
  function pausedAfter() { var v = S().saverPaused; return v === 0 || v === '0' ? 0 : (+v || 5) * 60000; }
  function paused() { return typeof Player !== 'undefined' && !!Player.current && !!Player.userPaused; }
  /* The channel in the corner of Settings or Search (views.js pipOn): it plays, but nobody is watching it closely,
     so it doesn't keep the screensaver away.  When the screensaver comes it stops, and comes back after (nap). */
  function corner() { return typeof Views !== 'undefined' && !!Views.pipOn; }
  var napped = false;
  function nap() { if (corner() && Views.pipNap && Views.pipNap()) napped = true; }
  function unnap() { if (!napped) return; napped = false; if (Views.pipWake) Views.pipWake(); }
  // Is something playing anywhere: full screen, in the guide's preview, picture-in-picture or Multiview?  Not the corner of Settings.
  function playing() {
    if (typeof Multiview !== 'undefined' && Multiview.open) return true;
    if (corner()) return false;
    return typeof Player !== 'undefined' && !!Player.current && !Player.userPaused;
  }

  /* Should it show now, after [idle] ms without a key (the remote's, or a phone's: phone.js)?  Never while a video
     plays, wherever it plays (a movie in the preview window is still being watched), but for the corner of Settings; over a paused one after its own wait (0: never); with nothing playing
     after "Starts after".  Pure, for the tests. */
  function due(o) {
    if (!o.enabled || o.hidden || o.playing) return false;
    if (o.paused) return o.pausedAfter > 0 && o.idle >= o.pausedAfter;
    return o.idle >= o.after;
  }
  function check() {
    var now = Date.now();
    // The screen turned off: something started playing meanwhile (from the phone, a reminder): on again.
    if (dark) {
      if (playing()) { wake('something plays'); return; }
      /* The TV turns the screen on by itself for a button, which may not reach TiviBro: once its power state says
         "Active" again, the screen is on and the wait starts over. */
      powerNow().then(function (st) { if (dark && st === 'Active') { dark = false; last = Date.now(); unnap(); if (typeof Log !== 'undefined') Log.info('app', 'Screen on again (the TV woke it)'); } }, function () {});
      return;
    }
    footageSoon(now);
    /* The wait counts from when something last played, not only from the last button: a whole episode without a
       button press, then the next one loading (Plex, My media) is not "idle" for the length of the episode. */
    if (playing()) last = now;
    if (on) { if (now - shiftAt > 60000) nudge(); if (!dimShown && !only && mixMs() && now - lookAt > mixMs()) pick(); if (!handed && S().saverHour !== 'keep' && now - since > HOUR) handOver(); return; }
    if (due({ enabled: enabled(), hidden: document.hidden, playing: playing(), paused: paused(), idle: now - last, after: after(), pausedAfter: pausedAfter() })) start1();
  }
  /* What comes on: over a paused video always the looks; with nothing playing the screen off (where the TV allows
     it), else the dim veil when that is chosen or the TV refused to turn the screen off, else the looks. */
  function start1() {
    nap();                                  // the channel in Settings' corner stops while it shows
    if (paused()) return show(false);
    if (S().saverScreenOff && !refused) return screenOff();
    show(dimOnly() || (!!S().saverScreenOff && refused));
  }

  /* ---------- Turning the screen off instead ---------- */
  // Ask the helper to turn the screen on or off: a promise, refused where the TV won't.
  function screen(onNow) {
    if (typeof Net === 'undefined' || !Net.port || !Net.ctlFetch) return Promise.reject(new Error('no network helper'));
    return Net.ctlFetch('http://127.0.0.1:' + Net.port + '/companion/screen', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ on: onNow }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); return j; }); });
  }
  function powerNow() {
    if (typeof Net === 'undefined' || !Net.port || !Net.ctlFetch) return Promise.reject(new Error('no network helper'));
    return Net.ctlFetch('http://127.0.0.1:' + Net.port + '/companion/screen', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) { return j && j.power || ''; });
  }
  function screenOff() {
    dark = true; since = Date.now();
    if (typeof Log !== 'undefined') Log.info('app', 'Screensaver: turning the screen off (nothing playing)');
    screen(false).catch(function (e) {
      if (!dark) return;
      dark = false; refused = true;       // not asked again this session: the next times dim straight away
      if (typeof Log !== 'undefined') Log.warn('app', 'The TV would not turn the screen off (' + (e && e.message) + '); dimming it instead');
      // Said once a session, the first time the TV refuses (it needs a rooted TV), so "nothing happened" has a reason.
      if (!refusedSaid && typeof U !== 'undefined' && U.toast) { refusedSaid = true; U.toast(T('This TV doesn\'t let TiviBro turn its screen off (that needs a rooted TV), so it dims the screen instead.'), 10000); }
      show(true);
    });
  }
  function wake(why) {
    dark = false; last = Date.now(); unnap();
    if (typeof Log !== 'undefined') Log.info('app', 'Screen on again (' + why + ') after ' + Math.round((Date.now() - since) / 60000) + ' min');
    screen(true).catch(function () {});        // the TV turns it on by itself for a button: this is for the rest
  }

  /* ---------- Showing ---------- */
  /* On, with the looks, or [dim]: only a dark veil over the screen (app.css .saver.dim), nothing drawn on it.
     [which]: one look only (a preview of it from Settings). */
  function show(dim, which) {
    if (on) return;
    on = true; since = Date.now(); handed = false; look = ''; dimShown = !!dim; only = which || '';
    if (only) delete broken[only];          // a preview tries that look again
    if (!el) { el = document.createElement('div'); el.id = 'saver'; el.className = 'saver'; document.body.appendChild(el); }
    el.innerHTML = '<div class="saver-layer" id="saverLayer"></div><div class="saver-veil" id="saverVeil"></div>';
    if (dim) el.classList.add('dim'); else el.classList.remove('dim');
    el.classList.add('on');
    if (dim) { if (typeof Log !== 'undefined') Log.info('app', 'Screensaver on (dimmed)'); return; }
    if (typeof Log !== 'undefined') Log.info('app', 'Screensaver on (' + (only || looksOn().join(', ')) + ')');
    readHome(); readGames(); footage();
    pick(); nudge();
    ticks.push(setInterval(clock, 1000));
  }
  function hide() {
    if (!on) return false;
    on = false; dimShown = false; only = ''; ticks.forEach(clearInterval); ticks = []; clearTimeout(swapT);
    unnap();                                // the corner channel back
    stopLook();
    if (el) { el.classList.remove('on'); el.innerHTML = ''; }
    if (typeof Log !== 'undefined') Log.info('app', 'Screensaver off after ' + Math.round((Date.now() - since) / 60000) + ' min');
    return true;
  }
  // The look going away: its moving picture stopped and the footage let go (the TV's decoder is wanted back).
  function stopLook() {
    clearTimeout(watch);
    if (fx) { fx.stop(); fx = null; }
    var v = el && el.querySelector ? el.querySelector('video') : null;
    // Let go on purpose: the "error" an emptied video raises isn't the loop failing.
    if (v) { v._gone = true; try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} }
  }
  // The whole layer a few pixels elsewhere, once a minute (on top of each look's own movement).
  function nudge() {
    shiftAt = Date.now();
    var l = document.getElementById('saverLayer'); if (!l) return;
    var p = SHIFT[Math.floor(Math.random() * SHIFT.length)];
    l.style.transform = 'translate(' + p[0] + 'px,' + p[1] + 'px)';
    /* Brightness: a black veil over the layer, not the layer's own opacity.  A video inside a see-through layer
       came out black on a Fire TV Stick (its video is drawn on a separate surface), so no footage showed there. */
    var veil = document.getElementById('saverVeil');
    if (veil) veil.style.opacity = String(Math.round((1 - bright()) * 100) / 100);
    if (FILES[look]) footageMoving(l);
    if (Date.now() - spotAt > SPOT_MS) moveSpot(l);
  }
  /* Every look's clock and date (and a video look's shade behind them) fade out and back in at another spot every
     three minutes: its own glide is small, and a clock that stays in one place on an OLED for an hour can mark it
     (discussion #36).  Each look has the spots that keep clear of its picture: the Earth on the right, the sunrise
     along the bottom, a Plex picture's title at the bottom left. */
  var SPOTS = ['tr', 'bl', 'tl', 'bottom'], LOOK_SPOTS = { globe: ['l', 'tl', 'bl'], horizon: ['top', 'tl', 'tr'], library: ['tr', 'tl'], bounce: ['tr', 'tl', 'bl', 'br'] };
  var SPOT_MS = 3 * 60000, spotAt = 0;
  function moveSpot(l) {
    spotAt = Date.now();
    var c = l.querySelector('.sv-move[data-drift="corner"]'), shade = l.querySelector('.sv-shade');
    if (!c) return;
    var spots = LOOK_SPOTS[look] || SPOTS;
    var now = spots.filter(function (x) { return c.classList.contains('at-' + x); })[0];
    var next = spots[(spots.indexOf(now) + 1) % spots.length];
    c.style.opacity = '0';
    setTimeout(function () {
      spots.forEach(function (x) { c.classList.remove('at-' + x); });
      c.classList.add('at-' + next);
      if (shade) { SPOTS.forEach(function (x) { shade.classList.remove(x); }); shade.classList.add(next === 'bottom' ? 'bl' : next); }
      c.style.opacity = '';
    }, 1600);
  }
  /* The footage still moving, looked at once a minute: a loop that stopped (a stall the video never reports as an
     error) left only the clock on black (discussion #36).  The next look then, and this one not again this session. */
  function footageMoving(l) {
    var v = l.querySelector('video');
    if (!v || v._gone || !v.classList.contains('in')) return;
    var t = v.currentTime;
    if (v._seen != null && t === v._seen) {
      if (typeof Log !== 'undefined') Log.warn('app', 'Screensaver: ' + look + ' footage stopped moving (video state ' + v.readyState + '/' + v.networkState + ')');
      broken[look] = true; pick(); return;
    }
    v._seen = t;
  }
  function memSafe() { return typeof Player !== 'undefined' && !!Player.memSafe; }
  function gl() { return typeof SaverFx !== 'undefined' && SaverFx.ok(); }
  /* Whether a look has something to show now: the space station its footage (and no paused video holding the
     player), the drawn pictures WebGL (the Earth's large maps not on a TV short of memory), Plex its titles, the
     teams a game.  One that failed this session is left out. */
  function can(k) {
    if (broken[k]) return false;
    // A video look: its files here, the helper running, and no paused video holding the TV's player.
    if (FILES[k]) return haveFiles(k) && !paused() && !!(typeof Net !== 'undefined' && Net.port);
    if (k === 'globe' || k === 'horizon') return gl() && !memSafe();
    if (k === 'glass') return gl();
    if (k === 'library') return homeArt().length > 0;
    if (k === 'teams') return games().length > 0;
    return true;
  }
  /* Why a look can't show now, in words for the log (issue #300: looks that "never load" left no trace when they
     were simply passed over); '' when it can. */
  function whyNot(k) {
    if (broken[k]) return 'it failed earlier this session';
    if (FILES[k]) return !haveFiles(k) ? 'its footage isn\'t downloaded yet (' + (clips.state || 'none') + ')' : paused() ? 'a paused video holds the TV\'s player' : !(typeof Net !== 'undefined' && Net.port) ? 'the network helper isn\'t running' : '';
    if (k === 'globe' || k === 'horizon') return !gl() ? 'this TV has no WebGL' : memSafe() ? 'Memory-safe mode leaves out its large maps' : '';
    if (k === 'glass') return gl() ? '' : 'this TV has no WebGL';
    if (k === 'library') return homeArt().length ? '' : 'no Plex titles to show';
    if (k === 'teams') return games().length ? '' : 'no games today for the teams followed';
    return '';
  }
  // The looks turned on that have something to show now (the one being previewed, if it can); the clock when none.
  // Each look passed over is logged once a session, with the reason.
  function ready() {
    var want = only ? [only] : looksOn(), out = want.filter(can);
    want.forEach(function (k) {
      if (out.indexOf(k) >= 0 || skipSaid[k]) return;
      skipSaid[k] = true;
      if (typeof Log !== 'undefined') Log.info('app', 'Screensaver: ' + k + ' left out, ' + whyNot(k));
    });
    return out.length ? out : ['clock'];
  }
  // The next look after the one showing (the same when only one is on, drawn again).
  /* The next look.  One already showing fades to black first and is let go before the next is drawn, then the layer
     comes back: two drawn looks one after the other (the Earth, then sunrise from space) flashed as the TV's graphics
     chip let one picture go and took up the next, and now that happens in the dark. */
  var swapT = 0;
  function pick() {
    lookAt = Date.now();
    var list = ready();
    var next = list[(list.indexOf(look) + 1) % list.length];
    var l = document.getElementById('saverLayer');
    clearTimeout(swapT);
    if (!l || !look || !l.firstChild) { look = next; draw(); return; }
    l.style.opacity = '0';
    swapT = setTimeout(function () {
      if (!on) return;
      stopLook(); l.innerHTML = '';
      swapT = setTimeout(function () { if (!on) return; look = next; draw(); l.style.opacity = ''; }, 400);
    }, 1600);
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function timeNow() { return typeof U !== 'undefined' && U.hhmm ? U.hhmm(Date.now()) : new Date().toTimeString().slice(0, 5); }
  function dateNow() { try { return new Date().toLocaleDateString(typeof I18n !== 'undefined' && I18n.lang ? I18n.lang() : undefined, { weekday: 'long', month: 'long', day: 'numeric' }); } catch (e) { return new Date().toDateString(); } }
  // "8:42 PM" as the big numbers and a small "PM": { hm, ap }.  "16:42" and "16.42" have no such part: the ":42" was
  // taken for one, drawn small, and changed only when the hour did.
  function timeParts(at) { var t = at || timeNow(), m = /^(.*\d)\s*([^\d\s:.].*)$/.exec(t); return m ? { hm: m[1], ap: m[2] } : { hm: t, ap: '' }; }
  function timeHTML() { var p = timeParts(); return '<div class="sv-time"><span class="sv-hm">' + esc(p.hm) + '</span>' + (p.ap ? '<small class="sv-apm">' + esc(p.ap) + '</small>' : '') + '</div>'; }
  var shown = { hm: '', ap: '', d: '', s: -1, wx: null };
  // Once a second: the clock's numbers when they change, and the clock look's seconds and minute line.
  function clock() {
    var p = timeParts(), d = dateNow(), sec = new Date().getSeconds();
    if (p.hm !== shown.hm || p.ap !== shown.ap || d !== shown.d) {
      shown.hm = p.hm; shown.ap = p.ap; shown.d = d;
      [].forEach.call(document.querySelectorAll('#saver .sv-hm'), function (x) { x.textContent = p.hm; });
      [].forEach.call(document.querySelectorAll('#saver .sv-apm, #saver .sv-ap'), function (x) { x.textContent = p.ap; });
      [].forEach.call(document.querySelectorAll('#saver .sv-date'), function (x) { x.textContent = d; });
    }
    var s = document.querySelector('#saver .sv-secs'); if (s) s.textContent = (sec < 10 ? '0' : '') + sec;
    if (typeof Weather !== 'undefined') {
      Weather.refresh(false, true);
      var wx = Weather.html('', true);
      if (wx !== shown.wx) { shown.wx = wx; [].forEach.call(document.querySelectorAll('#saver .sv-wx'), function (x) { x.innerHTML = wx; }); }
    }
    var b = document.querySelector('#saver .sv-bar i'); if (b) { b.style.transition = sec === 0 ? 'none' : ''; b.style.width = (sec / 59 * 100).toFixed(2) + '%'; }
  }

  /* Slow paths for what glides: a sideways and an up-and-down swing with periods that never line up, so it wanders
     without repeating for a long while.  [ax, ay] how far, in pixels, either side. */
  var DRIFT = { corner: [36, 22], card: [70, 44], board: [240, 110], big: [180, 110], sheen: [260, 180], title: [40, 20] };
  function drift(t) {
    var now = Date.now();
    [].forEach.call(document.querySelectorAll('#saver .sv-move'), function (x, i) {
      var a = DRIFT[x.getAttribute('data-drift')] || DRIFT.corner, k = i * 1.7;
      var dx = Math.sin(t * 2 * Math.PI / 173 + k) * a[0] + Math.sin(t * 2 * Math.PI / 61 + k) * a[0] * .08;
      var dy = Math.sin(t * 2 * Math.PI / 127 + k + 1) * a[1];
      var b = boxOf(x, now);
      dx = keepIn(b.x, b.w, 1920, dx); dy = keepIn(b.y, b.h, 1080, dy);
      x.style.transform = 'translate3d(' + dx.toFixed(2) + 'px,' + dy.toFixed(2) + 'px,0)';
    });
  }
  /* Where a gliding block sits before its glide, read again every two seconds (its weather or game line can make it
     taller), and the glide kept to the screen with a margin for TVs that crop their edges: a tall clock block in a
     corner drifted half off an OLED55C5 (reported on Reddit). */
  var EDGE = 40;
  function boxOf(x, now) {
    if (!x._box || now - x._box.at > 2000) x._box = { x: x.offsetLeft, y: x.offsetTop, w: x.offsetWidth, h: x.offsetHeight, at: now };
    return x._box;
  }
  function keepIn(at, size, screen, d) {
    if (size + 2 * EDGE >= screen) return d;          // bigger than the screen (the sheen): a backdrop, free to glide
    return Math.max(EDGE - at, Math.min(screen - EDGE - size - at, d));
  }
  // The clock block most looks use, at [at] (app.css .at-*), with the next game under it when [chip].
  function clockBlock(at, chip, extra) {
    return '<div class="sv-move at-' + at + (extra ? ' ' + extra : '') + '" data-drift="corner">' + timeHTML() + '<div class="sv-date">' + esc(dateNow()) + '</div>' + wxHTML() + (chip ? chipHTML() : '') + '</div>';
  }
  // The weather under the date (weather.js, Weather by the clock), filled in by clock() when it answers.
  function wxHTML() { return '<div class="sv-wx">' + (typeof Weather !== 'undefined' ? Weather.html('', true) : '') + '</div>'; }
  // Your next game (or the one on now) in a line: "Celtics 74 – 78 Pistons  ·  Q3 4:12".
  function nextGame() { return games().filter(function (x) { return x.state !== 'post'; })[0] || null; }
  function gameLine(x) {
    var t = x.teams || [], a = t[0] || {}, b = t[1] || {};
    if (x.state === 'in') return { live: true, text: a.name + '  ' + a.score + ' – ' + b.score + '  ' + b.name + (x.detail ? '  ·  ' + x.detail : '') };
    return { live: false, text: a.name + '  ' + T('at') + '  ' + b.name + '  ·  ' + dayWord(x.s) + ' ' + (Sports.when ? Sports.when(x) : U.hhmm(x.s)) };
  }
  function chipHTML() { var g = nextGame(); if (!g) return ''; var l = gameLine(g); return '<div><div class="sv-chip' + (l.live ? ' live' : '') + '">' + esc(l.text) + '</div></div>'; }
  function dayWord(ms) { return new Date(ms).toDateString() === new Date().toDateString() ? T('Today') : dayOf(ms); }

  // The space station's three loops, one after the other each time the look comes round; where its clock sits.
  var SCENES = [['orbit', 'tr'], ['station', 'tl'], ['drift', 'bl']];
  /* The look itself: its markup, then its moving picture (saverfx.js) or footage, and the glide for the rest. */
  function draw() {
    var l = document.getElementById('saverLayer'); if (!l) return;
    stopLook();
    spotAt = Date.now();
    var k = look, scene3 = null, colors = null;
    if (k === 'space') {
      scene = (scene + 1) % SCENES.length; var sc = SCENES[scene];
      l.innerHTML = '<video class="sv-video" muted loop autoplay playsinline></video><div class="sv-shade ' + sc[1] + '"></div>' + clockBlock(sc[1], sc[1] !== 'tl');
      playFootage(l.querySelector('video'), sc[0]);
    } else if (k === 'globe') { l.innerHTML = clockBlock('l', true); scene3 = 'globe'; }
    else if (k === 'horizon') { l.innerHTML = clockBlock('top', false); scene3 = 'horizon'; }
    else if (k === 'aurora' || k === 'nebula') {
      // Drawn ahead as video (scripts/saver-loops.js): a TV's graphics chip can't draw them smoothly.
      l.innerHTML = '<video class="sv-video" muted loop autoplay playsinline></video>' + (k === 'aurora' ? clockBlock('tr', false) : clockBlock('bottom', false));
      playFootage(l.querySelector('video'), k, k);
    }
    else if (k === 'glass') {
      var g = nextGame(), nx = g ? gameLine(g) : null;
      l.innerHTML = '<div class="sv-move sv-glass" data-drift="card">' + timeHTML() + '<div class="sv-date">' + esc(dateNow()) + '</div>' + wxHTML() +
        (nx ? '<div class="sv-rule"></div><div class="sv-kick">' + esc(nx.live ? T('Live now') : T('Up next')) + '</div><div class="sv-next">' + esc(nx.text) + '</div>' : '') + '</div>';
      scene3 = 'glass';
    } else if (k === 'teams') {
      var list = games().slice(0, 4);
      l.innerHTML = '<div class="sv-move sv-board" data-drift="board" style="left:300px;top:200px"><div class="sv-bhead">' + timeHTML() + '<div class="sv-date">' + esc(dateNow()) + '</div>' + wxHTML() + '</div>' + list.map(gameRow).join('') + '</div>';
      colors = teamColours(list); scene3 = 'teams';
    } else if (k === 'library') {
      var a = homeArt(), m = a[Math.floor(Math.random() * a.length)];
      l.innerHTML = '<div class="sv-art" id="saverArt"></div><div class="sv-artshade"></div><div class="sv-move sv-title" data-drift="title"><div class="sv-kick">' + esc(T('In your Plex')) + '</div><div class="sv-name">' + esc(m.title) + '</div><div class="sv-facts">' + esc([m.year, m.genre].filter(Boolean).join('  ·  ')) + '</div></div>' + clockBlock('tr', false, 'small');
      PlexView.picture(m.server, m.art, 1920, 1080).then(function (u) { var x = document.getElementById('saverArt'); if (x && u) { x.style.backgroundImage = 'url("' + u + '")'; x.classList.add('in'); } }, function () {});
    } else if (k === 'bounce') {
      l.innerHTML = clockBlock('tr', false, 'small') + '<div class="sv-bx"><div class="sv-by">' + V_SVG + '</div></div>';
      bounce(l);
    } else {
      var n = nextGame(), line = n ? gameLine(n) : null, p = timeParts();
      l.innerHTML = '<div class="sv-move sv-sheen" data-drift="sheen"></div><div class="sv-move sv-big" data-drift="big"><div class="sv-date">' + esc(dateNow()) + '</div>' + wxHTML() +
        '<div class="sv-row"><div class="sv-time"><span class="sv-hm">' + esc(p.hm) + '</span></div><div><div class="sv-secs"></div><div class="sv-ap">' + esc(p.ap) + '</div></div></div>' +
        '<div class="sv-bar"><i></i></div>' + (line ? '<div class="sv-line">' + esc((line.live ? T('Live now') : T('Up next')) + ':  ' + line.text) + '</div>' : '') + '</div>';
    }
    shown.hm = ''; shown.wx = null; clock();
    // The moving picture behind (or nothing), and every frame the glide; a picture that fails: the next look.
    if (typeof SaverFx !== 'undefined') {
      fx = SaverFx.start(l, scene3, { small: memSafe(), colors: colors, frame: drift, fail: function () { broken[k] = true; if (on && look === k) pick(); } });
      var cv = l.querySelector('canvas'); if (cv) l.insertBefore(cv, l.firstChild);
    }
    watchLook(k, !!scene3 || k === 'space' || k === 'aurora' || k === 'nebula' || k === 'library');
  }
  /* A look whose picture (footage, WebGL drawing or Plex artwork) still hasn't faded in 20 s on: said in the log,
     since neither an error nor a picture came (the "never loads" of issue #300). */
  function watchLook(k, pictured) {
    clearTimeout(watch);
    if (!pictured) return;
    var at = Date.now();
    watch = setTimeout(function () {
      var l = document.getElementById('saverLayer');
      if (!on || look !== k || !l || l.querySelector('.in')) return;
      var v = l.querySelector('video');
      if (typeof Log !== 'undefined') Log.warn('app', 'Screensaver: ' + k + ' showed no picture after ' + Math.round((Date.now() - at) / 1000) + ' s' +
        (v ? ' (video state ' + v.readyState + '/' + v.networkState + (v.error ? ', error ' + v.error.code : '') + ')' : ''));
    }, 20000);
  }

  /* ---------- The video looks' files (helper: saverclips.js) ---------- */
  // Whether all of a video look's files are on the TV.
  function haveFiles(k) { var h = clips.have || []; return (FILES[k] || []).every(function (n) { return h.indexOf(n) >= 0; }); }
  // Whether a video look's files are wanted: the look is on and so is the screensaver.
  function wanted(k) { return enabled() && lookOn(k); }
  // The files the looks turned on want and the TV hasn't got.
  function missing() {
    var out = [], h = clips.have || [];
    Object.keys(FILES).forEach(function (k) { if (wanted(k)) FILES[k].forEach(function (n) { if (h.indexOf(n) < 0 && out.indexOf(n) < 0) out.push(n); }); });
    return out;
  }
  /* The files still on the TV that nothing wants: their look is off, or the screensaver is.  A file two looks share
     stays while either wants it. */
  function unused() {
    var out = [], h = clips.have || [], need = {};
    Object.keys(FILES).forEach(function (k) { if (wanted(k)) FILES[k].forEach(function (n) { need[n] = true; }); });
    Object.keys(FILES).forEach(function (k) { FILES[k].forEach(function (n) { if (!need[n] && h.indexOf(n) >= 0 && out.indexOf(n) < 0) out.push(n); }); });
    return out;
  }
  // Where the helper stands with the files, asked when the saver starts and when Settings shows it.  cb(status).
  function footage(cb) {
    if (typeof Net === 'undefined' || !Net.port || !Net.ctlFetch) { if (cb) cb(clips); return; }
    clipsAt = Date.now();
    Net.ctlFetch('http://127.0.0.1:' + Net.port + '/saver/status', { cache: 'no-store' }).then(function (r) { return r.json(); })
      .then(function (j) { if (j && j.state) clips = j; if (cb) cb(clips); }, function () { if (cb) cb(clips); });
  }
  // Ask the helper to download the missing files (or [remove] the unused ones).  cb(status).
  function footageDo(remove, cb) {
    var which = remove ? unused() : missing();
    if (typeof Net === 'undefined' || !Net.port || !Net.ctlFetch || !which.length) { if (cb) cb(clips); return; }
    Net.ctlFetch('http://127.0.0.1:' + Net.port + '/saver/' + (remove ? 'remove' : 'get') + '?names=' + which.join(','), { method: 'POST', cache: 'no-store' }).then(function (r) { return r.json(); })
      .then(function (j) { if (j && j.state) clips = j; if (cb) cb(clips); }, function () { if (cb) cb(clips); });
  }
  /* A video look turned on (here, on the phone or in the web editor) whose files aren't here yet: the download
     starts; checked every 15 s while it runs, else every minute.  One that failed is tried again an hour later.
     Files nothing wants any more (the look or the screensaver turned off) are deleted, looked for every 10 minutes
     when no video look is on, so they don't keep taking the TV's storage. */
  function footageSoon(now) {
    var want = Object.keys(FILES).some(wanted);
    if (now - clipsAt < (clips.state === 'getting' ? 15000 : want ? 60000 : TIDY_MS)) return;
    footage(function (c) {
      if (c.state !== 'getting' && unused().length) footageDo(true);
      if (!want) return;
      if (c.state === 'failed' && !failedAt) failedAt = now;
      if (missing().length && c.state !== 'getting' && !(failedAt && now - failedAt < HOUR)) { failedAt = 0; footageDo(false); }
    });
  }
  // A loop in the video element, faded in once it plays; one that won't play: the next look, not this one again this session.
  function playFootage(v, name, k) {
    if (!v) return;
    k = k || 'space';
    // Shown only once frames have really played: on webOS the video is drawn on its own layer, which ignores the
    // page's fade, and an empty layer at 'playing' could flash white before the first frame (seen before the nebula).
    function reveal() { if (v.currentTime >= 0.3) { v.classList.add('in'); v.removeEventListener('timeupdate', reveal); } }
    v.addEventListener('timeupdate', reveal);
    v.addEventListener('error', function () {
      if (v._gone) return;
      if (typeof Log !== 'undefined') Log.warn('app', 'Screensaver video would not play (' + name + ', ' + (v.error && v.error.code) + ')');
      broken[k] = true; if (on && look === k) pick();
    });
    v.src = 'http://127.0.0.1:' + Net.port + '/saver/clip/' + name + '.mp4';
    try { var p = v.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }

  /* ---------- My teams ---------- */
  // Each sport's mark and colour, for the badge beside a game.
  var ICON = {
    basketball: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2v20M5 4.5c3 2.5 4 5 4 7.5s-1 5-4 7.5M19 4.5c-3 2.5-4 5-4 7.5s1 5 4 7.5"/>',
    hockey: '<path d="M4 3l7 13h6M20 3l-7 13"/><ellipse cx="12" cy="19" rx="5" ry="2"/>',
    football: '<ellipse cx="12" cy="12" rx="10" ry="6" transform="rotate(-35 12 12)"/><path d="M9 15l6-6M10 10.5l1.5 1.5M11.5 9l1.5 1.5M12.5 12l1.5 1.5"/>',
    baseball: '<circle cx="12" cy="12" r="10"/><path d="M6 4.5c2 2 2.5 5 2 7.5s-1.5 5-3 6.5M18 4.5c-2 2-2.5 5-2 7.5s1.5 5 3 6.5"/>',
    soccer: '<circle cx="12" cy="12" r="10"/><path d="M12 7l4 3-1.5 4.5h-5L8 10zM12 2v5M16 10l5-1.5M14.5 14.5l3 4M9.5 14.5l-3 4M8 10L3 8.5"/>',
    racing: '<path d="M5 21V4M5 4h13l-2.5 4L18 12H5"/>',
    cricket: '<path d="M4 20l9-9 2 2-9 9zM13 11l6-6 2 2-6 6"/><circle cx="18" cy="18" r="2"/>'
  };
  var SPORT_RGB = { basketball: [255, 140, 60], hockey: [140, 205, 255], football: [120, 220, 120], baseball: [255, 120, 120], soccer: [110, 230, 200], racing: [255, 90, 90], cricket: [230, 200, 120] };
  function sportOf(lg) { var L = Sports.league ? Sports.league(lg) : null; return { name: L ? (L.short || L.name) : String(lg || '').toUpperCase(), sport: L ? (L.path ? L.path.split('/')[0] : L.id) : '' }; }
  function badgeHTML(lg) {
    var s = sportOf(lg), c = SPORT_RGB[s.sport] || [180, 190, 210], rgb = c.join(',');
    var mark = ICON[s.sport] ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">' + ICON[s.sport] + '</svg>' : '';
    // College basketball and football in a colour of their own, apart from the pros.
    if (/^ncaa/.test(lg)) { c = [190, 150, 255]; rgb = c.join(','); }
    return '<div class="sv-badge" style="color:rgb(' + rgb + ');background:rgba(' + rgb + ',.14);box-shadow:inset 0 0 0 1px rgba(' + rgb + ',.35)">' + mark + esc(s.name) + '</div>';
  }
  /* A game as a row: its sport's badge, the visiting team (logo, name), the score or "at", the home team, and when
     (live with the period, the time and day, or Final). */
  function gameRow(x) {
    var t = x.teams || [], a = t[0] || {}, b = t[1] || {}, live = x.state === 'in', done = x.state === 'post';
    var logo = function (m) { var src = m.logo && Sports.darkLogo ? Sports.darkLogo(m.logo) : m.logo; return src ? '<img src="' + esc(src) + '" alt="">' : '<span style="width:58px;flex:none"></span>'; };
    var mid = live || done ? '<div class="sv-sc">' + esc(a.score + ' – ' + b.score) + '</div>' : '<div class="sv-vs">' + esc(T('at')) + '</div>';
    var when = live ? '<span class="sv-live">' + esc(T('LIVE')) + '</span><b>' + esc(x.detail || '') + '</b>'
      : done ? esc(T('Final')) + '<b>' + esc(dayWord(x.s)) + '</b>' : esc(dayWord(x.s)) + '<b>' + esc(Sports.when ? Sports.when(x) : U.hhmm(x.s)) + '</b>';
    return '<div class="sv-g">' + badgeHTML(x.lg) + logo(a) + '<div class="sv-tm">' + esc(a.name) + '</div>' + mid + logo(b) + '<div class="sv-tm">' + esc(b.name) + '</div><div class="sv-when">' + when + '</div></div>';
  }
  // The glow behind the card in the games' own team colours (ESPN's), toned down; a deep red and blue otherwise.
  function teamColours(list) {
    var out = [];
    list.forEach(function (x) { (x.teams || []).forEach(function (m) { var h = /^#?([0-9a-f]{6})$/i.exec(m.color || ''); if (h && out.length < 3) { var n = parseInt(h[1], 16); out.push([(n >> 16 & 255) / 255 * .9, (n >> 8 & 255) / 255 * .9, (n & 255) / 255 * .9]); } }); });
    var def = [[.78, .06, .18], [0, .32, .72], [.05, .45, .75]];
    while (out.length < 3) out.push(def[out.length]);
    return out;
  }
  function dayOf(ms) { try { return new Date(ms).toLocaleDateString(typeof I18n !== 'undefined' && I18n.lang ? I18n.lang() : undefined, { weekday: 'short' }); } catch (e) { return ''; } }
  /* The bouncing V: the TiviBro mark drawn as two rounded strokes (crisp at any size), its colours set by a class. */
  var V_SVG = '<svg class="sv-v" width="240" height="210" viewBox="0 0 240 210"><defs><linearGradient id="svVg" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" class="s1"/><stop offset="1" class="s2"/></linearGradient></defs>' +
    '<path d="M44 44 L120 166 L196 44" fill="none" stroke="url(#svVg)" stroke-width="60" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M40 38 L86 112" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="10" stroke-linecap="round"/></svg>';
  var V_COLOURS = 6;
  /* Like the DVD screensaver: one animation slides it across and back, another up and down, at the same speed, so it
     travels on the diagonal and turns at the walls (app.css, svBx and svBy).  Each wall it reaches (an animation
     turning round) gives it the next colour; both walls at once is a corner, and it glows for a moment.  It starts
     at a random point of its path. */
  function bounce(l) {
    var bx = l.querySelector('.sv-bx'), by = l.querySelector('.sv-by'), v = l.querySelector('.sv-v');
    if (!bx || !by || !v) return;
    var c = 0, lastX = 0, lastY = 0;
    bx.style.animationDelay = '-' + (Math.random() * 21).toFixed(2) + 's';
    by.style.animationDelay = '-' + (Math.random() * 10.9).toFixed(2) + 's';
    function wall(x) {
      var now = Date.now();
      if (x) lastX = now; else lastY = now;
      c = (c + 1) % V_COLOURS; v.setAttribute('class', 'sv-v c' + c + (Math.abs(lastX - lastY) < 300 ? ' corner' : ''));
    }
    bx.addEventListener('animationiteration', function () { wall(true); });
    by.addEventListener('animationiteration', function () { wall(false); });
  }

  /* ---------- What the looks show ---------- */
  // Your teams' games the Sports screen knows (on now first, then today's next), read again when the saver starts.
  function games() {
    if (typeof Sports === 'undefined' || !Sports.rows) return [];
    var mine = (Sports.rows() || []).filter(function (r) { return r.id === 'mine'; })[0];
    return mine ? mine.items.filter(function (g) { return g.teams && g.teams.length === 2; }) : [];
  }
  function readGames() {
    if (typeof Sports === 'undefined' || !Sports.refreshToday || !Sports.followedLeagues) return;
    try { Sports.refreshToday(Sports.followedLeagues()).then(function () { if (on && (look === 'teams' || look === 'clock')) draw(); }, function () {}); } catch (e) {}
  }
  /* Family-friendly pictures only (saverRated, on unless turned off): a title rated R, NC-17 or TV-MA, or with no
     rating, is left out.  Plex's own ratings (contentRating); for an episode, its show's when the row has it. */
  var FAMILY = /^(G|PG|PG-13|TV-Y|TV-Y7|TV-Y7-FV|TV-G|TV-PG|TV-14|gb\/(U|PG|12A?)|de\/(0|6|12)|ca\/(G|PG|14A))$/i;
  function rated(m) { return S().saverRated === false || FAMILY.test(String(m.contentRating || m.grandparentContentRating || '').trim()); }
  // Titles from the Plex home rows with a backdrop, read once an hour at most.
  function homeArt() { return home || []; }
  function readHome() {
    if (home && homeRated !== (S().saverRated !== false)) homeAt = 0;   // the switch changed: read again
    homeRated = S().saverRated !== false;
    if (typeof PlexView === 'undefined' || typeof Plex === 'undefined' || !Plex.chosen || !Plex.chosen().length || Date.now() - homeAt < HOUR) return;
    homeAt = Date.now();
    PlexView.read.home().then(function (rows) {
      var seen = {}, out = [];
      (rows || []).forEach(function (r) { (r.items || []).forEach(function (m) {
        var art = m.art || m.grandparentArt, k = m.server + ':' + (m.grandparentRatingKey || m.ratingKey);
        if (!art || seen[k] || !/^(movie|episode|show)$/.test(m.type) || !rated(m)) return;
        seen[k] = 1; out.push({ server: m.server, art: art, title: m.type === 'episode' ? m.grandparentTitle : m.title, year: m.year || '', genre: ((m.Genre || [])[0] || {}).tag || '' });
      }); });
      home = out.slice(0, 60);
    }, function () { homeAt = 0; });
  }

  // An hour in, with "Let the TV take over": TiviBro stops holding the TV's own screensaver back.
  function handOver() { handed = true; if (typeof Log !== 'undefined') Log.info('app', 'Screensaver: an hour on, the TV may take over'); }

  /* ---------- For Burnin, Awake and Settings ---------- */
  // A key or the pointer (Burnin.activity): awake again; true when it only took the screensaver away.
  function activity() { if (dark) { wake('a button'); return true; } last = Date.now(); return hide(); }
  // Whether the TV's own screensaver should wait: while this one is on (until it hands over) or still to come.
  function holds() { return enabled() && !document.hidden && !handed; }
  function start() { setInterval(check, 15000); }
  // Settings' Preview: the looks in turn, or [which] one alone.  Any button comes back.
  function preview(which) { last = 0; show(which ? false : dimOnly(), which); }
  return { start: start, activity: activity, holds: holds, enabled: enabled, preview: preview, footage: footage, footageDo: footageDo, unused: unused, missing: missing, haveFiles: haveFiles, get clips() { return clips; }, lookOn: lookOn, can: can,
    get on() { return on; }, get dark() { return dark; }, get dimmed() { return on && dimShown; }, LOOKS: LOOKS, _due: due, _time: timeParts, _ready: ready, _rated: rated,
    // For the tests: as if no button for [ms], and the minute's check now.
    _idle: function (ms) { last = Date.now() - ms; }, _check: check };
})();
