/* The Sports screen, in the side menu: today's games from ESPN (sports.js) as cards with the two teams' logos,
   records, the score and clock or the start, and which of your channels has it.  Rows: My teams (the games of
   the teams you follow, this week), Live now (every league), then a row per league (today's games, or
   tomorrow's when it has none today). Alpine skiing shows the FIS calendar and guide broadcasts, not scores.

   OK (or Red, or Info) opens the game's page.  Hold OK asks: remind me (a game not started yet), or watch it on
   one of your channels that has it.  Green follows one of
   the two teams.  Blue picks the leagues.  Scores update every 30 seconds while a game is live. */
var SportsHub = (function () {
  'use strict';
  var T = function (s, v) { return typeof I18n !== 'undefined' ? I18n.t(s, v) : String(s).replace(/\{([a-z])\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); };
  var RAW = function (s) { return typeof I18n !== 'undefined' ? I18n.raw(s) : s; };
  var $ = function (id) { return document.getElementById(id); };
  var rT = null, BOOT = Date.now(), openedAt = 0, loadedAt = 0, built = false, open_ = false, rows = [], row = 0, pos = {}, timer = null, sig = '', firstLoad = true, touched = false, failAt = 0;
  var CARD = 472;                                               // a card and the gap after it, px (app.css .sp-card)

  function build() {
    if (built) return;
    built = true;
    $('viewSports').innerHTML = '<div class="spo-head"><h1>' + T('Sports') + '</h1><span class="sp-sub" id="spSub"></span></div>' +
      '<div class="sp-rows" id="spRows"><div class="sp-stage" id="spStage"></div></div><div class="sp-empty hidden" id="spEmpty"></div><div class="sp-page hidden" id="spPage"></div>';
  }

  /* ---------- what's in the rows (Sports.rows) ---------- */
  function mine(g) { return Sports.follows(g); }
  function data() { return Sports.rows(T); }
  function signature(rs) {
    return rs.map(function (r) { return r.id + ':' + r.items.map(function (g) {
      var cs = Sports.channels(g), rec = (recOf(g, cs) || {}).status || '';
      if (g.alpine) return [g.id, g.state, g.s, g.tbd, g.name, g.alpine.discipline, g.alpine.gender, cs.length, cs[0] && cs[0].c.k, rec].join(';');
      return g.id + g.state + g.detail + (g.sit ? g.sit.text + g.sit.yl : '') + (typeof Arena !== 'undefined' && Arena.kind(g) ? 'a' + ((Arena._shots(g) || []).length) : '') +
        (Sports.hidden(g) ? 'H' : '') + g.teams.map(function (t) { return t.score; }).join('-') + '#' + cs.length + rec;
    }).join(','); }).join('|');
  }

  /* ---------- cards ---------- */
  function teamRow(g, t, o) {
    var hide = Sports.hidden(g), lose = !hide && g.state === 'post' && o && t.score != null && o.score != null && (g.text ? !!o.win : t.score < o.score);
    // Cricket's scores are written out ("245/6"): its winner is ESPN's, not the bigger number.
    var win = !hide && g.state === 'post' && o && t.score != null && o.score != null && (g.text ? !!t.win : t.score > o.score);
    var el = U.el('div', 'sp-team' + (lose ? ' lose' : '') + (win ? ' win' : ''));
    var lg = U.el('div', 'sp-logo');
    if (t.logo) { var im = new Image(); im.decoding = 'async'; im.alt = ''; im.onerror = function () { this.remove(); lg.textContent = t.abbr; }; im.src = t.logo; lg.appendChild(im); }
    else lg.textContent = t.abbr;
    el.appendChild(lg);
    var n = U.el('div', 'sp-name');
    // A ranked team's poll rank as "#4"; when either team has one, both rows keep the same room for it, so the names line up.
    if (t.rank || (o && o.rank)) n.appendChild(U.el('small', 'sp-rank', t.rank ? '#' + t.rank : ''));
    n.appendChild(document.createTextNode(RAW(t.name)));
    if (t.rec) n.appendChild(U.el('span', 'sp-rec', t.rec));
    // Who has the ball in a football game being played (field.js): a small football after the name.
    if (typeof Field !== 'undefined' && Field.has(g) && g.sit.poss && g.sit.poss === t.abbr) n.appendChild(U.el('i', 'sp-poss'));
    el.appendChild(n);
    if (g.state !== 'pre' && t.score != null && !hide) {
      // Cricket's "59/3 (14.4 ov)": the runs big, the overs small beside them, so the team's name keeps its room.
      var sc = U.el('div', 'sp-score' + (g.text ? ' text' : '')), parts = g.text ? /^(.*?)\s*(\([^)]*\))\s*$/.exec(String(t.score)) : null;
      sc.appendChild(document.createTextNode(parts ? parts[1] : String(t.score)));
      if (parts) sc.appendChild(U.el('small', '', parts[2]));
      el.appendChild(sc);
    }
    // The winner of a final: a mark beside the score (the loser is greyed).
    if (g.state === 'post' && !hide && o && t.score != null) el.appendChild(U.el('div', 'sp-win', win ? '◀' : ''));
    return el;
  }
  // A card's time with its date, in the TV's date format: "Sat, Nov 22  ·  1:00pm", "Final  ·  Fri, Nov 21".
  function cardWhen(g) {
    if (g.state === 'in') return status(g);
    if (g.state === 'post') return status(g) + '  ·  ' + U.dateShort(g.s);
    return U.dateShort(g.s) + '  ·  ' + Sports.when(g);
  }
  function status(g) {
    if (g.alpine && g.state === 'in') return T('On now');
    if (g.state !== 'pre' && Sports.hidden(g)) return g.state === 'in' ? T('On now, score hidden') : T('Played, score hidden');
    if (g.state === 'in') return g.detail.replace(/\s+-\s+/, ' ');
    // Cricket says how it ended ("New Zealand won by 6 wickets", "Match drawn").
    if (g.state === 'post') return g.text && g.detail ? g.detail : T('Final') + (/OT|SO|\/\d/.test(g.detail) ? ' ' + g.detail.replace(/^Final\/?/i, '') : '');
    var d = U.day(g.s);
    return (d === T('Today') ? '' : d + ' ') + Sports.when(g);
  }
  /* A small colour picture of the sport, on each card and before a league's row (32 x 32, flat, no ids). */
  var SPORT_ICON = {
    football: '<g transform="rotate(-35 16 16)"><ellipse cx="16" cy="16" rx="13.5" ry="8.2" fill="#8b4a22" stroke="#5a2c10" stroke-width="1"/><path d="M5 13.5C9 9.6 23 9.6 27 13.5C23 11.4 9 11.4 5 13.5Z" fill="#b0632f" opacity=".9"/><path d="M7.2 10.8v10.4M24.8 10.8v10.4" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/><path d="M11.5 16h9" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/><path d="M13 14.6v2.8M15 14.6v2.8M17 14.6v2.8M19 14.6v2.8" stroke="#fff" stroke-width="1.1" stroke-linecap="round"/></g>',
    basketball: '<circle cx="16" cy="16" r="13.5" fill="#f2862a" stroke="#8c3a0b" stroke-width="1"/><path d="M16 2.5v27M2.5 16h27M6.8 6.2C11.6 10.6 11.6 21.4 6.8 25.8M25.2 6.2C20.4 10.6 20.4 21.4 25.2 25.8" fill="none" stroke="#7a3008" stroke-width="1.3"/><ellipse cx="10.5" cy="9.5" rx="4" ry="2.2" transform="rotate(-35 10.5 9.5)" fill="#fff" opacity=".22"/>',
    hockey: '<path d="M7 3.5L20 21.5" stroke="#d9a065" stroke-width="3" stroke-linecap="round"/><path d="M25 3.5L12 21.5" stroke="#c98a4b" stroke-width="3" stroke-linecap="round"/><path d="M7 3.5l1.6 2.2M25 3.5l-1.6 2.2" stroke="#1d222b" stroke-width="3.2" stroke-linecap="round"/><path d="M18.6 19.6l2.6-.6c1 1 3 1.6 5.6 1.4 1 0 1.6.6 1.4 1.5l-.2.8c-.2.9-.9 1.4-1.9 1.4-3.6 0-6.4-1-8-3z" fill="#e8edf5" stroke="#1f2a44" stroke-width=".9"/><path d="M13.4 19.6l-2.6-.6c-1 1-3 1.6-5.6 1.4-1 0-1.6.6-1.4 1.5l.2.8c.2.9.9 1.4 1.9 1.4 3.6 0 6.4-1 8-3z" fill="#e8edf5" stroke="#1f2a44" stroke-width=".9"/><path d="M22.5 20.2v3M24.5 20.6v3M9.5 20.2v3M7.5 20.6v3" stroke="#3b82f6" stroke-width="1"/><ellipse cx="16" cy="28" rx="5.2" ry="2" fill="#05070a"/><rect x="10.8" y="25.8" width="10.4" height="2.2" fill="#151a22"/><ellipse cx="16" cy="25.8" rx="5.2" ry="2" fill="#363d4a"/><ellipse cx="14.8" cy="25.3" rx="2" ry=".55" fill="#fff" opacity=".22"/>',
    baseball: '<circle cx="16" cy="16" r="13.5" fill="#fbf8f0" stroke="#c9c2b2" stroke-width="1"/><path d="M8.2 5.2C12.6 10 12.6 22 8.2 26.8M23.8 5.2C19.4 10 19.4 22 23.8 26.8" fill="none" stroke="#d8352a" stroke-width="1.2"/><path d="M8.2 5.2C12.6 10 12.6 22 8.2 26.8M23.8 5.2C19.4 10 19.4 22 23.8 26.8" fill="none" stroke="#d8352a" stroke-width="3.4" stroke-dasharray=".8 2.1"/><ellipse cx="11" cy="9" rx="4" ry="2" transform="rotate(-35 11 9)" fill="#fff" opacity=".7"/>',
    soccer: '<circle cx="16" cy="16" r="13.5" fill="#fff" stroke="#2a2f38" stroke-width="1.1"/><path d="M16 11.3l4.5 3.2-1.7 5.3h-5.6l-1.7-5.3z" fill="#1d222b"/><path d="M16 11.3V6.4M20.5 14.5l4.6-1.6M18.8 19.8l2.9 4M13.2 19.8l-2.9 4M11.5 14.5l-4.6-1.6" stroke="#2a2f38" stroke-width="1"/><path d="M12.6 3.4L16 5.9l3.4-2.5A13.5 13.5 0 0 0 12.6 3.4zM26.7 10.4l-1.2 4 2.5 3.3a13.5 13.5 0 0 0-1.3-7.3zM24.6 26.4l-1.2-4.1-4.1-.2-1.2 7.1a13.5 13.5 0 0 0 6.5-2.8zM7.4 26.4a13.5 13.5 0 0 0 6.5 2.8l-1.2-7.1-4.1.2zM5.3 10.4A13.5 13.5 0 0 0 4 17.7l2.5-3.3z" fill="#1d222b"/>',
    ski: '<path d="M2.5 27.5L12 10l5 8 3.5-5 9 14.5z" fill="#5b7fb8" stroke="#2f4a78" stroke-width="1"/><path d="M12 10l-3.2 5.9 2.4-1.2 1.6 1.6 1.9-1.6 1.6 1.3zM20.5 13l-2 2.9 1.6-.6 1.2 1 1.1-.9z" fill="#fff"/><path d="M5 30.5l11-4.4M10 31l11-4.4" stroke="#e8edf6" stroke-width="1.6" stroke-linecap="round"/>',
    racing: '<path d="M6.5 3.5v26" stroke="#aab3c2" stroke-width="2" stroke-linecap="round"/><path d="M7.5 5c4-1.6 8 1.6 12 0s6-1 8 0v12.5c-2-1-4-1.6-8 0s-8-1.6-12 0z" fill="#fff" stroke="#2a2f38" stroke-width=".8"/><path d="M7.5 5c1.3-.5 2.7-.6 4-.4v4.2c-1.3-.2-2.7-.1-4 .4zM15.5 5.6c1.3.3 2.7.3 4-.1v4.1c-1.3.4-2.7.4-4 .1zM11.5 8.8c1.4.2 2.7.6 4 .9v4.2c-1.3-.3-2.6-.7-4-.9zM19.5 9.6c1.3-.4 2.6-.7 4-.7v4.2c-1.4 0-2.7.3-4 .7zM7.5 13.2c1.3-.5 2.7-.6 4-.4v4.2c-1.3-.2-2.7-.1-4 .4zM15.5 13.9c1.3.3 2.7.3 4-.1v4.1c-1.3.4-2.7.4-4 .1zM23.5 4.6c1.4-.1 2.7.1 4 .4v3.9c-1.3-.3-2.6-.5-4-.4zM23.5 12.9c1.4-.1 2.7.1 4 .4v4.2c-1.3-.3-2.6-.5-4-.4z" fill="#1d222b"/>'
  };
  // The sport of a league, for its icon: ESPN's path ("football/nfl"), or Alpine skiing's own.
  function sportOf(lg) { if (lg === 'alpine') return 'ski'; var l = Sports.league(lg); return l && l.path ? l.path.split('/')[0] : ''; }
  function sportIcon(lg, cls) {
    var k = sportOf(lg), svg = SPORT_ICON[k];
    var s = U.el('span', 'sp-sic' + (cls ? ' ' + cls : ''));
    if (svg) s.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true">' + svg + '</svg>';
    return s;
  }
  // A team's colour as CSS, from ESPN's six hex digits; white and near-black ones take their other colour.
  function teamColor(t) {
    var ok = function (c) { return /^[0-9a-f]{6}$/i.test(c || '') && !/^(ffffff|000000)$/i.test(c); };
    var c = ok(t.color) ? t.color : ok(t.alt) ? t.alt : '';
    return c ? '#' + c : '';
  }
  /* One game card on the Sports screen: the teams' colour stripe, logos, names, score or start time, the league and
     the best channel of yours that has it. */
  function card(g, r, ri, i) {
    // The game you're watching as it stood when the picture was live (field.js shown): score and field agree with it.
    if (!g.alpine && typeof Field !== 'undefined') g = Field.shown(g);
    var cs = Sports.channels(g), best = cs[0];
    var el = U.el('div', 'sp-card' + (g.state === 'in' ? ' live' : g.state === 'post' ? ' post' : ''));
    // The two teams' colours along the top edge, half each (ESPN's colours; none for a race or an event).
    var c0 = g.teams.length === 2 && teamColor(g.teams[0]), c1 = c0 && teamColor(g.teams[1]);
    if (c0 && c1) { var st = U.el('i', 'sp-stripe'); st.style.background = 'linear-gradient(90deg,' + c0 + ' 50%,' + c1 + ' 50%)'; el.appendChild(st); }
    if (r.id !== 'mine' && mine(g)) el.appendChild(U.el('span', 'sp-mine', T('MY TEAM')));
    // Recording now, or set to record (on any of your channels with it).
    var rr = recOf(g, cs);
    if (rr) { var rb = U.el('span', 'sp-recb' + (rr.status === 'recording' ? ' on' : '')); rb.appendChild(U.el('i')); rb.appendChild(document.createTextNode(rr.status === 'recording' ? T('REC') : T('RECORDING SET'))); el.appendChild(rb); }
    if (g.teams.length === 2) { el.appendChild(teamRow(g, g.teams[0], g.teams[1])); el.appendChild(teamRow(g, g.teams[1], g.teams[0])); }
    else {
      el.appendChild(U.el('div', 'sp-event', RAW(g.name)));
      if (g.alpine) el.appendChild(U.el('div', 'sp-venue', Sports.alpineLabel(g, T)));
      // A race weekend's session (sports.js race): which one, then its first three once it has run.
      if (g.session) el.appendChild(U.el('div', 'sp-venue', T(g.session) + (g.top && g.top.length ? '' : g.venue ? '  ·  ' + g.venue : '')));
      if (g.session && g.top && g.top.length) el.appendChild(U.el('div', 'sp-venue', RAW(g.top.join('   '))));
      else if (!g.session && g.venue) el.appendChild(U.el('div', 'sp-venue', RAW(g.venue)));
    }
    // A football game being played: a small field under the teams (field.js), and the down beside the clock.  Hockey and
    // basketball: their latest shots on a small rink or court (arena.js), read once a minute; not on a TV short of
    // memory, where a summary each is too much (the game you're watching still has them).
    if (typeof Arena !== 'undefined' && !(typeof Player !== 'undefined' && Player.memSafe)) Arena.want(g, 60000);
    var fd = typeof Field !== 'undefined' ? Field.el(g, 'mini') : null;
    if (fd) { el.classList.add('has-field'); el.appendChild(fd); }
    el.appendChild(sportIcon(g.lg, 'card'));     // bottom right, beside the time and channel
    var meta = U.el('div', 'sp-meta');
    if (g.state === 'in' && !g.alpine) meta.appendChild(U.el('span', 'sp-live', T('LIVE')));
    if (r.id === 'mine' || r.id === 'live' || r.id === 'recent') { var L = Sports.league(g.lg); meta.appendChild(U.el('span', 'sp-lg', L.short || L.name)); }
    meta.appendChild(U.el('span', g.alpine && g.state === 'in' ? 'sp-live' : 'sp-st', cardWhen(g) + (fd && Field.words(g, true) ? '  ·  ' + Field.words(g, true) : '')));
    var ch = U.el('span', 'sp-ch' + (best ? '' : ' none'));
    if (best) { ch.appendChild(U.el('i', 'sp-dot')); ch.appendChild(U.el('em', '', RAW(Library.name(best.c)) + (cs.length > 1 ? '  +' + (cs.length - 1) : '') + (best.hid ? '  ·  ' + T('in a hidden group') : ''))); }
    else if (g.state !== 'post') ch.appendChild(U.el('em', '', g.nets.length ? RAW(g.nets[0]) + ' · ' + T('not on your channels') : T('not on your channels')));
    meta.appendChild(ch);
    el.appendChild(meta);
    el._g = g;
    el.addEventListener('click', function () { row = ri; pos[r.id] = i; draw(); if (g.alpine) page(g); else watch(g); });
    return el;
  }

  /* Draws the Sports screen's rows of games (live, your teams, each league), keeping the focus on the same game when
     the rows come again, or on the first until you move. */
  function render(force) {
    if (!built) return;
    var rs = data(), leagues = Sports.leagues(), sub = leagues.map(function (l) { return T(l.name); }).join('  ·  ');
    var failed = !rs.length && failing(), err = failed && Sports.errOf(failed.id);
    var s = sub + '|' + signature(rs) + (rs.length ? '' : '|' + firstLoad + '|' + (err || ''));
    if (!force && s === sig) return;
    // Until you move, the first game of the first row (games arriving while it loads would move you along).
    if (!touched) { row = 0; pos = {}; }
    var wasRow = touched && rows[row] && rows[row].id, was = wasRow && rows[row].items[pos[wasRow] || 0];
    rows = rs; sig = s; hs = null;
    var stage = $('spStage'); stage.innerHTML = '';
    var empty = !rows.length;
    $('spEmpty').classList.toggle('hidden', !empty);
    $('spRows').classList.toggle('hidden', empty);
    $('spSub').textContent = sub;
    if (empty) {
      $('spEmpty').innerHTML = '';
      $('spEmpty').appendChild(U.el('b', '', firstLoad ? T('Getting today\'s games…') : failed ? (failed.id === 'alpine' ? T(failed.name) : T('Scores couldn\'t be loaded')) : T('No games today in your leagues')));
      // FIS is named only when Alpine skiing is one of the leagues shown (it's off until turned on with Blue).
      var ski = leagues.some(function (l) { return l.id === 'alpine'; });
      $('spEmpty').appendChild(U.el('p', '', err ? T(err) : ski ? T('Blue picks the leagues.  Scores come from ESPN.  The Alpine skiing schedule comes from FIS.') : T('Blue picks the leagues.  Scores come from ESPN.')));
      if (failed && !firstLoad) $('spEmpty').appendChild(failButtons());
      // While the first scores load: a row of empty cards where the games will be, so the screen reads as loading.
      if (firstLoad) { var sk = U.el('div', 'sp-skel'); for (var k = 0; k < 3; k++) sk.appendChild(U.el('div', 'sp-card sp-ghost')); $('spEmpty').appendChild(sk); }
      hints(); return;
    }
    rows.forEach(function (r, ri) {
      var shelf = U.el('div', 'sp-shelf'), track = U.el('div', 'sp-track');
      var h = U.el('h3', r.id === 'live' ? 'live' : '', '');   // Live now: a red dot in front of its heading
      if (/^lg:/.test(r.id)) h.appendChild(sportIcon(r.id.slice(3), 'big'));
      h.appendChild(document.createTextNode(r.title)); h.appendChild(U.el('span', 'sp-rsub', r.sub)); shelf.appendChild(h);
      r.items.forEach(function (g, i) { track.appendChild(card(g, r, ri, i)); });
      shelf.appendChild(track);
      stage.appendChild(shelf);
    });
    // The same row and game as before an update.
    var same = wasRow ? rows.map(function (r) { return r.id; }).indexOf(wasRow) : -1;
    if (same >= 0) {
      row = same;
      var at = was ? rows[same].items.map(function (g) { return g.id; }).indexOf(was.id) : -1;
      pos[wasRow] = at >= 0 ? at : Math.min(pos[wasRow] || 0, rows[same].items.length - 1);
    } else row = Math.min(row, rows.length - 1);
    draw();
  }
  /* Only the cards that can be on screen are painted (the rest keep their place, hidden): a row of 40 games is
     18,000 px wide, and the TV drew every card of every row as the page slid, which made ▲ ▼ and ◀ ▶ lag.  Rows
     out of sight are hidden whole.  Classes change only where the window moved. */
  var NEAR = 3, AHEAD = 6;
  function paintOnly(el, tr, ri) {
    var off = ri < row - 1 || ri > row + 3;
    if (el.classList.contains('sp-far') !== off) el.classList.toggle('sp-far', off);
    if (off) return;
    var p = pos[rows[ri].id] || 0, a = Math.max(0, p - 2 - NEAR), b = Math.max(0, p - 2) + AHEAD, win = a + ':' + b;
    if (tr._win === win) return;
    tr._win = win;
    var cards = tr.children;
    for (var i = 0; i < cards.length; i++) { var far = i < a || i > b; if (cards[i]._far !== far) { cards[i]._far = far; cards[i].classList.toggle('sp-far', far); } }
  }
  function current() { var r = rows[row]; return r && r.items[pos[r.id] || 0]; }
  var hs = null;
  function draw() {
    var shelves = document.querySelectorAll('#spStage .sp-shelf');
    // Only what changed: the card that had focus, the one that has it, and each row's slide (set when it moves).
    var old = document.querySelector('#spStage .sp-card.focus'), shelf = shelves[row], r0 = rows[row];
    var now_ = shelf && r0 ? shelf.querySelectorAll('.sp-card')[pos[r0.id] || 0] : null;
    if (old && old !== now_) old.classList.remove('focus');
    if (now_) now_.classList.add('focus');
    shelves.forEach(function (el, ri) {
      var r = rows[ri], x = 'translateX(' + (-Math.max(0, (pos[r.id] || 0) - 2) * CARD) + 'px)', tr = el.querySelector('.sp-track');
      if (tr.style.transform !== x) tr.style.transform = x;
      if (el.classList.contains('active') !== (ri === row)) el.classList.toggle('active', ri === row);
      paintOnly(el, tr, ri);
    });
    // Shelf heights read once per redraw (reading them on every press makes the TV lay the page out again).
    if (!hs || hs.length !== shelves.length) hs = [].map.call(shelves, function (x) { return x.offsetHeight; });
    var y = 0; for (var i = 0; i < row && i < hs.length; i++) y += hs[i];
    $('spStage').style.transform = 'translateY(' + (-Math.max(0, y - (row ? hs[row - 1] * 0.35 : 0))) + 'px)';
    hints();
  }
  function hints() {
    if (!open_ || Views.tab !== 'sports') return;
    var g = current();
    if (!g) return UI.hints((stuck() ? [['', 'OK  select', 'ok']] : []).concat([['', 'Back  menu', 'back'], ['blue', 'Rows and leagues']]));
    if (g.alpine) {
      var cs = Sports.channels(g), future = cs.length && g.state === 'pre' && !g.tbd && g.s > Date.now();
      return UI.hints([['', 'OK  select', 'ok']].concat(cs.length ? [['', future ? 'Hold OK  remind me or watch' : 'Hold OK  watch', 'hold']] : [], future ? [['yellow', 'Remind me']] : [], [['blue', 'Rows and leagues']]));
    }
    UI.hints([['', 'OK  the game', 'ok'], ['', g.state === 'pre' && g.s > Date.now() ? 'Hold OK  remind me or watch' : 'Hold OK  watch', 'hold'], ['yellow', 'Remind me'], ['green', 'Follow a team'], ['blue', 'Rows and leagues']]);
  }

  /* ---------- doing things ---------- */
  /* Watching: fullscreen, and Back from it comes back here, to the game's page when it was watched from there
     (views.js exitFull calls resume). */
  var backTo = null;
  /* Plays c for game g (Back returns to its card); the channels of g, or of game `of`, follow it, so one that
     doesn't start moves on to the next (Views.playChain). */
  function play(c, g, of) {
    of = of || g;
    // Watching a channel for this game tells which game it carries (a station with two network games on, Sports.pin).
    if (of && !of.alpine && Sports.pin) Sports.pin(c, of);
    var matches = of ? Sports.channels(of) : [];
    if (of && of.alpine && !matches.some(function (x) { return x.c.k === c.k; })) {
      U.toast(T('{x} isn\'t on your channels', { x: Sports.title(of) }));
      if (gp) drawPage();
      return false;
    }
    if (g && gp && gp.g.id === g.id) closePage(true);
    backTo = g ? g.id : null;
    var cs = matches.map(function (x) { return x.c; });
    var rest = cs.filter(function (x) { return x.k !== c.k; });
    if (Views.playChain && rest.length) Views.playChain([c].concat(rest), 'game'); else Views.startChannel(c, false, function () { Views.goFull(); });
    return true;
  }
  function watch(g) {
    touched = true;                                      // Back from the player: the same card
    var cs = Sports.channels(g);
    if (!cs.length) { U.toast(g.nets.length ? T('{x} isn\'t on your channels: it\'s on {y}', { x: Sports.title(g), y: g.nets.slice(0, 3).join(', ') }) : T('{x} isn\'t on your channels', { x: Sports.title(g) }), 6000); return; }
    if (g.state === 'pre' && g.s > Date.now() + 300000) return askRemind(g, cs);
    play(cs[0].c, null, g);
  }
  /* Hold OK on a card: watch it or be reminded.  A reminder only for a game that hasn't started, and every
     channel of yours that has it (up to four). */
  /* Hold OK on a card: remind, watch or record, then what the colour buttons do (Follow a team, Rows and leagues), so a
     remote without colour buttons reaches them too (issue #546: a Canal+ box's remote has none). */
  function quick(g) {
    touched = true;
    askRemind(g, Sports.channels(g));
  }
  function askRemind(g, cs) {
    var c = cs.length ? cs[0].c : null, set = c && has(g, c), items = [];
    if (c && g.state === 'pre' && g.s > Date.now() && (!g.alpine || !g.tbd)) items.push({ label: set ? T('Cancel the reminder') : T('Remind me at {x}', { x: U.hhmm(g.s) }), sub: T('on {x}', { x: Library.name(c) }), icon: set ? 'belloff' : 'bell', action: function () { remind(g, c); } });
    cs.slice(0, 4).forEach(function (x) { items.push({ label: T('Watch {x} now', { x: Library.name(x.c) }), icon: 'play', action: function () { play(x.c, null, g); } }); });
    var rec = cs.length ? recordItem(g, cs) : null; if (rec) items.push({ label: T(rec.label), sub: rec.sub, icon: rec.icon, action: rec.action });
    if (!cs.length) items.push({ label: T('Not on your channels'), sub: g.nets.length ? RAW(g.nets.slice(0, 3).join(', ')) : '', icon: 'info', action: function () {} });
    if (!g.alpine) items.push({ label: T('Follow a team'), icon: 'star', action: function () { follow(g); } });
    items.push({ label: T('Rows and leagues'), icon: 'list', action: pickLeagues });
    items.push({ label: T('Cancel'), icon: 'close', current: true });
    UI.menu(RAW(Sports.title(g)) + ',  ' + (g.state === 'pre' ? U.day(g.s) + ' ' + Sports.when(g) : status(g)), items);
  }
  /* Record on a USB drive (when recording is set up): the guide's programme for the game on your best channel,
     else the game's time (3 1/2 hours) on it.  null without recording, or for a game that's over. */
  function recOf(g, cs) {
    if (typeof Record === 'undefined' || !Record.of || g.state === 'post') return null;
    for (var i = 0; i < cs.length; i++) { var x = cs[i], r = null; try { r = Record.of(x.c, x.p || { s: g.s, e: g.s + 3.5 * 3600e3, t: Sports.title(g) }); } catch (e) {} if (r) return r; }
    return null;
  }
  function recordItem(g, cs) {
    if (typeof Record === 'undefined' || !Record.menuItem || g.state === 'post' || !cs.length) return null;
    var x = cs.filter(function (y) { return y.p; })[0] || cs[0];
    var p = x.p || { s: g.s, e: g.s + 3.5 * 3600e3, t: Sports.title(g) };
    try { return Record.menuItem(x.c, p); } catch (e) { return null; }
  }
  function has(g, c) { return Sports.reminded(g, c); }
  function remind(g, c) {
    var on = Sports.remind(g, c);
    if (on === null) return U.toast(T('Reminders are for games that haven\'t started'));
    U.toast(on ? T('Reminder set for {x} on {y}', { x: U.hhmm(g.s), y: Library.name(c) }) : T('Reminder cancelled'));
    render(true);
  }
  function follow(g) {
    // A race weekend's session: Formula 1 itself (its sessions go to My teams; which ones is in Settings > Sports).
    if (g.session && Teams.F1) {
      var f1on = Teams.follows(Teams.F1);
      return UI.menu(T('Follow a team'), [{ label: T('Formula 1'), sub: f1on ? T('Following  ·  OK stops') : T('Its sessions in My teams, with reminders if you want them'), action: function () {
        Teams.follow(Teams.F1, !f1on); if (Views.refreshLists) Views.refreshLists(true); U.toast(f1on ? T('Not following {x}', { x: T('Formula 1') }) : T('Following {x}', { x: T('Formula 1') })); render(true);
      } }]);
    }
    var ts = g.teams.filter(function (t) { return t.id; });
    if (!ts.length) { U.toast(T('These teams can\'t be followed yet')); return; }
    UI.menu(T('Follow a team'), ts.map(function (t) {
      var on = Teams.follows(t.id);
      return { label: RAW(t.full || t.name), sub: on ? T('Following  ·  OK stops') : T('Its games in My teams, with reminders if you want them'), current: false, action: function () { Teams.follow(t.id, !on); if (Views.refreshLists) Views.refreshLists(true); U.toast(on ? T('Not following {x}', { x: t.full || t.name }) : T('Following {x}', { x: t.full || t.name })); render(true); } };
    }));
  }
  /* A row shown, hidden or moved: the page behind the menu changes at once (it waited until the menu closed, and
     then for ESPN, so a change looked lost until Sports was opened again).  A league just shown is read from ESPN
     if it hasn't been, and drawn when it comes. */
  function rowsChanged() {
    if (!open_) return;
    render(true);
    Sports.refresh(false, function () { if (open_) render(true); });
  }
  /* Blue: the rows of Sports in their order.  OK on one: show or hide a league, move it up, down or to the top. */
  function pickLeagues() {
    function list(at) {
      var on = Sports.leagues().map(function (l) { return l.id; }), rs = Sports.rowOrder();
      UI.menu(T('Rows on Sports'), rs.map(function (r, i) {
        var shown = !r.league || on.indexOf(r.league) >= 0;
        return { label: (shown ? '✓  ' : '      ') + T(r.name), sub: r.league ? (shown ? T('Shown on Sports') : T('Hidden from Sports')) : T('always shown when it has games'), current: i === at, action: function () { setTimeout(function () { one(rs, i, on); }, 0); } };
      }), function () { load(true); }, { sub: T('OK on a row: show, hide or move it') });
    }
    function one(rs, i, on) {
      var r = rs[i], ids = rs.map(function (x) { return x.id; }), shown = !r.league || on.indexOf(r.league) >= 0;
      function move(to) { ids.splice(to, 0, ids.splice(i, 1)[0]); Sports.setOrder(ids); rowsChanged(); setTimeout(function () { list(to); }, 0); }
      var items = [];
      if (r.league) items.push({ label: shown ? T('Hide {x}', { x: T(r.name) }) : T('Show {x}', { x: T(r.name) }), icon: shown ? 'hide' : 'eye', action: function () { if (shown) on.splice(on.indexOf(r.league), 1); else on.push(r.league); Sports.setLeagues(on); rowsChanged(); setTimeout(function () { list(i); }, 0); } });
      if (i > 0) items.push({ label: T('Move up'), icon: 'move', action: function () { move(i - 1); } });
      if (i < rs.length - 1) items.push({ label: T('Move down'), icon: 'move', action: function () { move(i + 1); } });
      if (i > 0) items.push({ label: T('Move to the top'), icon: 'move', action: function () { move(0); } });
      items.push({ label: T('Back'), icon: 'back', action: function () { setTimeout(function () { list(i); }, 0); } });
      UI.menu(T(r.name), items, function () { load(true); });
    }
    list(0);
  }

  /* ---------- a game's page (OK, Red or Info on a card) ----------
     The score big in the two teams' colours, then buttons: Watch on your best channel, a reminder, follow, hide
     or show the score.  Under them the box score by period with each team's leaders, every channel of yours that
     has the game, and the standings of the teams' division or conference.  ◀ ▶ along the buttons, ▼ to the
     channels, OK, Back to the games. */
  var gp = null;
  function page(g) {
    if (!g) return;
    touched = true;                                      // Back from the page: the same card
    gp = { g: g, zone: 'btns', b: 0, ci: 0, sum: null, t: 0 };
    $('spPage').classList.remove('hidden');
    UI.setHandler(pageKeys);
    drawPage();
    if (!g.alpine) loadPage(true);
  }
  /* Each live game's box scores as read, for a few minutes: the game you're watching shows the one from when the
     picture on screen was live (field.js lag), so its box score agrees with its score and field. */
  var sumHist = {};
  function keepSum(id, v) {
    if (!v) return;
    var h = sumHist[id] || (sumHist[id] = []), now = Date.now();
    h.push({ t: now, v: v });
    while (h.length && h[0].t < now - 10 * 60000) h.shift();
  }
  // The box score for g as drawn: delayed when g is the game you're watching (shown gave a copy), else the newest.
  function sumFor(g, live, sum) {
    if (g === live || typeof Field === 'undefined') return sum;
    var h = sumHist[live.id] || [], t = Date.now() - Field.lag(), out = null;
    h.forEach(function (x) { if (x.t <= t) out = x.v; });
    return out || (h[0] && h[0].v) || sum;
  }
  function loadPage(first) {
    if (!gp) return;
    var mine_ = gp;
    Sports.summary(gp.g, !first).then(function (v) { keepSum(mine_.g.id, v); if (gp !== mine_) return; gp.sum = v; drawPage(); });
    clearTimeout(gp.t);
    gp.t = setTimeout(function () {
      if (gp !== mine_) return;
      var nx = Sports.byId(mine_.g.id); if (nx) mine_.g = nx;
      if (mine_.g.state === 'in') { Sports.refreshToday([mine_.g.lg], false).then(function () { var n2 = Sports.byId(mine_.g.id); if (n2 && gp === mine_) mine_.g = n2; loadPage(false); }); } else loadPage(false);
    }, mine_.g.state === 'in' ? Sports.LIVE_MS : 120000);
  }
  // quiet: leaving for the player (nothing to draw behind it).
  function closePage(quiet) { if (gp) clearTimeout(gp.t); gp = null; $('spPage').classList.add('hidden'); $('spPage').innerHTML = ''; if (quiet) return; UI.setHandler(keys); render(true); }
  // The buttons on a game's page: watch, record, remind, follow each team, and hide or show the score.
  function buttons(g) {
    var cs = g.state === 'post' ? [] : Sports.channels(g), out = [], later = g.state === 'pre' && g.s > Date.now() + 300000;
    if (cs.length) out.push({ label: later ? T('Watch now') : T('Watch'), icon: 'play', run: function () { play(cs[0].c, gp.g); } });
    var rec = recordItem(g, cs); if (rec) out.push({ label: T(rec.label), icon: rec.icon, run: function () { rec.action(); setTimeout(drawPage, 400); } });
    if (cs.length && (g.alpine ? g.state === 'pre' && !g.tbd && g.s > Date.now() : later)) out.push({ label: has(g, cs[0].c) ? T('Cancel the reminder') : T('Remind me'), icon: 'bell', run: function () { remind(g, cs[0].c); drawPage(); } });
    if (g.alpine) {
      // On channels only in hidden groups: show those groups again, so the race and its channels are in your lists.
      if (cs.length && cs[0].hid) out.push({ label: T('Show the group'), icon: 'eye', run: function () {
        var ids = []; cs.forEach(function (x) { if (ids.indexOf(x.c.g) < 0) ids.push(x.c.g); });
        Library.hideGroups(ids, false);
        if (Views.refreshLists) Views.refreshLists(true);
        U.toast(T('Shown again in your lists'), 3000);
        gp.g = Sports.byId(gp.g.id) || gp.g; drawPage();
      } });
      out.push({ label: T('Schedule from FIS') + '  ·  fis-ski.com', href: 'https://www.fis-ski.com/' });
      out.push({ label: T('Back'), run: closePage });
      return { list: out, cs: cs };
    }
    g.teams.filter(function (t) { return t.id; }).forEach(function (t) {
      var on = Teams.follows(t.id);
      out.push({ label: on ? T('Following {x}', { x: t.name }) : T('Follow {x}', { x: t.name }), icon: 'star', run: function () { Teams.follow(t.id, !on); if (Views.refreshLists) Views.refreshLists(true); drawPage(); } });
    });
    if (g.state !== 'pre') {
      if (Sports.hidden(g)) out.push({ label: T('Show the score'), icon: 'eye', run: function () { Sports.reveal(g); drawPage(); } });
      else if (g.teams.some(function (t) { return t.id && Teams.follows(t.id); })) {
        var ft = g.teams.filter(function (t) { return t.id && Teams.follows(t.id); })[0], hid = Sports.hidesTeam(ft.id);
        out.push({ label: hid ? T('Show scores') : T('Hide scores'), icon: 'hide', run: function () { Sports.hideTeam(ft.id, !hid); drawPage(); } });
      }
    } else g.teams.filter(function (t) { return t.id && Teams.follows(t.id); }).slice(0, 1).forEach(function (ft) {
      var hid = Sports.hidesTeam(ft.id);
      out.push({ label: hid ? T('Show scores') : T('Hide scores'), icon: 'hide', run: function () { Sports.hideTeam(ft.id, !hid); drawPage(); } });
    });
    return { list: out, cs: cs };
  }
  function abIdx(g, ab) { for (var i = 0; i < g.teams.length; i++) if (g.teams[i].abbr === ab) return i; return 9; }
  function hex(c, a) { return /^[0-9a-f]{6}$/i.test(c || '') ? 'rgba(' + parseInt(c.slice(0, 2), 16) + ',' + parseInt(c.slice(2, 4), 16) + ',' + parseInt(c.slice(4, 6), 16) + ',' + a + ')' : 'rgba(40,50,80,' + a + ')'; }
  /* Draws a game's page (Sports > OK on a game): the score in the teams' colours, the buttons, the box score with
     each team's leaders, the channels of yours that have it and the standings. */
  function drawPage() {
    if (!gp) return;
    var g = !gp.g.alpine && typeof Field !== 'undefined' ? Field.shown(gp.g) : gp.g, el = $('spPage'), hide = Sports.hidden(g), bt = buttons(g), sum = g.alpine ? null : sumFor(g, gp.g, gp.sum);
    if (g.alpine) airingRedraw(bt.cs);
    gp.btns = bt.list; gp.cs = bt.cs;
    gp.b = Math.min(gp.b, Math.max(0, bt.list.length - 1)); gp.ci = Math.min(gp.ci, Math.max(0, bt.cs.length - 1));
    if (gp.zone === 'chans' && !bt.cs.length) gp.zone = 'btns';
    el.innerHTML = '';
    var root = el; el = U.el('div', 'sp-scroll'); root.appendChild(el);
    var a = g.teams[0] || {}, h = g.teams[1] || {};
    // A final with a winner (not a tie, not hidden): { w: 0 | 1 }.
    var fin = g.text ? (g.state === 'post' && !hide && (a.win || h.win) ? { w: a.win ? 0 : 1 } : null)
      : g.state === 'post' && !hide && g.teams.length === 2 && a.score != null && h.score != null && a.score !== h.score ? { w: a.score > h.score ? 0 : 1 } : null;
    var hero = U.el('div', 'sp-hero' + (g.alpine ? ' sp-alpine' : ''));
    // Each team's side in its colour.
    // Deepened, so a logo in the same colour (UCLA's blue on blue) still stands out.
    var deep = function (c) { if (!/^[0-9a-f]{6}$/i.test(c || '')) return ''; var rgb = [0, 2, 4].map(function (i) { return parseInt(c.slice(i, i + 2), 16); }), l = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255, f = l > 0.25 ? 0.5 : l > 0.12 ? 0.75 : 1; return [0, 2, 4].map(function (i) { var v = Math.round(parseInt(c.slice(i, i + 2), 16) * f); return ('0' + v.toString(16)).slice(-2); }).join(''); };
    hero.style.background = 'linear-gradient(100deg,' + hex(deep(a.color), 1) + ' 0%,' + hex(deep(a.color), 0.9) + ' 28%,rgba(11,14,26,.92) 45%,rgba(11,14,26,.92) 55%,' + hex(deep(h.color), 0.9) + ' 72%,' + hex(deep(h.color), 1) + ' 100%)';
    [a, h].forEach(function (t, i) {
      if (!t.name) return;
      var sd = U.el('div', 'sp-side ' + (i ? 'r' : 'l') + (fin ? (i === fin.w ? ' won' : ' lost') : ''));
      if (t.logo) { var im = new Image(); im.src = t.logo; im.alt = ''; im.onerror = function () { this.remove(); }; sd.appendChild(im); }
      var nm = U.el('b', '', RAW(t.name)); nm.setAttribute('data-raw', ''); sd.appendChild(nm);
      // Who has the ball in a football game being played (field.js): a football after the name, as on the cards.
      if (typeof Field !== 'undefined' && Field.has(g) && g.sit.poss && g.sit.poss === t.abbr) nm.appendChild(U.el('i', 'sp-poss big'));
      // The poll rank in words ("Ranked #4"), beside the record, rather than a bare number by the name.
      sd.appendChild(U.el('small', '', [t.rank ? T('Ranked') + ' #' + t.rank : '', t.rec, i ? T('Home') : T('Away')].filter(Boolean).join('  ·  ')));
      if (fin && i === fin.w) sd.appendChild(U.el('i', 'sp-wbadge', T('Winner')));
      hero.appendChild(sd);
    });
    var mid = U.el('div', 'sp-mid');
    if (g.teams.length === 2 && g.state !== 'pre' && !hide) {
      // A final: the loser's score greyed.
      var big = U.el('div', 'sp-big');
      big.appendChild(U.el('span', fin && fin.w !== 0 ? 'lost' : '', a.score != null ? String(a.score) : ''));
      big.appendChild(document.createTextNode('  –  '));
      big.appendChild(U.el('span', fin && fin.w !== 1 ? 'lost' : '', h.score != null ? String(h.score) : ''));
      mid.appendChild(big);
      // A football game being played: the field under the score (field.js), the banner made tighter for it; hockey and
      // basketball: the rink or court with the latest shots (arena.js; loadPage reads the summary they come in).
      var fd = typeof Field !== 'undefined' ? Field.el(g, 'mid') : null;
      hero.classList.toggle('has-field', !!fd);
      if (fd) mid.appendChild(fd);
    }
    else if (g.teams.length !== 2) {
      mid.appendChild(U.el('div', 'sp-big ev', RAW(g.name)));
      if (g.alpine) mid.appendChild(U.el('div', 'sp-note', Sports.alpineLabel(g, T)));
      if (g.session) mid.appendChild(U.el('div', 'sp-note', T(g.session) + (g.top && g.top.length ? '   ·   ' + g.top.join('   ') : '') + (g.venue ? '   ·   ' + g.venue : '')));
    }
    else mid.appendChild(U.el('div', 'sp-big pre', g.state === 'pre' ? Sports.when(g) : T('Score hidden')));
    var line = U.el('div', 'sp-wline');
    if (g.state === 'in' && !g.alpine) line.appendChild(U.el('span', 'sp-live', T('LIVE')));
    line.appendChild(U.el('span', 'sp-whtx', g.alpine ? cardWhen(g) : [g.state === 'pre' ? '' : status(g), typeof Field !== 'undefined' ? Field.words(g) : '', g.state === 'pre' ? U.day(g.s) : '', T(Sports.league(g.lg).name), g.nets[0] || ''].filter(Boolean).join('   ·   ')));
    mid.appendChild(line);
    if (g.note) mid.appendChild(U.el('div', 'sp-note', RAW(g.note)));
    hero.appendChild(mid);
    el.appendChild(hero);
    // Buttons.
    var bar = U.el('div', 'sp-btns');
    bt.list.forEach(function (b, i) {
      var x = U.el(b.href ? 'a' : 'div', 'sp-btn' + (gp.zone === 'btns' && i === gp.b ? ' sel' : ''), b.label);
      if (b.href) {
        x.href = b.href; x.target = '_blank'; x.rel = 'noopener noreferrer';
        b.run = function () { x.click(); };
        x.onclick = function () { gp.b = i; };
      } else x.onclick = function () { gp.b = i; b.run(); };
      bar.appendChild(x);
    });
    el.appendChild(bar);
    // Too many to fit: from the left, scrolled so the chosen one shows.
    if (bar.scrollWidth > bar.clientWidth + 2) { bar.style.justifyContent = 'flex-start'; var sel = bar.children[gp.b]; if (sel) bar.scrollLeft = Math.max(0, sel.offsetLeft + sel.offsetWidth - bar.clientWidth + 24); }
    // Left: box score and leaders (not while the score is hidden).
    var left = g.alpine ? null : U.el('div', 'sp-panel sp-box');
    if (left && hide) left.appendChild(U.el('div', 'sp-muted', T('The score is hidden.  Show the score above when you\'ve watched it.')));
    // A race weekend (sports.js race): its sessions, when each is or was, and the first three of those run.
    else if (g.session) {
      left.appendChild(U.el('div', 'sp-cap', T('The weekend')));
      Sports.all().filter(function (x) { return x.ev && x.ev === g.ev; }).sort(function (a, b) { return a.s - b.s; }).forEach(function (x) {
        var when = x.state === 'in' ? T('LIVE') : x.state === 'post' ? (x.top && x.top.length ? RAW(x.top.join('   ')) : T('Final')) : U.day(x.s) + '  ' + U.hhmm(x.s);
        var ln = U.el('div', 'sp-muted' + (x.id === g.id ? ' sp-me' : ''));
        ln.appendChild(U.el('b', '', T(x.session))); ln.appendChild(document.createTextNode('   ' + when));
        left.appendChild(ln);
      });
    }
    else if (left && !sum) left.appendChild(U.el('div', 'sp-muted', g.state === 'pre' ? T('The box score starts with the game.') : T('Loading the box score…')));
    // Cricket: no box score by period; how the match stands and which match of which series it is.
    else if (sum && sum.none) { if (g.detail) left.appendChild(U.el('div', 'sp-cap', RAW(g.detail))); if (g.note) left.appendChild(U.el('div', 'sp-muted', RAW(g.note))); }
    else if (sum) {
      // A football game being played: its last play and the drive so far (ESPN's situation, field.js), above the box score.
      var sit = typeof Field !== 'undefined' && Field.has(g) ? g.sit : null;
      if (sit && sit.last) {
        left.appendChild(U.el('div', 'sp-cap', T('Last play') + (sit.drive ? '   ·   ' + sit.drive : '')));
        left.appendChild(U.el('div', 'sp-muted sp-lastplay', sit.last));
      }
      var lines = sum.lines.filter(function (l) { return l.periods.length; });
      if (lines.length === 2) {
        var n = Math.max(lines[0].periods.length, lines[1].periods.length), tb = U.el('table', 'sp-lscore'), hr = U.el('tr');
        hr.appendChild(U.el('th', '', ''));
        for (var i = 0; i < n; i++) hr.appendChild(U.el('th', '', String(i + 1)));
        hr.appendChild(U.el('th', '', 'T')); tb.appendChild(hr);
        lines.forEach(function (l, k) {
          var tr = U.el('tr', fin ? (k === fin.w ? 'won' : 'lost') : ''), t = g.teams[k] || {}, td = U.el('td');
          if (t.logo) { var im = new Image(); im.src = t.logo; im.className = 'sp-mini'; td.appendChild(im); }
          td.appendChild(document.createTextNode(RAW(t.name || l.abbr))); tr.appendChild(td);
          for (var p = 0; p < n; p++) tr.appendChild(U.el('td', '', l.periods[p] != null ? String(l.periods[p]) : ''));
          tr.appendChild(U.el('td', 'tot', String(l.score != null ? l.score : '') + (fin && k === fin.w ? ' ◀' : ''))); tb.appendChild(tr);
        });
        left.appendChild(tb);
      } else if (g.state === 'pre') left.appendChild(U.el('div', 'sp-muted', T('The box score starts with the game.')));
      if (sum.leaders.length) {
        left.appendChild(U.el('div', 'sp-cap', T('Leaders')));
        sum.leaders.slice().sort(function (x, y) { return abIdx(g, x.abbr) - abIdx(g, y.abbr); }).forEach(function (tl) {
          // A line a leader (football's are long: "16/27, 162 YDS, 1 TD"), the team's abbreviation on its first.
          tl.list.slice(0, 2).forEach(function (x, k) {
            var r = U.el('div', 'sp-lead');
            var lb = U.el('b'), lt = g.teams[abIdx(g, tl.abbr)];
            if (!k) { if (lt && lt.logo) { var li = new Image(); li.src = lt.logo; li.className = 'sp-mini'; lb.appendChild(li); } lb.appendChild(document.createTextNode(tl.abbr)); }
            r.appendChild(lb);
            var c = U.el('span', '', x.who + '   '); c.appendChild(U.el('em', '', x.value)); c.appendChild(U.el('small', '', '   ' + x.what.toLowerCase())); r.appendChild(c);
            left.appendChild(r);
          });
        });
      }
      // Where it's played: in the banner, under the score (at the panel's foot it ran into the leaders).
      if (sum.venue && !g.note) { var vm = el.querySelector('.sp-mid'); if (vm) vm.appendChild(U.el('div', 'sp-note', sum.venue + (sum.city ? ',  ' + sum.city : ''))); }
    }
    if (left) el.appendChild(left);
    // Your channels, then the standings for team games.
    var right = U.el('div', 'sp-panel sp-side2' + (g.alpine ? ' sp-alpine' : ''));
    // A game that's over: no channels, only the standings.
    if (g.state !== 'post') right.appendChild(U.el('div', 'sp-cap', T('On your channels')));
    if (g.state !== 'post' && !bt.cs.length) right.appendChild(U.el('div', 'sp-muted', g.nets.length ? T('Not on your channels.  It\'s on {x}.', { x: g.nets.join(', ') }) : T('Not on your channels.')));
    var CW = 4, c0 = Math.max(0, Math.min(gp.ci - (CW - 1), bt.cs.length - CW));
    bt.cs.slice(c0, c0 + CW).forEach(function (x, j) {
      var r = U.el('div', 'sp-chrow' + (gp.zone === 'chans' && c0 + j === gp.ci ? ' sel' : ''));
      var lg = U.el('div', 'sp-chlogo'), src = Views.logoOf ? Views.logoOf(x.c) : '';
      if (src) { var im = new Image(); im.src = src; im.onerror = function () { this.remove(); }; lg.appendChild(im); }
      r.appendChild(lg);
      var tx = U.el('div', 'sp-chtx'); var nm = U.el('b', '', RAW(Library.name(x.c))); nm.setAttribute('data-raw', ''); tx.appendChild(nm);
      tx.appendChild(U.el('small', '', (x.hid ? T('In a hidden group') + '  ·  ' : '') + (x.p ? RAW(x.p.t) + '  ·  ' + U.hhmm(x.p.s) : x.net ? T('{x} shows it', { x: x.net }) : '')));
      r.appendChild(tx);
      var q = Library.qualityLabel ? Library.qualityLabel(x.c) : ''; if (q) r.appendChild(U.el('span', 'sp-q', q));
      r.onclick = function () { play(x.c, gp.g); };
      right.appendChild(r);
    });
    el.appendChild(right);
    /* Below the two panels (▼ scrolls to them): the game's chart (arena.js), every shot so far on a rink, court or
       pitch, or a baseball game's balls in play and last at-bat, with the last few in words, and the whole division or conference, in two columns when it's
       long (one beside a chart). */
    gp.hasStand = false;
    var chart = !hide && sum && !sum.none && typeof Arena !== 'undefined' ? Arena.chart(g) : null;
    if (chart) {
      var cblk = U.el('div', 'sp-panel sp-standblk sp-arblk');
      cblk.appendChild(chart);
      el.appendChild(cblk);
      gp.hasStand = true;
    }
    if (sum && sum.standings.length) {
      var whose = function (r) { return g.teams.filter(function (t) { return t.loc && r.team && (r.team === t.loc || r.team === t.name || r.team === t.full); })[0]; };
      // The group of a team you follow when the two teams are in different ones (Raptors at Pistons: the Central).
      var mineT = g.teams.filter(function (t) { return t.id && Teams.follows(t.id); })[0];
      var gr = (mineT && sum.standings.filter(function (x) { return x.rows.some(function (r) { return whose(r) === mineT; }); })[0]) || sum.standings[0];
      var blk = chart ? U.el('div', 'sp-arstand') : U.el('div', 'sp-panel sp-standblk');
      blk.appendChild(U.el('div', 'sp-cap', gr.race ? T(gr.name) : gr.name || T('Standings')));
      var cols = U.el('div', 'sp-standcols'), half = gr.rows.length > 8 && !chart ? Math.ceil(gr.rows.length / 2) : gr.rows.length;
      [gr.rows.slice(0, half), gr.rows.slice(half)].forEach(function (part, pi) {
        if (!part.length) return;
        var st = U.el('table', 'sp-stand'), hr2 = U.el('tr');
        hr2.appendChild(U.el('th', '', '')); hr2.appendChild(U.el('th', '', gr.race ? '' : T('W-L'))); hr2.appendChild(U.el('th', '', gr.rows[0] && gr.rows[0].extra ? gr.rows[0].extra.k : '')); st.appendChild(hr2);
        part.forEach(function (r, i) {
          var wt = whose(r), tr = U.el('tr', wt ? 'me' : ''), nt = U.el('td');
          nt.appendChild(U.el('span', 'sp-pos', String(pi * half + i + 1)));
          var lgo = (wt && wt.logo) || r.logo; if (lgo) { var si = new Image(); si.src = lgo; si.className = 'sp-mini'; si.onerror = function () { this.style.visibility = 'hidden'; }; nt.appendChild(si); }
          nt.appendChild(document.createTextNode(RAW(r.team))); tr.appendChild(nt);
          tr.appendChild(U.el('td', '', hide ? '·' : r.rec)); tr.appendChild(U.el('td', '', hide ? '' : r.extra ? r.extra.v : ''));
          st.appendChild(tr);
        });
        cols.appendChild(st);
      });
      blk.appendChild(cols);
      /* A game that's over has no channels, so its right-hand panel stood empty with the standings under it: they go
         in that panel instead (no ▼ needed).  A game still to come or on keeps them below. */
      if (!chart && g.state === 'post' && !right.childNodes.length) { while (blk.firstChild) right.appendChild(blk.firstChild); }
      else { (chart ? cblk : el).appendChild(blk); gp.hasStand = true; }
    }
    if (gp.zone === 'stand' && !gp.hasStand) gp.zone = 'btns';
    var sb = el.querySelector('.sp-standblk');
    if (gp.hasStand && gp.zone !== 'stand') { var more = U.el('div', 'sp-more', '▼   ' + (sb.querySelector('.sp-cap') || {}).textContent); more.onclick = function () { gp.zone = 'stand'; drawPage(); }; root.appendChild(more); }
    // Scrolled just enough that the whole table shows, with the panels above still in view when it's short.
    el.style.transform = gp.zone === 'stand' && sb ? 'translateY(' + (-Math.min(sb.offsetTop - 60, Math.max(0, sb.offsetTop + sb.offsetHeight - 980))) + 'px)' : '';
    UI.hints(gp.zone === 'stand' ? [['', '▲  back up', 'up'], ['', 'Back  games', 'back']] : [['', 'OK  select', 'ok'], ['', '◀ ▶  buttons', '']].concat(bt.cs.length ? [['', '▼  channels', '']] : gp.hasStand ? [['', '▼  standings', '']] : [], [['', 'Back  games', 'back']]));
  }
  // Remote buttons on a game's page: the buttons, the channels below them and the standings.
  function pageKeys(a) {
    if (!gp) return keys(a);
    if (gp.g.alpine) lastKey = Date.now();
    if (a === 'back') { closePage(); return true; }
    if (gp.zone === 'btns') {
      if (a === 'left' && gp.b > 0) gp.b--;
      else if (a === 'right' && gp.b < gp.btns.length - 1) gp.b++;
      else if (a === 'down' && gp.cs.length) { gp.zone = 'chans'; gp.ci = 0; }
      else if (a === 'down' && gp.hasStand) gp.zone = 'stand';
      else if (a === 'ok') { var b = gp.btns[gp.b]; if (b) b.run(); return true; }
      else return true;
    } else if (gp.zone === 'stand') {
      if (a === 'up') gp.zone = gp.cs.length ? 'chans' : 'btns';
      else return true;
    } else {
      if (a === 'up') { if (gp.ci > 0) gp.ci--; else gp.zone = 'btns'; }
      else if (a === 'down' && gp.ci < gp.cs.length - 1) gp.ci++;
      else if (a === 'down' && gp.hasStand) gp.zone = 'stand';
      else if (a === 'ok') { var x = gp.cs[gp.ci]; if (x) play(x.c, gp.g); return true; }
      else return true;
    }
    drawPage();
    return true;
  }

  /* The hub's buttons: along and between the rows of cards, a card's page, and Back (to the first row's start, then
     the menu). */
  function keys(a) {
    lastKey = Date.now();
    var r = rows[row];
    // Back from further down or along: the first row's start first; from there, the menu.
    if (a === 'back' && (row > 0 || (r && pos[r.id] > 0))) { row = 0; if (rows[0]) pos[rows[0].id] = 0; draw(); return true; }
    if (a === 'back') { Views.tabBar(restore); return true; }
    if (a === 'blue') { pickLeagues(); return true; }
    if (!r && stuck() && (a === 'ok' || a === 'right' || (a === 'left' && failAt > 0))) {
      if (a === 'ok') FAIL_RUN[failAt](); else { failAt = a === 'right' ? 1 : 0; render(true); }
      return true;
    }
    // Nothing on the board: OK or Hold OK picks the leagues (a remote without Blue).
    if (!r) { if (a === 'left') Views.tabBar(restore); else if (a === 'ok' || a === 'hold') pickLeagues(); return true; }
    touched = true;
    var at = pos[r.id] || 0;
    if (a === 'left') { if (at === 0) Views.tabBar(restore); else { pos[r.id] = at - 1; draw(); } }
    else if (a === 'right') { if (at < r.items.length - 1) { pos[r.id] = at + 1; draw(); } }
    else if (a === 'chup' || a === 'chdown') { pos[r.id] = U.clamp(at + (a === 'chup' ? -4 : 4), 0, r.items.length - 1); draw(); }
    else if (a === 'up') { if (row > 0) { row--; draw(); } }
    else if (a === 'down') { if (row < rows.length - 1) { row++; draw(); } }
    else if (a === 'ok' || a === 'red' || a === 'info') page(r.items[at]);
    else if (a === 'hold') quick(r.items[at]);
    else if (a === 'yellow') { var g = r.items[at], cs = Sports.channels(g); if (cs.length && g.state === 'pre' && (!g.alpine || (!g.tbd && g.s > Date.now()))) remind(g, cs[0].c); else U.toast(T('Reminders are for games that haven\'t started')); }
    else if (a === 'green' && !r.items[at].alpine) follow(r.items[at]);
    return true;
  }
  function restore() { UI.setHandler(keys); hints(); }

  // New scores while you're moving along the cards wait until you stop (a full redraw takes a moment on a TV).
  var lastKey = 0;
  // Shots read for a card's rink or court (arena.js) draw the cards again, once you stop moving.
  if (typeof Sports !== 'undefined' && Sports.onChange) Sports.onChange(function () { if (open_ && (!gp || gp.g.alpine)) later(); });
  // When the guide's broadcast starts or ends, redraw without a new calendar or guide request.
  function airingRedraw(cs) {
    clearTimeout(gp.t);
    var now = Date.now(), next = Infinity;
    cs.forEach(function (x) { next = Math.min(next, x.p.s > now ? x.p.s : x.p.e); });
    if (next < Infinity) gp.t = setTimeout(later, Math.max(0, next - now));
  }
  function later() {
    clearTimeout(rT);
    rT = setTimeout(function () {
      if (Date.now() - lastKey < 1500) return later();
      if (open_ && Views.tab === 'sports' && !Views.full && !UI.modalOpen) {
        if (gp && gp.g.alpine) { gp.g = Sports.byId(gp.g.id) || gp.g; drawPage(); }
        else render(false);
      }
    }, 600);
  }
  function load(force) {
    Sports.refresh(force, function () { later(); }).then(function () {
      firstLoad = false; loadedAt = Date.now();
      later();
      schedule();
    });
  }
  /* ---------- scores that didn't load ---------- */
  // A league on the screen whose scores didn't load, if any.
  function failing() { return Sports.leagues().filter(function (l) { return Sports.errOf(l.id); })[0]; }
  // Nothing to show because of it: the buttons are on the screen.
  function stuck() { return !rows.length && !firstLoad && !!failing(); }
  var FAIL_RUN = [tryAgain, pickLeagues];
  function tryAgain() { firstLoad = true; failAt = 0; render(true); load(true); }
  // Try again, and Rows and leagues for a remote without Blue.
  function failButtons() {
    var box = U.el('div', 'sp-fail');
    [T('Try again'), T('Rows and leagues')].forEach(function (t, i) {
      var b = U.el('span', 'sp-btn' + (i === failAt ? ' sel' : ''), t);
      b.addEventListener('click', function () { failAt = i; FAIL_RUN[i](); });
      box.appendChild(b);
    });
    return box;
  }
  /* By itself, a little later: one league is asked for, and everything once that answers (a VPN turned off, the
     network back), so a network that stops ESPN isn't asked for every league and day each time. */
  function probe() {
    var f = failing();
    if (!f) return load(false);
    if (f.id === 'alpine') return load(false);
    Sports.refreshToday([f.id], true).then(function () { if (Sports.errOf(f.id)) schedule(); else load(true); });
  }
  // Back from the TV's or box's own settings, or the network is back: at once.
  function woke() { if (open_ && !document.hidden && Views.tab === 'sports' && !Views.full && failing()) { clearTimeout(timer); probe(); } }
  document.addEventListener('visibilitychange', woke);
  window.addEventListener('online', woke);

  function schedule() {
    clearTimeout(timer);
    if (!open_) return;
    // The first two minutes after TiviBro starts the guide may still be loading: look for the channels again soon.
    var soon = Date.now() - openedAt < 120000 || Date.now() - BOOT < 180000;
    var due = loadedAt + (soon ? 15000 : Sports.anyLive() ? Sports.LIVE_MS : Sports.TODAY_MS), wait = Math.max(1000, due - Date.now());
    /* A league that failed is asked for again in between, while the others go on at their own pace; with nothing to
       show, only that one is.  (Which it is, is asked when the time comes: the games are drawn a moment after load.) */
    timer = setTimeout(function () {
      if (!open_ || Views.tab !== 'sports' || Views.full) { loadedAt = Date.now(); return schedule(); }
      if (failing() && (stuck() || Date.now() < due)) probe(); else load(false);
    }, failing() ? Math.min(stuck() ? Infinity : wait, Sports.RETRY_MS) : wait);
  }
  function open() {
    build(); open_ = true; openedAt = Date.now();
    rows = []; row = 0; pos = {}; sig = ''; touched = false;
    UI.setHandler(keys);
    render(true);
    Sports.askNow();
    load(false);
  }
  function resume() {
    if (!open_) { open(); } else { UI.setHandler(keys); render(true); Sports.askNow(); load(false); }
    // Watched from a game's page: back on that page.
    var id = backTo; backTo = null;
    var g = id && Sports.byId(id);
    if (g) page(g);
  }
  function leave() { open_ = false; clearTimeout(timer); if (gp) { clearTimeout(gp.t); gp = null; var pg = $('spPage'); if (pg) { pg.classList.add('hidden'); pg.innerHTML = ''; } } }

  /* A game from outside (the launch API's game action): its page on Sports, or (watch) its best channel of yours,
     with the others tried in turn.  false when none of your channels has it. */
  function show(g, watch) {
    if (watch) { var cs = Sports.channels(g); return !!cs.length && play(cs[0].c, g); }
    if (typeof Views !== 'undefined' && Views.switchTab) Views.switchTab('sports');
    page(g);
    return true;
  }
  return { open: open, resume: resume, leave: leave, render: render, show: show, leagues: pickLeagues, get rows() { return rows; } };
})();
