/* Sports: ESPN scoreboards and the FIS Alpine skiing calendar, tied to your own channels
   (claude/sports-hub-plan.md in the project notes).  The Sports screen (sportshub.js) draws it.

   ESPN's site API needs no key and answers the TV straight (CORS *), or through the helper where that's stopped (espn()).  It is unofficial and undocumented, so
   everything about it is in this file: if it changes, only this file does.
     scoreboard  site.api.espn.com/apis/site/v2/sports/<sport>/<league>/scoreboard[?dates=YYYYMMDD]
   Each game: the two teams (name, abbreviation, logo, colour, record, ranking), the score, the clock or the
   start, and who shows it ("Fox", "ESPN2", "NHL Net", "MSG2").

   Your channels for a game, best first:
     1. the guide: a programme naming the two teams around the start (My teams' finder, Teams.games, run for
        every team playing today), event channels and league passes included;
     2. a national sports network by its name (ESPN, FS1, NFL Network...): the game is on it whatever the guide
        says.
   A game none of your channels has says so, and is never sent to a channel you don't have.

   Loads only while the Sports screen is open: every 30 seconds while a game you can see is live, else every
   5 minutes; the days ahead once an hour.  Plain ES5 for webOS 4. */
var Sports = (function () {
  'use strict';
  var BASE = 'https://site.api.espn.com/apis/site/v2/sports/';
  /* team: the My teams league (teams.js) whose teams these are, for following and the guide. */
  var LEAGUES = [
    { id: 'nfl', name: 'NFL', path: 'football/nfl', team: 'nfl' },
    { id: 'ncaaf', name: 'College football', short: 'NCAAF', path: 'football/college-football', team: 'ncaaf' },
    { id: 'nba', name: 'NBA', path: 'basketball/nba', team: 'nba' },
    { id: 'ncaab', name: 'College basketball', short: 'NCAAB', path: 'basketball/mens-college-basketball', team: 'ncaab' },
    { id: 'wnba', name: 'WNBA', path: 'basketball/wnba', team: 'wnba' },
    // Scores, game pages and the court; its schools aren't in My teams (their men's teams are).
    { id: 'ncaaw', name: 'Women\'s college basketball', short: 'NCAAW', path: 'basketball/womens-college-basketball' },
    { id: 'nhl', name: 'NHL', path: 'hockey/nhl', team: 'nhl' },
    { id: 'mlb', name: 'MLB', path: 'baseball/mlb', team: 'mlb' },
    { id: 'mls', name: 'MLS', path: 'soccer/usa.1', team: 'mls' },
    /* Europe's soccer.  team 'soccer': its clubs are My teams' (teams.js, by ESPN's id), cc the country whose cups go
       with its league for a club you follow ('eu': the European cups, for every club). */
    { id: 'epl', name: 'Premier League', short: 'EPL', path: 'soccer/eng.1', team: 'soccer', cc: 'eng' },
    { id: 'ucl', name: 'Champions League', short: 'UCL', path: 'soccer/uefa.champions', team: 'soccer', cc: 'eu' },
    // Europe's other big leagues, from the same ESPN soccer scoreboard (discussion #414).
    { id: 'laliga', name: 'LaLiga', short: 'LaLiga', path: 'soccer/esp.1', team: 'soccer', cc: 'esp' },
    { id: 'seriea', name: 'Serie A', short: 'Serie A', path: 'soccer/ita.1', team: 'soccer', cc: 'ita' },
    { id: 'bundesliga', name: 'Bundesliga', short: 'BUN', path: 'soccer/ger.1', team: 'soccer', cc: 'ger' },
    { id: 'ligue1', name: 'Ligue 1', short: 'L1', path: 'soccer/fra.1', team: 'soccer', cc: 'fra' },
    // More of Europe's leagues ESPN covers (issue #543: a Polish TV had no football at all; ESPN has no Ekstraklasa).
    { id: 'eredivisie', name: 'Eredivisie', short: 'ERE', path: 'soccer/ned.1', team: 'soccer', cc: 'ned' },
    { id: 'primeira', name: 'Primeira Liga', short: 'POR', path: 'soccer/por.1', team: 'soccer', cc: 'por' },
    { id: 'superlig', name: 'Süper Lig', short: 'TUR', path: 'soccer/tur.1', team: 'soccer', cc: 'tur' },
    // The other competitions a club you follow plays in (discussion #581): Europe's two other cups and the national cups.
    { id: 'uel', name: 'Europa League', short: 'UEL', path: 'soccer/uefa.europa', team: 'soccer', cc: 'eu' },
    { id: 'uecl', name: 'Conference League', short: 'UECL', path: 'soccer/uefa.europa.conf', team: 'soccer', cc: 'eu' },
    { id: 'facup', name: 'FA Cup', short: 'FA Cup', path: 'soccer/eng.fa', team: 'soccer', cc: 'eng' },
    { id: 'eflcup', name: 'EFL Cup', short: 'EFL Cup', path: 'soccer/eng.league_cup', team: 'soccer', cc: 'eng' },
    { id: 'copadelrey', name: 'Copa del Rey', short: 'Copa', path: 'soccer/esp.copa_del_rey', team: 'soccer', cc: 'esp' },
    { id: 'coppa', name: 'Coppa Italia', short: 'Coppa', path: 'soccer/ita.coppa_italia', team: 'soccer', cc: 'ita' },
    { id: 'pokal', name: 'DFB-Pokal', short: 'Pokal', path: 'soccer/ger.dfb_pokal', team: 'soccer', cc: 'ger' },
    { id: 'coupe', name: 'Coupe de France', short: 'Coupe', path: 'soccer/fra.coupe_de_france', team: 'soccer', cc: 'fra' },
    // National teams (team 'nations'): w for the women's competitions.
    { id: 'friendlies', name: T('International friendlies'), short: 'INTL', path: 'soccer/fifa.friendly', team: 'nations' },
    { id: 'unl', name: 'Nations League', short: 'UNL', path: 'soccer/uefa.nations', team: 'nations' },
    { id: 'euroq', name: T('Euro qualifiers'), short: 'EUROQ', path: 'soccer/uefa.euroq', team: 'nations' },
    { id: 'worldcup', name: T('World Cup'), short: 'WC', path: 'soccer/fifa.world', team: 'nations' },
    { id: 'euro', name: 'Euro', short: 'EURO', path: 'soccer/uefa.euro', team: 'nations' },
    { id: 'copa', name: 'Copa América', short: 'COPA', path: 'soccer/conmebol.america', team: 'nations' },
    { id: 'afcon', name: T('Africa Cup of Nations'), short: 'AFCON', path: 'soccer/caf.nations', team: 'nations' },
    { id: 'goldcup', name: 'Gold Cup', short: 'GOLD', path: 'soccer/concacaf.gold', team: 'nations' },
    { id: 'wfriendlies', name: T('Women\'s international friendlies'), short: 'W INTL', path: 'soccer/fifa.friendly.w', team: 'nations', w: true },
    { id: 'wworldcup', name: T('Women\'s World Cup'), short: 'WWC', path: 'soccer/fifa.wwc', team: 'nations', w: true },
    { id: 'weuro', name: T('Women\'s Euro'), short: 'WEURO', path: 'soccer/uefa.weuro', team: 'nations', w: true },
    { id: 'f1', name: 'Formula 1', short: 'F1', path: 'racing/f1', race: true, team: 'f1' },
    { id: 'alpine', name: T('Alpine skiing') },
    // Cricket: no single scoreboard, so ESPN's "header" for the sport (every series on now, see cricket()).
    { id: 'cricket', name: 'Cricket', header: 'cricket', team: 'cricket' }
  ];
  var BY = {}; LEAGUES.forEach(function (l) { BY[l.id] = l; });
  // Soccer outside North America (MLS has its own ways): Europe's leagues and cups, and the national teams' games.
  function isSoccer(id) { return !!BY[id] && id !== 'mls' && /^soccer\//.test(BY[id].path || ''); }
  var DEFAULT = ['nfl', 'ncaaf', 'nba', 'nhl', 'mlb'];
  // Cricket shown at first where it's followed most (the TV's language and region: India, Pakistan, the UK...).
  if (/^(hi|ur|bn|si|ta|te|mr|gu|kn|ml|pa)\b|-(in|pk|gb|au|nz|za|lk|bd|jm|tt|bb|af|ie|ae)$/i.test(typeof navigator !== 'undefined' && navigator.language || '')) DEFAULT.push('cricket');
  // A European league shown at first where its language is spoken (the TV's language): LaLiga in Spanish, and so on.
  /* There the US leagues start hidden, and that league, the Champions League and the Premier League start shown
     (and first on Sports): what most there follow.  Blue in Sports shows or hides any of them. */
  var TV_LANG = String(typeof navigator !== 'undefined' && navigator.language || '').slice(0, 2).toLowerCase();
  var HOME_LEAGUE = { es: 'laliga', it: 'seriea', de: 'bundesliga', fr: 'ligue1', nl: 'eredivisie', pt: 'primeira', tr: 'superlig' }[TV_LANG];
  if (HOME_LEAGUE) DEFAULT = DEFAULT.filter(function (id) { return id === 'cricket'; }).concat([HOME_LEAGUE, 'ucl', 'epl']);
  /* Elsewhere in Europe, a league of its own or not (Poland, issue #543: only US leagues, no football): the Champions
     League and the Premier League first, the US leagues hidden. */
  else if (/^(pl|cs|sk|hu|ro|bg|hr|sr|sl|uk|ru|be|el|sv|da|no|nb|nn|fi|et|lv|lt|sq|mk|bs)$/.test(TV_LANG)) DEFAULT = ['ucl', 'epl'];
  var LIVE_MS = 30000, TODAY_MS = 5 * 60000, AHEAD_MS = 60 * 60000, AHEAD_DAYS = 6;

  var store = {};          // league id -> { 'YYYYMMDD': { at, games, err } }
  var busy = {}, listeners = [];

  function S() { return typeof Store !== 'undefined' && Store.settings ? Store.settings : {}; }
  // The leagues shown: your choice (Sports > Blue), else the big US ones and those of the teams you follow.
  function leagues() {
    var on = Array.isArray(S().sportsLeagues) ? S().sportsLeagues.slice() : DEFAULT.slice();
    if (!Array.isArray(S().sportsLeagues)) followedLeagues().forEach(function (id) { if (on.indexOf(id) < 0) on.push(id); });
    return LEAGUES.filter(function (l) { return on.indexOf(l.id) >= 0; });
  }
  function setLeagues(ids) { S().sportsLeagues = ids.filter(function (id) { return BY[id]; }); if (typeof Store !== 'undefined' && Store.saveSettings) Store.saveSettings(); changed(); }
  function followedLeagues() {
    if (typeof Teams === 'undefined' || !Teams.followed) return [];
    var out = [];
    Teams.followed().forEach(function (t) { LEAGUES.forEach(function (l) { if (l.team === t.league && soccerFits(l, t) && out.indexOf(l.id) < 0) out.push(l.id); }); });
    return out;
  }
  /* The competitions a soccer team you follow plays in, of those Sports knows: a club its league, its country's cups
     and Europe's (an "Other clubs in Europe's cups" one only Europe's); a national team its men's or women's ones. */
  function soccerFits(l, t) {
    if (t.league === 'nations') return !!l.w === !!t.women;
    if (t.league !== 'soccer') return true;
    var home = BY[t.comp];
    return l.cc === 'eu' || (!!home && l.cc === home.cc);
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(t) { var d = new Date(t); return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()); }
  function dayKey(off) { return ymd(Date.now() + off * 86400e3); }

  /* ---------- Alpine skiing's date-only calendar ---------- */
  var ALPINE_READ_MS = 15 * 60000;
  var ALPINE_ERROR = T("Alpine skiing schedule couldn't be loaded.");
  var ALPINE_LABELS = { DH: T('Downhill'), SL: T('Slalom'), GS: T('Giant slalom'), SG: T('Super-G'),
    AC: T('Alpine combined'), P: T('Parallel'), TE: T('Team event') };
  var alpine = null, alpineRead = null, alpineNext = 0, alpineErr = '';

  function alpineLabel(g, t) {
    var r = g.alpine;
    if (!r) return '';
    t = t || (typeof I18n !== 'undefined' ? I18n.t : function (s, v) { return v ? s.replace('{x}', v.x) : s; });
    return t(r.gender === 'M' ? T("Men's {x}") : T("Women's {x}"), { x: t(ALPINE_LABELS[r.discipline]) });
  }
  function localDay(t, off) {
    var d = new Date(t);
    return +new Date(d.getFullYear(), d.getMonth(), d.getDate() + off);
  }
  function alpineGame(r) {
    var d = r.date.split('-');
    var noon = +new Date(+d[0], +d[1] - 1, +d[2], 12);
    return { id: 'alpine:' + r.id, lg: 'alpine', name: r.place, teams: [], nets: [], venue: '', note: '', clock: '', period: 0,
      done: false, alpine: r, noon: noon, s: noon, tbd: true, state: 'pre', detail: '' };
  }
  function alpineDate(g) { return g.tbd ? g.alpine.date.replace(/-/g, '') : ymd(g.s); }

  /* The helper owns calendar freshness. A successful stale reply is checked again on the same short TV interval. */
  function loadAlpine() {
    if (alpineRead) return alpineRead;
    if (typeof Net === 'undefined' || !Net.port) {
      alpineErr = T('Alpine skiing needs the network helper.');
      return Promise.resolve(alpine);
    }
    if (Date.now() < alpineNext) return Promise.resolve(alpine);
    alpineNext = Date.now() + ALPINE_READ_MS;
    alpineRead = Net.ctlFetch('http://127.0.0.1:' + Net.port + '/sports/alpine', { cache: 'no-store' }).then(function (res) {
      if (!res.ok) throw new Error(ALPINE_ERROR);
      return res.json();
    }).then(function (data) {
      if (!data || !Array.isArray(data.races)) throw new Error(ALPINE_ERROR);
      var byId = Object.create(null), same = alpine && data.races.length === alpine.games.length;
      data.races.forEach(function (r) {
        if (!r || !/^\d+$/.test(r.id) || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !r.place || !ALPINE_LABELS[r.discipline] || !/^[MW]$/.test(r.gender)) throw new Error(ALPINE_ERROR);
        var id = 'alpine:' + r.id, g = alpine && alpine.byId[id], p = g && g.alpine;
        if (byId[id]) throw new Error(ALPINE_ERROR);
        if (p && p.date === r.date && p.place === r.place && p.eventPlace === r.eventPlace && p.zone === r.zone && p.discipline === r.discipline && p.gender === r.gender) byId[id] = g;
        else { same = false; byId[id] = alpineGame(r); }
      });
      if (!same) alpine = { byId: byId, games: data.races.map(function (r) { return byId['alpine:' + r.id]; }) };
      alpineErr = '';
    }).catch(function () {
      alpineErr = ALPINE_ERROR; alpineNext = Date.now() + RETRY_MS;
    }).then(function () {
      alpineRead = null;
      return alpine;
    });
    return alpineRead;
  }

  var RETRY_MS = 20000;   // scores that didn't load are asked for again this soon while Sports is open

  /* ---------- reading ESPN ---------- */
  function num(x) { return x == null || x === '' ? null : +x; }
  /* ESPN's logo for a dark screen (500-dark): the plain one has black lettering on some teams (Ohio State's
     "OHIO STATE" across the O), which vanished on TiviBro's dark cards and in the screensaver. */
  function darkLogo(u) { return String(u || '').replace(/^http:/, 'https:').replace(/(\/teamlogos\/[a-z]+)\/500\//, '$1/500-dark/'); }
  function team(lg, t) {
    var tm = t.team || {}, rec = (t.records || [])[0];
    var o = { abbr: tm.abbreviation || '', name: tm.shortDisplayName || tm.displayName || tm.name || '', full: tm.displayName || '', loc: tm.location || '',
      logo: darkLogo(tm.logo), color: tm.color || '', alt: tm.alternateColor || '', home: t.homeAway === 'home', score: num(t.score),
      rec: rec && rec.summary || '', rank: t.curatedRank && t.curatedRank.current < 26 ? t.curatedRank.current : 0, win: !!t.winner };
    o.eid = String(tm.id || '');           // ESPN's own id (the phone's Sports widget reads ESPN with it; soccer's My teams id)
    o.id = teamId(lg, o);
    return o;
  }
  /* The My teams id ("nhl:det") for an ESPN team: by its full name ("Detroit Red Wings", "Michigan Wolverines"),
     else its abbreviation where the two agree.  ESPN writes some differently (NO for New Orleans, UTAH, WSH). */
  var idCache = {};
  function teamId(lg, o) {
    if (!lg.team || typeof Teams === 'undefined' || !Teams.all) return '';
    var key = lg.team + '|' + o.full + '|' + o.abbr + '|' + (o.eid || '');
    if (idCache[key] != null) return idCache[key];
    // Soccer: by ESPN's own id, the same in every competition (a club's league, cups and Europe).
    if (o.eid && Teams.byEid) { var be = Teams.byEid(lg.team, o.eid); if (be) return (idCache[key] = be.id); }
    if (lg.team === 'soccer' || lg.team === 'nations') return (idCache[key] = '');
    var full = Teams.norm(o.full).trim(), id = '';
    // By full name; a team whose name is one word (cricket's "India") by its name.
    Teams.all().some(function (x) { if (x.league === lg.team && (x.full.some(function (f) { return f.trim() === full; }) || Teams.norm(x.name).trim() === full)) { id = x.id; return true; } return false; });
    // Else by abbreviation, but never for cricket: its sides share them (SA is South Africa's men and its women).
    if (!id && lg.team !== 'cricket') { var t = Teams.team(lg.team + ':' + o.abbr.toLowerCase()); if (t) id = t.id; }
    return (idCache[key] = id);
  }
  /* Where the ball is in a football game being played (ESPN's competition.situation, free on the scoreboard): drawn as
     a field in the info panel, the guide's details and Sports' cards (field.js).  ESPN's yardLine counts from the
     home team's goal line (checked on live NFL games: DEN at NYJ, "1st & Goal at NYJ 4", is 4; MIA at CHI 30 is 70).
     null when ESPN says nothing (between quarters, before kickoff) or it isn't football. */
  /* In the red zone: the team with the ball inside the 20 it attacks (the home team attacks the visitors' goal, yardLine
     80 and up; the visitors the home goal, 20 and under).  From where the ball is, not ESPN's isRedZone alone: during an
     official timeout ESPN kept it on with the ball at the offence's own 35 (Chargers at Raiders, Dec 13). */
  function redZone(s, poss) {
    if (!poss) return !!s.isRedZone;
    var yl = +s.yardLine;
    return poss.home ? yl >= 80 : yl <= 20;
  }
  function situation(lg, c, teams) {
    var s = c.situation;
    if (!s || s.yardLine == null || !/^football\//.test(lg.path || '')) return null;
    var poss = null;
    teams.forEach(function (t) { if (s.possession != null && t.eid === String(s.possession)) poss = t; });
    var lp = s.lastPlay || {};
    return { yl: +s.yardLine, down: +s.down || 0, dist: +s.distance || 0, text: s.downDistanceText || '', short: s.shortDownDistanceText || '',
      at: s.possessionText || '', poss: poss ? poss.abbr : '', homeBall: poss ? !!poss.home : null, red: redZone(s, poss),
      last: String(lp.text || '').trim(), drive: (lp.drive && lp.drive.description) || '', outs: [num(s.awayTimeouts), num(s.homeTimeouts)] };
  }
  function game(lg, e) {
    var c = (e.competitions || [])[0] || {}, st = (e.status || c.status || {}), ty = st.type || {};
    var teams = (c.competitors || []).filter(function (t) { return t.team; }).map(function (t) { return team(lg, t); });
    // Visitors first, as the guide says it ("Lions at Packers").
    teams.sort(function (a, b) { return (a.home ? 1 : 0) - (b.home ? 1 : 0); });
    var nets = [];
    (c.broadcasts || []).forEach(function (b) { (b.names || []).forEach(function (n) { if (nets.indexOf(n) < 0) nets.push(n); }); });
    (c.geoBroadcasts || []).forEach(function (b) { var n = b.media && b.media.shortName; if (n && nets.indexOf(n) < 0) nets.push(n); });
    // tbd: ESPN has the day but not the time yet (timeValid false: spring training months ahead, set at midnight Eastern).
    return { id: String(e.id), lg: lg.id, s: Date.parse(e.date || c.date) || 0, state: ty.state || 'pre', done: !!ty.completed, tbd: c.timeValid === false,
      detail: ty.shortDetail || ty.detail || '', clock: st.displayClock || '', period: st.period || 0, name: e.name || e.shortName || '',
      teams: teams, nets: nets, venue: c.venue && c.venue.fullName || '', note: (c.notes || [])[0] && c.notes[0].headline || '',
      sit: ty.state === 'in' ? situation(lg, c, teams) : null, bb: ty.state === 'in' ? bases(lg, c) : null };
  }
  /* A baseball game being played, as the scoreboard has it: the bases taken, outs, balls and strikes ({ on, outs, b, s,
     w: when read }), so the diamond is up to date between game summaries.  ESPN gives each base as true or a runner. */
  function bases(lg, c) {
    var s = c.situation;
    if (!s || lg.path !== 'baseball/mlb' || s.outs == null) return null;
    return { on: [!!s.onFirst, !!s.onSecond, !!s.onThird], outs: +s.outs || 0, b: +s.balls || 0, s: +s.strikes || 0, w: Date.now() };
  }
  /* A race weekend (Formula 1, discussion #200): ESPN's event holds each session (practice, qualifying, the sprint,
     the race) as a competition of its own, with its time, state and broadcasters.  One item per session, so the
     row shows the weekend's times and each session is live, reminded of or found in the guide on its own.  The
     first three of a session run or finished are under it ("1 K. Antonelli  2 G. Russell  3 L. Norris"). */
  // The sessions' names, translated where they're shown (sportshub.js); T() here only marks them for the translations.
  function T(x) { return x; }
  var SESSION = { fp1: T('Practice 1'), fp2: T('Practice 2'), fp3: T('Practice 3'), qual: T('Qualifying'), ss: T('Sprint qualifying'), sq: T('Sprint qualifying'), sprint: T('Sprint'), race: T('Race') };
  function race(lg, e) {
    return (e.competitions || []).map(function (c, i) {
      var ty = (c.status || {}).type || {}, ab = String((c.type || {}).abbreviation || '').toLowerCase(), nets = [];
      (c.broadcasts || []).forEach(function (b) { (b.names || []).forEach(function (n) { if (nets.indexOf(n) < 0) nets.push(n); }); });
      var top = (c.competitors || []).filter(function (x) { return x.athlete && x.order; }).sort(function (a, b) { return a.order - b.order; }).slice(0, 3)
        .map(function (x) { return x.order + ' ' + (x.athlete.shortName || x.athlete.displayName || ''); });
      return { id: String(e.id) + '-' + (c.id || i), ev: String(e.id), lg: lg.id, s: Date.parse(c.date || c.startDate) || 0, state: ty.state || 'pre', done: !!ty.completed,
        detail: ty.shortDetail || ty.detail || '', clock: '', period: 0, name: e.name || e.shortName || '', session: SESSION[ab] || (c.type || {}).text || ab.toUpperCase(),
        teams: [], nets: nets, venue: (e.circuit && e.circuit.fullName) || '', note: '', top: ty.state === 'pre' ? [] : top };
    }).filter(function (g) { return g.s; });
  }
  // The cricket series kept besides internationals: the big T20 leagues and the world events.
  var CRICKET_LEAGUES = /premier league|big bash|super league|the hundred|sa20|international league t20|caribbean premier|major league cricket|world cup|champions trophy|asia cup|world test championship/i;
  /* Cricket from ESPN's header for the sport (site.web.api.espn.com/apis/v2/scoreboard/header?sport=cricket): the
     matches on now, just played and next, across every series.  Only internationals (Tests, ODIs, T20Is, men's and
     women's: internationalClassId > 0) and the big T20 leagues are kept; the rest is domestic cricket few follow.
     The score is cricket's own ("245/6 (42.3 ov)", "356 & 120/2"), kept as written; the winner is ESPN's.  The line
     under it says how the match stands ("India trail by 297 runs", "New Zealand won by 6 wickets"). */
  function cricket(lg, j) {
    var out = [];
    ((j.sports || [])[0] || { leagues: [] }).leagues.forEach(function (L) {
      (L.events || []).forEach(function (e) {
        var intl = +((e.class || {}).internationalClassId || 0) > 0;
        if (!intl && !CRICKET_LEAGUES.test(L.name || '')) return;
        if (/under-?19|u19|\ba team\b/i.test((L.name || '') + ' ' + (e.name || ''))) return;
        var fs = e.fullStatus || {}, ty = fs.type || {};
        var teams = (e.competitors || []).map(function (c) {
          return { abbr: c.abbreviation || '', name: c.displayName || c.name || '', full: c.displayName || '', loc: c.location || '', logo: String(c.logo || '').replace(/^http:/, 'https:'),      // cricket has no dark logos (500-dark is a 404)
            color: String(c.color || '').replace('#', ''), alt: '', home: c.homeAway === 'home', score: c.score ? String(c.score) : null, rec: '', rank: 0, win: !!c.winner, id: '', eid: String(c.id || '') };
        }).map(function (t) { t.id = teamId(lg, t); return t;           // My teams' id ("cricket:ind"), so a side can be followed
        }).sort(function (a, b) { return (a.home ? 1 : 0) - (b.home ? 1 : 0); });
        if (teams.length !== 2) return;
        var state = e.status === 'in' || e.status === 'post' ? e.status : 'pre';
        out.push({ id: String(e.id), lg: lg.id, s: Date.parse(e.date) || 0, state: state, done: state === 'post',
          detail: state === 'pre' ? '' : fs.summary || ty.shortDetail || e.summary || '', clock: '', period: e.period || 0, name: e.name || '',
          teams: teams, nets: [], venue: e.location || '', note: [e.title, (e.class || {}).generalClassCard, L.name].filter(Boolean).filter(function (x, i, a) { return a.indexOf(x) === i; }).join('  ·  '), text: true });
      });
    });
    return out;
  }
  /* An answer from ESPN, asked from the page itself.  Where that fails (a browser or a network that stops it), the
     helper asks instead, and goes first for the next half hour.  ESPN refuses many VPNs' addresses with a 403, which
     the page only sees as "Failed to fetch" (no CORS header on it): the helper sees the 403, so the screen can say so.
     What each said is in the log.  The helper sends the browser's own User-Agent, not a playlist's. */
  var viaHelper = 0, NO_ESPN = T('ESPN, where the scores come from, can\'t be reached.  An ad blocker, a VPN or a DNS filter on your network may be stopping it.');
  var REFUSED = T('ESPN, where the scores come from, refuses this connection.  It does that to many VPNs: try with the VPN off, or another VPN server.');
  function T(s) { return s; }          // marked for the translations here; the screen translates it
  /* Refused (403, 451): the next request would be too, and there is one for every league and day.  So nothing is asked of
     that address for a minute, then two, four and so on up to a quarter of an hour, and then one request goes first
     (gate): the others follow when it's answered.  Not while others of its requests are answered (OK_MS): then it's that
     league alone.  now: at once, for Try again and the open Sports screen's own tries (sportshub.js probe: one request).
     quiet on the error: said in the log already. */
  var hosts = {}, REFUSED_MAX = 15 * 60000, OK_MS = 5 * 60000, GATE_MS = 20000;
  function hostOf(url) { var h = url.split('/')[2]; return hosts[h] || (hosts[h] = { n: 0, till: 0, ok: 0, gate: null }); }
  function eachHost(f) { Object.keys(hosts).forEach(function (h) { if (hosts[h].n) f(hosts[h]); }); }
  function refusedAgain() { var e = new Error(REFUSED); e.quiet = true; return e; }
  // The Sports screen opens: the wait is over.
  function askNow() { eachHost(function (h) { h.till = 0; }); }
  function espn(url, now) {
    var h = hostOf(url), go = function () { return askEspn(url, h); };
    if (!h.n) return go();
    if (h.gate) return h.gate.then(go, function (e) { if (e.refused) throw refusedAgain(); return go(); });
    if (!now && Date.now() < h.till) return Promise.reject(refusedAgain());
    var first = go(), gate = h.gate = new Promise(function (res, rej) {
      first.then(res, rej);
      setTimeout(function () { rej(new Error('no answer')); }, GATE_MS);          // the others don't wait for one that hangs
    });
    var open = function () { if (h.gate === gate) h.gate = null; };
    gate.then(open, open);
    return first.then(null, function (e) { if (!e.refused) h.n = 0; throw e; });
  }
  function askEspn(url, h) {
    return askBoth(url).then(function (d) { h.n = 0; h.ok = Date.now(); return d; }, function (e) {
      if (!e.refused || Date.now() - h.ok < OK_MS) throw e;
      if (h.n && Date.now() < h.till) e.quiet = true;           // one of several asked together
      else h.till = Date.now() + Math.min(REFUSED_MAX, 60000 * Math.pow(2, h.n++));
      throw e;
    });
  }
  // One request, from the page and then the helper, or the other way round (viaHelper above).
  function askBoth(url) {
    var agent = typeof navigator !== 'undefined' && navigator.userAgent || '';
    var relay = typeof Net !== 'undefined' && Net.wrap ? Net.wrap(url, { always: true, ua: agent }) : url, helper = relay !== url, first = helper && Date.now() < viaHelper;
    function ask(byHelper) {
      return fetch(byHelper ? relay : url, { cache: 'no-store' }).then(function (r) {
        if (r.ok) return r.json();
        // The helper's own 502 (plain text) says why it got no answer.
        if (byHelper && r.status === 502 && r.text) return r.text().then(function (t) { throw new Error(String(t).slice(0, 200)); });
        var e = new Error('ESPN said ' + r.status); e.status = r.status; throw e;
      });
    }
    // Neither way worked (b: the helper's error, when there is one): the error the screen shows.
    function none(a, b) {
      var st = (b && b.status) || a.status, e = new Error(st === 403 || st === 451 ? REFUSED : st ? 'ESPN said ' + st : NO_ESPN);
      e.why = a.message + (b ? '; helper: ' + b.message : ''); e.refused = st === 403 || st === 451; throw e;
    }
    return ask(first).then(null, function (e) {
      if (!helper) none(e);
      viaHelper = 0;
      return ask(!first).then(function (d) { if (!first) viaHelper = Date.now() + 30 * 60000; return d; }, function (e2) { if (first) none(e2, e); none(e, e2); });
    });
  }
  /* Loads a league's games for a day from ESPN, kept for a while (shorter while a game is live), one load at a time
     per day. */
  function load(lg, key, force) {
    if (lg.id === 'alpine') return loadAlpine();
    var day = (store[lg.id] || (store[lg.id] = {}))[key], now = Date.now(), today = key === dayKey(0);
    var ttl = !today ? AHEAD_MS : day && day.games.some(function (g) { return g.state === 'in'; }) ? LIVE_MS : TODAY_MS;
    if (day && day.err) ttl = Math.min(ttl, RETRY_MS);      // a failure isn't kept like an answer
    if (!force && day && now - day.at < ttl) return Promise.resolve(day);
    var bk = lg.id + key;
    if (busy[bk]) return busy[bk];
    // Cricket's header has no days: it all comes with today, and the other days are empty.
    if (lg.header && !today) { store[lg.id][key] = { at: now, games: [] }; return Promise.resolve(store[lg.id][key]); }
    /* College: every top-division game, not only ESPN's pick.  Without groups, today's college football board held
       only ranked and featured games (an unranked Big Ten game was missing from My teams), and college basketball's
       one game.  groups 80 is FBS football, 50 is Division I basketball. */
    var college = lg.id === 'ncaaf' ? '&groups=80&limit=200' : lg.id === 'ncaab' || lg.id === 'ncaaw' ? '&groups=50&limit=200' : '';
    var url = lg.header ? 'https://site.web.api.espn.com/apis/v2/scoreboard/header?sport=' + lg.header + '&lang=en&region=us'
      : BASE + lg.path + '/scoreboard' + ((today ? '' : '?dates=' + key) + college).replace(/^&/, '?');
    busy[bk] = espn(url, force).then(function (j) {
      var list = lg.header ? cricket(lg, j) : lg.race ? [].concat.apply([], (j.events || []).map(function (e) { return race(lg, e); }))
        : (j.events || []).map(function (e) { return game(lg, e); }).filter(function (g) { return g.s && g.teams.length === 2; });
      store[lg.id][key] = { at: Date.now(), games: list };
      keepSeen(list);
      // Days gone by aren't kept (TiviBro can stay open for days).
      var y = dayKey(-4); Object.keys(store[lg.id]).forEach(function (k) { if (k < y) delete store[lg.id][k]; });
      return store[lg.id][key];
    }, function (e) {
      var old = store[lg.id][key];
      if (typeof Log !== 'undefined' && !(e && e.quiet)) Log.warn('sports', lg.name + ' scores not loaded: ' + (e && (e.why || e.message)));
      store[lg.id][key] = { at: Date.now(), games: old ? old.games : [], err: e && e.message || 'no answer' };
      return store[lg.id][key];
    }).then(function (d) {
      /* A new board: each game's channels are worked out again (one gone live keeps its channel), but the guide
         isn't looked through again unless the teams playing changed (guideGames), which held the remote up for a
         second whenever a live game's score came in. */
      delete busy[bk]; if (chanCache) chanCache.games = {}; return d;
    });
    return busy[bk];
  }
  /* What ESPN said of each game being played over the last few minutes, so the game on the channel you're watching
     can be shown as it was when the picture you see was live (field.js asWatched): ESPN runs ahead of an IPTV stream,
     often by half a minute or more, and the field or score would give a play away before it's seen. */
  var seen = {}, SEEN_MS = 10 * 60000;
  function keepSeen(list, at) {
    var now = at || Date.now();
    list.forEach(function (g) {
      if (g.state !== 'in' && !(g.state === 'post' && seen[g.id])) return;
      var h = seen[g.id] || (seen[g.id] = []);
      h.push({ t: now, g: g });
      while (h.length && h[0].t < now - SEEN_MS) h.shift();
    });
    Object.keys(seen).forEach(function (id) { var h = seen[id]; if (!h.length || h[h.length - 1].t < now - SEEN_MS) delete seen[id]; });
  }
  // The oldest answer kept for a game being played, or null.
  function oldestSeen(g) { var h = g && seen[g.id]; return h && h.length ? h[0].g : null; }
  // The game as ESPN said it lagMs ago (the newest answer at least that old), or null when nothing that old is kept.
  function asSeen(g, lagMs, now) {
    var h = g && seen[g.id], t = (now || Date.now()) - lagMs, out = null;
    (h || []).forEach(function (x) { if (x.t <= t) out = x.g; });
    return out;
  }

  /* Today for every league shown and tomorrow (a league with nothing today shows tomorrow), and the week ahead
     for the leagues of the teams you follow (My teams).  Each answer is shown as it comes. */
  // The leagues loaded: the ones shown, and those of the teams you follow (My teams shows them even when their league isn't).
  function loaded() { var l = leagues(), ids = l.map(function (x) { return x.id; }); followedLeagues().forEach(function (id) { if (ids.indexOf(id) < 0 && BY[id]) l.push(BY[id]); }); return l; }
  function refresh(force, then) {
    var jobs = [], mine = followedLeagues();
    loaded().forEach(function (lg) {
      if (lg.id === 'alpine') { jobs.push(loadAlpine()); return; }
      jobs.push(load(lg, dayKey(0), force), load(lg, dayKey(1), force));
      // Yesterday too: last night's finals for Recent results (and a game loaded before it started doesn't stay
      // "7:30pm" for good).  The days ahead only for your teams' leagues.
      jobs.push(load(lg, dayKey(-1), false));
      // Your teams' leagues: three more days back for Recent results.
      if (mine.indexOf(lg.id) >= 0) for (var b = 2; b <= 4; b++) jobs.push(load(lg, dayKey(-b), false));
      if (mine.indexOf(lg.id) >= 0) for (var d = 2; d <= AHEAD_DAYS; d++) jobs.push(load(lg, dayKey(d), false));
    });
    jobs.forEach(function (j) { j.then(function () { if (then) then(); }); });
    return Promise.all(jobs);
  }
  function anyLive() { return all().some(function (g) { return g.state === 'in'; }); }
  function all() {
    var out = scoreboards();
    if (alpine && leagues().indexOf(BY.alpine) >= 0) {
      var now = Date.now(), index = alpineGuide(now);
      alpine.games.forEach(function (g) { alpineChannels(g, now, index); out.push(g); });
    }
    return out;
  }
  /* Every loaded scoreboard game once. ESPN can include a game in two days' answers: the newer answer wins. */
  function scoreboards() {
    var out = [], at = {}, pos = {};
    loaded().forEach(function (lg) {
      var m = store[lg.id] || {};
      Object.keys(m).forEach(function (k) {
        m[k].games.forEach(function (g) {
          if (pos[g.id] == null) { pos[g.id] = out.length; at[g.id] = m[k].at; out.push(g); }
          else if (m[k].at > at[g.id]) { out[pos[g.id]] = g; at[g.id] = m[k].at; }
        });
      });
    });
    return out;
  }
  function day(lgId, off) {
    if (lgId === 'alpine') {
      if (!alpine) return null;
      var now = Date.now(), key = ymd(localDay(now, off)), index = alpineGuide(now);
      return alpine.games.filter(function (g) { alpineChannels(g, now, index); return alpineDate(g) === key; });
    }
    var m = store[lgId] || {}, d = m[dayKey(off)]; return d ? d.games : null;
  }
  function errOf(lgId) { if (lgId === 'alpine') return alpineErr; var d = (store[lgId] || {})[dayKey(0)]; return d && d.err || ''; }
  // Today only, for these leagues (the score bar and alerts while you watch: no days ahead).
  /* The followed teams' leagues for today and the next [days] days (watch.js, before team reminders are set): with
     no board read, ESPN couldn't rule out a replay, and a 7 AM "College Football" on FOX Sports 1 got a reminder. */
  function readAhead(ids, days) {
    var keys = []; for (var d = 0; d <= days; d++) keys.push(dayKey(d));
    return Promise.all(ids.map(function (id) {
      return id === 'alpine' ? load(BY[id], keys[0]) : BY[id] ? Promise.all(keys.map(function (k) { return load(BY[id], k).catch(function () {}); })) : null;
    }));
  }
  function refreshToday(ids, force) { return Promise.all(ids.map(function (id) { return BY[id] ? load(BY[id], dayKey(0), force) : null; })); }
  // A game again from what's loaded (the newest answer), by its id.
  function byId(id) {
    if (String(id).indexOf('alpine:') === 0) {
      var race = alpine && alpine.byId[id];
      if (race) channels(race);
      return race || null;
    }
    var g = null; scoreboards().forEach(function (x) { if (x.id === id) g = x; }); return g;
  }

  /* ---------- a game's page: box score by period, leaders, the standings of its division ----------
     .../summary?event=<id>: about 400 KB (it has every play), so only for the page that's open, kept a minute
     (30 seconds while live) and only the parts used. */
  var sums = {};
  function summary(g, force) {
    var lg = BY[g.lg], c = sums[g.id], ttl = g.state === 'in' ? LIVE_MS : 60000;
    if (!lg || g.alpine) return Promise.resolve(null);
    // Cricket: the card has it all (the scores, how it stands, the series); no box score by period.
    if (lg.header) return Promise.resolve({ lines: [], leaders: [], standings: [], venue: g.venue || '', city: '', none: true });
    if (lg.race) return raceStandings(lg, force);
    if (!force && c && Date.now() - c.at < ttl) return Promise.resolve(c.v);
    return espn(BASE + lg.path + '/summary?event=' + encodeURIComponent(g.id)).then(function (j) {
      var v = readSummary(j, lg);
      Object.keys(sums).forEach(function (k) { if (Date.now() - sums[k].at > 10 * 60000) delete sums[k]; });
      sums[g.id] = { at: Date.now(), v: v };
      return v;
    }, function (e) { if (typeof Log !== 'undefined' && !(e && e.quiet)) Log.warn('sports', 'Game page not loaded: ' + (e && e.message)); return c ? c.v : null; });
  }
  /* The leagues whose plays ESPN places (arena.js draws them): a hockey rink, a basketball court, a soccer pitch (every
     shot, from the game's commentary) and a baseball diamond (where each ball in play went, each pitch, and the bases
     and count from the latest play).  College basketball places its shots as the NBA does. */
  var ARENA = { nhl: 'rink', nba: 'court', wnba: 'court', ncaab: 'court', ncaaw: 'court', mlb: 'diamond',
    mls: 'pitch', epl: 'pitch', ucl: 'pitch', laliga: 'pitch', seriea: 'pitch', bundesliga: 'pitch', ligue1: 'pitch',
    eredivisie: 'pitch', primeira: 'pitch', superlig: 'pitch' };
  LEAGUES.forEach(function (l) { if (isSoccer(l.id)) ARENA[l.id] = 'pitch'; });      // the cups and the national teams' games too
  /* A summary's shots, oldest first, the last 300: k 'goal', 'shot' or 'miss' on a rink (x -100..100 along it, y
     -42.5..42.5 across, feet from centre ice), or made and v (points) on a court (x 0..50 across, y feet from the
     baseline the team attacks); h the home team's, p the period, c its clock, t ESPN's words, w when it happened (for
     the delay to the picture), pp a power play's words.  Free throws are left out: the NBA gives them no place, college
     games put them under the basket. */
  function readPlays(j, kind, comp) {
    if (kind === 'pitch') return pitchPlays(j, comp);
    if (kind === 'diamond') return diamondPlays(j);
    var home = {};
    (comp.competitors || []).forEach(function (t) { if (t.team) home[String(t.team.id)] = t.homeAway === 'home'; });
    var out = [];
    (j.plays || []).forEach(function (p) {
      var c = p.coordinate, tm = p.team && String(p.team.id);
      if (!c || tm == null || !(tm in home)) return;
      var x = +c.x, y = +c.y, ty = p.type && p.type.text || '';
      var o = { h: home[tm], x: x, y: y, p: p.period && +p.period.number || 0, c: p.clock && p.clock.displayValue || '', t: String(p.text || ''), w: Date.parse(p.wallclock || '') || 0 };
      if (kind === 'rink') {
        if (!(Math.abs(x) <= 100 && Math.abs(y) <= 43)) return;
        o.k = ty === 'Goal' ? 'goal' : ty === 'Shot' ? 'shot' : /^(Missed|Blocked)/.test(ty) ? 'miss' : '';
        if (!o.k) return;
        // A blocked shot is the blocking team's play at ESPN ("Mason Lohrei shot blocked by Jordan Staal": Carolina's):
        // it's drawn as the shooter's.
        if (/^Blocked/.test(ty)) o.h = !o.h;
        var st = p.strength && (p.strength.text || p.strength.abbreviation) || '';
        if (/power ?play/i.test(st)) o.pp = st;
      } else {
        // A college shot right on the baseline can say y -1: on the line.
        if (!p.shootingPlay || /free ?throw/i.test(ty + ' ' + o.t) || !(x >= 0 && x <= 50 && y >= -2 && y <= 94)) return;
        o.y = Math.max(0, y); o.made = !!p.scoringPlay; o.v = +p.scoreValue || 0;
      }
      out.push(o);
    });
    return out.slice(-300);
  }
  /* A soccer game's shots from its commentary, oldest first: k 'goal', 'on' (on target, or off the woodwork), 'off' or
     'blocked'; x 0..100 along the pitch toward the goal the team attacks, y 0..100 across; h, p, c (the minute), t, w
     as readPlays.  Commentary names a team only by its name.  The game's key events (its goals) when there's none. */
  var SHOT_KIND = { 'Goal': 'goal', 'Goal - Header': 'goal', 'Goal - Free-kick': 'goal', 'Goal - Volley': 'goal', 'Penalty - Scored': 'goal', 'Own Goal': 'goal',
    'Shot On Target': 'on', 'Shot Hit Woodwork': 'on', 'Penalty - Saved': 'on', 'Shot Off Target': 'off', 'Penalty - Missed': 'off', 'Shot Blocked': 'blocked' };
  function pitchPlays(j, comp) {
    var home = {};
    (comp.competitors || []).forEach(function (t) { if (t.team) { home[String(t.team.id)] = t.homeAway === 'home'; home['n:' + t.team.displayName] = t.homeAway === 'home'; } });
    var src = (j.commentary || []).map(function (x) { return x.play; }).filter(Boolean);
    if (!src.length) src = j.keyEvents || [];
    var out = [];
    src.forEach(function (p) {
      var ty = p.type && p.type.text || '', k = SHOT_KIND[ty] || (/^Goal\b/.test(ty) ? 'goal' : '');
      var tm = p.team ? (p.team.id != null && String(p.team.id) in home ? String(p.team.id) : 'n:' + p.team.displayName) : '';
      if (!k || !(tm in home) || p.fieldPositionX == null || p.fieldPositionY == null) return;
      // An own goal is put in by the other side, at the goal it defends: drawn as the scoring team's goal.
      var x = +p.fieldPositionX, y = +p.fieldPositionY;
      if (!(x >= 0 && x <= 100 && y >= 0 && y <= 100)) return;
      out.push({ h: home[tm], x: x, y: y, k: k, p: p.period && +p.period.number || 0, c: p.clock && p.clock.displayValue || '', t: String(p.text || p.shortText || ''), w: Date.parse(p.wallclock || '') || 0 });
    });
    return out.slice(-300);
  }
  /* A baseball game's balls in play and pitches, oldest first: k 'hr', 'hit' or 'out' with x, y where the ball went
     (Gameday's field: home plate near 125, 200, about 2.5 ft to a unit), or k 'pitch' with x, y where it crossed (the
     strike zone near 88..146 across, 152..194 down), r its result (ball, strike, foul, play), sp its speed and pt its
     type.  Each carries st, the game after it: on (1st, 2nd, 3rd taken), outs, b and s (the count).  h is the team
     batting, ab its at-bat.  The newest 300 pitches and every ball in play. */
  function diamondPlays(j) {
    var out = [], nPitch = 0, st = null, bip = null;
    (j.plays || []).forEach(function (p) {
      var ty = p.type && p.type.text || '', top = p.period && p.period.type === 'Top', w = Date.parse(p.wallclock || '') || 0, t = String(p.text || '');
      if (!/^(Start|End) Inning/.test(ty) && p.outs != null) {
        var rc = p.resultCount || p.pitchCount || {};
        st = { on: [!!p.onFirst, !!p.onSecond, !!p.onThird], outs: +p.outs || 0, b: +rc.balls || 0, s: +rc.strikes || 0 };
      }
      var o = { h: !top, p: p.period && +p.period.number || 0, top: top, t: t, w: w, ab: p.atBatId || '', st: st };
      // A hit's own words come in a row after its pitch ("Antonacci doubled to center."): they replace the result's name.
      if (ty === 'Play Result' && bip && bip.ab === o.ab && t) { bip.t = t; bip.st = st; return; }
      if (!/^Pitch \d/.test(t) || !p.pitchCoordinate) return;
      o.r = /Ball In Play/.test(t) ? 'play' : /^Ball|Automatic Ball/.test(ty) ? 'ball' : /^Foul/.test(ty) && !/Out/.test(ty) ? 'foul' : /^Strike/.test(ty) ? 'strike' : '';
      if (!o.r) return;
      o.k = 'pitch'; o.x = +p.pitchCoordinate.x; o.y = +p.pitchCoordinate.y; o.sp = +p.pitchVelocity || 0; o.pt = p.pitchType && p.pitchType.text || ''; o.n = +p.atBatPitchNumber || 0;
      nPitch++; out.push(o);
      /* The ball in play: where it went, a home run, a hit or an out by the pitch's result ("Double", "Fly Out"), named
         by it until the words come. */
      var hc = p.hitCoordinate;
      if (o.r === 'play' && hc && +hc.x > 0 && +hc.y > 0) {
        bip = { k: /^Home Run/.test(ty) ? 'hr' : /^(Single|Double|Triple|Ground Rule)/.test(ty) ? 'hit' : 'out', h: o.h, x: +hc.x, y: +hc.y, p: o.p, top: top, t: ty, w: w, ab: o.ab, st: st };
        out.push(bip);
      }
    });
    // The oldest pitches past 300 go; balls in play stay.
    var drop = Math.max(0, nPitch - 300);
    return out.filter(function (x) { return x.k !== 'pitch' || drop-- <= 0; });
  }
  // The shots kept for game g (summary()), or null when none were read; and reading them again when they're old.
  function plays(g) { var c = g && sums[g.id]; return c && c.v && c.v.plays || null; }
  /* Live hockey and basketball games' shots, read again when older than maxAge.  One game at a time, the first a couple
     of seconds after it's asked: Sports opening on a busy night asked for every live game's summary at once (hundreds
     of KB each) and drew itself again as each came, which made it slow to open.  Drawn again once the queue is done. */
  var playsAsked = {}, playsQ = [], playsBusy = false, playsT = 0;
  function playsSoon(g, maxAge) {
    if (!g || !ARENA[g.lg] || g.state !== 'in' || playsAsked[g.id]) return;
    var c = sums[g.id];
    if (c && Date.now() - c.at < (maxAge || LIVE_MS)) return;
    playsAsked[g.id] = 1;
    playsQ.push(g);
    if (!playsBusy && !playsT) playsT = setTimeout(playsNext, 2500);
  }
  // Reads the next game's summary in the queue; when the queue is empty, tells the screens once.
  function playsNext() {
    playsT = 0;
    var g = playsQ.shift();
    if (!g) { playsBusy = false; changed(); return; }
    playsBusy = true;
    var done = function () { delete playsAsked[g.id]; playsNext(); };
    summary(g, true).then(done, done);
  }
  /* A race league's page: the drivers' and the teams' championship, as the standings of a game's page are drawn
     (.../apis/v2/sports/racing/f1/standings), kept an hour. */
  var raceSt = {};
  function raceStandings(lg, force) {
    var c = raceSt[lg.id];
    if (!force && c && Date.now() - c.at < 3600e3) return Promise.resolve(c.v);
    return espn('https://site.api.espn.com/apis/v2/sports/' + lg.path + '/standings').then(function (j) {
      var v = { lines: [], leaders: [], venue: '', city: '', standings: readRaceStandings(j) };
      raceSt[lg.id] = { at: Date.now(), v: v };
      return v;
    }, function (e) { if (typeof Log !== 'undefined' && !(e && e.quiet)) Log.warn('sports', lg.name + ' standings not loaded: ' + (e && e.message)); return c ? c.v : null; });
  }
  function readRaceStandings(j) {
    return (j.children || []).map(function (ch) {
      var drivers = /driver/i.test(ch.name || '');
      return { race: 1, name: drivers ? T('Drivers\' championship') : T('Constructors\' championship'), rows: ((ch.standings || {}).entries || []).slice(0, 20).map(function (e) {
        var st = {}; (e.stats || []).forEach(function (x) { st[x.name] = x.displayValue; });
        var who = drivers ? e.athlete && (e.athlete.shortName || e.athlete.displayName) : e.team && (e.team.displayName || e.team.name);
        return { team: who || '', rec: '', extra: { k: 'PTS', v: st.championshipPts || st.points || '0' }, streak: '', logo: '' };
      }) };
    }).filter(function (g) { return g.rows.length; });
  }
  /* Reads ESPN's game summary into the box score (each team's line by period), the leaders, the venue and the
     standings. */
  function readSummary(j, lg) {
    var comp = j.header && j.header.competitions && j.header.competitions[0] || {};
    var lines = (comp.competitors || []).map(function (t) {
      return { abbr: t.team && t.team.abbreviation || '', home: t.homeAway === 'home', score: t.score, periods: (t.linescores || []).map(function (l) { return l.displayValue != null ? l.displayValue : l.value; }) };
    }).sort(function (a, b) { return (a.home ? 1 : 0) - (b.home ? 1 : 0); });
    var leaders = (j.leaders || []).map(function (tl) {
      return { abbr: tl.team && tl.team.abbreviation || '', list: (tl.leaders || []).filter(function (x) { return x.leaders && x.leaders[0]; }).slice(0, 3).map(function (x) {
        var l = x.leaders[0]; return { what: x.displayName || x.name || '', who: l.athlete && (l.athlete.shortName || l.athlete.displayName) || '', value: l.displayValue || '' };
      }) };
    }).filter(function (x) { return x.list.length; });
    var groups = ((j.standings || {}).groups || []).slice(0, 2).map(function (gr) {
      return { name: String(gr.header || '').replace(/^\d{4}(-\d{2})?\s+/, ''), rows: ((gr.standings || {}).entries || []).map(function (e) {
        var st = {}; (e.stats || []).forEach(function (x) { st[x.name] = x.displayValue; });
        var rec = st.wins != null && st.losses != null ? st.wins + '-' + st.losses + (st.otLosses != null ? '-' + st.otLosses : st.ties && st.ties !== '0' ? '-' + st.ties : '') : st.overall || '';
        var extra = st.points != null ? { k: 'PTS', v: st.points } : st.gamesBehind != null ? { k: 'GB', v: st.gamesBehind } : st['vs. Conf.'] != null ? { k: 'CONF', v: st['vs. Conf.'] } : null;
        var lg = (e.logo || []).filter(function (l) { return (l.rel || []).indexOf('dark') >= 0; })[0] || (e.logo || [])[0];
        return { team: e.team || '', rec: rec, extra: extra, streak: st.streak || '', logo: lg && lg.href ? darkLogo(lg.href) : '' };
      }) };
    }).filter(function (gr) { return gr.rows.length; });
    var info = j.gameInfo || {};
    return { plays: lg && ARENA[lg.id] ? readPlays(j, ARENA[lg.id], comp) : null, lines: lines, leaders: leaders, standings: groups, venue: info.venue && info.venue.fullName || '', city: info.venue && info.venue.address ? [info.venue.address.city, info.venue.address.state].filter(Boolean).join(', ') : '' };
  }

  /* ---------- the game on a channel ---------- */
  /* The game a programme names by its teams ("New York Giants at Seattle Seahawks" on a team's channel, "Los Angeles
     Chargers @ Las Vegas Raiders" on a league pass), whoever you follow: a loaded game with both teams, starting
     between 15 minutes before the programme and its end.  null when the title doesn't name two teams. */
  function gameNamed(c, p) {
    if (!c || !p || !p.t || typeof Teams === 'undefined' || !Teams.named) return null;
    var ids = Teams.named(p.t, c.n, Teams.all(), true).map(function (x) { return x.id; });
    if (ids.length < 2) return null;
    var best = null;
    scoreboards().forEach(function (g) {
      if (best || g.teams.length !== 2 || g.s < p.s - 15 * 60000 || g.s >= p.e) return;
      if (g.teams.every(function (x) { return x.id && ids.indexOf(x.id) >= 0; })) best = g;
    });
    // Its league's board not read today yet (no Sports screen opened, nobody followed): read now, and the guide is
    // drawn again when it comes (changed()).
    var lg = String(ids[0]).split(':')[0], now = Date.now();
    if (!best && BY[lg] && p.s < now + 12 * 3600e3 && p.e > now - 3600e3) boardSoon(lg);
    return best;
  }
  /* The game on a channel now (so the score corner never repeats the game you're watching): what's on now names two
     teams (the guide, or an event channel's name), or the channel is a network ESPN says shows a game being played.
     Only games loaded already (refreshToday). */
  function gameOn(c) {
    if (!c) return null;
    var now = Date.now(), list = scoreboards().filter(function (g) { return g.state === 'in' || (g.state === 'pre' && g.s < now + 15 * 60000) || (g.state === 'post' && g.s > now - 5 * 3600e3 && now - g.s < 4 * 3600e3); });
    if (!list.length) return null;
    var texts = [];
    try { var nn = typeof Epg !== 'undefined' && Epg.nowNext ? Epg.nowNext(c) : null; if (nn && nn.now) texts.push(nn.now.t); } catch (e) {}
    try { var ev = typeof Events !== 'undefined' && Events.of ? Events.of(c) : null; if (ev && ev.title) texts.push(ev.title); } catch (e) {}
    var best = null;
    texts.forEach(function (t) {
      if (best || typeof Teams === 'undefined' || !Teams.named) return;
      var ids = Teams.named(t, c.n, Teams.all(), true).map(function (x) { return x.id; });
      if (ids.length < 2) return;
      list.forEach(function (g) { if (!best && g.teams.length === 2 && g.teams.every(function (x) { return x.id && ids.indexOf(x.id) >= 0; })) best = g; });
    });
    if (best) return best;
    // A listing that names the game only in its description ("Live: College Football" on a local CBS station): the
    // channel is one of the game's own (channels(), from teams.js), so the score corner isn't shown over it.
    /* The closest match wins: a description naming both teams ("The Detroit Lions host the Tampa Bay Buccaneers")
       over one that names a team in passing ("...lost their last game to Chicago"), or the corner showed the
       game being watched and left out the other. */
    var bestR = Infinity;
    list.forEach(function (g) {
      if (g.state !== 'in') return;
      // A programme naming only the league says which game only when that league has one game on.
      var many = list.filter(function (o) { return o.lg === g.lg && o.state === 'in'; }).length > 1;
      channels(g).forEach(function (x) { if (x.c.k === c.k && x.r < bestR && !(x.how === 'league' && many)) { bestR = x.r; best = g; } });
    });
    if (best) return best;
    var b = bare(Library.name(c));
    list.forEach(function (g) {
      if (best || g.state !== 'in') return;
      if (g.nets.some(function (n) { var w = NETS[squash(n)] || NETS[squash(n).replace(/hd$/, '')]; return w && w.indexOf(b) >= 0; })) best = g;
    });
    return best;
  }

  /* ---------- the game a listing is (the guide) ----------
     A local station's "NFL Football" or "Live: College Football" says which league, not which game.  ESPN's
     scoreboard (read already for the Sports screen) says, only when it can be told for sure:
       1. the channels found for the game (channels(): the guide naming both teams, its description naming them,
          or a national network ESPN names), this channel at this listing's time;
       2. a local network station (ABC, CBS, FOX, NBC) and the one game of that league ESPN has on that network
          then (Sunday night, Thanksgiving, a national window);
       3. several games on that network at once (the NFL's 1:00 Sunday games on CBS go to different markets): the
          one with a team from the station's own city ("CBS | DETROIT"), else the game another copy of the same
          station names then (borrowed), else none, never a guess. */
  var LISTING = [[/\bnfl\b/, 'nfl'], [/\b(college|ncaa) football\b|\bncaaf\b|\bcfb\b/, 'ncaaf'], [/\bwnba\b/, 'wnba'], [/\bnba\b/, 'nba'],
    [/\bwomen'?s (college|ncaa) basketball\b|\bncaaw\b|\bwcbb\b/, 'ncaaw'], [/\b(college|ncaa|men'?s college) basketball\b|\bncaab\b/, 'ncaab'], [/\bnhl\b/, 'nhl'], [/\bmlb\b/, 'mlb'], [/\bmls\b/, 'mls'], [/\bpremier league\b/, 'epl'], [/\bchampions league\b/, 'ucl'],
    [/\bla ?liga\b/, 'laliga'], [/\bserie a\b/, 'seriea'], [/\bbundesliga\b/, 'bundesliga'], [/\bligue 1\b/, 'ligue1'],
    [/\beredivisie\b/, 'eredivisie'], [/\b(primeira liga|liga portugal)\b/, 'primeira'], [/\bs[uü]per lig\b/, 'superlig']];
  // A title that names only its league ("NFL Football", "Live: NBA Basketball", "College Football 2026"): the league id, else ''.
  function listingLeague(t) {
    t = String(t || '').toLowerCase();
    if (t.length > 60 || / (at|vs\.?|v|@) /.test(t)) return '';          // a title naming the game already
    for (var i = 0; i < LISTING.length; i++) if (LISTING[i][0].test(t)) return LISTING[i][1];
    return '';
  }
  // A local network station by its name ("1695 ABC | DETROIT | WXYZ", "US: CBS 62 WWJ"): 'abc', 'cbs', 'fox' or 'nbc', else ''.
  // Not the networks' cable channels ("FOX NEWS", "CBS SPORTS NETWORK", "NBC SPORTS CHICAGO").
  var OTA = /(?:^|[^a-z])(abc|cbs|fox|nbc)(?=[^a-z]|$)\W*([a-z]*)/;
  var NOT_OTA = /^(news|sports?|business|deportes|weather|soul|life|classics?|kids|nation|now|one|sn|cbssn|movies?|family|reality|entertainment|comedy|world|international|latino|telemundo|universo)$/;
  function localNet(c) {
    var m = OTA.exec(String(Library.name(c) || '').toLowerCase());
    return m && !NOT_OTA.test(m[2] || '') ? m[1] : '';
  }
  var listingMemo = {}, listingMemoAt = 0, listingMemoGen = 0, boardAsked = {};
  /* Today's board for a league the guide needs (read only when Sports opened before, so a TV just started matched
     nothing), and read again as the Sports screen would: every 30 seconds with a game on, else every 5 minutes. */
  function boardSoon(lg) {
    var day = store[lg] && store[lg][dayKey(0)], now = Date.now();
    var ttl = day && day.games.some(function (g) { return g.state === 'in'; }) ? LIVE_MS : TODAY_MS;
    if ((day && now - day.at < ttl) || now - (boardAsked[lg] || 0) < 20000) return;
    boardAsked[lg] = now;
    load(BY[lg], dayKey(0)).then(function () { listingMemo = {}; changed(); });
  }
  function listingGame(c, p) {
    if (!c || !p || !p.t) return null;
    var lg = listingLeague(p.t);
    if (!lg || !loaded().some(function (l) { return l.id === lg; })) return null;           // a league shown on Sports
    boardSoon(lg);
    if (!store[lg]) return null;
    var now = Date.now(), dg = typeof Teams !== 'undefined' ? Teams.descGen : 0;
    // Kept a minute, or until a description names a game (teams.js finds those a moment after the guide loads, and
    // a station's "NFL Football" stayed plain until its group was opened again).
    if (now - listingMemoAt > 60000 || dg !== listingMemoGen) { listingMemo = {}; listingMemoAt = now; listingMemoGen = dg; }
    var key = c.k + '|' + p.s + '|' + p.t;
    if (key in listingMemo) return listingMemo[key] ? byId(listingMemo[key]) : null;
    var g = findListing(c, p, lg);
    listingMemo[key] = g ? g.id : '';
    return g;
  }
  /* The game you said a channel carries (pin, from Hold OK > Which game is this?, or watching it from a game's page),
     for that game's length: a station with two network games on and neither team local ("Live: NFL Football" on
     FOX 2 Detroit during FOX's late doubleheader) can't be told apart otherwise. */
  var pins = {};
  function pin(c, g) {
    if (!c || !g) return;
    pins[c.k] = { id: g.id, until: (g.s || Date.now()) + 5 * 3600e3 };
    listingMemo = {}; changed();
  }
  function pinned(c, games) {
    var x = c && pins[c.k];
    if (!x) return null;
    if (Date.now() > x.until) { delete pins[c.k]; return null; }
    return games.filter(function (g) { return g.id === x.id; })[0] || null;
  }
  /* The games a league-only listing could be when it can't be told which (the network has more than one on then): for
     Hold OK > Which game is this?.  Empty when there's one or none. */
  function listingChoices(c, p) {
    var lg = p && listingLeague(p.t), net = c && localNet(c);
    if (!lg || !net) return [];
    var on = scoreboards().filter(function (g) { return g.lg === lg && g.teams.length === 2 && g.s >= p.s - 15 * 60000 && g.s < p.e && g.nets.some(function (n) { return squash(n) === net; }); });
    return on.length > 1 ? on : [];
  }
  /* The one game of games whose two teams a programme's description names, or null (none, or several: a description
     also names past opponents, "...comes off a 36-10 rout of Dallas", but those rarely make a game on now). */
  function byDesc(c, p, games) {
    var d = p.d || (typeof Epg !== 'undefined' && Epg.desc ? Epg.desc(c, p) : '') || '';
    if (!d || typeof Teams === 'undefined' || !Teams.named) return null;
    var ids = Teams.named(String(d), c.n, Teams.all(), true).map(function (x) { return x.id; });
    if (ids.length < 2) return null;
    var hit = games.filter(function (g) { return g.teams.length === 2 && g.teams.every(function (x) { return x.id && ids.indexOf(x.id) >= 0; }); });
    return hit.length === 1 ? hit[0] : null;
  }
  // The games of games on the national network channel c is (ESPN, NFL Network, FS1...: NETS), by its name.
  function onNational(c, games) {
    var b = bare(Library.name(c));
    if (!b) return [];
    return games.filter(function (g) { return g.nets.some(function (n) { var w = NETS[squash(n)] || NETS[squash(n).replace(/hd$/, '')]; return w && w.indexOf(b) >= 0; }); });
  }
  // listingGame's search: the steps above, in order.
  function findListing(c, p, lg) {
    var games = scoreboards().filter(function (g) { return g.lg === lg && g.teams.length === 2 && g.s >= p.s - 15 * 60000 && g.s < p.e; });
    if (!games.length) return null;
    var mine = pinned(c, games);
    if (mine) return mine;
    var best = null, bestR = Infinity;
    games.forEach(function (g) {
      channels(g).forEach(function (x) {
        if (x.c.k !== c.k || x.r >= bestR) return;
        if (x.how === 'league' && games.length > 1) return;            // naming only the league: one of several
        if (x.p && !(x.p.s < p.e && x.p.e > p.s)) return;              // another listing on this channel
        best = g; bestR = x.r;
      });
    });
    if (best) return best;
    var net = localNet(c);
    var on = net ? games.filter(function (g) { return g.nets.some(function (n) { return squash(n) === net; }); }) : [];
    if (on.length === 1) return on[0];
    // The description names the game ("The Seahawks host the Giants in NFL regular-season play", FOX 2 Detroit during
    // FOX's late doubleheader): the one game of those it could be with both its teams named.
    var told = byDesc(c, p, on.length ? on : games);
    if (told) return told;
    // A national channel ("NFL Monday Night Football" on ESPN, a game on NFL Network, FS1 or TNT): the one game ESPN
    // says that network shows then.
    if (!net) { var natl = onNational(c, games); if (natl.length === 1) return natl[0]; }
    if (on.length < 2) return null;
    var where = squash(Library.name(c) + ' ' + (Library.groupName ? Library.groupName(c.g) : ''));
    var home = on.filter(function (g) { return g.teams.some(function (t) { var l = squash(t.loc); return l.length > 3 && where.indexOf(l) >= 0; }); });
    return home.length === 1 ? home[0] : borrowed(c, p, net, on);
  }
  /* 4. The same station in another copy (providers often carry a market twice, "CBS 19 CLEVELAND" and "US: CBS WOIO
     CLEVELAND HD", one with a fuller guide): the game that copy's listing names then, when every such copy agrees.
     Only the same station (its call letters, else its city): another market's CBS shows another regional game. */
  function borrowed(c, p, net, on) {
    var me = stationOf(c), pick = null, clash = false;
    if (!me.call && !me.cities.length) return null;
    on.forEach(function (g) {
      channels(g).forEach(function (x) {
        if (x.c.k === c.k || x.how !== 'guide' || !x.p || !(x.p.s < p.e && x.p.e > p.s) || localNet(x.c) !== net || !sameStation(me, stationOf(x.c))) return;
        if (pick && pick !== g) clash = true;
        pick = g;
      });
    });
    return clash ? null : pick;
  }
  // A local station's call letters ("WWJ", "KIRO": as written, capitals) and the city words in its name.
  var NOT_CALL = /^(WEST|WILD|KIDS|KING|WIDE|WORLD|WEEK|WIRE)$/, NOT_CITY = /^(abc|cbs|fox|nbc|east|west|backup|local|locals|live|news|channel|hevc|uhd|fhd)$/;
  function stationOf(c) {
    var n = String(Library.name(c) || ''), call = '', cities = [];
    n.replace(/[A-Za-z]+/g, function (w) {
      if (!call && /^[KW][A-Z]{2,3}$/.test(w) && !NOT_CALL.test(w)) call = w;
      else if (w.length >= 4 && !NOT_CITY.test(w.toLowerCase())) cities.push(w.toLowerCase());
      return w;
    });
    return { call: call, cities: cities };
  }
  // The same station: the same call letters when both have them, else a city word in common.
  function sameStation(a, b) {
    if (a.call && b.call) return a.call === b.call;
    return a.cities.some(function (w) { return b.cities.indexOf(w) >= 0; });
  }

  /* ---------- hiding scores (recorded games, or a game you'll watch later) ----------
     A team you hide scores for: none of its scores show anywhere until you show that game's on its page (for
     as long as TiviBro is open). */
  var shownOnce = {};
  function hidesTeam(id) { return (S().sportsHide || []).indexOf(id) >= 0; }
  function hideTeam(id, on) { var l = S().sportsHide || (S().sportsHide = []), i = l.indexOf(id); if (on && i < 0) l.push(id); if (!on && i >= 0) l.splice(i, 1); if (typeof Store !== 'undefined' && Store.saveSettings) Store.saveSettings(); changed(); }
  function hidden(g) { return !!g && g.state !== 'pre' && !shownOnce[g.id] && g.teams.some(function (t) { return t.id && hidesTeam(t.id); }); }
  function reveal(g) { shownOnce[g.id] = 1; changed(); }

  /* ---------- your channels for a game ---------- */
  function squash(s) { s = String(s || '').toLowerCase(); if (s.normalize) s = s.normalize('NFKD').replace(/[̀-ͯ]/g, ''); return s.replace(/&/g, 'and').replace(/\+/g, 'plus').replace(/[^a-z0-9]+/g, ''); }
  /* National networks by name: ESPN's name for it -> how channels are named (squashed, quality and feed tags off).
     Over-the-air networks (FOX, CBS, NBC, ABC) aren't here: which station is yours is the guide's to say. */
  var NETS = {
    espn: ['espn'], espn2: ['espn2'], espnu: ['espnu'], espnews: ['espnews'], espndeportes: ['espndeportes'], sec: ['secnetwork'], secnetwork: ['secnetwork'],
    accn: ['accnetwork'], accnetwork: ['accnetwork'], fs1: ['fs1', 'foxsports1'], fs2: ['fs2', 'foxsports2'], btn: ['bigtennetwork', 'btn'], bigtennetwork: ['bigtennetwork', 'btn'],
    cbssn: ['cbssportsnetwork', 'cbssn'], cbssportsnetwork: ['cbssportsnetwork', 'cbssn'], nflnet: ['nflnetwork'], nflnetwork: ['nflnetwork'], nhlnet: ['nhlnetwork'], nhlnetwork: ['nhlnetwork'],
    nbatv: ['nbatv'], mlbnet: ['mlbnetwork'], mlbnetwork: ['mlbnetwork'], tnt: ['tnt'], tbs: ['tbs'], trutv: ['trutv'], usanet: ['usanetwork', 'usa'], usanetwork: ['usanetwork', 'usa'],
    golf: ['golfchannel', 'golf'], tudn: ['tudn'], universo: ['universo'], fsl: ['foxsportslatino'], beinsports: ['beinsports', 'beinsportsusa'], pac12network: ['pac12network'],
    longhornnetwork: ['longhornnetwork'], marqueesportsnetwork: ['marqueesportsnetwork', 'marquee'], nesn: ['nesn'], yes: ['yesnetwork', 'yes'], sny: ['sny'], msg: ['msg'], msg2: ['msg2'], msgsn: ['msgsportsnet', 'msgsn'],
    mnmt: ['monumentalsportsnetwork', 'monumental', 'mnmt'], altitude: ['altitudesports', 'altitude'], spectrumsportsnet: ['spectrumsportsnet', 'spectrumsportsnetwork'],
    fdsndetroit: ['fanduelsportsdetroit', 'fdsndetroit', 'ballysportsdetroit'], fdsdetroit: ['fanduelsportsdetroit', 'fdsndetroit', 'ballysportsdetroit']
  };
  var netIndex = null;
  function bare(n) { var s = squash(n), was; do { was = s; s = s.replace(/(uhd|fhd|hd|sd|4k|hevc|east|backup|raw|vip)$/, '').replace(/^(us|usa|ca)(?=[a-z])/, ''); } while (s !== was && s); return s; }
  function nets() {
    var chans = Library.data.channels;
    if (netIndex && netIndex.of === chans) return netIndex.map;
    var map = {};
    for (var i = 0; i < chans.length; i++) { var c = chans[i]; if (!shown(c)) continue; var b = bare(Library.name(c)); (map[b] || (map[b] = [])).push(c); }
    netIndex = { of: chans, map: map };
    return map;
  }
  function shown(c) { return Library.shownAnywhere ? Library.shownAnywhere(c) : !(Store.edits.hiddenChannels[c.k] || Store.edits.hiddenGroups[c.g]); }
  function byNet(n) {
    var want = NETS[squash(n)] || NETS[squash(n).replace(/hd$/, '')];
    if (!want) return [];
    var m = nets(), out = [];
    want.forEach(function (w) { (m[w] || []).forEach(function (c) { if (out.indexOf(c) < 0) out.push(c); }); });
    return out;
  }
  // Has ESPN's scoreboard for this league and the day of time t been read (so a team missing from it has no game then)?
  function covered(lg, t) {
    if (lg === 'alpine') return false;
    // Cricket's header has only today: another day's empty answer says nothing.
    if (BY[lg] && BY[lg].header && ymd(t) !== dayKey(0)) return false;
    var m = store[lg]; return !!(m && m[ymd(t)]);
  }
  // The channels ESPN's broadcast networks for a game are (byNet), for My teams to add a game the guide doesn't name.
  function netChannels(g) {
    var out = [];
    (g && g.nets || []).forEach(function (n) { byNet(n).forEach(function (c) { if (out.indexOf(c) < 0 && shown(c)) out.push(c); }); });
    return out;
  }
  /* The guide's games for every team playing in the next day and a half, worked out at most every two minutes:
     team id -> [{ c, p, pair }]. */
  var chanCache = null, BOOT = Date.now(), lastKey = 0, redo = 0, playing = null;
  // The remote's last key: a look through the whole guide waits until it has been put down (redoLater, below).
  if (typeof document !== 'undefined') document.addEventListener('keydown', function () { lastKey = Date.now(); }, true);
  /* The guide's listings of today's and tomorrow's games, by team id: { 'ncaaf:mich': [{ c, p, team, pair }] }, from
     teams.js (titles, event channels, and descriptions).  Kept ten minutes, or until new description finds arrive
     or the teams playing change (two minutes at least between looks).  Looking again takes about a second on a TV box, and the guide asks on every move
     (a listing's game, the score corner), so an older answer is given while the remote is in use and the new one
     is worked out once it's put down. */
  function guideGames() {
    var now = Date.now();
    var dg = typeof Teams !== 'undefined' ? Teams.descGen : 0;     // new description finds (a game named only there): look again
    var pl = teamsPlaying(now), ids = pl.ids, sig = pl.sig, c = chanCache;
    if (c && c.of === Library.data.channels) {
      var age = now - c.at;
      if (age < 120000 || (c.found && age < 600000 && c.dg === dg && c.sig === sig)) return c.map;
      redoLater();
      return c.map;
    }
    return lookGuide(now, dg, ids, sig);
  }
  // The teams playing (playingIds), worked out again for a new board or once a minute (games end), not on every ask.
  function teamsPlaying(now) {
    var boards = boardsNow();
    if (!playing || now - playing.at > 60000 || boards.length !== playing.boards.length || boards.some(function (b, i) { return b !== playing.boards[i]; })) {
      var pi = playingIds(now); playing = { boards: boards, at: now, ids: pi, sig: Object.keys(pi).sort().join(',') };
    }
    return playing;
  }
  // Every board kept (each league's days), so a new one is noticed: a few dozen at most.
  function boardsNow() {
    var out = [];
    Object.keys(store).forEach(function (lg) { Object.keys(store[lg]).forEach(function (d) { out.push(store[lg][d].games); }); });
    return out;
  }
  // Every team in a game that isn't over, starting within a day and a half: id -> 1.
  function playingIds(now) {
    var ids = {};
    scoreboards().forEach(function (g) { if (g.s < now + 36 * 3600e3 && (g.state !== 'post')) g.teams.forEach(function (t) { if (t.id) ids[t.id] = 1; }); });
    return ids;
  }
  // guideGames' look through the guide, kept in chanCache.
  function lookGuide(now, dg, ids, sig) {
    var map = {}, list = [];
    /* Your teams are looked for on their own, with the same words as the guide's My teams group, so a game named
       only in a programme's description (a local CBS station's "College Football") is found the same way there
       and here.  Asked together with every other team, the description search stopped at its limit first. */
    try {
      if (typeof Teams !== 'undefined' && Teams.games && Object.keys(ids).length && typeof Epg !== 'undefined' && Epg.search) {
        var mine = Teams.followed ? Teams.followed().map(function (x) { return x.id; }) : [], rest = Object.keys(ids).filter(function (id) { return mine.indexOf(id) < 0; });
        // Listings that ended in the last 2 hours count too (a game in overtime); channelsOf() keeps them only for a game still on.
        if (mine.length) list = Teams.games(36 * 3600e3, false, null, 2 * 3600e3).filter(function (x) { return ids[x.team.id]; });
        if (rest.length) list = list.concat(Teams.games(36 * 3600e3, false, rest, 2 * 3600e3));
      }
    } catch (e) { if (typeof Log !== 'undefined') Log.warn('sports', 'Finding games in the guide: ' + (e && e.message)); }
    var had = {};
    list.forEach(function (x) { var hk = x.c.k + '|' + x.team.id + '|' + x.p.s; if (had[hk]) return; had[hk] = 1; (map[x.team.id] || (map[x.team.id] = [])).push(x); });
    // Nothing found yet (the guide is still loading after a start): look again in 10 seconds, not 2 minutes.
    chanCache = { at: list.length || now - BOOT > 300000 ? now : now - 110000, of: Library.data.channels, dg: dg, sig: sig, found: list.length > 0, map: map, games: {} };
    return map;
  }
  // guideGames' look again, once no key has been pressed for three seconds; then the guide and cards redraw.
  function redoLater() {
    if (redo) return;
    redo = setTimeout(function tick() {
      if (Date.now() - lastKey < 3000) { redo = setTimeout(tick, 500); return; }
      redo = 0;
      var now = Date.now(), pl = teamsPlaying(now);
      lookGuide(now, typeof Teams !== 'undefined' ? Teams.descGen : 0, pl.ids, pl.sig);
      listingMemo = {}; changed();
    }, 500);
  }
  /* [{ c, p, how: 'guide' | 'net' | 'league', net }] for a game, best first: the guide naming both teams, then one team at
     the right time, then the networks ESPN names.  A Favorite comes first among equals. */
  function channels(g) {
    if (g && g.alpine) {
      var now = Date.now();
      return alpineChannels(g, now, alpine && alpine.byId[g.id] ? alpineGuide(now) : null);
    }
    if (!g || typeof Library === 'undefined' || !Library.data.channels.length) return [];
    // Worked out once per game until the guide's games are looked at again (cards, the page and the score bar ask
    // many times a second).
    var gm = guideGames(), memo = chanCache && chanCache.games, mk = g.id + '|' + g.s;
    if (memo && memo[mk]) return memo[mk];
    var out = channelsOf(g, gm);
    /* A game that runs long (overtime, extra innings) outlives its listing: the channel's "College Football" ends
       on the hour and the next programme starts in the guide while the game is still on.  The channels found
       for a live game stay its own until it's over, so the page keeps them and the score corner stays off them. */
    if (g.state === 'in') {
      var st = sticky[g.id] || (sticky[g.id] = {});
      out.forEach(function (x) { st[x.c.k] = x; });
      Object.keys(st).forEach(function (k) { if (!out.some(function (x) { return x.c.k === k; })) out.push(st[k]); });
    } else if (sticky[g.id]) delete sticky[g.id];
    if (memo) memo[mk] = out;
    return out;
  }
  var sticky = {};

  /* ---------- cricket in the guide ----------
     ESPN names no broadcaster for cricket, and its teams aren't My teams, so a match is found in the guide
     itself: a programme naming both sides ("New Zealand v India, 2nd Test, Day 3", "IND vs NZ 1st T20I LIVE")
     at the match's time ranks first, a channel named after the match next, then a cricket programme on a cricket
     channel then ("Live Cricket" on Star Sports 1), which may be another match on at the same time. */
  var CRICKET_ALIAS = { india: ['ind'], 'new zealand': ['black caps', 'blackcaps', 'nz'], australia: ['aus'], england: ['eng'], pakistan: ['pak'],
    'south africa': ['sa', 'rsa', 'proteas'], 'sri lanka': ['sl'], bangladesh: ['ban', 'bd'], 'west indies': ['wi', 'windies'], afghanistan: ['afg'],
    zimbabwe: ['zim'], ireland: ['ire'], scotland: ['sco'], netherlands: ['ned'], nepal: ['nep'], 'united arab emirates': ['uae'], 'united states of america': ['usa'] };
  // Channels that show cricket, by the start of their squashed name (after a country tag: "IN: Star Sports 1").
  var CRICKET_CH = /^([a-z]{2,3})?(starsports|sonysports|sonyten|sonysix|ten\d|willow|skysportscricket|skycricket|foxcricket|supersportcricket|ssc|ptvsports|asports|tensports|tsports|sports18|jiostar|jiohotstar|hotstar|gazitv|maasranga|astrocricket|cricket)/;
  function cnorm(t) { return ' ' + String(t || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
  // A side's names, whole words: "india", "ind" (a women's side by its country, see below).
  function sideNames(t) {
    var full = cnorm(t.full || t.name).replace(/ women /g, ' ').trim(), out = [full];
    (CRICKET_ALIAS[full] || []).forEach(function (a) { out.push(a); });
    if (t.abbr && t.abbr.length >= 2 && t.abbr.length <= 4) out.push(t.abbr.toLowerCase().replace(/w$/, '') || t.abbr.toLowerCase());
    return out.filter(function (x, i, a) { return x && a.indexOf(x) === i; });
  }
  function names(text, list) { return list.some(function (n) { return text.indexOf(' ' + n + ' ') >= 0; }); }
  // Did programme [p] air at the match's time (now, for one being played)?
  function atMatch(g, p) {
    var now = Date.now();
    if (g.state === 'in') return p.s <= now + 15 * 60000 && p.e > now;
    return (p.s <= g.s && p.e > g.s) || Math.abs(p.s - g.s) < 2 * 3600e3;
  }
  var byGuideId = null;
  // The channel a guide search result is on (its own key, else the channel showing that guide id).
  function chanOf(key) {
    var c = Library.find(key);
    if (c) return c;
    if (!byGuideId || byGuideId.of !== Library.data.channels) {
      var m = {}, cs = Library.data.channels;
      for (var i = 0; i < cs.length; i++) { var id = typeof Epg !== 'undefined' && Epg.epgId ? Epg.epgId(cs[i]) : ''; if (id && (!m[id] || !shown(m[id]))) m[id] = cs[i]; }
      byGuideId = { of: cs, map: m };
    }
    return byGuideId.map[key] || null;
  }
  function cricketChannels(g, add) {
    if (g.teams.length !== 2 || typeof Epg === 'undefined' || !Epg.search) return;
    var a = sideNames(g.teams[0]), b = sideNames(g.teams[1]), women = /women/i.test(g.teams[0].full + ' ' + g.teams[1].full);
    // A men's match isn't the women's one between the same countries, and the other way round.
    var right = function (t) { return women ? / women | w /.test(t) : !/ women /.test(t); };
    // A quick look at the letters first: the guide has every channel's week of programmes.
    var rx = function (l) { return new RegExp('\\b(' + l.map(function (x) { return x.replace(/ /g, '\\W+'); }).join('|') + ')\\b', 'i'); }, qa = rx(a), qb = rx(b);
    Epg.search(function (t) { if (!qa.test(t) || !qb.test(t)) return false; var n = cnorm(t); return right(n) && names(n, a) && names(n, b) && !/ highlights | replay | review | preview /.test(n); }, 300).forEach(function (r) {
      if (atMatch(g, r.p)) add(chanOf(r.key), r.p, 'guide', 0);
    });
    var cs = Library.data.channels;
    for (var i = 0; i < cs.length; i++) { var nm = Library.name(cs[i]); if (!qa.test(nm) || !qb.test(nm)) continue; var n = cnorm(nm); if (names(n, a) && names(n, b) && right(n)) add(cs[i], null, 'guide', 0.5); }
    Epg.search(function (t) { return /cricket|test|odi|t20/i.test(t) && / cricket | test match | odi | t20i? /.test(cnorm(t)); }, 300).forEach(function (r) {
      var c = chanOf(r.key);
      if (c && CRICKET_CH.test(squash(Library.name(c))) && atMatch(g, r.p) && right(cnorm(r.p.t)) && !/ highlights | replay /.test(cnorm(r.p.t))) add(c, r.p, 'net', 2);
    });
  }
  /* A race weekend's session in the guide (ESPN names its broadcasters, but rarely a channel you have: Apple TV,
     F1 TV): a Formula 1 programme at the session's time naming that session ("F1: Qatar GP Qualifying", "Formula
     1 Live: Practice 2") first, then any Formula 1 programme then. */
  var RACE_WORDS = /formula\s*(1|one)|\bf1\b|grand prix|\bgp\b/i, RACE_NOT = /highlights|replay|review|preview|reaction|notebook|classic|rewind|show\b|debrief/i;
  function sessionIn(sess, t) {
    var n = String(sess || '').toLowerCase(), m = /practice (\d)/.exec(n);
    if (m) return new RegExp('practice\\s*' + m[1] + '|\\bfp\\s*' + m[1] + '\\b', 'i').test(t);
    if (n === 'sprint qualifying') return /sprint\s*(qualifying|shootout|quali)/i.test(t);
    if (n === 'sprint') return /sprint/i.test(t) && !/qualifying|shootout|quali/i.test(t);
    if (n === 'qualifying') return /qualifying|\bquali\b|\bqualy\b/i.test(t) && !/sprint/i.test(t);
    if (n === 'race') return /\brace\b|grand prix|\bgp\b/i.test(t) && !/practice|\bfp\d|qualifying|quali|sprint/i.test(t);
    return false;
  }
  function raceChannels(g, add) {
    if (typeof Epg === 'undefined' || !Epg.search) return;
    Epg.search(function (t) { return RACE_WORDS.test(t) && !RACE_NOT.test(t); }, 300).forEach(function (r) {
      if (!atMatch(g, r.p)) return;
      if (sessionIn(g.session, r.p.t)) return add(chanOf(r.key), r.p, 'guide', 0);
      // One that doesn't say the session: only when it's on over the session's start (not the one before).
      if (r.p.s <= g.s + 10 * 60000 && r.p.e > g.s) add(chanOf(r.key), r.p, 'net', 2);
    });
  }
  /* ---------- soccer in the guide ----------
     My teams doesn't know Europe's clubs, and ESPN names US broadcasters for their games (ESPN+, ESPN Deportes),
     not the channels that show them where the leagues are followed (DAZN, Movistar, Sky, Canal+).  So a game is
     found in the guide itself: a programme at the game's time naming both clubs, the way a European guide writes
     them ("DIRECTO Jornada 16: Espanyol - Celta T26/27" for ESPN's Celta Vigo at Espanyol). */
  var SOCCER = {};
  LEAGUES.forEach(function (l) { if (isSoccer(l.id)) SOCCER[l.id] = 1; });
  // Words that don't tell one club from another on their own ("Real" Madrid, "Athletic" Club, "Borussia" Dortmund).
  var CLUB_WORD = /^(fc|cf|ac|afc|sc|ssc|as|ss|us|rc|rcd|cd|ud|sd|ca|og|ogc|club|de|del|di|la|le|el|real|city|united|utd|town|sporting|athletic|atletico|deportivo|union|olympique|borussia|sv|vfb|vfl|tsg|fsv|hellas|racing|stade|saint|st|hotspur|albion|wanderers|rovers|calcio|and|the|1)$/;
  var SOCCER_NOT = / (highlights|resumen|resumenes|replay|repeticion|reprise|review|preview|previa|magazine|goles|gol|news|noticias) /;
  // Lower case without accents, words between spaces: " atletico madrid ".
  function snorm(t) {
    var x = String(t || '').toLowerCase();
    if (x.normalize) x = x.normalize('NFKD').replace(/[̀-ͯ]/g, '');
    return ' ' + x.replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  }
  /* The ways a guide may name a club: its names as ESPN writes them, those without the words every club has, and
     each word of its own of four letters or more ("celta", "vigo") that the other side's names don't have too. */
  function clubKeys(t, other) {
    var own = [t.full, t.name, t.loc].map(function (n) { return snorm(n).trim(); }).filter(Boolean), out = own.slice();
    var theirs = ' ' + [other.full, other.name, other.loc].map(snorm).join(' ') + ' ';
    own.forEach(function (n) {
      var w = n.split(' '), keep = w.filter(function (x) { return !CLUB_WORD.test(x); });
      if (keep.length && keep.length < w.length) out.push(keep.join(' '));
      keep.forEach(function (x) { if (x.length >= 4 && theirs.indexOf(' ' + x + ' ') < 0) out.push(x); });
    });
    return out.filter(function (x, i, a) { return x && a.indexOf(x) === i; });
  }
  // A key as a quick test on a title as written: any accent on its letters, whole words.
  function accentRx(k) {
    var cls = { a: '[aáàâäã]', e: '[eéèêë]', i: '[iíìîï]', o: '[oóòôöõø]', u: '[uúùûü]', n: '[nñ]', c: '[cç]', s: '[sß]' };
    return k.split('').map(function (ch) { return ch === ' ' ? '\\W+' : cls[ch] || ch; }).join('');
  }
  /* The guide's programmes for today's and tomorrow's soccer games (not over): game id -> [{ key, p }].  Looked
     for once for every such game (one pass through the guide), kept with the other guide finds (chanCache). */
  function soccerGuide() {
    // Looked for again with a new board (a league read after the guide was looked through).
    // Only when the games to look for changed: each league's board arriving while Sports opens used to start a
    // whole pass again (a second or more each on a TV with a big guide).
    var cc = chanCache, out = {}, now = Date.now();
    if (typeof Epg === 'undefined' || !Epg.search) return out;
    var games = scoreboards().filter(function (g) { return SOCCER[g.lg] && g.teams.length === 2 && g.s < now + 36 * 3600e3 && (g.state !== 'post' || g.s > now - 4 * 3600e3); });
    var sig = games.map(function (g) { return g.id; }).sort().join(',');
    if (cc && cc.soccer && cc.soccerSig === sig) return cc.soccer;
    if (cc) cc.soccerSig = sig;
    if (!games.length) { if (cc) cc.soccer = out; return out; }
    var keys = {}, all_ = [];
    games.forEach(function (g) {
      keys[g.id] = [clubKeys(g.teams[0], g.teams[1]), clubKeys(g.teams[1], g.teams[0])];
      keys[g.id].forEach(function (l) { l.forEach(function (k) { if (all_.indexOf(k) < 0) all_.push(k); }); });
    });
    var quick = new RegExp('(^|[^a-z0-9])(' + all_.map(accentRx).join('|') + ')(?![a-z0-9])', 'i');
    var has = function (n, l) { return l.some(function (k) { return n.indexOf(' ' + k + ' ') >= 0; }); };
    Epg.search(function (t) { return quick.test(t); }, 3000, now, now + 36 * 3600e3).forEach(function (r) {
      if (r.p.e < now - 4 * 3600e3 || r.p.s > now + 36 * 3600e3) return;
      var n = snorm(r.p.t);
      if (SOCCER_NOT.test(n)) return;
      games.forEach(function (g) {
        if (atMatch(g, r.p) && has(n, keys[g.id][0]) && has(n, keys[g.id][1])) (out[g.id] || (out[g.id] = [])).push(r);
      });
    });
    if (cc) cc.soccer = out;
    return out;
  }
  /* ---------- Alpine skiing in the guide ---------- */
  var ALPINE_MARK = /\b(alpine skiing|alpine ski world cup|ski alpin|alpiner ski weltcup|sci alpino|esqui alpino)\b/;
  var ALPINE_NOT = /\b(highlights|replay|review|preview|recap|training|practice|wiederholung|zusammenfassung|vorschau|entrainement|rediffusion|resume|allenamento|replica|resumen|repeticion|cross country|langlauf|ski de fond|freestyle|ski jumping|skispringen|snowboard|biathlon)\b/;
  var ALPINE_M = /\b(men|herren|manner|hommes|messieurs|uomini|maschile|hombres)\b/;
  var ALPINE_W = /\b(women|damen|frauen|femmes|dames|donne|femminile|mujeres)\b/;
  /* A quick look at a title as it is, before the full reading (alpineText): a title becomes a race only with a
     discipline or "alpine" in it, and every such word has one of these in its plain spelling.  On a C2 with 9,900
     channels the full reading of every title of nine days took about a minute, with the remote waiting, when Alpine
     skiing was switched on. */
  var ALPINE_PRE = /slalom|abfahrt|descent|discesa|descenso|downhill|super.?g|torlauf|combin|kombination|team.?(event|parallel)|mannschaft|squadre|alpin/i;
  var ALPINE_WORDS = Object.create(null);
  var DISC_WORDS = { DH: 'downhill|abfahrt|descente|discesa|descenso', SG: 'super g|superg|super giant slalom|supergigante',
    GS: 'giant slalom|riesenslalom|slalom geant|slalom gigante', SL: 'slalom|torlauf|slalom especial',
    AC: 'alpine combined|alpine kombination|combine alpin|combinata alpina', P: 'parallel slalom|parallelslalom|slalom parallele|slalom parallelo',
    TE: 'team event|team parallel|mannschaftswettbewerb|gara a squadre' };
  Object.keys(DISC_WORDS).forEach(function (d) {
    DISC_WORDS[d].split('|').forEach(function (w) { ALPINE_WORDS[w] = d; });
  });
  var ALPINE_DISC = new RegExp('\\b(' + Object.keys(ALPINE_WORDS).sort(function (a, b) { return b.length - a.length; }).join('|') + ')\\b', 'g');
  var ALPINE_VENUES = [['val gardena', 'groden', 'saslong'], ['kitzbuhel', 'hahnenkamm']];
  var ALPINE_GUIDE_MS = 15000, alpineIndex = null, alpineRedraw = 0;

  function german(s) { return s.replace(/([aou])e/g, '$1'); }
  function venueKeys(r) {
    var out = [];
    function add(s) { if (s && out.indexOf(s) < 0) out.push(s); }
    [r.place, r.eventPlace].forEach(function (place) {
      if (!place) return;
      [place].concat(place.split(/\/|\s+[-–—]\s+/)).forEach(function (part) {
        var k = snorm(part).trim(); add(k); add(german(k));
      });
    });
    var src = ' ' + out.join('  ') + ' ';
    ALPINE_VENUES.forEach(function (l) { if (names(src, l)) l.forEach(add); });
    return out;
  }
  // Longer alternatives consume the slalom in Giant Slalom; two different disciplines are not a race title.
  function alpineText(text) {
    var n = snorm(text), d = '', hit;
    if (ALPINE_NOT.test(n)) return null;
    ALPINE_DISC.lastIndex = 0;
    while ((hit = ALPINE_DISC.exec(n))) {
      var x = ALPINE_WORDS[hit[0]];
      if (d && d !== x) return null;
      d = x;
    }
    var m = ALPINE_M.test(n), w = ALPINE_W.test(n);
    return m && w ? null : { text: n, d: d, gender: m ? 'M' : w ? 'W' : '', alpine: ALPINE_MARK.test(n) };
  }
  function venueDate(fmt, time) {
    if (fmt) {
      try {
        var p = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(fmt.format(time));
        if (p) return { date: p[3] + '-' + p[1] + '-' + p[2], exact: true };
      } catch (e) { /* Older TVs can't format every venue timezone. */ }
    }
    var dt = new Date(time);
    return { date: dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate()), exact: false };
  }
  function alpineFormat(zone) {
    if (!zone || typeof Intl === 'undefined' || !Intl.DateTimeFormat) return null;
    try { return new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }); }
    catch (e) { return null; }
  }
  /* Index venue dates once. Descriptions can fill in a race title, never turn a generic title into a race. */
  function alpineFinder(games) {
    var zones = Object.create(null), venues = Object.create(null), titles = Object.create(null), count = 0;
    games.forEach(function (g) {
      var r = g.alpine, key = r.zone || '', z = zones[key] || (zones[key] = { fmt: alpineFormat(key), dates: Object.create(null) });
      var keys = venueKeys(r);
      keys.forEach(function (k) { venues[k] = true; });
      (z.dates[r.date] || (z.dates[r.date] = [])).push({ g: g, keys: keys });
    });
    var byZone = Object.keys(zones).map(function (k) { return zones[k]; }), places = Object.keys(venues);
    function venueHits(info) {
      var text = info.text, short = german(text);
      return places.filter(function (k) { var w = ' ' + k + ' '; return text.indexOf(w) >= 0 || short.indexOf(w) >= 0; });
    }
    return function find(p) {
      if (p.rp || !p.t || !ALPINE_PRE.test(p.t)) return null;
      var title = titles[p.t];
      if (title === undefined) {
        title = alpineText(p.t);
        if (title && (title.d || title.alpine)) title.places = venueHits(title); else title = null;
        if (count < 8192) { titles[p.t] = title; count++; }
      }
      if (!title) return null;
      var desc = p.d ? alpineText(p.d) : null;
      if (p.d && (!desc || (title.d && desc.d && title.d !== desc.d) || (title.gender && desc.gender && title.gender !== desc.gender))) return null;
      var d = title.d || (desc && desc.d), gender = title.gender || (desc && desc.gender);
      var more = desc && venueHits(desc), place = title.places.length ? title.places : more;
      if (!place || !place.length) return null;
      var found = null;
      for (var i = 0; i < byZone.length; i++) {
        var z = byZone[i], day = venueDate(z.fmt, p.s), candidates = z.dates[day.date];
        if (!candidates || (!day.exact && (!d || !gender))) continue;
        for (var j = 0; j < candidates.length; j++) {
          var q = candidates[j], r = q.g.alpine;
          if ((d && d !== r.discipline) || (gender && gender !== r.gender) ||
              !q.keys.some(function (k) { return place.indexOf(k) >= 0; }) ||
              (more && more.length && more !== place && !q.keys.some(function (k) { return more.indexOf(k) >= 0; }))) continue;
          if (found) return null;
          found = q.g;
        }
      }
      return found && { id: found.id, rank: title.d ? 0 : 1 };
    };
  }
  function alpineLater(now) {
    if (alpineRedraw) return;
    alpineRedraw = setTimeout(function () { alpineRedraw = 0; changed(); }, Math.max(0, alpineIndex.at + ALPINE_GUIDE_MS - now));
  }
  if (typeof Epg !== 'undefined' && Epg.onUpdate) Epg.onUpdate(function () {
    if (alpineIndex) { alpineIndex.dirty = true; alpineLater(Date.now()); }
  });
  /* One pass over loaded guide data and dated event channels, shared by every Alpine card and detail page. */
  function alpineGuide(now) {
    var cs = typeof Library !== 'undefined' && Library.data.channels;
    if (!alpine || !alpine.games.length || !cs || !cs.length) return null;
    var day = ymd(now), same = alpineIndex && alpineIndex.calendar === alpine && alpineIndex.channels === cs && alpineIndex.day === day;
    if (same && !alpineIndex.dirty) return alpineIndex.map;
    if (alpineIndex && now - alpineIndex.at < ALPINE_GUIDE_MS) { alpineLater(now); return same ? alpineIndex.map : null; }
    var map = Object.create(null), from = localDay(now, -1), to = localDay(now, 8);
    alpineIndex = { calendar: alpine, channels: cs, day: day, at: now, map: map, dirty: false };
    // Two extra dates allow for viewer and venue zones on opposite sides of the date line.
    var first = ymd(localDay(now, -3)), last = ymd(localDay(now, 10));
    if (!alpine.games.some(function (g) { var d = g.alpine.date.replace(/-/g, ''); return d >= first && d <= last; })) return map;
    var find = alpineFinder(alpine.games);
    function add(c, p, x) {
      if (c && x) (map[x.id] || (map[x.id] = [])).push({ c: c, p: p, how: 'guide', net: '', r: x.rank });
    }
    if (typeof Epg !== 'undefined' && Epg.during) Epg.during(from, to, function (key, p) {
      var x = find(p); if (x) add(chanOf(key), p, x);
    });
    if (typeof Events !== 'undefined' && Events.of && (!Events.onAny || Events.onAny())) cs.forEach(function (c) {
      var ev = Events.of(c);
      if (!ev || ev.guess || ev.start >= to || ev.end <= from || ev.end <= ev.start) return;
      var p = { s: ev.start, e: ev.end, t: ev.title, ev: 1 };
      add(c, p, find(p));
    });
    return map;
  }
  /* An airing is not a live score. Keep one valid listing per visible channel, and never mix now with later. */
  function alpineChannels(g, now, index) {
    var matches = index && index[g.id];
    if (!matches) { g.s = g.noon; g.tbd = true; g.state = 'pre'; g.alpineEnded = false; return []; }
    var picks = Object.create(null), aired = null, on = false;
    /* Only on channels in groups you keep hidden (TNT Sports and Eurosport in a foreign group nobody browses): those,
       marked (hid), so the card names them and the race's page offers to show the group, rather than "not on your
       channels".  Deleted ones (blocked) stay out. */
    var vis = matches.filter(function (x) { return shown(x.c); }), hid = false;
    if (!vis.length) {
      var ed = Store.edits || {};
      vis = matches.filter(function (x) { return !(ed.blockedChannels || {})[x.c.k] && !(ed.blockedGroups || {})[x.c.g]; });
      hid = vis.length > 0;
    }
    vis.forEach(function (x) {
      if (x.p.e <= now) { if (!aired || x.p.s > aired.s) aired = x.p; return; }
      var old = picks[x.c.k];
      if (!old || x.p.s < old.p.s || (x.p.s === old.p.s && !x.p.ev && old.p.ev)) picks[x.c.k] = x;
      if (x.p.s <= now) on = true;
    });
    var tier = langTiers(), out = Object.keys(picks).map(function (k) { return picks[k]; }).filter(function (x) { return !on || x.p.s <= now; }).map(function (x) {
      return { c: x.c, p: x.p, how: x.how, net: x.net, hid: hid, r: x.r - (Library.isFav && Library.isFav(x.c.k) ? 0.5 : 0) };
    });
    out.sort(function (a, b) { return Math.ceil(a.r) - Math.ceil(b.r) || tier(a.c) - tier(b.c) || a.r - b.r || (a.c.num || 9e9) - (b.c.num || 9e9); });
    var p = out.length ? out[0].p : aired;
    g.alpineEnded = !out.length && !!aired;
    g.s = p ? p.s : g.noon;
    g.tbd = !p;
    g.state = on ? 'in' : 'pre';
    return out;
  }

  /* ---------- a programme naming only the league ----------
     A channel abroad often lists a game by its league alone: "NFL: Sunday Night Football", "NHL Live", "Bundesliga:
     Konferenz", "LALIGA EA SPORTS" (discussion #414).  Such a programme on at a game's time may be that game, or the
     league's other games then (a "Konferenz" shows them all), so it's offered after the channels that name the game
     and the networks ESPN names.  Not shows about the league (highlights, magazines, previews).  One pass through the
     guide, kept with the other guide finds (chanCache), redone when the leagues with games to come change. */
  var LEAGUE_NOT = /highlight|magazin|magazine|preview|review|recap|replay|rewind|classic|news|noticias|nachrichten|resumen|r[eé]sum[eé]|zusammenfassung|total access|countdown|tonight|talk|podcast|draft|fantasy|insider|inside the|top 10|best of|vorschau|previa|analys|face.?off|pre.?game|post.?game|no (game|event)s? scheduled|off air|warm.?up/i;
  // League -> [{ key, p }]: the programmes naming only that league, from 4 hours back to a day and a half ahead.
  function leagueGuide() {
    var cc = chanCache, out = {}, now = Date.now();
    if (typeof Epg === 'undefined' || !Epg.search) return out;
    var want = {}; scoreboards().forEach(function (g) { if (g.teams.length === 2 && g.state !== 'post') want[g.lg] = 1; });
    // Looked for again only when the leagues with games to come change, not with every board read.
    var sig = Object.keys(want).sort().join(',');
    if (cc && cc.byLeague && cc.byLeagueSig === sig) return cc.byLeague;
    if (cc) cc.byLeagueSig = sig;
    if (!sig) { if (cc) cc.byLeague = out; return out; }
    // A title is read once however many channels and days repeat it ("NHL Live" hundreds of times).
    var seenT = {};
    Epg.search(function (t) {
      var v = seenT[t];
      if (v === undefined) { var lg = listingLeague(t); v = seenT[t] = !!lg && !!want[lg] && !LEAGUE_NOT.test(t); }
      return v;
    }, 2000, now, now + 36 * 3600e3).forEach(function (r) {
      if (r.p.e < now - 4 * 3600e3 || r.p.s > now + 36 * 3600e3) return;
      (out[listingLeague(r.p.t)] || (out[listingLeague(r.p.t)] = [])).push(r);
    });
    if (cc) cc.byLeague = out;
    return out;
  }
  /* The programmes naming only the game's league that may be this game (channelsOf's last kind).  None once the guide
     names the game somewhere: then a bare "NHL Hockey" is far more likely another game.  Otherwise one only when it
     is on at the game's start (not a show before it that ends then) and no other game of the league starts while it
     is on, since it could be any of them (Dec 22: a Red Wings game got 10 channels showing other NHL games at 7 pm).
     Soccer keeps the looser rule (below). */
  var ALL_GAMES = /konferenz|conference|red ?zone|multi|whip.?around|all (the )?games|alle spiele|tutti i gol|diretta gol|multiplex/i;
  function leagueFinds(g) {
    var list = leagueGuide()[g.lg] || [];
    if (!list.length) return [];
    /* Soccer abroad is listed by the matchday more than by the clubs ("LALIGA EA SPORTS: Jornada 16"), so there the
       league's listing stays offered last (discussion #414); US guides name their games, so a bare league title is
       left out once the guide names this one or another game of the league starts during it. */
    var strict = !SOCCER[g.lg];
    if (strict && guideNames(g)) return [];
    var others = scoreboards().filter(function (o) { return o.lg === g.lg && o.id !== g.id && o.teams.length === 2 && o.state !== 'post'; });
    return list.filter(function (r) {
      var p = r.p, live = g.state === 'in';
      if (live ? !(p.s <= Date.now() + 15 * 60000 && p.e > Date.now()) : !(p.s <= g.s + 15 * 60000 && p.e > g.s + 5 * 60000)) return false;
      // A whip-around of all of them (Bundesliga Konferenz, NFL RedZone) is each game's, however many there are.
      return !strict || ALL_GAMES.test(p.t || '') || !others.some(function (o) { return o.s >= p.s - 15 * 60000 && o.s < p.e; });
    });
  }
  // Does the guide name this game (either team) anywhere near its time?  (guideGames, as channelsOf reads it.)
  function guideNames(g) {
    var gm = guideGames();
    return g.teams.some(function (t) { return (gm[t.id] || []).some(function (x) { return Math.abs(x.p.s - g.s) <= 3 * 3600e3 || (x.p.s <= g.s && x.p.e > g.s); }); });
  }
  /* A game's channels, best first (channels() keeps them): the guide naming both teams (0), one team (1), the networks
     ESPN names (2), a programme naming only the league then (3); cricket, races and soccer have their own guide looks.
     A Favorite comes half a step earlier. */
  function channelsOf(g, gm) {
    var out = [], seen = {}, ids = g.teams.map(function (t) { return t.id; }).filter(Boolean);
    function add(c, p, how, rank, net) { if (!c || seen[c.k] || !shown(c)) return; seen[c.k] = 1; out.push({ c: c, p: p || null, how: how, net: net || '', r: rank - (Library.isFav && Library.isFav(c.k) ? 0.5 : 0) }); }
    ids.forEach(function (id) {
      (gm[id] || []).forEach(function (x) {
        if (Math.abs(x.p.s - g.s) > 3 * 3600e3 && !(x.p.s <= g.s && x.p.e > g.s)) return;
        if (x.p.e <= Date.now() && g.state !== 'in') return;          // an ended listing only for a game still on (overtime)
        var other = ids.filter(function (o) { return o !== id; })[0], both = other && (x.pair || '').indexOf(other.split(':')[1]) >= 0;
        add(x.c, x.p, 'guide', both ? 0 : 1);
      });
    });
    g.nets.forEach(function (n) { byNet(n).forEach(function (c) { add(c, null, 'net', 2, n); }); });
    if (g.lg === 'cricket') cricketChannels(g, add);
    else if (SOCCER[g.lg]) (soccerGuide()[g.id] || []).forEach(function (r) { add(chanOf(r.key), r.p, 'guide', 0); });
    // A programme naming only the game's league at its time, on any channel (after everything above).
    if (g.teams.length === 2 && g.state !== 'post') leagueFinds(g).forEach(function (r) { add(chanOf(r.key), r.p, 'league', 3); });
    else if (BY[g.lg] && BY[g.lg].race) raceChannels(g, add);
    /* Within each kind of find (the guide naming the game, the networks, the league), channels in your audio language
       first, then your fallback language, then the rest (discussion #414: the German ones before the others). */
    var tier = langTiers();
    out.sort(function (a, b) {
      var ba = Math.ceil(a.r) <= 1 ? 0 : Math.ceil(a.r), bb = Math.ceil(b.r) <= 1 ? 0 : Math.ceil(b.r);
      return ba - bb || tier(a.c) - tier(b.c) || a.r - b.r || (a.c.num || 9e9) - (b.c.num || 9e9);
    });
    return out;
  }
  /* The tags in front of channel names ("DE: ...", "|US| ...", "FR - ...") of the countries that speak a language.
     AR is Argentina here (Spanish), the usual meaning in playlists; Arabic channels rarely carry a country tag. */
  var LANG_TAGS = { en: ['us', 'usa', 'uk', 'gb', 'ca', 'au', 'ie', 'nz', 'eng'], es: ['es', 'mx', 'ar', 'co', 'cl', 'pe', 've', 'uy', 'ec', 'latam', 'lat', 'spa'],
    fr: ['fr', 'be', 'ch', 'qc', 'fra'], de: ['de', 'at', 'ch', 'ger', 'deu'], pt: ['pt', 'br', 'por'], it: ['it', 'ita'], nl: ['nl', 'be', 'ned'], pl: ['pl', 'pol'],
    tr: ['tr', 'tur'], hi: ['in', 'ind'], ru: ['ru', 'rus'], el: ['gr'], sv: ['se', 'swe'], fi: ['fi', 'fin'], ro: ['ro'], uk: ['ua'], he: ['il'], ja: ['jp'], ko: ['kr'], zh: ['cn', 'hk', 'tw'] };
  function chanTag(c) { var m = /^\s*[|\[(]?\s*([A-Za-z]{2,5})\s*[\])|:-]/.exec(String(c && c.n || '')); return m ? m[1].toLowerCase() : ''; }
  /* The country tag at the end of a name, for playlists that put it there ("DAZN 1 DE", "DAZN 2 (ES)", "Sky Sport |AT|");
     quality words like HD or 4K at the very end are passed over first (discussion #414: DAZN's channels showed the other
     languages first, their tag being at the end). */
  function endTag(c) {
    var n = String(c && c.n || '').replace(/(\s+(f?hd|uhd|sd|4k|hevc|h265|raw|\d+p|backup))+\s*$/i, '');
    var m = /[\s|\[(]([A-Za-z]{2,3})\s*[\])|]?\s*$/.exec(n); return m ? m[1].toLowerCase() : '';
  }
  // A channel's place by language: 0 your audio language, 1 your fallback language, 2 anything else (all 0 with none set).
  function langTiers() {
    var st = typeof Store !== 'undefined' && Store.settings || {}, a = LANG_TAGS[st.audioLang] || [], f = LANG_TAGS[st.audioFallback] || [];
    if (!a.length && !f.length) return function () { return 0; };
    return function (c) {
      var t = chanTag(c), e = endTag(c), has = function (l, x) { return x && l.indexOf(x) >= 0; };
      return has(a, t) || has(a, e) ? 0 : has(f, t) || has(f, e) ? 1 : 2;
    };
  }

  /* ---------- the rows of the Sports screen (and the phone app's Sports tab) ----------
     My teams (the games of the teams you follow this week: on now, what's next, today's finals last), Live now,
     then a row per league shown: today's games, or tomorrow's when it has none today.  t: the words, translated. */
  // A game of a team you follow; a race weekend's session when you follow Formula 1 and that kind of session.
  function follows(g) {
    if (typeof Teams === 'undefined') return false;
    if (g.session) return !!Teams.F1 && Teams.follows(Teams.F1) && Teams.wanted(g.session);
    return g.teams.some(function (x) { return x.id && Teams.follows(x.id); });
  }
  function order(a, b) {
    var ra = a.state === 'in' ? 0 : a.state === 'pre' ? 1 : 2, rb = b.state === 'in' ? 0 : b.state === 'pre' ? 1 : 2;
    return ra - rb || (ra === 2 ? b.s - a.s : a.s - b.s);
  }
  var WEEK = 7 * 86400e3;
  // A game's start time for the screen, or "Time TBD" when ESPN has only its day.
  function when(g) { return g.tbd ? (typeof I18n !== 'undefined' ? I18n.t('Time TBD') : 'Time TBD') : U.hhmm(g.s); }
  /* The Sports rows: your teams' games of the week first, then live games, then each league's, for the Sports screen,
     the screensaver and the phone.  t: the translator. */
  function rows(t) {
    t = t || function (x, v) { return String(x).replace(/\{([a-z])\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); };
    var now = Date.now(), out = [], every = all(), seen = {};
    /* Coming games of the week ahead only: ESPN's MLB board in November answers with spring training in February,
       and a Tigers game three months off sat in My teams and on the screensaver as Friday 12:00am. */
    var my = every.filter(function (g) { if (seen[g.id] || !follows(g)) return false; seen[g.id] = 1; return g.state === 'pre' ? g.s > now - 6 * 3600e3 && g.s < now + WEEK : g.state === 'in'; }).sort(order).slice(0, 14);
    if (my.length) out.push({ id: 'mine', title: t('My teams'), sub: t('on now first, then what\'s next'), items: my });
    seen = {};
    var live = every.filter(function (g) { if (g.alpine || seen[g.id] || g.state !== 'in') return false; seen[g.id] = 1; return BY[g.lg] && leagues().indexOf(BY[g.lg]) >= 0 || follows(g); }).sort(order);
    if (live.length) out.push({ id: 'live', title: t('Live now'), sub: live.length === 1 ? t('1 game') : t('{n} games', { n: live.length }), items: live });
    // Your teams' finals of the last four days, the newest first.
    seen = {};
    var recent = every.filter(function (g) { if (seen[g.id] || g.state !== 'post' || g.s < now - 4 * 86400e3) return false; seen[g.id] = 1; return follows(g); })
      .sort(function (a, b) { return b.s - a.s; }).slice(0, 20);
    if (recent.length) out.push({ id: 'recent', title: t('Recent results'), sub: t('your teams\' final scores'), items: recent });
    leagues().forEach(function (lg) {
      if (lg.id === 'alpine') {
        var from = ymd(now), to = ymd(localDay(now, AHEAD_DAYS));
        var races = every.filter(function (g) { var d = g.alpine && !g.alpineEnded && alpineDate(g); return d && d >= from && d <= to; }).sort(order);
        if (races.length) out.push({ id: 'lg:alpine', title: t(lg.name), sub: t('Schedule from FIS') + '  ·  fis-ski.com', items: races });
        return;
      }
      // ESPN's scoreboard for a league out of season answers with its last game (MLB in November: the World
      // Series).  Only games from the last day and a half and later count, so such a league has no row.
      var fresh = function (l) { return l && l.filter(function (g) { return g.s > now - 36 * 3600e3; }); };
      var today = fresh(day(lg.id, 0)), when = '', list = today;
      if (today && !today.length) { list = fresh(day(lg.id, 1)); when = t('Tomorrow'); }
      if (!list || !list.length) return;                     // not loaded yet, or nothing
        var many = lg.race ? (list.length === 1 ? t('1 session') : t('{n} sessions', { n: list.length })) : list.length === 1 ? t('1 game') : t('{n} games', { n: list.length });
      out.push({ id: 'lg:' + lg.id, title: lg.name, sub: (when ? when + '  ·  ' : '') + many, items: list.slice().sort(order) });
    });
    // Your order of the rows (Blue on Sports), the rest after them as they come.
    var ord = savedOrder();
    if (ord.length) out.sort(function (a, b) { var x = ord.indexOf(a.id), y = ord.indexOf(b.id); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y); });
    return out;
  }
  /* The row ids in your order (Blue on Sports).  Never ordered yourself, on a TV whose language has its own league:
     that league, the Champions League and the Premier League right after My teams, Live now and Recent results. */
  function savedOrder() {
    if (Array.isArray(S().sportsOrder)) return S().sportsOrder;
    return HOME_LEAGUE ? ['mine', 'live', 'recent'].concat(DEFAULT.map(function (id) { return 'lg:' + id; })) : [];
  }
  /* All the rows that can be on Sports, in your order: [{ id, name, league }]. */
  function rowOrder() {
    var all = [{ id: 'mine', name: 'My teams' }, { id: 'live', name: 'Live now' }, { id: 'recent', name: 'Recent results' }].concat(LEAGUES.map(function (l) { return { id: 'lg:' + l.id, name: l.name, league: l.id }; }));
    var ord = savedOrder();
    return all.map(function (r, i) { return { r: r, k: ord.indexOf(r.id) < 0 ? 99 + i : ord.indexOf(r.id) }; }).sort(function (a, b) { return a.k - b.k; }).map(function (x) { return x.r; });
  }
  function setOrder(ids) { S().sportsOrder = ids.slice(); if (typeof Store !== 'undefined' && Store.saveSettings) Store.saveSettings(); changed(); }
  // A reminder for a game, on a channel: set or cancelled (true: set now).
  function reminded(g, c) { return (Store.edits.reminders || []).some(function (r) { return r.k === c.k && Math.abs(r.s - g.s) < 60000; }); }
  function remind(g, c) {
    var s = g.s, e = s + 3 * 3600e3;
    if (g.alpine) {
      var x = channels(g).filter(function (x) { return x.c.k === c.k; })[0];
      if (!x || g.state !== 'pre' || g.tbd || x.p.s <= Date.now()) return null;
      s = x.p.s; e = x.p.e;
    }
    var rem = Store.edits.reminders, i = rem.findIndex(function (r) { return r.k === c.k && Math.abs(r.s - s) < 60000; }), on = i < 0;
    if (!on) rem.splice(i, 1);
    // Not "team:" (My teams' own reminders, taken away when those are switched off): one you set yourself.
    else { rem.push({ k: c.k, s: s, e: e, t: title(g) }); if (typeof Log !== 'undefined') Log.info('remind', 'Reminder set: ' + title(g) + ' (Sports)'); }
    Store.saveEdits();
    if (typeof Remind !== 'undefined' && Remind.sync) Remind.sync(true);
    return on;
  }

  function changed() { listeners.forEach(function (f) { try { f(); } catch (e) {} }); }
  function onChange(f) { listeners.push(f); }
  // "Lions at Packers" (the guide's and reminders' way of naming a game); a race weekend's "Qatar Grand Prix: Qualifying".
  function title(g) { return g.alpine ? g.name + ' · ' + alpineLabel(g) : g.teams.length === 2 ? g.teams[0].name + ' at ' + g.teams[1].name : g.session ? g.name + ': ' + g.session : g.name; }

  return { isSoccer: isSoccer, _langTiers: langTiers, darkLogo: darkLogo, netChannels: netChannels, covered: covered, rowOrder: rowOrder, setOrder: setOrder, rows: rows, when: when, follows: follows, reminded: reminded, remind: remind, loaded: loaded, refreshToday: refreshToday, readAhead: readAhead, byId: byId, summary: summary, plays: plays, playsSoon: playsSoon, arena: function (g) { return g && ARENA[g.lg] || ''; }, gameOn: gameOn, gameNamed: gameNamed, pin: pin, listingChoices: listingChoices, asSeen: asSeen, oldestSeen: oldestSeen, _keepSeen: keepSeen, listingGame: listingGame, listingLeague: listingLeague, _localNet: localNet, hidesTeam: hidesTeam, hideTeam: hideTeam, hidden: hidden, reveal: reveal, followedLeagues: followedLeagues, _readSummary: readSummary,
    LEAGUES: LEAGUES, league: function (id) { return BY[id]; }, leagues: leagues, setLeagues: setLeagues, refresh: refresh, anyLive: anyLive, all: all, day: day, errOf: errOf, alpineLabel: alpineLabel,
    channels: channels, byNet: byNet, title: title, onChange: onChange, dayKey: dayKey, RETRY_MS: RETRY_MS, askNow: askNow, LIVE_MS: LIVE_MS, TODAY_MS: TODAY_MS, _game: game, _squash: squash, _bare: bare, _sideNames: sideNames, _race: race, _soccerKeys: clubKeys, _snorm: snorm, _cricket: function (j) { return cricket(BY.cricket, j); }, _raceStandings: readRaceStandings, _sessionIn: sessionIn, _store: store };
})();
if (typeof module !== 'undefined') module.exports = Sports;
