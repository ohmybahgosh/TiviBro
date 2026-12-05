/* Remote control remapping.
   Three contexts: "player" (fullscreen live TV), "guide" (the guide grid) and "list" (the Channels screen).
   Every button can have a short-press and a long-press action.  Buttons the app doesn't
   know (extra keys on some LG remotes) can be learned by pressing them once.
   Catch-up and movie playback keep fixed seek controls so they always behave the same. */
var Keymap = (function () {
  'use strict';

  var BUTTONS = [
    ['ok', 'OK'], ['up', 'Up'], ['down', 'Down'], ['left', 'Left'], ['right', 'Right'],
    ['chup', 'Channel +'], ['chdown', 'Channel −'], ['red', 'Red'], ['green', 'Green'], ['yellow', 'Yellow'], ['blue', 'Blue'],
    ['playpause', 'Play / Pause'], ['stop', 'Stop'], ['rew', 'Rewind'], ['ff', 'Fast forward'], ['rec', 'Record (●)'], ['info', 'Info'], ['back', 'Back']
  ];
  // Short presses that must stay put so you can always get around: Back in lists, arrows in lists.
  var FIXED = { list: { up: 1, down: 1, left: 1, right: 1, ok: 1, back: 1, chup: 1, chdown: 1 }, player: { back: 1 },
    guide: { up: 1, down: 1, left: 1, right: 1, ok: 1, back: 1, chup: 1, chdown: 1, rew: 1, ff: 1 } };

  var ACTIONS = {
    none: 'Nothing',
    panel: 'Quick menu (actions and recent channels)', list: 'Channel guide over the video', osd: 'Show info panel', menu: 'Options menu',
    chnext: 'Next channel (the one below in the list)', chprev: 'Previous channel (the one above in the list)', last: 'Last channel (the one you watched before)',
    rewind: 'Rewind (live pause or catch-up), else last channel', record: 'Record this programme, or stop recording it', recordings: 'Recordings', forward: 'Forward (live pause or catch-up)', timeline: 'Timeline: move back and forth in what\'s kept', restart: 'Watch from start', playpause: 'Play / pause',
    guide: 'TV guide', search: 'Search', settings: 'Settings', editor: 'Edit on a phone or computer (QR code)', live: 'Channels screen', exit: 'Leave fullscreen',
    fav: 'Add or remove favorite', favorites: 'Open Favorites', recents: 'Open Recent channels',
    picture: 'Change the aspect', audio: 'Audio track', cc: 'Closed captions on or off', subs: 'Subtitles menu', sync: 'Audio sync (sound ahead of or behind the picture)', sleep: 'Sleep timer',
    movies: 'Movies', shows: 'Shows', reconnect: 'Reconnect stream', buffer: 'Show buffer info', streaminfo: 'Stream info and buffer',
    full: 'Watch fullscreen (the channel in the window, else the highlighted one)', now: 'Jump to now', jump: 'Jump to a day and time', details: 'About this show (a series), else the options menu', groups: 'Open the groups', stopwin: 'Stop the window'
  };
  // Short names for the on-screen button legend.
  var SHORT = {
    panel: 'Quick menu', list: 'Channel guide', osd: 'Info', menu: 'Options', chnext: 'Channel below', chprev: 'Channel above', last: 'Last channel',
    rewind: 'Rewind', forward: 'Forward', timeline: 'Timeline', record: 'Record', recordings: 'Recordings', restart: 'Watch from start', playpause: 'Pause', guide: 'Guide', search: 'Search', settings: 'Settings', editor: 'Phone editor',
    live: 'Channels', exit: 'Exit fullscreen', fav: 'Favorite', favorites: 'Favorites', recents: 'Recent',
    picture: 'Aspect', audio: 'Audio track', cc: 'Captions', subs: 'Subtitles', sync: 'Audio sync', sleep: 'Sleep timer', movies: 'Movies', shows: 'Shows', reconnect: 'Reconnect', buffer: 'Buffer info', streaminfo: 'Stream info',
    full: 'Fullscreen', now: 'Now', jump: 'Jump to', details: 'Details', groups: 'Groups', stopwin: 'Stop window'
  };
  var CONTEXT_ACTIONS = {
    player: ['none', 'panel', 'list', 'osd', 'menu', 'chnext', 'chprev', 'last', 'rewind', 'restart', 'playpause', 'forward', 'timeline', 'record', 'recordings', 'guide', 'search', 'settings', 'editor', 'exit',
      'fav', 'favorites', 'recents', 'picture', 'audio', 'sync', 'cc', 'subs', 'sleep', 'reconnect', 'buffer', 'streaminfo'],
    list: ['none', 'menu', 'last', 'guide', 'search', 'settings', 'editor', 'fav', 'favorites', 'recents', 'movies', 'shows', 'playpause', 'record', 'recordings'],
    guide: ['none', 'full', 'menu', 'details', 'groups', 'now', 'jump', 'last', 'stopwin', 'live', 'search', 'settings', 'editor', 'fav', 'favorites', 'recents', 'movies', 'shows', 'record', 'recordings']
  };

  var DEFAULTS = {
    player: {
      ok: 'panel', 'long:ok': 'list', up: 'chprev', down: 'chnext', chup: 'chnext', chdown: 'chprev',
      left: 'rewind', right: 'osd', red: 'menu', green: 'guide', yellow: 'last', blue: 'audio',
      playpause: 'playpause', stop: 'exit', rew: 'rewind', ff: 'forward', info: 'osd', 'long:info': 'buffer', rec: 'record'
    },
    list: { 'long:ok': 'menu', red: 'menu', green: 'guide', yellow: 'last', blue: 'settings', playpause: 'none', info: 'menu', stop: 'none', rew: 'none', ff: 'none', rec: 'record' },
    // What the guide always did with these buttons, now changeable.
    guide: { 'long:ok': 'menu', red: 'menu', info: 'details', green: 'live', blue: 'settings', yellow: 'groups', playpause: 'full', stop: 'stopwin', rec: 'record' }
  };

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
    var d = DEFAULTS[context] || {};
    return d[btn] || null;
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
    Store.saveSettings();
  }

  function learned() {
    var a = Store.settings.keyAliases || {}, out = [];
    Object.keys(a).forEach(function (code) { out.push([a[code], 'Button ' + code]); });
    return out;
  }
  function allButtons() { return BUTTONS.concat(learned()); }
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

  /* LG's Magic Remote (2021 on: numbers, the wheel, Back, the four colours, CH and volume) has no Play / Pause, Stop,
     ◀◀ ▶▶, Record or Info.  What those do out of the box goes on Hold of a colour button instead, which a Magic
     Remote has and which does nothing held otherwise: the recommended buttons for one (Settings > Remote and buttons). */
  var MAGIC_MISSING = { playpause: 1, stop: 1, rew: 1, ff: 1, rec: 1, info: 1 };
  var MAGIC = {
    player: { 'long:red': 'record', 'long:yellow': 'playpause', 'long:blue': 'streaminfo' },
    guide: { 'long:red': 'record', 'long:blue': 'details' },
    list: { 'long:red': 'record' }
  };
  // The remote to recommend buttons for: chosen in Settings, else what TiviBro has seen on this TV.
  function magicRemote() { var k = (Store.settings || {}).remoteKind; return k === 'magic' ? true : k === 'standard' ? false : remote().magic; }
  function missing(btn) { return !!MAGIC_MISSING[String(btn).replace(/^long:/, '')]; }
  function recommended(context, btn) {
    if (magicRemote() && MAGIC[context] && MAGIC[context][btn]) return MAGIC[context][btn];
    return (DEFAULTS[context] || {})[btn] || 'none';
  }
  // Puts the Magic Remote's recommended buttons in place (the others are left as they are).  The number set.
  function useMagic() {
    var n = 0;
    Object.keys(MAGIC).forEach(function (c) { Object.keys(MAGIC[c]).forEach(function (b) { if (get(c, b) !== MAGIC[c][b]) { set(c, b, MAGIC[c][b]); n++; } }); });
    return n;
  }
  /* Which remote is in use.  webOS doesn't say, so TiviBro goes by what it has seen: the Magic Remote's
     pointer, and the Info button (key 457, which most Magic Remotes don't have).  Remembered on this TV. */
  /* Colour buttons: every LG remote has them, most Android TV remotes (the Shield's, Google TV's) don't.  On a box
     the button legends leave Red, Green, Yellow and Blue out until one has been pressed there (sawColors, this
     device's own: webedit.js KEEP_LOCAL); what they do is also on Hold OK, the side menu or the OK menu. */
  function colors() { return !(typeof Platform !== 'undefined' && Platform.android) || !!(Store.settings || {}).sawColors; }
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
    get: get, set: set, reset: reset, label: label, hasLong: hasLong, fixed: fixed, remote: remote, buttonsFor: buttonsFor, bufferHint: bufferHint,
    allButtons: allButtons, learn: learn, alias: alias,
    setContext: function (c) { ctx = c; }, get context() { return ctx; }
  };
})();
