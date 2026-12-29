// The curves offered over HTTPS (service/tlscurves.js, discussion #500): 'auto' on Node 8.6 to 9, left alone elsewhere.
'use strict';
const T = require('../../service/tlscurves.js');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + x : '')); if (!c) fail++; };
const run = (v) => { const tls = { DEFAULT_ECDH_CURVE: 'prime256v1' }; T.apply(tls, v); return tls.DEFAULT_ECDH_CURVE; };
ok('Node 8.12 (webOS 5 and 6) offers every curve', run('v8.12.0') === 'auto');
ok('Node 9 too', run('v9.11.2') === 'auto');
ok('Node 8.5 and older are left alone (no auto there)', run('v8.5.0') === 'prime256v1');
ok('Node 0.12 and 4 (webOS 3 and 4) are left alone', run('v0.12.2') === 'prime256v1' && run('v4.8.7') === 'prime256v1');
ok('Node 10 and newer already offer them', run('v20.12.2') === 'prime256v1');
// The real module on this Node: setting it doesn't throw and an HTTPS context still builds.
const tls = require('tls'), was = tls.DEFAULT_ECDH_CURVE;
T.apply(tls, 'v8.12.0');
ok('a context builds with auto', (() => { try { tls.createSecureContext({}); return true; } catch (e) { return false; } })());
tls.DEFAULT_ECDH_CURVE = was;
console.log(fail ? fail + ' failed' : 'all TLS curve checks passed');
process.exit(fail ? 1 : 0);
