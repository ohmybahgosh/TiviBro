/* A backup carries the accounts and services kept apart from the settings (app/js/webedit.js Backup ACCOUNTS): My
   media's libraries and logins, Trakt and the TMDB token, the Plex and Jellyfin sign-ins, OpenSubtitles and their
   choices, so a restore on another TV or an Android box brings everything.  The Plex and Jellyfin client ids stay
   the device's own, and a backup from the other kind of device keeps this device's remote settings.
     node tests/unit/backup-accounts.test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? '  ' + JSON.stringify(x).slice(0, 300) : '')); if (!c) fail++; };
const J = (o) => JSON.stringify(o);
const web = fs.readFileSync(path.join(__dirname, '../../app/js/webedit.js'), 'utf8');
const SRC = web.slice(web.indexOf('var Backup = (function'), web.indexOf('})();', web.indexOf('var Backup = (function')) + 5);

// One device: its browser storage (mem), and whether it is an Android box.
function device(mem, android) {
  const localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
  const ctx = { console, localStorage, Promise, JSON, Log: { info() {}, warn() {} }, TIVIBRO_VERSION: '0.6.0', Platform: android ? { android: true } : undefined,
    Net: { active: false }, Store: { settings: JSON.parse(mem['tivibro.settings']), freeze() {}, fileEdits: () => ({}), isFile: () => false,
      bigGet: () => Promise.resolve(null), bigSet: () => Promise.resolve() } };
  vm.createContext(ctx);
  vm.runInContext(SRC + '\nthis.Backup = Backup;', ctx);
  return ctx.Backup;
}

(async () => {
  // An LG TV with everything set up.
  const lg = {
    'tivibro.settings': J({ playlists: [{ id: 'p1', type: 'xtream', server: 'http://prov.example', user: 'u', pass: 'p' }], active: 'p1', keymap: { full: { red: 'record' } }, remoteKind: 'magic' }),
    'tivibro.media': J({ sources: [{ id: 's1', kind: 'gdrive', key: 'service-account' }, { id: 's2', kind: 'smb', user: 'me', pass: 'pw' }], resume: { m1: { pos: 600 } }, tmdbToken: 'tok', trakt: { token: { access: 'tr' } }, preferences: { sort: 'added' } }),
    'tivibro.plex': J({ cid: 'lg-client', token: 'plex-token', servers: [{ id: 'srv' }], prefs: { view: 'grid' } }),
    'tivibro.jellyfin': J({ cid: 'lg-jf', servers: [{ id: 'jf', token: 'jt' }] }),
    'tivibro.subs': J({ key: 'os-key', user: 'os-user' }),
    'tivibro.mediaSection': 'shows', 'tivibro.audioMemo': J({ m1: 'fr' })
  };
  const b = await device(lg, false).create();
  ok('a backup from an LG TV says so', b.platform === 'webos', b.platform);
  ok('...and carries My media (libraries with logins, Drive, TMDB, Trakt, where each movie stopped)', b.accounts && /service-account/.test(b.accounts['tivibro.media']) && /"pw"/.test(b.accounts['tivibro.media']) && /tmdbToken/.test(b.accounts['tivibro.media']) && /600/.test(b.accounts['tivibro.media']), Object.keys(b.accounts || {}));
  ok('...Plex, Jellyfin, OpenSubtitles and the choices beside them', ['tivibro.plex', 'tivibro.jellyfin', 'tivibro.subs', 'tivibro.mediaSection', 'tivibro.audioMemo'].every((k) => b.accounts[k]), Object.keys(b.accounts));

  // Restored on a box that has its own Plex client id and its own remote settings.
  const box = { 'tivibro.settings': J({ playlists: [], keymap: { full: { ok: 'menu' } }, boxPlayer: true, boxPass: false }), 'tivibro.plex': J({ cid: 'box-client' }) };
  const r = await device(box, true).restore(JSON.parse(J(b)));
  const plex = JSON.parse(box['tivibro.plex']), jf = JSON.parse(box['tivibro.jellyfin']), media = JSON.parse(box['tivibro.media']), s = JSON.parse(box['tivibro.settings']);
  ok('restored on an Android box: the accounts come back', r.accounts >= 6 && media.sources.length === 2 && media.tmdbToken === 'tok' && media.trakt.token.access === 'tr' && JSON.parse(box['tivibro.subs']).key === 'os-key' && box['tivibro.mediaSection'] === 'shows', r);
  ok('...the Plex sign-in with this box\'s own client id', plex.token === 'plex-token' && plex.servers[0].id === 'srv' && plex.cid === 'box-client', plex);
  ok('...Jellyfin without the TV\'s client id (the box makes its own)', jf.servers[0].token === 'jt' && !('cid' in jf), jf);
  ok('...and the box\'s remote settings stay (an LG TV\'s colour buttons aren\'t on a box remote)', s.keymap.full.ok === 'menu' && !('remoteKind' in s) && s.playlists.length === 1, [s.keymap, s.remoteKind]);
  ok('...and the box\'s own player settings too', s.boxPlayer === true && s.boxPass === false, s);

  // Restored on another LG TV: the remote settings come too.
  const tv2 = { 'tivibro.settings': J({ playlists: [] }) };
  await device(tv2, false).restore(JSON.parse(J(b)));
  const s2 = JSON.parse(tv2['tivibro.settings']);
  ok('restored on another LG TV: its remote settings come with it', s2.keymap.full.red === 'record' && s2.remoteKind === 'magic', s2);

  // A backup from before accounts were in backups leaves this device's alone.
  const keep = { 'tivibro.settings': J({ playlists: [] }), 'tivibro.plex': J({ cid: 'x', token: 'mine' }) };
  const old = JSON.parse(J(b)); delete old.accounts; delete old.platform;
  await device(keep, false).restore(old);
  ok('an older backup without accounts leaves this TV\'s sign-ins alone', JSON.parse(keep['tivibro.plex']).token === 'mine', keep['tivibro.plex']);
})().catch((e) => ok('harness: ' + e.message, false)).then(() => {
  console.log(fail ? fail + ' backup account check(s) failed' : 'all backup account checks passed');
  process.exit(fail ? 1 : 0);
});
