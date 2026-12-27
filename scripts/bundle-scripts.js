#!/usr/bin/env node
/* One file of the app's scripts, for the Android TV package:  js/tivibro.js in place of over a hundred.
     node scripts/bundle-scripts.js <app folder>   (android/tv/build.gradle.kts runs it on its copy of app/)
   Android's WebView fetches each script from the app one by one at every start, and never keeps compiled scripts that
   come from inside an app (Chromium issues 40285967 and 526601587), so many files cost far more there than one.
   Not for the LG package: webOS keeps compiled scripts by file (scripts/script-versions.js), and one file would be
   compiled whole again after every update.
   The files are joined as they are, in the page's order, each under a comment with its name.  Not minified: the
   guide's worker is made from functions' own text.  The scripts up to the dictionaries (index.html's langs:end) stay
   on their own: compat.js says on screen why a start failed, and I18n.boot writes its tag while the page is read. */
'use strict';
const fs = require('fs'), path = require('path');
const MARK = '<!-- langs:end -->', OUT = 'js/tivibro.js';

/* The page with one tag for the scripts after MARK, the joined text, and the files in it.  read(file): its text.
   Throws when the page isn't as expected, so the build stops rather than leave a script out. */
function bundle(html, read) {
  const at = html.indexOf(MARK);
  if (at < 0) throw new Error('index.html has no ' + MARK);
  const head = html.slice(0, at + MARK.length), rest = html.slice(at + MARK.length);
  const run = /^\s*(?:<script src="[^"]+"><\/script>\s*)+/.exec(rest);
  if (!run) throw new Error('index.html has no scripts after ' + MARK);
  const files = [];
  run[0].replace(/src="([^"]+)"/g, (all, f) => { files.push(f); return all; });
  const after = rest.slice(run[0].length);
  if (/<script\b/i.test(after)) throw new Error('index.html has another kind of script tag among the app\'s scripts: ' + after.trim().slice(0, 80));
  // The line break ends a last // comment, the semicolon a last statement.
  const js = files.map((f) => '/* ' + f + ' */\n' + read(f) + '\n;\n').join('');
  return { html: head + '\n<script src="' + OUT + '"></script>\n' + after, js: js, files: files };
}

if (require.main === module) {
  const dir = process.argv[2];
  if (!dir) { console.error('Usage: node scripts/bundle-scripts.js <app folder>'); process.exit(2); }
  const page = path.join(dir, 'index.html');
  const r = bundle(fs.readFileSync(page, 'utf8'), (f) => fs.readFileSync(path.join(dir, f), 'utf8'));
  fs.writeFileSync(path.join(dir, OUT), r.js);
  fs.writeFileSync(page, r.html);
  r.files.forEach((f) => fs.unlinkSync(path.join(dir, f)));
  console.log(r.files.length + ' scripts in ' + OUT);
}

module.exports = { bundle };
