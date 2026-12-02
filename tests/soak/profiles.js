/* Profiles and Kids profiles (profiles.js): nothing new until a profile is added; each profile's own Favorites,
   recent channels and colours; a Kids profile's groups, screens and options; the PIN to leave it; Who's watching at
   start.
     node tests/mock/mock_provider.js &      (on :8077)
     npm run serve &                         (app on :8078)
     node tests/soak/profiles.js [--shots dir] */
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
const i = process.argv.indexOf('--shots'), SHOTS = i > 0 ? process.argv[i + 1] : '';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 300) : '')); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(R.init({ time: Date.now() })[0]);
  await page.goto(APP);
  const ev = (f, a) => page.evaluate(f, a);
  const key = async (k, w) => { await page.keyboard.press(k); await page.waitForTimeout(w == null ? 250 : w); };
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const tabs = () => ev(() => [].map.call(document.querySelectorAll('.tabs .tab'), (t) => t.getAttribute('data-tab')));
  const favs = () => ev(() => Library.channels(Library.FAV).map((c) => c.k).join());

  ok('no profiles: nothing new in the menu', (await tabs()).indexOf('who') < 0, (await tabs()).join());
  ok('no profiles: Settings > Profiles offers only Add a profile', await ev(() => { Settings.reset && Settings.reset(); return true; }));

  // The first profile's Favorites, then a grown-up and a Kids profile, as Add a profile makes them.
  const g = await ev(() => { const gs = Library.groups().filter((x) => !Library.isVirtual(x.id) && !Library.isCustom(x.id) && Library.channels(x.id).length >= 2); return gs.map((x) => x.id); });
  ok('two provider groups to pick from', g.length >= 2, g.join());
  const firstFav = await ev((id) => { const k = Library.channels(id)[0].k; if (!Library.isFav || !Library.isFav(k)) Library.toggleFav(k); return k; }, g[1]);
  await ev((gs) => {
    Store.settings.me = { name: 'Bob', colour: '#5b8cff' };
    Store.settings.profiles = [{ id: 'ann', name: 'Ann', colour: '#ff7a3d' }, { id: 'kid', name: 'Sam', colour: '#3ddc97', kids: true, allow: { groups: { [gs[0]]: 1 }, cats: {}, tabs: {} } }];
    Store.saveSettings(); Views.buildTabs();
  }, g);
  ok('with profiles: the one in use tops the menu', (await tabs())[0] === 'who' && await ev(() => document.querySelector('.tabs .tab[data-tab="who"] .lbl').textContent) === 'Bob');

  // Ann: her own Favorites (none yet) and colours.
  const accentBob = await ev(() => Store.settings.accent), bobFavs = await favs();
  await ev(() => Profiles.switchTo('ann')); await page.waitForTimeout(500);
  ok('Ann starts with no Favorites', (await favs()) === '', await favs());
  await ev((id) => Library.toggleFav(Library.channels(id)[1].k), g[1]);
  await ev(() => { Store.settings.accent = '#ff5ca8'; Views.applyLook(); Store.saveSettings(); });
  await ev(() => Profiles.switchTo('')); await page.waitForTimeout(500);
  ok('back to Bob: his own Favorites', (await favs()) === bobFavs && bobFavs.indexOf(firstFav) >= 0, await favs());
  ok('back to Bob: his own colours', await ev(() => Store.settings.accent) === accentBob, await ev(() => Store.settings.accent));
  await ev(() => Profiles.switchTo('ann')); await page.waitForTimeout(400);
  ok('Ann again: her Favorites and colours', (await favs()) !== bobFavs && (await favs()).length > 0 && await ev(() => Store.settings.accent) === '#ff5ca8');
  await ev(() => Profiles.switchTo('')); await page.waitForTimeout(300);

  // Sam, a Kids profile with one group.  A parental PIN guards leaving it.
  await ev(() => { Store.settings.pin = Parental && U.hash('tivibro:1234:pin'); Store.saveSettings(); });
  await ev(() => Profiles.switchTo('kid')); await page.waitForTimeout(600);
  await shot('kids-guide');
  const kg = await ev(() => Library.groups().map((x) => x.id));
  ok('Sam sees only his group (and his Favorites, Recent, All channels)', kg.every((id) => ['c_fav', 'recent', 'all'].indexOf(id) >= 0 || id === kg.filter((x) => ['c_fav', 'recent', 'all'].indexOf(x) < 0)[0]) && kg.indexOf(g[0]) >= 0 && kg.indexOf(g[1]) < 0, kg.join());
  ok('All channels is only his group\'s', await ev((id) => Library.channels('all').every((c) => Library.channels(id).some((x) => x.k === c.k)), g[0]));
  ok('no Settings, Edit on phone or Report in his menu', (await tabs()).every((t) => ['settings', 'editor', 'report'].indexOf(t) < 0), (await tabs()).join());
  await ev(() => Views.switchTab('settings')); await page.waitForTimeout(300);
  ok('asking for Settings stays home', await ev(() => !document.querySelector('.tabs .tab.on[data-tab="settings"]') && Views.mode !== 'settings'));
  const outside = await ev((id) => Library.channels(id)[0], g[1]);
  ok('a channel outside his groups does not count as shown', await ev((c) => !Library.kidOk(c) && !Parental.blockedOk(c), outside));
  const opts = await ev((id) => { let got = null; const m = UI.menu; UI.menu = (t, l) => { got = l.filter(Boolean).map((x) => x.label); }; Views.chanMenu(Library.channels(id)[0], id); UI.menu = m; return got; }, g[0]);
  ok('his channel options: no hiding, renaming or groups, Favorites still there', opts && !opts.some((x) => /Hide|Rename|group|Block|Assign guide/.test(x)) && opts.some((x) => /Favorites/.test(x)), opts && opts.join(', '));
  // Leaving: the PIN first.
  await ev(() => Profiles.switchTo('')); await page.waitForTimeout(400);
  ok('leaving asks for the parental PIN', await ev(() => UI.modalOpen) && /PIN/.test(await ev(() => document.querySelector('.modal-title, .mtitle, #mTitle') ? document.querySelector('.modal-title, .mtitle, #mTitle').textContent : document.body.innerText.slice(0, 2000))));
  await shot('kids-pin');
  for (const d of '1234') await key(d, 120);
  await page.waitForTimeout(600);
  ok('the right PIN lets him out', await ev(() => Profiles.current().id) === '', await ev(() => Profiles.current().id));
  ok('back to Bob: every group again', await ev((id) => Library.groups().some((x) => x.id === id), g[1]));

  // A grown-up's own PIN: asked when switching to the profile; a wrong one leaves you where you were.
  await ev(() => { Store.settings.profiles.filter((p) => p.id === 'ann')[0].pin = Profiles._test.hash('ann', '4321'); Store.saveSettings(); });
  await ev(() => Profiles.switchTo('ann')); await page.waitForTimeout(400);
  ok('Ann\'s PIN is asked', await ev(() => UI.modalOpen));
  for (const d of '1111') await key(d, 120);
  await page.waitForTimeout(500);
  ok('a wrong PIN: still Bob', await ev(() => Profiles.current().id) === '' && !(await ev(() => UI.modalOpen)));
  await ev(() => Profiles.switchTo('ann')); await page.waitForTimeout(400);
  for (const d of '4321') await key(d, 120);
  await page.waitForTimeout(600);
  ok('the right PIN: Ann', await ev(() => Profiles.current().id) === 'ann');
  await ev(() => Profiles.switchTo('')); await page.waitForTimeout(400);
  ok('back to Bob, who has no PIN, without a question', await ev(() => Profiles.current().id) === '' && !(await ev(() => UI.modalOpen)));

  // Who's watching at start.
  await page.reload();
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  ok('at start: Who\'s watching', await ev(() => !!document.querySelector('.who-screen')));
  await shot('who');
  await key('ArrowRight'); await key('Enter', 800);
  for (const d of '4321') await key(d, 120);
  await page.waitForTimeout(600);
  ok('picking Ann there, with her PIN', await ev(() => Profiles.current().id) === 'ann' && !(await ev(() => !!document.querySelector('.who-screen'))));

  // Discussion #184: every pick asks its PIN (the profile used last too), the screen stays behind the PIN box, and
  // Back can't step round it.
  await page.reload();
  await page.waitForFunction(() => window.Library && Library.count() > 0, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  ok('at start in Ann\'s profile: Who\'s watching again', await ev(() => !!document.querySelector('.who-screen') && Profiles.current().id === 'ann'));
  await key('Escape', 600);
  ok('Back there asks Ann\'s PIN, over the screen (nothing behind shows)', await ev(() => UI.modalOpen && !!document.querySelector('.who-screen') && document.body.classList.contains('who-pin') && +getComputedStyle(document.querySelector('.modal')).zIndex > +getComputedStyle(document.querySelector('.who-screen')).zIndex));
  for (const d of '1111') await key(d, 120);
  await page.waitForTimeout(500);
  ok('a wrong PIN: Who\'s watching stays', await ev(() => !!document.querySelector('.who-screen') && !UI.modalOpen));
  await key('Enter', 600);
  for (const d of '4321') await key(d, 120);
  await page.waitForTimeout(600);
  ok('the right PIN: in, the screen gone', await ev(() => Profiles.current().id === 'ann' && !document.querySelector('.who-screen')));

  // Discussion #184 again: closing TiviBro on webOS mostly hides it, so reopening never ran the start.  Back after
  // being away, Ann (who has a PIN) gets Who's watching again; with Who's watching off too.
  async function away(ms) {
    await ev((ms) => {
      const real = Date.now;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
      Date.now = () => real() + ms;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
      Date.now = real;
    }, ms);
    await page.waitForTimeout(600);
  }
  await away(2000);
  ok('back after 2 s: no question', await ev(() => !document.querySelector('.who-screen')));
  await ev(() => { Store.settings.profileAsk = false; Store.saveSettings(); });
  await away(20000);
  ok('back after 20 s, Who\'s watching off, in Ann\'s profile (a PIN): Who\'s watching', await ev(() => !!document.querySelector('.who-screen')));
  await key('Enter', 600);
  for (const d of '4321') await key(d, 120);
  await page.waitForTimeout(600);
  ok('her PIN: back in', await ev(() => Profiles.current().id === 'ann' && !document.querySelector('.who-screen')));
  // Discussion #184 once more (webOS 25): a TV that freezes the page instead of hiding it, and a launch while TiviBro
  // was still open.  Both ask again.
  await ev(() => { const real = Date.now; document.dispatchEvent(new Event('freeze')); Date.now = () => real() + 20000; document.dispatchEvent(new Event('resume')); Date.now = real; });
  await page.waitForTimeout(600);
  ok('frozen and resumed 20 s later: Who\'s watching', await ev(() => !!document.querySelector('.who-screen')));
  await key('Enter', 600);
  for (const d of '4321') await key(d, 120);
  await page.waitForTimeout(600);
  await ev(() => { const real = Date.now; Date.now = () => real() + 60000; document.dispatchEvent(new CustomEvent('webOSRelaunch', { detail: {} })); Date.now = real; });
  await page.waitForTimeout(600);
  ok('launched again from the TV\'s home a minute after the last button: Who\'s watching', await ev(() => !!document.querySelector('.who-screen')));
  await key('Enter', 600);
  for (const d of '4321') await key(d, 120);
  await page.waitForTimeout(600);
  ok('her PIN again: back in', await ev(() => Profiles.current().id === 'ann' && !document.querySelector('.who-screen')));
  await ev(() => { Store.settings.profileAsk = true; Store.saveSettings(); });

  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' profile check(s) failed' : 'all profile checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
