/* Radio stations apart (discussion #621): which channels are stations (plshape.js radio="true" and web radio links,
   groups named Radio, Tvheadend's Radio channels tag), and Library leaving them out of the channel groups, All
   channels and Favorites while the Radio screen lists them (radioGroups, radioChannels); switched off, they're back.
   Runs the real plshape.js, store.js and library.js in a sandbox.
     node tests/unit/radio-library.test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let fail = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!c) fail++; };
function sandbox(ls) {
  const mem = Object.assign({}, ls || {});
  const localStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  const ctx = { console, localStorage, mem, setTimeout, clearTimeout, Log: { info() {}, warn() {}, error() {}, debug() {} }, window: {} };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext('var U = { debounce: function (fn) { var d = function () { fn.apply(this, arguments); }; d.cancel = function () {}; return d; }, hash: function (s) { return String(s.length); }, hhmm: function () { return ""; }, pad: function (n) { return n < 10 ? "0" + n : "" + n; }, toast: function () {} };', ctx);
  const load = (f, name) => vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js', f), 'utf8') + '\nthis.' + name + ' = ' + name + ';', ctx);
  load('names.js', 'Names'); load('events.js', 'Events'); load('store.js', 'Store'); load('library.js', 'Library'); load('plshape.js', 'PlShape');
  return ctx;
}
const M3U = ['#EXTM3U',
  '#EXTINF:-1 group-title="News",News One', 'http://x.example/live/u/p/1.ts',
  '#EXTINF:-1 radio="true" group-title="Jazz",Night Jazz', 'http://r.example/jazz',
  '#EXTINF:-1 group-title="Music",Sunwave FM', 'http://r.example:8000/sunwave.mp3',
  '#EXTINF:-1 group-title="Music",Music Video', 'http://x.example/live/u/p/2.ts',
  '#EXTINF:-1 group-title="UK | RADIO",BBC Radio Test', 'http://x.example/live/u/p/3.ts',
  '#EXTINF:-1 group-title="Canada",Radio-Canada', 'http://x.example/live/u/p/4.ts',
  '#EXTINF:-1 group-title="Jazz",Shoutcast Blues', 'http://r.example/listen.pls?sid=1', ''].join('\n');
const ctx = sandbox({ 'tivibro.settings': JSON.stringify({ playlists: [{ id: 'p1', name: 'P', type: 'm3u', m3u: 'http://x.example/a.m3u' }], active: 'p1' }) });
const d = ctx.PlShape.parseM3U(M3U), by = (n) => d.channels.find((c) => c.n === n);
ok('radio="true" marks a station', by('Night Jazz').radio === 1);
ok('an .mp3 link marks a station', by('Sunwave FM').radio === 1);
ok('a .pls link marks a station', by('Shoutcast Blues').radio === 1);
ok('a TV channel isn\'t one', !by('News One').radio && !by('Music Video').radio && !by('Radio-Canada').radio);
const L = ctx.Library, S = ctx.Store;
L.set(d);
const names = (list) => list.map((c) => c.n);
ok('four stations: two marked, one in a group named Radio, the .mp3', L.radioCount === 4, L.radioCount);
ok('Radio-Canada is TV', !L.isRadio(L.find(by('Radio-Canada').k)));
const gs = L.groups().map((g) => g.name);
ok('radio groups leave the channel groups', gs.indexOf('Jazz') < 0 && gs.indexOf('UK | RADIO') < 0 && gs.indexOf('Music') >= 0 && gs.indexOf('Canada') >= 0, gs);
ok('All channels has no stations', names(L.channels(L.ALL)).join() === 'News One,Music Video,Radio-Canada', names(L.channels(L.ALL)));
const music = L.groups().find((g) => g.name === 'Music').id;
ok('a TV group keeps its TV channels only', names(L.channels(music)).join() === 'Music Video', names(L.channels(music)));
ok('Manage groups still lists the radio groups', L.allGroups().some((g) => g.name === 'Jazz'));
const rg = L.radioGroups();
ok('the Radio screen\'s groups', rg.map((g) => g.name + ' ' + g.count).join('|') === 'All stations 4|Jazz 2|Music 1|RADIO 1', rg.map((g) => g.name + ' ' + g.count));
ok('All stations in group order', names(L.radioChannels(L.RADIO_ALL)).join() === 'Night Jazz,Shoutcast Blues,Sunwave FM,BBC Radio Test', names(L.radioChannels(L.RADIO_ALL)));
ok('zapping in a radio group goes through its stations', names(L.channels(L.groups(false, true).find((g) => g.name === 'Jazz').id)).join() === 'Night Jazz,Shoutcast Blues');
// A station made a favorite: in the Radio screen's Favorites, not the channel lists' Favorites.
L.toggleFav(by('Sunwave FM').k); L.toggleFav(by('News One').k);
ok('a favorite station: in Radio\'s Favorites', names(L.radioChannels(L.RADIO_FAV)).join() === 'Sunwave FM' && L.radioGroups()[0].name === 'Favorites');
ok('and not in the channel lists\' Favorites', names(L.channels(L.FAV)).join() === 'News One', names(L.channels(L.FAV)));
// A hidden radio group stays hidden.
L.hideGroup(L.groups(false, true).find((g) => g.name === 'RADIO').id, true);
ok('a hidden radio group isn\'t on the Radio screen', !L.radioGroups().some((g) => g.name === 'RADIO') && names(L.radioChannels(L.RADIO_ALL)).indexOf('BBC Radio Test') < 0);
// Switched off: as before.
S.settings.radioApart = false; L.dirty();
ok('switched off: no Radio screen groups', L.radioGroups().length === 0 && !L.radioApart());
ok('switched off: the stations back in their groups', L.groups().some((g) => g.name === 'Jazz') && names(L.channels(music)).join() === 'Sunwave FM,Music Video' && names(L.channels(L.ALL)).indexOf('Night Jazz') >= 0);
// An Xtream panel's radio: stream_type radio_streams, in a category that doesn't say radio (discussion #621).
const dx = ctx.PlShape.xtream([{ category_id: '1', category_name: 'DE | Musik' }, { category_id: '2', category_name: 'DE | News' }],
  [{ stream_id: 7, name: 'Some FM', stream_type: 'radio_streams', category_id: '1' }, { stream_id: 8, name: 'News TV', stream_type: 'live', category_id: '2' }]);
ok('an Xtream radio stream is a station', dx.channels[0].radio === 1 && !dx.channels[1].radio);
// No stations at all: nothing changes.
const ctx2 = sandbox({ 'tivibro.settings': JSON.stringify({ playlists: [{ id: 'p1', name: 'P', type: 'm3u', m3u: 'x' }], active: 'p1' }) });
const d2 = ctx2.PlShape.parseM3U('#EXTM3U\n#EXTINF:-1 group-title="News",A\nhttp://x/1.ts\n');
ctx2.Library.set(d2);
ok('a playlist without stations: no Radio', !ctx2.Library.radioApart() && ctx2.Library.radioGroups().length === 0 && ctx2.Library.channels(ctx2.Library.ALL).length === 1);
console.log(fail ? fail + ' failed' : 'all radio library checks passed');
process.exit(fail ? 1 : 0);
