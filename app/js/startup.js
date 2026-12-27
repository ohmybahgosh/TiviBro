/* How long a start took, for the log and problem reports: one line once the first screen is drawn, such as
     First screen 2810 ms after opening: page 620, scripts 1900, channel list 2300; helper 2950
   Each number is the time since TiviBro was opened.  On an Android box that is when the app was opened (platform.js
   sinceOpen), so making the WebView counts too; elsewhere it is when the page started loading.  Loaded among the first
   scripts, so "page" is when the page began to run. */
var Startup = (function () {
  'use strict';
  var now = function () { return typeof performance !== 'undefined' && performance.now ? performance.now() : 0; };
  var before = 0, at = {}, said = false;       // before: ms between opening and the page's own clock starting
  try { var o = typeof Platform !== 'undefined' && Platform.sinceOpen ? Platform.sinceOpen() : 0; if (o > 0 && o < 600000) before = Math.max(0, o - now()); } catch (e) {}
  function mark(what) { if (at[what] == null) at[what] = Math.round(before + now()); }
  mark('page');
  // Said once both the first screen and the helper's answer (or that none came) are known.
  function say() {
    if (said || at.screen == null || at.helper == null) return;
    said = true;
    Log.info('app', 'First screen ' + at.screen + ' ms after opening: page ' + at.page + ', scripts ' + at.scripts + ', channel list ' + at.list + '; helper ' + at.helper);
  }
  // The first screen: counted once the browser has drawn it.
  function screen() {
    if (at.screen != null || typeof requestAnimationFrame === 'undefined') return;
    requestAnimationFrame(function () { setTimeout(function () { mark('screen'); say(); }, 0); });
  }
  return { mark: mark, screen: screen, helper: function () { mark('helper'); say(); }, get at() { return at; } };
})();
