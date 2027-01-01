/* Playback, built around one idea: IPTV streams are bursty, so the player should hold a
   cushion and refill it properly instead of stuttering on every hiccup.

   Engines
     ts     mpegts.js in a worker   (raw MPEG-TS, most Xtream live)
     hls    hls.js in a worker      (.m3u8)
     native the TV's own pipeline   (zero JS demux cost, least control, ignores CORS)

   Smoothness layers
     1. Prebuffer:   don't start until N seconds are buffered.
     2. Refill goal: when the buffer runs dry, pause and refill to a target instead of
                     the browser's default of resuming at ~0.1s and stuttering again.
     3. Gap jumping: hop over small holes in the buffer that freeze live TS streams, and follow
                     the stream when its timestamps jump (an encoder restart upstream).
     3b. Growing cushion: every time a channel runs dry, the next refill aims higher, so a
                     sloppy channel settles a few seconds further behind live and stops
                     stuttering.  It shrinks again after a long clean run.
     4. Watchdog:    if the clock stops, recover in steps (nudge, decoder recover,
                     reconnect with backoff), then fall back to another engine.
     5. Memory:      back buffer trimmed so long sessions don't starve the TV.
     6. Never silent: offline waits for the network, a channel that keeps failing tries every
                     other pipeline, then keeps retrying slowly with a message on screen
                     instead of dying.  Movies and catch-up resume where they dropped.

   Routing: HDR and codec facts (Caps) decide the pipeline before the first frame.  Dolby
   Vision goes to the TV player; HDR10/HLG stays on the built-in player unless Settings say
   otherwise; codecs MSE can't take go to the TV player.

   Sound the TV can't play (DTS on 2020 to 2022 TVs, TrueHD, surround FLAC): Convert.plan() is asked
   before a movie starts.  It may pick another audio track, or have the helper convert the sound
   (cur.conv).  A converted movie is a stream, not a file: a seek starts a new conversion at that time
   (conv.t), and position = conv.base + video.currentTime, where conv.base is conv.t unless the TV's
   player already shows the movie's own times.  Everything outside asks Player.position, and
   subtitles add video._tbOffset (the same base) to the video's clock. */
