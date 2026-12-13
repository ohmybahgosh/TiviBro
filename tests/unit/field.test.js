/* The field (sports.js situation, field.js): ESPN's situation read for a football game being played, and where the
   field puts the ball, the line to gain and the arrow.  The situations are as ESPN sent them for live NFL games. */
const fs = require('fs'), path = require('path');
global.window = global;
let fail = 0;
const ok = (name, c, x) => { if (!c) { fail++; console.log('FAIL ' + name + (x !== undefined ? '  ' + JSON.stringify(x) : '')); } else console.log('PASS ' + name); };

// A minimal DOM: elements with a class, text, style and children, enough for field.js to build its pieces.
function El(tag) { this.tag = tag; this.className = ''; this.textContent = ''; this.style = {}; this.children = []; }
El.prototype.appendChild = function (c) { this.children.push(c); return c; };
El.prototype.all = function (cls) { let out = []; this.children.forEach(c => { if ((' ' + c.className + ' ').indexOf(' ' + cls + ' ') >= 0) out.push(c); out = out.concat(c.all(cls)); }); return out; };
global.U = { el: (tag, cls, text) => { const e = new El(tag); e.className = cls || ''; if (text != null) e.textContent = text; return e; }, hhmm: () => '' };
global.Store = { playlist: { events: {} }, settings: { myTeams: [] }, edits: { hiddenChannels: {}, hiddenGroups: {}, reminders: [] }, saveSettings() {}, saveEdits() {} };
const Sports = require('../../app/js/sports.js');
const Field = require('../../app/js/field.js');
global.Sports = Sports;

const nfl = Sports.league('nfl'), nba = Sports.league('nba');
const side = (id, abbr, name, ha) => ({ homeAway: ha, score: '7', team: { id, abbreviation: abbr, shortDisplayName: name, displayName: name, color: '0076b6' } });
function live(sit, lg) {
  return Sports._game(lg || nfl, { id: '1', date: new Date().toISOString(), status: { type: { state: 'in', shortDetail: '2:00 - 4th' } },
    competitions: [{ competitors: [side('20', 'NYJ', 'Jets', 'home'), side('7', 'DEN', 'Broncos', 'away')], situation: sit }] });
}
const left = (el, cls) => parseFloat((el.all(cls)[0] || { style: {} }).style.left);

// The visitors with the ball near the home team's goal: "1st & Goal at NYJ 4", yardLine 4 (from the home goal).
const g1 = live({ down: 1, yardLine: 4, distance: 4, downDistanceText: '1st & Goal at NYJ 4', shortDownDistanceText: '1st & Goal', possessionText: 'NYJ 4', isRedZone: true, homeTimeouts: 1, awayTimeouts: 3, possession: '7',
  lastPlay: { text: ' Two-Minute Warning', drive: { description: '5 plays, 78 yards, 1:50' } } });
ok('situation read', g1.sit && g1.sit.yl === 4 && g1.sit.poss === 'DEN' && g1.sit.homeBall === false && g1.sit.red, g1.sit);
ok('the last play trimmed, timeouts visitors first', g1.sit.last === 'Two-Minute Warning' && g1.sit.outs.join() === '3,1', g1.sit);
const f1 = Field.el(g1, 'big');
ok('ball 4 yards from the home goal, on the right', Math.abs(left(f1, 'fd-ball') - Field._x(96)) < 0.01, left(f1, 'fd-ball'));
ok('goal to go: the line to gain is the goal line', Math.abs(left(f1, 'fd-gain') - Field._x(100)) < 0.01, left(f1, 'fd-gain'));
ok('the visitors drive right', f1.all('fd-arrow')[0].className.indexOf('right') > 0);
ok('red zone on the home side', f1.all('fd-red')[0].className.indexOf('right') > 0);
ok('end zones named, visitors left', f1.all('fd-ez')[0].children[0].textContent === 'BRONCOS' && f1.all('fd-ez')[1].children[0].textContent === 'JETS');
ok('words', Field.words(g1) === '1st & Goal at NYJ 4  ·  DEN ball' && Field.words(g1, true) === '1st & Goal');

// The home team with the ball in its own half: "1st & 10 at NYJ 30" is yardLine 30, drives left.
const g2 = live({ down: 1, yardLine: 30, distance: 10, downDistanceText: '1st & 10 at NYJ 30', possession: '20' });
const f2 = Field.el(g2, 'mid');
ok('home ball at its 30: 70 yards from the visitors\' goal', Math.abs(left(f2, 'fd-ball') - Field._x(70)) < 0.01, left(f2, 'fd-ball'));
ok('line to gain ten yards to the left', Math.abs(left(f2, 'fd-gain') - Field._x(60)) < 0.01, left(f2, 'fd-gain'));
ok('no red zone out there', !f2.all('fd-red').length);
ok('numbers on the mid size, none on the mini', f2.all('fd-num').length === 18 && !Field.el(g2, 'mini').all('fd-num').length);

// The red zone from where the ball is: ESPN's flag left on at the offence's own 35 doesn't count.
ok('not the red zone at your own 35, whatever ESPN says', live({ yardLine: 35, distance: 10, isRedZone: true, possession: '20' }).sit.red === false);
ok('the home team inside the visitors\' 20 is', live({ yardLine: 85, distance: 10, possession: '20' }).sit.red === true);

// Nothing to draw: no situation, a game not on, another sport, hidden scores.
ok('no situation, no field', Field.el(live(undefined), 'big') === null);
ok('not football, no situation', live({ yardLine: 30 }, nba).sit === null);
const done = Sports._game(nfl, { id: '2', status: { type: { state: 'post', completed: true } }, competitions: [{ competitors: [side('20', 'NYJ', 'Jets', 'home'), side('7', 'DEN', 'Broncos', 'away')], situation: { yardLine: 30 } }] });
ok('a final has none', done.sit === null && Field.el(done, 'big') === null);
Sports.hidden = () => true;
ok('hidden scores hide the field', Field.el(g1, 'big') === null);

// The game as it stood when the picture was live (Sports.asSeen, Field.asWatched): ESPN's answers are kept, and the
// one at least the lag old is shown.
Sports.hidden = () => false;
const now = Date.now(), t0 = now - 120000;
const at = (yl, t) => { const g = live({ down: 1, yardLine: yl, distance: 10, possession: '20' }); Sports._keepSeen([g], t); return g; };
at(20, t0); at(30, now - 60000); const last = at(40, now - 10000);
ok('the answer a minute old', Sports.asSeen(last, 60000, now).sit.yl === 30, Sports.asSeen(last, 60000, now));
ok('nothing that old yet', Sports.asSeen(last, 60000, t0 + 50000) === null);
global.Views = { playing: { k: 'a' } };
global.Player = { liveWindow: () => ({ behind: 0 }) };
ok('another channel\'s game as it is now', Field.asWatched(last, { k: 'b' }) === last);
ok('a fresh-only history: the oldest kept, no field', (() => { const h = live({ yardLine: 10, possession: '20' }); h.id = 'fresh'; Sports._keepSeen([h], Date.now() - 5000); const w = Field.asWatched(h, { k: 'a' }); return w.sit === null && w.teams.length === 2; })());
ok('the channel you watch: an answer at least 75 s old', Field.asWatched(last, { k: 'a' }).sit.yl !== 40);

console.log(fail ? fail + ' failed' : 'all field checks passed');
process.exit(fail ? 1 : 0);
