/* A search box that stays on the screen: the words typed, an on-screen keyboard under them, and suggestions under
   that, in a column on the left while the results fill in on the right as you type (as Plex's own TV app does).
   Used by the Plex and Jellyfin tabs' Search (plexview.js) and Search settings (settings.js).  It draws itself and answers the remote while it has
   the focus; the screen it sits on decides what the words find and where the focus goes when it leaves.

   SearchPad.make(o): o.T (words), o.typed(text) after every change, o.picked(s) on OK on a suggestion,
   o.keyboard() for the TV's own keyboard (and its voice search), o.voice() for a box's voice search (a Speak key),
   o.keyLabel the keyboard key's words, o.clicked() before a key clicked with the Magic Remote is pressed (without it
   the keys take no clicks).  Returns { el, key, paint, setText, text, suggest }.
   key(a): true when used, or 'up' | 'left' | 'right' | 'back' when the focus should leave the box that way.
   Keys: a to z and digits in a grid of six, then Space, Delete (Hold OK on it: clear) and the TV keyboard.
   Chromium 53-compatible. */
var SearchPad = (function () {
  'use strict';
  var GRID = ['abcdef', 'ghijkl', 'mnopqr', 'stuvwx', 'yz1234', '567890'], COLS = 6, LAST = GRID.length;   // LAST: the row of wide keys
  var SUGGEST_MAX = 6;
  var MIC = '<svg class="sp-mic" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  /* The suggestion's words with the part that matches what's typed marked (the start of any word in it). */
  function marked(t, typed) {
    var s = String(t || ''), q = String(typed || '').trim().toLowerCase();
    if (!q) return esc(s);
    var low = s.toLowerCase(), at = -1, from = 0;
    while ((from = low.indexOf(q, from)) >= 0) { if (!from || /[^a-z0-9]/i.test(low.charAt(from - 1))) { at = from; break; } from++; }
    if (at < 0) return esc(s);
    return esc(s.slice(0, at)) + '<b class="sp-m">' + esc(s.slice(at, at + q.length)) + '</b>' + esc(s.slice(at + q.length));
  }

  /* One box: its element (keys and suggestions drawn once, the focus painted on them) and what it answers to. */
  function make(o) {
    var T = o.T || function (s) { return s; };
    var el = document.createElement('div'), text = '', sugs = [], r = 0, c = 0, focus = false;
    /* The wide keys under the letters: Space, Delete, then Speak (o.voice: a box's speech recogniser) and the TV's
       keyboard.  Without o.voice the keyboard key says Speak or type (o.keyLabel): on an LG TV its keyboard has a
       mic, and the remote's mic button types into it. */
    var WIDE = o.voice ? ['space', 'delete', 'voice', 'keyboard'] : ['space', 'delete', 'keyboard'];
    var LABEL = { space: esc(T('Space')), delete: esc(T('Delete')), voice: MIC + esc(T('Speak')), keyboard: (o.voice ? '' : MIC) + esc(T(o.keyLabel || 'TV keyboard')) };
    el.className = 'searchpad';
    el.innerHTML = '<div class="sp-field"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><span class="sp-text"></span><i class="sp-cur"></i></div>' +
      '<div class="sp-keys">' + GRID.map(function (row, ri) { return row.split('').map(function (ch, ci) { return '<div class="sp-k" data-r="' + ri + '" data-c="' + ci + '">' + ch + '</div>'; }).join(''); }).join('') +
      WIDE.map(function (w, i) { return '<div class="sp-k sp-w sp-w' + WIDE.length + '" data-r="' + LAST + '" data-w="' + i + '">' + LABEL[w] + '</div>'; }).join('') + '</div>' +
      '<div class="sp-head hidden">' + esc(T('Suggestions')) + '</div><div class="sp-sugs"></div>';
    var fieldEl = el.querySelector('.sp-text'), keysEl = el.querySelector('.sp-keys'), headEl = el.querySelector('.sp-head'), sugsEl = el.querySelector('.sp-sugs');

    // Which wide key a column is under (three or four keys across the six columns), and the column a wide key starts at.
    function wideAt(col) { return Math.min(WIDE.length - 1, Math.floor(col * WIDE.length / COLS)); }
    function colOf(w) { return Math.ceil(w * COLS / WIDE.length); }
    /* The focus drawn: the key or the suggestion it's on, only while the box has the focus. */
    function paint(has) {
      if (has != null) focus = !!has;
      el.classList.toggle('focus', focus);
      fieldEl.textContent = text;
      var old = el.querySelectorAll('.sel');
      for (var i = 0; i < old.length; i++) old[i].classList.remove('sel');
      if (!focus) return;
      if (r <= LAST) { var k = keysEl.querySelector(r === LAST ? '[data-r="' + r + '"][data-w="' + wideAt(c) + '"]' : '[data-r="' + r + '"][data-c="' + c + '"]'); if (k) k.classList.add('sel'); }
      else if (sugsEl.children[r - LAST - 1]) sugsEl.children[r - LAST - 1].classList.add('sel');
    }
    function changed() { paint(); if (o.typed) o.typed(text); }
    // What a key does: a letter or digit typed, Space (never two, never first), Delete, or the TV's keyboard.
    function press() {
      if (r < LAST) { text += GRID[r].charAt(c); return changed(); }
      var w = WIDE[wideAt(c)];
      if (w === 'space') { if (text && !/ $/.test(text)) { text += ' '; changed(); } }
      else if (w === 'delete') { if (text) { text = text.slice(0, -1); changed(); } }
      else if (w === 'voice') o.voice();
      else if (o.keyboard) o.keyboard();
    }
    /* The remote while the box has the focus: around the keys, down into the suggestions, out at the edges. */
    function key(a) {
      var inSug = r > LAST;
      if (a === 'back') return 'back';
      if (a === 'up') { if (r === 0) return 'up'; r--; if (r === LAST) c = colOf(wideAt(c)); paint(); return true; }
      if (a === 'down') { if (r < LAST + sugs.length) { r++; paint(); } return true; }
      if (a === 'left') {
        if (inSug) return 'left';
        if (r === LAST) { if (wideAt(c) === 0) return 'left'; c = colOf(wideAt(c) - 1); } else { if (c === 0) return 'left'; c--; }
        paint(); return true;
      }
      if (a === 'right') {
        if (inSug) return 'right';
        if (r === LAST) { if (wideAt(c) === WIDE.length - 1) return 'right'; c = colOf(wideAt(c) + 1); } else { if (c === COLS - 1) return 'right'; c++; }
        paint(); return true;
      }
      if (a === 'ok') { if (inSug) { if (o.picked) o.picked(sugs[r - LAST - 1]); } else press(); return true; }
      // Hold OK on Delete clears it all.
      if (a === 'hold' && r === LAST && WIDE[wideAt(c)] === 'delete') { if (text) { text = ''; changed(); } return true; }
      return true;
    }
    /* The suggestions: [{ t, sub }], at most six.  Fewer than before with the focus on one gone: up to the last. */
    function suggest(list) {
      sugs = (list || []).slice(0, SUGGEST_MAX);
      headEl.classList.toggle('hidden', !sugs.length);
      sugsEl.innerHTML = sugs.map(function (s) {
        return '<div class="sp-s"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><span class="sp-t">' + marked(s.t, text) + '</span>' + (s.sub ? '<small>' + esc(s.sub) + '</small>' : '') + '</div>';
      }).join('');
      if (r > LAST + sugs.length) r = LAST + sugs.length;
      paint();
    }
    if (o.clicked) keysEl.addEventListener('click', function (e) {
      var k = e.target.closest('.sp-k');
      if (!k) return;
      r = +k.getAttribute('data-r'); c = r === LAST ? colOf(+k.getAttribute('data-w')) : +k.getAttribute('data-c');
      o.clicked(); press();
    });
    // Words put in from outside (the TV's keyboard, a suggestion picked): no typed() call, the screen searches itself.
    function setText(t) { text = String(t || ''); paint(); }
    // Where the focus goes coming in from the right: the row of keys beside, or the suggestions when it was there.
    function enter(fromRight) { if (fromRight && r < LAST) c = COLS - 1; else if (fromRight && r === LAST) c = colOf(WIDE.length - 1); paint(true); }
    return { el: el, key: key, paint: paint, enter: enter, setText: setText, suggest: suggest, text: function () { return text; } };
  }
  return { make: make, _test: { marked: marked, GRID: GRID } };
})();
