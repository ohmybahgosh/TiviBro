/* The demo playlist (welcome.js Try the demo playlist, relay/demo.js): a TV with no playlist picks it on the first
   screen, gets its six channels with a guide on now, and a channel plays on past the end of one six-second piece.
   The relay's demo routes run here on a local server, with the pieces from site/demo (make them first:
   bash scripts/demo/make-demo-site.sh).
     node tests/soak/demo-playlist.js      (npm run serve) */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html', PORT = 8098, BASE = 'http://127.0.0.1:' + PORT;
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 1500) : '')); if (!c) fails++; };

(async () => {
  const { demo } = await import('../../relay/demo.js');
  const SITE = path.join(__dirname, '../../site/demo');
  // The relay (its address in relay.json, the demo routes) and tivibro.app/demo's files, both from here.
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, BASE);
    if (u.pathname === '/relay.json') { res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); return res.end(JSON.stringify({ url: BASE + '/report' })); }
    if (u.pathname.indexOf('/site/') === 0) {
      const f = path.join(SITE, u.pathname.slice(6));
      if (f.indexOf(SITE) !== 0 || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': /\.ts$/.test(f) ? 'video/mp2t' : 'image/png', 'Access-Control-Allow-Origin': '*' });
      return fs.createReadStream(f).pipe(res);
    }
    const r = demo(u, Date.now(), BASE + '/site/');
    if (!r) { res.writeHead(404); return res.end(); }
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(await r.text());
  }).listen(PORT);

  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript((rc) => {
    if (sessionStorage.getItem('demo-soak')) return;
    sessionStorage.setItem('demo-soak', '1');
    localStorage.clear();
    localStorage.setItem('tivibro.alphaNote', '1');
  }, BASE + '/relay.json');
  await page.addInitScript(() => localStorage.setItem('tivibro.devRelay', '47811'));
  await page.goto(APP);
  await require('./_welcome.js').decline(page);     // a dev helper that kept an earlier test's settings offers them back first
  const until = (f, a, ms) => page.waitForFunction(f, a, { timeout: ms || 20000 }).then(() => true, () => false);
  ok('a TV with no playlist opens on the first screen', await until(() => !!document.querySelector('#viewSetup .welcome-opt'), null, 40000));
  await page.evaluate((rc) => { Store.settings.relayConfig = rc; }, BASE + '/relay.json');
  const opts = await page.evaluate(() => [...document.querySelectorAll('#viewSetup .welcome-opt .welcome-t')].map((x) => x.textContent));
  ok('...which offers the demo playlist', opts.some((t) => /demo playlist/i.test(t)), JSON.stringify(opts));
  await page.evaluate(() => { const o = [...document.querySelectorAll('#viewSetup .welcome-opt')].find((x) => /demo playlist/i.test(x.textContent)); o.click(); });
  ok('picking it adds the six demo channels', await until(() => window.Library && Library.count() === 6, null, 60000), await page.evaluate(() => (window.Library && Library.count()) + ' ' + Log.lines().map(String).filter((l) => /welcome|playlist|demo|Added|load|fail/i.test(l)).slice(-6).join(' / ')));
  ok('...named as a demo, in their groups', await page.evaluate(() => Library.channels(Library.ALL).every((c) => /^Demo /.test(c.n))));
  ok('the guide has a programme on now for each', await until(() => Library.channels(Library.ALL).every((c) => { const n = Epg.nowNext(c); return n && n.now && n.now.t; }), null, 60000),
    await page.evaluate(() => JSON.stringify(Library.channels(Library.ALL).map((c) => { const n = Epg.nowNext(c); return n && n.now ? n.now.t : null; }))));
  await page.evaluate(() => { if (window.Tour && Tour.close) Tour.close(); UI.close(); Views.switchTab('live'); Views.startChannel(Library.channels(Library.ALL)[0], false, function () { Views.goFull(); }); });
  ok('a channel plays', await until(() => { const v = document.getElementById('video'); return v && v.currentTime > 1; }, null, 40000));
  ok('...and goes on past the end of a six-second piece', await until(() => { const v = document.getElementById('video'); return v && v.currentTime > 9 && !v.paused; }, null, 40000),
    await page.evaluate(() => { const v = document.getElementById('video'); return v && v.currentTime; }));
  // Past the loop's end too (ten pieces, a minute): the timestamps go back there, marked as a discontinuity.
  ok('...and on past the minute where the loop starts again', await until(() => { const v = document.getElementById('video'); return v && v.currentTime > 68 && !v.paused; }, null, 90000),
    await page.evaluate(() => { const v = document.getElementById('video'); return v && v.currentTime; }));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close(); server.close();
  console.log(fails ? fails + ' failed' : 'all demo playlist checks passed');
  process.exit(fails ? 1 : 0);
})();
