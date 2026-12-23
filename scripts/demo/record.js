/* Records the demo clips and screenshots used in the README and the user guide.
     node scripts/demo/record.js [scene ...]     (all scenes when none are named)
   Needs, running locally: tests/mock/mock_provider.js (8077), tests/mock/relay_dev.js (47811)
   and a static server for app/ on 8078 (npm run serve does the last two).
   Writes raw recordings to docs/media/raw/ (git-ignored); scripts/demo/encode.sh turns them
   into the GIFs and MP4s.  The clock is set to 8:05pm so the guide looks like prime time, and a
   small banner shows which remote button is pressed. */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const RAW = path.join(ROOT, 'docs', 'media', 'raw'), SHOTS = path.join(ROOT, 'docs', 'screenshots');
const APP = process.env.DEMO_APP || 'http://127.0.0.1:8078/index.html';
const EDITOR = process.env.DEMO_EDITOR || 'http://127.0.0.1:8787/';
const want = name => process.argv.length <= 2 || process.argv.indexOf(name) > 1;
fs.mkdirSync(RAW, { recursive: true }); fs.mkdirSync(SHOTS, { recursive: true });

function primeTime() { const d = new Date(); d.setHours(20, 4, 30, 0); return d.getTime(); }
const SETTINGS = { meter: 'off', updateAuto: false, playlists: [{ id: 'p1', name: 'Demo provider', type: 'xtream', server: 'http://127.0.0.1:8077', user: 'demo', pass: 'demo', providerEpg: 'xmltv', epgDays: 1 }], active: 'p1' };
const EDITS = {
  custom: [{ id: 'c_fav', name: 'Favorites', items: ['x1', 'x12', 'x30', 'x44', 'x48', 'x20'] }, { id: 'c_game', name: 'Game Day', items: ['x11', 'x12', 'x13', 'x15', 'x16'] }],
  hiddenGroups: { x13: 1, x14: 1 }, hiddenChannels: { x17: 1, x18: 1 }
};

const KEYS = {
  ArrowRight: '▶', ArrowLeft: '◀', ArrowUp: '▲', ArrowDown: '▼', Enter: 'OK', Escape: 'BACK', PageUp: 'CH +', PageDown: 'CH −',
  g: '<i style="background:#3fa85f"></i>GREEN', m: '<i style="background:#d6453d"></i>RED', y: '<i style="background:#e0b630"></i>YELLOW', b: '<i style="background:#3d79d6"></i>BLUE', i: 'INFO'
};
const CODES = { play: [415, '▶❙❙ PLAY'], rew: [412, '◀◀ REW'], ff: [417, '▶▶ FF'], red: [403, '<i style="background:#d6453d"></i>RED'], green: [404, '<i style="background:#3fa85f"></i>GREEN'], yellow: [405, '<i style="background:#e0b630"></i>YELLOW'], blue: [406, '<i style="background:#3d79d6"></i>BLUE'], info: [457, 'INFO'] };

// TB_LANG=ru node tests/soak/<test>.js: the same test with TiviBro in another language (for page errors
// and layout; checks that read English text then fail, which is expected).
const DEMO_VERSION = (() => { try { return require('child_process').execSync('git describe --tags --abbrev=0 --match "v*-*"', { cwd: ROOT }).toString().trim().replace(/^v/, ''); } catch (e) { return '0.6.0-alpha.1'; } })();
function init(opts) {
  // Runs in the page before the app: fixed prime-time clock, demo data, and the key banner.
  return [`(() => {
    const OFF = ${opts.time} - Date.now(), RD = Date;
    class D extends RD { constructor(...a) { if (!a.length) super(RD.now() + OFF); else super(...a); } static now() { return RD.now() + OFF; } }
    window.Date = D;
    // As a release reads (a checkout says 0.6.0, which hides the phone app): the newest tag.
    Object.defineProperty(window, 'TIVIBRO_VERSION', { get: function () { return ${JSON.stringify(DEMO_VERSION)}; }, set: function () {}, configurable: true });
    window.close = function () { window.__exitTried = (window.__exitTried || 0) + 1; };   // Back twice must not end a recording
    ${opts.fresh ? `if (!sessionStorage.getItem('demoInit')) { localStorage.clear(); sessionStorage.setItem('demoInit', '1'); }` : `if (!sessionStorage.getItem('demoInit')) { localStorage.clear();
      localStorage.setItem('tivibro.settings', ${JSON.stringify(JSON.stringify(Object.assign({}, SETTINGS, process.env.TB_LANG ? { lang: process.env.TB_LANG } : {}, opts.settings || {})))});
      localStorage.setItem('tivibro.edits.p1', ${JSON.stringify(JSON.stringify(EDITS))});
      sessionStorage.setItem('demoInit', '1'); }`}
    localStorage.setItem('tivibro.devRelay', '47811');
    localStorage.setItem('tivibro.alphaNote', '1');   // the alpha note (app.js) seen: it would sit over the recordings and the soaks
    // The recordings are remote-only: keep stray pointer events from opening the side menu.
    ['mousemove', 'mouseover', 'mouseout', 'mouseenter', 'mouseleave'].forEach(t => addEventListener(t, e => e.stopImmediatePropagation(), true));
    addEventListener('DOMContentLoaded', () => {
      const s = document.createElement('style');
      s.textContent = '#demoKey{position:fixed;right:56px;top:86px;transform:translateY(-14px);opacity:0;z-index:99999;display:flex;align-items:center;gap:18px;padding:12px 26px 12px 14px;border-radius:999px;background:rgba(11,14,26,.92);border:2px solid #5b8cff;color:#e8ecf8;font:600 30px Inter,system-ui,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.6);transition:opacity .18s,transform .18s;pointer-events:none;white-space:nowrap}' +
        '#demoKey.on{opacity:1;transform:translateY(0)}#demoKey b{display:inline-flex;align-items:center;gap:10px;min-width:64px;justify-content:center;padding:6px 16px;border-radius:14px;background:#e8ecf8;color:#0b0e1a;font-weight:800;font-size:26px}' +
        '#demoKey b i{width:18px;height:18px;border-radius:50%;display:inline-block}#demoKey span:empty{display:none}';
      document.head.appendChild(s);
      const k = document.createElement('div'); k.id = 'demoKey'; k.innerHTML = '<b></b><span></span>'; document.body.appendChild(k);
      let t = 0;
      window.__key = (label, caption) => { k.firstChild.innerHTML = label; k.lastChild.textContent = caption || ''; k.classList.add('on'); clearTimeout(t); t = setTimeout(() => k.classList.remove('on'), caption ? 1900 : 900); };
    });
  })();`];
}

