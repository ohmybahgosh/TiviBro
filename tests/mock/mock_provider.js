/* Mock Xtream Codes provider for demos, screenshots and end-to-end tests.
     node tests/mock/mock_provider.js            listens on http://127.0.0.1:8077
     login: any username and password (use demo / demo)
   Every channel, show and film here is made up.  Logos and posters are drawn as SVG on the fly.
   Streams come from tests/mock/media (bash scripts/demo/make-media.sh); without them, playback
   simply fails while everything else works. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), url = require('url');
const PORT = +process.env.MOCK_PORT || 8077;
const MEDIA = path.join(__dirname, 'media');
const CLIP_SECONDS = +process.env.DEMO_SECONDS || 120;   // length of the clips make-media.sh writes

/* ---------- catalogue ---------- */
// [category name, media clip, channel names, archive days or 0]
const LIVE = [
  ['US | News', 'news', ['Nova News 24 FHD', 'Nova News 24 HD', 'Nova News 24 SD', 'Metro Report HD', 'Global Desk FHD', 'Capitol Wire HD', 'Daybreak News HD', 'Weather Now HD', 'Market Pulse FHD', 'Civic Channel'], 3],
  ['US | Sports', 'sports', ['Summit Sports 1 FHD', 'Summit Sports 2 FHD', 'Arena Live HD', 'Fastbreak TV HD', 'Goal Line FHD', 'Racing Hub HD', 'Fight Night Network', 'Golf Green TV HD'], 2],
  ['US | Movies', 'movies', ['CineVault FHD', 'Starlight Movies HD', 'Retro Reels', 'Thrill Zone HD', 'Chuckle Channel HD', 'Indie Screen', 'Action Max FHD', 'Classic Cinema Club'], 0],
  ['US | Entertainment', 'ent', ['Prime Plaza HD', 'Home & Garden Plus', 'Kitchen Stars HD', 'Travel Trails FHD', 'Drama One HD', 'Reality Rush', 'Quiz Arena'], 7],
  ['US | Kids', 'kids', ['Tiny Town', 'Doodle TV HD', 'Cartoon Cove', 'Little Explorers', 'Toon Express HD'], 0],
  ['US | Documentary', 'docs', ['Planet Pulse FHD', 'Deep Blue Docs HD', 'History Vault', 'Science Spark HD', 'Wild Frontier FHD'], 3],
  ['US | Music', 'music', ['Neon Hits', 'Beat Lounge HD', 'Country Roads TV', 'Jazz Corner', 'Retro Radio TV'], 0],
  ['US | Local', 'local', ['Lakeside 7 (East)', 'River City 4', 'Valley 12 HD', 'Northshore 2'], 1],
  ['UK | News', 'intl', ['UK: Albion News HD', 'UK: Thames Today'], 0],
  ['UK | Sport', 'intl', ['UK: Pitchside 1', 'UK: Pitchside 2'], 0],
  ['FR | Cinéma', 'intl', ['FR: Cinéma Lumière', 'FR: Ciné Nuit HD'], 0],
  ['DE | Sport', 'intl', ['DE: Sport Nord', 'DE: Sport Süd HD'], 0],
  ['PPV EVENTS', 'ppv', ['PPV Event 1', 'PPV Event 2', 'PPV Event 3'], 0],
  ['US | Spanish', 'intl', [], 0]
];
const SHOWS = {
  news: [['Morning Briefing', 'The day\'s top stories, weather and traffic in one quick hour.'], ['World Tonight', 'A calm look at the biggest stories from around the globe.'], ['Business Hour', 'Markets, money and the companies making headlines.'], ['The Debate Room', 'Two sides, one table, and a moderator who keeps time.'], ['Weekend Wrap', 'Everything you missed this week, explained.'], ['Weather Watch', 'Forecasts for the week ahead, region by region.']],
  sports: [['Matchday Live', 'Full coverage of today\'s big game, with pre-game and post-game analysis.'], ['Highlights Hour', 'Every goal, dunk and buzzer-beater from the past 24 hours.'], ['Inside the Locker Room', 'Players and coaches, unfiltered.'], ['Fantasy Focus', 'Start, sit and sleeper picks for this week.'], ['Classic Rematch', 'A legendary game from the archive, fully restored.'], ['Racing Weekend', 'Qualifying and the main event, lap by lap.']],
  movies: [['The Lighthouse Keeper', 'A storm traps a stranger on a remote island with a keeper hiding a secret.  As the sea rises and the radio goes quiet, the two of them have three nights to mend the old lamp before the supply boat sails past in the dark.'], ['Midnight Express Lane', 'A delivery driver gets one wrong package and one very long night.'], ['Paper Planes', 'Two old friends retrace a cross-country trip they took as kids.'], ['Iron Orchard', 'A family farm faces its toughest harvest.'], ['The Last Matinee', 'An old cinema\'s final screening brings the whole town together.'], ['Signal Lost', 'A space crew wakes up to silence from mission control.']],
  ent: [['Kitchen Showdown', 'Four home cooks, three rounds, one golden spatula.'], ['Dream Renovation', 'A tired house gets a top-to-bottom makeover.'], ['Road Trip Diaries', 'Hidden gems on America\'s back roads.'], ['Quiz Night Live', 'Contestants race the clock for the jackpot.'], ['The Neighborhood', 'Drama, gossip and secrets on Maple Street.'], ['Late Show Tonight', 'Guests, games and music to end the day.']],
  kids: [['Bubble Buddies', 'Underwater friends solve a mystery at the coral reef.'], ['Rocket Rangers', 'A tiny crew explores a new planet every day.'], ['Doodle Club', 'Draw along and learn shapes and colours.'], ['Dino Days', 'A curious dinosaur learns about the world.'], ['Bedtime Stories', 'Gentle tales to wind down the day.']],
  docs: [['Ocean Giants', 'Following blue whales on their longest migration.'], ['Lost Cities', 'Archaeologists uncover a city buried for a thousand years.'], ['How It\'s Built', 'From raw steel to finished bridge in sixty minutes.'], ['Wild Seasons', 'One forest, four seasons, and the animals that live there.'], ['Inside the Volcano', 'Scientists venture to the edge of an active crater.']],
  music: [['Top 20 Countdown', 'This week\'s biggest songs, counted down.'], ['Unplugged Sessions', 'Acoustic sets from today\'s favourite artists.'], ['Throwback Mix', 'Non-stop hits from the 80s and 90s.'], ['Live at the Lounge', 'A full concert from an intimate venue.']],
  local: [['Lakeside Morning', 'Local news, weather and community events.'], ['High School Friday', 'Tonight\'s big local game.'], ['Town Hall Live', 'Your council, your questions.'], ['Evening Report', 'The stories that matter to your neighbourhood.']],
  intl: [['Evening News', 'Headlines from home and abroad.'], ['Match of the Week', 'Full replay of the weekend\'s top fixture.'], ['Film of the Night', 'A celebrated feature from the archive.'], ['Talk of the Town', 'Conversation, culture and comedy.']],
  ppv: [['Championship Night', 'The main card, live.'], ['Undercard', 'Rising stars before the main event.'], ['Pre-Show', 'Build-up, interviews and predictions.']]
};
const MOVIE_CATS = ['New releases', 'Action', 'Comedy', 'Family'];
const MOVIES = [
  ['The Lighthouse Keeper', 0, 2025, 7.8, 'Thriller'], ['Midnight Express Lane', 1, 2024, 7.1, 'Action'], ['Paper Planes', 2, 2025, 8.2, 'Comedy, Drama'],
  ['Iron Orchard', 0, 2023, 7.4, 'Drama'], ['The Last Matinee', 3, 2024, 8.0, 'Family'], ['Signal Lost', 0, 2025, 7.6, 'Sci-Fi'],
  ['Copper Canyon', 1, 2022, 6.9, 'Western'], ['Two Left Feet', 2, 2023, 7.0, 'Comedy'], ['The Kite Festival', 3, 2025, 7.7, 'Family'],
  ['Northern Lights', 0, 2024, 7.9, 'Romance'], ['Breakpoint', 1, 2025, 7.2, 'Action'], ['Grandpa\'s Garage', 3, 2023, 7.5, 'Family, Comedy']
];
// MOCK_BIG_VOD=40000: that many more movies (names like real libraries, a long plot-free row each), in
// the four categories, for memory checks with several big libraries (tests/soak/multi-big.js).
for (let i = 0, nb = +process.env.MOCK_BIG_VOD || 0; i < nb; i++) MOVIES.push(['Archive Feature ' + (i + 1) + ' ' + ['Returns', 'Rising', 'Forever', 'Unbound'][i % 4], i % 4, 1980 + i % 45, 5 + (i % 50) / 10, ['Drama', 'Action', 'Comedy', 'Family'][i % 4]]);
const SERIES = [
  ['Harbor Street', 2, 8.4, 'A small-town harbour and the families who keep it running.'],
  ['Kitchen Showdown', 3, 7.6, 'Home cooks compete for the golden spatula.'],
  ['Orbit', 2, 8.7, 'The first crew to live on the Moon, one season at a time.'],
  ['Case Files', 4, 8.1, 'Detectives reopen cold cases with new science.'],
  ['Rocket Rangers', 3, 7.9, 'Animated adventures for young explorers.'],
  ['Wild Seasons', 1, 8.9, 'One forest, four seasons.']
];
const PALETTE = ['#5B8CFF', '#33E1FF', '#8B5CF6', '#3DDC97', '#FF6A3D', '#FFB547', '#E5484D', '#14B8A6', '#FF4FA3', '#D6C440'];

