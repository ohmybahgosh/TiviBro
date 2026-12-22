# Opening TiviBro onto something (launch API)

Any home screen, launcher, script or home automation can open TiviBro straight onto a channel, a team's game, any game on Sports, the guide, a search and more.  It works when TiviBro is closed (it starts and opens it once the channels are in) and when it's already running (it comes to the front and opens it).  The code is `app/js/launch.js`.

There are two ways to ask.  Both give the same result.

## 1. Launch params

Launch the app `app.tivibro.tv` with params:

```json
{ "open": { "action": "channel", "number": 206 } }
```

From a shell on the TV (SSH, or a script):

```sh
luna-send -n 1 luna://com.webos.applicationManager/launch \
  '{"id":"app.tivibro.tv","params":{"open":{"action":"team","id":"nhl:det"}}}'
```

From another webOS app, use the same call with `webOS.service.request` / `PalmServiceBridge`.

## 2. A deep link

For launchers and LG features that only pass one string, TiviBro takes a `tivibro://` link as `contentTarget` (its `appinfo.json` declares `deeplinkingParams`):

```json
{ "contentTarget": "tivibro://team/nhl:det?start=1795216200000" }
```

`params.uri` and `params.open` also take a link, and so does a launch whose params are just the link as text.

A link maps one-to-one onto the `open` object:

- The first part of the path is the action.
- A second part is the action's main field: `id` for team, `q` for channel and search, `name` for view, `section` for settings.
- The query string carries the other fields.

| Link | Same as |
|---|---|
| `tivibro://channel/206` | `{"action":"channel","q":"206"}` |
| `tivibro://channel?name=ESPN` | `{"action":"channel","name":"ESPN"}` |
| `tivibro://team/nhl:det?start=1795216200000` | `{"action":"team","id":"nhl:det","start":"1795216200000"}` |
| `tivibro://game/401234567?play=1` | `{"action":"game","id":"401234567","play":"1"}` |
| `tivibro://game/alpine:131713` | `{"action":"game","id":"alpine:131713"}` |
| `tivibro://game?league=laliga&q=espanyol%20-%20celta` | `{"action":"game","league":"laliga","q":"espanyol - celta"}` |
| `tivibro://view/guide` | `{"action":"view","name":"guide"}` |
| `tivibro://search/detroit%20lions` | `{"action":"search","q":"detroit lions"}` |

## Actions

| Action | Fields | What it does |
|---|---|---|
| `channel` | `key`, `number`, `epg`, `name`, or `q` | Plays the channel, full screen.  The fields are tried in that order, so give one.  `q` tries each in turn: key, then number (digits), then guide id, then name. |
| `team` | `id`, optional `start`, optional `title` | Plays a followed team's game.  `id` is a My teams id, `league:abbr` in lower case, for example `nhl:det`, `nfl:det`, `mlb:det`, `ncaaf:mich` or `ncaaf:msu`.  It picks the game on now.  With `start` (ms since 1970) it picks the game starting closest to that.  A game more than 5 minutes away asks first.  `title` is only used in messages. |
| `game` | `id`, or `league` and `q`; optional `play` | Any game the Sports screen can show, followed team or not.  Use ESPN's event id or `alpine:` followed by the FIS race id, as returned by the phone app's Sports tab.  An Alpine skiing link by id reads the calendar without turning on the Alpine skiing row, and `play` needs a matching broadcast.  For team sports, `q` names the teams, `"lions at packers"`, `"espanyol - celta"` or just `"celta"`: each side named must be one of the game's teams (full name, short name, city or abbreviation, ignoring case and accents).  `league` narrows it to one league and reads that league's games first when Sports hasn't yet, shown on Sports or not: `nfl`, `ncaaf`, `nba`, `ncaab`, `wnba`, `nhl`, `mlb`, `mls`, `epl`, `ucl`, `laliga`, `seriea`, `bundesliga`, `ligue1`, `f1` or `cricket`.  Without `league`, a team search looks only through the leagues shown on Sports.  A game being played wins, then the one starting soonest (today and tomorrow).  It opens the event's page on Sports; with `play` (`1`, `true` or `yes`) it plays your best channel instead, trying the others in turn, or says none of your channels has it. |
| `view` | `name` | Opens a part of TiviBro: `live` (channels), `guide`, `movies`, `shows`, `media` (My media), `onnow` (Movies on now), `sports` (Sports), `recordings`, `search` or `settings`. |
| `guide` | none | The guide.  Same as `view` with `guide`. |
| `search` | `q` | Search, with the words already typed in. |
| `settings` | `section` | Settings, opened on a section: for example `keys`, `recording`, `guide`, `media`, `playback` or `about`. |
| `last` | none | The channel watched before. |
| `favorite` | `n` | The `n`th channel in Favorites (1 is the first), as Favorites lists it.  Hidden and locked channels are skipped.  `tivibro://favorite/1`. |
| `recording` | `id`, optional `from` | Plays a recording by its id (the feed below lists them), from where it stopped, or from the start with `from=start`.  `tivibro://recording/<id>`. |
| `resume` | `q` | A movie or episode from Continue watching (the feed's `continue`, or an Android TV box's row), by the key TiviBro gave it there.  Use the link the feed gives. |
| `reminder` | `pid`, `k`, `s` | What the TV's reminder alert sends with Watch.  Launchers don't need it. |

**How channels are matched:**