// Remote-control helpers for a TV page: press shows the key banner, quiet does not.
function helpers(page) {
  const press = async (key, caption, wait) => {
    if (CODES[key]) {
      await page.evaluate(([l, c]) => window.__key && window.__key(l, c), [CODES[key][1], caption || '']);
      await page.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, CODES[key][0]);
    } else {
      await page.evaluate(([l, c]) => window.__key && window.__key(l, c), [KEYS[key] || key.toUpperCase(), caption || '']);
      await page.keyboard.press(key);
    }
    await page.waitForTimeout(wait == null ? 650 : wait);
  };
  const shot = n => page.screenshot({ path: path.join(SHOTS, n + '.png') });
  const say = async (caption, ms) => { await page.evaluate(c => window.__key && window.__key('ⓘ', c), caption); await page.waitForTimeout(ms || 1600); };
  const hold = async (caption) => { await page.evaluate(c => window.__key && window.__key('HOLD OK', c), caption || ''); await page.keyboard.down('Enter'); await page.waitForTimeout(800); await page.keyboard.up('Enter'); await page.waitForTimeout(700); };
  const quiet = async (key, wait) => { await page.keyboard.press(key); await page.waitForTimeout(wait == null ? 400 : wait); };
  // Getting around, by watching where the focus is rather than counting presses.
  const ev = (f, a) => page.evaluate(f, a);
  const focusText = sel => ev(s => { const l = document.querySelectorAll(s); const f = l[l.length - 1]; return f ? f.innerText.trim() : ''; }, sel);
  const inMenu = () => ev(() => /choose a screen/.test((document.getElementById('hints') || {}).innerText || ''));
  const MENU = ['Guide', 'Channels', 'Movies', 'Shows', 'Search', 'Settings'];
  const open = async (name, wait) => {
    for (let i = 0; i < 8 && !(await inMenu()); i++) {
      const st = await ev(() => ({ modal: UI.modalOpen, full: Views.full }));
      await quiet(st.modal || st.full ? 'Escape' : 'ArrowLeft', 350);
    }
    await press('ArrowLeft', 'Menu', 500);
    for (let i = 0; i < 8; i++) {
      const cur = (await focusText('.focus')).split('\n')[0];
      if (cur === name) break;
      await quiet(MENU.indexOf(cur) > MENU.indexOf(name) ? 'ArrowUp' : 'ArrowDown', 250);
    }
    await press('Enter', name, wait == null ? 1500 : wait);
  };
  /* A Settings section by its name, as a viewer gets there from Settings' home (the list on the left now holds
     the page's parts, not the sections, so it's opened the way the home's cards open it).  enter: into its rows. */
  const section = async (name, enter, silent) => {
    if ((await ev(() => Views.tab)) !== 'settings') await open('Settings', 1000);
    const id = await ev(n => { const s = Settings.phone.sections().filter(x => x.title === n)[0]; return s ? s.id : ''; }, name);
    if (!id) throw new Error('no settings section: ' + name);
    await ev(i => Settings.section(i), id); await page.waitForTimeout(silent ? 300 : 700);
    if (enter) { if (silent) await quiet('ArrowRight', 500); else await press('ArrowRight', name, 900); }
  };
  const row = async label => {
    for (const dir of ['ArrowUp', 'ArrowDown']) for (let i = 0; i < 160; i++) { if ((await focusText('#setBody .opt.focus .ol')).indexOf(label) === 0) return; await quiet(dir, 50); }
    throw new Error('no settings row: ' + label);
  };
  /* A row of the open menu by its name.  Menus with tabs (Options: Sound and picture, Channel, Organize, Guide)
     are looked through tab by tab, ▶ to the next one. */
  const pick = async (label, caption, wait) => {
    const here = async () => (await focusText('#modal .focus')).indexOf(label) === 0;
    const tabs = await ev(() => document.querySelectorAll('#modal .mtabs > div').length) || 1;
    let found = false;
    for (let t = 0; t < tabs && !found; t++) {
      if (t) await quiet('ArrowRight', 300);
      for (let i = 0; i < 24 && !(found = await here()); i++) await quiet('ArrowDown', 120);
    }
    await press('Enter', caption || label, wait);
  };
  const qp = async (label, wait) => {
    await press('Enter', 'Quick menu', 800);
    for (let i = 0; i < 16; i++) { if ((await focusText('#qpanel .focus')).indexOf(label) >= 0) break; await quiet('ArrowRight', 220); }
    await press('Enter', label, wait);
  };
  const digits = async (s, caption) => { await ev(c => window.__key && window.__key('0 to 9', c), caption || ''); for (const d of s) { await page.keyboard.press(d); await page.waitForTimeout(250); } };
  const full = async (k) => { await ev(k => Views.startChannel(Library.find(k), false, () => Views.goFull()), k); await page.waitForTimeout(3500); };
  // A few reminders on real programmes later tonight, so the reminder lists have something to show.
  const seedReminders = () => ev(() => {
    const now = Date.now(), seen = {}, titles = {}, picks = [], byKey = {};
    Library.data.channels.forEach(c => { const g = Epg.keyOf(c); if (g && !byKey[g]) byKey[g] = c; });
    Epg.during(now + 20 * 60000, now + 4 * 3600e3, (g, p) => { const c = byKey[g];
      if (c && picks.length < 4 && !seen[c.k] && !titles[p.t] && p.s > now + 15 * 60000 && p.t) { seen[c.k] = titles[p.t] = 1; picks.push({ k: c.k, s: p.s, e: p.e, t: p.t }); } });
    picks.forEach(r => { if (!Store.edits.reminders.some(x => x.k === r.k && x.s === r.s)) Store.edits.reminders.push(r); });
    Store.saveEdits(); return picks.length;
  });
  return { press, shot, say, hold, quiet, open, section, row, pick, qp, digits, full, seedReminders };
}

