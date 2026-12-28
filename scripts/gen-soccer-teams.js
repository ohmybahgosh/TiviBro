#!/usr/bin/env node
/* Soccer clubs and national teams for My teams (discussion #581), from ESPN's public team lists.
   Writes the block between "soccer-teams:start" and "soccer-teams:end" in app/js/teams.js.  Run it once a season,
   after promotion and relegation (August), and commit the change:

     node scripts/gen-soccer-teams.js

   Clubs: the eight European leagues Sports shows, plus the other clubs in this season's Champions, Europa and
   Conference League ("europe").  A club keeps its ESPN id as its My teams id ("soccer:359" is Arsenal), so a
   club that moves league stays followed.  Nations: every men's side in a World Cup qualifying zone, and the
   women's sides ESPN lists for friendlies.  ALIASES adds the names guides use that ESPN doesn't. */
'use strict';
const fs = require('fs');
const path = require('path');

const BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer/';
const CLUB_LEAGUES = [['epl', 'eng.1'], ['laliga', 'esp.1'], ['seriea', 'ita.1'], ['bundesliga', 'ger.1'], ['ligue1', 'fra.1'],
  ['eredivisie', 'ned.1'], ['primeira', 'por.1'], ['superlig', 'tur.1']];
const CUPS = ['uefa.champions', 'uefa.europa', 'uefa.europa.conf'];
const ZONES = [['uefa', 'fifa.worldq.uefa'], ['conmebol', 'fifa.worldq.conmebol'], ['concacaf', 'fifa.worldq.concacaf'],
  ['caf', 'fifa.worldq.caf'], ['afc', 'fifa.worldq.afc'], ['ofc', 'fifa.worldq.ofc']];
// The World Cup's hosts play no qualifiers: their zone by hand.  More sides from the World Cup and friendlies.
const MORE_MEN = ['fifa.world', 'fifa.friendly'];
const HOST_ZONE = { 'United States': 'concacaf', Canada: 'concacaf', Mexico: 'concacaf' };
const WOMEN = ['fifa.wwc', 'uefa.weuro', 'fifa.friendly.w'];
// Women's sides: their own other names where the men's don't fit.
const ALIASES_W = { 'United States': 'USA,USWNT' };

/* Other names, by ESPN's display name: the first is how the club or country is shown short, the rest are names
   guides write.  One word needs the competition or a second team in the listing; several words count with either too. */
const ALIASES = {
  'Brighton & Hove Albion': 'Brighton', 'Manchester City': 'Man City', 'Manchester United': 'Man Utd,Man United,Manchester Utd',
  'Tottenham Hotspur': 'Spurs,Tottenham', 'Newcastle United': 'Newcastle', 'Nottingham Forest': "Nott'm Forest,Nottm Forest",
  'West Ham United': 'West Ham', 'Wolverhampton Wanderers': 'Wolves', 'Leeds United': 'Leeds', 'AFC Bournemouth': 'Bournemouth',
  'Crystal Palace': 'Palace', 'Ipswich Town': 'Ipswich', 'Hull City': 'Hull', 'Coventry City': 'Coventry',
  'Athletic Club': 'Athletic Bilbao', 'Atlético Madrid': 'Atletico Madrid,Atleti,Atletico de Madrid', 'Barcelona': 'Barcelona,Barca,FC Barcelona',
  'Real Betis': 'Betis', 'Celta Vigo': 'Celta,RC Celta', 'Rayo Vallecano': 'Rayo', 'Racing Santander': 'Racing de Santander',
  'Deportivo': 'Deportivo La Coruna,Depor', 'Alavés': 'Deportivo Alaves', 'Málaga': 'Malaga CF',
  'Internazionale': 'Inter Milan,Internazionale,FC Inter', 'AC Milan': 'Milan', 'AS Roma': 'Roma', 'Juventus': 'Juventus,Juve',
  'Napoli': 'Napoli,SSC Napoli', 'Como': 'Como 1907', 'Lazio': 'Lazio,SS Lazio',
  'Bayern Munich': 'Bayern,Bayern Munchen,Bayern Muenchen,FC Bayern', 'Borussia Dortmund': 'Dortmund,BVB',
  'Bayer Leverkusen': 'Leverkusen,Bayer 04', 'Borussia Mönchengladbach': 'Gladbach,Monchengladbach,Moenchengladbach',
  'Eintracht Frankfurt': 'Frankfurt', 'FC Cologne': 'Koln,FC Koln,1. FC Koln,Koeln', 'Hamburg SV': 'Hamburg,Hamburger SV,HSV',
  'Mainz': 'Mainz 05,FSV Mainz', 'RB Leipzig': 'Leipzig', 'SC Freiburg': 'Freiburg', 'Schalke 04': 'Schalke,FC Schalke',
  'TSG Hoffenheim': 'Hoffenheim', 'VfB Stuttgart': 'Stuttgart', 'Werder Bremen': 'Bremen,SV Werder', '1. FC Union Berlin': 'Union Berlin',
  'Paris Saint-Germain': 'PSG,Paris SG,Paris St Germain', 'Marseille': 'Marseille,Olympique de Marseille,OM',
  'Lyon': 'Lyon,Olympique Lyonnais,OL', 'AS Monaco': 'Monaco', 'Stade Rennais': 'Rennes', 'Lens': 'RC Lens', 'Nice': 'OGC Nice',
  'Brest': 'Stade Brestois', 'Angers': 'Angers SCO', 'Lille': 'Lille,LOSC', 'AJ Auxerre': 'Auxerre',
  'Ajax Amsterdam': 'Ajax', 'PSV Eindhoven': 'PSV', 'Feyenoord Rotterdam': 'Feyenoord', 'AZ Alkmaar': 'AZ',
  'Sporting CP': 'Sporting Lisbon,Sporting Clube de Portugal', 'Benfica': 'Benfica,SL Benfica', 'FC Porto': 'Porto', 'Braga': 'Braga,SC Braga',
  'Vitória de Guimaraes': 'Vitoria Guimaraes', 'Fenerbahce': 'Fenerbahce', 'Besiktas': 'Besiktas', 'Galatasaray': 'Galatasaray',
  'Istanbul Basaksehir': 'Basaksehir', 'Trabzonspor': 'Trabzonspor',
  'United States': 'USA,USMNT', 'South Korea': 'Korea Republic', 'North Korea': 'Korea DPR', "Côte d'Ivoire": 'Ivory Coast',
  'Czechia': 'Czech Republic', 'Türkiye': 'Turkey', 'Republic of Ireland': 'Ireland', 'Netherlands': 'Holland',
  'Bosnia-Herzegovina': 'Bosnia and Herzegovina,Bosnia', 'Iran': 'IR Iran', 'Cape Verde Islands': 'Cape Verde,Cabo Verde',
  'DR Congo': 'Congo DR', 'China PR': 'China'
};
/* Short names that are everyday words or other clubs' too ("Racing", "Nice", "Como" in Spanish): never on their own. */
const NOT_NICK = /^(racing|athletic|atletico|sporting|nacional|vitoria|fortuna|sparta|nice|lens|brest|angers|como|union|estrela|excelsior|deportivo|real|inter|city|united)$/i;

