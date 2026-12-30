/* The box's player let go in the middle of a look (app/js/boxvideo.js poll): an event handler that stops playback
   (the error, the end) detaches it while poll is still going through what changed.  Issue #616: "Cannot read
   properties of null (reading 'noSound')" every few minutes on a Shield. */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + x : '')); if (!c) fail++; };
let state = {}, timer = null;
const errors = [];
const box = { open() {}, stop() {}, state: () => JSON.stringify(state), rect() {}, seek() {}, play() {}, pause() {}, rate() {}, audio() {} };
const style = () => ({ background: '', opacity: '', visibility: '' });
const listeners = {};
const video = { style: style(), parentNode: null, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1920, height: 1080, right: 1920, bottom: 1080 }),
  addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); }, dispatchEvent: (e) => { (listeners[e.type] || []).forEach((f) => f(e)); } };
const ctx = { Platform: { box }, Store: { settings: { boxPlayer: true } }, Event: function (t) { this.type = t; }, Promise, JSON, Math, Object, String, Array,
  document: { documentElement: { clientWidth: 1920 }, createElement: () => ({ style: style(), appendChild() {} }), body: { appendChild() {}, insertBefore() {} }, querySelectorAll: () => [] },
  window: { innerWidth: 1920 }, setInterval: (f) => { timer = f; return 1; }, clearInterval: () => {}, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/boxvideo.js'), 'utf8') + ';this.BV = BoxVideo;', ctx);
const BV = ctx.BV;
// The player stops (detach) when the box reports an error, as player.js does through the element's error event.
BV.attach(video, 'http://example.invalid/1.ts', { tracks() {}, unplayable() {} });
video.addEventListener('error', () => BV.detach());
state = { state: 'ready', w: 1920, h: 1080, err: 'Source error', errCode: 2001, audio: [{ id: '1', codec: 'audio/ac3', ch: 6, ok: false }] };
try { timer(); } catch (e) { errors.push(e.message); }
ok('#616: a look whose error event lets the player go ends quietly', errors.length === 0, errors.join('; '));
ok('...and the player is let go', BV.attached === false);
console.log(fail ? fail + ' failed' : 'all box player detach checks passed');
process.exit(fail ? 1 : 0);
