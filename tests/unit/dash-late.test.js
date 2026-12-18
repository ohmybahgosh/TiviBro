// Issues #450 to #452: a DASH channel showing no picture twice was then tried on the MPEG-TS player, which can't read
// an .mpd ("FormatUnsupported").  Runs player.js's own lateEngine, the choice after a pipeline shows no picture.
'use strict';
const fs = require('fs'), vm = require('vm'), acorn = require('acorn'), assert = require('assert');
const src = fs.readFileSync('app/js/player.js', 'utf8');
let found = null;
(function walk(n) {
  if (found || !n || typeof n !== 'object') return;
  if (n.type === 'FunctionDeclaration' && n.id && n.id.name === 'lateEngine') { found = n; return; }
  for (const k in n) { const v = n[k]; if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v.type === 'string') walk(v); }
})(acorn.parse(src, { ecmaVersion: 2016 }));
assert(found, 'lateEngine');

let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + x)); if (!c) fails++; };
function late(cur, failed) {
  const ctx = { cur: cur, window: { mpegts: {}, Hls: { isSupported: () => true } }, Hls: { isSupported: () => true } };
  vm.createContext(ctx);
  vm.runInContext([
    'function isFile() { return false; } function hlsOnly() { return false; } function mse() { return true; }',
    'function hlsVariant() { return false; }',
    'function isDash(u) { return /\\.mpd(\\?|$)/i.test(u || "") || !!(cur && cur.ch && cur.ch.dash); }',
    src.slice(found.start, found.end), 'this.r = lateEngine(' + JSON.stringify(failed) + ', true);'
  ].join('\n'), ctx);
  return ctx.r;
}
const mpd = 'https://cdn.example/out/v1/abc/index.mpd';
ok('a DASH channel with ClearKey: nothing else to try, never the MPEG-TS player', late({ url: mpd, live: true, ch: { dash: 1, drm: { type: 'clearkey' } } }, 'dash') === null, '');
ok('a DASH channel without a licence: the TV player', late({ url: mpd, live: true, ch: { dash: 1 } }, 'dash') === 'native', '');
ok('an MPEG-TS channel still goes on to the TV player', late({ url: 'http://p/live/u/p/1.ts', live: true, ch: {} }, 'ts') === 'native', '');
if (fails) process.exitCode = 1; else console.log('all DASH late-engine checks passed');
