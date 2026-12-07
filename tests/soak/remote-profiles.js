/* Remote profiles (app/js/keymap.js profiles, Settings > Remote and buttons): whole sets of buttons at once.
   - The order and the one marked as suiting the remote depend on the device: an LG TV (Magic Remote once its
     pointer is seen), a box with a colour-button remote (a Magic Remote paired to it) or one without.
   - Picking one sets every button, and changed() says when a button was set by hand since.
   - Reset every button goes back to the device's own profile.
     npm run serve &  node tests/soak/remote-profiles.js */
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
  const list = () => ev(() => Keymap.profiles().map((p) => p.id + (p.fits ? '*' : '')).join(','));

  // An LG TV.
  let r = await list();
  ok('an LG TV: LG remote (suits it), Magic Remote, TiviMate-style, Minimal', r === 'standard*,magic,classic,kids', r);
  r = await ev(() => { Store.settings.sawPointer = true; return Keymap.profiles().filter((p) => p.fits).map((p) => p.id).join(); });
  ok('...the Magic Remote suits it once its pointer is seen', r === 'magic', r);
  r = await ev(() => [Keymap.profile(), Keymap.changed()]);
  ok('out of the box: the device\'s own profile, nothing changed', r[0] === 'standard' && r[1] === false, JSON.stringify(r));

  r = await ev(() => { Keymap.useProfile('magic'); return [Keymap.profile(), Keymap.get('player', 'long:red'), Keymap.get('player', 'long:yellow'), Keymap.get('guide', 'long:blue'), Keymap.changed(), Store.settings.remoteKind]; });
  ok('Magic Remote: Hold Red records, Hold Yellow pauses, Hold Blue details in the guide', JSON.stringify(r) === '["magic","record","playpause","details",false,"magic"]', JSON.stringify(r));
  r = await ev(() => { Keymap.set('player', 'green', 'search'); return Keymap.changed(); });
  ok('...a button set by hand counts as changed', r === true);

  r = await ev(() => { Keymap.useProfile('classic'); return [Keymap.get('player', 'ok'), Keymap.get('player', 'long:ok'), Keymap.get('player', 'left'), Keymap.get('player', 'green'), Keymap.changed()]; });
  ok('TiviMate-style: OK the channel list, Hold OK options, Left last channel; the hand-set Green is replaced', JSON.stringify(r) === '["list","menu","last","guide",false]', JSON.stringify(r));

  r = await ev(() => { Keymap.useProfile('kids'); return [Keymap.get('player', 'ok'), Keymap.get('player', 'up'), Keymap.get('player', 'rec'), Keymap.get('player', 'long:ok'), Keymap.get('player', 'blue'), Keymap.get('guide', 'red'), Keymap.get('guide', 'rec'), Keymap.get('list', 'blue'), Keymap.get('list', 'ok'), Keymap.changed()]; });
  ok('Minimal: channels and the channel list; Record, Settings and the colours do nothing; OK in lists still works', JSON.stringify(r) === '["list","chprev","none","none","none","none","none","none",null,false]', JSON.stringify(r));

  r = await ev(() => { Keymap.reset(); return [Keymap.profile(), Keymap.get('player', 'rec'), Keymap.changed()]; });
  ok('Reset every button: back to the device\'s own profile', JSON.stringify(r) === '["standard","record",false]', JSON.stringify(r));

  // A box: what the remote connected has decides the order.
  const box = (answer) => ev((a) => {
    Platform.android = true; Platform.remotes = () => a;
    Store.settings.sawKeys = {}; Store.settings.sawColors = false;
    window.dispatchEvent(new CustomEvent('tivibro-remotes'));
  }, answer);
  const keys = (on) => { const k = {}; ['ok', 'back', 'menu', 'red', 'green', 'yellow', 'blue', 'playpause', 'star'].forEach((x) => { k[x] = on.indexOf(x) >= 0; }); return k; };
  await box({ remotes: [{ name: 'mini keyboard', vendor: 0x1997, product: 0x2433, keys: keys(['ok', 'back', 'red', 'green', 'yellow', 'blue']) }], maker: 'NVIDIA' });
  r = await list();
  ok('a box with a colour-button remote (a Magic Remote paired): Magic Remote first, and suits it', r === 'standard,magic*,box,classic,kids', r);
  await box({ remotes: [{ name: 'SHIELD Remote', vendor: 0x0955, keys: keys(['ok', 'back', 'menu', 'playpause']) }], maker: 'NVIDIA' });
  r = await list();
  ok('a box with its own remote (no colours): Box remote first, and suits it', r === 'standard,box*,magic,classic,kids', r);
  r = await ev(() => { Keymap.useProfile('box'); return [Keymap.get('player', 'long:star'), Keymap.get('player', 'long:playpause'), Keymap.get('player', 'menu'), Keymap.get('player', 'long:back'), Keymap.changed(), Store.settings.remoteKind]; });
  ok('Box remote: Hold star the last channel, Hold Play the audio track, and the box\'s Menu and Hold Back', JSON.stringify(r) === '["last","audio","menu","guide",false,""]', JSON.stringify(r));
  r = await ev(() => { Keymap.useProfile('kids'); return [Keymap.get('player', 'menu'), Keymap.get('player', 'star'), Keymap.get('player', 'long:back'), Keymap.changed()]; });
  ok('Minimal on a box: Menu, the star and Hold Back do nothing too', JSON.stringify(r) === '["none","none","none",false]', JSON.stringify(r));

  await b.close();
  ok('no page errors', !errs.length, errs.join(' | '));
  console.log(fails ? fails + ' failed' : 'all remote profile checks passed');
  process.exit(fails ? 1 : 0);
})();
