/* Every playlist's guide is read again once it is older than that playlist's own Guide refresh (app/js/epg.js stale,
   asked by the app every 5 minutes).  Issue #613: a second playlist's guide (the first an HDHomeRun with no guide file)
   ran out between starts, because only the first playlist's age counted. */
'use strict';
const fs = require('fs'), vm = require('vm'), assert = require('assert'), acorn = require('acorn');
const src = fs.readFileSync('app/js/epg.js', 'utf8');
const ast = acorn.parse(src, { ecmaVersion: 2016 });
// The stale method's own text, from the object Epg returns.
let stale = null;
(function walk(n) {
  if (!n || typeof n !== 'object' || stale) return;
  if (n.type === 'Property' && n.key && n.key.name === 'stale') { stale = src.slice(n.value.start, n.value.end); return; }
  for (const k in n) { const v = n[k]; if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v.type === 'string') walk(v); }
})(ast);
assert.ok(stale, 'Epg.stale is there');
const H = 3600e3, T0 = 100 * H;
const ctx = { Store: { loaded: () => ctx.pls }, guideAt: {}, staleTried: 0, sources: (p) => p.srcs, P: () => ctx.pls[0] };
vm.createContext(ctx);
vm.runInContext('var stale = ' + stale + ';', ctx);
ctx.pls = [{ id: 'hdhr', epgRefresh: 12, srcs: [] }, { id: 'sv', epgRefresh: 12, srcs: [{ url: 'x' }] }];
ctx.guideAt.sv = T0;
assert.strictEqual(ctx.stale(T0 + 11 * H), false, 'not yet: 11 hours old');
assert.strictEqual(ctx.stale(T0 + 13 * H), true, '#613: the second playlist\'s guide is past its 12 hours');
assert.strictEqual(ctx.stale(T0 + 13.5 * H), false, 'a reload that failed is not asked again within the hour');
assert.strictEqual(ctx.stale(T0 + 14.2 * H), true, '...but an hour later it is');
ctx.staleTried = 0; ctx.pls[1].epgRefresh = 0;
assert.strictEqual(ctx.stale(T0 + 50 * H), false, 'Guide refresh Never: never');
ctx.pls[1].epgRefresh = 12; ctx.guideAt = {};
assert.strictEqual(ctx.stale(T0 + 50 * H), false, 'a guide not read yet is the start\'s job, not this look\'s');
console.log('PASS every playlist\'s guide refreshes on its own schedule (#613)');
