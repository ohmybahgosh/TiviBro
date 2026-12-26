// Sound the TV can't play: which track, convert or not, per TV year (app/js/caps.js, app/js/convert.js).
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };
const ctx = { console, setTimeout, clearTimeout, Promise, localStorage: { getItem() { return null; }, setItem() {} } };
ctx.window = ctx;
vm.createContext(ctx);
const src = (f) => fs.readFileSync(path.join(__dirname, '../../app/js', f), 'utf8');
vm.runInContext(src('util.js') + '\nthis.U = U;', ctx);
vm.runInContext(src('caps.js') + '\nthis.Caps = Caps;', ctx);
vm.runInContext(src('convert.js') + '\nthis.Convert = Convert;', ctx);
const { Caps, Convert } = ctx;

// A TV of a given year: what LG TVs are known to do, on top of a TV that claims everything.
const tv = (year, extra) => Caps.apply(Object.assign({ webos: year >= 2022 ? 22 : 6, year, mse: { ac3: true, eac3: true, dts: true, flac: true }, tv: { dts: true, flac: true }, containers: {} }, extra || {}));
const c2022 = tv(2022), c2020 = tv(2020), c2023 = tv(2023), c2019 = tv(2019);

// Caps.unplayable
ok('2022 (C2): DTS can\'t play', Caps.unplayable('dts', 6, c2022) === 'DTS');
ok('2020: DTS can\'t play', Caps.unplayable('dts', 6, c2020) === 'DTS');
ok('2023: DTS plays again', Caps.unplayable('dts', 6, c2023) === '');
ok('2019: DTS plays', Caps.unplayable('dts', 6, c2019) === '');
ok('ffmpeg\'s name for DTS (dca) is DTS', Caps.unplayable('dca', 6, c2022) === 'DTS');
ok('TrueHD never plays, any year', Caps.unplayable('truehd', 8, c2023) === 'Dolby TrueHD' && Caps.unplayable('truehd', 8, c2019) === 'Dolby TrueHD');
ok('MLP counts as TrueHD', Caps.unplayable('mlp', 6, c2023) === 'Dolby TrueHD');
ok('FLAC surround can\'t play, stereo FLAC can', Caps.unplayable('flac', 8, c2023) === 'FLAC surround' && Caps.unplayable('flac', 2, c2023) === '');
ok('Apple Lossless can\'t play on any webOS TV: converted', Caps.unplayable('alac', 2, c2023) === 'Apple Lossless (ALAC)');
// A rooted TV with DTS Restore Plus on (Settings > Audio and subtitles > Decode DTS and TrueHD on the TV): nothing converted.
Caps.setExtra({ dts: true, truehd: true });
ok('DTS and TrueHD decoders back on a rooted TV: played as they are', Caps.unplayable('dts', 6, c2023) === '' && Caps.unplayable('truehd', 8, c2023) === '' && Caps.unplayable('flac', 6, c2023) === 'FLAC surround');
Caps.setExtra(null);
ok('...and converted again once it is off', Caps.unplayable('truehd', 8, c2023) === 'Dolby TrueHD');
ok('AC-3, E-AC-3 and AAC always play', ['ac3', 'eac3', 'aac', 'mp3'].every((a) => Caps.unplayable(a, 6, c2022) === ''));
ok('the TV\'s route warning agrees', /DTS sound/.test(Caps.route({ audio: ['dts'], channels: 6 }, 'auto', c2022).warn) && Caps.route({ audio: ['dts'] }, 'auto', c2022).unplayable === 'dts' && !Caps.route({ audio: ['dts'] }, 'auto', c2023).warn);
ok('What this TV can play lists converted sound', Caps.report().some((r) => r[0] === 'Converted sound'));

const T = (index, codec, channels, lang, def, title) => ({ index, codec, channels, lang: lang || '', def: !!def, title: title || '' });

