// MkvSubs: extracts embedded SRT subtitle tracks from MKV movies/series (the native
// engine's <video> doesn't expose them on its own) via targeted EBML reads over HTTP
// Range requests. Runs mkvsubs.js against hand-built EBML byte fragments.
const fs = require('fs'), path = require('path'), vm = require('vm');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + x : '')); if (!c) fail++; };

// ---- tiny EBML byte builders, for constructing fixtures only ----
const { idBytes, sizeByte, strBytes, el, trackEntry, u8, uintBytes, seek, cuePoint, trackVint, i16be, blockHeader, blockGroupEl, simpleBlockEl, uintBytesFixed, seekFixed, cuePointFixed, buildMkv } = require("../lib/mkv-fixture");

const mkvFixtures = {
  '1.mkv': buildMkv({ subtitleTrack: { number: 7, lang: 'en' }, cuesIndexesSubtitle: true }),
  'novideosubs.mkv': buildMkv({ subtitleTrack: { number: 7, lang: 'en' }, cuesIndexesSubtitle: false }),
  'novsubtracks.mkv': buildMkv({ subtitleTrack: null }),
  // real files tag Language with the raw 3-letter metadata code (e.g. 'dut' for Dutch),
  // not a display name -- the menu/UI should show "Dutch", not "dut".
  'dutlabel.mkv': buildMkv({ subtitleTrack: { number: 7, lang: 'dut' }, cuesIndexesSubtitle: true }),
  'cacheme.mkv': buildMkv({ subtitleTrack: { number: 7, lang: 'en' }, cuesIndexesSubtitle: true }),
  // fresh, single-use fixtures so the cross-reconnect cache doesn't make these tests
  // hit the synchronous cached fast-path instead of the async path they exercise
  'cancelearly.mkv': buildMkv({ subtitleTrack: { number: 7, lang: 'en' }, cuesIndexesSubtitle: true }),
  'delay.mkv': buildMkv({ subtitleTrack: { number: 7, lang: 'en' }, cuesIndexesSubtitle: true })
};
let fetchCallCount = 0;
function fakeFetch(url, options) {
  fetchCallCount++;
  const m = /\/([^/]+)$/.exec(url);
  const name = m ? m[1] : '';
  if (name === 'dropsconnection.mkv') return Promise.reject(new Error('simulated connection drop'));
  const data = mkvFixtures[name];
  if (!data) return Promise.resolve({ ok: false, status: 404, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) });
  const range = (options && options.headers && options.headers.Range) || '';
  const rm = /bytes=(\d+)-(\d+)/.exec(range);
  let start = 0, end = data.length - 1;
  if (rm) { start = +rm[1]; end = Math.min(+rm[2], data.length - 1); }
  if (start >= data.length) return Promise.resolve({ ok: false, status: 416, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) });
  const slice = data.slice(start, end + 1);
  return Promise.resolve({ ok: true, status: 206, contentRange: 'bytes ' + start + '-' + end + '/' + data.length, arrayBuffer: () => Promise.resolve(slice.buffer.slice(slice.byteOffset, slice.byteOffset + slice.byteLength)) });
}
let abortedRequests = 0, responseMode = '', bodyReads = 0, redirectTarget = '', requestUrls = [], faultResponse = null;
class FakeXHR {
  open(method, url) { this.url = url; requestUrls.push(url); }
  setRequestHeader(k, v) { this.headers = this.headers || {}; this.headers[k] = v; }
  getResponseHeader() { return this.contentRange; }
  send() {
    if (responseMode === 'pending') return;
    fakeFetch(this.url, {headers: this.headers}).then(r => {
      if (this.aborted) return;
      this.responseURL = redirectTarget || this.url;
      this.status = (faultResponse && faultResponse(this)) || (responseMode === 'ignoreRange' ? 200 : r.status);
      this.contentRange = responseMode === 'wrongRange' ? 'bytes 1-20/100' : r.contentRange;
      this.readyState = 2;
      this.onreadystatechange();
      if (this.aborted) return;
      bodyReads++;
      return r.arrayBuffer().then(ab => { if (!this.aborted) { this.response = ab; this.onload(); } });
    }).catch(() => { if (!this.aborted) this.onerror(); });
  }
  abort() { this.aborted = true; abortedRequests++; if (this.onabort) this.onabort(); }
}
function makeFakeTrackElement() {
  const cues = [];
  return { kind: '', label: '', srclang: '', track: { cues: cues, addCue(c) { cues.push(c); } } };
}
function flush(rounds) {
  rounds = rounds || 20;
  let p = Promise.resolve();
  for (let i = 0; i < rounds; i++) p = p.then(() => new Promise(res => setTimeout(res, 0)));
  return p;
}
function waitForAsync(cond) { return flush().then(() => cond()); }

const ctx = {
  console, Promise, setTimeout, clearTimeout, XMLHttpRequest: FakeXHR,
  fetch: (...a) => fakeFetch(...a),
  Net: { wrap: u => u },
  Log: { debug() {}, warn() {}, info() {} },
  // Tracks are read only while shown (as on the TV, where Subs turns on the preferred language).
  Subs: { autoOn: () => true },
  document: { createElement: tag => (tag === 'track' ? makeFakeTrackElement() : {textContent: ''}) },
  VTTCue: function (start, end, text) { this.startTime = start; this.endTime = end; this.text = text; },
  btoa: (s) => Buffer.from(s, 'latin1').toString('base64'), atob: (s) => Buffer.from(s, 'base64').toString('latin1')
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/util.js'), 'utf8') + '\nthis.U = U;', ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/pgs.js'), 'utf8') + '\nthis.Pgs = Pgs;', ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/embedsubs.js'), 'utf8') + '\nthis.EmbedSubs = EmbedSubs;', ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/mkvsubs.js'), 'utf8') + '\nthis.MkvSubs = MkvSubs;', ctx);
const MkvSubs = ctx.MkvSubs;
MkvSubs.startupDelayMs = 0; // keep every other test fast/deterministic; the dedicated delay test below sets its own value and restores this