// A visible mouse pointer for the computer-side recordings (headless recordings show none).
const CURSOR = `addEventListener('DOMContentLoaded', () => {
  const c = document.createElement('div');
  c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2l15 11-6.5 1.2L16 21l-3 1.4-3.4-6.7L4 20z" fill="#fff" stroke="#0b0e1a" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  c.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);transition:filter .1s;filter:drop-shadow(0 2px 4px rgba(0,0,0,.5))';
  document.documentElement.appendChild(c);
  addEventListener('mousemove', e => { c.style.transform = 'translate(' + (e.clientX - 5) + 'px,' + (e.clientY - 3) + 'px)'; }, true);
  addEventListener('mousedown', () => { c.style.filter = 'drop-shadow(0 0 10px #5b8cff) drop-shadow(0 0 4px #5b8cff)'; }, true);
  addEventListener('mouseup', () => { setTimeout(() => { c.style.filter = 'drop-shadow(0 2px 4px rgba(0,0,0,.5))'; }, 160); }, true);
});`;

async function scene(browser, name, opts, fn) {
  if (!want(name)) return;
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, timezoneId: 'America/Detroit', recordVideo: opts.video === false ? undefined : { dir: RAW, size: { width: 1920, height: 1080 } } });
  const t0 = Date.now();
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(init(Object.assign({ time: primeTime() }, opts))[0]);
  await page.goto(opts.url || APP);
  await page.waitForTimeout(opts.settle || 5500);
  let start = (Date.now() - t0) / 1000;
  let end = 0;
  const mark = () => { start = (Date.now() - t0) / 1000; };
  const stop = () => { end = (Date.now() - t0) / 1000; };
  const h = helpers(page);
  await fn(Object.assign({ page, mark, stop }, h));
  const v = page.video();
  await ctx.close();
  if (v) { const src = await v.path(); const dst = path.join(RAW, name + '.webm'); fs.renameSync(src, dst); fs.writeFileSync(dst + '.start', String(start)); if (end) fs.writeFileSync(dst + '.end', String(end)); else try { fs.unlinkSync(dst + '.end'); } catch (e) {} }
  console.log(`${name}: ${errs.length ? 'errors: ' + errs.join(' | ') : 'ok'}  (starts at ${start.toFixed(1)}s)`);
}

