/* The helper lets go of big work's garbage on 1 GB TVs (service/relieve.js, issues #209, #244, #245): one collection a
   few seconds after the work, several asks in a row make one, the heap is smaller after it, and nothing at all on a
   TV with more memory.
     node tests/unit/relieve.test.js */
'use strict';
const assert = require('assert'), cp = require('child_process'), path = require('path');
const R = path.join(__dirname, '../../service/relieve.js');
// Each case in its own process: relieve.js decides once, when it's loaded.
function run(env, code) { return JSON.parse(cp.execFileSync(process.execPath, ['-e', code], { env: Object.assign({}, process.env, env) }).toString().trim().split('\n').pop()); }
const work = `
  const r = require(${JSON.stringify(R)});
  let junk = []; for (let i = 0; i < 300000; i++) junk.push({ i, s: 'x'.repeat(40) + i });   // a big list read...
  setTimeout(() => { junk = null; }, 3900);   // ...let go just before the collection (4 s), or a newer Node may have collected it by itself
  for (let i = 0; i < 5; i++) r.soon('test ' + i);                                                        // asked five times in a row
  setTimeout(() => console.log(JSON.stringify(r.stats())), 5500);`;
const on = run({ TIVIBRO_RELIEVE: '1' }, work);
assert.ok(on.on, 'on when asked (a 1 GB TV)');
assert.strictEqual(on.count, 1, 'five asks in a row make one collection: ' + on.count);
assert.strictEqual(on.last.why, 'test 4', 'it says what it was for');
assert.ok(on.last.heapMB[1] < on.last.heapMB[0], 'the heap is smaller after it: ' + on.last.heapMB.join(' > '));
const off = run({ TIVIBRO_RELIEVE: '0' }, work);
assert.ok(!off.on && off.count === 0, 'nothing on a TV with more memory');
console.log('all letting-go checks passed (' + on.last.heapMB.join(' MB > ') + ' MB in ' + on.last.ms + ' ms)');