// ---- readTracks ----
const buf = u8([].concat(
  trackEntry(3, 17, 'S_TEXT/UTF8', 'nl', true),
  trackEntry(1, 1, 'V_MPEG4/ISO/AVC', '', false)
));
ok('reads a subtitle track with language and forced flag',
  (() => {
    const tracks = MkvSubs.readTracks(buf, 0, buf.length);
    const sub = tracks.find(t => t.type === 17);
    return !!sub && sub.number === 3 && sub.codecId === 'S_TEXT/UTF8' && sub.language === 'nl' && sub.forced === true;
  })());

ok('an omitted language tag uses the Matroska English default',
  (() => {
    const tracks = MkvSubs.readTracks(buf, 0, buf.length);
    const vid = tracks.find(t => t.type === 1);
    return !!vid && vid.number === 1 && vid.codecId === 'V_MPEG4/ISO/AVC' && vid.language === 'eng';
  })());

const named = u8(el('AE', [].concat(el('D7',[3]),el('83',[17]),el('86',strBytes('S_TEXT/UTF8')),
  el('22B59D',strBytes('nl-NL')),el('22B59C',strBytes('eng')),el('536E',strBytes('Dutch SDH')))));
const namedTrack = MkvSubs.readTracks(named,0,named.length)[0];
ok('BCP 47 takes precedence regardless of element order and keeps track names', namedTrack.language==='nl-NL' && namedTrack.name==='Dutch SDH');

const videoOnlyBuf = u8(trackEntry(1, 1, 'V_MPEG4/ISO/AVC', '', false));
ok('an MKV with no subtitle track returns an empty subtitle list, not throwing',
  MkvSubs.readTracks(videoOnlyBuf, 0, videoOnlyBuf.length).filter(t => t.type === 17).length === 0);

ok('a truncated Tracks buffer does not throw and returns whatever it could read',
  (() => { try { MkvSubs.readTracks(buf.slice(0, 5), 0, 5); return true; } catch (e) { return false; } })());

// ---- readSeekHead ----
const seekHeadBuf = u8([].concat(seek('1C53BB6B', 900), seek('1654AE6B', 50)));
ok('SeekHead maps Cues to its segment-relative position',
  MkvSubs.readSeekHead(seekHeadBuf, 0, seekHeadBuf.length)['1C53BB6B'] === 900);

// ---- readCuesForTrack ----
const cuesBuf = u8([].concat(
  cuePoint(0, 3, 120),
  cuePoint(2000, 3, 5000),
  cuePoint(999, 1, 10)
));
ok('readCuesForTrack returns only the requested track, in order, with correct times',
  (() => {
    const cues = MkvSubs.readCuesForTrack(cuesBuf, 0, cuesBuf.length, 3, 1000000);
    return cues.length === 2 && cues[0].timeSec === 0 && cues[0].clusterPos === 120 && cues[1].timeSec === 2 && cues[1].clusterPos === 5000;
  })());

ok('a track number with no cues in Cues returns an empty array, not throwing',
  MkvSubs.readCuesForTrack(cuesBuf, 0, cuesBuf.length, 99, 1000000).length === 0);

// ---- readClusterBlocks ----
const clusterBuf = u8([].concat(
  el('E7', uintBytes(1000)),
  blockGroupEl(3, 500, 1500, 'Hello, world!'),
  blockGroupEl(1, 0, 1000, 'ignored'),
  simpleBlockEl(3, 0, 0x02, 'laced-skip')
));
ok('reads one subtitle cue from a Cluster with correct absolute timing and text',
  (() => {
    const cues = MkvSubs.readClusterBlocks(clusterBuf, 0, clusterBuf.length, 3, 1000000);
    const c = cues.find(c => c.text === 'Hello, world!');
    return c && Math.abs(c.startSec - 1.5) < 0.001 && Math.abs(c.endSec - 3.0) < 0.001;
  })());

ok('ignores blocks belonging to other tracks',
  MkvSubs.readClusterBlocks(clusterBuf, 0, clusterBuf.length, 1, 1000000).every(c => c.text !== 'Hello, world!'));

ok('skips a laced block for the target track instead of misreading it',
  MkvSubs.readClusterBlocks(clusterBuf, 0, clusterBuf.length, 3, 1000000).length === 1);

ok('a truncated Cluster buffer does not throw',
  (() => { try { MkvSubs.readClusterBlocks(clusterBuf.slice(0, 10), 0, 10, 3, 1000000); return true; } catch (e) { return false; } })());

// Some releases tag their S_TEXT/UTF8 track as plain SRT but the text still carries ASS
// override codes like {\an8} (position overrides) -- strip them, don't display them.
const assTagCluster = u8([].concat(
  el('E7', uintBytes(1000)),
  blockGroupEl(3, 500, 1500, '{\\an8}Hello, world!')
));
ok('strips ASS override codes like {\\an8} from cue text instead of displaying them literally',
  MkvSubs.readClusterBlocks(assTagCluster, 0, assTagCluster.length, 3, 1000000)[0].text === 'Hello, world!');

