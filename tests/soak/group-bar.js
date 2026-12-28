/* The Channels screen with the groups as a bar over the channels (Settings > Appearance > Channels screen layout,
   discussion #250): the group column goes, the bar names the group and its neighbours, Left and Right change the
   group, Back opens the menu bar, and switching back to columns puts the group column back.  Show a group's channels:
   When you press OK (discussion #258) leaves the channels as they are while the groups scroll, until OK.
     node tests/soak/group-bar.js      (mock provider on :8077, the dev relay, npm run serve)
   SHOTS=dir saves screenshots of both layouts there. */
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: R.primeTime() })[0]);
  await page.goto(APP);
  const ev = (f, a) => page.evaluate(f, a);
  const press = async (k, n) => { for (let i = 0; i < (n || 1); i++) { await ev((k) => UI.press(k), k); await page.waitForTimeout(120); } await page.waitForTimeout(500); };
  const shot = (name) => process.env.SHOTS ? page.screenshot({ path: path.join(process.env.SHOTS, name) }) : null;
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(1000);
  await ev(() => { Store.settings.liveLayout = 'columns'; Store.settings.previewPlay = false; Store.settings.channelsTab = true; Views.buildTabs(); Views.applyLook(); Views.switchTab('live'); });
  await page.waitForTimeout(800);
  await shot('columns.png');

  // The setting is in Channels and groups, for the TV, the phone and the editor.
  const row = await ev(() => Settings.phone.page('channels', []).rows.filter((r) => r.label === 'Channels screen layout')[0]);
  ok('Channels and groups has the layout choice', !!row && /beside/.test(row.value), JSON.stringify(row));

  await ev(() => { Store.settings.liveLayout = 'bar'; Views.applyLook(); });
  await page.waitForTimeout(600);
  const look = await ev(() => ({ col: getComputedStyle(document.querySelector('#viewLive .col.groups')).display, bar: getComputedStyle(document.getElementById('groupBar')).display,
    w: document.querySelector('#viewLive .col.channels').getBoundingClientRect().width, cur: document.querySelector('#groupBar .gb-cur b').textContent }));
  ok('the bar shows instead of the group column, the channels take 40% and the preview side 60%', look.col === 'none' && look.bar === 'flex' && look.w > 600 && look.w < 720 && look.cur, JSON.stringify(look));
  await shot('bar.png');

  const g0 = await ev(() => Views.group);
  const next = await ev(() => document.querySelector('#groupBar .gb-next span').textContent);
  await press('right');
  let st = await ev(() => ({ g: Views.group, name: document.querySelector('#groupBar .gb-cur b').textContent, zone: Views.zone }));
  ok('Right opens the next group, the one the bar named', st.g !== g0 && st.name === next && st.zone === 'channels', JSON.stringify(st) + ' next ' + next);
  await press('left');
  ok('Left goes back to it', await ev(() => Views.group) === g0);
  await press('down', 2);
  ok('Up and Down still move through the channels', await ev(() => Views.__sel()) === 2);
  await press('back');
  ok('Back opens the menu bar', await ev(() => document.body.classList.contains('nav-open')));
  await press('right');          // the menu bar's Right on this screen goes back to it
  ok('the group column is never focused with the bar', await ev(() => Views.zone) === 'channels');

  await ev(() => { Store.settings.liveLayout = 'columns'; Views.applyLook(); });
  await page.waitForTimeout(500);
  await press('left');
  st = await ev(() => ({ z: Views.zone, t: Views.tab, nav: document.body.className, d: getComputedStyle(document.querySelector('#viewLive .col.groups')).display }));
  ok('back on columns, Left goes to the groups again', st.z === 'groups' && st.d !== 'none', JSON.stringify(st));
  // Discussion #258: Show a group's channels: When you press OK.  Moving through the groups leaves the channels as they
  // are; OK shows the group.  Movies' categories the same.
  const row2 = await ev(() => Settings.phone.page('channels', []).rows.filter((r) => r.label === 'Show a group\'s channels')[0]);
  ok('Channels and groups has Show a group\'s channels', !!row2 && /As you move/.test(row2.value), JSON.stringify(row2));
  await ev(() => { Store.settings.groupsOnOk = true; });
  if (await ev(() => Views.zone) !== 'groups') await press('left');
  const before = await ev(() => Views.group);
  await press('down', 2); await page.waitForTimeout(600);
  ok('with When you press OK, moving through the groups doesn\'t show them', await ev(() => Views.group) === before && await ev(() => Views.zone) === 'groups', await ev(() => Views.group));
  await press('ok');
  ok('...and OK shows the group', await ev(() => Views.group) !== before && await ev(() => Views.zone) === 'channels');
  // Issue #586: the group bar with When you press OK: Right names the next group, OK opens it (it played the channel under it).
  await ev(() => { Store.settings.liveLayout = 'bar'; Views.applyLook(); });
  const b3 = await ev(() => Views.group), playing0 = await ev(() => Player.playing);
  await press('right'); await page.waitForTimeout(600);
  ok('#586: on the bar with When you press OK, Right leaves the channels as they are', await ev(() => Views.group) === b3);
  await press('ok');
  ok('#586: ...and OK opens the bar\'s group, not a channel', await ev(() => Views.group) !== b3 && !!(await ev(() => Player.playing)) === !!playing0, await ev(() => Views.group));
  await ev(() => { Store.settings.liveLayout = 'columns'; Views.applyLook(); });
  await ev(() => { Store.settings.groupsOnOk = false; });
  await press('left'); const b2 = await ev(() => Views.group);   // from the channels, Left goes back to the groups
  await press('down'); await page.waitForTimeout(600);
  ok('As you move (the default): the group shows while moving, as before', await ev(() => Views.group) !== b2);
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
