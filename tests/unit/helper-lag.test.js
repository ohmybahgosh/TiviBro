// What held the helper up (service/lag.js, issue #172): a late timer is logged with how long and what the helper
// was doing; 20 s or more as an error (kept for the next report); on time, nothing.
'use strict';
const Lag = require('../../service/lag');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x) : '')); if (!c) fails++; };

let clock = 1000, logs = [];
const l = Lag.create({ timer: false, now: () => clock, log: (o) => logs.push(o), doing: () => ({ requests: 2, guide: [{ k: 'main', phase: 'download', mb: 120 }] }) });
clock += 1000; l.tick();
clock += 1500; l.tick();
ok('on time (or a little late): nothing logged', logs.length === 0, logs);
clock += 6000; l.tick();
ok('5 s late: a warning with how long and what it was doing', logs.length === 1 && logs[0].lv === 'warn' && logs[0].held === '5 s' && logs[0].doing.guide[0].phase === 'download', logs);
clock += 31000; l.tick();
ok('30 s late: an error, with the reason in e (kept in helper-errors.json)', logs.length === 2 && logs[1].lv === 'error' && /held up 30 s/.test(logs[1].e) && /download/.test(logs[1].e), logs[1]);
const bad = Lag.create({ timer: false, now: () => clock, log: (o) => logs.push(o), doing: () => { throw new Error('boom'); } });
clock += 10000; bad.tick();
ok('what it was doing failing to say is logged, not thrown', logs[2] && logs[2].doing.error === 'boom', logs[2]);
// The TV's clock being set as it starts (1970, then today): not the helper held up.
const jump = [];
let c2 = 5000;
const lj = Lag.create({ timer: false, now: () => c2, log: (o) => jump.push(o), doing: () => ({}) });
c2 = Date.UTC(2026, 11, 15); lj.tick();
c2 += 1000; lj.tick();
ok('the clock set from 1970 to today: nothing logged', jump.length === 0, jump);
c2 += 8 * 3600e3; lj.tick();
ok('a jump of hours (the clock changed, or the TV slept): nothing logged', jump.length === 0, jump);
// The helper before's box read while the TV's clock still says 1970: no "-124514938 s ago".
{
  const fs = require('fs'), os = require('os'), path = require('path');
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lagbox-')), 'box.json'), seen = [];
  fs.writeFileSync(f, JSON.stringify({ open: true, at: Date.UTC(2026, 11, 15), shots: [{ t: Date.UTC(2026, 11, 15), rssMB: 10 }] }));
  const bb = Lag.blackbox({ file: f, now: () => 5000, doing: () => ({}), log: (o) => seen.push(o), every: 1e9 });
  bb.stop && bb.stop();
  ok('a box read before the clock is set says so, with no negative seconds', seen[0] && /clock was not set/.test(seen[0].e) && !/-\d+ s ago/.test(seen[0].e), seen[0] && seen[0].e.slice(0, 160));
}
ok('memory in MB', typeof Lag.mem().heapMB === 'number' && typeof Lag.mem().rssMB === 'number', Lag.mem());

console.log(fails ? fails + ' failures' : 'all helper lag tests passed');
process.exit(fails ? 1 : 0);
