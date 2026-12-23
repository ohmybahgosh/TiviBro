/* Trailers on an LG TV: which app plays a YouTube video.  LG's own YouTube app (youtube.leanback.v4) is not on
   every TV: some people use a YouTube app installed beside it (the ad-free homebrew forks, each with its own app id),
   and trailers then said "The TV's YouTube app didn't open" (bl4xor2, discussion #36).  Settings > Movies and shows >
   Trailers open in picks one; Automatic tries LG's app, then any installed app named YouTube.  Each of them is given
   the video as the contentTarget launch parameter, as LG's takes it (an app that reads no video from it, such as
   Bolli YouTube, opens on its own home screen).
     YtApp.open(videoId)     plays it in the chosen app, or the next one that opens
     YtApp.apps()            [{ id, title }] the YouTube apps installed (known after the first look; LG's first)
     YtApp.look(cb)          looks again (listApps), cb(apps) */
var YtApp = (function () {
  'use strict';
  var LG = 'youtube.leanback.v4';
  var found = null;                          // the installed YouTube apps, once looked for
  /* YouTube apps known by id, tried after the ones found.  The look often finds nothing: webOS refuses listApps and
     getAppInfo to a web app, and the helper runs in developer mode's jail, which can't read the other apps' folders
     (on the C2 it found not even LG's, #510).  Launching one that isn't installed answers "not exist" at once, so
     trying a known id costs nothing.  Bolli YouTube takes contentTarget like LG's since its 0.1.406. */
  var KNOWN = [{ id: 'org.bolli.youtube', title: 'Bolli YouTube' }];

  // One call to a webOS service, its answer (or { returnValue: false }) to cb.
  function call(uri, params, cb) {
    try {
      var b = new PalmServiceBridge();
      b.onservicecallback = function (msg) { var r = {}; try { r = JSON.parse(msg); } catch (e) {} if (cb) cb(r); };
      b.call(uri, JSON.stringify(params || {}));
    } catch (e) { if (cb) cb({ returnValue: false, errorText: e.message }); }
  }
  /* The installed apps whose id or title says YouTube, LG's own first.  webOS refuses listApps to a web app on most
     TVs ("Denied method call", discussion #500: Bolli YouTube was never listed), so the helper's list of the apps'
     own appinfo files (service/ytapps.js) is asked too, and the two are put together.  None when neither answers. */
  function look(cb) {
    var got = [], left = 2;
    function add(list) {
      (list || []).forEach(function (a) {
        if (!a || !a.id || a.visible === false || !/youtube/i.test(a.id + ' ' + (a.title || ''))) return;
        if (got.some(function (g) { return g.id === String(a.id); })) return;
        got.push({ id: String(a.id), title: String(a.title || a.id) });
      });
    }
    function done() {
      if (--left) return;
      found = got.sort(function (a, b) { return (a.id === LG ? 0 : 1) - (b.id === LG ? 0 : 1) || a.title.localeCompare(b.title); });
      if (typeof Log !== 'undefined') Log.info('trailer', 'YouTube apps on the TV: ' + (found.map(function (a) { return a.id; }).join(', ') || 'none found'));
      if (cb) cb(found);
    }
    // An Android box: Android lists the apps that open a YouTube link.
    if (typeof Platform !== 'undefined' && Platform.ytApps) { left = 1; add(Platform.ytApps()); return done(); }
    if (typeof PalmServiceBridge === 'undefined') done();
    else call('luna://com.webos.applicationManager/listApps', {}, function (r) { add(r && r.apps); done(); });
    if (typeof Net === 'undefined' || !Net.ctlFetch || !Net.port) return done();
    Net.ctlFetch('http://127.0.0.1:' + Net.port + '/apps/youtube', { cache: 'no-store' })
      .then(function (res) { return res.ok ? res.json() : {}; })
      .then(function (j) { add(j && j.apps); done(); }, function () { done(); });
  }
  // The ones found, then the known ones (on an LG TV; a box lists every app that opens a YouTube link).
  function apps() {
    var l = (found || []).slice();
    if (typeof Platform === 'undefined' || !Platform.ytApps) KNOWN.forEach(function (k) { if (!l.some(function (a) { return a.id === k.id; })) l.push(k); });
    return l;
  }
  function chosen() { var s = typeof Store !== 'undefined' && Store.settings; return (s && s.trailerApp) || 'auto'; }
  // The apps to try, in order: the one picked, else LG's and then the others installed.
  function order() {
    var pick = chosen(), ids = [];
    if (pick !== 'auto') ids.push(pick);
    ids.push(LG);
    apps().forEach(function (a) { if (ids.indexOf(a.id) < 0) ids.push(a.id); });
    return ids;
  }
  /* Plays the video: the first app in order() that opens.  An app that isn't there answers returnValue false at once,
     so the next is tried; when none opens, the toast says so. */
  function open(id) {
    // An Android box: the app picked, else Bolli YouTube or the box's own choice for a YouTube link.
    if (typeof Platform !== 'undefined' && Platform.ytOpen) {
      var pick = chosen();
      if ((pick !== 'auto' && Platform.ytOpen(id, pick)) || Platform.ytOpen(id, '')) { Log.info('trailer', 'Trailer ' + id + ' in ' + (pick !== 'auto' ? pick : 'the box\'s YouTube app')); return; }
      U.toast('The TV\'s YouTube app didn\'t open'); return;
    }
    function go(ids, i) {
      if (i >= ids.length) { U.toast('The TV\'s YouTube app didn\'t open'); return; }
      call('luna://com.webos.applicationManager/launch', { id: ids[i], params: { contentTarget: 'https://www.youtube.com/tv?v=' + id } }, function (r) {
        if (r.returnValue === false) {
          Log.warn('trailer', ids[i] + ' did not open: ' + (r.errorText || r.errorCode || 'no answer'));
          return go(ids, i + 1);
        }
        Log.info('trailer', 'Trailer ' + id + ' in ' + ids[i]);
      });
    }
    // Not looked for yet: look first, so Automatic knows the other apps when LG's isn't there.
    /* Looked at again when nothing was found: Settings may have asked before the helper was up, and the empty answer
       stood, so only LG's app was ever tried (#510, Bolli YouTube on a webOS 6 TV). */
    if (!found || !found.length) look(function () { go(order(), 0); }); else go(order(), 0);
  }
  return { open: open, apps: apps, look: look, chosen: chosen, LG: LG, _test: { order: order } };
})();
