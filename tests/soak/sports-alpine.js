/* Alpine skiing through the TV's remote and a real paired phone client. No production FIS request.
   MOCK_ALPINE=1 node tests/mock/mock_provider.js; npm run serve; node tests/soak/sports-alpine.js */
'use strict';
const assert = require('assert').strict;
const { chromium } = require('playwright');
const { init, helpers } = require('../../scripts/demo/record.js');
const phone = require('../../scripts/companion/tb-phone.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
const HELPER = 'http://127.0.0.1:47811';
const FIS = 'https://www.fis-ski.com/';
const LIVE = 'alpine:601', FUTURE = 'alpine:602', UNTIMED = 'alpine:603';
const MATCH = 'US| Summit Sports 1 FHD';

async function control(path, data) {
  const res = await fetch(HELPER + path, { method: data ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: data ? JSON.stringify(data) : undefined });
  assert(res.ok, `${path} failed: ${res.status}`);
  return res.json();
}

/* Find the Alpine row by remote focus rather than depending on its ordinal among the leagues. */
async function enable(page) {
  const { press } = helpers(page);
  const current = page.locator('#modal .mi.focus');
  await press('blue', '', 0);
  await current.waitFor();
  for (let i = 0; i < 24 && !(await current.innerText()).includes('Alpine skiing'); i++) await page.keyboard.press('ArrowDown');
  assert.match(await current.innerText(), /Alpine skiing/);
  await page.keyboard.press('Enter');
  await current.filter({ hasText: 'Show Alpine skiing' }).waitFor();
  await page.keyboard.press('Enter');
  await current.filter({ hasText: 'Alpine skiing' }).waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#modal').waitFor({ state: 'hidden' });
}

/* Compare the real paired-phone replies with TV picks, including both timed and calendar-only races. */
async function checkPhone(page, ask, fixture, key) {
  const d = await ask('list');
  const row = d.rows.find(r => r.id === 'lg:alpine');
  assert(row && row.t === 'Alpine skiing' && row.sub.includes('Schedule from FIS'));
  const names = ["Kitzbühel · Men's Downhill", "Schladming · Men's Slalom", "Cortina d'Ampezzo · Women's Super-G"];
  const expected = [[LIVE, fixture.on, 0, 'in', key], [FUTURE, fixture.next, 0, 'pre', key], [UNTIMED, null, 1, 'pre', null]];
  for (const [i, [id, start, tbd, state, chan]] of expected.entries()) {
    const list = row.games.find(g => g.id === id), detail = await ask('game', id);
    const tv = await page.evaluate(id => { const g = Sports.byId(id); return { s: g.s, keys: Sports.channels(g).map(x => x.c.k) }; }, id);
    assert(list, `missing ${id} in phone list`);
    for (const g of [list, detail]) {
      assert.strictEqual(g.name, names[i]); assert.strictEqual(g.lg, 'alpine'); assert.strictEqual(g.league, 'Alpine skiing');
      assert.strictEqual(g.state, state); assert.strictEqual(g.s, start ?? tv.s); assert.strictEqual(g.tbd, tbd);
      assert.deepStrictEqual(g.chans.map(c => c.k), chan ? [chan] : []);
    }
    assert.strictEqual(detail.sum, null);
    assert.deepStrictEqual(detail.chans.map(c => c.k), tv.keys);
  }
  await assert.rejects(ask('remind', LIVE), /haven't started/);
  await assert.rejects(ask('remind', UNTIMED), /channels/);
  assert.deepStrictEqual(await ask('remind', FUTURE), { on: 1 });
  const saved = await page.evaluate(key => Store.edits.reminders.find(r => r.k === key), key);
  assert.strictEqual(saved.s, fixture.next);
  assert.strictEqual(saved.e, fixture.end);
  assert.deepStrictEqual(await ask('remind', FUTURE), { on: 0 });
  const de = await ask('game', LIVE, { lang: 'de' }), deList = await ask('list', null, { lang: 'de' });
  assert.strictEqual(de.league, 'Ski alpin');
  assert.strictEqual(de.name, 'Kitzbühel · Abfahrt (Herren)');
  assert.deepStrictEqual(de.chans.map(c => c.k), [key]);
  const deRow = deList.rows.find(r => r.id === 'lg:alpine');
  assert.strictEqual(deRow.t, de.league);
  assert.strictEqual(deRow.games.find(g => g.id === LIVE).name, de.name);
  console.log('PASS paired phone list, detail, translations, channel parity and broadcast-time reminders');
}

/* Enter opens the card, enters the source link only when selected, and starts only the matched channel on Watch. */
async function checkPage(page, ctx, key) {
  const detail = page.locator('#spPage');
  await page.keyboard.press('Enter');
  await detail.waitFor();
  assert.match(await detail.locator('.sp-hero').innerText(), /Kitzbühel\s+Men's Downhill\s+On now/);
  assert.equal(await detail.locator('.sp-box').count(), 0);
  assert.equal(await detail.locator('.sp-chrow').count(), 1);
  assert.match(await detail.locator('.sp-chrow').innerText(), /Summit Sports 1[\s\S]*Abfahrt Herren/);
  assert.doesNotMatch(await detail.innerText(), /Summit Sports 2|Wiederholung|\bLIVE\b/);
  const link = detail.getByRole('link', { name: /Schedule from FIS.*fis-ski.com/ });
  assert.equal(await link.getAttribute('href'), FIS);
  assert.equal(await link.getAttribute('target'), '_blank');
  assert.equal(await link.getAttribute('rel'), 'noopener noreferrer');
  assert.equal(await page.evaluate(() => !!Views.playing), false);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/alpine-airing.png` });
  for (let i = 0; i < 5 && !(await detail.locator('.sp-btn.sel').getAttribute('href')); i++) await page.keyboard.press('ArrowRight');
  assert.equal(await detail.locator('.sp-btn.sel').getAttribute('href'), FIS);
  const popup = ctx.waitForEvent('page', { timeout: 5000 });
  await page.keyboard.press('Enter');
  const source = await popup;
  await source.waitForURL(FIS);
  await source.close();
  for (let i = 0; i < 5 && (await detail.locator('.sp-btn.sel').innerText()) !== 'Watch'; i++) await page.keyboard.press('ArrowLeft');
  assert.equal(await detail.locator('.sp-btn.sel').innerText(), 'Watch');
  assert.equal(await page.evaluate(() => !!Views.playing), false);
  await page.keyboard.press('Enter');
  await page.waitForFunction(k => Views.full && Views.playing && Views.playing.k === k, key);
  await page.keyboard.press('Escape');
  if (await page.evaluate(() => Views.full)) {
    await page.locator('#osd').waitFor({ state: 'hidden' });
    await page.keyboard.press('Escape');
  }
  await detail.waitFor();
  assert.match(await detail.locator('.sp-hero').innerText(), /Kitzbühel/);
  await page.keyboard.press('Escape');
  await detail.waitFor({ state: 'hidden' });
  console.log('PASS remote detail, linked FIS credit, explicit Watch and Back');
}

/* Start with no leagues to prove that neither a TV nor a phone opening Sports reaches the Alpine helper early. */
async function run() {
  const res = await fetch('http://127.0.0.1:8077/mock/alpine');
  assert(res.ok, 'Start the mock provider with MOCK_ALPINE=1');
  const fixture = await res.json();
  const before = await control('/companion/status');
  await control('/companion/set', { on: true });
  const p = await control('/companion/pair', { open: true });
  const cred = await phone.pair({ host: '127.0.0.1', port: p.port }, p.pairing.code, { name: 'Alpine soak' });
  const ask = (op, id, opts) => phone.ask(cred, 'sports', { op, id }, opts).then(r => r.data);
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, timezoneId: 'UTC', locale: 'en-US' });
    ctx.setDefaultTimeout(5000);
    let reads = 0, espn = 0, feed = 0, credit = 0;
    await ctx.route(`${HELPER}/sports/alpine`, r => { reads++; return r.fulfill({ json: { races: fixture.races }, headers: { 'Access-Control-Allow-Origin': '*' } }); });
    await ctx.route('https://api.fis-ski.com/**', r => { feed++; return r.abort(); });
    await ctx.route(FIS, r => { credit++; return r.fulfill({ contentType: 'text/plain', body: 'FIS attribution link' }); });
    await ctx.route(/https:\/\/[^/]*espn\.com\//, r => { espn++; return r.fulfill({ json: { events: [] } }); });
    const page = await ctx.newPage(), errors = [];
    page.setDefaultNavigationTimeout(10000);
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(init({ time: Date.now(), settings: { lang: 'en', sportsLeagues: [] } })[0]);
    await page.goto(APP);
    await page.waitForFunction(() => window.Library && Library.count() > 0 && Net.port === 47811);
    const key = await page.evaluate(name => Library.data.channels.find(c => c.n === name).k, MATCH);
    await page.waitForFunction(key => {
      let held = false;
      Epg.during(Date.now() - 60000, Date.now() + 2 * 86400e3, (k, p) => { if ((k === key || k === Epg.epgId(Library.find(key))) && /Schladming/.test(p.t)) held = true; });
      return held;
    }, key);
    await page.evaluate(() => Views.switchTab('sports'));
    assert.equal((await ask('list')).rows.length, 0);
    assert.equal(reads, 0, 'opening TV and phone Sports must not read Alpine before opt-in');
    await enable(page);
    await page.locator('#spStage .sp-card.focus').filter({ hasText: 'Kitzbühel' }).waitFor();
    const shelf = page.locator('.sp-shelf').filter({ has: page.getByText('Schedule from FIS  ·  fis-ski.com') });
    assert.match(await shelf.locator('h3').innerText(), /Alpine skiing/);
    assert.match(await shelf.locator('.sp-card.focus').innerText(), /On now[\s\S]*Summit Sports 1/);
    assert.doesNotMatch(await shelf.innerText(), /Summit Sports 2|Wiederholung/);
    assert.equal(reads, 1);
    assert.equal(credit, 0);
    await checkPhone(page, ask, fixture, key);
    await checkPage(page, ctx, key);
    assert.equal(credit, 1);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    const detail = page.locator('#spPage');
    assert.match(await detail.locator('.sp-hero').innerText(), /Schladming/);
    assert.equal(await detail.getByText('Remind me', { exact: true }).count(), 1);
    await page.keyboard.press('Escape');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    assert.match(await detail.locator('.sp-hero').innerText(), /Cortina d'Ampezzo[\s\S]*Time TBD/);
    assert.equal(await detail.getByText(/^(Watch|Remind me)/).count(), 0);
    assert.equal(await detail.locator('.sp-chrow').count(), 0);
    assert.equal(await detail.getByRole('link').count(), 1);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/alpine-untimed.png` });
    assert.equal(espn, 0, 'Alpine-only Sports must not ask ESPN, even on the race page or phone');
    assert.equal(feed, 0);
    assert.deepStrictEqual(errors, []);
    console.log('PASS Alpine opt-in and timing/no-match UI without ESPN or FIS feed requests');
  } finally {
    await browser.close();
    await control('/companion/forget', { id: cred.phone });
    if (!before.on) await control('/companion/set', { on: false });
  }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