let sid = 0;
const cats = [], streams = [];
LIVE.forEach(([cname, clip, names, arch], ci) => {
  cats.push({ category_id: String(ci + 1), category_name: cname, parent_id: 0 });
  names.forEach(n => {
    sid++;
    const base = n.replace(/^[A-Z]{2}: /, '').replace(/\s+(FHD|HD|SD)$/, '').replace(/\s*\(.*\)$/, '');
    const key = base.toLowerCase().replace(/[^a-z0-9]+/g, '.') + (cname.slice(0, 2) === 'US' ? '.us' : '.' + cname.slice(0, 2).toLowerCase());
    streams.push({ num: sid, name: (cname.slice(0, 2) === 'US' && !/PPV/.test(cname) ? 'US| ' : '') + n, stream_type: 'live', stream_id: sid, stream_icon: `http://127.0.0.1:${PORT}/logo/${sid}.svg`,
      epg_channel_id: sid % 9 === 0 ? '' : key, added: '1761000000', category_id: String(ci + 1), tv_archive: arch ? 1 : 0, tv_archive_duration: arch, clip, base, ci });
  });
});
function seeded(n) { let x = Math.sin(n) * 10000; return x - Math.floor(x); }
function schedule(ch) {
  const list = SHOWS[ch.clip] || SHOWS.ent, out = [], day = 86400000;
  let t = Math.floor((Date.now() - day) / 1800000) * 1800000, i = 0;
  const end = Date.now() + 2 * day;
  while (t < end) {
    const s = list[Math.floor(seeded(ch.stream_id * 31 + i) * list.length)], len = (1 + Math.floor(seeded(ch.stream_id * 7 + i) * 3)) * 30 * 60000;
    out.push({ s: t, e: t + len, t: s[0], d: s[1] }); t += len; i++;
  }
  return out;
}
// MOCK_CC=1: a "TEST | Captions" channel whose video carries CEA-608 closed captions (tests/soak/captions.js).
if (process.env.MOCK_CC) {
  const ci = cats.length;
  cats.push({ category_id: String(ci + 1), category_name: 'TEST | Captions', parent_id: 0 });
  streams.push({ num: 990, name: 'Caption Test', stream_type: 'live', stream_id: 990, stream_icon: '', epg_channel_id: '', added: '1761000000', category_id: String(ci + 1), tv_archive: 0, tv_archive_duration: 0, clip: 'cc', base: 'Caption Test', ci });
}
// MOCK_RADIO=1: a "TEST | Radio" group with a station that is sound only (tests/soak/radio.js).
if (process.env.MOCK_RADIO) {
  const ci = cats.length;
  cats.push({ category_id: String(ci + 1), category_name: 'TEST | Radio', parent_id: 0 });
  streams.push({ num: 980, name: 'Radio Test FM', stream_type: 'live', stream_id: 980, stream_icon: '', epg_channel_id: '', added: '1761000000', category_id: String(ci + 1), tv_archive: 0, tv_archive_duration: 0, clip: 'radio', base: 'Radio Test FM', ci });
}
// MOCK_CHAOS=1: a "TEST | Chaos" group of deliberately sloppy streams (tests/mock/chaos.js).
const CHAOS = process.env.MOCK_CHAOS ? require('./chaos') : null;
if (CHAOS) {
  const ci = cats.length;
  cats.push({ category_id: String(ci + 1), category_name: 'TEST | Chaos', parent_id: 0 });
  CHAOS.MODES.forEach(([id, name]) => streams.push({ num: id, name, stream_type: 'live', stream_id: id, stream_icon: '', epg_channel_id: '', added: '1761000000', category_id: String(ci + 1), tv_archive: 0, tv_archive_duration: 0, clip: 'news', base: name, ci }));
}
// MOCK_BIG=15000: a provider-sized playlist for speed tests (tests/soak/speed.js): that many extra
// channels in 25-channel groups named like real ones ("US | Sports 12"), MOCK_BIG_EPG of them
// (default 3000) with a guide, the rest without.  Logos are the same few SVGs, as real logos repeat.
const BIG = +process.env.MOCK_BIG || 0, BIG_EPG = process.env.MOCK_BIG_EPG != null ? +process.env.MOCK_BIG_EPG : 3000;
if (BIG) {
  const regions = ['US', 'UK', 'CA', 'DE', 'FR', 'ES', 'IT', 'NL', 'PT', 'AR', 'IN', 'AU'], kinds = ['News', 'Sports', 'Movies', 'Entertainment', 'Kids', 'Documentary', 'Music', 'Local'];
  const clips = { News: 'news', Sports: 'sports', Movies: 'movies', Entertainment: 'ent', Kids: 'kids', Documentary: 'docs', Music: 'music', Local: 'local' };
  const q = ['FHD', 'HD', 'SD', ''];
  for (let i = 0; i < BIG; i++) {
    const g = Math.floor(i / 25), r = regions[g % regions.length], k = kinds[Math.floor(g / regions.length) % kinds.length], n = Math.floor(g / (regions.length * kinds.length)) + 1;
    if (i % 25 === 0) cats.push({ category_id: String(1000 + g), category_name: r + ' | ' + k + ' ' + n, parent_id: 0 });
    const id = 100000 + i, base = r + ' ' + k + ' ' + (i % 25 + 1) + (n > 1 ? ' ' + String.fromCharCode(64 + n) : '');
    streams.push({ num: 1000 + i, name: r + ': ' + base + (q[i % 4] ? ' ' + q[i % 4] : ''), stream_type: 'live', stream_id: id, stream_icon: `http://127.0.0.1:${PORT}/logo/${1 + i % 60}.svg`,
      epg_channel_id: i < BIG_EPG ? 'big.' + i : '', added: '1761000000', category_id: String(1000 + g), tv_archive: i % 5 === 0 ? 1 : 0, tv_archive_duration: i % 5 === 0 ? 3 : 0, clip: clips[k], base, ci: g });
  }
}
// MOCK_EVENTS=1: event channels that carry the matchup and time in their names, the way league
// passes and pay-per-view are listed (see app/js/events.js), with times around now in US Eastern.
if (process.env.MOCK_EVENTS) {
  const et = (ms, o) => new Date(ms).toLocaleString('en-US', Object.assign({ timeZone: 'America/New_York' }, o));
  const md = ms => et(ms, { month: 'short', day: 'numeric' }), hm = ms => et(ms, { hour: 'numeric', minute: '2-digit' });
  const base = Math.floor(Date.now() / 1800000) * 1800000, H = 3600000;
  const EV = [
    ['Pay-Per-View Events', [
      [-1, t => `PPV 01 | UFC | Prelims | ${et(t, { weekday: 'short' })} ${md(t)} ${hm(t)} ET`],
      [1, t => `PPV 02 | UFC | Main Card: Rivera v Okafor | ${et(t, { weekday: 'short' })} ${md(t)} ${hm(t)} ET`],
      [26, t => `PPV 03 | BOXING | Hart v Mendez | ${et(t, { weekday: 'short' })} ${md(t)} ${hm(t)} ET`],
      [3, t => `PPV 04 | WWE Saturday Showdown @ ${hm(t)} EDT`]]],
    ['NCAA Basketball', [
      [-0.5, t => `NCAAB 001 | NORTH RIVER @ LAKESIDE STATE (M) | ${et(t, { month: 'numeric', day: 'numeric' }).replace('/', '.')} ${hm(t)} | ESPN+`],
      [2, t => `NCAAB 002 | PINE VALLEY @ EASTPORT (W) | ${et(t, { month: 'numeric', day: 'numeric' }).replace('/', '.')} ${hm(t)} | ESPN+`],
      [5, t => `NCAAB 003 | COASTAL TECH @ MIDLAND (M) | ${et(t, { month: 'numeric', day: 'numeric' }).replace('/', '.')} ${hm(t)} | ESPN+`]]],
    ['NFL Sunday Pass', [
      [4, t => `NFL 1 | ${md(t)} ${hm(t)} | Harbor City Gulls @ Ridgeback Rams`],
      [7, t => `NFL 2 | ${md(t)} ${hm(t)} | Prairie Bison @ Coastline Pilots`],
      [-30, t => `NFL 3 | ${md(t)} ${hm(t)} | Desert Hawks @ Summit Miners`]]]
  ];
  // MOCK_TEAMS=1 as well: team channels and league pass games, for My teams (app/js/teams.js).  These use real teams,
  // since My teams matches real ones: never turn it on for store screenshots or anything public.
  if (process.env.MOCK_TEAMS) EV.push(['NHL PASS 1', [
    // The Jets' next game: another opponent, since the same two teams within 12 hours are one game (teams.js).
    [1, t => `NHL 1 | ${md(t)} ${hm(t)} | Anaheim Ducks Winnipeg Jets`],
    [-1, t => `USA NHL 02: WPG VS CAR (TVAS Feed ) @ ${hm(t).toLowerCase()}`],
    [2, t => `NHL 3 | ${md(t)} ${hm(t)} | Boston Bruins Detroit Red Wings`]]]);
  // College football the way a real provider lists it (full names, no "vs"), and a basketball game of the
  // same school, which a football fan's My teams leaves out.
  if (process.env.MOCK_TEAMS) EV.push(['⬬ NCAA Football', [
    [1.5, t => `NCAAF 1 | ${md(t)} ${hm(t)} | SMU Mustangs Virginia Tech Hokies`],
    [3, t => `NCAAF 2 | ${md(t)} ${hm(t)} | Ohio State Buckeyes Michigan Wolverines`]]],
  ['⬬ NCAA Basketball', [[2.5, t => `NCAAB 9 | ${md(t)} ${hm(t)} | Michigan Wolverines Duke Blue Devils`]]]);
  // East and West feeds, and local stations by city (Smart clean-up).
  const usEnt = streams.filter(x => /^US\| /.test(x.name)).slice(0, 6);
  const CITIES = [['DETROIT', 'MI'], ['LANSING', 'MI'], ['CHICAGO', 'IL'], ['BOSTON', 'MA'], ['DENVER', 'CO'], ['SEATTLE', 'WA'], ['AUSTIN', 'TX'], ['TAMPA', 'FL']];
  const call = (n, i) => (i % 2 ? 'K' : 'W') + n.slice(0, 1) + 'X' + String.fromCharCode(65 + i);
  const extra = [
    ['US | Entertainment WEST', usEnt.map(x => () => x.name + ' (WEST)')],
    ['ABC Locals', CITIES.map(([c], i) => () => `ABC | ${c} | ${call('A', i)}`)],
    ['CBS Locals', CITIES.slice(0, 6).map(([c], i) => () => `CBS | ${c} | ${call('C', i)}`)],
    ['NBC Locals', CITIES.slice(1, 8).map(([c], i) => () => `NBC | ${c} | ${call('N', i)}`)],
    ['PBS Locals', CITIES.map(([c, st], i) => () => `PBS | ${st} - ${c} (${call('P', i)})`)]
  ];
  if (process.env.MOCK_TEAMS) extra.push(['⛸ NHL TEAMS', ['ANAHEIM DUCKS', 'CAROLINA HURRICANES', 'DETROIT RED WINGS', 'WINNIPEG JETS'].map(n => () => 'NHL | ' + n)],
    ['⬬ NFL TEAMS', ['DETROIT LIONS', 'MINNESOTA VIKINGS'].map(n => () => 'NFL | ' + n)]);
  extra.forEach(([cname, list]) => {
    const ci = cats.length;
    cats.push({ category_id: String(ci + 1), category_name: cname, parent_id: 0 });
    list.forEach((f, i) => { const id = 210000 + ci * 20 + i; streams.push({ num: id, name: f(), stream_type: 'live', stream_id: id, stream_icon: '', epg_channel_id: '', added: '1761000000', category_id: String(ci + 1), tv_archive: 0, tv_archive_duration: 0, clip: 'local', base: cname, ci }); });
  });
  EV.forEach(([cname, list]) => {
    const ci = cats.length;
    cats.push({ category_id: String(ci + 1), category_name: cname, parent_id: 0 });
    list.forEach(([h, f], i) => { const id = 200000 + ci * 10 + i; streams.push({ num: id, name: f(base + h * H), stream_type: 'live', stream_id: id, stream_icon: '', epg_channel_id: '', added: '1761000000', category_id: String(ci + 1), tv_archive: 0, tv_archive_duration: 0, clip: 'sports', base: cname, ci }); });
  });
}
const sched = new Map(streams.filter(s => s.stream_id < 100000 || s.epg_channel_id).map(s => [s.stream_id, schedule(s)]));

