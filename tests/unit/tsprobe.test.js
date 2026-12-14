// service/tsprobe.js: reads a live channel's timing for the log (issue #346), never changing the stream.
'use strict';
const path = require('path');
const { TsProbe, _ts90 } = require(path.join(__dirname, '../../service/tsprobe.js'));
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + x : '')); if (!c) fail++; };

// One 188-byte packet: pid, payload start, continuity counter, payload; flags in an adaptation field when asked.
function pkt(pid, pusi, cc, payload, af) {
  const b = Buffer.alloc(188, 0xff);
  b[0] = 0x47; b[1] = (pusi ? 0x40 : 0) | (pid >> 8); b[2] = pid & 255;
  let p = 4;
  if (af) { b[3] = 0x30 | cc; const al = 183 - payload.length; b[4] = al; b[5] = af; p = 5 + al; }
  else { b[3] = 0x10 | cc; if (payload.length < 184) { b[3] = 0x30 | cc; const al = 183 - payload.length; b[4] = al; if (al) b[5] = 0; p = 5 + al; } }
  payload.copy(b, p);
  return b;
}
// A section (PAT or PMT) behind its pointer field; the CRC is not checked.
function section(body) { return Buffer.concat([Buffer.from([0]), body, Buffer.alloc(4)]); }
function pat() { return section(Buffer.from([0x00, 0xb0, 13, 0, 1, 0xc1, 0, 0, 0, 1, 0xf0, 0x00])); }
function pmt() {
  const es = Buffer.from([0x24, 0xe1, 0x00, 0xf0, 0, 0x0f, 0xe1, 0x01, 0xf0, 0]);
  const len = 9 + es.length + 4;
  return section(Buffer.concat([Buffer.from([0x02, 0xb0, len, 0, 1, 0xc1, 0, 0, 0xe1, 0x00, 0xf0, 0]), es]));
}
// A PES header with a PTS (seconds).
function pes(sec) {
  const v = Math.round(sec * 90000), hi = Math.floor(v / 1073741824), lo = v % 1073741824;
  return Buffer.from([0, 0, 1, 0xe0, 0, 0, 0x80, 0x80, 5, 0x21 | (hi << 1), (lo >> 22) & 255, ((lo >> 14) & 0xfe) | 1, (lo >> 7) & 255, ((lo << 1) & 0xfe) | 1]);
}
// Ten seconds of picture (25 a second) and sound (about 47 a second); `hole` leaves the picture out from 4 s to 5.5 s.
function stream(hole, back) {
  const out = [pkt(0, 1, 0, pat()), pkt(0x1000, 1, 0, pmt())];
  let vc = 0, ac = 0;
  for (let i = 0; i < 250; i++) {
    const t = i / 25 - (back && i >= 150 ? 0.2 : 0);
    if (!(hole && t >= 4 && t < 5.5)) out.push(pkt(0x100, 1, vc++ & 15, pes(t), i % 50 === 0 ? 0x40 : 0));
    else vc++;
    for (let k = 0; k < 2; k++) out.push(pkt(0x101, 1, ac++ & 15, pes(t + k * 0.02)));
  }
  return Buffer.concat(out);
}
function run(buf, n) {
  const lines = [], p = new TsProbe(3, e => lines.push(e));
  for (let i = 0; i < buf.length; i += n) p.push(buf.slice(i, i + n));
  p.next = 0; p.push(Buffer.alloc(0));
  return lines;
}

ok('timestamps read as seconds', Math.abs(_ts90(pes(12345.678), 9) - 12345.678) < 0.001);
ok('a big timestamp (past 32 bits) too', Math.abs(_ts90(pes(60000), 9) - 60000) < 0.001);
let l = run(stream(false), 1000)[0] || {};
ok('a clean channel: HEVC, no gaps, keyframes', /^hevc 250 pes, 0 gaps, 0 back, 0 lost, keyframe every 2\.0s$/.test(l.v), l.v);
ok('its sound: AAC, no gaps', /^aac 500 pes, 0 gaps, 0 back, 0 lost$/.test(l.a), l.a);
ok('the line names the stream, not its address', l.event === 'stream timing' && l.ch === 3 && !('u' in l));
l = run(stream(true), 777)[0] || {};
ok('a hole in the picture: where and how long, packets lost', /1 gaps, 0 back, 1 lost/.test(l.v) && l.vg === '3.96+1.56', l.v + ' ' + l.vg);
ok('the sound beside it has none', /0 gaps/.test(l.a) && !l.ag, l.a);
// Odd chunk sizes (a packet split across chunks) give the same answer.
ok('split packets read the same', JSON.stringify((run(stream(true), 61)[0] || {}).vg) === JSON.stringify(l.vg));
const b = run(stream(false, true), 1000)[0] || {};
ok('a step back in the picture: where and how far', /1 back/.test(b.v) && b.vb === '5.96-0.16', b.v + ' ' + b.vb);
// Not a TS at all: nothing logged and nothing thrown.
ok('not a TS: quiet', run(Buffer.alloc(5000, 7), 500).length === 0);
// Twice at most.
const p = new TsProbe(1, () => n++); let n = 0;
for (let i = 0; i < 4; i++) { p.push(stream(false)); p.next = 0; p.push(Buffer.alloc(0)); }
ok('two lines a channel at most', n === 2, n);
process.exit(fail ? 1 : 0);