var Player = (function () {
  'use strict';

  var PRESETS = {
    low:      { label: 'Fast zapping',  prebuffer: 0.5, ahead: 10, back: 4,  stall: 4,  retries: 6,  stash: 128,  chase: true },
    balanced: { label: 'Balanced',      prebuffer: 2,   ahead: 30, back: 8,  stall: 6,  retries: 8,  stash: 384,  chase: false },
    stable:   { label: 'Smooth',        prebuffer: 4,   ahead: 45, back: 10, stall: 8,  retries: 10, stash: 768,  chase: false },
    max:      { label: 'Rock solid',    prebuffer: 8,   ahead: 60, back: 12, stall: 10, retries: 12, stash: 1536, chase: false }
  };

  var video = null, eng = null, cur = null, token = 0;
  // Playing on: through the engine when it has its own play (dash.js: see dashEngine), else the video element.
  function playIt() { return eng && eng.play ? eng.play() : video.play(); }
  var listeners = { state: [], stats: [], notice: [], trouble: [], nobuffer: [] };
  var wd = 0, fastWd = 0, st = null;
  var lastStats = null;
  var fallbackHosts = {};        // host -> 'native' after MSE could not fetch it
  var preferHls = {};            // live channels that played better as HLS this session (see reconnect)

  function on(ev, fn) { listeners[ev].push(fn); }
  function emit(ev, a, b) { var l = listeners[ev]; for (var i = 0; i < l.length; i++) l[i](a, b); }

  /* The player's buffer and start settings: Automatic from what this provider has shown (PlayMemo), or the buffer
     size chosen in Settings.  preview: the small window. */
  function cfg(preview, url) {
    var s = Store.settings, p;
    if (s.buffer === 'auto' && window.PlayMemo) {
      // Automatic: what this provider has shown so far (playmemo.js).
      p = PlayMemo.auto(hostOf(url || ''));
      p.label = 'Automatic (' + p.why + ')'; p.chase = false;
    } else if (s.buffer === 'custom') {
      var c = s.custom;
      p = { label: 'Custom', prebuffer: +c.prebuffer, ahead: +c.ahead, back: +c.back, stall: +c.stall, retries: +c.retries,
        stash: Math.round(U.clamp(c.prebuffer * 160, 128, 2048)), chase: c.prebuffer < 1 };
    } else p = PRESETS[s.buffer === 'auto' ? 'balanced' : s.buffer] || PRESETS.balanced;
    p = Object.assign({}, p);
    // Previews should appear fast; the full preset applies once you go fullscreen.
    if (preview) p.prebuffer = Math.min(p.prebuffer, 1.2);
    p.refill = Math.max(2, p.prebuffer * 1.5);
    // Memory-safe (issues #42, #46): on a TV that closed TiviBro while it played, or one with 1 GB of
    // memory or less, the video held in memory is capped whatever the profile asks.  On a small TV,
    // a minute of 1080p read ahead plus a big cushion, and a reconnect building a new player while the
    // old one's memory is still being freed, was enough for webOS to close TiviBro.
    // The cap is an amount of video, not a time (memFit): 20 s until the stream's bitrate is known, then what fits.
    if (memSafe()) {
      p.full = p.ahead;
      p.ahead = Math.min(p.ahead, 20); p.back = Math.min(p.back, 4); p.stash = Math.min(p.stash, 384);
      p.label += ', memory-safe';
    }
    return p;
  }
  /* Memory-safe holds about MEM_MB of video ahead, not a fixed 20 s: a flat 20 s made every profile the same on these
     TVs (issue #121), though 20 s of a 3 Mbps SD channel is 7 MB and of a 20 Mbps 4K one 50 MB.  Once the stream's
     bitrate is known, read-ahead becomes what fits: the profile's own (up to 60 s) for a light channel, less for a
     heavy one.  HLS also keeps its byte cap (maxBufferSize). */
  var MEM_MB = 24;
  function memFit(p) {
    if (!p.full || !eng || !eng.info) return;
    var kbps = parseInt(eng.info(), 10);
    if (!(kbps > 300 && kbps < 100000)) return;
    var s = Math.round(U.clamp(MEM_MB * 8000 / kbps, Math.min(8, p.full), p.full));
    if (Math.abs(s - p.ahead) < 3) return;
    p.ahead = s;
    if (eng.setAhead) eng.setAhead(s);
    // Said once a stream (issue #536: a channel whose bitrate swings logged it every 10 s for hours, and the report's
    // log held nothing else); later changes are debug lines.
    if (!p.memSaid) { p.memSaid = true; Log.info('player', 'Memory-safe: holding up to ' + s + 's ahead of this ' + (kbps / 1000).toFixed(1) + ' Mbps stream (about ' + MEM_MB + ' MB)'); }
    else Log.debug('player', 'Memory-safe: now ' + s + 's ahead (' + (kbps / 1000).toFixed(1) + ' Mbps)');
  }
  var safeWhy = '';
  function lowMemory() {
    var m = typeof navigator !== 'undefined' && navigator.deviceMemory;
    if (m) return m <= 1;
    return !!(typeof Caps !== 'undefined' && Caps.small);       // not reported: an LG HD or Full HD set (caps.js)
  }
  // Settings > Playback > Memory-safe playback: Always on, Off, or Automatic (1 GB, or closed while playing lately).
  function memSafe() { var m = typeof Store !== 'undefined' && Store.settings && Store.settings.memSafe; if (m === 'on') return true; if (m === 'off') return false; return !!safeWhy || lowMemory(); }
  /** Called at start when TiviBro closed while playing lately (app.js). */
  function memorySafe(why) { safeWhy = why || ''; if (why) Log.warn('player', 'Holding less video in memory: ' + why); }

  function bufferedAhead() {
    if (!video) return 0;
    var b = video.buffered, t = video.currentTime;
    for (var i = 0; i < b.length; i++) if (b.start(i) <= t + 0.3 && b.end(i) > t) return b.end(i) - t;
    return 0;
  }
  function nextRangeStart() {
    var b = video.buffered, t = video.currentTime;
    for (var i = 0; i < b.length; i++) if (b.start(i) > t && b.start(i) - t < 6) return b.start(i);
    return -1;
  }
  // How much is buffered in the range starting at s (0 when none starts there).
  function rangeFrom(s) {
    var b = video.buffered;
    for (var i = 0; i < b.length; i++) if (b.start(i) === s) return b.end(i) - s;
    return 0;
  }
  /* The hop for tick's 2b: to the next range when one with something in it starts within 6 s, else to the growing
     range a timestamp jump went to (jumpTarget).  True when it moved the playhead. */
  function hopAhead(t, now) {
    var to = nextRangeStart(), why = 'gap';
    if (!(to > 0 && rangeFrom(to) >= 0.4)) { var jt = video.buffered.length > 1 ? jumpTarget(t) : null; to = jt ? jt.start : -1; why = 'jump'; }
    if (!(to > 0)) return false;
    Log.debug('player', 'Hopped a ' + (to - t).toFixed(2) + 's ' + why + ' before the picture stopped at ' + t.toFixed(2) + (eng && eng.ranges ? '  (' + eng.ranges(t) + ')' : ''));
    st.arr = null;
    try { video.currentTime = to + 0.05; } catch (e) {}
    st.lastMove = now; st.lastT = -1; st.jumps = (st.jumps || 0) + 1;
    hopSwitch(now);
    return true;
  }
  /* The button that opens the channel's menu in fullscreen, as Settings > Remote and buttons has it now (Red out of the
     box; Hold OK only if you set it so: the notice said Hold OK, which opens the channel guide by default, issue #346). */
  function menuKey() {
    var b = typeof Keymap !== 'undefined' && Keymap.buttonsFor ? Keymap.buttonsFor(['menu'])[0] : '';
    if (!b) return T('the channel\'s menu');
    var m = /^Hold (.+)$/.exec(b);
    return m ? T('Hold {x}', { x: T(m[1]) }) : T(b);
  }
  /* A live channel TiviBro's player keeps hopping holes in, four times in a minute (issue #346: some providers' HEVC
     channels leave one before every tenth second, and each hop is a short stop on webOS 6): played on the TV's own
     player from here, which plays them smoothly, and remembered for the channel (playmemo.js) since that is what
     plays it then.  Not for a channel whose player was chosen, with audio sync on (which needs TiviBro's player), on a
     box, or with the sound converted. */
  function hopSwitch(now) {
    if (!cur || !cur.live || cur.timeshift || cur.tshift || cur.conv || !eng || eng.name !== 'TS') return false;
    if (channelEngine(cur.ch) || !engineOk('native') || syncing() || boxOn()) return false;
    var h = cur.hops = (cur.hops || []).filter(function (x) { return now - x < 60000; });
    h.push(now);
    if (h.length < 4) return false;
    Log.info('player', 'Hopped 4 holes in a minute on TiviBro\'s player; switching to the TV\'s own player for this channel');
    cur.hops = []; cur.noSwap = true; cur.swapFrom = null; cur.retries = 0;
    notice(T('This channel kept stopping for a moment: it plays on the TV\'s own player from now on.  To change it: {k} > Player…', { k: menuKey() }));
    var my = token;
    useEngine('native');
    setTimeout(function () { start(my); }, 0);      // not from inside the watchdog's own tick
    return true;
  }
  /* H.264 Baseline (not Constrained Baseline: avc1.4200xx) on an older LG TV goes to the TV's own player (issue #346: on a
     webOS 6 TV such channels "played" on TiviBro's player, 288 frames decoded in 6 s and the clock moving, with the
     screen black; the same channel in High profile showed).  Remembered for the channel when it plays there, like the
     other switches; a player chosen for the channel (the channel's menu > Player…) wins.  true when it switched. */
  function baselineSwitch(codecs) {
    if (!/(^|,)\s*avc1\.4200/i.test(codecs || '') || !cur || !cur.live || cur.timeshift || cur.tshift || cur.conv) return false;
    // Seen on webOS 6 (Chromium 79); newer TVs are left alone until one shows the same.
    var chrome = +((/Chrome\/(\d+)/.exec(navigator.userAgent) || [])[1] || 0);
    if (!chrome || chrome >= 88 || (typeof Platform !== 'undefined' && Platform.android) || channelEngine(cur.ch) || !engineOk('native') || syncing() || boxOn()) return false;
    Log.info('player', 'H.264 Baseline video (' + codecs + '): this TV shows it on its own player; switching to it for this channel');
    cur.noSwap = true; cur.swapFrom = null; cur.retries = 0;
    notice(T('This channel plays on the TV\'s own player: it sends a kind of video TiviBro\'s player showed black on this TV.  To change it: {k} > Player…', { k: menuKey() }));
    var my = token;
    useEngine('native');
    setTimeout(function () { start(my); }, 0);      // not from inside the demuxer's own event
    return true;
  }
  /* The other way to show them, for a channel set to TiviBro's player (the channel's menu > Player…): on the same older
     TVs, pure Baseline is declared to the TV's decoder as Constrained Baseline (avc1.42c0..), the profile these
     channels nearly always really are and the one TVs' decoders are made for.  An experiment for issue #346: if it
     shows the picture, the switch above can go.  Once, for every MediaSource from now on. */
  (function baselineMime() {
    var chrome = +((/Chrome\/(\d+)/.exec(typeof navigator !== 'undefined' ? navigator.userAgent : '') || [])[1] || 0);
    if (!chrome || chrome >= 88 || typeof MediaSource === 'undefined' || !MediaSource.prototype || MediaSource.prototype._tbBase) return;
    var add = MediaSource.prototype.addSourceBuffer;
    MediaSource.prototype._tbBase = true;
    MediaSource.prototype.addSourceBuffer = function (mime) {
      var m = String(mime || '');
      if (/avc1\.4200/i.test(m)) {
        var fixed = m.replace(/avc1\.4200/ig, 'avc1.42c0');
        if (!MediaSource.isTypeSupported || MediaSource.isTypeSupported(fixed)) {
          if (typeof Log !== 'undefined') Log.info('player', 'H.264 Baseline declared to the TV as Constrained Baseline (' + fixed.replace(/^.*codecs="?|"$/g, '') + ')');
          arguments[0] = fixed;
        }
      }
      return add.apply(this, arguments);
    };
  })();
  function bufferEnd() {
    if (!video) return 0;
    var b = video.buffered, e = 0;
    for (var i = 0; i < b.length; i++) if (b.end(i) > e) e = b.end(i);
    return e;
  }
  /* Timestamp jumps: when the provider's encoder restarts, new video arrives at a completely
     different time position (often back near zero, or far ahead), as a separate buffered range.
     Find a range the playhead is not in that is growing: that is where the stream went. */
  function jumpTarget(t) {
    var b = video.buffered, best = null, other = 0;
    for (var i = 0; i < b.length; i++) {
      var s0 = b.start(i), e0 = b.end(i);
      if (t >= s0 - 0.3 && t <= e0 + 0.3) continue;
      if (e0 > other) other = e0;
      if (e0 - s0 >= 0.4 && st.otherEnd && e0 > st.otherEnd + 0.05 && (!best || e0 > best.end)) best = { start: s0, end: e0 };
    }
    st.otherEnd = other;
    return best;
  }
  function mse() { return !!(window.MediaSource && MediaSource.isTypeSupported && MediaSource.isTypeSupported('video/mp4; codecs="avc1.42E01E,mp4a.40.2"')); }

  /* Which player a stream starts on: 'native' (the TV's), 'hls', 'dash' or 'ts' (TiviBro's own, on MSE), from
     the Player setting, the address and what's playing (a file, a recording, live pause's buffer, audio sync). */
  function pickEngine(url) {
    var s = Store.settings.engine;
    var isHls = /\.m3u8(\?|$)/i.test(url);
    // Files (movies, episodes) belong to the TV's own player: it seeks and handles MKV/MP4 natively.
    if (cur && !cur.live && !cur.timeshift && !isHls && !/\.ts(\?|$)/i.test(url)) return 'native';
    /* A finished recording too, though it's MPEG-TS: some channels' sound and picture carry clocks a day apart
       (CBS News 24/7 on a real provider: audio 88,000 s ahead), which the MPEG-TS player can't line up, and it sat
       buffering; the TV's player plays it, and seeks in it.  One still recording keeps the MPEG-TS player (it grows). */
    if (cur && !cur.live && !cur.timeshift && !isHls && cur.meta && cur.meta.item && cur.meta.item.recording && !cur.meta.item.growing && s !== 'mse') return 'native';
    if (isDash(url)) return mse() && s !== 'native' ? 'dash' : 'native';
    /* Live pause's buffer (an HLS playlist from the helper) always plays on TiviBro's HLS player, whatever the
       Player setting: ◀ moves inside it there, and the TV's own player gave no window to move in, so ◀ only ever
       said nothing was kept (issue #180, with the Player set to the TV's own). */
    // On a box with its own player on, the box plays it too (the WebView has no Dolby: AC-3 channels were silent).
    if (cur && cur.tshift && isHls && typeof BoxVideo !== 'undefined' && BoxVideo.on()) return 'native';
    if (cur && cur.tshift && isHls && mse() && window.Hls && Hls.isSupported()) return 'hls';
    // A box with its own player on (boxvideo.js): it plays everything else, MPEG-TS and HLS included, with the box's decoders.
    if (typeof BoxVideo !== 'undefined' && BoxVideo.on()) return 'native';
    // A player chosen for this channel (Hold OK > Player…, discussion #60) over Settings' Player.
    var mine = cur && cur.live && !cur.tshift ? channelEngine(cur.ch) : '';
    if (mine) s = mine;
    // Audio sync on this channel (avsync.js) needs TiviBro's own player: the TV's has no way to move the sound.
    if ((s === 'native' && !syncing()) || !mse() || fallbackHosts[hostOf(url)] === 'native') return 'native';
    if (isHls) return window.Hls && Hls.isSupported() ? 'hls' : 'native';
    if (window.mpegts && mpegts.getFeatureList().mseLivePlayback) return 'ts';
    return 'native';
  }

  /* Is a sound delay set for what plays (Audio sync), for the page's players to apply?  Not with the box's own player
     on: it moves the sound itself (BoxPlayer.kt, boxOpts sync), which it can do for Dolby sound the WebView can't play. */
  function syncing() { return !!(window.AvSync && AvSync.wanted()) && !(typeof BoxVideo !== 'undefined' && BoxVideo.on()); }
  // Dialogue boost or night mode (dialog.js): { b, n } for the converter, or null.
  // Not through the converter with the box's own player: the box shapes the sound itself (boxvideo.js, BoxSound.kt).
  /* Dialogue boost, night mode, even volume: through the converter, on a box with its own player too.  The box's own
     effects (BoxSound) on its decoded sound were hard to hear on a movie and crackled on the Shield, and a Shield
     can't decode Dolby to shape it at all; the converter's boost is the one heard on every LG TV, as stereo AAC
     that the box plays as it is.  The box's effects are left for when the converter can't (nativeEngine). */
  function dialogFx() { return window.Dialog ? Dialog.fx() : null; }
  /* Why this plays on the TV's own player although a sound delay is set (that player can't move the sound), in words
     for the Audio sync bar.  Discussion #60: a channel only the TV's player played showed nothing being moved. */
  function whyNative(url) {
    if (cur.routeWhy) return String(cur.routeWhy);
    if (cur.tried && Object.keys(cur.tried).length) return 'this channel didn\'t play on TiviBro\'s own player, only on the TV\'s';
    if (fallbackHosts[hostOf(url)] === 'native') return 'this provider\'s channels only played on the TV\'s player here';
    if (!mse()) return 'this TV can\'t use TiviBro\'s own player';
    if (isFile()) return 'a movie needs the audio converter for it (Settings > Audio and subtitles)';
    if (cur.ch && cur.ch.drm) return 'a protected channel plays only on the TV\'s player';
    return 'it plays on the TV\'s own player';
  }

  /* ---------- engines ---------- */
  /* The playlist a stream belongs to: with several playlists on, its User-Agent goes with every
     request (Net.wrap's pl), whatever host the segments come from.  A channel with its own
     User-Agent (an M3U line ending "|User-Agent=...") sends that one instead (Net.wrap's ua). */
  function plWrap() { var ch = cur && cur.ch; return { pl: Store.plOf ? Store.plOf(ch) : Store.playlist, ua: ch && ch.ua ? ch.ua : '', hdr: ch && ch.hdr ? ch.hdr : null }; }
  /* Plays an HLS stream with hls.js: its settings for live or not, the relay for every request, quality, audio
     tracks, subtitles and the errors it can recover from.  Returns the engine's api for the player. */
  function hlsEngine(url, p, preview, fail, media, tracks) {
    var live = cur.live && !cur.timeshift, pw = plWrap();
    url = Net.wrap(url, pw);
    var h = new Hls({
      // Every playlist, key and segment request goes through the relay when it is in use.
      xhrSetup: function (xhr, u) { xhr.open('GET', Net.wrap(u, pw), true); },
      debug: false, enableWorker: workerOk, lowLatencyMode: false, startFragPrefetch: true,
      // The rewind buffer (live pause, started at its end): its newest piece, not three back.
      liveSyncDurationCount: cur.tshift && cur.tsFrom < 0 ? 1 : p.chase ? 2 : Math.round(U.clamp(p.prebuffer / 2 + 2, 3, 6)),
      liveMaxLatencyDurationCount: p.chase && !cur.tshift ? 5 : Infinity,     // live pause: never pulled to the end
      maxBufferLength: p.ahead, maxMaxBufferLength: p.ahead * 2, backBufferLength: p.back,
      // Memory-safe TVs (1 GB) keep less in memory here too.
      maxBufferSize: (memSafe() ? 40 : 80) * 1000 * 1000, maxBufferHole: 0.5, nudgeMaxRetry: 6, highBufferWatchdogPeriod: 2,
      /* Not capped on dropped frames: TVs report drops that aren't (the decoder is the TV's), and the picture
         then stayed at a low quality for the rest of the channel. */
      capLevelToPlayerSize: preview, capLevelOnFPSDrop: false,
      manifestLoadingMaxRetry: 4, levelLoadingMaxRetry: 6, fragLoadingMaxRetry: 8, fragLoadingRetryDelay: 400,
      manifestLoadingTimeOut: 12000, levelLoadingTimeOut: 10000, fragLoadingTimeOut: 20000,
      // Live pause (timeshift.js): the buffer on the USB drive, started where it was paused (or at its live end).
      startPosition: cur.tshift && cur.tsFrom >= 0 ? cur.tsFrom : -1,
      liveDurationInfinity: live, enableWebVTT: true, enableCEA708Captions: true, renderTextTracksNatively: true
    });
    // Media errors: recover, then recover with the audio codec swapped.  The count resets once
    // playback has run clean for a while, so one bad patch an hour in still gets recovered.
    var mediaErrs = 0, lastMediaErr = 0, netRecovers = 0, pieceSince = false;
    /* Start where it played last time, or at the best picture that fits the screen (1080 lines, and not
       Dolby Vision, which this pipeline can't play), like TiviMate: hls.js would start from a bandwidth
       guess, usually low, and climb.  Automatic quality carries on from there. */
    var chMemo = cur.ch;
    h.on(Hls.Events.MANIFEST_PARSED, function (e, d) {
      var lv = (d && d.levels) || [];
      if (!preview && lv.length > 1) {
        var want = window.PlayMemo && PlayMemo.level ? PlayMemo.level(chMemo) : 0, pick = -1, best = -1;
        lv.forEach(function (l, i) {
          var ht = +l.height || 0, hdr = /^(dvh|dvav)/i.test(l.videoCodec || '');
          if (want && ht === want) pick = i;
          if (!hdr && ht <= 1080 && (best < 0 || ht > (+lv[best].height || 0) || (ht === (+lv[best].height || 0) && (l.bitrate || 0) > (lv[best].bitrate || 0)))) best = i;
        });
        var start = pick >= 0 ? pick : best;
        if (start >= 0) { h.startLevel = start; Log.debug('player', 'HLS starting at ' + (lv[start].height || '?') + 'p' + (pick >= 0 ? ' (as last time)' : '')); }
      }
      media(Caps.bestHlsLevel(lv));
    });
    h.on(Hls.Events.LEVEL_SWITCHED, function (e, d) {
      var l = h.levels && h.levels[d.level];
      if (l && l.height && !preview && window.PlayMemo && PlayMemo.setLevel && st && st.started) PlayMemo.setLevel(chMemo, l.height);
    });
    h.on(Hls.Events.AUDIO_TRACKS_UPDATED, function () { tracks(); });
    // The first piece was read and its tracks are known (like the demuxer's media info): from here, nothing
    // buffered after 8 s is the format, not the connection (issue #65).
    h.on(Hls.Events.FRAG_PARSING_INIT_SEGMENT, function () { if (st) st.gotInfo = true; });
    /* The stream's own rate, from the pieces it sends (size over how long each plays): many providers' playlists
       don't say it (no BANDWIDTH), and Stream info said "0 kbps". */
    var rate = 0;
    h.on(Hls.Events.FRAG_LOADED, function (e, d) {
      var f = d && d.frag, st2 = (f && f.stats) || (d && d.stats), n = (st2 && (st2.total || st2.loaded)) || (d && d.payload && d.payload.byteLength) || 0, dur = f && f.duration;
      if (f && f.type === 'main' && n > 0 && dur > 0.5) { var r = n * 8 / dur; rate = rate ? rate * 0.7 + r * 0.3 : r; }
      if (f && f.type === 'main') pieceSince = true;
    });
    /* A fatal error is acted on just after hls.js's own handler returns: tearing the player down inside it (fail
       destroys hls.js) left hls.js carrying on with its own parts already gone, "Cannot read property 'trigger' of
       null" after a bufferIncompatibleCodecsError (issue #504). */
    function failLater() { var a = arguments; setTimeout(function () { fail.apply(null, a); }, 0); }
    h.on(Hls.Events.ERROR, function (e, d) {
      if (!d.fatal) return;
      if (d.type === Hls.ErrorTypes.MEDIA_ERROR) {
        if (Date.now() - lastMediaErr > 20000) mediaErrs = 0;
        lastMediaErr = Date.now();
        if (mediaErrs < 2) {
          if (mediaErrs++ === 1) h.swapAudioCodec();
          h.recoverMediaError();
          return;
        }
      }
      /* A segment or playlist that kept failing mid-stream: ask hls.js to carry on loading before throwing away what
         is buffered, only once it has played.  Twice, then a reconnect, unless a piece of video came in between: a
         playlist the provider kept refusing (HTTP 509, issue #436) failed every 73 s, so a 30 s count never reached
         two and the channel sat on a dry buffer for an hour, "resuming loading" over and over. */
      if (d.type === Hls.ErrorTypes.NETWORK_ERROR && st && st.started) {
        if (pieceSince) netRecovers = 0;
        pieceSince = false;
        if (netRecovers++ < 2) { Log.warn('player', 'HLS ' + d.details + '; resuming loading'); try { h.startLoad(); } catch (e) {} return; }
      }
      // A response code of 0 is a request the browser blocked (CORS), not the provider failing.
      var code = d.response && d.response.code;
      /* An answer that isn't an HLS playlist (manifestParsingError with HTTP 200: a web page, an error text, a
         TS stream at an .m3u8 address) won't become one on a retry (issue #56): not HLS, on to the next. */
      if (!(st && st.started) && /^(manifestParsingError|levelEmptyError|manifestIncompatibleCodecsError)$/.test(d.details) && !(code >= 400)) {
        if (cur) { cur.bad = cur.bad || {}; cur.bad.hls = 1; }
        return failLater('media', 'not an HLS playlist (' + d.details + (code ? ', HTTP ' + code : '') + ')', false, false, 0);
      }
      failLater(d.type === Hls.ErrorTypes.NETWORK_ERROR ? 'net' : 'media', d.details + (code ? ' (HTTP ' + code + ')' : ''), code === 0, false, code >= 400 ? code : 0);
    });
    h.loadSource(url);
    h.attachMedia(video);
    return {
      name: 'HLS',
      recover: function () { h.recoverMediaError(); },
      info: function () { var l = h.levels && h.levels[h.currentLevel], b = (l && l.bitrate) || rate; return b ? Math.round(b / 1000) + ' kbps' : ''; },
      audio: function () { return (h.audioTracks || []).map(function (t, i) { return { id: i, label: t.name || t.lang || ('Track ' + (i + 1)), lang: t.lang || '', ch: +(t.attrs && t.attrs.CHANNELS || '').split('/')[0] || 0, on: i === h.audioTrack }; }); },
      setAudio: function (i) { h.audioTrack = i; },
      // Video quality (TiviMate's "Video tracks"): the HLS variants, or Automatic.
      setAhead: function (s) { try { h.config.maxBufferLength = s; h.config.maxMaxBufferLength = s * 2; } catch (e) {} },
      levels: function () { return (h.levels || []).map(function (l, i) { return { id: i, label: (l.height ? l.height + 'p' : 'Level ' + (i + 1)) + (l.bitrate ? '  ' + (l.bitrate / 1e6).toFixed(1) + ' Mbps' : ''), on: !h.autoLevelEnabled && i === h.currentLevel }; }); },
      auto: function () { return h.autoLevelEnabled; },
      setLevel: function (i) { h.currentLevel = i; },
      // After a long refill a live stream can sit far behind the edge; go back to it.
      edge: function () { var e = h.liveSyncPosition; if (e && video.currentTime < e - 30) video.currentTime = e; },
      destroy: function () { try { h.destroy(); } catch (e) {} }
    };
  }

  /* ---------- DASH (discussion #79) ----------
     MPEG-DASH channels (.mpd, or Kodi's #KODIPROP manifest_type) play in dash.js, loaded the first time one
     is asked for (about 800 KB: 1 GB TVs don't carry it otherwise).  Every manifest and segment request goes
     through the helper, with the channel's User-Agent and Referer.  A licence from #KODIPROP (plshape.js) is
     given to the browser's EME: ClearKey keys written in the playlist, or a Widevine or PlayReady licence
     server, which this TV may or may not support. */
  var DASH_JS = 'vendor/dash-4.7.4.min.js', dashLoading = null;
  function isDash(url) { return /\.mpd(\?|$)/i.test(url || '') || !!(cur && cur.ch && cur.ch.dash && !cur.timeshift); }
  function dashLoad() {
    if (window.dashjs) return Promise.resolve(window.dashjs);
    if (dashLoading) return dashLoading;
    dashLoading = new Promise(function (ok, no) {
      var sc = document.createElement('script');
      sc.src = DASH_JS;
      sc.onload = function () { if (window.dashjs) ok(window.dashjs); else { dashLoading = null; no(new Error('the DASH player did not start')); } };
      sc.onerror = function () { dashLoading = null; no(new Error('the DASH player could not be loaded')); };
      document.head.appendChild(sc);
    });
    return dashLoading;
  }
  // A ClearKey id or key as dash.js takes it (base64url): written as 32 hex digits, or already in base64 (issue #187).
  // A key or key id as base64url: from hex (a UUID's dashes too), base64 or base64url.
  function keyB64(v) { var h = String(v).replace(/-/g, ''); return /^[0-9a-f]{32}$/i.test(h) ? b64url(h) : String(v).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function b64url(hex) {
    var bin = ''; for (var i = 0; i + 1 < hex.length; i += 2) bin += String.fromCharCode(parseInt(hex.substr(i, 2), 16));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  /* ClearKey keys from text, every way playlists and key servers write them (as OTT Navigator and IPTVnator read
     them): the JWK set a ClearKey server answers, that set in base64, a {"kid": "key"} map, or kid:key pairs; each side
     hex (a UUID too), base64 or base64url.  { kid: key } in base64url, or null. */
  function clearKeysOf(text) {
    var key = String(text || '').trim(), keys = {};
    if (!/^\s*[\{\[]/.test(key) && /^[A-Za-z0-9+/=_-]{40,}$/.test(key) && key.indexOf(':') < 0) { try { var dec = atob(key.replace(/-/g, '+').replace(/_/g, '/')); if (/^\s*\{/.test(dec)) key = dec; } catch (e) {} }
    if (/^\s*\{/.test(key)) {
      try {
        var kj = JSON.parse(key);
        if (Array.isArray(kj.keys)) kj.keys.forEach(function (k) { if (k && k.kid && k.k) keys[keyB64(k.kid)] = keyB64(k.k); });
        else Object.keys(kj).forEach(function (kid) { if (typeof kj[kid] === 'string') keys[keyB64(kid)] = keyB64(kj[kid]); });
      } catch (e) {}
    } else key.split(/[,\s]+/).forEach(function (pair) { var m = /^([0-9A-Za-z+/_=-]{16,48}):([0-9A-Za-z+/_=-]{16,48})$/.exec(pair); if (m) keys[keyB64(m[1])] = keyB64(m[2]); });
    return Object.keys(keys).length ? keys : null;
  }
  // The JWK set the ClearKey CDM takes as its licence, from { kid: key } in base64url.
  function jwkSet(keys) { return JSON.stringify({ keys: Object.keys(keys).map(function (kid) { return { kty: 'oct', kid: kid, k: keys[kid] }; }), type: 'temporary' }); }
  /* Kodi's licence_key: "URL|Header=v&Header2=v|R{SSM}|R" for a licence server; for ClearKey also
     "kid:key,kid:key" in hex, or the JSON a ClearKey server would answer. */
  var DRM_SYS = { widevine: 'com.widevine.alpha', playready: 'com.microsoft.playready', clearkey: 'org.w3.clearkey' };
  /* Kodi's licence template, the third and fourth parts of license_key (Widevine and PlayReady servers that wrap the
     licence).  The request: R{SSM} the challenge as it is, b{SSM} in base64, B{SSM} in base64 made safe for an
     address, D{SSM} as decimal bytes with commas, inside any text around them ("{"challenge":"b{SSM}"}").  Returns
     what to send, or null to send the challenge as dash.js made it (no template, or only R{SSM}). */
  function licBody(tpl, bytes) {
    tpl = String(tpl || '');
    if (!tpl || tpl === 'R{SSM}' || !/\{SSM\}/.test(tpl)) return null;
    var u8 = new Uint8Array(bytes), bin = '';
    for (var i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
    var b64 = btoa(bin), dec = Array.prototype.join.call(u8, ',');
    return tpl.replace(/R\{SSM\}/g, bin).replace(/b\{SSM\}/g, b64).replace(/B\{SSM\}/g, encodeURIComponent(b64)).replace(/D\{SSM\}/g, dec);
  }
  // Bytes from base64 (or base64url), or null.
  function unB64(t) { try { var bin = atob(String(t).trim().replace(/-/g, '+').replace(/_/g, '/')), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; } catch (e) { return null; } }
  // A field anywhere in parsed JSON, by the last name of a path ("license", "data/license", "a.b;c").
  function jsonField(o, path) {
    var name = String(path || '').split(/[\/.;]/).filter(Boolean).pop();
    if (!name || !o || typeof o !== 'object') return null;
    if (Object.prototype.hasOwnProperty.call(o, name)) return o[name];
    for (var k in o) { if (o[k] && typeof o[k] === 'object') { var f = jsonField(o[k], name); if (f != null) return f; } }
    return null;
  }
  /* The licence out of a wrapped answer (the template's fourth part): R or nothing, as it is; B, base64; J<field> or
     JB<field>, a JSON field holding it in base64; BJ<field>, that JSON sent in base64; HB, what follows a header
     block.  Returns the licence bytes, or null to leave the answer as it came. */
  function licUnwrap(spec, bytes) {
    spec = String(spec || '');
    if (!spec || spec === 'R') return null;
    var u8 = new Uint8Array(bytes), text = '';
    for (var i = 0; i < u8.length; i++) text += String.fromCharCode(u8[i]);
    if (spec === 'B') return unB64(text);
    if (spec === 'HB') { var at = text.indexOf('\r\n\r\n'); return at >= 0 ? u8.subarray(at + 4) : null; }
    var m = /^(BJ|JB|J)(.*)$/.exec(spec);
    if (!m) return null;
    try {
      var f = jsonField(JSON.parse(m[1] === 'BJ' ? atob(text.trim()) : text), m[2]);
      return typeof f === 'string' ? unB64(f) : null;
    } catch (e) { return null; }
  }
  // A host's site, its last two labels ("cdn.jio.com" and "tv.jio.com" are one site), for which headers may go where.
  function siteOf(u) { var m = /^https?:\/\/([^\/?#:]+)/i.exec(String(u || '')); return m ? m[1].toLowerCase().split('.').slice(-2).join('.') : ''; }
  /* The DRM settings dash.js needs for a channel's keys: ClearKey keys written in or from a licence server, or
     Widevine with its licence server and headers. */
  function dashProtection(drm, pw) {
    var key = String(drm.key || '').trim(), sys = DRM_SYS[drm.type], out = {}, o = {};
    if (!sys) return null;
    if (drm.type === 'clearkey' && !key) {
      // ClearKey with nothing more: the licence server the stream's manifest names (its dashif:laurl), as Kodi does.
    } else if (drm.type === 'clearkey' && !/^https?:\/\//i.test(key)) {
      var keys = clearKeysOf(key);
      if (!keys) return null;
      o.clearkeys = keys;
    } else {
      var parts = key.split('|'), url = parts[0], hdr = {}, ua = '', ref = null;
      if (!/^https?:\/\//i.test(url)) return null;
      // The request and answer wrappers (Widevine and PlayReady only), used by the licence filters in dashEngine.
      if (drm.type !== 'clearkey' && pw && (parts[2] || parts[3])) pw.licTpl = { body: parts[2] || '', resp: parts[3] || '' };
      (parts[1] || '').split('&').forEach(function (kv) {
        var i = kv.indexOf('='); if (i <= 0) return;
        var k = kv.slice(0, i).trim(), v = kv.slice(i + 1); try { v = decodeURIComponent(v); } catch (e) {}
        if (/^user-agent$/i.test(k)) ua = v; else if (/^referr?er$/i.test(k)) (ref || (ref = {})).Referer = v; else if (/^origin$/i.test(k)) (ref || (ref = {})).Origin = v;
        else if (/^[A-Za-z0-9-]+$/.test(k)) hdr[k] = v;          // Content-Type and the provider's own headers
      });
      // Through the helper: the browser can't send a User-Agent or Referer itself, and the server may not allow CORS.
      // The licence server's own headers go with the helper too (the browser may only send it a Content-Type);
      // the Content-Type stays the browser's, which the helper passes on.
      if (Net.active) {
        var own = {}, ct = {};
        Object.keys(hdr).forEach(function (k) { if (/^content-type$/i.test(k)) ct[k] = hdr[k]; else own[k] = hdr[k]; });
        /* The channel's own headers (X-Forwarded-For, a provider's) go to the licence server too, as on OTT Navigator;
           the licence's own win.  Its cookie and Authorization only when the licence server is on the stream's own
           domain: a login for the stream isn't handed to another company's server. */
        var chH = Object.assign({}, (pw.hdr && pw.hdr.H) || {}), sameSite = siteOf(url) && siteOf(url) === siteOf(pw.url || '');
        if (!sameSite) Object.keys(chH).forEach(function (k) { if (/^(cookie|authorization)$/i.test(k)) delete chH[k]; });
        var h2 = Object.assign({}, ref || pw.hdr || {}), both = Object.assign(chH, own);
        if (Object.keys(both).length) h2.H = both; else delete h2.H;
        o.serverURL = Net.wrap(url, { pl: pw.pl, ua: ua || pw.ua, hdr: h2 });
        hdr = ct;
      } else o.serverURL = url;
      if (Object.keys(hdr).length) o.httpRequestHeaders = hdr;
    }
    /* First choice: a stream that also lists Widevine or PlayReady had the TV pick one of those, with no licence for
       it ("No license server URL specified", issue #185, a ClearKey playlist on webOS 26). */
    o.priority = 0;
    out[sys] = o;
    return out;
  }
  var CK_SCHEME = 'urn:uuid:e2719d58-a985-b3c9-781a-b030af78d30e', CK_W3C = 'urn:uuid:1077efec-c0b2-4d02-ace3-3c1e52e2fb4b', MP4PROT = 'urn:mpeg:dash:mp4protection:2011';
  // Whether a manifest names a key id (cenc:default_KID) on any of its protection entries.
  function hasKid(mpd) {
    var found = false;
    function look(node) {
      if (!node || typeof node !== 'object' || found) return;
      [].concat(node.ContentProtection_asArray || node.ContentProtection || []).forEach(function (c) { if (c && Object.keys(c).some(function (k) { return /default_KID$/i.test(k) && c[k]; })) found = true; });
    }
    (mpd && (mpd.Period_asArray || [].concat(mpd.Period || [])) || []).forEach(function (per) {
      look(per);
      (per.AdaptationSet_asArray || [].concat(per.AdaptationSet || [])).forEach(function (as) { look(as); (as.Representation_asArray || [].concat(as.Representation || [])).forEach(look); });
    });
    return found;
  }
  /* A ClearKey channel whose stream names only Widevine and PlayReady (issue #201: many live channels are written
     so, and their playlist gives a ClearKey licence).  dash.js offers the TV only the systems the stream names, so
     the TV took Widevine, with no licence server ("No license server URL specified!").  Before dash.js looks, each
     protected part of the manifest gets ClearKey added and the others taken out; the key id stays the stream's own
     (cenc:default_KID). */
  function clearKeyOnly(mpd) {
    var fixed = 0;
    function fix(node) {
      var list = node && (node.ContentProtection_asArray || (node.ContentProtection ? [].concat(node.ContentProtection) : null));
      if (!list || !list.length) return;
      var scheme = function (c) { return String(c.schemeIdUri || '').toLowerCase(); };
      var keep = list.filter(function (c) { var s = scheme(c); return s === MP4PROT || s === CK_SCHEME || s === CK_W3C; });
      if (!keep.some(function (c) { return scheme(c) === CK_SCHEME || scheme(c) === CK_W3C; })) keep.push({ schemeIdUri: CK_SCHEME, value: 'ClearKey1.0' });
      if (keep.length === list.length && list.every(function (c, i) { return c === keep[i]; })) return;
      node.ContentProtection_asArray = keep; node.ContentProtection = keep.length === 1 ? keep[0] : keep; fixed++;
    }
    try {
      (mpd && (mpd.Period_asArray || [].concat(mpd.Period || [])) || []).forEach(function (per) {
        (per.AdaptationSet_asArray || [].concat(per.AdaptationSet || [])).forEach(function (as) {
          fix(as);
          var reps = as.Representation_asArray || [].concat(as.Representation || []);
          reps.forEach(fix);
          /* Protection written on each Representation only (issue #452: SIC, from AWS MediaPackage): dash.js 4 reads
             it from the AdaptationSet, so it never asked for a key and the picture waited for one for ever.  The
             first Representation's goes up to its AdaptationSet. */
          var own = as.ContentProtection_asArray || as.ContentProtection, rp = reps[0] && (reps[0].ContentProtection_asArray || reps[0].ContentProtection);
          if (!(own && [].concat(own).length) && rp) { as.ContentProtection_asArray = [].concat(rp); as.ContentProtection = rp; fixed++; }
        });
      });
    } catch (e) { Log.warn('player', 'ClearKey: the stream\'s protection could not be read (' + e.message + ')'); }
    return fixed;
  }
  /* Plays a DASH stream with dash.js, with ClearKey or Widevine when the channel has keys.  Returns the engine's api
     (quality, audio, subtitles) for the player. */
  function dashEngine(url, p, preview, fail, media, tracks) {
    var pw = plWrap(), drm = cur.ch && cur.ch.drm, live = cur.live && !cur.timeshift, dead = false, pl = null, E = null;
    // Keys this channel's key server gave on a plain GET (ckFetch, below): used as written-in keys from then on.
    if (drm && drm.type === 'clearkey' && cur.ckKeys) drm = { type: 'clearkey', key: jwkSet(cur.ckKeys) };
    var ckUrl = drm && drm.type === 'clearkey' && /^https?:\/\//i.test(String(drm.key || '').trim());
    var api = {
      name: 'DASH',
      info: function () { try { var q = pl.getBitrateInfoListFor('video')[pl.getQualityFor('video')]; return q ? Math.round(q.bitrate / 1000) + ' kbps' : ''; } catch (e) { return ''; } },
      audio: function () { try { var cur2 = pl.getCurrentTrackFor('audio'); return (pl.getTracksFor('audio') || []).map(function (t, i) { return { id: i, label: t.lang || ('Track ' + (i + 1)), lang: t.lang || '', ch: 0, on: t === cur2 }; }); } catch (e) { return []; } },
      setAudio: function (i) { try { pl.setCurrentTrack(pl.getTracksFor('audio')[i]); } catch (e) {} },
      levels: function () { try { var q = pl.getQualityFor('video'), auto = pl.getSettings().streaming.abr.autoSwitchBitrate.video; return pl.getBitrateInfoListFor('video').map(function (l, i) { return { id: i, label: (l.height ? l.height + 'p' : 'Level ' + (i + 1)) + (l.bitrate ? '  ' + (l.bitrate / 1e6).toFixed(1) + ' Mbps' : ''), on: !auto && i === q }; }); } catch (e) { return []; } },
      auto: function () { try { return pl.getSettings().streaming.abr.autoSwitchBitrate.video; } catch (e) { return true; } },
      setLevel: function (i) { try { if (i < 0) pl.updateSettings({ streaming: { abr: { autoSwitchBitrate: { video: true } } } }); else { pl.updateSettings({ streaming: { abr: { autoSwitchBitrate: { video: false } } } }); pl.setQualityFor('video', i); } } catch (e) {} },
      setAhead: function (s) { try { if (pl) pl.updateSettings({ streaming: { buffer: { bufferTimeAtTopQuality: s, bufferTimeAtTopQualityLongForm: s } } }); } catch (e) {} },
      destroy: function () { dead = true; if (pl) { try { pl.reset(); } catch (e) {} pl = null; } },
      /* Playing again after a wait: through dash.js, not the video element (NuvioTV found an early video.play() left
         dash.js's live scheduler stuck after its first buffer on webOS and Tizen). */
      play: function () { try { if (pl) return pl.play(); } catch (e) {} return video.play(); }
    };
    pw.url = url;      // the stream's address, for which of its headers may go to the licence server
    var prot = drm ? dashProtection(drm, pw) : null;
    if (drm && !prot) { setTimeout(function () { if (!dead) fail('media', 'the ' + drm.type + ' licence in the playlist could not be read', false, false, 0); }, 0); return api; }
    /* A ClearKey key server that turned the standard request down (or answered something unreadable): asked once more
       with a plain GET, as some IPTV key servers want, its answer read whatever its format; with keys, the channel
       starts again with them.  cb(true) when it does. */
    function ckFetch(cb) {
      var sURL = prot && prot['org.w3.clearkey'] && prot['org.w3.clearkey'].serverURL;
      if (!ckUrl || !sURL || cur.ckTried) return cb(false);
      cur.ckTried = true;
      fetch(sURL, { cache: 'no-store' }).then(function (x) { return x.ok ? x.text() : ''; }).then(function (t) {
        var keys = clearKeysOf(t);
        if (!keys || dead) return cb(false);
        cur.ckKeys = keys;
        Log.info('player', 'ClearKey: the key server answered a plain request; ' + Object.keys(keys).length + ' key(s) used');
        try { if (pl) pl.reset(); } catch (e) {}
        pl = null; prot = dashProtection({ type: 'clearkey', key: jwkSet(keys) }, pw); boot(); cb(true);
      }, function () { cb(false); });
    }
    // dash.js with the licence and the channel's own requests; built again by ckFetch with the keys it got.
    function boot() {
      dashLoad().then(function (dj) {
        if (dead) return;
        E = dj.MediaPlayer.events;
        pl = dj.MediaPlayer().create();
        pl.updateSettings({
          debug: { logLevel: dj.Debug.LOG_LEVEL_NONE },
          streaming: {
            /* Memory-safe TVs (issue #85: a 1 GB TV closed TiviBro on a DASH channel): a smaller cushion, what's
               been played let go of sooner, and no more than 1080p (a 4K level on a TV that can't show it). */
            buffer: { bufferTimeAtTopQuality: p.ahead, bufferTimeAtTopQualityLongForm: p.ahead, bufferToKeep: p.back, stableBufferTime: Math.max(4, Math.min(p.ahead, p.prebuffer * 3, memSafe() ? 8 : 60)), fastSwitchEnabled: false, bufferPruningInterval: memSafe() ? 4 : 10 },
            delay: { liveDelayFragmentCount: live ? Math.round(U.clamp(p.prebuffer / 2 + 2, 3, 6)) : NaN },
            retryAttempts: { MPD: 4, MediaSegment: 6 },
            abr: { limitBitrateByPortal: !!preview || memSafe(), usePixelRatioInLimitBitrateByPortal: false }
          }
        });
        // Every request through the helper (the channel's User-Agent and Referer; CORS).
        pl.extend('RequestModifier', function () { return { modifyRequestHeader: function (x) { return x; }, modifyRequestURL: function (u) { return Net.active ? Net.wrap(u, pw) : u; } }; }, true);
        if (prot) pl.setProtectionData(prot);
        if (ckUrl && prot && prot['org.w3.clearkey'] && prot['org.w3.clearkey'].serverURL) {
          /* The key server's answer read as text, whatever it is: the standard JWK set, that set in base64, a
             {"kid": "key"} map or kid:key pairs (key servers answer all of these), turned into the JWK set dash.js wants. */
          pl.registerLicenseRequestFilter(function (q) { q.responseType = 'text'; return Promise.resolve(); });
          pl.registerLicenseResponseFilter(function (res) {
            var t = res.data; if (t && typeof t !== 'string') { try { t = typeof TextDecoder !== 'undefined' ? new TextDecoder().decode(t) : String.fromCharCode.apply(null, new Uint8Array(t)); } catch (e) { t = ''; } }
            var keys = clearKeysOf(t);
            res.data = keys ? JSON.parse(jwkSet(keys)) : null;
            return Promise.resolve();
          });
        }
        // A licence server that wants the challenge wrapped, and answers the licence wrapped (Kodi's template).
        var tpl = drm && drm.type !== 'clearkey' && pw.licTpl;
        if (tpl && (tpl.body || tpl.resp)) {
          pl.registerLicenseRequestFilter(function (q) { var b = q.data && licBody(tpl.body, q.data); if (b != null) q.data = b; return Promise.resolve(); });
          pl.registerLicenseResponseFilter(function (res) { var l = res.data && typeof res.data !== 'string' && licUnwrap(tpl.resp, res.data); if (l) res.data = l.buffer.slice(l.byteOffset, l.byteOffset + l.byteLength); return Promise.resolve(); });
        }
        var ckSaid = false;
        if (drm && drm.type === 'clearkey') pl.on(E.MANIFEST_LOADED, function (e) {
          if (clearKeyOnly(e && e.data) && !ckSaid) { ckSaid = true; Log.info('player', 'ClearKey: the stream names other protection; ClearKey from the playlist is used'); }
          /* The key id is in the manifest: the session starts from it, and the segments' own "encrypted" events (their
             Widevine or PlayReady boxes) are left alone.  On LG and Samsung those made dash.js try another system
             mid-stream (NuvioTV's finding).  Without a key id in the manifest the events are still needed, and with a key
             server too: there they drive the second try with a plain GET (ckFetch). */
          if (!ckUrl && hasKid(e && e.data)) { try { pl.updateSettings({ streaming: { protection: { ignoreEmeEncryptedEvent: true } } }); } catch (x) {} }
        });
        pl.on(E.ERROR, function (ev) {
          if (dead) return;
          var er = ev && ev.error || {}, code = +er.code || 0, msg = er.message || 'DASH error';
          var drmErr = code >= 100 && code < 120 || /key|licen|drm|protect|mediakey/i.test(msg);
          if (drmErr) return ckFetch(function (again) { if (!again && !dead) fail('media', 'the ' + (drm ? drm.type : 'DRM') + ' licence was not accepted (' + msg + ')', false, false, 0); });
          /* The answer's status from dash.js's own request (its "<link> is not available" carries no number), else a
             three-digit number in the words with links taken out: the helper's 127.0.0.1 in the link was read as
             "error 127" for a provider answering 403 (issue #594). */
          var resp = er.data && er.data.response, http = resp && +resp.status >= 100 ? +resp.status : +((/\b([1-5]\d\d)\b/.exec(msg.replace(/\S+:\/\/\S+/g, ' ')) || [])[1] || 0);
          fail(code >= 10 && code < 40 ? 'net' : 'media', msg, false, false, http);
        });
        pl.on(E.STREAM_INITIALIZED, function () { if (st) st.gotInfo = true; tracks(); });
        pl.initialize(video, Net.active ? Net.wrap(url, pw) : url, true);
      }, function (e) { if (!dead) fail('media', e.message, false, false, 0); });
    }
    boot();
    return api;
  }

  /* Plays an MPEG-TS stream with mpegts.js: its buffer for live or not, the tracks the stream really has, the relay,
     and the errors it can recover from.  Returns the engine's api for the player. */
  function tsEngine(url, p, preview, fail, media) {
    var live = cur.live || !!cur.timeshift;
    url = Net.wrap(url, plWrap());
    /* Audio-only (radio) or video-only channels: mpegts waits for the missing track for ever, and the picture
       never started until a fallback 8 to 15 s later.  The tracks the stream really has (its media info) go
       into a new player at once (cur.tsTracks), kept for this channel's reconnects. */
    var tr = cur.tsTracks || { a: true, v: true };
    /* Live: start dispatching data almost at once.  mpegts holds the first bytes until its stash fills (up to
       1.5 MB with the bigger buffer settings, seconds of a low-bitrate channel) and sizes it from the speed
       after the first half second anyway; the app's own prebuffer is what keeps the cushion. */
    var m = mpegts.createPlayer({ type: 'mpegts', isLive: live, url: url, hasAudio: tr.a, hasVideo: tr.v }, {
      enableWorker: workerOk, enableStashBuffer: true, stashInitialSize: (live ? Math.min(p.stash, 64) : p.stash) * 1024,
      /* A movie or episode (through the converter, a Plex or My media file): read about two minutes ahead, then wait
         until 30 s are left.  Without it mpegts read until the TV's picture buffer was full, stopped, and never went
         on (its own resume is only for lazyLoad), so the movie ran dry about every five minutes. */
      lazyLoad: !live, lazyLoadMaxDuration: Math.max(45, Math.min(p.ahead || 120, 120)), lazyLoadRecoverDuration: 30,
      deferLoadAfterSourceOpen: false, seekType: 'range',
      autoCleanupSourceBuffer: true, autoCleanupMaxBackwardDuration: backKeep(p).max, autoCleanupMinBackwardDuration: backKeep(p).min,
      liveBufferLatencyChasing: p.chase, liveBufferLatencyMaxLatency: p.chase ? 3 : 60, liveBufferLatencyMinRemain: p.chase ? 0.8 : 3,
      fixAudioTimestampGap: true, reuseRedirectedURL: true
    });
    var gotData = false;
    m.on(mpegts.Events.MEDIA_INFO, function (mi) {
      gotData = true; if (st) st.gotInfo = true; if (mi && mi.mimeType) { cur.tsMime = (/codecs="?([^"]+)/.exec(mi.mimeType) || [])[1] || ''; Log.debug('player', 'Stream codecs: ' + mi.mimeType); }
      var has = { a: !!(mi && mi.hasAudio !== false), v: !!(mi && mi.hasVideo !== false) };
      if (mi && (has.a || has.v) && (has.a !== tr.a || has.v !== tr.v) && !cur.tsTracks) {
        cur.tsTracks = has;
        Log.info('player', 'This stream has ' + (has.v ? 'no sound' : 'no picture') + ': playing what it has');
        return fail('net', 'tracks', false, true);
      }
      if (baselineSwitch(cur.tsMime)) return;
      media(Caps.fromMpegts(mi));
    });
    /* The demuxer's own errors and its stream ending are handled a moment later, not inside its event: handling them
       tears this player down (a reconnect), and destroying mpegts.js from inside its own error event, mid-read, is
       when a 2 GB TV closed TiviBro on a 4K channel three times in an evening (issue #168, each right after
       "UnrecoverableEarlyEof"; a reconnect from the freeze watchdog, outside its events, never did). */
    m.on(mpegts.Events.ERROR, function (type, detail, info) { setTimeout(function () { tsError(type, detail, info); }, 0); });
    function tsError(type, detail, info) {
      // Only a fetch the browser refused outright ("Exception": CORS, TLS) says the host needs the
      // TV player.  An HTTP error before data is usually the provider's connection limit while
      // the last channel hangs up, and a reconnect a moment later fixes it.
      var net = type === mpegts.ErrorTypes.NETWORK_ERROR;
      if (!net && /SourceBuffer/.test(String(detail) + ' ' + (info && info.msg || '')) && cur.media && (cur.media.audio || []).indexOf('mp3') >= 0) mp3Native(true);
      fail(net ? 'net' : 'media', detail + (info && info.code ? ' (HTTP ' + info.code + ')' : '') + (info && info.msg ? ' (' + info.msg + ')' : ''), !gotData && net && detail === 'Exception', false, !gotData && info && info.code >= 400 ? info.code : 0);
    }
    // Live TS that "completes" means the server hung up.  Reconnect right away (just outside the event, as above).
    if (live) m.on(mpegts.Events.LOADING_COMPLETE, function () { setTimeout(function () { fail('net', 'server closed stream', false, true); }, 0); });
    // Closed captions: the caption SEIs the patched demuxer hands over (vendor/PATCHES.md).
    // Lined up with the picture's timeline (captions.js feedAt): a jump in the stream's clock left them unseen until a reconnect.
    m.on(mpegts.Events.PES_PRIVATE_DATA_ARRIVED, function (d) {
      if (!d || d.pid !== -608 || !ccDec) return;
      var b = video && video.buffered, end = b && b.length ? b.end(b.length - 1) * 1000 : null, n = ccDec.realigned || 0;
      /* A movie or episode is lined up once, at its start: its clock doesn't jump, and reading it in turns (lazyLoad)
         made the check fire at every turn, starting the captions over each time. */
      if (!live && n > 0) ccDec.feed(d.data, d.pts - ccDec.shift);
      else ccDec.feedAt(d.data, d.pts, end);
      // Said once a minute at most: a channel whose clock jumps all the time filled the log with it (issue #112).
      if ((ccDec.realigned || 0) > n) { var now = Date.now(); if (!ccDec.saidAt || now - ccDec.saidAt > 60000) { Log.info('player', 'Captions lined up with the picture again after a jump in the stream\'s clock' + (ccDec.saidAt ? ' (' + (ccDec.realigned - (ccDec.saidN || 0)) + ' times in the last minute)' : '')); ccDec.saidAt = now; ccDec.saidN = ccDec.realigned; } }
    });
    m.attachMediaElement(video);
    m.load();
    return {
      name: 'TS',
      /* Each track's own buffered ranges near the playhead, as text ("video 12.0-15.1 16.0-20.2, audio 12.0-20.2"),
         for the log at a hop: which track has the hole (issue #346).  '' when mpegts keeps them out of reach. */
      ranges: function (t) {
        try {
          var c = [m, m._player_engine, m._player].map(function (x) { return x && (x._mse_controller || x._msectl); }).filter(Boolean)[0], sb = c && c._sourceBuffers, out = [];
          ['video', 'audio'].forEach(function (k) {
            var b = sb && sb[k] && sb[k].buffered, r = [];
            if (!b) return;
            for (var i = 0; i < b.length; i++) if (b.end(i) > t - 1 && b.start(i) < t + 12) r.push(b.start(i).toFixed(2) + '-' + b.end(i).toFixed(2));
            out.push(k + ' ' + (r.join(' ') || 'none'));
          });
          return out.join(', ');
        } catch (e) { return ''; }
      },
      recover: function () {
        // Jump to near the live edge of what we have; mpegts has no decoder reset of its own.
        var b = video.buffered;
        if (b.length) { var end = b.end(b.length - 1); if (end - video.currentTime > 1.5) video.currentTime = end - 1; }
      },
      info: function () { var s = m.statisticsInfo; return s && s.speed ? Math.round(s.speed * 8) + ' kbps' : ''; },
      /* Stop reading from the provider but keep what is buffered (issue #76).  mpegts reads a live stream as fast as it
         comes, with no limit ahead (its own limit, lazyLoad, is only for files).  A "channel" that is really a file
         sent faster than real time (a "no event streaming" placeholder) put minutes of 1080p in memory within
         seconds, and a TV with 1 GB closed TiviBro.  This is the pause mpegts uses for lazyLoad (internal in 1.8:
         the player engine's _onRequestPauseTransmuxer, on the page or in its worker); it closes the connection. */
      hold: function () {
        var e = m._player_engine;
        if (!e || typeof e._onRequestPauseTransmuxer !== 'function') return false;
        try { e._onRequestPauseTransmuxer(); return true; } catch (x) { Log.debug('player', 'MPEG-TS hold: ' + x.message); return false; }
      },
      /* Reading again after mpegts stopped because the TV's picture buffer was full (mpegts 1.8 only goes on by
         itself after its own lazyLoad pause).  Through its loading controller, so both pauses end the same way. */
      resume: function () {
        var e = m._player_engine, lc = e && e._loading_controller;
        try {
          // Only when it is paused (true): at the end of a movie the buffer stops growing too.
          if (lc && lc._paused && typeof lc.resumeTransmuxer === 'function') { lc.resumeTransmuxer(); return true; }
        } catch (x) { Log.debug('player', 'MPEG-TS resume: ' + x.message); }
        return false;
      },
      /* Every step on its own (issue #70): one try for all four left the player half alive when unload threw (a
         sound or picture buffer the browser had already dropped).  Its stream kept loading from the provider
         after the channel changed, a second connection, and each piece it read threw an error.  Letting go of
         the picture first (detach) means destroy's own unload has nothing left to trip on. */
      destroy: function () {
        try { m.pause(); } catch (e) {}
        var fine = true;
        try { m.unload(); } catch (e) { fine = false; Log.debug('player', 'MPEG-TS player unload: ' + e.message); }
        try { m.detachMediaElement(); } catch (e) { fine = false; Log.debug('player', 'MPEG-TS player detach: ' + e.message); }
        try { m.destroy(); } catch (e) { Log.warn('player', 'MPEG-TS player did not close' + (fine ? '' : ' after an error') + ': ' + e.message); }
      }
    };
  }

  /* Live channels demux on the page itself, not in a worker.  Measured on an LG C2 (2 GB) on one 720p channel
     for three minutes each: in a worker, the video data piled up in the worker's memory until it was cleaned
     up now and then, so TiviBro grew from 190 to 380 MB and back (HLS) or 136 to 203 MB (TS); on the page it
     stayed flat at 160 to 180 MB (HLS) and 145 to 153 MB (TS), with no dropped frames or stalls.  A segment's
     demux is a few milliseconds of the page's time. */
  var workerOk = false;

  /* MP3 sound on the built-in player (issue #121): a TV whose browser says it plays MP3 there, and then drops the
     sound buffer ("SourceBuffer has been removed", "reached the limit of SourceBuffer objects").  Each MP3 channel
     failed once before the TV player played it.  Remembered for this TV: MP3 channels go to the TV player at once. */
  var MP3_KEY = 'tivibro.mp3Native';
  function mp3Native(set) {
    if (set) {
      try { if (!localStorage.getItem(MP3_KEY)) Log.info('player', 'MP3 sound failed on the built-in player; MP3 channels use the TV player on this TV from now on'); localStorage.setItem(MP3_KEY, '1'); } catch (e) {}
      return true;
    }
    try { return localStorage.getItem(MP3_KEY) === '1'; } catch (e) { return false; }
  }

  /* Settings > Playback > The box's player, for BoxPlayer.kt, and the channel's audio sync (ms, sound later when
     positive): rate 'off' | 'play' | 'stay', wait (seconds after a
     frame-rate switch), decoder 'hw' | 'sw', tunnel, pass (surround to the receiver), stereo (decoded surround as stereo), buffer 'small' | 'normal' | 'large'. */
  function boxOpts() {
    var s = Store.settings;
    return { sync: window.AvSync ? +AvSync.wanted() || 0 : 0, rate: s.boxRate || (s.boxMatchRate ? 'play' : 'off'), wait: +s.boxRateWait || 0, double: s.boxRateDouble !== false, decoder: s.boxDecoder || 'hw', tunnel: !!s.boxTunnel, pass: s.boxPass !== false, stereo: s.boxStereo !== false, buffer: s.boxBuffer || 'normal' };
  }
  /* A protected channel (DRM or ClearKey from the playlist): the converter reads the stream itself, can't unlock it,
     and the provider often refuses it outright (issue #540: Dialogue boost moved a ClearKey DASH channel that played
     to the converter, which got 403 and nothing played).  It plays as it is, its sound unchanged. */
  function sealed() { return !!(cur && cur.ch && cur.ch.drm); }
  /* The box's own player can't play any of this channel's sounds (boxvideo.js): a Shield has no AC-3 decoder, so
     with dialogue boost on (the sound decoded on the box) or surround to the receiver off, Dolby Digital went silent.
     A live channel goes through the converter once (AAC on a box, convert.js noAc3). */
  function boxSound(codec, channels) {
    var my = token;
    if (!cur || !cur.live || cur.timeshift || cur.convTried || sealed() || !window.Convert || !Convert.on()) {
      if (cur && !cur.warned) { cur.warned = true; notice(window.Convert ? Convert.noSound(Caps.unplayable(codec, channels) || String(codec).toUpperCase()) : 'No sound'); }
      return;
    }
    cur.convTried = true;
    Log.info('player', 'The box can\'t play this channel\'s ' + codec + ' sound as it is set up: through the audio converter');
    cur.media = merge(cur.media, { audio: [codec], channels: channels });
    /* The converter does the boost then, as on webOS (stereo AAC), and the box plays that as it is: the box's own
       effects on the converter's 5.1 AAC failed to decode on the Shield ("playback stalled"). */
    Convert.planLive(liveSrc(), codec, channels, 0).then(function (pl) { livePlan(pl, my, codec); });
  }
  /* The browser refused a live channel's sound type before the first frame ("The type provided ('audio/mp4;
     codecs=ac-3') is unsupported"): an Android box's WebView has no Dolby Digital, and with audio sync set it is
     the WebView that plays (seen on a Shield: the channel went to the TV player and the sound couldn't be moved).
     Android only: the converter makes AAC and this engine plays it, the sound movable.  true when it's asked. */
  var REFUSED = { 'ac-3': 'ac3', 'ec-3': 'eac3', dtsc: 'dts', 'dts': 'dts', mlpa: 'truehd' };
  function soundRefused(detail, my) {
    var m = /codecs=["']?([a-z0-9.-]+)/i.exec(String(detail && detail.message ? detail.message : detail || '')), codec = m && REFUSED[m[1].toLowerCase()];
    if (!codec || !(typeof Platform !== 'undefined' && Platform.android) || !cur || !cur.live || cur.timeshift || sealed() || !window.Convert || !Convert.on()) return false;
    // Already asked (the stream's details came first, media above): this engine waits for the converter's answer.
    if (cur.convTried) return !!cur.convAsking;
    cur.convTried = true; cur.convAsking = true;
    Log.info('player', 'This box\'s browser can\'t play the channel\'s ' + codec + ' sound: through the audio converter');
    Convert.planLive(liveSrc(), codec, 6, 0).then(function (pl) { livePlan(pl, my, codec); });
    return true;
  }
  /* Plays a stream on the TV's own player (the video element): through the helper for HTTPS, headers or a converted
     movie, with its subtitle files as tracks.  Returns the engine's api for the player. */
  function nativeEngine(url, tracks, conv) {
    // HTTPS on the TV's own player can fail on self-signed or unusual certificates, which IPTV
    // panels often have.  The helper accepts them and passes Range requests through for seeking.
    // A conversion link (conv) is the helper's already; its subtitles come from the movie itself.
    var play = url, pw = plWrap(), ua = pw.ua || (Net.uaFor ? Net.uaFor(pw.pl) : Net.ua);
    if (conv) { url = conv.src; if ((/^https:/i.test(url) || ua || pw.hdr) && Net.active) url = Net.wrap(url, pw); }
    else if ((/^https:/i.test(url) || ua || pw.hdr) && Net.active && !(cur.live && Net.busy)) { url = Net.wrap(url, pw); play = url; Log.info('player', 'TV player using the helper' + (ua ? ' (custom User-Agent)' : pw.hdr ? ' (the channel\'s own Referer)' : ' for HTTPS')); }
    // On a box with its own player on (boxvideo.js): the box plays it, behind this element.
    var onBox = typeof BoxVideo !== 'undefined' && BoxVideo.on();
    /* A live channel with dialogue boost (or night mode, even volume) on a box: the converter's boost from the start,
       as the built-in demuxer's media callback asks it on a TV (liveBoost); the box's own effects only if it can't. */
    if (onBox && !conv && cur.live && liveBoost(token)) { cur.boxWait = true; return; }
    function loadNative(resolved) {
      if (onBox) return BoxVideo.attach(video, conv ? play : resolved, { ua: ua, live: !!cur.live, tracks: tracks, unplayable: conv ? null : boxSound,
        /* Live pause's buffer: where it was left.  A movie resumed or opened again after a long pause: the box's player
           starts there (it started at 0 and was moved after, so the first second or two of the film flashed by). */
        start: cur.tshift && cur.tsFrom >= 0 ? cur.tsFrom : !cur.live && !conv && cur.startAt > 0 ? cur.startAt : 0,
        fx: window.Dialog && !(conv && conv.fx) ? Dialog.fx() : null, lang: Store.settings.audioLang || '', box: boxOpts(), fileSubs: !!reader });
      video.src = conv ? play : resolved; video.load();
    }
    // Resolve the provider entry URL once. Both playback and subtitle ranges use
    // the same resulting session URL; opening the entry separately can evict video.
    // MKV and MP4 files carry subtitles the TV's player doesn't show: their reader finds them.
    var subs = null, reader = null;
    // The file's own name when the link doesn't say (a Dropbox or Google Drive episode: St Denis Medical's
    // subtitles inside its MKV never showed, since the link has no ".mkv" and episodes carried no ext).
    var item = cur.meta && cur.meta.item || {}, container = item.ext || item.container_extension || ((/\.([a-z0-9]{2,4})$/i.exec(String(item.file || '')) || [])[1] || '').toLowerCase();
    if (!cur.live && (/\.mkv(\?|#|$)/i.test(url) || /^mkv$/i.test(container)) && typeof MkvSubs !== 'undefined') reader = MkvSubs;
    else if (!cur.live && typeof Mp4Subs !== 'undefined' && Mp4Subs.isMp4(url, container)) reader = Mp4Subs;
    // On a box too: the subtitle lines are drawn by the page (subs.js) on the box player's clock.
    if (reader) subs = reader.extract(url, video, loadNative, container);
    else loadNative(play);
    var at0 = video.audioTracks, onAdd = at0 && at0.addEventListener ? U.debounce(tracks, 300) : null;
    if (onAdd) at0.addEventListener('addtrack', onAdd);
    return { name: 'Native', recover: function () {}, info: function () { return ''; },
      // Abort reads at the old position and replay cached cues while extraction
      // waits for the seek to finish and the playback buffer to refill.
      reanchor: function () { if (subs) { subs.cancel(); subs = reader ? reader.extract(url, video, null, container) : null; } },
      destroy: function () { if (subs) subs.cancel(); if (onAdd) { onAdd.cancel(); at0.removeEventListener('addtrack', onAdd); } if (onBox) BoxVideo.detach(); },
      audio: function () {
        var at = video.audioTracks, out = [];
        if (at) for (var i = 0; i < at.length; i++) out.push({ id: i, label: at[i].label || at[i].language || ('Track ' + (i + 1)), lang: at[i].language || '', kind: at[i].kind || '', on: at[i].enabled });
        return out;
      },
      setAudio: function (i) { var at = video.audioTracks; if (at) for (var j = 0; j < at.length; j++) at[j].enabled = j === i; } };
  }

  /* ---------- holding the last picture while a live channel reconnects ----------
     A reconnect tears the player down, which left a black screen and "Tuning" for a few seconds.  The
     last frame is copied to a canvas over the video and stays until the picture is back, with a small
     "Reconnecting" in the corner instead.  Only when the frame can really be read: video the TV draws on
     its own plane, or from another site, can't be copied, and then it is the black screen as before. */
  var holdEl = null, holding = false;
  /* Keeps the last picture of a live channel on a canvas while it reconnects or changes, so the screen doesn't go
     black. */
  function holdFrame() {
    if (!video || !cur || !cur.live || cur.timeshift || !video.videoWidth || video.readyState < 2 || Store.settings.holdFrame === false) return false;
    try {
      if (!holdEl) { holdEl = document.createElement('canvas'); holdEl.className = 'vid-hold'; video.parentNode.insertBefore(holdEl, video.nextSibling); }
      var sc = Math.min(1, 960 / video.videoWidth), w = Math.max(2, Math.round(video.videoWidth * sc)), h = Math.max(2, Math.round(video.videoHeight * sc));
      holdEl.width = w; holdEl.height = h;
      var g = holdEl.getContext('2d');
      g.drawImage(video, 0, 0, w, h);
      // A picture the TV keeps on its own plane draws as black: then there is nothing to hold.
      var d = g.getImageData(0, 0, w, h).data, lit = 0, step = Math.max(4, Math.floor(d.length / 4 / 400)) * 4;
      for (var i = 0; i < d.length; i += step) if (d[i] + d[i + 1] + d[i + 2] > 48) { lit++; if (lit > 8) break; }
      if (lit <= 8) return false;
      holdEl.style.objectFit = video.style.objectFit || 'contain';
      holdEl.style.transform = video.style.transform || '';
      holdEl.classList.add('on');
      if (video.parentNode.classList) video.parentNode.classList.add('holding');
      holding = true;
      return true;
    } catch (e) { return false; }
  }
  function releaseFrame() {
    if (!holding) return;
    holding = false;
    if (holdEl) holdEl.classList.remove('on');
    if (video && video.parentNode && video.parentNode.classList) video.parentNode.classList.remove('holding');
  }

  /* ---------- closed captions ----------
     CEA-608 captions in the video (US channels).  The built-in demuxer: decoded by Captions
     (captions.js) and drawn here over the picture.  The HLS engine: hls.js makes a "captions" text
     track that the TV draws; this shows or hides it.  The TV player: not possible from an app.  The box's own player on Android: its lines (boxvideo.js cc), drawn here.
     Shown only fullscreen, when Settings > Audio and subtitles > Closed captions (or the quick menu) is on. */
  var ccDec = null, ccEl = null, ccLast = '', ccStarted = 0;
  var CC_SIZE = { s: 0.040, m: 0.048, l: 0.060 };
  function ccOn() { return !!Store.settings.cc; }
  function ccTracks() { var t = video && video.textTracks, out = []; for (var i = 0; t && i < t.length; i++) if (t[i].kind === 'captions') out.push(t[i]); return out; }
  /* Shows or hides closed captions full screen: hls.js's own captions track, or the CEA-608 lines drawn by TiviBro
     for the other engines. */
  function ccDraw() {
    if (!video) return;
    var stage = video.parentNode, full = stage && stage.classList && stage.classList.contains('full'), kind = st && st.kind;
    var want = ccOn() && full && st && st.started;
    // hls.js: its own captions track.
    ccTracks().forEach(function (t, i) { var m = want && kind === 'hls' && i === 0 ? 'showing' : 'hidden'; if (t.mode !== m) t.mode = m; });
    var box = typeof BoxVideo !== 'undefined' && BoxVideo.attached;
    // The box's own player decodes them itself (boxvideo.js cc); the built-in demuxer's through Captions.
    var lines = !want ? null : box ? BoxVideo.cc() : kind === 'ts' && ccDec ? ccDec.screenAt(video.currentTime * 1000) : null;
    var key = lines ? lines.key + '|' + (Store.settings.ccSize || 'm') : '';
    if (key === ccLast) return;
    ccLast = key;
    if (!ccEl) { ccEl = document.createElement('div'); ccEl.className = 'cc'; }
    if (ccEl.parentNode !== stage && stage) stage.appendChild(ccEl);
    ccEl.innerHTML = '';
    if (!lines || !lines.lines.length) { ccEl.style.display = 'none'; return; }
    ccEl.style.display = '';
    ccEl.style.fontSize = Math.round((stage.clientHeight || 1080) * (CC_SIZE[Store.settings.ccSize] || CC_SIZE.m)) + 'px';
    lines.lines.forEach(function (l) {
      var d = document.createElement('div'), sp = document.createElement('span');
      d.className = 'cc-line';
      d.style.top = (10 + (l.row - 1) * 80 / 15) + '%';
      d.style.left = (10 + l.col * 80 / 32) + '%';
      sp.textContent = l.text;
      d.appendChild(sp); ccEl.appendChild(d);
    });
  }
  setInterval(function () { try { ccDraw(); } catch (e) {} if (ccDec && video && st && st.started) ccDec.trim(video.currentTime * 1000 - 5000); }, 200);
  // What the quick menu says: on or off, and whether this channel sends any.
  function ccState() {
    var kind = st && st.kind, box = typeof BoxVideo !== 'undefined' && BoxVideo.attached;
    var found = box ? BoxVideo.ccSeen : kind === 'ts' ? !!(ccDec && ccDec.seen) : kind === 'hls' ? ccTracks().length > 0 : false;
    return { on: ccOn(), engine: kind || '', found: found, possible: box || kind === 'ts' || kind === 'hls', waited: ccStarted && Date.now() - ccStarted > 12000 };
  }

  /* ---------- lifecycle ---------- */
  function teardown() {
    clearInterval(wd); wd = 0;
    if (video) video._tbOffset = 0;
    clearInterval(fastWd); fastWd = 0;
    if (eng) { eng.destroy(); eng = null; }
    if (video) {
      video.pause();
      video.removeAttribute('src');
      try { video.load(); } catch (e) {}       // releases the hardware decoder on webOS
    }
  }

  function state(s, msg) {
    if (s === 'playing' || s === 'error' || s === 'idle' || s === 'ended') releaseFrame();
    if (s === 'playing') applyVolume();      // the channel's own volume, once its video (or the box's player) plays
    if (st) st.state = s; if (lastStats) lastStats.state = s;
    // A channel whose details never came (the TV's player): dialogue boost once it plays.
    if (s === 'playing') liveBoost(token);
    emit('state', s, msg);
  }
  function notice(msg) { emit('notice', msg); }
  /* The converter's notes ("Dialogue boost: the sound goes through the audio converter", "Converting DTS audio for
     this TV"): Settings > Notifications > Sound converter notes says each time, once a session (each note once
     until TiviBro restarts) or never.  The note for sound that can't play at all is not one of these. */
  var convSaid = {};
  function convSay(msg) {
    var how = (typeof Store !== 'undefined' && Store.settings && Store.settings.convNotice) || 'session';
    if (how === 'off') return;
    if (how !== 'always') { if (convSaid[msg]) return; convSaid[msg] = true; }
    notice(msg);
  }
  // A note about the channel or video itself ("Back on air", "Skipped 20 seconds…"): off in Settings > Notifications.
  function playSay(msg) { if (typeof Store !== 'undefined' && Store.settings && Store.settings.playNotice === false) return; notice(msg); }
  function isFile() { return cur && !cur.live && !cur.timeshift; }
  function hdrPolicy() { return Store.settings.hdrRoute || 'auto'; }

  /* Starts (or starts again) what cur holds: picks the engine (TV player, hls.js, mpegts, DASH or the box's player),
     sets up its events, and arms the start timeout.  A reconnect comes back here with the same token. */
  function start(myToken) {
    if (myToken !== token || !cur) return;
    clearTimeout(cur.timer);
    teardown();
    if (cur.urlFn) { cur.url = cur.urlFn(); cur.pos = 0; }  // catch-up: every reconnect resumes where playback got to
    var url = cur.url, p = cur.p, conv = cur.conv;
    var kind = cur.forceKind || (cur.forceNative ? 'native' : pickEngine(url));
    /* The helper busy (issues #209, #229): its port takes the connection and answers nothing.  A live channel through
       it waited 17 s a try before the TV's player got it, and converted sound can't come from it.  Meanwhile a channel
       with an address of its own plays on the TV's player, straight from the provider, as it is. */
    if (cur.live && !cur.timeshift && Net.busy) {
      if (conv) { Log.warn('player', 'The network helper is busy: this channel plays without its sound converted'); cur.conv = conv = null; cur.convTried = true; }
      if (kind !== 'native' && !ownHelper(url)) { Log.info('player', 'The network helper is busy: the TV\'s player plays this channel directly'); kind = 'native'; }
    }
    /* Dialogue boost (or night mode, even volume) on a live channel: straight through the converter when it's known
       to be ready, not first as it is and then again converted, which made every zap wait for two starts
       (ValoniMahoni on PR #329).  A provider whose channels the converter couldn't read this way (an HLS-only portal
       refusing the TS address, issue #228) goes the old way: as it is first, its address learnt from the stream. */
    if (!conv && cur.live && !cur.timeshift && !cur.convTried && kind !== 'dash' && !(cur.ch && cur.ch.drm) && !Net.busy && !(memSafe() && convStalled()) &&
        window.Convert && Convert.boostNow && Convert.on() && dialogFx() && !boostDirectNo[hostOf(cur.origUrl || url)]) {
      var bn = Convert.boostNow(/^[^?#]*\.m3u8/i.test(url) ? url : (cur.origUrl || url));
      if (bn) { cur.convTried = true; cur.boostDirect = true; useConv(bn.conv, bn.notice); conv = cur.conv; }
    }
    /* The converter's key goes with the helper that made it.  One webOS started again cleared it (convert.js), and the
       channel started again with no key: the helper answered 403 to every try until another channel was picked
       (issue #226, Hitesh: back in TiviBro, the last channel played a few seconds, then 403 for minutes).  The new
       helper's key first; without one, the channel plays with its sound as it is. */
    if (conv && !Convert.key) {
      Convert.ensureKey().then(function () { if (!Convert.key) throw new Error('no key'); if (myToken === token && cur) start(myToken); }).then(null, function (e) {
        if (myToken !== token || !cur) return;
        Log.warn('player', 'No converter key from the network helper (' + (e && e.message || e) + '): this channel plays without its sound converted');
        cur.conv = null; cur.convTried = true; start(myToken);
      });
      return;
    }
    if (conv) {
      // A converted movie starts where it should be (resume, reconnect, seek): the stream begins there.
      /* Not from the first few seconds: the TV's player can either count from the seek or show the movie's own times,
         and from 3 s the two can't be told apart (tick), so the clock and subtitles stayed 3 s ahead (St. Denis
         Medical on an onn 4K: dialogue boost took over 3 s in).  From the start instead. */
      if (cur.startAt) { conv.t = cur.startAt > 5 ? cur.startAt : 0; cur.startAt = 0; }
      conv.base = conv.t || 0; conv.checked = false;
      url = Convert.link(conv);
      // On a box with its own player on, the box plays the converted stream too (its AC-3 to the receiver).
      kind = conv.fmt === 'ts' && window.mpegts && mse() && Caps.probe().mse.ac3 && !(typeof BoxVideo !== 'undefined' && BoxVideo.on()) ? 'ts' : 'native';
    }
    // Known codecs up front (a movie's details): route before anything loads.
    if (!conv && !cur.forceKind && !cur.forceNative && kind !== 'native' && cur.media && !cur.routed) {
      var r0 = Caps.route(cur.media, hdrPolicy());
      if (r0.engine === 'native') { cur.routed = true; cur.routeWhy = r0.reason; Log.info('player', r0.reason); useEngine('native'); kind = 'native'; }
    }
    cur.syncWhy = kind === 'native' && syncing() ? whyNative(url) : '';
    if (cur.syncWhy) Log.info('player', 'Audio sync can\'t move the sound here: ' + cur.syncWhy);
    Log.state('player', 'playing ' + (cur.ch && cur.ch.n ? '"' + cur.ch.n + '"' : 'a video') + ' with the ' + kind + ' engine');
    Log.info('player', 'Start ' + (cur.ch && cur.ch.n ? '"' + cur.ch.n + '" ' : '') + 'with ' + kind + ' engine' + (kind !== 'native' && Net.active ? ' via helper' : '') + ', profile ' + p.label + ' (prebuffer ' + p.prebuffer + 's)' + (cur.retries ? ', attempt ' + (cur.retries + 1) : '') + (cur.startAt ? ', from ' + Math.round(cur.startAt) + 's' : '') + (conv ? ', sound converted from ' + Math.round(conv.t) + 's' : '') + '  ' + (conv ? cur.url : url));
    var gen = cur.gen = (cur.gen || 0) + 1;     // a torn-down engine's late events are ignored
    ccDec = window.Captions ? Captions.create() : null; ccStarted = Date.now();
    st = { state: 'loading', started: false, lastT: -1, lastMove: Date.now(), refilling: false, refillSince: 0,
      kind: kind, at: Date.now(), healthySince: 0, userPaused: isFile() && !!cur.userPaused };
    state(cur.slow ? 'buffering' : 'loading', cur.slow ? cur.slow : attemptText(kind) || (holding ? 'Reconnecting' : undefined));

    var fail = function (type, detail, earlyNet, ended, http) {
      // An engine's error after the channel was stopped or changed (cur gone): nothing to do (issue #215).
      if (!cur) return;
      // Provider status (provstatus.js): a stream the provider's server refused, errored or never answered.
      if (window.ProvStatus && cur.live && (http || /timeout|upstream|ENOTFOUND|ECONNREFUSED/i.test(String(detail || '')))) ProvStatus.note(cur.origUrl || cur.url, false, http || ((/E[A-Z]{3,}[A-Z_]*/.exec(String(detail)) || [])[0] || 'timeout'), 'stream');
      if (myToken !== token || gen !== cur.gen) return;
      // What dash.js said, for the message if nothing plays (addresses taken out: a licence link can carry a token).
      if (kind === 'dash' && detail) cur.dashWhy = String(detail.message || detail).replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
      if (conv && !st.started && !conv.played) return convFailed(myToken, kind + ' ' + type + ': ' + detail);
      // A link without a media ending that may answer with an HLS playlist: looked at once before retrying (sniffHls).
      if (kind === 'ts' && !st.started && !http && cur.live && !cur.sniffed && sniffable(cur.origUrl || cur.url)) {
        var args = arguments;
        cur.sniffed = true;
        Log.warn('player', kind + ' engine ' + type + ' error: ' + (detail && detail.message ? detail.message : detail) + ' (before first frame)  ' + cur.url);
        return sniffHls(cur.origUrl || cur.url, function (hls) {
          if (myToken !== token || !cur || gen !== cur.gen) return;
          if (!hls) return fail.apply(null, args);
          Log.info('player', 'This channel\'s link answers with an HLS playlist: playing it as HLS');
          cur.hlsSniffed = true; cur.retries = 0;
          useEngine('hls'); start(myToken);
        });
      }
      Log.warn('player', kind + ' engine ' + type + ' error: ' + (detail && detail.message ? detail.message : detail) + (st.started ? '' : ' (before first frame)') + '  ' + cur.url);
      /* The TV's decoder refused what TiviBro's player fed it (the video element itself in error: "The
         HTMLMediaElement.error attribute is not null", issue #346's HEVC channels, which play on the TV's own player).
         Switching between MPEG-TS and HLS doesn't help when it's the picture the decoder can't take: twice in three
         minutes on a channel that has played (not a provider error), it goes to the TV's own player, and that is remembered
         for it (playmemo.js). */
      if (!http && cur.everPlayed && decodeRefused(kind) && cur.live && !cur.timeshift && !cur.tshift && !channelEngine(cur.ch) && engineOk('native') && !syncing() && !boxOn()) {
        var dnow = Date.now();
        cur.decodeErrs = (cur.decodeErrs || []).filter(function (x) { return dnow - x < 180000; }); cur.decodeErrs.push(dnow);
        if (cur.decodeErrs.length >= 2) {
          Log.info('player', 'The TV\'s decoder refused this channel twice on TiviBro\'s player; switching to the TV\'s own player');
          cur.decodeErrs = []; cur.noSwap = true; cur.swapFrom = null; cur.retries = 0;
          useEngine('native'); return start(myToken);
        }
      }
      // The server answered with an error before any video.  Twice is worth a quick retry (a
      // connection limit while the last channel hangs up clears in a second or two); after that
      // the next pipeline gets a go rather than a minute of retries on a dead link.
      cur.lastFailHttp = !!http;
      /* 415 from the helper: the Stalker portal linked an HLS playlist for a channel asked for as MPEG-TS
         (issue #88).  Straight to its HLS version, and that channel starts as HLS from then on.  Also after it has
         played: a reconnect that switched a dropping channel to MPEG-TS got 415 for every try, an hour of
         "The provider answered 415" until another channel was picked (issue #193).  MPEG-TS is marked bad for it,
         so drops don't switch to it again. */
      if (http === 415 && kind !== 'hls' && window.Hls && Hls.isSupported() && hlsVariant(cur.origUrl || cur.url)) {
        preferHls[cur.origUrl || cur.url] = 1;
        cur.bad = cur.bad || {}; cur.bad.ts = 1; cur.swapFrom = null; cur.noSwap = true;
        if (!cur.live) vodHls(cur.origUrl || cur.url, true); else liveHls(cur.origUrl || cur.url, true);
        Log.info('player', cur.live ? 'The portal sends this channel as HLS; playing it that way' : 'The portal sends this movie as HLS; playing it that way, and its other movies too');
        useEngine('hls'); return start(myToken);
      }
      // A channel that has played here before and now gets an HTTP error is the provider having
      // trouble (outage, connection limit), not the pipeline: keep retrying the same way.
      if (http && cur.everPlayed) { cur.lastHttp = http; return reconnect(myToken, 'The provider answered ' + http + ', retrying'); }
      /* "Not found" for a live channel that hasn't played: the provider doesn't have it, and asking again,
         or with another player for the same address, gets the same answer (issue #56: three MPEG-TS tries,
         the TV player and two HLS tries, about 15 s each, before "No player could open this channel").  Its
         HLS version is another address, so that is tried once; otherwise it's marked not playing at once. */
      /* A Stalker portal's movie or episode it has no link for (the helper answers 404 once the portal said so,
         issue #118): every retry asks the portal again, and eight of them got the TV rate-limited (HTTP 429) and
         then refused ("the portal refused this box").  Stop at once and say so. */
      if (http === 404 && !st.started && isFile() && /\/stalker\/vod\//.test(cur.origUrl || cur.url)) {
        Log.warn('player', 'The portal has no link for this ' + (/\/stalker\/vod\/e\d+x/.test(cur.origUrl || cur.url) ? 'episode' : 'movie') + '; not retrying');
        state('error', T('The portal has no link for this video.  Press OK to try again.'));
        cur.failed = true; teardown();
        return;
      }
      if ((http === 404 || http === 410) && !st.started && cur.live && !cur.timeshift && !cur.everPlayed) {
        cur.lastHttp = http; cur.tried = cur.tried || {};
        cur.tried.ts = cur.tried.native = 1;
        if (kind !== 'hls' && !(cur.bad && cur.bad.hls) && window.Hls && Hls.isSupported() && hlsVariant(cur.origUrl || cur.url) && !cur.tried.hls) {
          Log.info('player', 'HTTP ' + http + ': the provider doesn\'t have this channel at that address; trying its HLS version once'); useEngine('hls'); return start(myToken);
        }
        Log.warn('player', 'HTTP ' + http + ': the provider doesn\'t have this channel; not retrying');
        return giveUp(myToken);
      }
      // The provider refuses the login now (provstatus.js): no more tries and no other engine, which only add refused
      // requests to the account (issue #221: 403 every few seconds after "Your login is refused").
      if ((http === 401 || http === 403) && !st.started && typeof ProvStatus !== 'undefined' && ProvStatus.refused && ProvStatus.refused(cur.origUrl || url)) {
        cur.lastHttp = http;
        Log.warn('player', 'HTTP ' + http + ': the provider refuses the login now; not retrying');
        return giveUp(myToken);
      }
      if (http && !st.started && kind !== 'native') {
        cur.httpFails = (cur.httpFails || 0) + 1;
        cur.lastHttp = http;
        // "Busy" answers (connection limit, rate limit, overloaded) clear once the last channel's
        // connection is let go, which can take a few seconds: give those more tries than a 404.
        // Only after something of this playlist played lately: else there is no last channel to wait for, and a
        // 503 is the provider refusing this address (issue #78: "|User-Agent=" in the path).
        var busy = busyHttp(http) && playedLately();
        if (cur.httpFails > (busy ? 5 : 2)) {
          var nx = nextEngine(kind);
          if (nx) { Log.info('player', 'Trying the ' + ENGINE_NAMES[nx] + ' after HTTP ' + http); useEngine(nx); return start(myToken); }
          return giveUp(myToken);
        }
      }
      // Before the first frame, a failure in the built-in demuxer (unsupported codec, or a fetch
      // the browser refused) goes straight to the next pipeline.  No retry loop first.  Not for a
      // movie that has played on this pipeline already: that is the connection again (issue #34).
      if ((earlyNet || type === 'media') && kind !== 'native' && !st.started && !(isFile() && cur.everPlayed)) {
        // A fetch the demuxer could not make is about the host (CORS etc.), so remember it for
        // the host.  A codec problem is about this one channel only.
        // Not when the fetch went through the helper: then it may be the helper that didn't answer (Net.suspect
        // counts it; a helper gone for good is started again), and pinning the provider to the TV player would
        // move every channel there for the rest of the session.  This channel tries the next pipeline all the same.
        if (earlyNet && !Net.active) fallbackHosts[hostOf(url)] = 'native';
        else if (earlyNet) Net.suspect('a stream could not reach it');
        if (type === 'media' && soundRefused(detail, myToken)) return;
        var alt = nextEngine(kind);
        if (alt) { Log.info('player', 'Trying the ' + ENGINE_NAMES[alt] + ' after a ' + type + ' error'); useEngine(alt); return start(myToken); }
        return giveUp(myToken);
      }
      // Provider hung up but we still hold a good cushion: keep watching it and reconnect only
      // when it runs low, instead of throwing away buffered video.
      if (ended && st.started && bufferedAhead() > 4) { st.pendingReconnect = true; Log.info('player', 'Provider closed the stream; playing the remaining ' + bufferedAhead().toFixed(1) + 's then reconnecting'); return; }
      reconnect(myToken, ended ? 'Stream ended, reconnecting' : busyHttp(http) ? (playedLately() ? 'Provider busy (still counting the last channel), trying again' : 'The provider refused this channel (HTTP ' + http + '), trying again') : 'Connection dropped, reconnecting');
    };
    // Codec facts from the stream itself, before the first frame: the HLS master playlist or the
    // TS demuxer's media info.  Switch pipeline once if the stream belongs on the TV player.
    var media = function (m) {
      if (myToken !== token || gen !== cur.gen || !m) return;
      if (conv) return;                                  // the converter's output: AC-3, known
      cur.media = merge(cur.media, m);
      var r = Caps.route(cur.media, hdrPolicy());
      if (r.engine !== 'native' && kind === 'ts' && mp3Native() && (cur.media.audio || []).indexOf('mp3') >= 0) { r.engine = 'native'; r.reason = 'MP3 sound plays through the TV player on this TV'; }
      // Dialogue boost or night mode on (dialog.js), on a channel whose sound plays as it is: through the converter.
      if (!r.unplayable && liveBoost(myToken)) return;
      // A live channel whose sound this TV can't play: the converter, if it's on.
      if (r.unplayable && cur.live && !cur.timeshift && !cur.convTried && !sealed() && window.Convert && Convert.on()) {
        cur.convTried = true; cur.convAsking = true;
        Convert.planLive(liveSrc(), r.unplayable, cur.media.channels, cur.media.rate).then(function (pl) { livePlan(pl, myToken, r.unplayable); });
        return;
      }
      if (r.warn && r.unplayable && !cur.warned && lateConvert(r.unplayable, myToken)) cur.warned = true;
      if (r.warn && !cur.warned) { cur.warned = true; Log.warn('player', r.warn); notice(r.unplayable && window.Convert ? Convert.noSound(Caps.unplayable(r.unplayable, cur.media.channels, null, cur.media.rate) || r.unplayable) : r.warn); }
      if (r.engine === 'native' && kind !== 'native' && !st.started && !cur.routed && !(cur.tried && cur.tried.native)) {
        cur.routed = true; cur.routeWhy = r.reason;
        Log.info('player', r.reason + '; switching to the TV player');
        useEngine('native');
        setTimeout(function () { start(myToken); }, 0);   // not from inside the engine's own event
      }
    };

    // Audio tracks known: pick the preferred language (Settings > Audio and subtitles).
    var tracks = function () { if (myToken === token && cur && gen === cur.gen) preferAudio(); };
    try {
      if (kind === 'dash') eng = dashEngine(url, p, cur.preview, fail, media, tracks);
      else if (kind === 'hls') eng = hlsEngine(url, p, cur.preview, fail, media, tracks);
      else if (kind === 'ts') eng = tsEngine(url, p, cur.preview, fail, media);
      else eng = nativeEngine(url, tracks, conv);
    } catch (e) {
      Log.warn('player', kind + ' engine could not start: ' + e.message);
      if (conv) return convFailed(myToken, e.message);
      if (kind === 'native') return giveUp(myToken);
      useEngine('native');
      return start(myToken);
    }
    if (conv) {
      video._tbOffset = conv.base;
      // The audio menu lists the movie's own tracks; another one is a new conversion from here.
      eng.audio = function () { return (conv.tracks || []).map(function (t, i) { return { id: i, label: trackLabel(t, i, conv.bad && conv.bad[i]), lang: t.lang || '', ch: t.channels || 0, on: i === conv.a }; }); };
      eng.setAudio = function (i) { var t = conv.tracks && conv.tracks[i]; if (!t || i === conv.a) return; switchConv(i, t); };
      if (kind !== 'native') convSubs(eng, conv);
      if (cur.convNotice) { convSay(cur.convNotice); cur.convNotice = ''; }
    }
    if (cur.noSound && !cur.warned) { cur.warned = true; Log.warn('player', 'No converter: ' + cur.noSound + ' sound will be silent'); notice(Convert.noSound(cur.noSound)); }
    if (kind === 'native' && cur.media && !conv) { var rn = Caps.route(cur.media, hdrPolicy()); if (rn.warn && rn.unplayable && !cur.warned && lateConvert(rn.unplayable, myToken)) cur.warned = true; if (rn.warn && !cur.warned) { cur.warned = true; notice(rn.unplayable && window.Convert ? Convert.noSound(Caps.unplayable(rn.unplayable, cur.media.channels, null, cur.media.rate) || rn.unplayable) : rn.warn); } }
    wd = setInterval(function () { tick(myToken); }, 400);
    // Until the first frame, check every 50ms: the video is often ready to play within 100-200ms
    // of a channel change, and waiting for the 400ms watchdog added up to a third of a second.  It keeps going until
    // the clock moves (state playing, at most 3 s past the start): "Tuning" stayed up to 400 ms after the picture played.
    fastWd = setInterval(function () {
      if (myToken !== token || !st || (st.started && (st.state === 'playing' || Date.now() - st.startedAt > 3000))) { clearInterval(fastWd); fastWd = 0; return; }
      tick(myToken);
    }, 50);
  }
  /* Preferred audio: the language chosen in Settings > Audio and subtitles, and with "Prefer surround sound"
     a 5.1 or Dolby track in it.  When that language is missing, the fallback language (Settings >
     Playback, off by default), else the track already playing stays.  Audio description tracks only when nothing else matches.  A
     track picked by hand from the quick menu wins until the channel changes. */
  var SURROUND = /5\.1|7\.1|\b[68] ?ch\b|\bac-?3\b|e-?ac-?3|\bdd\+?|dolby|atmos|surround|dts/i;
  var DESCRIBED = /\b(ad|audio ?desc\w*|descriptive|description|visually impaired|vi)\b/i;
  // A commentary (the director's, the cast's): never picked by itself, whatever its language.
  var COMMENTARY = /comment|kommentar|commentaire|comentario|commento|коммент|director'?s|isolated score/i;
  function describeTrack(t) {
    var text = (t.label || '') + ' ' + (t.lang || '');
    return { lang: U.lang(t.lang) || U.lang(t.label), surround: t.ch > 2 || SURROUND.test(text), ad: /desc/i.test(t.kind || '') || DESCRIBED.test(text), commentary: /commentary/i.test(t.kind || '') || COMMENTARY.test(text) };
  }
  function bestAudio(list, want, surround, fallback) {
    fallback = fallback || '';
    var onNow = list.filter(function (t) { return t.on; })[0], extra = onNow && (describeTrack(onNow).commentary || describeTrack(onNow).ad);
    if (!want && !surround && !extra) return null;          // the stream's own track, unless that is a commentary or a described one
    var best = null, bestScore = -1e9;
    list.forEach(function (t) {
      var d = describeTrack(t), sc = (want && d.lang === want ? 200 : want && fallback && d.lang === fallback ? 100 : 0) + (surround && d.surround ? 10 : 0) - (d.ad ? 50 : 0) - (d.commentary ? 300 : 0) + (t.on ? 1 : 0);
      if (sc > bestScore) { best = t; bestScore = sc; }
    });
    return best;
  }
  function originalLang(meta) {
    var it = meta && meta.item, md = it && it.metadata || {};
    return U.lang(md.originalLanguage || (meta && meta.originalLanguage) || '') || '';
  }
  // The sound track asked for when a movie (re)starts: the one playing before a restart, else the one Plex has picked.
  function audioWanted() { return (cur && cur.opts && cur.opts.audioPrefer) || (cur && cur.meta && cur.meta.audioPick) || null; }
  /* The TV player's place for the file's audio track a.  The TV leaves out tracks it can't play (TrueHD, DTS on some
     TVs), so its list is shorter and the same number is another track: The Grinch's track 2 (English 5.1) was the TV's
     French.  Counted among the file's playable tracks, checked by language. */
  function tvTrackFor(a, list) {
    var fl = (cur.probe && cur.probe.tracks) || [], bad = cur.badTracks || {};
    if (!fl.length) return a;
    var want = U.lang((fl[a] && fl[a].lang) || '');
    /* The whole list: the same place, unless that one is in another language.  The C2 lists the file's default track
       first ("Now and Then": Turkish, the default, then English, where the file has English first), so track 1 was
       the TV's Turkish while Plex said English.  Then the one of that language, the same of its kind as in the file. */
    if (list.length >= fl.length) {
      if (!want || !list[a] || !list[a].lang || U.lang(list[a].lang) === want) return a;
      var nth = 0; for (var n = 0; n < a; n++) if (U.lang((fl[n] && fl[n].lang) || '') === want) nth++;
      var same = list.filter(function (t) { return U.lang(t.lang || '') === want; });
      return same.length ? list.indexOf(same[Math.min(nth, same.length - 1)]) : a;
    }
    var k = 0; for (var i = 0; i < a; i++) if (!bad[i]) k++;
    if (list[k] && (!want || !list[k].lang || U.lang(list[k].lang) === want)) return k;
    for (var j = 0; j < list.length; j++) if (want && U.lang(list[j].lang || '') === want) return j;
    return k < list.length ? k : a;
  }
  /* The TV's track for the one Plex has picked ({ i, n, lang, nth } from plexpage.js audioPick), when the file wasn't
     probed (the converter not ready, or a far server slow to answer): the nth of its language.  By place only when the
     TV names no languages: the C2 lists the file's default track first ("Now and Then": Turkish, the default, then
     English, where the file and Plex have English first).  null when nothing fits. */
  function plexTrack(list, pk) {
    if (!pk || !pk.exact) return null;
    var want = U.lang(pk.lang || ''), named = list.some(function (t) { return U.lang(t.lang || t.label || ''); });
    if (!named) return pk.n && list.length === pk.n && list[pk.i] ? list[pk.i] : null;
    if (!want) return null;
    var same = list.filter(function (t) { return U.lang(t.lang || t.label || '') === want; });
    return same[Math.min(pk.nth || 0, same.length - 1)] || null;
  }
  /* Picks the sound track once a movie or channel plays: the one Convert chose (a track the TV can play), the one Plex
     has picked, the one chosen for this title or show, else Settings' language.  The TV can list its tracks a moment
     after the picture starts: then it asks again, up to five times a second apart (a Plex film said English while
     the file's first track, another language, played). */
  function preferAudio(tries) {
    if (!eng || !eng.audio || !cur || cur.userAudio || cur.conv) return;
    var list = eng.audio(), s = Store.settings, c0 = cur;
    if (list.length < 2) {
      if (isFile() && (tries || 0) < 5) setTimeout(function () { if (cur === c0) preferAudio((tries || 0) + 1); }, 1000);
      return;
    }
    // The track Convert picked because this TV plays it (the default one it can't).
    if (cur.preferTrack != null) {
      var tv = tvTrackFor(cur.preferTrack, list), pt = list[tv];
      if (pt && !pt.on) { Log.info('player', 'Audio: track ' + (cur.preferTrack + 1) + ' (the TV\'s ' + (tv + 1) + '), which this TV can play'); eng.setAudio(tv); }
      return;
    }
    // Plex's pick, where the file wasn't probed to place it: what Plex's Audio row says is what plays.
    var px = cur.meta && cur.meta.audioPick ? plexTrack(list, cur.meta.audioPick) : null;
    if (px) { if (!px.on) { Log.info('player', 'Audio: "' + px.label + '" (as Plex has it)'); eng.setAudio(px.id); } return; }
    if (cur.badTracks) list = list.filter(function (t) { return !cur.badTracks[t.id]; });
    // The language chosen for this movie or episode, or another episode of its show, comes first (subs.js).
    var memo = cur.meta && typeof Subs !== 'undefined' && Subs.audioFor ? Subs.audioFor(cur.meta) : '';
    // Audio language Original: the title's own language (TMDB, My media's details), else the file's own choice
    // (which, being the original's, is what most files carry first), never a commentary or a described track.
    var pref = s.audioLang === 'orig' ? originalLang(cur.meta) : s.audioLang || '';
    var b = bestAudio(list, memo || pref, !!s.audioSurround, memo ? pref || s.audioFallback || '' : s.audioFallback || '');
    if (b && !b.on) { Log.info('player', 'Audio: "' + b.label + '" (' + (memo ? 'as chosen for this ' + (Subs.showKey(cur.meta) ? 'show' : 'title') : 'preferred language') + (s.audioSurround ? ', surround' : '') + ')'); eng.setAudio(b.id); }
  }

  // Stream facts arrive in pieces (movie details, then the stream); later, more specific wins.
  function merge(a, b) {
    if (!a) return b; if (!b) return a;
    var o = {}, k;
    for (k in a) o[k] = a[k];
    for (k in b) if (b[k] != null && b[k] !== '' && !(Array.isArray(b[k]) && !b[k].length) && !(k === 'range' && (b[k] === 'SDR' || b[k] === 'HDR?') && a.range && a.range !== 'SDR')) o[k] = b[k];
    return o;
  }

  /* Before the first frame each pipeline gets one try: built-in demuxer (ts), the TV player
     (native, decodes AC-3 and raw TS), and for Xtream live channels the provider's HLS version
     of the same channel.  Once all have failed there is no point in eight reconnects. */
  var ENGINE_NAMES = { ts: 'built-in demuxer', native: 'TV player', hls: 'HLS version of this channel', dash: 'DASH player' };
  var SPIN_NAMES = { ts: 'built-in player (MPEG-TS)', native: 'TV player', hls: 'HLS version', dash: 'DASH player' };
  // A live channel's HLS address: Xtream's /live/.../1.ts as 1.m3u8, and a Stalker channel's (the helper asks the portal either way).
  function hlsVariant(url) {
    if (cur && cur.live && !cur.timeshift && /\/(?:live|stalker\/play)\/[^?]+\.ts(\?|$)/i.test(url)) return url.replace(/\.ts(\?|$)/i, '.m3u8$1');
    // A Stalker portal's movie or episode whose link is an HLS playlist (issue #118): the same address, .m3u8.
    if (cur && !cur.live && /\/stalker\/vod\/[^?\/]+\.[a-z0-9]{2,5}(\?|$)/i.test(url) && !/\.m3u8(\?|$)/i.test(url)) return url.replace(/\.[a-z0-9]{2,5}(\?|$)/i, '.m3u8$1');
    return null;
  }
  /* Stalker portals whose movies come as HLS (issue #118), remembered on the TV by their login: their movies start
     as HLS straight away, without the TV player and the MPEG-TS one failing first (each try costs the portal a link,
     and a portal allowing one at a time refused the next). */
  var VOD_HLS_KEY = 'tivibro.stalkerVodHls';
  function stbOf(url) { var m = /[?&]stb=([^&]+)/.exec(url || ''); return m ? m[1].slice(0, 200) : ''; }
  function vodHls(url, set) { return /\/stalker\/vod\//.test(url || '') && portalMark(VOD_HLS_KEY, url, set); }
  /* The same for a portal's channels (issue #226): one that refused MPEG-TS (415) for a channel sends them all as HLS,
     so each channel starts as HLS.  Asking for MPEG-TS first cost a link each time, and on a login allowing one
     stream the next ask was refused as busy (403). */
  var LIVE_HLS_KEY = 'tivibro.stalkerLiveHls';
  function liveHls(url, set) { return /\/stalker\/play\//.test(url || '') && portalMark(LIVE_HLS_KEY, url, set); }
  // A mark per portal login, kept on the TV under [key]; [set] adds it.  Whether the login has it.
  function portalMark(key, url, set) {
    var k = stbOf(url); if (!k) return false;
    var o = {}; try { o = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) {}
    if (set && !o[k]) { o[k] = 1; try { localStorage.setItem(key, JSON.stringify(o)); } catch (e) {} }
    return !!o[k];
  }
  /* A Stalker address whose portal sends this only as HLS: MPEG-TS from it is refused (415), so the built-in demuxer
     can't play it, and the TV player is given the HLS address (issue #226: it was given the .ts or .mp4 one, which
     the portal refused, so 4K movies that hls.js could not open never reached the TV's own HLS player). */
  function hlsOnly() {
    var u = cur && (cur.origUrl || cur.url);
    if (!u || !/\/stalker\/(?:play|vod)\//.test(u) || !hlsVariant(u)) return false;
    return !!(cur.bad && cur.bad.ts) || (cur.live ? liveHls(u) : vodHls(u));
  }
  /* A Stalker movie left after it played, for the channel after it (issue #226): a login allowing one stream keeps
     counting the movie for a minute or so after it stops, and the channel gets nothing until then.  {stb, at}. */
  var vodLeft = null;
  // Whether the current live channel starts within 90 s of leaving a movie on the same portal login.
  function afterVod() {
    var u = cur && (cur.origUrl || cur.url);
    return !!(vodLeft && cur.live && !cur.everPlayed && Date.now() - vodLeft.at < 90000 && stbOf(u) === vodLeft.stb);
  }
  /** Can this TV use pipeline [k] for the current channel? */
  function engineOk(k) {
    var u = cur.origUrl || cur.url, isHlsUrl = /\.m3u8(\?|$)/i.test(u);
    if (k === 'native') return !(cur.ch && cur.ch.drm);          // the TV player has no way to the licence
    if (k === 'dash') return isDash(u) && mse();
    if (isDash(u)) return false;
    if (k === 'ts') return !isHlsUrl && !!(window.mpegts && mse());
    if (k === 'hls') return !!(window.Hls && Hls.isSupported() && (isHlsUrl || (cur && cur.hlsSniffed) || hlsVariant(u)));
    return false;
  }
  /** The provider this channel comes from, for what playmemo.js learns about it. */
  /* A live channel's first connection that hangs: not a byte after three times what this provider usually takes (at
     least 6 s), from a provider that usually answers within 4 s.  Asked again once at once instead of waiting out the
     whole start (issue #527: 17 s of nothing, then the next try played in 3 s).  Not a slow provider's normal wait
     (a relay that takes 12 to 24 s never qualifies), not a media server, the rewind copy or the converter. */
  var HUNG_MIN = 6000, HUNG_USUAL_MAX = 4000;
  function hungStart(now) {
    if (!cur || !st || !cur.live || cur.hungRetried || cur.server || cur.tshift || cur.conv || cur.timeshift) return false;
    if (st.tData || st.gotInfo || video.readyState > 0 || (video.buffered && video.buffered.length)) return false;
    if (window.PlayMemo && PlayMemo.slowStart && PlayMemo.slowStart(cur.ch)) return false;
    if (tunerUrl(cur.origUrl || cur.url)) return false;
    var usual = window.PlayMemo && PlayMemo.firstDataUsual ? PlayMemo.firstDataUsual(memoHost()) : null;
    return usual != null && usual < HUNG_USUAL_MAX && now - st.at > Math.max(HUNG_MIN, usual * 3);
  }
  function memoHost() { return cur ? hostOf(cur.origUrl || cur.url) : ''; }
  /* A tuner on the home network (an HDHomeRun's /auto/v11.1 on port 5004): it tunes for 2 to 10 s before the first
     byte, a time that differs by channel, and a second request while the first is still tuning takes another tuner,
     or gets 503 when none is free (issue #559: a 2016 LG on an HDHomeRun, asked again after 8 s, then 503s).  So it
     is never asked again early. */
  var TUNER = /^https?:\/\/[^\/]+:5004\/auto\/v/i;
  function tunerUrl(u) { return TUNER.test(String(u || '')); }
  var NOT_TS = /\.(mkv|mp4|m4v|mov|avi|webm|wmv|asf|ogv|3gp)(\?|$)/i;   // movie files the built-in demuxer can't read
  function nextEngine(failed) {
    cur.tried = cur.tried || {};
    cur.tried[failed] = 1;
    var isHlsUrl = /\.m3u8(\?|$)/i.test(cur.url);
    // DASH: dash.js, then (without a licence) the TV player, which reads DASH itself.
    var order = isDash(cur.origUrl || cur.url) ? (cur.ch && cur.ch.drm ? ['dash'] : ['dash', 'native']) : isHlsUrl ? ['hls', 'native'] : ['ts', 'native', 'hls'];
    for (var i = 0; i < order.length; i++) {
      var k = order[i];
      if (cur.tried[k]) continue;
      if (cur.late && cur.late[k]) continue;      // it already showed no picture for this channel (issue #73)
      if (k === 'ts' && (!(window.mpegts && mse()) || hlsOnly())) continue;
      /* A movie file the TV's player refused (an MKV or MP4): the built-in demuxer reads MPEG-TS and FLV only, so it
         waited 15 s for a picture six times over while the helper sent the file again each time, and a 1 GB TV
         closed TiviBro before the converter's try (rescue) came.  Straight to that instead. */
      if (k === 'ts' && isFile() && NOT_TS.test(cur.origUrl || cur.url)) continue;
      if (k === 'dash' && !mse()) continue;
      if (k === 'hls' && !(window.Hls && Hls.isSupported() && (isHlsUrl || cur.hlsSniffed || hlsVariant(cur.origUrl || cur.url)))) continue;
      return k;
    }
    return null;
  }
  /* What went wrong, without what's done about it ("Picture froze, reconnecting": "picture froze"), in the language.
     Every translation says it in the same order, after its last comma.  German keeps its capital: often a noun. */
  function problemText(why) {
    var en = String(why), tail = /,?\s*(?:retrying|reconnecting|trying again)\.?$/i, s = T(en);
    if (s === en) s = en.replace(tail, '');
    else if (tail.test(en)) s = s.replace(/[,،][^,،]*$/, '');
    s = s.replace(/\s+$/, '').replace(/\.$/, '');
    return typeof I18n !== 'undefined' && I18n.lang() === 'de' ? s : s.charAt(0).toLowerCase() + s.slice(1);
  }
  /* While a channel has trouble, the spinner says what went wrong and what is being tried now, instead of just
     "Tuning": a try after a failure, or on another player than the usual one.  The first try says nothing more. */
  function attemptText(kind) {
    if (!cur || !cur.lastWhy) return '';
    var problem = problemText(cur.lastWhy);
    /* Always which player this try is on (discussion #36: a switch between the TV player, MPEG-TS and HLS while
       retrying wasn't visible): its name when it changes, and on every try after. */
    var name = SPIN_NAMES[kind] || kind, fresh = cur.spinKind !== kind;
    cur.spinKind = kind;
    var doing = fresh && (kind !== cur.usual || cur.spunOnce) ? T('Trying the {x}', { x: name }) : T('Trying again on the {x} ({n} of {m})', { x: name, n: Math.max(1, cur.retries || 1), m: cur.p.retries });
    cur.spunOnce = true;
    /* A movie or episode is not a channel: say so (it read "The channel dropped" on Dune), and no player names: a
       stream of your own (My media, a provider's movie) has no HLS or MPEG-TS version to switch to, so "Trying the
       built-in player (MPEG-TS)" read like a live channel's notice.  Just that it's reconnecting, and which try. */
    if (isFile() || cur.conv) {
      var again = T('Reconnecting') + (cur.retries ? ' (' + Math.max(1, cur.retries) + ' / ' + cur.p.retries + ')' : '');
      return (cur.everPlayed ? T('Playback stalled: {x}.', { x: problem }) : T('This video is having trouble starting: {x}.', { x: problem })) + '\n' + again + '…';
    }
    return (cur.everPlayed ? T('The channel dropped: {x}.', { x: problem }) : T('This channel is having trouble starting: {x}.', { x: problem })) + '\n' + doing + '…';
  }
  function T(s, o) { var t = typeof I18n !== 'undefined' ? I18n.t(s) : s; return t.replace(/\{(\w+)\}/g, function (a, k) { return o && o[k] != null ? o[k] : a; }); }
  // The box's own player plays this (boxvideo.js): not TiviBro's own players, nor what they learnt per channel.
  function boxOn() { return typeof BoxVideo !== 'undefined' && BoxVideo.on(); }
  /* The HLS version of this channel: on TiviBro's HLS player, or on the box's own player when it's on, which reads
     HLS itself (a channel remembered for HLS went to the WebView's player, seen on the Shield). */
  /* A live link with no media ending (".php", "get?x=JOJP"): the MPEG-TS player got nothing from it, and some such
     links answer with an HLS playlist (issue #425: a Slovak forwarder's get.php).  Looked at once, through the helper:
     cb(true) when its first bytes are "#EXTM3U". */
  function sniffable(u) { return !/\.(ts|m3u8?|mp4|mkv|mpd|aac|mp3)(\?|$)/i.test(String(u || '').split('#')[0]) && !/\/(live|stalker\/play|movie|series)\//i.test(u); }
  function sniffHls(u, cb) {
    var done = false, ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var end = function (v) { if (done) return; done = true; try { if (ac) ac.abort(); } catch (e) {} cb(v); };
    setTimeout(function () { end(false); }, 6000);
    try {
      fetch(Net.wrap(u, { always: true }), ac ? { signal: ac.signal } : {}).then(function (r) {
        if (!r.ok || !r.body || !r.body.getReader) return r.text().then(function (t) { end(/^\s*#EXTM3U/.test(t.slice(0, 64))); });
        return r.body.getReader().read().then(function (x) {
          var t = ''; try { t = new TextDecoder().decode((x.value || new Uint8Array(0)).slice(0, 64)); } catch (e) {}
          end(/^\s*#EXTM3U/.test(t));
        });
      }).catch(function () { end(false); });
    } catch (e) { end(false); }
  }
  /* ---------- web radio (discussion #621) ----------
     A radio station's own web stream: an Icecast or Shoutcast address (.mp3, .aac, .ogg, .opus, or a .pls naming
     one), or any address of a station (Library.isRadio) that isn't HLS, MPEG-TS or DASH ("http://host:8000/stream").
     It plays on the TV's own player, which reads MP3, AAC and Ogg as they come; TiviBro's MPEG-TS player can't, and
     trying it first only kept the sound back for the 8 to 15 s before the fallback. */
  var RADIO_URL = /\.(mp3|aac|aacp|ogg|oga|opus|pls)(\?|;|$)/i, NOT_RADIO = /\.(m3u8|ts|mpd)(\?|$)|\/(live|timeshift|stalker\/play|tvh)\//i;
  function radioStream(ch, url) {
    if (!url) return false;
    if (RADIO_URL.test(url)) return true;
    return !!(ch && typeof Library !== 'undefined' && Library.isRadio && Library.isRadio(ch)) && !NOT_RADIO.test(url);
  }
  // A playlist file of a station (.pls, or .m3u, not HLS's .m3u8) rather than its stream.
  function radioList(url) { return /\.(pls|m3u)(\?|;|$)/i.test(url); }
  /* The first stream a .pls ("File1=http://...") or .m3u names, read through the helper (the station's server sends
     no CORS headers).  cb(address, or '' when there's none or it doesn't answer within 8 s). */
  function radioResolve(url, cb) {
    var done = false, end = function (u) { if (!done) { done = true; cb(u || ''); } };
    setTimeout(function () { end(''); }, 8000);
    try {
      fetch(Net.wrap(url, { always: true })).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
        t = String(t || '').slice(0, 64000);
        var m = /^\s*File\d+\s*=\s*(https?:\/\/\S+)/im.exec(t) || /^\s*(https?:\/\/\S+)/m.exec(t);
        end(m ? m[1].trim() : '');
      }, function () { end(''); });
    } catch (e) { end(''); }
  }
  function useHls() {
    if (!boxOn()) return useEngine('hls');
    if (!cur.origUrl) cur.origUrl = cur.url;
    var v = /\.m3u8(\?|$)/i.test(cur.url) ? cur.url : hlsVariant(cur.origUrl);
    if (v) cur.url = v;
    cur.forceKind = 'native'; cur.forceNative = true;
  }
  function useEngine(k) {
    if (!cur.origUrl) cur.origUrl = cur.url;
    if (k === 'hls' && cur.hlsSniffed) cur.url = cur.origUrl;                  // its own link is the playlist
    else if (k === 'hls' && !/\.m3u8(\?|$)/i.test(cur.url)) cur.url = hlsVariant(cur.origUrl);
    else if (k === 'native' && hlsOnly()) cur.url = hlsVariant(cur.origUrl);   // webOS's own player reads HLS
    else if (k !== 'hls') cur.url = cur.origUrl;
    cur.forceKind = k; cur.forceNative = k === 'native';
  }
  /* A login that allows one connection, refused with a busy-sounding code: something else has it (a recording, another
     device, a stream still closing), which the provider's code alone doesn't say.  The message for it, or ''. */
  function oneConnBusy() {
    var http = cur && (cur.lastHttp || cur.lastFailHttp);
    if (!http || !/^(401|403|406|429|456|458|509)$/.test(String(http))) return '';
    if (typeof Library === 'undefined' || !Library.maxConn || Library.maxConn((plWrap().pl || {}).id) !== 1) return '';
    return 'Your provider allows one connection at a time on this login, and it seems to be in use (error ' + http + '): another TV or app, a recording, or a stream that hasn\'t closed yet.  Stop the other one, or wait a few seconds, then press OK.';
  }
  // An LG 8K model (OLED Z, NanoCell 95 and 99, QNED 95 and 99, SM99): decodes pictures bigger than 4K.
  function tv8k() { var m = (typeof Caps !== 'undefined' && Caps.probe().model) || ''; return /OLED\d{2}Z|NANO9[59]|QNED9[59]|SM99/i.test(m); }
  /* Every engine has failed to start this channel or movie.  A live channel that played before keeps reconnecting; a
     movie the TV refused outright gets one try through the converter (rescue()); otherwise the error that best says
     why: the provider's HTTP answer, DRM, DASH, or what the file holds when the helper could read it. */
  function giveUp(myToken) {
    if (myToken !== token) return;
    // A live channel that has played here before is not a format problem: keep it coming back.
    if (cur.live && !cur.timeshift && cur.everPlayed) { cur.tried = null; return reconnect(myToken, 'Channel not responding, reconnecting'); }
    /* A channel on the rewind buffer that never played: the drive's copy got nothing from the provider, so the players
       only saw an empty playlist ("not an HLS playlist", then the TV's "Format error"; issue #407).  The screen plays
       it straight from the provider instead (views.js), where the provider's own answer shows. */
    if (cur.live && cur.tshift && !cur.everPlayed && listeners.nobuffer.length) {
      Log.warn('player', 'The rewind buffer had nothing to play yet; trying the channel without it');
      teardown(); cur.failed = true;
      return emit('nobuffer', cur.ch);
    }
    Log.error('player', 'No player could open this channel (tried ' + Object.keys(cur.tried || {}).join(', ') + ')  ' + (cur.origUrl || cur.url));
    teardown();
    cur.failed = true;
    // Counted for the warning that most of a playlist will not play, and for the "not playing lately"
    // mark on a channel that fails again and again (deadlist.js).  Once per try.
    if (cur.live && !cur.timeshift && !cur.deadCounted && window.DeadList) { cur.deadCounted = cur.deadFailed = true; try { DeadList.failed(cur.ch, cur.origUrl || cur.url, cur.lastHttp || 0); } catch (e) {} }
    // A movie that was playing here a moment ago is not a format the TV can't decode (issue #34).
    if (isFile() && cur.everPlayed) return state('error', CLOSED);
    // A movie the TV's player refused outright: one more try through the helper's converter (issue #152).
    // With the converter turned off in Settings, the movie can't play as it is anyway: ask before trying it once.
    if (isFile() && !cur.conv && !cur.rescued && !cur.lastHttp && window.Convert && /^https?:/i.test(cur.origUrl || cur.url)) {
      cur.rescued = true;
      if (Convert.on()) return rescue(myToken);
      if (window.UI && UI.panel) return askRescue(myToken);
    }
    var dr = cur.ch && cur.ch.drm;
    if (dr && !cur.lastHttp) return state('error', 'This channel is protected (' + ({ widevine: 'Widevine', playready: 'PlayReady', clearkey: 'ClearKey' }[dr.type] || dr.type) + '), and this TV could not play it' + (cur.dashWhy ? ': ' + cur.dashWhy : '') + '.  It plays in apps the provider supports.');
    if (oneConnBusy()) return state('error', oneConnBusy());
    if (cur.lastHttp) return state('error', 'The provider is not sending this ' + (isFile() ? 'video' : 'channel') + ' right now (error ' + cur.lastHttp + ').  Press OK to try again, or try ' + (isFile() ? 'again later.' : 'another channel.'));
    if (isDash(cur.origUrl || cur.url)) return state('error', 'This channel uses DASH, and this TV could not play it' + (cur.dashWhy ? ' (' + cur.dashWhy + ')' : '') + '.');
    if (isFile() && cur.fileInfo) return state('error', 'This video will not play on this TV.  ' + cur.fileInfo + '.' + storageNote());
    var plain = 'This channel will not play on this TV.  It may use a format the TV cannot decode, or the provider may be having trouble with it.';
    if (isFile()) return state('error', 'This video will not play on this TV.  It may use a format the TV cannot decode.' + storageNote());
    // A live channel: a look at its playlist first, which may say it is encrypted (issue #434), so the screen says that.
    drmLook(cur.origUrl || cur.url, function (kind) {
      if (myToken !== token) return;
      if (kind) Log.warn('player', 'This channel is encrypted (' + kind + '): no player here can play it');
      state('error', kind ? 'This channel is encrypted (DRM), so TiviBro can\'t play it.  It plays only in the app of the service it comes from.' : plain);
    });
  }
  /* A live channel's playlist read through the helper (its variant's too, where the keys usually are) for signs of DRM:
     SAMPLE-AES keys, or a Widevine, PlayReady or FairPlay key format (AES-128 is plain encryption the players handle).
     cb(the kind found, or '') within 5 s; '' when it isn't HLS or can't be read. */
  function drmLook(u, cb) {
    var done = false, end = function (v) { if (!done) { done = true; cb(v || ''); } };
    setTimeout(function () { end(''); }, 5000);
    if (!/^https?:/i.test(String(u || '')) || typeof fetch === 'undefined' || !window.Net) return end('');
    function read(url) { return fetch(Net.wrap(url, { always: true })).then(function (r) { return r.ok ? r.text() : ''; }); }
    read(u).then(function (t) {
      if (!/^\s*#EXTM3U/.test(t)) return end('');
      var k = drmOf(t); if (k) return end(k);
      var m = /#EXT-X-STREAM-INF[^\n]*\n\s*([^#\s][^\n]*)/.exec(t);
      if (!m) return end('');
      var v = m[1].trim(); try { v = new URL(v, u).href; } catch (e) { return end(''); }
      return read(v).then(function (t2) { end(drmOf(t2)); });
    }).catch(function () { end(''); });
  }
  // The DRM a playlist's text names, or '': Widevine, PlayReady, FairPlay, or SAMPLE-AES with none named.
  function drmOf(t) {
    t = String(t || '');
    var keys = t.match(/#EXT-X-(?:SESSION-)?KEY:[^\n]*/g) || [];
    for (var i = 0; i < keys.length; i++) {
      var x = keys[i];
      if (/METHOD=NONE/i.test(x) || /METHOD=AES-128/i.test(x) && !/KEYFORMAT=/i.test(x)) continue;
      if (/edef8ba9-79d6-4ace-a3c8-27dcd51d21ed|widevine/i.test(x)) return 'Widevine';
      if (/9a04f079-9840-4286-ab92-e65be0885f95|playready/i.test(x)) return 'PlayReady';
      if (/streamingkeydelivery|skd:\/\//i.test(x)) return 'FairPlay';
      if (/METHOD=SAMPLE-AES/i.test(x)) return 'SAMPLE-AES';
    }
    return '';
  }

  /* After the reconnect budget is spent: another pipeline first (each gets half a budget), then
     for a live channel that has played before, a slow retry every 15s for up to 20 minutes with
     a message on screen.  Providers do come back, and a TV left on a channel should recover by
     itself rather than sit on an error. */
  // Slow retries: every 6s for the first 3 minutes (most outages are short, and the picture should
  // be back within seconds of the provider), then every 15s.
  var CLOSED = 'The provider closed the connection to this video and did not let TiviBro back in.  Press OK to try again from where you were.';
  var SLOW_EVERY = 15000, SLOW_FAST = 6000, SLOW_FAST_FOR = 3 * 60000, SLOW_FOR = 20 * 60000, GONE_MAX = 20;   // GONE_MAX: about a minute and a half of "Not found"
  /* Sound but no picture (issue #243: HD channels on a 2022 TV played sound only on TiviBro's own players, both
     pictures and sound on the TV's).  The video's decoded frame count stays at 0 while the clock runs: the
     built-in players handed the picture to a decoder that shows nothing.  Some TVs may never count frames, so
     this only acts on a TV that has counted them before (FRAMES_SEEN, kept), 5 s into the playing.  Then the
     TV's own player is tried, and remembered for the channel when it plays (playmemo.js). */
  var FRAMES_SEEN = 'tivibro.framesSeen';
  /* Six seconds after a live channel starts on TiviBro's own player: what the TV's decoder did with it, in the log
     (issue #346: channels that "played" by every measure here while the screen stayed black; frames decoded and
     dropped, and the clock moving, tell a decoder showing nothing from a stream not arriving). */
  function pictureCheck(my, s) {
    if (!cur || !cur.live || cur.timeshift || !s || (s.kind !== 'ts' && s.kind !== 'hls')) return;
    var t0 = video.currentTime, f0 = framesShown();
    setTimeout(function () {
      if (my !== token || st !== s || !video) return;
      var q = null; try { q = video.getVideoPlaybackQuality ? video.getVideoPlaybackQuality() : null; } catch (e) {}
      var shown = framesShown(), dropped = q ? q.droppedVideoFrames : video.webkitDroppedFrameCount;
      Log.info('player', 'Picture check after 6 s: ' + (shown >= 0 ? (shown - Math.max(0, f0)) + ' frames decoded' : 'frame count unknown') + (typeof dropped === 'number' ? ', ' + dropped + ' dropped' : '') +
        ', clock moved ' + (video.currentTime - t0).toFixed(1) + 's, ' + video.videoWidth + 'x' + video.videoHeight + (video.paused ? ', paused' : '') + (s.kind === 'ts' && cur.tsMime ? ' (' + cur.tsMime + ')' : ''));
    }, 6000);
  }
  function framesShown() {
    try {
      var q = video.getVideoPlaybackQuality ? video.getVideoPlaybackQuality() : null;
      var n = q ? q.totalVideoFrames : video.webkitDecodedFrameCount;
      return typeof n === 'number' ? n : -1;
    } catch (e) { return -1; }
  }
  function soundOnly(now, myToken) {
    if (st.picChecked || !st.startedAt || (st.kind !== 'ts' && st.kind !== 'hls')) return false;
    var n = framesShown();
    if (n > 0) { st.picChecked = true; try { if (!localStorage.getItem(FRAMES_SEEN)) localStorage.setItem(FRAMES_SEEN, '1'); } catch (e) {} return false; }
    var seen = false; try { seen = localStorage.getItem(FRAMES_SEEN) === '1'; } catch (e) {}
    if (n !== 0 || !seen || now - st.startedAt < 5000 || !video.videoWidth) return false;
    st.picChecked = true;
    var np = lateEngine(st.kind, true);
    if (!np) return false;
    Log.warn('player', 'Sound but no picture after 5 s on the ' + ENGINE_NAMES[st.kind] + '; trying the ' + ENGINE_NAMES[np]);
    useEngine(np);
    reconnect(myToken, 'No picture, only sound');
    return true;
  }
  // Which engine to try after one failed, by what's tried already and the stream's format, or null when none is left.
  function lateEngine(failed, format) {
    if (isFile() && !/\.m3u8(\?|$)/i.test(cur.origUrl || cur.url) && !hlsOnly()) return null;   // a movie file has one pipeline
    cur.late = cur.late || {};
    cur.late[failed] = 1;
    var isHlsUrl = /\.m3u8(\?|$)/i.test(cur.origUrl || cur.url);
    // After a channel has played, a pipeline failing is mostly the connection: its HLS version before the TV player.
    /* DASH: only the TV player is left, and not with a licence (issues #450 to #452: SIC's .mpd was tried on the
       MPEG-TS player, which can't read it). */
    var order = isDash(cur.origUrl || cur.url) ? (cur.ch && cur.ch.drm ? [] : ['native']) : isHlsUrl ? ['hls', 'native'] : !format && cur.live && !cur.timeshift && cur.everPlayed && hlsVariant(cur.origUrl || cur.url) ? ['ts', 'hls', 'native'] : ['ts', 'native', 'hls'];
    for (var i = 0; i < order.length; i++) {
      var k = order[i];
      if (cur.late[k] || (cur.bad && cur.bad[k])) continue;
      /* The TV player refusing a channel once, before anything played, can be a hiccup at the provider: a
         channel the built-in pipelines then show no picture for gets one more try on the TV player before
         ten reconnects on a pipeline that can't show it (issue #73: AR | TYC SPORTS HD, AC-3 sound, the TV
         player refused it once, then HLS showed nothing eleven times over two minutes; the TV player
         played it in 2 s afterwards). */
      if (cur.tried && cur.tried[k] && !(k === 'native' && format && !cur.nativeAgain)) continue;
      if (k === 'ts' && (!(window.mpegts && mse()) || hlsOnly())) continue;
      if (k === 'dash' && !mse()) continue;
      if (k === 'hls' && !(window.Hls && Hls.isSupported() && (isHlsUrl || cur.hlsSniffed || hlsVariant(cur.origUrl || cur.url)))) continue;
      if (k === 'native' && cur.tried && cur.tried.native) cur.nativeAgain = 1;
      return k;
    }
    return null;
  }

  /* A movie that fails again and again at the same spot (issue #51: every reconnect resumed at 2835 s and
     dropped 5 s later, only skipping ahead got past it) has a damaged part, or one the provider can't
     send.  Tries that fail before they play (the provider gone) don't count.  The third failure within 20 s of the same spot skips 10 s past it, and each one after that
     twice as far (up to 2 minutes), never into the last 30 s. */
  function skipBadSpot() {
    if (!isFile() || !cur.everPlayed || !st || !st.started) return;   // only tries that played, then failed
    if (cur.badAt != null && Math.abs(cur.pos - cur.badAt) < 20 + (cur.badSkip || 0)) cur.badN = (cur.badN || 0) + 1;
    else { cur.badAt = cur.pos; cur.badN = 1; cur.badSkip = 0; }
    if (cur.badN < 3) return;
    var skip = Math.min(120, 10 * Math.pow(2, cur.badN - 3)), dur = video && isFinite(video.duration) ? video.duration : 0;
    if (dur && cur.pos + skip > dur - 30) return;
    cur.badSkip = (cur.badSkip || 0) + skip;
    cur.startAt = cur.pos + skip;
    Log.warn('player', 'Failed ' + cur.badN + ' times near ' + Math.round(cur.badAt) + 's; skipping ' + skip + 's ahead');
    playSay('Skipped ' + skip + ' seconds past a part of this video that won\'t play');
  }

  /* Reconnects after a stall or an error: from where a movie got to, or live again for a channel, after a wait that
     grows with each try, and moves to another engine or gives up after enough tries. */
  function reconnect(myToken, why) {
    if (myToken !== token || !cur) return;
    var now = Date.now();
    // Movies and catch-up continue from where they got to, not from the start.
    if (!cur.live && !cur.timeshift && isFile() && !cur.conv && st && st.started && st.from != null) {
      // Never behind where this try started (a reconnect went back 280 s, issue #57), and by the clock when
      // the TV player's own time lags far behind what has played.
      var clock = st.from + (st.playMs || 0) / 1000;
      if (clock > cur.pos + 20) { Log.warn('player', 'The TV player says ' + Math.round(cur.pos) + 's but it has played to about ' + Math.round(clock) + 's; continuing from there'); cur.pos = clock; }
      if (cur.floor && cur.pos < cur.floor) cur.pos = cur.floor;
    }
    if (!cur.live && !cur.timeshift && cur.pos > 5) { cur.startAt = cur.pos; skipBadSpot(); }
    if (!holding && cur.everPlayed) holdFrame();
    teardown();
    clearTimeout(cur.timer);              // several error events for one failure = one reconnect
    /* MPEG-TS or HLS, per channel, whichever holds up (issue #47).  A live channel that drops twice in three
       minutes on one, or trickles in too slowly to keep up (early()), switches to the other: HLS comes in
       short pieces and often rides out a shaky connection better, and some channels are the other way
       round.  At most 3 switches in 10 minutes, so a channel bad on both settles instead of bouncing.  A
       switch starts a fresh reconnect budget on the new format (before, a switch on the last reconnect of
       the budget was overridden by "Still failing", which went to the TV player and back to MPEG-TS).
       Remembered for this channel (preferHls, and playmemo.js across restarts). */
    // (Not when the provider answered with an error: that is the provider having trouble, not the stream format.)
    // The format just switched to fails before it ever played (no HLS version at this provider, or one
    // that never shows a picture): back to the one that played, and no more switching for this channel.
    if (cur.swapFrom && !cur.swapPlayed && st && !st.started && st.kind !== cur.swapFrom) {
      var http = /^The provider answered (\d+)/.exec(why);
      Log.info('player', (st.kind === 'native' ? 'The TV player doesn\'t play it' : 'Its ' + (st.kind === 'hls' ? 'HLS' : 'MPEG-TS') + ' version doesn\'t play') + ' here (' + (http ? 'HTTP ' + http[1] : why.replace(/, (retrying|reconnecting)$/, '').toLowerCase()) + '); back to ' + (cur.swapFrom === 'ts' ? 'MPEG-TS' : cur.swapFrom === 'hls' ? 'HLS' : 'the TV player'));
      if (st.kind === 'hls') delete preferHls[cur.origUrl || cur.url];
      cur.bad = cur.bad || {}; cur.bad[st.kind] = 1;
      useEngine(cur.swapFrom); cur.swapFrom = null; cur.noSwap = true; cur.tried = null; cur.late = null; cur.retries = 0;
    }
    /* (Nor a try that never showed a picture: the no-picture steps in tick() pick the next pipeline, and a
       format that had no picture on this channel is not switched back to (issue #66: HLS no picture counted as
       a drop and went back to MPEG-TS, which had just shown no picture either).) */
    else if (cur.live && !cur.timeshift && cur.everPlayed && !cur.noSwap && st && (st.kind === 'ts' || st.kind === 'hls') && !/^The provider answered/.test(why) && !(!st.started && /^No video yet/.test(why))) {
      var orig = cur.origUrl || cur.url, frozen = /keeps freezing/.test(why), trickle = frozen || /slowed down/.test(why), other = st.kind === 'ts' ? 'hls' : 'ts';
      cur.drops = (cur.drops || []).filter(function (x) { return now - x < 180000; }); cur.drops.push(now);
      cur.swaps = (cur.swaps || []).filter(function (x) { return now - x < 600000; });
      if ((trickle || cur.drops.length >= 2) && cur.swaps.length < 3 && engineOk(other) && !(cur.bad && cur.bad[other]) && !(cur.noPic && cur.noPic[other]) && (other === 'ts' || hlsVariant(orig) || /\.m3u8(\?|$)/i.test(orig))) {
        Log.info('player', 'This channel ' + (frozen ? 'keeps freezing' : trickle ? 'is trickling in' : 'dropped ' + cur.drops.length + ' times in 3 minutes') + ' on ' + (st.kind === 'ts' ? 'MPEG-TS' : 'HLS') + '; switching to its ' + (other === 'ts' ? 'MPEG-TS' : 'HLS') + ' version');
        useEngine(other); cur.swapFrom = st.kind; cur.swapPlayed = false;
        if (other === 'hls') preferHls[orig] = 1; else delete preferHls[orig];
        cur.drops = []; cur.swaps.push(now);
        cur.tried = null; cur.late = null; cur.retries = 0;
      }
    }
    // No network: don't spend the budget.  Wait for it to come back, checking every few seconds.
    if (navigator.onLine === false) {
      Log.warn('player', 'Network is down; waiting for it before reconnecting');
      cur.offline = true;
      state('buffering', 'No network.  Waiting for it to come back');
      cur.timer = setTimeout(function () { if (myToken === token && cur) { if (navigator.onLine === false) reconnect(myToken, why); else { cur.offline = false; start(myToken); } } }, 3000);
      return;
    }
    cur.offline = false;
    cur.lastWhy = why;                     // for the spinner on the next try (attemptText)
    cur.retries++;
    // Past the budget, a channel that played keeps trying slowly ("Reconnect 20/10" read as a bug in a report).
    Log.warn('player', 'Reconnect ' + cur.retries + (cur.retries > cur.p.retries ? ' (past the ' + cur.p.retries + ' quick tries)' : '/' + cur.p.retries) + ': ' + why);
    var delay;
    /* Halfway through the retries the next player in line gets its turn (discussion #36): before, every retry went
       to the same player and another was only tried once all of them failed, most of a minute later.  Once per
       trouble: a player that then shows nothing goes back to the one that had played (swapFrom). */
    if (cur.retries === Math.max(2, Math.ceil(cur.p.retries / 2)) && cur.retries < cur.p.retries && !cur.halfSwitched && !cur.slow && !cur.lastFailHttp && st && !cur.noSwap) {
      cur.halfSwitched = true;
      var half = lateEngine(st.kind);
      if (half && half !== st.kind) {
        Log.info('player', 'Halfway through the retries; trying the ' + ENGINE_NAMES[half]);
        if (cur.live && !cur.timeshift && cur.everPlayed) { cur.swapFrom = st.kind; cur.swapPlayed = false; }
        useEngine(half);
      }
    }
    /* "Not found" over and over (issue #310: a channel kept trying a 404 every 6 s for minutes after the provider
       changed): the provider says the channel is gone, not down.  Past GONE_MAX in a row the slow retrying stops. */
    cur.gone = /^The provider answered (404|410)\b/.test(why) ? (cur.gone || 0) + 1 : 0;
    if (cur.retries > cur.p.retries) {
      var alt = cur.slow || cur.lastFailHttp ? null : lateEngine(st ? st.kind : '');
      if (alt) {
        Log.info('player', 'Still failing; trying the ' + ENGINE_NAMES[alt]);
        if (cur.live && !cur.timeshift && cur.everPlayed && st) { cur.swapFrom = st.kind; cur.swapPlayed = false; }
        useEngine(alt); cur.retries = Math.floor(cur.p.retries / 2);
      } else if (cur.live && !cur.timeshift && cur.everPlayed && now - (cur.slowSince || now) < SLOW_FOR && cur.gone < GONE_MAX) {
        if (!cur.slowSince) { cur.slowSince = now; Log.warn('player', 'Channel keeps failing; retrying every ' + SLOW_EVERY / 1000 + 's'); emit('trouble', 'stopped'); }
        releaseFrame();                    // a long outage: no frozen picture for minutes
        cur.slow = 'The channel stopped.  Still trying to get it back';
        state('buffering', cur.slow);
        cur.timer = setTimeout(function () { start(myToken); }, now - cur.slowSince < SLOW_FAST_FOR ? SLOW_FAST : SLOW_EVERY);
        return;
      } else {
        Log.error('player', 'Gave up after ' + cur.p.retries + ' reconnects' + (cur.slowSince ? ' and ' + Math.round((now - cur.slowSince) / 60000) + ' minutes of retrying' : '') + (cur.gone >= GONE_MAX ? ' (the provider said Not found ' + cur.gone + ' times in a row)' : '') + '  ' + cur.url);
        state('error', oneConnBusy() || (cur.gone >= GONE_MAX && !isFile() ? 'The provider says this channel isn\'t there any more (Not found).  Reload the channel list, or try another channel.' : '') || (isFile() ? (cur.everPlayed ? CLOSED : 'This video stopped loading.  Press OK to try again.') : 'This channel stopped responding.  Press OK to try again, or try another channel.'));
        cur.failed = true;
        return;
      }
    }
    state('buffering', why);
    // Exponential backoff with jitter, so a TV and its neighbours don't all hit the provider at once.
    delay = Math.min(5000, 300 * Math.pow(2, Math.max(0, cur.retries - 1))) * (0.8 + Math.random() * 0.4);
    // Memory-safe: give the old player's video memory a moment to go before the new one fills up.
    if (memSafe()) delay = Math.max(delay, 1000);
    cur.timer = setTimeout(function () { start(myToken); }, delay);
  }

  /* The cushion a refill aims for: the profile's refill target plus what this channel has earned
     by running dry before (kept across reconnects of the same channel). */
  // How far ahead a live stream may get before TiviBro stops reading it (issue #76).  A real live channel sends a
  // burst of 10 to 40 s at the start and then real time, so this only catches streams faster than real time.
  function aheadLimit(p) { return memSafe() ? Math.max(60, p.ahead * 3) : Math.max(180, p.ahead * 4); }
  function capFor(p) { return Math.max(p.refill, Math.min(p.ahead * 0.6, 20)); }
  function refillGoal() { var p = cur.p; return Math.min(capFor(p), p.refill + (cur.boost || 0)); }
  /* Is the stream trickling in too slowly to ever keep up?  The end of what is buffered is sampled every
     tick; over the last 30 seconds it should move about as fast as the clock.  Only a steady trickle
     counts: data that keeps coming, at under half of real time, with the cushion nearly gone.  A stall
     (nothing for 6 seconds or more) or a slow patch that catches up again is left to the refill, which
     keeps the burst that usually follows (the chaos soak showed reconnecting then loses it). */
  var freezes = {};             // channel -> when its picture froze with data in hand, the last 10 minutes
  var EARLY_RATE = 0.5, EARLY_WIN = 30000, EARLY_GAP = 6000, EARLY_EVERY = 120000;
  /* Spots a live stream arriving slower than real time (a trickle over 30 s, not a stall): reconnects before the
     buffer runs dry, and grows the buffer for this provider. */
  function early(now, ahead, p) {
    if (!st.started || st.refilling || video.seeking || video.paused || st.userPaused) { st.arr = null; return false; }
    var arr = st.arr || (st.arr = []), end = bufferEnd();
    arr.push([now, end]);
    while (arr.length > 2 && now - arr[1][0] >= EARLY_WIN) arr.shift();
    if (now - arr[0][0] < EARLY_WIN || now - (cur.earlyAt || 0) < EARLY_EVERY || now - st.at < EARLY_WIN) return false;
    // An HLS stream with several qualities lowers its own quality instead.
    if (st.kind === 'hls' && eng && eng.levels && eng.levels().length > 1 && eng.auto && eng.auto()) return false;
    var rate = (end - arr[0][1]) / ((now - arr[0][0]) / 1000);
    if (rate >= EARLY_RATE || rate < 0.05 || ahead > Math.max(2.5, p.refill) || ahead < 0.8) return false;
    // A trickle, not a stall: something arrived at least every few seconds the whole time.
    for (var i = 1, since = arr[0][0]; i < arr.length; i++) {
      if (arr[i][1] > arr[i - 1][1] + 0.01) since = arr[i][0];
      else if (arr[i][0] - since > EARLY_GAP) return false;
    }
    cur.earlyAt = now; st.arr = null;
    Log.warn('player', 'The stream is arriving at ' + Math.round(rate * 100) + '% of real time with ' + ahead.toFixed(1) + 's left; reconnecting before it runs out');
    if (window.PlayMemo) PlayMemo.ranDry(memoHost());
    grow(p);
    return true;
  }
  function grow(p) {
    if (cur.preview) return;
    var before = cur.boost || 0;
    cur.boost = Math.min(capFor(p) - p.refill, before + Math.max(1.5, p.refill * 0.75));
    cur.boostAt = Date.now();
    if (cur.boost > before) Log.info('player', 'This channel keeps running dry; cushion raised to ' + refillGoal().toFixed(1) + 's');
    if (cur.live && !cur.timeshift && !cur.tshift && window.PlayMemo) PlayMemo.boost(cur.ch, cur.boost);
  }

  /* The player's watchdog, every half second while something plays: how far ahead it has buffered, whether the
     picture moves, when it stalled or ran dry, and what to do about it (wait, catch up to live, reconnect or try
     another engine).  Also keeps the live pause and converted movie's times right. */
  function tick(myToken) {
    if (myToken !== token || !st || !video) return;
    var now = Date.now(), ahead = bufferedAhead(), t = video.currentTime;
    var p = cur.p;
    // Live pause: a reconnect picks up where it was in the drive's copy, not where the pause began.
    if (cur.tshift && st.started && t > 0 && !video.seeking) cur.tsFrom = t;
    // A converted movie: does the TV's player show the movie's own times, or count from the seek?
    if (cur.conv && st.started && !cur.conv.checked && t > 0) {
      cur.conv.checked = true; cur.conv.played = true;
      if (cur.conv.t > 5 && t > cur.conv.t / 2) { cur.conv.base = 0; video._tbOffset = 0; Log.info('player', 'The TV player shows the movie\'s own times'); }
      else if (st.kind !== 'native' && cur.conv.t > 0 && Convert.first) firstFrame(myToken, cur.conv);
    }
    /* The TV's player can change its mind (The Polar Express on the C2: the movie's own time on the first look, then
       counting from the seek again, so the next ◀ went to 0 s and the movie started over).  Whichever reading is
       nearer where the movie was is the right one, every look. */
    else if (cur.conv && st.kind === 'native' && st.started && cur.conv.checked && cur.conv.t > 5 && t > 0 && !video.seeking && isFinite(cur.pos)) {
      var asOwn = t, asSeek = t + cur.conv.t, own = cur.conv.base === 0, gap = Math.min(20, cur.conv.t / 2);
      var flip = own ? Math.abs(asSeek - cur.pos) + gap < Math.abs(asOwn - cur.pos) : Math.abs(asOwn - cur.pos) + gap < Math.abs(asSeek - cur.pos);
      /* Only when two looks in a row agree: one odd reading from a box's player (a rebuffer) moved the subtitles a
         whole seek away until the next look, and they vanished and came back. */
      cur.conv.flips = flip ? (cur.conv.flips || 0) + 1 : 0;
      if (cur.conv.flips >= 2 && own) { cur.conv.flips = 0; cur.conv.base = cur.conv.t; video._tbOffset = cur.conv.t; Log.info('player', 'The TV player counts from the seek again (' + Math.round(t) + 's in)'); }
      else if (cur.conv.flips >= 2) { cur.conv.flips = 0; cur.conv.base = 0; video._tbOffset = 0; Log.info('player', 'The TV player shows the movie\'s own times now'); }
    }
    // (Not while one odd look waits for a second: cur.pos is what the next look is measured against.)
    if (st.started && video.readyState > 0 && !video.seeking && !(cur.conv && cur.conv.flips)) cur.pos = t + base();
    /* A movie's place by the clock too: how long it has been playing since this try started there.  The TV
       player can report a time that lags far behind on a file it can't seek in precisely (issue #57: a
       resume at 3110 s reported 2828 s, and every reconnect after went back there), or stop updating it. */
    if (isFile() && !cur.conv && st.started && st.from != null) {
      if (st.lastTick && !video.paused && !st.userPaused && video.readyState >= 3 && now - st.lastTick < 2000) st.playMs = (st.playMs || 0) + (now - st.lastTick);
      st.lastTick = now;
    }
    applyDisplay();               // the picture's own size arrives with the first frame (Aspect)
    var goal = refillGoal();
    var endNow = bufferEnd();
    if (endNow > (st.growEnd || 0) + 0.05) { st.growEnd = endNow; st.growAt = now; } else if (endNow < (st.growEnd || 0) - 1) { st.growEnd = endNow; st.growAt = now; }
    // The most this stream has held: a live channel only banks what the provider sends ahead of real time
    // (often well under the profile's read-ahead), so buffer info shows what this one really reaches.
    // Only a real figure: the TV's player can report a live stream buffered to no end ("most Infinitys", discussion #398).
    if (st.started && isFinite(ahead) && ahead > (st.most || 0)) st.most = ahead;
    if (p.full && st.started && now - (st.fitAt || 0) > 10000) { st.fitAt = now; memFit(p); }
    /* Far more buffered than any live channel sends ahead (issue #76): the stream comes faster than real time.  Stop
       reading, play what is buffered, and reconnect when it runs low, the same as when the provider hangs up. */
    if (cur.live && !cur.timeshift && st.started && !st.pendingReconnect && !st.held && eng && eng.hold && ahead > aheadLimit(p)) {
      st.held = true;
      if (eng.hold()) {
        st.pendingReconnect = true;
        Log.info('player', 'The provider sent ' + Math.round(ahead) + 's ahead, faster than real time; stopped reading to save memory, playing it, then reconnecting');
      }
    }
    /* A movie or episode whose buffer stopped growing with under 25 s left: mpegts stopped reading when the TV's
       picture buffer filled and won't go on by itself.  Asked to read again, at most every 15 s. */
    if (!cur.live && !cur.timeshift && st.started && eng && eng.resume && ahead < 25 && st.growAt && now - st.growAt > 8000 && now - (st.resumedAt || 0) > 15000) {
      st.resumedAt = now;
      if (eng.resume()) Log.info('player', 'Reading the stream again with ' + Math.round(ahead) + 's left in the buffer');
    }
    emit('stats', lastStats = { ahead: ahead, target: st.started ? goal : p.prebuffer, cushion: cur.boost || 0, engine: eng ? eng.name : '', info: eng ? eng.info() : '',
      res: video.videoHeight ? video.videoHeight + 'p' : '', state: st.state, most: st.most || 0, cap: p.ahead,
      profile: p.label, startMs: cur.startMs || 0, dataMs: cur.dataMs || 0, picMs: cur.picMs || 0 });

    // 1. Prebuffer before the first frame.
    if (!st.started) {
      // Where a start spends its time: the first video data, the first picture, then the buffer.
      if (!st.tData && video.buffered.length && bufferEnd() > 0) st.tData = now;
      if (!st.tPic && video.readyState >= 2) st.tPic = now;
      // Live streams often buffer from a timestamp after 0 (e.g. 1.4s).  Measure from the start of
      // what is buffered, and move the playhead there before playing.
      var bf = video.buffered, first = bf.length ? bf.start(0) : 0;
      if (bf.length && video.currentTime < first) ahead = bf.end(0) - first;
      /* Audio sync moves the sound (or the picture) on: nothing has both at 0, the video never gets a frame there
         (readyState 1) and the start waited forever.  Go to where both are, as the start does below. */
      if (bf.length && video.currentTime < first - 0.01 && video.readyState < 2 && ahead > 0.3 && syncing()) { try { video.currentTime = first + 0.05; } catch (e) {} }
      // After this channel has run dry, reconnects wait for the bigger cushion too (capped so a
      // reconnect never sits for long).
      var need = cur.boost && cur.everPlayed && cur.starved ? Math.min(Math.max(p.prebuffer, refillGoal()), p.prebuffer + 2) : p.prebuffer;
      var ready = video.readyState >= 2 && (ahead >= need || now - st.at > (cur.server ? SERVER_QUIET : 4000) + need * 1000);
      /* Already playing (its clock has run on a second since the first picture): it shows, so it has started.  The box's
         own player plays as soon as it can, and a window brought to fullscreen before its start ended waited for the
         fullscreen cushion with "Tuning" over the moving picture for 4 to 5 s. */
      if (st.clock0 == null && video.readyState >= 2) st.clock0 = video.currentTime;
      if (!ready && st.clock0 != null && !video.paused && video.currentTime - st.clock0 > 1) ready = true;
      // A movie resuming part way through: the TV player buffers at the new spot after the seek (not one a server
      // converts: that waits for its cushion like any start).
      if (cur.startAt && isFile() && !cur.server && video.readyState >= 1) ready = true;
      if (ready) {
        st.started = true; st.lastMove = now; st.startedAt = now;
        if (!cur.audioPicked) { cur.audioPicked = true; preferAudio(); }
        if (cur.conv) Log.info('player', 'Converted sound playing from ' + Math.round(cur.conv.t) + 's');
        if (cur.slow) { Log.info('player', 'Channel is back after ' + Math.round((now - cur.slowSince) / 1000) + 's'); playSay('Back on air'); }
        // Playing: clears the "not playing lately" mark.  Also when it plays again after a failure was counted in
        // this same session (OK on "try again", or it came back by itself), not only on the first start (#36).
        if (cur.live && (!cur.everPlayed || cur.deadFailed) && window.DeadList) { DeadList.played(cur.ch, cur.origUrl || cur.url); cur.deadFailed = false; }
        if (cur.swapFrom) cur.swapPlayed = true;
        cur.slow = ''; cur.lastWhy = ''; cur.everPlayed = true; cur.failed = false; cur.httpFails = 0; cur.lastHttp = 0; cur.starved = false; cur.lastFailHttp = false;
        cur.startMs = now - st.at; cur.dataMs = st.tData ? st.tData - st.at : 0; cur.picMs = st.tPic ? st.tPic - st.at : 0;
        if (window.ProvStatus) ProvStatus.note(cur.origUrl || cur.url, true);
        lastPlay[plKey(cur && cur.ch)] = now;
        Log.info('player', 'Playing after ' + (now - st.at) + 'ms with ' + ahead.toFixed(1) + 's buffered' + (ahead < p.prebuffer ? ' (prebuffer timed out)' : '') + (video.videoHeight ? ', ' + video.videoWidth + 'x' + video.videoHeight : '') +
          (cur.dataMs ? ' (first data ' + cur.dataMs + 'ms, first picture ' + (cur.picMs || cur.dataMs) + 'ms)' : ''));
        pictureCheck(token, st);
        if (cur.live && !cur.timeshift && !cur.tshift && window.PlayMemo) {
          if (!channelEngine(cur.ch)) PlayMemo.worked(cur.ch, st.kind, cur.usual);
          PlayMemo.started(memoHost());
          if (cur.dataMs && PlayMemo.firstData && !cur.hungRetried) PlayMemo.firstData(memoHost(), cur.dataMs);   // for hungStart
          /* Asked again and the second connection was as slow (Chaos Slow Start: every connection waits 8 s): the channel
             is slow, not the connection, so hungStart leaves it be from now on.  Quick after asking again: it helped. */
          if (cur.hungRetried && PlayMemo.setSlowStart) PlayMemo.setSlowStart(cur.ch, (cur.dataMs || cur.startMs) > HUNG_MIN);
        }
        if (bf.length && video.currentTime < first && !cur.startAt) { try { video.currentTime = first + 0.05; } catch (e) {} }
        st.growAt = now;
        if (!cur.live) { st.from = cur.startAt || cur.pos || 0; st.playMs = 0; }
        if (cur.startAt && !cur.live) { try { if (Math.abs(video.currentTime - cur.startAt) > 1.5) video.currentTime = cur.startAt; } catch (e) {} cur.pos = cur.startAt; cur.floor = Math.max(cur.floor || 0, cur.startAt); cur.startAt = 0; }
        if (st.userPaused) return;
        var pr = playIt();
        if (pr && pr.catch) pr.catch(function () {});
      /* A media server's converter (cur.server) gets until after its own "start on what there is" time (SERVER_QUIET,
         above): a slow server's first pieces (a Jellyfin seek restarts its converter, about 13 s on a busy one) were
         given up on at 23 s with 6 s already buffered, just before they would have played. */
      /* The rewind buffer (cur.tshift) is the channel's copy on the TV's own drive: it starts in a second or two, so
         once it has played, 6 s without a picture is the copy's player stuck, not the provider (a provider drop left HLS at 0.1 s
         buffered across a break in the copy for 19 s, twice, before the TV player played it at once). */
      } else if (hungStart(now)) {
        cur.hungRetried = true;
        Log.warn('player', 'Nothing came on this connection after ' + Math.round((now - st.at) / 1000) + 's (this provider usually answers in ' + (PlayMemo.firstDataUsual(memoHost()) / 1000).toFixed(1) + 's): asking again');
        return reconnect(myToken, 'Nothing came on the first connection, asking again');
      } else if (ac3Stuck(now, ahead, myToken)) { return;
      } else if (now - st.at > (cur.swapFrom && !cur.swapPlayed ? 8000 : cur.server ? SERVER_QUIET + 8000 + need * 1000 : cur.tshift && cur.everPlayed ? 6000 + need * 1000 : 15000 + need * 1000) ||
          // The demuxer knows what the stream is (its codecs came) but after 8 s nothing it made could be
          // buffered: a format this pipeline can't play here, not a slow connection (issue #56: ESPN 3 ARG,
          // MP3 sound, 17 s twice on MPEG-TS, then the TV player played it in 1.3 s).  The same for HLS once its
          // first piece is read (issue #65: 17 s twice on HLS for each of several channels, then the TV player in 1.5 s).
          ((st.kind === 'ts' || st.kind === 'hls') && st.gotInfo && video.readyState >= 1 && ahead === 0 && !video.buffered.length && now - st.at > 8000)) {
        var fmtFail = (st.kind === 'ts' || st.kind === 'hls') && st.gotInfo && !video.buffered.length;
        if (fmtFail) { cur.noPic = cur.noPic || {}; cur.noPic[st.kind] = Math.max(1, cur.noPic[st.kind] || 0); }
        Log.warn('player', 'No playable video after ' + (now - st.at) + 'ms (readyState ' + video.readyState + ', buffered ' + ahead.toFixed(1) + 's)');
        /* No picture twice in a row on one pipeline is the stream's format, not the connection (issue #53: a
           channel whose sound only the TV's own player could play took nine tries, two and a half minutes,
           before TiviBro tried another pipeline).  The next one is tried straight away; whichever plays is
           remembered for the channel (playmemo.js). */
        cur.noPic = cur.noPic || {};
        cur.noPic[st.kind] = (cur.noPic[st.kind] || 0) + 1;
        if (afterVod() && st.kind === 'hls' && !video.buffered.length) {
          if (!cur.vodWaitSaid) { cur.vodWaitSaid = true; Log.info('player', 'Just after a movie on this portal: waiting for it to let the movie go, on the same player'); }
          return reconnect(myToken, 'The provider is still closing the movie (one stream at a time), waiting');
        }
        /* Through the audio converter, the converted stream is all the built-in player gets, whatever engine is
           picked: a channel whose picture never came that way looped on "trying the TV player" for minutes
           (discussion #248, an AC-3 channel on a 1 GB TV), as the converter put the same engine back each time.  Twice
           without a picture there: the channel as it is, on the other players. */
        if (cur.conv && !cur.conv.played && cur.noPic[st.kind] >= 2) return convFailed(myToken, 'no picture twice through the converter');
        // On the rewind buffer once is enough (the copy is there; see the 6 s above).
        if ((cur.noPic[st.kind] >= 2 || (cur.tshift && cur.everPlayed && st.kind === 'hls')) && !cur.swapFrom) {
          // A format the built-in pipelines can't show goes to the TV player first, also for a channel that is
          // back from its other versions (issue #66: HLS, MPEG-TS and HLS again, 53 s, before the TV player).
          var np = lateEngine(st.kind, fmtFail);
          if (np) { Log.info('player', 'No picture twice on the ' + ENGINE_NAMES[st.kind] + '; trying the ' + ENGINE_NAMES[np] + (cur.nativeAgain && np === 'native' ? ' again' : '')); useEngine(np); cur.retries = Math.max(0, cur.retries - 2); }
        }
        reconnect(myToken, 'No video yet, retrying');
      }
      return;
    }

    // Seeking a movie: the TV player is fetching the new spot, which is not a stall.
    if (video.seeking) {
      if (!st.seekSince) st.seekSince = now;
      if (now - st.seekSince < 15000) { st.lastMove = now; return; }
    } else { if (st.seekSince) st.seekDone = now; st.seekSince = 0; }

    /* 2b. A hole or a timestamp jump right ahead while it plays: hop it before the picture stops.  Waiting for the
       stall below froze the picture for most of a second at each one, a hiccup every 10 to 20 s on a provider whose
       clock jumps that often (issue #346).  Also with nothing left where the playhead is (ahead 0): the picture has just
       run off the end of a piece while the next one already waits a little further on.  Reports on HEVC channels still
       showed "Stream timestamps jumped" every 10 s, half a second after each stop, and never a hop here. */
    if (!isFile() && st.started && !st.userPaused && !video.paused && !video.seeking && ahead < 0.5 && hopAhead(t, now)) return;
    // 3. Timestamp jump: new video is arriving somewhere else on the timeline.  Follow it.
    if (!isFile() && !st.userPaused && (now - st.lastMove > 500 || ahead < 0.5)) {
      var jt = jumpTarget(t);
      if (jt) {
        Log.info('player', 'Stream timestamps jumped by ' + (jt.start - t).toFixed(1) + 's; following the stream');
        st.arr = null;
        try { video.currentTime = jt.start + 0.05; } catch (e) {}
        st.lastMove = now; st.lastT = -1; st.jumps = (st.jumps || 0) + 1;
        if (st.refilling) { st.refillSince = now; }
        return;
      }
    } else if (!isFile() && video.buffered.length > 1) jumpTarget(t);    // keep the growth baseline current

    // Live TV paused longer than the buffer can hold: let the connection go rather than have it
    // time out or overflow, and come back at the live edge on play.
    if (st.userPaused && cur.live && !cur.timeshift && !cur.tshift && !st.parked && now - st.pausedAt > Math.max(30, p.ahead) * 1000) {
      Log.info('player', 'Live TV paused for ' + Math.round((now - st.pausedAt) / 1000) + 's; closing the stream until play');
      st.parked = true;
      teardown();
      return;
    }

    // 2. Refill goal: once dry, stay paused until there's a real cushion (a converted movie at its end has ended).
    if (st.refilling && convAtEnd(t)) { Log.info('player', 'Converted movie reached its end at ' + Math.round(t + base()) + 's'); clearInterval(wd); wd = 0; state('ended'); return; }
    if (st.refilling) {
      // Resume at the full goal, or after 4s once the profile's own target is there: a refill
      // should never become a long wait just because the cushion grew.
      var waitMax = cur.server ? SERVER_QUIET + goal * 1000 : 6000 + goal * 1000;
      if (ahead >= goal || (ahead >= p.refill && now - st.refillSince > 4000) || now - st.refillSince > waitMax) {
        st.refilling = false; st.lastMove = now;
        if (eng && eng.edge && cur.live && !cur.timeshift && !cur.tshift) eng.edge();
        var pr2 = playIt(); if (pr2 && pr2.catch) pr2.catch(function () {});
        state('playing');
      } else if (st.kind === 'native' && isFile() && ahead >= NATIVE_HOLD && now - (st.growAt || st.refillSince) > 6000) {
        /* The TV's own player, paused for a refill, reads only so far ahead and then stops: a 4K film at 18 Mbps from a
           far Plex server held 10 s and never the 18 asked, so after 20 s it was called "no data" and reconnected, again
           and again (The Odyssey on a C2, Dec 21).  What it holds is what it will hold: play on. */
        Log.info('player', 'The TV\'s player holds ' + ahead.toFixed(1) + 's ahead and reads no further while paused; playing on');
        st.refilling = false; st.lastMove = now;
        var pr3 = playIt(); if (pr3 && pr3.catch) pr3.catch(function () {});
        state('playing');
      } else if (now - st.refillSince > 3000 && now - (st.growAt || st.refillSince) > (cur.server ? SERVER_QUIET : 4000)) {
        // Nothing has arrived for 4s: the provider stopped sending.  A fresh connection usually
        // comes with a burst, so reconnect rather than wait it out.  A far Plex server's film goes through the
        // helper's read-ahead instead (spoolFar), which a fresh connection to the TV's player wouldn't help.
        if (spoolFar(myToken)) return;
        st.refilling = false;
        cur.starved = true;
        reconnect(myToken, 'No data from the provider, reconnecting');
      } else if (now - st.refillSince > (cur.server ? Math.max(p.stall, 30) : p.stall) * 1000 && ahead < 0.2) {
        st.refilling = false;
        cur.starved = true;
        reconnect(myToken, 'Stream stalled, reconnecting');
      }
      return;
    }

    if (st.pendingReconnect && ahead < Math.max(2, p.prebuffer)) { st.pendingReconnect = false; reconnect(myToken, 'Reconnecting'); return; }
    if (isFile() && video.ended) {
      // The TV player sometimes reports "ended" when the connection drops mid-film.
      var d = cur.conv ? cur.conv.dur : video.duration, te = t + base();
      if (isFinite(d) && d > 120 && te < d - 30) { Log.warn('player', 'Video ended at ' + Math.round(te) + 's of ' + Math.round(d) + 's; treating it as a dropped connection'); cur.pos = te; reconnect(myToken, 'Connection dropped, reconnecting'); return; }
      clearInterval(wd); wd = 0; state('ended'); return;
    }
    // 5. Arriving slower than it plays: reconnect while there is still a cushion (the last picture
    //    stays on screen), rather than playing it down to nothing and then waiting for data that
    //    isn't coming.  Live channels only, a while after the start, at most once every 2 minutes.
    if (cur.live && !cur.timeshift && early(now, ahead, p)) {
      cur.starved = true;
      return reconnect(myToken, 'The stream slowed down, reconnecting before it runs out');
    }
    if (t !== st.lastT && !video.paused && soundOnly(now, myToken)) return;
    if (t !== st.lastT && !video.paused) {
      if (cur.live && !cur.timeshift && !cur.tshift && window.PlayMemo && st.watchAt && now - st.watchAt < 2000) PlayMemo.watched(memoHost(), now - st.watchAt);
      st.watchAt = now;
      st.lastT = t; st.lastMove = now;
      if (st.state !== 'playing') state('playing');
      if (!st.healthySince) st.healthySince = now;
      // 30s of clean playback earns the retry budget back; 3 clean minutes halve the extra cushion.
      if (now - st.healthySince > 30000 && (cur.retries || cur.slowSince)) { cur.retries = 0; cur.triedNative = false; cur.slowSince = 0; cur.late = null; cur.halfSwitched = false; }
      if (cur.boost && now - st.healthySince > 180000 && now - (cur.boostAt || 0) > 180000) { cur.boost = Math.round(cur.boost * 5) / 10; cur.boostAt = now; if (cur.boost < 0.5) cur.boost = 0; Log.info('player', 'Clean for 3 minutes; extra cushion now ' + cur.boost + 's'); if (cur.live && !cur.timeshift && !cur.tshift && window.PlayMemo) PlayMemo.boost(cur.ch, cur.boost); }
      return;
    }
    if (video.paused && !st.refilling) {
      // Paused but not by the viewer: a play() the TV rejected, or a decoder hiccup.  Kick it.
      if (!st.userPaused && now - (st.kicked || 0) > 1000) {
        st.kicked = now;
        var pk = playIt(); if (pk && pk.catch) pk.catch(function () {});
      }
      if (st.userPaused) { st.lastMove = now; return; }
    }

    var stuck = now - st.lastMove;
    st.healthySince = 0;
    /* A converted movie that stops in its last seconds has ended: a Dolby Vision conversion's connection is kept
       open after the movie's last byte (service/convert.js dvLength), so the TV player never says "ended" itself;
       its picture just stops on the last frame (seen on a C2: frozen with half a second still buffered). */
    if (stuck > 1500 && convAtEnd(t)) { Log.info('player', 'Converted movie reached its end at ' + Math.round(t + base()) + 's'); clearInterval(wd); wd = 0; state('ended'); return; }
    // 3. Gap jump: a hole just ahead of the playhead.
    if (stuck > 800) {
      var gap = nextRangeStart();
      if (gap > 0) { st.arr = null; Log.debug('player', 'Jumped a ' + (gap - t).toFixed(2) + 's gap in the buffer'); video.currentTime = gap + 0.05; st.lastMove = now; return; }
    }
    /* Ran dry: start a proper refill instead of stutter-playing.  A far Plex server's movie: through the helper instead,
       but not in the first 10 s after a seek, when an empty buffer is the TV player fetching the new spot (Skip intro
       on a C2 went to the helper a second after the jump, then the converter, then back: about 15 s of waiting). */
    var justSeeked = st.seekDone && now - st.seekDone < 10000;
    if (stuck > 600 && ahead < 0.3 && !justSeeked && spoolFar(myToken)) return;
    if (stuck > 600 && ahead < 0.3) {
      st.refilling = true; st.refillSince = now; st.refills = (st.refills || 0) + 1; st.arr = null;
      if (cur.live && !cur.timeshift && window.PlayMemo) PlayMemo.ranDry(memoHost());
      grow(p);
      Log.info('player', 'Buffer ran dry (' + st.refills + ' times this stream); refilling to ' + refillGoal().toFixed(1) + 's');
      video.pause();
      state('buffering');
      return;
    }
    /* 4. Clock stopped with data in hand: decoder problem.  Nudge, recover, then reconnect.  With a second or
       more buffered it is the decoder, not the network, so 3 s is enough to say so (the stall setting, up to
       12 s, is for a buffer that is running low). */
    var frozeAfter = (ahead > 1 ? Math.min(p.stall, 3) : p.stall) * 1000;
    if (stuck > frozeAfter) {
      if (!st.nudged) {
        var froze = 'Picture froze for ' + (stuck / 1000).toFixed(1) + 's with ' + ahead.toFixed(1) + 's buffered';
        /* The picture freezing again and again with plenty buffered (a live channel whose MPEG-TS has
           timestamp jumps, issue: Nick Jr. on a C2 froze on every profile) is the stream, not the buffer:
           the second time in 10 minutes, even after switching away and back, its other format is tried
           (reconnect(), as for a channel that keeps dropping). */
        var fk = (cur.ch && cur.ch.k) || cur.origUrl || cur.url, fl = freezes[fk] = (freezes[fk] || []).filter(function (x) { return now - x < 600000; });
        fl.push(now);
        if (fl.length >= 2 && cur.live && !cur.timeshift && !cur.noSwap && (st.kind === 'ts' || st.kind === 'hls')) {
          Log.warn('player', froze + ', the second time in 10 minutes');
          freezes[fk] = []; return reconnect(myToken, 'The picture keeps freezing on this channel, reconnecting');
        }
        Log.warn('player', froze + '; nudging the decoder');
        st.nudged = 1; video.currentTime = t + 0.1; if (eng && eng.recover) eng.recover(); st.lastMove = now; return;   // (the DASH engine has no recover: issue #498)
      }
      st.nudged = 0;
      reconnect(myToken, 'Picture froze, reconnecting');
    }
  }

  /* Ties the player to the page's video element (once at start): its events, sound on, and quiet logging for the
     stream libraries. */
  function bind(v) {
    video = v;
    // Console logging is real CPU on a TV.  Keep only errors.
    if (window.mpegts && mpegts.LoggingControl) { mpegts.LoggingControl.enableVerbose = false; mpegts.LoggingControl.enableDebug = false; mpegts.LoggingControl.enableInfo = false; mpegts.LoggingControl.enableWarn = false; }
    video.muted = false;
    video.removeAttribute('muted');
    video.addEventListener('error', function () {
      // MSE engines report their own errors; this listener is for the native pipeline.
      if (!cur || !st || st.kind !== 'native' || !video.error || !video.getAttribute('src')) return;
      Log.warn('player', 'TV player error code ' + video.error.code + (video.error.message ? ': ' + video.error.message : '') + '  ' + cur.url);
      var my = token;
      /* A movie or episode that already played here and fails to open again (after a pause, the provider
         closed the connection; the link it handed out may have expired, or it still counts the old
         connection): that is the connection, not the format.  Reconnect at the same spot, never fall
         through to "a format the TV cannot decode" (issue #34). */
      if (cur.conv && !st.started && !cur.conv.played) return convFailed(my, 'TV player error ' + video.error.code);
      if (isFile() && cur.everPlayed) return reconnect(my, 'The provider closed the connection, reconnecting');
      if (st.kind === 'native' && !st.started) {
        // Native refused the container or codec: try the next pipeline, once each.
        fallbackHosts[hostOf(cur.url)] = '';
        var alt = nextEngine('native');
        /* The helper busy: start() plays every pipeline on the TV's player anyway, so "the next pipeline" was the TV's
           player again, refused again, once a second without end (issue #632: a channel the provider answered 403).
           Reconnect instead, which waits between tries and gives up in the end. */
        if (alt && cur.live && !cur.timeshift && Net.busy && !ownHelper(cur.url)) { Log.info('player', 'The TV player refused it while the network helper is busy: trying again after a wait'); return reconnect(my, 'Playback error, reconnecting'); }
        if (alt) { Log.info('player', 'Trying the ' + ENGINE_NAMES[alt] + ' after the TV player refused it'); useEngine(alt); return start(my); }
        return giveUp(my);
      }
      reconnect(my, 'Playback error, reconnecting');
    });
    // The network coming back is the best moment to retry: don't wait out a backoff timer, and
    // pick a channel that gave up back up by itself.
    window.addEventListener('online', function () {
      if (!cur) return;
      if (cur.offline || cur.failed || cur.slow) {
        Log.info('player', 'Network is back; reconnecting now');
        cur.offline = false; cur.failed = false; cur.retries = 0; cur.slowSince = 0; cur.slow = '';
        start(token);
      }
    });
    window.addEventListener('offline', function () { if (cur) Log.warn('player', 'Network went down'); });
  }

  // A channel named as 4K: "4K", "UHD", "2160p", "3840P", or the small-letter ᵁᴴᴰ some lists write.
  function uhdName(ch) { return /(^|[^a-z0-9])(4k|uhd|2160p?|3840p?)([^a-z0-9]|$)|ᵁᴴᴰ/i.test(String((ch && ch.n) || '')); }
  // The pipeline the channel starts on so far (useEngine, PlayMemo), to leave it alone when it's the TV's already.
  function st0Kind() { return cur && (cur.forceKind || cur.usual) || ''; }
  // What played this channel before was another pipeline (PlayMemo): the TV's player didn't, so it isn't forced on it.
  function learntOther(ch) { var m = window.PlayMemo && PlayMemo.get(ch); return !!(m && m.engine && m.engine !== 'native'); }
  /* Plays a channel, movie or catch-up.  Picks the pipeline it starts on (chosen for the channel, learnt, or 4K on a
     TV short of memory), then starts it, or plans the sound converter first for a movie.
     opts: preview, url (override: catch-up / VOD), live (default true), startAt (seconds, VOD resume),
           media (codec facts known up front, Caps shape), urlFn (catch-up: a new URL per connect) */
  function play(ch, opts) {
    opts = opts || {};
    token++;
    if (cur) clearTimeout(cur.timer);
    lastStats = null;                       // no stale numbers from the last channel in Stream info
    var fmt = Store.settings.format, url0 = opts.url || Source.streamUrl(ch, fmt);
    notePlayed();                                    // the channel left behind may still be counted
    var left = cur && (cur.origUrl || cur.url);
    if (left && !cur.live && cur.everPlayed && /\/stalker\/vod\//.test(left)) vodLeft = { stb: stbOf(left), at: Date.now() };
    cur = { ch: ch, url: url0, p: cfg(opts.preview, url0), preview: !!opts.preview, retries: 0, t0: Date.now(),
      forceNative: false, triedNative: false, live: opts.live !== false, startAt: opts.startAt || 0, meta: opts.meta || null,
      timeshift: !!opts.timeshift, urlFn: opts.urlFn || null, pos: opts.startAt || 0,
      tshift: !!opts.tshift, tsFrom: opts.tsFrom != null ? opts.tsFrom : -1,
      knownDur: +(opts.dur || (opts.meta && opts.meta.dur)) || 0,      // a recording's length (an MPEG-TS file says none)
      media: opts.media || (opts.meta && opts.meta.media) || null, opts: opts };
    padConverted();
    // A movie on a live channel that's in Plex, Jellyfin or the provider's movies: offered from the start (fromstart.js).
    if (window.FromStart) { if (cur.live && !cur.timeshift && !cur.tshift) FromStart.tuned(ch); else FromStart.left(); }
    // Audio sync: the delay kept for this channel, or this movie or episode, before the player is chosen.
    if (window.AvSync) AvSync.use(AvSync.keyFor(ch, opts), (opts.meta && opts.meta.title) || (ch && ch.n) || '');
    // keepTrying: a channel known to work here (back from its backups during an outage) retries
    // like one that has played, instead of giving up after the first round.
    if (opts.keepTrying) cur.everPlayed = true;
    applyDisplay();
    releaseFrame();                         // a new channel never shows the last one's picture
    if (video) video.playbackRate = 1;
    cur.usual = pickEngine(cur.url);
    // A radio station's .pls or .m3u: the stream it names is what plays (opts.radioFrom: already read).
    if (cur.live && !cur.timeshift && !cur.tshift && radioStream(ch, cur.url)) {
      cur.radio = true;
      if (radioList(cur.url) && !opts.radioFrom) {
        var myR = token, from = cur.url;
        teardown(); st = null;
        state('loading');
        radioResolve(from, function (u) {
          if (myR !== token) return;
          if (u) Log.info('player', 'Radio station: playing the stream its playlist names');
          else Log.warn('player', 'Radio station: its playlist named no stream, trying the address itself');
          play(ch, Object.assign({}, opts, { url: u || from, radioFrom: from }));
        });
        return;
      }
    }
    // Stream format chosen for this channel (Hold OK > Stream format): HLS or MPEG-TS whatever the
    // playlist's setting, before what playback learnt.  The other pipelines stay as fallbacks.
    // Live pause plays the buffer's own playlist: none of what's chosen or learnt for the channel's address.
    var want = cur.live && !cur.timeshift && !cur.tshift ? streamFormat(ch) : '';
    if (want === 'ts' && /\/live\/[^?]+\.m3u8(\?|$)/i.test(cur.url)) { cur.url = cur.url.replace(/\.m3u8(\?|$)/i, '.ts$1'); cur.usual = pickEngine(cur.url); }
    if (want) Log.info('player', 'Stream format for this channel: ' + (want === 'hls' ? 'HLS' : 'MPEG-TS') + ' (chosen for it)');
    if (want === 'hls' && !/\.m3u8(\?|$)/i.test(cur.url) && window.Hls && Hls.isSupported() && hlsVariant(cur.url)) useHls();
    // HEVC from Plex's converter (plexpage.js hevcOk): the TV's own player, which plays HEVC in HLS and shows HDR.
    if (!cur.live && !cur.conv && cur.meta && cur.meta.nativeHls && !boxOn()) { Log.info('player', 'HEVC from the server\'s converter: on the TV\'s own player, which shows its HDR'); useEngine('native'); }
    else if (!cur.live && !cur.conv && vodHls(cur.url) && window.Hls && Hls.isSupported() && hlsVariant(cur.url)) { Log.info('player', 'This portal sends its movies as HLS: playing it that way'); useHls(); }
    else if (!want && cur.live && !cur.timeshift && !cur.tshift && preferHls[cur.url] && window.Hls && Hls.isSupported() && hlsVariant(cur.url)) { Log.info('player', 'Using the HLS version of this channel, which played better earlier'); useHls(); }
    else if (want !== 'ts' && cur.live && !cur.timeshift && !cur.tshift && liveHls(cur.url) && window.Hls && Hls.isSupported() && hlsVariant(cur.url)) { Log.info('player', 'This portal sends its channels as HLS: playing it that way'); useHls(); }
    // What this channel needed last time (playmemo.js): its pipeline (unless a format was chosen for it),
    // and the cushion it earned.
    else if (cur.live && !cur.timeshift && !cur.tshift && window.PlayMemo && Store.settings.engine !== 'native' && !channelEngine(ch)) {
      var memo = PlayMemo.get(ch);
      if (!want && !boxOn() && memo.engine && memo.engine !== cur.usual && engineOk(memo.engine) && !(memo.engine === 'native' && syncing())) { Log.info('player', 'Starting with the ' + (memo.engine === 'hls' ? 'HLS version' : ENGINE_NAMES[memo.engine]) + ', which played this channel last time'); useEngine(memo.engine); }
      if (memo.boost && !cur.preview) { cur.boost = memo.boost; cur.boostAt = Date.now(); }
    }
    // The TV's own player chosen for this channel (Hold OK > Player): over a portal's HLS and what played it before.
    if (cur.live && !cur.timeshift && !cur.tshift && channelEngine(ch) === 'native' && !syncing() && !boxOn()) { Log.info('player', 'The TV\'s own player, as chosen for this channel'); useEngine('native'); }
    /* A 4K channel on a TV in memory-safe mode (issue #309: a 1 GB TV closed as "RELAX ᵁᴴᴰ 3840P" started): the TV's
       own player, whose picture stays in the decoder's memory instead of the page's.  Not when a player was chosen for
       the channel, Settings' Player engine is set to the Built-in demuxer (issue #405: every 4K channel still went
       to the TV's player first and only played after falling back), audio sync needs TiviBro's, or another player
       is what played it before; one that fails on the TV's still falls back as usual, and what plays it then is
       remembered. */
    else if (cur.live && !cur.timeshift && !cur.tshift && !channelEngine(ch) && Store.settings.engine !== 'mse' && memSafe() && uhdName(ch) && !syncing() && !boxOn() && st0Kind() !== 'native' && !learntOther(ch)) { Log.info('player', 'A 4K channel on a TV short of memory: starting with the TV\'s own player'); useEngine('native'); }
    // A radio station's web stream: the TV's own player from the start (a box's player reads these too).
    if (cur.radio && !boxOn()) { Log.info('player', 'A web radio station: on the TV\'s own player'); useEngine('native'); }
    // The player this channel starts on (its chosen format, or what played it before): Try again starts there too.
    cur.firstKind = cur.forceKind || null;
    // Movies, episodes and My media files: is the sound one this TV plays?  (convert.js)
    if (window.Convert && !cur.live && !cur.timeshift && !cur.preview && Convert.on()) {
      var my = token, item = cur.meta && cur.meta.item || {};
      teardown(); st = null;
      state('loading');
      // A far server that ran dry before (spoolFar): through the helper from the start this time.
      Convert.plan({ url: cur.url, media: cur.media, title: (cur.meta && cur.meta.title) || '', container: item.ext || item.container_extension || '', sync: syncing(), boost: dialogFx(), spool: !!(cur.meta && cur.meta.farServer && spooled[hostOf(cur.url)]), prefer: audioWanted() })
        .then(function (r) { applyPlan(r, my); }, function () { if (my === token) start(my); });
      return;
    }
    start(token);
  }

  /* ---------- a movie the TV's player refused (issue #152) ----------
     Its players said "format error" before the first picture: often an MKV whose sound the TV can't play (DTS on
     2020 to 2022 LG TVs) that the converter's plan didn't catch, because the provider's details don't name the sound.
     The helper's ffmpeg reads what the file holds, and the movie goes through the converter once (the picture copied,
     the sound made into one the TV plays, in a container it opens).  Without the converter it's offered first.  If
     that fails too, the error names what the file holds, so it's clear what the TV couldn't play. */
  function rescue(my) {
    var url = hlsOnly() ? hlsVariant(cur.origUrl || cur.url) : cur.origUrl || cur.url;   // a portal refusing .mp4 (issue #226)
    // A login that allows one connection can still be counting the TV player's for a few seconds: one more look then.
    var oneConn = typeof Library !== 'undefined' && Library.maxConn && Library.maxConn((plWrap().pl || {}).id) === 1;
    function probe() {
      return Convert.probe(url).catch(function (e) {
        if (!oneConn || my !== token) throw e;
        Log.info('player', 'Could not check the file yet (' + (e && e.message || e) + '); this login allows one connection, looking again in 3 s');
        return new Promise(function (r) { setTimeout(r, 3000); }).then(function () { return Convert.probe(url); });
      });
    }
    state('loading', T('Checking what this video is made of…'));
    Convert.status(true).then(function (s) {
      if (my !== token || !cur) return;
      if (s.state === 'ready') return look();
      Convert.offer('', true, function (got) { if (my !== token || !cur) return; if (got) look(); else giveUp(my); },
        'This TV\'s player couldn\'t open this video.  Often the sound is one the TV can\'t play (DTS on many LG TVs from 2020 to 2022), or the file is packed in a way it doesn\'t read.  ' +
        'The audio converter (2 MB, kept on the TV\'s storage) can repack it into a form the TV plays, turning the sound into Dolby Digital.  Get it and try again?');
    }, function () { giveUp(my); });
    // What the file holds (the helper's probe): too big a picture says so; otherwise the converter repacks it.
    function look() {
      probe().then(function (info) {
        if (my !== token || !cur) return;
        var aud = (info && info.audio) || [], vid = (info && info.video) || '';
        if (!vid && !aud.length) { Log.warn('player', 'The helper could not read this file either'); return giveUp(my); }
        var name = function (c) { return Convert.NAMES[c] || String(c || '?').toUpperCase(); };
        cur.fileInfo = 'Its picture is ' + (vid ? name(vid) : 'unknown') + ' and its sound ' + (aud.length ? aud.map(function (t) { return name(t.codec); }).join(', ') : 'none');
        /* A picture bigger than 4K (issue #242: an 8K HEVC movie) on a TV that isn't an 8K model: the TV's decoder
           refuses it, and the converter can't make it smaller (decoding 8K video takes far more than a TV's
           processor), so say so instead of trying the converter and naming only the codecs. */
        if ((info.w > 4096 || info.h > 2304) && !tv8k()) {
          var size = info.w >= 7000 ? '8K (' + info.w + 'x' + info.h + ')' : info.w + 'x' + info.h;
          cur.fileInfo = I18n.t('Its picture is {x} in {y}, and this TV plays up to 4K', { x: vid ? name(vid) : '?', y: size });
          Log.warn('player', 'Refused file: its picture is ' + size + ', bigger than this TV decodes');
          return giveUp(my);
        }
        /* H.264 in 10-bit or with more colour detail (High 10, 4:2:2, 4:4:4, mostly anime encodes): TVs decode H.264
           in 8-bit 4:2:0 only, and the converter copies the picture, so it can't help (issues #502/#503: the TV's player
           said format error, the converted stream failed the same way). */
        var deep = vid === 'h264' && (/high 10|4:2:2|4:4:4/i.test(info.vprofile || '') || /p1[0-6]|422|444/.test(info.pix || ''));
        if (deep) {
          cur.fileInfo = T('Its picture is H.264 in {x}, which TVs can\'t decode (they play 8-bit H.264 only)', { x: /4:4:4|444/.test((info.vprofile || '') + (info.pix || '')) ? '4:4:4' : /4:2:2|422/.test((info.vprofile || '') + (info.pix || '')) ? '4:2:2' : '10-bit' });
          Log.warn('player', 'Refused file: H.264 ' + (info.vprofile || '') + ' ' + (info.pix || '') + ', not something a TV decodes');
          return giveUp(my);
        }
        Log.info('player', 'Refused file: ' + cur.fileInfo + (info.vprofile ? ' (' + info.vprofile + (info.pix ? ', ' + info.pix : '') + ')' : '') + '; trying it through the converter');
        var d = Convert.decide(aud, Caps.probe(), { lang: Store.settings.audioLang === 'orig' ? '' : Store.settings.audioLang || '' }), a = d.a != null ? d.a : 0, t = aud[a] || {};
        return Convert.ensureKey().then(function () {
          if (my !== token || !cur) return;
          useConv({ src: url, a: a, fmt: Convert.fmtFor(vid), video: vid, codec: t.codec || '', channels: t.channels || 0, rate: t.rate || 0, tracks: aud, bad: d.bad || [], dur: info.duration || 0 }, 'Repacked by the converter for this TV');
          cur.retries = 0; cur.failed = false; st = null;
          start(my);
        });
      }).catch(function (e) {
        if (my !== token || !cur) return;
        Log.warn('player', 'Could not check the file: ' + (e && e.message || e));
        /* The provider's server refused the file itself (ffmpeg's "Server returned 5XX Server Error reply", issue #501):
           the TV's player had called that a format error, but it's the provider's answer, so the error says so. */
        var sv = /Server returned (\d{3}|\dXX)\b/.exec(String(e && e.message || e));
        if (sv) cur.lastHttp = sv[1];
        giveUp(my);
      });
    }
  }

  /* The TV refused a movie while Settings > Audio and subtitles has the converter off (issue #152): it can't play
     as it is, so ask whether to try it through the converter this once (or turn it back on for good). */
  function askRescue(my) {
    Log.info('player', 'The TV refused this movie and the audio converter is off in Settings: asking before trying it');
    var body = U.el('p', 'panel-text', T('This TV\'s player couldn\'t open this video.  Often the sound is one the TV can\'t play, or the file is packed in a way it doesn\'t read.  The audio converter can repack it for this TV, but it is turned off in Settings > Audio and subtitles.'));
    var done = false;
    function go(fn) { return function () { if (done) return; done = true; if (my !== token || !cur) return; fn(); }; }
    UI.panel(T('This video won\'t play as it is'), body, [
      { label: 'Try it once', action: go(function () { rescue(my); }) },
      { label: 'Turn the converter on', action: go(function () { Store.settings.convertAudio = 'auto'; try { Store.saveSettings(); } catch (e) {} rescue(my); }) },
      { label: 'Not now', action: go(function () { giveUp(my); }) }
    ], go(function () { giveUp(my); }));
  }

  /* ---------- sound the TV can't play (convert.js) ---------- */
  /* A converted movie or channel on the built-in player whose picture and sound both decode but whose clock never
     moves, 8 s in with plenty buffered: Dolby Digital this TV's built-in player has stopped playing (an LG C2, Dec 2:
     dialogue boost reconnected eight times and gave up; AAC played at once).  Kept (Convert.setNoAc3), and the
     conversion starts again with AAC sound.  True when it acted. */
  function ac3Stuck(now, ahead, myToken) {
    if (!cur || !cur.conv || st.kind !== 'ts' || typeof Convert === 'undefined' || !Convert.noAc3 || Convert.noAc3()) return false;
    if (now - st.at < 8000 || video.readyState > 1 || ahead < 4 || !video.videoWidth || !(video.webkitAudioDecodedByteCount > 0)) return false;
    Convert.setNoAc3();
    Log.warn('player', 'Converted sound as Dolby Digital decodes but never plays on this TV\'s built-in player: AAC from now on');
    reconnect(myToken, 'The sound again as AAC');
    return true;
  }
  // At a converted movie's end: within its last 3 seconds (its length from the helper's probe).
  function convAtEnd(t) { var d = cur && cur.conv && cur.conv.dur; return isFile() && d > 120 && t + base() >= d - 3; }
  function base() { return cur && cur.conv ? cur.conv.base || 0 : 0; }
  /* A converted movie from a seek plays from the keyframe before the seek, up to several seconds earlier, and the
     player's clock counts from that keyframe: subtitles (and Player.position) would be that far ahead of the
     sound.  The helper reads where the picture really starts (service/convert.js firstPts); the clock's base is
     put there.  Asked a few times while the helper is still reading it. */
  function firstFrame(my, conv, n) {
    Convert.first().then(function (j) {
      if (my !== token || !cur || cur.conv !== conv || !j || Math.abs((j.from || 0) - conv.t) > 0.01) return;
      if (j.first == null) { if ((n || 0) < 5) setTimeout(function () { firstFrame(my, conv, (n || 0) + 1); }, 1000); return; }
      if (j.first > conv.t + 1 || conv.t - j.first > 30) return;            // not believable: keep the asked time
      Log.info('player', 'Converted picture starts at ' + j.first.toFixed(2) + 's, ' + (conv.t - j.first).toFixed(2) + 's before ' + conv.t.toFixed(2) + 's: clock and subtitles lined up');
      conv.base = j.first; video._tbOffset = j.first;
    }, function () {});
  }
  /* The subtitles inside a movie that plays through the converter as MPEG-TS (issue #154: none showed, only
     OpenSubtitles): the converter's output carries the picture and sound only, so the MKV reader looks at the
     movie itself, as the TV player's path does, and the helper keeps the subtitle lines from the converter's own
     reads of it as they pass through (proxy.js, subscan.js): nothing is downloaded twice.  The lines go by the
     movie's time; video._tbOffset lines them up with the converted stream's clock. */
  function convSubs(eng, conv) {
    var item = cur.meta && cur.meta.item || {}, container = String(item.ext || item.container_extension || '').toLowerCase();
    if (typeof MkvSubs === 'undefined' || !(/\.mkv(\?|#|$)/i.test(conv.src) || container === 'mkv')) return;
    var pw = plWrap(), ua = pw.ua || (Net.uaFor ? Net.uaFor(pw.pl) : Net.ua), src = conv.src;
    if ((/^https:/i.test(src) || ua || pw.hdr) && Net.active) src = Net.wrap(src, pw);
    var subs = MkvSubs.extract(src, video, null, container), d0 = eng.destroy, r0 = eng.reanchor;
    eng.destroy = function () { if (subs) subs.cancel(); subs = null; if (d0) return d0.apply(eng, arguments); };
    eng.reanchor = function () { if (subs) { subs.cancel(); subs = MkvSubs.extract(src, video, null, container); } if (r0) return r0.apply(eng, arguments); };
    Log.info('player', 'Subtitles: read from the movie itself while the converter plays it');
  }
  function trackLabel(t, i, bad) {
    var ch = t.channels >= 8 ? ' 7.1' : t.channels >= 6 ? ' 5.1' : t.channels === 2 ? ' stereo' : '';
    var code = t.lang ? U.lang(t.lang) : '', name = code ? (U.LANGS.filter(function (l) { return l[0] === code; })[0] || [])[1] : '';
    return (t.title || name || (t.lang ? t.lang.toUpperCase() : 'Track ' + (i + 1))) + '  ' + (Convert.NAMES[t.codec] || String(t.codec || '').toUpperCase()) + ch + (bad ? ' (converted)' : '');
  }
  /* A movie from a Plex server away from home (meta.farServer), played as the file is by the TV's own player, that
     runs dry: LG's player reads such a server in short pulls and, paused to refill, stops reading with a few seconds
     in hand (seen on a C2 with a 25 Mbps 4K Dolby Vision file: 7 s buffered, never the 18 s asked, then reconnect
     after reconnect).  The same file through the helper's spool (service/convert.js, picture and sound copied) plays
     through, as it did with dialogue boost on.  Once per movie, from where it is; true when it took over. */
  var spooled = {};          // far servers that needed the helper's read-ahead this session, by host
  // A web address's server name, in lower case ('' for anything else).
  function hostOf(u) { var m = /^https?:\/\/([^\/?#]+)/i.exec(u || ''); return m ? m[1].toLowerCase() : ''; }
  function spoolFar(my) {
    if (!cur || cur.live || cur.conv || cur.spoolTried || cur.preview || !isFile() || !(cur.meta && cur.meta.farServer) || st.kind !== 'native' || !window.Convert || !Convert.on()) return false;
    cur.spoolTried = true;
    var at = Math.max(0.1, position()), item = cur.meta.item || {};
    Log.info('player', 'Ran dry on a far server at ' + Math.round(at) + 's; playing through the helper, which reads ahead');
    video.pause(); state('buffering');
    Convert.plan({ url: cur.url, media: cur.media, title: cur.meta.title || '', container: item.ext || item.container_extension || '', sync: syncing(), boost: dialogFx(), spool: true , prefer: audioWanted() }).then(function (r) {
      if (my !== token || !cur) return;
      if (!r || !r.conv) { Log.info('player', 'The helper can\'t read it ahead; refilling as before'); return; }
      spooled[hostOf(cur.url)] = 1;
      teardown(); st = null; state('loading');
      cur.startAt = at; cur.retries = 0;
      applyPlan(r, my);
    }, function () {});
    return true;
  }
  function useConv(conv, why) {
    cur.conv = conv; cur.convNotice = why || ''; cur.audioPicked = true;
    cur.forceKind = null; cur.forceNative = false; cur.tried = null;
    if (!conv.t) conv.t = 0;
    Log.info('player', 'Sound: ' + (conv.codec || '?') + ' track ' + (conv.a + 1) + ' through the audio converter (' + conv.fmt + ')');
  }
  /* A movie whose sound turns out, once it plays, to be one this TV can't play (the file's own tracks,
     not known before it started): offer the converter there, or use it, and carry on from the same
     point.  Once per movie; true when it took over the warning. */
  function lateConvert(codec, my) {
    if (!cur || cur.live || cur.timeshift || cur.preview || cur.conv || cur.lateConv || cur.noSound || !window.Convert || !Convert.on()) return false;
    cur.lateConv = true;
    var what = Caps.unplayable(codec, cur.media && cur.media.channels, null, cur.media && cur.media.rate) || String(codec).toUpperCase(), item = cur.meta && cur.meta.item || {};
    function silent() { if (my === token && cur) notice(Convert.noSound(what)); }
    function again() {
      if (my !== token || !cur) return;
      var at = Math.max(0, position());
      Convert.plan({ url: cur.url, media: cur.media, title: (cur.meta && cur.meta.title) || '', container: item.ext || item.container_extension || '', sync: syncing(), boost: dialogFx() , prefer: audioWanted() }).then(function (r) {
        if (my !== token || !cur) return;
        if (!r || r.offer) return silent();
        Log.info('player', 'Sound: ' + what + ' found while playing; restarting at ' + Math.round(at) + 's with the converter');
        teardown(); st = null; state('loading');
        cur.startAt = at; cur.retries = 0;
        applyPlan(r, my);
      }, silent);
    }
    Convert.status(true).then(function (s) {
      if (my !== token || !cur) return;
      if (s.state === 'ready') return again();
      Convert.offer(what, false, function (got) { if (got) again(); else { if (cur) cur.noSound = what; silent(); } });
    });
    return true;
  }
  /* The movie file's own audio tracks, read by the subtitle reader (mkvsubs.js) as it starts: when none
     of them is one this TV plays, the converter is offered (or used) from here. */
  function heardAudio(codecs) {
    if (cur && codecs) cur.fileAudioN = codecs.length;        // how many the file has, listed by the TV or not (issue #251)
    if (!cur || !codecs || !codecs.length || cur.live || cur.conv) return;
    var c = Caps.probe(), bad = codecs.filter(function (a) { return Caps.unplayable(a, 0, c); });
    if (bad.length < codecs.length) return;
    cur.media = merge(cur.media, { audio: codecs });
    if (!cur.warned && lateConvert(bad[0], token)) cur.warned = true;
  }
  /* Applies the converter's plan to what's starting: asks first when it would change the sound, then starts through
     the converter or as it is. */
  function applyPlan(r, my) {
    if (my !== token || !cur) return;
    if (r && r.offer) {
      return Convert.offer(r.offer, r.guessed, function (got) {
        if (my !== token || !cur) return;
        if (!got) { cur.noSound = r.offer; return start(my); }
        Convert.plan({ url: cur.url, media: cur.media, title: (cur.meta && cur.meta.title) || '', sync: syncing(), boost: dialogFx() }).then(function (r2) { applyPlan(r2 && r2.offer ? null : r2, my); });
      });
    }
    if (r && r.conv) useConv(r.conv, r.notice);
    else if (r && r.track != null) {
      cur.badTracks = r.bad; cur.probe = { tracks: r.tracks, dur: r.dur || 0, video: r.video || '' };
      var t = r.tracks[r.track] || {};
      // The TV's player switches tracks itself where it can; without that, the helper copies just
      // that track into a stream (no conversion, nearly no work).
      if (video && video.audioTracks) cur.preferTrack = r.track;
      else useConv({ src: cur.url, a: r.track, fmt: Convert.fmtFor(r.video), codec: t.codec, channels: t.channels || 0, tracks: r.tracks, bad: r.bad, dur: r.dur || 0 }, '');
    }
    start(my);
  }
  /* A movie the TV's own player plays without listing its audio tracks (an MKV on webOS 6 and older, issue #251): a
     track picked from the file's own list (Convert.probe, views.js fileAudio) goes through the helper from where
     playback is, the way a track the TV can't switch to does (applyPlan): just that track is copied, or converted
     when the TV can't play its sound. */
  function fileAudio(i, info) {
    var t = info && info.audio && info.audio[i];
    if (!cur || cur.live || cur.conv || !t || !window.Convert) return;
    var at = Math.max(0.1, position());
    Log.info('player', 'Audio track ' + (i + 1) + ' of the file (' + (t.codec || '?') + '), which the TV\'s player doesn\'t list: through the helper from ' + Math.round(at) + 's');
    teardown(); st = null; state('loading');
    cur.startAt = at; cur.retries = 0;
    useConv({ src: cur.url, a: i, fmt: Convert.fmtFor(info.video), codec: t.codec, channels: t.channels || 0, tracks: info.audio, bad: [], dur: info.duration || 0 }, '');
    start(token);
  }
  // A track picked from the audio menu: converted sound restarts with it, from where playback is.
  function switchConv(i, t) {
    var conv = cur.conv;
    conv.a = i; conv.codec = t.codec; conv.channels = t.channels || 0;
    cur.startAt = Math.max(0.1, position()); cur.retries = 0;
    Log.info('player', 'Audio track ' + (i + 1) + ' (' + t.codec + '): restarting the stream at ' + Math.round(cur.startAt) + 's');
    start(token);
  }
  // The converter didn't get going: play the movie as it is, and say why there's no sound.
  function convFailed(my, why) {
    if (my !== token || !cur || !cur.conv) return;
    var conv = cur.conv;
    // A movie the TV refused as it is (rescue()): playing it as it is again can't work; say what it holds instead.
    if (cur.rescued && !conv.played) { Log.warn('player', 'Converted stream did not start either (' + why + ')'); cur.conv = null; return giveUp(my); }
    /* The TV's decoders still held by the player before (issue #233: HLS gave way to the converted stream within a
       second, and webOS said it had no SourceBuffer left; a far Plex server's movie switched from the TV's player to
       the helper's read-ahead, and webOS closed the new stream's SourceBuffer as it let the old one go): once, a
       moment later, before giving up the conversion. */
    if (/limit of SourceBuffer|removed from the parent media source/i.test(why) && !conv.sbRetry) {
      conv.sbRetry = true;
      Log.info('player', 'The TV\'s decoders were still busy with the player before; starting the converted sound again in a moment');
      teardown();
      cur.timer = setTimeout(function () { if (my === token && cur && cur.conv === conv) start(my); }, 1500);
      return;
    }
    Log.warn('player', 'Converted sound did not start (' + why + '); playing the movie as it is');
    // A live channel tried straight through the converter: its provider goes the old way from now on (boostDirectNo).
    if (cur.live && cur.boostDirect) { boostDirectNo[hostOf(cur.origUrl || cur.url)] = true; cur.boostDirect = false; cur.conv = null; cur.convNotice = ''; cur.convTried = false; return start(my); }
    if (!conv.played && conv.t && !cur.startAt) cur.startAt = conv.t;
    cur.conv = null; cur.convNotice = ''; cur.noSound = Caps.unplayable(conv.codec, conv.channels, null, conv.rate) || '';
    if (cur.live) cur.convTried = true;
    start(my);
  }
  /* A live channel with dialogue boost or night mode on (dialog.js): once, through the converter with the boost
     (Convert.planBoost).  Not the rewind buffer's copy or catch-up: those play as they are.  true when it's asked. */
  function liveBoost(my) {
    if (!cur || !cur.live || cur.timeshift || cur.conv || cur.convTried || !window.Convert || !Convert.on() || !Convert.planBoost || !dialogFx()) return false;
    if (sealed()) { cur.convTried = true; Log.info('player', 'Dialogue boost: a protected channel plays as it is (the audio converter can\'t read it)'); return false; }
    cur.convTried = true;
    if (Net.busy || (memSafe() && convStalled())) {
      if (!stallSaid) { stallSaid = true; Log.info('player', 'Dialogue boost: live channels play as they are ' + (Net.busy ? 'while the network helper is busy' : 'on this TV for now (the network helper stopped while converting one)')); }
      return false;
    }
    var m = cur.media || {};
    Convert.planBoost(liveSrc(), (m.audio && m.audio[0]) || '', m.channels, m.rate).then(function (pl) {
      if (my !== token || !cur) return;
      if (pl && pl.conv) livePlan(pl, my, '');
      else {
        Log.info('player', 'Dialogue boost: this channel plays as it is (the audio converter isn\'t ready)');
        // A box waiting for it (nativeEngine) plays the channel now, its own effects shaping the sound.
        if (cur.boxWait) { cur.boxWait = false; start(my); }
      }
    });
    return true;
  }
  // An address only the helper answers (a Stalker portal's channel): it has no direct way round a busy helper.
  function ownHelper(url) { return /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i.test(String(url || '')); }
  /* Live sound through the converter on this TV stopped the helper (issue #229: on a 1 GB webOS 6 TV with 57,000
     channels it stopped answering a minute or so after each live conversion started, for good).  Once that is seen,
     live channels play as they are on this TV for a week; movies still convert.  Kept in the settings by time. */
  var STALL_DAYS = 7, stallSaid = false;
  // Providers whose live channels the converter couldn't read from the start (player.js start, convFailed): host -> true.
  var boostDirectNo = {};
  function convStalled() {
    var at = +(Store.settings && Store.settings.liveConvStall) || 0;
    return at > 0 && Date.now() - at < STALL_DAYS * 86400000;
  }
  if (typeof Net !== 'undefined' && Net.onBusy) Net.onBusy(function () {
    if (!cur || !cur.live || cur.timeshift || !cur.conv) return;
    var keep = memSafe();
    Log.warn('player', 'The network helper stopped answering while converting this channel\'s sound' + (keep ? '; live channels play as they are on this TV for ' + STALL_DAYS + ' days' : ''));
    if (keep) { Store.settings.liveConvStall = Date.now(); try { Store.saveSettings(); } catch (e) {} }
    convFailed(token, 'the network helper stopped answering');
  });
  /* The address the converter reads a live channel from: the one playing.  A portal that sends a channel only as HLS
     (issue #228) refuses its MPEG-TS address (415), which the converter was given, so every channel's sound boost
     failed and the channel started over without it. */
  function liveSrc() {
    var orig = cur.origUrl || cur.url;
    if (/^[^?#]*\.m3u8/i.test(cur.url)) return cur.url;
    return st && st.kind === 'hls' ? hlsVariant(orig) || orig : orig;
  }
  function livePlan(pl, my, codec) {
    if (my !== token || !cur) return;
    cur.convAsking = false;
    if (pl && pl.conv) { useConv(pl.conv, pl.notice); return start(my); }
    if (pl && pl.offer) {
      return Convert.offer(pl.offer, false, function (got) {
        if (my !== token || !cur) return;
        if (got) return Convert.planLive(liveSrc(), codec, cur.media && cur.media.channels, cur.media && cur.media.rate).then(function (p2) { livePlan(p2 && p2.conv ? p2 : null, my, codec); });
        if (!cur.warned) { cur.warned = true; notice(Convert.noSound(Caps.unplayable(codec, cur.media && cur.media.channels, null, cur.media && cur.media.rate) || codec)); }
      });
    }
    if (!cur.warned) { cur.warned = true; notice(Convert.noSound(Caps.unplayable(codec, cur.media && cur.media.channels, null, cur.media && cur.media.rate) || codec)); }
  }
  /* Aspect (discussion #31): this channel's or movie's own choice if it has one (Store.edits.display,
     by channel key, or "vod:<id>" for a movie or episode), otherwise the global setting.
     Original, Fill and Zoom are object-fit.  The others draw the picture stretched to the screen
     (object-fit: fill) and scale it with a CSS transform to the shape wanted; the stage clips what
     falls outside.  Works on Chromium 53. */
  var ASPECTS = [['contain', 'Original'], ['fill', 'Fill'], ['cover', 'Zoom'], ['4:3', '4:3'], ['14:9', '14:9'], ['16:9', '16:9'], ['21:9', '21:9'], ['stretch43', '4:3 to 16:9']];
  var ASPECT_NAMES = {};
  ASPECTS.forEach(function (a) { ASPECT_NAMES[a[0]] = a[1]; });
  /* A film shape of your own (discussion #31): 'film:2.39' grows a letterboxed film of that shape until it
     fills the screen's height, sides cropped, as 21:9 does for 2.35.  From 1.5 to 3. */
  function filmShape(mode) { var m = /^film:(\d(?:\.\d{1,3})?)$/.exec(String(mode || '')), r = m ? +m[1] : 0; return r >= 1.5 && r <= 3 ? r : 0; }
  /* Wider by a factor (issue #69): 'wide:1.5' draws each pixel 1.5 times as wide, the height kept at the
     screen's.  For a picture squeezed sideways whatever its own shape says; past the screen's width the sides
     are cropped.  From 1.05 to 2. */
  function wideBy(mode) { var m = /^wide:(\d(?:\.\d{1,3})?)$/.exec(String(mode || '')), r = m ? +m[1] : 0; return r >= 1.05 && r <= 2 ? r : 0; }
  function validAspect(mode) { return !!(ASPECT_NAMES[mode] || filmShape(mode) || wideBy(mode)); }
  function aspectName(mode) { var r = filmShape(mode), w = wideBy(mode); return r ? T('Film {x}:1', { x: r.toFixed(2) }) : w ? T('Wider ×{x}', { x: w.toFixed(2) }) : T(ASPECT_NAMES[mode] || ''); }
  /* Stream format per channel: '' (the playlist's setting and what playback learns), 'hls' or 'ts'.
     Kept with the playlist's edits (backups too), by channel. */
  // "Busy" answers: connection limit, rate limit, overloaded.
  // Something of this channel's playlist played in the last 3 minutes (its connection may still be counted).
  var lastPlay = {};
  function plKey(ch) { var p = ch && Store.plOf ? Store.plOf(ch) : Store.playlist; return (p && p.id) || ''; }
  function notePlayed() { if (cur && cur.ch && st && st.started) lastPlay[plKey(cur.ch)] = Date.now(); }
  function playedLately() { return Date.now() - (lastPlay[plKey(cur && cur.ch)] || 0) < 180000; }
  function busyHttp(code) { return [403, 429, 456, 458, 502, 503, 504, 509, 551].indexOf(+code) >= 0; }
  /* The player chosen for one channel: 'native' (the TV's own) or 'mse' (TiviBro's), '' to follow Settings > Playback >
     Player.  Kept with the playlist's edits like a channel's stream format, so a backup and the web editor carry it. */
  function channelEngine(ch) { var m = ch && Store.edits.engineFor; return m && (m[ch.k] === 'native' || m[ch.k] === 'mse') ? m[ch.k] : ''; }
  /* A channel's own volume (Hold OK > Volume…): Store.edits.volumeFor[key] in dB, 0 to -12.  The page can only make its
     video quieter than the TV's own level, never louder, so a channel louder than the rest is brought down to them. */
  var VOLUMES = [0, -3, -6, -9, -12];
  function channelVolume(ch) { var m = ch && Store.edits.volumeFor, v = m ? +m[ch.k] || 0 : 0; return VOLUMES.indexOf(v) >= 0 ? v : 0; }
  function setChannelVolume(ch, db) {
    if (!ch) return;
    var m = Store.edits.volumeFor || (Store.edits.volumeFor = {});
    if (db < 0 && VOLUMES.indexOf(db) >= 0) m[ch.k] = db; else delete m[ch.k];
    Store.saveEdits();
    if (cur && cur.ch && cur.ch.k === ch.k) applyVolume();
  }
  // The playing channel's volume on its video (or the box's player); movies and everything else at full.
  function applyVolume() {
    var db = cur && cur.live && cur.ch ? channelVolume(cur.ch) : 0, g = Math.round(Math.pow(10, db / 20) * 1000) / 1000;
    try { if (video && video.volume !== g) video.volume = g; } catch (e) {}
    if (boxOn() && typeof Platform !== 'undefined' && Platform.box && Platform.box.volume) Platform.box.volume(g);
  }
  /* After a video that wouldn't play, the TV's storage when it's nearly full (issue #359: 54 MB free, and the audio
     converter, which keeps a stretch of the video on the TV, slowed to a crawl and gave up).  '' otherwise. */
  var STORAGE_LOW_MB = 300;
  function storageNote() {
    var st = typeof Net !== 'undefined' && Net.info && Net.info.store, mb = st ? +st.freeMB : -1;
    if (!(mb >= 0 && mb < STORAGE_LOW_MB)) return '';
    return '  The TV\'s storage is nearly full (' + mb + ' MB free), which the audio converter needs: free some space (Settings > System > Storage, or remove apps you don\'t use), then try again.';
  }
  /* Back to Automatic forgets what played the channel before too (issue #346: after the TV's own player was
     chosen, Automatic kept starting on it, since that is what had played it).  A chosen player isn't learnt either
     (the worked() call when it starts playing). */
  function setChannelEngine(ch, v) {
    if (!ch) return;
    var m = Store.edits.engineFor || (Store.edits.engineFor = {});
    if (v === 'native' || v === 'mse') m[ch.k] = v; else { delete m[ch.k]; if (window.PlayMemo) PlayMemo.worked(ch, '', ''); }
    Store.saveEdits();
  }
  // TiviBro's own player's video element in error (the TV's decoder refused the stream), not a network problem.
  function decodeRefused(kind) {
    if (kind === 'native' || !video) return false;
    var e = video.error;
    return !!(e && (e.code === 3 || e.code === 4));
  }
  function streamFormat(ch) { var m = ch && Store.edits.streamFmt; return m && (m[ch.k] === 'hls' || m[ch.k] === 'ts') ? m[ch.k] : ''; }
  function setStreamFormat(ch, v) {
    if (!ch) return;
    var m = Store.edits.streamFmt || (Store.edits.streamFmt = {});
    if (v === 'hls' || v === 'ts') m[ch.k] = v; else delete m[ch.k];
    Store.saveEdits();
  }
  /** Whether a channel comes both ways: an Xtream Codes live channel (/live/…/123.ts or .m3u8). */
  function canSwitchFormat(ch) {
    if (!ch) return false;
    var u = ch.url || (Source.streamUrl ? Source.streamUrl(ch, Store.settings.format) : '');
    return /\/live\/[^?]+\.(ts|m3u8)(\?|$)/i.test(u || '');
  }
  function displayFor(ch) { var d = ch && Store.edits.display && Store.edits.display[ch.k]; d = d || Store.settings.display; return validAspect(d) ? d : 'contain'; }
  /* How to draw a vw x vh picture on a W x H screen for an aspect mode: { fit, sx, sy }.  The element
     always fills the screen; sx and sy scale it from its centre. */
  function aspectFit(mode, vw, vh, W, H) {
    var out = { fit: mode === 'fill' || mode === 'cover' ? mode : 'contain', sx: 1, sy: 1 };
    if (!W || !H) { W = 1920; H = 1080; }
    var A = vw > 0 && vh > 0 ? vw / vh : 16 / 9, S = W / H, fw, fh;
    function box(a) { return a > S ? { w: W, h: W / a } : { w: H * a, h: H }; }
    if (mode === '4:3' || mode === '14:9' || mode === '16:9') {
      // Show the whole picture as this shape: a squashed 16:9 film sent as 4:3, or the other way.  14:9 is
      // the broadcasters' in-between: a squeezed 4:3 picture a little wider, thin bars at the sides (issue #69).
      var b = box(mode === '4:3' ? 4 / 3 : mode === '14:9' ? 14 / 9 : 16 / 9); fw = b.w; fh = b.h;
    } else if (mode === '21:9' || filmShape(mode)) {
      // A 2.35:1 film (or the film shape chosen) letterboxed inside the picture: grow it until the film
      // fills the screen's height and crop the sides.  A picture already that wide fills the screen the same way.
      var band = Math.max(filmShape(mode) || 2.35, A);
      fw = band >= S ? band * H : W; fh = fw / A;
    } else if (wideBy(mode)) {
      // Each pixel drawn wider, the picture as tall as the screen: a squeezed picture's own shape put right.
      fh = H; fw = H * A * wideBy(mode);
    } else if (mode === 'stretch43') {
      // A 4:3 picture (or a 4:3 picture with black bars at the sides) stretched out to 16:9.
      var r = Math.min(4 / 3, A), wide = box(16 / 9);
      fw = wide.w * A / r; fh = wide.h;
    } else return out;
    out.fit = 'fill';
    out.sx = Math.round(fw / W * 10000) / 10000; out.sy = Math.round(fh / H * 10000) / 10000;
    return out;
  }
  /* How a mode looks on the picture playing now, to tell shapes that come out the same (on a 4:3 picture,
     Fill, 16:9 and 4:3 to 16:9 are all the full screen, issue #69).  '' before the picture's size is known. */
  function aspectLooks(mode) {
    if (!video || !video.videoWidth || !video.videoHeight || !validAspect(mode)) return '';
    var W = video.clientWidth || 1920, H = video.clientHeight || 1080, f = aspectFit(mode, video.videoWidth, video.videoHeight, W, H);
    // A picture the screen's own shape: Original and Zoom are the full screen too.
    if (f.fit !== 'fill' && Math.abs(video.videoWidth / video.videoHeight - W / H) < 0.01) f.fit = 'fill';
    return f.fit + ' ' + f.sx + ' ' + f.sy;
  }
  var fitKey = '';
  function applyDisplay() {
    if (!video) return;
    var mode = displayFor(cur && cur.ch), W = video.clientWidth || 0, H = video.clientHeight || 0;
    var key = mode + '|' + video.videoWidth + 'x' + video.videoHeight + '|' + W + 'x' + H;
    if (key === fitKey && video.style.objectFit) return;
    fitKey = key;
    var f = aspectFit(mode, video.videoWidth, video.videoHeight, W, H);
    video.style.objectFit = f.fit;
    video.style.transform = f.sx === 1 && f.sy === 1 ? '' : 'scale(' + f.sx + ',' + f.sy + ')';
  }
  function setAspect(mode, ch) {
    if (!validAspect(mode)) return;
    if (ch) { Store.edits.display = Store.edits.display || {}; Store.edits.display[ch.k] = mode; Store.saveEdits(); }
    else { Store.settings.display = mode; Store.saveSettings(); }
    fitKey = ''; applyDisplay();
  }
  function playing() { return !!(st && st.started && video && video.readyState > 0); }
  function seekTo(t) {
    if (!video || !cur || cur.live) return;
    var d = cur.conv ? cur.conv.dur : video.duration;
    if (isFinite(d) && d > 0) t = U.clamp(t, 0, Math.max(0, d - 2));
    t = Math.max(0, t);
    cur.pos = t; cur.floor = t;                          // you chose the place: reconnects start from here
    if (st) { st.from = t; st.playMs = 0; }
    /* Converted sound is a stream: a new conversion from there, also while the last one is still starting (a seek
       made while a resume or the last seek was loading only set where the next connection starts, and the one
       already starting carried on from the old place: The Polar Express on the C2, ◀ to 32 min, back where it was). */
    if (cur.conv) { cur.startAt = Math.max(0.1, t); cur.retries = 0; Log.info('player', 'Seek to ' + Math.round(t) + 's: restarting the converted stream there'); start(token); return; }
    if (!playing()) { cur.startAt = t; return; }        // reconnecting: the new connection starts there
    if (st) { st.lastMove = Date.now(); st.seekDone = st.lastMove; }      // what follows is the seek's refill (spoolFar)
    video.currentTime = t;
    if (eng && eng.reanchor) eng.reanchor();
  }
  function seek(delta) { if (cur && !cur.live) seekTo(position() + delta); }
  /* A DASH live stream that keeps the last minutes itself (its time-shift window, issue #85): ◀ goes back inside
     it, at once and from the same connection, instead of asking the provider for a catch-up address (which many
     DASH providers answer with an error, or protect without saying how).  null when there's no such window. */
  function liveWindow() {
    // A DASH channel's own window, or live pause's buffer on the USB drive (HLS, from where it started).
    // (The drive's copy counts while it buffers too: ◀ there must never fall through to another channel.)
    var tsKind = st && (st.kind === 'hls' || (st.kind === 'native' && boxOn()));     // the box's player plays live pause on a box
    if (!video || !cur || !cur.live || cur.timeshift || !st || !(st.kind === 'dash' || (cur.tshift && tsKind)) || !(playing() || cur.tshift)) return null;
    var r = video.seekable;
    if (!r || !r.length) return null;
    var a = r.start(0), b = r.end(r.length - 1);
    if (!(b - a >= (cur.tshift ? 2 : 30))) return null;
    return { start: a, end: b, at: video.currentTime, behind: Math.max(0, b - video.currentTime) };
  }
  function liveSeek(delta) {
    var w = liveWindow();
    if (!w) return null;
    var t = U.clamp(w.at + delta, w.start + 3, w.end - 1);
    try { video.currentTime = t; } catch (e) { return null; }
    return { behind: Math.round(w.end - t), first: t <= w.start + 3.5, edge: t >= w.end - 1.5, size: Math.round(w.end - w.start) };
  }
  // Same channel, new mode (preview -> fullscreen): keep the stream, just widen the policy.
  function upgrade(preview) {
    if (!cur) return;
    cur.preview = preview;
    cur.p = cfg(preview, cur.origUrl || cur.url);
    padConverted();
  }
  /* A title a media server converts as it plays (Plex's converter, meta.serverConvert): the server makes the video a
     little faster than it plays, or barely as fast for a 4K picture, so starting on a second or two of it ran dry over
     and over (a stutter, like pause and play pressed again and again), where Plex's own apps wait for a cushion.
     So: start once 8 s are ready (also when resuming part way in), refill to 12 s, and give a slow server time
     before calling it stuck.  The start and refill checks read cur.server.  A Plex file played as it is from a
     server away from home (meta.farServer) gets the same: its upload is often barely faster than the film, and a
     start on 2 s ran dry a few seconds in. */
  var SERVER_START = 8, SERVER_REFILL = 12, SERVER_QUIET = 20000;
  var NATIVE_HOLD = 4;      // seconds the TV's paused player holds that count as "full" when it reads no further
  function padConverted() {
    cur.server = !!(cur.meta && (cur.meta.serverConvert || cur.meta.farServer));
    if (!cur.server || cur.preview) return;
    cur.p.prebuffer = Math.max(cur.p.prebuffer, SERVER_START);
    cur.p.refill = Math.max(cur.p.refill, SERVER_REFILL);
  }
  /* How much played video mpegts.js keeps behind the picture: trims once max seconds are behind, down to min.  min
     must stay below max, or it trims an empty range and the browser throws (issue #336: a Custom profile keeping 2 s
     or less behind). */
  function backKeep(p) {
    var max = Math.max(1, +p.back || 0);
    return { max: max, min: max >= 4 ? Math.max(2, max / 2) : max / 2 };
  }
  function stop() { notePlayed(); token++; if (cur) clearTimeout(cur.timer); cur = null; held = null; teardown(); state('idle'); Log.state('player', ''); }

  /* Pauses or plays what's on, keeping a paused live channel's place (parked) so play carries on from there or from
     the live pause copy. */
  function setPaused(want) {
    if (!video || !st || !cur) return;
    cur.userPaused = want;
    if (!want) {
      st.userPaused = false; st.lastMove = Date.now();
      if (st.parked) {
        // Paused live TV whose connection was let go: back to the live edge.
        cur.retries = 0;
        notice('Back to live');
        start(token);
        return;
      }
      /* A movie paused for minutes: providers and servers (Plex, Jellyfin) close quiet connections, and the
         link they handed out can expire meanwhile.  Open it again at the same spot rather than play what was
         buffered and then stall on a dead connection ("Reconnecting 1 / 8", issue #34).  Every player engine:
         only the TV's own player did this, so a Plex file on the web player stalled after a long pause. */
      /* The box's own player keeps the movie's place and asks the server again by itself after a long pause, so it
         just plays on: opening it again there emptied its buffer and loaded for about 10 s.  A portal's movie link
         can expire, so a Stalker movie is still opened again. */
      var boxKeeps = st.kind === 'native' && typeof BoxVideo !== 'undefined' && BoxVideo.attached && !/\/stalker\//.test(cur.origUrl || cur.url);
      if (isFile() && st.started && st.pausedAt && Date.now() - st.pausedAt > LONG_PAUSE && !boxKeeps) {
        cur.startAt = Math.max(0.1, position()); cur.pos = cur.startAt; cur.retries = 0;
        Log.info('player', 'Paused for ' + Math.round((Date.now() - st.pausedAt) / 1000) + 's; opening the video again at ' + Math.round(cur.startAt) + 's');
        start(token);
        return;
      }
      var r = video.play(); if (r && r.catch) r.catch(function () {});
    } else {
      st.userPaused = true; st.pausedAt = Date.now();
      video.pause();
    }
  }
  var LONG_PAUSE = 3 * 60000;
  function togglePause() { if (video && st) setPaused(!st.userPaused); }
  // A fresh go from the top: every pipeline gets another chance.
  /* A channel still starting, for the "taking longer than usual" question (views.js, discussion #36): how long,
     what was tried, and what TiviBro has seen.  null once it plays, for files, and while nothing is asked for. */
  function startStatus() {
    // Only before the first picture: a reconnect after playing has its own messages, and timed from the start
    // it asked at once and closed again as the picture came back (a flash of "Still starting").
    if (!cur || isFile() || cur.preview || (st && st.started) || cur.failed || cur.everPlayed) return null;
    var tried = Object.keys(cur.tried || {}).concat(st && st.kind && !(cur.tried || {})[st.kind] ? [st.kind] : []);
    return { ms: Date.now() - (cur.t0 || Date.now()), tried: tried.map(function (k) { return ENGINE_NAMES[k] || k; }), http: cur.lastHttp || 0, data: !!(st && st.gotInfo), retries: cur.retries || 0, slow: cur.slow || '' };
  }
  function retryNow() {
    if (!cur) return;
    cur.t0 = Date.now();
    if (cur.origUrl) cur.url = cur.origUrl;
    cur.retries = 0; cur.triedNative = false; cur.failed = false; cur.slowSince = 0; cur.slow = ''; cur.lastWhy = ''; cur.deadCounted = false; cur.halfSwitched = false; cur.spinKind = null; cur.spunOnce = false;   // a try of its own
    cur.tried = null; cur.late = null; cur.forceKind = null; cur.forceNative = false; cur.routed = false; cur.httpFails = 0; cur.lastHttp = 0;
    if (isFile() && !cur.startAt && cur.pos > 5) cur.startAt = cur.pos;      // a movie tries again where it was
    /* On the player it started on: a channel that plays as HLS (its format, or it played better that way) went back
       to MPEG-TS on Try again or Start over, and the provider hung up on it 40 s later (seen on the LG C2). */
    var again = cur.live && !cur.timeshift && preferHls[cur.origUrl || cur.url] ? 'hls' : cur.firstKind;
    if (again && engineOk(again)) useEngine(again);
    start(token);
  }

  /* Audio sync changed (avsync.js), or dialogue boost or night mode turned on (dialog.js): the stream starts again so
     the change is heard at once, not after what's already buffered plays out (and on the player it needs).  Live TV on the player the delay needs; a movie or catch-up from where it was,
     asking the converter again (a movie's sound only moves through it as MPEG-TS). */
  function resync() {
    if (!cur) return;
    if (cur.live && !cur.timeshift) {
      cur.usual = pickEngine(cur.origUrl || cur.url); if (cur.firstKind === 'native' && syncing()) cur.firstKind = null;
      // Dialogue boost turned on or off: the converter asked again (or let go), with the boost as it is now.
      if (cur.conv || dialogFx()) { cur.conv = null; cur.convTried = false; }
      return retryNow();
    }
    var o = {}, k;
    for (k in cur.opts) o[k] = cur.opts[k];
    o.startAt = Math.max(0.1, position());
    // The sound track playing now comes back after the restart (convert.js keepTrack), not the file's default one.
    var now = (eng && eng.audio ? eng.audio() : []).filter(function (t) { return t.on; })[0];
    if (now) o.audioPrefer = { lang: now.lang || '', i: now.id };
    play(cur.ch, o);
  }

  /* A phone started or stopped listening to a box (android/tv ListenTap, the tivibro-listen event): Dolby or DTS the
     box passed on to the receiver (or the converter's AAC made for that) has to be set up again, since a phone needs
     the sound decoded on the box (caps.js boxAudio).  Other sound carries on as it is. */
  function listenChanged() {
    if (!cur || typeof BoxVideo === 'undefined' || !BoxVideo.on()) return;
    // The sound playing now, as the box's player says (its tracks' types), and as the stream's details said.
    var snap = {}; try { snap = JSON.parse(Platform.box.state() || '{}'); } catch (e) {}
    var a = String((cur.media && cur.media.audio) || '') + ' ' + (snap.audio || []).filter(function (t) { return t.on; }).map(function (t) { return t.codec; }).join(' ');
    if (!cur.conv && !/ac-?3|ec-?3|eac3|dts|truehd|mlp/i.test(a)) return;
    Log.info('player', 'Listening on a phone ' + (Platform.listening && Platform.listening() ? 'started' : 'ended') + ': the sound set up again');
    if (cur.live && !cur.timeshift) { cur.conv = null; cur.convTried = false; }
    resync();
  }
  if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('tivibro-listen', listenChanged);

  // The helper started again after it stopped answering (net.js): what was playing through it starts again.
  // A Plex title's link names the helper's door, which a new helper doesn't have: plexpage.js starts it again with a new one.
  /* A stream that is playing (moved in the last few seconds) didn't go through the stuck helper, or it would have
     stopped: it is left as it is, and the next channel uses the helper.  Starting it again for nothing put two
     pipelines on a 1 GB webOS 4 TV at once, and it closed TiviBro (issue #286). */
  function flowing() { return playing() && !!st && Date.now() - st.lastMove < 4000; }
  if (typeof Net !== 'undefined' && Net.onRestart) Net.onRestart(function () {
    if (!cur || !Net.active || (cur.meta && cur.meta.plex)) return;
    if (flowing()) { Log.info('player', 'The network helper is back; the stream plays without it, so it is left as it is'); return; }
    Log.info('player', 'The network helper is back: starting the stream again'); retryNow();
  });

  /* The app going to the background (Home, another input): let the stream go so the decoder and
     the provider connection are free, and pick up where it was on return. */
  var held = null;
  function suspend() {
    if (!cur) return false;
    held = cur;
    held.pos = position();
    token++;
    clearTimeout(cur.timer);
    teardown();
    Log.info('player', 'App hidden; stream closed' + (isFile() ? ' at ' + Math.round(held.pos) + 's' : ''));
    return true;
  }
  function resume() {
    if (!held || cur !== held) { held = null; return false; }
    held = null;
    if (!cur.live && !cur.timeshift && cur.pos > 5) cur.startAt = cur.pos;
    cur.retries = 0; cur.failed = false; cur.slowSince = 0; cur.slow = '';
    if (st) st.parked = false;
    token++;
    start(token);
    return true;
  }
  function position() {
    if (playing()) return video.seeking && cur && cur.pos != null ? cur.pos : video.currentTime + base();
    return cur ? cur.pos || 0 : 0;
  }

  return {
    _test: { drmOf: drmOf, plexTrack: plexTrack, tvTrackFor: function (a, list, probe) { var k = cur; cur = { probe: probe }; try { return tvTrackFor(a, list); } finally { cur = k; } }, reconnect: function (why) { reconnect(token, why || 'test'); }, get holding() { return holding; }, get kind() { return st && st.kind; } },
    PRESETS: PRESETS, memorySafe: memorySafe, lowMemory: lowMemory, get converting() { return !!(cur && cur.conv); }, vodHls: function (u) { return vodHls(u); }, get userPaused() { return !!(st && st.userPaused); }, get memSafe() { return memSafe() ? (typeof Store !== 'undefined' && Store.settings && Store.settings.memSafe === 'on' ? 'turned on in Settings' : safeWhy || (navigator.deviceMemory ? 'this TV has 1 GB of memory or less' : 'an HD or Full HD TV, with about 1 GB of memory')) : ''; }, bind: bind, play: play, _dashProtection: dashProtection, _licBody: licBody, _licUnwrap: licUnwrap, _hasKid: hasKid, _hlsOnly: function (c) { var k = cur; cur = c; try { return hlsOnly(); } finally { cur = k; } }, heardAudio: heardAudio, stop: stop, upgrade: upgrade, togglePause: togglePause, setPaused: setPaused, retryNow: retryNow, resync: resync, get syncBlock() { return cur && st && st.kind === 'native' && syncing() ? cur.syncWhy || 'it plays on the TV\'s own player' : ''; }, get startStatus() { return startStatus(); }, on: on,
    seek: seek, seekTo: seekTo, liveWindow: liveWindow, get tshift() { return !!(cur && cur.tshift); }, liveSeek: liveSeek, applyDisplay: applyDisplay, suspend: suspend, resume: resume,
    audioTracks: function () { return eng && eng.audio ? eng.audio() : []; }, describeTrack: describeTrack, fileAudio: fileAudio,
    // More audio tracks in the movie file than the TV's player lists (views.js shows Audio track for them).
    moreInFile: function () { return !!(cur && !cur.conv && cur.fileAudioN > 1 && (eng && eng.audio ? eng.audio() : []).length < 2); },
    qualities: function () { return eng && eng.levels ? eng.levels() : []; },
    qualityAuto: function () { return !!(eng && eng.auto && eng.auto()); },
    setQuality: function (i) { if (eng && eng.setLevel) eng.setLevel(i); },
    setRate: function (r) { if (video) video.playbackRate = r; },
    get rate() { return video ? video.playbackRate : 1; },
    streamFormat: streamFormat, setStreamFormat: setStreamFormat, canSwitchFormat: canSwitchFormat, channelEngine: channelEngine, _storageNote: function () { return storageNote(); }, channelVolume: channelVolume, setChannelVolume: setChannelVolume, VOLUMES: VOLUMES, setChannelEngine: setChannelEngine,
    displayFor: displayFor, setAspect: setAspect, aspectName: aspectName, filmShape: filmShape, wideBy: wideBy, aspectFit: aspectFit, aspectLooks: aspectLooks, ASPECTS: ASPECTS, ASPECT_NAMES: ASPECT_NAMES,
    setAudio: function (i) {
      if (!eng || !eng.setAudio) return;
      if (cur) cur.userAudio = true;
      // A track this TV can't play, picked by hand: convert it (when the converter is there).
      if (cur && !cur.conv && cur.badTracks && cur.badTracks[i] && cur.probe && window.Convert && Convert.key) {
        var t = cur.probe.tracks[i] || {};
        useConv({ src: cur.origUrl || cur.url, a: i, fmt: Convert.fmtFor(cur.probe.video), codec: t.codec, channels: t.channels || 0, tracks: cur.probe.tracks, bad: cur.badTracks, dur: cur.probe.dur }, 'Converting ' + (Convert.NAMES[t.codec] || t.codec) + ' audio for this TV');
        cur.startAt = Math.max(0.1, position()); cur.retries = 0;
        return start(token);
      }
      eng.setAudio(i);
    },
    bestAudio: bestAudio, describeTrack: describeTrack,
    get stats() { return lastStats; },
    get current() { return cur && cur.ch; },
    // The address playing now as the provider gives it (before the helper or a converter), for another player (boxapp.js).
    get streamUrl() { return cur ? cur.origUrl || cur.url : ''; },
    get live() { return !cur || cur.live; },
    // A web radio station playing (discussion #621), and the address it plays (after its .pls), for radio.js.
    get radio() { return !!(cur && cur.radio); }, get radioUrl() { return cur && cur.radio ? cur.url : ''; }, radioStream: radioStream,
    get meta() { return cur && cur.meta; },
    // What the stream is: "4K  HEVC  Dolby Vision 8  E-AC-3 5.1", once known.
    get media() { return cur && cur.media ? Caps.label(cur.media) : ''; },
    get mediaInfo() { return cur && cur.media; },
    get engine() { return st ? ENGINE_NAMES[st.kind] || st.kind : ''; },
    get position() { return position(); },
    get duration() { return cur && cur.conv && cur.conv.dur ? cur.conv.dur : video && isFinite(video.duration) && video.duration > 0 ? video.duration : cur && cur.knownDur ? cur.knownDur : 0; },
    // Sound being converted right now: { codec, track, from } (Stream info, tests).
    get converting() { return cur && cur.conv ? { codec: cur.conv.codec, track: cur.conv.a, from: cur.conv.t, base: cur.conv.base, fmt: cur.conv.fmt, url: st && st.state !== 'idle' && video ? video.getAttribute('src') || '' : '' } : null; },
    get paused() { return !video || video.paused; },
    get userPaused() { return !!(st && st.userPaused); },
    get playing() { return !!(st && st.state === 'playing'); },
    get state() { return st ? st.state || 'idle' : 'idle'; },        // loading, buffering, playing, error, ended, idle
    get cc() { return ccState(); },
    setCC: function (on) { Store.settings.cc = !!on; Store.saveSettings(); ccLast = '-'; try { ccDraw(); } catch (e) {} }
  };
})();
