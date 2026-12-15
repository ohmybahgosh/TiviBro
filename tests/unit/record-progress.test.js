// Convert to MP4's percentage for a download (service/record.js): ffmpeg reads the file itself, so its progress lines
// (-progress on stderr) against the length the probe read give the percentage (it said 0% until it finished).
'use strict';
const path = require('path');
const R = require(path.join(__dirname, '../../service/record.js'));
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };
ok('a length from ffmpeg\'s description', Math.abs(R._dur('  Duration: 01:52:33.12, start: 0.000') - 6753.12) < 0.01);
ok('no length: 0', R._dur('Input #0, matroska') === 0);
const file = R._convArgs({ title: 'Heat' }, '/d/.Heat.part.mp4', false, '', false, '/d/Heat.mkv', '', 1);
ok('a download asks ffmpeg for its progress', file.indexOf('-progress') >= 0 && file[file.indexOf('-progress') + 1] === 'pipe:2' && file.indexOf('-nostats') >= 0, file.slice(0, 10));
const piped = R._convArgs({ title: 'Rec' }, '/d/.Rec.part.mp4', false, '', false, '', '', 1);
ok('a recording\'s parts (piped in) count bytes instead', piped.indexOf('-progress') < 0);
console.log(fail ? fail + ' failures' : 'all convert progress checks passed');
process.exit(fail ? 1 : 0);