if (require.main === module) (async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });

  await scene(browser, 'guide', {}, async ({ press, shot, say }) => {
    await say('The guide is home', 1400);
    await shot('tv-guide');
    await press('ArrowDown'); await press('ArrowDown'); await press('ArrowDown', '', 800);
    await press('ArrowRight', 'Later today'); await press('ArrowRight', '', 900);
    await press('ArrowLeft'); await press('ArrowLeft', 'Back to now', 900);
    await press('Enter', 'Preview in the window', 3200);
    await shot('tv-guide-preview');
    await press('Enter', 'OK again: fullscreen', 3500);
    await shot('tv-fullscreen');
  });

  // Fullscreen: channel up/down, the info bar, the quick menu, last channel and the guide over the video.
  await scene(browser, 'zap', {}, async ({ press, shot, mark, full }) => {
    await full('x4');
    mark();
    await press('PageUp', 'Next channel', 2200);
    await press('PageUp', '', 2200);
    await press('PageDown', 'Previous channel', 2200);
    await press('ArrowRight', 'What\'s on now and next', 2600);
    await shot('tv-info');
    await press('Escape', '', 700);
    await press('Enter', 'Quick menu', 1200);
    await press('ArrowRight'); await press('ArrowRight'); await press('ArrowRight', '', 900);
    await shot('tv-quick-menu');
    await press('Escape', '', 700);
    await press('yellow', 'Last channel', 2400);
    await press('green', 'Guide over the video', 2200);
    await shot('tv-mini-guide');
  });

  // Groups: the panel beside the guide, then the menu.
  await scene(browser, 'groups', {}, async ({ press, shot }) => {
    await press('ArrowLeft', 'Groups beside the guide', 1100);
    await press('ArrowDown', '', 1000); await press('ArrowDown', '', 1200);
    await shot('tv-groups');
    await press('ArrowUp', '', 600); await press('ArrowUp', '', 600); await press('ArrowUp', '', 600); await press('ArrowUp', 'Favorites and your own groups', 1300);
    await press('ArrowRight', 'Into the group', 1600);
    await press('ArrowLeft', 'Back to the groups', 1000);
    await press('ArrowLeft', 'Menu', 1300);
    await shot('tv-menu');
    await press('ArrowRight', '', 900);
  });

  // Catch-up: rewind the guide into the past and replay a programme that already aired.
  await scene(browser, 'catchup', {}, async ({ press, shot, hold, stop }) => {
    await press('rew', 'Back in time', 900); await press('rew', '', 900); await press('rew', '', 1200);
    await shot('tv-catchup-guide');
    await hold('Programme options');
    await shot('tv-hold-menu');
    await press('Escape', '', 700);
    await press('Enter', 'Replay it from the start', 4500);
    await shot('tv-catchup-play');
    stop();
  });

  // Search across channels, programmes, movies and shows.
  await scene(browser, 'search', {}, async ({ page, press, shot, open }) => {
    await open('Search');
    await page.evaluate(() => window.__key('⌨', 'Type a few letters'));
    await page.keyboard.type('night', { delay: 230 }); await page.waitForTimeout(1800);
    await shot('tv-search');
    await press('ArrowDown', '', 700); await press('ArrowDown', '', 700); await press('ArrowDown', '', 1200);
    // Movies and shows are searched too: the Movies & Shows filter keeps just those.
    await page.evaluate(() => window.__key('⌨', 'A movie'));
    await page.evaluate(() => { const i = document.querySelector('.search-input'); i.value = ''; i.focus(); });
    await page.keyboard.type('lighthouse', { delay: 200 }); await page.waitForTimeout(1500);
    await page.evaluate(() => [].slice.call(document.querySelectorAll('.schip')).find(c => /Movies/.test(c.textContent)).click());
    await page.evaluate(() => window.__key('◀ ▶', 'Movies & Shows')); await page.waitForTimeout(2200);
  });

  // Movies and shows from the provider.
  await scene(browser, 'vod', { settle: 7000 }, async ({ press, shot, open }) => {
    await open('Movies', 2200);
    await press('ArrowRight', 'Titles', 900); await press('ArrowDown', '', 900); await press('ArrowDown', '', 1300);
    await shot('tv-movies');
    await press('ArrowLeft', 'Categories', 800); await press('ArrowDown', '', 900); await press('ArrowDown', '', 1100);
    await open('Shows', 2200);
    await press('ArrowRight', '', 900); await press('ArrowDown', '', 900);
    await press('Enter', 'Seasons and episodes', 2200);
    await shot('tv-episodes');
    await press('ArrowDown', '', 800); await press('ArrowDown', '', 1200);
  });

  // Settings: the sections, and a live look change.
  await scene(browser, 'settings', {}, async ({ press, shot, stop, quiet, open, section, row }) => {
    await open('Settings', 1400);
    await shot('tv-settings');
    await press('ArrowDown', 'The same sections on the TV, the phone and the web editor', 700);
    for (let i = 0; i < 4; i++) await press('ArrowDown', '', 600);
    await section('Appearance', true);
    await row('Accent colour'); await press('ArrowRight', 'Accent colour', 1200); await press('ArrowRight', '', 1200); await press('ArrowRight', '', 1400);
    await shot('tv-settings-look');
    await press('ArrowDown', 'Background', 900);
    await press('ArrowRight', '', 1500); await press('ArrowRight', '', 1500); await press('ArrowRight', '', 1500);
    stop();
    await quiet('ArrowRight'); await quiet('ArrowUp');
    for (let i = 0; i < 6; i++) await quiet('ArrowRight', 200);
  });

  // The Channels screen (TiviMate's classic layout) and channel options.
  // The Channels screen is off the menu by default (Green in the guide): these scenes turn it on.
  await scene(browser, 'channels', { settings: { channelsTab: true } }, async ({ press, shot, hold, open, pick }) => {
    await open('Channels', 1800);
    await press('ArrowDown', '', 900); await press('ArrowDown', '', 900); await press('ArrowDown', '', 1500);
    await shot('tv-channels');
    await hold('Channel options');
    await shot('tv-channel-options');
    await pick('Copy to group', 'Copy to one of your groups', 1200);
    await shot('tv-copy-to-group');
    await press('Escape', '', 700);
    await hold('');
    await pick('Add to Favorites', 'Add to Favorites', 1500);
    await press('ArrowLeft', 'Groups', 900);
    await press('ArrowUp', '', 700); await press('ArrowUp', 'Favorites', 1300);
    await press('ArrowRight', '', 1500);
  });

  // Backup versions: the same channel in other qualities, chosen by hand or switched to by itself.
  await scene(browser, 'versions', { settings: { channelsTab: true } }, async ({ press, shot, hold, open, pick }) => {
    await open('Channels', 1800);
    await hold('Nova News 24, in three qualities');
    await pick('Other versions', 'Other versions', 1300);
    await shot('tv-versions');
    await press('ArrowDown', '', 700);
    await press('Enter', 'Switch to the SD copy', 3500);
    await press('Enter', 'Quick menu', 1000);
    for (let i = 0; i < 4; i++) await press('ArrowRight', '', 450);
    await shot('tv-quick-versions');
    await press('Escape', '', 1200);
  });

  // When a channel stops working: switched to another version by itself, with a message.
  await scene(browser, 'failover', { video: false }, async ({ page, shot, full }) => {
    await page.route(/\/live\/[^/]+\/[^/]+\/1\.(ts|m3u8)/, r => r.fulfill({ status: 404, body: 'gone' }));
    await page.evaluate(() => { const t = document.getElementById('toast'); window.__toasts = []; new MutationObserver(() => window.__toasts.push(t.textContent)).observe(t, { childList: true, characterData: true, subtree: true }); });
    await full('x1');
    await page.waitForFunction(() => /Switched to/.test(document.getElementById('toast').textContent) && !document.getElementById('toast').classList.contains('hidden'), null, { timeout: 200000, polling: 100 });
    await page.waitForTimeout(600);
    await shot('tv-failover');
  });

  // Reminders: set one in the guide, and the question when it starts.
  await scene(browser, 'reminders', {}, async ({ page, press, shot, stop }) => {
    await press('ArrowRight', 'A programme later tonight', 900); await press('ArrowRight', '', 900);
    await press('Enter', 'Remind me when it starts', 1600);
    await shot('tv-reminder-set');
    await page.evaluate(() => { const c = Library.find('x4'); Store.edits.reminders.push({ k: c.k, s: Date.now() + 9000, e: Date.now() + 1800000, t: 'World Tonight' }); Store.saveEdits(); });
    await press('ArrowLeft', '', 700); await press('ArrowLeft', '', 700);
    await page.waitForFunction(() => UI.modalOpen && /Starting/.test(document.getElementById('modalTitle').textContent), null, { timeout: 30000 });
    await page.evaluate(() => window.__key('⏰', 'The reminder fires'));
    await page.waitForTimeout(1500);
    await shot('tv-reminder');
    await press('Enter', 'Watch it', 3500);
    stop();
  });

  // Parental controls: set a PIN, block a channel, and the PIN question when it is opened.
  await scene(browser, 'parental', { settings: { channelsTab: true } }, async ({ page, press, shot, hold, open, pick, section, digits }) => {
    await open('Settings', 1200);
    await section('Parental controls', true);
    await press('Enter', 'Set a PIN', 1000);
    await digits('1234', 'Choose a 4 digit PIN'); await page.waitForTimeout(600);
    await digits('1234', 'And again'); await page.waitForTimeout(1500);
    await shot('tv-settings-parental');
    await open('Channels', 1600);
    await press('ArrowDown', '', 700); await press('ArrowDown', '', 900);
    await hold('Channel options');
    await pick('Block', 'Block this channel', 1500);
    await press('Enter', 'Watch it', 1200);
    await shot('tv-pin');
    await digits('1234', 'Only with the PIN'); await page.waitForTimeout(3500);
  });

  // Fullscreen options: the Red menu, stream info, sleep timer and the picture's aspect.
  await scene(browser, 'options', {}, async ({ page, press, shot, mark, full, qp }) => {
    await full('x4');
    mark();
    await press('red', 'Options', 1400);
    await shot('tv-options');
    await press('Escape', '', 800);
    await qp('Stream info', 1600);
    await shot('tv-stream-info');
    await press('Escape', '', 800);
    await qp('Sleep timer', 1300);
    await shot('tv-sleep');
    await press('Escape', '', 800);
    await qp('Aspect', 1300);
    await shot('tv-aspect');
    await press('Escape', '', 1000);
  });

  // Every Settings section and the pages inside them, as screenshots.
  await scene(browser, 'settings-pages', { video: false }, async ({ page, quiet, shot, open, section, row, seedReminders }) => {
    await page.evaluate(() => WebEdit.stop());
    await seedReminders();
    await open('Settings', 2400);
    const bottom = async () => { for (let i = 0; i < 60; i++) await quiet('ArrowDown', 50); await page.waitForTimeout(400); };
    // Every section (the second overhaul: 18, nothing more than one page down), then the pages that are left.
    const S = [['Playlists and accounts', 'playlists'], ['Guide', 'guide'], ['Channels and groups', 'groups'], ['Channel and group names', 'names'],
      ['Playback', 'playback'], ['Audio and subtitles', 'audio'], ['Recording and live pause', 'recording'], ['Remote and buttons', 'remote'],
      ['Movies and shows', 'vod'], ['My media', 'my-media'], ['Reminders and watchlist', 'reminders'], ['Parental controls', 'parental'], ['Appearance', 'look'],
      ['Online services', 'keys'], ['Backups and restore points', 'backups'], ['System', 'updates']];
    for (const [name, id] of S) {
      await section(name, true, true);
      await page.waitForTimeout(id === 'backups' ? 1500 : 300);
      await shot('tv-set-' + id);
      if (id === 'playback' || id === 'groups' || id === 'guide') { await bottom(); await shot('tv-set-' + id + '-2'); }
      if (id === 'look') { await row('Theme'); await page.waitForTimeout(400); await shot('tv-set-look-2'); }
      if (id === 'updates') { await row('Report a problem'); await page.waitForTimeout(400); await shot('tv-set-diag'); }
      // Each screen's buttons and the quick menu's, further down Remote and buttons.
      if (id === 'remote') { await row('Hold OK'); await page.waitForTimeout(400); await shot('tv-set-remote-player'); await row('Quick menu buttons'); await page.waitForTimeout(400); await shot('tv-set-quick-menu'); }
    }
    const sub = async (sec, rowLabel, name, more) => { await section(sec, true, true); await row(rowLabel); await quiet('Enter', 900); if (more) await more(); await shot(name); };
    const phoneRow = async () => { try { await section('Phone app and web editor', true, true); } catch (e) { await section('Web editor', true, true); } };
    await section('System', true, true); await row('Fix a problem'); await quiet('Enter', 900); await shot('tv-set-fix');
    await phoneRow(); await page.waitForTimeout(500); await shot('tv-set-editor');
    await sub('Playlists and accounts', 'Demo provider', 'tv-set-playlist');
    await sub('Playlists and accounts', 'Demo provider', 'tv-set-playlist-2', bottom);
    await sub('Channels and groups', 'Manage groups', 'tv-set-manage-groups');
    await sub('Channels and groups', 'Event channels', 'tv-set-events');
    await sub('System', 'What this TV can play', 'tv-set-caps');
    await section('System', true, true); await row('Run connection test'); await quiet('Enter', 200); await page.waitForTimeout(7000); await shot('tv-set-diag-test'); await quiet('Escape', 600);
    await section('System', true, true); await row('View app log'); await quiet('Enter', 1200); await shot('tv-set-diag-log'); await quiet('Escape', 600);
    // The helper may still be starting: wait for it, then the editor (a picture without it is still taken).
    await page.waitForFunction(() => window.Net && Net.port, null, { timeout: 20000 }).catch(() => {});
    await page.evaluate(() => WebEdit.start().catch(() => {})); await page.waitForTimeout(1500);
    await phoneRow(); await page.waitForTimeout(1300); await shot('tv-set-editor-on');
    await page.evaluate(() => WebEdit.stop()); await page.waitForTimeout(500);
  });

  // A brand-new TV: the first screen offers setup or restore from a computer.
  await scene(browser, 'firstrun', { fresh: true, settle: 4500 }, async ({ page, press, shot }) => {
    await shot('tv-first-run');
    await toSetupButton(page, (k, w) => press(k, '', w));
    await press('Enter', 'Set up or restore from a computer', 2600);
    await shot('tv-first-run-remote');
  });

  // Fresh TV + computer: restore a locked backup onto a brand-new install.
  const backup = path.join(RAW, 'demo-backup.tivibro'), PASS = 'Lantern-Harbor-Quartz-77';
  if (want('restore') && !fs.existsSync(backup)) await makeBackup(browser, backup, PASS);
  await dual(browser, 'restore', { fresh: true, settle: 4500 }, async ({ tv, ed, mark, stop }) => {
    await toSetupButton(tv.page, tv.quiet);
    mark();
    await tv.say('A brand-new TV', 1500);
    await tv.press('Enter', 'Set up or restore from a computer', 600);
    await tv.page.waitForFunction(() => WebEdit.on, null, { timeout: 15000 });
    await tv.page.waitForTimeout(1800);
    const pw = await tv.page.evaluate(() => WebEdit.password());
    await ed.open();
    await ed.type('#pw', pw);
    await ed.click('#loginBtn', 2200);
    await ed.click('#p-welcome [data-go=backups]', 1200);
    await ed.move('#drop', 600);
    await ed.page.setInputFiles('#bFile', backup); await ed.page.waitForTimeout(1200);
    await ed.type('#rPass', PASS, 45);
    await ed.click('#rUnlock', 2200);
    await ed.click('#rGo', 900);
    await ed.click('#modal .primary, #modal button.danger', 300);
    await tv.page.waitForTimeout(9000);
    await tv.shot('tv-restored');
    stop();
  });

  // The editor and the TV side by side: hide the groups you never watch, send, and the TV follows.
  await dual(browser, 'live-edit', {}, async ({ tv, ed, mark, stop }) => {
    await tv.page.evaluate(() => WebEdit.start()); await tv.page.waitForTimeout(800);
    await tv.quiet('ArrowLeft', 600);
    for (let i = 0; i < 9; i++) await tv.quiet('ArrowDown', 150);
    const pw = await tv.page.evaluate(() => WebEdit.password());
    await ed.open();
    await ed.page.fill('#pw', pw); await ed.page.click('#loginBtn'); await ed.page.waitForTimeout(2500);
    mark();
    await ed.click('#nav [data-page=gc]', 1200);
    for (const id of ['x9', 'x10', 'x11', 'x12']) await ed.click('input[data-vis="' + id + '"]', 450);
    await ed.page.waitForTimeout(600);
    await ed.click('#cbSend', 300);
    await tv.page.waitForTimeout(4500);
    await tv.press('ArrowDown', 'UK, FR and DE groups gone', 450);
    for (let i = 0; i < 9; i++) await tv.press('ArrowDown', '', 380);
    await tv.page.waitForTimeout(1500);
    stop();
  });

  // Every page of the web editor, as screenshots (1440x860).
  if (want('editor')) await editorShots(browser);
  else if (want('feeds')) await feedsShot(browser);

  await browser.close();
})();

