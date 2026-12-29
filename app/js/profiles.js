/* Profiles (Settings > Profiles; discussion #184): one TV, a few people, each with their own Favorites, recent
   channels, last channel, movie and show progress, My media progress, look, and Plex user.  A profile can be for a
   child: it sees only the channel groups, movie and show categories and screens picked for it, has no Settings and
   can't change the lists, and leaving it asks for the parental PIN.

   Nothing changes until someone adds a profile: no "Who's watching", nothing new in the menu.  The person using
   TiviBro until then is the first profile (id ''), whose data stays where it always was.  With two or more,
   TiviBro asks who's watching at start (Settings can turn that off) and the menu's top row switches.

   Kept in Store.settings: me { name, colour, pin, look } (the first profile) and profiles [{ id, name, colour, kids,
   pin, look, allow: { groups, cats, tabs } }].  Each profile's lists and progress: store.js useProfile; My media's:
   mediastore.js; the Plex user: plex.js.  The look is the profile's own copy of the Appearance colours and text size. */
var Profiles = (function () {
  'use strict';
  var COLOURS = ['#5b8cff', '#ff7a3d', '#3ddc97', '#ff5ca8', '#f2b33d', '#8b5cf6', '#14b8a6', '#e5484d'];
  var COLOUR_NAMES = ['Blue', 'Orange', 'Mint', 'Pink', 'Amber', 'Violet', 'Teal', 'Red'];
  var LOOK = ['accent', 'theme', 'palette', 'accentMode', 'accentHue', 'accentLight', 'textSize'];
  // The screens a Kids profile can be given, besides the channels and the guide (always) and Search (its own things only).
  var KID_TABS = [['movies', 'Movies'], ['shows', 'Shows'], ['media', 'My media'], ['plex', 'Plex'], ['jellyfin', 'Jellyfin']];
  var MAX = 6, asked = false;

  function S() { return Store.settings; }
  function T(s, o) { var t = typeof I18n !== 'undefined' ? I18n.t(s) : s; return t.replace(/\{(\w+)\}/g, function (a, k) { return o && o[k] != null ? o[k] : a; }); }
  function RAW(s) { return typeof I18n !== 'undefined' && I18n.raw ? I18n.raw(s) : s; }
  function others() { return (S().profiles || []).filter(function (p) { return p && /^[a-z0-9]{1,16}$/.test(String(p.id || '')); }); }
  // Profiles are on once there is a second one.
  function on() { return others().length > 0; }
  function meObj() { var m = S().me; if (!m || typeof m !== 'object') m = S().me = {}; return m; }
  function me() { var m = meObj(); return { id: '', name: m.name || T('Me'), colour: m.colour || COLOURS[0], pin: m.pin || '', kids: false }; }
  function all() { return [me()].concat(others()); }
  function byId(id) { id = id || ''; return id ? others().filter(function (p) { return p.id === id; })[0] || null : me(); }
  function current() { return (on() && byId(Store.profileInUse)) || me(); }
  function kids() { return !!current().kids; }
  // A Kids profile's picks ({ groups, cats, tabs }), or null when the profile in use isn't one.
  function allow() {
    if (!kids()) return null;
    var a = current().allow || {};
    return { groups: a.groups || {}, cats: a.cats || {}, tabs: a.tabs || {} };
  }
  // May the profile in use open screen [t]?  Settings, Edit on phone and Report a problem never in a Kids profile.
  function tabOk(t) {
    if (!kids()) return true;
    if (t === 'live' || t === 'guide' || t === 'search') return true;
    return !!allow().tabs[t];
  }
  function catOk(kind, cat) { var a = allow(); return !a || !!a.cats[(kind === 'series' ? 'series' : 'movie') + ':' + cat]; }
  function hash(id, pin) { return U.hash('tivibro:' + pin + ':profile:' + (id || 'me')); }
  function holder(id) { return id ? byId(id) : meObj(); }
  function save() { Store.saveSettings(); }

  // The profile's colours and text size: the one leaving keeps its own, the one coming in brings its own (a new one
  // starts with the look in use).
  function swapLook(from, to) {
    var s = S(), a = holder(from), b = holder(to), keep = {};
    LOOK.forEach(function (k) { keep[k] = s[k]; });
    if (a) a.look = keep;
    if (b && b.look) LOOK.forEach(function (k) { if (b.look[k] !== undefined) s[k] = b.look[k]; });
  }

  /* Switch to profile [id]: its PIN first when it has one; leaving a Kids profile asks for the parental PIN (none set:
     no question, as nothing guards it).  Then everything follows: lists, progress, look, Plex user, the menu.
     opts.always: the PIN even for the profile already in use (Who's watching, discussion #184: picking the profile
     used last skipped it).  opts.cancel: a PIN cancelled or wrong. */
  function switchTo(id, done, opts) {
    opts = opts || {};
    var to = byId(id), from = current();
    if (!to) return;
    if (to.id === from.id) { if (opts.always && to.pin) return askPin(T('{x}\'s PIN', { x: RAW(to.name) }), to, function () { if (done) done(); }, opts.cancel); if (done) done(); return; }
    function go() {
      swapLook(from.id, to.id);
      Store.useProfile(to.id);
      if (typeof MediaStore !== 'undefined' && MediaStore.useProfile) MediaStore.useProfile(to.id);
      if (typeof Plex !== 'undefined' && Plex.useProfile) Plex.useProfile(from.id, to.id);
      if (typeof Jellyfin !== 'undefined' && Jellyfin.useProfile) Jellyfin.useProfile(from.id, to.id);   // each profile its own Jellyfin user too
      if (to.kids && typeof Parental !== 'undefined') Parental.lock();
      save();
      if (typeof Log !== 'undefined') Log.info('profiles', 'Switched to ' + (to.kids ? 'a Kids profile' : to.id ? 'another profile' : 'the first profile'));
      if (typeof Library !== 'undefined') Library.dirty();
      // Into a Kids profile: a channel outside its groups stops.
      if (to.kids && typeof Views !== 'undefined' && Views.playing && Library.kidOk && !Library.kidOk(Views.playing)) Views.stopAll();
      if (typeof Views !== 'undefined') { Views.applyLook(); Views.buildTabs(); Views.refreshLists(true); Views.switchTab(Views.home()); }
      U.toast(T('Watching as {x}', { x: RAW(to.name) }), 3000);
      if (done) done();
    }
    function own() { if (to.pin) return askPin(T('{x}\'s PIN', { x: RAW(to.name) }), to, go, opts.cancel); go(); }
    if (from.kids && typeof Parental !== 'undefined' && Parental.enabled()) return Parental.ask(T('Parental PIN to leave this profile'), own, opts.cancel);
    own();
  }
  // Profile [p]'s own PIN: the action after the right one, a toast after a wrong one (five wrong: 30 s wait).
  var fails = 0, lockUntil = 0;
  function askPin(title, p, then, cancel) {
    if (Date.now() < lockUntil) { U.toast(T('Too many wrong PINs.  Try again in {n}s', { n: Math.ceil((lockUntil - Date.now()) / 1000) })); if (cancel) cancel(); return; }
    UI.pin(title, function (v) {
      if (hash(p.id, v) === p.pin) { fails = 0; then(); return; }
      if (++fails >= 5) { lockUntil = Date.now() + 30000; fails = 0; }
      U.toast(T('Wrong PIN'));
      if (cancel) cancel();
    }, cancel);
  }
  /* Something only the first profile (the TV's owner) may do while another is in use: another profile's PIN, deleting
     one (discussion #184).  Its PIN first when it has one; in the first profile, at once. */
  function asAdmin(then) {
    if (!current().id) return then();
    var m = me();
    if (!m.pin) return then();
    askPin(T('{x}\'s PIN', { x: RAW(m.name) }), m, then);
  }

  /* ---------- Who's watching ---------- */
  var who = null;
  // Who's watching, full screen: each profile's circle and name, ◀ ▶ and OK.  done() after one is picked (or Back).
  function choose(done) {
    if (!on()) { if (done) done(); return; }
    close();
    var list = all(), at = Math.max(0, list.findIndex(function (p) { return p.id === current().id; }));
    var el = U.el('div', 'who-screen');
    el.appendChild(U.el('h1', 'who-title', T('Who\'s watching?')));
    var row = U.el('div', 'who-row');
    list.forEach(function (p, i) {
      var b = U.el('div', 'who-one');
      var c = U.el('div', 'who-face', String(p.name || '?').charAt(0).toUpperCase());
      c.style.background = p.colour || COLOURS[i % COLOURS.length];
      b.appendChild(c);
      b.appendChild(U.el('div', 'who-name', RAW(p.name)));
      if (p.kids) b.appendChild(U.el('div', 'who-kids', T('Kids')));
      b.addEventListener('click', function () { at = i; pick(); });
      row.appendChild(b);
    });
    el.appendChild(row);
    el.appendChild(U.el('div', 'who-hint', T('◀ ▶  choose     OK  watch')));
    document.body.appendChild(el);
    var prev = UI.getHandler();
    who = { el: el, prev: prev };
    function paint() { [].forEach.call(row.children, function (n, i) { n.classList.toggle('sel', i === at); }); }
    /* The screen stays while a PIN is asked, so nothing of the profile behind it shows (discussion #184); the PIN box
       comes over it (who-pin).  Every pick asks its PIN, the profile used last too. */
    function pick() {
      var p = list[at];
      document.body.classList.add('who-pin');
      switchTo(p.id, function () { document.body.classList.remove('who-pin'); close(); if (done) done(); },
        { always: true, cancel: function () { document.body.classList.remove('who-pin'); if (who) UI.setHandler(keys); } });
    }
    // Back: the profile in use, as it was; one with a PIN asks it, so Back can't step round it.
    function back() { if (current().pin) { at = Math.max(0, list.findIndex(function (p) { return p.id === current().id; })); paint(); return pick(); } close(); if (done) done(); }
    function keys(a) {
      if (a === 'left' && at > 0) { at--; paint(); }
      else if (a === 'right' && at < list.length - 1) { at++; paint(); }
      else if (a === 'ok') pick();
      else if (a === 'back') back();
      return true;
    }
    paint();
    UI.setHandler(keys);
  }
  function close() { if (!who) return; var w = who; who = null; if (w.el.parentNode) w.el.parentNode.removeChild(w.el); UI.setHandler(w.prev); }
  // Who's watching is due at a start: profiles on, and it's turned on or the profile in use has a PIN.
  function due() { return on() && (S().profileAsk !== false || !!current().pin); }
  /* At start (app.js, before the last channel plays): Who's watching once, when due().  True when it asked (then() runs
     after the pick). */
  function atStart(then) {
    if (asked || !due()) return false;
    asked = true;
    choose(then);
    return true;
  }
  /* The start begins again (app.js release: the network helper didn't come) with Who's watching unanswered: closed, with
     a PIN box over it, and asked again by the next atStart, over the screen that start draws. */
  function startOver() { if (!who) return; UI.close(); document.body.classList.remove('who-pin'); close(); asked = false; }
  /* Back to TiviBro after it was away (app.js, visibilitychange).  On webOS closing an app mostly hides it, so a reopen
     never runs the start again and went straight into a profile with a PIN (discussion #184).  Who's watching comes
     back when due() and the app was away long enough: a few seconds when the profile in use has a PIN, a minute
     otherwise.  then(same) after the pick; same: the profile in use was picked again.  True when it asked. */
  var AWAY_PIN = 5000, AWAY = 60000;
  function relock(awayMs, then) {
    if (who || !due() || awayMs < (current().pin ? AWAY_PIN : AWAY)) return false;
    var was = current().id;
    if (typeof Log !== 'undefined') Log.info('profiles', 'Back after ' + Math.round(awayMs / 1000) + ' s away: Who\'s watching');
    choose(function () { if (then) then(current().id === was); });
    return true;
  }

  /* ---------- adding and changing (Settings > Profiles) ---------- */
  function newId() { var id; do { id = Math.random().toString(36).slice(2, 8); } while (byId(id)); return id; }
  /* Add a profile: its name, then whether it's for a child.  The first one also names the profile there was. */
  function add(done) {
    if (others().length >= MAX - 1) { U.toast(T('Up to {n} profiles', { n: MAX })); return; }
    function ask() {
      UI.prompt(T('Name of the new profile'), '', function (n) {
        n = String(n || '').trim().slice(0, 24);
        if (!n) return;
        UI.menu(T('Is {x} a child?', { x: RAW(n) }), [
          { label: T('No, a grown-up'), action: function () { make(n, false); } },
          { label: T('Yes, make it a Kids profile'), sub: T('Only the channels and screens you pick, no Settings'), action: function () { make(n, true); } }
        ]);
      });
    }
    function make(n, isKid) {
      var p = { id: newId(), name: n, colour: COLOURS[(others().length + 1) % COLOURS.length], kids: !!isKid };
      if (isKid) p.allow = { groups: {}, cats: {}, tabs: {} };
      S().profiles = others().concat([p]); save();
      if (typeof Log !== 'undefined') Log.info('profiles', 'Added a ' + (isKid ? 'Kids ' : '') + 'profile (' + others().length + ' besides the first)');
      U.toast(T('{x} added', { x: RAW(n) }));
      // A Kids profile is only as safe as the PIN to leave it.
      if (isKid && typeof Parental !== 'undefined' && !Parental.enabled()) {
        U.toast(T('Choose a parental PIN: it\'s needed to leave a Kids profile'), 6000);
        return Parental.change(function () { if (done) done(p); });
      }
      if (done) done(p);
    }
    if (!on() && !meObj().name) {
      return UI.prompt(T('First, your own profile\'s name'), '', function (n) { n = String(n || '').trim().slice(0, 24); if (n) { meObj().name = n; save(); } ask(); });
    }
    ask();
  }
  function rename(id, n) { n = String(n || '').trim().slice(0, 24); if (!n) return; holder(id).name = n; save(); }
  function setColour(id, c) { if (COLOURS.indexOf(c) < 0) return; holder(id).colour = c; save(); }
  function setPin(id, done) {
    UI.pin(T('Choose a 4 digit PIN'), function (a) {
      UI.pin(T('Enter it again'), function (b) {
        if (a !== b) { U.toast(T('The PINs did not match')); return; }
        holder(id).pin = hash(id, a); save(); U.toast(T('PIN saved')); if (done) done();
      });
    });
  }
  function clearPin(id) { delete holder(id).pin; save(); }
  // Delete a profile (not the one in use, nor the first): its lists, progress and Plex user go with it.
  function remove(id) {
    if (!id || id === current().id) return false;
    Store.forgetProfile(id);
    if (typeof MediaStore !== 'undefined' && MediaStore.forgetProfile) MediaStore.forgetProfile(id);
    if (typeof Plex !== 'undefined' && Plex.forgetProfile) Plex.forgetProfile(id);
    if (typeof Jellyfin !== 'undefined' && Jellyfin.forgetProfile) Jellyfin.forgetProfile(id);
    S().profiles = others().filter(function (p) { return p.id !== id; });
    save();
    if (typeof Views !== 'undefined') Views.buildTabs();
    return true;
  }
  // A Kids profile's pick: kind 'groups' | 'cats' | 'tabs', key, on or off.
  function setAllow(id, kind, key, yes) {
    var p = byId(id); if (!p || !p.kids || !/^(groups|cats|tabs)$/.test(kind)) return;
    var a = p.allow || (p.allow = {}), m = a[kind] || (a[kind] = {});
    if (yes) m[key] = 1; else delete m[key];
    save();
    if (current().id === id && typeof Library !== 'undefined') { Library.dirty(); if (typeof Views !== 'undefined') { Views.buildTabs(); Views.refreshLists(true); } }
  }

  return {
    COLOURS: COLOURS, COLOUR_NAMES: COLOUR_NAMES, KID_TABS: KID_TABS, MAX: MAX,
    on: on, all: all, byId: byId, current: current, kids: kids, allow: allow, tabOk: tabOk, catOk: catOk,
    switchTo: switchTo, choose: choose, asAdmin: asAdmin, atStart: atStart, startOver: startOver, relock: relock, close: close, get open() { return !!who; },
    add: add, rename: rename, setColour: setColour, setPin: setPin, clearPin: clearPin, remove: remove, setAllow: setAllow,
    _test: { swapLook: swapLook, hash: hash }
  };
})();
