// app/js/update.js: version ordering, picking a release, the check, and installing through a fake
// Homebrew Channel service.  Runs the real file in a sandbox with stand-ins for the app's modules.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '../../app/js/update.js'), 'utf8');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + x : '')); if (!c) fail++; };

function sandbox(opts) {
  opts = opts || {};
  const store = Object.assign({}, opts.store || {}), toasts = [], calls = [], reloads = [], panels = [], sigAsked = [];
  const sb = {
    TIVIBRO_VERSION: opts.version || '0.6.0-alpha.2',
    Store: { settings: Object.assign({}, opts.settings || {}), saved: 0, saveSettings() { this.saved++; } },
    Log: { info() {}, warn() {}, error() {}, state() {}, closing() {} },
    Net: Object.assign({ wrap: u => u, active: !opts.noHelper, port: opts.noHelper ? 0 : 47811 }, opts.net || {}),
    U: {
      toast: (m) => toasts.push(m),
      el: (tag, cls, text) => ({ tag, cls, text, kids: [], appendChild(c) { this.kids.push(c); } }),
      getJSON: (url) => {
        calls.push(url);
        if (opts.apiError && /api\.github/.test(url)) return Promise.reject(Object.assign(new Error('HTTP 404 Not Found'), { status: 404 }));
        if (opts.limited && /api\.github/.test(url)) return Promise.reject(Object.assign(new Error('HTTP 403 Forbidden'), { status: 403 }));
        if (/tivibro\.app\/repo/.test(url)) return Promise.resolve(opts.site || { packages: [{ id: 'app.tivibro.tv', manifestUrl: 'https://github.com/ohmybahgosh/TiviBro/releases/download/v0.7.0-alpha.1/app.tivibro.tv.manifest.json', manifest: { ipkUrl: 'https://github.com/ohmybahgosh/TiviBro/releases/download/v0.7.0-alpha.1/app.tivibro.tv_0.7.0_all.ipk', ipkSize: 700000 } }] });
        const tm = /\/releases\/tags\/(v[^?]+)$/.exec(url);
        if (tm) return Promise.resolve(rel(tm[1], { body: '- **What changed in ' + tm[1] + '**\n- **Another thing**' }));
        if (/api\.github/.test(url)) return Promise.resolve(opts.releases || RELEASES);
        if (/manifest\.json$/.test(url)) return Promise.resolve(Object.assign({ version: '0.7.0', ipkUrl: opts.ipkUrl || 'app.tivibro.tv_0.7.0_all.ipk', ipkHash: { sha256: 'ab'.repeat(32) }, ipkSize: 700000 }, opts.unsigned ? {} : { tivibroSig: 'c2ln'.repeat(40) }));
        return Promise.reject(new Error('unexpected ' + url));
      }
    },
    localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = String(v); }, get length() { return Object.keys(store).length; }, key: i => Object.keys(store)[i] },
    location: { reload: () => reloads.push(1), protocol: 'file:' },
    setTimeout: (fn, ms) => { if (opts.only ? opts.only.indexOf(ms) >= 0 : ms <= 3000 || opts.runAll || (opts.run || []).indexOf(ms) >= 0) fn(); return 1; }, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
    UI: { get modalOpen() { return false; }, get lastInput() { return opts.lastInput || 0; }, panel: (title, body, buttons) => panels.push({ title, body, buttons }) },
    Player: opts.playerState ? { state: opts.playerState } : undefined,
    App: opts.reloading ? { reloading: true } : undefined,
    navigator: { userAgent: opts.ua || 'Mozilla/5.0 (Web0S; Linux/SmartTV) Chrome/87' },
    // The helper's signature check (service/updatesig.js): yes unless the test says otherwise.
    fetch: opts.fetch || ((url, o) => /\/update\/verify$/.test(url) ? (sigAsked.push(JSON.parse(o.body)), Promise.resolve(opts.refused ? { status: 403, json: () => ({ error: 'not allowed' }) } : { status: 200, json: () => ({ ok: !opts.badSig }) })) : Promise.reject(new Error('no network'))),
    Promise, JSON, Date, Math, String, Array, Object, RegExp, Error,
    PalmServiceBridge: opts.noBridge ? undefined : function () {
      const b = this;
      b.call = function (uri, params) {
        calls.push(uri + ' ' + params);
        const reply = m => b.onservicecallback(JSON.stringify(m));
        if (/getAppInfo/.test(uri) && opts.slowHbc > 0) { opts.slowHbc--; return; }   // the Homebrew Channel not answering yet
        if (/getAppInfo/.test(uri)) return opts.noHbc ? reply({ returnValue: false, errorCode: -1, errorText: 'Service does not exist: org.webosbrew.hbchannel.service.' }) : reply({ returnValue: true, appInfo: {} });
        if (/\/exec$/.test(uri)) return opts.noExec ? undefined : reply({ returnValue: true, stdoutString: '' });
        if (/\/install$/.test(uri)) {
          if (opts.installFails) return reply({ returnValue: false, errorText: 'Invalid checksum' });
          // A network that can't reach GitHub's download server (discussion #248): only the copy on this TV installs.
          if (opts.directTimeout && /"ipkUrl":"https:/.test(params)) return reply({ returnValue: false, errorText: 'request to https://release-assets.githubusercontent.com/github-production-release-asset/1/x?sig=abc&jwt=def failed, reason: connect ETIMEDOUT 185.199.108.133:443' });
          reply({ returnValue: true, statusText: 'Downloading', progress: 30 });
          reply({ returnValue: true, statusText: 'Installing', progress: 100 });
          reply({ returnValue: true, finished: true, statusText: 'Application installed' });
        }
      };
    }
  };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(SRC, sb);
  return { Update: vm.runInContext('Update', sb), toasts, calls, reloads, store, sb, panels, sigAsked };
}
const rel = (tag, extra) => Object.assign({ tag_name: tag, name: 'TiviBro ' + tag, html_url: 'https://github.com/ohmybahgosh/TiviBro/releases/tag/' + tag, published_at: '2026-10-27T23:00:00Z',
  body: '### New\n\n- **Faster** guides with `gz`\n- See [docs](https://x)\n\n### Install\n\n- ignore me',
  assets: [{ name: 'app.tivibro.tv.manifest.json', browser_download_url: 'https://github.com/ohmybahgosh/TiviBro/releases/download/' + tag + '/app.tivibro.tv.manifest.json' }, { name: 'app.tivibro.tv_' + tag.replace(/^v|-.*$/g, '') + '_all.ipk', size: 650000 }] }, extra || {});