// decide
let d = Convert.decide([T(0, 'dts', 6, 'eng', true), T(1, 'ac3', 6, 'eng')], c2022);
ok('2022, DTS default + AC-3 same language: switch to the AC-3 track, no conversion', d.action === 'track' && d.a === 1, d);
d = Convert.decide([T(0, 'dts', 6, 'eng', true), T(1, 'ac3', 6, 'eng')], c2023);
ok('2023: the DTS default plays, nothing to do', d.action === 'play', d);
d = Convert.decide([T(0, 'dts', 6, 'eng', true), T(1, 'dts', 2, 'eng', false, 'Commentary')], c2022);
ok('2022, only DTS tracks: convert the default', d.action === 'convert' && d.a === 0 && d.codec === 'dts' && d.channels === 6 && d.why === 'DTS', d);
d = Convert.decide([T(0, 'truehd', 8, 'eng', true), T(1, 'ac3', 6, 'eng')], c2023);
ok('2023, TrueHD + AC-3: the AC-3 track', d.action === 'track' && d.a === 1, d);
d = Convert.decide([T(0, 'truehd', 8, 'eng', true)], c2019);
ok('2019, TrueHD only: convert (7.1 to 5.1 in the helper)', d.action === 'convert' && d.a === 0 && d.channels === 8, d);
d = Convert.decide([T(0, 'flac', 8, '', true)], c2023);
ok('FLAC 7.1 only: convert', d.action === 'convert', d);
d = Convert.decide([T(0, 'flac', 2, '', true)], c2023);
ok('stereo FLAC: plays', d.action === 'play', d);
d = Convert.decide([T(0, 'dts', 6, 'eng', true), T(1, 'ac3', 2, 'spa')], c2022);
ok('only a playable track in another language: convert the English one instead', d.action === 'convert' && d.a === 0, d);
d = Convert.decide([T(0, 'dts', 6, 'eng', true), T(1, 'ac3', 2, 'spa')], c2022, { noConverter: true });
ok('...but with no converter, the Spanish track beats silence', d.action === 'track' && d.a === 1, d);
d = Convert.decide([T(0, 'dts', 6, 'eng', true), T(1, 'ac3', 2, 'spa')], c2022, { lang: 'es' });
ok('preferred language Spanish: the Spanish AC-3 track', d.action === 'track' && d.a === 1, d);
d = Convert.decide([T(0, 'dts', 6, 'eng', true), T(1, 'dts', 6, 'fre')], c2022, { lang: 'fr' });
ok('preferred language French, all DTS: convert the French track', d.action === 'convert' && d.a === 1, d);
d = Convert.decide([T(0, 'dts', 6, '', true), T(1, 'aac', 2, '')], c2022);
ok('no languages at all: the playable track', d.action === 'track' && d.a === 1, d);
d = Convert.decide([T(0, 'dts', 6, 'eng', true), T(1, 'ac3', 2, 'eng', false, 'Director\'s commentary'), T(2, 'eac3', 6, 'eng')], c2022);
ok('a commentary track is passed over for the main one', d.action === 'track' && d.a === 2, d);
d = Convert.decide([T(0, 'ac3', 6, 'eng'), T(1, 'dts', 6, 'eng', true)], c2022);
ok('the default track decides, not the first', d.action === 'track' && d.a === 0, d);
d = Convert.decide([T(0, 'truehd', 8, 'eng', true, 'TrueHD Atmos 7.1'), T(1, 'ac3', 6, 'eng', false, 'AC3 5.1'), T(2, 'eac3', 6, 'eng', false, 'DD+ Atmos 5.1')], c2023);
ok('TrueHD Atmos: the Dolby Digital Plus Atmos track, not AC-3 or converting', d.action === 'track' && d.a === 2, d);
d = Convert.decide([T(0, 'truehd', 8, 'eng', true), T(1, 'ac3', 6, 'eng'), T(2, 'eac3', 6, 'eng')], c2023);
ok('no Atmos named: E-AC-3 before AC-3', d.action === 'track' && d.a === 2, d);
d = Convert.decide([T(0, 'truehd', 8, 'eng', true), T(1, 'eac3', 6, 'spa', false, 'Atmos'), T(2, 'ac3', 6, 'eng')], c2023);
ok('the language still comes first', d.action === 'track' && d.a === 2, d);
d = Convert.decide([], c2022);
ok('no tracks known: play', d.action === 'play', d);
ok('bad list per track', JSON.stringify(Convert.decide([T(0, 'dts', 6, '', true), T(1, 'ac3', 6, '')], c2022).bad) === '["DTS",""]');

