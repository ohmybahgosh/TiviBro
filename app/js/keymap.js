/* Remote control remapping.
   Five contexts: "player" (fullscreen live TV), "guide" (the guide grid), "list" (the Channels screen), and on
   Movies and Shows "vodhome" (the poster shelves) and "vod" (the categories and titles lists).
   Every button can have a short-press and a long-press action.  Buttons the app doesn't
   know (extra keys on some LG remotes) can be learned by pressing them once.
   Catch-up and movie playback keep fixed seek controls so they always behave the same. */
var Keymap = (function () {
  'use strict';

  var BUTTONS = [
    ['ok', 'OK'], ['up', 'Up'], ['down', 'Down'], ['left', 'Left'], ['right', 'Right'],
    ['chup', 'Channel +'], ['chdown', 'Channel −'], ['red', 'Red'], ['green', 'Green'], ['yellow', 'Yellow'], ['blue', 'Blue'],
    ['playpause', 'Play / Pause'], ['stop', 'Stop'], ['rew', 'Rewind'], ['ff', 'Fast forward'], ['rec', 'Record (●)'], ['info', 'Info'], ['back', 'Back'],
    // Box remotes only (android/tv TvActivity KEYS): Menu ≡ on Fire TV, SHIELD and many Android TV remotes; the star on onn and Google TV ones.
    ['menu', 'Menu (≡)'], ['star', 'Star (☆)']
  ];
  var BOX_ONLY = { menu: 1, star: 1 };
  // Short presses that must stay put so you can always get around: Back in lists, arrows in lists.
  var FIXED = { list: { up: 1, down: 1, left: 1, right: 1, ok: 1, back: 1, chup: 1, chdown: 1 }, player: { back: 1 },
    guide: { up: 1, down: 1, left: 1, right: 1, ok: 1, back: 1, chup: 1, chdown: 1, rew: 1, ff: 1 },
    vod: { up: 1, down: 1, left: 1, right: 1, ok: 1, back: 1, chup: 1, chdown: 1 },
    vodhome: { up: 1, down: 1, left: 1, right: 1, ok: 1, back: 1, chup: 1, chdown: 1 } };

  var ACTIONS = {
    none: 'Nothing',
    panel: 'Quick menu (actions and recent channels)', list: 'Channel guide over the video', osd: 'Show info panel', menu: 'Options menu',
    chnext: 'Next channel (the one below in the list)', chprev: 'Previous channel (the one above in the list)', last: 'Last channel (the one you watched before)',
    rewind: 'Rewind (live pause or catch-up), else last channel', record: 'Record this programme, or stop recording it', recordings: 'Recordings', forward: 'Forward (live pause or catch-up)', timeline: 'Timeline: move back and forth in what\'s kept', restart: 'Watch from start', playpause: 'Play / pause',
    guide: 'TV guide', search: 'Search', settings: 'Settings', editor: 'Edit on a phone or computer (QR code)', live: 'Channels screen', exit: 'Leave fullscreen',
    fav: 'Add or remove favorite', favorites: 'Open Favorites', recents: 'Open Recent channels',
    picture: 'Change the aspect', audio: 'Audio track', cc: 'Closed captions on or off', subs: 'Subtitles menu', sync: 'Audio sync (sound ahead of or behind the picture)', dialog: 'Dialogue boost', sleep: 'Sleep timer',
    movies: 'Movies', shows: 'Shows', reconnect: 'Reconnect stream', buffer: 'Show buffer info', streaminfo: 'Stream info and buffer',
    full: 'Watch fullscreen (the channel in the window, else the highlighted one)', nowfull: 'Back to the channel playing, fullscreen (else the last one)', now: 'Jump to now', jump: 'Jump to a day and time', details: 'About this show (a series), else the options menu', groups: 'Open the groups', stopwin: 'Stop the window',
    // Movies and Shows (vod.js, vodhome.js; discussion #36).
    vmenu: 'Options (the highlighted title or category)', vhomemenu: 'Order and shelves (the home\'s options)', vcats: 'All categories (the lists)',
    vhome: 'Movies and Shows home (the guide when the home is off)', vwatched: 'Watched or not (the highlighted movie or episode)', vmine: 'Add to or remove from My list',
    vsearch: 'Search this kind (movies or shows)'
  };
  // Short names for the on-screen button legend.
  var SHORT = {
    panel: 'Quick menu', list: 'Channel guide', osd: 'Info', menu: 'Options', chnext: 'Channel below', chprev: 'Channel above', last: 'Last channel',
    rewind: 'Rewind', forward: 'Forward', timeline: 'Timeline', record: 'Record', recordings: 'Recordings', restart: 'Watch from start', playpause: 'Pause', guide: 'Guide', search: 'Search', settings: 'Settings', editor: 'Phone editor',
    live: 'Channels', exit: 'Exit fullscreen', fav: 'Favorite', favorites: 'Favorites', recents: 'Recent',
    picture: 'Aspect', audio: 'Audio track', cc: 'Captions', subs: 'Subtitles', sync: 'Audio sync', dialog: 'Dialogue boost', sleep: 'Sleep timer', movies: 'Movies', shows: 'Shows', reconnect: 'Reconnect', buffer: 'Buffer info', streaminfo: 'Stream info',
    full: 'Fullscreen', nowfull: 'Back to the channel', now: 'Now', jump: 'Jump to', details: 'Details', groups: 'Groups', stopwin: 'Stop window',
    vmenu: 'Options', vhomemenu: 'Order and shelves', vcats: 'All categories', vhome: 'Home', vwatched: 'Watched', vmine: 'My list', vsearch: 'Search'
  };
  var CONTEXT_ACTIONS = {
    player: ['none', 'panel', 'list', 'osd', 'menu', 'chnext', 'chprev', 'last', 'rewind', 'restart', 'playpause', 'forward', 'timeline', 'record', 'recordings', 'guide', 'search', 'settings', 'editor', 'exit',
      'fav', 'favorites', 'recents', 'picture', 'audio', 'sync', 'dialog', 'cc', 'subs', 'sleep', 'reconnect', 'buffer', 'streaminfo'],
    list: ['none', 'nowfull', 'menu', 'last', 'guide', 'search', 'settings', 'editor', 'fav', 'favorites', 'recents', 'movies', 'shows', 'playpause', 'record', 'recordings'],
    guide: ['none', 'full', 'nowfull', 'menu', 'details', 'groups', 'now', 'jump', 'last', 'stopwin', 'live', 'search', 'settings', 'editor', 'fav', 'favorites', 'recents', 'movies', 'shows', 'record', 'recordings'],
    vodhome: ['none', 'vmenu', 'vhomemenu', 'vcats', 'vwatched', 'vmine', 'vsearch', 'search', 'settings', 'guide', 'live', 'movies', 'shows', 'recordings', 'editor'],
    vod: ['none', 'vmenu', 'vhome', 'vwatched', 'vmine', 'vsearch', 'search', 'settings', 'guide', 'live', 'movies', 'shows', 'recordings', 'editor']
  };

  var DEFAULTS = {
    player: {
      ok: 'panel', 'long:ok': 'list', up: 'chprev', down: 'chnext', chup: 'chnext', chdown: 'chprev',
      left: 'rewind', right: 'osd', red: 'menu', green: 'guide', yellow: 'last', 'long:yellow': 'recents', blue: 'audio',
      playpause: 'playpause', stop: 'exit', rew: 'rewind', ff: 'forward', info: 'osd', 'long:info': 'buffer', rec: 'record'
    },
    list: { 'long:ok': 'menu', red: 'menu', green: 'guide', yellow: 'last', blue: 'settings', playpause: 'none', info: 'menu', stop: 'none', rew: 'none', ff: 'none', rec: 'record' },
    // What the guide always did with these buttons, now changeable.
    guide: { 'long:ok': 'menu', red: 'menu', info: 'details', green: 'live', blue: 'settings', yellow: 'groups', playpause: 'full', stop: 'stopwin', rec: 'record' },
    // What Movies and Shows always did with these buttons, now changeable (discussion #36).
    vodhome: { 'long:ok': 'vmenu', info: 'vmenu', red: 'vhomemenu', green: 'vcats', yellow: 'vsearch', blue: 'settings' },
    vod: { 'long:ok': 'vmenu', info: 'vmenu', red: 'vmenu', green: 'vhome', yellow: 'vwatched', blue: 'settings' }
  };
  /* On an Android box, out of the box as well: most box remotes have no colour buttons or Info, so options, details,
     the guide and favorites also go on what they do have.  Hold OK (above), Menu ≡ where there is one, the star
     button, and Hold Back (Back itself still goes back, as it's let go).  Only buttons nobody has set. */
  var BOX = {
    player: { menu: 'menu', 'long:menu': 'streaminfo', star: 'fav', 'long:back': 'guide' },
    guide: { menu: 'menu', 'long:menu': 'details', star: 'fav', 'long:back': 'live' },
    list: { menu: 'menu', 'long:menu': 'guide', star: 'fav', 'long:back': 'guide' },
    vodhome: { menu: 'vhomemenu', 'long:menu': 'settings', star: 'vsearch', 'long:back': 'vcats' },
    vod: { menu: 'vmenu', 'long:menu': 'settings', star: 'vwatched', 'long:back': 'vhome' }
  };
  function onBox() { return typeof Platform !== 'undefined' && !!Platform.android; }
  // This device's buttons out of the box: LG's, plus the box ones on an Android box.
  function defaults(context) {
    var d = {}, a = DEFAULTS[context] || {}, b = onBox() ? BOX[context] || {} : {};
    Object.keys(a).forEach(function (k) { d[k] = a[k]; });
    Object.keys(b).forEach(function (k) { if (!(k in d)) d[k] = b[k]; });
    return d;
  }

  var ctx = 'list';

  function map() {
    var m = Store.settings.keymap;
    if (!m) { m = JSON.parse(JSON.stringify(DEFAULTS)); }
    // v2: OK in fullscreen opens the quick menu (was the channel list), unless you changed it.
    else if (!m.v2) { if (m.player && m.player.ok === 'list' && m.player['long:ok'] === 'menu') { m.player.ok = 'panel'; m.player['long:ok'] = 'list'; } m.v2 = 1; }
    // v3: Info in the channel list opens the channel's options (it did nothing before).
    if (m && !m.v3) { if (m.list && m.list.info === 'none') m.list.info = 'menu'; m.v3 = 1; }
    // v4: multiview is gone (webOS apps can play one video at a time).  A button set to it plays the
    // audio track choice instead, the new default for Blue.
    if (m && !m.v4) { ['player', 'list'].forEach(function (c) { var x = m[c]; if (x) Object.keys(x).forEach(function (b) { if (x[b] === 'multiview') x[b] = c === 'player' ? 'audio' : 'none'; }); }); m.v4 = 1; }
    return m;
  }
  function get(context, btn) {
    var m = map()[context] || {};
    if (Object.prototype.hasOwnProperty.call(m, btn)) return m[btn];
    return defaults(context)[btn] || null;
  }
  function set(context, btn, action) {
    var m = map();
    if (!m[context]) m[context] = {};
    m[context][btn] = action;
    Store.settings.keymap = m;
    Store.saveSettings();
  }
  function reset(context) {
    var m = map();
    if (context) m[context] = JSON.parse(JSON.stringify(DEFAULTS[context])); else m = JSON.parse(JSON.stringify(DEFAULTS));
    Store.settings.keymap = m;
    // Every button as it came is the device's own profile again.
    if (!context) Store.settings.remoteProfile = '';
    Store.saveSettings();
  }

  function learned() {
    var a = Store.settings.keyAliases || {}, out = [];
    Object.keys(a).forEach(function (code) { out.push([a[code], 'Button ' + code]); });
    return out;
  }
  function allButtons() { return BUTTONS.filter(function (b) { return !BOX_ONLY[b[0]] || onBox(); }).concat(learned()); }
  /* The buttons the remote in use has, for Settings > Remote and buttons: on a box, what Android says the connected
     remotes have (has); elsewhere every one.  OK, the arrows and Back are always there. */
  var ALWAYS = { ok: 1, up: 1, down: 1, left: 1, right: 1, back: 1 };
  function buttonsHere() { return allButtons().filter(function (b) { return ALWAYS[b[0]] || has(b[0]) !== false; }); }

  /* ---------- the remotes connected to a box (android/tv Remotes.kt) ----------
     Android knows, from each remote's key layout, which buttons it has before any is pressed.  Read once and again
     when a remote connects or goes (tivibro-remotes); null off a box or with an app older than this page.
     A typing keyboard is left out (it has keys for everything), unless it's all there is. */
  var remotesNow;
  function remotes() {
    if (remotesNow !== undefined) return remotesNow;
    remotesNow = null;
    var r = onBox() && Platform.remotes ? Platform.remotes() : null;
    if (r && r.remotes && r.remotes.length) {
      var hand = r.remotes.filter(function (x) { return !x.keyboard; });
      remotesNow = hand.length ? hand : r.remotes;
    } else if (r) {
      /* None that Android lists (a Fire TV's own remote can stay hidden from apps, or it's asleep): the remote the
         box comes with, by its maker. */
      var kn = KNOWN.filter(function (k) { return k.maker && k.maker.test(String(r.maker || '')); })[0];
      if (kn) remotesNow = [{ name: kn.name, known: kn, keys: {} }];
    }
    return remotesNow;
  }
  if (typeof window !== 'undefined') window.addEventListener('tivibro-remotes', function () { remotesNow = undefined; });
  var NUMS = /^num\d$/;
  /* Remotes whose buttons are known (their makers' guides, December 2026), by the name or USB ids Android gives.
     Many remotes use Android's generic key layout, which claims Menu, channel and play buttons whether the remote
     has them or not, so for these the list below decides.  The colour buttons: none of them has any. */
  var KNOWN = [
    // Fire TV's Alexa Voice Remotes: Back, Home, Menu ≡, then Rewind, Play/Pause, Fast forward.
    { name: 'Fire TV remote', re: /^(WOBLE|WOW)_INPUT_DEVICE$|amazon|fire ?tv/i, vendor: 0x1949, maker: /amazon/i, keys: { menu: 1, playpause: 1, rew: 1, ff: 1 } },
    // NVIDIA's SHIELD Remote (2019): Menu ≡ (customisable), Play/Pause, Rewind, Fast forward.
    { name: 'SHIELD remote', re: /shield remote/i, vendor: 0x0955, maker: /nvidia/i, keys: { menu: 1, playpause: 1, rew: 1, ff: 1 } },
    /* onn. 4K and 4K Pro (Google TV): CH + and −; no play buttons.  Its star (MACRO_1) and Live TV (GUIDE) buttons
       are Google TV's own (global keys sent to its home screen, seen on Bob's onn 4K Pro): they leave the app before
       any app hears them, so they aren't offered. */
    { name: 'onn remote', re: /onn/i, vendor: 0x0957, product: 0x0031, maker: /^onn/i, keys: { chup: 1, chdown: 1 } },
    // Chromecast with Google TV and Google TV Streamer: Back, Home, the Assistant and app buttons only.
    { name: 'Google TV remote', re: /chromecast|google tv remote|^G20/i, maker: /^google$/i, keys: {} }
  ];
  function knownOf(x) {
    for (var i = 0; i < KNOWN.length; i++) {
      var k = KNOWN[i];
      if (x.known === k) return k;
      if ((k.re && k.re.test(String(x.name || '').trim())) || (k.vendor && x.vendor === k.vendor && (!k.product || x.product === k.product))) return k;
    }
    return null;
  }
  /* Does a remote connected now have this button?  true or false on a box that says; null when it isn't known
     (webOS, an older box app): then every button counts as there.  A known remote: its list.  Any other: the colour
     buttons as Android says, and the rest as Android says only once one has been pressed here (sawKeys), since the
     generic layout claims them all. */
  var ALWAYS_HAS = { ok: 1, back: 1, up: 1, down: 1, left: 1, right: 1 };
  var COLOR = { red: 1, green: 1, yellow: 1, blue: 1 };
  function has(btn) {
    var r = remotes();
    if (!r) return null;
    var k = NUMS.test(btn) ? 'numbers' : btn;
    if (ALWAYS_HAS[k]) return true;
    var seenK = (Store.settings.sawKeys || {})[k];
    return r.some(function (x) {
      var kn = knownOf(x);
      if (kn) return !!kn.keys[k];
      var claimed = !!(x.keys && x.keys[k]);
      return claimed && (COLOR[k] || !!seenK);
    });
  }
  // A box remote's button pressed here: from then on it counts as there (has).  Kept on this device only.
  function saw(btn) {
    if (!onBox() || !Store.settings) return;
    var k = NUMS.test(btn) ? 'numbers' : btn, m = Store.settings.sawKeys || (Store.settings.sawKeys = {});
    if (m[k] || ALWAYS_HAS[k]) return;
    m[k] = 1; remotesNow = undefined; Store.saveSettings();
  }
  // The remote in words for Settings: "SHIELD remote", "onn remote", else the name Android gives the first one.
  function remoteName() {
    var r = remotes(); if (!r || !r.length) return '';
    for (var i = 0; i < r.length; i++) { var kn = knownOf(r[i]); if (kn) return kn.name; }
    return String(r[0].name || '').trim();
  }
  function learn(code) {
    var a = Store.settings.keyAliases || (Store.settings.keyAliases = {});
    if (!a[code]) a[code] = 'k' + code;
    Store.saveSettings();
    return a[code];
  }
  function alias(code) { var a = Store.settings.keyAliases; return a && a[code]; }

  function label(btn) {
    var long = btn.indexOf('long:') === 0, b = long ? btn.slice(5) : btn;
    var f = allButtons().filter(function (x) { return x[0] === b; })[0];
    return (long ? 'Hold ' : '') + (f ? f[1] : b);
  }

  // Does this button have a long-press action right now?  The key layer asks this so a
  // short press is only delayed when holding the button would actually do something.
  function hasLong(btn) {
    var a = get(ctx, 'long:' + btn);
    return !!(a && a !== 'none');
  }
  function fixed(context, btn) { return !!(FIXED[context] && FIXED[context][btn]); }
  /* What a pressed button (as the key layer names it: "hold" is Hold OK) does on a screen, or null where the screen
     keeps it for itself: the fixed buttons that get around (FIXED) and the numbers.  A button nobody set is null too,
     so the screen's own handling still runs for it. */
  function mapped(context, a) {
    var b = a === 'hold' ? 'long:ok' : a;
    if ((b.indexOf('long:') !== 0 && fixed(context, b)) || /^num/.test(b)) return null;
    return get(context, b);
  }
  /* The bottom bar's colour-button hints on a screen whose buttons can be changed: a hint stays as the screen wrote it
     while its button does what it came with; a changed one says its new action, and one set to Nothing goes. */
  function hintsFor(context, list) {
    var d = defaults(context);
    return (list || []).map(function (x) {
      if (!x || !COLOR[x[0]]) return x;
      var a = get(context, x[0]);
      if (a === (d[x[0]] || null)) return x;
      return a && a !== 'none' ? [x[0], SHORT[a] || ACTIONS[a]] : null;
    });
  }

  /* LG's Magic Remote (2021 on: numbers, the wheel, Back, the four colours, CH and volume) has no Play / Pause, Stop,
     ◀◀ ▶▶, Record or Info.  What those do out of the box goes on Hold of a colour button instead, which a Magic
     Remote has and which does nothing held otherwise: the recommended buttons for one (Settings > Remote and buttons). */
  var MAGIC_MISSING = { playpause: 1, stop: 1, rew: 1, ff: 1, rec: 1, info: 1 };
  var MAGIC = {
    player: { 'long:red': 'record', 'long:green': 'recents', 'long:yellow': 'playpause', 'long:blue': 'streaminfo' },
    guide: { 'long:red': 'record', 'long:blue': 'details' },
    list: { 'long:red': 'record' }
  };
  // The remote to recommend buttons for: chosen in Settings, else what TiviBro has seen on this TV.
  function magicRemote() { var k = (Store.settings || {}).remoteKind; return k === 'magic' ? true : k === 'standard' ? false : remote().magic; }
  function missing(btn) { return !!MAGIC_MISSING[String(btn).replace(/^long:/, '')]; }
  function recommended(context, btn) {
    if (magicRemote() && MAGIC[context] && MAGIC[context][btn]) return MAGIC[context][btn];
    return defaults(context)[btn] || 'none';
  }
  // Puts the Magic Remote's recommended buttons in place (the others are left as they are).  The number set.
  function useMagic() {
    var n = 0;
    Object.keys(MAGIC).forEach(function (c) { Object.keys(MAGIC[c]).forEach(function (b) { if (get(c, b) !== MAGIC[c][b]) { set(c, b, MAGIC[c][b]); n++; } }); });
    return n;
  }
  /* ---------- remote profiles (Settings > Remote and buttons, at the top) ----------
     A profile is a whole set of buttons for one kind of remote or one way of watching: what each one changes from
     this device's buttons out of the box (defaults).  Picking one replaces every button; Settings asks first when
     buttons have been changed by hand (changed).  The profile in use is kept on this device (webedit.js REMOTE). */
  // Remotes with no colour buttons (most box remotes): what the colours do goes on Hold of the star and Play / Pause too.
  var BOX_PLAIN = {
    player: { 'long:star': 'last', 'long:playpause': 'audio' },
    guide: { 'long:star': 'groups' },
    list: { 'long:star': 'settings' },
    vodhome: { 'long:star': 'vcats' },
    vod: { 'long:star': 'vhome' }
  };
  /* The way most IPTV players work: OK in fullscreen opens the channel list, Hold OK the options, Left goes back to
     the last channel and the Menu button opens the options (Hold it for Settings). */
  var CLASSIC = {
    player: { ok: 'list', 'long:ok': 'menu', left: 'last', right: 'osd', menu: 'menu', 'long:menu': 'settings' },
    guide: { menu: 'menu', 'long:menu': 'settings' },
    list: { menu: 'menu', 'long:menu': 'settings' }
  };
  /* Minimal, for children or anyone who just wants to watch: channels up and down, OK for the channel list, Right
     and Info for what's on, Play / Pause.  Every other button does nothing, so nothing gets recorded, deleted or
     changed by accident.  OK, the arrows and Back still get around every screen (FIXED). */
  var KIDS_KEEP = { player: { ok: 'list', up: 'chprev', down: 'chnext', chup: 'chnext', chdown: 'chprev', right: 'osd', info: 'osd', playpause: 'playpause' }, guide: {}, list: {}, vodhome: {}, vod: {} };
  function kids() {
    var p = {};
    Object.keys(KIDS_KEEP).forEach(function (c) {
      var x = p[c] = {};
      BUTTONS.forEach(function (b) {
        [b[0], 'long:' + b[0]].forEach(function (k) { if (!fixed(c, k)) x[k] = KIDS_KEEP[c][k] || 'none'; });
      });
    });
    return p;
  }
  var PROFILE_SETS = { standard: {}, magic: MAGIC, box: BOX_PLAIN, classic: CLASSIC, kids: null };
  function profileSet(id) { return id === 'kids' ? kids() : PROFILE_SETS[id] || {}; }
  // What a button does in a profile: the profile's own choice, else this device's out of the box.
  function profileValue(id, context, btn, set) {
    var p = (set || profileSet(id))[context] || {};
    if (Object.prototype.hasOwnProperty.call(p, btn)) return p[btn];
    return defaults(context)[btn] || 'none';
  }
  function profile() { var p = (Store.settings || {}).remoteProfile; return PROFILE_SETS.hasOwnProperty(p) ? p : 'standard'; }
  // Has a button been changed since the profile was picked?  Every screen, every button and its Hold, learned ones too.
  function changed() {
    var id = profile(), set = profileSet(id), diff = false;
    Object.keys(DEFAULTS).forEach(function (c) {
      BUTTONS.concat(learned()).forEach(function (b) {
        [b[0], 'long:' + b[0]].forEach(function (k) {
          if (!diff && !fixed(c, k) && (get(c, k) || 'none') !== profileValue(id, c, k, set)) diff = true;
        });
      });
    });
    return diff;
  }
  /* Puts a profile's buttons in place: every screen back as it came, then the profile's changes.  The remote kind
     follows (a Magic Remote's buttons are recommended with the Magic Remote profile). */
  function useProfile(id) {
    if (!PROFILE_SETS.hasOwnProperty(id)) return;
    var m = JSON.parse(JSON.stringify(DEFAULTS)), p = profileSet(id);
    Object.keys(p).forEach(function (c) { m[c] = m[c] || {}; Object.keys(p[c]).forEach(function (b) { m[c][b] = p[c][b]; }); });
    m.v2 = m.v3 = m.v4 = 1;
    Store.settings.keymap = m;
    Store.settings.remoteProfile = id;
    Store.settings.remoteKind = id === 'magic' ? 'magic' : id === 'standard' && !onBox() ? 'standard' : '';
    Store.saveSettings();
  }
  /* The profiles this device offers, in the order that suits it, the one that fits the remote in use marked.
     webOS: LG's remote, then the Magic Remote (marked when one has been seen).  A box: its own remote, then whichever
     fits what's connected first (a remote with colour buttons, like a Magic Remote on a SHIELD, or one without), then
     the other.  The phone app's remote sends this device's buttons, so it works with any of them. */
  function profiles() {
    var magic = { id: 'magic', label: 'Magic Remote', sub: 'No Play, Record or Info buttons: record, pause and stream info go on Hold of the colour buttons' };
    var box = { id: 'box', label: 'Box remote, no colour buttons', sub: 'What the colour buttons do goes on Menu, the star, Hold OK and Hold Back' };
    var classic = { id: 'classic', label: 'Classic', sub: 'OK in fullscreen opens the channel list, Hold OK the options, Left the last channel' };
    var kidsP = { id: 'kids', label: 'Minimal / kids', sub: 'Channels, the channel list and what\'s on.  Every other button does nothing' };
    var list, fit;
    if (onBox()) {
      var col = colors();
      list = [{ id: 'standard', label: 'This box\'s remote', sub: 'The buttons as they come on this box' }].concat(col ? [magic, box] : [box, magic]);
      fit = col ? 'magic' : 'box';
    } else {
      list = [{ id: 'standard', label: 'LG remote', sub: 'The buttons as they come, for LG\'s standard remote' }, magic];
      fit = remote().magic ? 'magic' : 'standard';
    }
    list = list.concat([classic, kidsP]);
    list.forEach(function (p) { p.fits = p.id === fit; });
    return list;
  }

  /* Which remote is in use.  webOS doesn't say, so TiviBro goes by what it has seen: the Magic Remote's
     pointer, and the Info button (key 457, which most Magic Remotes don't have).  Remembered on this TV. */
  /* Colour buttons: every LG remote has them, most Android TV remotes (the Shield's, Google TV's) don't.  On a box
     the button legends leave Red, Green, Yellow and Blue out until one has been pressed there (sawColors, this
     device's own: webedit.js KEEP_LOCAL); what they do is also on Hold OK, the side menu or the OK menu. */
  function colors() {
    if (!onBox()) return true;
    var h = has('red');
    // What the box says about its remote decides; an older app that can't say: a colour button pressed here once.
    return h === null ? !!(Store.settings || {}).sawColors : h;
  }
  function sawColor() { if (Store.settings && !Store.settings.sawColors) { Store.settings.sawColors = true; Store.saveSettings(); } }
  function remote() {
    var s = Store.settings || {};
    return { pointer: !!s.sawPointer, info: !!s.sawInfo, magic: !!s.sawPointer && !s.sawInfo };
  }
  // The buttons that run one of these actions in fullscreen, as people would say them ("Hold Info").
  // Info is left out when this TV has only shown a Magic Remote.
  function buttonsFor(actions) {
    var m = remote().magic, out = [];
    // Info first: it is the usual shortcut on LG's standard remote.
    var all = allButtons(), bs = all.filter(function (x) { return x[0] === 'info'; }).concat(all.filter(function (x) { return x[0] !== 'info'; }));
    bs.forEach(function (b) {
      ['', 'long:'].forEach(function (p) {
        var a = get('player', p + b[0]);
        if (a && actions.indexOf(a) >= 0 && !(m && b[0] === 'info')) out.push(label(p + b[0]));
      });
    });
    return out;
  }
  // How to see buffer info with the remote this TV has, for Settings and hints.
  function bufferHint() {
    var direct = buttonsFor(['buffer', 'streaminfo'])[0], qpOff = (Store.settings.qpHidden || {}).info, panel = !qpOff && buttonsFor(['panel'])[0];
    var via = panel ? (panel === 'OK' ? 'OK' : panel) + ', then Stream info' : '';
    if (direct && via) return direct + ' in fullscreen, or ' + via;
    if (direct) return direct + ' in fullscreen';
    return via ? 'In fullscreen, ' + via : 'Give a button Stream info under Settings > Remote and buttons';
  }

  return {
    colors: colors, sawColor: sawColor, BUTTONS: BUTTONS, ACTIONS: ACTIONS, SHORT: SHORT, CONTEXT_ACTIONS: CONTEXT_ACTIONS, DEFAULTS: DEFAULTS,
    // What a button should do on a screen: out of the box, or with a Magic Remote its colour-button stand-ins (MAGIC).
    defaultOf: recommended, magicRemote: magicRemote, missing: missing, useMagic: useMagic, MAGIC: MAGIC,
    get: get, set: set, reset: reset, label: label, hasLong: hasLong, fixed: fixed, mapped: mapped, hintsFor: hintsFor, remote: remote, buttonsFor: buttonsFor, bufferHint: bufferHint,
    allButtons: allButtons, learn: learn, alias: alias,
    setContext: function (c) { ctx = c; }, get context() { return ctx; },
    has: has, saw: saw, buttonsHere: buttonsHere, remotes: remotes, remoteName: remoteName, BOX: BOX,
    // Remote profiles: the ones this device offers, the one in use, whether buttons changed since, and picking one.
    profiles: profiles, profile: profile, changed: changed, useProfile: useProfile, profileValue: profileValue
  };
})();
