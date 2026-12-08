/* Matching the guide to a big channel list works in slices of about 30 ms (app/js/epg.js eachSliced), so the TV
   keeps reacting to the remote; a newer guide load stops an older pass.  Name keys are worked out once per pass. */
'use strict';
const fs = require('fs'), vm = require('vm'), assert = require('assert'), acorn = require('acorn');
const src = fs.readFileSync('app/js/epg.js', 'utf8');
const ast = acorn.parse(src, { ecmaVersion: 2016 });
const body = ast.body.find((n) => n.type === 'VariableDeclaration').declarations[0].init.callee.body.body;
const names = ['eachSliced', 'nameKeysOf', 'passReset', 'nameKeys', 'norm', 'unprefixed', 'tagCountry', 'regional'];
const found = body.filter((n) => n.type === 'FunctionDeclaration' && names.includes(n.id.name));
const code = found.map((n) => src.slice(n.start, n.end)).join('\n') + '\nvar matchGen = 1, keyMemo = {}, nameMemo = {}, SLICE_MS = 30, SYNC_MAX = 3000;';

let fails = 0;
const pending = [];
function check(name, fn) {
  pending.push(Promise.resolve().then(fn).then(() => console.log('PASS ' + name), (e) => { fails++; console.error('FAIL ' + name + ': ' + e.message); }));
}
// A fresh page per case: a clock that moves 10 ms each time it is read, and a counted setTimeout.
function world() {
  let now = 0;
  const c = { Date: { now: () => (now += 10) }, timeouts: 0 };
  c.setTimeout = (f, ms) => { c.timeouts++; return setTimeout(f, ms); };
  vm.createContext(c);
  assert.strictEqual(found.length, names.length, 'missing in epg.js: ' + names.filter((n) => !found.some((f) => f.id.name === n)).join());
  vm.runInContext(code, c);
  return c;
}
const range = (n) => Array.from({ length: n }, (_, i) => i);

check('a small list runs in one go, in order', () => {
  const c = world(), seen = [];
  const p = c.eachSliced(range(10), (x, i) => { seen.push(i); }, 1);
  assert.deepStrictEqual(seen, range(10));
  assert.strictEqual(c.timeouts, 0);
  return p.then((done) => assert.strictEqual(done, true));
});
check('a big list yields and still visits every item in order', () => {
  const c = world(), seen = [];
  return c.eachSliced(range(5000), (x, i) => { seen.push(i); }, 1).then((done) => {
    assert.strictEqual(done, true);
    assert.ok(c.timeouts >= 1, 'never yielded');
    assert.deepStrictEqual(seen, range(5000));
  });
});
check('a newer generation stops the run', () => {
  const c = world();
  let last = -1;
  return c.eachSliced(range(5000), (x, i) => { last = i; if (i === 3500) c.matchGen = 2; }, 1).then((done) => {
    assert.strictEqual(done, false);
    assert.ok(last < 4999, 'went on to the end');
  });
});
check('nameKeysOf gives what nameKeys gives, and remembers it', () => {
  const c = world();
  ['DE| 3SAT HD', 'NDR Fernsehen HH', 'PRIME: ZDFINFO', ''].forEach((s) => {
    assert.deepStrictEqual(c.nameKeysOf(s), c.nameKeys(s));
  });
  const a = c.nameKeysOf('PRIME: ZDFINFO');
  assert.strictEqual(c.nameKeysOf('PRIME: ZDFINFO'), a);
  c.passReset();
  assert.notStrictEqual(c.nameKeysOf('PRIME: ZDFINFO'), a);
});
check('a throw inside a long pass rejects instead of hanging', () => {
  const c = world();
  return c.eachSliced(range(5000), (x, i) => { if (i === 4000) throw new Error('odd channel'); }, 1).then(
    () => assert.fail('resolved'), (e) => assert.strictEqual(e.message, 'odd channel'));
});
check('a throw inside a short pass rejects too (the same either way)', () => {
  const c = world();
  let p;
  assert.doesNotThrow(() => { p = c.eachSliced(range(10), () => { throw new Error('odd'); }, 1); });
  return p.then(() => assert.fail('resolved'), (e) => assert.strictEqual(e.message, 'odd'));
});

Promise.all(pending).then(() => {
  if (fails) { console.error(fails + ' failed'); process.exit(1); }
  console.log('all slice checks passed');
});
