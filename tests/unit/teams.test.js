// My teams (app/js/teams.js): team channels, and games found in event channel names and guide titles.
// The channel names are the shapes of real providers' "NFL TEAMS", "NHL PASS" and "USA NHL" groups.
const fs = require('fs'), path = require('path');
global.window = global;
global.U = { hhmm: t => new Date(t).toISOString().slice(11, 16) };
global.Store = { playlist: { events: {} }, settings: { myTeams: [], teamsAhead: 6 }, edits: { hiddenChannels: {}, hiddenGroups: {}, reminders: [] }, saveSettings() {}, saveEdits() {} };
eval(fs.readFileSync(path.join(__dirname, '../../app/js/events.js'), 'utf8') + ';global.Events=Events;');
let progs = {};
let descs = [];
let onUpd = [];
global.Epg = { xml: false, epgId: () => '', onUpdate: f => onUpd.push(f), findDesc: () => Promise.resolve(descs), search(test) { const out = []; Object.keys(progs).forEach(k => progs[k].forEach(p => { if (test(p.t)) out.push({ key: k, p }); })); return out; } };
let fail = 0, n = 0;
const ok = (name, c, x) => { n++; if (!c) { fail++; console.log('FAIL ' + name + (x !== undefined ? '  ' + x : '')); } };

