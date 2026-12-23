/* Trailers on an LG TV (app/js/ytapp.js, discussion #36): LG's YouTube app first, any other YouTube app installed
   when it doesn't open, and the app picked in Settings before both.
     node tests/unit/ytapp.test.js */
'use strict';
const fs = require('fs'), vm = require('vm');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + x)); if (!c) fails++; };
const tried = [], toasts = [];
let denied = false;
const installed = [{ id: 'com.pyxl-dev.youtube', title: 'YouTube AdFree', visible: true }, { id: 'netflix', title: 'Netflix', visible: true }];
const ctx = { console, JSON, Store: { settings: {} }, Log: { info() {}, warn() {} }, U: { toast: (m) => toasts.push(m) } };
ctx.PalmServiceBridge = function () {
  this.call = (uri, p) => {
    const q = JSON.parse(p);
    setImmediate(() => {
      if (/listApps/.test(uri)) return this.onservicecallback(JSON.stringify(denied ? { returnValue: false, errorText: 'Denied method call "listApps" for category "/"' } : { returnValue: true, apps: installed }));
      tried.push(q.id + ' ' + q.params.contentTarget);
      const there = installed.some((a) => a.id === q.id);
      this.onservicecallback(JSON.stringify(there ? { returnValue: true } : { returnValue: false, errorText: 'not installed' }));
    });
  };
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('app/js/ytapp.js', 'utf8') + '\nthis.YtApp = YtApp;', ctx);
const Y = ctx.YtApp, tick = () => new Promise((r) => setTimeout(r, 20));
(async () => {
  Y.open('abc123'); await tick();
  ok('no LG YouTube app: the other YouTube app plays it', tried.join('|') === 'youtube.leanback.v4 https://www.youtube.com/tv?v=abc123|com.pyxl-dev.youtube https://www.youtube.com/tv?v=abc123' && !toasts.length, tried.join('|'));
  ok('only YouTube apps are listed, then the known ones', Y.apps().map((a) => a.id).join() === 'com.pyxl-dev.youtube,org.bolli.youtube', JSON.stringify(Y.apps()));
  tried.length = 0; ctx.Store.settings.trailerApp = 'com.pyxl-dev.youtube';
  Y.open('x'); await tick();
  ok('the app picked in Settings is tried first', tried.length === 1 && /^com\.pyxl-dev\.youtube /.test(tried[0]), tried.join('|'));
  tried.length = 0; installed.length = 0; ctx.Store.settings.trailerApp = '';
  Y.look(); await tick(); Y.open('y'); await tick();
  ok('none opens: says so', toasts.length === 1 && /didn't open/.test(toasts[0]), toasts.join('|'));
  ok('nothing found: Bolli YouTube is still tried by its id after LG\'s (#510)', tried.map((t) => t.split(' ')[0]).join() === 'youtube.leanback.v4,org.bolli.youtube', tried.join('|'));

  // Discussion #500: webOS refuses listApps to the page, so the helper's list (service/ytapps.js) names Bolli YouTube.
  denied = true; tried.length = 0; toasts.length = 0;
  installed.push({ id: 'org.bolli.youtube', title: 'Bolli YouTube', visible: true });
  ctx.Net = { port: 47811, ctlFetch: (u) => Promise.resolve({ ok: /\/apps\/youtube$/.test(u), json: () => Promise.resolve({ apps: [{ id: 'org.bolli.youtube', title: 'Bolli YouTube' }] }) }) };
  Y.look(); await tick();
  ok('listApps refused: the helper\'s list still names the app', Y.apps().map((a) => a.id).join() === 'org.bolli.youtube', JSON.stringify(Y.apps()));
  Y.open('z'); await tick();
  ok('and Automatic opens it after LG\'s', tried.join('|') === 'youtube.leanback.v4 https://www.youtube.com/tv?v=z|org.bolli.youtube https://www.youtube.com/tv?v=z' && !toasts.length, tried.join('|'));

  // #510: an empty first look (Settings asked before the helper answered) is looked at again when a trailer opens.
  {
    const vm2 = require('vm'), ctx2 = Object.assign({}, ctx, { Net: { port: 47811, ctlFetch: () => Promise.reject(new Error('not up')) } });
    vm2.createContext(ctx2); vm2.runInContext(fs.readFileSync('app/js/ytapp.js', 'utf8') + '\nthis.YtApp = YtApp;', ctx2);
    const Y2 = ctx2.YtApp; Y2.look(); await tick();
    ok('first look before the helper: nothing found but the known ones', Y2.apps().map((a) => a.id).join() === 'org.bolli.youtube', JSON.stringify(Y2.apps()));
    ctx2.Net.ctlFetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ apps: [{ id: 'org.bolli.youtube', title: 'Bolli YouTube' }] }) });
    tried.length = 0; Y2.open('q'); await tick();
    ok('...a trailer looks again and opens Bolli YouTube', tried.join('|') === 'youtube.leanback.v4 https://www.youtube.com/tv?v=q|org.bolli.youtube https://www.youtube.com/tv?v=q', tried.join('|'));
  }
  // An Android box: Android lists the apps and opens the link in the one picked, else the box's own choice.
  {
    const vm3 = require('vm'), opened = [], ctx3 = { console, JSON, Store: { settings: { trailerApp: 'org.bolli.youtube' } }, Log: { info() {}, warn() {} }, U: { toast: (m) => opened.push('toast ' + m) },
      Platform: { ytApps: () => [{ id: 'org.bolli.youtube', title: 'Bolli YouTube' }, { id: 'com.netflix.ninja', title: 'Netflix' }], ytOpen: (id, pkg) => { opened.push(id + '@' + pkg); return pkg === 'org.bolli.youtube' || pkg === ''; } } };
    vm3.createContext(ctx3); vm3.runInContext(fs.readFileSync('app/js/ytapp.js', 'utf8') + '\nthis.YtApp = YtApp;', ctx3);
    const Y3 = ctx3.YtApp; Y3.look(); await tick();
    ok('box: only YouTube apps listed', Y3.apps().map((a) => a.id).join() === 'org.bolli.youtube', JSON.stringify(Y3.apps()));
    Y3.open('abcdefghijk'); await tick();
    ok('box: the app picked plays it', opened.join('|') === 'abcdefghijk@org.bolli.youtube', opened.join('|'));
  }

  // The helper's side: appinfo.json files in the app folders, only YouTube apps, hidden ones left out, each id once.
  const os = require('os'), path = require('path'), Yt = require('../../service/ytapps.js');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ytapps-')), d1 = path.join(root, 'dev'), d2 = path.join(root, 'sys');
  const put = (d, n, j) => { fs.mkdirSync(path.join(d, n), { recursive: true }); fs.writeFileSync(path.join(d, n, 'appinfo.json'), typeof j === 'string' ? j : JSON.stringify(j)); };
  put(d1, 'org.bolli.youtube', { id: 'org.bolli.youtube', title: 'Bolli YouTube' });
  put(d1, 'netflix', { id: 'netflix', title: 'Netflix' });
  put(d1, 'broken', '{ not json');
  put(d2, 'youtube.leanback.v4', { id: 'youtube.leanback.v4', title: 'YouTube' });
  put(d2, 'org.bolli.youtube', { id: 'org.bolli.youtube', title: 'Bolli again' });
  put(d2, 'yt.hidden', { id: 'yt.hidden', title: 'YouTube helper', visible: false });
  const l = Yt.list([d1, d2, path.join(root, 'missing')]);
  ok('the helper lists the YouTube apps from their appinfo files', JSON.stringify(l) === JSON.stringify([{ id: 'org.bolli.youtube', title: 'Bolli YouTube' }, { id: 'youtube.leanback.v4', title: 'YouTube' }]), JSON.stringify(l));
  fs.rmSync(root, { recursive: true, force: true });

  console.log(fails ? fails + ' failed' : 'all trailer app tests passed');
  process.exit(fails ? 1 : 0);
})();
