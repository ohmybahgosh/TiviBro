/* A new M3U of what the TV shows (Compare playlists, discussion #301): your groups and the provider's in your
   order, your names, without what you or the clean-up rules hid.  Asked for from the web editor, which saves it
   as a file.
   - Xtream channels get their stream link with the login in it, catchup="xc" when the provider keeps catch-up,
     and url-tvg pointing at the provider's xmltv.php, so the guide comes along.
   - M3U channels keep their own link and catch-up attributes, and the playlist's own url-tvg.
   - Guide sources you added are listed in url-tvg after the provider's (most players take several, comma
     separated).  tvg-id is the guide id the TV matched, so your guide picks carry over when that id is in one
     of those files; a public guide match (TiviBro's own) falls back to the provider's id.
   - Stalker portals can't be written out: their links are made by the portal when a channel starts.
   The file holds the login: the editor says so before saving it.  ES5: old TVs run it. */
var M3uOut = (function () {
  'use strict';
  var PUB_ID = /^\w+:[A-Z]{2}\//;

  // Quotes and line breaks out of an attribute value (players read up to the next quote).
  function attr(v) { return String(v == null ? '' : v).replace(/[\r\n]+/g, ' ').replace(/"/g, '\''); }
  function line(v) { return String(v == null ? '' : v).replace(/[\r\n]+/g, ' ').trim(); }

  /* The file from plain rows, so it can be tested without a TV.
     rows: [{ name, group, url, logo, id (tvg-id), raw (tvg-name), num, cu, cus, days }]
     opts: { tvg: [guide urls], name: playlist name }.  Returns the text. */
  function build(rows, opts) {
    opts = opts || {};
    var out = ['#EXTM3U' + (opts.tvg && opts.tvg.length ? ' url-tvg="' + attr(opts.tvg.join(',')) + '" x-tvg-url="' + attr(opts.tvg.join(',')) + '"' : '')];
    if (opts.name) out.push('#PLAYLIST:' + line(opts.name));
    rows.forEach(function (r) {
      if (!r.url) return;
      var a = ['-1'];
      if (r.id) a.push('tvg-id="' + attr(r.id) + '"');
      if (r.raw) a.push('tvg-name="' + attr(r.raw) + '"');
      if (r.logo) a.push('tvg-logo="' + attr(r.logo) + '"');
      if (r.num) a.push('tvg-chno="' + attr(r.num) + '"');
      a.push('group-title="' + attr(r.group) + '"');
      if (r.cu) {
        a.push('catchup="' + attr(r.cu) + '"');
        if (r.cus) a.push('catchup-source="' + attr(r.cus) + '"');
        if (r.days) a.push('catchup-days="' + (+r.days || 0) + '"');
      }
      out.push('#EXTINF:' + a.join(' ') + ',' + line(r.name));
      out.push(line(r.url));
    });
    return out.join('\n') + '\n';
  }

  // The guide id to write: the one the TV matched, unless that's the public guide's (no file to point at).
  function tvgId(c) {
    var id = typeof Epg !== 'undefined' && Epg.guideId ? Epg.guideId(c) : '';
    return id && !PUB_ID.test(id) ? id : (c.epg || '');
  }

  /* On the TV: one playlist's part of what the lists show.  id: the playlist's id (it must be on); own: also your
     groups (Favorites too), where a channel can appear again.  Returns { text, channels, groups, skipped, name }. */
  function make(id, own) {
    var p = id ? Store.byId(id) : Store.playlist;
    if (!p) throw new Error('That playlist no longer exists.');
    if (p.off) throw new Error('That playlist is off.  Turn it on first.');
    if (p.type === 'stalker') throw new Error('A Stalker portal can\'t be saved as an M3U: the portal makes each channel\'s link when it starts.');
    if (p.type === 'tvh') throw new Error('A Tvheadend server can\'t be saved as an M3U here: its channels need the server\'s login, which only the TV sends.  Tvheadend makes its own M3U at /playlist.');
    if (!Library.data) throw new Error('The channels haven\'t loaded yet.');
    var E = Store.edits, rows = [], groups = 0, skipped = 0, seen = {};
    var mine = function (c) { var q = Store.plOf(c); return q && q.id === p.id; };
    Library.groups().forEach(function (g) {
      if (g.head || g.hidden || Library.isVirtual(g.id) || (g.custom && !own)) return;
      var n = 0;
      Library.channels(g.id).forEach(function (c) {
        if (!c || E.hiddenChannels[c.k] || !mine(c)) return;
        if (c.url && c.url.indexOf('stalker:') === 0) { skipped++; return; }
        var cu = '', cus = '';
        if (!c.url && c.arch) cu = 'xc';
        else if (c.url && (c.cu || c.cus)) { cu = c.cu || 'default'; cus = c.cus || ''; }
        rows.push({ name: Library.name(c), raw: c.n, group: g.name, url: Source.streamUrl(c, 'ts'), logo: c.logo || '', id: tvgId(c), num: c.num || '', cu: cu, cus: cus, days: c.arch || 0 });
        seen[c.k] = 1; n++;
      });
      if (n) groups++;
    });
    var tvg = [], part = Library.partOf(p.id === Store.playlist.id ? '' : p.id);
    if (part && part.epgUrl) tvg.push(part.epgUrl);
    (p.epgSources || []).forEach(function (s) { if (s && s.url && tvg.indexOf(s.url) < 0) tvg.push(s.url); });
    return { text: build(rows, { tvg: tvg, name: p.name }), channels: Object.keys(seen).length, entries: rows.length, groups: groups, skipped: skipped, name: p.name || 'Playlist' };
  }

  return { build: build, make: make };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = M3uOut;
