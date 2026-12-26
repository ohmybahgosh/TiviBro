/* TMDB movie details (and TV shows from TheTVDB without a token: tvdb.js, asked for with q.source 'tvdb' or a 'tvdb:' id).  The app sends the viewer's locally stored TMDB credential per request.  Only title/year or a chosen movie ID and locale leave
   the TV.  Provider logins and playback links never reach TMDB.  ES5 / Node 0.12. */
'use strict';
var https = require('https');
var BASE = 'https://api.themoviedb.org/3';
// TiviBro's languages (i18n/langs.json) as TMDB writes them; a language not here is English.
var LOCALES = { en: 'en-US', nl: 'nl-NL', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', it: 'it-IT', 'pt-BR': 'pt-BR', 'pt-PT': 'pt-PT', ru: 'ru-RU', tr: 'tr-TR', pl: 'pl-PL',
  ar: 'ar-SA', hi: 'hi-IN', hr: 'hr-HR', uk: 'uk-UA', fi: 'fi-FI' };
// Pictures and videos are marked with the two letters only ("pt", never "pt-BR").
function iso(language) { return String(language).slice(0, 2); }
/* TMDB fills an episode nobody has translated with a placeholder: "Jakso 5", "Episode 5", "5. Bölüm".  Its number and
   one short word, nothing else. */
function placeholder(name, n) { var m = /^\s*([^0-9]*)([0-9]+)([^0-9]*)$/.exec(str(name, 200)); return !!m && +m[2] === +n && (m[1] + m[3]).trim().length <= 12; }
// Gets JSON from TMDB over HTTPS, with a size limit and a timeout.
function networkJson(url, headers, cb) {
  var done = false;
  function finish(e, data) { if (!done) { done = true; cb(e, data); } }
  var u = require('url').parse(url); u.headers = headers;
  var req = https.get(u, function (res) {
    var body = '', bytes = 0;
    if (res.statusCode !== 200) {
      res.resume();
      var failure = new Error(res.statusCode === 401 || res.statusCode === 403 ? 'TMDB refused the token.  Check it in Settings > My media.' : res.statusCode === 429 ? 'TMDB is busy.  Please try again later.' : 'Movie details service returned HTTP ' + res.statusCode + '.  Try again later.');
      failure.status = res.statusCode;
      var retry = res.headers['retry-after']; failure.retryAfter = /^[0-9]+$/.test(retry || '') ? +retry : Math.max(0,(Date.parse(retry || '') - Date.now()) / 1000);
      return finish(failure);
    }
    res.setEncoding('utf8');
    res.on('data', function (b) { bytes += Buffer.byteLength(b); if (bytes > 2097152) { finish(new Error('Movie details response is too large.')); req.abort(); } else body += b; });
    res.on('end', function () { try { finish(null, JSON.parse(body)); } catch (e) { finish(new Error('Movie details response could not be read.')); } });
    res.on('error', function () { finish(new Error('Movie details connection failed.')); });
  });
  req.on('error', function () { finish(new Error('Could not reach TMDB.')); });
  req.setTimeout(10000, function () { finish(new Error('Movie details request timed out.')); req.abort(); });
  return {cancel:function(){if(done)return;finish(new Error('Metadata request cancelled.'));try{req.abort();}catch(e){}}};
}
var json = require('./media-metadata-cache').create(networkJson);
function str(v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }
/* Accents folded ("Świnka Peppa" is "swinka peppa", "Amélie" is "amelie"), by a table: the helper runs on Node 0.12
   on old TVs, which may have no String.prototype.normalize.  Letters of other scripts are kept (letters.js). */
var letter = require('./letters'), FOLD = {};
'àáâãäåāăą:a|çćĉċč:c|ďđ:d|èéêëēĕėęě:e|ĝğġģ:g|ĥħ:h|ìíîïĩīĭįı:i|ĵ:j|ķ:k|ĺļľŀł:l|ñńņňŉ:n|òóôõöøōŏő:o|ŕŗř:r|śŝşšș:s|ţťŧț:t|ùúûüũūŭůűų:u|ŵ:w|ýÿŷ:y|źżž:z|æ:ae|œ:oe|ß:ss|þ:th'.split('|').forEach(function (g) { var p = g.split(':'); p[0].split('').forEach(function (ch) { FOLD[ch] = p[1]; }); });
function normal(v) { return str(v, 200).toLowerCase().replace(/[^\x00-\x7f]/g, function (ch) { return FOLD[ch] || letter(ch); }).replace(/[^a-z0-9\u0080-\uffff]/g, ''); }
// A show's name for comparing: also without "The" in front and with "&" read as "and" ("Big Bang Theory" is
// "The Big Bang Theory" on TMDB, "Rubble and Crew" is "Rubble & Crew").
// The words of a name in any order, without "the" and "and", digits standing in for letters read as letters
// ("Gilgo Beach Killer - The House of Secrets" is "The Gilgo Beach Killer: House of Secrets", "PLUR1BUS" is "Pluribus").
function wordSet(v) {
  var w = str(v, 200).toLowerCase().replace(/&/g, ' and ').replace(/[^\x00-\x7f]/g, function (ch) { return FOLD[ch] || letter(ch); }).split(/[^a-z0-9\u0080-\uffff]+/).filter(function (x) { return x && x !== 'the' && x !== 'and' && x !== 'a'; })
    .map(function (x) { return /[a-z]/.test(x) ? x.replace(/1/g, 'i').replace(/0/g, 'o').replace(/3/g, 'e').replace(/4/g, 'a') : x; });
  return w.sort().join(' ');
}
function showName(v) { return normal(str(v, 200).replace(/&/g, ' and ').replace(/^\s*the\s+/i, '')); }
function image(path, size) { return /^\/[a-zA-Z0-9._-]+$/.test(path || '') ? 'https://image.tmdb.org/t/p/' + size + path : ''; }
function art(list, language, fallback) {
  list = Array.isArray(list) ? list : [];
  var langs = [language, null, 'en'];
  for (var i = 0; i < langs.length; i++) {
    var found = list.filter(function (x) { return x && x.iso_639_1 === langs[i] && image(x.file_path, 'w185'); });
    found.sort(function (a, b) { return (b.vote_average || 0) - (a.vote_average || 0); });
    if (found.length) return found[0].file_path;
  }
  return fallback || '';
}
/* The age rating (discussion #99): a movie's certification (release_dates) or a show's rating (content_ratings)
   in [region], else the US one, else the first given.  A movie's theatrical release first (type 3), then any. */
