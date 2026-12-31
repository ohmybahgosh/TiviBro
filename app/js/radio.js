/* Radio, a screen in the side menu (discussion #621).  A playlist's radio stations (Library.isRadio: radio="true" on
   an M3U line, a web radio stream such as an Icecast .mp3, or any channel in a group whose name says radio) are
   listed here instead of in the channel lists and the guide, while Settings > Channels and groups > Radio stations
   in their own screen is on.

   Left: the groups (Favorites and Recent among the stations, All stations, then each group with stations).  Middle:
   the group's stations, the one playing with what it plays now.  Right: the station playing (or the one picked):
   its logo, name, the song when the station sends it (service/radio.js reads it from the stream), and its sound.

   OK on a station plays it here (no picture, so nothing covers the list); OK on the one playing goes full screen:
   the station's logo, name and song large in the middle, moving a little each minute so nothing stays burnt in.
   CH + and CH − there go through the stations of the group it was started from (views.js radioGroup), OK or Back
   come back here, and the station plays on.  Hold OK or Red: Favorites, full screen, stop, and the channel's own
   options (rename, logo, hide...).  Yellow: Favorites.  Leaving the screen stops the station. */
var Radio = (function () {
  'use strict';
  var T = function (s, v) { return typeof I18n !== 'undefined' ? I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); };
  var RAW = function (s) { return typeof I18n !== 'undefined' && I18n.raw ? I18n.raw(s) : s; };
  var $ = function (id) { return document.getElementById(id); };
  var L = Library;
  // Text made safe to put in HTML.
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; }); }
  var built = false, open_ = false, gVL = null, sVL = null, zone = 'stations', group = null, tick = null;
  var now = { k: '', url: '', info: null, at: 0, asking: false };       // what the station playing sends (radio.js in the helper)
  var META_EVERY = 15000, DRIFT_EVERY = 60000, driftAt = 0, lastTime = -1, live = false;
  // A station left playing on the list this long without a button: full screen, which moves (the list doesn't).
  var IDLE_FULL = 5 * 60000, lastKey = 0;

  /* ---------- drawing ---------- */
  // A station's colour, from its name, for the tile standing in for a missing logo and the full screen's glow.
  function hue(c) { var s = L.name(c), h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function initials(c) { return Views.initials ? Views.initials(L.name(c)) : String(L.name(c)).charAt(0).toUpperCase(); }
  /* The station's logo into el (a tile): its picture when it has one that loads, else its initials on its colour. */
  function art(el, c) {
    if (el._k === c.k) return;
    el._k = c.k;
    el.innerHTML = '';
    el.style.background = 'hsl(' + hue(c) + ',55%,42%)';
    var lg = Views.logoOf ? Views.logoOf(c) : c.logo, txt = U.el('span', 'ra-ini', initials(c));
    el.appendChild(txt);
    if (!lg) return;
    var im = U.el('img'); im.alt = '';
    im.onload = function () { el.style.background = 'transparent'; txt.style.display = 'none'; };
    im.onerror = function () { im.remove(); };
    im.src = Views.logoSrc ? Views.logoSrc(lg) : lg;
    el.appendChild(im);
  }
  function playingNow() { var p = Views.playing; return p && Views.mode === 'live' && L.isRadio(p) ? p : null; }
  // What the station plays now, as words: "Song", "Artist - Song", or '' when it doesn't say.
  function songOf(c) { return now.info && now.k === c.k ? now.info.title || '' : ''; }
  // The sound and the station's details: "AAC · 128 kbps · Jazz".
  function detailsOf(c) {
    var i = now.info && now.k === c.k ? now.info : null, out = [];
    if (i && i.type) out.push({ mpeg: 'MP3', aac: 'AAC', aacp: 'AAC+', ogg: 'Ogg', opus: 'Opus', flac: 'FLAC' }[i.type] || i.type.toUpperCase());
    if (i && i.bitrate) out.push(T('{x} kbps', { x: i.bitrate }));
    var g = i && i.genre ? i.genre : L.groupName(L.homeOf(c));
    if (g) out.push(RAW(g));
    return out.join('  ·  ');
  }
  function renderGroup(row, g) {
    if (!row._n) { row._n = U.el('span', 'name'); row._t = U.el('span', 'tag'); var box = U.el('div', 'txt'); box.appendChild(row._n); row.appendChild(box); row.appendChild(row._t); }
    row._n.textContent = RAW(g.name);
    row._t.textContent = g.count != null ? String(g.count) : '';
  }
  function renderStation(row, c) {
    if (!row._n) {
      row._a = U.el('div', 'ra-art'); var box = U.el('div', 'txt');
      row._n = U.el('span', 'name'); row._s = U.el('span', 'sub'); row._t = U.el('span', 'tag');
      row._eq = U.el('span', 'ra-eq'); for (var i = 0; i < 4; i++) row._eq.appendChild(U.el('b'));
      box.appendChild(row._n); box.appendChild(row._s);
      row.appendChild(row._a); row.appendChild(box); row.appendChild(row._t); row.appendChild(row._eq);
    }
    art(row._a, c);
    var on = !!(playingNow() && playingNow().k === c.k), song = on ? songOf(c) : '';
    row._n.textContent = L.name(c);
    row._s.textContent = song ? '♪ ' + song : RAW(L.groupName(L.homeOf(c)));
    row._t.textContent = L.isFav(c.k) ? '★' : '';
    row.classList.toggle('playing', on);
    row._eq.style.display = on ? '' : 'none';
  }
  /* The right side: the station playing, else the one picked, large, with its song and details. */
  function drawSide() {
    var el = $('raSide'); if (!el) return;
    var p = playingNow(), c = p || (sVL && sVL.current());
    if (!c) { el.innerHTML = '<div class="ra-none">' + esc(T('Pick a station')) + '</div>'; return; }
    if (el._k !== c.k || !el._art) {
      el.innerHTML = '';
      el._k = c.k;
      el._top = U.el('div', 'ra-top'); el._art = U.el('div', 'ra-art ra-big'); el._name = U.el('div', 'ra-name');
      el._song = U.el('div', 'ra-song'); el._artist = U.el('div', 'ra-artist'); el._meta = U.el('div', 'ra-meta');
      [el._top, el._art, el._name, el._song, el._artist, el._meta].forEach(function (x) { el.appendChild(x); });
    }
    art(el._art, c);
    el._name.textContent = L.name(c);
    var on = !!(p && p.k === c.k), info = on && now.k === c.k ? now.info : null;
    el._top.innerHTML = on ? '<span class="ra-live">' + esc(T('LIVE')) + '</span>' + esc(T('Now playing')) : esc(T('OK  listen'));
    el._song.textContent = info ? (info.song || info.title || '') : '';
    el._artist.textContent = info ? info.artist || '' : '';
    el._meta.textContent = on ? detailsOf(c) : RAW(L.groupName(L.homeOf(c)));
    el.classList.toggle('on', on);
  }
  /* The full screen: built once inside the player's stage, shown (CSS) while it's full and a station plays. */
  function drawFull() {
    var st = $('stage'); if (!st) return;
    var el = $('radioFull');
    if (!el) {
      el = U.el('div', 'radio-full'); el.id = 'radioFull'; el.setAttribute('data-raw', '');
      el._c = U.el('div', 'rf-center'); el._art = U.el('div', 'ra-art rf-art'); el._name = U.el('div', 'rf-name');
      el._song = U.el('div', 'rf-song'); el._artist = U.el('div', 'rf-artist'); el._eq = U.el('div', 'ra-eq rf-eq');
      for (var i = 0; i < 6; i++) el._eq.appendChild(U.el('b'));
      [el._art, el._name, el._song, el._artist, el._eq].forEach(function (x) { el._c.appendChild(x); });
      el.appendChild(el._c);
      st.appendChild(el);
    }
    var c = playingNow(); if (!c) return;
    art(el._art, c);
    el.style.background = 'radial-gradient(ellipse at 50% 38%, hsla(' + hue(c) + ',60%,30%,.95) 0%, #070912 72%)';
    el._name.textContent = L.name(c);
    var info = now.k === c.k ? now.info : null;
    el._song.textContent = info ? (info.song || info.title || '') : '';
    el._artist.textContent = info ? info.artist || '' : '';
  }
  // Every minute the middle moves a little (up to 40 px each way), so a station left on for hours burns nothing in.
  function drift() {
    var el = $('radioFull'); if (!el || !el._c) return;
    var x = Math.round((Math.random() - 0.5) * 80), y = Math.round((Math.random() - 0.5) * 60);
    el._c.style.transform = 'translate(' + x + 'px,' + y + 'px)';
  }
  function draw() {
    if (gVL) gVL.refresh();
    if (sVL) sVL.refresh();
    drawSide();
    var t = $('raTitle'); if (t && group) t.textContent = RAW(L.groupName(group));
  }

  /* ---------- building ---------- */
  function build() {
    if (built) return;
    built = true;
    $('viewRadio').innerHTML =
      '<div class="col groups"><div class="col-title">' + esc(T('Radio')) + '</div><div id="raGroups" class="vlist"></div></div>' +
      '<div class="col channels ra-stations"><div class="col-title" id="raTitle"></div><div id="raList" class="vlist"></div></div>' +
      '<div class="col info ra-side" id="raSide"></div>';
    gVL = new VList($('raGroups'), { render: renderGroup, onSel: groupPicked, empty: 'No radio stations', visible: 11,
      onHover: function () { setZone('groups'); }, onClick: function () { UI.press('ok'); } });
    sVL = new VList($('raList'), { render: renderStation, onSel: function () { drawSide(); }, empty: 'No stations in this group', visible: 10, rowH: 96,
      onHover: function () { setZone('stations'); }, onClick: function () { UI.press('ok'); } });
  }
  function groupPicked(i, g) {
    if (!g || g.id === group) return;
    group = g.id;
    var t = $('raTitle'); if (t) t.textContent = RAW(L.groupName(group));
    sVL.setItems(L.radioChannels(group), 0);
    drawSide();
  }
  // The groups again (after a load or a change), keeping the group and the station picked where they still are.
  function fill() {
    var gs = L.radioGroups(), gi = Math.max(0, gs.findIndex(function (g) { return g.id === group; }));
    if (!gs.some(function (g) { return g.id === group; })) {
      // First time (or the group's gone): the group of the station playing, else the first real group past Favorites and Recent.
      var p = playingNow(), want = p ? gs.findIndex(function (g) { return L.radioChannels(g.id).some(function (c) { return c.k === p.k; }); }) : -1;
      gi = want >= 0 ? want : 0;
    }
    group = gs[gi] ? gs[gi].id : null;
    gVL.setItems(gs, gi);
    var list = group ? L.radioChannels(group) : [], p2 = playingNow(), si = p2 ? list.findIndex(function (c) { return c.k === p2.k; }) : -1;
    var keep = sVL.current(), ki = keep ? list.findIndex(function (c) { return c.k === keep.k; }) : -1;
    sVL.setItems(list, si >= 0 ? si : ki >= 0 ? ki : 0);
    var t = $('raTitle'); if (t) t.textContent = group ? RAW(L.groupName(group)) : '';
    drawSide();
  }
  function setZone(z) {
    zone = z;
    gVL.setActive(z === 'groups');
    sVL.setActive(z === 'stations');
    hints();
  }
  function hints() {
    if (!open_ || Views.tab !== 'radio' || Views.full) return;
    if (zone === 'groups') return UI.hints([['', 'OK  open group', 'ok'], ['', 'Back or ◀  menu bar', 'back']]);
    var c = sVL.current(), p = playingNow(), on = !!(c && p && p.k === c.k);
    UI.hints([['', on ? 'OK  full screen' : 'OK  listen', 'ok'], ['', 'Hold OK  options', 'hold'], ['yellow', c && L.isFav(c.k) ? 'Remove from Favorites' : 'Add to Favorites'],
      p ? ['', 'Stop  stop the station', 'stop'] : null, ['', 'Back  groups', 'back']].filter(Boolean));
  }

  /* ---------- doing things ---------- */
  // Plays a station here: no picture, so the player's window stays hidden and the list stays in view.
  function listen(c) {
    Views.startChannel(c, true, function () {
      var st = $('stage'); if (st && !Views.full) st.classList.add('off');
      now = { k: c.k, url: '', info: null, at: 0, asking: false };
      draw(); hints();
      ask(true);
    });
  }
  function full() {
    if (!playingNow()) return;
    drawFull(); drift();
    Views.goFull();
  }
  function stop() {
    if (!playingNow()) return;
    Views.stopAll();
    document.body.classList.remove('radio-on');
    now = { k: '', url: '', info: null, at: 0, asking: false };
    draw(); hints();
  }
  function fav(c) {
    var on = L.toggleFav(c.k);
    if (on == null) return;
    if (Views.favToast) Views.favToast(c, on, function () { fill(); });
    fill(); hints();
  }
  // Hold OK or Red on a station: these first, then the channel's own options (rename, logo, hide and the rest).
  function options(c) {
    if (!c) return;
    var p = playingNow(), on = !!(p && p.k === c.k);
    UI.menu(RAW(L.name(c)), [
      on ? { label: 'Full screen', action: full } : { label: 'Listen', action: function () { listen(c); } },
      { label: L.isFav(c.k) ? 'Remove from Favorites' : 'Add to Favorites', action: function () { fav(c); } },
      p ? { label: 'Stop the station', action: stop } : null,
      { label: 'More options…', action: function () { if (Views.chanMenu) Views.chanMenu(c, group); } }
    ].filter(Boolean));
  }
  /* The screen's buttons.  Groups: ▲ ▼ pick one, OK or ▶ into its stations, ◀ or Back the side menu.  Stations: OK
     listens, OK on the one playing goes full screen, Play the same, Stop stops, Hold OK, Red or Info the options,
     Yellow Favorites, ◀ or Back the groups. */
  function keys(a) {
    if (a === 'menu') a = 'red';      // a box remote's Menu ≡ (Fire TV, Shield): the options, as Red on an LG remote
    lastKey = Date.now();
    if (zone === 'groups') {
      if (a === 'up' || a === 'down') gVL.move(a === 'up' ? -1 : 1, true);
      else if (a === 'chup' || a === 'chdown') gVL.page(a === 'chup' ? -1 : 1);
      else if (a === 'ok' || a === 'right') { if (sVL.items.length) setZone('stations'); }
      else if (a === 'left' || a === 'back') Views.tabBar(restore);
      return true;
    }
    var c = sVL.current(), p = playingNow();
    if (a === 'up' || a === 'down') sVL.move(a === 'up' ? -1 : 1, true);
    else if (a === 'chup' || a === 'chdown') sVL.page(a === 'chup' ? -1 : 1);
    else if (a === 'left' || a === 'back') setZone('groups');
    else if (a === 'ok') { if (!c) return true; if (p && p.k === c.k) full(); else listen(c); }
    else if (a === 'playpause' || a === 'play') { if (c && !(p && p.k === c.k)) listen(c); else if (p) full(); }
    else if (a === 'stop' || a === 'pause') stop();
    else if (a === 'hold' || a === 'red' || a === 'info') options(c);
    else if (a === 'yellow' && c) fav(c);
    hints();
    return true;
  }
  function restore() { UI.setHandler(keys); setZone(zone); }

  /* Buttons full screen (views.js fullKeys asks first): OK comes back to the list, Stop stops, Hold OK or Red the
     options, Yellow Favorites; the arrows do nothing (no catch-up or rewinding a web radio stream).  CH + and CH −,
     Back, Info and the number keys go on to views.js. */
  function fullKey(a) {
    if (a === 'menu') a = 'red';      // a box remote's Menu ≡ (Fire TV, Shield): the options, as Red on an LG remote
    var c = playingNow(); if (!c) return false;
    if (a === 'ok') { Views.exitFull(); return true; }
    if (a === 'stop' || a === 'pause') { Views.exitFull(); stop(); return true; }
    if (a === 'hold' || a === 'red') { options(c); return true; }
    if (a === 'yellow') { fav(c); return true; }
    if (a === 'left' || a === 'right' || a === 'up' || a === 'down' || a === 'rew' || a === 'ff') return true;
    return false;
  }

  /* ---------- what's playing now ----------
     Every 15 s while a web radio station plays and is on screen (this screen, or full screen): the helper reads the
     song from the stream (service/radio.js).  A station that sends none just shows its name. */
  function ask(force) {
    var c = playingNow();
    if (!c || !Player.radio || now.asking) return;
    if (!force && Date.now() - now.at < META_EVERY) return;
    if (typeof Net === 'undefined' || !Net.ctlFetch || !Net.port) return;
    var url = Player.radioUrl; if (!url) return;
    now.asking = true; now.at = Date.now();
    var k = c.k, q = 'u=' + encodeURIComponent(url) + (c.ua ? '&ua=' + encodeURIComponent(c.ua) : '');
    Net.ctlFetch('http://127.0.0.1:' + Net.port + '/radio/meta?' + q, { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        now.asking = false;
        var p = playingNow(); if (!p || p.k !== k) return;
        // Not logged: a song a line would fill the log over an evening of radio.
        now.k = k; now.info = j && j.ok ? j : now.info;
        refreshShown();
      }, function () { now.asking = false; });
  }
  // What's on screen of the station playing, drawn again (its row, the side, the full screen).
  function refreshShown() {
    if (open_ && !Views.full && Views.tab === 'radio') { sVL.refreshWhere(function (x) { return x && now.k === x.k; }); drawSide(); }
    if (Views.full) drawFull();
  }
  // Once a second while a station plays: is the sound moving (the bars), a new song due, the full screen's drift.
  function beat() {
    var c = playingNow();
    if (!c) {
      document.body.classList.remove('radio-on', 'radio-pic');
      if (!open_) { clearInterval(tick); tick = null; }       // nothing to keep up with until a station plays again
      return;
    }
    document.body.classList.add('radio-on');
    var v = $('video'), t = v ? v.currentTime : -1, moving = t > lastTime && t >= 0;
    lastTime = t;
    if (moving !== live) { live = moving; document.body.classList.toggle('radio-live', live); }
    // A "station" with a picture (a music video channel in a group named Radio): its picture shows full screen, not the card.
    document.body.classList.toggle('radio-pic', !!(v && v.videoWidth));
    var shown = (open_ && Views.tab === 'radio') || Views.full;
    if (shown) ask(false);
    if (Views.full && Date.now() - driftAt > DRIFT_EVERY) { driftAt = Date.now(); drift(); }
    if (open_ && Views.tab === 'radio' && !Views.full && !UI.modalOpen && !document.body.classList.contains('nav-open') && Date.now() - lastKey > IDLE_FULL) full();
  }

  /* ---------- the screen ---------- */
  function open() {
    build(); open_ = true; lastKey = Date.now();
    UI.setHandler(keys);
    fill();
    setZone(sVL.items.length ? 'stations' : 'groups');
    if (!tick) tick = setInterval(beat, 1000);
  }
  // Back from full screen: the list, on the station playing.
  function resume() {
    lastKey = Date.now();
    if (!open_) return open();
    UI.setHandler(keys);
    fill();
    setZone('stations');
  }
  function leave() { open_ = false; }
  /* A channel started (views.js startChannel): a radio station gets its screen ready; any other clears it. */
  function played(c) {
    var radio = !!(c && L.isRadio && L.radioApart() && L.isRadio(c));
    document.body.classList.toggle('radio-on', radio);
    if (!radio) return;
    if (now.k !== c.k) now = { k: c.k, url: '', info: null, at: 0, asking: false };
    lastTime = -1;
    drawFull();
    if (!tick) tick = setInterval(beat, 1000);
    setTimeout(function () { ask(true); }, 1500);
  }

  return { open: open, resume: resume, leave: leave, played: played, fullKey: fullKey, refresh: function () { if (open_) fill(); },
    get group() { return group; }, get isOpen() { return open_; }, _now: function () { return now; } };
})();
