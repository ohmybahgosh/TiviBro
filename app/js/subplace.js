/* Where a subtitle line goes: the bottom, or the top of the picture, as streaming apps do when words are already
   on screen.  Nothing looks at the picture; two cheap signs say so:
     1. The subtitle file itself.  Whoever made it moved the lines that would cover on-screen words: an SRT's
        {\an8} (also \an7 and \an9), an ASS line's \an7-9 or old-style \a5-7, a WebVTT line's "line:0" or a low
        "line:10%".  The parsers (subs.js, mkvsubs.js) keep that as TOP at the start of the line's text.
     2. The intro and the credits (Plex's markers, a file's chapters or the skip databases, skipper.js): where
        titles and names are on screen, so every line goes to the top there.
   A line's text never shows TOP: cue() takes it off and marks the cue (line 0, for the TV's own drawing too), and
   show() draws the top lines in a second box above the picture.  Blu-ray picture subtitles keep the place the
   disc gave them.  Plain ES5 for webOS 4. */
var SubPlace = (function () {
  'use strict';
  var TOP = '\u0002';
  // An ASS or SRT override block asking for the top: \an7, \an8, \an9, or the old \a5, \a6, \a7.
  var TOP_TAG = /\{[^}]*\\(?:an[789]|a[567])(?![0-9])[^}]*\}/;

  function fromTags(raw) { return TOP_TAG.test(String(raw || '')); }
  /* A WebVTT timing line's "line:" setting: a line number from the top (0 to 5) or a percentage under 40.  Negative
     numbers count from the bottom. */
  function fromVtt(timing) {
    var m = /\bline:\s*(-?\d+(?:\.\d+)?)(%)?/.exec(String(timing || ''));
    if (!m) return false;
    var n = parseFloat(m[1]);
    return m[2] ? n < 40 : n >= 0 && n <= 5;
  }
  function is(text) { return typeof text === 'string' && text.charAt(0) === TOP; }
  function strip(text) { return is(text) ? text.slice(1) : text; }
  function mark(text, top) { return top && text && !is(text) ? TOP + text : text; }
  // A cue for a text track: TOP off its text, and the cue marked to stay at the top.
  function cue(s, e, text) {
    var q = new VTTCue(s, e, strip(text));
    if (is(text)) { q._top = true; try { q.line = 0; } catch (x) {} }
    return q;
  }
  // A cue's text as a line for show(): TOP back on when the cue was marked.
  function lineOf(c) { return c && c._top ? mark(String(c.text || ''), true) : String(c && c.text || ''); }
  // In the intro or the credits now (skipper.js), where every line goes to the top.
  function lifted() { return typeof Skipper !== 'undefined' && Skipper.zone ? !!Skipper.zone() : false; }

  /* Draws [lines] in box (the bottom one) and the top ones in a second box beside it (made once, class "sub-top"),
     each redrawn only when its words change. */
  function show(box, lines) {
    var up = lifted(), top = [], bottom = [];
    (lines || []).forEach(function (l) { if (!l) return; if (up || is(l)) top.push(strip(l)); else bottom.push(l); });
    var tb = box._top;
    if (top.length && !tb && box.parentNode) { tb = box._top = document.createElement('div'); tb.className = box.className + ' sub-top'; }
    if (tb && box.parentNode && tb.parentNode !== box.parentNode) box.parentNode.appendChild(tb);
    put(box, bottom.join('\n'));
    if (tb) put(tb, top.join('\n'));
  }
  function put(el, text) {
    if (el._subText === text) return;
    el._subText = text;
    if (typeof U !== 'undefined' && U.lines) U.lines(el, text); else el.textContent = text;
    el.style.display = text ? '' : 'none';
  }

  return { TOP: TOP, fromTags: fromTags, fromVtt: fromVtt, is: is, strip: strip, mark: mark, cue: cue, lineOf: lineOf, lifted: lifted, show: show };
})();
if (typeof module !== 'undefined') module.exports = SubPlace;
