/* An Android box's first screen before the network helper answers: the helper's start as the page sees it (net.js
   starting, ready), the kept channel list read without it (platform.js keptList), and the buttons pressed meanwhile
   (ui.js hold).  The whole start is in tests/soak/early-list.js.
     node tests/unit/early-start.test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x) : '')); if (!c) fails++; };

function net(bridge) {
  const ctx = { console, Promise, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, document: { hidden: false },
    localStorage: { getItem: () => null, setItem() {} }, Log: { info() {}, warn() {}, error() {}, debug() {} },
    Store: { settings: { network: 'auto' }, playlist: {} }, fetch: () => Promise.resolve({ ok: true, json: () => ({ ok: true }) }), btoa: (s) => s };
  ctx.window = ctx; ctx.TiviBroAndroid = bridge;
  vm.createContext(ctx); vm.runInContext(read('app/js/net.js') + '\nthis.Net = Net;', ctx);
  return ctx.Net;
}
(async () => {
  let up = false;
  const N = net({ startHelper() {}, helperInfo: () => up ? '{"port":47811,"ctl":"c","key":"k"}' : '' });
  const said = [];
  ok('before the start nothing is waited for', !N.starting);
  const p = N.start(3000);
  ok('starting: the helper was asked for and has not answered', N.starting === true);
  N.ready(() => said.push('ready ' + N.port));
  ok('ready() waits', !said.length);
  await new Promise((r) => setTimeout(r, 120));
  up = true; const t = Date.now();
  await p;
  ok('the answer is seen within a tenth of a second, not a quarter', Date.now() - t < 150, Date.now() - t);
  ok('then what waited runs, with the port known', said.join() === 'ready 47811' && !N.starting, said);
  N.ready(() => said.push('now'));
  ok('afterwards ready() runs at once', said[1] === 'now');

  // The kept list: only from an app that offers it, under the name service/kv.js gives the file.
  const asked = [];
  const plat = (win, answer) => { const c = { window: win, Promise, fetch: (u) => { asked.push(u); return answer; } }; vm.createContext(c); vm.runInContext(read('app/js/platform.js') + '\nthis.P = Platform;', c); return c.P; };
  ok('no kept list off an Android box', plat({}).keptList === null && plat({ TiviBroAndroid: {} }).keptList === null);
  let P = plat({ TiviBroAndroid: { keptLists: () => true } }, Promise.resolve({ ok: true, json: () => ({ channels: [1] }) }));
  const l = await P.keptList('playlist:abc-1');
  ok('the list comes from the app, by its file name', l && l.channels.length === 1 && asked[0] === '/kept/playlist~abc-1.json', asked);
  P = plat({ TiviBroAndroid: { keptLists: () => true } }, Promise.resolve({ ok: false }));
  ok('no file: null', await P.keptList('playlist:x') === null);
  P = plat({ TiviBroAndroid: { keptLists: () => true } }, Promise.resolve({ ok: true, json: () => Promise.reject(new Error('half a file')) }));
  ok('a damaged file: null, never an error', await P.keptList('playlist:x') === null);

  const kt = read('android/tv/src/main/java/app/tivibro/tv/TvActivity.kt'), create = kt.slice(kt.indexOf('override fun onCreate'), kt.indexOf('web = WebView(this)'));
  ok('the app starts the helper before it makes the WebView', /HelperService\.begin\(/.test(create));
  ok('only kept channel lists can be read, nothing else in the folder', /playlist~\[A-Za-z0-9_~-\]\{1,80\}\\\\\.json/.test(kt));
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