/* MOCK_ALPINE=1: a current race, its replay on a different channel, and a future broadcast. The test calendar
   uses the start times in the same venue zone, so midnight and summer time don't desync the guide and feed. */
function alpineSchedule() {
  const minute = 60000, day = 1440 * minute, now = Math.floor(Date.now() / minute) * minute;
  const on = { s: now - 15 * minute, e: now + 45 * minute, t: 'Ski alpin: Abfahrt Herren – Kitzbühel', d: 'World Cup downhill from Kitzbühel.' };
  const replay = { ...on, t: on.t + ' – Wiederholung' };
  const next = { s: now + 26 * 60 * minute, e: now + 27 * 60 * minute, t: 'Ski alpin: Slalom Herren – Schladming', d: 'World Cup slalom from Schladming.' };
  function replace(name, programmes) {
    const id = streams.find(s => s.name === name).stream_id;
    const other = sched.get(id).filter(p => !programmes.some(x => p.s < x.e && p.e > x.s));
    sched.set(id, other.concat(programmes).sort((a, b) => a.s - b.s));
  }
  replace('US| Summit Sports 1 FHD', [on, next]);
  replace('US| Summit Sports 2 FHD', [replay]);
  const zone = 'Europe/Vienna', fmt = new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
  function race(id, when, place, discipline, gender) {
    const [m, d, y] = fmt.format(when).split('/');
    return { id, date: `${y}-${m}-${d}`, place, eventPlace: place, zone, discipline, gender };
  }
  return { races: [race('601', on.s, 'Kitzbühel', 'DH', 'M'), race('602', next.s, 'Schladming', 'SL', 'M'),
    race('603', now + 3 * day, "Cortina d'Ampezzo", 'SG', 'W')], on: on.s, next: next.s, end: next.e };
}
const alpine = process.env.MOCK_ALPINE ? alpineSchedule() : null;

