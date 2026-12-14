/* Where the ball is, drawn as a field in perspective (as Google shows a football game being played): the two end zones
   in the teams' colours, striped grass with its yard lines and numbers, the line of scrimmage in blue, the line to gain
   in yellow, an arrow the way the offence is going and the ball standing on it.  ESPN's situation for the game
   (sports.js situation) says where; this file only draws it.
   Three sizes: 'big' in the player's info panel, 'mid' in the guide's details, 'mini' on a Sports card.
   Shown only while a game is being played and its score isn't hidden (Sports.hidden), and in the info panel unless
   Settings > Playback turns it off. */
var Field = (function () {
  'use strict';

  var T = function (s, v) { return typeof I18n !== 'undefined' ? I18n.t(s, v) : String(s).replace(/\{([a-z])\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); };

  /* Percent across the drawn field (120 yards, end zones included) for a yard line counted from the left goal. */
  function x(y) { return 8.3333 + Math.max(0, Math.min(100, y)) * 0.83333; }

  // An ESPN colour ("0076b6") as CSS, or the fallback when it's missing or plain black or white.
  function colour(t, fb) {
    var ok = function (c) { return /^[0-9a-f]{6}$/i.test(c || '') && !/^(ffffff|000000)$/i.test(c); };
    return ok(t.color) ? '#' + t.color : ok(t.alt) ? '#' + t.alt : fb;
  }

  /* True when there's a field to draw for this game: football being played, ESPN placing the ball, score not hidden. */
  function has(g) {
    return !!(g && g.state === 'in' && g.sit && g.teams && g.teams.length === 2 && !(typeof Sports !== 'undefined' && Sports.hidden && Sports.hidden(g)));
  }

  // One absolutely placed piece of the field: a class and a left position in percent.
  function piece(cls, left, text) {
    var d = U.el('div', cls, text);
    if (left != null) d.style.left = left.toFixed(2) + '%';
    return d;
  }

  /* The grass: alternating stripes every ten yards, lines every five, short hash marks for the yards between and,
     but on the mini card, the yard numbers both ways up as painted on a real field. */
  function grass(f, size) {
    var stops = [];
    for (var k = 0; k < 10; k++) stops.push((k % 2 ? '#33803e ' : '#2b7036 ') + x(k * 10).toFixed(2) + '% ' + x(k * 10 + 10).toFixed(2) + '%');
    f.style.background = 'linear-gradient(90deg,' + stops.join(',') + ')';
    for (var y = 5; y < 100; y += 5) f.appendChild(piece('fd-line' + (y === 50 ? ' mid' : y % 10 ? ' five' : ''), x(y)));
    if (size !== 'mini') for (var h = 1; h < 100; h++) if (h % 5) f.appendChild(piece('fd-hash', x(h)));
    if (size === 'mini') return;
    for (var n = 10; n < 100; n += 10) {
      var v = String(n <= 50 ? n : 100 - n);
      f.appendChild(piece('fd-num', x(n), v));
      f.appendChild(piece('fd-num up', x(n), v));
    }
  }

  /* The field for game g at a size ('big', 'mid', 'mini'), or null when there's none to draw.  The visitors' end
     zone is on the left and the home team's on the right, as the guide says the game ("Titans at Lions"). */
  function el(g, size) {
    // Hockey and basketball: their shots on a rink or a court instead (arena.js).
    if (g && !g.sit && typeof Arena !== 'undefined') return Arena.el(g, size);
    if (!has(g)) return null;
    var s = g.sit, away = g.teams[0], home = g.teams[1];
    var at = 100 - s.yl;                                   // from the visitors' goal line (ESPN counts from the home team's)
    var left = s.homeBall === true;                        // the home team drives toward the visitors' goal, on the left
    var wrap = U.el('div', 'fd fd-' + (size || 'big'));
    var f = U.el('div', 'fd-plane');
    wrap.appendChild(f);
    grass(f, size);
    // The red zone: the twenty yards before the goal being attacked, faded toward midfield.
    if (s.red && s.homeBall != null) f.appendChild(piece('fd-red' + (left ? '' : ' right'), left ? x(0) : x(80)));
    [[away, 'left'], [home, 'right']].forEach(function (p) {
      var ez = U.el('div', 'fd-ez ' + p[1]);
      ez.style.background = colour(p[0], p[1] === 'left' ? '#4b5878' : '#36405c');
      // The small field on a Sports card has room for the abbreviation only ("SEAHAWKS" was cut to "AHAWK").
      ez.appendChild(U.el('span', '', String((size === 'mini' ? p[0].abbr || p[0].name : p[0].name || p[0].abbr) || '').toUpperCase()));
      f.appendChild(ez);
    });
    // The line to gain: as far as the distance ahead, at the goal line for "& Goal".
    if (s.homeBall != null && s.dist) f.appendChild(piece('fd-gain', x(left ? at - s.dist : at + s.dist)));
    f.appendChild(piece('fd-scrim', x(at)));
    if (s.homeBall != null) f.appendChild(piece('fd-arrow' + (left ? '' : ' right'), left ? x(at) - 6.6 : x(at) + 0.6));
    // The ball stands up off the turf (turned back by the field's tilt), with its shadow under it.
    var b = piece('fd-ball', x(at));
    b.appendChild(U.el('i', 'fd-shadow'));
    b.appendChild(U.el('b'));
    f.appendChild(b);
    return wrap;
  }

  /* The words beside the field: "1st & 10 at TEN 11" with who has the ball, or the short form for a card. */
  function words(g, short) {
    if (g && !g.sit && typeof Arena !== 'undefined') return Arena.words(g, short);
    if (!has(g)) return '';
    var s = g.sit;
    if (short) return s.short || s.text;
    // "1st & 10 at TEN 11  ·  DET ball": who has the ball, as the info panel's line under the down says it.
    var t = s.text || s.short, b = s.poss ? T('{x} ball', { x: s.poss }) : '';
    return t && b ? t + '  ·  ' + b : t || b;
  }

  /* The ESPN game a channel's programme is (My teams first, then any game the listing can be told to be), as the
     guide's details find it: for the info panel, which knows only the channel and its programme on now. */
  function gameFor(c, p) {
    if (!c || !p || typeof Sports === 'undefined') return null;
    var g = typeof Teams !== 'undefined' && Teams.espnOf ? Teams.espnOf(c, p) : null;
    if (!g && Sports.listingGame) g = Sports.listingGame(c, p);
    if (!g && Sports.gameNamed) g = Sports.gameNamed(c, p);
    if (!g && Sports.gameOn) g = Sports.gameOn(c);
    return g || null;
  }

  /* How far ESPN is taken to run ahead of the picture: a stream from a provider is commonly 30 to 60 seconds behind the
     broadcast, while ESPN's board comes in a little after the play.  Waiting this long keeps the field from showing a
     play before it's seen; a little late is better than a spoiler.  Not a setting: nobody knows their stream's delay.
     45 seconds still ran ahead of the picture on a real provider (Dec 13), so 75. */
  var AHEAD_MS = 75000;

  // How far behind ESPN the picture on screen is taken to be: AHEAD_MS, plus however far live pause has you behind live.
  function lag() {
    var w = typeof Player !== 'undefined' && Player.liveWindow ? Player.liveWindow() : null;
    return AHEAD_MS + (w && w.behind > 0 ? w.behind * 1000 : 0);
  }

  /* The game g as it stood when the picture now on screen was live, for the channel c you're watching: ESPN's answer
     from AHEAD_MS ago, plus however far live pause or rewind has you behind live.  Everything shown of it (score,
     clock, down, last play, who has the ball, the field) comes from that one answer, so they agree with each other
     and with the picture.  Until an answer that old is kept (the first moments on a channel): the oldest one kept,
     without its situation (no field), the nearest to the picture there is.  Another channel's game is as ESPN says
     it now. */
  function asWatched(g, c) {
    if (!g || !c || typeof Views === 'undefined' || !Views.playing || Views.playing.k !== c.k || !Sports.asSeen) return g;
    var seen = Sports.asSeen(g, lag());
    if (seen) return seen;
    var old = Sports.oldestSeen ? Sports.oldestSeen(g) : null;
    return Object.assign({}, old || g, { sit: null });
  }

  /* The game on the channel playing now (its programme on now), or null: the one the Sports screen shows as watched. */
  function watchedId() {
    var c = typeof Views !== 'undefined' && Views.mode === 'live' ? Views.playing : null;
    var nn = c && typeof Epg !== 'undefined' ? Epg.nowNext(c) : null, g = nn && nn.now ? gameFor(c, nn.now) : null;
    return g ? g.id : null;
  }

  /* A game as the Sports screen shows it: the game you're watching as it stood when the picture was live (asWatched),
     any other as ESPN says it now. */
  function shown(g) {
    var id = g && g.state === 'in' ? watchedId() : null;
    return id && id === g.id ? asWatched(g, Views.playing) : g;
  }

  return { el: el, has: has, words: words, watchedId: watchedId, gameFor: gameFor, asWatched: asWatched, shown: shown, lag: lag, AHEAD_MS: AHEAD_MS, _x: x };
})();
if (typeof module !== 'undefined') module.exports = Field;
