/* The launcher feed (app/js/homefeed.js, docs/LAUNCH-API.md "Reading from TiviBro"): what TiviBro last handed over for
   home screens and launchers on this TV (Favorites, recents, what's playing, teams' games, reminders, recordings,
   Continue watching), kept on the TV so it can be read while TiviBro is closed.  Read with
   luna://app.tivibro.tv.service/home; with subscribe: true each new one comes as it arrives.
   Plain ES5 for Node 0.12 (webOS 4). */
'use strict';
var fs = require('fs');
var FILE = require('./storage').keepPath('home-feed.json', __dirname), MAX = 400000;
var feed = null, watchers = [];
try { feed = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { feed = null; }

/* The answer to a read: the feed, whether TiviBro is open now (open(): the app's subscription to the helper),
   and how old it is.  Empty when TiviBro never ran since this version. */
function answer(open) {
  return { returnValue: true, v: 1, open: !!open, has: !!feed, feed: feed || null, age: feed && feed.at ? Math.max(0, Date.now() - feed.at) : null };
}

// A new feed from the app: kept (if it's an object and not huge) and sent to every subscriber.
function set(f, open) {
  if (!f || typeof f !== 'object' || Array.isArray(f)) return { returnValue: false, errorText: 'no feed' };
  var text = JSON.stringify(f);
  if (text.length > MAX) return { returnValue: false, errorText: 'feed too big' };
  feed = f;
  fs.writeFile(FILE, text, function () {});
  tell(open);
  return { returnValue: true };
}

/* luna 'home': answers now; a subscriber (subscribe: true) also gets every later feed and open/closed change until it
   cancels. */
function read(message, open) {
  message.respond(answer(open));
  if (message.isSubscription) watchers.push(message);
}
function cancel(message) { watchers = watchers.filter(function (m) { return m !== message; }); }
// Sends the current feed to every subscriber (also when TiviBro opens or closes).
function tell(open) {
  var a = answer(open);
  watchers = watchers.filter(function (m) { try { m.respond(a); return true; } catch (e) { return false; } });
}

module.exports = { set: set, read: read, cancel: cancel, tell: tell, get feed() { return feed; } };