function certOf(m, region) {
  var list = m.release_dates && m.release_dates.results || m.content_ratings && m.content_ratings.results || [];
  function of(cc) {
    var r = list.filter(function (x) { return x && x.iso_3166_1 === cc; })[0];
    if (!r) return '';
    if (r.rating != null) return str(r.rating, 12).trim();
    var d = (r.release_dates || []).filter(function (x) { return x && x.certification; });
    d.sort(function (a, b) { return (a.type === 3 ? 0 : 1) - (b.type === 3 ? 0 : 1); });
    return d[0] ? str(d[0].certification, 12).trim() : '';
  }
  return of(region) || of('US') || '';
}
// The best voted picture of a list in one language, or null.
function inLanguage(list, l) {
  return (Array.isArray(list) ? list : []).filter(function (x) { return x && x.iso_639_1 === l && image(x.file_path, 'w500'); }).sort(function (a, b) { return (b.vote_average || 0) - (a.vote_average || 0); })[0] || null;
}
// Two spellings of one title.
function sameTitle(a, b) { function k(v) { return str(v, 200).toLowerCase().replace(/[\s.,:;!?'"\u2019\-\u2013]+/g, ''); } return !!k(a) && k(a) === k(b); }
/* Whether a film's English title has to be asked for, to know if its English logo says the title the viewer knows:
   one from a third country ("Parasite" is Parasite in Finnish too), with a logo in English only. */
function askEnglishTitle(m, language) {
  var from = m.original_language, logos = (m.images || {}).logos;
  return language !== 'en' && !!from && from !== 'en' && from !== iso(language) && !inLanguage(logos, iso(language)) && !!inLanguage(logos, 'en');
}
/* Makes a TMDB movie or show answer into My media's details, in the viewer's language with English where it has none
   (noted in fallbackFields). */
function details(m, en, language, region) {
  var fallbackFields = [], images = m.images || {}, out = { provider: 'TMDB', id: 'tmdb:' + m.id, language: language, requestedLanguage: language };
  function field(name, local, english) {
    if (local) return local;
    if (english && language !== 'en') fallbackFields.push(name);
    return english || '';
  }
  function genres(x) { return (Array.isArray(x.genres) ? x.genres : []).slice(0, 12).map(function (g) { return str(g.name, 50); }).filter(Boolean).join(', '); }
  out.title = field('title', str(m.title, 200), str(en.title, 200));
  out.plot = field('plot', str(m.overview, 5000), str(en.overview, 5000));
  out.genre = field('genre', genres(m), genres(en));
  // The language the summary really is in, '' when it isn't the one asked for: the provider's own is better then (vod.js).
  out.plotIn = m.overview ? language : '';
  out.originalTitle = str(m.original_title || en.original_title, 200); out.originalLanguage = str(m.original_language || en.original_language, 2);
  out.originalLanguage = str(m.original_language || en.original_language, 8);   // for Audio language: Original (player.js)
  out.year = str(m.release_date || en.release_date, 4);
  out.releaseDate = str(m.release_date || en.release_date, 10);
  out.runtime = (m.runtime || en.runtime) > 0 ? Math.min(9999, m.runtime || en.runtime) + ' min' : '';
  out.poster = image(art(images.posters, iso(language), m.poster_path || en.poster_path), 'w185');
  // A backdrop without words on it first: one with the title printed on it repeats the title next to it.
  var plain = (Array.isArray(images.backdrops) ? images.backdrops : []).filter(function (x) { return x && x.iso_639_1 === null && image(x.file_path, 'w185'); });
  plain.sort(function (a, b) { return (b.vote_average || 0) - (a.vote_average || 0); });
  var bd = plain.length ? plain[0].file_path : art(images.backdrops, iso(language), m.backdrop_path || en.backdrop_path);
  out.backdrop = image(bd, 'w780');
  out.backdropHd = image(bd, 'w1280');
  // Whether that poster is one in the viewer's language (vodtitles.js: else the provider's stays).
  out.posterIn = inLanguage(images.posters, iso(language)) ? language : '';
  /* The title as artwork: in your language, else the English one when that is the title you know it by ("Batman Returns"
     over a movie called "Batman - paluu" is not); none is fine, the title is then written. */
  var lg = inLanguage(images.logos, iso(language));
  // (The name it was made under is English only for a film made in English.)
  var enTitle = en.title || (out.originalLanguage === 'en' ? out.originalTitle : '');
  if (!lg && sameTitle(out.title, enTitle)) lg = inLanguage(images.logos, 'en');
  out.logo = lg ? image(lg.file_path, 'w500') : '';
  out.rating = (m.vote_average || en.vote_average) > 0 ? String(Math.round((m.vote_average || en.vote_average) * 10) / 10) : '';
  // My media's Collections and Directors shelves: the franchise it belongs to, and who directed it.
  var col = m.belongs_to_collection || en.belongs_to_collection;
  if (col && /^[1-9][0-9]*$/.test(String(col.id))) out.collection = { id: 'tmdb:collection:' + col.id, name: str(col.name, 200) };
  out.directors = ((m.credits || {}).crew || []).filter(function (c) { return c && c.job === 'Director'; }).slice(0, 3).map(function (c) { return str(c.name, 100); }).filter(Boolean);
  out.cast = ((m.credits || {}).cast || []).slice(0, 6).map(function (c) { return str(c && c.name, 100); }).filter(Boolean).join(', ');
  out.cert = certOf(m, region);                // the age rating where the viewer is (PG-13, 12, TV-MA), discussion #99
  out.v = 2;                                   // details with these (Media.needsDetails looks again at older ones)
  out.fallbackFields = fallbackFields;
  return out;
}
/* A title page's extras from TMDB's answer (lookup q.page): the directors then the cast with their photos (a show's
   creators and its cast across seasons), the recommended and similar titles' ids, and the best YouTube trailer. */
function pageOf(r, tv, language) {
  var people = [], seen = {};
  function add(name, role, job, path) {
    name = str(name, 100); if (!name || seen[name + '|' + job]) return;
    seen[name + '|' + job] = 1; people.push({ name: name, role: str(role, 100), job: job, photo: image(path, 'w185') });
  }
  if (tv) (Array.isArray(r.created_by) ? r.created_by : []).slice(0, 3).forEach(function (c) { if (c) add(c.name, '', 'Creator', c.profile_path); });
  var credits = (tv ? r.aggregate_credits : r.credits) || {};
  (Array.isArray(credits.crew) ? credits.crew : []).filter(function (c) { return c && (c.job === 'Director' || (c.jobs || []).some(function (j) { return j && j.job === 'Director'; })); }).slice(0, tv ? 0 : 3).forEach(function (c) { add(c.name, '', 'Director', c.profile_path); });
  (Array.isArray(credits.cast) ? credits.cast : []).slice(0, 24).forEach(function (c) {
    if (c) add(c.name, c.character || (Array.isArray(c.roles) && c.roles[0] ? c.roles[0].character : ''), 'Actor', c.profile_path);
  });
  var similar = [], had = {};
  [r.recommendations, r.similar].forEach(function (l) {
    (l && Array.isArray(l.results) ? l.results : []).forEach(function (x) {
      if (!x || !/^[1-9][0-9]*$/.test(String(x.id)) || had[x.id]) return;
      had[x.id] = 1; similar.push('tmdb:' + (tv ? 'tv:' : '') + x.id);
    });
  });
  var vids = (r.videos && Array.isArray(r.videos.results) ? r.videos.results : []).filter(function (v) { return v && v.site === 'YouTube' && /^[A-Za-z0-9_-]{11}$/.test(v.key || ''); });
  var score = function (v) { return (v.type === 'Trailer' ? 8 : v.type === 'Teaser' ? 4 : 0) + (v.official ? 2 : 0) + (v.iso_639_1 === iso(language) ? 1 : 0); };
  vids.sort(function (a, b) { return score(b) - score(a); });
  var good = vids.filter(function (v) { return score(v) >= 4; }).slice(0, 5).map(function (v) { return v.key; });
  // trailers: the next best ones too, for when YouTube won't play the first inside TiviBro (age-restricted, say).
  return { people: people.slice(0, 30), similar: similar.slice(0, 60), trailer: good[0] || '', trailers: good };
}
// Where the viewer is, for age ratings: the app's region (q.region, "GB"), else the language's country (en-US: US).
function regionOf(q, locale) { return /^[A-Z]{2}$/.test(String(q && q.region || '')) ? q.region : String(locale || 'en-US').split('-')[1] || 'US'; }
/* The TMDB client for My media: lookups of movies and shows (search, details, seasons, trailers, people), with the
   user's API key or Read Access Token, through a reader that keeps answers (opts.read).  cancel() stops what is still
   asked. */
function create(opts) {
  opts = opts || {};
  var credential = str(opts.credential, 2048).trim(), read = opts.read || json, cancelled=false, jobs=[];
  function request(path, cb) {
    var headers = { Accept: 'application/json' }, url = BASE + path;
    if (/^[a-f0-9]{32}$/i.test(credential)) url += (url.indexOf('?') < 0 ? '?' : '&') + 'api_key=' + encodeURIComponent(credential);
    else headers.Authorization = 'Bearer ' + credential;
    if(cancelled)return;var job=read(url,headers,function(e,r){if(!cancelled)cb(e,r);},opts.refresh || /\/configuration(?:\?|$)/.test(path) || /^\/(trending|discover)\/|^\/(movie|tv)\/(popular|top_rated|now_playing|upcoming|airing_today)\b/.test(path));if(job&&job.cancel)jobs.push(job);return job;
  }
  /* Looks up a movie or show for My media on TMDB: by its TMDB id, or by searching its title and year, with the
     details, pictures, trailer, cast and ratings in the viewer's language.  q.check only checks the key. */
  function lookup(q, cb) {
    if (!credential) return cb(new Error('Add your TMDB API key or Read Access Token in Settings > My media.'));
    if (q.check) return request('/configuration', function (e) { cb(e, e ? null : { ok: true }); });
    var language = LOCALES[q.language] ? q.language : 'en', locale = LOCALES[language];
    /* A movie's or show's trailer for its page in My media (q.videos with its TMDB id): TMDB's YouTube videos,
       an official trailer in your language first, then English, then a teaser.  { trailer: YouTube id or '', trailers: the best
       five, best first }. */
    if (q.videos) {
      var vm = /^tmdb:(tv:)?([1-9][0-9]*)$/.exec(String(q.videos));
      if (!vm) return cb(new Error('Choose a valid TMDB title.'));
      return request('/' + (vm[1] ? 'tv' : 'movie') + '/' + vm[2] + '/videos?include_video_language=' + iso(language) + ',en,null', function (e, r) {
        if (e) return cb(e);
        var list = (r && Array.isArray(r.results) ? r.results : []).filter(function (v) { return v && v.site === 'YouTube' && /^[A-Za-z0-9_-]{11}$/.test(v.key || ''); });
        var score = function (v) { return (v.type === 'Trailer' ? 8 : v.type === 'Teaser' ? 4 : 0) + (v.official ? 2 : 0) + (v.iso_639_1 === iso(language) ? 1 : 0); };
        list.sort(function (a, b) { return score(b) - score(a); });
        var good = list.filter(function (v) { return score(v) >= 4; }).slice(0, 5).map(function (v) { return v.key; });
        cb(null, { trailer: good[0] || '', trailers: good });   // the next best too (see pageOf)
      });
    }
    /* A movie's or show's page in My media (q.page with its TMDB id), in one request: its cast and crew with their
       photos, TMDB's recommendations (only the ids: the TV keeps the ones in your library) and the trailer as above.
       { people: [{ name, role, job, photo }], similar: ['tmdb:123'], trailer }. */
    if (q.page) {
      var pm = /^tmdb:(tv:)?([1-9][0-9]*)$/.exec(String(q.page));
      if (!pm) return cb(new Error('Choose a valid TMDB title.'));
      var tvp = !!pm[1];
      return request('/' + (tvp ? 'tv' : 'movie') + '/' + pm[2] + '?language=' + locale + '&append_to_response=' + (tvp ? 'aggregate_credits' : 'credits') + ',recommendations,similar,videos&include_video_language=' + iso(language) + ',en,null', function (e, r) {
        if (e) return cb(e);
        cb(null, pageOf(r || {}, tvp, language));
      });
    }
    /* TMDB's lists for My media's shelves (q.list), only the IDs, best first: trending (this week), popular,
       top_rated, now_playing, upcoming (movies), airing_today (TV), or holiday: movies tagged with a holiday's
       keyword (q.keyword, "christmas"), most popular first.  Nothing about the viewer's library is sent; the
       TV matches the IDs against what it has.  q.kind 'tv' for shows.  Never answered from the cache. */
    /* What the shelves can be built from (discussion #184): the streaming services in a region, biggest first
       (q.list 'services', q.region "IN"), and TMDB's genres in the viewer's language (q.list 'genres'). */
    if (q.list === 'services' || q.list === 'genres') {
      var tk0 = q.kind === 'tv' ? 'tv' : 'movie', rg0 = /^[A-Z]{2}$/.test(String(q.region || '')) ? q.region : 'US';
      var p0 = q.list === 'services' ? '/watch/providers/' + tk0 + '?watch_region=' + rg0 + '&language=' + locale : '/genre/' + tk0 + '/list?language=' + locale;
      return request(p0, function (e, r) {
        if (e) return cb(e);
        var rows = q.list === 'services' ? (r && Array.isArray(r.results) ? r.results : []).map(function (x) {
          var pr = x && x.display_priorities && x.display_priorities[rg0];
          return { id: x && x.provider_id, name: str(x && x.provider_name, 80), p: pr != null ? +pr : +(x && x.display_priority) || 999 };
        }).sort(function (a, b) { return a.p - b.p; }).slice(0, 12) : (r && Array.isArray(r.genres) ? r.genres : []).map(function (x) { return { id: x && x.id, name: str(x && x.name, 80) }; });
        cb(null, { items: rows.filter(function (x) { return /^[1-9][0-9]*$/.test(String(x.id)) && x.name; }).map(function (x) { return { id: +x.id, name: x.name }; }) });
      });
    }
    if (q.list) {
      var tv = q.kind === 'tv', kind = tv ? 'tv' : 'movie', ids = [], items = [], pages = q.list === 'top_rated' || q.list === 'holiday' || q.list === 'service' || q.list === 'genre' ? 5 : 3, path;
      var LISTS = { trending: '/trending/' + kind + '/week', popular: '/' + kind + '/popular', top_rated: '/' + kind + '/top_rated' };
      if (!tv) { LISTS.now_playing = '/movie/now_playing'; LISTS.upcoming = '/movie/upcoming'; } else LISTS.airing_today = '/tv/airing_today';
      var page = function (n) {
        request(path + (path.indexOf('?') < 0 ? '?' : '&') + 'language=' + locale + '&page=' + n, function (e, r) {
          if (e) return ids.length ? cb(null, { ids: ids, items: items }) : cb(e);
          // With each ID, its title, original title and year: the provider's Movies and Shows (vodhome.js) have no
          // TMDB IDs, so they match by name.
          (r && Array.isArray(r.results) ? r.results : []).forEach(function (x) {
            if (!x || !/^[1-9][0-9]*$/.test(String(x.id))) return;
            // TMDB lists a re-release in theaters (Dune, Spirited Away) under Upcoming and Now playing: only films first
            // out lately or still to come.
            if (q.list === 'upcoming' || q.list === 'now_playing') { var rd = Date.parse(x.release_date || ''); if (!rd || rd < Date.now() - (q.list === 'upcoming' ? 30 : 120) * 86400e3) return; }
            ids.push((tv ? 'tmdb:tv:' : 'tmdb:') + x.id);
            items.push({ id: (tv ? 'tmdb:tv:' : 'tmdb:') + x.id, t: str(x.title || x.name, 200), o: str(x.original_title || x.original_name, 200), y: str(x.release_date || x.first_air_date, 4) });
          });
          if (n < pages && r && r.total_pages > n) page(n + 1); else cb(null, { ids: ids, items: items });
        });
      };
      // A streaming service's titles in a region (q.provider, q.region), or a genre's (q.genre), most popular first.
      if (q.list === 'service' || q.list === 'genre') {
        var num = String(q.list === 'service' ? q.provider : q.genre || ''), rg = /^[A-Z]{2}$/.test(String(q.region || '')) ? q.region : 'US';
        if (!/^[1-9][0-9]{0,6}$/.test(num)) return cb(new Error(q.list === 'service' ? 'Choose a streaming service.' : 'Choose a genre.'));
        path = '/discover/' + kind + '?' + (q.list === 'service' ? 'with_watch_providers=' + num + '&watch_region=' + rg : 'with_genres=' + num) + '&sort_by=popularity.desc&include_adult=false';
        return page(1);
      }
      if (q.list !== 'holiday') {
        if (!LISTS[q.list]) return cb(new Error('Choose a valid TMDB list.'));
        path = LISTS[q.list]; return page(1);
      }
      var word = str(q.keyword, 60).trim().toLowerCase();
      if (!word) return cb(new Error('Choose a holiday.'));
      return request('/search/keyword?query=' + encodeURIComponent(word), function (e, r) {
        if (e) return cb(e);
        var hit = (r && Array.isArray(r.results) ? r.results : []).filter(function (k) { return k && String(k.name).toLowerCase() === word && /^[1-9][0-9]*$/.test(String(k.id)); })[0];
        if (!hit) return cb(null, { ids: [], items: [] });
        path = '/discover/' + kind + '?with_keywords=' + hit.id + '&sort_by=popularity.desc&include_adult=false';
        page(1);
      });
    }
    function byId(id) {
      id = String(id || '');
      if (/^tt[0-9]+$/.test(id)) return request('/find/' + id + '?external_source=imdb_id&language=' + locale, function (e, r) {
        if (e) return cb(e);
        var found = r && r.movie_results || [];
        if (found.length !== 1) return cb(new Error('The saved movie match could not be found on TMDB.  Choose a match manually.'));
        byId('tmdb:' + found[0].id);
      });
      if (!/^tmdb:[1-9][0-9]*$/.test(id)) return cb(new Error('Choose a valid movie match.'));
      var path = '/movie/' + id.slice(5);
      request(path + '?language=' + locale + '&append_to_response=images,credits,release_dates&include_image_language=' + iso(language) + ',en,null', function (e, m) {
        if (e) return cb(e);
        if (!m || !m.id) return cb(new Error('No movie details found.'));
        var needsEnglish = language !== 'en' && (!m.title || !m.overview || !m.genres || !m.genres.length || askEnglishTitle(m, language));
        if (!needsEnglish) return cb(null, { metadata: details(m, {}, language, regionOf(q, locale)) });
        request(path + '?language=en-US', function (e, en) { if (e) return cb(e); cb(null, { metadata: details(m, en || {}, language, regionOf(q, locale)) }); });
      });
    }
    if (q.id) return byId(q.id);
    var title = str(q.title, 200).trim(), year = /^\d{4}$/.test(q.year || '') ? String(q.year) : '';
    if (!title) return cb(new Error('Enter a movie title.'));
    if (q.auto) return autoMatch(q, function (e, id, matches) { if (e) return cb(e); if (id) return byId(id); cb(null, { matches: matches || [] }); });
    request('/search/movie?query=' + encodeURIComponent(title) + '&language=' + locale + (year ? '&year=' + year : ''), function (e, r) {
      if (e) return cb(e);
      cb(null, { matches: shapeMatches(r) });
    });
    function shapeMatches(r) {
      return (r && Array.isArray(r.results) ? r.results : []).filter(function (m) { return m && /^[1-9][0-9]*$/.test(String(m.id)); }).slice(0, 20).map(function (m) {
        return { id: 'tmdb:' + m.id, title: str(m.title || m.original_title, 200), original: str(m.original_title, 200), year: str(m.release_date, 4), votes: +m.vote_count || 0, poster: image(m.poster_path, 'w185'), plot: str(m.overview, 300) };
      });
    }
    /* Matching on its own (q.auto): every name the movie goes by (q.title and q.alts: a Radarr or Plex folder
       is named for TMDB's title, its file sometimes for another, "Minecraft The Movie" holding "A Minecraft
       Movie (2025)"), each searched with its year, then without.  Taken: one film of exactly that name and year,
       else of that year give or take one (a folder's year and the film's release often differ by one), else the
       same name without "A", "The" or "Movie".  Several: the far better known one (three times the votes). */
    function autoMatch(q, done) {
      var tries = [{ t: title, y: year }];
      (Array.isArray(q.alts) ? q.alts : []).slice(0, 3).forEach(function (a) {
        var t = str(a && a.title, 200).trim(), y = /^\d{4}$/.test(a && a.year || '') ? String(a.year) : '';
        if (t && !tries.some(function (x) { return normal(x.t) === normal(t) && x.y === y; })) tries.push({ t: t, y: y });
      });
      var steps = [], first = null;
      tries.forEach(function (x) { steps.push({ t: x.t, y: x.y, withYear: !!x.y }); });
      tries.forEach(function (x) { if (x.y) steps.push({ t: x.t, y: x.y, withYear: false }); });
      // A foreign film's file is often named for its English title, which TMDB only gives when asked in English.
      if (language !== 'en') steps.slice().forEach(function (x) { steps.push({ t: x.t, y: x.y, withYear: x.withYear, locale: LOCALES.en }); });
      (function next(i) {
        if (i >= steps.length) return done(null, null, first || []);
        var s = steps[i];
        request('/search/movie?query=' + encodeURIComponent(s.t) + '&language=' + (s.locale || locale) + (s.withYear ? '&year=' + s.y : ''), function (e, r) {
          if (e) return done(e);
          var ms = shapeMatches(r);
          if (!first) first = ms;
          var id = pickMovie(ms, s.t, s.y, s.withYear);
          if (id) return done(null, id);
          next(i + 1);
        });
      })(0);
    }
  }
  // Without "A", "An" or "The" in front and without "Movie"/"The Movie" ("A Minecraft Movie" and "Minecraft The Movie").
  function loose(v) { return normal(str(v, 200).replace(/&/g, ' and ').replace(/^\s*(the|a|an)\s+/i, '').replace(/\b(the\s+)?movie\b/ig, ' ')); }
  /* yearAsked: TMDB was asked for that year, and its year filter counts any release that year (The Evil Dead
     is 1981 in Radarr's name and on its first release, 1983 as TMDB's own date): every result is that year. */
  function pickMovie(ms, t, y, yearAsked) {
    var n = normal(t), l = loose(t), yy = yearAsked ? 0 : +y || 0;
    function one(list) {
      if (!list.length) return '';
      if (list.length === 1) return list[0].id;
      var s = list.slice().sort(function (a, b) { return b.votes - a.votes; });
      // The far better known one; or, with the others never voted on, a film some people have seen ("Hag", 8 to 0).
      return (s[0].votes >= 20 && s[0].votes >= 3 * s[1].votes) || (s[0].votes >= 3 && !s[1].votes) ? s[0].id : '';
    }
    var same = ms.filter(function (m) { return normal(m.title) === n || normal(m.original) === n; });
    var near = function (list, d) { return list.filter(function (m) { return !yy || (m.year && Math.abs(+m.year - yy) <= d); }); };
    var id = one(near(same, 0)) || one(near(same, 1));
    if (id) return id;
    if (!l || l.length < 3) return '';
    var lo = ms.filter(function (m) { return loose(m.title) === l || loose(m.original) === l; });
    id = one(near(lo, 0)) || one(near(lo, 1));
    if (id || same.length || lo.length) return id;
    // Part of the name: a release's name with more ("A Marvel Television Special Presentation - The Punisher
    // One Last Kill", "My Mom Jayne A Film by Mariska Hargitay") or less ("Borat Subsequent Moviefilm") than
    // TMDB's, or TMDB's with a word more in it ("Titan The OceanGate Disaster").  Only when exactly one film
    // of that year (give or take one) fits, and the shorter name has two words or more.
    var part = ms.filter(function (m) { return partOf(t, m.title) || (m.original && partOf(t, m.original)); });
    var p0 = near(part, 0), p1 = near(part, 1);
    return p0.length === 1 ? p0[0].id : !p0.length && p1.length === 1 ? p1[0].id : '';
  }
  function nameWords(v) { return str(v, 200).replace(/&/g, ' and ').split(/[\s\-:,.|\/]+/).map(normal).filter(Boolean); }
  function partOf(a, b) {
    var x = nameWords(a), y = nameWords(b);
    if (x.length < 2 || y.length < 2 || x.join(' ') === y.join(' ')) return false;
    var s = x.length < y.length ? x : y, g = s === x ? y : x;
    if (s.length < 2) return false;
    var at = function (k) { return s.every(function (w, i) { return g[k + i] === w; }); };
    if (at(0) || at(g.length - s.length)) return true;
    // The shorter's words in order inside the longer, one word apart at most (three words or more).
    if (s.length < 3 || g.length - s.length > 1) return false;
    var j = 0; g.forEach(function (w) { if (j < s.length && w === s[j]) j++; }); return j === s.length;
  }
  /* Looks up a show for My media on TMDB: by its TMDB id, by a TVDB or IMDb id in the folder name, or by its title,
     with its seasons and episodes in the viewer's language. */
  function tvLookup(q, cb) {
    if (!credential) return cb(new Error('Add your TMDB token first.'));
    var language = LOCALES[q.language] ? q.language : 'en', locale = LOCALES[language];
    var match = /^tmdb:tv:([1-9][0-9]*)$/.exec(String(q.id || ''));
    // A TVDB or IMDb ID in a Sonarr or Plex folder name: TMDB finds the show by it.
    if (!match && q.auto && (/^[1-9][0-9]{0,9}$/.test(String(q.tvdb || '')) || /^tt[0-9]{5,10}$/.test(String(q.imdb || '')))) {
      var ext = q.tvdb ? q.tvdb + '?external_source=tvdb_id' : q.imdb + '?external_source=imdb_id';
      return request('/find/' + ext + '&language=' + locale, function (e, r) {
        var hit = !e && r && Array.isArray(r.tv_results) && r.tv_results.length === 1 && /^[1-9][0-9]*$/.test(String(r.tv_results[0].id)) ? r.tv_results[0].id : 0;
        var next = {}; Object.keys(q).forEach(function (k) { if (k !== 'tvdb' && k !== 'imdb') next[k] = q[k]; });
        if (hit) next.id = 'tmdb:tv:' + hit;
        tvLookup(next, cb);
      });
    }
    if (!match) {
      var query = str(q.title,200).trim();
      if (!query) return cb(new Error('Enter a show title.'));
      return request('/search/tv?query='+encodeURIComponent(query)+'&language='+(q._english ? LOCALES.en : locale)+(q.year && !q._noYear ? '&first_air_date_year='+encodeURIComponent(q.year) : ''),function (e,r) {
        if (e) return cb(e);
        var matches = (r && Array.isArray(r.results) ? r.results : []).filter(function (m) { return m && /^[1-9][0-9]*$/.test(String(m.id)); }).slice(0,20).map(function (m) { return {id:'tmdb:tv:'+m.id,title:str(m.name || m.original_name,200),original:str(m.original_name,200),year:str(m.first_air_date,4),poster:image(m.poster_path,'w185'),plot:str(m.overview,300),votes:+m.vote_count || 0}; });
        var votes = {}, ccs = {}; (r && Array.isArray(r.results) ? r.results : []).forEach(function (m) { if (m) { votes['tmdb:tv:' + m.id] = +m.vote_count || 0; ccs['tmdb:tv:' + m.id] = Array.isArray(m.origin_country) ? m.origin_country : []; } });
        // Plural or not ("The Tylenol Murder" is TMDB's "The Tylenol Murders"): only when it's the one show so named.
        var plain = function (v) { return normal(str(v, 200).replace(/&/g, ' and ').replace(/^\s*the\s+/i, '').replace(/s\b/ig, '')); };
        // The name exactly (or as showName reads it: "The Office" is "Office"), in that year, else a year either side
        // (a folder's year and the first airing can differ by one), else any year; of several, the far better known.
        var named = matches.filter(function (m) { return normal(m.title) === normal(query) || normal(m.original) === normal(query) || (showName(m.title) && showName(m.title) === showName(query)); });
        if (!named.length) { var pl = matches.filter(function (m) { return plain(m.title) && plain(m.title) === plain(query); }); if (pl.length === 1) named = pl; }
        if (!named.length) { var ws = matches.filter(function (m) { return wordSet(m.title) && wordSet(m.title) === wordSet(query); }); if (ws.length === 1) named = ws; }
        // "Big Brother (US)": the one from that country.
        var cc = /^[A-Z]{2}$/.test(String(q.cc || '')) ? (q.cc === 'UK' ? 'GB' : q.cc) : '';
        if (cc && named.length > 1) { var inCc = named.filter(function (m) { return (ccs[m.id] || []).indexOf(cc) >= 0; }); if (inCc.length) named = inCc; }
        var yr = +q.year || 0, near = function (d) { return named.filter(function (m) { return !yr || (m.year && Math.abs(+m.year - yr) <= d); }); };
        function one(list) {
          if (list.length === 1) return list[0];
          if (list.length < 2) return null;
          var s = list.slice().sort(function (a, b) { return (votes[b.id] || 0) - (votes[a.id] || 0); }), v0 = votes[s[0].id] || 0, v1 = votes[s[1].id] || 0;
          if ((v0 >= 20 && v0 >= 3 * v1) || (v0 >= 3 && !v1)) return s[0];
          // Written exactly as the folder has it, and only one is ("Ann Droid", not "AnnDroid").
          var lit = list.filter(function (m) { return m.title.toLowerCase() === query.toLowerCase(); });
          return lit.length === 1 ? lit[0] : null;
        }
        var pick = q.auto ? (one(near(0)) || one(near(1)) || (yr ? null : one(named))) : null;
        if (pick) { var next = {}; Object.keys(q).forEach(function (k) { next[k] = q[k]; }); next.id = pick.id; return tvLookup(next,cb); }
        // Several shows of that name and nothing to choose by: the one whose seasons hold the episodes you have
        // ("Damaged", one season of 6, is the 2024 one), when only one does.
        var have = q.auto && q.seasons && typeof q.seasons === 'object' ? Object.keys(q.seasons).filter(function (k) { return /^[0-9]{1,3}$/.test(k) && +k > 0 && +q.seasons[k] > 0; }) : [];
        var pool = (yr ? near(1) : named).slice(0, 5);
        if (have.length && pool.length > 1) {
          var fits = [], left = pool.length;
          return pool.forEach(function (m) {
            request('/tv/' + m.id.split(':')[2] + '?language=' + locale, function (e2, d) {
              var ss = {}; (d && Array.isArray(d.seasons) ? d.seasons : []).forEach(function (x) { ss[x.season_number] = +x.episode_count || 0; });
              if (!e2 && have.every(function (k) { return ss[k] >= +q.seasons[k]; })) fits.push(m);
              if (--left) return;
              if (fits.length === 1) { var nx = {}; Object.keys(q).forEach(function (k) { nx[k] = q[k]; }); nx.id = fits[0].id; return tvLookup(nx, cb); }
              cb(null, { matches: matches });
            });
          });
        }
        // Searched with the year and nothing came back: once more without it.
        if (q.auto && q.year && !matches.length && !q._noYear) { var again = {}; Object.keys(q).forEach(function (k) { again[k] = q[k]; }); again._noYear = true; return tvLookup(again, cb); }
        // No show of that name in the viewer's language: its English name, as folders are often named.
        if (q.auto && !named.length && language !== 'en' && !q._english) { var inEn = {}; Object.keys(q).forEach(function (k) { inEn[k] = q[k]; }); inEn._english = true; inEn._noYear = false; return tvLookup(inEn, function (e2, x) { cb(null, !e2 && x && x.metadata ? x : { matches: matches.length || e2 ? matches : x.matches }); }); }
        cb(null,{matches:matches});
      });
    }
    var id = match[1], route = '/tv/'+id, suffix = '', key = 'tmdb:tv:'+id;
    if (q.groups) return request(route+'/episode_groups',function (e,r) { cb(e,e ? null : {groups:r && r.results || []}); });
    if (q.groupId) {
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(q.groupId)) return cb(new Error('Choose a valid episode group.'));
      return request('/tv/episode_group/'+q.groupId,function (e,r) { cb(e,e ? null : {group:r}); });
    }
    if (q.season != null) {
      if (typeof q.season !== 'number' || q.season < 0 || Math.floor(q.season) !== q.season) return cb(new Error('Choose a valid season.'));
      suffix += '/season/'+q.season; key += ':season:'+q.season;
      if (q.episode != null) {
        if (typeof q.episode !== 'number' || q.episode < 1 || Math.floor(q.episode) !== q.episode) return cb(new Error('Choose a valid episode.'));
        suffix += '/episode/'+q.episode; key += ':episode:'+q.episode;
      }
    }
    function convert(m, english) {
      function movieShape(x) { var out = {}; Object.keys(x).forEach(function (k) { out[k] = x[k]; }); out.title = x.name; out.original_title = x.original_name; out.release_date = x.first_air_date || x.air_date; out.runtime = x.runtime || (x.episode_run_time || [])[0]; return out; }
      var out = details(movieShape(m),movieShape(english || {}),language,regionOf(q, locale));
      out.id = key; out.kind = q.episode != null ? 'episode' : q.season != null ? 'season' : 'show'; out.originalTitle = str(m.original_name || (english || {}).original_name,200); out.originalLanguage = str(m.original_language || (english || {}).original_language,2); out.status = str(m.status,100);
      out.still = image(m.still_path,'w500');
      out.cast = ((m.credits || {}).cast || []).slice(0,20).map(function(person){return str(person.name,100);}).filter(Boolean).join(', ');
      out.network = Array.isArray(m.networks) && m.networks[0] ? str(m.networks[0].name,100) : '';
      if (Array.isArray(m.seasons)) out.seasons = m.seasons.map(function (season) { return {number:season.season_number,title:str(season.name,200),episodeCount:season.episode_count,airDate:str(season.air_date,10),poster:image(season.poster_path,'w185')}; });
      if (Array.isArray(m.episodes)) out.episodes = m.episodes.map(function (episode) { var en={};((english||{}).episodes||[]).some(function(e){if(e.episode_number===episode.episode_number){en=e;return true;}return false;}); return {id:'tmdb:tv:'+id+':season:'+q.season+':episode:'+episode.episode_number,number:episode.episode_number,season:episode.season_number,title:str(placeholder(episode.name, episode.episode_number) && en.name || episode.name||en.name,200),plot:str(episode.overview||en.overview,5000),plotIn:episode.overview?language:'',airDate:str(episode.air_date,10),runtime:episode.runtime || null,still:image(episode.still_path,'w500')}; });
      return out;
    }
    request(route+suffix+'?language='+locale+'&append_to_response=images,credits'+(suffix ? '' : ',content_ratings')+'&include_image_language='+iso(language)+',en,null',function (e,m) {
      if (e) return cb(e);
      if (!m || !m.id) return cb(new Error('No TV details found.'));
      if (language === 'en' || (m.name && m.overview && !askEnglishTitle(m, language) && !(m.episodes||[]).some(function(ep){return !ep.name || !ep.overview || placeholder(ep.name, ep.episode_number);}))) return cb(null,{metadata:convert(m,{})});
      request(route+suffix+'?language=en-US',function (err,en) { if (err) return cb(err); cb(null,{metadata:convert(m,en || {})}); });
    });
  }
  /* A guide programme that may be a movie (app/js/movies.js): its title, maybe a year, and how sure the
     guide is (q.guide: 'strong' when it says Movie or the channel shows films, 'weak' for any long
     programme).  A movie of exactly that title (and year) is the answer; for a weak one it must also be
     well known (200+ votes) and not a better-known TV series of the same name.  { metadata } or { miss }. */
  // The telling words of a description: four letters or more, without the common ones, each once.
  var COMMON = /^(that|this|with|from|they|their|them|then|than|when|what|where|which|while|who|whose|into|onto|about|after|before|over|under|have|has|had|been|being|were|will|would|could|should|must|just|only|also|very|more|most|some|such|each|every|other|their|there|these|those|your|yours|ours|his|hers|film|movie|story|life|lives|finds|find|tries|must|gets|takes|make|makes|turns|when|year|years|young|first|last|back|down|even|ever|much|many|one|two)$/;
  function words(t) {
    var out = [];
    String(t || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).forEach(function (w) {
      if (w.length < 4 || COMMON.test(w)) return;
      w = w.replace(/(?:ies)$/, 'y').replace(/(?:es|s)$/, '');
      if (w.length >= 4 && out.indexOf(w) < 0) out.push(w);
    });
    return out.slice(0, 60);
  }
  /* q.alts: other languages the guide's title may be in ("Le Parrain" is The Godfather only in French, discussion #36):
     each searched in turn when the one before found no film of that exact title.  Details still come in q.language. */
  var GUIDE_LOCALES = { pt: 'pt-BR' };          // (a channel's country says only "pt")
  function guideLookup(q, cb) {
    var language = LOCALES[q.language] ? q.language : 'en';
    var alts = (Array.isArray(q.alts) ? q.alts : []).map(function (l) { return String(l || '').slice(0, 2); }).filter(function (l) { return (LOCALES[l] || GUIDE_LOCALES[l]) && l !== iso(language); }).slice(0, 3);
    var tries = [language].concat(alts);
    (function next(i) {
      if (i >= tries.length) return cb(null, { miss: true });
      guideLookupIn(q, LOCALES[tries[i]] || GUIDE_LOCALES[tries[i]], language, function (e, r) {
        if (!e && r && r.miss && i + 1 < tries.length) return next(i + 1);
        cb(e, r);
      });
    })(0);
  }
  // A title's names, from a search's own answer (briefly adds its poster).
  function brief(id, title, original, m) { return { id: id, title: str(title, 300), originalTitle: str(original, 200), originalLanguage: str(m.original_language, 2) }; }
  /* The short answer (app/js/vodtitles.js): b, and with q.poster its poster in the viewer's language, '' when there is
     none.  path: '/movie/5' or '/tv/6'. */
  function briefly(q, path, language, b, cb) {
    if (!q.poster) return cb(null, { metadata: b });
    request(path + '/images?include_image_language=' + iso(language), function (e, r) {
      if (e) return cb(e);
      var p = inLanguage(r && r.posters, iso(language));
      b.poster = p ? image(p.file_path, 'w342') : ''; b.posterIn = p ? language : '';
      cb(null, { metadata: b });
    });
  }
  // One language's search for guideLookup: locale for the titles searched, language for the details given.
  function guideLookupIn(q, locale, language, cb) {
    var title = str(q.title, 200).trim(), year = /^\d{4}$/.test(q.year || '') ? String(q.year) : '', weak = q.guide !== 'strong';
    if (!title || !normal(title)) return cb(null, { miss: true });            // (see guideTvLookup)
    request('/search/movie?query=' + encodeURIComponent(title) + '&language=' + locale + (year ? '&year=' + year : ''), function (e, r) {
      if (e) return cb(e);
      var exact = (r && Array.isArray(r.results) ? r.results : []).filter(function (m) {
        return m && /^[1-9][0-9]*$/.test(String(m.id)) && (normal(m.title) === normal(title) || normal(m.original_title) === normal(title)) && (!year || str(m.release_date, 4) === year);
      });
      exact.sort(function (a, b) { return (b.popularity || 0) - (a.popularity || 0); });
      var best = exact[0];
      /* Several films of that name and no year: the guide's own description says which ("helping his brother win the
         race for governor" is 1996's Black Sheep, not 2006's horror one).  The one whose TMDB summary shares the
         most words with it, when that is clearly the most (2 words, and more than any other). */
      var told = words(q.description);
      if (!year && exact.length > 1 && told.length >= 4) {
        var scored = exact.map(function (m) { var w = words(m.overview), n = 0; told.forEach(function (t) { if (w.indexOf(t) >= 0) n++; }); return { m: m, n: n }; });
        scored.sort(function (a, b) { return b.n - a.n; });
        if (scored[0].n >= 2 && scored[0].n > scored[1].n) best = scored[0].m;
        else if (locale !== LOCALES.en) return byEnglish(exact, told, function (m) { settle(m || best); });
      }
      settle(best);
      function settle(best) {
        if (!best || (weak && (best.vote_count || 0) < 200)) return cb(null, { miss: true });
        // Only its title asked for (app/js/vodtitles.js), and this search was in the viewer's language: here it is.
        if (q.brief && !weak && locale === LOCALES[language]) return briefly(q, '/movie/' + best.id, language, brief('tmdb:' + best.id, best.title, best.original_title, best), cb);
        function take() { lookup({ id: 'tmdb:' + best.id, language: language }, function (e2, x) { cb(e2, x && x.metadata ? { metadata: x.metadata } : { miss: true }); }); }
        if (!weak) return take();
        request('/search/tv?query=' + encodeURIComponent(title) + '&language=' + locale, function (e3, tv) {
          if (e3) return cb(e3);
          var show = (tv && Array.isArray(tv.results) ? tv.results : []).filter(function (t) { return t && (normal(t.name) === normal(title) || normal(t.original_name) === normal(title)); })[0];
          if (show && (show.popularity || 0) >= (best.popularity || 0)) return cb(null, { miss: true });
          take();
        });
      }
    });
    /* The guide's description told nothing against the summaries in this language: once more against the English ones
       (an English channel's guide on a TV in Finnish).  cb(the film, or null when still not clear). */
    function byEnglish(films, told, done) {
      request('/search/movie?query=' + encodeURIComponent(title) + '&language=' + LOCALES.en, function (e, r) {
        var said = {}; (!e && r && Array.isArray(r.results) ? r.results : []).forEach(function (m) { if (m) said[m.id] = words(m.overview); });
        var scored = films.map(function (m) { var w = said[m.id] || []; return { m: m, n: told.filter(function (t) { return w.indexOf(t) >= 0; }).length }; });
        scored.sort(function (a, b) { return b.n - a.n; });
        done(scored[0].n >= 2 && scored[0].n > scored[1].n ? scored[0].m : null);
      });
    }
  }
  /* A TV series by its name, from the guide or the provider's Shows (app/js/series.js): a show of exactly
     that name, the best known one when several have it (a US and a UK version), the one that started in
     q.year when one did.  q.guide 'strong' (the guide gave a season and episode, or it's the provider's
     own show) takes any such show; 'weak' only one with 5+ votes, so a programme that merely shares a
     name with an obscure show isn't dressed up as it.  { metadata } (the show) or { miss }. */
  function guideTvLookup(q, cb) {
    var language = LOCALES[q.language] ? q.language : 'en', locale = LOCALES[language];
    var title = str(q.title, 200).trim(), year = /^\d{4}$/.test(q.year || '') ? String(q.year) : '', strong = q.guide === 'strong';
    // The channel's country ('US', 'GB'): of two shows with the name, that country's ("Cheaters" and "Deal or No
    // Deal" on a US channel are the US shows, not the better known British ones).
    var cc = /^[A-Za-z]{2}$/.test(q.country || '') ? String(q.country).toUpperCase().replace(/^UK$/, 'GB') : '';
    // A title of signs only compares equal to every other one.
    if (!title || !normal(title)) return cb(null, { miss: true });
    /* Only a show of exactly that name.  A guide that said nothing of season and episode (weak) needs a show
       some people know (5 votes), a guide that did (strong) any.  No such show: the part before a colon or a
       dash, as guides often put the episode there ("Modern Marvels: Ink", "Ax Men - Timber Wars"). */
    var main = title.split(/\s*:\s+|\s+[-–]\s+/)[0];
    // A host's name after the show's ("Unsolved Mysteries With Robert Stack", "The Joy of Painting with Bob Ross").
    var host = /^(.+?)\s+with\s+[A-Z][a-z]/.exec(main);
    host = host && (/\s/.test(host[1].replace(/^\s*(the|a|an)\s+/i, '')) || normal(host[1]).length >= 6) ? host[1] : '';
    /* Then the name without what guides add at its end that TMDB doesn't have, when a show of exactly that shorter
       name is one people know (20+ votes): "Hannah Montana Forever" (the name its last season went by), "Cops
       Reloaded", "Ghost Adventures Classics".  A country at the end is the country's own show ("Deal or No Deal
       Australia" is the Australian one, never NBC's).  Any other word stays: "Second Chance Pets" is not "Second
       Chance".  Never down to one word. */
    var ADDS = /^(forever|reloaded|classics?|favou?rites|revisited|uncut|remastered|redux|extra|presents|unleashed|tonight|weekend|weekly|daily|marathon|encore|special|specials|rewind|replay|vault|collection)$/i;
    var LANDS = { usa: 'US', us: 'US', america: 'US', american: 'US', uk: 'GB', britain: 'GB', british: 'GB', australia: 'AU', aus: 'AU', canada: 'CA', 'new zealand': 'NZ', nz: 'NZ', ireland: 'IE', india: 'IN', south_africa: 'ZA' };
    var words = main.split(/\s+/), names = [{ n: title, min: strong ? 1 : 5 }];
    /* A season number after the name, as some guides give it ("Świnka Peppa 7", "Przyjaciele 8", "Ojciec Mateusz
       2"): the name without it, once a show of the whole name ("Teen Mom 2", "Catch 21") isn't found.  Not down
       to a short single word ("Blue 3" is not the show "Blue"). */
    var bare = /^(.*\D)\s+\d{1,2}$/.exec(title);
    if (bare && (/\s/.test(bare[1].trim()) || normal(bare[1]).length >= 8 || /[^\x00-\x7f]/.test(bare[1]))) names.push({ n: bare[1].trim(), min: strong ? 1 : 5 });
    if (main !== title && normal(main).length >= 3) names.push({ n: main, min: strong ? 1 : 5 });
    if (host) names.push({ n: host, min: strong ? 1 : 5 });
    /* An owner in front that TMDB leaves out ("Marvel's Spidey and His Amazing Friends" is "Spidey and His Amazing
       Friends" there): the rest, when it is two words or more ("Grey's Anatomy" never becomes "Anatomy"). */
    var owned = /^[A-Z][A-Za-z.\-]+(?:\s+[A-Z][A-Za-z.\-]+){0,2}['’]s\s+(\S+\s+\S.{2,})$/.exec(main);
    if (owned) names.push({ n: owned[1], min: strong ? 1 : 5 });
    // ("The" in front doesn't count: "The Great American Journey" is never cut down to "The Great".)
    var lead = /^(the|a|an)$/i.test(words[0]) ? 1 : 0;
    // A word guides put in front: "Classic Doctor Who", "Best of Cops".
    var front = /^(?:classic|the best of|best of|vintage|retro)\s+(.{4,})$/i.exec(main);
    if (front) names.push({ n: front[1], min: 20, old: /classic|vintage|retro/i.test(main) });
    for (var cut = 1; cut <= 2 && words.length - cut - lead >= 1; cut++) {
      var shorter = words.slice(0, words.length - cut).join(' ').replace(/[\s,:;&\-–]+$/, ''), gone = words.slice(words.length - cut).map(function (w) { return w.replace(/[^\w]/g, ''); });
      var land = LANDS[gone.join(' ').toLowerCase()] || (cut === 1 && LANDS[gone[0].toLowerCase()]) || '';
      if (!land && !gone.every(function (w) { return ADDS.test(w); })) continue;
      // Down to one word only for a name guides add to ("Cops Reloaded" is "Cops"), never for a country.
      if (words.length - cut - lead < 2 && (land || normal(words.slice(0, words.length - cut).join(' ')).length < 4)) continue;
      if (normal(shorter).length >= (land ? 6 : 4) && !/^(the|a|an|and|of|in|on|at|to|for|with|my|your|our)$/i.test(words[words.length - cut - 1])) names.push({ n: shorter, min: 20, cc: land });
    }
    // The same name twice (the season number cut, then the last word cut): asked once, at the lower bar.
    var seenName = {};
    names = names.filter(function (x) { var k = showName(x.n); if (seenName[k]) return false; seenName[k] = 1; return true; });
    /* The same show under the name TMDB gives it: with its owner in front ("Tyler Perry's House of Payne", "Lauren
       Lake's Paternity Court") or as "The ... Show" ("The Tamron Hall Show"), when the guide leaves that out. */
    function sameShow(t, name) {
      var want = showName(name);
      return [t.name, t.original_name].some(function (n) {
        n = str(n, 200);
        if (showName(n) === want) return true;
        var owner = /^[A-Z][A-Za-z.\-]+(?:\s+[A-Z][A-Za-z.\-]+){0,2}['’]s\s+(.+)$/.exec(n);
        if (owner && !/['’]s\s/.test(name) && showName(owner[1]) === want) return true;
        var from = /^(.+?)\s+from\s+\S.*$/i.exec(n);
        if (from && showName(from[1]) === want && want.length >= 10) return true;
        var sh = /^(?:the\s+)?(.+?)\s+show$/i.exec(n);
        return !!(sh && !/\bshow$/i.test(name) && showName(sh[1]) === want);
      });
    }
    // Spelled the same, "The" and all ("War" is WAR before PBS's "The War").
    function literal(t, name) { return normal(t.name) === normal(name) || normal(t.original_name) === normal(name); }
    function exactName(t, name) { return showName(t.name) === showName(name) || showName(t.original_name) === showName(name); }
    /* Names on a channel from another country are in its language ("Świnka Peppa" on a Polish channel): when no
       show is found in yours, they are searched again in the channel's (the details still come in yours). */
    var BY_CC = { PL: 'pl-PL', DE: 'de-DE', AT: 'de-AT', CH: 'de-CH', FR: 'fr-FR', ES: 'es-ES', MX: 'es-MX', AR: 'es-AR', IT: 'it-IT', NL: 'nl-NL', PT: 'pt-PT', BR: 'pt-BR',
      TR: 'tr-TR', SE: 'sv-SE', NO: 'no-NO', DK: 'da-DK', FI: 'fi-FI', RO: 'ro-RO', HU: 'hu-HU', CZ: 'cs-CZ', SK: 'sk-SK', HR: 'hr-HR', RS: 'sr-RS', AL: 'sq-AL', GR: 'el-GR' };
    var search = locale, searched = {}; searched[locale.slice(0, 2)] = 1;
    // Searches TMDB for a show by each of its possible names in turn, keeping only an exact name match, then by year.
    function ask(i) {
      var name = names[i].n;
      request('/search/tv?query=' + encodeURIComponent(name) + '&language=' + search, function (e, r) {
        if (e) return cb(e);
        var all = (r && Array.isArray(r.results) ? r.results : []).filter(function (t) { return t && /^[1-9][0-9]*$/.test(String(t.id)); });
        // Only when TMDB has no show of exactly this name: one only like it ("Looney Tunes" is the old cartoons, even
        // with few votes, not "The Looney Tunes Show").
        var exact = all.filter(function (t) { return exactName(t, name); });
        if (!exact.length) exact = exact.concat(all.filter(function (t) { return !exactName(t, name) && sameShow(t, name); }));
        /* Of those: one people know (the bar for this name), then the one that started in the year given, then the
           channel's country's, then the best known. */
        /* A long name spelled exactly the same (three words or more besides "The", or 16 letters) is the show
           however few have voted, when TMDB has something to show for it ("Funny You Should Ask", "The Great
           American Journey"): a name that long is not shared by chance.  ("On the Fly" and "Odd One Out" are short.) */
        var long = (name.replace(/^\s*(the|a|an)\s+/i, '').split(/\s+/).length >= 3 && normal(name).length >= 12) || normal(name).length >= 16;
        var known = exact.filter(function (t) {
          var bar = long && literal(t, name) && (t.poster_path || t.overview) ? 0 : names[i].min;
          return (t.vote_count || 0) >= bar && (!names[i].cc || (t.origin_country || []).indexOf(names[i].cc) >= 0);
        });
        known.sort(function (a, b) {
          // "Classic Doctor Who" is the first one.
          if (names[i].old && a.first_air_date && b.first_air_date && a.first_air_date !== b.first_air_date) return a.first_air_date < b.first_air_date ? -1 : 1;
          return (year ? (str(b.first_air_date, 4) === year) - (str(a.first_air_date, 4) === year) : 0) || (literal(b, name) - literal(a, name)) || (exactName(b, name) - exactName(a, name)) ||
            (cc ? ((b.origin_country || []).indexOf(cc) >= 0) - ((a.origin_country || []).indexOf(cc) >= 0) : 0) || (b.popularity || 0) - (a.popularity || 0);
        });
        var best = known[0];
        // A show of exactly this name that few know: this is it, too obscure to be sure, so no shorter name is tried
        // ("The Great American Journey" is not "The Great").
        if (!best && all.some(function (t) { return exactName(t, name); })) return cb(null, { miss: true });
        if (!best) return i + 1 < names.length ? ask(i + 1) : again();
        if (q.brief && search === locale) return briefly(q, '/tv/' + best.id, language, brief('tmdb:tv:' + best.id, best.name, best.original_name, best), cb);
        tvLookup({ id: 'tmdb:tv:' + best.id, language: language }, function (e2, x) { cb(e2, x && x.metadata ? { metadata: x.metadata } : { miss: true }); });
      });
    }
    function again() {
      // The channel's language, then English: a foreign show is often listed under its English name.
      var next = [BY_CC[cc], LOCALES.en].filter(function (l) { return l && !searched[l.slice(0, 2)]; })[0];
      if (!next) return cb(null, { miss: true });
      search = next; searched[next.slice(0, 2)] = 1; ask(0);
    }
    ask(0);
  }
  return { cancel:function(){cancelled=true;jobs.forEach(function(job){job.cancel();});jobs=[];}, lookup: function (q, cb) { if (q && (q.source === 'tvdb' || /^tvdb:/.test(String(q.id || '')))) return require('./tvdb').lookup(q, cb); return q && q.list ? lookup(q, cb) : q && q.guide ? (q.kind === 'tv' ? guideTvLookup(q, cb) : guideLookup(q, cb)) : q && (q.kind === 'tv' || /^tmdb:tv:/.test(q.id || '')) ? tvLookup(q, cb) : lookup(q, cb); }, configured: function () { return !!credential; } };
}
module.exports = { _pageOf: pageOf, lookup: function (q, cb) { return create({ credential: q.credential, refresh:!!q.refresh }).lookup(q, cb); }, create: create };
