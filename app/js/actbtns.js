/* The buttons on a title's page (Plex, Jellyfin, My media): one big Play (or Resume, with where and how long is left
   and a bar of how far you are), then round icon buttons, each with its name under it.  Watched, Watchlist and
   Favorites light up when on.  ActBtns.html(list, at, focused) draws them; a page toggles 'sel' on the children
   as the focus moves (the order is the list's).  A button: { label, sub, icon, main, on, bar }.  Icons are drawn
   as SVG from ICONS (a 24 x 24 box, centred in the circle by flex), coloured by the theme (currentColor).
   Chromium 53-compatible. */
var ActBtns = (function () {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  // Each icon's drawing, stroked (s) or filled (f), on a 24 x 24 grid with its weight in the middle.
  var ICONS = {
    play: 'f:M8 5.5v13l10.5-6.5z',
    restart: 's:M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4',
    trailer: 's:M4 6.5h16v11H4zM10 9.5v5l4.2-2.5z',
    check: 's:M5 12.5l4.5 4.5L19 7.5',
    plus: 's:M12 5v14M5 12h14',
    shuffle: 's:M4 7h3.5c4.5 0 4.5 10 9 10H20M4 17h3.5c1.6 0 2.6-1.3 3.4-3M13.1 10c.8-1.7 1.8-3 3.4-3H20M17.5 4.5L20 7l-2.5 2.5M17.5 14.5L20 17l-2.5 2.5',
    list: 's:M8.5 7H19M8.5 12H19M8.5 17H19M5 7h.01M5 12h.01M5 17h.01',
    subs: 's:M4 6h16v10.5H9.5L6 19.5v-3H4zM7.5 10.5h4M13.5 10.5h3M7.5 13.5h2M11.5 13.5h5',
    more: 'f:M5 10.2a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 1 0 0-3.6M12 10.2a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 1 0 0-3.6M19 10.2a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 1 0 0-3.6',
    heart: 's:M12 19.5s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.5c0 5.4-7.5 10-7.5 10z',
    copies: 's:M8 8h11v11H8zM5 16V5h11',
    stack: 's:M4 8.5l8-4 8 4-8 4zM4 12.5l8 4 8-4M4 16.5l8 4 8-4'
  };
  // An icon as SVG: the strokes round-ended, so a check or an arrow sits centred at any size.
  function icon(name) {
    var d = ICONS[name] || ICONS.more, fill = d.charAt(0) === 'f';
    return '<svg class="ab-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d.slice(2) + '" ' +
      (fill ? 'fill="currentColor" stroke="none"' : 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"') + '/></svg>';
  }
  /* The buttons' markup.  at: the focused one; focused: whether the buttons have the focus at all (the ring shows
     only then).  The big button has its triangle, its words and, when part-way, the bar along its foot. */
  function html(list, at, focused) {
    return (list || []).map(function (b, i) {
      var sel = focused && i === at ? ' sel' : '';
      if (b.main) {
        return '<div class="ab-main' + sel + '"><span class="ab-play">' + icon(b.icon || 'play') + '</span><span class="ab-words"><span class="ab-label">' + esc(b.label) + '</span>' +
          (b.sub || b.small ? '<span class="ab-sub">' + esc(b.sub || '') + (b.small ? '<small class="ab-small">' + esc(b.small) + '</small>' : '') + '</span>' : '') + '</span>' +
          (b.bar ? '<span class="ab-bar"><i style="width:' + Math.max(2, Math.min(100, b.bar)) + '%"></i></span>' : '') + '</div>';
      }
      return '<div class="ab-ic' + sel + (b.on ? ' on' : '') + '"><span class="ab-circle">' + icon(b.icon) + '</span><span class="ab-name">' + esc(b.label) + '</span></div>';
    }).join('');
  }
  /* A running time for the big Play button: the hours and minutes (1:52) with the total minutes beside it, smaller
     (112 min).  min: whole minutes; {} when unknown. */
  function length(min) {
    var n = Math.round(+min || 0);
    if (!(n > 0)) return {};
    return { sub: Math.floor(n / 60) + ':' + (n % 60 < 10 ? '0' : '') + n % 60, small: I18n.t('{n} min', { n: n }) };
  }
  return { html: html, icon: icon, length: length, ICONS: ICONS };
})();
