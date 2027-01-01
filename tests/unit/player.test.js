// Player: reconnects that resume, offline waits, the never-silent retry ladder, HDR routing,
// pausing live TV and the app going to the background.  Runs player.js against a fake <video>,
// fake demuxers and a fake clock.
const fs = require('fs'), path = require('path'), vm = require('vm');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + x : '')); if (!c) fail++; };

function setup(opts) {
  opts = opts || {};
  let now = 1e9, timers = [], seq = 0;
  const later = (fn, ms, every) => { const id = ++seq; timers.push({ id, at: now + (ms || 0), fn, every }); return id; };
  const clear = id => { timers = timers.filter(t => t.id !== id); };
  const winL = {};
  const video = {
    _src: '', currentTime: 0, paused: true, readyState: 0, duration: NaN, ended: false, seeking: false, videoHeight: 0, videoWidth: 0,
    style: {}, muted: false, playbackRate: 1, error: null, _ranges: [], l: {},
    get buffered() { const r = this._ranges; return { length: r.length, start: i => r[i][0], end: i => r[i][1] }; },
    play() { this.paused = false; return Promise.resolve(); }, pause() { this.paused = true; },
    load() { if (!this._src) { this.readyState = 0; this.currentTime = 0; this._ranges = []; this.duration = NaN; } },
    removeAttribute(k) { if (k === 'src') this._src = ''; }, getAttribute(k) { return k === 'src' ? this._src : null; },
    set src(v) { this._src = v; }, get src() { return this._src; },
    addEventListener(t, f) { (this.l[t] = this.l[t] || []).push(f); }
  };
  const made = [];
  const handlers = () => ({});
  const mpegts = {
    Events: { MEDIA_INFO: 'mi', ERROR: 'err', LOADING_COMPLETE: 'lc' }, ErrorTypes: { NETWORK_ERROR: 'NetworkError', MEDIA_ERROR: 'MediaError' },
    getFeatureList: () => ({ mseLivePlayback: true }),
    createPlayer(src, cfg) { const p = { kind: 'ts', src, cfg, h: handlers(), dead: false, on(e, f) { this.h[e] = (e === 'err' || e === 'lc') ? (...a) => { f(...a); flushNow(); } : f; }, attachMediaElement() {}, load() {}, pause() {}, unload() {}, detachMediaElement() {}, destroy() { this.dead = true; }, statisticsInfo: {}, held: 0, _player_engine: { _onRequestPauseTransmuxer() { p.held++; } } }; made.push(p); return p; }
  };
  function Hls(cfg) { this.cfg = cfg; this.kind = 'hls'; this.h = {}; this.levels = []; made.push(this); }
  Hls.isSupported = () => true;
  Hls.Events = { ERROR: 'hlsError', MANIFEST_PARSED: 'hlsManifestParsed', FRAG_PARSING_INIT_SEGMENT: 'hlsInit' };
  Hls.ErrorTypes = { NETWORK_ERROR: 'networkError', MEDIA_ERROR: 'mediaError' };
  Hls.prototype = { on(e, f) { this.h[e] = f; }, loadSource(u) { this.src = u; }, attachMedia() {}, recoverMediaError() {}, swapAudioCodec() {}, destroy() { this.dead = true; } };
  const settings = Object.assign({ buffer: 'balanced', engine: 'auto', format: 'ts', hdrRoute: 'auto', display: 'contain' }, opts.settings);
  const logs = [];
  const nav = { onLine: true, userAgent: opts.ua || 'Mozilla/5.0 (Web0S; Linux/SmartTV) Chrome/108.0.5359.211' };
  const ctx = {
    console, Math, JSON, Object, Array, String, RegExp, isFinite, Infinity, Promise,
    Date: { now: () => now },
    setTimeout: (f, ms) => later(f, ms), clearTimeout: clear, setInterval: (f, ms) => later(f, ms, ms), clearInterval: clear,
    navigator: nav,
    MediaSource: opts.mse || { isTypeSupported: () => true },
    mpegts, Hls,
    document: { createElement: () => ({ canPlayType: t => /dtsc/.test(t) ? '' : 'maybe' }) },
    Store: { settings, edits: { display: {} }, saveEdits() {}, saveSettings() {} },
    Source: { streamUrl: ch => ch.url },
    Net: { wrap: u => u, active: false, ua: '' },
    U: { clamp: (v, a, b) => Math.max(a, Math.min(b, v)), lang: (s) => ({ eng: 'en', en: 'en', english: 'en', spa: 'es', spanish: 'es', fre: 'fr', tr: 'tr', tur: 'tr' })[String(s || '').toLowerCase().split(/[ (]/)[0]] || '' },
    Log: { info: (g, m) => logs.push(m), warn: (g, m) => logs.push(m), error: (g, m) => logs.push(m), debug() {}, state() {}, closing() {} },
    addEventListener: (t, f) => { winL[t] = f; }
  };
  if (opts.mkvSubs) ctx.MkvSubs = opts.mkvSubs;
  if (opts.convert) ctx.Convert = opts.convert;
  if (opts.library) ctx.Library = opts.library;
  if (opts.ui) { ctx.UI = opts.ui; ctx.U.el = (tag, cls, text) => ({ tag, cls, text }); }
  // What playback learns (playmemo.js), in a localStorage that can outlive one setup (an app restart).
  if (opts.memo) {
    const ls = opts.memo;
    ctx.localStorage = { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } };
    ctx.Store.playlist = { id: 'p1' };
  }
  if (opts.mp4Subs) ctx.Mp4Subs = opts.mp4Subs;
  ctx.window = ctx; ctx.btoa = btoa; ctx.atob = atob;
  vm.createContext(ctx);
  const load = (f, name) => vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js', f), 'utf8') + '\nthis.' + name + ' = ' + name + ';', ctx);
  load('caps.js', 'Caps'); if (opts.memo) load('playmemo.js', 'PlayMemo'); load('player.js', 'Player');
  const P = ctx.Player;
  P.bind(video);
  const states = [], notices = [];
  P.on('state', (s, m) => states.push(s + (m ? ': ' + m : '')));
  P.on('notice', m => notices.push(m));
  /* What player.js handles just outside the demuxer's error and end events (setTimeout 0, issue #168): run at once,
     as the TV does a moment later, so the checks read as if it were straight away. */
  function flushNow() {
    let due;
    while ((due = timers.filter(t => t.at <= now && !t.every).sort((a, b) => a.at - b.at)[0])) { clear(due.id); due.fn(); }
  }
  // Advance the clock in 100ms steps.  A playing video moves through what is buffered.
  function run(ms) {
    const end = now + ms;
    while (now < end) {
      now += 100;
      if (!video.paused && video.readyState >= 2 && !video._frozen) {
        // Like a real element: play through the buffered range the playhead is in, stop at its end.
        const r = video._ranges, ct = video.currentTime, cur = r.find(x => ct >= x[0] - 0.01 && ct <= x[1] + 0.01);
        if (cur) video.currentTime = Math.min(ct + 0.1 * video.playbackRate, cur[1]);
      }
      let due;
      while ((due = timers.filter(t => t.at <= now).sort((a, b) => a.at - b.at)[0])) {
        if (due.every) due.at += due.every; else clear(due.id);
        due.fn();
      }
    }
  }
  // The current engine delivers media: buffer [from, to] and enough data to play.
  function feed(from, to) { video.readyState = 4; video._ranges = [[from, to]]; if (video.currentTime < from) video.currentTime = from; video.videoHeight = 1080; video.videoWidth = 1920; }
  const last = () => made[made.length - 1];
  return { P, video, run, feed, last, made, states, notices, logs, nav, winL, settings, ctx, get now() { return now; } };
}

// ---- a live channel that drops reconnects, and keeps going ----
let t = setup();
t.P.play({ n: 'News', url: 'http://p/live/u/p/1.ts' });
ok('live TS uses the built-in demuxer', t.last().kind === 'ts');
t.feed(0, 30); t.run(3000);
ok('starts playing after the prebuffer', t.P.playing && !t.video.paused);
t.last().h.err('NetworkError', 'EarlyEof', {});
ok('a dropped connection shows a reconnect message', /buffering: Connection dropped/.test(t.states[t.states.length - 1]), t.states[t.states.length - 1]);
const before = t.made.length;
t.run(1000);
ok('and reconnects by itself', t.made.length === before + 1 && t.last().kind === 'ts');

// ---- issue #346: the TV's decoder refusing TiviBro's player twice sends a channel to the TV's own player ----
{
  const d = setup(), ch = { n: 'HEVC channel', k: 'k346', url: 'http://p/live/u/p/346.ts' };
  d.P.play(ch); d.feed(0, 30); d.run(3000);
  d.video.error = { code: 3 }; d.last().h.err('MediaError', 'MediaMSEError', { msg: 'The HTMLMediaElement.error attribute is not null.' }); d.run(1500);
  ok('#346: one decoder refusal is a reconnect on TiviBro\'s player', d.last().kind === 'ts', d.made.map(x => x.kind).join(','));
  d.video.error = null; d.feed(0, 30); d.run(3000);
  d.video.error = { code: 3 }; d.last().h.err('MediaError', 'MediaMSEError', { msg: 'The HTMLMediaElement.error attribute is not null.' }); d.run(1500);
  ok('#346: the second goes to the TV\'s own player', d.logs.some(l => /decoder refused this channel twice/.test(l)) && /with native engine/.test(d.logs[d.logs.length - 1]), d.made.map(x => x.kind).join(',') + ' ' + d.logs.slice(-4).join(' | '));
  // Hold OK > Player: the TV's own player chosen, then Automatic again forgets what played the channel.
  const m = setup({ memo: {} });
  m.ctx.PlayMemo.worked(ch, 'native', 'ts');
  const learnt = m.ctx.PlayMemo.get(ch).engine;
  m.P.setChannelEngine(ch, 'native'); m.P.setChannelEngine(ch, '');
  ok('#346: Automatic again forgets the TV player it learnt', learnt === 'native' && m.ctx.PlayMemo.get(ch).engine === '', learnt + ' ' + JSON.stringify(m.ctx.PlayMemo.get(ch)));
}

// ---- issue #359: a video that won't play on a TV whose storage is nearly full says so ----
{
  const z = setup();
  z.ctx.Net.info = { store: { where: 'TV storage', freeMB: 54 } };
  const low = z.P._storageNote();
  z.ctx.Net.info = { store: { where: 'TV storage', freeMB: 900 } };
  ok('#359: nearly full storage is named after a video that won\'t play, plenty is not', /54 MB free/.test(low) && z.P._storageNote() === '', low);
}

// ---- issue #215: an engine's error that comes after the player stopped is ignored, not an uncaught TypeError ----
{
  const t2 = setup();
  t2.ctx.ProvStatus = { note() {} };      // as on the TV: it reads the channel first
  t2.P.play({ n: 'Late', url: 'http://p/live/u/p/7.ts' });
  const e = t2.last();
  t2.P.stop();
  let threw = null; try { e.h.err('NetworkError', 'EarlyEof', {}); } catch (x) { threw = x; }
  ok('an error from a stopped channel\'s engine does nothing', !threw, threw && threw.message);
}

// ---- a channel change starts as soon as enough is buffered, not on the next 400ms watchdog tick ----
t = setup();
t.P.play({ n: 'Quick', url: 'http://p/live/u/p/9.ts' });
t.feed(0, 4); t.run(100);
const pl = t.logs.filter(l => /Playing after/.test(l))[0] || '';
ok('starts within 100ms when the provider sends a head start', !t.video.paused && /Playing after (\d+)ms/.test(pl) && +/after (\d+)ms/.exec(pl)[1] <= 100, pl);

// ---- an HTTP error before data is the provider, not CORS: retry, don't switch the host ----
t = setup();
t.P.play({ n: 'A', url: 'http://p/live/u/p/2.ts' });
t.last().h.err('NetworkError', 'HttpStatusCodeInvalid', { code: 509 });
t.run(1000);
ok('HTTP 509 before data retries the same pipeline', t.last().kind === 'ts', t.last().kind);
t.last().h.err('NetworkError', 'Exception', { msg: 'Failed to fetch' });
t.run(100);
ok('a refused fetch moves to the TV player', t.video._src === 'http://p/live/u/p/2.ts', t.video._src);

