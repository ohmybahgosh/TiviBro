/* Sports' leagues at first, by the TV's language (app/js/sports.js DEFAULT, HOME_LEAGUE): a home league with the
   Champions League and the Premier League where it has one, the Champions League and the Premier League elsewhere in
   Europe (issue #543: a Polish TV showed only US leagues), the US leagues in English.
     node tests/unit/sports-home.test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '../../app/js/sports.js'), 'utf8');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x))); if (!c) fails++; };
// The leagues shown on a TV in language `lang`, nothing chosen yet and no teams followed.
function shown(lang) {
  const ctx = { console, navigator: { language: lang }, Store: { settings: {} }, I18n: { t: (s) => s }, setTimeout, clearTimeout, Date, Math, JSON };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(src + '\nthis.Sports = Sports;', ctx);
  return ctx.Sports.leagues().map((l) => l.id).join();
}
ok('Polish: the Champions League and the Premier League', shown('pl-PL') === 'epl,ucl', shown('pl-PL'));
ok('Dutch: the Eredivisie with them', shown('nl-NL') === 'epl,ucl,eredivisie', shown('nl-NL'));
ok('Portuguese: the Primeira Liga', /primeira/.test(shown('pt-PT')), shown('pt-PT'));
ok('Turkish: the Süper Lig', /superlig/.test(shown('tr-TR')), shown('tr-TR'));
ok('Spanish: LaLiga, as before', shown('es-ES') === 'epl,ucl,laliga', shown('es-ES'));
ok('English: the US leagues, as before', shown('en-US') === 'nfl,ncaaf,nba,nhl,mlb', shown('en-US'));
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
