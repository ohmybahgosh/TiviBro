/* A box whose system kills the converter with SIGSYS (issue #486, Fire TV on Android 9): once seen, the converter
   counts as failed for this run of the helper, so the app plays as it is instead of trying it on every channel.
     node tests/unit/ffmpeg-blocked.test.js */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-ffblock-'));
process.env.TIVIBRO_KV_DIR = path.join(tmp, 'store');
const fake = path.join(tmp, 'ffmpeg');
fs.writeFileSync(fake, '#!/bin/sh\necho "ffmpeg version 7.1.1-tb Copyright (c) the FFmpeg developers"\n', { mode: 0o755 });
process.env.TIVIBRO_FFMPEG = fake;
const F = require('../../service/ffmpeg.js');
const logs = []; F.setLog((o) => logs.push(o));
const status = () => new Promise((r) => F.status(r));
(async () => {
  ok('a converter that runs: ready', (await status()).state === 'ready');
  F.blocked('this box\'s system stops the audio converter (SIGSYS)');
  const s = await status();
  ok('after SIGSYS: failed, saying why', s.state === 'failed' && s.blocked === true && /SIGSYS/.test(s.error), s);
  ok('...logged once as a warning', logs.filter((l) => l.event === 'converter blocked by the system').length === 1);
  F.blocked('again'); ok('a second time: still one line', logs.filter((l) => l.event === 'converter blocked by the system').length === 1);
  const src = fs.readFileSync(path.join(__dirname, '../../service/convert.js'), 'utf8');
  ok('the converter\'s exit with SIGSYS calls it', /sig === 'SIGSYS'\) Ffmpeg\.blocked\(/.test(src));
  console.log(fail ? fail + ' failed' : 'all converter-blocked checks passed');
  process.exit(fail ? 1 : 0);
})();
