/* A TV with no playlist opens on its first screen (app/js/welcome.js).  For the tests that type into the set-up
   form: Start fresh, once that screen is up (nothing is done when the form, or a channel list, is there already).
   A dev helper that kept an earlier test's settings or playlist offers them back first (recover.js): declined too. */
'use strict';
async function decline(page) {
  const up = () => document.querySelector('#viewSetup .welcome-opt, #viewSetup input') || (window.Library && Library.count() > 0);
  const cleared = () => /were cleared|from before is still/.test((document.querySelector('.modal') || {}).textContent || '');
  await page.waitForFunction(new Function('return (' + up + ')() || (' + cleared + ')()'), null, { timeout: 30000 }).catch(() => {});
  if (await page.evaluate(cleared)) {
    // "Your settings were cleared": Start fresh, under Put everything back.  "Your playlist from before": Back.
    if (await page.evaluate(() => /were cleared/.test(document.querySelector('.modal').textContent))) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(300); await page.keyboard.press('Enter'); }
    else await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('#viewSetup .welcome-opt, #viewSetup input'), null, { timeout: 30000 }).catch(() => {});
  }
}
module.exports = async function startFresh(page) {
  await decline(page);
  await page.evaluate(() => { const o = [].slice.call(document.querySelectorAll('#viewSetup .welcome-opt')).filter(function (x) { return /Start fresh/.test(x.textContent); })[0]; if (o) o.click(); });
};
module.exports.decline = decline;
