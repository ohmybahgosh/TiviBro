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

  return {
    android: !!A,
    webos: typeof PalmServiceBridge !== 'undefined',
    device: device, name: name, exit: exit
  };
})();
