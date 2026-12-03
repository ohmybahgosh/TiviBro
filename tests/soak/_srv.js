const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(R.init({ time: Date.now() })[0]);
  await p.goto('http://127.0.0.1:8078/index.html');
  await p.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await p.waitForTimeout(2000);
  await p.evaluate(() => Views.switchTab('settings'));
  await p.waitForTimeout(2500);
  for (let i = 0; i < 3; i++) { await p.keyboard.press('ArrowDown'); await p.waitForTimeout(250); }
  await p.screenshot({ path: '/tmp/claude-0/sr/s1.png' });
  await p.evaluate(() => Settings.section('servers'));
  await p.waitForTimeout(1200);
  await p.screenshot({ path: '/tmp/claude-0/sr/s2.png' });
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(300);
  await p.keyboard.press('Enter'); await p.waitForTimeout(800);
  await p.screenshot({ path: '/tmp/claude-0/sr/s3.png' });
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(300);
  await p.screenshot({ path: '/tmp/claude-0/sr/s4.png' });
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
