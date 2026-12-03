/* A picker of big cards over the screen: Settings > Servers and storage's "Add a server or storage" (Plex, Jellyfin,
   a media server, a share, WebDAV, Dropbox, Google Drive) and the step after it (a Jellyfin server found on your
   network, or one typed in).  Each card has a name, a line on what it is and a line on how it's added; the one
   with the remote's focus is lit.  ◀ ▶ ▲ ▼ move from card to card by where they are on the screen, OK picks
   (the picker closes first), Back closes.  The pointer works too.
   AddPick.open({ title, sub, sections: [{ head, color, cols, cards: [{ name, line, how, mark, tint, run }] }], foot }):
   the texts come in translated (the caller's T()); mark is a letter on a coloured square (tint).
   Plain ES5 for the old Chromium on webOS: no grid or flex gap (margins instead). */
var AddPick = (function () {
  'use strict';
  var el = null, cards = [], at = 0, prevKeys = null, onClose = null;

  // One card: its mark and name on a line, then what it is and how it's added.
  function card(c, cols) {
    var d = U.el('div', 'ap-card ap-c' + cols);
    var top = U.el('div', 'ap-top');
    if (c.mark) { var m = U.el('span', 'ap-mark', c.mark); if (c.tint) m.style.background = c.tint; top.appendChild(m); }
    top.appendChild(U.el('b', '', c.name));
    d.appendChild(top);
    if (c.line) d.appendChild(U.el('span', 'ap-line', c.line));
    if (c.how) d.appendChild(U.el('em', 'ap-how', c.how));
    return d;
  }
  // Draws the picker: its title, each section's heading and cards, and the keys along the bottom.
  function draw(o) {
    el = U.el('div', 'addpick');
    var box = U.el('div', 'ap-box');
    box.appendChild(U.el('div', 'ap-title', o.title || ''));
    if (o.sub) box.appendChild(U.el('div', 'ap-sub', o.sub));
    cards = [];
    (o.sections || []).forEach(function (s) {
      if (!s.cards || !s.cards.length) return;
      var h = U.el('div', 'ap-head', s.head || ''); if (s.color) h.style.color = s.color; box.appendChild(h);
      var row = U.el('div', 'ap-row');
      s.cards.forEach(function (c) {
        var d = card(c, s.cols || 3), n = cards.length;
        d.addEventListener('click', function () { at = n; pick(); });
        d.addEventListener('mousemove', function () { if (at !== n) { at = n; paint(); } });
        row.appendChild(d); cards.push({ el: d, run: c.run });
      });
      box.appendChild(row);
    });
    if (o.foot) box.appendChild(U.el('div', 'ap-foot', o.foot));
    el.appendChild(box);
    document.body.appendChild(el);
  }
  function paint() { cards.forEach(function (c, i) { c.el.classList.toggle('focus', i === at); }); }
  /* The next card in a direction: on the same line the nearest one that way, else on the nearest line above or
     below, the card closest in from the left. */
  function move(a) {
    var me = cards[at].el.getBoundingClientRect(), best = -1, bestD = Infinity;
    cards.forEach(function (c, i) {
      if (i === at) return;
      var r = c.el.getBoundingClientRect(), same = Math.abs(r.top - me.top) < 12, d;
      if (a === 'left' || a === 'right') { if (!same || (a === 'left' ? r.left >= me.left : r.left <= me.left)) return; d = Math.abs(r.left - me.left); }
      else { if (same || (a === 'up' ? r.top >= me.top : r.top <= me.top)) return; d = Math.abs(r.top - me.top) * 4 + Math.abs(r.left - me.left); }
      if (d < bestD) { bestD = d; best = i; }
    });
    if (best >= 0) { at = best; paint(); }
  }
  function pick() { var c = cards[at]; close(true); if (c && c.run) c.run(); }
  function keys(a) {
    if (a === 'left' || a === 'right' || a === 'up' || a === 'down') move(a);
    else if (a === 'ok') pick();
    else if (a === 'back') close();
    return true;
  }
  // Opens a picker; the remote is its own until it closes.  o.at: the card focused first (0).
  function open(o) {
    close(true);
    draw(o || {});
    if (!cards.length) { close(); return; }
    at = Math.max(0, Math.min(cards.length - 1, +(o.at || 0)));
    onClose = o.onClose || null;
    paint();
    prevKeys = UI.handler || null;
    UI.setHandler(keys);
  }
  // Closes it and gives the remote back (quiet: opening another straight away, so no onClose).
  function close(quiet) {
    if (!el) return;
    el.remove(); el = null; cards = [];
    if (prevKeys) UI.setHandler(prevKeys);
    prevKeys = null;
    var f = onClose; onClose = null;
    if (!quiet && f) f();
  }
  return { open: open, close: close, get isOpen() { return !!el; } };
})();
