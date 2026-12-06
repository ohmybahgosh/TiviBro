// Issue #93: a 1 GB TV with Network set to Direct closed TiviBro while it read the whole guide in the app,
// on top of the video.  Epg.waitIdle and appCopy (app/js/epg.js), and the problem report's masking of server
// names in the helper's network errors (Diag's scrubber, app/js/diag.js).
//   node tests/unit/guide-direct.test.js
'use strict';
const fs = require('fs'), vm = require('vm'), assert = require('assert'), acorn = require('acorn');
let fails = 0;
function check(name, fn) { return Promise.resolve().then(fn).then(() => console.log('PASS ' + name), e => { fails++; console.error('FAIL ' + name + ': ' + e.message); }); }
function pick(file, names) {
  const src = fs.readFileSync(file, 'utf8'), ast = acorn.parse(src, { ecmaVersion: 2016 });
  const body = ast.body.find(n => n.type === 'VariableDeclaration').declarations[0].init.callee.body.body;
  return body.filter(n => n.type === 'FunctionDeclaration' && names.includes(n.id.name)).map(n => src.slice(n.start, n.end)).join('\n');
}
const epg = pick('app/js/epg.js', ['waitIdle', 'appCopy', 'holdOff', 'tight']);
function world(o) {
  const c = Object.assign({ Player: { memSafe: 'this TV has 1 GB of memory or less', lowMemory: () => true }, Views: { playing: { k: 'a' } }, Net: { port: 47811 },
    Store: { idbGet: () => Promise.resolve(o && o.idb || null) }, asked: [],
    hCached: function (kind, sig, pid) { c.asked.push([kind, sig, pid]); return Promise.resolve(o && o.helper || null); } }, o || {});
  vm.createContext(c); vm.runInContext(epg, c); return c;
}
const G = { sig: 's1', at: 1 };
(async () => {
  await check('in the app, short of memory and playing: the guide waits even with none to show', () => {
    const c = world();
    assert.equal(c.waitIdle(false, null, 's1', false), true);
    assert.equal(c.waitIdle(false, { sig: 'old', at: 1 }, 's1', false), true);
  });
  await check('through the helper with no guide yet: it still loads (the helper holds it, not the app)', () => {
    assert.equal(world().waitIdle(false, null, 's1', true), false);
  });
  // Memory-safe playback only because TiviBro closed while playing lately (a 2 GB TV after updates): the guide doesn't wait.
  await check('a 2 GB TV that closed while playing lately: the guide loads while something plays', () => {
    assert.equal(world({ Player: { memSafe: 'TiviBro closed while playing once lately', lowMemory: () => false } }).waitIdle(false, G, 's1', true), false);
  });
  await check('a guide on screen still waits, as before', () => {
    assert.equal(world().waitIdle(false, G, 's1', true), true);
  });
  await check('asked for (Reload guide), or nothing playing, or plenty of memory: no wait', () => {
    assert.equal(world().waitIdle(true, null, 's1', false), false);
    assert.equal(world({ Views: { playing: null } }).waitIdle(false, null, 's1', false), false);
    assert.equal(world({ Player: { memSafe: '', lowMemory: () => false } }).waitIdle(false, null, 's1', false), false);
  });
  await check('Direct: the copy the helper stored on Automatic shows when the app has none', async () => {
    const c = world({ helper: G });
    assert.deepEqual(await c.appCopy('epg:p1', 's1', ''), G);
    assert.deepEqual(c.asked, [['main', 's1', '']]);
  });
  await check("Direct: the app's own copy comes first, and no helper means no ask", async () => {
    const own = { sig: 's1', at: 2 }, c = world({ idb: own, helper: G });
    assert.equal(await c.appCopy('epg:p1', 's1', ''), own); assert.equal(c.asked.length, 0);
    const d = world({ Net: { port: 0 } });
    assert.equal(await d.appCopy('epg:p1', 's1', ''), null); assert.equal(d.asked.length, 0);
  });
  // Issue #197: a stuck helper on a 1 GB TV with 57,600 channels; the guide waits for the helper instead of the app.
  const gone = pick('app/js/epg.js', ['helperGone', 'bigOnShort', 'tight']) + ';var BIG_DIRECT = 20000, BOOT = 0, EARLY_MS = 120000;';
  function tv(o) {
    const c = Object.assign({ Player: { memSafe: 'this TV has 1 GB of memory or less', lowMemory: () => true }, Net: { port: 0 }, Store: { settings: {} }, navigator: {}, Library: { count: () => 57609 } }, o || {});
    vm.createContext(c); vm.runInContext(gone, c); return c;
  }
  await check('no helper, a big list, short of memory: the guide is not read in the app', () => {
    assert.equal(tv().helperGone(), true);
    assert.equal(tv({ Player: { memSafe: '', lowMemory: () => false }, navigator: { deviceMemory: 1 } }).helperGone(), true);
  });
  await check('the helper running, a small list, plenty of memory, or Guide in the app chosen: as before', () => {
    assert.equal(tv({ Net: { port: 47811 } }).helperGone(), false);
    assert.equal(tv({ Library: { count: () => 9000 } }).helperGone(), false);
    assert.equal(tv({ Player: { memSafe: '', lowMemory: () => false }, navigator: { deviceMemory: 2 } }).helperGone(), false);
    assert.equal(tv({ Store: { settings: { guideInApp: true } } }).helperGone(), false);
  });
  // A helper that starts late (a C2 right after an update): any TV waits for it in its first two minutes, then reads without it.
  await check('the helper not there yet in the first two minutes: the guide waits for it on any TV', () => {
    const c = tv({ Player: { memSafe: '', lowMemory: () => false }, navigator: { deviceMemory: 4 }, Library: { count: () => 9902 } });
    c.BOOT = Date.now(); assert.equal(c.helperGone(), true);
    c.BOOT = Date.now() - 121000; assert.equal(c.helperGone(), false);
    c.BOOT = Date.now(); c.Net.port = 47811; assert.equal(c.helperGone(), false);
  });
  // Issues #209 to #212: the public guide on a big list waits for the helper, and while something plays.
  const pw = pick('app/js/epg.js', ['helperGone', 'bigOnShort', 'holdOff', 'tight', 'bigList', 'pubWait', 'bigHold']) + ';var BIG_DIRECT = 20000, BOOT = 0, EARLY_MS = 120000;';
  function pub(o) {
    const c = Object.assign({ Player: { memSafe: 'turned on in Settings', lowMemory: () => true, stats: { res: '1080p', state: 'playing' } }, Views: { playing: { k: 'a' } }, Net: { port: 47811 }, Store: { settings: {} }, navigator: {}, Library: { count: () => 57787 }, document: { body: { classList: { contains: (k) => k === 'full' } } } }, o || {});
    vm.createContext(c); vm.runInContext(pw, c); return c;
  }
  await check('a big list, short of memory, playing a 4K channel: the public guide waits, stored copy and all', () => {
    assert.equal(pub({ Player: { memSafe: 'on', lowMemory: () => true, stats: { res: '2160p' } } }).pubWait(false), 'playing');
  });
  // Issue #217: with the last channel on at launch, the guide stayed empty until loaded by hand.
  await check('a big list playing, fullscreen or not: the public guide comes in once the channel shows it isn\'t 4K', () => {
    const inGuide = { body: { classList: { contains: () => false } } };
    assert.equal(pub().pubWait(false), '');
    assert.equal(pub({ document: inGuide }).pubWait(false), '');
    assert.equal(pub({ Player: { memSafe: 'on', lowMemory: () => true, stats: { res: '2160p' } } }).pubWait(false), 'playing');
    assert.equal(pub({ Player: { memSafe: 'on', lowMemory: () => true, stats: null } }).pubWait(false), 'playing');
    assert.equal(pub({ Player: { memSafe: 'on', lowMemory: () => true, stats: { res: '', state: 'playing' } } }).pubWait(false), '');
  });
  await check('a big list with the helper away on a TV short of memory: it waits for the helper', () => {
    assert.equal(pub({ Net: { port: 0 }, Views: { playing: null } }).pubWait(false), 'helper');
  });
  await check('Look again now, nothing playing, a smaller list, or plenty of memory: it reads as before', () => {
    assert.equal(pub().pubWait(true), '');
    assert.equal(pub({ Views: { playing: null } }).pubWait(false), '');
    assert.equal(pub({ Library: { count: () => 9000 } }).pubWait(false), '');
    assert.equal(pub({ Player: { memSafe: '', lowMemory: () => false } }).pubWait(false), '');
  });
  await check('Guide loading notices: Always by default, Only when it fails or Off when chosen', () => {
    const lv = (v) => { const c = { Store: { settings: v === undefined ? {} : { guideNotice: v } } }; vm.createContext(c); vm.runInContext(pick('app/js/epg.js', ['noticeLevel']), c); return c.noticeLevel(); };
    assert.equal(lv(undefined), 'all'); assert.equal(lv('problems'), 'problems'); assert.equal(lv('off'), 'off'); assert.equal(lv('nonsense'), 'all');
  });
  await check('the problem report masks server names in network errors', () => {
    const c = { Log: { redact: s => s }, Store: { settings: { playlists: [{ server: 'http://saved.example.net:8080', user: 'abc', pass: 'xyz' }] } } };
    vm.createContext(c); vm.runInContext(pick('app/js/diag.js', ['scrubber']), c);
    const s = c.scrubber();
    assert.equal(s('helper: getaddrinfo ENOTFOUND line.example-panel.top'), 'helper: getaddrinfo ENOTFOUND <server>');
    assert.equal(s('helper: connect ECONNREFUSED 203.0.113.7:443'), 'helper: connect ECONNREFUSED <server>:443');
    assert.equal(s('getaddrinfo ENOTFOUND saved.example.net'), 'getaddrinfo ENOTFOUND <provider>');
    assert.equal(s("Host: tv.example.org. is not in the cert's altnames: DNS:cdn.example.org"), "Host: <server>. is not in the cert's altnames: DNS:<server>");
    assert.equal(s('dns 198.51.100.23 answered nothing'), 'dns <address> answered nothing');
    for (const keep of ['connect ECONNREFUSED 127.0.0.1:47811', 'ETIMEDOUT after 15001ms', 'Chromium 87.0.4280.88', 'Chrome/87.0.4280.88', 'http://192.168.1.20:32400/library']) assert.equal(s(keep), keep);
    // The TV's or a phone's own home address on its own leaves too (issue #261); a link to a server at home keeps it.
    assert.equal(s('Web editor on port 8787 at 192.168.168.102'), 'Web editor on port 8787 at <home address>');
    assert.equal(s('editor save  [rev=29  from=10.0.0.47]'), 'editor save  [rev=29  from=<home address>]');
  });
  if (fails) process.exitCode = 1;
})();
