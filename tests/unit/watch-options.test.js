/* The watchlist's options per word (app/js/watch.js): descriptions too (a local station's "NFL Football" names the
   teams only there) and Favorites only, and what switching one does to the reminders a word already set. */
'use strict';
const fs = require('fs'), vm = require('vm');
let fails = 0;
function ok(name, cond, got) { if (cond) console.log('PASS ' + name); else { fails++; console.error('FAIL ' + name + (got !== undefined ? ': ' + got : '')); } }

const NOW = Date.now(), H = 3600e3;
const fox = { k: 'fox', n: 'FOX 2 Detroit' }, cbs = { k: 'cbs', n: 'CBS 62' }, bt = { k: 'bt', n: 'Big Ten Network' };
const titled = { s: NOW + H, e: NOW + 4 * H, t: 'Detroit Lions at Chicago Bears' };
const bare = { s: NOW + 2 * H, e: NOW + 5 * H, t: 'NFL Football' };
const favs = { fox: 1 };
let descCalls = 0;
const c = {
  Date, Math, JSON, Object, Array, String, Promise, setTimeout, clearTimeout, setInterval, clearInterval, console,
  Library: { data: { channels: [fox, cbs, bt] }, find: k => [fox, cbs, bt].find(x => x.k === k), isFav: k => !!favs[k], name: x => x.n },
  Store: { settings: { watchAhead: 24 }, edits: { watchlist: [{ q: 'Lions', at: 1 }], reminders: [] }, saveEdits() {} },
  Search: {
    find: (q, o) => (/lions/i.test(q) ? [{ c: cbs, p: titled }] : []).filter(r => r.p.s >= o.from && r.p.s <= o.to),
    visible: () => true
  },
  Epg: { xml: false, findDesc: () => { descCalls++; return Promise.resolve([{ key: 'fox', p: bare, d: 'The Detroit Lions host the Packers.' }]); }, onUpdate() {} },
  Parental: { blockedOk: () => true },
  Remind: { sync() {} }, Log: { info() {}, warn() {} },
  U: { hhmm: () => '1:00', day: () => 'Today', notice() {}, toast() {}, debounce: f => f }
};
vm.createContext(c);
vm.runInContext(fs.readFileSync('app/js/watch.js', 'utf8') + ';this.Watch = Watch;', c);
const W = c.Watch, edits = c.Store.edits;
const titles = () => W.upcoming().map(r => r.p.t).join(' | ');

(async () => {
  ok('titles only by default: the game named in its title', titles() === 'Detroit Lions at Chicago Bears', titles());
  ok('no description look without the option', descCalls === 0, descCalls);
  W.scan(true);
  ok('a reminder for the titled one', edits.reminders.length === 1 && edits.reminders[0].k === 'cbs', JSON.stringify(edits.reminders));

  W.setOpt('Lions', 'd', true);
  await new Promise(r => setTimeout(r, 10));
  ok('descriptions too: the station\'s "NFL Football" comes in once the description look answers', titles() === 'Detroit Lions at Chicago Bears | NFL Football', titles());
  ok('and gets its reminder', edits.reminders.some(r => r.k === 'fox' && r.t === 'NFL Football'), JSON.stringify(edits.reminders.map(r => r.k)));
  ok('the option is kept on the word', edits.watchlist[0].d === 1);

  W.setOpt('Lions', 'fav', true);
  ok('Favorites only: the one on a channel not in Favorites goes from the list', titles() === 'NFL Football', titles());
  ok('and its reminder goes with it', edits.reminders.length === 1 && edits.reminders[0].k === 'fox', JSON.stringify(edits.reminders.map(r => r.k)));

  edits.reminders.push({ k: 'me', s: NOW + 3 * H, e: NOW + 4 * H, t: 'Mine' });
  W.setOpt('Lions', 'd', false);
  ok('descriptions off again: the description hit\'s reminder goes, one you set yourself stays', edits.reminders.map(r => r.k).join() === 'me', edits.reminders.map(r => r.k).join());
  ok('the option is gone from the word', !('d' in edits.watchlist[0]));
  W.setOpt('Lions', 'nope', true);
  ok('an unknown option is ignored', !('nope' in edits.watchlist[0]));

  // Removing a word: its reminders go, and the TV's alerts and the phone are told at once (Remind.sync).
  edits.reminders.push({ k: 'fox', s: NOW + 2 * H, e: NOW + 3 * H, t: 'NFL Football', w: 'Lions' });
  let synced = 0; c.Remind.sync = () => { synced++; };
  W.remove('Lions');
  ok('removing a word takes its reminders and syncs them at once', !edits.reminders.some(r => r.w === 'Lions') && synced === 1, JSON.stringify({ synced, left: edits.reminders.map(r => r.w || r.k) }));
  if (fails) { console.error(fails + ' failed'); process.exit(1); }
})();
