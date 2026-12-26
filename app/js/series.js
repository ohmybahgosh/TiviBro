/* TV series from TMDB, with your own token (Settings > Movies and shows > Series details in the guide), or without one
   from TheTVDB (Series details from TheTVDB, service/tvdb.js): for a series in
   the guide, a poster, year, network, genres and rating in the details above it, and the episode's own
   title and summary when the guide gives its season and episode; and on the Shows screen, what the
   provider's details leave out (a poster, a summary, the rating, genres and cast, each episode's title,
   summary and picture).
   Nothing is scanned ahead: a show is looked up when you land on it (the newest few asks win, so
   scrolling past a hundred programmes asks about the one you stop on), through the helper
   (service/media-metadata.js guideTvLookup: a show of exactly that name, the best known one).  A season's
   episodes come in one ask.  Answers, misses too, are kept for 30 days.
   What it gives: Series.of(c, p) for a guide programme, Series.show(name, year) for a provider's show,
   Series.episode(show, 'S2 E5'), each null until known; onChange(fn) when an answer comes in. */
var Series = (function () {
  // Fewer kept on a TV short of memory (1 GB, or TiviBro closed while playing lately): MAX_LOW.
  var KEY = 'tvseries', VER = 4, KEEP = 30 * 86400e3, MAX_SHOWS = 3000, MAX_SEASONS = 200, MAX_LOW = { shows: 1200, seasons: 60 }, GAP = 350, QUEUE = 4;
  var shows = {}, seasons = {}, loaded = null, ready = false, queue = [], queued = {}, busy = false, saveT = null, listeners = [], paused = 0;
  function S() { return Store.settings; }
  // On when someone answers questions about shows (media.js metaWho: Show details from, a TMDB token or TheTVDB).
  function on() { return S().guideSeries !== false && typeof MediaStore !== 'undefined' && (typeof Media !== 'undefined' && Media.metaWho ? !!Media.metaWho('show') : !!MediaStore.tmdbToken()); }
  function norm(t) { return String(t || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ''); }

  /* The show's own name from what providers and guides put around it:
     "EN - Breaking Bad (2008) [4K]", "|US| The Office", "NEW: Severance ᴺᵉʷ", "Slow Horses S03" */
  var SUP = /[ʰ-˿ᴬ-ᵪᶜ-ᶿ⁰-₟]+/g;
  // What guides tack on the end of a show's name: "The UnXplained Special Presentation", "Ax Men Marathon",
  // "American Pickers (Encore)", "Counting Cars - Season Finale".
  var TAIL = /\s*[-–:(]?\s*(?:special presentation|marathon|encore|(?:mid-?)?season (?:premiere|finale)|series (?:premiere|finale)|season \d{1,2}|new episodes?|all[- ]new|uncut|extended|special edition)\s*\)?\s*$/i;
  /* A season and episode inside the name, and whatever follows it, from a real guide: "Brave Wilderness S2E2
     -Face-to-Face with Cheetahs", "Deal or No Deal Australia Season 12 (Reboot Season 01)", "Shark Tank :Season 4
     :2026: Ep 4", "Chasing Speed: Episode 1".  (Something has to come before it: never the whole name.) */
  var EPIN = /(\S)\s*[:(\-–|]?\s*\b(?:S\d{1,2}\s*E\d{1,3}|(?:reboot\s+)?season\s*\d{1,2}|ep(?:isode)?\.?\s*\d{1,4})\b.*$/i;
  /* A provider's language or country in front ("EN - ", "US| ", "|US|", "[US]"), from a list: a show's own short
     name ("JAG - Wojskowe Biuro Śledcze", "ER - Love's Labor Lost") is not a country, nor is a colon in a
     title ("IT: Welcome to Derry"). */
  var CC = '(?:EN|ENG|US|USA|UK|GB|CA|AU|NZ|IE|IN|FR|FRA|DE|GER|ES|ESP|SPA|IT|ITA|PT|POR|BR|NL|BE|PL|POL|RU|RUS|TR|TUR|AR|ARA|MX|LAT|LATAM|SE|SWE|NO|NOR|DK|DAN|FI|FIN|GR|RO|HU|CZ|SK|AL|EX|AF|PK|PH|KR|JP|CN|HK|TW|ZA|NG|IL)';
  /* The marks between a language and the title: "|", "-", "–", and the bars some providers draw with ("EN ▎ Columbo",
     "US │ ", "EN ┃ ": issue #390, a title TMDB then didn't find). */
  var SEP = '[|\\-–\\u2502\\u2503\\u258f\\u258e\\u258d\\u258c\\u2595\\u2758\\uff5c\\u2022\\u00b7]';
  var PREFIX = new RegExp('^\\s*(?:\\|' + CC + '\\||\\[' + CC + '\\]|' + CC + '\\s*' + SEP + '\\s+)');
  // How a dubbed or subtitled copy is marked: "Naruto (English Dubbed)", "Yu-Gi-Oh! Zexal (English Dub)", "Acapulco Shore (ENG)".
  var VERSION = /\s*\((?:english\s+)?(?:dub(?:bed)?|sub(?:bed|titled|s)?)\)|\s*\((?:eng|english|us|uk)\)/ig;
  /* A title read with the wrong character set: "Worldâs Funniest Videos" (UTF-8 read as Latin-1), "espaÃ±ol".
     Read again as UTF-8 when that gives sensible text. */
  function mend(t) {
    if (!/[ÂÃâ][\u0080-\u00bf]/.test(t)) return t;
    try { var x = decodeURIComponent(escape(t)); return /\ufffd/.test(x) ? t : x; } catch (e) { return t; }
  }
  function clean(t) {
    t = mend(String(t || '')).replace(SUP, ' ');
    var m = /\(((?:19|20)\d\d)\)/.exec(t), y = m ? m[1] : '';
    // A provider's language or country in front ("EN - ", "US| "), never a title's own colon ("CSI: Miami").
    var x = t.replace(PREFIX, '').replace(VERSION, ' ')
      .replace(/^\s*(?:new|premiere|season premiere|series premiere)\s*[:\-–]\s*/i, '')
      .replace(/\((?:19|20)\d\d\)/g, ' ').replace(/\[[^\]]*\]/g, ' ')
      .replace(/\s+S\d{1,2}(?:\s*E\d{1,3})?\s*$/i, '').replace(/\s*[-–|]\s*(?:u?hd|sd|4k|fhd|multi[- ]?sub)\s*$/i, '').replace(/\s+(?:u?hd|cc|4k)\s*$/i, '')
      .replace(EPIN, '$1')
      .replace(TAIL, '').replace(TAIL, '')
      .replace(/\s*[:\-–|]+\s*$/, '')
      .replace(/\s{2,}/g, ' ').trim();
    return { t: x, y: y };
  }
  function keyOf(t, y) { return norm(t) + '|' + (y || ''); }

  function load() {
    if (loaded) return loaded;
    loaded = (Store.bigGet ? Store.bigGet(KEY) : Promise.resolve(null)).then(function (v) {
      var now = Date.now();
      if (v && typeof v === 'object') {
        // A miss from older, stricter matching (before VER) is asked again; what was found stays.
        Object.keys(v.shows || {}).forEach(function (k) { var e = v.shows[k]; if (e && now - e.at < KEEP && (e.m || e.v === VER)) shows[k] = e; });
        Object.keys(v.seasons || {}).forEach(function (k) { var e = v.seasons[k]; if (e && now - e.at < KEEP) seasons[k] = e; });
        trimAll();
      }
      ready = true; changed();
    }, function () { ready = true; changed(); });
    return loaded;
  }
  function trim(map, max) {
    var keys = Object.keys(map);
    if (keys.length <= max) return;
    keys.sort(function (a, b) { return map[a].at - map[b].at; });
    keys.slice(0, keys.length - max).forEach(function (k) { delete map[k]; });
  }
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(function () { trimAll(); if (Store.bigSet) Store.bigSet(KEY, { shows: shows, seasons: seasons }); }, 5000);
  }
  function low() { return typeof Player !== 'undefined' && !!Player.memSafe; }
  function trimAll() { trim(shows, low() ? MAX_LOW.shows : MAX_SHOWS); trim(seasons, low() ? MAX_LOW.seasons : MAX_SEASONS); }
  function changed() { listeners.forEach(function (f) { try { f(); } catch (e) {} }); }

  /* The language details come in now (mediastore.js), and whether an answer kept is in another one (from before it was
     kept: English).  Such an answer is shown until the new one is here. */
  function lang() { return MediaStore.preferences && MediaStore.preferences().language || 'en'; }
  function old(x) { return (x.l || 'en') !== lang(); }
  // A logo from before it had to say the title shown (no lg): maybe an English one over a Finnish title.
  function oldLogo(m) { return !!m.logo && !m.lg && lang() !== 'en'; }
  // What is kept of a show: enough for the details, small enough for thousands.
  function lite(m) {
    return { id: m.id, title: m.title, year: m.year, poster: m.poster, backdrop: m.backdrop, backdropHd: m.backdropHd || '', logo: m.logo || '', plot: String(m.plot || '').slice(0, 600), genre: m.genre, rating: m.rating, cert: m.cert || '',
      network: m.network || '', status: m.status || '', cast: String(m.cast || '').split(', ').slice(0, 5).join(', '),
      seasons: (m.seasons || []).filter(function (x) { return x && x.number > 0; }).length, imdb: m.imdb || '', tmdb: m.tmdb || '', l: m.requestedLanguage || lang(), pin: m.plotIn || '', lg: 1 };   // links of a TheTVDB match (skip times)
  }

  /* ---------- asking ---------- */
  // The newest asks first, and only a few waiting: the ones you scrolled past are dropped.
  function want(job) {
    if (queued[job.k]) return;
    queued[job.k] = 1;
    queue.unshift(job);
    while (queue.length > QUEUE) delete queued[queue.pop().k];
    pump();
  }
  /* Shows the phone app's guide lists (Series.soon): asked in the background, oldest first, after what the
     TV's own screen asks for.  The phone then has their posters when it asks again. */
  var later = [], LATER = 150;
  // Asks TMDB for the next show (or season) in the queue, one at a time, pausing when TMDB is busy, then the next.
  function pump() {
    if (busy || !(queue.length || later.length) || !on() || typeof Media === 'undefined' || !Media.tvByName || Date.now() < paused) return;
    busy = true;
    var job = queue.length ? queue.shift() : later.shift();
    var ask = job.redo ? Media.movieById(job.redo) : job.season != null ? Media.tvSeason(job.id, job.season) : Media.tvByName(job.t, job.y, job.st, job.cc);
    ask.then(function (r) {
      var m = r && r.metadata;
      if (job.season != null) {
        var eps = {};
        ((m && m.episodes) || []).forEach(function (e) { if (e && e.number) eps[e.number] = { t: e.title || '', plot: String(e.plot || '').slice(0, 400), still: e.still || '', air: e.airDate || '', pin: e.plotIn || '' }; });
        // Nothing in the new language: what was known stays.
        seasons[job.k] = { at: Date.now(), eps: !Object.keys(eps).length && seasons[job.k] ? seasons[job.k].eps : eps, l: job.l };
      } else {
        // A strong ask (the guide gave a season and episode, or the provider says it's a show) replaces an
        // earlier weak miss.
        // A miss when asking again for an older match's logo keeps the match (now known to have none to add).
        var had = shows[job.k];
        if (!m && had && had.m) { had.m.logo = had.m.logo || ''; had.m.lg = 1; if (job.l) had.m.l = job.l; }
        else shows[job.k] = { at: Date.now(), s: job.st, m: m ? lite(m) : 0, v: VER };
      }
      save(); changed();
    }, function (e) {
      // TMDB refused or can't be reached: wait a minute before asking again.
      paused = Date.now() + 60000;
      queue.concat(later).forEach(function (x) { delete queued[x.k]; }); queue = []; later = [];
      if (typeof Log !== 'undefined') Log.warn('series', 'Series lookups paused: ' + (e && e.message));
    }).then(function () { delete queued[job.k]; busy = false; setTimeout(pump, GAP); });
  }

  // A show by name (and year): its details, or null while unknown (it is asked for) or not found.
  // bg: ask in the background (the phone's guide), not ahead of what the TV is showing.
  function show(name, year, strength, cc, bg) {
    if (!on()) return null;
    load();
    // Not before what was kept has been read: asking then would ask again about shows already known, and a
    // miss could replace what was found.  The guide draws again once it's read (changed).
    if (!ready) return null;
    var ct = clean(name), y = year ? String(year).slice(0, 4) : ct.y;
    // A name in another script has no letters norm() keeps: all of them would share one answer.
    if (!ct.t || !norm(ct.t)) return null;
    cc = /^[A-Z]{2}$/.test(cc || '') ? cc : '';
    var k = keyOf(ct.t, y) + (cc ? '|' + cc : ''), hit = shows[k];
    // Known in another language: asked again by its id, so it stays the same show.
    if (hit && hit.m && (old(hit.m) || oldLogo(hit.m)) && Media.movieById && !queued[k] && later.length < LATER) { queued[k] = 1; later.push({ k: k, redo: hit.m.id, l: lang(), st: hit.s }); pump(); }
    // A match kept before shows kept their logo art (Up next shows it): used as it is, and asked again in the
    // background for the logo.
    if (hit && hit.m && hit.m.logo === undefined && !queued[k] && later.length < LATER) { queued[k] = 1; later.push({ k: k, t: ct.t, y: y, st: hit.s || strength || 'weak', cc: cc }); pump(); }
    if (hit && (hit.m || hit.s === 'strong' || strength !== 'strong')) return hit.m || null;
    var job = { k: k, t: ct.t, y: y, st: strength || 'weak', cc: cc };
    if (!bg) want(job);
    else if (!queued[k] && later.length < LATER) { queued[k] = 1; later.push(job); pump(); }
    return null;
  }
  // An episode of a show ('S2 E5', or season and number): { t, plot, still, air }, or null.
  function episode(sh, se, num) {
    if (!sh || !sh.id || !on()) return null;
    var s = se, n = num;
    if (typeof se === 'string') { var m = /S(\d+)\s*E(\d+)/i.exec(se); if (!m) return null; s = +m[1]; n = +m[2]; }
    if (!(s >= 0) || !(n >= 1)) return null;
    if (!ready) return null;
    var k = sh.id + ':' + s, hit = seasons[k];
    if (!hit || old(hit)) want({ k: k, id: sh.id, season: s, l: lang() });
    return hit && hit.eps[n] || null;
  }

  /* ---------- the guide ---------- */
  // Not a series: news, sport, live and paid programming, a game (My teams, event channels), a movie.
  /* From a real guide's titles (a US provider, 6,900 of them): "Live" inside a name is often a show ("Jimmy
     Kimmel Live!", "Saturday Night Live", "Live with Kelly and Mark"), so only "Live:" in front marks a broadcast;
     guides without categories leave sport unmarked ("College Football", "NWSL Soccer"), so sport is told by its
     words; team channels list "Next game: …"; and a bare "Movie" is a placeholder. */
  var NOT = /\b(news\d*|noticias|noticiero|nouvelles|nachrichten|notizie|telediario|informacyjn\w*|wiadomo\S*|weather|paid program(?:ming)?|infomercial|sign.?off|off.?air|to be announced|tba|highlights|pregame|postgame|worship|football|f[uú]tbol|soccer|basketball|baseball|hockey|nfl|nba|wnba|nhl|mlb|mls|ncaa[bfmw]?|nascar|ufc|boxing|golf|tennis|tenis|racing|formula 1|grand prix|kickoff|premier league|champions league|europa league|la liga|bundesliga|serie a|ligue 1|cricket|rugby|curling|pickleball|rodeo|mma|bellator|pfl|pbr|fight cards?|full fights?|super league|pi[lł]ka no[zż]na)\b|\b(?:college|nfl|nba|race|game ?day|sports?) countdown\b|^\s*countdown\b|^\s*(?:live|en vivo|en directo)\s*[:!\-]|^\s*next game\s*:|^\s*live at\b|^\s*(?:movie|film|cin[eé]ma|programming|live|en vivo)\s*!?\s*$/i;
  // News programmes without "news" in the name (views.js KIND_NEWS_SHOWS, the same list): not looked up as series.
  var NEWS_SHOWS = /^\s*(good morning\b|gma3?\b|cbs (saturday|sunday) morning|cbs mornings|today(\s+3rd hour)?\s*$|early today|first look\s*$|nightline|20\/20|dateline|48 hours|60 minutes|face the nation|meet the press|this week with|fox (&|and) friends|morning joe|way too early|squawk box|top story with|hallie jackson now|stay tuned now|livenow from fox|the 11th hour|the last word with|the briefing with|the world today|business today|investigatetv\+|public affairs|world news tonight|nbc nightly)/i;
  // A fight on a boxing or MMA channel: "Benn vs. Dobson (2024)", "Canelo vs. Mbilli (2026)".
  var BOUT = /^[^\s:]+(?:\s+[^\s:]+)?\s+vs?\.?\s+[^\s:]+(?:\s+[^\s:]+)?\s+\((?:19|20)\d\d\)$/i;
  /* How many different stories the channel's guide gives a programme of this name (the first words of each
     description).  Kept per guide list. */
  var storyCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function varied(c, name) {
    var list = null;
    try { list = typeof Epg !== 'undefined' && Epg.request ? Epg.request(c) : null; } catch (e) {}
    if (!list || !list.length) return 0;
    var by = storyCache && storyCache.get(list);
    if (!by) {
      by = {};
      for (var i = 0; i < list.length; i++) {
        var q = list[i], d = String(q.d || '').replace(/\s+/g, ' ').trim().slice(0, 40).toLowerCase();
        if (!d) continue;
        var k = norm(clean(q.t).t), o = by[k] || (by[k] = {});
        o[d] = 1;
      }
      Object.keys(by).forEach(function (k) { by[k] = Object.keys(by[k]).length; });
      if (storyCache) storyCache.set(list, by);
    }
    return by[norm(name)] || 0;
  }
  function strength(c, p) {
    if (!p || !p.t || p.up || p.ended || p.mv) return '';
    if (p.k === 'n' || p.k === 's' || p.k === 'm') return '';
    if (typeof Movies !== 'undefined' && Movies.of && Movies.of(c, p)) return '';
    if (typeof Events !== 'undefined' && Events.of && Events.of(c)) return '';
    var ct = clean(p.t);
    if (!ct.t || norm(ct.t) === norm(c.n)) return '';
    // News and sport are left alone even with a season and episode: guides number those too ("Today", "S74 E210").
    if (NOT.test(ct.t) || NEWS_SHOWS.test(ct.t)) return '';
    if (p.ep || EPIN.test(String(p.t).replace(SUP, ' '))) return 'strong';     // the guide gave a season or episode, in its own field or the name
    if (BOUT.test(ct.t + (ct.y ? ' (' + ct.y + ')' : ''))) return '';
    // Longer: most likely a movie (from a real guide: Godzilla, Serendipity), not a show.  Unless the channel airs
    // it again and again with a different story each time: a series in long slots (Midsomer Murders, Columbo,
    // Married at First Sight, Mystery Science Theater 3000, all over 90 minutes with the ads).
    if (p.e - p.s > 75 * 60000 && varied(c, ct.t) < 3) return '';
    if (typeof Teams !== 'undefined' && Teams.isGame && Teams.isGame(ct.t, c.n)) return '';
    return 'weak';
  }
  // The show a guide programme is: its details, or null (asked for when it might be one).
  function of(c, p) {
    if (!on()) return null;
    var st = strength(c, p);
    return st ? show(p.t, '', st, countryOf(c)) : null;
  }
  /* What is already known of a guide programme's show, without asking TMDB (the phone's guide: a page of 60
     channels shouldn't send a lookup for each, nor work out each channel's stories).  null when not known. */
  // A guide programme the phone app lists: its show if known, else asked for in the background.
  function soon(c, p) {
    var k = known(c, p);
    if (k || !on()) return k;
    var st = strength(c, p);
    return st ? show(p.t, '', st, countryOf(c), true) : null;
  }
  function known(c, p) {
    if (!on() || !ready || !p || !p.t || p.mv || p.k === 'n' || p.k === 's' || p.k === 'm') return null;
    var ct = clean(p.t);
    if (!ct.t || !norm(ct.t)) return null;
    var cc = countryOf(c), base = keyOf(ct.t, ct.y), hit = (cc && shows[base + '|' + cc]) || shows[base];
    return hit && hit.m || null;
  }
  /* The channel's country ('US', 'GB'), as the public guides read it (its group's country, a "US |" before its
     name, its guide id's ending): of two shows of one name, TMDB's answer is that country's. */
  var ccCtx = null, ccData = null;
  function countryOf(c) {
    try {
      if (typeof PubEpg === 'undefined' || typeof Tidy === 'undefined' || typeof Library === 'undefined' || !c || !c.k) return '';
      if (ccData !== Library.data) { ccData = Library.data; ccCtx = Tidy.make(ccData); }
      return PubEpg.code(PubEpg.countryOf(ccCtx, c) || '');
    } catch (e) { return ''; }
  }

  function onChange(f) { listeners.push(f); }
  function poke() { paused = 0; changed(); }
  // Forget every answer (the tests start from nothing; a different token or language could use it too).
  function reset() { shows = {}; seasons = {}; loaded = Promise.resolve(); ready = true; queue = []; queued = {}; if (Store.bigSet) Store.bigSet(KEY, {}); changed(); }
  return { on: on, of: of, known: known, soon: soon, show: show, episode: episode, clean: clean, strength: strength, onChange: onChange, poke: poke, reset: reset,
    get pending() { return queue.length + later.length + (busy ? 1 : 0); } };
})();
