/* Assigning a guide by hand (app/js/epg.js rankGuide, assign): the guide channels whose names fit a channel's best
   come first, so most channels take one press, and going through many reads the guide again once, not each time. */
'use strict';
const fs = require('fs'), vm = require('vm'), acorn = require('acorn');
const src = fs.readFileSync('app/js/epg.js', 'utf8');
const ast = acorn.parse(src, { ecmaVersion: 2016 });
const body = ast.body.find(n => n.type === 'VariableDeclaration').declarations[0].init.callee.body.body;
const fns = ['norm', 'unprefixed', 'words', 'fit', 'rankGuide', 'nowOn', 'assign', 'assignedLoad'];
const vars = ['STOP', 'assignTimer'];
const code = body.filter(n => (n.type === 'FunctionDeclaration' && fns.includes(n.id.name)) ||
  (n.type === 'VariableDeclaration' && n.declarations.some(d => vars.includes(d.id.name)))).map(n => src.slice(n.start, n.end)).join('\n');
let fails = 0;
function ok(name, cond, got) { if (cond) console.log('PASS ' + name); else { fails++; console.error('FAIL ' + name + (got !== undefined ? ': ' + got : '')); } }

const timers = [], toasts = [], inits = [];
const c = {
  PUB_ID: /^\w+:[A-Z]{2}\//, xmlMode: true, loading: null, cache: new Map([['espn.us', { list: [{ s: Date.now() - 1000, e: Date.now() + 1000, t: 'SportsCenter' }] }]]),
  Store: { edits: { epgMap: {} }, saveEdits() {} }, emit() {}, Library: {}, I18n: { t: s => s },
  U: { toast: s => toasts.push(s) }, init: (l, own) => { inits.push(own); return Promise.resolve(); },
  setTimeout: (f, ms) => { timers.push(f); return timers.length; }, clearTimeout: id => { if (id) timers[id - 1] = null; }, Date
};
vm.createContext(c); vm.runInContext(code, c);

const list = [['espn.us', 'ESPN'], ['espn2.us', 'ESPN2'], ['espnews.us', 'ESPNews'], ['fs1.us', 'FOX Sports 1'], ['wjbk.us', 'FOX 2 (WJBK) Detroit'],
  ['bbc1.uk', 'BBC One'], ['iptvepg:US/ESPNU.us', 'ESPNU'], ['tsn1.ca', 'TSN 1'], ['amc.us', 'AMC'], ['e.us', 'E!']];
const top = (n, k) => c.rankGuide(n, list, k || 3).map(x => x.name).join(' | ');
ok('the same name first', top('US: ESPN HD').split(' | ')[0] === 'ESPN', top('US: ESPN HD'));
ok('a number keeps its channel apart', top('ESPN 2').split(' | ')[0] === 'ESPN2', top('ESPN 2'));
ok('words shared: a local station by its call sign', top('FOX 2 DETROIT WJBK').split(' | ')[0] === 'FOX 2 (WJBK) Detroit', top('FOX 2 DETROIT WJBK'));
ok('a provider prefix is no part of the name', top('PRIME: BBC ONE FHD').split(' | ')[0] === 'BBC One', top('PRIME: BBC ONE FHD'));
ok('a short name is no match for every name with its letter in it', top('Metro Report') === '', top('Metro Report'));
ok('nothing alike: nothing offered', c.rankGuide('Pluto Crime', list).length === 0, top('Pluto Crime'));
ok('what is on now, from what the guide holds', c.nowOn('espn.us') === 'SportsCenter' && c.nowOn('amc.us') === '');

// Assigning: a guide channel with programmes needs no reload; ones the guide wasn't read for wait, then one reload.
const ch = k => ({ k });
ok('one the guide holds: no reload', c.assign(ch('a'), 'espn.us') === false && timers.length === 0);
ok('one it doesn\'t: the reload waits', c.assign(ch('b'), 'amc.us') === true && timers.filter(Boolean).length === 1 && inits.length === 0);
c.assign(ch('c'), 'tsn1.ca'); c.assign(ch('d'), 'iptvepg:US/ESPNU.us');
ok('more in a row: still one reload waiting', timers.filter(Boolean).length === 1, timers.filter(Boolean).length);
timers.filter(Boolean).forEach(f => f());
ok('then the guide is read once, its own files included', inits.length === 1 && inits[0] === true, JSON.stringify(inits));
ok('the picks are kept', c.Store.edits.epgMap.b === 'amc.us' && c.Store.edits.epgMap.d === 'iptvepg:US/ESPNU.us');
c.assign(ch('b'), '');
ok('removing one needs no reload', !('b' in c.Store.edits.epgMap) && inits.length === 1);

// A guide load still running (often the first channel's, #36): the second waits for it, then loads only if the
// running one didn't bring its guide channel.
(async () => {
  let done; c.loading = new Promise((r) => { done = r; });
  timers.length = 0; inits.length = 0;
  c.assign(ch('e'), 'fs1.us');
  timers.filter(Boolean).forEach(f => f());
  ok('while a load runs, the next one waits', inits.length === 0, JSON.stringify(inits));
  c.loading.then(() => { c.loading = null; }); done(); await c.loading; await null;
  timers.splice(0).filter(Boolean).forEach(f => f());
  ok('and loads once it has finished', inits.length === 1, JSON.stringify(inits));
  // One the finished load already brought: nothing more to read.
  inits.length = 0; c.loading = new Promise((r) => { done = r; });
  c.assign(ch('f'), 'bbc1.uk'); timers.splice(0).filter(Boolean).forEach(f => f());
  c.cache.set('bbc1.uk', { list: [] }); c.loading.then(() => { c.loading = null; }); done(); await c.loading; await null;
  timers.splice(0).filter(Boolean).forEach(f => f());
  ok('a guide channel the running load brought is not read again', inits.length === 0, JSON.stringify(inits));
  if (fails) { console.error(fails + ' failed'); process.exit(1); }
})();
