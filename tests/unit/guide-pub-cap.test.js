// Issues #473, #474: a public guide pass over 30,000 channels that found 166 of them, on a 57,682-channel list, came
// right before TiviBro closed, three times in an hour.  After a pass that found next to none, the next looks for 5,000:
// the channels it found first, then your own.  Runs epg.js's pubYield, pubCap and pubPick in a sandbox.
'use strict';
const fs = require('fs'), vm = require('vm'), acorn = require('acorn'), assert = require('assert');
const src = fs.readFileSync('app/js/epg.js', 'utf8');
const body = acorn.parse(src, { ecmaVersion: 2016 }).body.find((n) => n.type === 'VariableDeclaration').declarations[0].init.callee.body.body;
const fn = (name) => { const n = body.find((x) => x.type === 'FunctionDeclaration' && x.id.name === name); assert(n, name); return src.slice(n.start, n.end); };
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + x)); if (!c) fails++; };
const store = {};
const ctx = { JSON, Math, logs: [], localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } } };
vm.createContext(ctx);
vm.runInContext([
  /var PUB_MAX = 30000, PUB_LOW = 5000;/.exec(src)[0],
  'var pubMatched = {};',
  'function P() { return { id: "pl1" }; }',
  'var Store = { edits: { recent: ["c40000"], hiddenGroups: {} } }, Library = { customGroups: function () { return []; } };',
  'var Log = { info: function (c, m) { logs.push(m); } };',
  fn('pubYield'), fn('pubCap'), fn('pubPick'),
  'this.pubYield = pubYield; this.pubPick = pubPick; this.setMatched = function (m) { pubMatched = m; };'
].join('\n'), ctx);
const miss = []; for (let i = 0; i < 44177; i++) miss.push({ k: 'c' + i, g: 'g' });
ok('no pass yet: the first 30,000', ctx.pubPick(miss).length === 30000, ctx.pubPick(miss).length);
ctx.pubYield(30000, 166);
ctx.setMatched({ c43000: 'x', c43001: 'y' });
const few = ctx.pubPick(miss);
ok('after one that found 166: 5,000, found ones first, then recent', few.length === 5000 && few[0].k === 'c43000' && few[1].k === 'c43001' && few[2].k === 'c40000', few.length + ' ' + few.slice(0, 3).map((c) => c.k));
ok('the log says why', /the last pass found few/.test(ctx.logs[ctx.logs.length - 1]), ctx.logs[ctx.logs.length - 1]);
ctx.pubYield(30000, 2400);
ok('a pass that found plenty: 30,000 again', ctx.pubPick(miss).length === 30000);
console.log(fails ? fails + ' failed' : 'all public guide cap checks passed');
process.exit(fails ? 1 : 0);
