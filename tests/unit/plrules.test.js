/* Clean-up rules kept with a playlist (app/js/plrules.js, discussion #301): what each rule hides, and how its hides
   are carried into the edits on every load: new junk hidden, a fixed channel shown again, a hide made by hand
   never touched, and a rule's hide shown by hand kept shown for good. */
'use strict';
const assert = require('assert'), path = require('path');
global.Tidy = require(path.join(__dirname, '../../app/js/tidy.js'));
const R = require(path.join(__dirname, '../../app/js/plrules.js'));
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('PASS ' + name); };
const G = (id, name) => ({ id, name, raw: name });
const C = (k, g, name, extra) => Object.assign({ k, g, n: name }, extra || {});
function data() {
  return {
    groups: [G('g1', 'US | Sports'), G('g2', 'UK | Entertainment'), G('g3', 'FR | Général'), G('g4', 'XXX Adult'), G('g5', '##### USA #####'), G('g6', 'Radio'), G('g7', 'US | News'), G('g8', 'PPV Events')],
    channels: [C('a', 'g1', 'US | ESPN FHD'), C('b', 'g1', 'US | ESPN HD'), C('c', 'g1', 'US | FS1 HD'), C('d', 'g2', 'UK: BBC One HD'), C('e', 'g3', 'FR: TF1 HD'), C('f', 'g4', 'Adult 1'),
      C('h', 'g6', 'Jazz FM'), C('i', 'g7', 'US | CNN HD'), C('j', 'g7', 'US | Radio Sputnik'), C('m', 'g8', 'PPV 1')]
  };
}
t('each rule hides what it says, counted by rule', () => {
  const p = R.plan({ cc: ['us', 'uk'], adult: true, dividers: true, dupes: true, radio: true, empty: true }, data(), null);
  assert.strictEqual(p.groups.g3, 'cc', 'France is not kept');
  assert.ok(!p.groups.g1 && !p.groups.g2 && !p.groups.g7, 'US and UK are');
  assert.strictEqual(p.groups.g4, 'adult'); assert.strictEqual(p.groups.g5, 'dividers'); assert.strictEqual(p.groups.g6, 'radio');
  assert.ok(p.chans.b === 'dupes' && !p.chans.a, 'the FHD copy is kept, the HD one hidden');
  assert.strictEqual(p.chans.j, 'radio');
  assert.ok(!p.groups.g8, 'a group of no country stays unless asked');
  assert.strictEqual(R.plan({ cc: ['us'], noCc: true }, data()).groups.g8, 'cc');
});
t('channels that haven\'t played lately, by TiviBro\'s own mark', () => {
  const p = R.plan({ failing: true }, data(), (c) => c.k === 'c');
  assert.deepStrictEqual(Object.keys(p.chans), ['c']);
});
t('no rules: nothing planned', () => { assert.strictEqual(Object.keys(R.plan({}, data()).groups).length, 0); assert.ok(!R.any({ cc: [] })); });
t('carried into the edits: hidden, shown again, kept by hand, and your own hides left alone', () => {
  const d = data(), mine = {}; d.groups.forEach((g) => { mine[g.id] = 1; }); d.channels.forEach((c) => { mine[c.k] = 1; });
  const E = { hiddenGroups: { g2: 1 }, hiddenChannels: {} };       // UK hidden by hand
  let pl = Object.assign(R.plan({ cc: ['us'], adult: true }, d), { mine });
  let r = R.carry(pl, E);
  assert.ok(E.hiddenGroups.g3 && E.hiddenGroups.g4 && E.ruleHidG.g3 === 'cc', JSON.stringify(E));
  assert.ok(!E.ruleHidG.g2, 'UK was already hidden by hand: not the rule\'s');
  assert.strictEqual(r.hid, 2);
  // France shown by hand: kept for good.
  delete E.hiddenGroups.g3;
  r = R.carry(Object.assign(R.plan({ cc: ['us'], adult: true }, d), { mine }), E);
  assert.ok(E.ruleKeepG.g3 && !E.hiddenGroups.g3 && r.kept === 1, JSON.stringify(E));
  // The adult rule turned off: its hide is taken back; UK (yours) stays hidden.
  r = R.carry(Object.assign(R.plan({ cc: ['us'] }, d), { mine }), E);
  assert.ok(!E.hiddenGroups.g4 && !E.ruleHidG.g4 && E.hiddenGroups.g2 && r.shown === 1, JSON.stringify(E));
  // Another playlist's rule hides aren't this one's to take back.
  E.hiddenChannels['p2:x'] = 1; E.ruleHid['p2:x'] = 'dupes';
  R.carry(Object.assign(R.plan({ cc: ['us'] }, d), { mine }), E);
  assert.ok(E.hiddenChannels['p2:x'] && E.ruleHid['p2:x']);
});
t('on a reload: a channel the provider fixed comes back, a new copy is hidden', () => {
  const E = { hiddenGroups: {}, hiddenChannels: {} };
  let d = data(), mine = () => { const m = {}; d.groups.forEach((g) => { m[g.id] = 1; }); d.channels.forEach((c) => { m[c.k] = 1; }); return m; };
  R.carry(Object.assign(R.plan({ failing: true }, d, (c) => c.k === 'i'), { mine: mine() }), E);
  assert.ok(E.hiddenChannels.i);
  d.channels.push(C('n', 'g7', 'US | CNN SD'));
  R.carry(Object.assign(R.plan({ failing: true, dupes: true }, d, () => false), { mine: mine() }), E);
  assert.ok(!E.hiddenChannels.i, 'plays again: shown');
  assert.ok(E.hiddenChannels.n && E.ruleHid.n === 'dupes', 'the new SD copy hidden');
});
console.log(n + ' passed');
