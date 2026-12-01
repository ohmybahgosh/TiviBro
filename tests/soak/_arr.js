const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto('http://127.0.0.1:8078/index.html');
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }); await page.waitForTimeout(1500);
  const r = await page.evaluate(async () => {
    const P = Settings.phone, top = P.page('vod', []);
    const ix = top.rows.find((x) => x.label === 'Arrange Movies shelves').i;
    let pg = P.page('vod', [ix]); const before = pg.rows.map((x) => x.label);
    if (pg.rows.some((x) => x.label === 'Load them now')) { await Vod.loadCats('movie'); pg = P.page('vod', [ix]); }
    const rows = pg.rows.filter((x) => x.kind === 'toggle');
    const a = rows[0], b2 = rows[1];
    P.change('vod', [ix], b2.i, 'move', { by: -1 });
    const after = P.page('vod', [ix]).rows.filter((x) => x.kind === 'toggle').map((x) => x.label);
    P.change('vod', [ix], P.page('vod', [ix]).rows.filter((x) => x.kind === 'toggle')[0].i, 'toggle', { on: false });
    const off = P.page('vod', [ix]).rows.filter((x) => x.kind === 'toggle')[0];
    const tix = top.rows.find((x) => x.label === 'A Top 10 row for each service').i;
    const tp = P.page('vod', [tix]).rows.map((x) => x.kind + ':' + x.label);
    return { before, rows: rows.map((x) => x.label + (x.move ? '≡' : '') + (x.on ? '+' : '-')), after, off: off.label + ' ' + off.on, tp, order: JSON.stringify(Store.settings.vodShelves) };
  });
  console.log(JSON.stringify(r, null, 1)); console.log('errors:', errs.join(' | ') || 'none'); await b.close();
})();
