/* Picture in picture on an Android box (app/js/boxapp.js): Home shrinks the picture only where the build allows it
   (not the Google Play build, whose TV review wants picture in picture on the viewer's own action), and the small
   window is told what plays.
     node tests/unit/box-pip.test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };
const src = fs.readFileSync(path.join(__dirname, '../../app/js/boxapp.js'), 'utf8');
// A fresh page with a box whose build allows Home to shrink the picture (autoCan) or not.
function page(autoCan, settings) {
  const told = [], named = [], timers = [];
  const ctx = { console, Date, JSON, Math, String, setInterval: (f) => { timers.push(f); return 1; }, setTimeout: () => 0, document: { addEventListener() {}, body: { classList: { toggle() {} } } }, addEventListener() {} };
  ctx.window = ctx;
  ctx.Platform = { android: true, pip: { can: () => true, autoCan: () => autoCan, ready: (on, auto) => told.push([on, auto]), info: (t, s) => named.push([t, s]), now() {} }, home: null };
  ctx.Store = { settings: settings || {} };
  ctx.Views = { full: true, playing: { n: 'Demo One' }, vod: null };
  ctx.Epg = { nowNext: () => ({ now: { title: 'Morning Desk' } }) };
  ctx.Library = { name: (c) => c.n };
  ctx.U = { toast() {} };
  vm.createContext(ctx);
  vm.runInContext(src + '\nthis.BoxApp = BoxApp;', ctx);
  ctx.BoxApp.start();
  timers.forEach((f) => f());
  return { told, named, B: ctx.BoxApp };
}
let p = page(true);
ok('the GitHub build: Home may shrink a channel playing full screen', p.told.length && p.told[p.told.length - 1][0] === true && p.told[p.told.length - 1][1] === true, p.told);
ok('...and the small window names the channel and its programme', JSON.stringify(p.named[p.named.length - 1]) === '["Demo One","Morning Desk"]', p.named);
p = page(true, { boxPip: false });
ok('the viewer turned it off: Home leaves it alone', p.told[p.told.length - 1][1] === false, p.told);
p = page(false);
ok('the Google Play build: never by itself, whatever the setting says', p.told[p.told.length - 1][1] === false && p.B.pipAutoCan() === false, p.told);
console.log(fail ? fail + ' failed' : 'all box picture in picture checks passed');
process.exit(fail ? 1 : 0);