// First-run screen: walk the focus down to the "Set up or restore from a computer" button.
async function toSetupButton(page, key) {
  const focused = () => page.evaluate(() => { const f = document.querySelector('.focus'); return f ? f.textContent : ''; });
  for (let i = 0; i < 14 && !/^Set up or restore/.test(await focused()); i++) await key(/View log/.test(await focused()) ? 'ArrowRight' : 'ArrowDown', 280);
}

// Makes the locked backup the restore scene loads: a seeded TV, its editor, and the Backup page.
function stopEditor() {
  return new Promise(res => { const r = require('http').request({ host: '127.0.0.1', port: 47811, path: '/editor/stop', method: 'POST', headers: { 'Content-Type': 'application/json' } }, x => { x.resume(); x.on('end', res); }); r.on('error', res); r.end('{}'); });
}

async function makeBackup(browser, file, pass) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, timezoneId: 'America/Detroit', acceptDownloads: true });
  const tv = await ctx.newPage();
  await tv.addInitScript(init({ time: primeTime() })[0]);
  await tv.goto(APP); await tv.waitForTimeout(5000);
  await tv.evaluate(() => WebEdit.start()); await tv.waitForTimeout(800);
  const pw = await tv.evaluate(() => WebEdit.password());
  const ed = await ctx.newPage();
  await ed.goto(EDITOR); await ed.fill('#pw', pw); await ed.click('#loginBtn'); await ed.waitForTimeout(2000);
  await ed.click('#nav [data-page=backups]'); await ed.fill('#bPass', pass); await ed.fill('#bPass2', pass);
  const [dl] = await Promise.all([ed.waitForEvent('download'), ed.click('#bDown')]);
  await dl.saveAs(file);
  await tv.evaluate(() => WebEdit.stop());
  await ctx.close();
  console.log('backup: ' + path.basename(file));
}