/* ---------- artwork ---------- */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function logo(ch) {
  const col = PALETTE[ch.ci % PALETTE.length], words = ch.base.split(/\s+/), num = (ch.base.match(/\d+$/) || [''])[0];
  const mark = num || words.map(w => w[0]).join('').slice(0, 3).toUpperCase();
  const label = words.filter(w => !/^\d+$/.test(w)).slice(0, 2).join(' ').toUpperCase();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 140"><rect x="6" y="18" width="104" height="104" rx="26" fill="${col}"/>` +
    `<text x="58" y="${num ? 88 : 84}" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="${mark.length > 2 ? 36 : 48}" fill="#0b0e1a">${esc(mark)}</text>` +
    `<text x="122" y="64" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="${label.length > 9 ? 22 : 28}" fill="#ffffff">${esc(label.split(' ')[0] || '')}</text>` +
    `<text x="122" y="94" font-family="Inter,Arial,sans-serif" font-weight="600" font-size="${label.length > 9 ? 20 : 24}" fill="${col}">${esc(label.split(' ')[1] || '')}</text></svg>`;
}
function poster(title, i) {
  const a = PALETTE[i % PALETTE.length], b = PALETTE[(i + 3) % PALETTE.length], words = title.toUpperCase().split(' ');
  const lines = []; let cur = '';
  words.forEach(w => { if ((cur + ' ' + w).trim().length > 11) { lines.push(cur.trim()); cur = w; } else cur += ' ' + w; }); lines.push(cur.trim());
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 450"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="#0b0e1a"/></linearGradient>` +
    `<radialGradient id="r" cx="0.7" cy="0.3" r="0.6"><stop offset="0" stop-color="${b}" stop-opacity=".7"/><stop offset="1" stop-color="${b}" stop-opacity="0"/></radialGradient></defs>` +
    `<rect width="300" height="450" fill="url(#g)"/><rect width="300" height="450" fill="url(#r)"/><circle cx="210" cy="150" r="70" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="10"/>` +
    lines.map((l, k) => `<text x="24" y="${330 + k * 40 - (lines.length - 1) * 20}" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="34" fill="#fff">${esc(l)}</text>`).join('') +
    `<text x="24" y="420" font-family="Inter,Arial,sans-serif" font-weight="600" font-size="16" fill="#fff" fill-opacity=".7">A TIVIBRO DEMO TITLE</text></svg>`;
}

