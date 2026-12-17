/* A soccer game's shots on a pitch (arena.js's 'pitch'): ESPN's commentary places every shot (sports.js pitchPlays),
   0..100 along the pitch toward the goal attacked and 0..100 across.  Drawn 105 by 68 metres, the visitors attacking
   the left goal and the home team the right (teams change ends at half time, so each is turned to its end), goals as
   stars, shots on target as dots, off target as rings, blocked as crosses, the newest circled.  The flat chart on a
   game's page has every shot so far, a legend and the last few in words.  Plain ES5. */
(function () {
  'use strict';
  if (typeof Arena === 'undefined' || !Arena.kindOf) return;
  var A = Arena, add = A.svg, T = A.T;

  // A shot's place on the drawn pitch, at the end its team attacks.
  function at(p) { return p.h ? { x: p.x * 1.05, y: p.y * 0.68 } : { x: 105 - p.x * 1.05, y: 68 - p.y * 0.68 }; }

  /* The pitch, its markings and the shots in list.  o.k scales the marks, o.last circles the newest, o.ends names each
     team's end. */
  function draw(list, g, o) {
    var away = g.teams[0], home = g.teams[1];
    var s = document.createElementNS(A.NS, 'svg');
    s.setAttribute('viewBox', '-1.5 -1.5 108 71'); s.setAttribute('preserveAspectRatio', 'none');
    add(s, 'rect', { x: -1.5, y: -1.5, width: 108, height: 71, rx: 2, fill: '#2f7d3a' });
    for (var b = 0; b < 10; b++) if (b % 2) add(s, 'rect', { x: b * 10.5, y: 0, width: 10.5, height: 68, fill: '#368a42' });
    // A pitch marking: a's attributes as a white line.
    var line = function (a) { a.fill = 'none'; a.stroke = 'rgba(255,255,255,.85)'; a['stroke-width'] = .45; return a; };
    add(s, 'rect', line({ x: 0, y: 0, width: 105, height: 68 }));
    add(s, 'line', line({ x1: 52.5, y1: 0, x2: 52.5, y2: 68 }));
    add(s, 'circle', line({ cx: 52.5, cy: 34, r: 9.15 }));
    add(s, 'circle', { cx: 52.5, cy: 34, r: .5, fill: '#fff' });
    // Each end: the penalty area, the six-yard box, the spot, the arc and the goal.
    [[0, 1], [105, -1]].forEach(function (e) {
      var x0 = e[0], d = e[1];
      add(s, 'path', line({ d: 'M' + x0 + ' 13.84 L' + (x0 + d * 16.5) + ' 13.84 L' + (x0 + d * 16.5) + ' 54.16 L' + x0 + ' 54.16' }));
      add(s, 'path', line({ d: 'M' + x0 + ' 24.84 L' + (x0 + d * 5.5) + ' 24.84 L' + (x0 + d * 5.5) + ' 43.16 L' + x0 + ' 43.16' }));
      add(s, 'circle', { cx: x0 + d * 11, cy: 34, r: .45, fill: '#fff' });
      add(s, 'path', line({ d: 'M' + (x0 + d * 16.5) + ' 26.7 A9.15 9.15 0 0 ' + (d > 0 ? 1 : 0) + ' ' + (x0 + d * 16.5) + ' 41.3' }));
      add(s, 'rect', { x: d > 0 ? -1.4 : 105, y: 30.34, width: 1.4, height: 7.32, fill: 'rgba(255,255,255,.9)' });
    });
    if (o.ends) [[away, 26], [home, 79]].forEach(function (e) {
      var tx = add(s, 'text', { x: e[1], y: 64, 'font-size': 5, 'font-weight': 800, 'text-anchor': 'middle', fill: '#fff', opacity: .45 });
      tx.textContent = e[0].abbr || '';
    });
    var k = o.k || 1, col = A.pair(g);
    list.forEach(function (p, i) {
      var q = at(p), c = col[p.h ? 1 : 0], last = o.last && i === list.length - 1;
      if (p.k === 'goal') {
        add(s, 'circle', { cx: q.x, cy: q.y, r: (last ? 2.6 : 2.1) * k, fill: c, stroke: '#fff', 'stroke-width': .5 });
        var st = add(s, 'text', { x: q.x, y: q.y + 1 * k, 'font-size': 2.8 * k, 'text-anchor': 'middle', fill: '#fff', 'font-weight': 900 }); st.textContent = '★';
      } else if (p.k === 'on') add(s, 'circle', { cx: q.x, cy: q.y, r: 1.1 * k, fill: c, stroke: '#fff', 'stroke-width': .3 });
      else if (p.k === 'off') add(s, 'circle', { cx: q.x, cy: q.y, r: 1 * k, fill: 'none', stroke: c, 'stroke-width': .4 });
      else { var r = .8 * k; add(s, 'path', { d: 'M' + (q.x - r) + ' ' + (q.y - r) + 'L' + (q.x + r) + ' ' + (q.y + r) + 'M' + (q.x + r) + ' ' + (q.y - r) + 'L' + (q.x - r) + ' ' + (q.y + r), stroke: c, 'stroke-width': .45 }); }
      if (last) add(s, 'circle', { cx: q.x, cy: q.y, r: 3.6 * k, fill: 'none', stroke: '#ffd23f', 'stroke-width': .5 });
    });
    return s;
  }

  // The shots each size shows: every goal, and the newest few.
  function pick(list, size) {
    var n = { big: 10, mid: 12, mini: 6 }[size] || 10, latest = list.slice(-n);
    return list.filter(function (p, i) { return p.k === 'goal' && i < list.length - n; }).concat(latest);
  }

  // The words beside it: the last shot as ESPN says it; on a card, nothing (the minute is already there).
  function words(g, list, short) { var p = list[list.length - 1]; return short || !p ? '' : p.t; }

  // A game's page: every shot so far, a legend with each side's shots, and the last four in words.
  function chart(g, list) {
    var away = g.teams[0], home = g.teams[1], col = A.pair(g), box = U.el('div', 'ar-chart ar-pitch');
    box.appendChild(U.el('div', 'sp-cap', T('Shots and goals')));
    var pic = U.el('div', 'ar-flat');
    pic.appendChild(draw(list, g, { ends: true, last: true }));
    box.appendChild(pic);
    var key = U.el('div', 'ar-key');
    [away, home].forEach(function (t, side) {
      var n = list.filter(function (p) { return p.h === (side === 1); }).length;
      var sp = U.el('span', '', (t.abbr || t.name) + '  ' + T('{n} shots', { n: n })), i = U.el('i'); i.style.background = col[side];
      sp.insertBefore(i, sp.firstChild); key.appendChild(sp);
    });
    key.appendChild(U.el('span', '', T('★ goal   ● on target   ○ off target   × blocked')));
    box.appendChild(key);
    var last = U.el('div', 'ar-last');
    list.slice(-4).reverse().forEach(function (p) {
      var row = U.el('div', 'ar-play'), t = p.h ? home : away, b = U.el('b', '', t.abbr || '');
      b.style.color = col[p.h ? 1 : 0];
      row.appendChild(b);
      row.appendChild(U.el('span', 'ar-when', p.c));
      row.appendChild(U.el('span', '', p.t));
      last.appendChild(row);
    });
    box.appendChild(last);
    return box;
  }

  A.kindOf('pitch', {
    has: function (g, list) { return list.length > 0; },
    draw: function (list, g, o, size) { return draw(pick(list, size), g, o); },
    words: words, chart: chart
  });
})();
