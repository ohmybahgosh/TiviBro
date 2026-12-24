/* The notes under each option of a setting (settings.js noted): Buffer profile's give each fixed profile's numbers,
   so they must say what Player.PRESETS does (start, the most held ahead), and every choice with notes has one for
   each option.  The translation check (scripts/i18n-check.js) must find the notes too. */
'use strict';
const assert = require('assert'), fs = require('fs'), vm = require('vm'), cp = require('child_process');

const src = fs.readFileSync('app/js/settings.js', 'utf8');

// Player.PRESETS, read from player.js as it is.
const pm = /var PRESETS = (\{[\s\S]*?\n {2}\});/.exec(fs.readFileSync('app/js/player.js', 'utf8'));
assert.ok(pm, 'PRESETS found in player.js');
const P = vm.runInNewContext('(' + pm[1] + ')');

// Each noted(choice(label, sub, [values], [labels], ...), [notes]): its label, its option values and its notes.
const NOTED = /\bnoted\(choice\('([^']+)'[\s\S]*?\[([^\]]*)\],\s*\[[^\]]*\],\s*function[\s\S]*?\}\),\s*\[([\s\S]*?)\]\)\);/g;
const strs = (s) => (s.match(/'((?:[^'\\]|\\.)*)'/g) || []).map((x) => x.slice(1, -1).replace(/\\'/g, '\''));
const found = {};
let m;
while ((m = NOTED.exec(src))) found[m[1]] = { values: strs(m[2]), notes: strs(m[3]) };

['Buffer profile', 'Player engine', 'Stream format', 'Connection', 'When a channel stops working', 'Memory-safe playback', 'Buffer before playing'].forEach((k) => {
  assert.ok(found[k], k + ' has notes');
  assert.strictEqual(found[k].notes.length, found[k].values.length, k + ': a note for each option');
  found[k].notes.forEach((n) => assert.ok(n.length > 20 && /\.$/.test(n), k + ': a full sentence: ' + n));
});

// Buffer profile: Automatic, the four presets in order, Custom.
const buf = found['Buffer profile'].notes, order = ['low', 'balanced', 'stable', 'max'];
order.forEach((id, i) => {
  const n = buf[i + 1], p = P[id];
  const start = p.prebuffer === 0.5 ? 'half a second' : p.prebuffer + ' second';
  assert.ok(n.indexOf(start) >= 0, id + ' says it starts after ' + p.prebuffer + 's: ' + n);
  assert.ok(new RegExp('up to ' + p.ahead + '\\b').test(n), id + ' says it holds up to ' + p.ahead + 's: ' + n);
});
assert.ok(/Recommended/.test(buf[0]), 'Automatic is the recommended one');

// The translation check lists the notes, so every language is asked for them.
const all = JSON.parse(cp.execFileSync(process.execPath, ['scripts/i18n-check.js', '--json'], { encoding: 'utf8', maxBuffer: 64 << 20 }));
const keys = new Set(Array.isArray(all) ? all.map((x) => x.text || x[0]) : Object.keys(all));
buf.concat(found['Player engine'].notes).forEach((n) => assert.ok(keys.has(n), 'i18n-check finds the note: ' + n));

console.log('settings-help: ok');
