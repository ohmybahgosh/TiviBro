/* One converter at a time (issue #435): a new conversion starts once the last one's ffmpeg has exited, or after a
   moment with it killed outright.
     node tests/unit/convert-wait.test.js */
'use strict';
const cp = require('child_process'), C = require('../../service/convert.js');
let fail = 0;
const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fail++; };

C._afterExit([null, undefined], 1000, () => ok('nothing running: at once', true));
const a = cp.spawn('sleep', ['5']), t0 = Date.now();
setTimeout(() => a.kill('SIGTERM'), 200);
C._afterExit([a], 3000, () => {
  ok('waits for the one closing', Date.now() - t0 >= 180 && Date.now() - t0 < 2000);
  // One that ignores SIGTERM: killed outright after the wait.
  const b = cp.spawn('sh', ['-c', 'trap "" TERM; sleep 5']), t1 = Date.now();
  setTimeout(() => b.kill('SIGTERM'), 100);
  C._afterExit([b], 600, () => {
    ok('gives up after the wait', Date.now() - t1 >= 550 && Date.now() - t1 < 1500);
    b.on('exit', (code, sig) => { ok('and kills it', sig === 'SIGKILL'); if (fail) process.exit(1); console.log('\nconvert wait: all passed'); });
  });
});