// ---- no network: wait without spending retries, reconnect when it is back ----
t = setup();
t.P.play({ n: 'B', url: 'http://p/live/u/p/3.ts' });
t.feed(0, 30); t.run(3000);
t.nav.onLine = false;
t.last().h.err('NetworkError', 'Exception', {});
t.run(20000);
ok('offline: waits with a message', /No network/.test(t.states[t.states.length - 1]), t.states[t.states.length - 1]);
ok('offline: no reconnect attempts spent', !t.logs.some(l => /Reconnect \d+\//.test(l)));
const n0 = t.made.length;
t.nav.onLine = true; t.winL.online();
ok('back online: reconnects at once', t.made.length === n0 + 1);

// ---- the retry ladder: other pipelines, then slow retries for a channel that played ----
t = setup({ settings: { buffer: 'custom', custom: { prebuffer: 1, ahead: 10, back: 4, stall: 4, retries: 2 } } });
t.P.play({ n: 'C', url: 'http://p/live/u/p/4.ts' });
t.feed(0, 30); t.run(3000);
for (let i = 0; i < 12; i++) {
  const e = t.last();
  if (!e.dead && e.kind === 'ts') e.h.err('NetworkError', 'EarlyEof', {});
  else if (!e.dead && e.kind === 'hls') e.h.hlsError('e', { fatal: true, type: 'networkError', details: 'levelLoadError', response: { code: 404 } });
  else { t.video.error = { code: 2 }; t.video._ranges = []; t.video.l.error.forEach(f => f()); }
  t.run(9000);
}
ok('tries the TV player and the HLS version before giving up', t.logs.some(l => /Still failing; trying the TV player/.test(l)) && t.logs.some(l => /with hls engine/.test(l)));
ok('an HLS version that is not there sends it back to MPEG-TS at once', t.logs.some(l => /Its HLS version doesn't play here \(.*\); back to MPEG-TS/.test(l)));
ok('then keeps retrying slowly with a message, not an error', /still trying/i.test(t.states[t.states.length - 1]) || t.logs.some(l => /retrying every 15s/.test(l)), t.states[t.states.length - 1]);
ok('no error state yet', !t.states.some(s => /^error/.test(s)));

// ---- issue #53: no picture twice on one pipeline moves to the next one, not nine reconnects later ----
t = setup();
t.P.play({ n: 'Odd', url: 'http://p/live/u/p/53.ts' });
t.run(45000);
ok('no picture twice on the demuxer tries the TV player', t.logs.some(l => /No picture twice on the built-in demuxer; trying the TV player/.test(l)), t.logs.filter(l => /No playable|No picture/.test(l)).join(' | '));
ok('and the TV player gets the stream', t.video._src === 'http://p/live/u/p/53.ts', t.video._src);
{ const at = t.logs.findIndex(l => /No picture twice/.test(l));
  ok('after only two no-picture timeouts', at > 0 && t.logs.slice(0, at).filter(l => /No playable video/.test(l)).length === 2, at); }

// ---- issue #65: HLS that reads its first piece but never shows a picture goes to the TV player after 8 s, not 34 ----
t = setup();
t.P.play({ n: 'HLS odd', url: 'http://p/live/u/p/65.m3u8' });
ok('#65: a live .m3u8 starts on HLS', t.last().kind === 'hls');
(t.last().h.hlsInit || (() => {}))('e', {}); t.video.readyState = 1; t.run(9500);
ok('#65: no picture on HLS with its first piece read moves to the TV player at once', t.logs.some(l => /No picture twice on the HLS version of this channel; trying the TV player/.test(l)) && t.video._src === 'http://p/live/u/p/65.m3u8',
  t.logs.filter(l => /No playable|No picture/.test(l)).join(' | '));
{ const np = t.logs.filter(l => /No playable video after/.test(l)); ok('#65: after one 8 s wait', np.length === 1 && +/after (\d+)ms/.exec(np[0])[1] < 9000, np.join(' | ')); }
// An HLS stream still waiting for its first piece is the connection: the long wait stays.
t = setup();
t.P.play({ n: 'HLS slow', url: 'http://p/live/u/p/66.m3u8' });
t.video.readyState = 0; t.run(9500);
ok('#65: HLS with nothing read yet keeps waiting past 8 s', !t.logs.some(l => /No playable video/.test(l)) && t.last().kind === 'hls');

// ---- issue #66: a channel back from its other versions (keepTrying) whose format the demuxer can't show ----
t = setup();
t.P.play({ n: 'TYC', url: 'http://p/live/u/p/355126.ts' }, { keepTrying: true });
t.last().h.mi({ mimeType: 'video/mp2t; codecs="avc1.640028,ac-3"', videoCodec: 'avc1.640028', audioCodec: 'ac-3', height: 1080 });
t.video.readyState = 1; t.run(9500);
ok('#66: no picture with the codecs known goes to the TV player, not HLS', t.video._src === 'http://p/live/u/p/355126.ts' && !t.made.slice(1).some(x => x.kind === 'hls'),
  t.made.map(x => x.kind).join(',') + ' ' + t.logs.filter(l => /No picture|switching|trying/.test(l)).join(' | '));
// A try that never showed a picture is not a "drop" that flips between MPEG-TS and HLS: the no-picture steps go on to
// the TV player (before, HLS no picture went back to MPEG-TS, which had just shown none either).
t = setup();
t.P.play({ n: 'TYC2', url: 'http://p/live/u/p/355127.ts' }, { keepTrying: true });
t.run(80000);
ok('#66: no picture anywhere ends on the TV player without flipping formats', t.video._src === 'http://p/live/u/p/355127.ts' && !t.logs.some(l => /switching to its|back to MPEG-TS|back to HLS/.test(l)),
  t.made.map(x => x.kind).join(',') + ' ' + t.logs.filter(l => /No picture|switching|back to/.test(l)).join(' | '));

// ---- issue #73: the TV player refused a channel once, then HLS shows no picture: the TV player again, not ten HLS reconnects ----
{
  const ls = {};
  let m = setup({ memo: ls });
  const ch = { k: 'tyc73', n: 'AR | TYC SPORTS HD', url: 'http://p/live/u/p/73.m3u8' };
  // First day: HLS shows no picture, the TV player plays it, and that is remembered.
  m.P.play(ch);
  (m.last().h.hlsInit || (() => {}))('e', {}); m.video.readyState = 1; m.run(9500);
  ok('#73 setup: HLS no picture goes to the TV player', m.video._src === 'http://p/live/u/p/73.m3u8', m.logs.filter(l => /No picture|trying/.test(l)).join(' | '));
  m.feed(0, 30); m.run(1500);
  m.ctx.PlayMemo.flush();
  // Next time: it starts on the TV player, which refuses it once (a hiccup at the provider).
  m = setup({ memo: ls });
  m.P.play(ch);
  ok('#73: starts on the TV player, which played it last time', m.logs.some(l => /Starting with the TV player/.test(l)) && m.video._src === 'http://p/live/u/p/73.m3u8');
  m.video.error = { code: 4, message: 'MEDIA_ELEMENT_ERROR: Format error' }; m.video.l.error.forEach(f => f());
  m.run(100);
  ok('#73: refused, so HLS', m.last().kind === 'hls' && !m.last().dead, m.made.map(x => x.kind).join(','));
  const hlsCount = m.made.length;
  m.video.error = null; m.video._src = '';
  (m.last().h.hlsInit || (() => {}))('e', {}); m.video.readyState = 1; m.run(9500);
  ok('#73: HLS with no picture goes back to the TV player once more', m.logs.some(l => /No picture twice on the HLS version of this channel; trying the TV player again/.test(l)) && m.video._src === 'http://p/live/u/p/73.m3u8',
    m.logs.filter(l => /No picture|trying|Reconnect/.test(l)).join(' | '));
  ok('#73: after one 8 s wait, not ten reconnects on HLS', m.made.length === hlsCount && m.logs.filter(l => /No playable video after/.test(l)).length === 1, m.made.map(x => x.kind).join(','));
  m.feed(0, 30); m.run(1500);
  ok('#73: and the TV player plays it', m.P.playing && m.logs.filter(l => /Playing after/.test(l)).length === 1);
  // If the TV player refuses it a second time, give up at once (so a backup version is tried), not back to HLS.
  m = setup({ memo: ls });
  m.P.play(ch);
  m.video.error = { code: 4 }; m.video.l.error.forEach(f => f()); m.run(100);
  m.video.error = null; m.video._src = '';
  (m.last().h.hlsInit || (() => {}))('e', {}); m.video.readyState = 1; m.run(9500);
  const n2 = m.made.length;
  m.video.error = { code: 4 }; m.video.l.error.forEach(f => f()); m.run(2000);
  ok('#73: refused twice ends the try instead of HLS again', m.made.length === n2 && m.logs.some(l => /No player could open this channel/.test(l)),
    m.made.map(x => x.kind).join(',') + ' ' + m.logs.filter(l => /No player|trying|Reconnect/.test(l)).join(' | '));
}

// ---- issue #632: the helper busy, the TV player refuses: reconnect with a wait, not the "next pipeline" (native again) at once ----
{
  const b = setup();
  b.ctx.Net.busy = true;
  b.P.play({ k: 'rg', n: 'Rede Globo', url: 'http://p/live/u/p/rg.m3u8' });
  const before = b.logs.filter(l => /Start "Rede Globo/.test(l)).length;
  b.video.error = { code: 4 }; b.video.l.error.forEach(f => f()); b.run(300);
  ok('#632: refused while the helper is busy is a reconnect, not another pipeline at once',
    !b.logs.some(l => /after the TV player refused it/.test(l)) && b.logs.some(l => /refused it while the network helper is busy/.test(l)) && b.logs.some(l => /Reconnect 1\/\d+: Playback error/.test(l)) && before === 1,
    b.logs.slice(-6).join(' | '));
}

// ---- issue #504: hls.js is not destroyed inside its own error handler (it carried on and hit "trigger of null") ----
{
  const hx = setup({ settings: { engine: 'hls' } });
  hx.P.play({ k: 'hx', n: 'HX', url: 'http://p/live/u/p/hx.m3u8' });
  const e = hx.last();
  let deadInside = null;
  if (e.kind === 'hls') { e.h.hlsError('e', { fatal: true, type: 'networkError', details: 'manifestLoadError', response: { code: 404 } }); deadInside = !!e.dead; }
  hx.run(50);
  ok('#504: a fatal HLS error tears hls.js down after its handler returns, not inside it', e.kind === 'hls' && deadInside === false && e.dead === true, [e.kind, deadInside, e.dead]);
}

// ---- a channel that never played gives up with a clear error ----
t = setup({ settings: { buffer: 'custom', custom: { prebuffer: 1, ahead: 10, back: 4, stall: 4, retries: 1 } } });
t.P.play({ n: 'D', url: 'http://p/live/u/p/5.ts' });
for (let i = 0; i < 10; i++) {
  const e = t.last();
  if (e.kind === 'ts') e.h.err('NetworkError', 'HttpStatusCodeInvalid', { code: 404 });
  else if (e.kind === 'hls') e.h.hlsError('e', { fatal: true, type: 'networkError', details: 'manifestLoadError', response: { code: 404 } });
  t.run(30000);
}
ok('never-played channel ends on an error after every pipeline', /^error/.test(t.states[t.states.length - 1]), t.states[t.states.length - 1]);

// ---- MPEG-TS or HLS per channel, whichever holds up (#47) ----
{
  // (HLS reloads by itself twice before a network error counts as a drop.)
  const drop = (m) => { const e = m.last(); if (e.kind === 'ts') e.h.err('NetworkError', 'EarlyEof', {}); else for (let i = 0; i < 3; i++) e.h.hlsError('e', { fatal: true, type: 'networkError', details: 'fragLoadError' }); };
  // Two drops in three minutes on MPEG-TS: its HLS version.
  let m = setup();
  m.P.play({ n: 'Swap', url: 'http://p/live/u/p/80.ts' });
  m.feed(0, 30); m.run(3000);
  drop(m); m.run(1500); m.feed(0, 30); m.run(3000);
  drop(m); m.run(1500);
  ok('swap: two drops in three minutes on MPEG-TS switch to HLS', m.last().kind === 'hls' && m.logs.some(l => /dropped 2 times in 3 minutes on MPEG-TS; switching to its HLS version/.test(l)), m.made.map(x => x.kind).join(','));
  m.feed(0, 30); m.run(3000);
  ok('swap: and plays as HLS', m.P.playing);
  // HLS dropping twice in turn: back to MPEG-TS.
  drop(m); m.run(1500); m.feed(0, 30); m.run(3000);
  drop(m); m.run(1500);
  ok('swap: HLS dropping twice goes back to MPEG-TS', m.last().kind === 'ts' && m.logs.some(l => /on HLS; switching to its MPEG-TS version/.test(l)), m.made.map(x => x.kind).join(','));
  // A third switch is allowed, then it settles.
  for (let k = 0; k < 6; k++) { m.feed(0, 30); m.run(3000); drop(m); m.run(1500); }
  const swaps = m.logs.filter(l => /switching to its/.test(l)).length;
  ok('swap: at most three switches in ten minutes', swaps === 3, swaps);

  // The switch on the last reconnect of the budget is kept (it went to the TV player and back to MPEG-TS before).
  m = setup({ settings: { buffer: 'custom', custom: { prebuffer: 1, ahead: 10, back: 4, stall: 4, retries: 2 } } });
  m.P.play({ n: 'Budget', url: 'http://p/live/u/p/81.ts' });
  m.feed(0, 30); m.run(3000);
  drop(m); m.run(1500);
  drop(m); m.run(1500);
  ok('swap: a switch on the last reconnect of the budget sticks', m.last().kind === 'hls' && !m.logs.some(l => /Still failing; trying the TV player/.test(l)), m.made.map(x => x.kind).join(','));

  // An HLS version that never shows a picture: back to MPEG-TS after 8 seconds, not 15.
  m = setup();
  m.P.play({ n: 'No picture', url: 'http://p/live/u/p/83.ts' });
  m.feed(0, 30); m.run(3000);
  drop(m); m.run(1500); m.feed(0, 30); m.run(3000);
  drop(m); m.run(1500);
  m.video.readyState = 0; m.video._ranges = []; m.run(9000);
  ok('swap: an HLS version with no picture goes back to MPEG-TS within 8 seconds', m.last().kind === 'ts' && m.logs.some(l => /HLS version doesn't play here \(no video yet\); back to MPEG-TS/.test(l)), m.made.map(x => x.kind).join(',') + ' ' + m.logs.filter(l => /back to|No playable/.test(l)).join(' | '));
  // A trickle switches at once.
  m = setup();
  m.P.play({ n: 'Trickle', url: 'http://p/live/u/p/82.ts' });
  m.feed(0, 40); m.run(3000);
  let e0 = 40; const n0 = m.made.length;
  for (let i = 0; i < 600 && m.made.length === n0; i++) { e0 += 0.03; m.video._ranges = [[0, e0]]; m.run(100); }
  m.run(1500);
  ok('swap: a stream trickling in on MPEG-TS goes to HLS straight away', m.last().kind === 'hls' && m.logs.some(l => /is trickling in on MPEG-TS; switching to its HLS version/.test(l)), m.made.map(x => x.kind).join(','));
  // The picture freezing with plenty buffered, twice in 10 minutes (even across switching channels): its HLS version.
  m = setup();
  const nick = { k: 'nick', n: 'Nick Jr.', url: 'http://p/live/u/p/198.ts' };
  m.P.play(nick);
  m.feed(0, 60); m.run(3000);
  m.video._frozen = true; m.run(9000); m.video._frozen = false; m.run(2000);
  ok('freeze: the first freeze with data in hand is nudged', m.logs.some(l => /Picture froze for .* nudging the decoder/.test(l)) && m.last().kind === 'ts', m.logs.filter(l => /froze|switch/.test(l)).join(' | '));
  m.P.play({ k: 'other', n: 'Other', url: 'http://p/live/u/p/200.ts' }); m.feed(0, 60); m.run(3000);
  m.P.play(nick); m.feed(0, 60); m.run(3000);
  m.video._frozen = true; m.run(9000); m.video._frozen = false; m.run(2000);
  ok('freeze: the second, after switching away and back, tries its HLS version', m.last().kind === 'hls' && m.logs.some(l => /keeps freezing on MPEG-TS; switching to its HLS version/.test(l)), m.made.map(x => x.kind).join(',') + ' ' + m.logs.filter(l => /froze|freez|switch/.test(l)).join(' | '));
}

// ---- a movie that drops resumes where it was ----
t = setup();
t.P.play({ n: 'Film', url: 'http://p/movie/u/p/9.mkv' }, { live: false, startAt: 0 });
ok('movie files use the TV player', t.video._src === 'http://p/movie/u/p/9.mkv');
t.video.duration = 7200; t.feed(0, 4000); t.run(3000);
t.video.currentTime = 1800; t.run(1000);
t.video.error = { code: 2 }; t.video.l.error.forEach(f => f());
ok('position holds while reconnecting', Math.abs(t.P.position - 1800.4) < 2, t.P.position);
t.run(1500);
t.video.duration = 7200; t.feed(0, 4000); t.run(1000);
ok('reconnect resumes at the same spot', Math.abs(t.video.currentTime - 1800) < 3, t.video.currentTime);
// the TV player saying "ended" mid-film is a drop, not the end
t.video.ended = true; t.run(500);
ok('an early "ended" reconnects instead of finishing', !t.states.some(s => s === 'ended') && t.logs.some(l => /treating it as a dropped connection/.test(l)));

// ---- issue #51: a movie that keeps failing at one spot skips past it ----
t = setup();
t.P.play({ n: 'Bad spot', url: 'http://p/movie/u/p/51.mkv' }, { live: false, startAt: 0 });
t.video.duration = 7200; t.feed(0, 4000); t.run(3000);
const fails51 = [];
for (let i = 0; i < 4; i++) {
  const at = i === 0 ? 2835 : t.video.currentTime + 4;
  t.video.currentTime = at; t.run(500);
  t.video.error = { code: 2 }; t.video.l.error.forEach(f => f());
  t.run(6000); t.video.error = null; t.video.duration = 7200; t.feed(0, 7200); t.run(1500);
  fails51.push(Math.round(t.video.currentTime));
}
ok('#51: the first two failures at a spot resume there', Math.abs(fails51[0] - 2836) < 2 && Math.abs(fails51[1] - (fails51[0] + 5)) < 2, fails51.join(','));
ok('#51: the third skips 10s past it, the fourth 20s, with a notice', fails51[2] - (fails51[1] + 4) >= 10 && fails51[3] - (fails51[2] + 4) >= 20 && t.notices.some(n => /Skipped 10 seconds/.test(n)) && t.notices.some(n => /Skipped 20 seconds/.test(n)), fails51.join(',') + ' ' + t.notices.join(' | '));
{ const n0 = t.notices.length; t.video.currentTime = 5000; t.run(500); t.video.error = { code: 2 }; t.video.l.error.forEach(f => f()); t.run(6000); t.video.error = null; t.feed(0, 7200); t.run(1500);
  ok('#51: a drop somewhere else just resumes there', Math.abs(t.video.currentTime - 5000) < 3 && t.notices.length === n0, t.video.currentTime); }

// ---- issue #34: a paused movie whose connection the provider closed ----
t = setup();
t.P.play({ n: 'Paused film', url: 'http://p/movie/u/p/30.mkv' }, { live: false });
t.video.duration = 7200; t.feed(0, 4000); t.run(2000);
t.video.currentTime = 1200; t.run(500);
t.P.setPaused(true); t.run(60000);
t.P.setPaused(false);
const fire = code => { t.video.error = { code }; t.video.l.error.forEach(f => f()); };
fire(2);                                                   // the old connection is gone
t.run(1500);
fire(4);                                                   // and the old link is refused before the first frame
t.run(1500);
ok('#34: a refused reopen of a movie that played is a reconnect, not another pipeline', !t.logs.some(l => /Trying the/.test(l)) && t.logs.some(l => /provider closed the connection, reconnecting/.test(l)) && /movie\/u\/p\/30\.mkv$/.test(t.video._src), t.logs.filter(l => /Trying|closed/.test(l)).join(' | '));
ok('#34: and never says the format cannot be played', !t.states.some(s => /format/.test(s)), t.states.join(' | '));
t.video.duration = 7200; t.feed(0, 4000); t.run(1500);
ok('#34: it comes back at the same spot, still playing', Math.abs(t.video.currentTime - 1200) < 3 && !t.video.paused, t.video.currentTime);

t = setup({ settings: { buffer: 'custom', custom: { prebuffer: 1, ahead: 10, back: 4, stall: 4, retries: 2 } } });
t.P.play({ n: 'Gone film', url: 'http://p/movie/u/p/31.mp4' }, { live: false });
t.video.duration = 7200; t.feed(0, 4000); t.run(2000);
t.video.currentTime = 900; t.run(500);
for (let i = 0; i < 6; i++) { t.video.error = { code: i ? 4 : 2 }; t.video.l.error.forEach(f => f()); t.run(6000); }
const lastState = t.states[t.states.length - 1];
ok('#34: when reconnecting really fails, the message says the provider closed the connection and offers to try again', /^error: The provider closed the connection/.test(lastState) && /Press OK to try again/.test(lastState) && !/format/.test(lastState), lastState);
// A movie's reconnecting notice names no player (no "MPEG-TS" or "HLS": a movie has no other version to switch to).
const movieSpins = t.states.filter((x) => /Playback stalled|having trouble starting/.test(x));
ok('a movie\'s reconnect notice says Reconnecting, with no player names', movieSpins.length > 0 && movieSpins.every((x) => /Reconnecting/.test(x) && !/MPEG-TS|HLS|TV player|built-in/.test(x)), movieSpins.join(' | '));
t.P.retryNow(); t.video.duration = 7200; t.feed(0, 4000); t.run(1500);
ok('#34: OK tries again from where it was', Math.abs(t.video.currentTime - 900) < 3, t.video.currentTime);

// ---- a login that allows one connection, refused: the message says the connection is in use ----
t = setup({ library: { maxConn: () => 1 } });
t.P.play({ n: 'One conn', url: 'http://p/live/u/p/77.ts' });
for (let i = 0; i < 40 && !/^error/.test(t.states[t.states.length - 1] || ''); i++) { if (t.last().h && t.last().h.err) t.last().h.err('NetworkError', 'HttpStatusCodeInvalid', { code: 403 }); if (t.video.l.error) { t.video.error = { code: 4 }; t.video.l.error.forEach(f => f()); } t.run(4000); }
ok('one-connection login: a refused channel says the connection is in use', /allows one connection/.test(t.states[t.states.length - 1]), t.states[t.states.length - 1]);

// ---- issue #152: a movie the TV refuses outright goes through the converter once, and the error names what it holds ----
const p152 = (async () => {
  const asked = [];
  const conv = { on: () => true, status: () => Promise.resolve({ state: 'ready' }), plan: () => Promise.resolve(null), ensureKey: () => Promise.resolve(), key: 'k',
    probe: u => { asked.push(u); return Promise.resolve({ video: 'h264', audio: [{ codec: 'dts', channels: 6 }], duration: 6000 }); },
    decide: () => ({ action: 'convert', a: 0, bad: [true] }), fmtFor: () => 'mkv', NAMES: { dts: 'DTS', h264: 'H.264' }, link: () => 'http://127.0.0.1:47811/convert/k/a.mkv', offer() {}, noSound: w => w + ' sound' };
  const t2 = setup({ convert: conv });
  t2.P.play({ n: 'Refused', url: 'http://p/movie/u/p/152.mkv' }, { live: false });
  for (let i = 0; i < 20 && !asked.length; i++) { t2.video.error = { code: 4 }; (t2.video.l.error || []).forEach(f => f()); if (t2.last() && t2.last().h && t2.last().h.err) t2.last().h.err('MediaError', 'FormatUnsupported', {}); t2.run(3000); await new Promise(r => setImmediate(r)); }
  await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  ok('#152: a refused movie file is read by the helper', asked[0] === 'http://p/movie/u/p/152.mkv', JSON.stringify(asked));
  ok('#152: and tried through the converter', t2.logs.some(l => /through the audio converter/.test(l)) && /convert/.test(t2.video._src), t2.video._src);
  const startsBefore = t2.logs.filter(l => /^Start /.test(l)).length;
  for (let i = 0; i < 12; i++) { t2.video.error = { code: 4 }; (t2.video.l.error || []).forEach(f => f()); if (t2.last() && t2.last().h && t2.last().h.err) t2.last().h.err('MediaError', 'FormatUnsupported', {}); t2.run(3000); await new Promise(r => setImmediate(r)); }
  const ls = t2.states[t2.states.length - 1];
  ok('#152: refused again, the error says what the file holds', /^error: .*picture is H\.264 and its sound DTS/.test(ls), ls);
  ok('#152: the helper is asked once only', asked.length === 1, asked.length);
  ok('#152: a converted stream that fails too is not followed by the same file again', t2.logs.filter(l => /^Start /.test(l)).length - startsBefore <= 1, t2.logs.filter(l => /^Start /.test(l)).length - startsBefore);

  // Issue #154: a refused MKV converted to MPEG-TS still has its own subtitles read (from the movie, not the stream).
  const read = [], convTs = Object.assign({}, conv, { probe: () => Promise.resolve({ video: 'h264', audio: [{ codec: 'eac3', channels: 6 }], duration: 6000 }), fmtFor: () => 'ts' });
  const t4 = setup({ convert: convTs, mkvSubs: { extract: (u, v, then) => { read.push(u); if (then) then(u); return { cancel() {} }; } } });
  t4.P.play({ n: 'Refused TS', url: 'http://p/movie/u/p/154.mkv' }, { live: false });
  for (let i = 0; i < 20 && !t4.logs.some(l => /through the audio converter/.test(l)); i++) { t4.video.error = { code: 4 }; (t4.video.l.error || []).forEach(f => f()); if (t4.last() && t4.last().h && t4.last().h.err) t4.last().h.err('MediaError', 'FormatUnsupported', {}); t4.run(3000); await new Promise(r => setImmediate(r)); }
  for (let i = 0; i < 4; i++) { t4.run(500); await new Promise(r => setImmediate(r)); }
  ok('#154: a movie converted to MPEG-TS still has its subtitles read from the movie itself', read.some(u => /154\.mkv$/.test(u)) && t4.logs.some(l => /read from the movie itself/.test(l)), JSON.stringify({ read, logs: t4.logs.slice(-4) }));

  // The converter turned off in Settings: the movie can't play as it is, so it asks; "Try it once" reads the file.
  const asked3 = [], panels = [];
  const conv3 = Object.assign({}, conv, { on: () => false, probe: u => { asked3.push(u); return Promise.resolve({ video: 'h264', audio: [{ codec: 'dts', channels: 6 }], duration: 6000 }); } });
  const t3 = setup({ convert: conv3, ui: { panel: (title, body, buttons, back) => panels.push({ title, buttons, back }) } });
  t3.P.play({ n: 'Refused off', url: 'http://p/movie/u/p/153.mkv' }, { live: false });
  for (let i = 0; i < 20 && !panels.length; i++) { t3.video.error = { code: 4 }; (t3.video.l.error || []).forEach(f => f()); if (t3.last() && t3.last().h && t3.last().h.err) t3.last().h.err('MediaError', 'FormatUnsupported', {}); t3.run(3000); await new Promise(r => setImmediate(r)); }
  ok('#152: with the converter off, a refused movie asks before trying it', panels.length === 1 && !asked3.length && panels[0].buttons.map(b => b.label).join() === 'Try it once,Turn the converter on,Not now', panels.map(p => p.buttons.map(b => b.label)));
  panels[0].buttons[0].action();
  for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
  ok('#152: "Try it once" reads the file and plays it through the converter', asked3.length === 1 && t3.logs.some(l => /through the audio converter/.test(l)), t3.logs.slice(-4));

  // Issue #501: the provider's server answers the file with an error (ffmpeg: "Server returned 5XX"): the TV's player
  // calls that a format error, but the message says the provider isn't sending it.
  const conv5 = Object.assign({}, conv, { probe: () => Promise.reject(new Error('could not read the file: Error opening input files: Server returned 5XX Server Error reply')) });
  const t5 = setup({ convert: conv5 });
  t5.P.play({ n: 'Provider 5XX', url: 'http://p/movie/u/p/501.mp4' }, { live: false });
  for (let i = 0; i < 20 && !/^error/.test(t5.states[t5.states.length - 1] || ''); i++) { t5.video.error = { code: 4 }; (t5.video.l.error || []).forEach(f => f()); if (t5.last() && t5.last().h && t5.last().h.err) t5.last().h.err('MediaError', 'FormatUnsupported', {}); t5.run(3000); await new Promise(r => setImmediate(r)); }
  for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r));
  const ls5 = t5.states[t5.states.length - 1];
  ok('#501: a file the provider\'s server refuses says so, not "a format"', /provider is not sending this video right now \(error 5XX\)/.test(ls5) && !/format/.test(ls5), ls5);

  // Issues #502/#503: H.264 in 10-bit, refused by the TV: the converter copies the picture, so it isn't tried, and the
  // error says what the picture is.
  const tried10 = [], conv10 = Object.assign({}, conv, { probe: () => Promise.resolve({ video: 'h264', vprofile: 'High 10', pix: 'yuv420p10le', audio: [{ codec: 'aac', channels: 2 }], duration: 6000 }), useConv: () => tried10.push(1) });
  const t10 = setup({ convert: conv10 });
  t10.P.play({ n: 'Hi10', url: 'http://p/movie/u/p/502.mkv' }, { live: false });
  for (let i = 0; i < 20 && !/^error/.test(t10.states[t10.states.length - 1] || ''); i++) { t10.video.error = { code: 4 }; (t10.video.l.error || []).forEach(f => f()); if (t10.last() && t10.last().h && t10.last().h.err) t10.last().h.err('MediaError', 'FormatUnsupported', {}); t10.run(3000); await new Promise(r => setImmediate(r)); }
  for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r));
  const ls10 = t10.states[t10.states.length - 1];
  ok('#502: 10-bit H.264 says so and skips the converter', /H\.264 in 10-bit/.test(ls10) && !t10.logs.some(l => /through the audio converter/.test(l)), ls10);
})();

t = setup();
t.P.play({ n: 'Long pause', url: 'http://p/movie/u/p/32.mkv' }, { live: false });
t.video.duration = 7200; t.feed(0, 4000); t.run(2000);
t.video.currentTime = 3000; t.run(500);
t.P.setPaused(true); t.run(30000);
t.P.setPaused(false);
ok('#34: a short pause just plays on', !t.video.paused && t.video._src !== '' && !t.logs.some(l => /opening the video again/.test(l)));
t.P.setPaused(true); t.run(4 * 60000);
t.P.setPaused(false);
ok('#34: after a long pause the movie is opened again', t.logs.some(l => /Paused for \d+s; opening the video again at 300\ds/.test(l)), t.logs.slice(-3).join(' | '));
t.video.duration = 7200; t.feed(0, 4000); t.run(1500);
ok('#34: at the same spot, playing', Math.abs(t.video.currentTime - 3000) < 3 && !t.video.paused, t.video.currentTime);

// ---- #34 on the web player too: a movie through the built-in demuxer (a Plex file, say) paused for minutes ----
t = setup();
t.P.play({ n: 'Film', url: 'http://p/movie/u/p/7.ts' }, { live: false });
t.video.duration = 7200; t.feed(0, 4000); t.run(2000);
const k34 = t.last().kind, made34 = t.made.length;
t.video.currentTime = 1200; t.run(500);
t.P.setPaused(true); t.run(4 * 60000);
t.P.setPaused(false);
ok('#34: the web player opens a movie again after a long pause too (' + k34 + ')', k34 !== 'native' && t.logs.some(l => /opening the video again at 1\d{3}s/.test(l)) && t.made.length > made34, t.logs.slice(-3).join(' | '));

// ---- seeking during a reconnect lands there once it is back ----
t = setup();
t.P.play({ n: 'Film', url: 'http://p/movie/u/p/9.mp4' }, { live: false });
t.P.seekTo(600);
ok('seek before the first frame is remembered', t.P.position === 600);
t.video.duration = 7200; t.feed(0, 4000); t.run(2000);
ok('and applied when playback starts', Math.abs(t.video.currentTime - 600) < 3, t.video.currentTime);

// ---- Dolby Vision found in the HLS master playlist goes to the TV player ----
t = setup();
t.P.play({ n: 'UHD', url: 'http://p/live/uhd.m3u8' });
ok('HLS starts on hls.js', t.last().kind === 'hls');
t.last().h.hlsManifestParsed('e', { levels: [{ height: 2160, attrs: { CODECS: 'hvc1.2.4.L153.B0,ec-3', 'VIDEO-RANGE': 'PQ', 'SUPPLEMENTAL-CODECS': 'dvh1.08.06/db1p' } }] });
t.run(100);
ok('Dolby Vision switches to the TV player before the first frame', t.video._src === 'http://p/live/uhd.m3u8', t.video._src);
ok('the stream is described', t.P.media === '4K  HEVC  Dolby Vision 8  E-AC-3', t.P.media);
t = setup();
t.P.play({ n: 'UHD', url: 'http://p/live/hdr.m3u8' });
t.last().h.hlsManifestParsed('e', { levels: [{ height: 2160, attrs: { CODECS: 'hvc1.2.4.L153.B0,mp4a.40.2', 'VIDEO-RANGE': 'PQ' } }] });
t.run(100);
ok('HDR10 stays on hls.js by default', t.last().kind === 'hls' && !t.last().dead);
t = setup({ settings: { hdrRoute: 'tv' } });
t.P.play({ n: 'UHD', url: 'http://p/live/u/p/7.ts' });
t.last().h.mi({ videoCodec: 'hvc1.2.4.L153.90', audioCodec: 'mp4a.40.2', height: 2160 });
t.run(100);
ok('"TV player for all HDR" moves 10-bit HEVC TS over', t.video._src === 'http://p/live/u/p/7.ts', t.video._src);
t = setup();
t.P.play({ n: 'Film', url: 'http://p/movie/u/p/8.mkv' }, { live: false, meta: { media: { video: 'hevc', range: 'HDR10', audio: ['dts'], channels: 6 } } });
ok('a DTS-only film on a C2 warns about sound', t.notices.some(n => /DTS/.test(n)), t.notices.join(' | '));

// ---- pausing live TV ----
t = setup();
t.P.play({ n: 'E', url: 'http://p/live/u/p/6.ts' });
t.feed(0, 30); t.run(3000);
t.P.setPaused(true);
t.run(10000);
ok('short live pause keeps the stream', !t.last().dead && t.video.paused);
t.P.setPaused(false);
ok('and resumes in place', !t.video.paused);
t.P.setPaused(true);
t.run(70000);
ok('a long live pause lets the connection go', t.last().dead);
const n1 = t.made.length;
t.P.setPaused(false);
ok('play returns to live', t.made.length === n1 + 1 && t.notices.indexOf('Back to live') >= 0);

// ---- the app going to the background ----
t = setup();
t.P.play({ n: 'Film', url: 'http://p/movie/u/p/10.mp4' }, { live: false });
t.video.duration = 5400; t.feed(0, 4000); t.run(2000);
t.video.currentTime = 2500; t.run(500);
t.P.suspend();
ok('hidden: stream closed, position kept', t.video._src === '' && Math.abs(t.P.position - 2500) < 2, t.P.position);
t.P.resume(); t.video.duration = 5400; t.feed(0, 4000); t.run(1500);
ok('back: resumes at the same spot', Math.abs(t.video.currentTime - 2500) < 3, t.video.currentTime);

// ---- catch-up reconnects continue from where playback reached ----
t = setup();
let off = 0, first = true;
t.P.play({ n: 'F', url: '' }, { live: false, timeshift: true, urlFn: () => { if (!first) off += t.P.position; first = false; return 'http://p/timeshift/' + Math.round(off) + '.ts'; } });
t.feed(0, 60); t.run(20000);
t.last().h.err('NetworkError', 'EarlyEof', {});
t.run(1000);
ok('catch-up reconnect asks for the right offset', /timeshift\/(1[89]|20)\.ts$/.test(t.last().src.url), t.last().src.url);

// ---- the most a stream has held, for buffer info (#44): live channels bank less than the profile allows ----
t = setup();
t.P.play({ n: 'Most', url: 'http://p/live/u/p/30.ts' });
t.feed(0, 12); t.run(2500);
ok('buffer info knows the most held so far', t.P.stats && t.P.stats.most >= 11 && t.P.stats.cap === 30, JSON.stringify(t.P.stats));
t.video.currentTime = 10; t.run(600);
ok('and keeps the most, not the latest', t.P.stats.most >= 11 && t.P.stats.ahead < 3, t.P.stats.most + ' / ' + t.P.stats.ahead);

// ---- remembered across restarts (playmemo.js): the pipeline a channel needed, and its cushion ----
{
  const ls = {};
  let m = setup({ memo: ls });
  const ch = { k: 'only-hls', n: 'Only HLS', url: 'http://p/live/u/p/40.ts' };
  m.P.play(ch);
  m.last().h.err('MediaError', 'unsupported', {});          // the demuxer can't take it: next pipeline
  ok('memo: a channel the demuxer refuses tries the TV player', m.last().kind === 'native' || !!m.video._src, m.last().kind);
  m.video.l.error && m.video.l.error.forEach(f => { m.video.error = { code: 4 }; m.video._src = 'x'; f(); });
  m.run(100);
  ok('memo: then its HLS version', m.last().kind === 'hls', m.last().kind);
  m.feed(0, 10); m.run(1500);
  ok('memo: plays as HLS', m.P.playing && m.logs.some(l => /Playing after/.test(l)));
  m.ctx.PlayMemo.flush();
  ok('memo: remembered', /only-hls/.test(ls['tivibro.playMemo'] || '') && /"hls"/.test(ls['tivibro.playMemo']), ls['tivibro.playMemo']);
  // The next day (a new app start): straight to HLS.
  m = setup({ memo: ls });
  m.P.play(ch);
  ok('memo: next time it starts as HLS at once', m.made.length === 1 && m.last().kind === 'hls' && m.logs.some(l => /which played this channel last time/.test(l)), m.made.map(x => x.kind).join(','));
  // A channel that played on the usual pipeline leaves nothing behind.
  m.P.play({ k: 'plain', n: 'Plain', url: 'http://p/live/u/p/41.ts' }); m.feed(0, 10); m.run(1500);
  m.ctx.PlayMemo.flush();
  ok('memo: a channel that plays the usual way is not stored', !/plain/.test(ls['tivibro.playMemo']));
  // The cushion a channel earned comes back after a restart.
  m.P.play({ k: 'dry', n: 'Dry', url: 'http://p/live/u/p/42.ts' }); m.feed(0, 4); m.run(2500); m.run(4000);
  const earned = m.P.stats.target;
  m.ctx.PlayMemo.flush();
  m = setup({ memo: ls });
  m.P.play({ k: 'dry', n: 'Dry', url: 'http://p/live/u/p/42.ts' }); m.feed(0, 4); m.run(2500); m.run(4000);
  ok('memo: the earned cushion is there from the first refill after a restart', m.P.stats.target >= earned && earned > 3, earned + ' then ' + m.P.stats.target);
}

// ---- Automatic buffer: a steady provider starts fast, a shaky one holds more ----
{
  const ls = {};
  let m = setup({ memo: ls, settings: { buffer: 'auto' } });
  m.P.play({ k: 'a1', n: 'A1', url: 'http://steady.example/live/u/p/1.ts' });
  ok('auto: learning at first', /Automatic \(still learning\)/.test(m.logs.find(l => /^Start /.test(l)) || ''), m.logs.find(l => /^Start /.test(l)));
  const PM = m.ctx.PlayMemo;
  for (let i = 0; i < 4; i++) PM.started('steady.example');
  PM.watched('steady.example', 50000); for (let i = 0; i < 40; i++) PM.watched('steady.example', 50000);    // about 35 minutes, never dry
  for (let i = 0; i < 4; i++) PM.started('shaky.example');
  for (let i = 0; i < 40; i++) PM.watched('shaky.example', 50000);
  for (let i = 0; i < 10; i++) PM.ranDry('shaky.example');                                                  // 10 in about 33 minutes
  m.P.play({ k: 'a2', n: 'A2', url: 'http://steady.example/live/u/p/2.ts' });
  ok('auto: a steady provider starts at 0.8s', /Automatic \(steady\).*prebuffer 0.8s/.test(m.logs.filter(l => /^Start /.test(l)).pop()), m.logs.filter(l => /^Start /.test(l)).pop());
  m.P.play({ k: 'b1', n: 'B1', url: 'http://shaky.example/live/u/p/1.ts' });
  ok('auto: a very shaky one holds 6s', /Automatic \(very shaky\).*prebuffer 6s/.test(m.logs.filter(l => /^Start /.test(l)).pop()), m.logs.filter(l => /^Start /.test(l)).pop());
  // Running dry counts against the provider; time watched counts for it.
  m.P.play({ k: 'c1', n: 'C1', url: 'http://new.example/live/u/p/1.ts' }); m.feed(0, 30); m.run(3000); m.run(10000);
  m.video._ranges = [[0, m.video.currentTime + 0.1]]; m.run(2000);
  const h = JSON.parse(JSON.stringify(PM.summary())).find(x => x.host === 'new.example');
  ok('auto: watching and running dry are counted for the provider', h && h.dry === 1 && h.hours > 0.002, JSON.stringify(h));
}

// ---- arriving slower than it plays: reconnect while there is still a cushion ----
{
  const m = setup();
  m.P.play({ n: 'Slow', url: 'http://p/live/u/p/50.ts' });
  m.feed(0, 40); m.run(3000);
  let e0 = 40; for (let i = 0; i < 200; i++) { e0 += 0.03; m.video._ranges = [[0, e0]]; m.run(100); }   // 20s of a slow trickle, cushion still big
  ok('slow: not before the cushion is nearly gone', !m.logs.some(l => /arriving at/.test(l)));
  // From now on video arrives at 40% of real time.
  let end = e0;
  const n0 = m.made.length;
  for (let i = 0; i < 400 && m.made.length === n0; i++) { end += 0.03; m.video._ranges = [[0, end]]; m.run(100); }
  const lg = m.logs.find(l => /arriving at/.test(l)) || '';
  ok('slow: reconnects before running dry, with the cushion still there', /arriving at \d+% of real time with [12]\.\d+s left/.test(lg) && m.made.length === n0 + 1 && !m.logs.some(l => /Buffer ran dry/.test(l)), lg);
  // A stall (nothing at all for 8s, then a burst) is left to the refill, which keeps the burst.
  const st2 = setup();
  st2.P.play({ n: 'Stall', url: 'http://p/live/u/p/52.ts' });
  st2.feed(0, 34); st2.run(3000);
  let e3 = 34;
  for (let k = 0; k < 4; k++) { st2.run(8000); for (let i = 0; i < 20; i++) { e3 += 0.4; st2.video._ranges = [[0, e3]]; st2.run(100); } }
  ok('slow: a stall then a burst is not a trickle', !st2.logs.some(l => /arriving at/.test(l)), st2.logs.filter(l => /arriving|dry|Reconnect/.test(l)).join(' | '));
  // A steady stream never does.
  const q = setup();
  q.P.play({ n: 'Fine', url: 'http://p/live/u/p/51.ts' });
  q.feed(0, 6); q.run(2500);
  let e2 = 6; for (let i = 0; i < 600; i++) { e2 += 0.1; q.video._ranges = [[0, e2]]; q.run(100); }
  ok('slow: a stream keeping up is left alone', !q.logs.some(l => /arriving at|ran dry/.test(l)) && q.made.length === 1, q.logs.filter(l => /arriving|dry/.test(l)).join(' | '));
}

// ---- the start, split up for Stream info ----
{
  const m = setup();
  m.P.play({ n: 'Timed', url: 'http://p/live/u/p/60.ts' });
  m.run(300); m.video._ranges = [[0, 0.5]]; m.run(200); m.video.readyState = 4; m.video._ranges = [[0, 4]]; m.run(200); m.run(500);
  const s = m.P.stats;
  ok('timing: first data, first picture and the start are known', s && s.startMs >= 500 && s.dataMs >= 300 && s.dataMs <= s.startMs && /first data \d+ms/.test(m.logs.find(l => /Playing after/.test(l)) || ''), JSON.stringify(s));
}

// ---- memory-safe playback (#42, #46): less video held after a close while playing, or on a 1 GB TV ----
{
  let m = setup({ settings: { buffer: 'max' } });
  m.P.play({ n: 'Big', url: 'http://p/live/u/p/70.ts' });
  ok('memory: Rock solid holds a minute normally', m.last().src && /Rock solid \(prebuffer 8s\)/.test(m.logs.find(l => /^Start /.test(l))) && !m.P.memSafe);
  m = setup({ settings: { buffer: 'max' } });
  m.P.memorySafe('TiviBro closed while playing once this week');
  m.P.play({ n: 'Big', url: 'http://p/live/u/p/70.ts' });
  m.feed(0, 30); m.run(9000);
  ok('memory: after a close while playing, memory-safe', /Rock solid, memory-safe/.test(m.logs.find(l => /^Start /.test(l))) && m.P.stats.cap === 20 && /closed while playing/.test(m.P.memSafe), m.P.stats.cap + ' ' + m.P.memSafe);
  m.last().h.err('NetworkError', 'EarlyEof', {});
  const n0 = m.made.length; m.run(900);
  ok('memory: a reconnect waits a second for the old player to go', m.made.length === n0, m.made.length - n0);
  m.run(400);
  ok('memory: then reconnects', m.made.length === n0 + 1);
  m = setup({ settings: { buffer: 'max' } });
  m.nav.deviceMemory = 1;
  m.P.play({ n: 'Small TV', url: 'http://p/live/u/p/71.ts' });
  ok('memory: a TV with 1 GB is memory-safe from the start', /memory-safe/.test(m.logs.find(l => /^Start /.test(l)) || '') && /1 GB/.test(m.P.memSafe), m.P.memSafe);
}

// ---- sloppy streams: a growing cushion, quick reconnect when data stops, timestamp jumps ----
t = setup();
t.P.play({ n: 'Sloppy', url: 'http://p/live/u/p/20.ts' });
t.feed(0, 4); t.run(2500);
ok('sloppy: playing', t.P.playing);
t.run(4000);                                   // plays through the 4s it has: runs dry
ok('running dry starts a refill', /buffering/.test(t.states[t.states.length - 1]) && t.logs.some(l => /Buffer ran dry/.test(l)));
const goal1 = t.P.stats.target;
ok('the first dry spell already raises the cushion', goal1 > 3 && t.logs.some(l => /cushion raised/.test(l)), goal1);
t.video._ranges = [[0, 4 + 2.6]]; t.run(500);
ok('a refill does not wait forever for the bigger cushion: back after 4s at the profile target', t.P.playing === false);
t.video._ranges = [[0, 4 + 3.2]]; t.run(4000);
ok('…resumes once 4s have passed with the profile target buffered', /playing/.test(t.states[t.states.length - 1]), t.states[t.states.length - 1]);
t.run(5000);                                   // dry again, and nothing more arrives
const m0 = t.made.length;
t.run(8000);
ok('no data for 4s during a refill reconnects', t.made.length > m0 && t.logs.some(l => /No data from the provider/.test(l)));

t = setup();
t.P.play({ n: 'Jumpy', url: 'http://p/live/u/p/21.ts' });
t.feed(0, 20); t.run(2500);
t.video.currentTime = 19.9; t.run(300);
for (let k = 1; k <= 8; k++) { t.video._ranges = [[0, 20], [500, 500 + k * 0.5]]; t.run(400); }   // new video keeps arriving at 500s
// Hopped as soon as the picture runs off the end of its piece (tick's 2b), or followed after a stall (3).
ok('timestamps jumping ahead: follows the stream', t.video.currentTime >= 500, t.video.currentTime);
t.video._ranges = [[500, 506]]; t.video.currentTime = 505.9; t.run(400);
for (let k = 1; k <= 8; k++) { t.video._ranges = [[2, 2 + k * 0.5], [500, 506]]; t.run(400); }
ok('timestamps jumping back: follows the stream too', t.video.currentTime >= 2 && t.video.currentTime < 5, t.video.currentTime);

// A hole just ahead while it plays is hopped before the picture stops (issue #346), not after a stall.
t = setup();
t.P.play({ n: 'Holey', url: 'http://p/live/u/p/23.ts' });
t.feed(0, 10); t.run(2500);
t.video._ranges = [[0, 10], [10.8, 20]]; t.video.currentTime = 9.6; t.run(400);
ok('a gap just ahead is hopped while playing, no dry spell', t.video.currentTime >= 10.8 && !t.logs.some(l => /Buffer ran dry/.test(l)) && t.P.playing, t.video.currentTime);
// The picture already at the end of its piece (nothing left where it is), the next piece waiting just ahead (#346):
// hopped at once, not followed half a second later as a timestamp jump.
t = setup();
t.P.play({ n: 'Edge', url: 'http://p/live/u/p/24.ts' });
t.feed(0, 10); t.run(2500);
t.video._ranges = [[0, 10], [10.6, 18]]; t.video.currentTime = 10; t.run(400);
ok('at the very end of a piece, the next one just ahead is hopped at once', t.video.currentTime >= 10.6 && !t.logs.some(l => /Buffer ran dry|timestamps jumped/.test(l)), t.video.currentTime);

// The same channel hopping a hole before every tenth second (issue #346, webOS 6): after four in a minute it moves to
// the TV's own player, where it plays smoothly.  A channel whose player was chosen stays on it.
function holes(t) {
  t.feed(0, 10); t.run(2500);
  for (let k = 1; k <= 4; k++) { const e = k * 10; t.video._ranges = [[0, e], [e + 0.6, e + 40]]; t.video.currentTime = e - 0.3; t.run(400); t.run(1000); }
}
t = setup();
t.P.play({ n: 'Holes', k: 'hk', url: 'http://p/live/u/p/26.ts' });
holes(t); t.run(500);
ok('four holes hopped in a minute: on the TV\'s own player for this channel', t.logs.some(l => /Hopped 4 holes in a minute/.test(l)) && /with native engine/.test(t.logs.filter(l => /^Start /.test(l)).pop()), t.logs.slice(-3).join(' | '));
t = setup();
t.P.setChannelEngine && t.P.setChannelEngine({ k: 'hk2' }, 'mse');
t.P.play({ n: 'Holes chosen', k: 'hk2', url: 'http://p/live/u/p/27.ts' });
holes(t); t.run(500);
ok('…not when TiviBro\'s player was chosen for the channel', !t.logs.some(l => /Hopped 4 holes/.test(l)) && t.logs.filter(l => /^Start /.test(l)).every(l => /ts engine/.test(l)), t.logs.slice(-3).join(' | '));

t = setup();
t.P.play({ n: 'Outage', url: 'http://p/live/u/p/22.ts' });
t.feed(0, 30); t.run(2500);
t.last().h.err('NetworkError', 'EarlyEof', {}); t.run(1500);
for (let i = 0; i < 6; i++) { t.last().h.err('NetworkError', 'HttpStatusCodeInvalid', { code: 404 }); t.run(6000); }
ok('a channel that played and now gets HTTP errors keeps the same pipeline', t.made.every(e => e.kind === 'ts') && t.video._src === '' && !t.logs.some(l => /Trying the/.test(l)));

t = setup();
t.P.play({ n: 'Before', url: 'http://p/live/u/p/24.ts' });
t.feed(0, 30); t.run(2500);
t.P.play({ n: 'Busy', url: 'http://p/live/u/p/23.ts' });
for (let i = 0; i < 4; i++) { t.last().h.err('NetworkError', 'HttpStatusCodeInvalid', { code: 503 }); t.run(3000); }
ok('busy answers (503) right after a channel played get more tries on the same pipeline before anything else', t.last().kind === 'ts' && !t.states.some(x => /^error/.test(x)) && t.logs.some(l => /still counting the last channel/.test(l)), t.logs.filter(l => /503|busy|refused/i.test(l)).slice(-2).join(' | '));

// Nothing of this playlist has played: no last channel to wait for, so a 503 is the provider refusing the
// address (issue #78), said so, and not tried five times.
t = setup();
t.P.play({ n: 'Refused', url: 'http://p/live/u/p/25.ts' });
for (let i = 0; i < 3; i++) { t.last().h.err('NetworkError', 'HttpStatusCodeInvalid', { code: 503 }); t.run(3000); }
ok('a 503 with nothing played lately says the provider refused the channel, not busy', t.logs.some(l => /refused this channel \(HTTP 503\)/.test(l)) && !t.logs.some(l => /still counting/.test(l)), t.logs.filter(l => /503|busy|refused/i.test(l)).slice(-2).join(' | '));
ok('and moves on after three tries, not six', t.logs.some(l => /Trying the .* after HTTP 503/.test(l)), t.made.map(e => e.kind).join(','));

// Native MKV playback must share the subtitle resolver's session URL.
let resolveMkv, cancelledMkv = 0;
t = setup({mkvSubs: {extract(url, video, resolved) { resolveMkv = resolved; return {cancel() {cancelledMkv++;}}; }}});
t.P.play({n: 'MKV', url: 'http://provider/movie/u/p/1.mkv'}, {live: false});
ok('MKV native playback waits for the shared URL instead of opening the provider twice', t.video.src === '' && typeof resolveMkv === 'function');
resolveMkv('http://relay/session/one');
ok('native video uses the exact URL resolved by subtitle discovery', t.video.src === 'http://relay/session/one');
t.P.stop();
ok('stopping native MKV playback cancels subtitle discovery', cancelledMkv === 1);

let hintedExt;
t = setup({mkvSubs: {extract(url, video, resolved, ext) { hintedExt = ext; resolved(url); return {cancel() {}}; }}});
t.P.play({n: 'Signed movie', url: 'http://mock/signed-file'}, {live: false, meta: {item: {ext: 'mkv'}}});
ok('My media passes its known container to subtitle extraction for extensionless links', hintedExt === 'mkv');

// ---- Aspect (discussion #31) ----
t = setup();
const F = t.P.aspectFit, near = (a, b) => Math.abs(a - b) < 0.002;
let f = F('contain', 1920, 1080, 1920, 1080);
ok('Aspect: Original, Fill and Zoom are plain object-fit', f.fit === 'contain' && f.sx === 1 && F('fill', 720, 576, 1920, 1080).fit === 'fill' && F('cover', 720, 576, 1920, 1080).fit === 'cover' && F('cover', 720, 576, 1920, 1080).sx === 1);
f = F('16:9', 720, 540, 1920, 1080);
ok('Aspect 16:9: a squashed 4:3 picture fills a 16:9 screen', f.fit === 'fill' && f.sx === 1 && f.sy === 1, JSON.stringify(f));
f = F('4:3', 1920, 1080, 1920, 1080);
ok('Aspect 4:3: shown 4:3 with bars at the sides', f.fit === 'fill' && near(f.sx, 0.75) && f.sy === 1, JSON.stringify(f));
f = F('21:9', 1920, 1080, 1920, 1080);
ok('Aspect 21:9: a letterboxed 2.35:1 film fills the height, sides cropped, shape kept', near(f.sx, 2.35 / (16 / 9)) && near(f.sy, 2.35 / (16 / 9)), JSON.stringify(f));
f = F('film:2.39', 1920, 1080, 1920, 1080);
ok('Film shape 2.39: a letterboxed scope film fills the height, sides cropped (discussion #31)', near(f.sx, 2.39 / (16 / 9)) && near(f.sy, 2.39 / (16 / 9)) && f.fit === 'fill', JSON.stringify(f));
f = F('film:1.9', 1920, 1080, 1920, 1080);
ok('Film shape 1.90 (IMAX): a slight crop', near(f.sx, 1.9 / (16 / 9)), JSON.stringify(f));
ok('Film shapes outside 1.5 to 3 are not shapes', t.P.filmShape('film:3.5') === 0 && t.P.filmShape('film:abc') === 0 && t.P.filmShape('film:2.39') === 2.39 && t.P.aspectName('film:1.9') === 'Film 1.90:1' && t.P.aspectName('21:9') === '21:9');
f = F('stretch43', 1920, 1080, 1920, 1080);
ok('Aspect 4:3 to 16:9: the 4:3 middle of a pillarboxed picture is stretched to the full width', near(f.sx, 4 / 3) && f.sy === 1, JSON.stringify(f));
f = F('stretch43', 640, 480, 1920, 1080);
ok('Aspect 4:3 to 16:9: a 4:3 picture is stretched to the screen', f.sx === 1 && f.sy === 1 && f.fit === 'fill', JSON.stringify(f));
f = F('14:9', 768, 576, 1920, 1080);
ok('Aspect 14:9: a 4:3 picture a little wider, thin bars at the sides (issue #69)', f.fit === 'fill' && near(f.sx, (14 / 9) / (16 / 9)) && f.sy === 1 && t.P.aspectName('14:9') === '14:9', JSON.stringify(f));
const key = (m) => { const x = F(m, 768, 576, 1920, 1080); return x.fit + ' ' + x.sx + ' ' + x.sy; };
ok('On a 4:3 picture Fill, 16:9 and 4:3 to 16:9 come out the same, and 14:9 differs (issue #69)', key('fill') === key('16:9') && key('16:9') === key('stretch43') && key('14:9') !== key('fill') && key('14:9') !== key('4:3'));
f = F('wide:1.5', 768, 576, 1920, 1080);
ok('Stretch wider ×1.5: a 4:3 picture drawn 2:1 at the screen\'s height, sides cropped, not zoomed (issue #69)', f.fit === 'fill' && f.sy === 1 && near(f.sx, 2160 / 1920) && t.P.aspectName('wide:1.5') === 'Wider ×1.50', JSON.stringify(f));
f = F('wide:1.2', 768, 576, 1920, 1080);
ok('Stretch wider ×1.2: 4:3 becomes 1.6:1, thin bars', near(f.sx, 1728 / 1920) && f.sy === 1, JSON.stringify(f));
ok('Stretch wider outside 1.05 to 2 is not a shape', t.P.wideBy('wide:2.5') === 0 && t.P.wideBy('wide:1') === 0 && t.P.wideBy('wide:x') === 0 && t.P.wideBy('wide:1.33') === 1.33);
t.settings.display = '21:9';
t.P.play({ k: 'c1', n: 'Wide', url: 'http://p/live/u/p/40.ts' });
t.feed(0, 30); t.run(1000);
ok('Aspect from Settings applies to the video with a transform', t.video.style.objectFit === 'fill' && /^scale\(1\.32/.test(t.video.style.transform), t.video.style.objectFit + ' ' + t.video.style.transform);
t.video.videoWidth = 768; t.video.videoHeight = 576;
ok('aspectLooks tells shapes that come out the same on the picture playing (issue #69)', t.P.aspectLooks('fill') === t.P.aspectLooks('16:9') && t.P.aspectLooks('stretch43') === t.P.aspectLooks('fill') && t.P.aspectLooks('14:9') !== t.P.aspectLooks('fill') && t.P.aspectLooks('contain') !== t.P.aspectLooks('fill'), [t.P.aspectLooks('fill'), t.P.aspectLooks('16:9'), t.P.aspectLooks('14:9')].join(' / '));
t.video.videoWidth = 1920; t.video.videoHeight = 1080;
ok('a 16:9 picture: Original and Zoom are the full screen too', t.P.aspectLooks('contain') === t.P.aspectLooks('fill') && t.P.aspectLooks('cover') === t.P.aspectLooks('fill') && t.P.aspectLooks('4:3') !== t.P.aspectLooks('fill'));
t.P.setAspect('4:3', t.P.current);
ok('Aspect for one channel is remembered by its key', t.P.displayFor({ k: 'c1' }) === '4:3' && t.P.displayFor({ k: 'c2' }) === '21:9' && t.video.style.transform === 'scale(0.75,1)', t.video.style.transform);
t.P.play({ k: 'c2', n: 'Other', url: 'http://p/live/u/p/41.ts' }); t.feed(0, 30); t.run(1000);
t.P.play({ k: 'c1', n: 'Wide', url: 'http://p/live/u/p/40.ts' }); t.feed(0, 30); t.run(1000);
ok('and comes back with the channel', t.video.style.transform === 'scale(0.75,1)', t.video.style.transform);
t.P.setAspect('film:2.39', t.P.current);
ok('A film shape is remembered for the channel like the others', t.P.displayFor({ k: 'c1' }) === 'film:2.39' && /^scale\(1\.34/.test(t.video.style.transform), t.video.style.transform);
t.P.setAspect('film:9', t.P.current);
ok('and a shape that isn\'t one is ignored', t.P.displayFor({ k: 'c1' }) === 'film:2.39');
t.P.setAspect('4:3', t.P.current);
t.P.setAspect('contain', null);
ok('changing the default leaves a channel with its own choice alone', t.P.displayFor({ k: 'c9' }) === 'contain' && t.video.style.transform === 'scale(0.75,1)');
t.P.setAspect('contain', t.P.current);
ok('Original for this channel clears the transform', t.video.style.objectFit === 'contain' && t.video.style.transform === '', t.video.style.transform);
t.settings.display = 'bogus';
ok('an unknown stored value falls back to Original', t.P.displayFor({ k: 'c7' }) === 'contain');

// Native MP4 playback: the same shared session URL, through the MP4 reader.
const fakeMp4 = (o) => ({ isMp4: (u, c) => /\.(mp4|m4v|mov)$/i.test(u.split(/[?#]/)[0]) || /^(mp4|m4v|mov)$/i.test(c || ''),
  extract(url, video, resolved, ext) { o.calls.push({ url, resolved, ext }); return { cancel() { o.cancelled++; } }; } });
let mp4 = { calls: [], cancelled: 0 }, mkvCalls = 0;
t = setup({ mp4Subs: fakeMp4(mp4), mkvSubs: { extract(u, v, r) { mkvCalls++; r(u); return { cancel() {} }; } } });
t.P.play({ n: 'Episode', url: 'http://provider/series/u/p/7.mp4' }, { live: false });
ok('MP4 native playback waits for the shared URL', t.video.src === '' && mp4.calls.length === 1 && typeof mp4.calls[0].resolved === 'function' && mkvCalls === 0);
mp4.calls[0].resolved('http://relay/session/two');
ok('native MP4 video uses the URL resolved by subtitle discovery', t.video.src === 'http://relay/session/two');
t.P.stop();
ok('stopping native MP4 playback cancels subtitle discovery', mp4.cancelled === 1);

mp4 = { calls: [], cancelled: 0 };
t = setup({ mp4Subs: fakeMp4(mp4) });
t.P.play({ n: 'Signed movie', url: 'http://mock/signed-file' }, { live: false, meta: { item: { ext: 'mp4' } } });
ok('My media passes mp4 container for extensionless links', mp4.calls.length === 1 && mp4.calls[0].ext === 'mp4');

mp4 = { calls: [], cancelled: 0 }; mkvCalls = 0;
t = setup({ mp4Subs: fakeMp4(mp4), mkvSubs: { extract(u, v, r) { mkvCalls++; r(u); return { cancel() {} }; } } });
t.P.play({ n: 'Film', url: 'http://provider/movie/u/p/3.mkv' }, { live: false });
ok('MKV still goes to MkvSubs', mkvCalls === 1 && mp4.calls.length === 0 && t.video.src === 'http://provider/movie/u/p/3.mkv');
t.P.stop();
t = setup({ mp4Subs: fakeMp4(mp4) });
t.P.play({ n: 'Clip', url: 'http://provider/movie/u/p/4.avi' }, { live: false });
ok('other files play directly, without subtitle extraction', mp4.calls.length === 0 && t.video.src === 'http://provider/movie/u/p/4.avi');

// ---- issue #70: an MPEG-TS player whose unload throws still lets go of its stream ----
{
  const t = setup();
  t.P.play({ n: 'First', url: 'http://p/live/u/p/70.ts' });
  t.feed(0, 30); t.run(3000);
  const old = t.last(), calls = [];
  old.unload = () => { calls.push('unload'); throw new Error("Failed to read the 'buffered' property from 'SourceBuffer'"); };
  old.detachMediaElement = () => calls.push('detach');
  old.destroy = function () { calls.push('destroy'); this.dead = true; };
  t.P.play({ n: 'Second', url: 'http://p/live/u/p/71.ts' });
  t.run(200);
  ok('issue #70: detach still runs after unload throws', calls.indexOf('detach') > calls.indexOf('unload'), calls.join(','));
  ok('issue #70: and the old player is destroyed (its stream closed)', old.dead && calls[calls.length - 1] === 'destroy', calls.join(','));
  ok('issue #70: the next channel starts', t.last() !== old && t.last().kind === 'ts' && /71\.ts/.test(t.last().src.url));
  const later = t.last(); later.destroy = () => { throw new Error('x'); };
  t.P.play({ n: 'Third', url: 'http://p/live/u/p/72.ts' });
  ok('issue #70: a destroy that throws is logged, not thrown', /did not close/.test(t.logs.join('\n')) && /72\.ts/.test(t.last().src.url));
}

// ---- issue #336: a Custom profile keeping 2 s or less behind made mpegts.js trim an empty range ----
{
  const c = setup({ settings: { buffer: 'custom', custom: { prebuffer: 0.5, ahead: 10, back: 2, stall: 4, retries: 6 } } });
  c.P.play({ n: 'Short back', url: 'http://p/live/u/p/31.ts' });
  const cfg = c.last().cfg || {};
  ok('issue #336: kept behind trims to less than it keeps', cfg.autoCleanupMinBackwardDuration < cfg.autoCleanupMaxBackwardDuration, JSON.stringify([cfg.autoCleanupMinBackwardDuration, cfg.autoCleanupMaxBackwardDuration]));
  const v = fs.readFileSync(path.join(__dirname, '../../app/vendor/mpegts.js'), 'utf8');
  const rr = v.match(/e\.prototype\._doRemoveRanges=(function\(\)\{[^]*?t\.remove\(n\.start,n\.end\)\})/);
  ok('issue #336: _doRemoveRanges found', !!rr);
  if (rr) {
    const fn = new Function('return ' + rr[1] + '}')();
    const done = [];
    const sb = { updating: false, remove(a, b) { if (!(b > a)) throw new TypeError('end must be greater'); done.push([a, b]); } };
    let threw = null;
    try { fn.call({ _sourceBuffers: { video: sb }, _pendingRemoveRanges: { video: [{ start: 17.3, end: 17.3 }, { start: 1, end: 5 }] } }); } catch (e) { threw = e.message; }
    ok('issue #336: an empty range is skipped, the next one still trimmed', !threw && done.length === 1 && done[0][1] === 5, threw || JSON.stringify(done));
  }
}

// ---- issue #70: the patched mpegts.js lets go cleanly after the browser dropped its buffers ----
{
  const v = fs.readFileSync(path.join(__dirname, '../../app/vendor/mpegts.js'), 'utf8');
  ok('mpegts flush never throws', /prototype\.flush=function\(\)\{for\(var e in this\._sourceBuffers\)if\(this\._sourceBuffers\[e\]\)try\{/.test(v) && /catch\(x\)\{r\.a\.e\(this\.TAG,"flush: "/.test(v));
  ok('mpegts cleanup checks skip a removed buffer', /try\{var n=i\.buffered\}catch\(x\)\{return!1\}/.test(v) && /try\{i\.buffered\}catch\(x\)\{continue\}/.test(v));
  ok('mpegts ignores worker messages after destroy', v.indexOf('this._workerDestroying||!this._emitter)return this._workerDestroying=!1,this._worker&&this._worker.terminate()') > 0);
  // issue #74: after the browser removed a SourceBuffer, shutdown skipped taking off its listeners (the
  // MediaSource was "closed"), so a late "updateend" read the emptied queues: "Cannot read property 'length' of null".
  ok('issue #74: shutdown always takes the SourceBuffer listeners off', /if\("closed"!==e\.readyState\)try\{e\.removeSourceBuffer\(n\)\}catch\(e\)\{r\.a\.e\(this\.TAG,e\.message\)\}n\.removeEventListener\("error"/.test(v));
  const ue = v.match(/e\.prototype\._onSourceBufferUpdateEnd=(function\(\)\{[^]*?this\._emitter\.emit\(s\.a\.UPDATE_END\)\})/);
  ok('issue #74: updateend handler found', !!ue);
  if (ue) {
    const fn = new Function('s', 'return ' + ue[1])({ a: { UPDATE_END: 'x' } });
    const gone = { _mediaSource: null, _pendingSegments: { video: null, audio: null }, _pendingRemoveRanges: { video: null, audio: null }, _emitter: null };
    let threw = null; try { fn.call(gone); } catch (e) { threw = e.message; }
    ok('issue #74: a late updateend after shutdown does nothing', threw === null, threw);
    const audioOnly = { _mediaSource: {}, _pendingSegments: { video: [], audio: null }, _pendingRemoveRanges: { video: [], audio: null }, _emitter: { emit() {} } };
    threw = null; try { fn.call(audioOnly); } catch (e) { threw = e.message; }
    ok('issue #74: nor after an audio-only shutdown', threw === null, threw);
    let emitted = 0, appended = 0;
    const live = { _mediaSource: {}, _pendingSegments: { video: [1], audio: [] }, _pendingRemoveRanges: { video: [], audio: [] }, _emitter: { emit() { emitted++; } },
      _hasPendingRemoveRanges() { return false; }, _hasPendingSegments() { return true; }, _doAppendSegments() { appended++; } };
    fn.call(live);
    ok('issue #74: a live player still appends and reports updateend', appended === 1 && emitted === 1);
    // issue #91: the append fails, the error closes the player (TiviBro moves on before the report returns), and
    // updateend must not then announce itself on the closed player ("Cannot read property 'emit' of null").
    const closing = { _mediaSource: {}, _pendingSegments: { video: [1], audio: [] }, _pendingRemoveRanges: { video: [], audio: [] }, _emitter: { emit() {} },
      _hasPendingRemoveRanges() { return false; }, _hasPendingSegments() { return true; }, _doAppendSegments() { this._emitter = null; } };
    threw = null; try { fn.call(closing); } catch (e) { threw = e.message; }
    ok('issue #91: updateend after the append error closed the player does not throw', threw === null, threw);
  }
}

// ---- issue #91: sourceopen after the first append closed the player ----
{
  const v = fs.readFileSync(path.join(__dirname, '../../app/vendor/mpegts.js'), 'utf8');
  const so = v.match(/e\.prototype\._onSourceOpen=(function\(\)\{[^]*?\.emit\(s\.a\.SOURCE_OPEN\)\})/);
  ok('issue #91: sourceopen handler found', !!so);
  if (so) {
    const fn = new Function('s', 'r', 'return ' + so[1])({ a: { SOURCE_OPEN: 'o' } }, { a: { v() {} } });
    let opened = 0;
    const live = { e: {}, _mediaSource: { removeEventListener() {} }, _pendingSourceBufferInit: [], _emitter: { emit() { opened++; } },
      _hasPendingSegments() { return true; }, _doAppendSegments() {} };
    fn.call(live);
    ok('issue #91: a live player still reports sourceopen', opened === 1);
    const closing = Object.assign({}, live, { _doAppendSegments() { this._emitter = null; } });
    let threw = null; try { fn.call(closing); } catch (e) { threw = e.message; }
    ok('issue #91: sourceopen after the append error closed the player does not throw', threw === null, threw);
  }
}

// ---- issue #76: a live "channel" sent far faster than real time stops being read on a small TV ----
{
  let t = setup();
  t.nav.deviceMemory = 1;
  t.P.play({ n: 'Placeholder', url: 'http://p/live/u/p/76.ts' });
  t.feed(0, 105); t.run(1000);
  const eng = t.last(), n0 = t.made.length;
  ok('issue #76: 105 s ahead on a 1 GB TV stops reading', eng.held === 1, eng.held);
  ok('issue #76: and says so in the log', t.logs.some(l => /faster than real time; stopped reading/.test(l)));
  t.run(20000);
  ok('issue #76: keeps playing what is buffered, no reconnect yet', t.made.length === n0 && !t.video.paused);
  ok('issue #76: stops reading only once', eng.held === 1, eng.held);
  t.run(90000);
  ok('issue #76: reconnects when the buffer runs low', t.made.length === n0 + 1 && t.logs.some(l => /^Reconnect/.test(l) || /Reconnecting/.test(l)), t.made.length - n0);

  t = setup();
  t.nav.deviceMemory = 1;
  t.P.play({ n: 'Burst', url: 'http://p/live/u/p/77.ts' });
  t.feed(0, 36); t.run(3000);
  ok('issue #76: a normal 36 s burst at the start is left alone', t.last().held === 0);

  t = setup();
  t.nav.deviceMemory = 4;
  t.P.play({ n: 'Big TV', url: 'http://p/live/u/p/78.ts' });
  t.feed(0, 105); t.run(3000);
  ok('issue #76: a TV with more memory allows more ahead', t.last().held === 0);
  t.feed(0, 200); t.run(1000);
  ok('issue #76: but not without limit', t.last().held === 1);
}


// ---- issue #121: memory-safe holds an amount of video, not a flat 20 s ----
{
  let t = setup({ settings: { buffer: 'stable' } });
  t.nav.deviceMemory = 1;
  t.P.play({ n: 'Light', url: 'http://p/live/u/p/121.ts' });
  t.feed(0, 30); t.run(2000);
  t.last().statisticsInfo = { speed: 375 };            // 3 Mbps
  t.run(12000);
  ok('issue #121: memory-safe gives a light channel its profile\'s read-ahead', t.logs.some(l => /Memory-safe: holding up to 45s ahead of this 3\.0 Mbps/.test(l)), t.logs.filter(l => /Memory-safe/.test(l)).join(' | '));
  let cap121 = 0; t.P.on('stats', (x) => { cap121 = x.cap; });
  t.last().statisticsInfo = { speed: 2500 };           // 20 Mbps
  t.run(12000);
  ok('issue #121: and a heavy one less than 20 s', cap121 === 10, cap121);
  ok('issue #536: said once a stream, not at every change', t.logs.filter(l => /Memory-safe: holding up to/.test(l)).length === 1);
  t = setup({ settings: { buffer: 'stable' } });
  t.nav.deviceMemory = 4;
  t.P.play({ n: 'Big', url: 'http://p/live/u/p/122.ts' });
  t.feed(0, 30); t.last().statisticsInfo = { speed: 375 }; t.run(14000);
  ok('issue #121: a TV with more memory is left alone', !t.logs.some(l => /Memory-safe/.test(l)));
}

// ---- issue #121: MP3 sound that the built-in player drops goes to the TV player, remembered ----
{
  const ls = {};
  let t = setup({ memo: ls });
  t.P.play({ n: 'Radio', url: 'http://p/live/u/p/130.ts' });
  t.last().h.mi({ videoCodec: 'avc1.640028', audioCodec: 'mp3', height: 720 });
  t.last().h.err('MediaError', 'MediaMSEError', { msg: 'Failed to execute \'appendBuffer\' on \'SourceBuffer\': This SourceBuffer has been removed' });
  ok('issue #121: an MP3 SourceBuffer failure is remembered for this TV', ls['tivibro.mp3Native'] === '1');
  t = setup({ memo: ls });
  t.P.play({ n: 'Radio 2', url: 'http://p/live/u/p/131.ts' });
  t.last().h.mi({ videoCodec: 'avc1.640028', audioCodec: 'mp3', height: 720 });
  t.run(500);
  ok('issue #121: the next MP3 channel goes to the TV player at once', t.logs.some(l => /^Start "Radio 2" with native engine/.test(l)), t.logs.slice(-6).join(' | '));
}

// ---- discussion #36: the other player halfway through the retries, and the spinner names each ----
{
  let t = setup();
  t.P.play({ n: 'Plain', url: 'http://p/stream/140.ts' });
  t.feed(0, 30); t.run(3000);
  for (let i = 0; i < 4; i++) { t.last().h.err('NetworkError', 'EarlyEof', {}); t.run(6000); }
  ok('discussion #36: halfway through the retries the TV player gets a turn', t.logs.some(l => /Halfway through the retries; trying the TV player/.test(l)) && /^Start "Plain" with native engine/.test(t.logs.filter(l => /^Start/.test(l)).pop()), t.logs.filter(l => /^Start|^Reconnect|Halfway/.test(l)).join(' | '));
  ok('discussion #36: the spinner names the player on every retry', t.states.some(s => /Trying again on the built-in player \(MPEG-TS\) \(\d of 8\)/.test(s)) && t.states.some(s => /Trying the TV player/.test(s)), t.states.filter(s => /Trying/.test(s)).join(' | '));
}


// ---- issue #118: a Stalker movie the portal has no link for stops at once (eight retries got the TV rate-limited) ----
{
  const t = setup();
  t.P.play({ n: 'No link', url: 'http://127.0.0.1:47811/stalker/vod/77.ts?stb=x' }, { live: false, startAt: 0 });
  const n0 = t.made.length;
  t.last().h.err('NetworkError', 'HttpStatusCodeInvalid', { code: 404 }); t.run(10000);
  ok('issue #118: a Stalker movie with no link (404) is not retried', t.made.length === n0 && /^error: The portal has no link/.test(t.states[t.states.length - 1]), t.made.length - n0 + ' ' + t.states.slice(-1));
}


// ---- Try again keeps the player a channel started on (HLS because it played better that way) ----
{
  const ls = {};
  let t = setup({ memo: ls, settings: { format: 'ts' } });
  t.P.play({ n: 'Prefers HLS', url: 'http://p/live/u/p/150.ts', k: 'h150' });
  t.feed(0, 30); t.run(3000);
  const drop = () => { t.last().h.err('NetworkError', 'EarlyEof', {}); t.run(1500); t.feed(0, 30); t.run(3000); };
  drop(); drop();
  const onHls = t.last().kind === 'hls';
  t.P.retryNow(); t.run(500);
  ok('Try again on a channel that switched to HLS (it played better) stays on HLS', onHls && t.last().kind === 'hls', t.made.map(x => x.kind).join(','));
  t = setup({ memo: ls, settings: { format: 'ts' } });
  t.P.play({ n: 'Prefers HLS', url: 'http://p/live/u/p/150.ts', k: 'h150' });
  t.feed(0, 30); t.run(3000);
  const k0 = t.last().kind;
  t.P.retryNow(); t.run(500);
  ok('Try again starts on the player the channel started on', t.last().kind === k0, k0 + ' -> ' + t.made.map(x => x.kind).join(','));
}

// ---- a Plex file from a server away from home waits for the converted-title cushion; one at home doesn't ----
{
  const startLog = (m) => m.logs.filter(l => /^Start /.test(l)).pop() || '';
  t = setup();
  t.P.play({ n: 'Far film', url: 'http://p/plex/k/library/parts/1/file.mkv' }, { live: false, startAt: 0, meta: { plex: true, farServer: true } });
  ok('far Plex server: starts on 8s', /prebuffer 8s/.test(startLog(t)), startLog(t));
  t = setup();
  t.P.play({ n: 'Home film', url: 'http://p/plex/k/library/parts/2/file.mkv' }, { live: false, startAt: 0, meta: { plex: true, farServer: false } });
  ok('home Plex server: the usual prebuffer', !/prebuffer 8s/.test(startLog(t)), startLog(t));
}

// ---- a far Plex server's movie: the refill after a seek (Skip intro) stays on the TV player; a real run dry goes to the helper ----
const pFar = (async () => {
  const tick = () => new Promise(r => setImmediate(r));
  // The plan at the start plays the file as it is; the helper's (spoolFar) is only counted.
  let planned = 0;
  const conv = { on: () => true, plan: (o) => { if (!o.spool) return Promise.resolve(null); planned++; return new Promise(() => {}); }, noAc3: () => false };
  const f = setup({ convert: conv });
  f.P.play({ n: 'Far film', url: 'http://p/plex/k/library/parts/1/file.mkv' }, { live: false, startAt: 0, meta: { plex: true, farServer: true } });
  await tick(); await tick();
  f.feed(0, 30); f.run(3000);
  f.P.seekTo(200); f.run(3000);
  ok('far Plex server: an empty buffer right after a seek is the seek\'s refill, not the helper\'s turn', f.logs.some(l => /^Start "Far film"/.test(l)) && !f.logs.some(l => /Ran dry on a far server/.test(l)) && planned === 0, f.logs.slice(-4).join(' | '));
  f.feed(200, 240); f.run(60000);
  ok('...a movie that runs dry well after the seek still goes through the helper', f.logs.some(l => /Ran dry on a far server/.test(l)) && planned === 1, f.logs.slice(-4).join(' | '));
})();

// ---- issue #346: H.264 Baseline (avc1.4200xx) showed black on TiviBro's player on a webOS 6 TV: the TV's own player ----
{
  const b = setup(); b.nav.userAgent = 'Mozilla/5.0 (Web0S; Linux/SmartTV) Chrome/79.0.3945.79';
  b.P.play({ n: 'JOYN RAW', k: 'kb1', url: 'http://p/live/u/p/2255132.ts' });
  b.last().h.mi({ mimeType: 'video/mp2t; codecs="avc1.420028,mp4a.40.2"', videoCodec: 'avc1.420028', audioCodec: 'mp4a.40.2', height: 1080 }); b.run(500);
  ok('#346: Baseline H.264 on a webOS 6 TV goes to the TV\'s own player', b.logs.some(l => /H\.264 Baseline/.test(l)) && b.logs.some(l => /^Start "JOYN RAW" with native/.test(l)), b.logs.slice(-3).join(' | '));
  const h = setup(); h.nav.userAgent = 'Mozilla/5.0 (Web0S; Linux/SmartTV) Chrome/79.0.3945.79';
  h.P.play({ n: 'High', k: 'kb2', url: 'http://p/live/u/p/1537187.ts' });
  h.last().h.mi({ mimeType: 'video/mp2t; codecs="avc1.640028,mp4a.40.2"', videoCodec: 'avc1.640028', audioCodec: 'mp4a.40.2', height: 1080 }); h.run(500);
  ok('#346: ...High profile stays on TiviBro\'s player', !h.logs.some(l => /H\.264 Baseline/.test(l)) && h.last().kind === 'ts', h.logs.slice(-2).join(' | '));
  const n = setup();          // a newer TV (Chrome 108): left alone
  n.P.play({ n: 'JOYN RAW', k: 'kb3', url: 'http://p/live/u/p/2255132.ts' });
  n.last().h.mi({ mimeType: 'video/mp2t; codecs="avc1.420028,mp4a.40.2"', videoCodec: 'avc1.420028', audioCodec: 'mp4a.40.2', height: 1080 }); n.run(500);
  ok('#346: ...and newer TVs are left alone', !n.logs.some(l => /H\.264 Baseline/.test(l)), n.logs.slice(-2).join(' | '));
}

// ---- #346 experiment: on webOS 6 and older, pure Baseline is declared as Constrained Baseline to the TV's decoder ----
{
  const asked = [];
  function MS() {} MS.isTypeSupported = () => true; MS.prototype.addSourceBuffer = function (m) { asked.push(m); return {}; };
  const o = setup({ mse: MS, ua: 'Mozilla/5.0 (Web0S; Linux/SmartTV) Chrome/79.0.3945.79' });
  new o.ctx.MediaSource().addSourceBuffer('video/mp4;codecs="avc1.420028"');
  new o.ctx.MediaSource().addSourceBuffer('video/mp4;codecs="avc1.640028"');
  ok('#346: Baseline declared as Constrained Baseline on an older TV, High left as it is', asked[0] === 'video/mp4;codecs="avc1.42c028"' && asked[1] === 'video/mp4;codecs="avc1.640028"', asked);
}

// ---- a converted movie on the TV's player: its clock read whichever way it counts, even when that changes ----
// (The Polar Express on the C2: the movie's own time on the first look, then counting from the seek again, so the
// next ◀ went to 0 s and the movie started over.)
const pOwn = (async () => {
  const tick = () => new Promise(r => setImmediate(r));
  const conv = { on: () => true, plan: () => Promise.resolve({ conv: { src: 'http://p/plex/k/library/parts/9/file.mkv', fmt: 'mkv', a: 0, codec: 'eac3', channels: 6, dur: 5992 } }), link: (c) => 'http://127.0.0.1:47811/convert/k/movie.mkv?t=' + c.t,
    ensureKey: () => Promise.resolve(), key: 'k', noAc3: () => false };
  const f = setup({ convert: conv });
  f.P.play({ n: 'Polar', url: 'http://p/plex/k/library/parts/9/file.mkv' }, { live: false, startAt: 3186, meta: { plex: true } });
  await tick(); await tick(); await tick();
  f.video.currentTime = 3186; f.feed(3186, 3200); f.run(3000);           // first look: the movie's own time
  const first = f.P.position;
  f.video.currentTime = 4; f.feed(0, 20); f.run(1000);                   // then it counts from the seek
  const after = f.P.position;
  ok('a converted movie: the TV player\'s own time on the first look is read as such', Math.abs(first - 3189) < 5, first);
  ok('...and when it counts from the seek again, the place stays the movie\'s (not a few seconds in)', after > 3180 && after < 3200, after + ' ' + f.logs.slice(-3).join(' | '));
  // ◀ while a seek's new stream is still starting (The Polar Express: back to 32 min, and it played on where it was).
  f.P.seekTo(3150); await tick();                                           // a seek: the converted stream starts again...
  f.video.readyState = 0; f.P.seekTo(1920); await tick(); await tick();     // ...and another before it has started
  const starts = f.logs.filter(l => /^Start "Polar"/.test(l));
  ok('a seek made while the last seek is still starting restarts the converted stream there', /sound converted from 1920s/.test(starts[starts.length - 1] || ''), starts.slice(-2).join(' | '));
})();

// ---- a converted movie from its first seconds starts at 0, and one odd look of the clock changes nothing ----
// (St. Denis Medical on an onn 4K: dialogue boost took over 3 s in, and the subtitles ran 3 s early.)
const pEarly = (async () => {
  const tick = () => new Promise(r => setImmediate(r));
  const conv = { on: () => true, plan: () => Promise.resolve({ conv: { src: 'http://p/plex/k/library/parts/9/ep.mkv', fmt: 'mkv', a: 0, codec: 'eac3', channels: 6, dur: 1800 } }), link: (c) => 'http://127.0.0.1:47811/convert/k/movie.mkv?t=' + c.t,
    ensureKey: () => Promise.resolve(), key: 'k', noAc3: () => false };
  const f = setup({ convert: conv });
  f.P.play({ n: 'Early', url: 'http://p/plex/k/library/parts/9/ep.mkv' }, { live: false, startAt: 3, meta: { plex: true } });
  await tick(); await tick(); await tick();
  const st = f.logs.filter(l => /^Start "Early"/.test(l)).pop() || '';
  ok('a conversion asked for 3 s in starts at the beginning', /sound converted from 0s/.test(st), st);
  const g = setup({ convert: conv });
  g.P.play({ n: 'Odd', url: 'http://p/plex/k/library/parts/9/ep.mkv' }, { live: false, startAt: 600, meta: { plex: true } });
  await tick(); await tick(); await tick();
  g.video.currentTime = 600; g.feed(600, 620); g.run(1000);              // the movie's own times
  g.video.currentTime = 2; g.run(400);                                    // one odd look
  g.video.currentTime = 601; g.run(400);
  ok('one odd look of a box player\'s clock leaves the subtitles where they were', g.P.position > 595 && g.P.position < 610 && !g.logs.some(l => /counts from the seek again/.test(l)), g.P.position + ' ' + g.logs.slice(-2).join(' | '));
})();

// ---- live pause's buffer plays on the HLS player even with the Player set to the TV's own (issue #180) ----
{
  t = setup({ settings: { engine: 'native' } });
  t.P.play({ n: 'Paused', url: 'http://127.0.0.1:47811/record/ts/tabc/live.m3u8' }, { tshift: true });
  ok('live pause with the TV\'s player chosen: the buffer still plays on the HLS player', t.last() && t.last().kind === 'hls', t.made.map(x => x.kind).join(',') + ' ' + (t.logs || []).filter(l => /^Start /.test(l)).pop());
  t = setup({ settings: { engine: 'native' } });
  t.P.play({ n: 'Plain', url: 'http://p/live/u/p/7.m3u8' });
  ok('...an ordinary channel keeps the TV\'s player', !t.made.length || t.last().kind !== 'hls', t.made.map(x => x.kind).join(','));
}

// ---- the rewind buffer that never had anything: handed back to the screen to play directly (issue #407) ----
{
  const b = setup({});
  let handed = null; b.P.on('nobuffer', (c) => { handed = c; });
  b.P.play({ n: 'Empty buffer', url: 'http://127.0.0.1:47811/record/ts/tz/live.m3u8' }, { tshift: true });
  b.last().h.hlsError('e', { fatal: true, type: 'networkError', details: 'levelEmptyError', response: { code: 200 } }); b.run(1500);
  b.video.error = { code: 4, message: 'MEDIA_ELEMENT_ERROR: Format error' }; b.video.l.error.forEach(f => f()); b.run(3000);
  ok('an empty rewind buffer that never played: handed back to play without it, no "No player could open"', handed && handed.n === 'Empty buffer' && !b.logs.some(l => /No player could open/.test(l)),
    b.logs.filter(l => /Start|rewind|No player|trying/.test(l)).join(' | '));
}

// ---- the TV's player, paused for a refill, reads no further than its own limit: play on, don't reconnect ----
{
  const h = setup({});
  h.P.play({ n: 'Odyssey', url: 'http://p/movie/u/p/419151.mkv' }, { live: false, meta: { title: 'Odyssey', farServer: true } });   // a far Plex server: 18 s asked
  h.feed(0, 9); h.run(3000);
  const k0 = /with native engine/.test(h.logs.find(l => /^Start "Odyssey"/.test(l)) || '') ? 'native' : '?';
  h.run(9000);                                              // plays through the 9 s it has: runs dry
  h.feed(0, 9 + 10); h.run(1500);                           // reads 10 s more, then no further while paused
  const n0 = h.made.length; h.run(9000);
  ok('the TV\'s player holding 10 s and reading no further: plays on, no reconnect', k0 === 'native' && h.logs.some(l => /reads no further while paused; playing on/.test(l)) && !h.logs.some(l => /No data from the provider/.test(l)) && h.made.length === n0,
    k0 + ' ' + h.logs.filter(l => /dry|Start|holds|No data|Playing/.test(l)).join(' | '));
}

// ---- an MKV movie the TV's player refused: not the built-in demuxer (MPEG-TS only), straight to giving up (the converter's try) ----
{
  const t = setup({});
  t.P.play({ n: 'Leashes', url: 'http://p/movie/u/p/874697.mkv' }, { live: false });
  t.video.error = { code: 4, message: 'MEDIA_ELEMENT_ERROR: Format error' }; t.video.l.error.forEach(f => f()); t.run(2000);
  ok('an MKV the TV refused: no 15 s waits on the built-in demuxer', !t.logs.some(l => /Trying the built-in demuxer/.test(l)) && !t.made.some(x => x.kind === 'ts'), t.logs.filter(l => /Start|Trying|No player/.test(l)).join(' | '));
}

// ClearKey keys written every way playlists write them (OTT Navigator's and IPTVnator's forms): all the same key.
{
  const t = setup({});
  const want = JSON.stringify({ AAECAwQFBgcICQoLDA0ODw: 'ABEiM0RVZneImaq7zN3u_w' }), kid = '000102030405060708090a0b0c0d0e0f', key = '00112233445566778899aabbccddeeff';
  const jwk = JSON.stringify({ keys: [{ kty: 'oct', kid: 'AAECAwQFBgcICQoLDA0ODw', k: 'ABEiM0RVZneImaq7zN3u_w' }], type: 'temporary' });
  const forms = { 'kid:key hex': kid + ':' + key, 'a UUID kid': '00010203-0405-0607-0809-0a0b0c0d0e0f:' + key, 'the JWK set': jwk, 'the JWK set in base64': Buffer.from(jwk).toString('base64'), 'a {kid: key} map': JSON.stringify({ [kid]: key }) };
  Object.keys(forms).forEach((f) => { const p = t.P._dashProtection({ type: 'clearkey', key: forms[f] }, {}); ok('ClearKey keys as ' + f, p && JSON.stringify(p['org.w3.clearkey'].clearkeys) === want, JSON.stringify(p)); });
}

// Kodi's licence template for Widevine and PlayReady servers that wrap the licence: the request built from the
// challenge, the licence taken out of the answer; and whether a manifest names its key id.
{
  const t = setup({});
  const ch = new Uint8Array([8, 1, 255, 0]).buffer, lic = Buffer.from([1, 2, 3, 250]);
  ok('R{SSM} or no template: the challenge as dash.js made it', t.P._licBody('R{SSM}', ch) === null && t.P._licBody('', ch) === null);
  ok('b{SSM} in JSON: base64 inside the text', t.P._licBody('{"challenge":"b{SSM}"}', ch) === '{"challenge":"CAH/AA=="}', t.P._licBody('{"challenge":"b{SSM}"}', ch));
  ok('B{SSM}: base64 made safe for an address', t.P._licBody('c=B{SSM}', ch) === 'c=CAH%2FAA%3D%3D');
  ok('D{SSM}: decimal bytes', t.P._licBody('D{SSM}', ch) === '8,1,255,0');
  const un = (spec, body) => { const r = t.P._licUnwrap(spec, new Uint8Array(Buffer.from(body, 'latin1')).buffer); return r ? Buffer.from(r).toString('hex') : null; };
  const want = lic.toString('hex'), b64 = lic.toString('base64');
  ok('R or nothing: the answer as it came', un('R', 'x') === null && un('', 'x') === null);
  ok('B: the answer in base64', un('B', b64) === want, un('B', b64));
  ok('JBlicense: a JSON field in base64, found at any depth', un('JBlicense', JSON.stringify({ status: 'ok', data: { license: b64 } })) === want);
  ok('Jlicense works the same', un('Jlicense', JSON.stringify({ license: b64 })) === want);
  ok('BJlicense: that JSON sent in base64', un('BJlicense', Buffer.from(JSON.stringify({ license: b64 })).toString('base64')) === want);
  ok('HB: after the header block', un('HB', 'X-A: 1\r\n\r\n' + lic.toString('latin1')) === want);
  ok('a field that isn\'t there leaves the answer alone', un('JBnothere', JSON.stringify({ license: b64 })) === null);
  const pw = {};
  t.P._dashProtection({ type: 'widevine', key: 'https://lic.example/wv|Content-Type=application/json|{"c":"b{SSM}"}|JBlicense' }, pw);
  ok('a Widevine licence_key with a template keeps it for the licence filters', pw.licTpl && pw.licTpl.body === '{"c":"b{SSM}"}' && pw.licTpl.resp === 'JBlicense', JSON.stringify(pw.licTpl));
  const pw2 = {};
  t.P._dashProtection({ type: 'widevine', key: 'https://lic.example/wv' }, pw2);
  ok('no template: nothing kept', !pw2.licTpl);
  const kidMpd = { Period_asArray: [{ AdaptationSet_asArray: [{ ContentProtection_asArray: [{ schemeIdUri: 'urn:mpeg:dash:mp4protection:2011', 'cenc:default_KID': '01234567-89ab-cdef-0123-456789abcdef' }] }] }] };
  ok('a manifest with cenc:default_KID names its key id', t.P._hasKid(kidMpd) && !t.P._hasKid({ Period_asArray: [{ AdaptationSet_asArray: [{ ContentProtection_asArray: [{ schemeIdUri: 'urn:uuid:edef8ba9-79d6-4ace-a3c8-27dcd51d21ed' }] }] }] }) && !t.P._hasKid(null));
  // Issue #226: a Stalker portal that refuses MPEG-TS sends everything as HLS.
  const ls = {}, th = setup({ memo: ls });
  const live = 'http://127.0.0.1:47811/stalker/play/5630.ts?stb=abc', vod = 'http://127.0.0.1:47811/stalker/vod/128775.mp4?stb=abc';
  ok('a channel of an unknown portal is not HLS-only', !th.P._hlsOnly({ live: true, url: live }));
  ok('after a 415 on one channel (MPEG-TS marked bad), it is', th.P._hlsOnly({ live: true, url: live, bad: { ts: 1 } }));
  ls['tivibro.stalkerLiveHls'] = JSON.stringify({ abc: 1 });
  ok('the portal\'s mark covers its other channels', th.P._hlsOnly({ live: true, url: live.replace('5630', '1767') }) && !th.P._hlsOnly({ live: true, url: live.replace('abc', 'xyz') }));
  ok('its movies wait for their own mark', !th.P._hlsOnly({ live: false, url: vod }));
  ls['tivibro.stalkerVodHls'] = JSON.stringify({ abc: 1 });
  ok('a movie of a portal sending movies as HLS is HLS-only', th.P._hlsOnly({ live: false, url: vod }));
  ok('a non-Stalker address never is', !th.P._hlsOnly({ live: true, url: 'http://x/live/u/p/1.ts', bad: { ts: 1 } }));
  // A 4K movie hls.js can't open goes to the TV's own player with the HLS address, not the .mp4 the portal refuses.
  th.P.play({ n: '4K film', url: vod }, { live: false, startAt: 0 });
  for (let i = 0; i < 3; i++) th.last().h.hlsError('hlsError', { type: 'mediaError', details: 'internalException', fatal: true });
  th.run(3000);
  ok('issue #226: after hls.js fails, the TV player gets the movie\'s .m3u8', /stalker\/vod\/128775\.m3u8\?stb=abc/.test(th.video._src), th.video._src + ' | ' + th.logs.filter(l => /^Start/.test(l)).join(' | '));
  // A channel right after a movie on a one-stream login: it waits on HLS instead of the demuxer and the TV player.
  const tm = setup({ memo: ls });
  tm.P.play({ n: 'Film', url: vod }, { live: false, startAt: 0 });
  tm.video.duration = 7200; tm.feed(0, 60); tm.run(3000);
  tm.P.play({ n: 'CBS', url: live });
  ok('issue #226: a channel of a portal that sends HLS starts as HLS', tm.logs.some(l => /sends its channels as HLS/.test(l)) && tm.last().kind === 'hls', tm.logs.filter(l => /^Start/.test(l)).pop());
  tm.run(60000);
  const starts = tm.logs.filter(l => /^Start "CBS"/.test(l));
  ok('issue #226: just after the movie it waits on HLS, no other player', starts.length > 1 && starts.every(l => / with hls engine/.test(l)) && tm.logs.some(l => /waiting for it to let the movie go/.test(l)), starts.join(' | '));
}

// Issue #434: a channel whose playlist says it is encrypted gets its own message; plain AES-128 and none don't.
{
  const td = setup(), d = td.P._test.drmOf;
  ok('DRM: Widevine key format', d('#EXTM3U\n#EXT-X-KEY:METHOD=SAMPLE-AES-CTR,URI="data:x",KEYFORMAT="urn:uuid:edef8ba9-79d6-4ace-a3c8-27dcd51d21ed"\n') === 'Widevine');
  ok('DRM: PlayReady session key', d('#EXTM3U\n#EXT-X-SESSION-KEY:METHOD=SAMPLE-AES,KEYFORMAT="com.microsoft.playready"\n') === 'PlayReady');
  ok('DRM: FairPlay', d('#EXT-X-KEY:METHOD=SAMPLE-AES,URI="skd://abc",KEYFORMAT="com.apple.streamingkeydelivery"') === 'FairPlay');
  ok('DRM: SAMPLE-AES with none named', d('#EXT-X-KEY:METHOD=SAMPLE-AES,URI="https://k/1"') === 'SAMPLE-AES');
  ok('DRM: AES-128 is not DRM', d('#EXT-X-KEY:METHOD=AES-128,URI="https://k/1"') === '');
  ok('DRM: no keys, none', d('#EXTM3U\n#EXTINF:6,\nseg1.ts\n') === '');
}

// A Plex title played without its file probed: the TV's track for Plex's pick (its place, else the nth of its language).
{
  const td = setup(), pt = td.P._test.plexTrack;
  const tv = [{ id: 0, label: 'Spanish', lang: 'spa' }, { id: 1, label: 'English', lang: 'eng' }, { id: 2, label: 'English commentary', lang: 'eng' }];
  ok('Plex audio: the nth of its language', pt(tv, { exact: true, i: 2, n: 3, nth: 1, lang: 'eng' }).id === 2);
  ok('Plex audio: the TV listing the default first, by language not place', pt([{ id: 0, label: 'tr', lang: 'tr' }, { id: 1, label: 'en', lang: 'en' }], { exact: true, i: 0, n: 2, nth: 0, lang: 'eng' }).id === 1);
  ok('Plex audio: by place when the TV names no languages', pt([{ id: 0, label: 'Track 1' }, { id: 1, label: 'Track 2' }], { exact: true, i: 1, n: 2, nth: 0, lang: 'eng' }).id === 1);
  ok('Plex audio: the TV left one out, so by language', pt(tv.slice(1), { exact: true, i: 1, n: 4, nth: 0, lang: 'eng' }).id === 1);
  ok('Plex audio: by the label when the TV gives no language', pt([{ id: 0, label: 'Spanish' }, { id: 1, label: 'English 5.1' }], { exact: true, i: 1, n: 3, nth: 0, lang: 'eng' }).id === 1);
  const tvf = td.P._test.tvTrackFor;
  ok('file track 1 (English) on a TV that lists the default (Turkish) first', tvf(0, [{ id: 0, lang: 'tr' }, { id: 1, lang: 'en' }], { tracks: [{ lang: 'eng' }, { lang: 'tur' }] }) === 1);
  ok('file track 2 kept where the TV has it in the same place', tvf(1, [{ id: 0, lang: 'en' }, { id: 1, lang: 'tr' }], { tracks: [{ lang: 'eng' }, { lang: 'tur' }] }) === 1);
  ok('Plex audio: nothing in that language, none', pt(tv, { exact: true, i: 0, n: 5, lang: 'fre' }) === null);
}

// ---- issue #527: a live channel's first connection that hangs is asked again at once, from a provider that's usually quick ----
{
  const memoOf = (fd) => ({ 'tivibro.playMemo': JSON.stringify({ v: 1, ch: {}, h: { hq: { n: 5, d: 0, ms: 0, t: 1e9, fn: 3, fd } } }) });
  let th = setup({ memo: memoOf(1500) });
  th.P.play({ n: 'Hangs', url: 'http://hq/live/u/p/527.ts' });
  th.video.readyState = 0; th.run(5000);
  ok('#527: no early retry before 6 s', th.made.length === 1, th.made.length);
  th.run(2000);
  ok('#527: nothing after 6 s from a quick provider: asked again', th.logs.some(l => /Nothing came on this connection after 6s/.test(l)) && th.made.length === 2, th.made.length + ' ' + th.logs.filter(l => /Nothing came/.test(l)).join(' | '));
  th.run(500); th.feed(0, 20); th.run(3000);
  ok('#527: the second connection plays', th.P.playing);
  ok('#527: quick after asking again: not marked slow', !th.ctx.PlayMemo.slowStart({ n: 'Hangs', url: 'http://hq/live/u/p/527.ts' }));
  // A channel slow on every connection (8 s each time): marked, and left to answer the next time.
  th = setup({ memo: memoOf(1500) });
  const slowCh = { n: 'Slow channel', k: 'x907', url: 'http://hq/live/u/p/907.ts' };
  th.P.play(slowCh); th.video.readyState = 0; th.run(6500);
  ok('#527: slow channel: asked again once', th.made.length === 2, th.made.length);
  th.video.readyState = 0; th.run(7500);
  ok('#527: only once per channel start', th.logs.filter(l => /Nothing came on this connection/.test(l)).length === 1);
  th.feed(0, 20); th.run(3000);
  ok('#527: ...it was as slow again: marked slow to start', th.P.playing && th.ctx.PlayMemo.slowStart(slowCh));
  th.P.stop(); th.run(500);
  th.P.play(slowCh); th.video.readyState = 0; th.video._ranges = []; const before = th.made.length; th.run(9000);
  ok('#527: ...and the next time it isn\'t asked again early', th.made.length === before && th.logs.filter(l => /Nothing came on this connection/.test(l)).length === 1, (th.made.length - before) + ' ' + th.logs.slice(-5).join(' | '));
  // Issue #559: an HDHomeRun tuner is never asked again early (a second request takes another tuner, or gets 503).
  th = setup({ memo: { 'tivibro.playMemo': JSON.stringify({ v: 1, ch: {}, h: { '192.168.1.50:5004': { n: 5, d: 0, ms: 0, t: 1e9, fn: 3, fd: 1500 } } }) } });
  th.P.play({ n: '11.1 Tuner', url: 'http://192.168.1.50:5004/auto/v11.1' });
  th.video.readyState = 0; th.run(9000);
  ok('#559: an HDHomeRun channel tuning for 9 s is left to answer', !th.logs.some(l => /Nothing came/.test(l)) && th.made.length === 1, th.made.length);
  // A provider that is slow to start (a relay: 9 s) waits as before.
  th = setup({ memo: memoOf(9000) });
  th.P.play({ n: 'Slow relay', url: 'http://hq/live/u/p/528.ts' });
  th.video.readyState = 0; th.run(12000);
  ok('#527: a provider that usually takes 9 s is left to answer', !th.logs.some(l => /Nothing came/.test(l)) && th.made.length === 1, th.made.length);
  // A start that played teaches the provider's first-data time.
  const ls = {};
  th = setup({ memo: ls });
  for (let i = 0; i < 3; i++) { th.P.play({ n: 'Learn ' + i, url: 'http://hq/live/u/p/53' + i + '.ts' }); th.run(800); th.feed(0, 20); th.run(3000); }
  th.ctx.PlayMemo.firstData && th.run(4000);
  ok('#527: three starts teach the usual first-data time', th.ctx.PlayMemo.firstDataUsual('hq') > 0 && th.ctx.PlayMemo.firstDataUsual('hq') < 2000, th.ctx.PlayMemo.firstDataUsual('hq'));
}

Promise.all([p152, pFar, pOwn, pEarly]).then(() => {
  if (fail) { console.log(fail + ' player test(s) failed'); process.exit(1); }
  console.log('all player tests passed');
});
