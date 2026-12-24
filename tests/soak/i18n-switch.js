/* Text after the language is changed while TiviBro runs, and text with a value put in it: the parts of a screen that
   are made once and kept (a row's mark, the log's bottom line) must not stay in the language they were made in, and
   a button's name inside a sentence must be in the language too.  Goes from German to Finnish.
     node tests/mock/mock_provider.js &
     npm run serve &
     node tests/soak/i18n-switch.js */
'use strict';
const { chromium } = require('playwright');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '\n      ' + x : '')); if (!c) fails++; };

(async () => {
  const b = await chromium.launch(), errs = [];
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: R.primeTime(), settings: { lang: 'de', channelsTab: true } })[0]);
  await page.goto(APP);
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 }); await page.waitForTimeout(2500);
  const ev = (f, a) => page.evaluate(f, a);
  const use = async (l) => { await ev((x) => new Promise((r) => I18n.use(x, r)), l); await page.waitForTimeout(900); };
  const marks = (tab) => ev((t) => {
    const all = [].filter.call(document.querySelectorAll((t === 'guide' ? '#viewGuide' : '#viewLive') + ' .deadtag'), (x) => x.getBoundingClientRect().width > 0).map((x) => x.textContent);
    return { n: all.length, texts: [...new Set(all)].join('|'), want: I18n.t('didn\'t play the last 2 times') };
  }, tab);
  const hint = () => ev(() => { Diag.showLog(); const r = { got: document.querySelector('.diag-hint').textContent, want: I18n.t('Up and down scroll    Channel +/− page    Back closes') }; Diag.close(); return r; });

  // Made in German: every channel marked as not playing, on both lists, and the log opened once.
  await ev(() => { DeadList.marked = () => true; });
  for (const l of ['de', 'fi']) {
    await use(l);
    for (const tab of ['guide', 'live']) {
      await ev((t) => { Views.switchTab(t); Views.refreshLists(true); }, tab); await page.waitForTimeout(900);
      const m = await marks(tab);
      ok(l + ', ' + tab + ': the mark on a channel that doesn\'t play', m.n > 0 && m.texts === m.want, JSON.stringify(m));
    }
    const h = await hint();
    ok(l + ': the log\'s bottom line', h.got === h.want, JSON.stringify(h));
  }

  // Moving an action to another button: Options (Red, out of the box) onto Green in the player.
  const said = await ev(() => {
    const menus = [], toasts = [], menu = UI.menu, toast = U.toast;
    UI.menu = (t, l) => menus.push({ t: String(t), l }); U.toast = (t) => toasts.push(String(t));
    Views.switchTab('settings'); Settings.section('remote');
    Settings.showRow('Green'); UI.press('ok');
    const it = menus[0].l.find((x) => x.label === Keymap.ACTIONS.menu); it.action();
    const move = menus[1].l[0]; move.action();
    UI.menu = menu; U.toast = toast; Keymap.reset('player');
    return { sub: it.sub, title: menus[1].t, move: String(move.label), toast: toasts.join(), red: I18n.t('Red'), green: I18n.t('Green') };
  });
  ok('moving an action names both buttons in the language', !!said.red && said.red !== 'Red' && said.sub.includes(said.red) && said.title.includes(said.red) && said.move.includes(said.green) && said.toast.includes(said.green), JSON.stringify(said));

  // A show's page: what it is, not the word on a button that shows something.
  await ev(() => Views.switchTab('shows')); await ev(() => Vod.prepare()); await page.waitForTimeout(3000);
  await ev(() => Vod.openItem(Vod.allItems().filter((x) => x.kind === 'series')[0])); await page.waitForTimeout(2500);
  const kick = await ev(() => ({ got: (document.querySelector('.shp-info .media-kicker') || {}).textContent, want: I18n.t('TV show') }));
  ok('a show\'s page says it\'s a show', kick.got === kick.want, JSON.stringify(kick));

  // The first screen on Automatic.
  await use('auto');
  const auto = await ev(() => { const d = document.createElement('div'); document.body.appendChild(d); Welcome.show(d, () => {}); const s = d.querySelector('.field.lang .pv').textContent; d.remove(); return { s, name: I18n.name(I18n.lang()) }; });
  ok('the first screen names the automatic language', auto.s.includes(auto.name) && !/\{x\}/.test(auto.s), JSON.stringify(auto));

  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'text follows the language');
  process.exit(fails ? 1 : 0);
})();
