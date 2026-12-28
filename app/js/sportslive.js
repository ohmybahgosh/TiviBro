/* Sports while you watch (sports.js has the scores):
   - your teams' scores: while you watch something else full screen (a movie, another game, a show), a live game of
     a team you follow gets its score in the top corner, kept up to date; several take turns.  Not for the game
     you're watching (its broadcast has its own score), and never for a team whose scores you hide;
   - alerts for the teams you follow, wherever you are in TiviBro: a close game near the end ("Pistons trail the
     Raptors 102 to 105, 2:10 4th") asks whether to switch to it, and a final score says so.  While a movie, a show
     or a replay plays, a close game isn't asked about and a final waits until it ends.
   Each is a switch in Settings > Sports.  Looks every 30 seconds while TiviBro is on
   screen, and only asks ESPN again when what's loaded is old (30 seconds while a game is live, else 5 minutes). */
var SportsLive = (function () {
  'use strict';
  var T = function (s, v) { return typeof I18n !== 'undefined' ? I18n.t(s, v) : String(s).replace(/\{([a-z])\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); };
  var RAW = function (s) { return typeof I18n !== 'undefined' ? I18n.raw(s) : s; };
  var timer = null, bug = null, shown = null, lastAlertLook = 0, said = {}, started = false;

  function S() { return Store.settings; }
  function barOn() { return S().sportsBar !== false; }
  function alertsOn() { return S().sportsAlerts !== false; }

  /* ---------- the score bar ---------- */
  function el() {
    if (bug) return bug;
    bug = U.el('div', 'sp-bug hidden'); bug.id = 'spBug';
    document.body.appendChild(bug);
    return bug;
  }
  function side(t) {
    var s = U.el('div', 'sp-bt');
    if (t.logo) { var im = new Image(); im.src = t.logo; im.alt = ''; im.onerror = function () { this.remove(); }; s.appendChild(im); }
    s.appendChild(U.el('span', '', t.abbr));
    // Cricket's score as written, less the overs: "245/6 (42.3 ov)" is 245/6 in the corner.
    s.appendChild(U.el('b', '', t.score != null ? String(t.score).replace(/\s*\([^)]*\)\s*$/, '') : ''));
    return s;
  }
  function clockOf(g) {
    if (g.state === 'post') return T('Final');
    if (g.state === 'pre') return U.hhmm(g.s);
    if (g.text) return T('LIVE');                         // cricket: how it stands is a sentence, too long for the corner
    var d = g.detail.split(/\s+-\s+/);                    // "2:10 - 4th", "End of 3rd", "Halftime"
    return d.length === 2 ? d[1] + '\n' + d[0] : g.detail;
  }
  /* Your teams' live games, except the one on the channel you're watching.  Several: each for 10 seconds. */
  var turn = 0, turnT = null, list = [];
  function drawBug(g) {
    var b = el();
    b.innerHTML = '';
    // Which corner (Settings > Sports > Where the scores go): top right unless picked.
    var at = /^(tl|tr|bl|br)$/.test(Store.settings.sportsBarAt || '') ? Store.settings.sportsBarAt : 'tr';
    ['tl', 'tr', 'bl', 'br'].forEach(function (k) { b.classList.toggle('at-' + k, k === at); });
    var top = U.el('div', 'sp-btop');
    top.appendChild(side(g.teams[0])); top.appendChild(side(g.teams[1]));
    var ck = U.el('div', 'sp-bclock' + (g.state === 'in' ? ' live' : ''));
    clockOf(g).split('\n').forEach(function (l, i) { ck.appendChild(U.el(i ? 'small' : 'b', '', l)); });
    top.appendChild(ck);
    b.appendChild(top);
    if (list.length > 1) b.appendChild(U.el('div', 'sp-bline', (Sports.league(g.lg) || {}).name + '   ·   ' + (turn % list.length + 1) + ' / ' + list.length));
    b.classList.remove('hidden');
    shown = g.id;
  }
  function hideBug() { if (bug) bug.classList.add('hidden'); shown = null; list = []; clearInterval(turnT); turnT = null; }
  /* The corner shows over live channels only: never over a movie, a show, Plex, My media, a recording or catch-up,
     which are watched as they were made (a score over a film is in the way, and over a replay it spoils). */
  function watching() { return Views.full && Views.mode === 'live' && !!Views.playing && !document.body.classList.contains('mv-open'); }
  // A movie, show, Plex title, My media file, recording or catch-up plays: alerts wait (a final is said afterwards).
  function quiet() { return Views.mode !== 'live' && !!(Views.vod || Views.playing); }
  function lookBar() {
    if (!barOn() || !watching()) return hideBug();
    var on = Views.mode === 'live' && Views.playing ? Sports.gameOn(Views.playing) : null;
    list = Sports.all().filter(function (g, i, a) {
      return g.state === 'in' && g.teams.length === 2 && inCorner(g) && !Sports.hidden(g) && (!on || on.id !== g.id) && a.findIndex(function (x) { return x.id === g.id; }) === i;
    });
    if (!list.length) return hideBug();
    drawBug(list[turn % list.length]);
    if (list.length > 1 && !turnT) turnT = setInterval(function () { if (!list.length || !watching()) return hideBug(); turn++; drawBug(list[turn % list.length]); }, 10000);
    if (list.length < 2 && turnT) { clearInterval(turnT); turnT = null; }
  }

  /* ---------- alerts for your teams ---------- */
  var LATE = { nfl: [4, 300, 8], ncaaf: [4, 300, 8], nba: [4, 180, 6], wnba: [4, 180, 6], ncaab: [2, 180, 6], ncaaw: [4, 180, 6], nhl: [3, 300, 1], mlb: [9, 0, 2], mls: [2, 0, 1], epl: [2, 0, 1], ucl: [2, 0, 1], laliga: [2, 0, 1], seriea: [2, 0, 1], bundesliga: [2, 0, 1], ligue1: [2, 0, 1], eredivisie: [2, 0, 1], primeira: [2, 0, 1], superlig: [2, 0, 1] };
  function secs(clock) { var m = /^(\d+):(\d+)/.exec(clock || ''); return m ? +m[1] * 60 + +m[2] : /^\d+(\.\d+)?$/.test(clock || '') ? +clock : 9999; }
  // Close and nearly over: the last period with little time left (soccer: the 80th minute on), a small margin.
  function close(g) {
    var soccer = /^(mls|epl|ucl|laliga|seriea|bundesliga|ligue1|eredivisie|primeira|superlig)$/.test(g.lg) || (Sports.isSoccer && Sports.isSoccer(g.lg));
    var r = LATE[g.lg] || (soccer ? [2, 0, 1] : null), a = g.teams[0], h = g.teams[1];     // Europe's cups and the national teams' games as a league
    if (!r || g.state !== 'in' || a.score == null || h.score == null) return false;
    if (Math.abs(a.score - h.score) > r[2]) return false;
    if (soccer) { var min = parseInt(g.clock, 10); return g.period >= 2 && min >= 80; }
    if (g.lg === 'mlb') return g.period >= 9;
    return g.period >= r[0] && secs(g.clock) <= r[1];
  }
  /* A game for the corner: one of its teams is followed, its scores aren't hidden, and it isn't one turned
     off in Settings > Sports > Each team (sportsBarOff). */
  function inCorner(g) {
    var off = S().sportsBarOff || [];
    return g.teams.some(function (t) { return t.id && Teams.follows && Teams.follows(t.id) && !Sports.hidesTeam(t.id) && off.indexOf(t.id) < 0; });
  }
  /* A final score is said for a game with a followed team that isn't turned off in Settings > Sports > Each team
     (sportsFinalOff), so a team you'd rather not hear about stays quiet while the others still do. */
  function finalSaid(g) {
    var off = S().sportsFinalOff || [];
    return g.teams.some(function (t) { return t.id && Teams.follows && Teams.follows(t.id) && !Sports.hidesTeam(t.id) && off.indexOf(t.id) < 0; });
  }
  /* The close-game question is asked for a game with a followed team that isn't turned off in Settings > Sports > Each
     team (sportsCloseOff). */
  function closeAsked(g) {
    var off = S().sportsCloseOff || [];
    return g.teams.some(function (t) { return t.id && Teams.follows && Teams.follows(t.id) && !Sports.hidesTeam(t.id) && off.indexOf(t.id) < 0; });
  }
  function mineIn(g) { return g.teams.filter(function (t) { return t.id && Teams.follows && Teams.follows(t.id) && !Sports.hidesTeam(t.id); })[0]; }
  function lookAlerts() {
    if (!alertsOn() || typeof Teams === 'undefined' || !Teams.followed().length) return;
    var now = Date.now();
    var mine = Sports.all().filter(function (g) { return g.teams.length === 2 && mineIn(g) && !Sports.hidden(g); });
    var soon = mine.some(function (g) { return g.state === 'in' || (g.state === 'pre' && g.s < now + 30 * 60000); });
    // Asked again: every 30 seconds while one of your games is on or about to start, else every 10 minutes.
    if (soon || now - lastAlertLook > 10 * 60000) {
      lastAlertLook = now;
      Sports.refreshToday(Sports.followedLeagues(), false).then(check);
    } else check();
  }
  // Sports score alerts: when a game of your team changes (a score, the end), says so on screen, once per change.
  function check() {
    var now = Date.now();
    Sports.all().forEach(function (g) {
      if (g.teams.length !== 2 || Sports.hidden(g)) return;
      var me = mineIn(g); if (!me) return;
      var foe = g.teams[0] === me ? g.teams[1] : g.teams[0];
      if (close(g) && !said['c' + g.id]) {
        said['c' + g.id] = 1;
        if (quiet() || !closeAsked(g)) return;
        var ahead = me.score > foe.score, tied = me.score === foe.score;
        // College teams go by their school ("Ohio State leads Nebraska"), the pros by their name ("Pistons trail Raptors").
        var one = /^ncaa/.test(g.lg), v = { x: me.name, y: foe.name, a: me.score, b: foe.score, n: me.score };
        var what = tied ? T('{x} and {y} are tied at {n}', v) : ahead ? (one ? T('{x} leads {y} {a} to {b}', v) : T('{x} lead {y} {a} to {b}', v)) : (one ? T('{x} trails {y} {a} to {b}', v) : T('{x} trail {y} {a} to {b}', v));
        ask(g, RAW(what) + ',  ' + g.detail.replace(/\s+-\s+/, ' '));
      }
      // A final: only for a game seen being played (not one over before TiviBro looked).
      if (g.state === 'in') said['i' + g.id] = 1;
      if (g.state === 'post' && said['i' + g.id] && !said['f' + g.id] && now - g.s < 6 * 3600e3 && !quiet()) {
        said['f' + g.id] = 1;
        // Cricket says its result in words ("New Zealand won by 6 wickets").
        if (!onScreen(g) && finalSaid(g)) U.toast(T('Final') + ':  ' + RAW(g.text && g.detail ? g.detail : g.teams[0].name + ' ' + g.teams[0].score + ',  ' + g.teams[1].name + ' ' + g.teams[1].score), 8000);
      }
    });
  }
  /* True when the live channel playing now (fullscreen or preview) carries this game: it's one of the game's channels,
     or its guide listing names both teams (the same test the score corner uses, so overtime counts too). */
  function onScreen(g) {
    var c = Views.mode === 'live' && Views.playing;
    if (!c) return false;
    if (Sports.channels(g).some(function (x) { return x.c.k === c.k; })) return true;
    var on = Sports.gameOn(c);
    return !!on && on.id === g.id;
  }
  // "Watch it?" unless you're watching it already, or a question is up; it goes by itself after 15 seconds.
  function ask(g, text) {
    if (UI.modalOpen || onScreen(g)) return;
    var cs = Sports.channels(g), c = cs[0] && cs[0].c;
    Log.info('sports', 'Alert: ' + text);
    if (!c) { U.toast(text, 8000); return; }
    var title = T('Close game');
    UI.menu(title, [
      { label: T('Watch on {x}', { x: Library.name(c) }), icon: 'play', action: function () { Views.startChannel(c, false, function () { Views.goFull(); }); } },
      { label: T('Not now'), icon: 'close', current: false }
    ], null, { sub: text, notice: true });
    setTimeout(function () { var mt = document.getElementById('modalTitle'); if (UI.modalOpen && mt && mt.textContent.indexOf(T(title)) >= 0) UI.close(); }, 15000);
  }

  /* The game on the channel playing (fullscreen or in the guide's window, field.js): its league read every 30 seconds,
     so the field can be shown as it stood when the picture was live (Sports keeps what ESPN said for a few minutes).
     Only fullscreen at first, and in the guide's window the field never came. */
  function keepWatched() {
    if (Views.mode !== 'live' || !Views.playing || typeof Field === 'undefined' || typeof Epg === 'undefined') return;
    var nn = Epg.nowNext(Views.playing), g = nn && nn.now ? Field.gameFor(Views.playing, nn.now) : null;
    var lg = g && Sports.league(g.lg);
    if (g && g.state === 'in' && lg && /^football\//.test(lg.path || '')) Sports.refreshToday([g.lg], false);
    // Hockey, basketball, soccer and baseball: the score from the league's board and the plays from the game's summary (arena.js).
    if (g && g.state === 'in' && typeof Arena !== 'undefined' && Arena.kind(g)) { Sports.refreshToday([g.lg], false); Arena.want(g); }
  }
  function tick() {
    if (document.hidden) return;
    try {
      keepWatched();
      var mine = typeof Teams !== 'undefined' && Teams.followed().length;
      if (barOn() && mine && watching()) Sports.refreshToday(Sports.followedLeagues(), false).then(lookBar);
      else hideBug();
      lookAlerts();
    } catch (e) { Log.warn('sports', 'Live scores: ' + (e && e.message)); }
  }
  function start() {
    if (started) return; started = true;
    clearInterval(timer);
    timer = setInterval(tick, 30000);
    setTimeout(tick, 8000);
    // Fullscreen on or off: the bar follows at once, not at the next look.
    document.addEventListener('keyup', function () { setTimeout(function () { if (!watching()) hideBug(); else lookBar(); }, 300); });
    if (Sports.onChange) Sports.onChange(function () { if (watching()) lookBar(); });
  }
  return { start: start, tick: tick, refresh: function () { lookBar(); }, _close: close, _inCorner: inCorner, _finalSaid: finalSaid, _watching: watching, _quiet: quiet };
})();
