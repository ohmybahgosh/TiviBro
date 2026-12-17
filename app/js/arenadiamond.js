/* A baseball game on a diamond (arena.js's 'diamond'): the bases taken, the count and the outs, and where the latest
   balls in play went; on a game's page, a spray chart of every ball in play and the pitches of the latest at-bat in
   the strike zone, with each one's type and speed.  ESPN's game summary has each play's place in Gameday's units
   (sports.js diamondPlays: home plate near 125, 200, about 2.5 ft to a unit; the strike zone near 88..146 across and
   152..194 down), and the scoreboard the bases and count between summaries (sports.js bases).  Plain ES5. */
(function () {
  'use strict';
  if (typeof Arena === 'undefined' || !Arena.kindOf) return;
  var A = Arena, add = A.svg, T = A.T;
  var HOME = [125, 200], BASES = [[150.5, 174.5], [125, 149], [99.5, 174.5]];

  /* How the game stands: the scoreboard's when it's the game not being watched (newer), else the latest play's, which
     for the channel playing waits for the picture as the plays do (arena.js shots). */
  function now(g, list) {
    var last = list.length ? list[list.length - 1].st : null;
    var watched = typeof Field !== 'undefined' && Field.watchedId && Field.watchedId() === g.id;
    return (!watched && g.bb) || last || g.bb || null;
  }

  // The field: grass to the fence, the infield dirt and grass, the foul lines, the bases (taken ones lit), the mound.
  function field(s, st) {
    add(s, 'path', { d: 'M125 200 L19 94 A150 150 0 0 1 231 94 Z', fill: '#2f7d3a', stroke: '#1f5a28', 'stroke-width': 1.5 });
    add(s, 'circle', { cx: 125, cy: 168, r: 40, fill: '#b9895a' });
    add(s, 'path', { d: 'M125 192 L146 171 L125 150 L104 171 Z', fill: '#368a42' });
    add(s, 'line', { x1: 125, y1: 200, x2: 19, y2: 94, stroke: '#fff', 'stroke-width': .8 });
    add(s, 'line', { x1: 125, y1: 200, x2: 231, y2: 94, stroke: '#fff', 'stroke-width': .8 });
    add(s, 'circle', { cx: 125, cy: 172, r: 3.5, fill: '#c99a68' });
    add(s, 'path', { d: 'M121.5 199 L128.5 199 L128.5 202 L125 205 L121.5 202 Z', fill: '#fff' });
    BASES.forEach(function (b, i) {
      var on = st && st.on && st.on[i];
      add(s, 'rect', { x: b[0] - 4, y: b[1] - 4, width: 8, height: 8, transform: 'rotate(45 ' + b[0] + ' ' + b[1] + ')', fill: on ? '#ffd23f' : '#fff', stroke: on ? '#a77a00' : '#999', 'stroke-width': .8 });
    });
  }
  // Balls in play: a home run as a star, a hit as a dot in the batting team's colour, an out as a ring; the newest circled.
  function marks(s, list, g, o) {
    var k = o.k || 1, col = A.pair(g);
    list.forEach(function (p, i) {
      var c = col[p.h ? 1 : 0], last = o.last && i === list.length - 1;
      if (p.k === 'hr') {
        add(s, 'circle', { cx: p.x, cy: p.y, r: 6 * k, fill: c, stroke: '#fff', 'stroke-width': 1 });
        var st = add(s, 'text', { x: p.x, y: p.y + 2.6 * k, 'font-size': 8 * k, 'text-anchor': 'middle', fill: '#fff', 'font-weight': 900 }); st.textContent = '★';
      } else if (p.k === 'hit') add(s, 'circle', { cx: p.x, cy: p.y, r: 3.4 * k, fill: c, stroke: '#fff', 'stroke-width': .8 });
      else add(s, 'circle', { cx: p.x, cy: p.y, r: 3 * k, fill: 'none', stroke: c, 'stroke-width': 1.1 });
      if (last) add(s, 'circle', { cx: p.x, cy: p.y, r: 9 * k, fill: 'none', stroke: '#ffd23f', 'stroke-width': 1.2 });
    });
  }
  // A row of dots: n of max lit (balls, strikes, outs).
  function dots(s, x, y, label, n, max, col) {
    var t = add(s, 'text', { x: x, y: y + 6, 'font-size': 18, 'font-weight': 800, fill: '#fff', 'text-anchor': 'end' }); t.textContent = label;
    for (var i = 0; i < max; i++) add(s, 'circle', { cx: x + 16 + i * 19, cy: y, r: 7, fill: i < n ? col : 'rgba(255,255,255,.18)', stroke: 'rgba(255,255,255,.5)', 'stroke-width': .8 });
  }

  /* The live drawing (info panel, guide details, cards): the field and the latest balls in play, with the count and
     outs to its left and the last pitch to its right (not on a card, too small). */
  function draw(list, g, o, size) {
    var st = now(g, list);
    if (size === 'mini') return bases(st);
    var s = document.createElementNS(A.NS, 'svg');
    s.setAttribute('viewBox', '-110 45 470 165'); s.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    field(s, st);
    var bip = list.filter(function (p) { return p.k !== 'pitch'; });
    marks(s, bip.slice(-6), g, o);
    if (st) {
      dots(s, -50, 110, 'B', st.b, 4, '#46d369');
      dots(s, -50, 142, 'S', st.s, 3, '#f5c518');
      dots(s, -50, 174, T('Out'), st.outs, 3, '#e5484d');
      var pitch = list.filter(function (p) { return p.k === 'pitch'; }).pop();
      if (pitch && pitch.sp) {
        var a = add(s, 'text', { x: 245, y: 135, 'font-size': 30, 'font-weight': 800, fill: '#fff' }); a.textContent = pitch.sp + ' mph';
        var b = add(s, 'text', { x: 245, y: 160, 'font-size': 18, fill: 'rgba(255,255,255,.75)' }); b.textContent = pitch.pt || '';
      }
    }
    return s;
  }

  /* A Sports card's strip, too small for the field: the three bases (the taken ones lit) and the outs, on the infield's
     dirt.  The count is in the card's words. */
  function bases(st) {
    var s = document.createElementNS(A.NS, 'svg');
    s.setAttribute('viewBox', '0 0 240 44'); s.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    add(s, 'rect', { x: 0, y: 0, width: 240, height: 44, rx: 8, fill: '#b9895a' });
    [[138, 26], [120, 10], [102, 26]].forEach(function (b, i) {
      var on = st && st.on && st.on[i];
      add(s, 'rect', { x: b[0] - 7, y: b[1] - 7, width: 14, height: 14, transform: 'rotate(45 ' + b[0] + ' ' + b[1] + ')', fill: on ? '#ffd23f' : '#fff', stroke: on ? '#a77a00' : '#8a6a45', 'stroke-width': 1.5 });
    });
    for (var i = 0; i < 3; i++) add(s, 'circle', { cx: 172 + i * 16, cy: 22, r: 6, fill: st && i < st.outs ? '#e5484d' : 'rgba(255,255,255,.35)' });
    return s;
  }

  // The words beside it: the count and outs, then the last ball in play; on a card, the count and outs alone.
  function words(g, list, short) {
    var st = now(g, list);
    if (!st) return '';
    var head = st.b + '-' + st.s + ', ' + T('{n} outs', { n: st.outs });
    if (short) return head;
    var bip = list.filter(function (p) { return p.k !== 'pitch'; }).pop();
    return bip ? head + '  ·  ' + bip.t : head;
  }

  // The latest at-bat's pitches in the strike zone, numbered, coloured by result: ball, strike, foul, in play.
  var RES = { ball: '#46d369', strike: '#e5484d', foul: '#f5c518', play: '#4aa3ff' };
  function zone(list) {
    var s = document.createElementNS(A.NS, 'svg');
    s.setAttribute('viewBox', '50 110 135 130'); s.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    add(s, 'rect', { x: 50, y: 110, width: 135, height: 130, rx: 6, fill: '#1b2130' });
    add(s, 'rect', { x: 88, y: 152, width: 58, height: 42, fill: 'rgba(255,255,255,.06)', stroke: '#fff', 'stroke-width': 1 });
    for (var i = 1; i < 3; i++) {
      add(s, 'line', { x1: 88 + i * 58 / 3, y1: 152, x2: 88 + i * 58 / 3, y2: 194, stroke: 'rgba(255,255,255,.25)', 'stroke-width': .6 });
      add(s, 'line', { x1: 88, y1: 152 + i * 14, x2: 146, y2: 152 + i * 14, stroke: 'rgba(255,255,255,.25)', 'stroke-width': .6 });
    }
    add(s, 'path', { d: 'M108 228 L126 228 L126 232 L117 236 L108 232 Z', fill: '#ddd' });
    list.forEach(function (p, n) {
      add(s, 'circle', { cx: p.x, cy: p.y, r: 5.2, fill: RES[p.r] || '#999', stroke: '#fff', 'stroke-width': .8 });
      var t = add(s, 'text', { x: p.x, y: p.y + 2.8, 'font-size': 7, 'text-anchor': 'middle', fill: '#111', 'font-weight': 800 }); t.textContent = String(n + 1);
    });
    return s;
  }

  /* A game's page: every ball in play on the field, the latest at-bat's pitches in the zone with their type and speed,
     a legend, and the last four balls in play in words. */
  function chart(g, list) {
    var away = g.teams[0], home = g.teams[1], col = A.pair(g), box = U.el('div', 'ar-chart ar-diamond');
    var bip = list.filter(function (p) { return p.k !== 'pitch'; }), pitches = list.filter(function (p) { return p.k === 'pitch'; });
    var ab = pitches.length ? pitches[pitches.length - 1].ab : '', atBat = pitches.filter(function (p) { return p.ab === ab; });
    box.appendChild(U.el('div', 'sp-cap', T('Balls in play and the last at-bat')));
    var row = U.el('div', 'ar-flat ar-two');
    var f = document.createElementNS(A.NS, 'svg');
    f.setAttribute('viewBox', '15 45 220 165'); f.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    field(f, now(g, list)); marks(f, bip, g, { last: true, k: .8 });
    row.appendChild(f);
    if (atBat.length) row.appendChild(zone(atBat));
    box.appendChild(row);
    var key = U.el('div', 'ar-key');
    [away, home].forEach(function (t, side) { var sp = U.el('span', '', t.abbr || t.name), i = U.el('i'); i.style.background = col[side]; sp.insertBefore(i, sp.firstChild); key.appendChild(sp); });
    key.appendChild(U.el('span', '', T('★ home run   ● hit   ○ out')));
    box.appendChild(key);
    if (atBat.length) {
      var pk = U.el('div', 'ar-key');
      atBat.forEach(function (p, n) { var sp = U.el('span', '', (n + 1) + '  ' + [p.pt, p.sp ? p.sp + ' mph' : ''].filter(Boolean).join(' ')), i = U.el('i'); i.style.background = RES[p.r] || '#999'; sp.insertBefore(i, sp.firstChild); pk.appendChild(sp); });
      box.appendChild(pk);
    }
    var last = U.el('div', 'ar-last');
    bip.slice(-4).reverse().forEach(function (p) {
      var r = U.el('div', 'ar-play'), t = p.h ? home : away, b = U.el('b', '', t.abbr || '');
      b.style.color = col[p.h ? 1 : 0];
      r.appendChild(b);
      r.appendChild(U.el('span', 'ar-when', (p.top ? T('Top {n}', { n: p.p }) : T('Bottom {n}', { n: p.p }))));
      r.appendChild(U.el('span', '', p.t));
      last.appendChild(r);
    });
    box.appendChild(last);
    return box;
  }

  A.kindOf('diamond', {
    has: function (g, list) { return !!now(g, list); },
    draw: draw, words: words, chart: chart
  });
})();