async function teams(slug) {
  const r = await fetch(BASE + slug + '/teams');
  if (!r.ok) throw new Error(slug + ': ' + r.status);
  const j = await r.json();
  return j.sports[0].leagues[0].teams.map((x) => x.team);
}
function plain(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[|;]/g, ' ').trim(); }
// One row: "group|ESPN id|abbreviation|name|short and other names".
function row(group, t, women) {
  const short = plain(t.shortDisplayName || t.displayName);
  const extra = ((women && ALIASES_W[t.displayName]) || ALIASES[t.displayName] || '').split(',').map(plain).filter(Boolean);
  const names = [short].concat(extra).filter((n, i, a) => n && a.indexOf(n) === i && !NOT_NICK.test(n));
  return [group, t.id, plain(t.abbreviation || ''), plain(t.displayName), (names.length ? names : [short]).join(',')].join('|');
}

async function main() {
  const clubs = [], seen = {};
  for (const [id, slug] of CLUB_LEAGUES) for (const t of await teams(slug)) { seen[t.id] = 1; clubs.push(row(id, t)); }
  for (const slug of CUPS) for (const t of await teams(slug)) if (!seen[t.id]) { seen[t.id] = 1; clubs.push(row('europe', t)); }
  const nations = [], zoneOf = {}, had = {};
  // A country's zone by any of its names ("Ivory Coast" for the women's side of "Cote d'Ivoire").
  const key = (n) => plain(n).toLowerCase();
  const note = (t, zone) => { had[t.id] = 1; [t.displayName].concat((ALIASES[t.displayName] || '').split(',')).forEach((n) => { if (n) zoneOf[key(n)] = zone; }); };
  for (const [zone, slug] of ZONES) for (const t of await teams(slug)) if (!had[t.id]) { note(t, zone); nations.push(row(zone, t)); }
  for (const slug of MORE_MEN) for (const t of await teams(slug)) {
    const zone = HOST_ZONE[t.displayName] || zoneOf[key(t.displayName)];
    if (!had[t.id] && zone) { note(t, zone); nations.push(row(zone, t)); }
  }
  for (const slug of WOMEN) for (const t of await teams(slug)) if (!had[t.id]) { had[t.id] = 1; nations.push(row('w' + (zoneOf[key(t.displayName)] || ''), t, true)); }
  const block = '  /* soccer-teams:start (made by scripts/gen-soccer-teams.js from ESPN, ' + new Date().toISOString().slice(0, 10) + ': run it again each season) */\n' +
    '  var SOCCER_CLUBS = ' + JSON.stringify(clubs.join(';')) + '.split(\';\');\n' +
    '  var SOCCER_NATIONS = ' + JSON.stringify(nations.join(';')) + '.split(\';\');\n' +
    '  /* soccer-teams:end */';
  const file = path.join(__dirname, '..', 'app', 'js', 'teams.js');
  const src = fs.readFileSync(file, 'utf8');
  const re = /  \/\* soccer-teams:start[\s\S]*?soccer-teams:end \*\//;
  if (!re.test(src)) throw new Error('no soccer-teams block in teams.js');
  fs.writeFileSync(file, src.replace(re, () => block));
  console.log(clubs.length + ' clubs, ' + nations.length + ' national teams');
}
main().catch((e) => { console.error(e.message); process.exit(1); });
