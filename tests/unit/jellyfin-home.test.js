// A Jellyfin server on the home network (app/js/jellyfin.js homeNet): plays as the file is, without a far server's
// 8 s cushion.  Private addresses and the names only a home network has count; anything else is far.
'use strict';
const vm = require('vm'), fs = require('fs'), path = require('path');
const ctx = { Plex: {}, localStorage: { getItem: () => JSON.stringify({ servers: [{ id: 'a', base: 'http://nas:8096', local: false }] }), setItem() {} }, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/jellyfin.js'), 'utf8') + ';this.J = Jellyfin;', ctx);
let fail = 0;
const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fail++; };
const h = ctx.J.homeNet;
ok('private addresses are home', h('http://192.168.1.5:8096') && h('http://10.0.0.2:8096') && h('http://172.20.1.1') && h('http://[fd12:3456::1]:8096'));
ok('one-word names and .local, .lan, .home.arpa are home', h('http://nas:8096') && h('http://box.local') && h('http://jellyfin.lan') && h('http://media.home.arpa:8096'));
ok('a public name or address is far', !h('https://jelly.example.com') && !h('http://8.8.8.8:8096') && !h('http://100.64.1.2:8096'));
ok('a server kept from before is marked again on reading', ctx.J.server('a') && ctx.J.server('a').local === true);
console.log(fail ? fail + ' failed' : 'all Jellyfin home-network checks passed');
process.exit(fail ? 1 : 0);