const NOW = Date.now(), H = 3600e3;
const hm = t => { const d = new Date(t); return (d.getHours() % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0') + ' ' + (d.getHours() < 12 ? 'AM' : 'PM'); };
const md = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const groups = [{ id: 'g1', name: '⬬ NFL TEAMS' }, { id: 'g2', name: '⛸ NHL TEAMS' }, { id: 'g3', name: '⛸ NHL PASS 1' }, { id: 'g4', name: 'USA NHL' }, { id: 'g5', name: 'Movies' }, { id: 'g6', name: 'USA NBA' }, { id: 'g7', name: 'US Entertainment' }];
let num = 0;
const ch = (n, g) => ({ k: 'k' + (++num), n, g, num });
const chans = [
  ch('NFL | DETROIT LIONS', 'g1'), ch('NFL | MINNESOTA VIKINGS', 'g1'),
  ch('NHL | DETROIT RED WINGS', 'g2'), ch('NHL | WINNIPEG JETS', 'g2'), ch('USA NHL Carolina Hurricanes', 'g4'),
  ch('NHL 1 | ' + md(NOW + H) + ' ' + hm(NOW + H) + ' | Carolina Hurricanes Winnipeg Jets', 'g3'),
  ch('USA NHL 02: WPG VS CAR (TVAS Feed ) @ ' + hm(NOW - H).toLowerCase(), 'g4'),
  ch('USA NBA 02: Magic vs Heat @ ' + hm(NOW + 2 * H), 'g6'),
  ch('HBO', 'g5'), ch('ESPN', 'g5'), ch('Chicago Fire', 'g7'), ch('USA NHL 01: WPG VS CAR (NHLN Feed ) @ ' + hm(NOW - H).toLowerCase(), 'g4')
];
global.Library = { data: { channels: chans, groups }, find: k => chans.find(c => c.k === k), isFav: () => false };
eval(fs.readFileSync(path.join(__dirname, '../../app/js/teams.js'), 'utf8') + ';global.Teams=Teams;');

// Names
const ids = l => l.map(x => x.id).sort().join(',');
const all = Teams.all();
const fb = l => ids(l.filter(x => x.league === 'ncaaf')), bb = l => ids(l.filter(x => x.league === 'ncaab'));
// Cricket (discussion #184): sides by name with a cricket word, the women's sides apart, franchises by full name.
const cr = (s, c) => ids(Teams.named(s, c || '', all));
ok('cricket: two countries and a cricket word', cr('Live Cricket: India v Australia, 2nd Test') === 'cricket:aus,cricket:ind' || cr('Live Cricket: India v Australia, 2nd Test') === 'cricket:ind,cricket:aus', cr('Live Cricket: India v Australia, 2nd Test'));
ok('cricket: not rugby\'s Australia v England', cr('Australia v England', 'Rugby Union') === '');
ok('cricket: a women\'s match is the women\'s sides', /cricket:indw/.test(cr('India Women v Australia Women 1st ODI')) && !/cricket:ind(,|$)/.test(cr('India Women v Australia Women 1st ODI')), cr('India Women v Australia Women 1st ODI'));
ok('cricket: IPL franchises by name', /cricket:mi/.test(cr('IPL 2026: Mumbai Indians vs Chennai Super Kings')) && /cricket:csk/.test(cr('IPL 2026: Mumbai Indians vs Chennai Super Kings')));
// Formula 1: which sessions count (f1Sessions).
ok('Formula 1 sessions: qualifying, sprints and the race by default', Teams.wanted('Race') && Teams.wanted('Qualifying') && Teams.wanted('Sprint') && !Teams.wanted('Practice 1'));
Store.settings.f1Sessions = 'race'; ok('...the race only', Teams.wanted('Race') && !Teams.wanted('Qualifying'));
Store.settings.f1Sessions = 'all'; ok('...or every session', Teams.wanted('Practice 2')); delete Store.settings.f1Sessions;
// A title a game goes by when only its description names the teams (not a show about the sport).
const GT = Teams._gameTitle;
ok('game titles: the sport last', ['MLB Baseball', 'Live: NFL Football', 'Thursday Night Football', 'College Basketball Doubleheader', 'NFL Football on FOX', 'NHL Hockey (HD)', 'Big Ten Football'].every((t) => GT.test(t)));
ok('not a show about the sport: "Baseball\'s Seasons" (issue: a Tigers reminder in November)', !GT.test('Baseball\'s Seasons') && !GT.test('Football Night in America') && !GT.test('MLB Tonight') && !GT.test('Inside the NFL'));
ok('full name', ids(Teams.named('Detroit Lions at Minnesota Vikings', '', all)) === 'nfl:det,nfl:min');
ok('nicknames need the league: Magic Mike is no game', ids(Teams.named('Magic Mike', 'HBO', all)) === '');
ok('two nicknames of one league', ids(Teams.named('Heat at Magic', '', all)) === 'nba:mia,nba:orl');
ok('nickname with the league in the channel', ids(Teams.named('Mammoth @ Penguins', 'NHL 1', all)) === 'nhl:pit,nhl:uta');
ok('ambiguous nickname settled by the other team', ids(Teams.named('Panthers @ Jaguars', 'DAZN CA', all)) === 'nfl:car,nfl:jax');
ok('Jets alone in an NHL channel are Winnipeg', ids(Teams.named('Jets vs Hurricanes', 'USA NHL 01', all)) === 'nhl:car,nhl:wpg');
ok('abbreviations in event titles, with the league', ids(Teams.named('WPG VS CAR (TVAS Feed )', 'USA NHL 02: WPG VS CAR', all, true)) === 'nhl:car,nhl:wpg');
ok('abbreviations need the league', ids(Teams.named('WPG VS CAR', 'Event 3', all, true)) === '');
ok('abbreviations only in event titles', ids(Teams.named('CAR VS WPG', 'NHL', all, false)) === '');
ok('St. Louis', ids(Teams.named('St. Louis Blues at Chicago Blackhawks', '', all)) === 'nhl:chi,nhl:stl');
ok('another team with the same nickname', ids(Teams.named('2026 Parkland Rangers U15 vs Eastman Selects U15', 'Flo Hockey', all)) === '');
ok('minor hockey by nickname', ids(Teams.named('Providence Bruins vs Lehigh Valley Phantoms', 'Hockey', all)) === '');
ok('a city before the nickname that is not the team\'s', ids(Teams.named('Brandon Wheat Kings vs Interlake Lightning', 'NHL', all)) === '');
ok('youth tag in the channel name', ids(Teams.named('Timberwolves vs Hurricanes', 'AEHLU17 | Timberwolves vs Hurricanes', all)) === '');
ok('junior league', ids(Teams.named('Raiders vs Blues', 'OJHL: Raiders vs Blues :Flo Hockey', all)) === '');
ok('cities with the league named', ids(Teams.named('NHL: Winnipeg vs Carolina', 'Sportsnet+ 08', all)) === 'nhl:car,nhl:wpg');
ok('cities need the league named', ids(Teams.named('Winnipeg vs Carolina', 'Sportsnet+ 08', all)) === '');
ok('a city two teams share is not enough', ids(Teams.named('NBA: Los Angeles vs Boston', '', all)) === '');
ok('club cities', ids(Teams.named('MLS on TSN: Atlanta vs. Toronto', '', all)) === 'mls:atl,mls:tor');
ok('nickname after a colon', ids(Teams.named('NFL on TSN: Browns vs. Steelers', '', all)) === 'nfl:cle,nfl:pit');
ok('nickname after its own city', ids(Teams.named('Hockey: Wild vs. Capitals (Capitals Broadcast)', 'USA ESPN+ 133', all)) === 'nhl:min,nhl:wsh');
ok('a game is a game', Teams.isGame('Minnesota Vikings at Detroit Lions', 'NFL | DETROIT LIONS') && Teams.isGame('WPG VS CAR (TVAS Feed )', 'USA NHL 02'));
ok('an event channel\'s "Next:" block is no game, and a reminder for one is dropped', !Teams.isGame('NHL 9 - Next: Wed Nov 25, 7:30 PM EST', 'NHL 9 | Detroit Red Wings @ Los Angeles Kings') && Teams.placeholder('NHL 9 - Next: Wed Nov 25, 7:30 PM EST') && Teams.placeholder('Up next: Red Wings at Kings') && !Teams.placeholder('Detroit Red Wings at Los Angeles Kings'));
ok('a placeholder is no game', !Teams.isGame('Future Events for Detroit Tigers not found yet', 'MLB | DETROIT TIGERS') && !Teams.isGame('No Future Events Scheduled', 'NHL | DETROIT RED WINGS'));
ok('a "Next game" block is no game to remind at', !Teams.isGame('Next game: Detroit Red Wings at Florida Panthers at 11/02/2026 07:00 PM (US/Eastern)', 'NHL | FLORIDA PANTHERS'));
// A school's full name doesn't say the sport (a FOX ONE event channel, Nov 11: basketball, Marquette has no football).
ok('a school against a non-FBS school with no football in sight is no football game', fb(Teams.named('Marquette Golden Eagles vs Michigan Wolverines', 'Marquette Golden Eagles vs Michigan Wolverines @ Nov 11 19:00 :FOX ONE  12 | FOX ONE', all, true)) === '' && !Teams.isGame('Marquette Golden Eagles vs Michigan Wolverines', 'Marquette Golden Eagles vs Michigan Wolverines @ Nov 11 19:00 :FOX ONE  12', 'ncaaf'));
ok('the same with football in the channel is', ids(Teams.named('Sacramento State Hornets at Michigan Wolverines', 'NCAAF 2 | Sacramento State Hornets at Michigan Wolverines', all, true)) === 'ncaaf:mich,ncaaf:sac' && Teams.isGame('Sacramento State Hornets at Michigan Wolverines', 'NCAAF 2'));
ok('basketball in the channel is not', fb(Teams.named('Michigan Wolverines vs Ohio State Buckeyes', 'NCAAB 08', all, true)) === '');
ok('it is college basketball', bb(Teams.named('Michigan Wolverines vs Ohio State Buckeyes', 'NCAAB 08', all, true)) === 'ncaab:mich,ncaab:osu');
ok('Athletics alone are no team', ids(Teams.named('World Athletics Championships', '', all)) === '');

// Team channels and leagues
const tc = Teams.teamChannels();
ok('team channel with a league tag', tc['nfl:det'] && tc['nfl:det'][0].n === 'NFL | DETROIT LIONS');
ok('team channel with country and league words', tc['nhl:car'] && tc['nhl:car'][0].n === 'USA NHL Carolina Hurricanes');
ok('event channels are not team channels', !tc['nhl:wpg'] || tc['nhl:wpg'].length === 1);
ok('Red Wings vs Lions kept apart', tc['nhl:det'] && !tc['nhl:det'].some(c => /LIONS/.test(c.n)));
const lg = Teams.leagues().map(l => l.id).join(',');
ok('leagues found: those with channels, and cricket, Formula 1 and soccer always (from ESPN)', lg === 'nfl,nba,nhl,cricket,f1,soccer', lg);
ok('a TV series is no team channel', !tc['mls:chi']);
ok('ofChannel', Teams.ofChannel(tc['nhl:det'][0]).id === 'nhl:det');

// Only the English labels change.  A club still has the same league, id and guide names.
{
  const label = () => Teams.leagues().find(l => l.id === 'soccer').name;
  const club = { league: 'soccer', comp: 'europe' };
  ok('the English default is Soccer', label() === 'Soccer' && Teams.placeOf(club) === 'Soccer');
  global.I18n = { lang: () => 'en', t: text => text };
  Store.settings.useFootball = true;
  ok('Football in the picker and under clubs without a domestic league', label() === 'Football' && Teams.placeOf(club) === 'Football');
  ok('the competition and matching stay the same', Teams.placeOf(Teams.team('soccer:359')) === 'Premier League' &&
    ids(Teams.named('Soccer: Arsenal v Chelsea', '', all)) === 'soccer:359,soccer:363');
  I18n.lang = () => 'es';
  ok('other languages still get the original translation key', label() === 'Soccer' && Teams.placeOf(club) === 'Soccer');
  delete Store.settings.useFootball;
  delete global.I18n;
}

// The same saved follows across two seasons.  Only Settings should see clubs outside the current lists.
{
  const saved = Store.settings, reminders = Store.edits.reminders;
  const id = 'soccer:359';
  const source = fs.readFileSync(path.join(__dirname, '../../app/js/teams.js'), 'utf8');
  const otherSeason = source.replace(/epl\|359\|[^;]+;/, '').replace(/var FORMER_CLUBS = .*?;/, 'var FORMER_CLUBS = {"359":"Arsenal"};');
  const absent = new Function(otherSeason + ';return Teams;')();
  Store.settings = { myTeams: [id, 'soccer:9999999', 'nfl:unknown'], teamsRemind: true };
  const missing = absent.missingClubs();
  ok('Settings has the missing club by name and older unknown clubs by id', missing.length === 2 &&
    missing[0].id === id && missing[0].name === 'Arsenal' && missing[1].eid === '9999999' && !missing[1].name);
  ok('absent clubs stay followed without games or reminders', absent.follows(id) && !absent.followed().length &&
    !absent.groupOn() && !absent.remindOn());
  ok('a returning club is active again without a second follow', Teams.followed()[0] === Teams.team(id) &&
    Teams.missingClubs().length === 1 && Teams.groupOn() && Teams.remindOn());
  Store.edits.reminders = [{ w: 'team:' + id }, { w: 'other' }];
  absent.follow(id, false);
  ok('unfollowing an absent club removes its reminders and prevents its return', !Teams.follows(id) &&
    absent.missingClubs().length === 1 && Store.edits.reminders.length === 1 && Store.edits.reminders[0].w === 'other');
  Store.edits.reminders = reminders;
  Store.settings = saved;
}

// The group
ok('no group before a team is followed', Teams.list().length === 0 && !Teams.groupOn());
Teams.follow('nhl:wpg', true);
let list = Teams.list().map(c => c.n);
ok('game on now first', /WPG VS CAR/.test(list[0]), list.join(' / '));
ok('every feed of the game on now, together', /WPG VS CAR/.test(list[1]) && list[0] !== list[1], list.join(' / '));
ok('then the next game', /Carolina Hurricanes Winnipeg Jets/.test(list[2]), list.join(' / '));
// For reminders, one per game: the same two teams within 12 hours are one game (the one on now and its
// later listing here), and the earliest start is kept.
const one = Teams.games(0, true);
ok('one reminder per game: the same two teams within 12 hours are one game, the earliest kept', one.length === 1 && one[0].p.s < NOW, one.map(g => g.c.n + ' ' + new Date(g.p.s).toISOString()).join(' / '));
ok('an overtime block and a replay are not the game', Teams.aroundGame('Philadelphia 76ers at Detroit Pistons possible Overtime') && Teams.aroundGame('Philadelphia 76ers at Detroit Pistons (Replay)') &&
  !Teams.isGame('Philadelphia 76ers at Detroit Pistons possible Overtime', 'NBA | DETROIT PISTONS') && !Teams.aroundGame('Philadelphia 76ers at Detroit Pistons'));
ok('the same game however a channel titles it', Teams.matchup('NBA Basketball : Philadelphia 76ers at Detroit Pistons', 'USA | ESPN 2') === 'nba:det/nba:phi' &&
  Teams.matchup('Philadelphia 76ers at Detroit Pistons', 'NBA | DETROIT PISTONS') === 'nba:det/nba:phi' && Teams.matchup('Detroit Pistons Postgame', '') === '');
ok('a team channel with no game soon is left out', list.indexOf('NHL | WINNIPEG JETS') < 0, list.join(' / '));
// Guide titles, including a team channel's "Next game" block.
const lions = tc['nfl:det'][0], espn = chans.find(c => c.n === 'ESPN');
const d = new Date(NOW + 3 * H), pad = x => String(x).padStart(2, '0');
const nextT = 'Next game: Detroit Lions at Minnesota Vikings at ' + pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + '/' + d.getFullYear() + ' ' + pad(d.getHours() % 12 || 12) + ':' + pad(d.getMinutes()) + ' ' + (d.getHours() < 12 ? 'AM' : 'PM');
progs = { [lions.k]: [{ s: NOW - 20 * H, e: NOW + 20 * H, t: nextT }], [espn.k]: [{ s: NOW - H / 2, e: NOW + 2 * H, t: 'NFL Football: Lions at Vikings' }, { s: NOW + 30 * H, e: NOW + 33 * H, t: 'Detroit Lions at Chicago Bears' }] };
Teams.follow('nfl:det', true);
const g = Teams.games();
const lionsGames = g.filter(x => x.team.id === 'nfl:det');
ok('guide game on now (nicknames with NFL in the title)', lionsGames.some(x => x.c === espn && x.p.s <= NOW));
ok('next game block counts at its start, not as on now', lionsGames.some(x => x.c === lions && x.p.s > NOW + 2 * H), JSON.stringify(lionsGames.map(x => [x.c.n, x.p.s - NOW])));
ok('games past the window left out', !lionsGames.some(x => x.p.s > NOW + 6 * H));
Teams.dirty();
list = Teams.list().map(c => c.n);
ok('on-now games first, team channels after', list[0] === 'ESPN' || /WPG VS CAR/.test(list[0]), list.join(' / '));
ok('the team channel showing its next game is in once', list.filter(x => x === 'NFL | DETROIT LIONS').length === 1, list.join(' / '));
ok('live games at the top, the next ones at the bottom', list[list.length - 1] === 'NFL | DETROIT LIONS', list.join(' / '));
// Not games: a placeholder, a team show with one team named.
const hbo = chans.find(c => c.n === 'HBO');
const tig = ch('MLB | DETROIT TIGERS', 'g1'); chans.push(tig);
progs[tig.k] = [{ s: NOW - H, e: NOW + 5 * H, t: 'Future Events for Detroit Tigers not found yet' }];
progs[hbo.k] = [{ s: NOW - H, e: NOW + H, t: 'Inside the Detroit Lions' }];
Teams.follow('mlb:det', true); Teams.dirty();
list = Teams.list().map(c => c.n);
ok('"not found yet" is no game', list.indexOf('MLB | DETROIT TIGERS') < 0, list.join(' / '));
ok('a show about one team is no game', list.indexOf('HBO') < 0, list.join(' / '));
// The game named only in the description, on a sports title.
const fox = ch('FOX 2 Detroit', 'g5'); chans.push(fox);
const foxGame = { s: NOW - H, e: NOW + 2 * H, t: 'NFL Football' }, foxNews = { s: NOW + H, e: NOW + 2 * H, t: 'FOX 2 News' };
progs[fox.k] = [foxGame, foxNews];
descs = [{ key: fox.k, p: foxGame, d: 'Minnesota Vikings at Detroit Lions.  From Ford Field.' }, { key: fox.k, p: foxNews, d: 'The Detroit Lions beat the Minnesota Vikings.' }];
Teams.dirty(); Teams.list();
(async () => {
for (let w = 0; w < 3; w++) { await new Promise(r => setTimeout(r, 20)); Teams.list(); }
Teams.dirty();
list = Teams.list().map(c => c.n);
ok('a game named only in the description', list.indexOf('FOX 2 Detroit') >= 0, list.join(' / '));
ok('the news after it is not one', Teams.games().filter(x => x.c === fox).length === 1);
// From a real TV: the opponent's own channel, a team channel's "Next game" block for tomorrow whose
// description names the game, a postgame show, and a local station in your own group while its provider
// group is hidden.
const vik = tc['nfl:min'][0];
progs[vik.k] = [{ s: NOW - H, e: NOW + 2 * H, t: 'Minnesota Vikings at Detroit Lions' }];
const tomorrow = new Date(NOW + 30 * H), p2 = x => String(x).padStart(2, '0');
const hornets = ch('NBA | CHARLOTTE HORNETS', 'g6'); chans.push(hornets);
const hornNext = { s: NOW - 2 * H, e: NOW + 28 * H, t: 'Next game: Detroit Pistons at Charlotte Hornets at ' + p2(tomorrow.getMonth() + 1) + '/' + p2(tomorrow.getDate()) + '/' + tomorrow.getFullYear() + ' 07:30 PM' };
progs[hornets.k] = [hornNext];
const post = { s: NOW + 2 * H, e: NOW + 3 * H, t: 'Live: NFL on FOX Postgame' };
progs[fox.k].push(post);
const wjbk = ch('US: FOX 2 WJBK Detroit', 'g8'); chans.push(wjbk); groups.push({ id: 'g8', name: 'US Locals' });
const wjbkGame = { s: NOW - H, e: NOW + 2 * H, t: 'Live: NFL Football' };
progs[wjbk.k] = [wjbkGame];
Store.edits.hiddenGroups.g8 = 1;
Library.shownAnywhere = c => !Store.edits.hiddenChannels[c.k] && (!Store.edits.hiddenGroups[c.g] || c === wjbk);   // in "Local channels"
descs = descs.concat([{ key: hornets.k, p: hornNext, d: 'Detroit Pistons at Charlotte Hornets.' }, { key: fox.k, p: post, d: 'Reaction after the Minnesota Vikings and Detroit Lions.' },
  { key: wjbk.k, p: wjbkGame, d: 'The Detroit Lions host the Minnesota Vikings in NFL regular-season play at Ford Field.' }]);
Teams.follow('nba:det', true);
for (let w = 0; w < 3; w++) { await new Promise(r => setTimeout(r, 20)); Teams.dirty(); Teams.list(); }
list = Teams.list().map(c => c.n);
ok('the opponent\'s own channel is left out', list.indexOf('NFL | MINNESOTA VIKINGS') < 0, list.join(' / '));
ok('a "Next game" block for tomorrow is no game now, whatever its description says', list.indexOf('NBA | CHARLOTTE HORNETS') < 0, list.join(' / '));
ok('a postgame show is no game', !Teams.games().some(x => x.p === post));
ok('a local station in your own group, its provider group hidden', list.indexOf('US: FOX 2 WJBK Detroit') >= 0, list.join(' / '));
delete Library.shownAnywhere; delete Store.edits.hiddenGroups.g8;
// The guide arriving after the group was first worked out (TiviBro just started): looked at again.
const late = ch('NFL | CHICAGO BEARS', 'g1'); chans.push(late);
Teams.follow('nfl:chi', true); Teams.list();
progs[late.k] = [{ s: NOW - H, e: NOW + 2 * H, t: 'Green Bay Packers at Chicago Bears' }];
ok('before the guide says so, no Bears game', Teams.list().indexOf(late) < 0);
onUpd.forEach(f => f(null));
ok('the guide loading brings it in at once', onUpd.length === 1 && Teams.list().indexOf(late) >= 0, onUpd.length);
// Hidden channels stay out.
Store.edits.hiddenChannels[espn.k] = 1; Teams.dirty();
ok('hidden channels stay out', Teams.list().indexOf(espn) < 0);
delete Store.edits.hiddenChannels[espn.k];
// Unfollowing takes its reminders.
Store.edits.reminders = [{ k: 'x', s: NOW + H, w: 'team:nfl:det' }, { k: 'y', s: NOW + H, w: 'Bluey' }];
Teams.follow('nfl:det', false);
ok('unfollow removes its reminders', Store.edits.reminders.length === 1 && Store.edits.reminders[0].w === 'Bluey');
Store.settings.teamsGroup = false; Teams.dirty();
ok('group off', Teams.list().length === 0);

// Reminders an earlier TiviBro set for one Pistons game (alpha 83, from the TV): the game at 7 PM on the
// team channel, its "possible Overtime" block, and the same game again on ESPN 2 and a regional channel
// after midnight.  The game at 7 PM is the one kept.
global.Search = { find: () => [] }; global.Log = { info() {}, warn() {} }; global.Remind = { sync() {} };
eval(fs.readFileSync(path.join(__dirname, '../../app/js/watch.js'), 'utf8') + ';global.Watch=Watch;');
const T0 = NOW + 2 * H, w = 'team:nba:det';
Store.edits.reminders = [
  { k: 'kx1', s: T0, e: T0 + 3 * H, t: 'Philadelphia 76ers at Detroit Pistons', w, g: 1 },
  { k: 'kx1', s: T0 + 3 * H, e: T0 + 4 * H, t: 'Philadelphia 76ers at Detroit Pistons possible Overtime', w, g: 1 },
  { k: 'kx2', s: T0 + 7 * H, e: T0 + 9 * H, t: 'NBA Basketball : Philadelphia 76ers at Detroit Pistons', w, g: 1 },
  { k: 'kx3', s: T0 + 8 * H, e: T0 + 9 * H, t: 'Philadelphia 76ers at Detroit Pistons', w, g: 1 },
  { k: 'kx3', s: T0 + 9 * H, e: T0 + 10 * H, t: 'Philadelphia 76ers at Detroit Pistons', w, g: 1 },
  { k: 'kx1', s: T0 + 48 * H, e: T0 + 51 * H, t: 'Philadelphia 76ers at Detroit Pistons', w, g: 1 },
  { k: 'kx9', s: T0 + 3 * H, e: T0 + 4 * H, t: 'Philadelphia 76ers at Detroit Pistons' }
];
Watch.tidy();
const left = Store.edits.reminders.map(r => (r.s - T0) / H + 'h' + (r.w ? '' : ' (yours)')).join(', ');
ok('one reminder per game: the overtime block and the later airings go, the game and the one two days on stay, and one you set yourself is left alone', left === '0h, 3h (yours), 48h', left);

// A real TV (Nov 8): the Lions game twice, "Detroit Lions at Miami Dolphins" on the team's channel and
// "Live: NFL Football" on the local CBS station, both at 1:00.  One reminder: the listing that names the game.
const T1 = NOW + 3 * H, wl = 'team:nfl:det';
Store.edits.reminders = [
  { k: 'cbs', s: T1, e: T1 + 3 * H, t: 'Live: NFL Football', w: wl, g: 1 },
  { k: 'lions', s: T1, e: T1 + 3 * H, t: 'Detroit Lions at Miami Dolphins', w: wl, g: 1 },
  { k: 'pistons', s: T1 + 5 * H, e: T1 + 8 * H, t: 'Los Angeles Lakers at Detroit Pistons', w: 'team:nba:det', g: 1 }
];
Watch.tidy();
const left2 = Store.edits.reminders.map(r => r.t).join(' | ');
ok('one team, two listings of one game at the same time: one reminder, the one that names the game', left2 === 'Detroit Lions at Miami Dolphins | Los Angeles Lakers at Detroit Pistons', left2);

// College football: full names anywhere, school names where it's college football, never nicknames alone.
ok('college: full names in an event channel', ids(Teams.named('SMU Mustangs Virginia Tech Hokies', 'NCAAF 1 | ⬬ NCAA Football', all, true)) === 'ncaaf:smu,ncaaf:vt');
ok('college: schools in a college football title', ids(Teams.named('College Football : Alabama at LSU ᴸᶦᵛᵉ', 'ESPN', all)) === 'ncaaf:ala,ncaaf:lsu');
ok('college: the longest school name', ids(Teams.named('College Football: Michigan State at Michigan', '', all)) === 'ncaaf:mich,ncaaf:msu' && ids(Teams.named('College Football: Miami (OH) at Ohio', '', all)) === 'ncaaf:moh,ncaaf:ohio');
ok('college: schools need college football', ids(Teams.named('Michigan at Ohio State', 'ESPN', all)) === '');
ok('college: not another school with the name in it', ids(Teams.named('College Football: Alabama State at Alabama', '', all)) === 'ncaaf:ala' && ids(Teams.named('College Football: Michigan vs. Central Connecticut', '', all)) === 'ncaaf:mich');
ok('college: not the basketball game', fb(Teams.named('Michigan Wolverines vs Duke Blue Devils', 'NCAAB 3 | ⬬ NCAA Basketball', all, true)) === '' && fb(Teams.named('NCAAM: Michigan Wolverines vs Duke Blue Devils', '', all)) === '');
ok('college: no Kansas in Kansas City', ids(Teams.named('Super Bowl LX: Kansas City Chiefs vs Philadelphia Eagles', '', all)) === 'nfl:kc,nfl:phi');
{
  // Two schools' full names count in the football season, which this check takes on a fixed day in it (it failed on
  // New Year's Day, when the season still ended on December 31, and would fail from February to August).
  const realNow = Date.now;
  Date.now = () => new Date(2026, 9, 17, 12).getTime();
  ok('college: Louisville Cardinals are not Arizona\'s', fb(Teams.named('Louisville Cardinals at Clemson Tigers', 'ACC Network', all)) === 'ncaaf:clem,ncaaf:lou');
  Date.now = () => new Date(2027, 0, 2, 12).getTime();
  ok('college: bowls on January 2 are still the football season', fb(Teams.named('Louisville Cardinals at Clemson Tigers', 'ESPN', all)) === 'ncaaf:clem,ncaaf:lou');
  Date.now = realNow;
}
ok('college: one school against an FCS one is a game', Teams.isGame('College Football: Michigan vs. Central Connecticut', 'BTN') && Teams.matchup('College Football: Michigan vs. Central Connecticut', 'BTN') === 'ncaaf:mich');
ok('college: shows are no games', !Teams.isGame('College Football Live', 'ESPN') && !Teams.isGame('College GameDay', 'ESPN') && !Teams.isGame('College Football Scoreboard', 'CBSSN'));

// College basketball: the same schools and the Division I ones without FBS football, in its own season.
{
  const nb = Teams.inLeague ? Teams.inLeague('ncaab') : all.filter(x => x.league === 'ncaab');
  const ab = {}; nb.forEach(x => { ab[x.abbr] = (ab[x.abbr] || 0) + 1; });
  ok('college basketball: one abbreviation per school', !Object.keys(ab).some(k => ab[k] > 1), Object.keys(ab).filter(k => ab[k] > 1).join());
  ok('college basketball: schools in a basketball title', bb(Teams.named('NCAAB: Purdue at Michigan State', '', all)) === 'ncaab:msu,ncaab:pur' && fb(Teams.named('NCAAB: Purdue at Michigan State', '', all)) === '');
  ok('college basketball: schools without FBS football', bb(Teams.named('Gonzaga Bulldogs vs Saint Mary\'s Gaels', 'NCAAB 4', all, true)) === 'ncaab:gonz,ncaab:smc');
  ok('college basketball: Penn and Penn State apart', bb(Teams.named('College Basketball: Penn State at Penn', '', all)) === 'ncaab:penn,ncaab:psu');
  ok('college basketball: not the women\'s game', bb(Teams.named('NCAAW: Michigan State Spartans vs Purdue Boilermakers', '', all)) === '' && bb(Teams.named('Michigan State Spartans vs Purdue Boilermakers', 'NCAA Women\'s Basketball', all)) === '');
  ok('college basketball: not the hockey game', bb(Teams.named('Michigan State Spartans vs Michigan Wolverines', 'Big Ten Hockey', all)) === '');
  ok('college basketball: a game is a game of its league', Teams.isGame('NCAAB: Purdue at Michigan State', '', 'ncaab') && !Teams.isGame('NCAAB: Purdue at Michigan State', '', 'ncaaf'));
}

// From a real TV (a Friday in November): "Purdue Boilermakers vs Michigan State Spartans" on a FOX ONE channel was
// basketball.  A school plays football once a week, so with its football game this week elsewhere, it's left out.
const foxOne = ch('FOX ONE 15', 'g5'), btn = ch('BTN', 'g5'); chans.push(foxOne, btn);
progs[foxOne.k] = [{ s: NOW + H, e: NOW + 3 * H, t: 'Purdue Boilermakers vs Michigan State Spartans' }];
progs[btn.k] = [{ s: NOW + 50 * H, e: NOW + 53 * H, t: 'College Football: Michigan State at Washington' }];
['nhl:wpg', 'nfl:det', 'mlb:det'].forEach(id => Teams.follow(id, false));
Teams.follow('ncaaf:msu', true); Teams.dirty();
const msu = Teams.games().filter(x => x.team.id === 'ncaaf:msu').map(x => x.c.n);
ok('college: a school\'s other game, with football its football game this week elsewhere, is left out', msu.indexOf('FOX ONE 15') < 0, msu.join(' / '));
const msuWeek = Teams.games(7 * 24 * H, true).filter(x => x.team.id === 'ncaaf:msu').map(x => x.p.t);
ok('college: and the football game is kept', msuWeek.some(t => /Michigan State at Washington/.test(t)) && !msuWeek.some(t => /Purdue/.test(t)), msuWeek.join(' / '));
// Without that football game, a weekday game is still out when the school's other one this week is on a Saturday.
const sat = new Date(NOW + H); sat.setDate(sat.getDate() + ((6 - sat.getDay() + 7) % 7 || 7)); sat.setHours(15, 30, 0, 0);
progs[btn.k] = [{ s: +sat, e: +sat + 3 * H, t: 'Michigan State Spartans at Washington Huskies' }];
Teams.dirty();
// Only for a weekday game (Monday to Friday): on a Sunday the next Saturday is more than six days on, outside "this week".
if (new Date(NOW + H).getDay() >= 1 && new Date(NOW + H).getDay() <= 5) {
  const msu2 = Teams.games().filter(x => x.team.id === 'ncaaf:msu').map(x => x.c.n);
  ok('college: a weekday game, with the school on a Saturday this week too, is left out', msu2.indexOf('FOX ONE 15') < 0, msu2.join(' / '));
}
progs[btn.k] = []; Teams.dirty();
const msu3 = Teams.games().filter(x => x.team.id === 'ncaaf:msu').map(x => x.c.n);
const d1 = new Date(NOW + H), inSeason = d1.getMonth() >= 8 || (d1.getMonth() === 7 && d1.getDate() >= 15);
if (inSeason) ok('college: alone, two FBS schools in season still count', msu3.indexOf('FOX ONE 15') >= 0, msu3.join(' / '));

// The same Friday game, for Michigan State basketball: it's that game, and the football one isn't.
progs[btn.k] = [{ s: NOW + 50 * H, e: NOW + 53 * H, t: 'College Football: Michigan State at Washington' }];
Teams.follow('ncaaf:msu', false); Teams.follow('ncaab:msu', true); Teams.dirty();
const hoops = Teams.games(7 * 24 * H, true).filter(x => x.team.id === 'ncaab:msu').map(x => x.p.t);
ok('college basketball: the Friday game is basketball, the football game isn\'t', hoops.some(t => /Purdue/.test(t)) && !hoops.some(t => /Washington/.test(t)), hoops.join(' / '));
// A game listed bare and again with its sport at the same time: that sport.
const sat2 = new Date(NOW + H); sat2.setDate(sat2.getDate() + ((6 - sat2.getDay() + 7) % 7 || 7)); sat2.setHours(15, 30, 0, 0);
progs[foxOne.k] = [{ s: +sat2 - 5 * 60e3, e: +sat2 + 3 * H, t: 'Oregon Ducks Michigan State Spartans' }];
progs[btn.k] = [{ s: +sat2, e: +sat2 + 3 * H, t: 'NCAAF: College Football: Michigan State at Oregon' }];
Teams.dirty();
const hoops2 = Teams.games(7 * 24 * H, true).filter(x => x.team.id === 'ncaab:msu').map(x => x.p.t);
ok('college basketball: a bare listing of the football game is left out', !hoops2.some(t => /Oregon/.test(t)), hoops2.join(' / '));
Teams.follow('ncaab:msu', false);

// Reminders: three channels with one game, one of them an hour out: the time two of them give wins.
{
  const fa = ch('FOX 13 Seattle', 'g5'), fb2 = ch('NFL Network', 'g5'), fc = ch('CBS Sports HQ', 'g5'); chans.push(fa, fb2, fc);
  const t1 = NOW + 2 * H, t2 = NOW + 3 * H;
  progs[fa.k] = [{ s: t1, e: t1 + 3 * H, t: 'Denver Broncos at Las Vegas Raiders' }];
  progs[fb2.k] = [{ s: t2, e: t2 + 3 * H, t: 'Denver Broncos at Las Vegas Raiders' }];
  progs[fc.k] = [{ s: t2 + 5 * 60e3, e: t2 + 3 * H, t: 'NFL Football: Broncos at Raiders' }];
  Teams.follow('nfl:den', true); Teams.dirty();
  let g1 = Teams.games(6 * H, true).filter(x => x.team.id === 'nfl:den');
  ok('reminders: the start most channels agree on wins over an odd one out', g1.length === 1 && Math.abs(g1[0].p.s - t2) <= 5 * 60e3, JSON.stringify(g1.map(x => [x.c.n, (x.p.s - NOW) / H])));
  // Two against two: a tie keeps the earliest, so it's never missed.
  const fd = ch('FOX 10 Phoenix', 'g5'); chans.push(fd);
  progs[fd.k] = [{ s: t1, e: t1 + 3 * H, t: 'Denver Broncos at Las Vegas Raiders' }];
  Teams.dirty();
  g1 = Teams.games(6 * H, true).filter(x => x.team.id === 'nfl:den');
  ok('reminders: a tie keeps the earliest', g1.length === 1 && g1[0].p.s === t1, JSON.stringify(g1.map(x => [x.c.n, (x.p.s - NOW) / H])));
  Teams.follow('nfl:den', false);
  [fa, fb2, fc, fd].forEach(c => { delete progs[c.k]; });
}

// A reminder whose channel was given to another game (issue: an event channel slot the provider reused):
// moved to where the game is now, or gone when it's nowhere.
{
  const slot = ch('NBA 07', 'g6'), slot2 = ch('NBA 09', 'g6'); chans.push(slot, slot2);
  Epg.request = (c) => progs[c.k] || null;
  const t = NOW + 4 * H, g = 'Detroit Pistons at Washington Wizards';
  progs[slot.k] = [{ s: t, e: t + 3 * H, t: g }];
  Teams.follow('nba:det', true); Teams.dirty();
  const r = { k: slot.k, s: t, e: t + 3 * H, t: g, w: 'team:nba:det' };
  ok('reminders: still on its channel, nothing to do', Teams.recheck(r) === null);
  progs[slot.k] = [{ s: t, e: t + 3 * H, t: 'Boston Celtics at Miami Heat' }];
  progs[slot2.k] = [{ s: t + 30 * 60e3, e: t + 3 * H, t: g }];
  Teams.dirty();
  const x = Teams.recheck(r);
  ok('reminders: its channel lists another game now, so it moves to where the game is', x && x.c === slot2 && x.p.s === t + 30 * 60e3, JSON.stringify(x && { c: x.c && x.c.n, s: x.p && x.p.s - t, gone: x.gone }));
  progs[slot2.k] = [{ s: t, e: t + 3 * H, t: 'Utah Jazz at Denver Nuggets' }];
  Teams.dirty();
  const y = Teams.recheck(r);
  ok('reminders: nowhere in the guide any more: gone, with what the channel lists', y && y.gone && /Celtics/.test(y.now || ''), JSON.stringify(y));
  // The game still listed there, but as a replay (the provider's previously-shown flag): not the game, so it goes.
  progs[slot.k] = [{ s: t, e: t + 3 * H, t: g, rp: 1 }];
  Teams.dirty();
  const rp = Teams.recheck(r);
  ok('reminders: listed there as a replay: gone, and says so', rp && rp.gone && rp.replay, JSON.stringify(rp));
  // An event channel gone Offline: its guide read, and empty.
  progs[slot.k] = [];
  Teams.dirty();
  const off = Teams.recheck(r);
  ok('reminders: its channel\'s guide is read and empty: gone', off && off.gone, JSON.stringify(off));
  // Set when the listing named only the league ("NBA Basketball", the team in its description): a fuller guide now
  // names the game, flagged as a replay.  Looked at by what the listing names: gone.
  progs[slot.k] = [{ s: t, e: t + 3 * H, t: 'NBA: ' + g, rp: 1 }];
  Teams.dirty();
  const lo = Teams.recheck(Object.assign({}, r, { t: 'NBA Basketball' }));
  ok('reminders: titled with the league only, its listing now a replay of the game: gone', lo && lo.gone && lo.replay, JSON.stringify(lo));
  // Its guide not read yet: left alone.
  delete progs[slot.k];
  ok('reminders: its channel\'s guide not read yet: left alone', Teams.recheck(r) === null);
  Teams.follow('nba:det', false);
  [slot, slot2].forEach(c => { delete progs[c.k]; });
  delete Epg.request;
}

// One game on several channels reads the same in My teams (a real guide, Nov 14: Michigan at Oregon on three
// channels, two ways round and at 3:25 and 3:30).
{
  const a = ch('NCAAF 01: Michigan Wolverines vs Oregon Ducks @ ' + hm(NOW + 4 * H), 'g8'), b = ch('FOX ONE 12', 'g8'), c3 = ch('BTN', 'g8');
  groups.push({ id: 'g8', name: 'USA NCAAF' });
  chans.push(a, b, c3);
  const t = NOW + 4 * H, t5 = t - 5 * 60e3;
  progs[b.k] = [{ s: t5, e: t5 + 3 * H, t: 'NCAAF: Oregon Ducks Michigan Wolverines' }];
  progs[c3.k] = [{ s: t, e: t + 3 * H, t: 'NCAAF: College Football: Michigan at Oregon' }];
  // A team channel whose guide only says "Next game: …" (a real TV, Nov 14).
  const tc = ch('NCAAF | MICHIGAN WOLVERINES', 'g8'); chans.push(tc);
  const d = new Date(NOW + 4 * H), mdy = String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0') + '/' + d.getFullYear();
  const hh = d.getHours() % 12 || 12, ap = d.getHours() < 12 ? 'AM' : 'PM', mm = String(d.getMinutes()).padStart(2, '0');
  progs[tc.k] = [{ s: NOW - 2 * H, e: NOW + 10 * H, t: 'Next game: NCAAF: College Football: Michigan at Oregon at ' + mdy + ' ' + String(hh).padStart(2, '0') + ':' + mm + ' ' + ap }];
  const wasGroup = Store.settings.teamsGroup; Store.settings.teamsGroup = true;
  Teams.follow('ncaaf:mich', true); Teams.dirty();
  const inList = Teams.list();
  ok('my teams: every channel with the game keeps its row', [a, b, c3].every(x => inList.indexOf(x) >= 0), inList.map(x => x.n).join(' | '));
  const want = 'Michigan Wolverines at Oregon Ducks';
  const shown = (x, l) => Teams.uniform(x, l).filter(p => !p.up && !p.ended);
  const ga = shown(a, Events.programmes(Events.of(a))), gb = shown(b, progs[b.k]), gc = shown(c3, progs[c3.k]);
  ok('my teams: one title on every channel, visitors first (the "at" title decides)', ga[0].t === want && gb[0].t === want && gc[0].t === want, [ga[0].t, gb[0].t, gc[0].t].join(' | '));
  ok('my teams: an event channel\'s game at the time most channels give', Math.abs(ga[0].s - t) < 60e3, (ga[0].s - t) / 60e3);
  ok('my teams: a real programme keeps its own times', gb[0].s === t5 && gc[0].s === t);
  const up = Teams.uniform(a, Events.programmes(Events.of(a))).filter(p => p.up)[0];
  ok('my teams: "Starts …" says the same', up && up.t === 'Starts ' + Events.when(ga[0].s) + ': ' + want && up.e === ga[0].s && Events.when(ga[0].s) === Events.when(t), up && up.t);
  const desc = progs[b.k][0]; desc.d = 'later';
  const tl = Teams.uniform(tc, Events.games(progs[tc.k]));
  ok('my teams: a team channel\'s "Next game …" says the same, as "Starts …" like the others', tl.some(p => p.up && /^Starts /.test(p.t) && p.t.indexOf(want) > 0) && tl.some(p => p.ev && p.t === want), JSON.stringify(tl.map(p => p.t)));
  const raw = Teams.games().find(g => g.c === b);
  ok('my teams: the game\'s title for blocks made elsewhere (a sports network\'s), at that channel\'s own time', raw && Teams.gameTitle(b, raw.p).t === want && Teams.gameTitle(b, raw.p).s === t5, raw && JSON.stringify(Teams.gameTitle(b, raw.p)));
  ok('my teams: descriptions loaded later still show', Teams.uniform(b, progs[b.k])[0].d === 'later');
  progs[c3.k] = [{ s: t, e: t + 3 * H, t: 'NCAAF: Michigan Wolverines vs Oregon Ducks' }]; delete progs[tc.k];
  Teams.dirty(); Teams.list();
  ok('my teams: no title says who is home: the order most use, with vs', Teams.uniform(c3, progs[c3.k])[0].t === 'Michigan Wolverines vs Oregon Ducks', Teams.uniform(c3, progs[c3.k])[0].t);
  ok('my teams: other channels are left alone', Teams.uniform(chans[0], [{ s: t, e: t + H, t: 'News' }])[0].t === 'News');
  Teams.follow('ncaaf:mich', false); Store.settings.teamsGroup = wasGroup; Teams.dirty();
  [a, b, c3, tc].forEach(x => { delete progs[x.k]; chans.splice(chans.indexOf(x), 1); });
}

// No game at midnight: an overnight listing ESPN can't vouch for is a replay; a game ESPN has only the day of (tbd) keeps the guide's time.
{
  const at = (h) => { const d = new Date(); d.setHours(h, 0, 0, 0); return d.getTime(); };
  ok('overnight: midnight to 5 AM', Teams._overnight(at(0)) && Teams._overnight(at(4)) && !Teams._overnight(at(5)) && !Teams._overnight(at(20)));
  ok('a North American league\'s game until 9 AM is a replay (FOX Sports 1\'s 7 AM "College Football"); cricket keeps 5 AM', Teams._overnight(at(7), { league: 'ncaaf' }) && !Teams._overnight(at(9), { league: 'ncaaf' }) && !Teams._overnight(at(7), { league: 'cricket' }) && Teams._overnight(at(4), { league: 'cricket' }));
  const team = { id: 'ncaaf:mich', league: 'ncaaf' };
  ok('a game ESPN has only the day of: the guide\'s time stands', Teams._espnSays(team, at(1), { 'ncaaf:mich': [{ s: at(0), tbd: true }] }) === true && Teams._espnSays(team, at(1), { 'ncaaf:mich': [{ s: at(0) }] }) !== true);
}
// ---- Soccer (discussion #581): Europe's clubs and the national teams, by ESPN's id ----
{
  const so = (s, c) => ids(Teams.named(s, c || '', all).filter(x => x.league === 'soccer' || x.league === 'nations'));
  const ars = 'soccer:359', che = 'soccer:363', rma = Teams.all().find(x => x.name === 'Real Madrid').id, bar = Teams.all().find(x => x.name === 'Barcelona').id;
  const eng = Teams.all().find(x => x.league === 'nations' && x.name === 'England').id, engW = Teams.all().find(x => x.league === 'nations' && x.name === 'England Women').id;
  const ger = Teams.all().find(x => x.league === 'nations' && x.name === 'Germany').id;
  ok('soccer: Arsenal is ESPN\'s 359', Teams.team(ars) && Teams.team(ars).name === 'Arsenal');
  ok('soccer: two clubs', so('Arsenal v Chelsea') === [ars, che].sort().join(','), so('Arsenal v Chelsea'));
  ok('soccer: across leagues (Champions League)', so('Arsenal - Real Madrid') === [ars, rma].sort().join(','), so('Arsenal - Real Madrid'));
  ok('soccer: one club with its competition', so('Premier League: Arsenal') === ars, so('Premier League: Arsenal'));
  ok('soccer: one club alone is nothing (Arsenal the documentary)', so('Arsenal: A Season') === '');
  ok('soccer: a full name alone is nothing either', so('Manchester United: The Treble') === '');
  // Event channels use both the broadcast and ESPN codes for the Manchester clubs.
  const united = 'soccer:360', city = 'soccer:382', bayern = 'soccer:132';
  const event = (title, ctx) => ids(Teams.named(title, ctx || '', all, true));
  ok('EPL: MUN is Manchester United, not Bayern', event('EPL: ARS v MUN') === [ars, united].join(','));
  ok('the league in the channel settles both Manchester codes', event('MCI vs. MUN', 'Premier League') === [united, city].join(','));
  ok('the ESPN codes still work', event('EPL: MAN @ MNC') === [united, city].join(','));
  ok('Bundesliga: MUN is Bayern', event('Bundesliga: MUN v DOR') === 'soccer:124,' + bayern);
  ok('BRE means Brentford in the Premier League', event('BRE v ARS', 'EPL') === 'soccer:337,' + ars);
  ok('BRE means Brest in Ligue 1', event('BRE v PSG', 'Ligue 1') === 'soccer:160,soccer:6997');
  ok('Serie A: only Parma and Monza, not Paris, Monaco or Paraguay', event('Serie A: PAR v MON') === 'soccer:115,soccer:4007');
  ok('a European cup does not settle MUN', event('UCL: ARS v MUN') === ars && !Teams.isGame('UCL: ARS v MUN'));
  ok('a European cup still allows clubs from different leagues', event('UCL: ARS v RMA', 'Premier League') === [ars, rma].sort().join(','));
  ok('ESP is Espanyol in a club cup and Spain at the World Cup', event('Champions League: ARS v ESP') === [ars, 'soccer:88'].sort().join(',') &&
    event('World Cup: ESP v FRA') === so('World Cup: Spain v France'));
  ok('no club codes without a soccer word, outside the fixture or in ordinary guide titles',
    event('ARS v MUN') === '' && event('EPL: ARS v MCI (MUN)') === [ars, city].join(',') && so('EPL: ARS v MUN') === '');
  ok('club codes keep the filters for other sports, youth sides and highlights',
    !Teams.isGame('EPL: MCI v MUN', 'Basketball') && !Teams.isGame('EPL U21: MCI v MUN') && !Teams.isGame('EPL Highlights: MCI v MUN'));
  const channel = ch('EPL 01: MUN v ARS @ ' + hm(NOW + H), 'g5');
  const wasGroup = Store.settings.teamsGroup; Store.settings.teamsGroup = true;
  chans.push(channel);
  Teams.follow(united, true); Teams.follow(bayern, true);
  const fixtures = Teams.games().filter(g => g.c === channel);
  ok('the Premier League event appears for United only', fixtures.length === 1 && fixtures[0].team.id === united);
  Teams.list();
  ok('the guide keeps United first', fixtures.length && Teams.gameTitle(channel, fixtures[0].p).t === 'Manchester United vs Arsenal');
  Teams.follow(united, false); Teams.follow(bayern, false); chans.pop(); Store.settings.teamsGroup = wasGroup; Teams.dirty();
  ok('soccer: a European guide\'s words', so('DIRECTO Jornada 16: Espanyol - Celta') !== '' && /,/.test(so('DIRECTO Jornada 16: Espanyol - Celta')), so('DIRECTO Jornada 16: Espanyol - Celta'));
  ok('soccer: German names and accents', so('Fußball: FC Bayern München gegen Borussia Dortmund').split(',').length === 2, so('Fußball: FC Bayern München gegen Borussia Dortmund'));
  ok('soccer: not EuroLeague basketball', so('Real Madrid vs Barcelona', 'EuroLeague Basketball') === '' && so('Real Madrid - Barcelona') === [rma, bar].sort().join(','), so('Real Madrid vs Barcelona', 'EuroLeague Basketball'));
  ok('soccer: not a women\'s match or a youth side', so('Arsenal Women v Chelsea Women') === '' && so('Arsenal U21 v Chelsea U21') === '' && so('Real Madrid Castilla v Barcelona Atletic') === '');
  ok('soccer: "Inter Milan" isn\'t AC Milan', !so('Serie A: Inter Milan v Juventus').includes(Teams.all().find(x => x.name === 'AC Milan').id), so('Serie A: Inter Milan v Juventus'));
  ok('nations: a football word and two sides', so('International Friendly: England v Germany') === [eng, ger].sort().join(','), so('International Friendly: England v Germany'));
  ok('nations: not rugby or cricket', so('Six Nations: England v Wales') === '' && so('England v Germany', 'Rugby Union') === '' && so('England v Germany') === '');
  ok('nations: a women\'s match is the women\'s side', so('Women\'s Friendly: England Women v Germany Women').split(',').indexOf(engW) >= 0 && so('Women\'s Friendly: England Women v Germany Women').split(',').indexOf(eng) < 0, so('Women\'s Friendly: England Women v Germany Women'));
  ok('nations: Northern Ireland isn\'t Ireland', so('World Cup Qualifier: Northern Ireland v Wales').split(',').length === 2 && so('World Cup Qualifier: Northern Ireland v Wales').indexOf(Teams.all().find(x => x.name === 'Republic of Ireland').id) < 0, so('World Cup Qualifier: Northern Ireland v Wales'));
  for (const [a, b] of [['Guinea-Bissau', 'Guinea'], ['Congo DR', 'Congo'], ['Guinea-Bissau', 'Nigeria'], ['Congo DR', 'Nigeria'], ['Guinea-Bissau', 'Equatorial Guinea']]) {
    const expected = [a, b].map(name => all.find(x => x.league === 'nations' && x.name === name).id).sort().join(',');
    for (const title of [`AFCON: ${a} v ${b}`, `AFCON: ${b} v ${a}`]) {
      const actual = so(title);
      ok('nations: only the two sides in ' + title, actual === expected, actual);
    }
  }
  ok('soccer: the clubs by league, the nations by region', Teams.inGroup('soccer', 'epl').length === 20 && Teams.inGroup('nations', 'uefa').length > 50 && Teams.inGroup('nations', 'w').length > 50);
  ok('soccer: where a team plays', Teams.placeOf(Teams.team(ars)) === 'Premier League' && Teams.placeOf(Teams.team(engW)) === 'Women\'s national team');
  ok('soccer: ESPN\'s id finds the club', Teams.byEid('soccer', '359') === Teams.team(ars) && Teams.byEid('nations', '448') === Teams.team(eng));
  // A cup tie on Wednesday isn't ruled out by Saturday's league game (several competitions, Sports reads only some).
  const sat = Date.now() + 2 * 86400e3;
  ok('soccer: ESPN\'s league game doesn\'t rule out a cup tie', Teams._espnSays(Teams.team(ars), Date.now(), { [ars]: [{ s: sat }] }) === true);
  ok('...but an NFL team\'s other day does', Teams._espnSays(Teams.team('nfl:det'), Date.now(), { 'nfl:det': [{ s: sat }] }) === false);
}

console.log((fail ? fail + ' of ' : 'all ') + n + ' teams checks ' + (fail ? 'failed' : 'passed'));
process.exit(fail ? 1 : 0);
})();

