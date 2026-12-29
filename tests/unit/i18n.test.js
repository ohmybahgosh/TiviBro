/* Languages (app/js/i18n.js): which one, the TV's first; plural forms; text with numbers and names in it;
   and every dictionary's translations keep the {n} and {x} of their English.
     node tests/unit/i18n.test.js */
'use strict';
const fs = require('fs'), path = require('path');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x) : '')); if (!c) fails++; };
const APP = path.join(__dirname, '../../app/js');
const LANGS = require('../../scripts/i18n-langs.js'), BASES = LANGS.LIST.filter((l) => l.code !== 'en' && !l.from).map((l) => l.code);
const FORMS = (code) => LANGS.PLURALS[LANGS.LIST.filter((l) => l.code === code)[0].plural];   // plural forms a list has
function load(nav, settings, extra) {
  const ctx = { navigator: nav, Store: { settings: settings || {}, saveSettings() {} }, console };
  Object.assign(ctx, extra || {});
  const vm = require('vm');
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(APP, 'i18n.js'), 'utf8') + ';this.I18n = I18n;', ctx);
  LANGS.dicts.forEach((l) => vm.runInContext(fs.readFileSync(path.join(APP, 'lang', l.code + '.js'), 'utf8'), ctx));
  return ctx.I18n;
}

// Which language
let I = load({ language: 'es-MX', languages: ['es-MX', 'en-US'] });
ok('Automatic: the browser\'s language when the TV hasn\'t said', I.lang() === 'es' && I.locale() === 'es-MX');
I._setTV('ru-RU');
ok('the TV menu\'s language (settingsservice) comes first', I.lang() === 'ru');
I._setTV('ko-KR');
ok('a language TiviBro doesn\'t have is English', I.lang() === 'en' && I.detected().supported === false);
I = load({ language: 'sr-RS' });
ok('Serbian is shown in Croatian, with Serbian dates', I.lang() === 'hr' && I.detected().supported === true && I.locale() === 'sr-RS');
ok('Belarusian in Russian, Catalan in Spanish', load({ language: 'be-BY' }).lang() === 'ru' && load({ language: 'ca-ES' }).lang() === 'es');
I = load({ language: 'en-US' }, {}, { webOSSystem: { locale: 'ru-RU' } });
ok('webOSSystem.locale before the browser\'s', I.lang() === 'ru');
I = load({ language: 'ru-RU' }, { lang: 'es' });
ok('one chosen in Settings wins over the TV', I.lang() === 'es' && I.setting() === 'es');
I.set('auto');
ok('Automatic again: the TV\'s', I.lang() === 'ru' && I.setting() === 'auto');
let heard = '';
I.onChange((l) => { heard = l; });
I.set('en');
ok('a change is told to the screens', heard === 'en' && I.t('Settings') === 'Settings');

