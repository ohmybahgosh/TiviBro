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
| `tivibro://game?league=laliga&q=espanyol%20-%20celta` | `{"action":"game","league":"laliga","q":"espanyol - celta"}` |
| `tivibro://view/guide` | `{"action":"view","name":"guide"}` |
| `tivibro://search/detroit%20lions` | `{"action":"search","q":"detroit lions"}` |

## Actions

| Action | Fields | What it does |
|---|---|---|
| `channel` | `key`, `number`, `epg`, `name`, or `q` | Plays the channel, full screen.  The fields are tried in that order, so give one.  `q` tries each in turn: key, then number (digits), then guide id, then name. |
| `team` | `id`, optional `start`, optional `title` | Plays a followed team's game.  `id` is a My teams id, `league:abbr` in lower case, for example `nhl:det`, `nfl:det`, `mlb:det`, `ncaaf:mich` or `ncaaf:msu`.  It picks the game on now.  With `start` (ms since 1970) it picks the game starting closest to that.  A game more than 5 minutes away asks first.  `title` is only used in messages. |
| `game` | `id`, or `league` and `q`; optional `play` | Any game the Sports screen can show, followed team or not.  `id` is ESPN's event id (what the phone app's Sports tab gives each game).  Or `q` names the teams, `"lions at packers"`, `"espanyol - celta"` or just `"celta"`: each side named must be one of the game's teams (full name, short name, city or abbreviation, ignoring case and accents).  `league` narrows it to one league and reads that league's games first when Sports hasn't yet, shown on Sports or not: `nfl`, `ncaaf`, `nba`, `ncaab`, `wnba`, `nhl`, `mlb`, `mls`, `epl`, `ucl`, `laliga`, `seriea`, `bundesliga`, `ligue1`, `f1` or `cricket`.  Without `league`, the leagues shown on Sports are looked through.  A game being played wins, then the one starting soonest (today and tomorrow).  It opens the game's page on Sports; with `play` (`1`, `true` or `yes`) it plays your best channel for the game instead, trying the others in turn, or says none of your channels has it. |
| `view` | `name` | Opens a part of TiviBro: `live` (channels), `guide`, `movies`, `shows`, `media` (My media), `onnow` (Movies on now), `sports` (Sports), `recordings`, `search` or `settings`. |
| `guide` | none | The guide.  Same as `view` with `guide`. |
| `search` | `q` | Search, with the words already typed in. |
| `settings` | `section` | Settings, opened on a section: for example `keys`, `recording`, `guide`, `media`, `playback` or `about`. |
| `last` | none | The channel watched before. |
| `resume` | `q` | A movie or episode from an Android TV box's Continue watching row, by the key TiviBro gave it there.  Only the row's own links use it. |
| `reminder` | `pid`, `k`, `s` | What the TV's reminder alert sends with Watch.  Launchers don't need it. |

**How channels are matched:**

- `number` is the channel number shown in the lists.
- `epg` is the guide id (tvg-id), compared ignoring case, including a guide channel you picked yourself.
- `name` is compared the way the channel list shows names: with your renames and the playlist's name rules, ignoring case, accents, spaces and punctuation.  An exact match wins over one that starts with the name, which wins over one that contains it.  Among equal matches, a Favorite comes first.
- Hidden channels are never opened.  Locked ones ask for the PIN as usual.

If nothing matches, TiviBro shows a short message and stays where it was.  An unknown action says TiviBro may need an update, so a launcher can add actions from newer versions safely.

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

**Over SSH**, the guide:

```sh
luna-send -n 1 luna://com.webos.applicationManager/launch '{"id":"app.tivibro.tv","params":{"contentTarget":"tivibro://view/guide"}}'
```
