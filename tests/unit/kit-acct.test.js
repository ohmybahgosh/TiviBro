/* The Plex views (plexview.js, plexpage.js, plextop.js, plexphone.js, plexshelf.js) are shared with Jellyfin, which
   hands them its own account object (plexkit.js K.acct).  Everything they ask of the account must be there for
   Jellyfin too (issues #440 and #444: Plex.editionTag was missing, and Jellyfin's posters stopped drawing).
     node tests/unit/kit-acct.test.js */
'use strict';
const fs = require('fs'), path = require('path');
const js = (f) => fs.readFileSync(path.join(__dirname, '../../app/js', f), 'utf8');
// The names in a module's returned object: `key: value` pairs after the last top-level "return {".
function exported(src) {
  const at = src.lastIndexOf('\n  return {'), body = src.slice(at);
  const names = new Set(); body.replace(/(?:^|[{,\s])([A-Za-z_]\w*)\s*:/g, (m, k) => { names.add(k); return m; });
  return names;
}
const jf = exported(js('jellyfin.js'));
let fail = 0;
['plexview.js', 'plexpage.js', 'plextop.js', 'plexphone.js', 'plexshelf.js'].forEach((f) => {
  const src = js(f);
  if (!/var Plex = K\.acct/.test(src)) return;
  const used = new Set((src.match(/\bPlex\.([A-Za-z_]\w*)/g) || []).map((x) => x.slice(5)));
  const missing = [...used].filter((k) => !jf.has(k));
  console.log((missing.length ? 'FAIL ' : 'PASS ') + f + ': Jellyfin has every Plex.x it asks for' + (missing.length ? '  missing ' + missing.join(', ') : ''));
  if (missing.length) fail++;
});
if (fail) process.exit(1);
console.log('all kit account checks passed');
