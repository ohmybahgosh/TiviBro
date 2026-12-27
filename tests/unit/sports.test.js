// Sports (app/js/sports.js): ESPN's scoreboard read into games, teams tied to My teams ids, and a game's channels:
// the guide naming it (Teams.games for every team playing), then a national network by its name.
const fs = require('fs'), path = require('path');
global.window = global;
global.U = { hhmm: t => new Date(t).toISOString().slice(11, 16) };
global.Store = { playlist: { events: {} }, settings: { myTeams: ['nhl:det'], teamsAhead: 6 }, edits: { hiddenChannels: {}, hiddenGroups: {}, reminders: [] }, saveSettings() {}, saveEdits() {} };
eval(fs.readFileSync(path.join(__dirname, '../../app/js/events.js'), 'utf8') + ';global.Events=Events;');
let fail = 0;
const ok = (name, c, x) => { if (!c) { fail++; console.log('FAIL ' + name + (x !== undefined ? '  ' + JSON.stringify(x) : '')); } else console.log('PASS ' + name); };
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/espn-nhl-scoreboard.json'), 'utf8'));
// The fixture's game moved to later today (up to two hours from now, before midnight): the guide is searched
// from now on, so a fixed date passed or failed by the time of day the tests ran.
const ev = fx.events[0], midnight = new Date(); midnight.setHours(24, 0, 0, 0);
ev.date = new Date(Math.floor(Math.min(Date.now() + 2 * 3600e3, midnight.getTime() - 120e3) / 60000) * 60000).toISOString().replace(/:00\.000Z$/, 'Z');
const start = Date.parse(ev.date);
let progs = {};
global.Epg = { xml: false, epgId: () => '', onUpdate() {}, findDesc: () => Promise.resolve([]), search(test) { const out = []; Object.keys(progs).forEach(k => progs[k].forEach(p => { if (test(p.t)) out.push({ key: k, p }); })); return out; } };
const groups = [{ id: 'g1', name: 'US Sports' }, { id: 'g2', name: 'US Locals' }, { id: 'g3', name: 'Movies' }];
let num = 0;
const ch = (n, g) => ({ k: 'k' + (++num), n, g, num });
const chans = [ch('US| ESPN+ HD', 'g1'), ch('US| NHL NETWORK HD', 'g1'), ch('FanDuel Sports Detroit', 'g1'), ch('US| ESPN', 'g1'), ch('HBO', 'g3'), ch('FOX 2 DETROIT', 'g2')];
global.Library = { data: { channels: chans, groups }, find: k => chans.find(c => c.k === k), isFav: () => false, name: c => c.n.replace(/^US\| /, '').replace(/ HD$/, ''), shownAnywhere: () => true, mixed: () => true };
eval(fs.readFileSync(path.join(__dirname, '../../app/js/teams.js'), 'utf8') + ';global.Teams=Teams;');
const Sports = require('../../app/js/sports.js');

