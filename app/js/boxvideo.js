/* The box's own player behind the page's video element, on an Android TV box (android/tv BoxPlayer.kt, Media3).  The
   player (player.js) uses it where it would use the TV's own player on webOS: the video element keeps its place on
   the page, and while a video plays on the box its media properties (currentTime, duration, paused, buffered,
   readyState, the picture's size, audioTracks...) and play(), pause() answer for the box's player, and its events
   (loadedmetadata, playing, waiting, timeupdate, pause, ended, error...) come from it.  So the rest of TiviBro (the
   player's watchdog, the info bar, seeking, audio tracks) works unchanged.

   The box draws the picture under the page: while it plays, the video element and everything around it are
   transparent, and the picture is placed where the element is (Platform.box.rect).  Behind Settings > Playback >
   Use the box's own player (boxPlayer, on by default since the first release for boxes).  Nothing of this on webOS.
   attach(video, url, opts{ ua, start, live, tracks(), unplayable(codec, channels), fx, lang, box }), detach(video), on(). */
var BoxVideo = (function () {
  'use strict';
  var PROPS = ['currentTime', 'duration', 'paused', 'buffered', 'readyState', 'videoWidth', 'videoHeight', 'seeking', 'ended', 'error',
    'playbackRate', 'audioTracks', 'play', 'pause', 'load', 'getVideoPlaybackQuality'];
  var att = null;          // { video, snap, timer, seeking, want, rect, faded }

  // Is the box's own player to be used: on a box that has it, with the setting on.
  function on() {
    return typeof Platform !== 'undefined' && !!Platform.box && typeof Store !== 'undefined' && !!(Store.settings && Store.settings.boxPlayer);
  }
  function fire(type) { if (att) { try { att.video.dispatchEvent(new Event(type)); } catch (e) {} } }

  /* What the box's player says now (Platform.box.state), compared with what it said before: the video element's
     events for what changed. */
  function poll() {
    if (!att) return;
    var s; try { s = JSON.parse(Platform.box.state() || '{}'); } catch (e) { s = {}; }
    var o = att.snap || {}; att.snap = s;
    if (s.w && !o.w) { fire('loadedmetadata'); fire('loadeddata'); fire('canplay'); }
    if (s.dur !== o.dur) fire('durationchange');
    if (s.state === 'buffering' && o.state !== 'buffering' && o.state) fire('waiting');
    if (s.playing && !o.playing) fire('playing');
    if (!s.playing && o.playing && !s.want) fire('pause');
    if (att.seeking && s.state === 'ready') { att.seeking = false; fire('seeked'); }
    if (s.pos !== o.pos) fire('timeupdate');
    if (s.buf !== o.buf) fire('progress');
    if (s.state === 'ended' && o.state !== 'ended') fire('ended');
    if (s.err && !o.err) fire('error');
    // The tracks known: the player picks the preferred one (preferAudio), as after the element's addtrack.
    // A listener above can let the player go (an error or the end stops it: detach sets att to null), issue #616.
    if (!att) return;
    if ((s.audio || []).length && !(o.audio || []).length && att.tracks) att.tracks();
    if (!att) return;
    /* Tracks known but none the box can play (ok false), once: AC-3 on a Shield, which has no AC-3 decoder, while
       dialogue boost has the sound decoded on the box, or with surround to the receiver off.  The player then sends
       the sound through the converter (player.js boxSound). */
    var aud = s.audio || [];
    if (!att.noSound && s.state === 'ready' && aud.length && !aud.some(playable) && att.unplayable) {
      att.noSound = true;
      att.unplayable(soundCodec(aud[0].codec), +aud[0].ch || 2);
    }
    if (!att) return;
    texts(s);
    place();
  }
  // A Media3 sound type as the codec names caps.js and the converter use: 'audio/ac3' -> 'ac3', 'audio/vnd.dts' -> 'dts'.
  /* A sound track the box can play here: its player says so, and while a phone listens (android/tv ListenTap) it
     must also be one the box decodes itself, since Dolby passed on to the receiver never reaches the phone (Media3
     passes it on whatever the sink is told; caps.js unplayable has no passthrough while listening). */
  function playable(a) {
    if (!a.ok) return false;
    if (!(Platform.listening && Platform.listening()) || typeof Caps === 'undefined' || !Caps.unplayable) return true;
    return !Caps.unplayable(soundCodec(a.codec), +a.ch || 2);
  }
  function soundCodec(mime) {
    var m = String(mime || '').toLowerCase().replace(/^audio\//, '');
    return m === 'vnd.dts' || m === 'vnd.dts.hd' ? 'dts' : m === 'true-hd' ? 'truehd' : m === 'mp4a-latm' ? 'aac' : m;
  }
  /* The page's width in CSS pixels, as wide as the WebView: the layout's, not window.innerWidth, which on a Shield
     said 2009 for a 1920 page (the zoomed-out viewport) and put the box's picture short of the right and bottom. */
  function pageWidth() { return (document.documentElement && document.documentElement.clientWidth) || window.innerWidth; }
  /* The picture where the video element is, sent when it moved (the guide's corner, full screen, a preview). */
  function place() {
    var r = att.video.getBoundingClientRect(), p = picture(r), k = [Math.round(p.left), Math.round(p.top), Math.round(p.width), Math.round(p.height), pageWidth()].join(',');
    if (k === att.rect) return;
    att.rect = k;
    Platform.box.rect(p.left, p.top, p.width, p.height, pageWidth());
    under(r);
    backdrop('main', r);
  }
  /* Where the picture itself shows inside the element's box r (as drawn, transforms included): what object-fit
     makes of the video's shape, as the page's own video would (player.js applyDisplay sets Original, Fill, Zoom or
     a fixed shape as object-fit and a scale).  Fill (and the fixed shapes, which scale a filled box) is the box itself;
     Original fits inside it with bars, Zoom covers it and runs past.  The box's picture is placed there. */
  function picture(r) {
    var s = att.snap || {}, vw = +s.w, vh = +s.h, fit = att.video.style.objectFit || 'contain';
    if (!vw || !vh || !r.width || !r.height || fit === 'fill') return r;
    var A = vw / vh, w, h;
    if ((fit === 'cover') === (r.width / r.height < A)) { h = r.height; w = h * A; } else { w = r.width; h = w / A; }
    return { left: r.left + (r.width - w) / 2, top: r.top + (r.height - h) / 2, width: w, height: h };
  }
  /* The page under the picture made see-through too: on webOS the video element is drawn over what lies beneath it,
     but here the box's picture is behind the whole page, so anything under the element hid it (the guide's corner
     showed its channel card instead of the channel, seen on the Shield).  What sits wholly inside the picture is
     hidden, larger things lose their background; both come back when the picture moves or stops (unhide). */
  function under(r) { unhide(); hideUnder(att.video, r, att.hid); }
  // What lies under element el (at r) on the page: hidden when wholly inside r, else see-through; kept in list to undo.
  function hideUnder(el0, r, list) {
    if (!document.elementsFromPoint || r.width < 2) return;
    var seen = [], pts = [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]];
    pts.forEach(function (p) {
      var l = document.elementsFromPoint(r.left + r.width * p[0], r.top + r.height * p[1]), i = l.indexOf(el0);
      if (i < 0) return;
      l.slice(i + 1).forEach(function (el) { if (seen.indexOf(el) < 0 && !el.contains(el0)) seen.push(el); });
    });
    seen.forEach(function (el) {
      var b = el.getBoundingClientRect(), inside = b.left >= r.left - 2 && b.top >= r.top - 2 && b.right <= r.right + 2 && b.bottom <= r.bottom + 2;
      list.push([el, el.style.visibility, el.style.background]);
      if (inside) el.style.visibility = 'hidden'; else el.style.background = 'transparent';
    });
  }
  var holes = {}, back = null;
  /* The theme's colour behind the see-through page, with holes where the box's pictures are: making the page's
     own background see-through (clear(), tiles) left the box's black everywhere else, so a theme like Nord turned
     black as soon as a channel played.  holes: { key: element rect }, one per picture; none left, it goes. */
  function backdrop(key, r) {
    if (r) holes[key] = { l: r.left, t: r.top, r: r.right, b: r.bottom }; else delete holes[key];
    var keys = Object.keys(holes);
    if (!keys.length) { if (back && back.parentNode) back.parentNode.removeChild(back); back = null; return; }
    if (!back) {
      back = document.createElement('div');
      back.id = 'boxBackdrop';
      back.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:-1;pointer-events:none;background:var(--ink)';
      document.body.insertBefore(back, document.body.firstChild);
    }
    // The whole page, then each hole the other way round: evenodd leaves the holes out.  A hole inside another one
    // (Multiview's picture in picture: the small box over the big video) is left out, since evenodd would fill it in
    // again and cover the small box's picture with the theme.
    var pts = ['0 0', '100% 0', '100% 100%', '0 100%', '0 0'];
    var within = function (a, b) { return a !== b && a.l >= b.l && a.t >= b.t && a.r <= b.r && a.b <= b.b; };
    // Two holes the same size: only the first is kept, for the same reason.
    var outer = keys.filter(function (k) { return !keys.some(function (o) { return within(holes[k], holes[o]) && !(within(holes[o], holes[k]) && o > k); }); });
    outer.forEach(function (k) { var h = holes[k]; pts.push(h.l + 'px ' + h.t + 'px', h.l + 'px ' + h.b + 'px', h.r + 'px ' + h.b + 'px', h.r + 'px ' + h.t + 'px', h.l + 'px ' + h.t + 'px', '0 0'); });
    back.style.clipPath = 'polygon(evenodd, ' + pts.join(', ') + ')';
  }
  function undo(list) { list.forEach(function (x) { x[0].style.visibility = x[1]; x[0].style.background = x[2]; }); list.length = 0; }
  function unhide() { undo(att.hid || (att.hid = [])); }
  // The video element and the page around it see-through while the box plays under them; put back on detach.
  function clear(video) {
    var out = [];
    for (var el = video; el && el.style; el = el.parentNode) { out.push([el, el.style.background]); el.style.background = 'transparent'; }
    return out;
  }
  // Media errors as the page's video element gives them: 2 network, 3 decode, 4 the format (Media3's error codes by thousands).
  function mediaError(s) {
    if (!s.err) return null;
    var c = +s.errCode || 0, code = c >= 2000 && c < 3000 ? 2 : c >= 4000 && c < 5000 ? 3 : 4;
    return { code: code, message: String(s.err) };
  }
  // The box's audio tracks as the video element's audioTracks: label, language, and enabled to switch.
  function tracks() {
    var l = (att && att.snap && att.snap.audio) || [], out = l.map(function (t) {
      var x = { id: t.id, label: t.label || '', language: t.lang || '', kind: 'main' };
      Object.defineProperty(x, 'enabled', { get: function () { return !!t.on; }, set: function (v) { if (v) Platform.box.audio(t.id); } });
      return x;
    });
    out.addEventListener = out.removeEventListener = function () {};
    return out;
  }

  /* The box's player for this video element, playing url.  The element's own media properties are covered by the
     box's until detach. */
  function attach(video, url, opts) {
    detach();
    opts = opts || {};
    att = { video: video, snap: {}, seeking: false, rect: '', hid: [], faded: clear(video), tracks: typeof opts.tracks === 'function' ? opts.tracks : null,
      unplayable: typeof opts.unplayable === 'function' ? opts.unplayable : null, fileSubs: !!opts.fileSubs };
    /* The element itself unseen: with no source of its own, Android's WebView draws its grey "play" picture in it,
       over the box's picture (seen on a Shield).  Its place on the page still sets where the picture goes. */
    att.opacity = video.style.opacity; video.style.opacity = '0';
    var S = function () { return att ? att.snap : {}; }, def = function (k, get, set) { Object.defineProperty(video, k, { configurable: true, get: get, set: set }); };
    def('currentTime', function () { return +S().pos || 0; }, function (v) { att.seeking = true; Platform.box.seek(+v || 0); fire('seeking'); });
    // How far it can be gone back in: a live pause buffer's playlist (win), or a file's length.
    def('seekable', function () { var s = S(), e = s.win > 0 ? +s.win : s.dur > 0 && !s.live ? +s.dur : 0; return { length: e > 0 ? 1 : 0, start: function () { return 0; }, end: function () { return e; } }; });
    def('duration', function () { var s = S(); return s.dur > 0 && !s.live ? s.dur : s.live ? Infinity : NaN; });
    def('paused', function () { var s = S(); return s.want === false; });
    def('buffered', function () { var s = S(), on = s.buf > 0; return { length: on ? 1 : 0, start: function () { return s.live ? Math.max(0, (+s.pos || 0) - 30) : 0; }, end: function () { return +s.buf || 0; } }; });
    def('readyState', function () { var s = S(); return s.state === 'ready' ? 4 : s.w ? 2 : 0; });
    def('videoWidth', function () { return +S().w || 0; });
    def('videoHeight', function () { return +S().h || 0; });
    def('seeking', function () { return !!(att && att.seeking); });
    def('ended', function () { return S().state === 'ended'; });
    def('error', function () { return mediaError(S()); });
    def('playbackRate', function () { return +S().rate || 1; }, function (v) { Platform.box.rate(+v || 1); });
    def('audioTracks', function () { return tracks(); });
    def('play', function () { return function () { S().want = true; Platform.box.play(); return Promise.resolve(); }; });
    def('pause', function () { return function () { S().want = false; Platform.box.pause(); }; });
    def('load', function () { return function () {}; });
    def('getVideoPlaybackQuality', function () { return function () { return { droppedVideoFrames: 0, totalVideoFrames: 0 }; }; });
    /* fx: dialogue boost, night mode, even volume (dialog.js fx) for the box's own effects; lang: the preferred sound
       language; box: Settings > Playback > The box's player (player.js boxOpts). */
    Platform.box.open(url, JSON.stringify({ ua: opts.ua || '', start: +opts.start || 0, live: !!opts.live, fx: opts.fx || {}, lang: opts.lang || '', box: opts.box || {} }));
    att.timer = setInterval(poll, 250);
    fire('loadstart');
  }
  /* The box's subtitle tracks (HLS and DASH subtitles, a file's own) as the video element's text tracks, so the
     Subtitles menu lists them and the page draws them (subs.js) as any other: made once the box knows them, the one
     showing chosen on the box (Platform.box.text), and its lines added as cues on the box's clock.  The box only says
     what is on screen now, so a line runs from when it came until the next one replaces it (its end set then) or
     the screen clears (taken off).  The last 30 lines are kept. */
  function texts(s) {
    var l = s.text || [], v = att.video;
    /* An MKV or MP4 whose subtitles the page reads itself (fileSubs, embedsubs.js): the box's copies of the same
       tracks stay out, unless the page's reader gave up.  Both in the menu, a Plex movie listed each subtitle twice
       under the same name, and a pick by name or language landed on the first English one, the forced track. */
    if (att.fileSubs && !/^(error|unavailable)$/.test(v._mkvSubsState || '') && !att.text) return;
    if (l.length && !att.text && v.addTextTrack) {
      att.text = {};
      l.forEach(function (t) {
        var tr = v.addTextTrack('subtitles', t.label || '', t.lang || ''); tr.mode = 'disabled';
        att.text[t.id] = tr;
      });
    }
    if (!att.text) return;
    var want = '';
    Object.keys(att.text).forEach(function (id) { if (att.text[id].mode === 'showing') want = id; });
    if (want !== (att.textOn || '')) { att.textOn = want; att.subCue = null; att.subText = ''; Platform.box.text(want); return; }
    if (!want) return;
    var tr = att.text[want], line = (s.sub || []).map(function (c) { return String(c.t); }).join('\n'), pos = +s.pos || 0;
    if (line === att.subText) return;
    att.subText = line;
    if (att.subCue) { if (line) att.subCue.endTime = Math.max(att.subCue.startTime + 0.05, pos); else try { tr.removeCue(att.subCue); } catch (e) {} }
    att.subCue = null;
    if (line && typeof VTTCue !== 'undefined') { try { att.subCue = new VTTCue(pos, pos + 3600, line); tr.addCue(att.subCue); } catch (e) {} }
    while (tr.cues && tr.cues.length > 30) { try { tr.removeCue(tr.cues[0]); } catch (e) { break; } }
  }
  /* The closed captions the box's player shows now (BoxPlayer ccJson), as captions.js gives a screen: { key, lines:
     [{ row 1-15, col 0-31, text }] }, for player.js ccDraw.  null when none are showing.  Lines without a place go at
     the bottom, in order; a line as a fraction of the height or a row number (negative from the bottom). */
  function cc() {
    var l = (att && att.snap && att.snap.cc) || [];
    if (!l.length) return null;
    att.ccSeen = true;
    /* A cue can hold several lines (roll-up captions: three, joined by line breaks): one row each, the last on the
       cue's row, the others above it. */
    var lines = [];
    l.forEach(function (c, i) {
      var row = c.l == null ? 15 - (l.length - 1 - i) : c.lt === 0 ? Math.round(c.l * 15) : c.l < 0 ? 16 + c.l : c.l + 1;
      var col = c.p == null ? 4 : Math.round((c.p - 0.1) / 0.8 * 32), parts = String(c.t).split('\n');
      parts.forEach(function (t, k) {
        lines.push({ row: Math.max(1, Math.min(15, row - (parts.length - 1 - k))), col: Math.max(0, Math.min(31, col)), text: t });
      });
    });
    return { key: lines.map(function (x) { return x.row + ':' + x.col + ':' + x.text; }).join('|'), lines: lines };
  }
  // The box's player stopped and the element its own again, its page opaque as it was.
  function detach() {
    if (!att) return;
    var a = att; att = null;
    clearInterval(a.timer);
    PROPS.forEach(function (k) { delete a.video[k]; });
    (a.hid || []).forEach(function (x) { x[0].style.visibility = x[1]; x[0].style.background = x[2]; });
    a.faded.forEach(function (x) { x[0].style.background = x[1]; });
    backdrop('main', null);
    a.video.style.opacity = a.opacity || '';
    // Its subtitle tracks can't be taken off the element: switched off and left out of the menus (Subs.retire).
    if (a.text) Object.keys(a.text).forEach(function (id) { if (typeof Subs !== 'undefined' && Subs.retire) Subs.retire(a.text[id]); else a.text[id].mode = 'disabled'; });
    Platform.box.stop();
  }
  var tileN = 0;
  /* Multiview's other boxes as videos of their own on a box (android/tv BoxPlayer tiles), without sound: el is the box's
     picture element on the page, kept see-through (with what lies under it) while the box's video plays behind the
     page where el is.  Returns { el, stop(), state(), sound(on) }; state().err says when it failed (Multiview then falls back
     to the helper's moving pictures).  null when the box can't. */
  function tile(el, url, opts) {
    if (!on() || !Platform.box.tiles) return null;
    var id = 't' + (++tileN), t = { rect: '', hid: [], bg: el.style.background, gone: false };
    el.style.background = 'transparent';
    Platform.box.tile(id, url, JSON.stringify({ ua: (opts && opts.ua) || '' }));
    function placeTile() {
      if (t.gone || !el.isConnected) return;
      var r = el.getBoundingClientRect(), k = [r.left, r.top, r.width, r.height].map(Math.round).join(',');
      if (k === t.rect) return;
      t.rect = k; Platform.box.tileRect(id, r.left, r.top, r.width, r.height, pageWidth());
      undo(t.hid);
      // Its box and the page around it see-through (as clear() does for the main video), and what lies under it.
      for (var a = el.parentNode; a && a.style; a = a.parentNode) { t.hid.push([a, a.style.visibility, a.style.background]); a.style.background = 'transparent'; }
      hideUnder(el, r, t.hid);
      backdrop(id, r);
    }
    t.timer = setInterval(placeTile, 500); setTimeout(placeTile, 0);
    return { el: el, state: function () { try { return JSON.parse(Platform.box.tileState(id) || '{}'); } catch (e) { return {}; } },
      sound: function (on) { if (!t.gone) Platform.box.tileSound(id, on); },
      stop: function () { if (t.gone) return; t.gone = true; clearInterval(t.timer); undo(t.hid); backdrop(id, null); el.style.background = t.bg; Platform.box.tileStop(id); } };
  }
  // The main video's sound off or back (Multiview's sound from another box): the box's player, or the page's own.
  function sound(on) {
    if (att) { if (Platform.box.sound) Platform.box.sound(on); return; }
    var v = document.getElementById('video'); if (v) v.muted = !on;
  }
  return { on: on, attach: attach, detach: detach, cc: cc, tile: tile, sound: sound, get attached() { return !!att; }, get ccSeen() { return !!(att && att.ccSeen); } };
})();
