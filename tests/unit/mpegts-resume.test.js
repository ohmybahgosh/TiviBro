// app/vendor/mpegts.js: IOController.pause right after a seek or resume (nothing read yet, the range's end still -1)
// kept 0 as the place to read on from, so the next resume asked for the stream from the start (no Range).  Through
// the sound converter that restarted the conversion at the movie's first time; a 4K Plex movie on a C2 ran dry and
// reconnected every few minutes (Dec 22).  The patched pause keeps the range's start then.
'use strict';
const fs = require('fs'), path = require('path');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + x : '')); if (!c) fail++; };
const src = fs.readFileSync(path.join(__dirname, '../../app/vendor/mpegts.js'), 'utf8');
const m = /e\.prototype\.pause=(function\(\)\{this\.isWorking\(\)&&\([^}]*\)\})/.exec(src);
ok('IOController.pause can be found in the vendor file', !!m);
const pause = m && (0, eval)('(' + m[1] + ')');
function io(range, stash) {
  return { _currentRange: range, _stashUsed: stash || 0, _stashByteStart: 0, _paused: false, _resumeFrom: 0,
    _loader: { abort() {} }, isWorking() { return true; } };
}
let x = io({ from: 625265628, to: -1 }); pause.call(x);
ok('paused before any bytes arrived: reads on from the range\'s start, not 0', x._paused && x._resumeFrom === 625265628, x._resumeFrom);
x = io({ from: 1000, to: 4999 }); pause.call(x);
ok('paused after reading: reads on from the next byte', x._resumeFrom === 5000, x._resumeFrom);
x = io({ from: 0, to: -1 }); pause.call(x);
ok('paused at the very start: from 0 as before', x._resumeFrom === 0, x._resumeFrom);
console.log(fail ? fail + ' failed' : 'all MPEG-TS resume checks passed');
process.exit(fail ? 1 : 0);
