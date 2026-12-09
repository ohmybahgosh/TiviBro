/* Multiview: two channels side by side (quick menu > Multiview, or hold OK > Watch in Multiview), for two games at
   once.  webOS gives an app one video decoder, and a second <video> stops the first (multiview-research in the
   project notes).  So the channel with sound plays as video in its box, and the other one is live video without
   sound that the network helper makes (service/multiview.js: ffmpeg on the TV, every frame, up to 30 a second, as
   JPEGs, sent at an even pace).  OK on the other box swaps them.  Each box uses a connection to the
   provider, so a login allowing one connection can't.  Two boxes only (a solid two rather than a choppy four;
   the helper and the layout could do four).

   Keys: ◀ ▶ ▲ ▼ move between boxes, OK gives that box the sound (or picks a channel for an empty box: your groups,
   then their channels, as in the guide), Red changes the box's channel, CH + and CH − step it along its group, Yellow takes it out, Green picks the
   layout (side by side, picture in picture, one big with two small, or four in a grid), and Blue, Play, Back or OK on the box with sound go
   fullscreen on that channel.  Hold OK (or Info) lists all of these, for remotes without colour buttons.  Multiview in the quick menu comes back to the same channels. */
var Multiview = (function () {
  var T = function (s, v) { return typeof I18n !== 'undefined' ? I18n.t(s, v) : s; };
  var last = [], open = false, boxes = [], sel = 0, main = -1, root = null, key = '', layout = 2, shape = 'two', statT = 0;
  /* The layouts (Green): how many boxes each has.  In the ones with a big box (BIG), the box with sound is always the
     big one: OK on a small box swaps its channel into the big one. */
  var SHAPES = { two: 2, pip: 2, focus: 3, four: 4 }, SHAPE_ORDER = ['two', 'pip', 'focus', 'four'], BIG = { pip: 1, focus: 1 };
  function shapeName(sh) { return { two: T('Side by side'), pip: T('Picture in picture'), focus: T('One big, two small'), four: T('Four boxes') }[sh] || sh; }
  // On a box: the box whose sound plays when it isn't the main video's (-1: the main video's own; see hear).
  var heard = -1;
  function soundBox() { return heard >= 0 ? heard : main; }
  var GAP = 16, TOP = 60, HINTS = 56;

  function base() { return typeof Net !== 'undefined' && Net.port && Net.active ? 'http://127.0.0.1:' + Net.port : ''; }
  function can() { return !!base() && typeof Convert !== 'undefined'; }
  function stage() { return document.getElementById('stage'); }

  /* Where each box goes (the screen's 1920x1080, 16:9 boxes): two side by side; picture in picture (the first box
     fills the screen, the second in the bottom right corner over it); one big on the left with two small stacked on
     the right; four in a 2x2 grid. */
  function rects(sh) {
    var W = 1920, H = 1080, out = [], n = SHAPES[sh] || 2;
    if (sh === 'pip') {
      var pw = 560, ph = 315;
      out.push([0, 0, W, H], [W - 48 - pw, H - HINTS - 24 - ph, pw, ph]);
    } else if (sh === 'focus') {
      var bw = 1440, bh = 810, sw = W - GAP * 3 - bw, sh2 = Math.round(sw * 9 / 16);
      out.push([GAP, TOP + GAP, bw, bh], [GAP * 2 + bw, TOP + GAP, sw, sh2], [GAP * 2 + bw, TOP + GAP * 2 + sh2, sw, sh2]);
    } else if (n <= 2) {
      var w = (W - GAP * 3) / 2, h = Math.round(w * 9 / 16), y = Math.round((H - h) / 2);
      out.push([GAP, y, w, h], [GAP * 2 + w, y, w, h]);
    } else {
      var h2 = (H - TOP - HINTS - GAP * 2) / 2, w2 = Math.round(h2 * 16 / 9), x0 = Math.round((W - w2 * 2 - GAP) / 2);
      out.push([x0, TOP + GAP, w2, h2], [x0 + w2 + GAP, TOP + GAP, w2, h2], [x0, TOP + GAP * 2 + h2, w2, h2], [x0 + w2 + GAP, TOP + GAP * 2 + h2, w2, h2]);
    }
    return out.map(function (r) { return r.map(Math.round); });
  }

  function tileUrl(c, w) {
    var u = Source.streamUrl(c, 'ts');
    if (typeof Net !== 'undefined' && Net.unwrap) u = Net.unwrap(u);
    var ua = Store.plOf && Store.plOf(c) && Store.plOf(c).ua || '';
    /* Two boxes (one of pictures beside the video): every frame, up to 30 a second, as smooth as the channel allows
       for a game beside a game.  Four: lighter, without the frames nothing needs, up to 20 a second each.
       On a C2 with the 64-bit ffmpeg: a 1080p channel's every frame takes about 0.8 of a core. */
    var one = boxes.filter(function (b) { return b.c; }).length <= 2;
    return base() + '/mv/' + key + '/tile.mjpg?id=' + encodeURIComponent(c.k).slice(0, 20) + '&w=' + w + '&f=' + (one ? '30&s=1' : '20') + '&u=' + encodeURIComponent(u) + (ua ? '&ua=' + encodeURIComponent(ua) : '');
  }

  // Builds the Multiview screen: its title and a box for each place in the layout.
  function build() {
    if (root) root.remove();
    root = U.el('div', 'mv mv-' + shape); root.id = 'mv';
    var title = U.el('div', 'mv-title', T('Multiview'));
    root.appendChild(title);
    var rs = rects(shape);
    boxes.forEach(function (b, i) {
      var r = rs[i], el = U.el('div', 'mv-box');
      el.style.left = r[0] + 'px'; el.style.top = r[1] + 'px'; el.style.width = r[2] + 'px'; el.style.height = r[3] + 'px';
      b.el = el; b.r = r;
      // The middle of a box with no picture yet: "Tuning in…", "No picture from this channel" or "Add a channel".
      var mid = U.el('div', 'mv-mid'); mid.appendChild(U.el('b')); mid.appendChild(U.el('small')); el.appendChild(mid); b.mid = mid;
      var label = U.el('div', 'mv-label'); label.setAttribute('data-raw', ''); el.appendChild(label); b.label = label;
      root.appendChild(el);
    });
    var hints = U.el('div', 'mv-hints');
    [['', T('OK  sound from this box')], ['', T('CH +/−  next channel')], ['red', T('Change channel')], ['green', T('Layout')], ['yellow', T('Take it out')], ['blue', T('Fullscreen')], ['', T('Hold OK  more')]].forEach(function (h) {
      if (!h || (h[0] && typeof Keymap !== 'undefined' && Keymap.colors && !Keymap.colors())) return;    // no colour buttons: Hold OK has them
      // The button as a key cap ("OK", "CH +/−") or a colour dot, then what it does, as the other screens' hints.
      var sp = U.el('span', h[0] ? 'mv-k ' + h[0] : 'mv-k');
      if (!h[0] && UI.hintBody) UI.hintBody(sp, '', h[1]); else sp.textContent = h[1];
      hints.appendChild(sp);
    });
    root.appendChild(hints);
    document.body.appendChild(root);
    boxes.forEach(paint);
  }

  // A box: the video (main: the stage sits in it), pictures, or "Add a channel".
  function paint(b, i) {
    if (b.img && !b.keep && (i === main || !b.c)) { stopPic(b); }
    b.el.classList.toggle('main', i === main);
    b.el.classList.toggle('on', i === sel);
    b.el.classList.toggle('empty', !b.c);
    var tag = b.c && Library.versionTag ? Library.versionTag(b.c) : '';
    var name = b.c ? Library.name(b.c) + (tag ? '  ' + tag : '') : T('Add a channel');
    b.label.textContent = name;
    midSays(b, !b.c ? 'add' : i === main ? '' : b.img ? b.midKind || '' : 'wait');
    if (i === soundBox()) b.label.insertAdjacentHTML('afterbegin', '<svg class="mv-snd" viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none"/></svg>');
    if (b.c && i !== main && !b.img) {
      var vid = boxTile(b);
      if (vid) { b.el.insertBefore(vid.el, b.label); b.img = vid; midSays(b, ''); if (i === heard) vid.sound(true); return; }
      var pic = Pic(tileUrl(b.c, 640), function () {
        if (b.img !== pic) return;
        // Once: the helper may have started again since (a new key), or the channel stopped for a moment.
        if (!b.retried) {
          b.retried = true;
          Convert.ensureKey(true).then(function (k) { key = k; if (b.img === pic && open) { stopPic(b); paint(b, boxes.indexOf(b)); } });
          return;
        }
        b.el.classList.add('failed'); b.label.textContent = name; midSays(b, 'failed');
      }, function () { if (b.img === pic) midSays(b, ''); });
      b.el.insertBefore(pic.el, b.mid); b.img = pic; midSays(b, 'wait');
    }
  }

  /* On an Android box with its own player: the box's channel as a video of its own (BoxVideo.tile), its sound off,
     instead of the helper's pictures (a box has decoders to spare, a TV has one).
     The box's player fetches the stream itself, with the playlist's User-Agent, as the main video does: four streams
     through the helper kept it busy, and on a 1.7 GB Fire TV stick Android closed the helper for memory, every
     box with it.  A channel with its own headers (hdr), or one the box couldn't open directly (a certificate it
     doesn't trust, say), goes through the helper; when that fails too, this box goes back to the pictures. */
  function boxTile(b) {
    if (typeof BoxVideo === 'undefined' || !BoxVideo.tile || b.noTile) return null;
    var c = b.c, el = U.el('div', 'mv-pic mv-tile'), pl = Store.plOf ? Store.plOf(c) : null;
    var url = Source.streamUrl(c, 'ts'), viaHelper = !!(b.tileWrap || c.hdr) && Net.active;
    var ua = c.ua || (Net.uaFor ? Net.uaFor(pl || Store.playlist) : Net.ua) || '';
    var t = BoxVideo.tile(el, viaHelper ? Net.wrap(url, { pl: pl, ua: c.ua || '', hdr: c.hdr || null }) : url, { ua: viaHelper ? '' : ua });
    if (!t) return null;
    var w = { el: el, video: true, sound: t.sound, stop: function () { clearInterval(chk); t.stop(); el.remove(); } };
    var chk = setInterval(function () {
      if (b.img !== w) return clearInterval(chk);
      if (!t.state().err) return;
      clearInterval(chk);
      if (!viaHelper && Net.active) { b.tileWrap = true; Log.info('multiview', 'The box couldn\'t open ' + Library.name(c) + ' directly; through the helper'); }
      else { b.noTile = true; Log.warn('multiview', 'The box couldn\'t play ' + Library.name(c) + ' as video; pictures instead'); }
      stopPic(b); paint(b, boxes.indexOf(b));
    }, 2000);
    return w;
  }
  function stopPic(b) { if (b.img) { b.img.stop(); b.img = null; } b.midKind = ''; }
  // A still of a box's pictures, shown where the video goes until the video plays.
  function hold(b) {
    var img = b.img && !b.img.video && b.img.el;
    if (!img || !img.naturalWidth) return;
    var cv = document.createElement('canvas'); cv.className = 'mv-pic mv-still';
    cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    try { cv.getContext('2d').drawImage(img, 0, 0); } catch (e) { return; }
    // In the video's own box (the stage, over the boxes), under its spinner.
    var st = stage(), v = document.getElementById('video'), done = false;
    st.insertBefore(cv, document.getElementById('spinner'));
    function gone() { if (done) return; done = true; cv.remove(); if (v) v.removeEventListener('playing', gone); }
    if (v) v.addEventListener('playing', gone);
    setTimeout(gone, 8000);
  }

  /* A box's moving pictures: an <img> showing the helper's JPEGs one after another.  The helper sends them at an
     even pace (service/multiview.js), since an <img> shows each one the moment it comes.  A worker decoding them
     onto a canvas, paced here instead, took more than a core more on a C2 than the <img> (the TV's own JPEG
     decoding is far cheaper), and left the pictures less even, not more. */
  /* A box's moving pictures.  Hidden until the first one arrives (onFirst), so a box never shows the browser's
     broken-picture mark while it waits or when the channel sends nothing. */
  function Pic(url, onFail, onFirst) {
    var img = new Image(); img.className = 'mv-pic'; img.style.visibility = 'hidden';
    img.onerror = onFail;
    img.onload = function () { img.onload = null; img.style.visibility = ''; if (onFirst) onFirst(); };
    img.src = url;
    return { el: img, stop: function () { img.onerror = null; img.onload = null; img.src = ''; img.remove(); } };
  }
  /* What the middle of a box says: 'wait' (tuning in, with three dots), 'failed' (no picture, and how to try another
     channel), 'add' (an empty box) or '' (nothing: the picture is there). */
  function midSays(b, kind) {
    b.midKind = kind;
    if (!b.mid) return;
    b.mid.className = 'mv-mid' + (kind ? ' ' + kind : '');
    b.mid.firstChild.textContent = kind === 'wait' ? T('Tuning in…') : kind === 'failed' ? T('No picture from this channel') : kind === 'add' ? T('Add a channel') : '';
    b.mid.lastChild.textContent = kind === 'failed' ? T('CH + tries the next channel') : kind === 'add' ? T('OK picks one from your list') : '';
  }

  function placeStage() {
    var s = stage(), b = boxes[main];
    if (!b) return;
    s.classList.remove('full', 'preview'); s.classList.add('mv');
    s.style.left = b.r[0] + 'px'; s.style.top = b.r[1] + 'px'; s.style.width = b.r[2] + 'px'; s.style.height = b.r[3] + 'px';
  }

  /* Whether a swap can hold one connection more for a moment: the two channels from different playlists, or a login
     allowing more than its boxes use now (two boxes: three; four boxes: five) (Library.maxConn; unknown counts as no). */
  function roomy(a, b) {
    var pl = function (x) { var p = Store.plOf ? Store.plOf(x) : null; return p && p.id || ''; };
    if (!a || !a.c) return false;
    var used = boxes.filter(function (o) { return o.c && pl(o.c) === pl(b.c); }).length;
    return pl(a.c) !== pl(b.c) || (Library.maxConn ? +Library.maxConn(pl(b.c)) || 0 : 0) > Math.max(2, used);
  }
  /* A swap with room for a third connection, without a black box: the old channel's pictures start in its box
     while its video still plays there (up to 4 s for their first picture), then the new channel's video starts
     hidden while its box keeps showing its moving pictures, and shows in their place once it plays (or after 10 s).
     webOS can't copy a frame of the video (drawImage gives black), so a still of it isn't possible. */
  function swapSmooth(b, a) {
    var v = document.getElementById('video'), s = stage(), done = false, gone = false;
    b.keep = true;
    paint(a, boxes.indexOf(a));                       // the old channel's pictures, under its video for now
    function shown() {
      if (done) return; done = true;
      if (v) v.removeEventListener('playing', shown);
      s.classList.remove('mv-wait'); b.keep = false; stopPic(b); paint(b, boxes.indexOf(b));
    }
    function go() {
      if (gone || !open) return; gone = true;
      s.classList.add('mv-wait'); placeStage();
      if (v) v.addEventListener('playing', shown);
      setTimeout(shown, 10000);
      Views.startChannel(b.c, true);
    }
    if (a.img && !a.img.video) a.img.el.addEventListener('load', go);
    setTimeout(go, 4000);
  }

  /* On an Android TV or Fire TV box, where the other boxes are videos of their own: the sound moves to box i
     without tuning anything again (the box's tile plays its sound, the main video's goes quiet, or back).  Tuning
     both channels to swap them left a box black for a few seconds, and needed one provider connection more for
     a moment.  The channel with sound goes fullscreen when Multiview closes (close).  False when box i can't
     (pictures on a TV, or no main video): makeMain then swaps the channels as before. */
  function hear(i) {
    var b = boxes[i], was = heard >= 0 ? boxes[heard] : null;
    if (i === main) {
      if (heard < 0) return false;
      if (was && was.img && was.img.sound) was.img.sound(false);
      heard = -1; BoxVideo.sound(true);
    } else {
      if (main < 0 || !b || !b.c || !b.img || !b.img.video || !b.img.sound || typeof BoxVideo === 'undefined' || !BoxVideo.sound) return false;
      if (was && was.img && was.img.sound) was.img.sound(false); else BoxVideo.sound(false);
      heard = i; b.img.sound(true);
    }
    Log.info('multiview', 'Sound from ' + Library.name(boxes[soundBox()].c) + ' (both kept playing)');
    return true;
  }
  // The sound back to the main video (before the boxes are rebuilt, a channel changes or one goes).
  function unhear() { if (heard >= 0) hear(main); }

  // The box with sound (on a box, when its sound can't just move: hear): its pictures stop first (a provider connection back), then its channel plays as video.
  function makeMain(i) {
    var b = boxes[i];
    if (!b || !b.c || i === soundBox()) return;
    if (hear(i)) return;
    unhear();
    if (i === main) return;
    var was = main;
    main = i;
    if (was >= 0 && b.img && roomy(boxes[was], b)) {
      Log.info('multiview', 'Sound from ' + Library.name(b.c) + ', pictures for ' + Library.name(boxes[was].c) + ' (both kept moving while they swap)');
      return swapSmooth(b, boxes[was]);
    }
    /* Its last picture stays in the box, still, until the video has its first frame (or 8 seconds), so the box
       doesn't go black while the channel connects; the other box's pictures follow as soon as the video let go. */
    if (b.img) { hold(b); stopPic(b); }
    placeStage();
    Views.startChannel(b.c, true);
    Log.info('multiview', 'Sound from ' + Library.name(b.c) + (was >= 0 && boxes[was] && boxes[was].c ? ', pictures for ' + Library.name(boxes[was].c) : ''));
    setTimeout(function () { boxes.forEach(paint); }, was >= 0 ? 400 : 0);   // the old one's pictures after the video let go of its connection
  }

  /* A channel for a box: a small guide over the boxes, both still playing behind it.  Your groups on the left (as
     the guide has them: Favorites, Recent and your groups first, Search by name at the top), the group's channels
     on the right with their logo, what's on now with how far in it is, and what's next.  It opens on the group of
     the box's channel (or the one with sound), on that channel.  ▲ ▼ move, ◀ ▶ between the two lists, OK picks,
     Back closes. */
  var pk = null, ROWS = 8;
  function pick(i) {
    var gs = Library.groups().filter(function (g) { return !g.head && !g.hidden && !g.blocked; });
    var at = (boxes[i] && boxes[i].c) || (boxes[main] && boxes[main].c) || null, gi = 0, ci = 0;
    if (at) { var k = gs.findIndex(function (g) { return g.id === at.g; }); if (k >= 0) gi = k; }
    pk = { i: i, gs: gs, gi: gi + 1, ci: 0, col: 'ch', el: U.el('div', 'mv-guide') };
    var chs = list();
    if (at) { ci = chs.findIndex(function (c) { return c.k === at.k; }); pk.ci = Math.max(0, ci); }
    if (!chs.length) pk.col = 'gr';
    root.appendChild(pk.el);
    UI.setHandler(pickKeys);
    drawPick();
  }
  // The groups column: Search first, then the groups.
  function list() { var g = pk.gi > 0 ? pk.gs[pk.gi - 1] : null; return g ? Library.channels(g.id).slice(0, 2000) : []; }
  /* Draws Multiview's channel picker for a box: the groups (and Search by name) on the left, the group's channels on
     the right with what's on, and the ones already on screen marked. */
  function drawPick() {
    var el = pk.el, chs = list(), shown = {}, now = Date.now();
    boxes.forEach(function (b) { if (b.c) shown[b.c.k] = 1; });
    el.innerHTML = '';
    el.appendChild(U.el('div', 'mv-g-title', T('A channel for this box')));
    var gcol = U.el('div', 'mv-g-groups' + (pk.col === 'gr' ? ' on' : '')), names = [T('Search by name…')].concat(pk.gs.map(function (g) { return I18n.raw(g.name); }));
    var g0 = Math.max(0, Math.min(pk.gi - 4, names.length - 11));
    names.slice(g0, g0 + 11).forEach(function (n, j) { var r = U.el('div', 'mv-g-group' + (g0 + j === pk.gi ? ' sel' : ''), n); r.setAttribute('data-raw', ''); gcol.appendChild(r); });
    el.appendChild(gcol);
    var ccol = U.el('div', 'mv-g-chans' + (pk.col === 'ch' ? ' on' : ''));
    if (!chs.length) ccol.appendChild(U.el('div', 'mv-g-empty', pk.gi ? T('No channels in this group') : T('OK to type a name')));
    var c0 = Math.max(0, Math.min(pk.ci - 3, chs.length - ROWS));
    chs.slice(c0, c0 + ROWS).forEach(function (c, j) {
      var row = U.el('div', 'mv-g-row' + (c0 + j === pk.ci ? ' sel' : '') + (shown[c.k] ? ' shown' : ''));
      var lg = U.el('div', 'mv-g-logo'), src = Views.logoOf ? Views.logoOf(c) : '';
      if (src) { var im = new Image(); im.decoding = 'async'; im.onerror = function () { this.remove(); }; im.src = src; lg.appendChild(im); }
      row.appendChild(lg);
      var tx = U.el('div', 'mv-g-text');
      var nm = U.el('div', 'mv-g-name', (c.num ? c.num + '   ' : '') + Library.name(c) + (shown[c.k] ? '   ·   ' + T('on screen') : '')); nm.setAttribute('data-raw', ''); tx.appendChild(nm);
      var nn = Epg.nowNext ? Epg.nowNext(c) : null, p = nn && nn.now, nx = nn && nn.next;
      var pr = U.el('div', 'mv-g-now', p ? U.hhmm(p.s) + ' – ' + U.hhmm(p.e) + '   ' + p.t : T('No guide information')); pr.setAttribute('data-raw', ''); tx.appendChild(pr);
      if (p) { var bar = U.el('div', 'mv-g-bar'), fill = U.el('i'); fill.style.width = Math.max(0, Math.min(100, (now - p.s) / (p.e - p.s) * 100)) + '%'; bar.appendChild(fill); tx.appendChild(bar); }
      if (nx) { var nt = U.el('div', 'mv-g-next', T('Next') + ':  ' + U.hhmm(nx.s) + '   ' + nx.t); nt.setAttribute('data-raw', ''); tx.appendChild(nt); }
      row.appendChild(tx);
      row.onclick = function () { pk.ci = c0 + j; choose(); };
      ccol.appendChild(row);
    });
    if (chs.length > ROWS) ccol.appendChild(U.el('div', 'mv-g-pos', (pk.ci + 1) + ' / ' + chs.length));
    el.appendChild(ccol);
    var h = U.el('div', 'mv-g-hints', T('OK  pick') + '        ' + T('◀ ▶  groups and channels') + '        ' + T('Back  close'));
    el.appendChild(h);
  }
  function choose() {
    var c = list()[pk.ci], i = pk.i, g = pk.gi > 0 ? pk.gs[pk.gi - 1] : null;
    if (!c) return;
    closePick();
    setBox(i, c);
    if (boxes[i].c === c) boxes[i].g = g ? g.id : '';      // CH +/− then go along this group (step)
  }
  function closePick() { if (pk && pk.el) pk.el.remove(); pk = null; UI.setHandler(keys); boxes.forEach(paint); }
  // Remote buttons in Multiview's channel picker: the groups, the channels, OK to put one in the box, Back to close.
  function pickKeys(a) {
    if (!pk) return keys(a);
    var n = list().length;
    if (a === 'back') { closePick(); return true; }
    if (pk.col === 'gr') {
      if (a === 'up' && pk.gi > 0) { pk.gi--; pk.ci = 0; }
      else if (a === 'down' && pk.gi < pk.gs.length) { pk.gi++; pk.ci = 0; }
      else if (a === 'chup' || a === 'chdown') { pk.gi = Math.max(0, Math.min(pk.gs.length, pk.gi + (a === 'chup' ? -8 : 8))); pk.ci = 0; }
      else if (a === 'ok' && pk.gi === 0) { var i = pk.i; closePick(); search(i); return true; }
      else if ((a === 'right' || a === 'ok') && n) pk.col = 'ch';
      else return true;
    } else {
      if (a === 'up' && pk.ci > 0) pk.ci--;
      else if (a === 'down' && pk.ci < n - 1) pk.ci++;
      else if (a === 'chup' || a === 'chdown') pk.ci = Math.max(0, Math.min(n - 1, pk.ci + (a === 'chup' ? -ROWS : ROWS)));
      else if (a === 'left') pk.col = 'gr';
      else if (a === 'ok') { choose(); return true; }
      else return true;
    }
    drawPick();
    return true;
  }
  function search(i) {
    UI.prompt(T('A channel for this box'), '', function (q) {
      var found = Library.findChannels(q, {});
      if (!found.length) { U.toast(T('No channel named like that')); return; }
      UI.menu(T('Pick a channel'), found.slice(0, 40).map(function (x) {
        return { label: I18n.raw(Library.name(x)), action: function () { setBox(i, x); } };
      }));
    }, T('Part of its name is enough'), false, T('Find'));
  }
  // Two boxes or more of pictures: the smooth one goes lighter (and back), so the TV keeps up.
  function filled() { return boxes.filter(function (b) { return b.c; }).length; }
  function regear(before) {
    if ((before <= 2) === (filled() <= 2)) return;
    boxes.forEach(function (b, i) { if (b.img && i !== main) stopPic(b); });
    boxes.forEach(paint);
  }
  /* A channel into box i: refused at once when its login has no connection left for it (one box per connection),
     else its pictures start (or, in the box with sound, the channel plays as the video). */
  function setBox(i, c) {
    var b = boxes[i], before = filled();
    /* Two channels of a playlist whose login allows one connection: the provider refuses the second (or drops the
       first).  Said at once, instead of a box that never starts.  A channel of another playlist is fine. */
    var pl = function (x) { var p = Store.plOf ? Store.plOf(x) : null; return p && p.id || ''; };
    var most = c && Library.maxConn ? +Library.maxConn(pl(c)) || 0 : 0, same = boxes.filter(function (o, k) { return k !== i && o.c && pl(o.c) === pl(c); }).length;
    if (most === 1 && same) {
      U.toast(T('This login allows one connection, so a second channel from it can\'t play at the same time.  A channel from another playlist can.'), 7000);
      return;
    }
    // Four boxes: one connection each, which a login allowing two or three can't give.
    if (most > 1 && same >= most) {
      U.toast(T('This login allows {n} connections at once, so another channel from it can\'t play now.  A channel from another playlist can.', { n: most }), 7000);
      return;
    }
    if (i === main) unhear();               // a new main video comes with its own sound
    if (b.img) { stopPic(b); }
    b.c = c; b.retried = false; b.noTile = false; b.tileWrap = false; b.el.classList.remove('failed');
    if (i === main) { Views.startChannel(c, true); }
    paint(b, i);
    if (main < 0) makeMain(i);
    regear(before);
  }
  function remove(i) {
    var b = boxes[i], before = filled();
    if (!b.c) return;
    // The box with sound going: the sound back to the main video; the main one going: the box with sound takes its place.
    var h = heard;
    if (i === heard || i === main) unhear();
    if (b.img) { stopPic(b); }
    b.c = null;
    if (i === main) {
      main = -1; Player.stop();
      var next = h >= 0 && h !== i ? h : boxes.findIndex(function (x) { return x.c; });
      if (next >= 0) makeMain(next);
    }
    boxes.forEach(paint);
    regear(before);
  }

  /* Another layout (shape).  More boxes keeps the channels and adds empty boxes; fewer keeps the box with sound first
     and the next channels, and only when no more than that are filled (else it says to take some out first). */
  function relayout(sh) {
    var n = SHAPES[sh];
    if (!n || sh === shape) return;
    if (n < layout && filled() > n) { U.toast(n === 2 ? T('Take channels out first (Yellow), so two are left') : T('Take channels out first (Yellow), so {n} are left', { n: n }), 5000); return; }
    unhear();
    var before = filled(), keep = boxes.filter(function (b) { return b.c; });
    // The box with sound first when going down (or into a layout with a big box), so it stays the video; the others keep their order.
    if ((n < layout || BIG[sh]) && main >= 0) keep.sort(function (x, y) { return (y === boxes[main]) - (x === boxes[main]); });
    var had = main >= 0 ? boxes[main] : null;
    boxes.forEach(function (b) { if (b.img) stopPic(b); });
    var next = n < layout || BIG[sh] ? keep.slice(0, n) : boxes.slice();
    while (next.length < n) next.push({ c: null });
    boxes = next.map(function (b) { return { c: b.c }; });
    main = had ? boxes.findIndex(function (b) { return b.c && b.c.k === had.c.k; }) : -1;
    layout = n; shape = sh; sel = Math.min(sel, n - 1);
    // Side by side or picture in picture: the one kept for next time Multiview opens with two channels.
    if (n === 2) { Store.settings.mvShape = sh; Store.saveSettings(); }
    build(); placeStage();
    UI.setHandler(keys);
    Log.info('multiview', 'Layout: ' + sh + ', ' + n + ' boxes');
    regear(before);
  }

  /* Everything the colour buttons do, in a menu (Hold OK, or Info / the menu button): for remotes without colour
     buttons, like most Android TV boxes' and Fire TV's. */
  function actions(i) {
    var b = boxes[i];
    UI.menu(b && b.c ? Library.name(b.c) : T('Multiview'), [
      b && b.c && i !== soundBox() ? { label: T('Sound from this box'), action: function () { makeMain(i); boxes.forEach(paint); } } : null,
      { label: b && b.c ? T('Change channel') : T('Add a channel'), action: function () { pick(i); } },
      { label: T('Layout…'), sub: shapeName(shape), action: layoutMenu },
      b && b.c ? { label: T('Take it out'), action: function () { remove(i); } } : null,
      { label: T('Fullscreen'), action: function () { close(true); } }
    ]);
  }

  // The layouts to pick from (Green, or Hold OK > Layout…), the one in use ticked.
  function layoutMenu() {
    UI.menu(T('Layout'), SHAPE_ORDER.map(function (sh) {
      return { label: shapeName(sh), sub: T('{n} boxes', { n: SHAPES[sh] }), current: sh === shape, action: function () { relayout(sh); } };
    }));
  }
  /* The box in a direction from the one selected: the nearest whose middle lies that way, straight lines counting
     before slanted ones, so the arrows work the same in every layout. */
  function nearest(dir) {
    var r = boxes[sel] && boxes[sel].r, best = -1, bd = Infinity;
    if (!r) return -1;
    var cx = r[0] + r[2] / 2, cy = r[1] + r[3] / 2, across = dir === 'left' || dir === 'right';
    boxes.forEach(function (b, i) {
      if (i === sel || !b.r) return;
      var dx = b.r[0] + b.r[2] / 2 - cx, dy = b.r[1] + b.r[3] / 2 - cy;
      if (!(dir === 'left' ? dx < -1 : dir === 'right' ? dx > 1 : dir === 'up' ? dy < -1 : dy > 1)) return;
      var d = across ? Math.abs(dx) + 2 * Math.abs(dy) : Math.abs(dy) + 2 * Math.abs(dx);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  /* A layout with a big box: the small box's channel goes into the big one (with the sound), and the big one's into
     the small box, as pictures (or the box's own video) once the main video let go of its connection. */
  function promote(i) {
    var b = boxes[i], big = boxes[0];
    if (!b || !b.c || i === 0) return;
    unhear();
    if (!big.c) { var c0 = b.c; stopPic(b); b.c = null; main = -1; setBox(0, c0); sel = 0; boxes.forEach(paint); return; }
    var c = b.c, g = b.g;
    b.c = big.c; b.g = big.g; big.c = c; big.g = g;
    [b, big].forEach(function (x) { stopPic(x); x.retried = false; x.noTile = false; x.tileWrap = false; if (x.el) x.el.classList.remove('failed'); });
    main = 0; sel = 0;
    placeStage();
    Views.startChannel(big.c, true);
    Log.info('multiview', 'Into the big box: ' + Library.name(big.c));
    setTimeout(function () { if (open) boxes.forEach(paint); }, 400);
  }
  function keys(a) {
    if (a === 'left' || a === 'right' || a === 'up' || a === 'down') { var to = nearest(a); if (to >= 0) sel = to; }
    else if (a === 'ok') { if (!boxes[sel].c) pick(sel); else if (BIG[shape] && sel !== 0) promote(sel); else if (sel !== soundBox()) makeMain(sel); else return close(true); }
    else if (a === 'chup' || a === 'chdown') { step(sel, a === 'chup' ? 1 : -1); return true; }
    else if (a === 'red') pick(sel);
    else if (a === 'yellow') remove(sel);
    else if (a === 'green') { layoutMenu(); return true; }
    else if (a === 'hold' || a === 'info' || a === 'menu') { actions(sel); return true; }
    else if (a === 'blue' || a === 'play' || a === 'playpause') return close(true);
    else if (a === 'back') return close(true);
    else return true;
    boxes.forEach(paint);
    return true;
  }

  /* CH + and CH − on a box: the next or previous channel of its group (the one it was picked from, else the group
     open in the list, else All channels), skipping channels already on screen, as one press on a TV would.  Quick
     presses add up: the name shows at once and the channel tunes once they stop (STEP_MS). */
  var STEP_MS = 700, stepping = null;
  function step(i, dir) {
    var b = boxes[i];
    if (!b || !b.c) { pick(i); return; }
    var from = stepping && stepping.i === i ? stepping.c : b.c;
    var gid = b.g || Store.edits.lastGroup || Library.ALL, list = Library.channels(gid);
    if (!list.some(function (x) { return x.k === from.k; })) list = Library.channels(Library.ALL);
    var shown = {}; boxes.forEach(function (o, k) { if (k !== i && o.c) shown[o.c.k] = 1; });
    var at = list.findIndex(function (x) { return x.k === from.k; }), c = null;
    for (var n = 1; n <= list.length; n++) { var x = list[((at + dir * n) % list.length + list.length) % list.length]; if (x && !shown[x.k]) { c = x; break; } }
    if (!c || c.k === b.c.k) return;
    if (stepping) clearTimeout(stepping.t);
    stepping = { i: i, c: c, t: setTimeout(function () { var s = stepping; stepping = null; if (open && boxes[s.i]) { var g = boxes[s.i].g; setBox(s.i, s.c); boxes[s.i].g = g; } }, STEP_MS) };
    U.toast(I18n.raw((c.num ? c.num + '   ' : '') + Library.name(c)), 1500);
  }

  // Starts Multiview with first and up to three others, once the converter's key is ready.
  function start(first, others) {
    if (open) return;
    if (!can()) { U.toast(T('Multiview needs the network helper, which isn\'t running.  Restart TiviBro.'), 6000); return; }
    Convert.ensureKey().then(function (k) {
      key = k; open = true;
      var list = [first].concat((others || []).filter(function (c) { return c && c.k !== first.k; })).slice(0, 4);
      // Three or four channels: one big with two small, or four; two: the two-box layout used last.
      shape = list.length > 3 ? 'four' : list.length > 2 ? 'focus' : SHAPES[Store.settings.mvShape] === 2 ? Store.settings.mvShape : 'two';
      layout = SHAPES[shape];
      boxes = []; for (var i = 0; i < layout; i++) boxes.push({ c: list[i] || null });
      sel = boxes.length > 1 && !boxes[1].c ? 1 : 0; main = -1; heard = -1;
      document.body.classList.add('mv-open');
      // The channel playing now stays the video with sound, in the first box (not tuned again).
      main = 0;
      build();
      placeStage();
      if (!Views.playing || Views.playing.k !== first.k) Views.startChannel(first, true);
      boxes.forEach(paint);
      UI.setHandler(keys);
      Log.info('multiview', 'Opened with ' + list.length + ' channel' + (list.length === 1 ? '' : 's'));
      clearInterval(statT);
      statT = setInterval(stats, 30000);
    }, function () { U.toast(T('Multiview needs the network helper, which isn\'t running.  Restart TiviBro.'), 6000); });
  }
  function stats() {
    if (!open) return;
    fetch(base() + '/mv/' + key + '/status', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      // behind: dropped because the app hadn't taken the last pictures yet; the rest came from ffmpeg too fast to keep.
      (j.tiles || []).forEach(function (t) { Log.info('multiview', 'Box ' + t.id + ': ' + t.fps + ' pictures a second, ' + t.kbps + ' kb/s, ' + t.dropped + ' dropped (' + (t.behind || 0) + ' with the app behind), ' + (t.queued || 0) + ' waiting, every ' + (t.gapMs || '?') + ' ms give or take ' + (t.jitterMs || '?')); });
    }, function () {});
  }

  // Back: fullscreen on the box with sound (the others' pictures stop).
  function close(full) {
    if (!open) return true;
    if (pk) { pk.el.remove(); pk = null; }
    if (stepping) { clearTimeout(stepping.t); stepping = null; }
    open = false; clearInterval(statT);
    // Kept for the quick menu's Multiview: back to these boxes, with the channel playing now in the sound box.
    var snd = soundBox(), hc = heard >= 0 && boxes[heard] ? boxes[heard].c : null;
    last = boxes.map(function (b, i) { return i === snd ? null : b.c; }).filter(Boolean);
    if (snd >= 0 && boxes[snd] && boxes[snd].c) last.unshift(boxes[snd].c);
    boxes.forEach(function (b) { if (b.img) { stopPic(b); } });
    // Sound from another box than the main video's: that channel is the one you were listening to, so it plays
    // fullscreen now (its tile has let go of its connection above); without fullscreen, the main video's sound back.
    if (heard >= 0) { heard = -1; if (BoxVideo.sound) BoxVideo.sound(true); if (full !== false && hc) Views.startChannel(hc, true); }
    if (root) { root.remove(); root = null; }
    document.body.classList.remove('mv-open');
    var s = stage(); s.classList.remove('mv', 'mv-wait');
    Log.info('multiview', 'Closed');
    if (full !== false && Views.playing) Views.goFull(); else Views.restoreKeys();
    return true;
  }

  // Another channel into the empty box, or in place of the one without sound.
  function add(c) {
    if (!open || !c) return false;
    if (boxes.some(function (b) { return b.c && b.c.k === c.k; })) return true;
    var i = boxes.findIndex(function (b) { return !b.c; });
    // Every box filled: one layout up (two boxes: one big with two small; three: four).
    if (i < 0 && layout < 4) { relayout(layout === 2 ? 'focus' : 'four'); i = boxes.findIndex(function (b) { return !b.c; }); }
    if (i < 0) i = main === 0 ? 1 : 0;
    setBox(i, c);
    return true;
  }

  /* The quick menu's Multiview: the boxes you had (the channel playing now takes the sound box), or this channel
     and the one before. */
  function again(c, before) {
    var others = last.filter(function (x) { return x && c && x.k !== c.k; });
    if (!others.length && before) others = [before];
    start(c, others.slice(0, 3));
  }

  return { start: start, again: again, close: close, add: add, get open() { return open; }, _rects: rects, _keys: keys,
    _boxes: function () { return boxes.map(function (b) { return b.c ? b.c.k : ''; }); } };   // tests: the keys and which channel each box has
})();
