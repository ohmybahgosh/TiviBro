/* Search results as rows of cards (Settings > Appearance > Search > Results as rows, discussion #438): a row for each
   part of the results (On now, Channels, Coming up, Movies, Shows, Replays, In the description), each card a poster
   or a channel's logo with its name and a line under it.  One filter's results (Movies only, say) come as a grid,
   as many to a row as fit (six posters or four cards).  Built once per search; a key press moves the focus and slides the row (no redraw), and pictures
   load for the rows near the focus, each asked for once.  search.js says what each card shows (opts.describe).
   Chromium 53-compatible. */
var SearchRows = (function () {
  'use strict';
  var SIZE = { poster: [176, 264], wide: [300, 169] }, GAP = 22, PER_ROW = 40, GRID = { poster: 6, wide: 4 }, MAX_ROWS = 30;
  // A row's height: its title (none on a grid's later rows), the picture and the two lines under it.
  function height(r) { return SIZE[r.kind][1] + (r.more ? 92 : 142); }
  function kindOf(items) { return items.every(function (it) { return !!it.v; }) ? 'poster' : 'wide'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  /* The rows from Search's list of results: a heading ({ head, count }) starts a part.  Several parts: one row each,
     the first 40 of it.  One part (a filter on): a grid, rows of six posters or four cards, only the first row with
     the part's name.  A row is all posters (movies, shows) or all cards. */
  function rowsOf(items, title) {
    var parts = [], cur = null;
    items.forEach(function (it) {
      if (it.head) { cur = { title: it.head, count: it.count || '', items: [] }; parts.push(cur); return; }
      if (it.hist) return;
      if (!cur) { cur = { title: title || '', count: '', items: [] }; parts.push(cur); }
      cur.items.push(it);
    });
    parts = parts.filter(function (p) { return p.items.length; });
    var rows = [];
    if (parts.length > 1) parts.forEach(function (p) { rows.push({ title: p.title, count: p.count, items: p.items.slice(0, PER_ROW), kind: kindOf(p.items) }); });
    else if (parts.length) {
      var p = parts[0], kind = kindOf(p.items), n = GRID[kind];
      for (var i = 0; i < p.items.length; i += n) rows.push({ title: i ? '' : p.title, count: i ? '' : String(p.items.length), items: p.items.slice(i, i + n), kind: kind, more: i > 0 });
    }
    rows = rows.slice(0, MAX_ROWS);
    rows.grid = parts.length === 1;
    return rows;
  }

  /* One card: its picture (a poster fills it, a channel's logo sits in the middle), a tag in the corner (On now,
     Upcoming), how far along something on now is, and two lines under it.  d: from search.js describe(). */
  function card(d, kind, ri, i) {
    var sz = SIZE[kind], pic = d.pic ? '<img class="' + (kind === 'poster' ? 'media-cover' : 'srow-logo') + ' wait" data-src="' + esc(d.pic) + '" alt="">' : '<div class="srow-none">' + esc(d.title) + '</div>';
    return '<div class="media-tile srow-tile" data-r="' + ri + '" data-i="' + i + '" style="left:' + (8 + i * (sz[0] + GAP)) + 'px;width:' + sz[0] + 'px">' +
      '<div class="media-art' + (kind === 'wide' ? ' srow-wide' : '') + '" style="width:' + sz[0] + 'px;height:' + sz[1] + 'px">' + pic +
      (d.tag ? '<span class="srow-tag' + (d.live ? ' live' : '') + '">' + esc(d.tag) + '</span>' : '') +
      (d.prog ? '<div class="media-progress"><i style="width:' + d.prog + '%"></i></div>' : '') + '</div>' +
      '<div class="media-tile-title">' + esc(d.title) + '</div><div class="media-tile-year">' + esc(d.sub) + '</div></div>';
  }

  /* The rows in el.  opts: describe(item) the card's look, failed(item, url) told of a picture that won't load, title (the one part's name when there are no headings),
     keep (the item to put the focus on), onClick(item) for the pointer.  Returns what Search needs to move around. */
  function make(el, items, opts) {
    var rows = rowsOf(items, opts.title), at = 0, col = {}, asked = {}, tops = [], html = [], y = 0, active = false;
    rows.forEach(function (r) { tops.push(y); y += height(r); });
    el.innerHTML = '<div class="media-shelf-stage">' + rows.map(function (r, ri) {
      return '<div class="media-shelf" style="top:' + tops[ri] + 'px;height:' + height(r) + 'px">' + (r.more ? '' : '<div class="media-shelf-title"><h2>' + esc(r.title) + '</h2>' +
        (r.count ? '<span class="media-shelf-count">' + esc(r.count) + '</span>' : '') + '</div>') +
        '<div class="media-track">' + (html[ri] = r.items.map(function (it, i) { return card(opts.describe(it), r.kind, ri, i); })).join('') + '</div></div>';
    }).join('') + '</div>';
    var stage = el.firstChild;
    // The item to start on: the one kept from before (a search that grew), else the first.
    var found = false;
    if (opts.keep) rows.forEach(function (r, ri) { var i = r.items.indexOf(opts.keep); if (i >= 0 && !found) { at = ri; col[ri] = i; found = true; } });
    el.onclick = function (e) {
      var t = e.target;
      while (t && t !== el && !(t.getAttribute && t.getAttribute('data-r'))) t = t.parentNode;
      if (!t || t === el) return;
      at = +t.getAttribute('data-r'); col[at] = +t.getAttribute('data-i'); paint();
      if (opts.onClick) opts.onClick(current());
    };
    // The focus on its card, the rows slid so the focused one is at the top and its card in view, pictures nearby.
    function paint() {
      var shelves = stage.children, old = stage.querySelector('.media-tile.sel');
      if (old) old.classList.remove('sel');
      stage.style.transform = 'translateY(' + (-Math.max(0, tops[at] - (at ? 40 : 0))) + 'px)';
      for (var ri = 0; ri < shelves.length; ri++) {
        var r = rows[ri], c = col[ri] || 0, step = SIZE[r.kind][0] + GAP, track = shelves[ri].lastChild;
        shelves[ri].classList.toggle('active', active && ri === at);
        track.style.transform = 'translateX(' + (-Math.max(0, Math.min(c - 2, r.items.length - GRID[r.kind])) * step) + 'px)';   // never past the last card
        if (active && ri === at && track.children[c]) track.children[c].classList.add('sel');
        if (ri >= at - 1 && ri <= at + 2) pictures(ri, track, c);
      }
    }
    // The pictures of a row's cards around the focus, each asked for once; one that doesn't load shows the name.
    function pictures(ri, track, c) {
      for (var i = Math.max(0, c - 2); i < Math.min(track.children.length, c + 8); i++) {
        if (asked[ri + ':' + i]) continue;
        asked[ri + ':' + i] = 1;
        var img = track.children[i].querySelector('img');
        if (!img) continue;
        img.onload = function () { this.classList.remove('wait'); };
        img.onerror = function () { if (typeof Net !== 'undefined' && Net.retryImage && Net.retryImage(this)) return; this.style.display = 'none'; if (opts.failed) opts.failed(this._it, this.getAttribute('data-src')); };
        img._it = rows[ri].items[i];
        img.src = img.getAttribute('data-src');
      }
    }
    function current() { var r = rows[at]; return r ? r.items[col[at] || 0] : null; }
    paint();
    return {
      count: rows.length,
      current: current,
      // Cards that look different now (a title or poster that came in) are made again in place; the focus stays.
      refresh: function () {
        rows.forEach(function (r, ri) {
          var track = stage.children[ri].lastChild;
          r.items.forEach(function (it, i) {
            var h = card(opts.describe(it), r.kind, ri, i);
            if (h === html[ri][i]) return;
            html[ri][i] = h; delete asked[ri + ':' + i];
            var box = document.createElement('div'); box.innerHTML = h;
            track.replaceChild(box.firstChild, track.children[i]);
          });
        });
        paint();
      },
      setActive: function (on) { active = !!on; paint(); },
      /* A key on the rows: true when it was theirs (◀ ▶ along, ▲ ▼ between rows, Channel up and down a few rows).
         ▲ on the top row is Search's (back to the filters). */
      move: function (a) {
        var c = col[at] || 0, r = rows[at];
        if (a === 'left' && c > 0) col[at] = c - 1;
        else if (a === 'right' && r && c < r.items.length - 1) col[at] = c + 1;
        else if (a === 'down' && at < rows.length - 1) at++;
        else if (a === 'up' && at > 0) at--;
        else if (a === 'chdown' && at < rows.length - 1) at = Math.min(rows.length - 1, at + 3);
        else if (a === 'chup' && at > 0) at = Math.max(0, at - 3);
        else return false;
        // A grid's rows keep the same column going down and up (as far as the row goes).
        if (rows.grid && /^(down|up|chdown|chup)$/.test(a)) col[at] = Math.min(c, rows[at].items.length - 1);
        paint(); return true;
      },
      // Puts the focus on an item (back to Search after watching something from it).
      focus: function (it) { rows.forEach(function (r, ri) { var i = r.items.indexOf(it); if (i >= 0) { at = ri; col[ri] = i; } }); paint(); }
    };
  }

  return { make: make, _rowsOf: rowsOf };
})();