// Translations
I = load({ language: 'es-ES' });
ok('a key', I.t('Settings') === 'Configuración');
ok('not translated yet: English', I.t('Some text nobody translated') === 'Some text nobody translated');
ok('a pattern with a number, plural', I.t('3 hours') === '3 horas' && I.t('1 hours') === '1 hora');
ok('a pattern with a name', I.t('Stopped following the Detroit Lions') === 'Ya no sigues a Detroit Lions');
ok('a name that is a key itself is translated in it', I.t('The TV is set to Spanish.') === 'La TV está en Español.');
ok('a short pattern only with its values given: no "Welcome to Paradise" in Spanish', I.t('Welcome to Paradise') === 'Welcome to Paradise' && I.t('{x} to {y}', { x: '19:00', y: '20:30' }) === '19:00 a 20:30');
ok('a name is never translated', I.t(I.raw('Sports')) === 'Sports' && I.t('Sports') === 'Deportes' && String(I.raw('News')) === 'News' && 'x' + I.raw('News') === 'xNews');
ok('vars fill the translation', I.t('Language: {x}', { x: 'Español' }) === 'Idioma: Español');
ok('vars fill English too', load({ language: 'en' }).t('Language: {x}', { x: 'English' }) === 'Language: English');
ok('Spain: TV set to es-ES gets Spain\'s Spanish', I.lang() === 'es-ES' && I.locale() === 'es-ES');
ok('Spain\'s words: ordenador, mando a distancia, en directo', I.t('Or open the address on a computer.') === 'O abre la dirección en un ordenador.' && /mando a distancia/i.test(I.t('Remote and buttons')) && I.t('LIVE') === 'EN DIRECTO');
ok('Spain: the rest is the same Spanish', I.t('3 hours') === '3 horas' && I._dicts['es-ES'].Guide === I._dicts.es.Guide);
ok('Mexico stays Latin American Spanish', load({ language: 'es-MX' }).lang() === 'es' && /computadora/.test(load({ language: 'es-MX' }).t('Or open the address on a computer.')));
ok('Spain\'s Spanish can be chosen in Settings', load({ language: 'en-US' }, { lang: 'es-ES' }).lang() === 'es-ES' && load({}, {}).langs().some((l) => l.code === 'es-ES'));
I = load({ language: 'pt-BR' });
ok('Portuguese (discussion #84): a Brazilian TV gets it', I.lang() === 'pt-BR' && I.t('Settings') === 'Configurações' && I.t('3 hours') === '3 horas' && I.t('1 hours') === '1 hora');
ok('0 is singular in Brazil', I.plural('pt-BR', 0) === 0 && I.plural('pt-BR', 2) === 1);
I = load({ language: 'pt-PT' });
ok('Portugal: TV set to pt-PT gets Português (Portugal)', I.lang() === 'pt-PT' && load({ language: 'pt' }).lang() === 'pt-BR');
ok('Portugal\'s words: ecrã, telemóvel, Definições, A carregar, em direto', I.t('Watch fullscreen') === 'Assistir em ecrã inteiro' && /telemóvel/.test(I.t('Easier on your phone')) && I.t('Settings') === 'Definições' && I.t('Loading…') === 'A carregar…' && I.t('LIVE') === 'EM DIRETO', [I.t('Watch fullscreen'), I.t('Easier on your phone'), I.t('Settings'), I.t('Loading…'), I.t('LIVE')].join(' | '));
I = load({ language: 'ru' });
ok('Russian plurals: 1 час, 3 часа, 5 часов, 21 час, 12 часов', ['1 hours', '3 hours', '5 hours', '21 hours', '12 hours'].map((x) => I.t(x)).join(',') === '1 час,3 часа,5 часов,21 час,12 часов', ['1 hours', '3 hours', '5 hours', '21 hours', '12 hours'].map((x) => I.t(x)));
ok('Russian plural rule', [1, 2, 4, 5, 11, 14, 21, 22, 25, 111].map((n) => I.plural('ru', n)).join('') === '0112220122');
ok('Spanish plural rule', [0, 1, 2].map((n) => I.plural('es', n)).join('') === '101');

// Every translation keeps the placeholders of its English, and no key is an empty translation.
const dicts = {};
const fake = { add(code, d) { dicts[code] = Object.assign(dicts[code] || {}, d); } };
BASES.forEach((l) => new Function('I18n', fs.readFileSync(path.join(APP, 'lang', l + '.js'), 'utf8'))(fake));
Object.keys(dicts).forEach((code) => {
  const bad = [];
  Object.keys(dicts[code]).forEach((k) => {
    const want = (k.match(/\{[nxyz]\}/g) || []).sort().join(), vals = [].concat(dicts[code][k]);
    vals.forEach((v) => { if (!v || (v.match(/\{[nxyz]\}/g) || []).sort().join() !== want) bad.push(k + ' -> ' + v); });
    if (Array.isArray(dicts[code][k]) && dicts[code][k].length !== FORMS(code)) bad.push(k + ': ' + dicts[code][k].length + ' plural forms');
  });
  ok(code + ': every translation keeps its {n} and {x}', !bad.length, bad.slice(0, 5));
});

