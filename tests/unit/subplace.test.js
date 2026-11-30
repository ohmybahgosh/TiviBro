/* Where subtitle lines go (app/js/subplace.js): the top when the file says so ({\an8}, ASS \an7-9 or \a5-7,
   WebVTT line:0), drawn in a second box; the rest at the bottom; everything at the top in the intro or credits. */
'use strict';
const vm = require('vm'), fs = require('fs'), path = require('path');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };
function el() { return { className: '', style: {}, children: [], parentNode: null, textContent: '', appendChild(c) { c.parentNode = this; this.children.push(c); } }; }
const ctx = { console, document: { createElement: el }, VTTCue: function (s, e, t) { this.startTime = s; this.endTime = e; this.text = t; this.line = 'auto'; } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/subplace.js'), 'utf8') + '\nthis.SubPlace = SubPlace;', ctx);
const S = ctx.SubPlace;
ok('{\\an8} is the top', S.fromTags('{\\an8}Sign text') && S.fromTags('{\\pos(10,10)\\an9}x'));
ok('{\\an2} and plain text are not', !S.fromTags('{\\an2}x') && !S.fromTags('Hello') && !S.fromTags('{\\a56}x'));
ok('old-style \\a6 is the top', S.fromTags('{\\a6}x') && !S.fromTags('{\\a2}x'));
ok('WebVTT line:0 and line:10% are the top, line:-1 and 90% are not', S.fromVtt('00:01.000 --> 00:02.000 line:0') && S.fromVtt('x --> y line:10%') && !S.fromVtt('x --> y line:-1') && !S.fromVtt('x --> y line:90%') && !S.fromVtt('x --> y'));
const c = S.cue(1, 2, S.mark('Up there', true));
ok('a cue shows no marker and keeps its place', c.text === 'Up there' && c.line === 0 && c._top === true && S.is(S.lineOf(c)));
const stage = el(), box = el(); box.className = 'subs-captions'; stage.appendChild(box);
S.show(box, [S.mark('Sign', true), 'Dialogue']);
ok('bottom lines in the box, top ones in a second box', box._subText === 'Dialogue' && box._top && box._top._subText === 'Sign' && /sub-top/.test(box._top.className) && box._top.parentNode === stage);
S.show(box, ['Only dialogue']);
ok('the top box empties and hides', box._top._subText === '' && box._top.style.display === 'none' && box._subText === 'Only dialogue');
ctx.Skipper = { zone: () => 'credits' };
S.show(box, ['In the credits']);
ok('in the intro or credits every line goes to the top', box._top._subText === 'In the credits' && box._subText === '');
console.log(fail ? fail + ' subtitle placement test(s) failed' : 'all subtitle placement tests passed');
process.exit(fail ? 1 : 0);
