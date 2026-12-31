/* Run the seasonal My teams generator with made-up ESPN replies.  Keep the old and new files in memory so
   even a failed check cannot change the roster used by the app. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const script = fs.readFileSync(path.join(__dirname, '../../scripts/gen-soccer-teams.js'), 'utf8');
const before = [
  '  /* soccer-teams:start */',
  '  var SOCCER_CLUBS = "epl|1|A|Old name|A;epl|2|B|Old club|B;laliga|5|C|Madrid|C;europe|4|D|Cup club|D".split(\';\');',
  '  /* soccer-teams:end */'
].join('\n');
let failures = 0;
function ok(name, pass, detail) {
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : '  ' + detail));
  if (!pass) failures++;
}
const team = (id, displayName) => ({ id, displayName });
const league = [team('1', 'New name'), team('3', 'New club')];

// Exercise the command's exit status and write as well as its checks, without contacting ESPN.
async function run(replies, edited = false, source = before) {
  const result = { writes: 0, code: 0, output: '', warnings: [], calls: [] };
  const log = line => { result.output += line + '\n'; };
  const files = { readFileSync: () => source, writeFileSync: (file, text) => { result.writes++; result.text = text; } };
  let next = 10;
  const fetch = async url => {
    if (edited) source = before + '\n// Another edit';
    const slug = url.split('/').slice(-2)[0];
    result.calls.push(slug);
    const rows = slug in replies ? replies[slug] : [team(next++, slug)];
    if (rows instanceof Error) throw rows;
    const teams = rows && rows.map(t => ({ team: t }));
    return { ok: true, json: async () => ({ sports: [{ leagues: [{ teams }] }] }) };
  };
  await vm.runInNewContext(script, {
    fetch, __dirname, require: name => name === 'fs' ? files : require(name),
    console: { log, error: log, warn: message => result.warnings.push(message) },
    process: { argv: ['node', 'generator'], exit: code => { result.code = code; } }
  });
  return result;
}

const cup = [team(1, 'New name'), team(4, 'Cup club')];
// A short list can include a promoted club.  Only an unusable reply needs the previous list.
async function checkLeagues() {
  const short = await run({ 'eng.1': [league[1]], 'esp.1': [team(6, 'Barcelona')] });
  ok('save a short list and update the other leagues', short.code === 0 && short.writes === 1 &&
    short.text.includes('epl|3|') && !short.text.includes('epl|2|') && short.text.includes('laliga|6|') &&
    /added.*New club/i.test(short.output) && /removed.*Old club/i.test(short.output), short.output);
  ok('warn once with both counts and keep warnings out of the roster', short.warnings.length === 1 &&
    /eng\.1.*1.*2/.test(short.warnings[0]) && !short.text.includes('Warning') &&
    short.calls.length === new Set(short.calls).size, short.warnings);
  const conflict = await run({ 'eng.1': [], 'esp.1': [team(2, 'Other club')] });
  ok('a new league cannot claim a retained club', conflict.code !== 0 && !conflict.writes &&
    /duplicate club id 2/.test(conflict.output), conflict.output);
  for (const [name, rows, reason] of [
    ['empty league', [], /empty/i],
    ['missing id', [team(undefined, 'Club')], /id/i],
    ['invalid id', [team('bad', 'Club')], /id/i],
    ['duplicate in one league', [team(1, 'A'), team('1', 'B')], /duplicate/i],
    ['failed request', new Error('offline'), /offline/]
  ]) {
    const mixed = await run({ 'eng.1': rows, 'esp.1': [team(6, 'Barcelona')], 'uefa.champions': cup });
    const warning = mixed.warnings.join(' ');
    ok(name + ' keeps England, updates Spain and warns', mixed.code === 0 && mixed.writes === 1 &&
      mixed.text.includes('epl|1|A|Old name|A;epl|2|B|Old club|B;laliga|6|') && !mixed.text.includes('europe|1|') &&
      /added.*Barcelona/i.test(mixed.output) && /removed.*Madrid/i.test(mixed.output) && !mixed.output.includes('Old club') &&
      warning.includes('eng.1') && reason.test(warning), warning || mixed.output);
  }
}

// A club can play in several competitions.  A rename keeps its id, while promotion can change both lists.
async function check() {
  await checkLeagues();
  const good = await run({ 'eng.1': league, 'uefa.champions': cup, 'uefa.europa': cup });
  ok('league and cup appearances keep one row per club', good.code === 0 && good.writes === 1 &&
    (good.text.match(/\|New name\|/g) || []).length === 1 && (good.text.match(/\|Cup club\|/g) || []).length === 1, good.output);
  ok('show additions and removals by id, ignoring renames', /added.*New club/i.test(good.output) &&
    /removed.*Old club/i.test(good.output) && !/New name|Old name|Cup club/.test(good.output), good.output);
  // Keep the name until the club appears in any supported competition again, even several seasons later.
  const next = await run({ 'eng.1': league, 'uefa.champions': cup }, false, good.text);
  const back = await run({ 'eng.1': league, 'uefa.champions': cup.concat(team(2, 'Returning club')) }, false, next.text);
  ok('a missing club keeps its last name across seasons', good.text.includes('"2":"Old club"') &&
    next.text.includes('"2":"Old club"') && !next.text.includes('"1":"Old name"'), next.output);
  ok('a club returning in a cup leaves the list of former clubs', back.text.includes('europe|2|') &&
    !back.text.includes('Old club'), back.output);
  const moved = await run({ 'eng.1': [league[0], cup[1]], 'uefa.champions': [team(2, 'Old club')] });
  ok('a move between competitions keeps the same club', moved.code === 0 && !moved.warnings.length &&
    moved.text.includes('epl|4|') && moved.text.includes('europe|2|') &&
    !/Old club|Cup club/.test(moved.output) && /added.*laliga/i.test(moved.output), moved.output);
  const edited = await run({ 'eng.1': league }, true);
  ok('keep edits made during the refresh', edited.code !== 0 && !edited.writes && /changed/.test(edited.output), edited.output);
  for (const [name, slug, rows, reason] of [
    ['no saved league to keep', 'ita.1', [], /empty/i],
    ['same club in two leagues', 'esp.1', [team(1, 'Other club')], /duplicate.*1/i],
    ['duplicate within one cup', 'uefa.champions', [team(4, 'Club'), team('4', 'Club')], /duplicate.*4/i],
    ['missing id', 'fifa.worldq.uefa', [team(undefined, 'Country')], /id/i],
    ['missing list', 'fifa.world', null, /missing/i],
    ['blank id', 'fifa.friendly.w', [team(' ', 'Country')], /id/i],
    ['blank name', 'fifa.friendly.w', [team(80, '  ')], /name/i],
    ['empty last reply', 'fifa.friendly.w', [], /empty/i]
  ]) {
    const bad = await run({ 'eng.1': league, [slug]: rows });
    ok(name + ' stops the update before writing', bad.code !== 0 && !bad.writes &&
      bad.output.includes(slug) && reason.test(bad.output), bad.output);
  }
}
check().then(() => { if (failures) process.exitCode = 1; }).catch(e => { console.error(e); process.exitCode = 1; });
