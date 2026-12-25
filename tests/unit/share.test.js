/* Your set-up shared between devices from the phone app (app/js/share.js): playlists found by the same login on
   another device, copied with their edits, a new login or a deletion on the one that matches, a guide source, and parts
   of Settings, with nothing else carried over.
     node tests/unit/share.test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? '  ' + JSON.stringify(x).slice(0, 300) : '')); if (!c) fail++; };

// One device: its settings, edits, storage and what Settings would do (WebEdit.run).
function device(settings, edits, opts) {
  opts = opts || {};
  const mem = {}, runs = [], reloads = [];
  const ctx = {
    console, JSON, Promise, Math, Date, String, Object, Array, RegExp,
    setTimeout: (f) => { reloads.push(f); return 1; },
    localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } },
    location: { reload: () => { ctx.reloaded = (ctx.reloaded || 0) + 1; } },
    Log: { info() {}, warn() {} },
    Platform: opts.box ? { box: {} } : undefined,
    Store: {
      settings, frozen: false, freeze() { this.frozen = true; },
      isFile: (u) => /^tivibro-file:[a-f0-9]{16}$/.test(String(u || '')),
      fileEdits: (id) => edits[id] || {},
      fileCall: (route, b) => (route === '/live/file-pack' ? Promise.resolve({ gz: 'GZ:' + b.u }) : Promise.resolve({ ok: true, got: b })),
      upsertPlaylist(p) { const i = settings.playlists.findIndex((x) => x.id === p.id); if (i >= 0) settings.playlists[i] = p; else settings.playlists.push(p); }
    },
    WebEdit: { run: (type, a) => { runs.push([type, a]); return Promise.resolve({ msg: type + ' done' }); } }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/share.js'), 'utf8') + '\nthis.Share = Share;', ctx);
  return { S: ctx.Share, mem, runs, reloads, ctx, settings };
}

(async () => {
  const living = device({ active: 'a1', theme: 'oled', textSize: 'l', keymap: { full: { red: 'record' } }, saverLooks: ['globe'], playlists: [
    { id: 'a1', name: 'Nova', type: 'xtream', server: 'http://Provider.example:80', user: 'Ann', pass: 'secret' },
    { id: 'a2', name: 'Portal', type: 'stalker', portal: 'http://portal.example/c/', mac: '00:1a:79:12:34:56' },
    { id: 'a3', name: 'Kids file', type: 'm3u', m3u: 'tivibro-file:0123456789abcdef' }] },
  { a1: { favs: ['x1'], hiddenGroups: { 5: 1 }, names: { x1: 'News' } } });

  // ---- finding the same playlist ----
  const k1 = living.S.keyOf({ type: 'xtream', server: 'provider.example', user: 'ann' });
  ok('the same login with or without http:// and :80 is the same playlist', k1 === living.S.keyOf(living.settings.playlists[0]), k1);
  ok('a portal by its MAC, whatever its case', living.S.keyOf({ type: 'stalker', portal: 'portal.example/c/', mac: '00:1A:79:12:34:56' }) === living.S.keyOf(living.settings.playlists[1]));
  const l = living.S.ask({ op: 'list' });
  ok('the list names each playlist and its key', l.playlists.length === 3 && l.playlists[0].active && l.playlists[0].key === k1);
  ok('...and never its password', !JSON.stringify(l).includes('secret'));

  // ---- copying a playlist ----
  const ex = await living.S.ask({ op: 'export', id: 'a1' });
  ok('an export carries the login and every edit', ex.playlist.pass === 'secret' && ex.edits.favs[0] === 'x1' && ex.edits.names.x1 === 'News');
  const exFile = await living.S.ask({ op: 'export', id: 'a3' });
  ok('a playlist sent as a file carries the file', exFile.gz === 'GZ:tivibro-file:0123456789abcdef');

  const bedroom = device({ active: 'b1', theme: 'paper', playlists: [{ id: 'b1', name: 'Other', type: 'm3u', m3u: 'http://other.example/list.m3u' }] }, {});
  const im = await bedroom.S.ask({ op: 'import', playlist: ex.playlist, edits: ex.edits, replace: true });
  const saved = JSON.parse(bedroom.mem['tivibro.settings']), added = saved.playlists[1];
  ok('import adds it with its own id', saved.playlists.length === 2 && added.name === 'Nova' && added.id !== 'a1' && !im.replaced, saved.playlists.map((p) => p.id));
  ok('...with its edits under that id, before TiviBro reads them', JSON.parse(bedroom.mem['tivibro.edits.' + added.id]).favs[0] === 'x1');
  ok('...the first playlist stays first unless asked', saved.active === 'b1');
  ok('...and TiviBro starts again', bedroom.ctx.Store.frozen && bedroom.reloads.length === 1 && (bedroom.reloads[0](), bedroom.ctx.reloaded === 1));

  const kitchen = device({ active: 'c1', playlists: [{ id: 'c1', name: 'Nova here', type: 'xtream', server: 'http://provider.example', user: 'ann', pass: 'old' }] }, {});
  const keep = await kitchen.S.ask({ op: 'import', playlist: ex.playlist, edits: ex.edits, replace: false });
  ok('a TV that has it already keeps its own when not told to replace', keep.have === 1 && !kitchen.mem['tivibro.settings'] && !kitchen.reloads.length);
  const rep = await kitchen.S.ask({ op: 'import', playlist: ex.playlist, edits: ex.edits, replace: true, use: true });
  const ks = JSON.parse(kitchen.mem['tivibro.settings']);
  ok('replace: the same playlist set up as the other, keeping its place', rep.replaced && ks.playlists.length === 1 && ks.playlists[0].id === 'c1' && ks.playlists[0].pass === 'secret' && JSON.parse(kitchen.mem['tivibro.edits.c1']).hiddenGroups['5'] === 1);
  ok('a playlist that isn\'t one is refused', await Promise.resolve().then(() => kitchen.S.ask({ op: 'import', playlist: { type: 'ftp' } })).then(() => false, () => true));

  // ---- a new login, a deletion ----
  const lg = await kitchen.S.ask({ op: 'login', match: k1, fields: { server: 'http://new.example', user: 'ann', pass: 'new' } });
  ok('a new login goes to the playlist with that key, tested as in Settings', lg.found === 1 && kitchen.runs[0][0] === 'updatePlaylist' && kitchen.runs[0][1].id === 'c1' && kitchen.runs[0][1].pass === 'new');
  ok('a device without it says so', (await bedroom.S.ask({ op: 'login', match: 'xtream|nowhere|x', fields: {} })).found === 0);
  const rm = await living.S.ask({ op: 'remove', match: living.S.keyOf(living.settings.playlists[1]) });
  ok('delete: the matching playlist, through Settings\' own delete', rm.found === 1 && living.runs[0][0] === 'deletePlaylist' && living.runs[0][1].id === 'a2');

  // ---- a guide source ----
  const g = living.S.ask({ op: 'guide', url: 'http://epg.example/g.xml.gz', match: k1 });
  ok('a guide source goes to the same playlist', /added/.test(g.msg) && living.settings.playlists[0].epgSources[0].url === 'http://epg.example/g.xml.gz');
  ok('...once', living.S.ask({ op: 'guide', url: 'http://epg.example/g.xml.gz', match: k1 }).had === 1);
  bedroom.S.ask({ op: 'guide', url: 'http://epg.example/g.xml.gz', match: 'xtream|nowhere|x' });
  ok('...or to the first playlist on a TV without it', bedroom.settings.playlists[0].epgSources.length === 1);
  ok('...and only a web address', await Promise.resolve().then(() => living.S.ask({ op: 'guide', url: 'ftp://x' })).then(() => false, () => true));

  // ---- parts of Settings ----
  const out = living.S.ask({ op: 'settings-out', parts: ['look', 'remote', 'nonsense'] });
  ok('settings out: the parts asked for, the screensaver with Appearance', out.parts.look.theme === 'oled' && out.parts.look.textSize === 'l' && out.parts.look.saverLooks[0] === 'globe' && out.parts.remote.keymap && !out.parts.nonsense);
  ok('...never a playlist or a login', !JSON.stringify(out).includes('secret') && !out.parts.look.playlists);
  const box = device({ active: 'd1', theme: 'paper', keymap: { full: {} }, playlists: [{ id: 'd1', type: 'm3u', m3u: 'http://x/y.m3u' }] }, {}, { box: true });
  out.parts.look.playlists = [{ id: 'evil' }];        // something that isn't Appearance's is left out
  const sin = box.S.ask({ op: 'settings-in', platform: out.platform, parts: out.parts });
  const bs = JSON.parse(box.mem['tivibro.settings']);
  ok('settings in: Appearance taken', bs.theme === 'oled' && bs.textSize === 'l' && bs.saverLooks[0] === 'globe');
  ok('...the playlists left alone', bs.playlists.length === 1 && bs.playlists[0].id === 'd1');
  ok('...a TV\'s remote buttons not put on a box', JSON.stringify(bs.keymap) === '{"full":{}}' && sin.skipped[0] === 'remote');
  ok('...and TiviBro starts again', box.reloads.length === 1);

  console.log(fail ? fail + ' FAILED' : 'all share checks passed');
  process.exit(fail ? 1 : 0);
})();
