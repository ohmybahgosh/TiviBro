const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto('http://127.0.0.1:8078/index.html');
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }); await page.waitForTimeout(1500);
  for (const [sec, row] of JSON.parse(process.argv[2])) {
    await page.evaluate(([s, r]) => { Views.switchTab('settings'); Settings.section(s); if (r) Settings.showRow(r); }, [sec, row]); await page.waitForTimeout(700);
    await page.screenshot({ path: '/tmp/claude-0/aud/shots/' + sec + (row ? '-' + row.replace(/\W+/g, '') : '') + '.png' });
  }
  console.log('errors:', errs.join(' | ') || 'none'); await b.close();
})();
