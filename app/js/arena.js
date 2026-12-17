/* The shots of a hockey or basketball game being played, drawn where they were taken: a rink with each team's shots
   and goals, a court with each team's makes and misses, tilted back in perspective like the football field
   (field.js).  Soccer's pitch and baseball's diamond add themselves (arenapitch.js, arenadiamond.js).  ESPN's game summary places every shot (sports.js readPlays); this file only draws them.
   Sizes as the field's: 'big' in the player's info panel, 'mid' in the guide's details and a game's banner, 'mini' on
   a Sports card; and chart() flat on a game's page, with every shot so far.
   The game on the channel you're watching is drawn as it stood when the picture was live (each shot carries when it
   happened, and the ones newer than Field.lag() wait), so a goal never shows before it's seen.  Plain ES5. */
var Arena = (function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var T = function (s, v) { return typeof I18n !== 'undefined' ? I18n.t(s, v) : String(s).replace(/\{([a-z])\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); };

  function kind(g) { return typeof Sports !== 'undefined' && Sports.arena ? Sports.arena(g) : ''; }
  /* The other kinds, each in a file of its own that adds itself here: 'pitch' (soccer, arenapitch.js) and 'diamond'
     (baseball, arenadiamond.js).  Each is { has(g, list), draw(list, g, o, size), words(g, list, short), chart(g, list) }
     and is handed the plays already held back for the game being watched. */
  var KINDS = {};
  function other(g) { return KINDS[kind(g)] || null; }
  // An SVG element with its attributes, added to parent.
  function add(parent, tag, a) {
    var e = document.createElementNS(NS, tag);
    for (var k in a) if (a.hasOwnProperty(k)) e.setAttribute(k, a[k]);
    parent.appendChild(e);
    return e;
  }
  // The sum of a colour's three channels: how light it is (0 to 765).
  function light(c) { c = String(c || '').replace('#', ''); return /^[0-9a-f]{6}$/i.test(c) ? parseInt(c.slice(0, 2), 16) + parseInt(c.slice(2, 4), 16) + parseInt(c.slice(4, 6), 16) : -1; }
  /* A team's colour for marks on the ice (near-black or missing gives way to its other colour, else grey) or on the
     wood (only a near-white one gives way). */
  function onIce(t) { var c = t.color, a = t.alt; if (light(c) >= 120) return '#' + c; if (light(a) >= 120 && light(a) < 700) return '#' + a; return '#8a93a8'; }
  /* The two teams' colours for marks on grass or ice, told apart: when they come out alike (Arsenal's red and
     Bournemouth's), the home team's other colour, else white. */
  function pair(g) {
    var a = onIce(g.teams[0]), h = onIce(g.teams[1]);
    var rgb = function (c) { c = c.replace('#', ''); return [0, 2, 4].map(function (i) { return parseInt(c.slice(i, i + 2), 16); }); };
    var near = function (x, y) { var p = rgb(x), q = rgb(y); return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 160; };
    if (!near(a, h)) return [a, h];
    var alt = g.teams[1].alt && light(g.teams[1].alt) >= 120 ? '#' + g.teams[1].alt : '#f2f2f2';
    return [a, near(a, alt) ? '#f2f2f2' : alt];
  }
  function onWood(t) { var c = t.color; return light(c) >= 0 && light(c) <= 640 ? '#' + c : '#333'; }

  /* The shots of game g to draw: all kept, but for the game on the channel playing now only those older than the
     picture's delay (Field.lag), so nothing shows before it's seen.  null when none are known yet. */
  function shots(g) {
    var all = typeof Sports !== 'undefined' && Sports.plays ? Sports.plays(g) : null;
    if (!all) return null;
    var watched = typeof Field !== 'undefined' && Field.watchedId && Field.watchedId() === g.id;
    if (!watched) return all;
    var cut = Date.now() - Field.lag();
    return all.filter(function (s) { return s.w && s.w <= cut; });
  }
  /* True when there's a rink or court to draw for g: hockey or basketball being played, its shots read, at least one
     to show, score not hidden. */
  function has(g) {
    if (!g || g.state !== 'in' || !kind(g) || !g.teams || g.teams.length !== 2) return false;
    if (typeof Sports !== 'undefined' && Sports.hidden && Sports.hidden(g)) return false;
    var s = shots(g), ok = other(g);
    if (ok) return ok.has(g, s || []);
    return !!(s && s.length);
  }
  // Reads g's shots again when they're older than maxAge (sports.js playsSoon), for a game being played.
  function want(g, maxAge) { if (g && g.state === 'in' && kind(g) && typeof Sports !== 'undefined' && Sports.playsSoon) Sports.playsSoon(g, maxAge); }

  /* A rink, 200 by 85 feet with centre ice at 0,0, and the shots on it: each team's at the end it attacks (the
     visitors' on the left, the home team's on the right, whatever the period; teams change ends, so a shot from the
     other end is turned half a turn), goals as stars, missed and blocked shots as rings.  o.k scales the marks,
     o.last circles the newest and puts the puck by it, o.ends names each team's end. */
  function rink(list, g, o) {
    var away = g.teams[0], home = g.teams[1];
    var s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '-101 -43.5 202 87'); s.setAttribute('preserveAspectRatio', 'none');
    var defs = add(s, 'defs', {}), gr = add(defs, 'linearGradient', { id: 'arIce' + (o.id || ''), x1: 0, y1: 0, x2: 0, y2: 1 });
    add(gr, 'stop', { offset: 0, 'stop-color': '#f4f8fc' }); add(gr, 'stop', { offset: 1, 'stop-color': '#d9e6f2' });
    add(s, 'rect', { x: -100, y: -42.5, width: 200, height: 85, rx: 28, fill: 'url(#arIce' + (o.id || '') + ')', stroke: '#c7ced8', 'stroke-width': 1.2 });
    add(s, 'line', { x1: 0, y1: -42.5, x2: 0, y2: 42.5, stroke: '#d62d3a', 'stroke-width': 1.2 });
    [-25, 25].forEach(function (x) { add(s, 'line', { x1: x, y1: -42.5, x2: x, y2: 42.5, stroke: '#2b5fd9', 'stroke-width': 1.2 }); });
    [-89, 89].forEach(function (x) {
      add(s, 'line', { x1: x, y1: -39, x2: x, y2: 39, stroke: '#d62d3a', 'stroke-width': .5 });
      add(s, 'path', { d: 'M' + x + ' -4 A6 6 0 0 ' + (x < 0 ? 1 : 0) + ' ' + x + ' 4', fill: '#9ec5f0', stroke: '#d62d3a', 'stroke-width': .4 });
    });
    add(s, 'circle', { cx: 0, cy: 0, r: 15, fill: 'none', stroke: '#2b5fd9', 'stroke-width': .5 });
    [[-69, -22], [-69, 22], [69, -22], [69, 22]].forEach(function (f) {
      add(s, 'circle', { cx: f[0], cy: f[1], r: 15, fill: 'none', stroke: '#d62d3a', 'stroke-width': .5 });
      add(s, 'circle', { cx: f[0], cy: f[1], r: 1, fill: '#d62d3a' });
    });
    if (o.ends) [[away, -60], [home, 60]].forEach(function (e) {
      var tx = add(s, 'text', { x: e[1], y: 33, 'font-size': 7, 'font-weight': 800, 'text-anchor': 'middle', fill: onIce(e[0]), opacity: .5 });
      tx.textContent = e[0].abbr || '';
    });
    var k = o.k || 1;
    list.forEach(function (p, i) {
      // The visitors attack the left end, the home team the right: a shot recorded at the other end is turned round.
      var flip = p.h ? p.x < 0 : p.x > 0, x = flip ? -p.x : p.x, y = flip ? -p.y : p.y;
      var c = onIce(p.h ? home : away), last = o.last && i === list.length - 1;
      if (p.k === 'goal') {
        add(s, 'circle', { cx: x, cy: y, r: (last ? 6.5 : 5) * k, fill: c, stroke: '#fff', 'stroke-width': 1.3 });
        var st = add(s, 'text', { x: x, y: y + 2.2 * k, 'font-size': 6 * k, 'text-anchor': 'middle', fill: '#fff', 'font-weight': 900 }); st.textContent = '★';
      } else if (p.k === 'shot') add(s, 'circle', { cx: x, cy: y, r: 2.4 * k, fill: c, opacity: last ? 1 : .8, stroke: last ? '#fff' : 'none', 'stroke-width': .8 });
      else add(s, 'circle', { cx: x, cy: y, r: 2.2 * k, fill: 'none', stroke: c, 'stroke-width': .8, opacity: .65 });
      if (last) {
        add(s, 'circle', { cx: x, cy: y, r: 9 * k, fill: 'none', stroke: '#ffd23f', 'stroke-width': 1.2 });
        add(s, 'ellipse', { cx: x + (x < 0 ? 7 : -7) * k, cy: y - 5 * k, rx: 3.2 * k, ry: 1.8 * k, fill: '#111', stroke: '#555', 'stroke-width': .4 });
      }
    });
    return s;
  }

  /* A court, 94 by 50 feet: the visitors' shots at the left basket, the home team's at the right, each team's paint
     in its colour, makes as dots and misses as crosses.  ESPN gives a shot as x 0..50 across and y feet out from
     the baseline the team attacks.  o as rink(); o.last puts the ball in the basket the newest shot went at. */
  function court(list, g, o) {
    var away = g.teams[0], home = g.teams[1];
    var s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '-1 -1 96 52'); s.setAttribute('preserveAspectRatio', 'none');
    var defs = add(s, 'defs', {}), gr = add(defs, 'linearGradient', { id: 'arWood' + (o.id || ''), x1: 0, y1: 0, x2: 1, y2: 0 });
    add(gr, 'stop', { offset: 0, 'stop-color': '#d9a86a' }); add(gr, 'stop', { offset: .5, 'stop-color': '#e6b97c' }); add(gr, 'stop', { offset: 1, 'stop-color': '#d9a86a' });
    add(s, 'rect', { x: 0, y: 0, width: 94, height: 50, rx: 1.5, fill: 'url(#arWood' + (o.id || '') + ')', stroke: '#fff', 'stroke-width': .6 });
    for (var b = 1; b < 12; b++) add(s, 'line', { x1: 0, y1: b * 50 / 12, x2: 94, y2: b * 50 / 12, stroke: 'rgba(120,70,20,.10)', 'stroke-width': .3 });
    [[0, away], [75, home]].forEach(function (pt) { add(s, 'rect', { x: pt[0], y: 17, width: 19, height: 16, fill: onWood(pt[1]), opacity: .55, stroke: '#fff', 'stroke-width': .35 }); });
    add(s, 'line', { x1: 47, y1: 0, x2: 47, y2: 50, stroke: '#fff', 'stroke-width': .35 });
    add(s, 'circle', { cx: 47, cy: 25, r: 6, fill: 'none', stroke: '#fff', 'stroke-width': .35 });
    /* The three-point line (straight in the corners, then round the basket), the rim and the free-throw circle.  The
       NBA's arc is 23.75 ft (22 in the corners); college and the WNBA's 22.15 ft (21.65 in the corners). */
    var tp = g.lg === 'nba' ? { r: 23.75, side: 3, run: 14 } : { r: 22.15, side: 3.35, run: 9.9 };
    [[5.25, 1, 0], [88.75, -1, 94]].forEach(function (e) {
      var bx = e[0], d = e[1], b0 = e[2], far = 50 - tp.side;
      add(s, 'path', { d: 'M' + b0 + ' ' + tp.side + ' L' + (b0 + d * tp.run) + ' ' + tp.side + ' A' + tp.r + ' ' + tp.r + ' 0 0 ' + (d > 0 ? 1 : 0) + ' ' + (b0 + d * tp.run) + ' ' + far + ' L' + b0 + ' ' + far, fill: 'none', stroke: '#fff', 'stroke-width': .35 });
      add(s, 'circle', { cx: bx, cy: 25, r: .75, fill: 'none', stroke: '#e5484d', 'stroke-width': .35 });
      add(s, 'circle', { cx: bx + d * 13.75, cy: 25, r: 6, fill: 'none', stroke: '#fff', 'stroke-width': .35 });
    });
    var k = o.k || 1;
    list.forEach(function (p, i) {
      var X = p.h ? 94 - p.y : p.y, Y = p.h ? p.x : 50 - p.x, c = onWood(p.h ? home : away), last = o.last && i === list.length - 1;
      if (p.made) add(s, 'circle', { cx: X, cy: Y, r: (last ? 1.5 : 1.1) * k, fill: c, stroke: '#fff', 'stroke-width': .3 });
      else { var r = .8 * k; add(s, 'path', { d: 'M' + (X - r) + ' ' + (Y - r) + 'L' + (X + r) + ' ' + (Y + r) + 'M' + (X + r) + ' ' + (Y - r) + 'L' + (X - r) + ' ' + (Y + r), stroke: c, 'stroke-width': .35, opacity: .8 }); }
      if (last) {
        add(s, 'circle', { cx: X, cy: Y, r: 3 * k, fill: 'none', stroke: '#ffd23f', 'stroke-width': .45 });
        add(s, 'circle', { cx: p.h ? 88.75 : 5.25, cy: 25, r: 1.1, fill: '#e3742c', stroke: '#6b2d0c', 'stroke-width': .25 });
      }
    });
    return s;
  }

  // Which shots each size shows: the latest few, and on a rink every goal so far.
  function pick(list, rk, n) {
    var latest = list.slice(-n);
    if (!rk) return latest;
    return list.filter(function (p, i) { return p.k === 'goal' && i < list.length - n; }).concat(latest);
  }
  var uid = 0;
  /* The rink or court for game g at a size ('big', 'mid', 'mini'), tilted as the field is, or null when there's none
     to draw.  The wrapper has the field's classes, so it sits where the field does. */
  function el(g, size) {
    if (!has(g)) return null;
    var ok = other(g);
    if (ok) {
      var w = U.el('div', 'fd fd-' + (size || 'big') + ' ar ar-' + kind(g)), pl = U.el('div', 'fd-plane');
      pl.appendChild(ok.draw(shots(g) || [], g, { id: ++uid, last: size !== 'mini', k: size === 'mini' ? 1.6 : 1 }, size || 'big'));
      w.appendChild(pl);
      return w;
    }
    var rk = kind(g) === 'rink', list = shots(g);
    size = size || 'big';
    var n = { big: rk ? 12 : 10, mid: rk ? 10 : 14, mini: rk ? 6 : 10 }[size];
    var o = { k: size === 'mini' ? (rk ? 1.8 : 1.6) : 1, last: size !== 'mini', id: ++uid };
    var wrap = U.el('div', 'fd fd-' + size + ' ar ar-' + (rk ? 'rink' : 'court'));
    var f = U.el('div', 'fd-plane');
    f.appendChild((rk ? rink : court)(pick(list, rk, n), g, o));
    wrap.appendChild(f);
    return wrap;
  }

  /* The words beside it: the last shot as ESPN says it ("Jordan Staal Goal (2) Snap Shot"), with a power play before
     it; on a card (short) nothing, the clock is already there. */
  function words(g, short) {
    if (!has(g)) return '';
    if (other(g)) return other(g).words(g, shots(g) || [], short);
    if (short) return '';
    var list = shots(g), p = list[list.length - 1];
    return (p.pp ? T('Power play') + '  ·  ' : '') + p.t;
  }

  /* A game's page: every shot so far on a flat rink or court, a legend, and the last few in words, newest first.
     null when there's none. */
  function chart(g) {
    if (!has(g)) return null;
    if (other(g)) return other(g).chart(g, shots(g) || []);
    var rk = kind(g) === 'rink', list = shots(g), away = g.teams[0], home = g.teams[1];
    var box = U.el('div', 'ar-chart ar-' + (rk ? 'rink' : 'court'));
    box.appendChild(U.el('div', 'sp-cap', rk ? T('Shots and goals') : T('Shot chart')));
    var pic = U.el('div', 'ar-flat');
    pic.appendChild((rk ? rink : court)(list, g, { ends: rk, last: true, id: ++uid }));
    box.appendChild(pic);
    var key = U.el('div', 'ar-key'), col = rk ? onIce : onWood;
    [away, home].forEach(function (t) { var s = U.el('span', '', t.abbr || t.name); var i = U.el('i'); i.style.background = col(t); s.insertBefore(i, s.firstChild); key.appendChild(s); });
    key.appendChild(U.el('span', '', rk ? T('★ goal   ○ missed or blocked') : T('● made   × missed')));
    box.appendChild(key);
    var last = U.el('div', 'ar-last');
    list.slice(-4).reverse().forEach(function (p) {
      var row = U.el('div', 'ar-play'), t = p.h ? home : away;
      var b = U.el('b', '', t.abbr || ''); b.style.color = rk ? onIce(t) : (light(t.color) > 60 ? '#' + t.color : '#c9ced9');
      row.appendChild(b);
      row.appendChild(U.el('span', 'ar-when', (rk ? (p.p > 3 ? 'OT' : 'P' + p.p) : (p.p > 4 ? 'OT' : 'Q' + p.p)) + '  ' + p.c));
      row.appendChild(U.el('span', '', p.t));
      last.appendChild(row);
    });
    box.appendChild(last);
    return box;
  }

  return { has: has, el: el, words: words, chart: chart, want: want, kind: kind, _shots: shots, _onIce: onIce, _onWood: onWood,
    // For the files that add a kind: register it, and the SVG and colour helpers they share.
    kindOf: function (k, def) { KINDS[k] = def; }, svg: add, NS: NS, onIce: onIce, pair: pair, light: light, T: T, uid: function () { return ++uid; } };
})();
if (typeof module !== 'undefined') module.exports = Arena;
