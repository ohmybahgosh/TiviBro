/* Android TV box remotes (app/js/keymap.js, android/tv Remotes.kt): what each box's remote has decides the
   buttons TiviBro offers and shows hints for, with the box's answer (Platform.remotes) stood in for here.
   - An LG TV: every button counts.
   - A remote Android can't name (the generic layout claims Menu, play and channel keys): colours as claimed, the
     rest only once pressed here.
   - Known remotes by name or USB ids (onn: CH only, its star and Live TV belong to Google TV), and by the box's maker when none is listed
     (a Fire TV's remote can stay hidden: Menu and play keys, no colours).
   - Box defaults: Menu opens the options, star is Favorite, Hold Back goes to the channels.
     npm run serve &  node tests/soak/box-remotes.js */
'use strict';
const { chromium } = require('playwright');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 400) : '')); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(APP);
  await page.waitForFunction(() => window.Keymap && window.Platform && window.Store && Store.settings, null, { timeout: 60000 });
  const ev = (f, a) => page.evaluate(f, a);

  ok('an LG TV: no remote list, every button counts', await ev(() => Keymap.has('red') === null && Keymap.colors() === true));

  // From here on a box, whose answer each case sets.
  const box = (answer) => ev((a) => {
    Platform.android = true; Platform.remotes = () => a;
    Store.settings.sawKeys = {}; Store.settings.sawColors = false;
    window.dispatchEvent(new CustomEvent('tivibro-remotes'));
  }, answer);
  const keys = (on) => { const k = {}; ['ok', 'back', 'menu', 'info', 'guide', 'red', 'green', 'yellow', 'blue', 'playpause', 'rew', 'ff', 'stop', 'rec', 'chup', 'chdown', 'numbers', 'star'].forEach((x) => { k[x] = on.indexOf(x) >= 0; }); return k; };

  await box({ remotes: [{ name: '  mini keyboard', vendor: 1, product: 2, keyboard: false, keys: keys(['ok', 'back', 'menu', 'playpause', 'chup', 'star']) }], maker: 'NVIDIA' });
  let r = await ev(() => [Keymap.remoteName(), Keymap.has('red'), Keymap.colors(), Keymap.has('menu'), Keymap.buttonsHere().map((x) => x[0])]);
  ok('a remote Android can\'t name: no colours, and Menu not offered before it\'s pressed', r[0] === 'mini keyboard' && r[1] === false && r[2] === false && r[3] === false && r[4].indexOf('menu') < 0, JSON.stringify(r));
  r = await ev(() => { Keymap.saw('menu'); return [Keymap.has('menu'), Keymap.buttonsHere().some((x) => x[0] === 'menu'), Keymap.has('stop')]; });
  ok('...once Menu is pressed it counts (and only it)', r[0] === true && r[1] && r[2] === false, JSON.stringify(r));

  await box({ remotes: [{ name: 'onn Remote', vendor: 0x0957, product: 0x0031, keys: keys(['ok', 'back', 'menu', 'guide', 'chup', 'chdown', 'playpause']) }], maker: 'onn' });
  r = await ev(() => ['star', 'guide', 'chup', 'menu', 'playpause', 'red'].map((k) => Keymap.has(k)).concat(Keymap.remoteName()));
  ok('the onn remote: CH only; its star and Live TV buttons are Google TV\'s, and no Menu, play keys or colours', JSON.stringify(r) === '[false,false,true,false,false,false,"onn remote"]', JSON.stringify(r));

  await box({ remotes: [], maker: 'Amazon', model: 'AFTKA' });
  r = await ev(() => ['menu', 'playpause', 'rew', 'red', 'star'].map((k) => Keymap.has(k)).concat(Keymap.remoteName()));
  ok('a Fire TV with its remote not listed: the Fire TV remote (Menu, play keys; no colours or star)', JSON.stringify(r) === '[true,true,true,false,false,"Fire TV remote"]', JSON.stringify(r));

  r = await ev(() => [Keymap.get('guide', 'menu'), Keymap.get('guide', 'star'), Keymap.get('guide', 'long:back'), Keymap.get('player', 'long:menu')]);
  ok('box defaults: Menu options, star Favorite, Hold Back the channels, Hold Menu stream info', r[0] === 'menu' && r[1] === 'fav' && r[2] === 'live' && r[3] === 'streaminfo', JSON.stringify(r));

  await box({ remotes: [{ name: 'Some Remote', vendor: 9, product: 9, keys: keys(['ok', 'back', 'red', 'green', 'yellow', 'blue']) }], maker: 'Generic' });
  ok('a remote with colour buttons: they show at once', await ev(() => Keymap.has('red') === true && Keymap.colors() === true));

  await b.close();
  ok('no page errors', !errs.length, errs.join(' | '));
  console.log(fails ? fails + ' failed' : 'all box remote checks passed');
  process.exit(fails ? 1 : 0);
})();
