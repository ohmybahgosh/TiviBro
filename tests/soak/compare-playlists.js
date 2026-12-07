/* Compare playlists in the web editor (discussion #301): a messy paste read into logins, the TV's helper checks
   each one (POST /api/scan), the results compared, and the picked ones added, one on and one switched off.
     node tests/mock/mock_provider.js &  npm run serve &  node tests/soak/compare-playlists.js */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 400) : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const tv = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); const errs = []; tv.on('pageerror', (e) => errs.push(e.message));
  await tv.addInitScript(R.init({ time: R.primeTime() })[0]);
  await tv.goto(APP); await tv.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 30000 }); await tv.waitForTimeout(2000);
  await tv.evaluate(() => WebEdit.stop()); await tv.waitForTimeout(300);
  await tv.evaluate(() => WebEdit.start()); await tv.waitForTimeout(2500);
  const st = await tv.evaluate(() => WebEdit.status), pw = await tv.evaluate(() => WebEdit.password());
  const ed = await (await b.newContext({ viewport: { width: 1400, height: 1000 } })).newPage(); ed.on('pageerror', (e) => errs.push('editor: ' + e.message));
  await ed.goto('http://127.0.0.1:' + st.port + '/#k=' + pw + '/compare'); await ed.waitForFunction(() => window.D && D.channels, null, { timeout: 30000 }); await ed.waitForTimeout(800);
  await ed.evaluate(() => { location.hash = '#compare'; });
  const paste = 'My lists:\nhttp://127.0.0.1:8077/get.php?username=alpha&amp;password=one&amp;type=m3u_plushttp://127.0.0.1:8077/get.php?username=beta&password=two\n' +
    'hxxp//127.0.0.1:8077/get.php?username=alpha&password=one\nthanks';
  await ed.fill('#cpPaste', paste); await ed.waitForTimeout(600);
  const read = await ed.evaluate(() => ({ n: CP.read.items.filter((x) => !x.dupOf).length, dup: CP.read.items.filter((x) => x.dupOf).length, txt: document.getElementById('cpRead').textContent, btn: document.getElementById('cpScan').textContent }));
  ok('a messy paste is read into two logins, the duplicate folded and the chatter left out', read.n === 2 && read.dup === 1 && /left out/.test(read.txt) && /2/.test(read.btn), JSON.stringify(read));
  ok('passwords stay masked on the page', !/\bone\b|\btwo\b/.test(read.txt.replace(/thanks/, '')), read.txt);
  await ed.click('#cpScan');
  ok('the TV checks them and the table fills in', await ed.waitForFunction(() => CP.rows.length === 2 && CP.rows.every((r) => r.state === 'done'), null, { timeout: 120000 }).then(() => true, () => false),
    await ed.evaluate(() => JSON.stringify(CP.rows.map((r) => [r.state, r.r && r.r.status]))));
  const res = await ed.evaluate(() => CP.rows.map((r) => r.r));
  ok('...each active, with its expiry, connections and live, movie and show counts', res.every((r) => r.status === 'active' && r.exp > Date.now() && r.max === 2 && r.live > 10 && r.mov > 0 && r.ser > 0), JSON.stringify(res.map((r) => [r.status, r.max, r.live, r.mov, r.ser])));
  ok('...and sample channels that start', res.every((r) => r.samples && r.samples.tried > 0 && r.samples.ok === r.samples.tried), JSON.stringify(res.map((r) => r.samples)));
  ok('both picked, the first on, after the check', await ed.waitForFunction(() => CP.picks[0] && CP.picks[1] && CP.on[0] && !CP.on[1], null, { timeout: 10000 }).then(() => true, () => false));
  ok('the overlap grid shows the same service twice', await ed.waitForFunction(() => /100%/.test(document.getElementById('cpOverlap').textContent), null, { timeout: 10000 }).then(() => true, () => false));
  await ed.click('[data-cps="exp"]'); await ed.waitForTimeout(200);
  ok('sorting works', await ed.evaluate(() => CP.sort === 'exp' && document.querySelectorAll('#cpRows tr').length === 2));
  // Every channel, behind its warning.  The helper's hours-long check is stood in for (tests/unit/pldeep.test.js
  // runs the real one); what's checked here is the page and the dead ones reaching the TV.
  const deadId = await tv.evaluate(() => String(Library.data.channels[3].id));
  await ed.route('**/api/deep**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(r.request().method() === 'POST' ? { id: 7 } : { phase: 'done', total: 40, done: 40, ok: 39, fail: 1, again: 1, back: 0, dead: [{ id: deadId, n: 'Dead one' }] }) }));
  const ai = await ed.evaluate(() => CP.rows.findIndex((r) => r.it.user === 'alpha'));
  await ed.click('[data-cpdeep="' + ai + '"]'); await ed.waitForTimeout(300);
  ok('every channel: a warning about the account first', /block or suspend/.test(await ed.textContent('#modal')));
  await ed.click('#cdGo');
  ok('...then the dead ones are listed', await ed.waitForFunction(() => /1 dead/.test(document.getElementById('cpRows').textContent), null, { timeout: 15000 }).then(() => true, () => false));
  const before = await tv.evaluate(() => Store.settings.playlists.length);
  await ed.click('#cpAdd');
  ok('the picked ones are added to the TV', await ed.waitForFunction(() => /Added 2/.test(document.getElementById('cpAddMsg').textContent), null, { timeout: 240000 }).then(() => true, () => false), await ed.evaluate(() => document.getElementById('cpAddMsg').textContent));
  const pls = await tv.evaluate(() => Store.settings.playlists.map((p) => ({ user: p.user, off: !!p.off, rules: p.rules })));
  ok('...one on and one switched off', pls.length === before + 2 && pls.some((p) => p.user === 'alpha' && !p.off) && pls.some((p) => p.user === 'beta' && p.off), JSON.stringify(pls));
  ok('...with the clean-up rules chosen on the page', pls.filter((p) => p.user === 'alpha' || p.user === 'beta').every((p) => p.rules && p.rules.dupes && p.rules.adult && !p.rules.radio), JSON.stringify(pls));
  ok('...and the dead one is marked as not playing lately once the list loads', await tv.waitForFunction((id) => { const p = Store.settings.playlists.find((x) => x.user === 'alpha'); return p && !p.deadSeed && Library.data.channels.some((c) => c.p === p.id && String(c.id) === id && DeadList.marked(c)); }, deadId, { timeout: 60000 }).then(() => true, () => false),
    await tv.evaluate(() => JSON.stringify(Store.settings.playlists.map((p) => [p.user, !!p.deadSeed, !!p.off]))));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all compare playlists checks passed');
  process.exit(fails ? 1 : 0);
})();
