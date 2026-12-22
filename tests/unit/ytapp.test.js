/* Trailers on an LG TV (app/js/ytapp.js, discussion #36): LG's YouTube app first, any other YouTube app installed
   when it doesn't open, and the app picked in Settings before both.
     node tests/unit/ytapp.test.js */
'use strict';
const fs = require('fs'), vm = require('vm');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + x)); if (!c) fails++; };
const tried = [], toasts = [];
const installed = [{ id: 'com.pyxl-dev.youtube', title: 'YouTube AdFree', visible: true }, { id: 'netflix', title: 'Netflix', visible: true }];
const ctx = { console, JSON, Store: { settings: {} }, Log: { info() {}, warn() {} }, U: { toast: (m) => toasts.push(m) } };
ctx.PalmServiceBridge = function () {
  this.call = (uri, p) => {
    const q = JSON.parse(p);
    setImmediate(() => {
      if (/listApps/.test(uri)) return this.onservicecallback(JSON.stringify({ returnValue: true, apps: installed }));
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
  ok('only YouTube apps are listed', Y.apps().map((a) => a.id).join() === 'com.pyxl-dev.youtube', JSON.stringify(Y.apps()));
  tried.length = 0; ctx.Store.settings.trailerApp = 'com.pyxl-dev.youtube';
  Y.open('x'); await tick();
  ok('the app picked in Settings is tried first', tried.length === 1 && /^com\.pyxl-dev\.youtube /.test(tried[0]), tried.join('|'));
  tried.length = 0; installed.length = 0; ctx.Store.settings.trailerApp = '';
  Y.look(); await tick(); Y.open('y'); await tick();
  ok('none opens: says so', toasts.length === 1 && /didn't open/.test(toasts[0]), toasts.join('|'));
  console.log(fails ? fails + ' failed' : 'all trailer app tests passed');
  process.exit(fails ? 1 : 0);
})();