let lastReport = null, lastFollowup = null;
const mockIssues = {}, statusAsked = [], osAsked = [];
/* ---------- XMLTV ---------- */
const xd = t => { const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}00 +0000`; };
function xmltv() {
  let o = '<?xml version="1.0" encoding="UTF-8"?>\n<tv generator-info-name="TiviBro mock">\n';
  const seen = new Set();
  streams.forEach(s => { if (s.epg_channel_id && !seen.has(s.epg_channel_id)) { seen.add(s.epg_channel_id); o += `<channel id="${esc(s.epg_channel_id)}"><display-name>${esc(s.base)}</display-name><icon src="${esc(s.stream_icon)}"/></channel>\n`; } });
  // Guide-only channels so matching has something to find for the channels without an id.
  streams.filter(s => !s.epg_channel_id && sched.has(s.stream_id)).forEach(s => o += `<channel id="${esc(s.base.replace(/\W+/g, ''))}.guide"><display-name>${esc(s.base)}</display-name></channel>\n`);
  const done = new Set();
  streams.forEach(s => {
    if (!sched.has(s.stream_id)) return;
    const id = s.epg_channel_id || s.base.replace(/\W+/g, '') + '.guide';
    if (done.has(id)) return; done.add(id);
    // What a real guide says about its programmes: a category by kind of channel, and for the
    // entertainment channels an episode number with every third one new (the guide's colours and badges).
    const CAT = { news: 'News', sports: 'Sports', movies: 'Movie', kids: 'Children', docs: 'Documentary', ent: 'Series' };
    sched.get(s.stream_id).forEach((p, i) => o += `<programme start="${xd(p.s)}" stop="${xd(p.e)}" channel="${esc(id)}"><title>${esc(p.t)}</title><desc>${esc(p.d)}</desc>` +
      (CAT[s.clip] ? `<category lang="en">${CAT[s.clip]}</category>` : '') +
      (s.clip === 'ent' ? `<episode-num system="onscreen">S${1 + (i >> 3)}E${1 + (i % 8)}</episode-num>` + (i % 3 === 0 ? '<new />' : '') : '') + '</programme>\n');
  });
  return o + '</tv>\n';
}

/* ---------- public guides (pubepg.js), in the two projects' styles ---------- */
// epg.pw: numeric ids, call-sign names.  iptv-epg.org: "US - " names and a decoy from another service.
function pubGuide(kind) {
  const loc = streams.filter(s => s.clip === 'local' && !/WEST/.test(s.name)), now = Date.now(), H = 3600e3, t0 = now - now % H - 2 * H;
  let o = '<?xml version="1.0" encoding="UTF-8"?>\n<tv generator-info-name="mock ' + kind + '">\n', progs = '', n = 0;
  loc.forEach((s, i) => {
    const call = (/\b([KW][A-Z]{3})\b/.exec(s.name) || [])[1], net = s.name.split(' |')[0].split(' ')[0];
    if (!call || (kind === 'epgpw') !== (i % 2 === 0)) return;           // half each, so both are needed
    const id = kind === 'epgpw' ? String(464000 + i) : net + call + '.us';
    if (kind === 'iptvepg' && n === 0) {
      o += `<channel id="decoy.pluto"><display-name>PLUTO - ${esc(net + ' ' + call)}</display-name></channel>\n`;
      progs += `<programme start="${xd(t0)}" stop="${xd(t0 + 30 * H)}" channel="decoy.pluto"><title>WRONG MATCH</title></programme>\n`;
    }
    o += `<channel id="${esc(id)}"><display-name>${esc(kind === 'epgpw' ? call + '-DT' : 'US - ' + net + ' ' + call + ' Somewhere')}</display-name><icon src=""/></channel>\n`;
    for (let h = 0; h < 30; h++) progs += `<programme start="${xd(t0 + h * H)}" stop="${xd(t0 + (h + 1) * H)}" channel="${esc(id)}"><title>${esc(call + ' Public ' + (h % 3 ? 'Local News' : 'Late Movie'))}</title><desc>From the ${kind} public guide.</desc></programme>\n`;
    n++;
  });
  return o + progs + '</tv>\n';
}

/* ---------- sports guides (pubepg.js SPORTS), in EPGTalk's and epgshare01's styles ----------
   Six days for two of the sports channels (the provider's guide has two), schedulesdirect-style ids and
   "<name> HD" names; epgshare01 another channel for three days; the team guide one team. */
function sportsGuide(kind) {
  const H = 3600e3, t0 = Date.now() - Date.now() % H - 6 * H;
  // [id, name, days, the mock channel whose schedule it agrees with (the provider's programmes, then more)]
  const chans = kind === 'epgtalkus' ? [['I610.58321.schedulesdirect.org', 'Summit Sports 1 HD', 6, 'Summit Sports 1'], ['I611.89535.schedulesdirect.org', 'Arena Live', 6, 'Arena Live'], ['I1.news.schedulesdirect.org', 'Some Other Network', 6],
    ['I612.40001.schedulesdirect.org', 'Goal Line HD', 6]]                      // six days, but another channel's programmes
    : kind === 'epgshare' ? [['Fastbreak.TV.HD.us2', 'Fastbreak TV HD', 3, 'Fastbreak TV']] : [['DetroitRedWings.nhl', 'NHL - Detroit Red Wings', 7]];
  let o = '<?xml version="1.0" encoding="UTF-8"?>\n<tv generator-info-name="mock ' + kind + '">\n', progs = '';
  chans.forEach(([id, name, days, same]) => {
    o += `<channel id="${esc(id)}"><display-name>${esc(name)}</display-name></channel>\n`;
    const st = same && streams.find((x) => x.base === same), mine = st && sched.get(st.stream_id);
    let from = t0;
    if (mine) mine.forEach((p) => { if (p.e > t0) { progs += `<programme start="${xd(p.s)}" stop="${xd(p.e)}" channel="${esc(id)}"><title>${esc(p.t)}</title><desc>From the ${kind} sports guide.</desc><category lang="en">Sports</category></programme>\n`; from = p.e; } });
    for (let h = 0; t0 + h * H < t0 + days * 24 * H; h += 2) if (t0 + h * H >= from) progs += `<programme start="${xd(t0 + h * H)}" stop="${xd(t0 + (h + 2) * H)}" channel="${esc(id)}"><title>${esc('Sports guide ' + kind + ' ' + h)}</title><desc>From the ${kind} sports guide.</desc><category lang="en">Sports</category></programme>\n`;
  });
  return o + progs + '</tv>\n';
}

/* ---------- server ---------- */
function send(res, code, body, type) { res.writeHead(code, { 'Content-Type': type || 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); }
// MOCK_ONE_REQUEST=1: an account allowed one connection at a time.  A stream request while another
// is still open gets 503 (that request only; the open one carries on), like a strict provider.
const ONE_REQUEST = !!process.env.MOCK_ONE_REQUEST;
let streaming = 0;
function stream(res, req, file, type) {
  const f = path.join(MEDIA, file);
  if (!fs.existsSync(f)) return send(res, 404, 'no demo media (run scripts/demo/make-media.sh)', 'text/plain');
  if (ONE_REQUEST) {
    if (streaming) return send(res, 503, 'one connection at a time', 'text/plain');
    streaming++;
    res.on('close', () => { streaming--; });
  }
  const size = fs.statSync(f).size, range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
  if (range) {
    const a = +range[1], b = range[2] ? +range[2] : size - 1;
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${a}-${b}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': b - a + 1, 'Access-Control-Allow-Origin': '*' });
    return fs.createReadStream(f, { start: a, end: b }).pipe(res);
  }
  if (type === 'video/mp2t') return live(res, f, size);
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' });
  fs.createReadStream(f).pipe(res);
}
// Live channels arrive at about real-time speed (a few seconds' head start, then paced), like a
// real provider.  Sending the whole file at once would make players think the stream ended.
function live(res, f, size) {
  const rate = size / CLIP_SECONDS, t0 = Date.now(), head = rate * 4;
  res.writeHead(200, { 'Content-Type': 'video/mp2t', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
  const rs = fs.createReadStream(f, { highWaterMark: 64 * 1024 });
  let sent = 0, timer = null;
  rs.on('data', chunk => {
    sent += chunk.length; res.write(chunk);
    const ahead = sent - head - rate * (Date.now() - t0) / 1000;
    if (ahead > 0) { rs.pause(); timer = setTimeout(() => rs.resume(), 1000 * ahead / rate); }
  });
  rs.on('end', () => res.end());
  res.on('close', () => { clearTimeout(timer); rs.destroy(); });
}
let xmlCache = null;           // the big guide is built once (tens of MB)
const b64 = s => Buffer.from(s, 'utf8').toString('base64');
const server = http.createServer((req, res) => {
  const u = url.parse(req.url, true), p = u.pathname, q = u.query;
  if (p === '/player_api.php') {
    const a = q.action || '';
    if (!a) return send(res, 200, { user_info: { username: q.username, auth: 1, status: 'Active', exp_date: String(Math.floor(Date.now() / 1000) + 300 * 86400), max_connections: '2', active_cons: '0', allowed_output_formats: ['ts', 'm3u8'] },
      server_info: { url: '127.0.0.1', port: String(PORT), server_protocol: 'http', timezone: process.env.MOCK_EVENTS ? 'America/New_York' : 'UTC', timestamp_now: Math.floor(Date.now() / 1000) } });
    if (a === 'get_live_categories') return send(res, 200, cats);
    if (a === 'get_live_streams') return send(res, 200, streams.map(({ clip, base, ci, ...s }) => s));
    if (a === 'get_short_epg') {
      const now = Date.now(), list = (sched.get(+q.stream_id) || []).filter(x => x.e > now).slice(0, +q.limit || 6);
      return send(res, 200, { epg_listings: list.map(x => ({ title: b64(x.t), description: b64(x.d), start_timestamp: String(x.s / 1000), stop_timestamp: String(x.e / 1000) })) });
    }
    // A channel's whole schedule, past included, the recorded ones marked (catch-up when the guide has no past: issue #260).
    if (a === 'get_simple_data_table') {
      const now = Date.now(), st = streams.find(x => x.stream_id === +q.stream_id), list = sched.get(+q.stream_id) || [];
      return send(res, 200, { epg_listings: list.map(x => ({ title: b64(x.t), description: b64(x.d), start_timestamp: String(x.s / 1000), stop_timestamp: String(x.e / 1000),
        now_playing: x.s <= now && x.e > now ? 1 : 0, has_archive: st && st.tv_archive && x.e < now ? 1 : 0 })) });
    }
    if (a === 'get_vod_categories') return send(res, 200, MOVIE_CATS.map((n, i) => ({ category_id: String(100 + i), category_name: n })));
    /* MOCK_CUT_VOD: the whole movie list is cut off (the connection closed with no answer), one category answers
       (issue #485's provider). */
    if (a === 'get_vod_streams' && process.env.MOCK_CUT_VOD && q.category_id == null) return req.socket.destroy();
    if (a === 'get_vod_streams') return send(res, 200, MOVIES.map((m, i) => ({ num: i + 1, name: m[0], stream_id: 5000 + i, stream_icon: `http://127.0.0.1:${PORT}/poster/m${i}.svg`, rating: String(m[3]), category_id: String(100 + m[1]), container_extension: 'mp4', added: String(1761000000 - i * 86400) })).filter(x => q.category_id == null || x.category_id === String(q.category_id)));
    if (a === 'get_vod_info') { const i = +q.vod_id - 5000, m = MOVIES[i] || MOVIES[0]; return send(res, 200, { info: { plot: (SHOWS.movies[i % SHOWS.movies.length] || ['', ''])[1], genre: m[4], cast: 'Alex Rivera, Jordan Lee, Sam Okafor', director: 'Morgan Hale', duration: '01:52:00', releasedate: m[2] + '-05-01', movie_image: `http://127.0.0.1:${PORT}/poster/m${i}.svg`, youtube_trailer: 'aBcDeFgHiJk' }, movie_data: { stream_id: 5000 + i, container_extension: 'mp4' } }); }
    if (a === 'get_series_categories') return send(res, 200, [{ category_id: '200', category_name: 'Drama' }, { category_id: '201', category_name: 'Reality' }, { category_id: '202', category_name: 'Kids' }]);
    if (a === 'get_series') return send(res, 200, SERIES.map((s, i) => ({ num: i + 1, name: s[0], series_id: 7000 + i, cover: `http://127.0.0.1:${PORT}/poster/s${i}.svg`, plot: s[3], rating: String(s[2]), releaseDate: (2019 + i) + '-09-01', category_id: i === 1 ? '201' : i === 4 ? '202' : '200' })));
    if (a === 'get_series_info') {
      const i = +q.series_id - 7000, s = SERIES[i] || SERIES[0], eps = {};
      for (let se = 1; se <= s[1]; se++) eps[se] = Array.from({ length: 6 }, (_, k) => ({ id: String(80000 + i * 100 + se * 10 + k), episode_num: k + 1, title: `${s[0]} - S${String(se).padStart(2, '0')}E${String(k + 1).padStart(2, '0')} - ${['Pilot', 'New Neighbours', 'The Storm', 'Old Friends', 'Turning Point', 'Finale'][k]}`, container_extension: 'mp4', info: { duration: '00:44:00', plot: 'Episode ' + (k + 1) + ' of season ' + se + '.' } }));
      return send(res, 200, { info: { name: s[0], plot: s[3], cover: `http://127.0.0.1:${PORT}/poster/s${i}.svg` }, episodes: eps });
    }
    return send(res, 200, []);
  }
  // A big guide, streamed as it is made (tests/soak/guide-big.js): ?ch=N channels big.0 to big.N-1
  // (the MOCK_BIG playlist's ids; ?from=F starts at big.F), ?days=D of half-hour programmes from 6 hours ago, ?desc=L characters
  // of description.  ?ch=4000&days=3&desc=400 is about 300 MB of XML.
  // An extra guide for two channels the provider's guide has (tests/soak/guide-priority.js): the first agrees
  // with the provider's programmes and goes three days further; the second has five days of other ones.
  if (p === '/agreeguide.xml') {
    const seenId = {}, two = streams.filter((s) => s.epg_channel_id && sched.has(s.stream_id) && !/^big\./.test(s.epg_channel_id) && !seenId[s.epg_channel_id] && (seenId[s.epg_channel_id] = 1)).slice(0, 2), H = 3600e3;
    let o = '<?xml version="1.0" encoding="UTF-8"?>\n<tv generator-info-name="TiviBro agree mock">\n', progs = '';
    two.forEach((s, k) => {
      o += `<channel id="${esc(s.epg_channel_id)}"><display-name>${esc(s.base)}</display-name></channel>\n`;
      const mine = sched.get(s.stream_id), t0 = Date.now() - Date.now() % H - 6 * H;
      let t = k ? t0 : mine[mine.length - 1].e;
      if (!k) mine.forEach((x) => progs += `<programme start="${xd(x.s)}" stop="${xd(x.e)}" channel="${esc(s.epg_channel_id)}"><title>${esc(x.t)}</title></programme>\n`);
      for (let i = 0; t < Date.now() + 5 * 86400e3; i++, t += H) progs += `<programme start="${xd(t)}" stop="${xd(t + H)}" channel="${esc(s.epg_channel_id)}"><title>${esc((k ? 'Wrong show ' : 'Extra show ') + i)}</title></programme>\n`;
    });
    return send(res, 200, o + progs + '</tv>\n', 'application/xml');
  }
  if (p === '/bigguide.xml') {
    const q = new URL(req.url, 'http://x').searchParams, nCh = +q.get('ch') || 1000, days = +q.get('days') || 2, dl = +q.get('desc') || 300, from = +q.get('from') || 0;
    const H = 3600e3, t0 = Date.now() - Date.now() % H - 6 * H, per = Math.round(days * 48), filler = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(Math.ceil(dl / 57)).slice(0, dl);
    res.writeHead(200, { 'Content-Type': 'application/xml', 'Access-Control-Allow-Origin': '*' });
    res.write('<?xml version="1.0" encoding="UTF-8"?>\n<tv generator-info-name="TiviBro big mock">\n');
    for (let c = from; c < from + nCh; c++) res.write(`<channel id="big.${c}"><display-name>Big ${c}</display-name></channel>\n`);
    let c = from;
    const more = () => {
      while (c < from + nCh) {
        let o = '';
        for (let i = 0; i < per; i++) { const s0 = t0 + i * 1800e3; o += `<programme start="${xd(s0)}" stop="${xd(s0 + 1800e3)}" channel="big.${c}"><title>Big show ${c}-${i}</title><desc>${c}-${i} ${filler}</desc></programme>\n`; }
        c++;
        if (!res.write(o)) return res.once('drain', more);
      }
      res.end('</tv>\n');
    };
    return more();
  }
  // The report relay (relay/worker.js), for tests/soak/crash-report.js: its config, and POST /report.
  if (p === '/relay.json') return send(res, 200, { url: `http://127.0.0.1:${PORT}/report` });
  if (p === '/report' && req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST' }); return res.end(); }
  if (p === '/report' && req.method === 'POST') {
    let b = ''; req.on('data', d => { b += d; }); req.on('end', () => { try { lastReport = JSON.parse(b); } catch (e) { lastReport = { bad: true }; } send(res, 200, { ok: true, url: 'https://github.com/x/y/issues/42', number: 42, key: 'a'.repeat(32) }); });
    return;
  }
  if (p === '/last-report') return send(res, 200, lastReport || {});
  // OpenSubtitles (service/subtitles.js with TIVIBRO_OS_BASE=http://127.0.0.1:PORT/os/api/v1, tests/soak/subtitles.js):
  // English in time with the movie, Spanish 2.5 s late, for the movie and for any query.
  if (p.indexOf('/os/') === 0) {
    const okKey = req.headers['api-key'] === 'a'.repeat(32);
    if (!okKey && p.indexOf('/os/file/') !== 0) return send(res, 401, { message: 'invalid api key' });
    osAsked.push(req.method + ' ' + req.url);
    if (p === '/os/api/v1/subtitles') {
      const q = u.query || {};
      const sub = (id, lang, rel) => ({ attributes: { language: lang, release: rel, download_count: id === 11 ? 5000 : 800, hearing_impaired: false, fps: 25, from_trusted: id === 11, feature_details: { title: 'Feature Presentation', year: 2024 }, files: [{ file_id: id, file_name: rel + '.srt' }] } });
      const langs = String(q.languages || 'en').split(',');
      return send(res, 200, { total_count: 2, data: [langs.indexOf('en') >= 0 && sub(11, 'en', 'Feature.Presentation.2024.WEB'), langs.indexOf('es') >= 0 && sub(12, 'es', 'Feature.Presentation.2024.Latino')].filter(Boolean) });
    }
    if (p === '/os/api/v1/download' && req.method === 'POST') {
      let b = ''; req.on('data', d => { b += d; }); req.on('end', () => { const id = JSON.parse(b || '{}').file_id; send(res, 200, { link: `http://127.0.0.1:${PORT}/os/file/${id}.srt`, file_name: id + '.srt', remaining: 4, reset_time: '23 hours' }); });
      return;
    }
    if (p === '/os/api/v1/login' && req.method === 'POST') { let b = ''; req.on('data', d => { b += d; }); req.on('end', () => send(res, 200, { token: 'tok', user: { allowed_downloads: 20, level: 'Sub leecher' } })); return; }
    const fm = /^\/os\/file\/(\d+)\.srt$/.exec(p);
    if (fm) {
      const late = fm[1] === '12' ? 2.5 : 0, ts = (t) => { const ms = Math.round(t * 1000); return new Date(ms).toISOString().slice(11, 19) + ',' + String(ms % 1000).padStart(3, '0'); };
      let out = '', n = 0; for (let t = 2; t < 118; t += 3 + (n % 4) * 0.7) { n++; out += n + '\n' + ts(t + late) + ' --> ' + ts(t + late + 1.8) + '\n' + (late ? 'Línea ' : 'Line ') + n + '\n\n'; }
      return send(res, 200, out, 'text/plain; charset=utf-8');
    }
    return send(res, 404, { message: 'not found' });
  }
  if (p === '/os-asked') return send(res, 200, osAsked);
  // Following reports up (tests/soak/report-followup.js): /status answers what /mock-issue set.
  if (p === '/status') { statusAsked.push(q.n); return send(res, 200, { ok: true, issues: String(q.n || '').split(',').map(n => Object.assign({ n: +n, state: 'open', url: 'https://github.com/x/y/issues/' + n, reply: null, fixed: '' }, mockIssues[n] || {})) }); }
  if (p === '/mock-issue') { mockIssues[q.n] = JSON.parse(q.v || '{}'); return send(res, 200, { ok: true }); }
  if (p === '/status-asked') return send(res, 200, statusAsked);
  if (p === '/followup' && req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST' }); return res.end(); }
  if (p === '/followup' && req.method === 'POST') {
    let b = ''; req.on('data', d => { b += d; }); req.on('end', () => { try { lastFollowup = JSON.parse(b); } catch (e) { lastFollowup = { bad: true }; } const good = lastFollowup.key === 'a'.repeat(32); send(res, good ? 200 : 403, good ? { ok: true, url: 'https://github.com/x/y/issues/' + lastFollowup.n + '#c', reopened: true } : { error: 'That report is not from this TV.' }); });
    return;
  }
  if (p === '/last-followup') return send(res, 200, lastFollowup || {});
  // A guide that starts and never finishes (tests/soak/guide-memory.js: the app closing mid-load).
  if (p === '/stall.xml') { res.writeHead(200, { 'Content-Type': 'application/xml', 'Access-Control-Allow-Origin': '*' }); res.write('<?xml version="1.0"?><tv>'); return; }
  if (p === '/mock/alpine' && alpine) return send(res, 200, alpine);
  if (p === '/xmltv.php' || p === '/guide.xml') return send(res, 200, BIG ? (xmlCache = xmlCache || xmltv()) : xmltv(), 'application/xml');
  // A zipped guide file, labelled the way many guide hosts do (no Content-Encoding): the helper unzips it.
  if (p === '/guide.xml.gz') return send(res, 200, require('zlib').gzipSync(BIG ? (xmlCache = xmlCache || xmltv()) : xmltv()), 'application/octet-stream');
  let m;
  if ((m = /^\/pubepg\/(epgpw|iptvepg)\/(epg[_-]us\.xml(?:\.gz)?)$/i.exec(p))) {
    const body = pubGuide(m[1]), gz = /\.gz$/.test(m[2]);
    // iptv-epg.org sends no CORS headers: only the helper can read it.
    const h = { 'Content-Type': gz ? 'application/gzip' : 'application/xml', 'Cache-Control': 'no-store' };
    if (m[1] === 'epgpw') h['Access-Control-Allow-Origin'] = '*';
    res.writeHead(200, h); return res.end(gz ? require('zlib').gzipSync(body) : body);
  }
  if ((m = /^\/pubepg\/(epgtalkus|epgshare|epgtalkteams)\/[\w.]+\.xml\.gz$/.exec(p))) {
    // Like raw.githubusercontent.com and epgshare01: gzip files, no Content-Encoding.
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' }); return res.end(require('zlib').gzipSync(sportsGuide(m[1])));
  }
  if ((m = /^\/logo\/(\d+)\.svg$/.exec(p))) { const s = streams.find(x => x.stream_id === +m[1]); return s ? send(res, 200, logo(s), 'image/svg+xml') : send(res, 404, ''); }
  if ((m = /^\/poster\/([ms])(\d+)\.svg$/.exec(p))) { const t = m[1] === 'm' ? (MOVIES[+m[2]] || [''])[0] : (SERIES[+m[2]] || [''])[0]; return send(res, 200, poster(t, +m[2] + (m[1] === 's' ? 5 : 0)), 'image/svg+xml'); }
  if (CHAOS && (m = /^\/live\/(?:.*\/)?(9\d\d)\.(ts|m3u8)$/.exec(p)) && +m[1] >= 901) return CHAOS.serve(m[1], req, res, MEDIA);
  // Stream ids 40400-40499: a channel the provider doesn't have (404 on both addresses), for tests/soak/zap-fail.js.
  if ((m = /^\/live\/.*?(404\d\d)\.(ts|m3u8)$/.exec(p))) return send(res, 404, 'Not Found', 'text/plain');
  // 40500-40599: an .m3u8 address that answers 200 with a web page, not a playlist (manifestParsingError).
  if ((m = /^\/live\/.*?(405\d\d)\.m3u8$/.exec(p))) return send(res, 200, '<html><body>Service unavailable</body></html>', 'text/html');
  if ((m = /^\/(live|timeshift)\/.*?(\d+)\.(ts|m3u8)$/.exec(p))) { const s = streams.find(x => x.stream_id === +m[2]); return stream(res, req, (s ? s.clip : 'news') + '.ts', 'video/mp2t'); }
  if (/^\/(movie|series)\//.test(p)) return stream(res, req, 'movie.mp4', 'video/mp4');
  send(res, 404, 'not found', 'text/plain');
});
server.listen(PORT, '127.0.0.1', () => console.log(`mock provider on http://127.0.0.1:${PORT}  (${streams.length} channels, ${MOVIES.length} films, ${SERIES.length} shows)`));
module.exports = server;