// Two windows recorded together: the TV (1920x1080) and a computer browser (1280x720).
async function dual(browser, name, opts, fn) {
  if (!want(name)) return;
  await stopEditor();   // a TV from an earlier scene may have left it running with its own password
  const tvCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, timezoneId: 'America/Detroit', recordVideo: { dir: RAW, size: { width: 1920, height: 1080 } } });
  const tvT0 = Date.now();
  const tvPage = await tvCtx.newPage();
  const errs = []; tvPage.on('pageerror', e => errs.push('tv: ' + e.message));
  await tvPage.addInitScript(init(Object.assign({ time: primeTime() }, opts))[0]);
  await tvPage.goto(APP); await tvPage.waitForTimeout(opts.settle || 5500);
  const edCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, timezoneId: 'America/Detroit', recordVideo: { dir: RAW, size: { width: 1280, height: 720 } } });
  const edT0 = Date.now();
  const edPage = await edCtx.newPage();
  edPage.on('pageerror', e => errs.push('editor: ' + e.message));
  await edPage.addInitScript(CURSOR);
  await edPage.setContent('<body style="margin:0;background:#0b0e1a"></body>');
  let start = Date.now(), end = 0;
  const tv = Object.assign({ page: tvPage }, helpers(tvPage));
  const at = async (sel) => { const loc = edPage.locator(sel).first(); await loc.scrollIntoViewIfNeeded(); await edPage.waitForTimeout(250); const b = await loc.boundingBox(); if (!b) { await edPage.screenshot({ path: '/tmp/claude-0/demo/probe/ed-fail.png' }); await tvPage.screenshot({ path: '/tmp/claude-0/demo/probe/tv-fail.png' }); throw new Error('not on screen: ' + sel); } return [b.x + b.width / 2, b.y + b.height / 2]; };
  const ed = {
    page: edPage,
    open: async () => { await edPage.goto(EDITOR); await edPage.mouse.move(900, 520); await edPage.waitForTimeout(900); },
    move: async (sel, wait) => { const [x, y] = await at(sel); await edPage.mouse.move(x, y, { steps: 22 }); await edPage.waitForTimeout(wait == null ? 250 : wait); },
    click: async (sel, wait) => { const [x, y] = await at(sel); await edPage.mouse.move(x, y, { steps: 22 }); await edPage.waitForTimeout(220); await edPage.mouse.click(x, y); await edPage.waitForTimeout(wait == null ? 600 : wait); },
    type: async (sel, text, delay) => { await ed.click(sel, 200); await edPage.keyboard.type(text, { delay: delay || 80 }); await edPage.waitForTimeout(400); }
  };
  await fn({ tv, ed, mark: () => { start = Date.now(); }, stop: () => { end = Date.now(); } });
  const tvV = tvPage.video(), edV = edPage.video();
  await edCtx.close(); await tvCtx.close();
  for (const [v, t0, suffix] of [[tvV, tvT0, 'tv'], [edV, edT0, 'ed']]) {
    const dst = path.join(RAW, name + '-' + suffix + '.webm');
    fs.renameSync(await v.path(), dst);
    fs.writeFileSync(dst + '.start', String(Math.max(0, start - t0) / 1000));
    fs.writeFileSync(dst + '.end', String(((end || Date.now()) - t0) / 1000));
  }
  console.log(`${name}: ${errs.length ? 'errors: ' + errs.join(' | ') : 'ok'}`);
}

