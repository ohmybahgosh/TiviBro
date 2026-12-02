/* The kits the Plex tab's screens are made with, one for each media server: Plex (plex.js) and Jellyfin
   (jellyfin.js, whose calls the helper answers in Plex's shape).  plexview, plexpage, plextop and plexphone are
   makers given a kit, so the Jellyfin tab is the Plex tab, drawn from another account, with its own view, element
   ids, saved choices and words.  A kit:
     acct    the account (Plex or Jellyfin), the same interface
     name    'Plex' or 'Jellyfin', in what the screens say
     id      the element ids' start ('plex' or 'jf'): plexHero is jfHero on the Jellyfin tab
     slug    'plex' or 'jellyfin': the menu tab, the log, saved choices ('tivibro.plexView', 'tivibro.jellyfinView')
     door    the helper's door for pictures and video ('/plex/' or '/jf/')
     view, page, top, phone   the screens made with it (set by each maker)
   Chromium 53-compatible. */
var PlexKit = (function () {
  'use strict';
  function Tx(s, v) { return typeof I18n !== 'undefined' ? I18n.t(s, v) : String(s).replace(/\{(\w+)\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); }
  function fill(s, v) { return v ? String(s).replace(/\{(\w+)\}/g, function (a, k) { return v[k] != null ? v[k] : a; }) : s; }
  /* One kit.  Its T says Plex's words with the other server's name, in every language: the translation of the
     Plex sentence with "Plex" swapped before the {x} parts are filled (so a title with "Plex" in it stays as it is). */
  function kit(acct, name, id, slug, door) {
    var K = { acct: acct, name: name, id: id, slug: slug, tab: slug, door: door, viewId: 'view' + name, view: null, page: null, top: null, phone: null };
    K.T = name === 'Plex' ? Tx : function (s, v) { return fill(Tx(s).replace(/Plex/g, name), v); };
    K.key = function (what) { return 'tivibro.' + slug + what; };
    K.el = function (elId) { return String(elId).replace(/^plex/, id); };
    return K;
  }
  var plex = kit(Plex, 'Plex', 'plex', 'plex', '/plex/');
  var jellyfin = kit(Jellyfin, 'Jellyfin', 'jf', 'jellyfin', '/jf/');
  var all = [plex, jellyfin];
  // The kit a played title came from (its meta.kit, or Plex for the titles played before there was a choice).
  function of(meta) { return meta && meta.kit === 'jellyfin' ? jellyfin : plex; }
  function bySlug(s) { return s === 'jellyfin' ? jellyfin : s === 'plex' ? plex : null; }
  return { plex: plex, jellyfin: jellyfin, all: all, of: of, bySlug: bySlug };
})();
