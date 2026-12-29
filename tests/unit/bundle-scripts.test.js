/* The Android TV package loads the app's scripts as one file (scripts/bundle-scripts.js, run by android/tv's Gradle
   build): one request instead of over a hundred at every start.
     node tests/unit/bundle-scripts.test.js */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), vm = require('vm');
const ROOT = path.join(__dirname, '../..');
const { bundle } = require('../../scripts/bundle-scripts.js');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x).slice(0, 300) : '')); if (!c) fails++; };
const throws = (f) => { try { f(); return false; } catch (e) { return true; } };

const files = { 'js/a.js': 'var A = 1 // no semicolon, ends in a comment', 'js/b.js': '(function () { window.B = A + 1; })()', 'js/first.js': 'var F;' };
const read = (f) => { if (!(f in files)) throw new Error('missing ' + f); return files[f]; };
const html = '<script src="js/first.js"></script><!-- langs:end -->\n<script src="js/a.js"></script>\n<script src="js/b.js"></script>\n</body>';
const r = bundle(html, read);
ok('the scripts after the dictionaries become one tag, in the place they were', r.html === '<script src="js/first.js"></script><!-- langs:end -->\n<script src="js/tivibro.js"></script>\n</body>', r.html);
ok('the files taken in, in order', r.files.join() === 'js/a.js,js/b.js', r.files);
const ctx = { }; ctx.window = ctx; vm.createContext(ctx); vm.runInContext(r.js, ctx);
ok('they run in order, whatever one ends with', ctx.B === 2 && ctx.A === 1);
ok('each file is named in it, so an error line can be traced', r.js.indexOf('/* js/a.js */') >= 0 && r.js.indexOf('/* js/b.js */') > r.js.indexOf('/* js/a.js */'));
ok('a missing file stops the build', throws(() => bundle(html.replace('js/b.js', 'js/gone.js'), read)));
ok('a page without the marker stops the build', throws(() => bundle(html.replace('langs:end', 'x'), read)));
ok('something else between the scripts stops the build', throws(() => bundle(html.replace('</script>\n<script src="js/b', '</script>\n<script>x()</script><script src="js/b'), read)));

// The real app, as Gradle runs it on its copy.
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-bundle-'));
fs.cpSync(path.join(ROOT, 'app'), T, { recursive: true });
cp.execFileSync(process.execPath, [path.join(ROOT, 'scripts/bundle-scripts.js'), T]);
const page = fs.readFileSync(path.join(T, 'index.html'), 'utf8'), all = fs.readFileSync(path.join(T, 'js/tivibro.js'), 'utf8');
const left = (page.match(/<script\b[^>]*\ssrc="[^"]+"/g) || []).length;
ok('the real page loads a handful of files', left < 12, left);
ok('compat.js stays on its own, to say why when the rest does not start', /src="js\/compat\.js"/.test(page) && all.indexOf('/* js/compat.js */') < 0);
ok('the whole app is in the bundle and parses', !throws(() => new vm.Script(all)) && ['store', 'player', 'views', 'settings', 'app'].every((n) => all.indexOf('/* js/' + n + '.js */') >= 0));
ok('files in the bundle are not shipped twice; the ones loaded by name stay', !fs.existsSync(path.join(T, 'js/views.js')) && fs.existsSync(path.join(T, 'vendor/dash-4.7.4.min.js')) && fs.existsSync(path.join(T, 'js/lang/fi.js')));
const missing = (page.match(/src="([^"]+\.js)"/g) || []).map((s) => s.slice(5, -1)).filter((f) => !fs.existsSync(path.join(T, f)));
ok('every script the page loads is there', !missing.length, missing);
fs.rmSync(T, { recursive: true, force: true });
const gradle = fs.readFileSync(path.join(ROOT, 'android/tv/build.gradle.kts'), 'utf8');
ok('the Android TV build runs it', /bundle-scripts\.js/.test(gradle));
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
