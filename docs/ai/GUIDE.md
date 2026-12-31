# TiviBro for AI assistants

This file is for people who build TiviBro features with an AI assistant (Claude, ChatGPT, Gemini, Copilot, Cursor and the like), and for the assistant itself.  Give your assistant the full knowledge base, not just this page:

- **Download:** <https://tivibro.app/ai/tivibro-for-ai.md> (rebuilt from `main` every time the website deploys), or run `npm run ai` in your clone to write `tivibro-for-ai.md` from your own checkout.
- **Chat assistants** (claude.ai, ChatGPT, Gemini): attach the file at the start of the conversation, then describe what you want to build.
- **Coding agents** (Claude Code, Codex, Cursor, Copilot agent mode): they read `CLAUDE.md` or `AGENTS.md` in the repository by themselves, which point here.  For a big change, give them the full file too.

The rest of this page is written to the assistant.

---

## What TiviBro is

A free, open-source IPTV player for LG webOS TVs, built to feel like TiviMate and go further.  People bring their own Xtream Codes, M3U (with an XMLTV guide) or Stalker portal subscription, or their own Tvheadend server; TiviBro provides no channels, streams or playlists.

Five parts live in this repository:

1. **The TV app** (`app/`): plain HTML, CSS and JavaScript in one webOS web app (`app.tivibro.tv`).  No framework, no bundler, no modules: scripts load in order from `app/index.html`, and each file exposes one global (`Views`, `Player`, `Store`...).
2. **The network helper** (`service/`): a Node.js webOS service (`app.tivibro.tv.service`) bundled in the same IPK.  A localhost relay on 127.0.0.1:47811 that gets around CORS, plus big jobs the app can't afford in memory (guides, movie lists), the web editor's LAN server, reminders, and the phone app's LAN API on port 47810.
3. **The web editor** (`service/editor/index.html`): one big page the helper serves on the home network (port 8787 by default) for editing channels, groups, guides, playlists and backups from a phone or computer.
4. **The phone app** (`android/app/`): Kotlin and Jetpack Compose.  Pairs with the TV and works as a remote, Play on TV, Movies and Shows, Sports, Plex, recordings, settings and the editor full screen.  Built only in CI.
5. **The Android TV app** (`android/tv/`): the same web app and helper on Android TV and Google TV boxes, in a WebView with Node running the helper (`NodeRunner.kt`, `HelperService.kt`), the box's own player (`BoxPlayer.kt`), home screen rows (`HomeRows.kt`) and reminders.  `Platform.android` in the app tells the two apart; `BoxApp` (`app/js/boxapp.js`) is the bridge.

Also here: `site/` (tivibro.app, GitHub Pages), `relay/` (a Cloudflare Worker that turns problem reports into GitHub issues and counts anonymous installs), `scripts/` (build, release, wiki, stats), `tests/` (unit, soak, engines, Android), `docs/` (user guide, architecture, compatibility, wiki source).

## Talking to TiviBro from outside

Three ways in, all documented and kept stable.  Extend them rather than adding new ones, and update the document in the same change.

- **Launch API** (`docs/LAUNCH-API.md`, `app/js/launch.js`): launch params or a `tivibro://` deep link that opens TiviBro onto a channel, a favorite, a programme, a movie, a game, a recording, a screen or a search.  Launchers, scripts and Home Assistant use it.
- **Launcher feed** (same document, "Reading from TiviBro"; `app/js/homefeed.js`, `service/homefeed.js`): what is playing, favorites, recents, My teams games, reminders, recordings and Continue watching, with `tivibro://` links, read from the helper's luna `home` method (subscribe for changes).
- **Phone API** (`docs/wiki/Phone-app-protocol.md`, `service/companion.js`, `app/js/phone.js`): the phone app's LAN API on port 47810, open to any client that pairs: discovery, a pairing code shown on the TV, HMAC-signed requests, then `POST /v1/ask { what, args }` for the guide, channels, favorites, reminders, recordings, Movies and Shows (including My list and watched marks), Sports, Plex, settings and more.  People build their own remotes, Home Assistant integrations and MCP servers on it.  A new ask needs: a handler in `phone.js`'s table, a time limit in `ASKS` in `service/companion.js` (an ask missing there is refused), `SEALED` if it carries logins, a row in the protocol document, and a check in `tests/soak/phone-asks.js`.  Asks respect the active profile, the PIN and parental settings exactly as the TV screens do, and change things the same way the TV's own menus do (the same functions, so lists, Trakt and the home rows follow).

