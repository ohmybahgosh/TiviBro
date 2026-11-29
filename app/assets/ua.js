// ua.js: the JSON work for usb-audio.sh, run with the TV's own node.
// Plain ES5 so it runs on the oldest node a webOS TV ships.
//
//   node ua.js list            getConfigs answer on stdin: profile.list, one per line
//   node ua.js stock           fullDump answer on stdin: LG's own profile.list (first line "found")
//   node ua.js array           lines on stdin: a JSON array of strings
//   node ua.js override DB     configd's saved file: "none", or "set" and the saved value
//   node ua.js clean DB OUT ALLOWED...
//                              writes OUT: DB without its profile.list override, only
//                              when the saved value is one of the ALLOWED JSON arrays.
//                              Prints cleaned, absent or other.
//   node ua.js tone FILE SECONDS both|left|right
//                              a test tone: 48 kHz, 16 bit stereo, about -6 dBFS
//
// Exit codes: 0 fine, 2 not JSON or the call failed, 3 not there, 4 not a
// list of strings, 5 a value this app didn't write, 6 a check failed.
'use strict';
var fs = require('fs');

var KEY = 'profile.list';

function stdin() {
    try { return fs.readFileSync('/dev/stdin', 'utf8'); } catch (e) { return ''; }
}
function parse(text) {
    try { return JSON.parse(text); } catch (e) { return undefined; }
}
function fail(code, why) {
    if (why) { process.stderr.write(why + '\n'); }
    process.exit(code);
}
function isStrings(a) {
    if (Object.prototype.toString.call(a) !== '[object Array]') { return false; }
    for (var i = 0; i < a.length; i++) {
        if (typeof a[i] !== 'string' || a[i] === '' || /[\n\r]/.test(a[i])) { return false; }
    }
    return true;
}
function print(a) {
    for (var i = 0; i < a.length; i++) { process.stdout.write(a[i] + '\n'); }
}
function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

function list() {
    var d = parse(stdin());
    if (!d || d.returnValue !== true || !d.configs) { fail(2, 'configd did not answer'); }
    if (!Object.prototype.hasOwnProperty.call(d.configs, KEY)) { fail(3, KEY + ' is not there'); }
    if (!isStrings(d.configs[KEY])) { fail(4, KEY + ' is not a list of names'); }
    print(d.configs[KEY]);
}

// fullDump's configs: a list of layers, each { "<layer folder>": { "<file>.json":
// { "data": {...} } } }.  Some builds name the file in the key instead:
// { "<folder>/profile.json": { "data": {...} } }.  The last layer that sets
// it wins, as in configd.
function stock() {
    var d = parse(stdin());
    if (!d || d.returnValue !== true || Object.prototype.toString.call(d.configs) !== '[object Array]') {
        fail(2, 'configd did not answer');
    }
    var found;
    function look(data) {
        if (data && typeof data === 'object' && Object.prototype.hasOwnProperty.call(data, 'list')) {
            found = data.list;
        }
    }
    for (var i = 0; i < d.configs.length; i++) {
        var layer = d.configs[i];
        if (!layer || typeof layer !== 'object') { continue; }
        for (var path in layer) {
            if (!Object.prototype.hasOwnProperty.call(layer, path)) { continue; }
            var v = layer[path];
            if (!v || typeof v !== 'object') { continue; }
            if (/(^|[\/.])profile(\.json)?$/.test(path) && v.data) { look(v.data); }
            if (v['profile.json'] && v['profile.json'].data) { look(v['profile.json'].data); }
        }
    }
    if (found === undefined) { fail(3, 'no layer sets ' + KEY); }
    if (!isStrings(found)) { fail(4, 'LG\'s ' + KEY + ' is not a list of names'); }
    process.stdout.write('found\n');
    print(found);
}

function array() {
    var lines = stdin().split('\n');
    var out = [];
    for (var i = 0; i < lines.length; i++) {
        if (lines[i] !== '') { out.push(lines[i]); }
    }
    if (!isStrings(out)) { fail(4, 'not a list of names'); }
    process.stdout.write(JSON.stringify(out) + '\n');
}

function readDb(file) {
    var text;
    try { text = fs.readFileSync(file, 'utf8'); } catch (e) { fail(3, 'cannot read ' + file); }
    var d = parse(text);
    if (!d || typeof d !== 'object' || Object.prototype.toString.call(d) === '[object Array]') {
        fail(2, file + ' is not valid JSON');
    }
    return d;
}
function usr(d) {
    var c = d['com.webos.service.config'];
    return c && Object.prototype.toString.call(c.usrDefined) === '[object Array]' ? c.usrDefined : null;
}
function saved(d) {
    var p = d.profile;
    return p && typeof p === 'object' && Object.prototype.hasOwnProperty.call(p, 'list') ? p.list : undefined;
}

function override(file) {
    var d = readDb(file);
    var u = usr(d);
    var listed = !!u && u.indexOf(KEY) >= 0;
    var v = saved(d);
    if (!listed && v === undefined) { process.stdout.write('none\n'); return; }
    process.stdout.write('set\n' + JSON.stringify(v === undefined ? null : v) + '\n');
}