// The player's notice cuts what's done about it off its reason, after the last comma (problemText in player.js).
Object.keys(dicts).forEach((code) => {
  const bad = Object.keys(dicts[code]).filter((k) => /, (retrying|reconnecting|trying again)$/.test(k) && ![].concat(dicts[code][k]).every((v) => /[^,،]+[,،] [^,،]+$/.test(v)));
  ok(code + ': the player\'s reasons end with a comma and what it does about it', !bad.length && Object.keys(dicts[code]).some((k) => /, reconnecting$/.test(k)), bad);
});

// A language for one asker (the web editor or the phone app): within() and the messages that go out later.
I = load({ language: 'en-US' });
ok('within: the asker\'s language, then the TV\'s again', I.within('es', () => I.t('Settings')) === 'Configuración' && I.t('Settings') === 'Settings');
ok('within a language TiviBro doesn\'t have: the TV\'s', I.within('ko', () => I.t('Settings')) === 'Settings');
// Settings > Language from a phone: the TV's language is changed inside within(), and must not be put back by it.
[['es', 'es', 'en'], ['es', 'en', 'es'], ['en', 'de', 'en'], ['fr', 'de', 'en'], ['de', 'es', 'fr']].forEach(([phone, was, pick]) => {
  const J = load({ language: 'en-US' }, { lang: was }), told = [];
  J.lang(); J.onChange((l) => told.push(l + ':' + J.lang()));
  J.within(phone, () => J.within(phone, () => J.set(pick)));
  ok('a phone in ' + phone + ' takes the TV from ' + was + ' to ' + pick + ', and its screens are told once', J.lang() === pick && told.join() === pick + ':' + pick, J.lang() + ' ' + told);
});
const m = I.msg('Restore point "{x}" saved on the TV', { x: 'Mine' });
ok('msg: the English, filled', String(m) === 'Restore point "Mine" saved on the TV' && JSON.stringify({ m }) === '{"m":"Restore point \\"Mine\\" saved on the TV"}');
ok('say: in the asker\'s language when it goes out', I.say(m, 'es') === 'Punto de restauración "Mine" guardado en la TV');
ok('say with no language (an older editor): English', I.say(m) === 'Restore point "Mine" saved on the TV');
const nested = I.msg('Share added: {x} and {y}.', { x: I.msg('{n} movies', { n: 3 }), y: I.msg('{n} episode', { n: 1 }) });
ok('say: a message inside a message is translated too', I.say(nested, 'ru') === 'Общая папка добавлена: 3 фильма и 1 эпизод.', I.say(nested, 'ru'));
ok('say: joined parts each on their own', I.say(I.join(I.msg('Backup ready'), '  ', 'Library saved.'), 'fr') === 'Sauvegarde prête  Bibliothèque enregistrée.');
const e = new Error('That playlist no longer exists.');
ok('say: an error by its message', I.say(e, 'pt-BR') === 'Essa lista não existe mais.');
const ek = new Error('The server answered 404.  Check the address.'); ek.key = 'The server answered {n}.  Check the address.'; ek.vars = { n: 404 };
ok('say: an error with a key', I.say(ek, 'es') === 'El servidor respondió 404.  Comprueba la dirección.');

// Text the code puts together from pieces, which the checker can't see: a Finnish viewer met these in English.
const fiStays = I.within('fi', () => ['Backup restored: 1 playlist.  TiviBro is restarting…', 'Backup restored from your phone: 2 playlists.  Restarting TiviBro…', 'The guide goes no further back here',
  'English only', 'Swedish only', 'Your prefixes (0)', 'Add a group suffix…', '4 channels, 0 groups', 'From the theme', 'Your own movies and shows, from a share, a media server or cloud storage.',
  '12.0 s, aiming for 2 s, most 34 s', '◀ ▶  Skip 30s'].filter((x) => I.t(x) === x));
ok('fi: text put together in the code is translated', !fiStays.length, fiStays);

