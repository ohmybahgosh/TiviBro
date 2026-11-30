/* Profiles in the store (store.js useProfile): each profile's Favorites, recent channels, last channel and movie and show
   progress, kept beside the first profile's in each playlist's own file, with two playlists on too.  A TV with no
   profiles writes exactly what it always did.  Runs the real store.js in a sandbox. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? '  ' + x : '')); if (!c) fail++; };

function sandbox(ls) {
  const mem = Object.assign({}, ls || {});
  const localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
  const ctx = { console, localStorage, mem, setTimeout, clearTimeout, Log: { info() {}, warn() {}, error() {}, debug() {} } };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext('var U = { debounce: function (fn) { var d = function () { fn.apply(this, arguments); }; d.cancel = function () {}; return d; }, hash: function (s) { return String(s.length); }, toast: function () {} };', ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/store.js'), 'utf8') + '\nthis.Store = Store;', ctx);
  return ctx;
}
const A = { id: 'pA', name: 'Alpha', type: 'xtream', server: 'http://a.example', user: 'u', pass: 'p' };
const B = { id: 'pB', name: 'Bravo', type: 'xtream', server: 'http://b.example', user: 'u', pass: 'p' };
const file = (ctx, id) => JSON.parse(ctx.mem['tivibro.edits.' + id] || '{}');

// No profiles: the file is as it always was.
{
  const ctx = sandbox({ 'tivibro.settings': JSON.stringify({ playlists: [A], active: 'pA' }) });
  const S = ctx.Store;
  S.edits.recent.unshift('x1'); S.edits.resume.m5 = { pos: 100, dur: 6000 }; S.saveEdits();
  const f = file(ctx, 'pA');
  ok('no profiles: recents and progress in the plain fields, nothing else', f.recent[0] === 'x1' && f.resume.m5.pos === 100 && !Object.keys(f).some((k) => k.indexOf('@') >= 0), Object.keys(f).join());
}

// Two profiles on one playlist: each has its own, and the first profile's stay where they were.
{
  const ctx = sandbox({ 'tivibro.settings': JSON.stringify({ playlists: [A], active: 'pA', profiles: [{ id: 'kid1', name: 'Sam', kids: true }] }),
    'tivibro.edits.pA': JSON.stringify({ recent: ['x1'], last: 'x1', resume: { m5: { pos: 100, dur: 6000 } }, watched: { m6: 1 }, myList: ['m7'], custom: [{ id: 'c_fav', name: 'Favorites', items: ['x1', 'x2'] }] }) });
  const S = ctx.Store, E = () => S.edits, fav = () => E().custom.filter((g) => g.id === 'c_fav')[0].items;
  ok('the first profile is in use at the start', S.profileInUse === '' && fav().join() === 'x1,x2' && E().last === 'x1');
  S.useProfile('kid1');
  ok('a new profile starts empty: no Favorites, recents, last channel or progress', fav().length === 0 && E().recent.length === 0 && E().last === null && !Object.keys(E().resume).length && !Object.keys(E().watched).length && !E().myList.length);
  fav().push('x9'); E().recent.unshift('x9'); E().last = 'x9'; E().resume.m8 = { pos: 50, dur: 3000 }; E().watched.m9 = 1; S.saveEdits();
  let f = file(ctx, 'pA');
  ok('saved while the profile is in use: the first profile\'s stay in the plain fields', f.last === 'x1' && f.recent.join() === 'x1' && f.resume.m5 && !f.resume.m8 && f.custom[0].items.join() === 'x1,x2', JSON.stringify(f).slice(0, 300));
  ok('and the profile\'s beside them', f['last@kid1'] === 'x9' && f['recent@kid1'].join() === 'x9' && f['resume@kid1'].m8.pos === 50 && f['watched@kid1'].m9 === 1 && f['favs@kid1'].join() === 'x9');
  ok('the settings say which profile is in use', JSON.parse(ctx.mem['tivibro.settings']).profile === 'kid1');
  // A restart in the profile: its own again.
  const ctx2 = sandbox(ctx.mem), S2 = ctx2.Store, fav2 = () => S2.edits.custom.filter((g) => g.id === 'c_fav')[0].items;
  ok('after a restart the profile in use has its own', S2.profileInUse === 'kid1' && fav2().join() === 'x9' && S2.edits.last === 'x9' && S2.edits.resume.m8);
  S2.useProfile('');
  ok('back to the first profile: its own again', fav2().join() === 'x1,x2' && S2.edits.last === 'x1' && S2.edits.resume.m5 && !S2.edits.resume.m8 && S2.edits.myList.join() === 'm7');
  S2.useProfile('nope');
  ok('an unknown profile is the first one', S2.profileInUse === '');
  S2.forgetProfile('kid1');
  f = file(ctx2, 'pA');
  ok('a deleted profile\'s own go from the file', !Object.keys(f).some((k) => /@kid1$/.test(k)), Object.keys(f).join());
}

// Two playlists on: a profile's progress with the second playlist's movies goes to that playlist's file.
{
  const ctx = sandbox({ 'tivibro.settings': JSON.stringify({ playlists: [A, B], active: 'pA', profiles: [{ id: 'ann', name: 'Ann' }] }),
    'tivibro.edits.pA': JSON.stringify({ resume: { m1: { pos: 70, dur: 5000 } } }),
    'tivibro.edits.pB': JSON.stringify({ resume: { m2: { pos: 80, dur: 5000 } }, 'resume@ann': { m3: { pos: 90, dur: 5000 } } }) });
  const S = ctx.Store;
  S.attach('pB');
  ok('two playlists: the first profile sees both playlists\' progress', S.edits.resume.m1 && S.edits.resume['pB:m2'] && !S.edits.resume['pB:m3']);
  S.useProfile('ann');
  ok('two playlists: the profile sees its own from both files', S.edits.resume['pB:m3'] && !S.edits.resume.m1 && !S.edits.resume['pB:m2'], JSON.stringify(S.edits.resume));
  S.edits.resume['pB:m4'] = { pos: 60, dur: 5000 }; S.edits.resume.m5 = { pos: 60, dur: 5000 }; S.saveEdits();
  const fa = file(ctx, 'pA'), fb = file(ctx, 'pB');
  ok('two playlists: each movie\'s progress in its own playlist\'s file, under the profile', fb['resume@ann'].m4 && fb['resume@ann'].m3 && !fb.resume.m4 && fa['resume@ann'].m5 && !fa['resume@ann']['pB:m4'], JSON.stringify({ fa, fb }).slice(0, 400));
  ok('two playlists: the first profile\'s untouched', fa.resume.m1 && fb.resume.m2 && !fa.resume.m5);
  S.detach('pB');
  ok('two playlists: taking the second off leaves the profile\'s own from the first', S.edits.resume.m5 && !S.edits.resume['pB:m4']);
}

console.log(fail ? fail + ' profile store test(s) failed' : 'all profile store tests passed');
process.exit(fail ? 1 : 0);