function clean(file, out, allowed) {
    var d = readDb(file);
    var u = usr(d);
    var listed = !!u && u.indexOf(KEY) >= 0;
    var v = saved(d);
    if (!listed && v === undefined) { process.stdout.write('absent\n'); return; }
    var ok = false;
    for (var i = 0; i < allowed.length; i++) {
        var a = parse(allowed[i]);
        if (a !== undefined && same(a, v)) { ok = true; }
    }
    if (!ok) { process.stdout.write('other\n'); process.exit(5); }

    // The same file without the entry: everything else as it was
    var want = JSON.parse(JSON.stringify(d));
    if (listed) {
        var nu = [];
        var wu = want['com.webos.service.config'].usrDefined;
        for (var j = 0; j < wu.length; j++) { if (wu[j] !== KEY) { nu.push(wu[j]); } }
        want['com.webos.service.config'].usrDefined = nu;
    }
    if (v !== undefined) {
        delete want.profile.list;
        var left = false;
        for (var k in want.profile) { if (Object.prototype.hasOwnProperty.call(want.profile, k)) { left = true; } }
        if (!left) { delete want.profile; }
    }

    // Check that the only difference is the removed entry: put it back in a
    // copy and compare with the original, key by key
    var back = JSON.parse(JSON.stringify(want));
    if (listed) { back['com.webos.service.config'].usrDefined = u.slice(0); }
    if (v !== undefined) {
        if (!back.profile) { back.profile = {}; }
        back.profile.list = v;
    }
    if (!sameDeep(back, d)) { fail(6, 'the cleaned file would differ in more than the one entry'); }

    var text = JSON.stringify(want, null, 4) + '\n';
    try { fs.writeFileSync(out, text); } catch (e) { fail(6, 'cannot write ' + out); }
    var again = parse(fs.readFileSync(out, 'utf8'));
    if (!again || !same(again, want)) { fail(6, out + ' did not read back the same'); }
    process.stdout.write('cleaned\n');
}

// Deep equality that ignores key order (configd rewrites the file in its own order)
function sameDeep(a, b) {
    if (a === b) { return true; }
    if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') { return false; }
    var aa = Object.prototype.toString.call(a) === '[object Array]';
    var ba = Object.prototype.toString.call(b) === '[object Array]';
    if (aa !== ba) { return false; }
    if (aa) {
        if (a.length !== b.length) { return false; }
        for (var i = 0; i < a.length; i++) { if (!sameDeep(a[i], b[i])) { return false; } }
        return true;
    }
    var ka = Object.keys(a), kb = Object.keys(b);
    if (ka.length !== kb.length) { return false; }
    for (var j = 0; j < ka.length; j++) {
        if (!Object.prototype.hasOwnProperty.call(b, ka[j]) || !sameDeep(a[ka[j]], b[ka[j]])) { return false; }
    }
    return true;
}

function tone(file, seconds, side) {
    var rate = 48000;
    var n = Math.round(rate * (parseFloat(seconds) || 3));
    var fade = Math.round(rate * 0.05);
    var bytes = n * 4;
    var buf = Buffer.alloc ? Buffer.alloc(44 + bytes) : new Buffer(44 + bytes);
    if (!Buffer.alloc) { buf.fill(0); }
    buf.write('RIFF', 0, 'ascii');
    buf.writeUInt32LE(36 + bytes, 4);
    buf.write('WAVEfmt ', 8, 'ascii');
    buf.writeUInt32LE(16, 16);
    buf.writeUInt16LE(1, 20);
    buf.writeUInt16LE(2, 22);
    buf.writeUInt32LE(rate, 24);
    buf.writeUInt32LE(rate * 4, 28);
    buf.writeUInt16LE(4, 32);
    buf.writeUInt16LE(16, 34);
    buf.write('data', 36, 'ascii');
    buf.writeUInt32LE(bytes, 40);
    var left = side !== 'right', right = side !== 'left';
    for (var i = 0; i < n; i++) {
        var g = 1;
        if (i < fade) { g = i / fade; } else if (i > n - fade) { g = (n - i) / fade; }
        var s = Math.round(Math.sin(2 * Math.PI * 660 * i / rate) * 16384 * g);
        buf.writeInt16LE(left ? s : 0, 44 + i * 4);
        buf.writeInt16LE(right ? s : 0, 46 + i * 4);
    }
    fs.writeFileSync(file, buf);
}

var a = process.argv.slice(2);
switch (a[0]) {
case 'list': list(); break;
case 'stock': stock(); break;
case 'array': array(); break;
case 'override': override(a[1]); break;
case 'clean': clean(a[1], a[2], a.slice(3)); break;
case 'tone': tone(a[1], a[2], a[3]); break;
default: fail(2, 'usage: node ua.js list|stock|array|override DB|clean DB OUT ALLOWED...|tone FILE SECONDS SIDE');
}
