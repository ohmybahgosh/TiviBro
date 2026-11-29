/* Blu-ray picture subtitles (app/js/pgs.js): a display set built here by hand (frame, palette, one run-length
   coded object) decodes to the right pixels at the right place; an empty set clears; a palette-only set is left
   out; and a set split over two object parts joins up. */
'use strict';
global.atob = (s) => Buffer.from(s, 'base64').toString('latin1');
const Pgs = require('../../app/js/pgs.js');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };
const seg = (type, data) => Buffer.concat([Buffer.from([type, data.length >> 8, data.length & 255]), Buffer.from(data)]);
const u16 = (n) => [n >> 8, n & 255];
const pcs = (objs) => seg(0x16, [...u16(1920), ...u16(1080), 0x10, 0, 1, 0x80, 0, 0, objs.length, ...objs.flatMap((o) => [...u16(o.id), 0, 0, ...u16(o.x), ...u16(o.y)])]);
const pds = seg(0x14, [0, 0, 1, 235, 128, 128, 255, 2, 81, 240, 90, 200]);       // 1: white, 2: red-ish, half see-through
// A 4x2 object: line 1 = two white, a run of two transparent; line 2 = a run of 4 of colour 2.
const pix = [1, 1, 0, 2, 0, 0, 0, 0x84, 2, 0, 0];
const ods = (id, data) => seg(0x15, [...u16(id), 0, 0xC0, 0, 0, data.length + 4, ...u16(4), ...u16(2), ...data]);
const end = seg(0x80, []);
const b64 = (...parts) => Buffer.concat(parts).toString('base64');

let set = Pgs.decode(b64(pcs([{ id: 0, x: 100, y: 900 }]), pds, ods(0, pix), end));
ok('the frame size and the object\'s place', set && set.w === 1920 && set.h === 1080 && set.objects[0].x === 100 && set.objects[0].y === 900 && set.objects[0].w === 4, set && { w: set.w, o: set.objects.map((o) => [o.x, o.y, o.w, o.h]) });
const px = set.objects[0].px, at = (x, y) => Array.from(px.slice((y * 4 + x) * 4, (y * 4 + x) * 4 + 4));
ok('white where the colour is 1, see-through where the run of 0 is', at(0, 0)[0] > 250 && at(0, 0)[3] === 255 && at(2, 0)[3] === 0 && at(3, 0)[3] === 0, [at(0, 0), at(2, 0)]);
ok('the second line is a run of colour 2, half see-through and red', at(0, 1)[3] === 200 && at(3, 1)[3] === 200 && at(0, 1)[0] > at(0, 1)[2], at(0, 1));
ok('a set with no objects clears the screen', Pgs.decode(b64(pcs([]), end)).objects.length === 0);
ok('a set that only changes a palette is left out', Pgs.decode(b64(pcs([{ id: 0, x: 0, y: 0 }]), pds, end)) === null);
// The same pixels in two parts (first, then last).
const first = seg(0x15, [...u16(0), 0, 0x80, 0, 0, pix.length + 4, ...u16(4), ...u16(2), ...pix.slice(0, 4)]);
const last = seg(0x15, [...u16(0), 0, 0x40, ...pix.slice(4)]);
set = Pgs.decode(b64(pcs([{ id: 0, x: 0, y: 0 }]), pds, first, last, end));
ok('an object in two parts joins up', set && set.objects[0].px[(1 * 4 + 3) * 4 + 3] === 200);
ok('tagged lines are told apart', Pgs.is(Pgs.TAG + 'abc') && !Pgs.is('Hello'));
console.log(fail ? fail + ' picture subtitle test(s) failed' : 'all picture subtitle tests passed');
process.exit(fail ? 1 : 0);
