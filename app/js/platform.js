/* Where TiviBro runs: an LG TV (webOS), the Android app's TV face (android/tv, which gives the page
   window.TiviBroAndroid), or a browser (the simulator and the tests).  Code that differs asks here rather than
   looking for webOS's or Android's objects itself.  Plain ES2018 for webOS 6 / Chromium 79. */
var Platform = (function () {
  'use strict';
  var A = typeof window !== 'undefined' && window.TiviBroAndroid ? window.TiviBroAndroid : null;
  var dev = null;

  /* The Android box, from the app (TvActivity.Bridge.device): { manufacturer, model, android, sdk, memMB }.
     Empty off Android, or when the app is older than this page. */
  function device() {
    if (dev) return dev;
    dev = {};
    if (A && A.device) { try { dev = JSON.parse(A.device()) || {}; } catch (e) { dev = {}; } }
    return dev;
  }
  /* Reminders bringing TiviBro forward on a box: Android allows it only with "Display over other apps" on for TiviBro.
     overlay(): on or not (null off a box); askOverlay(): opens the box's page for it (false when it has none). */
  function overlay() { try { return A && A.overlay ? !!A.overlay() : null; } catch (e) { return null; } }
  // Open TiviBro when the box turns on (android/tv BootReceiver); nothing off a box.
  function setBootOpen(on) { try { if (A && A.setBootOpen) A.setBootOpen(!!on); } catch (e) {} }
  // The box's keyboard for the focused text box (search.js); nothing off a box.
  function keyboard() { try { if (A && A.keyboard) A.keyboard(); } catch (e) {} }
  /* Voice search on a box: the box's speech recogniser (TvActivity.listen, Google's on most boxes) hears the words, and
     heard() gives them to the screen that asked (onVoice: the Plex and Jellyfin search box), else Search opens with
     them.  canListen(): the box has a recogniser (and an app new enough to ask it).  Nothing off a box: there the
     TV's own keyboard and the remote's mic button type into the focused text box. */
  var voiceTo = [];
  function canListen() { try { return !!(A && A.listen && (!A.canListen || A.canListen())); } catch (e) { return false; } }
  function listen() { try { if (A && A.listen) { A.listen(); return true; } } catch (e) {} return false; }
  function onVoice(fn) { if (voiceTo.indexOf(fn) < 0) voiceTo.push(fn); }
  function heard(t) { for (var i = 0; i < voiceTo.length; i++) if (voiceTo[i](String(t || ''))) return true; return false; }
  function askOverlay() { try { return !!(A && A.askOverlay && A.askOverlay()); } catch (e) { return false; } }
  // When the app was installed or updated on the box (ms), 0 when unknown: an update ends the running TiviBro.
  function updatedAt() { try { return A && A.updatedAt ? +A.updatedAt() || 0 : 0; } catch (e) { return 0; } }
  // When the box's "Install unknown apps" page was last opened for an update (Android closes TiviBro when it's turned on).
  function permAskedAt() { try { return A && A.permAskedAt ? +A.permAskedAt() || 0 : 0; } catch (e) { return 0; } }
  /* Milliseconds since the app was opened on the box (TvActivity), for startup.js; 0 off a box. */
  function sinceOpen() { try { return A && A.sinceOpen ? +A.sinceOpen() || 0 : 0; } catch (e) { return 0; } }
  /* A channel list kept from its last load, read by the app itself (TvActivity kept) from the file the network helper
     keeps (service/kv.js, the same key), so the first screen needn't wait for the helper to start.  A promise of the
     list, or of null when there's none or it can't be read.  null off a box or with an app that hasn't it. */
  var keptList = null;
  try { if (A && A.keptLists && A.keptLists()) keptList = readKept; } catch (e) {}
  function readKept(k) {
    return fetch('/kept/' + String(k).replace(/:/g, '~') + '.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  // The box in words for reports and Settings: "NVIDIA SHIELD Android TV, Android 11".
  function name() {
    var d = device();
    return [[d.manufacturer, d.model].filter(Boolean).join(' ') || 'Android TV box', d.android ? 'Android ' + d.android : ''].filter(Boolean).join(', ');
  }
  // Leave TiviBro through the app: true when the app took it (on webOS the page closes itself).
  function exit() {
    if (!A || !A.exit) return false;
    try { A.exit(); return true; } catch (e) { return false; }
  }

  /* The Android app's own updater (TvApp in android/tv, the phone app's update/Updater.kt), for app/js/update.js:
     check(channel) starts a look ('alpha', 'beta' or 'release': which releases count), state() says where it is ({ state, version, pre, size, progress, error }), install()
     hands the release to Android's installer.  null off Android or with an app that hasn't it. */
  var updates = A && A.updateState ? {
    // An app from before update channels has only checkUpdate(), which follows the build it is.
    check: function (ch) { try { if (ch && A.checkUpdateOn) A.checkUpdateOn(ch); else A.checkUpdate(); } catch (e) {} },
    state: function () { try { return JSON.parse(A.updateState()) || {}; } catch (e) { return {}; } },
    install: function () { A.installUpdate(); }
  } : null;

  /* What the box asked TiviBro to open when it started it (a tivibro:// link from another app or a launcher, see
     docs/LAUNCH-API.md), once; '' when nothing.  Links that come while TiviBro is open go straight to Launch. */
  function launchUri() {
    if (!A || !A.launchUri) return '';
    try { return String(A.launchUri() || ''); } catch (e) { return ''; }
  }

  /* The reminders to the Android app (android/tv Reminders.kt), which keeps them as alarms while TiviBro is away:
     what app/js/remind.js sends the helper on webOS ({ pid, before, close, list }).  False off Android. */
  function reminders(p) {
    if (!A || !A.setReminders) return false;
    try { A.setReminders(JSON.stringify(p)); return true; } catch (e) { return false; }
  }

  // The screen kept on (true) or let go to the box's screensaver (false): app/js/awake.js on a box.
  // A phone app button: wake the box out of its own screensaver.  True when it was showing (the press is used up).
  function wakeScreen() {
    if (!A || !A.wakeScreen) return false;
    try { return !!A.wakeScreen(); } catch (e) { return false; }
  }
  function keepAwake(on) {
    if (!A || !A.keepAwake) return;
    try { A.keepAwake(!!on); } catch (e) {}
  }

  /* The box's own player (android/tv BoxPlayer.kt), for app/js/boxvideo.js: open(url, opts JSON), play, pause,
     seek(s), rate(r), stop, audio(id), text(id or '' for none), rect(x, y, w, h, pageWidth), state() JSON, caps() JSON (the sounds it plays).  null off a box or with an app
     that hasn't it. */
  /* stop() lets go quietly: the box's app may be closing (after picture in picture, issue #439), when the bridge
     throws "Error invoking boxStop". */
  var box = A && A.boxOpen ? {
    open: function (u, o) { A.boxOpen(u, o); }, play: function () { A.boxPlay(); }, pause: function () { A.boxPause(); },
    seek: function (s) { A.boxSeek(s); }, rate: function (r) { A.boxRate(r); }, stop: function () { try { A.boxStop(); } catch (e) {} },
    volume: function (v) { if (A.boxVolume) A.boxVolume(+v); },     // 0 to 1, below the box's own volume (a channel's offset)
    audio: function (id) { A.boxAudio(String(id)); }, text: function (id) { if (A.boxText) A.boxText(String(id || '')); }, rect: function (x, y, w, h, pw) { A.boxRect(x, y, w, h, pw); },
    state: function () { try { return A.boxState(); } catch (e) { return '{}'; } },
    caps: function () { try { return A.boxCaps ? A.boxCaps() : '{}'; } catch (e) { return '{}'; } },
    // Multiview's other boxes as videos of their own: tile(id, url, opts JSON), tileRect, tileStop, tileState JSON.
    tiles: !!A.boxTileOpen, tile: function (id, u, o) { A.boxTileOpen(String(id), u, o || '{}'); },
    tileRect: function (id, x, y, w, h, pw) { A.boxTileRect(String(id), x, y, w, h, pw); }, tileStop: function (id) { A.boxTileStop(String(id)); },
    tileState: function (id) { try { return A.boxTileState(String(id)); } catch (e) { return '{}'; } },
    // Multiview's sound from another box: a tile's sound on or off, the main video's sound off or back.
    tileSound: function (id, on) { if (A.boxTileSound) A.boxTileSound(String(id), !!on); }, sound: function (on) { if (A.boxSound) A.boxSound(!!on); }
  } : null;

  /* Picture in picture (android/tv TvActivity.pip): can() the box does it at all; ready(on, auto) full screen playback
     is on now and whether Home may shrink it; now() shrinks it at once.  null off a box or with an app that hasn't it. */
  var pip = A && A.pipCan ? {
    can: function () { try { return !!A.pipCan(); } catch (e) { return false; } },
    ready: function (on, auto) { try { A.pipReady(!!on, !!auto); } catch (e) {} },
    now: function () { try { A.pip(); } catch (e) {} },
    // Home may shrink the picture by itself (false in the Google Play build, TvActivity.pipAutoAllowed; an older box app: true).
    autoCan: function () { try { return A.pipAutoCan ? !!A.pipAutoCan() : true; } catch (e) { return true; } },
    // What plays, named on the small window (Android 13 and newer).
    info: function (title, sub) { try { if (A.pipInfo) A.pipInfo(String(title || ''), String(sub || '')); } catch (e) {} }
  } : null;
  /* Another video player on the box (TvActivity.Bridge.openExternal): the stream, its title and where a movie was (ms).
     False when there is no other player.  null off a box or with an app that hasn't it. */
  var external = A && A.openExternal ? function (url, title, posMs) {
    try { return !!A.openExternal(String(url), String(title || ''), '', +posMs || 0); } catch (e) { return false; }
  } : null;

  /* The box's home screen rows (android/tv HomeRows.kt), for boxapp.js: can() the box has them (Android TV and Google
     TV; not Fire TV), set(json) what they show now.  null off a box or with an app that hasn't them. */
  var home = A && A.homeCan ? {
    can: function () { try { return !!A.homeCan(); } catch (e) { return false; } },
    set: function (j) { try { A.setHomeRows(String(j)); } catch (e) {} }
  } : null;

  // The remotes connected to the box and which buttons each has (TvActivity.Bridge.remotes, keymap.js).  null off a box.
  var remotes = A && A.remotes ? function () { try { return JSON.parse(A.remotes()); } catch (e) { return null; } } : null;

  /* Listen on the phone from a box (android/tv ListenTap): listen(true) waits for the phone and gives { port, token },
     listen(false) lets it go and the box's sound comes back; { error } when it couldn't.  null off a box or with an
     app that hasn't it. */
  // Is a phone listening now (ListenTap.on)?  The tivibro-listen event says when it changes.
  var listening = A && A.listening ? function () { try { return !!A.listening(); } catch (e) { return false; } } : null;
  var listen = A && A.listen ? function (on) { try { return JSON.parse(A.listen(!!on)); } catch (e) { return { error: e.message }; } } : null;

  // A file from the box's own file picker (TvActivity.pickFile): the answer comes as the tivibro-picked event.  null off a box.
  var pickFile = A && A.pickFile ? function () { try { A.pickFile(); } catch (e) {} } : null;

  /* Trailers on a box (ytapp.js): the YouTube apps installed ([{ id, title }]) and one video played in one of them
     (pkg '' for the box's own choice), false when that app isn't there.  null off a box, or a box app before them. */
  var ytApps = A && A.youtubeApps ? function () { try { return JSON.parse(A.youtubeApps()) || []; } catch (e) { return []; } } : null;
  var ytOpen = A && A.openYouTube ? function (id, pkg) { try { return !!A.openYouTube(String(id), String(pkg || '')); } catch (e) { return false; } } : null;

  // The box's storage settings (TvActivity.Bridge.openStorage), where Android formats drives: false if none opened.  null off a box.
  var storage = A && A.openStorage ? function () { try { return !!A.openStorage(); } catch (e) { return false; } } : null;

  /* Android's WebView draws a video element with no picture as a big grey play button (seen on the Shield: a stopped
     channel left it full screen, where webOS shows black).  Every video element gets a see-through poster instead,
     those on the page now and those made later. */
  var CLEAR = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  function noPlayButton(v) { if (v && v.tagName === 'VIDEO' && !v.getAttribute('poster')) v.setAttribute('poster', CLEAR); }
  if (A && typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
    var seeVideos = function () {
      Array.prototype.forEach.call(document.querySelectorAll('video'), noPlayButton);
      new MutationObserver(function (ms) {
        ms.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes || [], function (n) { noPlayButton(n); if (n.querySelectorAll) Array.prototype.forEach.call(n.querySelectorAll('video'), noPlayButton); }); });
      }).observe(document.documentElement, { childList: true, subtree: true });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', seeVideos); else seeVideos();
  }

  return {
    android: !!A, updates: updates, launchUri: launchUri, reminders: reminders, keepAwake: keepAwake, wakeScreen: wakeScreen, box: box,
    webos: typeof PalmServiceBridge !== 'undefined',
    device: device, name: name, exit: exit, sinceOpen: sinceOpen, keptList: keptList, updatedAt: updatedAt, permAskedAt: permAskedAt, overlay: overlay, askOverlay: askOverlay, setBootOpen: setBootOpen, keyboard: keyboard, canListen: canListen, listen: listen, onVoice: onVoice, heard: heard,
    pip: pip, external: external, home: home, pickFile: pickFile, storage: storage, remotes: remotes, listen: listen, listening: listening, ytApps: ytApps, ytOpen: ytOpen
  };
})();