const lg = Sports.league('nhl'), g = Sports._game(lg, ev);
ok('two teams, visitors first', g.teams.length === 2 && !g.teams[0].home && g.teams[1].home, g.teams.map(t => t.abbr));
ok('teams carry logos and records', g.teams.every(t => /^https:\/\/a\.espncdn\.com\//.test(t.logo) && t.rec), g.teams.map(t => t.rec));
ok('ESPN teams tie to My teams ids', g.teams.some(t => t.id === 'nhl:det') && g.teams.every(t => /^nhl:/.test(t.id)), g.teams.map(t => t.id));
ok('networks read', g.nets.length > 0, g.nets);
ok('start and state', g.s === start && g.state === 'pre');
ok('title is visitors at home', /^.+ at .+$/.test(Sports.title(g)));

// A channel by its network name, quality tags off, ESPN+ is not ESPN.
ok('network by name', Sports.byNet('NHL Net').map(c => c.k).join() === 'k2');
ok('ESPN is ESPN, not ESPN+', Sports.byNet('ESPN').map(c => c.k).join() === 'k4', Sports.byNet('ESPN').map(c => c.n));
ok('a network not on the list finds nothing', Sports.byNet('Scripps Sports').length === 0);

// The guide: the local station lists the game around its start.
const away = g.teams[0].full, home = g.teams[1].full;
progs = { k6: [{ s: start, e: start + 3 * 3600e3, t: 'NHL Hockey: ' + away + ' at ' + home }] };
Sports._store.nhl = {}; Sports._store.nhl[Sports.dayKey(0)] = { at: Date.now(), games: [g] };
Store.settings.sportsLeagues = ['nhl'];
const cs = Sports.channels(g);
ok('the guide finds the game on the local station first', cs.length && cs[0].c.k === 'k6' && cs[0].how === 'guide', cs.map(x => x.c.n + ':' + x.how));
ok('the network channel follows when ESPN names one', !g.nets.some(n => /NHL Net/.test(n)) || cs.some(x => x.c.k === 'k2' && x.how === 'net'));
ok('channels that have nothing to do with it stay out', !cs.some(x => x.c.k === 'k5'));
// Discussion #414: within the guide's finds, channels in your audio language first, then the fallback, then the rest.
{
  const t = Sports._langTiers;
  Store.settings.audioLang = 'de'; Store.settings.audioFallback = 'en';
  const tier = t();
  ok('language order: DE and AT first, US next, a service tag last', tier({ n: 'DE: Sky Sport 1' }) === 0 && tier({ n: 'AT: ORF Sport+' }) === 0 && tier({ n: '|US| ESPN' }) === 1 && tier({ n: 'PRIME: Sport' }) === 2 && tier({ n: 'ESPN' }) === 2);
  const cUS = ch('US| NHL ON TNT', 'g1'), cDE = ch('DE: SKY SPORT NHL', 'g1');
  chans.push(cUS, cDE); Library.data.channels = chans.slice();      // a new list: the guide is looked at again
  progs[cUS.k] = [{ s: start, e: start + 3 * 3600e3, t: 'NHL Hockey: ' + away + ' at ' + home }];
  progs[cDE.k] = [{ s: start, e: start + 3 * 3600e3, t: 'NHL: ' + away + ' at ' + home }];
  const g2 = Object.assign({}, g, { id: g.id + 'lang' });
  const order = Sports.channels(g2).filter(x => x.how === 'guide').map(x => x.c.k);
  ok('...the German channel showing the game comes before the American ones', order[0] === cDE.k && order.indexOf(cUS.k) > 0, order);
  Store.settings.audioLang = 'fi';
  const fin = t();
  ok('Finnish audio puts FI channels first', fin({ n: 'FI: Sport 1' }) === 0 && fin({ n: '|FIN| Sport 2' }) === 0 && fin({ n: '|US| ESPN' }) === 1);
  Store.settings.audioLang = ''; Store.settings.audioFallback = '';
  ok('a country tag at the end counts too (DAZN 1 DE, DAZN 2 (ES), Sky Sport |AT| HD), not a quality word', tier({ n: 'DAZN 1 DE' }) === 0 && tier({ n: 'Sky Sport |AT| HD' }) === 0 && tier({ n: 'DAZN 2 (ES)' }) === 2 && tier({ n: 'DAZN 3 FHD' }) === 2);
  ok('with no language set, nothing moves', t()({ n: 'PRIME: x' }) === 0);
}
// A game's page: box score by period, leaders, the division's standings.
const sum = Sports._readSummary(JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/espn-nba-summary.json'), 'utf8')));
ok('box score: visitors first, a line a quarter', sum.lines.length === 2 && !sum.lines[0].home && sum.lines[0].periods.length === 4, sum.lines);
ok('leaders for both teams', sum.leaders.length === 2 && sum.leaders.every(l => l.list.length && l.list[0].who), sum.leaders);
ok('standings with a record and games back', sum.standings.length && sum.standings[0].rows[0].rec && sum.standings[0].rows[0].extra && sum.standings[0].rows[0].extra.k === 'GB', sum.standings[0] && sum.standings[0].rows[0]);
ok('standings name without the season', sum.standings[0].name && !/^\d{4}/.test(sum.standings[0].name), sum.standings[0].name);
// Hiding scores: a followed team's game shows no score until shown once.
Store.settings.sportsHide = [];
const live = Object.assign({}, g, { id: 'x1', state: 'in' });
ok('a game is shown by default', !Sports.hidden(live));
Sports.hideTeam('nhl:det', true);
ok('a hidden team hides the score', Sports.hidden(live));
ok('a game not started has nothing to hide', !Sports.hidden(Object.assign({}, live, { state: 'pre' })));
Sports.reveal(live);
ok('shown once on its page', !Sports.hidden(live));
// The game on a channel: the guide names the two teams.
const liveG = Object.assign({}, g, { state: 'in' });
Sports._store.nhl[Sports.dayKey(0)] = { at: Date.now(), games: [liveG] };
global.Epg.nowNext = c => c.k === 'k6' ? { now: { t: 'NHL Hockey: ' + away + ' at ' + home, s: start, e: start + 3 * 3600e3 } } : null;
ok('the game on the channel the guide says', Sports.gameOn(chans[5]) && Sports.gameOn(chans[5]).id === g.id);
ok('no game on a movie channel', !Sports.gameOn(chans[4]));
// Two games on now that both take in the station, one only by a team its listing names (a description that
// mentions the other game's team in passing): the game the listing names both teams of is the one on it.
{
  const other = Object.assign({}, liveG, { id: 'x2', s: start, teams: [{ id: 'nhl:chi', abbr: 'CHI', full: 'Chicago Blackhawks', name: 'Blackhawks' }, { id: 'nhl:bos', abbr: 'BOS', full: 'Boston Bruins', name: 'Bruins', home: true }], nets: [] });
  progs = { k6: [{ s: start, e: start + 3 * 3600e3, t: 'NHL Hockey: ' + away + ' at ' + home }, { s: start, e: start + 3 * 3600e3, t: 'NHL Hockey: Boston Bruins at Montreal Canadiens' }] };
  Sports._store.nhl[Sports.dayKey(0)] = { at: Date.now(), games: [other, liveG] };
  const saveNN = global.Epg.nowNext;
  global.Epg.nowNext = c => c.k === 'k6' ? { now: { t: 'Live: NHL Hockey', s: start, e: start + 3 * 3600e3 } } : null;
  Library.data.channels = chans.slice();                 // the guide looked at again (its games are kept two minutes per channel list)
  const rk = (gg) => (Sports.channels(gg).find(x => x.c.k === 'k6') || {}).r;
  ok('two games take in the station: the other only by one team', rk(other) === 1 && rk(liveG) === 0, { other: rk(other), mine: rk(liveG) });
  ok('and the game on it is the one its listing names both teams of', (Sports.gameOn(chans[5]) || {}).id === g.id, (Sports.gameOn(chans[5]) || {}).id);
  global.Epg.nowNext = saveNN; Library.data.channels = chans;
  Sports._store.nhl[Sports.dayKey(0)] = { at: Date.now(), games: [liveG] };
}
// Close games near the end, for the alerts (sportslive.js).
global.Sports = Sports;
eval(fs.readFileSync(path.join(__dirname, '../../app/js/sportslive.js'), 'utf8') + ';global.SportsLive=SportsLive;');
const two = (a, b) => [{ score: a }, { score: b }];
ok('NBA: 3 points with 2 minutes left in the 4th is close', SportsLive._close({ lg: 'nba', state: 'in', period: 4, clock: '2:10', teams: two(102, 105) }));
ok('NBA: 15 points is not', !SportsLive._close({ lg: 'nba', state: 'in', period: 4, clock: '2:10', teams: two(90, 105) }));
ok('NBA: close in the 2nd is not near the end', !SportsLive._close({ lg: 'nba', state: 'in', period: 2, clock: '2:10', teams: two(50, 51) }));
ok('NHL: one goal with 4 minutes left in the 3rd', SportsLive._close({ lg: 'nhl', state: 'in', period: 3, clock: '4:00', teams: two(2, 3) }));
ok('soccer: the 85th minute, level', SportsLive._close({ lg: 'epl', state: 'in', period: 2, clock: "85'", teams: two(1, 1) }));
// The corner: a followed team's game, unless that team is turned off for the corner (sportsBarOff) or hidden.
Store.settings.sportsHide = [];
const det = { id: 'x9', teams: [{ id: 'nhl:det' }, { id: 'nhl:nyi' }] }, other = { id: 'x8', teams: [{ id: 'nhl:bos' }, { id: 'nhl:nyr' }] };
ok('the corner: a followed team\'s game', SportsLive._inCorner(det) && !SportsLive._inCorner(other));
Store.settings.sportsBarOff = ['nhl:det'];
ok('the corner: not a team turned off for it', !SportsLive._inCorner(det));
Store.settings.sportsBarOff = [];
ok('a final score pops up for a followed team\'s game', SportsLive._finalSaid(det) && !SportsLive._finalSaid(other));
Store.settings.sportsFinalOff = ['nhl:det'];
ok('but not for a team turned off in Final scores', !SportsLive._finalSaid(det) && SportsLive._inCorner(det));
Store.settings.sportsFinalOff = [];
// The corner and alerts stay off movies, shows, Plex, My media and replays: live channels only.
{
  const v0 = global.Views, d0 = global.document;
  global.document = { body: { classList: { contains: () => false } } };
  global.Views = { full: true, mode: 'live', playing: { k: 'c1' }, vod: null };
  ok('the corner shows over a live channel full screen', SportsLive._watching() && !SportsLive._quiet());
  global.Views = { full: true, mode: 'vod', playing: null, vod: { meta: { plex: true } } };
  ok('never over a movie, a show or Plex, and alerts wait', !SportsLive._watching() && SportsLive._quiet());
  global.Views = { full: true, mode: 'catchup', playing: { k: 'c1' }, vod: null };
  ok('nor over catch-up', !SportsLive._watching() && SportsLive._quiet());
  global.Views = v0; global.document = d0;
}
ok('a final is not a close game', !SportsLive._close({ lg: 'nba', state: 'post', period: 4, clock: '0:00', teams: two(102, 105) }));
// A local station's "NFL Football": the game ESPN has on that network then, only when it can be told for sure.
{
  const t0 = Math.floor((Date.now() + 3600e3) / 60000) * 60000, nfl = Sports.league('nfl'), was = Store.settings.sportsLeagues;
  Store.settings.sportsLeagues = ['nhl', 'nfl'];          // the NFL shown on the Sports screen, so its board is read
  const side = (abbr, name, loc, ha) => ({ homeAway: ha, team: { abbreviation: abbr, shortDisplayName: name, displayName: loc + ' ' + name, location: loc } });
  const ng = (id, a, h, net, at) => Sports._game(nfl, { id, date: new Date(at).toISOString(), competitions: [{ competitors: [side(a[0], a[1], a[2], 'away'), side(h[0], h[1], h[2], 'home')], broadcasts: [{ names: [net] }] }], status: { type: { state: 'pre' } } });
  const sea = ['SEA', 'Seahawks', 'Seattle'], sf = ['SF', '49ers', 'San Francisco'], chi = ['CHI', 'Bears', 'Chicago'], det = ['DET', 'Lions', 'Detroit'], no = ['NO', 'Saints', 'New Orleans'], cin = ['CIN', 'Bengals', 'Cincinnati'], lv = ['LV', 'Raiders', 'Las Vegas'], cle = ['CLE', 'Browns', 'Cleveland'];
  Sports._store.nfl = {}; Sports._store.nfl[Sports.dayKey(0)] = { at: Date.now(), games: [
    ng('n1', no, cin, 'CBS', t0), ng('n2', chi, det, 'CBS', t0), ng('n3', sea, sf, 'Fox', t0), ng('n4', lv, cle, 'NBC', t0 + 4 * 3600e3)] };
  const prog = (t, s, e) => ({ t, s, e, d: '' });
  const abc = ch('1695 ABC | DETROIT | WXYZ', 'g2'), cbsDet = ch('CBS 62 | DETROIT | WWJ', 'g2'), cbsCle = ch('CBS 19 CLEVELAND', 'g2'), fox = ch('FOX 13 SEATTLE', 'g2'), nbc = ch('NBC 4 NEW YORK', 'g2'), foxNews = ch('FOX NEWS CHANNEL', 'g1'), nbcs = ch('NBC SPORTS CHICAGO', 'g1');
  const L = (c, t, s, e) => Sports.listingGame(c, prog(t, s, e));
  ok('Europe\'s big soccer leagues, as listings and on ESPN\'s soccer board (discussion #414)', Sports.listingLeague('LaLiga: Live') === 'laliga' && Sports.listingLeague('Serie A') === 'seriea' && Sports.listingLeague('Bundesliga live') === 'bundesliga' && Sports.listingLeague('Ligue 1') === 'ligue1' &&
    ['laliga', 'seriea', 'bundesliga', 'ligue1'].every((id) => Sports.league(id) && /^soccer\//.test(Sports.league(id).path)));
  ok('a league-only title is a listing to look up; one naming the game is not', Sports.listingLeague('Live: NFL Football') === 'nfl' && Sports.listingLeague('College Football') === 'ncaaf' && Sports.listingLeague('NFL Football: Bears at Lions') === '' && Sports.listingLeague('Bears vs Lions') === '');
  ok('local network stations by name, not the networks\' cable channels', Sports._localNet(abc) === 'abc' && Sports._localNet(cbsDet) === 'cbs' && Sports._localNet(fox) === 'fox' && Sports._localNet(foxNews) === '' && Sports._localNet(nbcs) === '');
  const one = L(nbc, 'NFL Football', t0 + 4 * 3600e3 - 15 * 60000, t0 + 7.5 * 3600e3);
  ok('the one game on that network then: Sunday night on NBC', one && one.id === 'n4', one && one.id);
  const fx1 = L(fox, 'Live: NFL Football', t0, t0 + 3 * 3600e3);
  ok('the only game on FOX at 1:00 is FOX\'s', fx1 && fx1.id === 'n3', fx1 && fx1.id);
  const home = L(cbsDet, 'NFL Football', t0, t0 + 3 * 3600e3);
  ok('several on CBS at once: the one with the station\'s own city', home && home.id === 'n2', home && home.id);
  ok('several on CBS and none from the station\'s city: no guess', L(cbsCle, 'NFL Football', t0, t0 + 3 * 3600e3) === null);
  // The description names the game (FOX 2 Detroit, Dec 13: "The Seahawks host the Giants..."), past opponents beside it.
  const dsc = Sports.listingGame(cbsCle, { t: 'NFL Football', s: t0 + 60000, e: t0 + 3 * 3600e3, d: 'The Bengals host the Saints in NFL regular-season play.  Cincinnati comes off a rout of Dallas.' });
  ok('several on CBS: the one the description names', dsc && dsc.id === 'n1', dsc && dsc.id);
  // A national channel's league-only listing: the one game ESPN says that network shows then.
  Sports._store.nfl[Sports.dayKey(0)].games.push(ng('n5', det, sea, 'ESPN', t0 + 8 * 3600e3));
  const espnCh = ch('US| ESPN HD', 'g1');
  const mnf = Sports.listingGame(espnCh, { t: 'NFL Football', s: t0 + 8 * 3600e3 - 30 * 60000, e: t0 + 11 * 3600e3, d: '' });
  ok('a national channel: its network\'s one game then', mnf && mnf.id === 'n5', mnf && mnf.id);
  ok('a network with no game then, or another league\'s title: nothing', L(abc, 'NFL Football', t0, t0 + 3 * 3600e3) === null && L(fox, 'NBA Basketball', t0, t0 + 3 * 3600e3) === null);
  ok('the pregame show before the window is not the game', L(fox, 'NFL Football', t0 - 3 * 3600e3, t0 - 30 * 60000) === null);
  // 4. Another copy of the same station names the game then (Dec 1: borrow it): Cleveland's other CBS copy says
  // Saints at Bengals.  Chicago's CBS naming Bears at Lions is another market: never borrowed.
  {
    const cle2 = ch('CBS WOIO CLEVELAND', 'g2'), chi2 = ch('CBS 2 CHICAGO WBBM', 'g2'), cleAlone = ch('CBS 3 COLUMBUS', 'g2');
    const list = Library.data.channels.concat([cbsCle, cle2, chi2, cleAlone]), f0 = Library.find;
    Library.data.channels = list; Library.find = k => list.find(c => c.k === k);
    progs[cle2.k] = [{ t: 'NFL Football: Saints at Bengals', s: t0, e: t0 + 3 * 3600e3, d: '' }];
    progs[chi2.k] = [{ t: 'NFL Football: Bears at Lions', s: t0, e: t0 + 3 * 3600e3, d: '' }];
    const b = L(cbsCle, 'NFL Football', t0 + 60000, t0 + 3 * 3600e3);
    ok('several on CBS, none from its city: the game another copy of the same station names', b && b.id === 'n1', b && b.id);
    ok('another market\'s CBS naming a game is not borrowed', L(cleAlone, 'NFL Football', t0 + 60000, t0 + 3 * 3600e3) === null);
    delete progs[cle2.k]; delete progs[chi2.k];
    Library.data.channels = chans; Library.find = f0;
  }
  Store.settings.sportsLeagues = was;
}
// Soccer in the guide (discussion #414): ESPN's "Celta Vigo" at "Espanyol" names only ESPN Deportes and ESPN+,
// a Spanish guide's DAZN LaLiga has "DIRECTO Jornada 16: Espanyol - Celta T26/27".  Found by both clubs' names, any
// accent, a word of the club's own; a highlights show and a game at another time are not it.
{
  const t0 = Math.floor((Date.now() + 3600e3) / 60000) * 60000;
  const club = (id, name, abbr, ha) => ({ homeAway: ha, score: '0', team: { id, displayName: name, shortDisplayName: name, location: name, abbreviation: abbr } });
  const sev = (id, a, h, at) => ({ id, date: new Date(at).toISOString(), name: a.team.displayName + ' at ' + h.team.displayName, competitions: [{ status: { type: { state: 'pre' } }, competitors: [a, h], broadcasts: [{ names: ['ESPN Deportes', 'ESPN+'] }] }] });
  const lgL = Sports.league('laliga');
  const celta = Sports._game(lgL, sev('s1', club('85', 'Celta Vigo', 'CEL', 'away'), club('88', 'Espanyol', 'ESP', 'home'), t0));
  const atl = Sports._game(lgL, sev('s2', club('1068', 'Atlético Madrid', 'ATM', 'away'), club('243', 'Real Sociedad', 'RSO', 'home'), t0));
  const rm = Sports._game(lgL, sev('s3', club('86', 'Real Madrid', 'RMA', 'away'), club('244', 'Real Betis', 'BET', 'home'), t0 + 86400e3));
  const dazn = ch('ES: DAZN LALIGA FHD', 'g1'), movi = ch('ES: M+ LALIGA', 'g1'), other = ch('ES: DAZN LALIGA 2', 'g1'), bar = ch('ES: LALIGA TV BAR', 'g1'), mag = ch('ES: GOL PLAY', 'g1');
  const list = chans.concat([dazn, movi, other, bar, mag]), f0 = Library.find;
  Library.data.channels = list; Library.find = k => list.find(c => c.k === k);
  progs[dazn.k] = [{ t: 'DIRECTO Jornada 16: Espanyol - Celta T26/27 · LALIGA EA SPORTS', s: t0, e: t0 + 2 * 3600e3 }];
  progs[movi.k] = [{ t: 'LALIGA: Real Sociedad - Atlético de Madrid', s: t0 - 15 * 60000, e: t0 + 2 * 3600e3 }];
  progs[other.k] = [{ t: 'Resumen: Espanyol - Celta', s: t0, e: t0 + 3600e3 }, { t: 'Real Madrid - Real Betis', s: t0, e: t0 + 2 * 3600e3 }];
  progs[bar.k] = [{ t: 'LALIGA EA SPORTS: Jornada 16', s: t0, e: t0 + 2 * 3600e3 }];
  progs[mag.k] = [{ t: 'LaLiga Highlights', s: t0, e: t0 + 3600e3 }];
  const wasL = Store.settings.sportsLeagues; Store.settings.sportsLeagues = ['laliga'];
  Sports._store.laliga = {}; Sports._store.laliga[Sports.dayKey(0)] = { at: Date.now(), games: [celta, atl, rm] };
  const cc = Sports.channels(celta);
  ok('soccer: the guide naming both clubs finds the game', cc.length && cc[0].c.k === dazn.k && cc[0].how === 'guide', cc.map(x => x.c.n + ':' + x.how));
  ok('soccer: a highlights show is not the game', !cc.some(x => x.c.k === other.k));
  const lgRow = cc.find(x => x.c.k === bar.k);
  ok('a programme naming only the league then: offered last', lgRow && lgRow.how === 'league' && cc.indexOf(lgRow) > cc.findIndex(x => x.c.k === dazn.k), cc.map(x => x.c.n + ':' + x.how));
  ok('a show about the league is not the game', !cc.some(x => x.c.k === mag.k));
  const ca = Sports.channels(atl);
  ok('soccer: names written another way, with accents ("Atlético de Madrid")', ca.some(x => x.c.k === movi.k), ca.map(x => x.c.n));
  ok('soccer: a game tomorrow is not the same clubs\' listing today', !Sports.channels(rm).some(x => x.c.k === other.k));
  ok('soccer: "Real" alone names no club', Sports._soccerKeys(rm.teams[0], rm.teams[1]).indexOf('real') < 0, Sports._soccerKeys(rm.teams[0], rm.teams[1]));
  delete progs[dazn.k]; delete progs[movi.k]; delete progs[other.k]; delete progs[bar.k]; delete progs[mag.k]; delete Sports._store.laliga; Store.settings.sportsLeagues = wasL;
  Library.data.channels = chans; Library.find = f0;
}
// Dec 22: a Red Wings game the guide names on 8 channels also got 10 showing other NHL games at 7 pm ("NHL Hockey",
// the TNT pregame show, "NHL 12 - No Game Scheduled").  A bare league title is left out once the guide names the
// game, and when another game of the league starts during it; a pregame or "no game" title never counts.
{
  const t0 = Math.floor((Date.now() + 3600e3) / 60000) * 60000;
  const nev = (id, at) => Object.assign({}, ev, { id, date: new Date(at).toISOString() });
  const gA = Sports._game(lg, nev('nhlA', t0)), gB = Sports._game(Object.assign({}, lg), nev('nhlB', t0 + 30 * 60000));
  const named = ch('FanDuel Sports Detroit Extra', 'g1'), bare = ch('US| NHL 1', 'g1'), tnt = ch('US| TNT', 'g1'), none = ch('NHL 12', 'g1');
  const list = chans.concat([named, bare, tnt, none]), f0 = Library.find;
  Library.data.channels = list; Library.find = k => list.find(c => c.k === k);
  const A = gA.teams[0].full, H = gA.teams[1].full;
  progs[named.k] = [{ t: 'NHL Hockey: ' + A + ' at ' + H, s: t0, e: t0 + 3 * 3600e3 }];
  progs[bare.k] = [{ t: 'NHL Hockey', s: t0, e: t0 + 3 * 3600e3 }];
  progs[tnt.k] = [{ t: 'NHL on TNT Face Off', s: t0 - 30 * 60000, e: t0 }];
  progs[none.k] = [{ t: 'NHL 12 - No Game Scheduled', s: t0 - 3600e3, e: t0 + 5 * 3600e3 }];
  Sports._store.nhl = {}; Sports._store.nhl[Sports.dayKey(0)] = { at: Date.now(), games: [gA] };
  let cc = Sports.channels(gA);
  ok('NHL: the guide naming the game, and no bare league titles beside it', cc.some(x => x.c.k === named.k && x.how === 'guide') && !cc.some(x => x.how === 'league'), cc.map(x => x.c.n + ':' + x.how));
  // No channel names it: the one bare "NHL Hockey" is offered while it's the league's only game then.
  delete progs[named.k]; const k6 = progs.k6; delete progs.k6;
  let list2 = list.slice(); Library.data.channels = list2; Library.find = k => list2.find(c => c.k === k);
  const gA2 = Sports._game(lg, nev('nhlA2', t0)); Sports._store.nhl[Sports.dayKey(0)].games = [gA2];
  cc = Sports.channels(gA2);
  ok('NHL: unnamed and the only game then, the bare listing is offered; the pregame show and "no game" are not', cc.some(x => x.c.k === bare.k && x.how === 'league') && !cc.some(x => x.c.k === tnt.k || x.c.k === none.k), cc.map(x => x.c.n + ':' + x.how));
  // Another NHL game starts half an hour in: the bare listing could be either, so neither gets it.
  list2 = list.slice(); Library.data.channels = list2; Library.find = k => list2.find(c => c.k === k);
  const gA3 = Sports._game(lg, nev('nhlA3', t0)); Sports._store.nhl[Sports.dayKey(0)].games = [gA3, gB];
  cc = Sports.channels(gA3);
  ok('NHL: with another game starting during it, the bare listing is left out', !cc.some(x => x.c.k === bare.k), cc.map(x => x.c.n + ':' + x.how));
  delete progs[bare.k]; delete progs[tnt.k]; delete progs[none.k]; progs.k6 = k6;
  Sports._store.nhl[Sports.dayKey(0)] = { at: Date.now(), games: [g] };
  Library.data.channels = chans; Library.find = f0;
}
// College boards ask for every top-division game: without groups, ESPN's college football board held only ranked
// and featured games, so an unranked team's game never reached My teams.
(async () => {
  const urls = [], f0 = global.fetch;
  global.fetch = (u) => { urls.push(u); return Promise.resolve({ ok: true, json: () => Promise.resolve({ events: [] }) }); };
  await Sports.refreshToday(['ncaaf', 'ncaab', 'nhl'], true);
  global.fetch = f0;
  const u = (k) => urls.find(x => x.indexOf(k) >= 0) || '';
  ok('college football asks for every FBS game', /scoreboard\?groups=80&limit=200$/.test(u('college-football')), urls);
  ok('college basketball asks for every Division I game', /scoreboard\?groups=50&limit=200$/.test(u('mens-college-basketball')), urls);
  ok('other leagues unchanged', /nhl\/scoreboard$/.test(u('/nhl/')), urls);
  // The page's own request stopped (a box's browser said "Failed to fetch" for every league): the helper asks.
  const day = Sports.dayKey(0), H = 'http://127.0.0.1:47811/x/', asked = [], warned = [], L0 = global.Log, N0 = global.Net;
  let helperUp = true;
  global.Log = { info() {}, warn: (a, b) => warned.push(b) };
  global.Net = { wrap: (x) => x.replace(/^(https):\/\//, H + '$1/') };
  global.fetch = (x) => { asked.push(x); return x.indexOf(H) ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve(helperUp ? { ok: true, status: 200, json: () => Promise.resolve({ events: [ev] }) } : { ok: false, status: 502, text: () => Promise.resolve('relay error: getaddrinfo ENOTFOUND site.api.espn.com') }); };
  await Sports.refreshToday(['nhl'], true);
  ok('stopped in the page: the scores come through the helper', !Sports.errOf('nhl') && Sports._store.nhl[day].games.length === 1 && asked.length === 2, asked);
  await Sports.refreshToday(['nhl'], true);
  ok('and are asked for there first after that', asked.length === 3 && asked[2].indexOf(H) === 0, asked);
  helperUp = false; await Sports.refreshToday(['nhl'], true);
  ok('neither gets there: the screen says what may be stopping it, the log says why', /ad blocker/.test(Sports.errOf('nhl')) && /Failed to fetch; helper: .*ENOTFOUND/.test(warned.pop()), Sports.errOf('nhl'));
  // A VPN's address refused: the page only sees "Failed to fetch", the helper the 403.
  const refuse = (st) => { global.fetch = (x) => x.indexOf(H) ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve({ ok: false, status: st, text: () => Promise.resolve('') }); };
  refuse(403); await Sports.refreshToday(['nhl'], true);
  ok('ESPN refusing the connection: the screen says to try without the VPN', /refuses this connection.*VPN off/.test(Sports.errOf('nhl')) && /helper: ESPN said 403/.test(warned.pop()), Sports.errOf('nhl'));
  refuse(500); await Sports.refreshToday(['nhl'], true);
  ok('any other answer keeps its number', Sports.errOf('nhl') === 'ESPN said 500', Sports.errOf('nhl'));
  global.fetch = (x) => { asked.push(x); return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ events: [ev] }) }); };
  const was = asked.length; await Sports.refreshToday(['nhl'], true);
  ok('the VPN off again: loads at once, asked straight', !Sports.errOf('nhl') && asked.length === was + 1 && asked[was].indexOf(H) < 0, asked.slice(was));
  /* Refused: ESPN isn't asked for every league every 30 seconds after that, but one request after a wait that grows. */
  {
    const D0 = Date.now; let t = D0(), sent = 0; Date.now = () => t;
    const some = ['nhl', 'nba', 'mlb', 'nfl'], go = (force) => Sports.refreshToday(some, !!force);
    const refused = () => { global.fetch = (x) => { if (x.indexOf(H) === 0) sent++; return x.indexOf(H) ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve({ ok: false, status: 403, text: () => Promise.resolve('') }); }; };
    refused(); warned.length = 0; t += 6 * 60000;        // no answer for a while: not one league alone
    await go(true);
    ok('refused: every league asked at once is one line in the log', warned.length === 1 && some.every((l) => /refuses/.test(Sports.errOf(l))), warned);
    sent = 0; warned.length = 0; t += 30000; await go();
    ok('refused: not asked again half a minute later, nor logged', sent === 0 && warned.length === 0 && some.every((l) => /refuses/.test(Sports.errOf(l))), [sent, warned]);
    t += 31000; await go();
    ok('after a minute: one request, not one a league', sent === 1 && warned.length === 1, [sent, warned]);
    sent = 0; for (let i = 0; i < 120; i++) { t += 30000; await go(); }
    ok('an hour refused: a handful of requests', sent >= 4 && sent <= 8, sent);
    sent = 0; warned.length = 0; await go(true);
    ok('Try again asks at once, once', sent === 1, sent);
    t += 20000; await go(true);
    ok('the open Sports screen asking every 20 seconds adds nothing to the log', sent === 2 && !warned.length, [sent, warned]);
    global.fetch = () => { sent++; return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ events: [] }) }); };
    sent = 0; await go(true);
    ok('ESPN answers again: every league loads in the same go', sent === 4 && some.every((l) => !Sports.errOf(l)), sent);
    // Refused, and Sports opened later (sportshub.js open): asked then, though nothing is forced.
    refused(); t += 6 * 60000; await go(true); t += 40000; sent = 0;
    Sports.askNow(); await go();
    ok('opening Sports asks at once, once', sent === 1, sent);
    // Only one address refused (cricket's is another): the others aren't held up.
    global.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ events: [] }) });
    await go(true);
    global.fetch = (x) => { sent++; return Promise.resolve(/header/.test(x) ? { ok: false, status: 403 } : { ok: true, status: 200, json: () => Promise.resolve({ events: [] }) }); };
    await Sports.refreshToday(['cricket'], true); t += 30000; sent = 0;
    await go(true);
    ok('one address refused: the other leagues load as always', sent === 4 && some.every((l) => !Sports.errOf(l)) && !!Sports.errOf('cricket'), sent);
    // One league refused while others load: that one alone.
    global.fetch = (x) => { sent++; return Promise.resolve(/nhl/.test(x) ? { ok: false, status: 403 } : { ok: true, status: 200, json: () => Promise.resolve({ events: [] }) }); };
    await go(true); sent = 0; await go(true);
    ok('one league refused: the rest still load', sent >= 4 && Sports.errOf('nhl') && !Sports.errOf('nba') && !Sports.errOf('nfl'), sent);
    // The one request that goes first never gets an answer: the others don't wait for good.
    t += 3600000; refused(); await go(true);
    const T0 = global.setTimeout; let fire = null; global.setTimeout = (f, ms) => { if (ms >= 10000) { fire = f; return 0; } return T0(f, ms); };
    global.fetch = () => new Promise(() => {}); Sports.refreshToday(['nhl'], true);
    global.fetch = () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ events: [] }) });
    const nba = Sports.refreshToday(['nba'], true); if (fire) fire();
    const done = await Promise.race([nba.then(() => 1), new Promise((r) => T0(() => r(0), 300))]); global.setTimeout = T0;
    ok('a first request without an answer lets the others go', done === 1 && !Sports.errOf('nba'), done);
    Date.now = D0;
  }
  global.fetch = f0; global.Log = L0; global.Net = N0;
  console.log(fail ? fail + ' failures' : 'all sports tests passed');
  process.exit(fail ? 1 : 0);
})();
