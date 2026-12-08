/* The public guide looks only for channels someone sees (app/js/epg.js missingSliced, sportsSliced), in slices.
   For those, the result is the same as before this change: the old functions are read from git and run beside. */
'use strict';
const fs = require('fs'), vm = require('vm'), assert = require('assert'), acorn = require('acorn'), cp = require('child_process');
const fnsOf = (text) => acorn.parse(text, { ecmaVersion: 2016 }).body.find((n) => n.type === 'VariableDeclaration').declarations[0].init.callee.body.body;
const pick = (text, names) => fnsOf(text).filter((n) => n.type === 'FunctionDeclaration' && names.includes(n.id.name)).map((n) => text.slice(n.start, n.end)).join('\n');
const src = fs.readFileSync('app/js/epg.js', 'utf8');
const old = cp.execSync('git show 4983ad17:app/js/epg.js', { encoding: 'utf8', maxBuffer: 1 << 26 });
const SHARED = ['P', 'PL', 'handId', 'given', 'shortAllowed'];
const NEW = ['missingSliced', 'sportsSliced', 'eachSliced', 'hiddenTest'];
const STUBS = '\nvar matchGen = 1, SLICE_MS = 30, SYNC_MAX = 3000, doubt = {}, matched = { a3: "covered.de" }, PUB_ID = /^pub:/;' +
  '\nfunction live(id) { return id === "covered.de" || id === "zdf.de"; }\nfunction own(ch, id) { return id; }';

let fails = 0;
const pending = [];
function check(name, fn) {
  pending.push(Promise.resolve().then(fn).then(() => console.log('PASS ' + name), (e) => { fails++; console.error('FAIL ' + name + ': ' + e.message); }));
}
const CHANS = [
  { k: 'a1', n: 'DE| ARTE', g: 'x1' }, { k: 'a2', n: 'DE| ZDF', g: 'x1', epg: 'zdf.de' }, { k: 'a3', n: 'DE| 3SAT', g: 'x1' },
  { k: 'a4', n: 'DE| SPORT1', g: 'x2' }, { k: 'a5', n: 'US| ESPN', g: 'x2', epg: 'espn.us' }, { k: 'a6', n: 'DE| PHOENIX', g: 'x2' },
  { k: 'e1', n: 'PPV 01', g: 'x2' }, { k: 'a7', n: 'DE| SKY SPORT', g: 'x2', epg: 'zdf.de' }, { k: 'h1', n: 'US| CNN', g: 'x9' },
  { k: 'h2', n: 'US| FOX SPORTS', g: 'x9', epg: 'zdf.de' },
];
// A fresh page per case, the new code or the old one.  Group x9 is hidden; e1 is an event channel; x2 is a sports group.
function world(code) {
  const c = { Date, setTimeout, Log: { info() {} }, eventCalls: [], Net: { active: true },
    Store: { playlist: { id: 'main' }, edits: { epgMap: {}, hiddenGroups: { x9: 1 }, hiddenChannels: {}, custom: [] }, settings: {} },
    PubEpg: { conf: () => ({ on: true }), appId: () => '', sportsOn: () => true, isSports: (n, g) => /sport/i.test(n) || g === 'Sports' } };
  c.Events = { of: (ch) => { c.eventCalls.push(ch.k); return ch.k === 'e1'; } };
  c.Library = { data: { channels: CHANS }, homeOf: (ch) => ch.g, noGuide: () => false, groupName: (g) => (g === 'x2' ? 'Sports' : 'Other') };
  vm.createContext(c);
  vm.runInContext(code + STUBS, c);
  return c;
}
const fresh = () => world(pick(src, SHARED.concat(NEW)));
const before = () => world(pick(old, SHARED.concat(['missing', 'sportsChannels'])));
const keys = (list) => Array.from(list, (ch) => ch.k);           // (an array of this realm: the page's arrays are another)
const visible = (list) => list.filter((ch) => ch.g !== 'x9');

check('missing gives the same visible channels as before', () => {
  const want = keys(visible(before().missing()));
  assert.ok(want.length >= 3, 'the fixture leaves too little missing: ' + want);
  return fresh().missingSliced(1).then((m) => assert.deepStrictEqual(keys(m), want));
});
check('hidden channels are never looked up in the public guide', () => {
  return fresh().missingSliced(1).then((m) => assert.ok(!keys(m).some((k) => /^h/.test(k)), keys(m).join()));
});
check('Events.of is not called for hidden channels', () => {
  const c = fresh();
  return c.missingSliced(1).then(() => assert.ok(!c.eventCalls.some((k) => /^h/.test(k)), c.eventCalls.join()));
});
check('sports channels: the same rules, visible channels only', () => {
  const b = before(), miss = b.missing(), want = keys(visible(b.sportsChannels(miss)));
  assert.ok(want.length >= 1, 'the fixture has no sports channel with a guide');
  const c = fresh();
  return c.missingSliced(1).then((m) => c.sportsSliced(m, 1)).then((s) => assert.deepStrictEqual(keys(s), want));
});
check('a newer generation gives null', () => {
  const c = fresh();
  c.matchGen = 2;
  return Promise.all([c.missingSliced(1), c.sportsSliced([], 1)]).then(([m, s]) => { assert.strictEqual(m, null); assert.strictEqual(s, null); });
});

Promise.all(pending).then(() => {
  if (fails) { console.error(fails + ' failed'); process.exit(1); }
  console.log('all public guide preparation checks passed');
});
