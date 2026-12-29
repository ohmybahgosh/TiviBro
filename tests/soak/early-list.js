/* An Android box shows the channel list kept from the last load while the network helper still starts (app.js openEarly),
   and does what needs the helper once it answers.  The box's app is stood in for: its bridge, whose helper answers when
   the test says so, and the kept list it reads by itself (TvActivity kept).
     node tests/mock/mock_provider.js &   npm run serve &
     node tests/soak/early-list.js */
'use strict';
const { chromium } = require('playwright');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html', RELAY = +(process.env.RELAY || 47811);
const SERVER = process.env.SERVER || 'http://127.0.0.1:8077';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x).slice(0, 400) : '')); if (!c) fails++; };
const PL = (id, name) => ({ id, name, type: 'xtream', server: SERVER, user: 'demo', pass: id, providerEpg: 'short', plRefresh: 0 });
const BASE = { lang: 'en', meter: 'off', pubEpg: false, langTold: 1, playlists: [PL('early1', 'One')], active: 'early1' };

/* A page on a box.  settings: added to BASE; up: the helper answers from the start; before(): run in the page before
   TiviBro's scripts.  The page's __up = true lets the helper answer; asked counts what reached the provider. */
async function box(ctx, o) {
  const page = await ctx.newPage(), errs = [], asked = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('request', (r) => { if (/player_api|\/live\//.test(r.url())) asked.push(r.url()); });
  await page.route('**/kept/*', async (route) => {
    const k = decodeURIComponent(route.request().url().split('/kept/')[1]).replace(/\.json$/, '').replace(/~/g, ':');
    const r = await fetch('http://127.0.0.1:' + RELAY + '/kv/get?k=' + encodeURIComponent(k));
    await route.fulfill({ status: r.status, contentType: 'application/json', body: r.ok ? await r.text() : '' });
  });
  // Off webOS net.js looks for a development helper last: not there either while the box's isn't.
  await page.route('**/ping', async (route) => { if (await page.evaluate(() => window.__up)) await route.continue(); else await route.abort(); });
  await page.addInitScript(([s, up, port]) => {
    localStorage.removeItem('tivibro.devRelay');
    localStorage.setItem('tivibro.settings', s);
    window.__up = up;
    const b = { startHelper: () => {}, helperInfo: () => window.__up ? JSON.stringify({ port, ctl: '', key: '', node: 'test', steps: 'files 1 ms' }) : '',
      keptLists: () => true, sinceOpen: () => performance.now() + 500, version: () => 'test', launchUri: () => '',
      device: () => '{"manufacturer":"Test","model":"Box","android":"14","sdk":34,"memMB":2048}' };
    window.TiviBroAndroid = b;
  }, [JSON.stringify(Object.assign({}, BASE, o.settings)), !!o.up, RELAY]);
  if (o.before) await page.addInitScript(o.before);
  await page.goto(APP);
  return { page, errs, asked };
}
const shown = (page, ms) => page.waitForFunction(() => window.Library && Library.count() > 20 && document.getElementById('viewSetup').classList.contains('hidden') && !document.getElementById('bootCover') && document.querySelectorAll('#guideBody > *').length > 3, null, { timeout: ms || 15000 }).then(() => true, () => false);
const log = (page, re) => page.evaluate((s) => Log.lines().some((l) => new RegExp(s).test(String(l.m || l.msg || l))), re.source);
const settled = (page) => page.waitForFunction(() => Net.port && !Net.starting, null, { timeout: 20000 });

(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const fresh = async (settings) => {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    const s = await box(ctx, { settings, up: true });
    await shown(s.page, 60000);
    await s.page.waitForTimeout(2500);         // the list kept by the helper
    return { ctx, first: s };
  };
  const end = async (page) => { await page.evaluate(() => { const m = JSON.parse(localStorage.getItem('tivibro.alive') || '{}'); window.__keep = m; }); await page.close({ runBeforeUnload: false }); };
  const closeWell = async (ctx, page) => { await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await end(page); };

  // 1. The list first, then a button pressed before the helper is there.
  let { ctx, first } = await fresh();
  ok('the first load works as before', (await first.page.evaluate(() => Library.count())) > 20, first.errs);
  const firstK = await first.page.evaluate(() => { const l = Library.channels(Library.ALL); Store.edits.last = l[5].k; Store.settings.resumeLast = true; Store.saveEdits(); return l[5].k; });
  await first.page.waitForTimeout(1500);      // edits are saved a moment later
  await closeWell(ctx, first.page);
  let s = await box(ctx, { settings: { resumeLast: true } });
  ok('the kept list is on screen before the helper answers', await shown(s.page) && await s.page.evaluate(() => Net.starting && !Net.port));
  const ring = () => s.page.evaluate(() => { const r = document.getElementById('loadRing').getBoundingClientRect(), c = document.getElementById('clock').getBoundingClientRect(); return r.width > 0 && { gap: Math.round(c.left - r.right), mid: Math.abs(r.top + r.height / 2 - c.top - c.height / 2) }; });
  await s.page.waitForTimeout(800);
  const r1 = await ring();
  ok('a ring by the clock says something is still loading', r1 && r1.gap >= 8 && r1.gap <= 24 && r1.mid <= 4, r1);
  const cells = () => s.page.evaluate(() => [].slice.call(document.querySelectorAll('#guideBody .gp')).filter((e) => e.offsetParent).map((e) => e.textContent.trim()));
  const c1 = await cells();
  ok('rows not asked for yet say so, not that there is no information', c1.length > 3 && c1.every((t) => /Loading/.test(t)), c1);
  ok('...and fill their rows', await s.page.evaluate(() => [].slice.call(document.querySelectorAll('#guideBody .gp.loading')).filter((e) => e.offsetParent).every((e) => e.offsetWidth > 800 && e.offsetHeight > 60)));
  await s.page.waitForTimeout(3500);           // longer than a request waits in line (epg.js pump)
  if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/loading-ring.png' });
  ok('nothing is asked of the provider meanwhile', !s.asked.length, s.asked);
  ok('the last channel waits', !(await s.page.evaluate(() => Views.playing)));
  await s.page.evaluate(() => { __up = true; });
  await settled(s.page);
  ok('once the helper answers, the last channel starts', await s.page.waitForFunction((k) => Views.playing && Views.playing.k === k, firstK, { timeout: 8000 }).then(() => true, () => false));
  ok('and what is on is asked for', await s.page.waitForFunction(() => true).then(() => s.asked.length > 0));
  ok('then every row has its programmes or says there are none', await s.page.waitForFunction(() => { const l = [].slice.call(document.querySelectorAll('#guideBody .gp')).filter((e) => e.offsetParent); return l.length > 3 && !l.some((e) => /Loading/.test(e.textContent)); }, null, { timeout: 15000 }).then(() => true, () => false), await cells());
  ok('the ring goes once it is all there', await s.page.waitForFunction(() => document.getElementById('loadRing').classList.contains('hidden'), null, { timeout: 15000 }).then(() => true, () => false));
  await s.page.evaluate(() => { const l = Source.load; Source.load = function () { const a = arguments, t = this; return new Promise((r) => setTimeout(r, 1500)).then(() => l.apply(t, a)); }; Views.stopAll(); window.__re = App.refresh(false).then(() => { Source.load = l; }); });
  await s.page.waitForTimeout(900);
  ok('reading the channels again shows it', await s.page.evaluate(() => !document.getElementById('loadRing').classList.contains('hidden')));
  await s.page.evaluate(() => window.__re); await s.page.waitForTimeout(1500);
  ok('...until they are in', !(await ring()));
  ok('the log says how long the first screen took', await log(s.page, /First screen \d+ ms after opening: page \d+, scripts \d+, channel list \d+; helper \d+/));
  ok('...and that it was before the helper', await log(s.page, /before the network helper answered/));
  ok('no errors', !s.errs.length, s.errs);
  await closeWell(ctx, s.page);

  // 2. Buttons: the arrows at once, OK when it can be done, and then not the last channel too.
  s = await box(ctx, { settings: { resumeLast: true, startTab: 'live', channelsTab: true } });
  await s.page.waitForFunction(() => window.Library && Library.count() > 20 && document.getElementById('viewSetup').classList.contains('hidden'), null, { timeout: 15000 });
  const at = () => s.page.evaluate(() => Views.__sel());
  const a0 = await at(); await s.page.keyboard.press('ArrowDown'); await s.page.keyboard.press('ArrowDown');
  ok('the arrows work before the helper', (await at()) === a0 + 2, [a0, await at()]);
  await s.page.keyboard.press('Enter'); await s.page.waitForTimeout(300);
  ok('OK waits', await s.page.evaluate(() => UI.held >= 1 && !Views.playing));
  const want = await s.page.evaluate(() => Library.channels(Views.group)[Views.__sel()].k);
  await s.page.evaluate(() => { __up = true; });
  await settled(s.page);
  ok('then the channel picked plays', await s.page.waitForFunction((k) => Views.playing && Views.playing.k === k, want, { timeout: 8000 }).then(() => true, () => false), [want, await s.page.evaluate(() => Views.playing && Views.playing.k)]);
  await s.page.waitForTimeout(1500);
  ok('...and stays: the last channel does not start over it', (await s.page.evaluate(() => Views.playing && Views.playing.k)) === want && await s.page.evaluate(() => UI.held === 0));
  ok('no errors', !s.errs.length, s.errs);
  await closeWell(ctx, s.page);

  // 3. A session that did not end well: the usual way, since what is safe to open is only known with the helper.
  s = await box(ctx, { before: () => { const m = JSON.parse(localStorage.getItem('tivibro.alive') || '{}'); m.open = true; m.s = 'x'; localStorage.setItem('tivibro.alive', JSON.stringify(m)); } });
  await s.page.waitForTimeout(2500);
  ok('after a session that ended badly the list waits for the helper', await s.page.evaluate(() => Library.count() === 0 || !document.getElementById('viewSetup').classList.contains('hidden')));
  await s.page.evaluate(() => { __up = true; });
  ok('...and opens then', await shown(s.page));
  await closeWell(ctx, s.page);

  // 4. The login changed since the list was kept: not that playlist's list any more.
  s = await box(ctx, { settings: { playlists: [Object.assign(PL('early1', 'One'), { user: 'other' })] } });
  await s.page.waitForTimeout(2500);
  ok('a list from another login is not shown', await s.page.evaluate(() => !document.getElementById('viewSetup').classList.contains('hidden')));
  await s.page.close();
  await ctx.close();

  // 5. A helper that never comes: the playlist opens as it would without the early list (here straight from the provider).
  ({ ctx, first } = await fresh());
  await closeWell(ctx, first.page);
  s = await box(ctx, {});
  await shown(s.page);
  await s.page.keyboard.press('Enter');
  ok('no helper: the playlist opens the usual way', await s.page.waitForFunction(() => !Net.starting && !Net.port, null, { timeout: 20000 }).then(() => s.page.waitForTimeout(1500)).then(() => log(s.page, /Opening the channel list kept/)) && await shown(s.page));
  ok('...and the button from before is forgotten', await s.page.evaluate(() => UI.held === 0 && !Views.playing));
  ok('no errors', !s.errs.length, s.errs);
  await ctx.close();

  // 6. Who's watching: over the list at once, and it takes its own buttons.
  ({ ctx, first } = await fresh());
  await closeWell(ctx, first.page);
  s = await box(ctx, { settings: { me: { name: 'Sam', colour: '' }, profiles: [{ id: 'k2', name: 'Alex', colour: '#445' }], profileAsk: true } });
  ok('Who\'s watching shows before the helper', await s.page.waitForFunction(() => window.Profiles && Profiles.open, null, { timeout: 15000 }).then(() => true, () => false));
  await s.page.keyboard.press('Enter'); await s.page.waitForTimeout(500);
  ok('...and can be answered', await s.page.evaluate(() => !Profiles.open && Net.starting));
  await s.page.evaluate(() => { __up = true; }); await settled(s.page);
  ok('no errors', !s.errs.length, s.errs);
  await ctx.close();

  // 7. A second playlist: added from its kept list once the helper is there, not loaded again.
  const two = { playlists: [PL('early1', 'One'), PL('early2', 'Two')] };
  ({ ctx, first } = await fresh(two));
  await first.page.waitForFunction(() => Library.otherIds().length === 1, null, { timeout: 40000 }).catch(() => {});
  await first.page.waitForTimeout(2500);
  await closeWell(ctx, first.page);
  s = await box(ctx, { settings: two });
  await shown(s.page);
  ok('the first playlist alone before the helper', await s.page.evaluate(() => Library.otherIds().length === 0));
  await s.page.evaluate(() => { __up = true; });
  ok('the second joins once it answers', await s.page.waitForFunction(() => Library.otherIds().length === 1, null, { timeout: 8000 }).then(() => true, () => false));
  ok('...without loading either from the provider again', !s.asked.some((u) => /get_live_streams/.test(u)), s.asked);
  ok('no errors', !s.errs.length, s.errs);
  // 8. The side menu's Right opens a screen as OK does: it waits too, and then the last channel doesn't start over it.
  ({ ctx, first } = await fresh());
  await first.page.evaluate(() => { Store.edits.last = Library.channels(Library.ALL)[5].k; Store.saveEdits(); });
  await first.page.waitForTimeout(1500);
  await closeWell(ctx, first.page);
  s = await box(ctx, { settings: { resumeLast: true } });
  await shown(s.page);
  const tab0 = await s.page.evaluate(() => Views.tab);
  await s.page.evaluate(() => { UI.press('back'); UI.press('left'); UI.press('left'); });
  ok('the side menu opens before the helper', await s.page.evaluate(() => document.body.classList.contains('nav-open')));
  await s.page.evaluate(() => { UI.press('down'); UI.press('down'); UI.press('right'); });
  await s.page.waitForTimeout(600);
  ok('Right in the menu waits, and nothing is asked of the provider', await s.page.evaluate((t) => UI.held === 1 && Views.tab === t, tab0) && !s.asked.length, s.asked);
  await s.page.evaluate(() => { __up = true; });
  await settled(s.page);
  ok('then the screen picked opens', await s.page.waitForFunction((t) => Views.tab !== t, tab0, { timeout: 5000 }).then(() => true, () => false));
  await s.page.waitForTimeout(1500);
  ok('...without the last channel over it', await s.page.evaluate(() => !Views.playing && !Views.full));
  await closeWell(ctx, s.page);

  // 9. Resting on a channel only previews it: the last channel still starts.
  s = await box(ctx, { settings: { resumeLast: true, previewPlay: true, startTab: 'live', channelsTab: true } });
  await s.page.waitForFunction(() => window.Library && Library.count() > 20 && document.getElementById('viewSetup').classList.contains('hidden'), null, { timeout: 15000 });
  await s.page.keyboard.press('ArrowDown'); await s.page.waitForTimeout(900);
  await s.page.evaluate(() => { __up = true; });
  await settled(s.page);
  ok('a preview before the helper does not take the last channel\'s place', await s.page.waitForFunction(() => Views.playing && Views.playing.k === Store.edits.last && Views.full, null, { timeout: 6000 }).then(() => true, () => false));
  await ctx.close();

  // 10. No helper with Who's watching unanswered: asked again over the list opened the usual way, and it works.
  ({ ctx, first } = await fresh());
  await closeWell(ctx, first.page);
  s = await box(ctx, { settings: { me: { name: 'Sam', colour: '' }, profiles: [{ id: 'k2', name: 'Alex', colour: '#445' }], profileAsk: true } });
  await s.page.waitForFunction(() => window.Profiles && Profiles.open, null, { timeout: 15000 }).catch(() => {});
  await s.page.waitForFunction(() => !Net.starting && !Net.port, null, { timeout: 20000 });
  await s.page.waitForTimeout(2500);
  ok('no helper: one Who\'s watching, still there', await s.page.evaluate(() => Profiles.open && document.querySelectorAll('.who-screen').length === 1));
  await s.page.keyboard.press('ArrowRight');
  ok('...and it takes the buttons', await s.page.evaluate(() => [].findIndex.call(document.querySelectorAll('.who-one'), (x) => x.classList.contains('sel'))) === 1);
  await s.page.keyboard.press('Enter'); await s.page.waitForTimeout(500);
  ok('...and can be answered', await s.page.evaluate(() => !Profiles.open));
  await ctx.close();

  // 11. Two playlists, no helper, and the first can't be loaded: the choice of the other one, as without the early list.
  ({ ctx, first } = await fresh(two));
  await closeWell(ctx, first.page);
  await ctx.route(/player_api/, (r) => r.abort());
  s = await box(ctx, { settings: two });
  await shown(s.page);
  ok('no helper and no provider: the other playlist is offered', await s.page.waitForFunction(() => UI.modalOpen && UI.menuLabels.some((l) => /Make Two the first/.test(l)), null, { timeout: 60000 }).then(() => true, () => false), await s.page.evaluate(() => document.getElementById('viewSetup').innerText.slice(0, 120)));
  await ctx.close();

  await b.close();
  console.log(fails ? fails + ' failed' : 'all early list tests passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
