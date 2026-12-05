/* Guide ids a provider gave to many unrelated channels (app/js/epg.js doubts): on a real list one id stood for 24
   channels and "0" for 723.  The id is kept only for the channels whose name fits it. */
'use strict';
const fs = require('fs'), vm = require('vm'), assert = require('assert'), acorn = require('acorn');
const src = fs.readFileSync('app/js/epg.js', 'utf8');
const ast = acorn.parse(src, { ecmaVersion: 2016 });
const init = ast.body.find((n) => n.type === 'VariableDeclaration').declarations[0].init.callee.body.body;
const names = ['given', 'stem', 'fits', 'doubts', 'norm', 'unprefixed'];
const code = init.filter((n) => n.type === 'FunctionDeclaration' && names.includes(n.id.name)).map((n) => src.slice(n.start, n.end)).join('\n') + '\nvar doubt = {};';
let fails = 0;
function check(name, fn) { try { fn(); console.log('PASS ' + name); } catch (e) { fails++; console.error('FAIL ' + name + ': ' + e.message); } }
function world(chans) { const c = { Library: { data: { channels: chans } }, Log: { info() {} } }; vm.createContext(c); vm.runInContext(code, c); c.doubts(); return c; }
const ch = (k, n, epg, p) => ({ k, n, epg, p });

check('an id shared by unrelated channels is doubted for all of them', () => {
  const c = world(['USA | NESN', 'UK | BBC TWO', 'UK | PICK', 'ABC | PITTSBURGH | WTAE', 'MX | CNN INTERNATIONAL'].map((n, i) => ch('a' + i, n, 'actionplus.us')));
  assert.deepStrictEqual(['a0', 'a1', 'a2', 'a3', 'a4'].map((k) => c.given({ k, epg: 'actionplus.us' })), ['', '', '', '', '']);
});
check('the channel the shared id is named after keeps it', () => {
  const c = world(['USA | A&E', 'USA | CHEDDAR NEWS', 'USA | NBC SPORTS CHICAGO PLUS', 'USA | VSIN', 'USA | NBC SPORTS BAY AREA+'].map((n, i) => ch('e' + i, n, 'AandENetwork.us')));
  assert.strictEqual(c.given({ k: 'e0', epg: 'AandENetwork.us' }), 'AandENetwork.us');
  assert.strictEqual(c.given({ k: 'e1', epg: 'AandENetwork.us' }), '');
});
check('a station\'s channels sharing its id keep it, by call sign or name', () => {
  const c = world([ch('k1', 'CBS | BEAUMONT | KFDM', 'KFDM-DT.us_locals1'), ch('k2', 'CW | BEAUMONT 10 KFDM', 'KFDM-DT.us_locals1'), ch('k3', 'FOX | BEAUMONT | KFDM', 'KFDM-DT.us_locals1'),
    ch('k4', 'KFDM News', 'KFDM-DT.us_locals1'), ch('c1', 'CA | CITY TV', 'citytvtoronto.ca'), ch('c2', 'CA | CITY NEWS TORONTO', 'citytvtoronto.ca'), ch('c3', 'CA | CITY TORONTO', 'citytvtoronto.ca'), ch('c4', 'CITYTV HD', 'citytvtoronto.ca')]);
  Object.keys(c.doubt).length === 0 || assert.fail('doubted ' + Object.keys(c.doubt).join());
});
check('an id of zeros is none; ids used by three channels or fewer are trusted as they are', () => {
  const c = world([ch('z', 'PT | Fuel TV', '0'), ch('x1', 'USA | BET (WEST)', 'aande.us'), ch('x2', 'NBA TV', 'aande.us'), ch('x3', 'USA | PICKLEBALL TV', 'aande.us')]);
  assert.strictEqual(c.given({ k: 'z', epg: '0' }), '');
  assert.strictEqual(c.given({ k: 'x2', epg: 'aande.us' }), 'aande.us');
});
check('each playlist\'s ids are counted on their own', () => {
  const c = world([ch('p1', 'UK | PICK', 'x.us', 'a'), ch('p2', 'UK | WATCH', 'x.us', 'b'), ch('p3', 'UK | E!', 'x.us', 'c'), ch('p4', 'UK | TCM', 'x.us', '')]);
  assert.strictEqual(Object.keys(c.doubt).length, 0);
});
if (fails) { console.error(fails + ' failed'); process.exit(1); }
console.log('all guide id checks passed');
