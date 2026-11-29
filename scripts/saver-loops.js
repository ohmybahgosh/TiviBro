#!/usr/bin/env node
/* The screensaver's northern lights and nebula as seamless video loops (service/saverclips.js downloads them, the
   looks play them).  Their shaders (app/js/saverfx.js LOOPS) are too heavy for a TV's graphics chip, so they are
   drawn here instead: 1920x1080, 30 frames a second, 46 seconds, the last 6 faded into the first, so 40 seconds
   that loop with no seam.  Prints each file's size and SHA-256 for saverclips.js.
     node scripts/saver-loops.js <out dir> [aurora] [nebula]
   Needs Playwright with Chromium (WebGL through SwiftShader is fine, only slow) and ffmpeg with libx264. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), crypto = require('crypto');
const { chromium } = require('playwright');
const out = path.resolve(process.argv[2] || 'saver-loops'), names = process.argv.slice(3).length ? process.argv.slice(3) : ['aurora', 'nebula'];
const FPS = 30, SECONDS = 46, FADE = 6, W = 1920, H = 1080;

/* The frames as a loop: the last FADE seconds (read as a second input, from their own first frame) faded into the
   start.  Two inputs rather than one split: a split held a whole minute of 1080p frames in memory. */
function encode(dir, file) {
  const keep = SECONDS - FADE, seq = path.join(dir, 'f%05d.jpg');
  cp.execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', seq, '-framerate', String(FPS), '-start_number', String(keep * FPS), '-i', seq,
    '-filter_complex', `[0:v]trim=end_frame=${keep * FPS},setpts=PTS-STARTPTS[a];[1:v]setpts=PTS-STARTPTS[b];[b][a]xfade=transition=fade:duration=${FADE}:offset=0,format=yuv420p[v]`,
    '-map', '[v]', '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.1', '-crf', '20', '-preset', 'slow', '-g', '60', '-movflags', '+faststart', file]);
}
// One loop: frames drawn and captured as JPEGs, then faded end-into-start and encoded.
async function render(page, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'loop-' + name + '-'));
  await page.evaluate((n) => new Promise((ok, no) => SaverFx.offline(document.getElementById('c'), n, (e, draw) => { if (e) return no(e.message); window.drawAt = draw; ok(); })), name);
  const canvas = await page.$('#c');
  for (let i = 0; i < FPS * SECONDS; i++) {
    await page.evaluate((t) => window.drawAt(t), i / FPS);
    await canvas.screenshot({ path: path.join(dir, 'f' + String(i).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 95 });
    if (i % 150 === 0) console.log(name, 'frame', i, 'of', FPS * SECONDS);
  }
  const file = path.join(out, name + '.mp4');
  encode(dir, file);
  fs.rmSync(dir, { recursive: true, force: true });
  const sha = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  console.log(name, fs.statSync(file).size, 'bytes', sha);
}

// --encode <frames dir> <name>: encode frames already drawn (after a failed encode).
if (process.argv[3] === '--encode') { encode(process.argv[4], path.join(out, process.argv[5] + '.mp4')); process.exit(0); }
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const page_ = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'loops-')), 'index.html');
  fs.writeFileSync(page_, `<!doctype html><body style="margin:0;background:#000"><canvas id="c" width="${W}" height="${H}"></canvas>` +
    `<script src="file://${path.join(__dirname, '../app/js/saverfx.js')}"></script></body>`);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
  const page = await b.newPage({ viewport: { width: W, height: H } });
  await page.goto('file://' + page_);
  for (const n of names) await render(page, n);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
