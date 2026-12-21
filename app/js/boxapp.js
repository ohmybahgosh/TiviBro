/* What an Android TV box adds to TiviBro around the player (android/tv TvActivity), none of it on webOS:
     Picture in picture: Home while a channel or a video plays full screen keeps it playing in a small window over the
       box's home screen and other apps (Settings > Playback > Picture in picture on Home), or Options > Picture in
       picture at once.  In the small window everything but the picture is hidden (body.box-pip, app.css).
     Watch in another player: Options hands what plays to another video player on the box (VLC, MX Player, Just
       Player...), through the helper so the playlist's User-Agent and headers still go with it.
     Home screen rows: the provider's movies and episodes part-way go to the box's Continue watching row (Android TV
       and Google TV), and Favorites to a TiviBro Favorites row of its own (Android TV's home screen; Google TV shows
       only the first).  Settings > Playback > Rows on the box's home screen turns them off.
   Plain ES2018 for webOS 6 / Chromium 79, like the rest of the page. */
var BoxApp = (function () {
  'use strict';
  var said = '', holdUntil = 0, inPip = false, canPip = null;

  // Does this box do picture in picture (asked once: it doesn't change)?
  function pipCan() {
    if (canPip == null) canPip = typeof Platform !== 'undefined' && !!Platform.pip && Platform.pip.can();
    return canPip;
  }
  // This build lets Home shrink the picture at all (not the Google Play build: Platform.pip.autoCan).
  function pipAutoCan() { return pipCan() && !!Platform.pip.autoCan && Platform.pip.autoCan(); }
  // Home may shrink the picture: the viewer's setting (on unless turned off), where the build allows it.
  function pipAuto() { return pipAutoCan() && !(Store.settings && Store.settings.boxPip === false); }
  // What plays now, for the small window's title: { t, s } (a movie or episode, or the channel and its programme).
  function nowNamed() {
    var vod = Views.vod, ch = Views.playing, m = vod && vod.meta;
    if (m) return { t: m.title || '', s: m.sub || '' };
    if (!ch) return { t: '', s: '' };
    var nn = typeof Epg !== 'undefined' && Epg.nowNext ? Epg.nowNext(ch) : null, p = nn && nn.now;
    return { t: typeof Library !== 'undefined' ? Library.name(ch) : ch.n || '', s: (p && p.title) || '' };
  }
  // Something plays full screen now, the one time picture in picture makes sense.
  function watching() { return !!(Views.full && (Views.playing || Views.vod)); }

  /* Tells the app whenever that changes (checked each second: full screen comes and goes in many places), so Home
     shrinks the picture only while it plays full screen.  Held off for a moment after handing the stream to
     another player, so that doesn't shrink it either. */
  function tell() {
    var on = watching() && Date.now() > holdUntil, n = on ? nowNamed() : { t: '', s: '' }, k = on + '|' + pipAuto() + '|' + n.t + '|' + n.s;
    if (k === said) return;
    said = k;
    if (Platform.pip.info) Platform.pip.info(n.t, n.s);
    Platform.pip.ready(on, pipAuto());
  }

  // In or out of the small window: only the picture shows in it.
  function pipChanged(e) {
    inPip = !!(e && e.detail);
    document.body.classList.toggle('box-pip', inPip);
    if (window.Log) Log.info('boxapp', inPip ? 'Picture in picture' : 'Back to full screen');
  }

  // Options > Picture in picture.
  function pipNow() { if (pipCan()) Platform.pip.now(); }

  /* Options > Watch in another player: the stream to the player the viewer picks, a movie from where it is.  TiviBro
     goes to the background as that player opens, which pauses what plays here (app.js) and brings it back after. */
  function external() {
    var url = Player.streamUrl;
    if (!url) return;
    var local = /^https?:\/\/(127\.0\.0\.1|localhost)[:/]/i.test(url);
    var u = local ? url : Net.wrap(url, { always: true });
    var vod = Views.vod, ch = Views.playing;
    var title = vod && vod.meta ? vod.meta.title : ch ? Library.name(ch) : 'TiviBro';
    var pos = Views.mode === 'vod' ? Math.round((document.getElementById('video').currentTime || 0) * 1000) : 0;
    holdUntil = Date.now() + 5000; said = ''; tell();
    if (!Platform.external(u, title, pos)) { holdUntil = 0; U.toast('No other video player on this box.  Install one (VLC, MX Player or Just Player) and try again.', 7000); return; }
    if (Views.mode === 'vod' && typeof Vod !== 'undefined' && Vod.checkpoint) Vod.checkpoint();
    if (window.Log) Log.info('boxapp', 'Handed to another player: ' + (local ? 'a local file' : 'the stream'));
  }

  /* The player's Options rows for a box (views.js playerMenu): Picture in picture where the box does it, and Watch in
     another player while something plays.  Empty off a box. */
  function menuItems() {
    if (!(typeof Platform !== 'undefined' && Platform.android)) return [];
    var out = [];
    if (pipCan()) out.push({ label: 'Picture in picture', sub: 'keeps playing in a corner while you use other apps', action: pipNow });
    if (Platform.external && Player.streamUrl) out.push({ label: 'Watch in another player…', sub: 'VLC, MX Player or another player on the box', action: external });
    return out;
  }

  /* ---------- Home screen rows ----------
     Continue watching is kept here (localStorage tivibro.boxHome, at most 10, the newest first): what the row shows
     and what opens each one again (the title as the provider's list had it, see resume).  A title leaves when it is
     finished, or no longer part-way in Movies' or Shows' own Continue watching (removed there, or watched). */
  var HOME = 'tivibro.boxHome', MAX_HOME = 10, sentHome = '';
  function homeOn() { return !(Store.settings && Store.settings.boxHome === false); }
  function homeCan() { return typeof Platform !== 'undefined' && !!Platform.home && Platform.home.can(); }
  function kept() { try { return JSON.parse(localStorage.getItem(HOME) || '[]') || []; } catch (e) { return []; } }
  function keep(list) { try { localStorage.setItem(HOME, JSON.stringify(list.slice(0, MAX_HOME))); } catch (e) {} }
  // A title from the provider's list as small as it can be and still be found again (Vod.openItem compares id and pl).
  function slim(it) { return it ? { id: it.id, pl: it.pl || '', name: it.name || '', cover: it.cover || '', ext: it.ext || 'mp4' } : null; }
  // A web address the box's launcher can fetch itself (not the page's own blob: or data: pictures).
  function webArt(u) { return /^https?:\/\//i.test(String(u || '')) ? String(u) : ''; }

  /* While a provider movie or episode plays: where it is, every half minute.  A show's row opens the show on that
     episode; a movie's plays it from where it stopped (Movies and Shows keep that spot themselves). */
  function note() {
    var m = Views.mode === 'vod' && Views.vod ? Views.vod.meta : null;
    if (!m || !m.provider || !m.item) return;
    var pos = Player.position || 0, dur = Player.duration || 0;
    if (!(dur > 60)) return;
    var list = kept().filter(function (x) { return x.k !== m.id; });
    if (!U.isWatchedAt(pos, dur) && pos > 30) {
      var ep = !!m.item.ep, it = m.item;
      list.unshift({ k: m.id, t: ep && m.show ? m.show.name : it.name || m.title, sub: ep ? String(it.label || '').trim() : '', ep: ep ? String(it.id) : '',
        kind: ep ? 'series' : 'movie', open: slim(ep ? m.show : it), img: webArt(ep ? (m.show && m.show.cover) || it.cover : it.cover), pos: Math.round(pos * 1000), dur: Math.round(dur * 1000), at: Date.now() });
    }
    keep(list); sendHome();
  }
  // Still part-way in Movies' or Shows' own Continue watching: a show by its row, a movie by its own spot.
  function stillOn(x) {
    var r = (Store.edits && Store.edits.resume) || {};
    return !!r[x.k] || (x.kind === 'series' && x.open && !!r[(x.open.pl ? x.open.pl + ':' : '') + 's' + x.open.id]);
  }

  /* What the rows show, to the app (android/tv HomeRows.kt) when it changed: Continue watching, and the first 30
     Favorites with what's on now.  Empty lists take the rows away (the setting off). */
  function sendHome() {
    if (!homeCan()) return;
    var on = homeOn(), list = on ? kept().filter(stillOn) : [];
    var favs = on ? Library.channels(Library.FAV).filter(function (c) { return !(Library.isBlocked && Library.isBlocked(c)); }).slice(0, 30).map(function (c) {
      var nn = typeof Epg !== 'undefined' ? Epg.nowNext(c) : null;
      return { k: c.k, t: Library.name(c), sub: nn && nn.now ? nn.now.t || '' : '', img: webArt(Views.logoOf(c)) };
    }) : [];
    var j = JSON.stringify({ watchNext: list.map(function (x) { return { k: x.k, t: x.t, sub: x.sub, kind: x.kind, img: x.img, pos: x.pos, dur: x.dur, at: x.at }; }), favs: favs,
      favsName: I18n.t('TiviBro Favorites') });
    if (j === sentHome) return;
    sentHome = j;
    Platform.home.set(j);
  }
  /* A row's link (tivibro://resume/<key>, launch.js): the show on that episode, or the movie, from where it stopped.
     False when it isn't kept any more. */
  function resume(k) {
    var x = kept().filter(function (y) { return y.k === k; })[0];
    if (!x || !x.open) return false;
    Vod.openItem(x.kind === 'series' ? { it: x.open, kind: 'series', ep: x.ep } : { it: x.open, kind: 'movie' });
    return true;
  }

  /* ---------- A playlist file from the box ----------
     Settings > Playlists and accounts > Add a playlist file from the box: the box's own file picker (its storage or a
     USB stick), the file copied for the helper to keep as a playlist file (service/live.js picked), then added like
     one sent from the phone. */
  var PICK_SAYS = { none: 'This box has no file picker.  Install a file manager (X-plore or FX File Explorer), or send the file from the TiviBro phone app.',
    big: 'That file is too big for a playlist (40 MB at most).', read: 'The box couldn\'t read that file.' };
  function pickPlaylist() {
    if (!Platform.pickFile) return;
    window.addEventListener('tivibro-picked', function got(e) {
      window.removeEventListener('tivibro-picked', got);
      var d = (e && e.detail) || {};
      if (d.error) { if (d.error !== 'cancel') U.toast(PICK_SAYS[d.error] || PICK_SAYS.read, 8000); return; }
      U.toast('Reading the playlist file…');
      var call = Store.fileCall('/live/file-picked', { path: d.path });
      if (!call) { U.toast('The network helper isn\'t running, so the file can\'t be kept.', 6000); return; }
      call.then(function (r) {
        if (!r || !r.ref) throw new Error((r && r.error) || 'That file couldn\'t be kept.');
        var name = String(d.name || '').replace(/\.(m3u8?|txt)$/i, '').slice(0, 60);
        return WebEdit.runData('addPlaylist', { type: 'm3u', m3u: r.ref, name: name, from: 'box' });
      }).then(function (r) { if (r && r.msg) U.toast(I18n.raw(String(I18n.say(r.msg, I18n.lang()))), 6000); },
        function (er) { U.toast(I18n.raw(String(I18n.say(er, I18n.lang()) || er.message || er)), 8000); });
    });
    Platform.pickFile();
  }

  function start() {
    if (!(typeof Platform !== 'undefined' && Platform.android)) return;
    if (homeCan()) {
      setInterval(note, 30000);
      // What's on now changes the Favorites row's lines: looked at every 5 minutes (sent only when something changed).
      setInterval(sendHome, 300000);
      setTimeout(sendHome, 20000);
      document.addEventListener('visibilitychange', function () { if (document.hidden) { note(); sendHome(); } });
    }
    if (pipCan()) {
      setInterval(tell, 1000);
      window.addEventListener('tivibro-pip', pipChanged);
      window.addEventListener('tivibro-pip-failed', function () { U.toast('This box can\'t show picture in picture.', 5000); });
    }
    window.addEventListener('tivibro-external-failed', function () { U.toast('That player wouldn\'t open the stream.', 6000); });
  }

  // Continue watching as the rows show it, for the launcher feed on a TV too (homefeed.js).
  function continued() { return kept().filter(stillOn); }
  return { start: start, note: note, continued: continued, menuItems: menuItems, pipCan: pipCan, pipAutoCan: pipAutoCan, external: external, homeCan: homeCan, sendHome: sendHome, resume: resume, pickPlaylist: pickPlaylist, get inPip() { return inPip; } };
})();
