// Hockey and basketball shots (sports.js readPlays, arena.js): ESPN's game summary read into shots drawn where they
// were taken, a blocked shot kept as the shooter's, free throws (no place on the court) left out, and the game you're
// watching held back to what the picture has shown.
const fs = require('fs'), path = require('path');
global.window = global;
global.Store = { settings: {}, edits: { hiddenChannels: {}, hiddenGroups: {}, reminders: [] }, saveSettings() {}, saveEdits() {} };
let fail = 0;
const ok = (name, c, x) => { if (!c) { fail++; console.log('FAIL ' + name + (x !== undefined ? '  ' + JSON.stringify(x) : '')); } else console.log('PASS ' + name); };
const Sports = require('../../app/js/sports.js');
global.Sports = Sports;
const read = f => JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/' + f), 'utf8'));

// Hockey: Boston at Carolina.
const nhl = read('espn-nhl-summary-plays.json'), hs = Sports._readSummary(nhl, Sports.league('nhl')).plays;
ok('rink: shots read', hs && hs.length > 40, hs && hs.length);
ok('rink: only shots, goals, missed and blocked', hs.every(p => /^(goal|shot|miss)$/.test(p.k)), hs.map(p => p.k));
ok('rink: places on the ice (-100..100, -42.5..42.5)', hs.every(p => Math.abs(p.x) <= 100 && Math.abs(p.y) <= 43));
ok('rink: goals kept', hs.some(p => p.k === 'goal'));
ok('rink: period, clock and words kept', hs.every(p => p.p >= 1 && p.c && p.t));
const blk = hs.find(p => /Lohrei shot blocked by Jordan Staal/.test(p.t));
// ESPN files "Mason Lohrei shot blocked by Jordan Staal" under Carolina (the blocker): Lohrei shot for Boston, away.
ok('rink: a blocked shot is the shooter\'s team\'s', blk && blk.h === false, blk);

// Basketball: makes and misses on the court, free throws left out.
const nba = read('espn-nba-summary-plays.json'), bs = Sports._readSummary(nba, Sports.league('nba')).plays;
ok('court: shots read', bs && bs.length > 30, bs && bs.length);
ok('court: free throws (no place) left out', !bs.some(p => /free throw/i.test(p.t)));
ok('court: places on the court (0..50 across, 0..94 out)', bs.every(p => p.x >= 0 && p.x <= 50 && p.y >= 0 && p.y <= 94));
ok('court: makes and misses, with points', bs.some(p => p.made && p.v >= 2) && bs.some(p => !p.made));
// College basketball: the same places; its free throws come under the basket and are left out too.
const cb = read('espn-ncaab-summary-plays.json'), cs = Sports._readSummary(cb, Sports.league('ncaab')).plays;
ok('college court: shots read', cs && cs.length > 30, cs && cs.length);
ok('college court: free throws left out', !cs.some(p => /free throw/i.test(p.t)));
ok('college court: places on the court', cs.every(p => p.x >= 0 && p.x <= 50 && p.y >= 0 && p.y <= 94));
// Soccer: every shot from the commentary, on the pitch toward the goal attacked.
const epl = read('espn-epl-summary-shots.json'), ss = Sports._readSummary(epl, Sports.league('epl')).plays;
ok('pitch: shots read', ss && ss.length >= 20, ss && ss.length);
ok('pitch: kinds', ss.every(p => /^(goal|on|off|blocked)$/.test(p.k)) && ss.filter(p => p.k === 'goal').length === 5, ss.map(p => p.k).join(','));
ok('pitch: places 0..100, goals near the goal attacked', ss.every(p => p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100) && ss.filter(p => p.k === 'goal').every(p => p.x > 80));
ok('pitch: each shot a team\'s, both teams', ss.some(p => p.h) && ss.some(p => !p.h));
ok('pitch: the minute and words kept', ss.every(p => p.c && p.t));

// Baseball: balls in play and pitches, with the bases and count after each.
const mlb = read('espn-mlb-summary-plays.json'), ms = Sports._readSummary(mlb, Sports.league('mlb')).plays;
const bip = ms.filter(p => p.k !== 'pitch'), pit = ms.filter(p => p.k === 'pitch');
ok('diamond: balls in play read, a home run among them', bip.length > 40 && bip.some(p => p.k === 'hr') && bip.some(p => p.k === 'hit') && bip.some(p => p.k === 'out'), bip.length);
ok('diamond: the double to centre is a hit out in centre field', (() => { const d = bip.find(p => /Antonacci doubled to center/.test(p.t)); return d && d.k === 'hit' && d.x > 110 && d.x < 140 && d.y < 120; })());
ok('diamond: pitches with result, speed and type, at most 300', pit.length > 100 && pit.length <= 300 && pit.every(p => /^(ball|strike|foul|play)$/.test(p.r)) && pit.some(p => p.sp > 80 && p.pt));
ok('diamond: each carries the bases, outs and count after it', ms.every(p => p.st && p.st.on.length === 3 && p.st.outs >= 0 && p.st.outs <= 3 && p.st.b <= 4 && p.st.s <= 3));
ok('diamond: the second base runner after the leadoff double', (() => { const d = bip.find(p => /Antonacci doubled/.test(p.t)); return d.st.on[1] === true && d.st.on[0] === false; })());
ok('no plays for a league without a rink or court', Sports._readSummary(nhl, Sports.league('nfl')).plays === null);

// arena.js: what's drawn for a game.
global.U = { el: () => ({}) };
const Arena = require('../../app/js/arena.js');
const comp = nhl.header.competitions[0].competitors, team = ha => { const c = comp.find(x => x.homeAway === ha); return { abbr: c.team.abbreviation, color: '', alt: '' }; };
const g = { id: nhl.header.id, lg: 'nhl', state: 'in', teams: [team('away'), team('home')] };
// The game's shots, as summary() keeps them.
Sports.plays = () => hs;
ok('a game being played with shots has a rink', Arena.has(g));
ok('a game over has none', !Arena.has(Object.assign({}, g, { state: 'post' })));
ok('a football game has none', !Arena.has(Object.assign({}, g, { lg: 'nfl' })));
const newest = Math.max.apply(null, hs.map(p => p.w));
global.Field = { watchedId: () => g.id, lag: () => Date.now() - newest + 1 };
ok('the game you\'re watching: the newest shot waits for the picture', Arena._shots(g).length === hs.filter(p => p.w < newest).length, Arena._shots(g).length);
global.Field = { watchedId: () => 'other', lag: () => 0 };
ok('another game: every shot', Arena._shots(g).length === hs.length);
ok('a dark team colour gives way on the ice', Arena._onIce({ color: '000000', alt: 'c8102e' }) === '#c8102e' && Arena._onIce({ color: '111111', alt: '' }) === '#8a93a8');
console.log(fail ? fail + ' failures' : 'all arena tests passed');
process.exit(fail ? 1 : 0);