// ---- only the shown track is read (as MP4 does): a file with dozens of languages has a block per
// language in every cluster, and reading them all left the shown one seconds behind the picture ----
ok('only tracks being shown are read, per track, and nothing while none is shown', (() => {
  const MKV = MkvSubs.MKV;
  const rec = { fetched: {}, index: { segmentDataStart: 0, timecodeScale: 1000000, perTrackCues: [
    { track: { number: 3 }, cues: [{ timeSec: 10, clusterPos: 100, relativePos: 5 }, { timeSec: 40, clusterPos: 200, relativePos: 7 }] },
    { track: { number: 4 }, cues: [{ timeSec: 10, clusterPos: 100, relativePos: 9 }] }
  ] } };
  const none = MKV.candidates(rec, 10, { demand: () => null, timing: () => null });
  const second = MKV.candidates(rec, 10, { demand: i => (i === 1 ? 'now' : null), timing: () => null });
  rec.fetched['1:100'] = true;
  const afterRead = MKV.candidates(rec, 10, { demand: i => (i === 1 ? 'now' : null), timing: () => null });
  const first = MKV.candidates(rec, 10, { demand: i => (i === 0 ? 'now' : null), timing: () => null });
  return MKV.lazy === true && none.length === 0 &&
    second.length === 1 && JSON.stringify(second[0].keys) === '["1:100"]' &&
    afterRead.length === 0 &&
    JSON.stringify(first.map(it => it.keys)) === '[["0:100"],["0:200"]]' &&
    !MKV.complete(rec, 10);
})());

ok('readCuesForTrack keeps a CueDuration as the cue end', (() => {
  const withDuration = u8(el('BB', [].concat(el('B3', uintBytes(1000)), el('B7', [].concat(el('F7', [3]), el('F1', uintBytes(40)), el('B2', uintBytes(120000)))))));
  const c = MkvSubs.readCuesForTrack(withDuration, 0, withDuration.length, 3, 1000000)[0];
  return c && c.timeSec === 1 && c.endSec === 121;
})());

ok('switching to a track mid-line reads the line still on screen (it started before the window)', (() => {
  const rec = { fetched: {}, index: { segmentDataStart: 0, timecodeScale: 1000000, perTrackCues: [
    { track: { number: 3 }, cues: [{ timeSec: 0, endSec: 120, clusterPos: 100 }] },
    { track: { number: 4 }, cues: [{ timeSec: 0, clusterPos: 100 }] }
  ] } };
  // Track 0's index says how long the line lasts, so it is read.  Track 1's doesn't: a line that started
  // more than 30 s back is not looked for (the reader stays near the playhead).
  const items = MkvSubs.MKV.candidates(rec, 90, { demand: () => 'now', timing: () => null });
  return items.length === 1 && JSON.stringify(items[0].keys) === '["0:100"]';
})());


