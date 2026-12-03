/* M3U playlists sent as files (service/m3ufiles.js, discussion #246), from the web editor: two files picked at once
   make one playlist; Edit adds another file's channels to it or replaces it with a new file (the old file let go);
   a backup carries the file and a restore puts it back; Settings on the TV and phone says it's a file; deleting the
   playlist lets its file go.
     node tests/soak/playlist-files.js      (mock provider on :8077, the app served and the dev relay; see tests/soak/chaos.js) */
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const R = require('../../scripts/demo/record.js');
const APP = process.env.APP || 'http://127.0.0.1:8078/index.html';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + String(x).slice(0, 400) : '')); if (!c) fails++; };

// A playlist file with n channels named <tag> 1..n in group <tag>.
function m3u(tag, n, from) {
  let t = '#EXTM3U\n';
  for (let i = from || 1; i < (from || 1) + n; i++) t += '#EXTINF:-1 tvg-id="' + tag + i + '" group-title="' + tag + '",' + tag + ' ' + i + '\nhttp://127.0.0.1:8077/' + tag + '/' + i + '.ts\n';
  return t;
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-plf-'));
  const f = (name, text) => { const p = path.join(dir, name); fs.writeFileSync(p, text); return p; };
  const A = f('News.m3u', m3u('News', 6)), B = f('Films.m3u8', m3u('Films', 4)), C = f('Sports.m3u', m3u('Sports', 3) + m3u('News', 2).replace('#EXTM3U\n', '')), D = f('Kids.m3u', m3u('Kids', 5));
  const b = await chromium.launch();
  const tv = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, timezoneId: 'America/Detroit' })).newPage();
  await tv.addInitScript(R.init({ time: R.primeTime() })[0]);
  await tv.goto(APP); await tv.waitForTimeout(6000);
  await tv.evaluate(() => WebEdit.stop()); await tv.waitForTimeout(300);
  const st = await tv.evaluate(() => WebEdit.start().then((s) => s, (e) => ({ err: e.message })));
  const pw = await tv.evaluate(() => WebEdit.password());
  const ed = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errs = [];
  ed.on('pageerror', (e) => errs.push(e.message));
  await ed.goto('http://127.0.0.1:' + st.port + '/'); await ed.waitForTimeout(800);
  await ed.fill('#pw', pw); await ed.click('#loginBtn'); await ed.waitForTimeout(3000);
  await ed.evaluate(() => { location.hash = '#playlists'; }); await ed.waitForTimeout(1200);
  const mine = () => tv.evaluate(() => Store.settings.playlists.filter((p) => Store.isFile(p.m3u)).map((p) => ({ id: p.id, name: p.name, m3u: p.m3u }))[0]);
  const count = (id) => tv.evaluate((id) => Store.bigGet('playlist:' + id).then((d) => d && d.channels.length), id);
  const has = (ref) => tv.evaluate((u) => Store.fileCall('/live/file-pack', { u }).then((j) => !!(j && j.gz)), ref);
  const waitMsg = async (sel) => { for (let i = 0; i < 60; i++) { const c = await ed.evaluate((s) => { const m = document.querySelector('#' + s + ' .msg'); return m ? m.className + '|' + m.innerText : ''; }, sel); if (/\b(ok|bad)\b/.test(c.split('|')[0])) return c; await ed.waitForTimeout(500); } return 'timeout'; };

  // Add: two files at once, one playlist.
  await ed.evaluate(() => addTypeTo('m3u'));
  await ed.setInputFiles('#aM3uFile', [A, B]);
  await ed.evaluate(() => { document.getElementById('aUse').checked = false; });
  await ed.click('#aGo');
  let m = await waitMsg('addMsg');
  let p = await mine();
  ok('two files picked at once are added as one playlist, named after the first', /ok/.test(m) && p && p.name === 'News + 1' && (await count(p.id)) === 10, m + ' ' + JSON.stringify(p));
  await ed.waitForTimeout(3500);
  const card = await ed.evaluate((id) => document.querySelector('[data-pl="edit"][data-id="' + id + '"]').closest('.card').innerText, p.id);
  ok('the editor shows it as a file on the TV', /A file on this TV/.test(card), card);

  // Edit > add another file: only its new channels; the old file is let go.
  const first = p.m3u;
  await ed.click('[data-pl="edit"][data-id="' + p.id + '"]'); await ed.waitForTimeout(500);
  ok('Edit offers replacing the file or adding another', await ed.isVisible('#eFile') && await ed.isVisible('#eAdd') && !(await ed.$('#eM3u')));
  await ed.setInputFiles('#eFile', [C]); await ed.check('#eAdd'); await ed.click('#eGo');
  m = await waitMsg('eMsg');
  p = await mine();
  ok('another file adds its new channels (3 of 5) to the playlist', /Added 3 channels/.test(m) && /13 channels/.test(m) && (await count(p.id)) === 13 && p.m3u !== first, m);
  ok('…and the file it had is let go', !(await has(first)) && await has(p.m3u));
  await ed.waitForTimeout(2500);

  // Edit > replace with a new file.
  const second = p.m3u;
  await ed.click('[data-pl="edit"][data-id="' + p.id + '"]'); await ed.waitForTimeout(500);
  await ed.setInputFiles('#eFile', [D]); await ed.click('#eGo');
  m = await waitMsg('eMsg');
  p = await mine();
  ok('a new file replaces it', /new file works: 5 channels/.test(m) && (await count(p.id)) === 5 && !(await has(second)), m);
  await ed.waitForTimeout(2500);

  // A bad file: refused, and the playlist keeps the file it has.
  const bad = f('notes.txt', 'hello');
  await ed.click('[data-pl="edit"][data-id="' + p.id + '"]'); await ed.waitForTimeout(500);
  await ed.setInputFiles('#eFile', [bad]); await ed.click('#eGo');
  m = await waitMsg('eMsg');
  ok('a file that isn\'t M3U is refused and the playlist keeps its file', /isn't an M3U playlist/.test(m) && (await mine()).m3u === p.m3u, m);
  await ed.evaluate(() => closeModal());

  // Settings on the TV (and so the phone): a file, with its address for adding another.
  const row = await tv.evaluate((id) => {
    const secs = Settings.phone.sections(), sec = (secs.sections || secs).filter((s) => /playlist/i.test(s.id || ''))[0];
    const top = Settings.phone.page(sec.id, []), at = top.rows.filter((r) => r.label === Store.settings.playlists.filter((x) => x.id === id)[0].name)[0];
    const page = at ? Settings.phone.page(sec.id, [at.i]) : { rows: [] };
    return page.rows.filter((r) => r.phone === 'edit-playlist')[0] || { none: at ? page.rows.map((r) => r.label) : top.rows.map((r) => r.label) };
  }, p.id);
  ok('Settings says it is a playlist file, and gives the phone its kind and address', row.label === 'Playlist file' && row.ptype === 'file' && row.pref === p.m3u && /file on this TV/.test(row.value), JSON.stringify(row));

  // Backup and restore: the file goes with it and comes back.
  const bk = await tv.evaluate(() => Backup.create().then((b) => ({ files: Object.keys(b.files || {}), size: JSON.stringify(b).length, b })));
  ok('a backup carries the playlist file', bk.files.length === 1 && bk.files[0] === p.m3u, JSON.stringify(bk.files));
  await tv.evaluate((u) => Store.fileCall('/live/forget-file', { u }), p.m3u); await tv.waitForTimeout(200);
  const gone = !(await has(p.m3u));
  await tv.evaluate((b) => { location.reload = () => {}; return Backup.restore(b); }, bk.b);
  ok('restoring the backup puts the file back', gone && await has(p.m3u));

  // Deleting the playlist lets its file go.
  await tv.evaluate((id) => WebEdit.run('deletePlaylist', { id }), p.id); await tv.waitForTimeout(500);
  ok('deleting the playlist lets its file go', !(await has(p.m3u)));
  ok('no page errors in the editor', !errs.length, errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