- `number` is the channel number shown in the lists.
- `epg` is the guide id (tvg-id), compared ignoring case, including a guide channel you picked yourself.
- `name` is compared the way the channel list shows names: with your renames and the playlist's name rules, ignoring case, accents, spaces and punctuation.  An exact match wins over one that starts with the name, which wins over one that contains it.  Among equal matches, a Favorite comes first.
- Hidden channels are never opened.  Locked ones ask for the PIN as usual.

If nothing matches, TiviBro shows a short message and stays where it was.  An unknown action says TiviBro may need an update, so a launcher can add actions from newer versions safely.

## Reading from TiviBro (the launcher feed)

A home screen or launcher on the same TV can also read what TiviBro has, to show it as tiles: your Favorites and recent channels with what's on, what's playing, your teams' games, reminders, recordings and Continue watching.  Every item carries a `link` (a `tivibro://` link above) that opens it, so a tile is one launch.

TiviBro hands this to its helper when it changes (looked at every 30 seconds while it runs, and when it goes to the background), and the helper keeps it on the TV.  So it can be read while TiviBro is closed: then it is what TiviBro last had, and `age` says how old.  Programmes carry their start and end (`s`, `e`, ms since 1970), so a launcher can leave out one that has ended.

```sh
luna-send -n 1 luna://app.tivibro.tv.service/home '{}'
```

```js
webOS.service.request('luna://app.tivibro.tv.service', {
  method: 'home', parameters: { subscribe: true },
  onSuccess: function (r) { if (r.has) draw(r.feed); }
});
```

With `subscribe: true` every new feed comes as it arrives, and also when TiviBro opens or closes.  A subscription keeps TiviBro's helper running, so subscribe while the launcher is on screen and cancel when it goes away.

The answer: `{ returnValue, v: 1, open (TiviBro running now), has (a feed is kept), feed, age (ms) }`.  The feed:

| Field | What it holds |
|---|---|
| `v`, `version`, `at` | The feed's format (1), TiviBro's version, and when it was made (ms). |
| `playing` | `null`, a channel `{ kind: "channel", k, name, num, logo, now, next, link, full, paused }`, or a movie or episode `{ kind: "vod", title, img, pos, dur, paused }` (`pos` and `dur` in seconds). |
| `favorites` | Up to 50 channels in Favorites' order: `{ k, name, num, logo, now: { t, s, e }, next: { t, s, e }, link }`.  Hidden and locked channels are left out.  `now` and `next` only when the guide has them. |
| `recents` | Up to 12 recent channels, the same way. |
| `teams` | Your teams' games of the week, on now first (My teams on Sports): `{ id (ESPN's), lg, league, s, tbd, state (pre, in, post), detail, name, teams: [{ abbr, name, logo, score, mine }], play, link }`.  Visitors first.  `play` plays it on your best channel; `link` opens its page on Sports.  `score` is `null` before the game and for a team whose scores you hide. |
| `reminders` | Up to 10 reminders still to come: `{ t, ch, k, logo, s, e, live, link }`. |
| `recordings` | `null` without TiviBro's helper, else `{ now (recording now), scheduled, items: [{ id, t, ch, st (recording, scheduled, done), s, e, poster, logo, link }] }`: recording first, then scheduled (soonest first), then finished (newest first), 10 in all.  A scheduled one has no `link` yet. |
| `continue` | Up to 10 movies and episodes part-way through: `{ t, sub (the episode), kind (movie, series), img, pos, dur (ms), at, link }`. |

Pictures are web addresses only (logos, posters); there are never logins, stream addresses or server names in the feed.  A field a newer TiviBro adds is safe to ignore.  On an Android TV box, TiviBro fills the box's own home screen rows instead.

## Examples

**Home Assistant** (LG webOS TV integration):

```yaml
action: webostv.command
target:
  entity_id: media_player.lg_tv
data:
  command: system.launcher/launch
  payload:
    id: app.tivibro.tv
    params:
      contentTarget: "tivibro://team/nfl:det"
```

**A home screen tile** (JavaScript on webOS):

```js
webOS.service.request('luna://com.webos.applicationManager', {
  method: 'launch',
  parameters: { id: 'app.tivibro.tv', params: { open: { action: 'channel', name: 'ESPN' } } }
});
```

**A home screen tile for tonight's game**, its page on Sports or straight onto it:

```sh
luna-send -n 1 luna://com.webos.applicationManager/launch '{"id":"app.tivibro.tv","params":{"open":{"action":"game","league":"nhl","q":"red wings","play":true}}}'
```

**Favorite tiles** on a home screen, kept up to date while it shows:

```js
var sub = webOS.service.request('luna://app.tivibro.tv.service', {
  method: 'home', parameters: { subscribe: true },
  onSuccess: function (r) {
    var favs = r.has ? r.feed.favorites : [];
    showTiles(favs.map(function (c) {
      var now = c.now && c.now.e > Date.now() ? c.now.t : '';
      return { title: c.name, sub: now, image: c.logo, open: c.link };
    }));
  }
});
// A tile pressed:
function open(link) {
  webOS.service.request('luna://com.webos.applicationManager', { method: 'launch', parameters: { id: 'app.tivibro.tv', params: { contentTarget: link } } });
}
// The home screen hidden: sub.cancel();
```

**Over SSH**, the guide:

```sh
luna-send -n 1 luna://com.webos.applicationManager/launch '{"id":"app.tivibro.tv","params":{"contentTarget":"tivibro://view/guide"}}'
```