// ---- extract() ----
(async function () {
  ok('read() takes only the asked tracks from a cluster several tracks share, under their own index', await (async () => {
    const cluster = u8(el('1F43B675', [].concat(el('E7', uintBytes(1000)), blockGroupEl(3, 0, 2000, 'Three'), blockGroupEl(4, 0, 2000, 'Four'))));
    const rec = { fetched: {}, index: { segmentDataStart: 0, timecodeScale: 1000000, perTrackCues: [
      { track: { number: 3, codecId: 'S_TEXT/UTF8' }, cues: [{ timeSec: 1, clusterPos: 0 }] },
      { track: { number: 4, codecId: 'S_TEXT/UTF8' }, cues: [{ timeSec: 1, clusterPos: 0 }] }
    ] } };
    const range = (s, e) => Promise.resolve(cluster.slice(s, e + 1));
    const item = MkvSubs.MKV.candidates(rec, 1, { demand: i => (i === 1 ? 'now' : null), timing: () => null })[0];
    const out = await MkvSubs.MKV.read(rec, item, range, () => true);
    return out.length === 1 && out[0].track === 1 && out[0].text === 'Four';
  })());
  // Blu-ray picture subtitles (S_HDMV/PGS): the block's bytes come back as base64 behind Pgs.TAG, and decode.
  ok('a PGS block comes back as a picture that decodes', await (async () => {
    const seg = (type, data) => [type, data.length >> 8, data.length & 255].concat(data);
    const set = [].concat(seg(0x16, [7, 128, 4, 56, 0x10, 0, 1, 0x80, 0, 0, 1, 0, 0, 0, 0, 0, 10, 0, 20]), seg(0x14, [0, 0, 1, 235, 128, 128, 255]),
      seg(0x15, [0, 0, 0, 0xC0, 0, 0, 10, 0, 2, 0, 1, 1, 1, 0, 0, 1, 1, 0, 0]), seg(0x80, []));
    const block = el('A0', [].concat(el('A1', blockHeader(5, 0, 0x00).concat(set)), el('9B', uintBytes(2000))));
    const cluster = u8(el('1F43B675', [].concat(el('E7', uintBytes(1000)), block)));
    const rec = { fetched: {}, index: { segmentDataStart: 0, timecodeScale: 1000000, perTrackCues: [{ track: { number: 5, codecId: 'S_HDMV/PGS' }, cues: [{ timeSec: 1, clusterPos: 0 }] }] } };
    const range = (s, e) => Promise.resolve(cluster.slice(s, e + 1));
    const item = MkvSubs.MKV.candidates(rec, 1, { demand: () => 'now', timing: () => null })[0];
    const out = await MkvSubs.MKV.read(rec, item, range, () => true);
    const pic = out[0] && ctx.Pgs.is(out[0].text) ? ctx.Pgs.decode(out[0].text.slice(ctx.Pgs.TAG.length)) : null;
    return pic && pic.w === 1920 && pic.objects[0].x === 10 && pic.objects[0].y === 20 && pic.objects[0].px[3] === 255;
  })());
  for (const [name,codec,text,expected] of [
    ['drawing','ASS','0,0,Default,,0,0,0,,{\\p1}m 0 0 l 20 0 20 20{\\p0}Hello','Hello'],
    ['drawing-only','ASS','0,0,Default,,0,0,0,,{\\p2}m 0 0 l 20 0 20 20',''],
    ['literal','UTF8','Press <Enter> to continue.  2 < 3 and 5 > 4.','Press <Enter> to continue.  2 < 3 and 5 > 4.'],
    ['styled','UTF8','{\\an8}<i>Hello</i> &amp; <b>world</b>','Hello & world']
  ]) {
    mkvFixtures[name+'.mkv']=buildMkv({subtitleTrack:{number:7,lang:'en',codec:'S_TEXT/'+codec},cuesIndexesSubtitle:true,cueText:text});
    const v={children:[],appendChild(el){this.children.push(el);}};
    const h=MkvSubs.extract('http://mock/'+name+'.mkv',v); await flush(50);
    const cues=v.children[0] && v.children[0].track.cues;
    ok('subtitle conversion: '+name, cues && (expected ? cues.length===1 && cues[0].text===expected : cues.length===0));
    h.cancel();
  }
  mkvFixtures['large-index.mkv'] = buildMkv({ subtitleTrack: { number: 7, lang: 'en' }, cuesIndexesSubtitle: true, indexPadding: 1631554 });
  const largeVideo = { children: [], appendChild(el) { this.children.push(el); } };
  const largeHandle = MkvSubs.extract('http://mock/large-index.mkv', largeVideo);
  await flush(60);
  ok('a subtitle index over 1 MB still exposes its tracks and cues', largeVideo.children.length === 1 && largeVideo.children[0].track.cues[0].text === 'Hi there');
  largeHandle.cancel();
  const oversized = Array.from(buildMkv({subtitleTrack:{number:7,lang:'en'},cuesIndexesSubtitle:true}));
  const cuesAt = Buffer.from(oversized).lastIndexOf(Buffer.from('1c53bb6b','hex'));
  const oldSize = MkvSubs.readVint(u8(oversized),cuesAt+4);
  oversized.splice(cuesAt+4,oldSize.next-cuesAt-4,...sizeByte(8*1024*1024+1));
  mkvFixtures['oversized-index.mkv'] = u8(oversized);
  const oversizeVideo = {children:[],appendChild(el){this.children.push(el);}};
  fetchCallCount = 0;
  const oversizeHandle = MkvSubs.extract('http://mock/oversized-index.mkv',oversizeVideo);
  await flush(50);
  ok('an index beyond the memory bound is rejected before reading its payload',oversizeVideo._mkvSubsState==='error' && fetchCallCount===2 && oversizeVideo.children.length===0);
  oversizeHandle.cancel();
  for (const codec of ['S_TEXT/ASS', 'S_TEXT/SSA', 'S_TEXT/WEBVTT']) {
    const name = codec.split('/')[1].toLowerCase() + '.mkv';
    const ass = codec !== 'S_TEXT/WEBVTT';
    mkvFixtures[name] = buildMkv({ subtitleTrack: { number: 7, lang: 'en', codec }, cuesIndexesSubtitle: true,
      cueText: ass ? '0,0,Default,,0,0,0,,{\\i1}Hello, world!\\NNext\\hline' : '<v Speaker>Hello, world!</v>\nNext&nbsp;line' });
    const video = { children: [], appendChild(el) { this.children.push(el); } };
    const h = MkvSubs.extract('http://mock/' + name, video);
    await flush(50);
    const c = video.children[0] && video.children[0].track.cues[0];
    ok(codec + ' is extracted as readable text with container timing', c && c.text === 'Hello, world!\nNext\u00a0line' && c.startTime === 1 && c.endTime === 3);
    h.cancel();
  }
  mkvFixtures['signed-link'] = buildMkv({ subtitleTrack: { number: 7, lang: 'en' }, cuesIndexesSubtitle: true });
  const signedVideo = { children: [], appendChild(el) { this.children.push(el); } };
  const signedHandle = MkvSubs.extract('http://mock/signed-link', signedVideo, null, 'mkv');
  await flush(50);
  ok('a known MKV is extracted even when its signed URL has no extension', signedVideo.children.length === 1 && signedVideo.children[0].track.cues[0].text === 'Hi there');
  signedHandle.cancel();
  ok('extracts a subtitle cue end to end and adds it to a <track> on the video', await (async () => {
    const video = { children: [], appendChild(el) { this.children.push(el); } };
    MkvSubs.extract('http://p/movie/u/p/1.mkv', video);
    return waitForAsync(() => video.children.length === 1 && video.children[0].track.cues.length === 1 && video.children[0].track.cues[0].text === 'Hi there');
  })());

  ok('a non-.mkv URL does nothing: no fetch call, no <track> added', await (async () => {
    const video = { children: [], appendChild(el) { this.children.push(el); } };
    fetchCallCount = 0;
    MkvSubs.extract('http://p/movie/u/p/1.mp4', video);
    await flush();
    return fetchCallCount === 0 && video.children.length === 0;
  })());

  // mkvmerge indexes only the video by default: the subtitle lines are found by reading the Clusters the
  // video's cue points name, whole (a WEB-DL episode with 35 subtitle tracks and none indexed).
  ok('a file whose Cues index only the video still gets its subtitles, from the clusters', await (async () => {
    const video = { children: [], appendChild(el) { this.children.push(el); } };
    MkvSubs.extract('http://p/movie/u/p/novideosubs.mkv', video);
    return waitForAsync(() => video.children.length === 1 && video.children[0].track.cues.length === 1 && video.children[0].track.cues[0].text === 'Hi there');
  })());

  ok("cancel() before the async fetches resolve prevents any <track> from being added", await (async () => {
    const video = { children: [], appendChild(el) { this.children.push(el); } };
    const h = MkvSubs.extract('http://p/movie/u/p/cancelearly.mkv', video);
    h.cancel();
    return waitForAsync(() => video.children.length === 0);
  })());

  ok('a fetch that rejects (simulated dropped connection) does not throw out of extract()', (() => {
    const video = { children: [], appendChild(el) { this.children.push(el); } };
    try { MkvSubs.extract('http://p/movie/u/p/dropsconnection.mkv', video); return true; } catch (e) { return false; }
  })());

  ok('a valid MKV with a Tracks element but zero subtitle tracks adds nothing, no error', await (async () => {
    const video = { children: [], appendChild(el) { this.children.push(el); } };
    MkvSubs.extract('http://p/movie/u/p/novsubtracks.mkv', video);
    return waitForAsync(() => video.children.length === 0);
  })());

  ok('startupDelayMs defers the first fetch, so the video connection gets priority right after a (re)connect', await (async () => {
    const video = { children: [], appendChild(el) { this.children.push(el); } };
    MkvSubs.startupDelayMs = 50;
    fetchCallCount = 0;
    MkvSubs.extract('http://p/movie/u/p/delay.mkv', video);
    const nothingYet = fetchCallCount === 0;
    await new Promise(r => setTimeout(r, 120));
    await flush();
    MkvSubs.startupDelayMs = 0;
    return nothingYet && fetchCallCount > 0 && video.children.length === 1;
  })());

  ok('uses a human-readable language name for the label, not the raw metadata code', await (async () => {
    const video = { children: [], appendChild(el) { this.children.push(el); } };
    MkvSubs.extract('http://p/movie/u/p/dutlabel.mkv', video);
    return waitForAsync(() => video.children.length === 1 && video.children[0].label === 'Dutch' && video.children[0].srclang === 'nl');
  })());

  ok('cancel() after a <track> was already attached removes it from the video (a reconnect must not leave stale tracks behind)', await (async () => {
    const video = { children: [], appendChild(el) { this.children.push(el); }, removeChild(el) { const i = this.children.indexOf(el); if (i >= 0) this.children.splice(i, 1); } };
    const h = MkvSubs.extract('http://p/movie/u/p/1.mkv', video);
    const attachedOk = await waitForAsync(() => video.children.length === 1);
    h.cancel();
    await flush();
    return attachedOk && video.children.length === 0;
  })());

  ok('caches cues across extract() calls: a reconnect re-attaches cached cues without re-fetching the clusters', await (async () => {
    // First extraction (populates the cache for this URL).
    const v1 = { children: [], appendChild(el) { this.children.push(el); }, removeChild(el) { const i = this.children.indexOf(el); if (i >= 0) this.children.splice(i, 1); } };
    MkvSubs.extract('http://p/movie/u/p/cacheme.mkv', v1);
    await waitForAsync(() => v1.children.length === 1 && v1.children[0].track.cues.length === 1);
    // Simulate a reconnect: fresh extract() for the SAME url, fresh video element.
    const v2 = { children: [], appendChild(el) { this.children.push(el); }, removeChild(el) { const i = this.children.indexOf(el); if (i >= 0) this.children.splice(i, 1); } };
    fetchCallCount = 0;
    MkvSubs.extract('http://p/movie/u/p/cacheme.mkv', v2);
    await flush();
    // Cue present on the reconnect, and no per-cluster peek/full fetches happened (served from cache).
    return v2.children.length === 1 && v2.children[0].track.cues.length === 1 && v2.children[0].track.cues[0].text === 'Hi there' && fetchCallCount === 0;
  })());

  ok('cached cues attach synchronously on reconnect (no await), so subtitles do not vanish on every provider cut', (() => {
    // cacheme.mkv is already fully cached by the previous test.
    const v = { children: [], appendChild(el) { this.children.push(el); }, removeChild(el) { const i = this.children.indexOf(el); if (i >= 0) this.children.splice(i, 1); } };
    MkvSubs.extract('http://p/movie/u/p/cacheme.mkv', v);
    // No flush/await: must already be attached from cache.
    return v.children.length === 1 && v.children[0].track.cues.length === 1;
  })());

  ok('sparse extraction skips a 2 MB video payload and preserves subtitle timing', await (async () => {
    const media = el('A3', blockHeader(1, 0, 0).concat(new Array(2 * 1024 * 1024).fill(42)));
    const bytes = u8(el('1F43B675', el('E7', uintBytes(1000)).concat(media, blockGroupEl(7, 250, 3000, 'Sparse subtitle'))));
    let total = 0;
    const cues = await MkvSubs.readSparseCluster((start, end) => {
      const data = bytes.slice(start, end + 1); total += data.length; return Promise.resolve(data);
    }, 0, [7], 1000000);
    console.log('Sparse cluster transferred ' + total + ' bytes of ' + bytes.length);
    return total < 10000 && cues.length === 1 && cues[0].text === 'Sparse subtitle' && cues[0].startSec === 1.25 && cues[0].endSec === 4.25;
  })());

  ok('relative cue positions skip intervening media headers', await (async () => {
    const stamp = el('E7', uintBytes(1000));
    const media = el('A3', blockHeader(1, 0, 0).concat(new Array(10000).fill(42)));
    const pos = stamp.length + media.length;
    const bytes = u8(el('1F43B675', stamp.concat(media, blockGroupEl(7, -250, 3000, 'Indexed'))));
    let calls = 0;
    const cues = await MkvSubs.readSparseCluster((start, end) => {
      calls++; return Promise.resolve(bytes.slice(start, end + 1));
    }, 0, [7], 1000000, [pos]);
    const index = u8(el('BB', el('B3', [0]).concat(el('B7', el('F7', [7]).concat(el('F1', [0]), el('F0', uintBytes(pos)))))));
    const parsed = MkvSubs.readCuesForTrack(index, 0, index.length, 7, 1000000);
    return calls === 3 && cues.length === 1 && cues[0].text === 'Indexed' && cues[0].startSec === 0.75 && parsed[0].relativePos === pos;
  })());

  ok('buffering aborts an active read and resumes after the buffer refills', await (async () => {
    mkvFixtures['resume.mkv'] = mkvFixtures['1.mkv'];
    const events = {}, before = abortedRequests;
    const video = {currentTime: 0, readyState: 4, buffered: {length: 1, start() {return 0;}, end() {return 20;}},
      children: [], appendChild(el) {this.children.push(el);}, removeChild() {},
      addEventListener(n, f) {events[n] = f;}, removeEventListener(n) {delete events[n];}};
    responseMode = 'pending';
    const h = MkvSubs.extract('http://p/resume.mkv', video);
    await flush();
    video.readyState = 2; events.waiting();
    responseMode = '';
    await flush();
    const held = video.children.length === 0 && abortedRequests === before + 1;
    video.readyState = 4;
    await new Promise(r => setTimeout(r, 1050));
    const resumed = video.children.length === 1 && video.children[0].track.cues.length === 1;
    h.cancel();
    return held && resumed;
  })());

  for (const mode of ['ignoreRange', 'wrongRange']) {
    ok(mode + ': rejects headers before reading the movie body', await (async () => {
      responseMode = mode; bodyReads = 0;
      const before = abortedRequests;
      const h = MkvSubs.extract('http://p/' + mode + '.mkv', {appendChild() {}});
      await flush(); h.cancel(); responseMode = '';
      return bodyReads === 0 && abortedRequests > before;
    })());
  }

  ok('cancel aborts an in-flight HTTP request', await (async () => {
    responseMode = 'pending';
    const before = abortedRequests;
    const h = MkvSubs.extract('http://p/pending.mkv', {});
    await flush(); h.cancel(); responseMode = '';
    await flush();
    return abortedRequests === before + 1;
  })());

  ok('low playback buffer allows discovery but prevents cluster requests', await (async () => {
    mkvFixtures['lowbuffer.mkv'] = mkvFixtures['1.mkv'];
    fetchCallCount = 0;
    const video = {children: [], appendChild(el) {this.children.push(el);}, removeChild() {}, currentTime: 0, readyState: 2, buffered: {length: 1, start() {return 0;}, end() {return 2;}}};
    const h = MkvSubs.extract('http://p/lowbuffer.mkv', video);
    await flush(); h.cancel();
    return fetchCallCount === 3 && video.children.length === 1;
  })());

  ok('only fetches near the playhead, then follows timeupdate', await (async () => {
    mkvFixtures['window.mkv'] = mkvFixtures['1.mkv'];
    const events = {};
    const video = {currentTime: 300, children: [], appendChild(el) {this.children.push(el);}, removeChild() {},
      addEventListener(n, fn) {events[n] = fn;}, removeEventListener(n) {delete events[n];}};
    const h = MkvSubs.extract('http://p/window.mkv', video);
    await flush();
    const empty = video.children.length === 1 && video.children[0].track.cues.length === 0;
    video.currentTime = 0; events.timeupdate();
    await flush();
    const loaded = video.children[0].track.cues.length === 1;
    h.cancel();
    return empty && loaded && !events.timeupdate;
  })());

  ok('reuses redirected URL instead of reopening the provider entry URL per range', await (async () => {
    mkvFixtures['redirect.mkv'] = mkvFixtures['1.mkv'];
    mkvFixtures['edge.mkv'] = mkvFixtures['1.mkv'];
    redirectTarget = 'http://edge/edge.mkv'; requestUrls = [];
    const v = {children: [], appendChild(el) {this.children.push(el);}, removeChild() {}};
    const h = MkvSubs.extract('http://provider/redirect.mkv', v);
    await flush(); h.cancel(); redirectTarget = '';
    return v.children[0].track.cues.length === 1 && requestUrls[0] === 'http://provider/redirect.mkv' && requestUrls.slice(1).every(u => u === 'http://edge/edge.mkv');
  })());

  ok('DOM captions follow time and selected track even when native activeCues is empty', await (async () => {
    mkvFixtures['overlay.mkv'] = mkvFixtures['1.mkv'];
    const events = {}, classes = {};
    const parent = {children: [], appendChild(el) {this.children.push(el);el.parentNode=this;}, removeChild(el) {this.children.splice(this.children.indexOf(el),1);}};
    const v = {currentTime: 1.5, style: {}, parentNode: parent, children: [],
      classList: {toggle(k,val) {classes[k]=val;}, remove(k) {delete classes[k];}},
      appendChild(el) {this.children.push(el);}, removeChild(el) {this.children.splice(this.children.indexOf(el),1);},
      addEventListener(n,f) {events[n]=f;}, removeEventListener(n) {delete events[n];}};
    const h = MkvSubs.extract('http://p/overlay.mkv', v);
    await flush();
    const t = v.children[0].track; t.mode = 'showing'; t.activeCues = [];
    events.timeupdate();
    const visible = parent.children[0].textContent === 'Hi there' && classes['mkv-captions-active'];
    t.cues[0].startTime = 2.5; t.cues[0].endTime = 4.5; events.timeupdate();
    const shifted = parent.children[0].textContent === '';
    t.mode = 'disabled'; events.timeupdate();
    const off = parent.children[0].textContent === '' && !classes['mkv-captions-active'];
    t.mode = 'showing'; v.currentTime = 5; events.timeupdate();
    const expired = parent.children[0].textContent === '';
    h.cancel();
    const h2 = MkvSubs.extract('http://p/overlay.mkv', v);
    const preserved = v.children[0].track.mode === 'showing'; h2.cancel();
    return visible && shifted && off && expired && preserved && parent.children.length === 0;
  })());

  ok('a second showing language cannot replace the selection or stack captions', await (async () => {
    mkvFixtures['exclusive.mkv'] = mkvFixtures['1.mkv'];
    const events = {}, parent = {appendChild(el) {this.overlay=el;}, removeChild() {}};
    const v = {currentTime:1.5,style:{},parentNode:parent,children:[],textTracks:[],
      appendChild(el) {this.children.push(el);this.textTracks.push(el.track);}, removeChild() {},
      addEventListener(n,f) {events[n]=f;},removeEventListener(n) {delete events[n];}};
    const h = MkvSubs.extract('http://p/exclusive.mkv', v);
    await flush();
    const chosen = v.textTracks[0], other = {kind:'subtitles',mode:'disabled'};
    chosen.mode='showing';events.timeupdate();
    v.textTracks.push(other);other.mode='showing';events.timeupdate();
    const exclusive = chosen.mode==='showing' && other.mode==='disabled' && parent.overlay.textContent==='Hi there';
    v.currentTime=0;other.mode='showing';events.seeking();
    const backwards = chosen.mode==='showing' && other.mode==='disabled';
    v.currentTime=5;other.mode='showing';events.seeked();
    const forwards = chosen.mode==='showing' && other.mode==='disabled' && parent.overlay.textContent==='';
    chosen.mode='disabled';other.mode='showing';events.timeupdate();
    const switched = chosen.mode==='disabled' && other.mode==='showing' && parent.overlay.textContent==='';
    other.mode='disabled';events.timeupdate();
    const off = v.textTracks.every(t=>t.mode==='disabled');
    chosen.mode='showing';events.timeupdate();other.mode='showing';
    h.cancel();
    return exclusive && backwards && forwards && switched && off && other.mode==='disabled' && !events.seeking && !events.seeked;
  })());

  ok('playback and subtitles share the first resolved session URL', await (async () => {
    mkvFixtures['shared.mkv'] = mkvFixtures['1.mkv'];
    redirectTarget = 'http://edge/edge.mkv'; requestUrls = [];
    let playbackUrl = '', starts = 0;
    const v = {children: [], appendChild(el) {this.children.push(el);}, removeChild() {}};
    const h = MkvSubs.extract('http://provider/shared.mkv', v, u => {playbackUrl=u;starts++;});
    await flush(); h.cancel(); redirectTarget = '';
    return starts === 1 && playbackUrl === 'http://edge/edge.mkv' && requestUrls.filter(u=>u==='http://provider/shared.mkv').length===1 && v.children[0].track.cues.length===1;
  })());

  ok('a reconnect asks the movie link again for a new session instead of reusing one that may have expired (issue #34)', await (async () => {
    // shared.mkv is cached by the test above, with the session http://edge/edge.mkv.
    redirectTarget = 'http://edge/edge-new.mkv'; requestUrls = [];
    let playbackUrl = '', starts = 0;
    const v = {children: [], appendChild(el) {this.children.push(el);}, removeChild() {}};
    const h = MkvSubs.extract('http://provider/shared.mkv', v, u => {playbackUrl=u;starts++;});
    const cachedAtOnce = v.children.length === 1 && v.children[0].track.cues.length === 1;
    await flush(); h.cancel(); redirectTarget = '';
    return cachedAtOnce && starts === 1 && playbackUrl === 'http://edge/edge-new.mkv' && requestUrls[0] === 'http://provider/shared.mkv' && requestUrls.indexOf('http://edge/edge.mkv') < 0;
  })());

  ok('when the link cannot be opened again the video still starts from the movie link once', await (async () => {
    mkvFixtures['gone.mkv'] = mkvFixtures['1.mkv'];
    const v1 = {children: [], appendChild(el) {this.children.push(el);}, removeChild() {}};
    const h1 = MkvSubs.extract('http://provider/gone.mkv', v1, () => {});
    await flush(); h1.cancel();
    const saved = mkvFixtures['gone.mkv']; delete mkvFixtures['gone.mkv'];
    let playbackUrl = '', starts = 0;
    const v = {children: [], appendChild(el) {this.children.push(el);}, removeChild() {}};
    const h = MkvSubs.extract('http://provider/gone.mkv', v, u => {playbackUrl=u;starts++;});
    await flush(); h.cancel(); mkvFixtures['gone.mkv'] = saved;
    return starts === 1 && playbackUrl === 'http://provider/gone.mkv';
  })());

  ok('metadata failure still starts native playback once', await (async () => {
    let starts = 0, playbackUrl = '';
    const h = MkvSubs.extract('http://p/dropsconnection.mkv', {}, u => {starts++;playbackUrl=u;});
    await flush(); h.cancel();
    return starts === 1 && playbackUrl === 'http://p/dropsconnection.mkv';
  })());

  ok('a healthy native stream with five seconds buffered still loads subtitles', await (async () => {
    mkvFixtures['smallbuffer.mkv'] = mkvFixtures['1.mkv'];
    const v = {currentTime: 0, readyState: 4, buffered: {length:1,start(){return 0;},end(){return 5;}},
      children:[], appendChild(el){this.children.push(el);}, removeChild(){}};
    const h = MkvSubs.extract('http://p/smallbuffer.mkv',v);
    await flush();
    const loaded = v.children.length===1 && v.children[0].track.cues.length===1;
    h.cancel(); return loaded;
  })());

  ok('a transient cluster failure retries in the same session without a seek or reconnect', await (async () => {
    mkvFixtures['retry.mkv'] = mkvFixtures['1.mkv'];
    mkvFixtures['retry-edge.mkv'] = mkvFixtures['1.mkv'];
    redirectTarget = 'http://edge/retry-edge.mkv'; requestUrls = []; bodyReads = 0;
    let faults = 0;
    faultResponse = () => {if (bodyReads === 3 && !faults++) return 503;};
    const v = {children:[],appendChild(el){this.children.push(el);},removeChild(){}};
    const h = MkvSubs.extract('http://provider/retry.mkv',v);
    await flush();
    const recovering = v._mkvSubsState==='recovering' && v.children[0].track.cues.length===0;
    await new Promise(r=>setTimeout(r,1100));
    const loaded = v._mkvSubsState==='ready' && v.children[0].track.cues.length===1;
    h.cancel(); faultResponse=null; redirectTarget='';
    return recovering && loaded && requestUrls.filter(u=>u==='http://provider/retry.mkv').length===1;
  })());

  ok('cancelling during retry backoff prevents further requests', await (async () => {
    mkvFixtures['cancelretry.mkv'] = mkvFixtures['1.mkv']; bodyReads=0;
    faultResponse=()=>bodyReads>=3?503:0;
    const v={children:[],appendChild(el){this.children.push(el);},removeChild(){}};
    const h=MkvSubs.extract('http://p/cancelretry.mkv',v);
    await flush();
    const recovering=v._mkvSubsState==='recovering';
    h.cancel(); const count=fetchCallCount;
    await new Promise(r=>setTimeout(r,1100)); faultResponse=null;
    return recovering && fetchCallCount===count;
  })());

  ok('a file without usable subtitles is not read again on every seek', await (async () => {
    const v = { children: [], appendChild(el) { this.children.push(el); }, removeChild() {} };
    const h1 = MkvSubs.extract('http://p/movie/u/p/novsubtracks.mkv', v, () => {});
    await flush(); h1.cancel();
    const before = fetchCallCount;
    const h2 = MkvSubs.extract('http://p/movie/u/p/novsubtracks.mkv', v);   // a seek re-anchors without onResolved
    await flush();
    const quiet = fetchCallCount === before && v._mkvSubsState === 'unavailable';
    h2.cancel();
    const h3 = MkvSubs.extract('http://p/movie/u/p/novsubtracks.mkv', v, () => {});   // starting the file again looks again
    await flush(); h3.cancel();
    return quiet && fetchCallCount > before;
  })());

  // An indexed file (Cues name each subtitle line) is watched by the helper too: with dialogue boost on a box the
  // converter's reads run well ahead of the picture, while the reader's own small reads from a far server came
  // back after each line was due (The Big Short on an onn 4K).  What the helper walked, the reader leaves.
  ok('an indexed MKV asks the helper to watch the passing file, and skips what it walked', await (async () => {
    const posts = [], oldNet = ctx.Net;
    ctx.Net = { wrap: u => u, port: 47811, ctlFetch: (u, i) => { const b = JSON.parse(i.body); posts.push([u.replace(/^.*\/media\/subs\//, ''), b]);
      const j = /scan$/.test(u) ? { key: 'k' } : { lines: { 7: [[11, 13, 'Hello'], [21, 23, 'Later']] }, covered: [[10, 30]], seen: 5000 };
      return Promise.resolve({ json: () => Promise.resolve(j) }); } };
    const cues = [{ timeSec: 11, clusterPos: 100, endSec: 13 }, { timeSec: 21, clusterPos: 200, endSec: 23 }, { timeSec: 31, clusterPos: 300, endSec: 33 }];
    const rec = { size: 5e9, fetched: {}, index: { scan: false, segmentDataStart: 50, timecodeScale: 1e6, perTrackCues: [{ track: { number: 7, codecId: 'S_TEXT/UTF8' }, cues: cues }] } };
    const ask = { demand: () => 'now', timing: () => null };
    const got = [];
    await new Promise(r => MkvSubs.MKV.helper(rec, 12, ask, r));
    await new Promise(r => setTimeout(r, 0));
    const before = JSON.stringify(rec.bg.since);
    await new Promise(r => MkvSubs.MKV.helper(rec, 12, ask, () => { r(); return false; }));   // a seek cancelled the one who asked
    await new Promise(r => setTimeout(r, 0));
    const kept = JSON.stringify(rec.bg.since) === before;
    await new Promise(r => MkvSubs.MKV.helper(rec, 12, ask, out => { got.push.apply(got, out || []); r(); }));
    await new Promise(r => setTimeout(r, 0));
    ctx.Net = oldNet;
    const scan = posts[0] && posts[0][1];
    return kept && rec.bg.since[7] === 2 && posts[2][1].since[7] === undefined && !rec.bg.done && scan && JSON.stringify(scan.clusters) === '[150,250,350]' && got.length === 2 && got[0].text === 'Hello' &&
      rec.fetched['0:150'] && rec.fetched['0:250'] && !rec.fetched['0:350'];
  })());

  // One failed ask (the box busy converting) is tried again; the reader goes on alone only after five in a row.
  ok('a failed ask to the helper is tried again, and five in a row leave the reader alone', await (async () => {
    const oldNet = ctx.Net; let n = 0;
    ctx.Net = { wrap: u => u, port: 47811, ctlFetch: (u) => /scan$/.test(u) ? Promise.resolve({ json: () => Promise.resolve({ key: 'k' }) }) : (n++, Promise.reject(new Error('busy'))) };
    const rec = { size: 5e9, fetched: {}, index: { scan: false, segmentDataStart: 50, timecodeScale: 1e6, perTrackCues: [{ track: { number: 7, codecId: 'S_TEXT/UTF8' }, cues: [{ timeSec: 11, clusterPos: 100, endSec: 13 }] }] } };
    const ask = { demand: () => 'now', timing: () => null }, once = () => new Promise(r => MkvSubs.MKV.helper(rec, 12, ask, r)).then(() => new Promise(r => setTimeout(r, 0)));
    await once(); await once();
    const after1 = !rec.bg.done;
    for (let i = 0; i < 4; i++) await once();
    ctx.Net = oldNet;
    return after1 && n === 5 && rec.bg.done;
  })());

  if (fail) { console.log(fail + ' mkvsubs test(s) failed'); process.exit(1); }
  console.log('all mkvsubs tests passed');
})();
