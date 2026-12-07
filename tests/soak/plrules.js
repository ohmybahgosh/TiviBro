/* Clean-up rules kept with a playlist (app/js/plrules.js, discussion #301), from the web editor's Playlists page:
   the counts before saving, the TV hiding exactly that, the rules running again after a reload, a channel shown
   by hand staying shown, the editor marking what they hid, Save as M3U, and the rules turned off taking their
   hides back.
     node tests/mock/mock_provider.js &  npm run serve &  node tests/soak/plrules.js */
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
  const hidOf = () => tv.evaluate(() => ({ g: Object.keys(Store.edits.hiddenGroups).length, c: Object.keys(Store.edits.hiddenChannels).length, rg: Object.keys(Store.edits.ruleHidG || {}).length, rc: Object.keys(Store.edits.ruleHid || {}).length }));
  const h0 = await hidOf();
  await tv.evaluate(() => WebEdit.stop()); await tv.waitForTimeout(300); await tv.evaluate(() => WebEdit.start()); await tv.waitForTimeout(2500);
  const st = await tv.evaluate(() => WebEdit.status), pw = await tv.evaluate(() => WebEdit.password());
  const ed = await (await b.newContext({ viewport: { width: 1400, height: 1000 } })).newPage(); ed.on('pageerror', (e) => errs.push('editor: ' + e.message));
  await ed.goto('http://127.0.0.1:' + st.port + '/#k=' + pw + '/playlists'); await ed.waitForFunction(() => window.D && D.channels && D.channels.length, null, { timeout: 30000 }); await ed.waitForTimeout(800);
  await ed.evaluate(() => { location.hash = '#playlists'; }); await ed.waitForTimeout(300);
  await ed.click('[data-pl="rules"]'); await ed.waitForTimeout(400);
  ok('the panel says how many channels are shown now', /of \d+ channels shown/.test(await ed.textContent('#rlBody')));
  // Countries: keep only the first (US), plus duplicates and dividers.
  await ed.check('#rlCc'); await ed.waitForTimeout(200);
  await ed.check('[data-rl="dupes"]'); await ed.waitForTimeout(200);
  const panel = await ed.evaluate(() => ({ txt: document.getElementById('rlBody').textContent, cc: [...document.querySelectorAll('[data-rcc].on')].map((x) => x.dataset.rcc) }));
  ok('countries listed, the biggest kept, and counts beside each rule', panel.cc.join() === 'US' && /hidden/.test(panel.txt), JSON.stringify(panel));
  const want = await ed.evaluate(() => { const p = D.playlists[0], pl = PlRules.plan({ cc: ['US'], dupes: true }, plData(p), null); return { g: Object.keys(pl.groups).length, c: Object.keys(pl.chans).length }; });
  await ed.click('#rlGo');
  ok('saved on the TV', await tv.waitForFunction(() => Store.playlist.rules && Store.playlist.rules.dupes && Store.playlist.rules.cc.join() === 'US', null, { timeout: 30000 }).then(() => true, () => false));
  const h1 = await hidOf();
  ok('the TV hides exactly what the editor counted', h1.rg === want.g && h1.rc === want.c && want.g >= 3 && want.c >= 1, JSON.stringify({ h1, want }));
  ok('UK, France and Germany are hidden', await tv.evaluate(() => { const l = Library.data.groups.filter((g) => /^(UK|FR|DE) \|/.test(g.name)); return l.length >= 3 && l.every((g) => Store.edits.hiddenGroups[g.id]); }));
  // The editor marks what the rules hid (the TV sends ruleHid with its lists).
  await ed.evaluate(() => load(false)); await ed.waitForTimeout(1500);
  const chips = await ed.evaluate(() => { location.hash = '#groups'; renderGroups(); const id = Object.keys(D.ruleHid.g)[0]; return { id, chip: ruleChip('g', id), n: Object.keys(D.ruleHid.g).length }; });
  ok('the editor marks a group the rules hid', chips.n === want.g && /chip info/.test(chips.chip), JSON.stringify(chips));
  // Save as M3U: what the TV shows, with the guide address, catch-up and no hidden groups.
  await ed.evaluate(() => { location.hash = '#playlists'; }); await ed.waitForTimeout(300);
  await ed.click('[data-pl="m3u"]'); await ed.waitForTimeout(300);
  ok('the M3U panel warns about the login', /holds your login/.test(await ed.textContent('#modal')));
  const [dl] = await Promise.all([ed.waitForEvent('download', { timeout: 60000 }), ed.click('#m3Go')]);
  const txt = require('fs').readFileSync(await dl.path(), 'utf8');
  const shown = await tv.evaluate(() => Library.groups().filter((g) => !g.head && !g.hidden && !g.custom && !Library.isVirtual(g.id)).reduce((n, g) => n + Library.channels(g.id).filter((c) => !Store.edits.hiddenChannels[c.k]).length, 0));
  const ent = (txt.match(/^#EXTINF/gm) || []).length;
  ok('the file starts with the guide address (xmltv.php)', /^#EXTM3U url-tvg="[^"]*xmltv\.php/.test(txt), txt.slice(0, 200));
  ok('every channel the TV shows is in it, once per group', ent >= shown && shown > 0, ent + ' vs ' + shown);
  ok('no group the rules hid is in it', !/group-title="(UK|FR|DE) \|/.test(txt));
  ok('Xtream links and tvg-ids are written', /\/live\/[^/]+\/[^/]+\/\d+\.ts/.test(txt) && /tvg-id="[^"]+"/.test(txt));
  ok('the file name is the playlist\'s', /\.m3u$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  await ed.evaluate(() => closeModal());
  // Shown by hand, then a reload: kept shown.
  const kept = await tv.evaluate(() => { const k = Object.keys(Store.edits.ruleHid)[0]; delete Store.edits.hiddenChannels[k]; Store.saveEdits(); return k; });
  await tv.evaluate(() => App.refresh(true)); await tv.waitForTimeout(6000);
  const after = await tv.evaluate((k) => ({ hidden: !!Store.edits.hiddenChannels[k], keep: !!(Store.edits.ruleKeep || {})[k], rg: Object.keys(Store.edits.ruleHidG).length }), kept);
  ok('after a reload the rules run again, and the channel shown by hand stays shown', !after.hidden && after.keep && after.rg === want.g, JSON.stringify(after));
  // Rules off: their hides taken back, nothing else touched.
  await ed.evaluate(() => load(false)); await ed.waitForTimeout(1500);
  await ed.click('[data-pl="rules"]'); await ed.waitForTimeout(300);
  await ed.uncheck('#rlCc'); await ed.uncheck('[data-rl="dupes"]'); await ed.waitForTimeout(200);
  await ed.click('#rlGo');
  ok('rules turned off: everything they hid is back', await tv.waitForFunction(() => !Store.playlist.rules && !Object.keys(Store.edits.ruleHidG).length && !Object.keys(Store.edits.ruleHid).length, null, { timeout: 30000 }).then(() => true, () => false), JSON.stringify(await hidOf()));
  const h2 = await hidOf();
  ok('...and the hides that were there before are as they were', h2.g === h0.g && h2.c === h0.c, JSON.stringify({ h0, h2 }));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all clean-up rule checks passed');
  process.exit(fails ? 1 : 0);
})();