## Rules that are not optional

**Old TVs.**  One IPK runs on webOS 4 to 26.  App code must parse and run on Chromium 53: no `async`/`await`, no object spread, no optional chaining or `??`, no CSS grid, no `\p{...}` Unicode property classes in regular expressions, no `gap` without the `nogap` fallback (`npm run nogap`).  Newer APIs only behind a `typeof` check with a fallback (`AbortController`, `DecompressionStream`, `TextDecoder`).  The helper service is plain ES5 for Node 0.12: `var` and `function`, callbacks, no arrow functions, no template literals, no `let`/`const`.  `bash tests/engines/run.sh` runs the app and helper on the old Chromium and Node builds (`npm run lint` only checks syntax with today's Node, so it won't catch these).  See `docs/COMPATIBILITY.md`.

**The remote first.**  Every feature works with arrows, OK and Back alone, and with the Magic Remote's pointer.  Back always goes up one level.  Hold OK (600 ms) opens options.  Views receive action names (`up`, `ok`, `hold`, `back`, `red`, `long:info`...) from `UI`, never key codes.

**Speed and memory.**  Lists stay fast with 15,000 channels (and playlists with 50,000 or more), nothing slows a channel starting, and webOS closes an app at roughly 500 MB, far sooner on 1 GB TVs, where the app and the helper share what's left.  Big data belongs in the helper or IndexedDB, not in app memory; keep objects flat and short-keyed.  In the helper, read big lists as they arrive (`service/jsonstream.js`), never parse a big file just to throw it away, keep one copy in memory (`SMALL` TVs keep less: `service/vod.js`, `service/relieve.js`), and let the app's `Player.memSafe()` / `busyTV()` hold back background work while something plays.  Reports from users carry memory readings: read them before guessing.  When the helper parses a big file (a guide, a movie list) and keeps pieces of it, copy each kept string (`own()` in `service/guide.js` and the app's guide worker in `epg.js`): V8 keeps a slice of 13 characters or more pointing into the whole decompressed file, so a few kept titles held an 85 MB guide in memory.

**Never lose the user's work.**  The provider's data is never changed: hiding, renaming, custom groups and sorting are overlays (`Store.edits`) keyed by stable channel keys, so a playlist refresh keeps every edit.  Anything destructive asks first or can be undone.

**Show the current state.**  Every settings page, status line and screen shows what is true now, and updates when it changes (see `Settings.live`, `WebEdit.onStatus`).

**Nothing plays by itself.**  TiviBro never starts video on its own (no autoplay after setup or a playlist change).  The only exception is the user's own "Turn on last channel at launch" setting.

**No secrets anywhere.**  Never put a provider address, username, password or stream link in code, tests, fixtures, screenshots, logs or issues.  Logs mask credentials (`Log`), the web editor never receives logins (only server names), and tests use `tests/mock/mock_provider.js` (any login works; `demo` / `demo`).  Real-provider tests (`tests/real/`) read logins from a file outside the repository.

**Privacy.**  The TV app has no analytics.  The only thing it sends about itself is an anonymous daily count (version and webOS version, no ID, `Update.countMe`), which users can switch off.  Don't add telemetry, tracking IDs, third-party SDKs or remote calls without a matching line in `docs/wiki/Privacy-and-security.md` and `site/privacy/index.html`.

**Comments.**  Every file starts with a comment saying what it is for, and every function of 20 lines or more has one above it saying what it does and anything a reader wouldn't guess.  `scripts/doc-check.js` (run by lint) fails when a file gains an uncommented long function; `node scripts/doc-check.js --list` shows the older ones still to do, and `--update` lowers the baseline after commenting them.

**Shared files stay in sync.**  `app/js/names.js`, `tidy.js`, `pubepg.js`, `links.js`, `plrules.js`, `events.js`, `vodview.js`, `plshape.js` and `i18n.js` are copied into `service/editor/` by `npm run build` (`scripts/build.sh`; the helper itself loads `vodview.js` and `plshape.js` from there); lint fails if a copy differs.  Edit the `app/js/` original and run the build (or copy the file).

**Every text in every language.**  The TV app, the web editor and the phone app are translated (the list is `i18n/langs.json`; `node scripts/i18n-add-lang.js` adds a language everywhere at once, and its `close` map sends a language TiviBro doesn't have to a close one, such as Bosnian to Croatian), and `npm test` fails while any language is missing any text, in any part.  So a change that adds or rewords text the viewer sees ships its translations in the same commit: `node scripts/i18n-todo.js <code>` lists what each language is missing, translate it, then `node scripts/i18n-import.js <code> done.json`.  When a row's text changes, remove its old key from the dictionaries.  Text the checker can't see (a label passed through a variable) gets a local `T('...')` so it's found.  The TV loads only the dictionary it shows (`I18n.boot`, `I18n.need` before answering a phone or the editor in another language); `app/js/lang/keys.js` lists every text for `I18n.known` and is rewritten by `i18n-import.js` (or `node scripts/i18n-keys.js`).  Bottom-bar hints are found as `['', 'text']` or `['', 'text', 'button']`, and both sides of `T(cond ? 'a' : 'b')`; text built another way needs `T('...')`.  CONTRIBUTING.md (Translations) has the details.  The phone app's Android strings (`android/app/src/main/res/values-<code>/strings.xml`) need the same languages.  The user guide, changelog and README stay English; the website's pages are translated by `scripts/site/i18n-site.js` into `site/i18n/<code>.json` (its own check is `tests/unit/site-i18n.test.js`).

**Every setting everywhere.**  A setting goes in `app/js/settings.js`, never a TV-only panel, so the phone app and the web editor get it with no code of their own, and `tests/soak/phone-asks.js` gets a check that the phone sees it and can change it.  A row the phone changes while TiviBro is behind another app is made through `Settings.phone.change` with only `{ op, on | v }` (`app/js/setsnap.js`, `service/companion.js`).

**Credit data sources.**  A new outside source of data (like ESPN, TMDB, TheTVDB or FIS) follows its terms (cache answers, don't ask more often than needed, fetch it through the helper), and gets a line in **Settings > About** and the README in the same change.

**Writing style for anything a person reads** (UI text, the user guide, the changelog, release notes, issue replies): plain words for viewers, not developers; two spaces between sentences; never an em dash (use a colon, a comma or a new sentence).  Say what happens and what to press, with screen names in bold in docs (**Settings > Playback and buffering**).

## How a change is made

1. Read the files you will touch.  Each source file starts with a comment that explains what it does and why; keep it accurate when you change the file.
2. Make the change in the right layer (see "Where things go" below).
3. Add or update tests: a unit test in `tests/unit/` (plain Node, `ok(name, condition)` style, added to `test:unit` in `package.json`), and for anything on screen a soak test in `tests/soak/` that drives the app in Playwright against the mock provider.  A test for a bug fix should fail without the fix: check that it does.  The mock provider takes switches for awkward providers (`MOCK_CUT_VOD`: the whole movie list is cut off but single categories answer; `MOCK_ONE_REQUEST`, `MOCK_CHAOS`, `MOCK_BIG`, `MOCK_BIG_VOD`, `MOCK_BIG_EPG`, `MOCK_EVENTS`, `MOCK_TEAMS`, `MOCK_ALPINE`, `MOCK_RADIO`, `MOCK_CC`; see the top of `tests/mock/mock_provider.js`).
4. Text a viewer sees: its translations in every language (see "Every text in every language").  User-facing change: a line under `## Unreleased` in `CHANGELOG.md` with a **bold headline that makes sense on its own** (release notes show only the headline), and the user guide (`docs/USER-GUIDE.md`; the wiki is built from it with `node scripts/wiki/build.js`).  New settings go in the guide's settings tables.
5. Run `npm run lint` and `npm test`.  For screens, run the soak test (`node tests/mock/mock_provider.js`, `npm run serve`, then `node tests/soak/<name>.js`); give `npm run serve` a fresh `TIVIBRO_KV_DIR` when a test needs the helper to start with nothing kept.  For old TVs, `bash tests/engines/run.sh browser`.  A few timing tests can fail on a busy machine and pass when run alone (`freezewatch.test.js`, `memlog.test.js`, `record-download.test.js` "stopped by hand"; the companion tests when something else holds ports 47810 and 47811): run the file alone before chasing them.
6. Open a pull request against `main` and fill in the template.  Don't edit the `homebrew` branch, release files, the version number or release notes: maintainers cut releases.

## Where things go

| You want to | Do it in |
|---|---|
| Add a setting | A default in `Store`'s `DEFAULTS` (`app/js/store.js`), a row in `app/js/settings.js` (`choice`, `toggle`, `action`, `page`, `info`), the behaviour where it applies, and a row in the user guide's settings table |
| Add a remote action | `Keymap.ACTIONS`, `SHORT` and `CONTEXT_ACTIONS` (and `DEFAULTS` if it gets a button) in `app/js/keymap.js`, then a `case` in `Views.runAction` (`app/js/views.js`) |
| Add a quick menu button | `QP_BUTTONS` and `qpActions()` in `app/js/views.js` |
| Change the guide | `app/js/epg.js` (app side, worker), `service/guide.js` (helper side for big guides): keep the two matching rules in step |
| Change channel loading or a provider format | `app/js/source.js` (Xtream Codes and M3U into one compact channel shape) |
| Change Tvheadend playlists | `service/tvh.js` (Digest login, channels with tags as groups, `/tvh/play`, `/tvh/rec`, `/tvh/img`, `/tvh/xmltv` and the server's DVR at `/tvh/dvr`), `loadTvh` in `app/js/source.js`, and the Tvheadend part of `app/js/record.js` (Record sets a server timer; the server's recordings join `Record.recs` with ids `tvh:<playlist>:<uuid>`), and `toServer`/`unServer` in `app/js/recrules.js` (a series rule on a Tvheadend channel is the server's autorec, kept as `rule.tvh`; the sweep leaves those channels to the server).  Tests: `tests/unit/tvh.test.js`, `tests/soak/tvheadend.js`, mock `tests/mock/mock_tvh.js` |
| Change what a channel or group name shows | `app/js/names.js` (rules) or `Library` overlays (`app/js/library.js`) |
| Change Movies and Shows | `app/js/vod.js` (lists, languages, categories, playback; `provTitle()` turns provider names like "Title \| 1993 \| TR-ENG" into a title and year for TMDB, Trakt and trailers; `byCategory()` reads one category at a time when a provider cuts off the whole list), `service/vod.js` (the helper slims big lists) |
| Change Watch from the start | `app/js/fromstart.js`: a movie on a live channel looked up in Plex, Jellyfin and the provider's movies, offered on Yellow and in the channel and guide menus, one row per copy, best quality first |
| Change trailers | `watchTrailer` in `app/js/vod.js` and the movie page in `media-moviepage.js`; `app/js/ytapp.js` picks the YouTube app on an LG TV (**Trailers open in**), with `service/ytapps.js` listing the installed ones (webOS refuses `listApps` to web apps, so the helper reads the apps' `appinfo.json` files) |
| Change search | `app/js/search.js` (the Search screen), `searchrows.js` (results as rows of cards), `searchpad.js` (the on-screen keys for search as you type on the Plex and Jellyfin tabs) |
| Change what a playback error says | `giveUp()` in `app/js/player.js`: the provider's own HTTP answer comes first (`cur.lastHttp`, also set from the helper's ffmpeg when it says "Server returned 5XX"), then DRM, then what the file holds (`rescue()` reads it with the helper's probe and tries the converter once).  Only say "a format the TV cannot decode" when nothing better is known |
| Change playback | `app/js/player.js` (engines, buffering, reconnects), `app/js/caps.js` (what the TV decodes), `app/js/embedsubs.js` (built-in subtitles: reading, timing, showing), `app/js/mkvsubs.js` and `app/js/mp4subs.js` (MKV and MP4 subtitle formats), `app/js/convert.js` with `service/convert.js` and `service/ffmpeg.js` (sound the TV can't play, converted by the helper's ffmpeg: docs/FFMPEG.md) |
| Add a web editor page or action | `service/editor/index.html` (the page) and the `RUN` table in `app/js/webedit.js` (commands the TV carries out); the browser sends `POST /api/command {type, args}` |
| Add a helper route | `service/proxy.js` routes to modules like `service/guide.js` and `service/vod.js`; plain ES5; bind localhost only unless it is the editor or phone LAN server.  A route that changes anything or reads private data goes in the `ctlRoute` list, which needs the secret the helper hands TiviBro at start (`X-TiviBro-Ctl`, sent by `Net.ctlFetch`), so a web page in the TV's browser can't reach it over localhost |
| Call a webOS service (luna) | From the app, `PalmServiceBridge` works only for what webOS allows any app (try it with `luna-send-pub` on a rooted TV; `listApps`, for one, is refused).  The helper (`lcall` in `service/service.js`) can do more, and on a rooted TV it runs as root |
| Change the playlists list | `playlistPage` and `movePlaylist` in `app/js/settings.js` (order, Move up and Move down; the order is the order of `Store.settings.playlists`) |
| Change the phone app protocol | `service/companion.js` (TV side), `app/js/phone.js` (TiviBro side), `android/.../proto/` (phone side), `docs/wiki/Phone-app-protocol.md`, and the Android tests (`tests/android/fake-tv.js`) |
| Change the first-run screens or the set-up tour | `App.setup` in `app/js/app.js`, `app/js/tour.js` |
| Change Sports | `app/js/sports.js` (ESPN boards, matching games to channels and guide listings), `sportshub.js` (the Sports screen), `sportslive.js` (score in the corner, alerts), `teams.js` and `watch.js` (My teams, reminders before games), `field.js` and `arena.js` with `arenapitch.js` and `arenadiamond.js` (the football field, rink, court, soccer pitch and baseball diamond drawings), `service/alpine.js` (the FIS Alpine skiing calendar, cached 6 hours, behind the helper's `/sports/alpine`).  An Alpine race whose channels are only in groups the viewer hides is still offered, marked as in a hidden group, with **Show the group**.  Per-team switches live under **Settings > Sports > Each team** |
| Soccer clubs and national teams in My teams | `app/js/teams.js` between `soccer-teams:start` and `soccer-teams:end`, made by `node scripts/gen-soccer-teams.js` from ESPN's team lists (run it each August, after promotion and relegation; add guide names in its ALIASES).  Ids are ESPN's (`soccer:359`), so `sports.js` teamId matches by ESPN id in every competition, and `soccerFits` picks the competitions a followed club loads. |
| Change Plex or Jellyfin | `app/js/plexkit.js` gives each server kind the same view, page and phone parts: `plex.js`, `plexview.js`, `plexpage.js`, `plexshelf.js`, `plexphone.js`, `plextop.js` (Plex), `jellyfin.js` (Jellyfin mapped to Plex's shapes), `service/plex.js` and `service/jellyfin.js` (the helper side; tokens never leave the helper unsealed).  Whether the server converts a title is `converts()` in `plexpage.js`; on an Android box `boxPlays()` keeps files its own player decodes (from `BoxPlayer.caps`, read by `Caps.boxVideo`) out of the server's converter |
| Change My media (DLNA, SMB, WebDAV, Dropbox, Drive, USB) | `app/js/media*.js`, `mediastore.js`, `media-series.js`; `service/media-*.js` (the library, scans, metadata) |
| Change Radio (radio stations on their own screen) | `app/js/radio.js` (the screen and its full screen), `library.js` (`isRadio`, `radioGroups`, `radioChannels`: stations left out of `groups()` and `channels()`), `player.js` (`radioStream`: web radio on the TV's player, `.pls` read), `views.js` (`radioGroup` for CH + and CH −); `service/radio.js` (the song from Icecast metadata) |
| Change recording, downloads or rewinding live TV | `app/js/record.js`, `recordings.js`, `recrules.js`; `service/record.js` and `record-agent.js` (ffmpeg); `service/timeshift.js` |
| Change channel logos | `app/js/logos.js` (the logo library, name matching), `service/imgcache.js` (logos kept on the TV) |
| Change how live TV streams are relayed | `service/proxy.js` (relay, User-Agents, HLS, retries), `service/tsprobe.js` (stream timing in the log).  `app/vendor/mpegts.js` and `app/vendor/dash.js` carry TiviBro's own patches, each listed in `app/vendor/PATCHES.md`: keep that list current when you touch either file |
| Add a launch action or something to the launcher feed | `app/js/launch.js` or `app/js/homefeed.js`, and `docs/LAUNCH-API.md` |
| Change profiles, Trakt or parental controls | `app/js/profiles.js`, `trakt.js` with `service/trakt.js`, `parental.js` |
| Change the website | `site/` (deployed by `.github/workflows/pages.yml`) |

## Storage

- `localStorage`: `tivibro.settings` (all settings, playlists with their logins) and `tivibro.edits.<playlist id>` (the user's overlays).  Changes go through `Store.saveSettings()` and `Store.saveEdits()`.
- IndexedDB `tivibro`: channel lists (`playlist:<id>`), movie and show lists (`vod:<id>:movie|series`), restore points.
- Backups (`Backup` in `app/js/webedit.js`) carry settings and edits; keys in `KEEP_LOCAL` stay with the TV.
- Sharing between devices (`app/js/share.js`, phone ask `share`): playlists are matched across devices by `Share.keyOf` (kind, host, login or MAC); a new Settings key that should copy with a part goes in `Share.PARTS`; phone-only Settings rows use `phoneOnly()` (left off the TV's own Settings).

## Things that look like bugs but are on purpose

- The Phone app settings section shows only in test builds (`alpha` or `beta` versions).
- Video for the TV's own player goes direct for http and through the helper for https or a custom User-Agent; MKV files with subtitles and MP4 files with subtitles share one resolved session URL between the player and subtitle reads (`embedsubs.js`), and every new engine start (a reconnect, play after a long pause) asks the link again for a fresh session with a 16-byte read, keeping the parsed index, the lines read so far and the selection.
- New editor passwords and pairing codes leave out look-alike characters (`0/O`, `1/I/L`, `2/Z`, `5/S`, `6/G`, `8/B`, `U/V`); the editor login treats look-alikes as the same.
- Headless Chromium can't decode HEVC or AC-3; a stream that fails in a soak test may play fine on a TV.
- In fullscreen, Hold OK opens the channel guide; the channel's own menu is Red (the button can be changed in **Settings > Remote and buttons**).  Name the mapped button in on-screen text (`Keymap.buttonsFor`) rather than a fixed one.
- A live channel that keeps stopping for a moment on TiviBro's own player moves itself to the TV's player and remembers it (`hopSwitch` in `player.js`), unless the viewer chose a player for it.
- A link that ends in `.php` or has no media ending can answer with an HLS playlist; the player looks at the first bytes before giving up (`sniffHls` in `player.js`).
- A provider answering 407 (proxy login) to a channel is passed on as 403 (`service/proxy.js`): Chromium treats a 407 from a server as a network failure, and the viewer was told the TV couldn't decode it.
- A movie the TV's player refuses is read once by the helper's ffmpeg and tried through the converter (`rescue()` in `player.js`), except when the converter can't help: a picture bigger than 4K, or H.264 in 10-bit, 4:2:2 or 4:4:4 (TVs decode 8-bit H.264 only, and the converter copies the picture).
- On an LG TV, a Plex title whose video isn't H.264 or HEVC and whose sound isn't one the TV plays goes to the server's converter (`needsBoth` in `plexpage.js`), since TiviBro's own converter sends MPEG-TS, which can't carry VP9 or AV1.  An Android box plays such files itself.
- **Trailers open in** lists YouTube apps the helper found; an app can open without playing the trailer when it doesn't read a video from its launch (`contentTarget`), as LG's does.
- `docs/wiki/` is generated from `docs/USER-GUIDE.md`: edit the guide, not the wiki pages.

## Asking for a change

A prompt that works well, after attaching the knowledge base:

> I want to add *(the feature)* to TiviBro.  Viewers should see *(what changes on screen)* and use it with *(which buttons)*.  Follow the rules in the knowledge base: Chromium 53 and Node 0.12 compatible, remote first, no secrets, tests, a CHANGELOG line and the user guide.  First list the files you'll change and why, then show the changes.

Ask your assistant to show you the files it plans to change before it writes code, and paste back test output if anything fails.
