/* Channels nobody sees are left out of the guide's name matching and the public guide (app/js/epg.js hiddenTest).
   Hidden for every profile: a copy in a shown group of your own (any profile's Favorites included) keeps a channel,
   and Show hidden or All channels includes hidden groups bring hidden groups back. */
'use strict';
const fs = require('fs'), vm = require('vm'), assert = require('assert'), acorn = require('acorn');
const src = fs.readFileSync('app/js/epg.js', 'utf8');
const ast = acorn.parse(src, { ecmaVersion: 2016 });
const body = ast.body.find((n) => n.type === 'VariableDeclaration').declarations[0].init.callee.body.body;
const fnNode = body.find((n) => n.type === 'FunctionDeclaration' && n.id.name === 'hiddenTest');

let fails = 0;
function check(name, fn) { try { fn(); console.log('PASS ' + name); } catch (e) { fails++; console.error('FAIL ' + name + ': ' + e.message); } }
// A fresh page per case: edits and settings as given, homeOf from a merge map.
function hidden(edits, settings, merged) {
  assert.ok(fnNode, 'hiddenTest is not in epg.js');
  const e = Object.assign({ hiddenGroups: {}, hiddenChannels: {}, custom: [] }, edits);
  const c = { Store: { edits: e, settings: Object.assign({}, settings) }, Library: { homeOf: (ch) => (merged || {})[ch.g] || ch.g } };
  vm.createContext(c);
  vm.runInContext(src.slice(fnNode.start, fnNode.end), c);
  return c.hiddenTest();
}
const ch = (k, g) => ({ k, g });

check('a channel in a hidden group is hidden', () => {
  const h = hidden({ hiddenGroups: { x1: 1 } });
  assert.strictEqual(h(ch('k1', 'x1')), true);
  assert.strictEqual(h(ch('k2', 'x2')), false);
});
check('a hidden channel in a shown group is hidden', () => {
  assert.strictEqual(hidden({ hiddenChannels: { k1: 1 } })(ch('k1', 'x2')), true);
});
check('a copy in your own group keeps it', () => {
  assert.strictEqual(hidden({ hiddenGroups: { x1: 1 }, custom: [{ id: 'c_x', items: ['k1'] }] })(ch('k1', 'x1')), false);
});
check('a copy in a group of your own that is hidden too does not keep it', () => {
  assert.strictEqual(hidden({ hiddenGroups: { x1: 1, c_x: 1 }, custom: [{ id: 'c_x', items: ['k1'] }] })(ch('k1', 'x1')), true);
});
check("another profile's Favorites keep it", () => {
  assert.strictEqual(hidden({ hiddenGroups: { x1: 1 }, 'favs@kid1': ['k1'] })(ch('k1', 'x1')), false);
});
check('a groupAdd copy keeps it', () => {
  assert.strictEqual(hidden({ hiddenGroups: { x1: 1 }, groupAdd: { x2: ['k1'] } })(ch('k1', 'x1')), false);
});
check('merged into a shown group: not hidden', () => {
  assert.strictEqual(hidden({ hiddenGroups: { x1: 1 } }, {}, { x1: 'x9' })(ch('k1', 'x1')), false);
});
check('Show hidden: nothing is hidden', () => {
  const h = hidden({ hiddenGroups: { x1: 1 }, hiddenChannels: { k2: 1 } }, { showHidden: true });
  assert.strictEqual(h(ch('k1', 'x1')), false);
  assert.strictEqual(h(ch('k2', 'x2')), false);
});
check('All channels includes hidden groups: hidden groups come back, hidden channels stay hidden', () => {
  const h = hidden({ hiddenGroups: { x1: 1 }, hiddenChannels: { k2: 1 } }, { allHidden: true });
  assert.strictEqual(h(ch('k1', 'x1')), false);
  assert.strictEqual(h(ch('k2', 'x2')), true);
});
check('a recently watched channel keeps it (Recent shows it), for every profile', () => {
  const h = hidden({ hiddenGroups: { x1: 1 }, recent: ['k1'], 'recent@kid1': ['k2'] });
  assert.strictEqual(h(ch('k1', 'x1')), false);
  assert.strictEqual(h(ch('k2', 'x1')), false);
  assert.strictEqual(h(ch('k3', 'x1')), true);
});
if (fails) { console.error(fails + ' failed'); process.exit(1); }
console.log('all hidden-channel checks passed');
