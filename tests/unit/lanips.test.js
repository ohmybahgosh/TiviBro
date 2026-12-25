/* Which of a TV's addresses goes in its QR codes (service/lanips.js): the home network's, not Wi-Fi Direct's or a VPN's.
     node tests/unit/lanips.test.js */
'use strict';
const os = require('os'), L = require('../../service/lanips.js');
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x))); if (!c) fails++; };
const real = os.networkInterfaces;
const a = (address, more) => [Object.assign({ address, family: 'IPv4', internal: false, mac: 'aa:bb:cc:dd:ee:ff' }, more)];
const list = (ifs) => { os.networkInterfaces = () => ifs; const l = L.list().map((x) => x.ip); os.networkInterfaces = real; return l; };

let l = list({ lo: a('127.0.0.1', { internal: true }), p2p0: a('192.168.49.1'), wlan0: a('192.168.1.20') });
ok('Wi-Fi before Wi-Fi Direct, and no loopback', l.join() === '192.168.1.20,192.168.49.1', l);
l = list({ wlan1: a('192.168.49.1'), eth0: a('10.0.0.5') });
ok('Wi-Fi Direct is known by its range too', l[0] === '10.0.0.5', l);
l = list({ eth0: a('169.254.7.7'), tun0: a('10.8.0.2'), wlan0: a('192.168.0.7', { family: 4 }) });
ok('then a VPN, and an address nobody gave out last', l.join() === '192.168.0.7,10.8.0.2,169.254.7.7', l);
l = list({ eth0: a('192.168.1.2'), wlan0: a('192.168.1.3') });
ok('two ordinary cards keep the system\'s order', l.join() === '192.168.1.2,192.168.1.3', l);
l = list({ p2p0: a('192.168.49.1') });
ok('the only address is kept, whatever it is', l.length === 1, l);
process.exit(fails ? 1 : 0);
