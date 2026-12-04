/* Letting go of the garbage big work leaves behind, on TVs with about 1 GB (issues #209, #244, #245, discussion #248).
   V8 collects when it likes, and lets its heap grow to about twice what is alive first.  After the helper reads a
   guide, a big portal's movie list, the editor's channel list or the phone's, what it read with stays as garbage
   (and the Buffers it held, outside the heap) until then: the helpers on these TVs swung between about 70 and
   160 MB, and webOS closes TiviBro when the TV runs short.  soon(why) asks for one collection a few seconds after the
   work (work that keeps coming, a save every few seconds, doesn't put it off), at most once every MIN_GAP.  What is alive stays; on a small heap that
   is a short pause.  Nothing on a TV with more memory, or on a Node without V8's gc (Node 0.12, webOS 4).
   Plain ES5 for Node 0.12. */
'use strict';
var os = require('os');
var WAIT = 4000, MIN_GAP = 20000, SMALL_MB = 1700;
var collect = null, timer = null, last = 0, count = 0, why = '';
try { require('v8').setFlagsFromString('--expose_gc'); collect = require('vm').runInNewContext('gc'); if (typeof collect !== 'function') collect = null; } catch (e) { collect = null; }

// A TV with about 1 GB (webOS says 1,331 MB on these): the only ones where the headroom is what gets TiviBro closed.
function small() { try { return os.totalmem() / 1048576 <= SMALL_MB; } catch (e) { return false; } }
var on = !!collect && (process.env.TIVIBRO_RELIEVE === '1' || (process.env.TIVIBRO_RELIEVE !== '0' && small()));

// Big work just finished (why: a word for the record): one collection a moment later.
function soon(w) {
  if (!on) return;
  why = w || why;
  if (timer) return;                                    // one already coming: more asks don't put it off
  timer = setTimeout(run, Math.max(WAIT, last + MIN_GAP - Date.now()));
  if (timer.unref) timer.unref();
}
// The collection itself; its heap before and after are kept for the helper's own record (stats).
var lastStat = null;
function run() {
  timer = null;
  if (!collect) return;
  var before = process.memoryUsage(), t = Date.now();
  try { collect(); } catch (e) { collect = null; on = false; return; }
  var after = process.memoryUsage();
  last = Date.now(); count++;
  lastStat = { why: why, ms: last - t, heapMB: [Math.round(before.heapUsed / 1048576), Math.round(after.heapUsed / 1048576)], rssMB: [Math.round(before.rss / 1048576), Math.round(after.rss / 1048576)] };
}
function stats() { return { on: on, count: count, last: lastStat }; }

module.exports = { soon: soon, stats: stats, _run: run, get on() { return on; } };