// links
ctx.Net = { port: 47811, ua: 'TiviMate/4.7', ctlHeaders: (h) => h || {}, ctlFetch: (u, i) => ctx.fetch(u, i) };
const link = Convert.link({ src: 'http://prov.invalid/movie/u/p/7.mkv', a: 1, t: 600.25, fmt: 'mkv', codec: 'dts', channels: 6 });
ok('conversion link: helper, key, movie.mkv, url, time, track, codec, User-Agent',
  /^http:\/\/127\.0\.0\.1:47811\/convert\/[a-f0-9]*\/movie\.mkv\?u=http%3A%2F%2Fprov\.invalid%2Fmovie%2Fu%2Fp%2F7\.mkv&t=600\.25&a=1&c=dts&ch=6&ua=TiviMate%2F4\.7$/.test(link), link);
ok('live channels get movie.ts', /\/movie\.ts\?/.test(Convert.link({ src: 'http://x/1.ts', a: 0, t: 0, fmt: 'ts' })));
ok('describe: ready line says size and where', Convert.describe({ state: 'ready', size: 3145728, where: 'TV storage' }) === 'Ready, 3.0 MB, kept on TV storage');
ok('describe: downloading', Convert.describe({ state: 'downloading', percent: 40 }) === 'Downloading 40%');
ok('no-sound notice names the format and the setting', /^DTS sound, which this TV can't play\.  Settings > Audio and subtitles can get the audio converter/.test(Convert.noSound('DTS')));

// plan: what happens before a movie starts, with a helper answering
let probes = 0, statusState = 'ready';
ctx.Store = { settings: {}, saveSettings() {} };
ctx.Log = { warn() {}, info() {} };
ctx.fetch = (url) => {
  const u = String(url);
  const json = (o, code) => Promise.resolve({ ok: !code, status: code || 200, json: () => Promise.resolve(o) });
  if (/\/ffmpeg\/status$/.test(u)) return json({ state: statusState });
  if (/\/convert\/key$/.test(u)) return json({ key: 'f'.repeat(32) });
  if (/\/convert\/probe\?/.test(u)) { probes++; return json(/two/.test(decodeURIComponent(u)) ? { duration: 7200, audio: [T(0, 'dts', 6, 'eng', true), T(1, 'ac3', 6, 'eng')] } : { duration: 7200, audio: [T(0, 'dts', 6, 'eng', true)] }); }
  return json({ error: 'no' }, 404);
};
Caps._model('OLED65C2PUA');
(async () => {
  let r = await Convert.plan({ url: 'http://prov.invalid/movie/1.mkv', media: { audio: ['aac'] } });
  ok('plan: known playable sound, nothing to do, no probe', r === null && probes === 0, r);
  r = await Convert.plan({ url: 'http://prov.invalid/movie/1.mkv', media: null });
  ok('plan: MKV with unknown sound, DTS only: convert, with the notice', r && r.conv && r.conv.a === 0 && r.conv.fmt === 'mkv' && r.conv.dur === 7200 && r.notice === 'Converting DTS audio for this TV' && probes === 1, r);
  await Convert.plan({ url: 'http://prov.invalid/movie/1.mkv', media: null });
  ok('plan: the probe is kept per link', probes === 1, probes);
  r = await Convert.plan({ url: 'http://prov.invalid/movie/two.mkv', media: { audio: ['dts'], channels: 6 } });
  ok('plan: Xtream says DTS, the file also has AC-3: pick that track', r && r.track === 1 && !r.conv, r);
  // The sound check fails (a far Plex server slow to answer): with dialogue boost on, the boost still goes through.
  const fetch0 = ctx.fetch;
  ctx.fetch = (url) => /\/convert\/probe\?/.test(String(url)) ? Promise.reject(new Error('no answer')) : fetch0(url);
  r = await Convert.plan({ url: 'http://prov.invalid/movie/slow.mkv', media: null, boost: { b: 'high', n: false, l: false } });
  ok('plan: the sound check failed with the boost on: through the converter all the same, first track, for the TV\'s player', r && r.conv && r.conv.fx && r.conv.fx.b === 'high' && r.conv.a === 0 && r.conv.fmt === 'mkv', r);
  r = await Convert.plan({ url: 'http://prov.invalid/movie/slow2.mkv', media: null, title: 'Some Film DTS' });
  ok('plan: ...and without the boost, plays as it is', r === null, r);
  ctx.fetch = fetch0;
  ctx.Store.settings.convertAudio = 'off';
  r = await Convert.plan({ url: 'http://prov.invalid/movie/3.mkv', media: { audio: ['dts'] } });
  ok('plan: Off does nothing', r === null, r);
  ctx.Store.settings.convertAudio = 'auto';
  statusState = 'none';
  Convert._reset();
  r = await Convert.plan({ url: 'http://prov.invalid/movie/4.mkv', media: { audio: ['dts'], channels: 6 } });
  ok('plan: no converter yet, DTS known: offer it', r && r.offer === 'DTS' && !r.guessed, r);
  r = await Convert.plan({ url: 'http://prov.invalid/movie/5.mkv', media: null, title: 'Some Film 2160p DTS-HD MA' });
  ok('plan: no converter, the name says DTS: offer it as a guess', r && r.offer === 'DTS' && r.guessed, r);
  r = await Convert.plan({ url: 'http://prov.invalid/movie/6.mkv', media: null, title: 'Some Film' });
  ok('plan: no converter, nothing known: play as it is', r === null, r);
  ctx.Net.port = 0;
  r = await Convert.plan({ url: 'http://prov.invalid/movie/4.mkv', media: { audio: ['dts'] } });
  ok('plan: no network helper, nothing to do', r === null, r);
  // Dolby Vision profile 7: as 8.1 through the converter on a TV with Dolby Vision, when the converter can.
// Audio sync on a movie whose sound plays here: through the converter as MPEG-TS, the sound copied, when MSE takes it.
{
  const probe0 = Caps.probe; ctx.mpegts = {};
  Caps.probe = () => ({ mse: { ac3: true, aac: true, h264: true, dts: false }, tv: {} });
  const info = { video: 'h264', duration: 600, audio: [T(0, 'aac', 2, 'eng', true), T(1, 'ac3', 6, 'eng')] };
  let r = Convert._forSync(info, { action: 'play' }, Caps.probe(), 'http://x/m.mkv');
  ok('sync: the default track, copied, as MPEG-TS', r && r.conv.fmt === 'ts' && r.conv.a === 0 && r.conv.codec === 'aac' && r.conv.src === 'http://x/m.mkv', r);
  r = Convert._forSync(info, { action: 'track', a: 1 }, Caps.probe(), 'http://x/m.mkv');
  ok('sync: the track chosen', r && r.conv.a === 1 && r.conv.codec === 'ac3', r);
  r = Convert._forSync({ video: 'h264', audio: [T(0, 'dts', 6, 'eng', true)] }, { action: 'play' }, Caps.probe(), 'u');
  ok('sync: not with sound MSE can\'t take', r === null, r);
  // Dialogue boost: MPEG-TS for TiviBro's player, except a Dolby Vision movie, which stays on the TV's (MKV) so it
  // keeps Dolby Vision (the browser's player shows only its HDR10 base).
  r = Convert._forBoost(info, { action: 'play' }, 'http://x/m.mkv', 'fx');
  ok('boost: MPEG-TS when TiviBro\'s player takes it', r && r.conv.fmt === 'ts' && r.conv.fx === 'fx', r);
  r = Convert._forBoost(Object.assign({}, info, { video: 'hevc', dv: 8 }), { action: 'play' }, 'http://x/m.mkv', 'fx');
  ok('boost: a Dolby Vision movie stays on the TV\'s own player (MKV)', r && r.conv.fmt === 'mkv', r);
  Caps.probe = probe0; delete ctx.mpegts;
}
ok('profile 7, a converter that can, a TV with Dolby Vision: as 8.1', Convert._dv81({ dv: 7, p81: true }, { tv: { dv8: true } }));
ok('...not with an older converter', !Convert._dv81({ dv: 7, p81: false }, { tv: { dv8: true } }));
ok('...not on a TV without Dolby Vision', !Convert._dv81({ dv: 7, p81: true }, { tv: {} }));
ok('...not for profile 8', !Convert._dv81({ dv: 8, p81: true }, { tv: { dv8: true } }));

// The track playing when the movie starts again with dialogue boost (keepTrack): its language, not the default.
{
  const tracks = [{ index: 0, codec: 'aac', channels: 2, lang: 'spa', def: true }, { index: 1, codec: 'aac', channels: 2, lang: 'eng' }];
  const d = Convert.decide(tracks, c2022, { lang: '' });
  ok('without a track to keep, the default (Spanish) plays', d.a === 0);
  const k = Convert._keepTrack(d, tracks, { lang: 'en', i: 1 });
  ok('with English playing before, English comes back', k.a === 1 && k.action === 'track', k);
  const k2 = Convert._keepTrack(d, tracks, { lang: '', i: 1 });
  ok('no language: the same track number', k2.a === 1, k2);
  const dts = [{ index: 0, codec: 'aac', channels: 2, lang: 'spa', def: true }, { index: 1, codec: 'dts', channels: 6, lang: 'eng' }];
  const k3 = Convert._keepTrack(Convert.decide(dts, c2022, {}), dts, { lang: 'eng' });
  ok('a kept track the TV can\'t play goes through the converter', k3.a === 1 && k3.action === 'convert', k3);
}
// A track Plex picked (exact, by place): that one, not the first in its language.  The Grinch: TrueHD English,
// AC-3 English 5.1, AC-3 French.
{
  const g = [{ index: 0, codec: 'truehd', channels: 8, lang: 'eng', def: true }, { index: 1, codec: 'ac3', channels: 6, lang: 'eng' }, { index: 2, codec: 'ac3', channels: 6, lang: 'fre' }];
  const d = Convert.decide(g, c2022, { lang: 'en' });
  const five = Convert._keepTrack(d, g, { i: 1, exact: true, lang: 'en' });
  ok('Plex\'s English 5.1 plays the English 5.1 track', five.a === 1, five);
  const hd = Convert._keepTrack(d, g, { i: 0, exact: true, lang: 'en' });
  ok('Plex\'s TrueHD goes through the converter', hd.a === 0 && hd.action === 'convert', hd);
  const fr = Convert._keepTrack(d, g, { i: 2, exact: true, lang: 'fr' });
  ok('Plex\'s French plays the French track', fr.a === 2, fr);
  // Plex's place pointing at a track of another language in the file read here: the language wins.
  const pe = [{ index: 1, codec: 'eac3', channels: 6, lang: 'eng' }, { index: 2, codec: 'eac3', channels: 6, lang: 'por' }];
  const sw = Convert._keepTrack(Convert.decide(pe, c2022, {}), pe, { i: 1, exact: true, lang: 'eng' });
  ok('Plex\'s place on a track of another language: the English one plays', sw.a === 0, sw);
  const ee = [{ index: 1, codec: 'ac3', channels: 6, lang: 'eng' }, { index: 2, codec: 'ac3', channels: 2, lang: 'eng' }, { index: 3, codec: 'ac3', channels: 2, lang: 'fre' }];
  const n2 = Convert._keepTrack(Convert.decide(ee, c2022, {}), ee, { i: 2, exact: true, lang: 'eng', nth: 1 });
  ok('...and the second English track when Plex picked its second English', n2.a === 1, n2);
}
console.log(fail ? fail + ' failed' : 'all passed');
  process.exit(fail ? 1 : 0);
})();
