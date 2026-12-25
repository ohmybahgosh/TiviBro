/* What the phone app reads out of the TV's messages (saysGameGone and saysUnknownMedia in Protocol.kt, "Saved" in
   SettingsTab.kt).  The TV answers in the phone's language from its own dictionary, and the phone knows the message by
   its own translation: the two have to be the same, word for word, or the phone stops noticing in that language.
   Also: no request header's name or value goes through the translation (a Finnish "Accept" stopped every update check).
     node tests/unit/phone-says.test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '../..');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 400) : '')); if (!c) fails++; };
const SAID = ["That game isn't on the TV's Sports any more.  Pull to refresh.", 'Unknown My media request', 'Saved'];

// One dictionary's texts, whichever of I18n's functions the file hands them to; a variant (es-ES) gives its word swaps.
function dict(file) {
  const got = [], ctx = { I18n: new Proxy({}, { get: () => (...a) => { got.push(...a); } }) };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), ctx);
  return got;
}
const textsOf = (d) => Object.assign({}, ...d.filter((x) => x && typeof x === 'object' && !Array.isArray(x)));
const tv = path.join(ROOT, 'app/js/lang'), phone = path.join(ROOT, 'service/editor/lang');
const langs = fs.readdirSync(phone).filter((f) => /\.js$/.test(f));
ok('there are languages to check', langs.length > 10, langs.length);
langs.forEach((f) => {
  const a = dict(path.join(tv, f)), b = dict(path.join(phone, f));
  if (a.some(Array.isArray)) return ok(f + ': the same word swaps on both', JSON.stringify(a.filter(Array.isArray)) === JSON.stringify(b.filter(Array.isArray)));
  const x = textsOf(a), y = textsOf(b), off = SAID.filter((k) => !x[k] || x[k] !== y[k]);
  ok(f + ': the phone knows the TV\'s messages', !off.length, off.map((k) => k + ' | ' + x[k] + ' | ' + y[k]).join('  '));
});

function kt(dir) { return fs.readdirSync(dir, { withFileTypes: true }).reduce((l, e) => l.concat(e.isDirectory() ? (e.name === 'build' ? [] : kt(path.join(dir, e.name))) : /\.kt$/.test(e.name) ? [path.join(dir, e.name)] : []), []); }
const bad = [];
kt(path.join(ROOT, 'android')).forEach((f) => fs.readFileSync(f, 'utf8').split('\n').forEach((s, i) => { if (/(RequestProperty|[hH]eader)\([^\n]*\btr\(/.test(s) && !/fun |Text\(/.test(s)) bad.push(path.relative(ROOT, f) + ':' + (i + 1)); }));
ok('no request header is translated', !bad.length, bad.join(', '));
console.log(fails ? fails + ' failed' : 'all phone message checks passed');
process.exit(fails ? 1 : 0);