/* Every row of a Settings page as text, for checks (the TV shows one part of a page at a time, so its screen
   holds only some of the rows): a section's own rows (sec: 'vod', 'keys' ...), or the page behind its row named
   label.  Built by the same code the TV, the phone and the web editor use (Settings.phone.page). */
function settingsText(page, sec, label) {
  return page.evaluate(([sec, label]) => {
    let rows = Settings.phone.page(sec, []).rows;
    // '*': the section and every page in it, one level down, as one text.
    if (label === '*') rows = rows.concat(...rows.filter((x) => x.kind === 'page').map((r) => Settings.phone.page(sec, [r.i]).rows));
    else if (label) { const r = rows.find((x) => x.label === label && x.kind === 'page'); rows = r ? Settings.phone.page(sec, [r.i]).rows : []; }
    return rows.map((x) => [x.label, x.sub, x.value, x.options && x.options[x.cur]].filter(Boolean).join('\n')).join('\n');
  }, [sec, label || '']);
}

module.exports = { init, helpers, scene, settingsText, primeTime, SETTINGS, EDITS, APP, EDITOR, SHOTS, RAW, DEMO_VERSION };

// Unsent work left on the TV by an earlier run: start clean.
async function throwAway(ed) {
  const b = ed.locator('#modal button', { hasText: 'Throw them away' });
  if (await b.isVisible().catch(() => false)) { await b.click(); await ed.waitForTimeout(800); await ed.evaluate(() => document.getElementById('toast').classList.add('hidden')); }
}

