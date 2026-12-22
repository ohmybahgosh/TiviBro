/* Trailers on an LG TV: which app plays a YouTube video.  LG's own YouTube app (youtube.leanback.v4) is not on
   every TV: some people use a YouTube app installed beside it (the ad-free homebrew forks, each with its own app id),
   and trailers then said "The TV's YouTube app didn't open" (bl4xor2, discussion #36).  Settings > Movies and shows >
   Trailers open in picks one; Automatic tries LG's app, then any installed app named YouTube.  Each of them takes the
   video as the contentTarget launch parameter, as LG's does.
     YtApp.open(videoId)     plays it in the chosen app, or the next one that opens
     YtApp.apps()            [{ id, title }] the YouTube apps installed (known after the first look; LG's first)
     YtApp.look(cb)          looks again (listApps), cb(apps) */
var YtApp = (function () {
  'use strict';
  var LG = 'youtube.leanback.v4';
  var found = null;                          // the installed YouTube apps, once looked for

  // One call to a webOS service, its answer (or { returnValue: false }) to cb.
  function call(uri, params, cb) {
    try {
      var b = new PalmServiceBridge();
      b.onservicecallback = function (msg) { var r = {}; try { r = JSON.parse(msg); } catch (e) {} if (cb) cb(r); };
      b.call(uri, JSON.stringify(params || {}));
    } catch (e) { if (cb) cb({ returnValue: false, errorText: e.message }); }
  }
  // The installed apps whose id or title says YouTube, LG's own first.  None when the TV doesn't answer.
  function look(cb) {
    if (typeof PalmServiceBridge === 'undefined') { found = []; if (cb) cb(found); return; }
    call('luna://com.webos.applicationManager/listApps', {}, function (r) {
      var list = (r && r.apps) || [];
      found = list.filter(function (a) { return a && a.id && /youtube/i.test(a.id + ' ' + (a.title || '')) && a.visible !== false; })
        .map(function (a) { return { id: String(a.id), title: String(a.title || a.id) }; })
        .sort(function (a, b) { return (a.id === LG ? 0 : 1) - (b.id === LG ? 0 : 1) || a.title.localeCompare(b.title); });
      if (cb) cb(found);
    });
  }
  function apps() { return found || []; }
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
    if (!found) look(function () { go(order(), 0); }); else go(order(), 0);
  }
  return { open: open, apps: apps, look: look, chosen: chosen, LG: LG, _test: { order: order } };
})();
