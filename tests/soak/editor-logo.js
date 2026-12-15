/* Web editor: a channel's logo of your own (discussion #248), from ⋯ > Logo…: a link, then a picture from the
   computer made small in the page, shown on the row, sent to the TV and drawn there, then the provider's again.
     node tests/soak/editor-logo.js      (the app served on :8078 with the dev relay, mock provider on :8077)
   SHOTS=<folder> keeps a screenshot of the dialog. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const tv = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); const errs = []; tv.on('pageerror', e => errs.push(e.message));
  await tv.addInitScript(R.init({ time: R.primeTime() })[0]);
  await tv.goto(APP); await tv.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 30000 }); await tv.waitForTimeout(3000);
  await tv.evaluate(() => WebEdit.stop()); await tv.waitForTimeout(300);
  await tv.evaluate(() => WebEdit.start()); await tv.waitForTimeout(2500);
  const st = await tv.evaluate(() => WebEdit.status), pw = await tv.evaluate(() => WebEdit.password());
  const ed = await (await b.newContext({ viewport: { width: 1300, height: 900 } })).newPage(); ed.on('pageerror', e => errs.push('editor: ' + e.message));
  await ed.goto('http://127.0.0.1:' + st.port + '/#k=' + pw + '/gc'); await ed.waitForFunction(() => window.D && D.channels && D.channels.length, null, { timeout: 30000 }); await ed.waitForTimeout(800);

  const k = await ed.evaluate(() => document.querySelector('.c').dataset.k);
  const open = async () => { await ed.hover('.c[data-k="' + k + '"]'); await ed.click('.c[data-k="' + k + '"] [data-more]'); await ed.waitForTimeout(200); await ed.click('#menu .pick:has-text("Logo")'); await ed.waitForTimeout(300); };

  // A link.
  await open();
  ok('⋯ > Logo… opens the logo dialog', await ed.isVisible('#lgUrl'));
  await ed.fill('#lgUrl', 'https://example.org/my-logo.png'); await ed.click('#modal button:has-text("Save")'); await ed.waitForTimeout(300);
  ok('the link is kept as the channel\'s logo', await ed.evaluate(k => E.logos[k] === 'https://example.org/my-logo.png', k));
  ok('the row shows it', await ed.evaluate(k => document.querySelector('.c[data-k="' + k + '"] img').getAttribute('src') === 'https://example.org/my-logo.png', k));

  // A picture from the computer: a big one, made small in the page.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-logo-')), big = path.join(dir, 'big.png');
  const png = await ed.evaluate(() => { const c = document.createElement('canvas'); c.width = 1200; c.height = 800; const x = c.getContext('2d'); x.fillStyle = '#c33'; x.fillRect(0, 0, 1200, 800); x.fillStyle = '#fff'; x.font = '200px sans-serif'; x.fillText('TV', 400, 500); return c.toDataURL('image/png').split(',')[1]; });
  fs.writeFileSync(big, Buffer.from(png, 'base64'));
  await open();
  await ed.setInputFiles('#lgFile', big); await ed.waitForTimeout(800);
  if (process.env.SHOTS) await ed.screenshot({ path: path.join(process.env.SHOTS, 'editor-logo.png') });
  await ed.click('#modal button:has-text("Save")'); await ed.waitForTimeout(300);
  const kept = await ed.evaluate(k => E.logos[k] || '', k);
  const size = await ed.evaluate(u => new Promise(r => { const i = new Image(); i.onload = () => r([i.width, i.height]); i.onerror = () => r(null); i.src = u; }), kept);
  ok('a picture is kept small, as PNG', /^data:image\/png;base64,/.test(kept) && kept.length < 88000 && size && size[0] <= 240 && size[1] <= 135, JSON.stringify(size) + ' ' + kept.length);
  ok('the list of changes says so', (await ed.evaluate(() => pendingList().join(' | '))).indexOf('New logo for') >= 0);

  await ed.evaluate(() => send()); await tv.waitForTimeout(6000);
  ok('the TV keeps it and draws it', await tv.evaluate(x => Store.edits.logos[x.k] === x.u && Views.logoOf(Library.find(x.k)) === x.u, { k, u: kept }));

  // Back to the provider's.
  await open(); await ed.click('#modal button:has-text("Use the provider")'); await ed.waitForTimeout(300);
  await ed.evaluate(() => send()); await tv.waitForTimeout(6000);
  ok('Use the provider\'s goes back on the TV too', await tv.evaluate(k => !Store.edits.logos[k], k));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all editor logo checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL harness: ' + e.message); process.exit(1); });