// Every page of the web editor: a seeded TV in one tab, the editor in another (1440x860).
async function editorShots(browser) {
  await stopEditor();
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, timezoneId: 'America/Detroit' });
  const tv = await ctx.newPage();
  await tv.addInitScript(init({ time: primeTime(), settings: { providerEpg: 'xmltv' } })[0]);
  await tv.goto(APP); await tv.waitForTimeout(6000);
  await helpers(tv).seedReminders();
  await tv.evaluate(() => WebEdit.start()); await tv.waitForTimeout(1000);
  const pw = await tv.evaluate(() => WebEdit.password());
  const ed = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, timezoneId: 'America/Detroit' })).newPage();
  const errs = []; ed.on('pageerror', e => errs.push(e.message));
  const snap = async n => { await ed.waitForTimeout(700); await ed.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const go = async p => { await ed.click('#nav [data-page=' + p + ']'); await ed.waitForTimeout(1200); };
  const close = async () => { await ed.keyboard.press('Escape'); await ed.waitForTimeout(400); };
  await ed.goto(EDITOR); await ed.fill('#pw', pw); await ed.click('#loginBtn'); await ed.waitForTimeout(2500);
  await throwAway(ed);
  await snap('editor-overview');
  // Overview's "Clean up your guide" steps, with Skip and the fold button.
  await ed.evaluate(() => document.getElementById('stepsCard').scrollIntoView({ block: 'start' })); await snap('editor-steps');
  await go('gc');
  await ed.click('#glist .g:nth-child(4)').catch(() => {}); await ed.waitForTimeout(800);
  await snap('editor-groups');
  const boxes = ed.locator('#clist input[data-sel]');
  for (let i = 0; i < 3; i++) await boxes.nth(i).check();
  await ed.click('[data-bulk=copy]'); await ed.waitForTimeout(900);
  await snap('editor-copy-move');
  await close();
  await go('guide'); await snap('editor-guide');
  // A big guide on its way, as the TV reports it while it downloads (the demo guide loads in a blink).
  await ed.evaluate(() => { window.__op = onProgress; onProgress = function () {}; document.getElementById('toast').classList.add('hidden');
    __op({ active: true, phase: 'download', host: 'provider guide', bytes: 8.4e6, total: 52e6, started: Date.now() - 2600, programmes: 27962, at: Date.now() }); document.getElementById('provChoices').closest('.card').scrollIntoView({ block: 'start' }); });
  await snap('editor-guide-progress');
  await ed.evaluate(() => { onProgress = window.__op; drawProgress({}); });
  // Matching: two channels that never have a guide, ignored, then the Ignored tab.
  await ed.click('#mTabs button[data-t=all]').catch(() => {}); await ed.waitForTimeout(600);
  const sel = ed.locator('#mList input[data-msel]');
  if (await sel.count() >= 2) {
    // Two channels with different names (the demo list starts with three copies of one).
    const pick = await ed.evaluate(() => { const seen = {}, out = []; document.querySelectorAll('#mList input[data-msel]').forEach((x, n) => { const r = x.closest('tr') || x.parentElement.parentElement, t = r.innerText.trim().split('\n')[0]; if (out.length < 2 && !seen[t]) { seen[t] = 1; out.push(n); } }); return out; });
    for (const n of pick) await sel.nth(n).check();
    await ed.waitForTimeout(300);
    await ed.click('#mIgnore'); await ed.waitForTimeout(900);
    await ed.click('#mTabs button[data-t=ignored]').catch(() => {}); await ed.waitForTimeout(6500);   // the toast goes
    await ed.evaluate(() => document.getElementById('mTabs').closest('.card').scrollIntoView({ block: 'start' })); await snap('editor-guide-ignored');
  }
  await go('names'); await snap('editor-names');
  await go('watch'); await snap('editor-reminders');
  await go('tools'); await snap('editor-smart-cleanup');
  await go('playlists'); await snap('editor-playlists');
  // A couple of drafts, so the changes and the draft history have something to show.
  await go('gc');
  for (const id of ['x9', 'x10']) await ed.click('input[data-vis="' + id + '"]').catch(() => {});
  await ed.waitForTimeout(5000);                    // the draft autosave reaches the TV
  await go('backups'); await ed.waitForTimeout(3500); await snap('editor-backup');
  await ed.evaluate(() => document.getElementById('sec-changes').scrollIntoView({ block: 'start' })); await snap('editor-history');
  await ed.fill('#dName', 'Before hiding the sports groups'); await ed.click('#dSave'); await ed.waitForTimeout(4500);
  await ed.evaluate(() => document.getElementById('dList').closest('.card').scrollIntoView({ block: 'center' })); await snap('editor-drafts');
  // An accidental reload: the editor offers the unsent work back.
  await ed.reload(); await ed.fill('#pw', pw).catch(() => {}); await ed.click('#loginBtn').catch(() => {}); await ed.waitForTimeout(4000);
  await snap('editor-recover');
  await ed.locator('#modal button', { hasText: 'Keep working' }).click().catch(() => {}); await ed.waitForTimeout(500);
  await go('help'); await snap('editor-help');
  await tv.evaluate(() => WebEdit.stop());
  await ctx.close();
  await feedsShot(browser);
  console.log('editor: ' + (errs.length ? 'errors: ' + errs.join(' | ') : 'ok'));
}

// East and West feeds, and local stations by city: the demo provider has them with MOCK_EVENTS=1
// (MOCK_PORT=8088 node tests/mock/mock_provider.js, or DEMO_EVENTS_SERVER).  Skipped when it isn't running.
async function feedsShot(browser) {
  await stopEditor();
  const server = process.env.DEMO_EVENTS_SERVER || 'http://127.0.0.1:8088';
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, timezoneId: 'America/Detroit' });
  const tv = await ctx.newPage();
  await tv.addInitScript(init({ time: primeTime(), settings: { playlists: [Object.assign({}, SETTINGS.playlists[0], { server })] } })[0]);
  await tv.goto(APP); await tv.waitForTimeout(6000);
  if (!(await tv.evaluate(() => Library.count() > 0))) { console.log('feeds: no events provider on ' + server + ', editor-feeds-local kept'); await ctx.close(); return; }
  await tv.evaluate(() => WebEdit.start()); await tv.waitForTimeout(1000);
  const pw = await tv.evaluate(() => WebEdit.password());
  const ed = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, timezoneId: 'America/Detroit' })).newPage();
  await ed.goto(EDITOR); await ed.fill('#pw', pw); await ed.click('#loginBtn'); await ed.waitForTimeout(2500);
  await throwAway(ed);
  await ed.click('#nav [data-page=tools]'); await ed.waitForTimeout(1200);
  if (await ed.$('#lcQ')) {
    await ed.fill('#lcQ', 'mi'); await ed.waitForTimeout(400);
    await ed.click('#lcList input[data-city="DETROIT"]').catch(() => {}); await ed.click('#lcList input[data-city="LANSING"]').catch(() => {});
    await ed.evaluate(() => document.getElementById('tFeeds').scrollIntoView({ block: 'start' })); await ed.waitForTimeout(700);
    await ed.screenshot({ path: path.join(SHOTS, 'editor-feeds-local.png') });
  }
  // Smart match: the West copies have no guide id of their own.
  await ed.click('#nav [data-page=guide]'); await ed.waitForTimeout(1500);
  if (await ed.$('#smartBtn')) {
    await ed.click('#smartBtn'); await ed.waitForTimeout(3000);
    await ed.screenshot({ path: path.join(SHOTS, 'editor-smart-match.png') });
  }
  await tv.evaluate(() => WebEdit.stop());
  await ctx.close();
}
