/* The guide request (the ids and names a guide is read for, app/js/epg.js needW) can be a few MB on a big list.  A guide
   load lets it go once it is through, read or not, and keeps only what was asked (its short hashes, for the next start). */
'use strict';
const fs = require('fs'), vm = require('vm'), assert = require('assert'), acorn = require('acorn');
const src = fs.readFileSync('app/js/epg.js', 'utf8');
const body = acorn.parse(src, { ecmaVersion: 2016 }).body.find((n) => n.type === 'VariableDeclaration').declarations[0].init.callee.body.body;
const names = ['loadXml', 'needW', 'wantedSliced', 'askedOf', 'addedSince', 'listHash', 'matchPrint', 'shownPrint', 'loadMatch', 'saveMatch',
  'ingest', 'matchNames', 'byNameKeys', 'nameOf', 'eachSliced', 'nameKeysOf', 'passReset', 'hiddenTest', 'nameKeys', 'norm', 'unprefixed',
  'tagCountry', 'regional', 'P', 'given', 'stem', 'fits', 'doubts', 'untangle', 'recentKeys', 'shownState', 'shownChanged', 'rematchShown'];
const code = body.filter((n) => n.type === 'FunctionDeclaration' && names.includes(n.id.name)).map((n) => src.slice(n.start, n.end)).join('\n') +
  '\nvar matchGen = 1, keyMemo = {}, nameMemo = {}, SLICE_MS = 30, SYNC_MAX = 3000, doubt = {}, cache = new Map(), idPl = {}, alias = {}, findMemo = {},' +
  ' icons = {}, chList = [], status = {}, statusOf = {}, matched = {}, lastMatches = {}, lastEvents = {}, lastShown = "", shownTimer = null, prepared = {},' +
  ' MATCH_V = "m1", guides = "", xmlReady = false, ADDED_WAIT = 3 * 3600e3, hMode = false, paused = null, progress = {}, guideAt = {};' +
  '\nvar U = { toast: function () {}, hash: function (s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; } return h.toString(36); } };' +
  '\nfunction sources() { return [{ url: "guide-a" }]; }\nfunction useHelper() { return Promise.resolve(false); }' +
  '\nfunction appCopy() { return Promise.resolve(this.stored || null); }\nfunction guard() { return { done: function () {}, safe: false }; }' +
  '\nfunction waitIdle() { return false; }\nfunction helperGone() { return false; }\nfunction runSet() {}\nfunction emit() {}\nfunction setProgress() {}' +
  '\nfunction rememberSizes() {}\nfunction hostOf(u) { return u; }\nfunction failToast() {}\nfunction mainGuideFailure() {}' +
  '\nfunction work(srcs, pub, g, sig, extra, pl, w) { this.asked = w; return Promise.resolve(this.reply()); }' +
  '\nfunction sigOf(p) { return U.hash(JSON.stringify(sources(p)) + "|" + p.epgDays + "|" + p.nameMatch); }';

let fails = 0;
const pending = [];
function check(name, fn) {
  pending.push(Promise.resolve().then(fn).then(() => console.log('PASS ' + name), (e) => { fails++; console.error('FAIL ' + name + ': ' + e.message); }));
}
// A fresh page per case: a small list with a guide id and names to ask for.
function world() {
  const store = new Map();
  const c = { Date, Map, setTimeout, clearTimeout, JSON, Object, Log: { info() {}, warn() {}, debug() {} },
    Events: { shortNames: () => false, of: () => null },
    Store: { playlist: { id: 'main', nameMatch: true, epgDays: 1, epgRefresh: 24 }, settings: {},
      edits: { epgMap: {}, renames: {}, hiddenGroups: {}, hiddenChannels: {}, custom: [], groupMerge: {} },
      idbGet: () => Promise.resolve(null), idbSet: () => Promise.resolve(),
      bigGet: (k) => Promise.resolve(store.has(k) ? JSON.parse(store.get(k)) : null),
      bigSet: (k, v) => { store.set(k, JSON.stringify(v)); return Promise.resolve(); } } };
  c.Library = { data: { channels: [{ k: 'a1', n: 'ZDF HD', g: 'x1', epg: 'zdf.de' }, { k: 'a2', n: 'ARTE', g: 'x1' }] },
    homeOf: (ch) => ch.g, name: (ch) => ch.n };
  vm.createContext(c);
  vm.runInContext(code, c);
  c.reply = () => ({ map: { 'zdf.de': [] }, matches: {}, icons: {}, channels: [], report: [] });
  return c;
}

check('a guide read: work() gets the request, then it is let go and what was asked stays', () => {
  const c = world();
  return c.loadXml(false, {}).then(() => {
    assert.ok(c.asked && c.asked.ids['zdf.de'] !== undefined, 'work() had no request');
    assert.strictEqual(c.prepared.main.w, null, 'the request is still held after the load');
    assert.ok(c.prepared.main.asked.length > 0, 'what was asked is gone');
  });
});
check('a stored guide that is still fresh (nothing read): the request is let go too', () => {
  const c = world();
  c.stored = { sig: vm.runInContext('sigOf(Store.playlist)', c), at: Date.now(), map: {}, matches: {}, icons: {}, channels: [], report: [] };
  c.Store.idbGet = () => Promise.resolve({ sig: c.stored.sig, h: [] });
  c.asked = 'not called';
  return c.loadXml(false, {}).then(() => {
    assert.strictEqual(c.asked, 'not called', 'the guide was read again');
    assert.strictEqual(c.prepared.main.w, null, 'the request is still held after the load');
    assert.ok(c.prepared.main.asked.length > 0, 'what was asked is gone');
  });
});

Promise.all(pending).then(() => {
  if (fails) { console.error(fails + ' failed'); process.exit(1); }
  console.log('all guide request checks passed');
});
