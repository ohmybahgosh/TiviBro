/* A Plex movie with Opus sound on an Android box (plexpage.js needsBoth/boxPlays): the box's own player decodes the
   sound, so VP9 or AV1 the box decodes plays as the file is instead of going to the server's converter (the onn 4K
   Pro stuttered on a far server converting it).  On an LG TV the server still converts it.
     node tests/unit/plex-box-opus.test.js */
'use strict';
const fs = require('fs'), vm = require('vm');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + x)); if (!c) fails++; };
const src = fs.readFileSync('app/js/plexpage.js', 'utf8');
// The two functions and the patterns they use, as they are in the file.
const pick = (re) => { const m = re.exec(src); if (!m) throw new Error('not found: ' + re); return m[0]; };
const code = pick(/var TV_SOUND = [^\n]+\n/) + pick(/  function needsBoth\(v\)[^\n]+\n/) + pick(/  function boxPlays\(v\) \{[\s\S]*?\n  \}\n/);
function run(platform, vdec) {
  const ctx = { Platform: platform, Caps: { boxVideo: () => vdec } };
  vm.createContext(ctx); vm.runInContext(code + 'this.needsBoth = needsBoth;', ctx);
  return ctx.needsBoth;
}
const vp9 = { videoCodec: 'vp9', audioCodec: 'opus' }, av1 = { videoCodec: 'av1', audioCodec: 'opus' };
let n = run({ box: false }, null);
ok('LG TV: VP9 with Opus goes to the server\'s converter', n(vp9) === true);
n = run({ box: true }, { hevc: true, hevc10: true, av1: true, vp9: true });
ok('box decoding VP9: VP9 with Opus plays as it is', n(vp9) === false);
ok('box decoding AV1: AV1 with Opus plays as it is', n(av1) === false);
n = run({ box: true }, { hevc: true, hevc10: true, av1: false, vp9: true });
ok('box without AV1: AV1 with Opus still converted', n(av1) === true);
n = run({ box: true }, { hevc: true, hevc10: true });
ok('box app that doesn\'t say: VP9 plays, AV1 converted', n(vp9) === false && n(av1) === true);
ok('box: H.264 with Opus was already played as it is', n({ videoCodec: 'h264', audioCodec: 'opus' }) === false);
console.log(fails ? fails + ' failed' : 'all Plex box Opus checks passed');
process.exit(fails ? 1 : 0);
