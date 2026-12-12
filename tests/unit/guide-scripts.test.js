/* Matching guide channels by name in any script (issue #370): Cyrillic names keep their letters ("НТВ +4" and
   "ТНТ4" were both "4"), a time shift keeps its "+N", every display name of a guide channel counts, and a name
   two guide channels both give as another name goes to neither.  The helper's reader end to end, and the app's
   normaliser and claimKey kept the same as the helper's.
     node tests/unit/guide-scripts.test.js */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), assert = require('assert');
let fails = 0;
const checks = [];
function check(name, fn) { checks.push([name, fn]); }

process.env.TIVIBRO_GUIDE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-gs-'));
const G = require('../../service/guide.js');
const SRC = fs.readFileSync(path.join(__dirname, '../../app/js/epg.js'), 'utf8');
const appFn = (name, args) => { const m = new RegExp('function ' + name + '\\(' + args + '\\) \\{[\\s\\S]*?\\n  \\}').exec(SRC); return new Function('return ' + m[0].replace(/\n  /g, '\n'))(); };

check('names in other scripts keep their letters, so different channels stay apart', () => {
  const k = (n) => G.norm(n);
  assert.notStrictEqual(k('НТВ +4'), k('ТНТ4'));
  assert.notStrictEqual(k('CineMan Комедия'), k('CineMan Ужасы'));
  assert.strictEqual(k('НТВ +4'), k('НТВ+4'));
  assert.strictEqual(k('Первый канал HD'), k('Первый канал'));
  assert.notStrictEqual(k('ΕΡΤ1'), k('ΕΡΤ2'));
  assert.ok(k('MBC مصر').length > 3);
});
check('a time shift is part of the name: "ITV +1" is not "ITV1"', () => {
  assert.notStrictEqual(G.norm('ITV +1'), G.norm('ITV1'));
  assert.strictEqual(G.norm('ITV +1'), G.norm('ITV+1 HD'));
  assert.strictEqual(G.norm('Canal+'), G.norm('Canal +'));
});
check('Latin names come out as before', () => {
  [['CNN HD', 'cnn'], ['US: A&E (East) FHD', 'ae'], ['Télé-Québec', 'telequebec'], ['BBC One [UK]', 'bbcone'], ['ESPN 2 4K', 'espn2']].forEach(([n, want]) => assert.strictEqual(G.norm(n), want, n));
});
check('the app normalises exactly like the helper', () => {
  const appNorm = appFn('norm', 's');
  ['НТВ +4', 'ТНТ4', 'CineMan Комедия', 'НТВ +4 (Томск)', 'ITV +1', 'ΕΡΤ1 HD', 'MBC مصر', 'Zee TV +2', '日本テレビ', 'KBS 1TV 한국', ''].forEach((x) => assert.strictEqual(G.norm(x), appNorm(x), x));
});
check('claimKey: first names keep their key, other names only free ones, a shared other name goes to neither', () => {
  const appClaim = appFn('claimKey', 'matches, aliasBy, kx, id, alias');
  [G.claimKey, appClaim].forEach((claim) => {
    const m = {}, a = {};
    assert.ok(claim(m, a, 'kino', 'c.x', true));            // another name of c.x first
    assert.ok(claim(m, a, 'kino', 'kino.x', false));        // a first name takes it over
    assert.strictEqual(m.kino, 'kino.x');
    assert.ok(!claim(m, a, 'kino', 'other.x', false));      // the first channel with it keeps it
    assert.ok(claim(m, a, 'musictv', 'a.x', true));
    assert.ok(!claim(m, a, 'musictv', 'b.x', true));        // two channels give it: neither
    assert.strictEqual(m.musictv, false);
    assert.ok(!claim(m, a, 'musictv', 'c.x', true));
    assert.ok(claim(m, a, 'musictv', 'music.x', false));     // a channel whose own name it is still takes it
  });
});

check('helper: Cyrillic, time-shifted and other names find their own guide', () => new Promise((resolve, reject) => {
  const ch = (id, names) => '<channel id="' + id + '">' + names.map((n) => '<display-name lang="ru">' + n + '</display-name>').join('') + '</channel>';
  const xml = '<?xml version="1.0"?><tv>' + [
    ch('tnt4.ru', ['ТНТ4']), ch('ntv4.ru', ['НТВ +4']), ch('cmhorror.ru', ['CineMan Ужасы']), ch('cmcomedy.ru', ['CineMan Комедия']),
    ch('itv1.uk', ['ITV1']), ch('itv1p1.uk', ['ITV +1']), ch('perviy.ru', ['Первый канал', 'Channel One Russia']),
    ch('a.x', ['Alpha Music', 'Music TV']), ch('b.x', ['Beta Music', 'Music TV']), ch('ent.x', ['&#1052;&#1080;&#1088;'])
  ].join('') + '</tv>';
  const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/xml' }); r.end(xml); });
  srv.listen(0, '127.0.0.1', () => {
    const playlist = ['НТВ +4', 'ТНТ4', 'CineMan Комедия', 'CineMan Ужасы', 'ITV1', 'ITV +1', 'Channel One Russia', 'Music TV', 'Мир'];
    const names = {}; playlist.forEach((n) => { names[G.norm(n)] = 0; });
    const now = Date.now();
    const msg = { sources: [{ url: 'http://127.0.0.1:' + srv.address().port + '/g.xml', label: 'guide' }], ids: [], past: {}, names: names, from: now - 86400e3, recent: now - 3 * 3600e3, to: now + 3 * 86400e3 };
    const job = G.start({ pl: 'gs', kind: 'main', sig: 's1', msg: msg }, () => {});
    const t0 = Date.now();
    (function wait() {
      if (job.phase !== 'done' && job.phase !== 'error' && Date.now() - t0 < 10000) return setTimeout(wait, 50);
      srv.close();
      try {
        assert.strictEqual(job.phase, 'done', job.error);
        const meta = JSON.parse(fs.readFileSync(path.join(process.env.TIVIBRO_GUIDE_DIR, G.keyOf('gs', 'main'), 'meta.json'), 'utf8'));
        const m = (n) => meta.matches[G.norm(n)];
        assert.strictEqual(m('НТВ +4'), 'ntv4.ru'); assert.strictEqual(m('ТНТ4'), 'tnt4.ru');
        assert.strictEqual(m('CineMan Комедия'), 'cmcomedy.ru'); assert.strictEqual(m('CineMan Ужасы'), 'cmhorror.ru');
        assert.strictEqual(m('ITV1'), 'itv1.uk'); assert.strictEqual(m('ITV +1'), 'itv1p1.uk');
        assert.strictEqual(m('Channel One Russia'), 'perviy.ru', 'a second display name counts');
        assert.ok(!m('Music TV'), 'a name two channels share goes to neither');
        assert.strictEqual(m('Мир'), 'ent.x', 'numeric entities are read');
        resolve();
      } catch (e) { reject(e); }
    })();
  });
}));

(async () => {
  for (const [name, fn] of checks) {
    try { await fn(); console.log('PASS ' + name); } catch (e) { fails++; console.error('FAIL ' + name + ': ' + e.message); }
  }
  fs.rmSync(process.env.TIVIBRO_GUIDE_DIR, { recursive: true, force: true });
  if (fails) process.exitCode = 1; else console.log('all guide script checks passed');
})();
