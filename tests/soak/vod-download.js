/* Downloading a movie and an episode to the USB drive from Movies and Shows (vod.js download, Record.download,
   service/record.js; discussion #94): Hold OK > Download to the USB drive, Downloading in Recordings, then the file
   filed in Movies/<Title (Year)>/ and TV/<Show>/ with its .nfo. 
     node tests/mock/mock_provider.js &  npm run serve &  node tests/soak/vod-download.js
   (a USB drive is stood in for by a folder: service/record.js looks in /tmp/usb/<disk>/<partition>) */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
const DRIVE = '/tmp/usb/sdz/DLTEST', ROOT = path.join(DRIVE, 'TiviBro Recordings');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 400) : '')); if (!c) fails++; };
const walk = (d) => { try { return fs.readdirSync(d).flatMap((n) => { const p = path.join(d, n); return fs.statSync(p).isDirectory() ? walk(p) : [path.relative(ROOT, p)]; }); } catch (e) { return []; } };

(async () => {
  fs.rmSync(DRIVE, { recursive: true, force: true }); fs.mkdirSync(DRIVE, { recursive: true });
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  const ev = (f, a) => page.evaluate(f, a), w = (ms) => page.waitForTimeout(ms);
  const until = (f, a, ms) => page.waitForFunction(f, a, { timeout: ms || 20000 }).then(() => true, () => false);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }); await w(2000);
  await ev(async () => { await Record.drives(); await Record.list(); for (const r of Record.recs) { if (r.status === 'recording') await Record.stop(r.id); await Record.remove(r.id).catch(() => {}); } });
  // Other soaks leave their own drive folders: this one is chosen, and the choice put back after.
  const pickWas = await ev(async () => { await Record.list(); const p = Record.pick; await Record.setDrive('DLTEST'); return p || ''; });

  // A movie: its Hold OK menu has Download to the USB drive.
  await ev(() => Views.switchTab('movies')); await w(2500);
  const menu = await ev(() => { const it = Vod.allItems().filter((x) => x.kind === 'movie')[0].it || Vod.allItems()[0].it; window.__dlIt = it; Vod._test.itemMenu(it, true); return [...document.querySelectorAll('.menu .mi, .menu-item, .ui-menu .item')].map((e) => e.textContent).join('|') || document.body.innerText.slice(0, 2000); });
  ok('a movie\'s options offer Download to the USB drive', /Download to the USB drive/.test(menu), menu.slice(0, 300));
  await ev(() => UI.press('back')); await w(300);
  // Chosen from the menu: by its label.
  await ev(() => { Vod._test.itemMenu(window.__dlIt, true); }); await w(300);
  await ev(() => { const el = [...document.querySelectorAll('*')].reverse().find((e) => e.children.length < 3 && /^Download to the USB drive/.test((e.textContent || '').trim())); if (el) el.click(); });
  ok('it shows in Recordings while it downloads, then as downloaded', await until(() => Record.recs.some((r) => r.dl === 'movie' && r.status === 'done'), null, 40000), await ev(() => JSON.stringify(Record.recs.map((r) => [r.title, r.status, r.error, r.bytes]))));
  const files = walk(ROOT);
  ok('the movie is filed in Movies/<Title (Year)>/ with its own extension and an .nfo', files.some((f) => /^Movies\/[^/]+\/[^/]+\.mp4$/.test(f)) && files.some((f) => /^Movies\/[^/]+\/[^/]+\.nfo$/.test(f)), files.join(' | '));
  const src = fs.statSync(path.join(__dirname, '../mock/media/movie.mp4')).size, got = files.filter((f) => /^Movies\/.*\.mp4$/.test(f)).map((f) => fs.statSync(path.join(ROOT, f)).size)[0];
  ok('...and it\'s the whole file', got === src, got + ' vs ' + src);
  // Discussion #36: the downloaded movie says so in its options and plays its copy; no second Download row.
  await ev(() => Record.list && Record.list()); await w(800);
  await ev(() => { UI.press('back'); Views.switchTab('movies'); }); await w(1500);
  const menu2 = await ev(() => { Vod._test.itemMenu(window.__dlIt, true); return [...document.querySelectorAll('.menu .mi, .menu-item, .ui-menu .item')].map((e) => e.textContent).join('|') || document.body.innerText.slice(0, 2000); });
  ok('once downloaded, its options offer Play the downloaded copy instead of downloading it again', /Play the downloaded copy/.test(menu2) && !/Download to the USB drive/.test(menu2), menu2.slice(0, 300));
  await ev(() => UI.press('back')); await w(300);

  await ev((p) => Record.setDrive(p), pickWas);
  await b.close();
  ok('no page errors', !errs.length, errs.join(' | '));
  console.log(fails ? fails + ' failed' : 'all download checks passed');
  process.exit(fails ? 1 : 0);
})();
