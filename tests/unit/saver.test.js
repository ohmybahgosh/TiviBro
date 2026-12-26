/* TiviBro's screensaver (saver.js): when it starts (never while a video plays anywhere, over a paused one on its own
   clock, with nothing playing after "Starts after"), and which looks it shows (those turned on that have something). */
'use strict';
const fs = require('fs'), vm = require('vm');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + x : '')); if (!c) fail++; };
let tick = null;
const ctx = { console, setInterval: (f) => { if (!tick) tick = f; return 0; }, clearInterval: () => {}, setTimeout: () => 0, clearTimeout: () => {}, Date, Math, String, JSON,
  document: { body: { classList: { contains: () => false }, appendChild: () => {} }, hidden: false, getElementById: () => null, querySelectorAll: () => [],
    createElement: () => ({ classList: { add: () => {}, remove: () => {} }, style: {}, innerHTML: '' }) },
  Store: { settings: {} }, Log: { info: (a, m) => logs.push(m), warn: (a, m) => logs.push(m) } };
const logs = [];
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('app/js/saver.js', 'utf8') + '\nthis.Saver = Saver;', ctx);
const S = ctx.Saver, base = { enabled: true, hidden: false, playing: false, paused: false, idle: 0, after: 300000, pausedAfter: 300000 };
const parts = (t) => { const p = S._time(t); return p.hm + '|' + p.ap; };
ok('a 24-hour clock is all big numbers, minutes too, so it changes every minute', parts('16:42') === '16:42|' && parts('16.42') === '16.42|' && parts('0:05') === '0:05|', parts('16:42'));
ok('…and a 12-hour one has its PM apart', parts('8:42 PM') === '8:42|PM' && parts('8:42pm') === '8:42|pm' && parts('8:42 p.m.') === '8:42|p.m.', parts('8:42 PM'));
ok('a menu left alone: on after "Starts after"', S._due(Object.assign({}, base, { idle: 300000 })) && !S._due(Object.assign({}, base, { idle: 299000 })));
ok('never over a video that plays', !S._due(Object.assign({}, base, { playing: true, idle: 9e6 })));
ok('…full screen or not: a paused one counts wherever it is', S._due(Object.assign({}, base, { paused: true, idle: 300000 })) && !S._due(Object.assign({}, base, { paused: true, idle: 299000 })));
ok('over a paused video: after its own wait', S._due(Object.assign({}, base, { paused: true, idle: 300000 })));
ok('…and never when that is "Never"', !S._due(Object.assign({}, base, { paused: true, idle: 9e6, pausedAfter: 0 })));
ok('turned off, or TiviBro in the background: never', !S._due(Object.assign({}, base, { enabled: false, idle: 9e6 })) && !S._due(Object.assign({}, base, { hidden: true, idle: 9e6 })));
ok('by default, with no WebGL, no Plex, no games and no footage: the clock and the bouncing logo', S._ready().join() === 'clock,bounce', S._ready().join());
ok('a look passed over is in the log once, with why (issue #300)', logs.filter((l) => /globe left out, this TV has no WebGL/.test(l)).length === 1 && (S._ready(), logs.filter((l) => /globe left out/.test(l)).length === 1), logs.join(' | '));
ok('the video looks (space station, northern lights, nebula) wait to be turned on; the others are on until turned off', !S.lookOn('space') && !S.lookOn('nebula') && !S.lookOn('aurora') && S.lookOn('globe'));
ctx.SaverFx = { ok: () => true };
ok('with WebGL: the drawn pictures join in', S._ready().join() === 'globe,horizon,glass,clock,bounce', S._ready().join());
ctx.Player = { memSafe: true };
ok('…on a TV short of memory, not the Earth\'s large maps', S._ready().join() === 'glass,clock,bounce', S._ready().join());
ctx.Player = undefined;
ctx.Store.settings.saverLooks = { clock: false, bounce: false, globe: false, horizon: false, glass: true };
ok('a look turned off is left out', S._ready().join() === 'glass', S._ready().join());
ctx.Store.settings.saverLooks = { space: true, aurora: true };
ok('a video look only once its files are downloaded', S._ready().indexOf('space') < 0 && S._ready().indexOf('aurora') < 0 && S.missing().join() === 'orbit,station,drift,aurora', S.missing().join());
delete ctx.SaverFx;
ctx.Store.settings.saverLooks = { clock: false, aurora: false, library: false, teams: false, bounce: false };
ok('all turned off: the clock anyway', S._ready().join() === 'clock', S._ready().join());
ok('family-friendly: PG-13 and TV-14 in, R, TV-MA and no rating out', S._rated({ contentRating: 'PG-13' }) && S._rated({ contentRating: 'TV-14' }) && !S._rated({ contentRating: 'R' }) && !S._rated({ contentRating: 'TV-MA' }) && !S._rated({}));
ctx.Store.settings.saverRated = false;
ok('…and with the switch off, everything', S._rated({ contentRating: 'R' }) && S._rated({}));
(async () => {
/* Turn the screen off instead (discussion #184): with nothing playing the helper is asked to turn it off; the first
   button turns it on again and is used up; where the TV refuses, the screen dims instead. */
const asked = []; let refuse = false;
let power = 'Screen Off';
ctx.Net = { port: 1, ctlFetch: (u, o) => { if (!o.body) return Promise.resolve({ ok: true, json: () => Promise.resolve({ power }) }); asked.push(JSON.parse(o.body).on); return Promise.resolve({ ok: !refuse, status: refuse ? 409 : 200, json: () => Promise.resolve(refuse ? { error: 'refused' } : { ok: true }) }); } };
ctx.Store.settings.saverScreenOff = true; ctx.Store.settings.saverAfter = 2;
S.start(); S.activity();
const realNow = Date.now; let fake = realNow();
ctx.Date = class extends Date {}; ctx.Date.now = () => fake;
const wait = () => new Promise((r) => setTimeout(r, 5));
fake += 3 * 60000; tick(); await wait();
ok('nothing playing: the screen is turned off, not a look', S.dark && !S.on && asked.join() === 'false', asked.join());
fake += 20000; tick(); await wait();
ok('still off while the TV says so', S.dark);
power = 'Active'; fake += 20000; tick(); await wait();
ok('the TV woke it by itself (a button TiviBro didn\'t see): on again, the wait starts over', !S.dark && asked.join() === 'false', asked.join());
power = 'Screen Off'; fake += 3 * 60000; tick(); await wait();
ok('...and off again after another wait', S.dark && asked.join() === 'false,false', asked.join());
ok('the first button only turns it on again', S.activity() === true && !S.dark && asked.join() === 'false,false,true');
ctx.Player = { current: { n: 'x' }, userPaused: true }; ctx.Store.settings.saverPaused = 2;
fake += 3 * 60000; tick(); await wait();
ok('over a paused video: the looks, not the screen off', S.on && !S.dark);
S.activity(); ctx.Player = { current: null, userPaused: false }; refuse = true;
fake += 3 * 60000; tick(); await wait(); await wait();
ok('the TV refuses: the screen dims instead of a look', S.on && !S.dark && S.dimmed);
S.activity();
fake += 3 * 60000; tick(); await wait();
ok('…and the next time it dims straight away, without asking the TV again', S.dimmed && asked.filter((x) => x === false).length === 3, asked.join());
S.activity(); ctx.Store.settings.saverScreenOff = false; ctx.Store.settings.saverShow = 'dim';
fake += 3 * 60000; tick(); await wait();
ok('Just dim the screen: dimmed, no look', S.on && S.dimmed);
S.activity(); ctx.Player = { current: { n: 'x' }, userPaused: true };
fake += 3 * 60000; tick(); await wait();
ok('…over a paused video the looks still show', S.on && !S.dimmed);
S.activity(); ctx.Player = { current: { n: 'Episode 1' }, userPaused: false };
fake += 45 * 60000; tick(); await wait();
ok('a whole episode without a button: nothing comes on', !S.on && !S.dark);
ctx.Player = { current: null, userPaused: false };   // it ended; the next one is loading
fake += 15000; tick(); await wait();
ok('the next episode loading straight after: the wait counts from when it stopped playing, not the last button', !S.on && !S.dark);
S.activity(); ctx.Player = { current: null, userPaused: false };
ctx.Store.settings.saver = 'off';
ok('Screensaver off: it never holds the TV\'s back', !S.holds() && !S.enabled());
// The video looks' files: the ones nothing wants are deleted by themselves (discussion #36: about 60 MB kept with the
// screensaver off).
const posted = [];
ctx.Net = { port: 1, ctlFetch: (u, o) => { if (o.method === 'POST') posted.push(u.replace(/^.*\/saver\//, '')); return Promise.resolve({ json: () => Promise.resolve({ state: 'ready', have: ['orbit', 'station', 'drift', 'aurora'] }) }); } };
ctx.Store.settings.saverLooks = { space: true };
await new Promise((r) => S.footage(r));
ok('screensaver off: every downloaded file is unused, its looks on or not', S.unused().join() === 'orbit,station,drift,aurora' && !S.missing().length, S.unused().join());
fake += 11 * 60000; tick(); await wait(); await wait();
ok('…and deleted without asking', posted.join() === 'remove?names=orbit,station,drift,aurora', posted.join());
ctx.Store.settings.saver = 'on';
ok('screensaver on: only the files of looks turned off are unused', S.unused().join() === 'aurora', S.unused().join());
if (fail) { console.log(fail + ' screensaver test(s) failed'); process.exit(1); }
console.log('all screensaver tests passed');
})();
