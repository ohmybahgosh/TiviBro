/* Every inline script on tivibro.app parses.  A stray apostrophe in a quoted string stopped tivibro.app/tv dead on
   "Finding the newest TiviBro…" in Downloader (alpha 279). */
'use strict';
const fs = require('fs'), path = require('path');
let fail = 0, n = 0;
function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) { walk(p); continue; }
    if (!/\.html$/.test(f)) continue;
    const s = fs.readFileSync(p, 'utf8'), re = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g;
    let m;
    while ((m = re.exec(s))) {
      if (/type=["'](?!text\/javascript)/.test(m[1])) continue;      // JSON-LD and the like
      n++;
      try { new Function(m[2]); } catch (e) { fail++; console.log('FAIL ' + path.relative(process.cwd(), p) + ': ' + e.message); }
    }
  }
}
walk(path.join(__dirname, '..', '..', 'site'));
console.log(fail ? fail + ' FAILED' : 'all ' + n + ' site scripts parse');
process.exit(fail ? 1 : 0);
