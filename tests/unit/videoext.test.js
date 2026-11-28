/* Which files count as videos in every library (service/videoext.js), and the type each is served as. */
'use strict';
const V = require('../../service/videoext');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + x : '')); if (!c) fail++; };
ok('the usual ones', ['a.mkv', 'b.MP4', 'c.m4v', 'd.mov', 'e.avi', 'f.ts', 'g.m2ts', 'h.webm'].every((f) => V.VIDEO.test(f)));
ok('older rips and recordings too', ['a.mpg', 'b.mpeg', 'c.vob', 'd.wmv', 'e.asf', 'f.flv', 'g.3gp', 'h.mts', 'i.divx', 'j.ogv'].every((f) => V.VIDEO.test(f)));
ok('a DVD\'s menu and title pieces are not films', !V.VIDEO.test('Movie/VIDEO_TS/VIDEO_TS.VOB') && !V.VIDEO.test('VIDEO_TS/VTS_01_1.VOB') && V.VIDEO.test('Old Film (1999).vob'));
ok('not videos', ['a.srt', 'b.nfo', 'c.jpg', 'mkv', 'd.mkv.part', ''].every((f) => !V.VIDEO.test(f)));
ok('served as their own types', V.type('VOB') === 'video/mpeg' && V.type('wmv') === 'video/x-ms-wmv' && V.type('mts') === 'video/mp2t' && V.type('exe') === '');
ok('ext: lower case, or empty', V.ext('A.MKV') === 'mkv' && V.ext('a.txt') === '');
if (fail) { console.log(fail + ' video file test(s) failed'); process.exit(1); }
console.log('all video file tests passed');