const RELEASES = [rel('v0.7.0-alpha.1', { prerelease: true }), rel('v0.6.0'), rel('v0.6.0-alpha.3', { prerelease: true }), rel('v0.9.0', { draft: true }), rel('v0.5.0', { assets: [] })];

(async () => {
  const { Update } = sandbox();
  const T = Update._test;
  const order = ['0.5.0', '0.6.0-alpha.2', '0.6.0-alpha.3', '0.6.0-alpha.10', '0.6.0-beta.1', '0.6.0-rc.1', '0.6.0', '0.6.1', '0.10.0'];
  let sorted = true;
  for (let i = 0; i < order.length; i++) for (let j = 0; j < order.length; j++) {
    const want = i < j ? -1 : i > j ? 1 : 0;
    if (T.compare(order[i], order[j]) !== want) { sorted = false; console.log('  bad', order[i], order[j], T.compare(order[i], order[j])); }
  }
  ok('versions order correctly (pre-releases before the release, numbers numerically)', sorted);
  ok('a leading v is ignored', T.compare('v0.6.0', '0.6.0') === 0);
  ok('pick: newest full release when test versions are off', T.pick(RELEASES, false).version === '0.6.0');
  ok('pick: newest overall when test versions are on, drafts and releases without a manifest skipped', T.pick(RELEASES, true).version === '0.7.0-alpha.1');

  // Update channels (beta-plan section 8): Alpha takes every build, Beta betas and full releases, Release full ones.
  const CH = [rel('v0.8.0-alpha.320', { prerelease: true }), rel('v0.7.0-beta.2', { prerelease: true }), rel('v0.7.0-rc.1', { prerelease: true }), rel('v0.6.0')];
  ok('channel Alpha: the newest build of any kind', T.pick(CH, 'alpha').version === '0.8.0-alpha.320');
  ok('channel Beta: betas and release candidates, no alphas', T.pick(CH, 'beta').version === '0.7.0-rc.1', T.pick(CH, 'beta').version);
  ok('channel Release: full releases only', T.pick(CH, 'release').version === '0.6.0');
  ok('the build running picks the channel when none was chosen', sandbox({ version: '0.6.0-alpha.308' }).Update.channel === 'alpha' && sandbox({ version: '0.7.0-beta.1' }).Update.channel === 'beta' && sandbox({ version: '0.7.0' }).Update.channel === 'release');
  ok('the old "Include test versions" switch still counts', sandbox({ version: '0.7.0-beta.1', settings: { updatePre: true } }).Update.channel === 'alpha' && sandbox({ settings: { updatePre: false } }).Update.channel === 'release');
  { const c = sandbox({ settings: { updatePre: true } }); c.Update.setChannel('beta'); ok('a channel picked in Settings wins and replaces the old switch', c.Update.channel === 'beta' && c.sb.Store.settings.updatePre === undefined && c.sb.Store.saved > 0); c.Update.setChannel('nightly'); ok('...and an unknown one is ignored', c.Update.channel === 'beta'); }
  const n = T.notes(RELEASES[0].body);
  ok('release notes stop at the folded install section too', T.notes('**New in alpha 33**\n\n- One\n\n> **Test build.**\n\n<details><summary>Install</summary>\n\n- Homebrew').join('|') === 'One', T.notes('**New in alpha 33**\n\n- One\n\n<details><summary>Install</summary>\n- Homebrew').join('|'));
  ok('release notes become plain lines and stop at the install section', n.join('|') === 'New|Faster guides with gz|See docs', n.join('|'));

  // Running an alpha: test versions are on by default, so 0.7.0-alpha.1 is offered.
  let s = sandbox();
  await s.Update.check(false);
  let st = s.Update.state;
  ok('check finds the newer test version for an alpha build', st.state === 'available' && st.latest.version === '0.7.0-alpha.1', st.state);
  ok('IPK address comes from the manifest, next to it', st.latest.ipkUrl === 'https://github.com/ohmybahgosh/TiviBro/releases/download/v0.7.0-alpha.1/app.tivibro.tv_0.7.0_all.ipk', st.latest.ipkUrl);
  ok('the checksum comes from the manifest', st.latest.sha256 === 'ab'.repeat(32));
  ok('the result is remembered for the next start', /0\.7\.0-alpha\.1/.test(s.store['tivibro.update'] || ''));

  s = sandbox({ version: '0.6.0' });
  await s.Update.check(false);
  ok('a full release is not offered test versions by default', s.Update.state.state === 'current', s.Update.state.state);
  s = sandbox({ version: '0.6.0', settings: { updatePre: true } });
  await s.Update.check(false);
  ok('…unless "Include test versions" is on', s.Update.state.state === 'available' && s.Update.state.latest.version === '0.7.0-alpha.1');
  s = sandbox({ version: '0.7.0' });
  await s.Update.check(false);
  ok('nothing offered when already newest', s.Update.state.state === 'current');

  s = sandbox({ apiError: true });
  await s.Update.check(false);
  ok('a private or missing repository gives a clear message', s.Update.state.state === 'error' && /private/.test(s.Update.state.error), s.Update.state.error);

  // GitHub limiting this network (60 an hour without a login): the same release from tivibro.app's Homebrew listing.
  s = sandbox({ limited: true, settings: { updatePre: true } });
  await s.Update.check(false);
  ok('GitHub limiting requests: the release is found on tivibro.app instead', s.Update.state.state === 'available' && s.Update.state.latest.version === '0.7.0-alpha.1' && s.calls.some(u => /tivibro\.app\/repo-testing\.json/.test(u)), s.Update.state);
  ok('...and it still installs only this project\'s IPK, with the manifest\'s checksum', /^https:\/\/github\.com\/ohmybahgosh\/TiviBro\/releases\/download\//.test(s.Update.state.latest.ipkUrl) && s.Update.state.latest.sha256 === 'ab'.repeat(32));
  s = sandbox({ limited: true, site: { packages: [{ id: 'app.tivibro.tv', manifestUrl: 'https://example.com/x/releases/download/v9.0.0/app.tivibro.tv.manifest.json', manifest: { ipkUrl: 'https://example.com/x.ipk' } }] } });
  await s.Update.check(false);
  ok('...but never a listing that points somewhere else', s.Update.state.state !== 'available', s.Update.state);

  s = sandbox();
  await s.Update.check(true);
  ok('a quiet check announces an update with a toast', s.toasts.some(t => /0\.7\.0-alpha\.1 is available/.test(t)), s.toasts.join(' | '));

  // Installing through the Homebrew Channel.
  s = sandbox();
  await s.Update.check(false);
  ok('the Homebrew Channel is detected', await s.Update.installer() === true && s.Update.state.installer === 'hbchannel');
  await s.Update.install();
  const call = s.calls.filter(c => /hbchannel\.service\/install/.test(c))[0] || '';
  ok('install hands the IPK link and checksum to the Homebrew Channel', /"ipkUrl":"https:\/\/github\.com\/ohmybahgosh\/TiviBro\/releases\/download\/v0\.7\.0-alpha\.1\/app\.tivibro\.tv_0\.7\.0_all\.ipk"/.test(call) && /"ipkHash":"(ab){32}"/.test(call) && /"subscribe":true/.test(call), call);
  ok('progress is shown while it installs, then it is marked installed', s.Update.state.state === 'installed' && s.Update.state.progress === 100);
  ok('the app reloads into the new version', s.reloads.length === 1);
  { const ex = s.calls.findIndex(c => /hbchannel\.service\/exec /.test(c)), inst = s.calls.findIndex(c => /hbchannel\.service\/install /.test(c)), cmd = ex >= 0 ? JSON.parse(s.calls[ex].replace(/^\S+ /, '')).command : '';
    ok('before installing, a root shell is left to open TiviBro again once the new version is in', ex >= 0 && ex < inst && /applicationManager\/launch '\{"id":"app\.tivibro\.tv"\}'/.test(cmd) && /"\$NOW" != "\$OLD"/.test(cmd) && /&$/.test(cmd), cmd); }
  s = sandbox({ noExec: true });
  await s.Update.check(false);
  await s.Update.install();
  ok('no answer from that shell still installs', s.Update.state.state === 'installed' && s.reloads.length === 1);
  { // The Channel times out on GitHub's download server: the helper downloads and checks it, and the Channel installs that.
    const asked = []; let looks = 0;
    const net = { port: 47811, ctlFetch: (url) => { asked.push(url);
      if (/\/update\/fetch\?/.test(url)) return Promise.resolve({ json: () => ({ state: 'getting' }) });
      return Promise.resolve({ json: () => (++looks < 3 ? { state: 'getting', percent: 40 } : { state: 'ready', percent: 100 }) }); } };
    s = sandbox({ directTimeout: true, net });
    await s.Update.check(false);
    await s.Update.install();
    const inst = s.calls.filter((c) => /hbchannel\.service\/install /.test(c));
    ok('a download the network stops goes through the helper: it fetches the release with its checksum', asked.some((u) => /\/update\/fetch\?url=https%3A%2F%2Fgithub\.com%2Fohmybahgosh%2FTiviBro%2Freleases%2Fdownload%2F.*&sha=(ab){32}$/.test(u)), asked.join(' | '));
    ok('...and the Homebrew Channel installs the copy on this TV, checked again', inst.length === 2 && /"ipkUrl":"http:\/\/127\.0\.0\.1:47811\/update\/file\/tivibro-update\.ipk"/.test(inst[1]) && /"ipkHash":"(ab){32}"/.test(inst[1]), inst.join(' | '));
    ok('...then it is installed and TiviBro restarts', s.Update.state.state === 'installed' && s.reloads.length === 1, s.Update.state.state + ' ' + s.Update.state.error);
    s = sandbox({ installFails: true, net });
    await s.Update.check(false);
    let err = null; await s.Update.install().catch((e) => { err = e; });
    ok('a refused package isn\'t tried again through the helper', err && /Invalid checksum/.test(err.message) && s.calls.filter((c) => /hbchannel\.service\/install /.test(c)).length === 1, err && err.message);
  }

  s = sandbox({ installFails: true });
  await s.Update.check(false);
  let err = null; try { await s.Update.install(); } catch (e) { err = e; }
  ok('an install error is reported, nothing reloads', err && /checksum/i.test(err.message) && s.Update.state.state === 'error' && s.reloads.length === 0);

  // Signed by the release build (service/updatesig.js), checked by the helper before anything installs.
  s = sandbox();
  await s.Update.check(false); await s.Update.install();
  ok('the helper checks the signature over the version, the IPK link and its checksum first', s.sigAsked.length === 1 && s.sigAsked[0].version === '0.7.0' && /\/releases\/download\//.test(s.sigAsked[0].ipkUrl) && s.sigAsked[0].sha256 === 'ab'.repeat(32) && s.sigAsked[0].sig, JSON.stringify(s.sigAsked));
  for (const [what, o, rx] of [['an unsigned update', { unsigned: true }, /no valid signature/], ['a signature that does not check out', { badSig: true }, /no valid signature/], ['no helper to check it', { noHelper: true }, /network helper/], ['a helper that turns the check away (alpha 284)', { refused: true }, /Homebrew Channel this once/]]) {
    s = sandbox(o);
    await s.Update.check(false);
    err = null; try { await s.Update.install(); } catch (e) { err = e; }
    ok(what + ': not installed, and says why', err && rx.test(err.message) && !s.calls.some((c) => /hbchannel\.service\/install/.test(c)), err && err.message);
  }
  s = sandbox({ ipkUrl: 'https://evil.example/app.tivibro.tv_0.7.0_all.ipk' });
  await s.Update.check(false);
  ok('an IPK anywhere but this project\'s releases is refused', s.Update.state.state === 'error' || s.Update.state.state !== 'available', s.Update.state.state + ' ' + s.Update.state.error);

  /* Discussion #36: right after the TV is turned on the Homebrew Channel can be slow to answer, and a rooted TV was told
     for the whole session that updates need a computer.  No answer is asked again, and never kept. */
  const slow = { slowHbc: 2, run: [4000, 12000] };
  s = sandbox(slow);
  ok('a Homebrew Channel that doesn\'t answer: not able to install for now, and why', await s.Update.installer() === false && s.Update.state.installerWhy === 'no answer', JSON.stringify(s.Update.state.installerWhy));
  slow.run = [];
  ok('...and asked again next time, when it answers: rooted after all', await s.Update.installer() === true && s.Update.state.installer === 'hbchannel', s.Update.state.installer);

  s = sandbox({ noHbc: true });
  await s.Update.check(false);
  ok('without the Homebrew Channel, the TV says it cannot install by itself', await s.Update.installer() === false && s.Update.state.installer === '');
  err = null; try { await s.Update.install(); } catch (e) { err = e; }
  ok('…and install refuses with a reason', err && /rooted/.test(err.message));

  s = sandbox();
  ok('describe() before any check', s.Update.describe() === 'Not checked yet');

  // Counting: installs and updates the first time a version starts (most TVs never run install.sh).
  async function counts(store, settings, version) {
    const sent = [];
    const fetch = (url, o) => /relay\.json/.test(url) ? Promise.resolve({ json: () => Promise.resolve({ url: 'https://relay.example/report' }) }) : (sent.push(JSON.parse(o.body).e + '@' + url), Promise.resolve({ ok: true }));
    const t = sandbox({ runAll: true, fetch, settings, version });
    Object.assign(t.store, store || {});
    t.Update.countMe();
    await new Promise((r) => setImmediate(r)); await new Promise((r) => setTimeout(r, 20));
    return { sent, store: t.store };
  }
  let c = await counts({}, { playlists: [] }, '0.6.0-alpha.43');
  ok('a brand-new TV counts an install, and being active', c.sent.sort().join(',') === 'active@https://relay.example/count,install@https://relay.example/count' && c.store['tivibro.countedVersion'] === '0.6.0-alpha.43', c.sent.join(','));
  c = await counts({ 'tivibro.counted': '2026-10-01' }, { playlists: [{}] }, '0.6.0-alpha.43');
  ok('a TV that ran TiviBro before counts an update', c.sent.indexOf('update@https://relay.example/count') >= 0 && c.sent.indexOf('install@https://relay.example/count') < 0, c.sent.join(','));
  c = await counts({ 'tivibro.counted': new Date().toISOString().slice(0, 10), 'tivibro.countedVersion': '0.6.0-alpha.43' }, {}, '0.6.0-alpha.43');
  ok('nothing again the same day on the same version', c.sent.length === 0, c.sent.join(','));
  c = await counts({}, { countMe: false }, '0.6.0-alpha.43');
  ok('nothing at all when counting is off', c.sent.length === 0);

  // ---- at start: a newer version is offered, and installed from the offer ----
  const tick = () => new Promise(r => setTimeout(r, 20));
  const lines = (pn) => { const ul = pn.body.kids.find(k => k.tag === 'ul'); return ul ? ul.kids.map(k => k.text) : []; };
  let o = sandbox({ version: '0.6.0-alpha.2', run: [10000], settings: { playlists: [{ id: 'p1' }] } });
  o.Update.autoCheck(); await tick(); await tick();
  ok('start: a newer version is offered', o.panels.length === 1 && /TiviBro 0\.7\.0-alpha\.1 is out/.test(o.panels[0].title) && o.panels[0].buttons.map(b => b.label).join('/') === 'Install and restart/Later', JSON.stringify(o.panels.map(p => p.title)));
  ok('start: with what is new in it', lines(o.panels[0]).indexOf('Faster guides with gz') >= 0, JSON.stringify(lines(o.panels[0])));
  o.panels[0].buttons[0].action(); await tick();
  ok('start: Install and restart installs it and restarts', o.reloads.length === 1 && o.calls.some(c => /\/install /.test(c)));
  ok('start: the notes are kept for after the restart', /"pending":\{"version":"0.7.0-alpha.1"/.test(o.store['tivibro.update'] || ''), o.store['tivibro.update']);
  o = sandbox({ version: '0.6.0-alpha.2', runAll: true, noHbc: true, settings: { playlists: [{ id: 'p1' }] } });
  o.Update.autoCheck(); await tick(); await tick();
  ok('start: a TV that can not install says where to get it instead', o.panels.length === 1 && o.panels[0].buttons.length === 1 && /from a computer/.test(o.panels[0].body.kids[0].text));
  o = sandbox({ version: '0.6.0-alpha.2', run: [10000], settings: { playlists: [] } });
  o.Update.autoCheck(); await tick(); await tick();
  ok('start: never over the first set-up', o.panels.length === 0);
  o = sandbox({ version: '0.6.0-alpha.2', run: [10000], settings: { playlists: [{ id: 'p1' }], updateAuto: false } });
  o.Update.autoCheck(); await tick(); await tick();
  ok('start: nothing when checking automatically is off', o.panels.length === 0 && !o.calls.length);

  // ---- the first start of a newer version: what's new, once ----
  o = sandbox({ version: '0.6.0-alpha.5', only: [1500], settings: { playlists: [{ id: 'p1' }] }, store: { 'tivibro.lastRun': '0.6.0-alpha.4', 'tivibro.update': JSON.stringify({ pending: { version: '0.6.0-alpha.5', notes: ['Saved line one', 'Saved line two'] } }) } });
  o.Update.whatsNew(); await tick();
  ok('after an update: what is new, from the notes saved before installing', o.panels.length === 1 && /What's new in TiviBro 0\.6\.0-alpha\.5/.test(o.panels[0].title) && lines(o.panels[0]).join('|') === 'Saved line one|Saved line two' && !o.calls.length, JSON.stringify(o.panels.map(p => [p.title, lines(p)])));
  o.Update.whatsNew(); await tick();
  ok('after an update: only once', o.panels.length === 1);
  o = sandbox({ version: '0.6.0-alpha.5', only: [1500], settings: { playlists: [{ id: 'p1' }] }, store: { 'tivibro.countedVersion': '0.6.0-alpha.3' } });
  o.Update.whatsNew(); await tick();
  ok('after an update some other way: the release notes from GitHub', o.panels.length === 1 && lines(o.panels[0])[0] === 'What changed in v0.6.0-alpha.5' && /Updated from 0\.6\.0-alpha\.3/.test(o.panels[0].body.kids[0].text), JSON.stringify(o.panels.map(p => lines(p))));
  o = sandbox({ version: '0.6.0-alpha.5', only: [1500], settings: { playlists: [{ id: 'p1' }] } });
  o.Update.whatsNew(); await tick();
  ok('a first install shows nothing', o.panels.length === 0 && o.store['tivibro.lastRun'] === '0.6.0-alpha.5');
  // Not while a channel is starting, or someone is pressing buttons.
  o = sandbox({ version: '0.6.0-alpha.5', only: [1500], playerState: 'loading', settings: { playlists: [{ id: 'p1' }] }, store: { 'tivibro.lastRun': '0.6.0-alpha.4' } });
  o.Update.whatsNew(); await tick();
  ok('not while a channel is starting', o.panels.length === 0 && o.store['tivibro.lastRun'] === '0.6.0-alpha.4');
  o = sandbox({ version: '0.6.0-alpha.5', only: [1500], lastInput: Date.now(), settings: { playlists: [{ id: 'p1' }] }, store: { 'tivibro.lastRun': '0.6.0-alpha.4' } });
  o.Update.whatsNew(); await tick();
  ok('not while buttons are being pressed', o.panels.length === 0);
  o = sandbox({ version: '0.6.0-alpha.5', only: [1500], playerState: 'playing', lastInput: Date.now() - 20000, settings: { playlists: [{ id: 'p1' }] }, store: { 'tivibro.lastRun': '0.6.0-alpha.4' } });
  o.Update.whatsNew(); await tick();
  ok('over a channel that is playing, once things are quiet', o.panels.length === 1);
  // A channel list reloading in the background doesn't hold it up (a minute or two on a big list).
  o = sandbox({ version: '0.6.0-alpha.5', only: [1500], reloading: true, lastInput: Date.now() - 20000, settings: { playlists: [{ id: 'p1' }] }, store: { 'tivibro.lastRun': '0.6.0-alpha.4' } });
  o.Update.whatsNew(); await tick();
  ok('not held up by the channel list reloading', o.panels.length === 1);
  // A stream that keeps buffering holds it 20 seconds at most.
  o = sandbox({ version: '0.6.0-alpha.5', only: [1500, 1000], playerState: 'buffering', lastInput: Date.now() - 20000, settings: { playlists: [{ id: 'p1' }] }, store: { 'tivibro.lastRun': '0.6.0-alpha.4' } });
  o.Update.whatsNew(); await tick();
  ok('a stream that keeps buffering holds it up 20 seconds at most', o.panels.length === 1);
  // A start that reloads before the notes show (the helper answered late) shows them next time.
  o = sandbox({ version: '0.6.0-alpha.5', only: [], settings: { playlists: [{ id: 'p1' }] }, store: { 'tivibro.lastRun': '0.6.0-alpha.4' } });
  o.Update.whatsNew(); await tick();
  ok('not marked as seen before it shows', o.panels.length === 0 && o.store['tivibro.lastRun'] === '0.6.0-alpha.4', o.store['tivibro.lastRun']);
  {
    const notes = o.Update._test.notes('**New in alpha 296**\n\n*Everywhere*\n- One\n\n*LG webOS TVs*\n- Two\n\nWhich download? app.tivibro.tv_..._all.ipk is for LG webOS TVs.');
    const box = o.Update._test.notesBox(notes, 'Hi');
    const lis = Array.from(box.querySelectorAll ? box.querySelectorAll('li') : []).map((l) => (l.className === 'upd-head' ? '#' : '') + l.textContent);
    ok('release notes: the places are headings without asterisks, and the downloads guide is left out', JSON.stringify(notes) === '["*Everywhere*","One","*LG webOS TVs*","Two"]' && (!lis.length || lis.join('|') === '#Everywhere|One|#LG webOS TVs|Two'), JSON.stringify({ notes, lis }));
  }
  ok('release notes: the heading and the changelog link are left out', JSON.stringify(o.Update._test.notes('**New in alpha 79**\n\n- One\n- Two\n\nEvery detail: [changelog](https://x)')) === '["One","Two"]', JSON.stringify(o.Update._test.notes('**New in alpha 79**\n\n- One\n\nEvery detail: [changelog](https://x)')));

  // Going back to an earlier version: the releases before this one, checked like an update, settings saved first.
  {
    const kv = {}, seenFetch = [];
    const fetchKv = (url, o) => {
      seenFetch.push(url);
      if (/\/update\/verify$/.test(url)) return Promise.resolve({ json: () => ({ ok: true }) });
      const m = /\/kv\/(put|get)\?k=([^&]+)/.exec(url);
      if (m && m[1] === 'put') { kv[decodeURIComponent(m[2])] = o.body; return Promise.resolve({ ok: true, status: 200 }); }
      if (m && m[1] === 'get') { const v = kv[decodeURIComponent(m[2])]; return Promise.resolve({ ok: !!v, status: v ? 200 : 404, json: () => JSON.parse(v) }); }
      return Promise.reject(new Error('no network'));
    };
    let o = sandbox({ version: '0.7.0-alpha.1', fetch: fetchKv, settings: { updateAuto: true, theme: 'ocean' }, store: { 'tivibro.settings': '{"theme":"ocean"}', 'tivibro.edits.p1': '{"fav":["a"]}', 'other.app': 'x' } });
    o.sb.Net.ctlFetch = o.sb.fetch;
    o.sb.Store.saveSettings = () => {};
    const older = await o.Update.earlier();
    ok('going back: only releases before this one, newest first, drafts and ones without an IPK left out', older.map(r => r.version).join(' ') === '0.6.0 0.6.0-alpha.3', older.map(r => r.version).join(' '));
    await o.Update.rollback(older[0]); await tick();
    const keys = Object.keys(kv);
    ok('going back: TiviBro\'s settings are saved to the helper first (not other apps\')', keys.length === 1 && /"tivibro.settings"/.test(kv[keys[0]]) && /"tivibro.edits.p1"/.test(kv[keys[0]]) && !/other\.app/.test(kv[keys[0]]), keys.join());
    ok('going back: installed through the Homebrew Channel, checked like an update', o.calls.some(c => /\/install /.test(c) && /0\.6\.0/.test(c)), o.calls.filter(c => /install/.test(c)).join(' | '));
    ok('going back: automatic update checks turned off (the newer one isn\'t offered straight back)', o.sb.Store.settings.updateAuto === false);
    const sv = o.Update.snaps();
    ok('going back: the saved settings are listed', sv.length === 1 && sv[0].from === '0.7.0-alpha.1' && sv[0].to === '0.6.0', JSON.stringify(sv));
    // Updated again, then "Put back": the saved settings return and TiviBro restarts.
    o.store['tivibro.settings'] = '{"theme":"plum"}';
    o.sb.Store.freeze = () => {};
    await o.Update.restore(sv[0]); await tick();
    ok('put back: the settings from before going back return, then a restart', o.store['tivibro.settings'] === '{"theme":"ocean"}' && o.reloads.length >= 1, o.store['tivibro.settings']);
    // An older release without a signature can't be checked: not installed, nothing saved.
    const o2 = sandbox({ version: '0.7.0-alpha.1', unsigned: true, fetch: fetchKv }); o2.sb.Net.ctlFetch = o2.sb.fetch; o2.sb.Store.saveSettings = () => {};
    const before = Object.keys(kv).length, l2 = await o2.Update.earlier();
    let err = ''; await o2.Update.rollback(l2[0]).catch(e => { err = e.message; });
    ok('going back: a release from before signatures isn\'t installed, and nothing is changed', /before releases were signed/.test(err) && Object.keys(kv).length === before && !o2.calls.some(c => /\/install /.test(c)), err);
    // No helper: refused before anything happens.
    const o3 = sandbox({ version: '0.7.0-alpha.1', noHelper: true }); o3.sb.Net.ctlFetch = o3.sb.fetch;
    let e3 = ''; const l3 = await o3.Update.earlier(); await o3.Update.rollback(l3[0]).catch(e => { e3 = e.message; });
    ok('going back: without the helper nothing is installed', /network helper/.test(e3) && !o3.calls.some(c => /\/install /.test(c)), e3);
  }

  console.log(fail ? fail + ' failures' : 'all update tests passed');
  process.exit(fail ? 1 : 0);
})();