// The web editor's and the phone app's dictionaries (service/editor/lang): placeholders kept, plural forms,
// Spain's and Portugal's the TV's files, and the editor's copy of this file the same.
const ED = path.join(__dirname, '../../service/editor');
const cdicts = {};
const cfake = { add(code, d) { cdicts[code] = Object.assign(cdicts[code] || {}, d); } };
BASES.forEach((l) => new Function('I18n', fs.readFileSync(path.join(ED, 'lang', l + '.js'), 'utf8'))(cfake));
Object.keys(cdicts).forEach((code) => {
  const bad = [];
  Object.keys(cdicts[code]).forEach((k) => {
    const want = (k.match(/\{[nxyz]\}/g) || []).sort().join(), vals = [].concat(cdicts[code][k]);
    vals.forEach((v) => { if (!v || /—/.test(v) || (v.match(/\{[nxyz]\}/g) || []).sort().join() !== want) bad.push(k + ' -> ' + v); });
    if (Array.isArray(cdicts[code][k]) && cdicts[code][k].length !== FORMS(code)) bad.push(k + ': ' + cdicts[code][k].length + ' plural forms');
  });
  ok('editor and phone, ' + code + ': every translation keeps its {n} and {x}', !bad.length, bad.slice(0, 5));
});
const same = (a, b) => fs.existsSync(a) && fs.readFileSync(a, 'utf8') === fs.readFileSync(b, 'utf8');
ok('the editor\'s i18n.js is the app\'s', same(path.join(ED, 'i18n.js'), path.join(APP, 'i18n.js')));
ok('the editor\'s variants (es-ES, pt-PT...) are the app\'s', LANGS.variants.every((l) => same(path.join(ED, 'lang', l.code + '.js'), path.join(APP, 'lang', l.code + '.js'))));
const cov = require('child_process').execFileSync(process.execPath, [path.join(__dirname, '../../scripts/i18n-companion.js')]).toString();
ok('every text in the editor and the phone app is translated', !/\(([1-9]\d*) missing\)/.test(cov), cov);
// The TV app too: new text in the code is translated in the same change (scripts/i18n-todo.js and i18n-import.js).
const tvCov = require('child_process').execFileSync(process.execPath, [path.join(__dirname, '../../scripts/i18n-check.js')]).toString();
ok('every text in the TV app is translated', tvCov.split('\n').filter((l) => /^\S+: \d+ of \d+/.test(l)).every((l) => { const m = /: (\d+) of (\d+)/.exec(l); return m[1] === m[2]; }), tvCov);
// One list of languages (i18n/langs.json) everywhere: the app, the editor, the phone app.
let inStep = true; try { require('child_process').execFileSync(process.execPath, [path.join(__dirname, '../../scripts/i18n-langs.js'), '--check'], { stdio: 'pipe' }); } catch (e) { inStep = false; }
ok('the languages are the same everywhere (node scripts/i18n-langs.js)', inStep);
// The TV loads only the dictionary in use, so known() reads keys.js: every text TiviBro translates.
let keysNow = true; try { require('child_process').execFileSync(process.execPath, [path.join(__dirname, '../../scripts/i18n-keys.js'), '--check'], { stdio: 'pipe' }); } catch (e) { keysNow = false; }
ok('keys.js lists every text (node scripts/i18n-keys.js)', keysNow);
{
  const vm = require('vm'), c = { console, localStorage: { getItem: () => null }, navigator: { language: 'en' }, document: {} };
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(APP, 'i18n.js'), 'utf8') + ';this.I18n = I18n;', c);
  vm.runInContext(fs.readFileSync(path.join(APP, 'lang', 'keys.js'), 'utf8'), c);
  ok('known() with no dictionary loaded: TiviBro\'s own text, a pattern, not a name', c.I18n.known('Show clock') && c.I18n.known('Hidden (3)') && !c.I18n.known('Detroit Red Wings'));
  ok('the same sum in the app and the script', c.I18n.hash('Show clock') === require('../../scripts/i18n-keys.js').hash('Show clock'));
}
const html = fs.readFileSync(path.join(APP, '..', 'index.html'), 'utf8');
ok('index.html loads no dictionary by itself, only through I18n.boot', !/<script src="js\/lang\/(?!keys)/.test(html) && /I18n\.boot\(\{/.test(html));
// Polish plural rule: 1, 2-4 and 22-24 (not 12-14), the rest.
ok('Polish plural forms', [1, 2, 4, 5, 12, 22, 25, 112].map((n) => I.plural('pl', n)).join() === '0,1,1,2,2,1,2,2' || !LANGS.LIST.some((l) => l.code === 'pl'));
// Arabic: zero, one, two, few (3-10), many (11-99), other (100-102); right to left (html.rtl).
ok('Arabic plural forms', [0, 1, 2, 3, 10, 11, 99, 100, 102, 103, 111, 1.5].map((n) => I.plural('ar', n)).join() === '0,1,2,3,3,4,4,5,5,3,4,5');
ok('Arabic reads right to left, the rest left to right', I.rtl('ar') && I.rtl('ar-EG') && !I.rtl('en') && !I.rtl('hi'));
/* The quick menu's buttons say different things in every language (issue #257: in German "Channel guide" and "TV guide"
   were both "TV-Guide", so the menu showed TV-Guide twice). */
{
  const labels = [...new Set([...fs.readFileSync(path.join(APP, 'views.js'), 'utf8').matchAll(/add\('\w+', \{ label: '([^']+)'/g)].map((m) => m[1]))];
  const same = [];
  fs.readdirSync(path.join(APP, 'lang')).filter((f) => f !== 'keys.js').forEach((f) => {
    const text = fs.readFileSync(path.join(APP, 'lang', f), 'utf8'), seen = {};
    labels.forEach((l) => {
      const m = new RegExp('\\n\\s*' + JSON.stringify(l).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ':\\s*("(?:[^"\\\\]|\\\\.)*")').exec(text);
      if (!m) return;
      const t = JSON.parse(m[1]);
      if (seen[t]) same.push(f + ': ' + seen[t] + ' and ' + l + ' are both "' + t + '"'); else seen[t] = l;
    });
  });
  ok('the quick menu\'s ' + labels.length + ' buttons read differently in every language', labels.length > 10 && !same.length, same.join(' | '));
}
// Adding a language rewrites i18n/langs.json: everything else in it stays, the close map (Serbian in Croatian) included.
{
  const was = fs.readFileSync(path.join(__dirname, '../../i18n/langs.json'), 'utf8');
  ok('i18n-add-lang.js writes langs.json back whole', LANGS.fileText(JSON.parse(was)) === was);
}
// The log line for the TV menu's language says it the way the language is picked (issue #597: "pt-BR (not in TiviBro yet)").
{
  const said = (ui) => {
    const lines = [];
    function PalmServiceBridge() { const me = this; this.call = () => me.onservicecallback(JSON.stringify({ settings: { localeInfo: { locales: { UI: ui } } } })); }
    const I2 = load({ language: 'en-US', languages: ['en-US'] }, {}, { PalmServiceBridge, Log: { info: (k, m) => lines.push(m) } });
    I2.askTV();
    return lines.join(' | ');
  };
  ok('#597: pt-BR is TiviBro\'s own', /is pt-BR$/.test(said('pt-BR')), said('pt-BR'));
  ok('#597: pt-PT too', /is pt-PT$/.test(said('pt-PT')), said('pt-PT'));
  ok('#597: es-MX reads Spanish', /es-MX \(TiviBro: Español\)/.test(said('es-MX')), said('es-MX'));
  ok('#597: Serbian reads Croatian', /sr-RS \(TiviBro: Hrvatski\)/.test(said('sr-RS')), said('sr-RS'));
  ok('#597: a language TiviBro lacks still says so', /ja-JP \(not in TiviBro yet/.test(said('ja-JP')), said('ja-JP'));
}
console.log(fails ? fails + ' failures' : 'all language checks passed');
process.exit(fails ? 1 : 0);
