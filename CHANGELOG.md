# Changelog

## Unreleased

<!-- Start each headline with where it applies: [All], [LG webOS], [Android TV], [Phone app] or [Website].  The release notes group by it. -->

- **[All] Choose between Soccer and Football in English.**  Until now, TiviBro's English menus always said **Soccer**.  Many viewers around the world know the sport as **Football**, the usual term in British English.  If you prefer that name, turn on **Show Football instead of Soccer** under **Settings > Sports**.  **Soccer** remains the default.

## 0.6.0 (alpha 394, 2027-01-01)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 394

- **[All] A playlist address with a space no longer crashes the helper** (issue #640): an M3U or Xtream address with a space or a letter outside ASCII in it made the network helper stop every time the list was read.  Those characters are now encoded, and anything else the address can't be read with comes back as an error.
- **[All] No more "Cannot read property 'trigger' of null" after an HLS error** (issue #504): TiviBro stopped the HLS player from inside its own error handling, which then tripped over itself.  It now stops it just after.

## 0.6.0 (alpha 393, 2026-12-31)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 393

- **[All] Tvheadend channels on another multiplex start the first time** (issue #630): a server with one tuner still held the last channel for a second or two and refused the new one, so standard definition channels waited 17 s and then played on the retry.  TiviBro now asks again for a few seconds until the tuner is free.
- **[All] Leaving a converted channel frees the tuner at once** (issue #630): the audio converter kept reading a live channel for a minute after you left it, which blocked the next channel on a one-tuner Tvheadend server.  It now stops after 8 seconds, and at once when another live channel is asked for.
- **[All] College bowl games and the playoff keep their teams in January**: the college football season ended on December 31 for team matching, so New Year's bowls and the playoff lost their reminders and team badges.  It now runs to late January.
- **[All] No more endless retries when the TV's player refuses a channel while the helper is busy** (issue #632): it tried again once a second without end; it now waits between tries and gives up like any other channel.


## 0.6.0 (alpha 392, 2026-12-31)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 392

- **[All] Radio finds an Xtream provider's radio streams** (discussion #621): Xtream panels list radio among the live channels as their own kind of stream, often in groups that don't say radio; those are stations now too.


## 0.6.0 (alpha 391, 2026-12-31)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 391

- **[All] Move or hide one Plex or Jellyfin shelf in two presses**: **Red** (or **Menu ≡** on a box remote) on a Home shelf offers **Move this shelf up**, **Move this shelf down** and **Hide this shelf**, next to **Arrange home shelves**.
- **[Android TV] Menu ≡ is the options button on more screens**: on a Fire TV or Shield remote, which has no colour buttons, **Menu ≡** now does what Red does on Plex, Jellyfin, title pages, My media, Movies on now, Recordings, Radio and Search.
- **[Android TV] Open TiviBro when the box wakes from standby** (discussion #624): a new switch next to **Open TiviBro when the box turns on**, for boxes that sleep rather than power off.
- **[All] You can unfollow soccer clubs missing from this season's lists**.  They stay under **Settings > Sports > Your teams** until you unfollow them.  If you keep following a club, its games appear again when it returns.

## 0.6.0 (alpha 390, 2026-12-30)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 390

- **[All] Radio** (discussion #621): your playlist's radio stations get their own screen, **Radio** in the side menu, and leave the channel lists and the guide.  A station is a channel marked `radio="true"`, a web radio link (Icecast and Shoutcast `.mp3`, `.aac`, `.ogg`, and `.pls` files pointing to one), a channel in a group named Radio, or a Tvheadend radio channel.  **OK** plays a station with the list still in view and shows the song it's playing when the station sends it; **OK** again goes full screen with the station's logo, name and song, and **CH +** and **CH −** go through the group's stations.  Web radio plays on the TV's own player straight away.  **Settings > Channels and groups > Radio stations in their own screen** switches it off.

- **[All] My teams checks soccer rosters each season**.  The update flags short or empty league lists and missing or duplicate team IDs, and shows which clubs joined or left.

## 0.6.0 (alpha 389, 2026-12-30)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 389

- **[Website] The stats page's Google Play numbers end on the newest day Play has install numbers for** (it showed 0 devices for the days only the crash report had reached).
- **[Android TV] No more "Cannot read properties of null" error reports from the box's player** (issue #616): when the box's player stopped in the middle of its regular check (an error or the end of a video), the check carried on and threw.


## 0.6.0 (alpha 388, 2026-12-30)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 388

- **[All] Clock while watching** (discussion #603): **Settings > Appearance** can keep the clock in its corner over fullscreen video.
- **[All] Close the channel list after picking a channel** (discussion #603): an option in **Settings > Playback** for one OK to switch and close the list over the picture.
- **[All] A second playlist's guide is read again on its own schedule** (issue #613): only the first playlist's guide age was checked while TiviBro stayed open, so another playlist's guide ran out until the next start.
- **[All] My teams finds both sides when one country's name is part of the other's.**  The guide now picks up Guinea in Guinea-Bissau v Guinea and Congo in Congo DR v Congo.
- **[All] My teams is less likely to mix up soccer clubs that share an abbreviation**.  Example: MUN now means Manchester United in the Premier League and Bayern Munich in the Bundesliga.

## 0.6.0 (alpha 387, 2026-12-29)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 387

- **[All] Channels and movies show as playing sooner**: the "Tuning" card went up to 0.4 s after the picture started moving.  It now goes as the picture plays.
- **[All] Plex and Jellyfin films with several sound tracks start sooner**: when this TV plays all of them, the file is no longer read first to check its sound (a second or more over the internet).
- **[All] A Jellyfin server named the home-network way plays as a home server**: one-word names and names ending in .local, .lan, .home.arpa or .internal waited for a far server's 8 s cushion.


## 0.6.0 (alpha 386, 2026-12-29)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 386

- **[LG webOS] USB drives and formatting on rooted webOS 26 TVs** (issue #587): webOS 26 refuses the Homebrew Channel's root commands to TiviBro's helper, so the recording agent never started and TiviBro said the TV wasn't rooted.  The app now starts the agent itself when that happens.
- **[LG webOS] Guides and pictures from more HTTPS servers on webOS 5 and 6** (discussion #500): the helper offered only one kind of key (P-256), so servers using another (epgshare01, epg.pw, TheTVDB, ibb.co) failed with "wrong curve".
- **[All] The log names the TV's language correctly**: a TV set to Portuguese (Brazil) logged "not in TiviBro yet" though TiviBro showed Portuguese.  Close languages now say which one TiviBro shows (Serbian: Croatian).


## 0.6.0 (alpha 385, 2026-12-28)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 385

- **[All] Reset one kind of edit at a time** (discussion #500): **Settings > Channels and groups > Reset this playlist's edits** is a page now, to reset only guide assignments, renames and logos, hidden channels and groups, or your groups and order.  **Reset everything** says plainly that it also clears Favorites and watch progress, as it always did.
- **[All] M3U channels with a User-Agent on their #EXTINF line keep their names** (issue #597): a comma inside a quoted attribute, such as `user-agent="... (KHTML, like Gecko) ..."`, was read as the start of the channel's name.  That User-Agent, and a `referrer="..."` there, are now sent with the channel.


## 0.6.0 (alpha 384, 2026-12-28)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 384

- **[All] Bigger channel logos in the channel lists at Guide row size Biggest** (discussion #248): the Channels screen's list and the list over a playing channel too, their rows a little taller.
- **[All] MLS is under Settings > Sports > Soccer**, with Europe's clubs and the national teams, whatever your playlist's channels.
- **[All] Readability fixes on some themes**: on light themes the error message over a channel was dark on dark, and Movies on now's LIVE tags were dark blue on dark grey.  On Black and white the info panel's LIVE was white on white.
- **[All] Catch-up from M3U playlists that say it once for the whole list** (issue #592): catch-up written in the playlist's first line (`#EXTM3U catchup="shift" catchup-days="7"`), or as `timeshift` or `catchup-days` alone on a channel, is read now.
- **[All] A DASH channel the provider refuses says the provider's error** (issue #594): it said "error 127" (from the helper's address) for a 403.
- **[LG webOS] Format a USB drive works on rooted TVs that show the drive to apps** (issue #587): on webOS 26 the helper sees the drive itself, so Format said the TV wasn't rooted.  Formatting now always goes through TiviBro's root helper on a rooted TV.

## 0.6.0 (alpha 383, 2026-12-28)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 383

- **[All] Movie and show details in your language**: titles, summaries and genres in the guide, on **Movies on now** and in My media now come in TiviBro's own language, and your provider's Movies and Shows get their summaries in it too, on the TV and in the phone app.  What isn't translated stays as your provider has it, or in English.  **Settings > Movies and shows > Metadata language** picks another one, now from every language TiviBro has.
- **[All] Your provider's movies and shows under their titles in your language**: turn it on with **Settings > Movies and shows > Movie and show titles > In the metadata language**.  "EN - The Godfather (1972) [4K]" then shows as "EN - Kummisetä (1972) [4K]" on a Finnish TV and in the phone app, and search finds both names.  **A to Z by** picks which of the two an A to Z list goes by; your provider's own order stays as it is.
- **[All] Fixed the screensaver's clock standing still on a 24-hour clock**: every look showed the minutes in small letters, and they changed only once an hour.
- **[All] The border round the chosen poster no longer goes missing**: on your provider's Movies and Shows, holding **Up** went past the buttons and round to the last row, and no poster had a border after that.  Held, **Up** now stops at the top.
- **[All] The buttons under a movie's or show's summary are one press away on every row**: on your provider's Movies and Shows, **Up** goes to **Play**, **Summary** and the rest for the title you're on.  Before, they opened only from the first row.  **Up** again goes to the row above, and held it runs straight past the buttons.
- **[All] The side menu keeps the remote when you open it while a page is still loading**: opened right after choosing Movies or Shows, the menu stayed on the screen but the buttons moved the posters behind it once they came in.  The same is fixed on My media and on a Plex or Jellyfin title.
- **[All] No English logo over a title in your language**: with no logo in your language, the title is written instead, on **Movies on now** and everywhere else.
- **[All] Posters in your language on your provider's Movies and Shows**: turn it on with **Settings > Movies and shows > Movie and show posters > In the metadata language**.  A title with no poster in your language keeps your provider's.
- **[All] Your provider's movies get their title logo and a large picture at the top**: as on **Movies on now**, with the year, rating and cast when your provider leaves them out.  Without a TMDB token this is for TiviBro in another language than English.
- **[All] Sports scores load where the TV's browser couldn't fetch them**: they now come through TiviBro's helper when the first try fails.  If ESPN can't be reached at all, the Sports screen says what may be stopping it (an ad blocker, a VPN or a DNS filter).  ESPN refuses many VPNs, and the screen now says so.  **Try again** asks at once, and the screen also tries by itself.
- **[Phone app] A TV's or box's menu no longer offers Turn on when it's already on**.  In Finnish the button now says "Kytke päälle" (turn on) rather than "Ota käyttöön" (enable).
- **[All] When ESPN refuses your connection, TiviBro no longer asks for every league every 30 seconds in the background**: it waits a minute, then longer each time, up to a quarter of an hour.  Opening Sports and **Try again** still ask at once, and the open Sports screen goes on trying by itself.
- **[All] OK opens the group the group bar names** (issue #586): with the Channels screen's groups as a bar and Show a group's channels set to When you press OK, OK played the channel under it, so a group could never be opened.
- **[All] CH + and CH − work over "Still starting"**: the card closes and the next channel starts, as without it.
- **[All] Follow soccer clubs and national teams in My teams** (discussion #581): Settings > Sports > Soccer has Europe's clubs by league and the national teams by region, the women's apart.  A club followed once has all its games, its league, its country's cups and Europe's, with reminders, scores while you watch and alerts.  Sports also has the Europa and Conference League, the national cups and the national teams' competitions.
- **[All] Bigger channel logos at Guide row size Biggest**: about 45% bigger than before, so logos read from across the room.
- **[All] HDHomeRun channels that take a while to tune are left to start**: TiviBro asked a second time after about 8 s, which took another tuner or got "503" when none was free.
- **[All] Coloured icons in Settings, if you like**: **Settings > Appearance > Coloured icons** gives each section's icon a colour of its own again.  Off by default.
- **[Android TV] Doubling 25 and 30 fps can be turned off**: with frame rate matching on, **Settings > Playback > The box's player > Double 25 and 30 fps** off gives the TV 25 or 30 Hz as the channel is, for TVs that smooth motion themselves.
- **[All] Cancel on "Exit TiviBro?" gives the screen its buttons back**: asked from the side menu, the arrows went on moving in the closed menu.

## 0.6.0 (alpha 382, 2026-12-27)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 382

- **[All] HEVC channels over HLS play in more places**: the HLS player is updated (hls.js 1.6.19), which plays HEVC video inside MPEG-TS segments.
- **[All] Small text is smaller**: it looked the same as Medium.  The guide, the channel list and the side menu now use smaller letters with Small.
- **[All] Fewer closes on 1 GB TVs and boxes**: the public guide reads at most three files at once there (six before), and Watch from the start no longer looks up every movie on now every 10 minutes.  It looks a movie up when it plays, when its menu opens, or when the guide rests on it.
- **[Android TV] Refresh rate switching works on more boxes**: a live channel that doesn't say its frame rate is now measured as it plays, and 25 and 30 fps channels switch to 50 and 60 Hz.  Each step is in the box's log.

## 0.6.0 (alpha 381, 2026-12-26)

Pre-release: expect rough edges, and keep a backup before installing.

### In alpha 381

- **[All] A show's name beside its title logo lines up**: on a Plex or Jellyfin episode with a title logo, the episode's name and the chips beside it sat low and to the side; they're now centred on the logo.
- **[Android TV] Sports on a remote without colour buttons**: **Hold OK** on a game now also offers **Follow a team** and **Rows and leagues**, and **Settings > Sports** has **Rows and leagues** too.
- **[All] Search settings shows results as you type**: press **Yellow** in Settings and matching settings are listed under the box from the second letter, no OK needed.  **Down** goes to them.  Letters without marks find words with them ("aani" finds "ääni").
- **[All] Details for titles in Cyrillic, Greek, Arabic, Hebrew, Hindi, Thai and East Asian letters**: movies and shows named in them were never found on TMDB or TheTVDB.
- **[All] Missing posters fill in while you look at a category**: a poster found on TheTVDB showed in the list of movies or shows only after you moved.
- **[All] Watch from the start finds foreign films by either name**: a film your guide calls "Life Is Beautiful" is found whether your provider lists it so or as "La vita è bella".
- **[All] Search settings works in Arabic and Hindi**: a word in either used to find nothing, on the TV and from the phone.
- **[Phone app] Update checks and downloads work in every language**: on a phone set to Finnish and several other languages, the app always said it couldn't reach GitHub.
- **[All] Scanning the TV's pairing code finds the TV more often**: a TV on more than one network could put the wrong address in its code, and the scan then did nothing.  The phone now looks for the TV when that address doesn't answer, and says what went wrong if it can't pair.
- **[Android TV] The phone app shows a sleeping box as off**: it said On and TiviBro open while the box was asleep.  **Turn on** in the phone app now wakes it.
- **[Android TV] The phone app knows when TiviBro on the box is behind another app**: it said TiviBro was open whatever was on screen.  **Open TiviBro on the TV** now brings it back, with **Display over other apps** allowed for TiviBro in the box's settings.
- **[Phone app] No Turn off button for an Android TV box**: Android doesn't let an app turn a box off, so the button only gave an error.
- **[Phone app] A ski race that's over no longer keeps its Watch and Remind buttons**: with the phone app in any language but English, a race gone from the TV's Sports still looked like one to watch.

### In alpha 380

- **[All] More European football in Sports**: the Eredivisie, Primeira Liga and Süper Lig join the leagues (scores, game pages, the pitch drawing and channels from your guide).  On a TV in Dutch, Portuguese or Turkish that league shows first, and elsewhere in Europe Sports starts with the Champions League and the Premier League instead of the US leagues.  **Blue** in Sports shows or hides any league.
- **[All] Settings saved before going back can be deleted**: in **Settings > System**, pick one to put it back or delete it.
- **[All] Running time in hours and minutes on the big Play button**: Plex, Jellyfin and My media title pages show 1:52 with the total minutes smaller beside it, and Resume shows the time left the same way.

### In alpha 379

- **[All] Tvheadend channels that kept saying the server didn't answer**: changing channel, or a try given up while Tvheadend was still tuning, left that request open on the server for 20 s, holding a tuner, so the next try found none free.  TiviBro now lets go of it at once.
- **[All] A plate behind channel logos**: **Settings > Appearance > Behind channel logos** puts a grey, light or dark plate behind every logo, so a black logo shows on a dark theme and a white one on a light theme.
- **[All] Catch-up the provider won't send goes back to live**: ◀ on a live channel whose provider answers nothing for that time now returns to live and says so, instead of an error saying the channel isn't sent, and ◀ again on that channel stays live for a few minutes.
- **[All] Dialogue boost leaves protected channels alone**: a channel with DRM or a ClearKey key plays as it is with dialogue boost on, instead of moving to the audio converter, which can't read it, and stopping.

### In alpha 378

- **[Phone app] Copy a playlist to your other TVs and boxes**, with everything you did to it: its login, groups, favorites, hidden channels, names, clean-up rules and guide matches.  On the playlist's page: **Copy to another TV or box…**.
- **[Phone app] Change a login on every device at once**: a playlist's **Connection** lists your other devices with the same playlist under **Also change it on**.
- **[Phone app] Delete a playlist from your other devices**, and **add a guide source to several** (**Also add it to**).
- **[Phone app] Copy settings to another TV or box**: pick the parts (Appearance, Playback, Audio and subtitles and more) in **Settings > Backups and restore points**.  Playlists and accounts stay as they are.
- **[All] Bigger keys on the Plex and Jellyfin search**, and a wider box, so the letters read from across the room.
- **[Android TV] Speak to search Plex and Jellyfin**: on a box with voice search, the search box has a **Speak** key, and the remote's mic button puts what you say into it while that search is open (elsewhere it opens Search, as before).
- **[LG webOS] Voice search, made easier to find**: the search box's key says **Speak or type**: the TV's keyboard has a mic, and the remote's mic button types into it.  Search says so under its box.

### In alpha 377

- **[Phone app] Add a playlist to several TVs and boxes at once**: **Add playlist…** has **Also add it to**, with the other devices paired with the phone, and a link shared to the app can go to several of them.  Each logs in by itself; the app says which got it and which didn't answer.
- **[All] Fewer closes with very big movie lists on any TV**: the network helper keeps at most 250,000 titles in memory (a TV held 379,000 and closed).
- **[All] A shorter log while a channel plays in memory-safe mode**: how much it holds is said once a channel, not every few seconds.
- **[All] Compare playlists takes a Stalker message whole**: a portal followed by several MACs (each with its date) is one login per MAC on that portal, without pasting the portal again.
- **[All] A channel whose first connection hangs is asked again at once**: when nothing at all comes from a provider that usually answers within a few seconds, TiviBro asks again after about 6 s instead of waiting out the whole start (17 s before the second try, which then played in 3 s).  A provider that is always slow to start is left to answer as before, and so is a channel that turns out slow on every connection (TiviBro remembers it).
- **[All] Less waiting on big lists**: Watch from the start looked through every movie for each movie on now, and on a list of 188,000 movies a press could wait up to 7 s.  It now uses an index made once, a little at a time.
- **[All] Fewer closes on 2 GB TVs with very big movie lists**: the network helper keeps less of the movie and show lists in memory while a channel plays through it.
- **[All] Your playlists at a glance**: in **Settings > Playlists and accounts** each playlist shows whether it's in use (a green dot), its channels, when it ends (green, yellow when it's under a week, red under two days) and its kind, as separate pills.  "On" and "Off" read as "Sí" and "No" there in Spanish.
- **[Phone app] The same playlist pills**, and in the web editor.
- **[Phone app] A Stalker portal's details pasted whole** (the portal, then MAC addresses with their dates) go to the right fields: the address to Portal address and the first MAC to MAC address.
- **[All] Backups keep your recording set-up**: the series and time rules, the network share recordings go to (with its login) and single recordings still to come are in a backup now, and come back with it, on another TV or box too.

### In alpha 376

- **[All] Easier to read on every theme**: the highlighted row on a red or blue theme has white text instead of black (Tube Red, Crimson, Synthwave, Graphite, GitHub Dark, Solarized Dark, Mint, and your own mix with the standard blue), the faint greys (channel numbers, times) and text in the theme's colour are a little brighter where they read faintly, and titles and cast lines over a movie's picture stay clear on every theme.
- **[Phone app] White text on the blue buttons**, as on the TV.
- **[All] Each buffer profile says what it does**: **Settings > Playback > Buffer profile** shows the note of the profile in use beside it (how soon it starts, how much it holds, and when to pick it), so Left and Right read each in turn.  Player engine, Stream format, Connection, Memory-safe playback and When a channel stops working have one for each choice too, as does the box's Buffer before playing.
- **[Phone app] The same notes under each choice** in Settings' lists, and in the web editor.
- **[All] Settings are easier to find your way around**: Playback has an **Info panel** part (whether it comes up, how long it stays and what it shows) and a **When a channel has trouble** part, instead of one long Switching channels.  Plex and Jellyfin share a heading in Online services, and the update rows in System are under **Update options**.
- **[All] Help for the settings that had none**: Reload guide, Dim past programmes, the reminder times, caption and subtitle size, Bold subtitles, Background, the clock, channel numbers, Add a profile, the PIN, Reset every button and Clear log.

### In alpha 375

- **[All] More text follows your language**: after a change of language, the mark on a channel that doesn't play and the bottom line of the app log stayed in the old one.  Button names in **Settings > Remote and buttons** and the seasons on a show's page were in English, and a show's page said **Show** as on a button.
- **[All] A Trakt list on My media keeps the name it was given**: a list called Home or Favorites was translated.
- **[All] A Tvheadend server that doesn't answer says so**: "The server refused the connection.  Check the address and port." instead of "The server returned an error (... ECONNREFUSED ...)".
- **[All] The whole summary on the Movies and Shows home**: the top cuts a long one off after two lines, so **▲** to its buttons now has **Summary**, which shows all of it.

### In alpha 374

- **[All] TiviBro speaks Finnish.**  The TV app, the web editor and the phone app are all translated.  A TV, box, phone or browser set to Finnish gets it by itself, and **Settings > Language** (Suomi) picks it on any other.
- **[All] Finnish as an audio and subtitle language**: pick it in **Settings > Audio and subtitles**, for the sound, for subtitles that turn on by themselves and for OpenSubtitles.  Sports then puts Finnish channels first, and a movie on a Finnish channel is found by its Finnish title.
- **[All] More of TiviBro speaks your language**: the buffer meter, the cast and director on a movie's page, and menu lines with a channel's or group's name in them (**Remove from**, **Switch to**, **Remind me**) stayed English.  So did **Movies on now** with nothing on, the headings in **My media**, **Movies** and **Shows**, the board that arranges their shelves, a show's page, and in most languages the first set-up screen (**Username**, **Connect**, **Test connection**).
- **[Phone app] More of it speaks your language**: saving and restoring a file, finding a category, an update downloading, the cast of a movie, and what the TV answers about pairing, volume and turning off.
- **[Phone app] Long words fit the buttons on the home screen** instead of being cut in the middle, as in Finnish and German.
- **[Phone app] The home screen's buttons open the right tab in every language**: Guide, Sports, Movies and Shows, My media and Settings opened the Remote unless the phone was in English.
- **[All] A language picked from the phone app or the web editor shows on the TV right away**: it was saved, but the TV kept the old one until TiviBro started again.
- **[All] About 1,400 more texts in every language**: menu lines, notices and lines put together from pieces that stayed in English, like **Block channel**, **Up to date** and **Reloading the playlist**.  The check that finds texts to translate couldn't see them, and now asks every language for them.
- **[Website] tivibro.app in Finnish**, and it says 15 languages.
- **[Android TV] 5.1 and 7.1 sound is loud enough on a box**: mixed down to stereo, a movie's voices came out about 11 dB down, so a 5.1 Opus movie from Plex sounded silent on the onn 4K Pro.

### In alpha 373

- **[Phone app] Search on the home screen**: one box finds channels, what's on now and later, and your provider's movies and shows.  It's also at the top of the TV's screen in the app.
- **[Phone app] A cleaner look**: every icon in one soft grey, sitting on its button without a coloured square behind it (red stays for Record and live, the accent for what's on).  The home screen has the Remote across the card and two even rows of shortcuts, the eighth **More** when there are others; the Quick Settings tile is ticked in the TV's ⋮ menu; **Home** joins the bar at the bottom.
- **[Phone app] Nothing cut off on the remote's second page**: Guide, On now and Sports are a list of rows, two lines each, and the quick buttons grow with the text.
- **[Phone app] The guide tells you more**: the episode's title when known, the age rating, genres and score, how long is left, the next two as small cards, and HD or 4K on the channel.
- **[All] Settings tiles in one style**: each section's icon beside its name in one soft grey, the focused tile's in the accent, instead of a different colour for each.
- **[All] On light themes, what's picked shows in the theme's colour**: the focused tile on the Settings home, the section you're in, the focused setting, the chosen option and the guide's channel row were a pale grey that washed out on a bright TV picture.  They now take the theme's accent, a little stronger.

### In alpha 372

- **[All] New buttons on title pages**: Plex, Jellyfin and My media pages have one big **Resume** (where you stopped and how long is left, with its progress bar) or **Play**, then round icon buttons with their names under them.  Watched, Watchlist and Favorite light up when on.  **Audio, subs** opens the sound and subtitle tracks side by side.
- **[All] OK on an episode plays it** on Plex and Jellyfin, as in their own apps: from a show's page, a season's page and Continue watching.  Its own page is under **Hold OK > Episode details**.
- **[All] A show's page has its seasons as tabs** with that season's episodes under them, starting on the one you're up to.  **A season's page lists its episodes** with their stories; the one you're on opens up in place.
- **[All] Hold OK on an episode** has **Play from here** (it and the rest of its season), **See all of Season N**, **Go to** the show and **Mark watched up to here**.  **An episode's page** shows the show, season and episode at the top, a **Season** button, and **CH+ CH−** for the next and previous episode.
- **[Android TV] No white bars at the right and bottom when TiviBro opens**: the box's web view flashed its own scroll bars for a moment while the page was scaled to the screen.

### In alpha 371

- **[All] A finished game's page shows its standings beside the score**: the right-hand panel stood empty (a game that's over has no channels) with the standings below it.
- **[Website] The tour video and the last Sports pictures made again**: the tour video says 44 themes and Tvheadend, and the Sports pictures (the final score, the score in the corner, the My teams guide) use made-up teams over a demo channel.
- **[Website] New pictures and clips from the current app**: every screenshot and demo clip in the README, the user guide and on tivibro.app made again, five new clips (themes, Sports, the set-up tour, the Movies home and Multiview) on tivibro.app/videos and in the README, and the theme carousel shows all 44 themes, light ones too.
- **[All] Back from a movie started with Watch from the start goes to its Plex or Jellyfin page**, as if you had played it from there, instead of the Plex home.
- **[All] The guide's channel names get more room with numbers off**: the logo and name start at the left of the cell instead of after an empty space, and logos sit at the left of their box, so fewer names are cut short.
- **[All] Light themes have darker text**: on a bright TV picture the grey second lines, unselected rows and hints of Paper, Daylight, Mint, Sand and Lavender could hardly be read from across the room.  Every grey is now much darker, and the main text near black.

### In alpha 370

- **[All] Light themes read properly on the Movies and Shows homes, My media, Plex and Jellyfin**: these screens sit over a backdrop, and on Paper, Daylight, Mint, Sand or Lavender the titles, plots and posters' names sat on a pale band and could hardly be read.  They now keep dark colours over the picture, as the info bar does, and the clock there stays light.
- **[All] On a light theme, the programme's kind in the guide (News, Sports, Movie) can be read**: the words take the text colour, with the kind's colour as a bar at the edge.
- **[All] Settings > Appearance opens on Colours**, with the theme first, rather than on Burn-in protection.
- **[All] Every tile on the Settings home says something**: Playlists and accounts names your playlist (or how many), and Channels and groups how many channels there are.
- **[All] Smaller tidy-ups**: the guide's preview no longer repeats what OK does (the line above the grid says it, and it was wrong on the groups and with OK set to fullscreen); the groups' hint bar no longer lists the side menu twice; Recordings' USB drive bar no longer runs under the clock when nothing is recorded; Sports names FIS only when Alpine skiing is on; the channel cards while zapping are a little more solid over bright pictures; ratings under posters are a little brighter; and on a light theme the small loading cards in the corner can be read.

- **[All] Watch from the start tells your provider's copies apart** (discussion #36): each row says its quality when known and the category it's in, and the provider's own name for it when two copies would still look the same.

### In alpha 369

- **[Android TV] No "TiviBro hit an error" report when a protected DASH channel's key closes late** (issue #515): the box had already let go of it; nothing stopped.
- **[All] Problem reports mask a CDN session token with an @ in a link's path** (issue #515), as they do other tokens.

### In alpha 368

- **[Website] tivibro.app, the README and the Homebrew Channel's page list Tvheadend** next to Xtream Codes, M3U and Stalker, with the newest features.
- **[All] Catch-up is easier to move around in**: while it plays, **CH+ CH−** change channel and **Red** has **Catch-up…** for another time, without going back to live first.  In the guide, a past time on a channel without programmes shows where **OK** starts playing.  A guide with only today's programmes ends the Catch-up list with **Pick a day and time** for the days before.

### In alpha 367

- **[All] Tvheadend servers as playlists**: add one with its address, username and password.  Its channels come with its tags as groups, its logos and its own guide.  **Record** on a Tvheadend channel sets the recording on the server, so the TV can be off, and the server's recordings are in **Recordings** to watch, cancel or delete.  **Record every episode** on a Tvheadend channel becomes the server's own series rule, so new episodes record with TiviBro closed.  **Stream profile** in the playlist's settings can have the server convert channels to H.264, for MPEG-2 channels the TV won't play.

- **[All] Plex and Jellyfin: seek previews and chapter pictures work without the server's preview pictures**: TiviBro makes them from the movie as it plays, as for your own movies.  A title the server converts shows its chapters without broken pictures.

- **[All] Hiding a group or channel with the content filter no longer hides channels your provider marks adult** when **Hide adult channels** is off.

- **[LG webOS] Trailers open in Bolli YouTube** (its version 0.1.406 or newer): Automatic tries it after LG's YouTube app, and **Trailers open in** lists it, even when the TV won't say which apps are installed.

- **[Android TV] Trailers open in the YouTube app you pick**: **Trailers open in** lists the YouTube apps on the box (Bolli YouTube, SmartTube and others); Automatic uses the box's own choice.

### In alpha 366

- **[All] Catch-up without a guide plays 2 hours at a time**, so there are fewer changeovers in the middle of a show.  **Settings > Playback > Catch-up without a guide plays** picks 1, 2 or 3 hours.

### In alpha 365

- **[LG webOS] More of a converted movie read ahead on TVs with little free storage**, so a slow stretch from a far server is ridden out instead of running dry.

- **[All] Movies played through the audio converter no longer drop and reconnect every few minutes**: when TiviBro's player picked up reading again, it could ask for the movie from the start, and the conversion began again at the wrong time.

### In alpha 364

- **[All] A game's channels in Sports no longer include other games of the league**: a bare "NHL Hockey" listing, a pregame show or "No Game Scheduled" isn't offered when the guide names the game or another game of the league starts then.

- **[All] Catch-up works on channels without a guide**: **Catch-up…** lists the days your provider keeps, then the hours, and plays from there.  **OK** on a past time in the guide does the same.

### In alpha 363

- **[All] A movie whose picture is 10-bit H.264 says so** when the TV refuses it, instead of trying the audio converter, which can't help with the picture.

### In alpha 362

- **[Android TV] Plex movies in VP9 or AV1 with Opus sound play as they are** on a box that decodes them, instead of the server converting them (which stuttered on a server far away).

### In alpha 361

- **[LG webOS] Trailers open in YouTube apps installed from the Homebrew Channel**: Trailers open in now lists them (such as Bolli YouTube), and Automatic tries them when LG's YouTube app isn't there.
- **[All] A movie the provider's server refuses now says so** (error 5XX and the like), instead of saying the TV can't decode it.

### In alpha 360

- **[All] Trailers and details found for provider movie names in fields**: a name like "Undefeatable | 1993 | TR-ENG" is looked up as Undefeatable (1993).

- **[All] Put your playlists in the order you want**: a playlist's page in Settings > Playlists and accounts has **Move up** and **Move down**, on the TV, in the phone app and in the web editor.
- **[Android TV] A DASH channel that stalls no longer stops with an error** ("eng.recover is not a function").

- **[All] Alpine skiing finds races on channels in hidden groups**: when only channels in groups you keep hidden show a race, the card names them, the race's page lists them to watch, record or set a reminder, and **Show the group** brings the group back into your lists.  Alpine skiing has its own icon too.
- **[All] Turning on Alpine skiing is quicker on TVs with big guides**: only titles that could be a race are read in full.

- **[All] Watch from the start picks the best copy**: when your provider has the movie more than once (4K, 1080p, 720p), Yellow plays the best one this TV handles, and the channel menu lists each copy.
- **[LG webOS] Trailers play in your YouTube app**: when LG's YouTube app isn't on the TV, trailers open in another YouTube app you have installed.  Settings > Movies and shows > Trailers open in picks one.

### In alpha 359

- **[All] Alpine skiing World Cup races in Sports**: turn on Alpine skiing with Blue to see the FIS schedule.  Watch, record or set a reminder when your guide has a matching broadcast.

- **[All] My list's count in Movies and Shows matches the titles it shows**: a title the provider no longer lists isn't counted.

- **[All] A channel the provider refuses with error 407 now says the provider isn't sending it**, instead of saying the TV can't decode it.

### In alpha 358

- **[All] Movies and Shows open even when the provider won't send its whole list**: some providers cut the connection while sending every movie at once, though they answer one category at a time.  TiviBro now lists the categories and reads each one when you open it, as some other players do.

### In alpha 357

- **[All] Subtitles stay in step when Dialogue boost starts a few seconds into an episode**: the sound is converted from the start instead, so the subtitles no longer run a few seconds early (seen with Plex on an Android TV box).  A single odd reading of the box's clock no longer moves them away for a moment, and one missed answer from the helper no longer leaves the rest of the episode with late or missing lines.
- **[All] A TV, box or phone set to a language TiviBro doesn't have yet uses a close one instead of English**: Bosnian, Serbian and Montenegrin get Croatian, Belarusian, Kazakh and Kyrgyz get Russian, and Catalan and Galician get Spanish.  Dates and times still follow the TV's own language, and Settings > Language can pick any language.
- **[Phone app] The widgets and the TV sound tile are named in Ukrainian, Croatian, Hindi and Arabic too.**
- **[Website] tivibro.app offers your own language**: a visitor whose browser is set to one of the site's languages gets a small bar at the top to read the page in it.  "No thanks" hides it for good in that browser.  The thank-you list's counts and the newest video and sports texts are translated in every language too.

### In alpha 356

- **[Android TV] The audio converter is now built for Android itself**: Dialogue boost, Night mode and sound the box can't play work again on boxes whose system stopped the old converter, such as Fire TV on Android 9.  It uses Android's own system library, so it only makes calls Android allows.

### In alpha 355

- **[Android TV] A box whose system stops the audio converter no longer tries it on every channel**: on some Fire TV models on Android 9 the system ends the converter the moment it starts.  After the first time, TiviBro plays channels as they are, without Dialogue boost, and Settings shows why.

- **[All] Sports reads a country tag at the end of a channel's name too**: a game's channels named like "DAZN 1 DE" or "Sky Sport |AT|" now come first when they're in your language, as "DE: ..." names already did.

### In alpha 354

- **[Android TV] A new launcher icon and banner**: the V sits well inside the round icon Google TV draws, and the banner's name has room around it, at every screen density.
- **[Android TV] In the Google Play build, picture in picture starts only from Options**: Home no longer shrinks the picture there by itself, as Google Play's TV rules ask.  The GitHub build keeps Settings > Playback > Picture in picture on Home.  The small window now names what plays on Android 13 and newer.

### In alpha 353

- **[LG webOS] Big Plex films from a server away from home stop reconnecting over and over**: paused to refill, the TV's own player reads only about 10 seconds ahead of a 4K film, while TiviBro waited for 18 and then reconnected, again and again.  It now plays on with what the TV's player holds, and if it still runs out, the film goes through TiviBro's own read-ahead.

### In alpha 352

- **[All] An MKV or MP4 movie the TV's player refuses goes straight to the audio converter**: before, TiviBro first tried its built-in player, which only reads live-TV streams, and waited about 15 seconds for a picture six times over.  On a TV with 1 GB that could close TiviBro before the converter got its turn.
- **[All] Fewer "TiviBro hit an error" reports for a provider that's down**: a failed read left behind by the live-TV player after the provider stopped answering is now logged as a warning.
- **[All] Plex and Jellyfin end the server's conversion when you stop**: stopping, switching to another title, or changing quality, audio or subtitles while watching now tells the server to stop converting the old stream, as Plex's own apps do.  Before, it kept the server busy for a minute or more and the next start was slower beside it.
- **[All] Plex files with one sound track start sooner**: TiviBro takes the sound from Plex's own details instead of reading the start of the file first, which took a few seconds from a server away from home.
- **[Android TV] Plex keeps HDR when the server converts, on boxes too**: a box whose player decodes HEVC 10-bit (most 4K boxes) now asks Plex for HEVC as the TV does, so an HDR film converted to a lower quality stays in HDR10 when the server has HEVC encoding on.

### In alpha 351

- **[LG webOS] Plex keeps HDR when the server converts**: TiviBro now asks Plex for HEVC, so a server with HEVC encoding on (Plex Pass, Settings > Transcoder > Enable HEVC video Encoding) converts an HDR film to a lower quality in HDR10, as Plex's own app gets it, instead of an ordinary picture.  It plays on the TV's own player.  Servers without HEVC encoding send H.264 as before.

### In alpha 350

- **[All] Plex and Jellyfin keep the quality you set**: a server away from home that kept stopping to load went down a quality by itself (since alpha 333).  Now it stays at your quality and the lower one is only offered; Settings > Plex (or Jellyfin) > Lower the quality by itself brings the old way back.

### In alpha 349

- **[All] Very big channel lists: the public guide looks for fewer channels when it finds next to none**: on a list of about 58,000 channels it looked for 30,000 and found 166, and TiviBro could close right after it began.  After a pass like that it looks for 5,000, the ones it found first, then your own.

### In alpha 348

- **[All] A movie's chapter marks no longer follow you to live TV**: going from a Plex movie or show straight to a channel still left its white ticks on the channel's bar (alpha 343 only cleared them when playback stopped first).

### In alpha 347

- **[All] The guide takes less memory without the network helper too**: when TiviBro reads a guide itself, it held the whole file in memory along with the programmes it kept.  It now keeps only the programmes, about a third less.

### In alpha 346

- **[All] Channels your provider switched off stay off**: with an Xtream Codes login, channels in categories the provider no longer lists (languages or countries turned off in its own dashboard) still showed up in Other groups and first in Sports.  They're left out now.
- **[All] Big guides take far less memory while they load**: the network helper held most of a big guide in memory while reading it, which on TVs with about 1 GB could close TiviBro a minute after it started.  It now uses about a third of that.

### In alpha 345

- **[All] Watch from the start finds your Plex and Jellyfin movies**: a movie the guide had matched was never found there in alpha 344.  Its row is now also on the Movies on now screen (Hold OK), movies on now are looked up ahead so the rows are there the first time a menu opens, and a movie found while a menu is open says so.

### In alpha 344

- **[All] Watch a movie from the start**: when a channel is showing a movie that's also in your Plex, Jellyfin or your provider's movies, TiviBro offers to play it from the beginning (Yellow), and the channel menu has Watch from the start while it's on.  Movies only for now.  Settings > Movies and shows > Offer movies from the start turns it off.
- **[All] Plex and Jellyfin search as you type**: the keyboard stays on the left instead of a box over the screen, results fill in on the right from the third letter, and suggestions show under the keys.
- **[All] Off in the player's Dialogue boost menu turns everything off**: night mode and even volume stayed on, and had to be switched off one by one.

### In alpha 343

- **[All] A movie's chapter marks no longer stay on a live channel's bar**: after a Plex movie with chapters, its white ticks showed on the bar of the next live channel.
- **[Phone app] Listening on the phone puts back TV speakers and a soundbar together** (LG's WOW Orchestra): when you stopped listening, the TV's sound stayed on its speakers only, because the way it was put back knew only single outputs.
- **[LG webOS] A try at H.264 Baseline on TiviBro's own player** (issue #346): on webOS 6 and older, a channel set to TiviBro's player (the channel's menu > Player…) now declares its Baseline video to the TV as Constrained Baseline, which may bring the picture back there.  Channels left on Automatic still go to the TV's player.

### In alpha 342

- **[LG webOS] Channels in H.264 Baseline play on the TV's own player on older TVs** (issue #346): on a webOS 6 TV such channels showed black on TiviBro's player though every frame decoded (the new picture check showed it).  On webOS 6 and older they now go to the TV's player by themselves, remembered for the channel; a player picked for the channel still wins.

### In alpha 341

- **[All] A game's channels in your language first** (discussion #414): on Sports, the channels showing a game list those in your audio language first, then your fallback language, then the rest, by the tag in front of their names (DE:, AT:, US| and so on).  Settings > Audio and subtitles > Audio language and Fallback audio language choose them.

### In alpha 340

- **[All] A picture check in the log** (issue #346): six seconds after a channel starts on TiviBro's own player, the log says how many frames the TV decoded and dropped, how far the clock moved, and the stream's codecs, so a black picture that still "plays" can be told apart from a stream that isn't arriving.

### In alpha 339

- **[All] Problem reports keep the player's lines with detailed logging on** (issue #346): requests logged every second or two filled the log and pushed out what the player did, and a long report lost the start of the app's log.  Detailed logging's lines now take at most half the log, and a report too long for GitHub leaves those out first, then the oldest network requests.

### In alpha 338

- **[LG webOS] A rooted TV no longer forgets it can update itself** (discussion #36): right after the TV was turned on, the Homebrew Channel could be slow to answer, and TiviBro then said for the whole session that updates need a computer.  It now asks again, and only says so when the Homebrew Channel really isn't there.
- **[All] Rewinding a movie whose sound is converted no longer jumps to the start**: when the TV's player changed how it counts time after a seek (the movie's own time, then from the seek), the next ◀ went to 0 s and the movie started over.  The place is now read whichever way the TV counts, every moment.  A rewind made while the movie was still starting (after Resume, or the last rewind) was lost and it played on from the old place; it now starts again from where you chose.

### In alpha 337

- **[All] The "Your provider has a problem" card goes as soon as the channel plays** (issue #346): when the provider failed a few times and the channel then started on the TV's player, the card stayed over the picture for 20 seconds.  The channel's "Still starting" menu also notes in the log which choice was picked.

### In alpha 336

- **[Android TV] Opening TiviBro from Downloader or another launcher opens the TV app** (discussion #453): a plain launch on a box could start the phone remote's screen ("Open TiviBro on your TV") instead of TiviBro itself.  On a TV it now always opens TiviBro; the phone screen is still there for its pairing links.

### In alpha 335

- **[All] DASH channels with ClearKey written on each stream quality play** (issue #452): channels such as SIC, whose stream names its protection on every quality instead of once, waited for a key that was never asked for and showed no picture.  Live ClearKey channels also no longer open a new key session every time they reload their stream list.
- **[All] DASH channels that show no picture aren't tried on the MPEG-TS player** (issues #450 and #451): it can't read a DASH stream, so it only failed and ended the tries early.  Zapping quickly between live DASH channels also no longer leaves an error behind ("reading 'getStreamId'").

### In alpha 334

- **[All] The provider's per-channel guide no longer asks again every second** (issue #346): with a guide source as well, a channel the provider had no programmes for was asked for on every redraw while it played, hundreds of requests that also pushed the player's own lines out of the log.  An empty answer now holds for 5 minutes.

### In alpha 333

- **[All] Guides compressed as .xz** (discussion #449): an XMLTV guide in .xml.xz now loads like a .xml.gz one, unpacked by the network helper with the TV's own xz tool.
- **[All] Plex lowers the quality by itself when a server away from home can't keep up**: a 4K movie that kept stopping to load from a server over the internet now drops to the next quality after two stops, says so on screen, and that server's next titles start there for a few hours, as Plex's own apps do.  A quality picked in Options > Plex > Quality always wins.  On the home network it still asks first.

### In alpha 332

- **[LG webOS] The network helper no longer restarts over dropped connections** (issue #446): on older TVs, a provider or device dropping a connection the helper wasn't watching counted as a crash, and three in a minute restarted the helper mid-play.  They're logged as a warning now and don't count.

### In alpha 331

- **[All] Jellyfin's posters draw again** (issues #440 and #444): since the Plex edition badges, Jellyfin's rows and pages stopped drawing with an error, as Jellyfin's account had no editions to ask.  A test now checks the shared screens find everything they need in Jellyfin's account too.
- **[Android TV] No error report when TiviBro closes after picture in picture** (issue #439): stopping the box's player as the app closed could throw, and was reported as an error.

### In alpha 330

- **[All] Soccer games drawn on a pitch**: in the MLS, Premier League, Champions League, LaLiga, Serie A, Bundesliga and Ligue 1, each team's shots show where they were taken: goals as stars, shots on target as dots, off target as rings, blocked as crosses, the newest circled.  It shows in the info panel, the guide's details, the Sports cards and a game's banner, and a game's page has every shot so far with the last few in words.
- **[All] Baseball games drawn on a diamond**: the runners on base, the count and the outs, where the latest balls in play went and the last pitch's speed and type.  A game's page shows every ball in play on the field (home runs, hits and outs) and the latest at-bat's pitches in the strike zone.
- **[All] Women's college basketball on Sports**: scores, game pages and the court with each team's makes and misses.  Its teams can't be followed in My teams yet.
- **[All] College basketball games draw on a court too**: like the NBA and WNBA, each team's makes and misses on a court, in the info panel, the guide's details, the Sports cards and a game's page.  College and WNBA courts now have their own, shorter three-point line.

### In alpha 329

- **[All] A Plex title plays the sound track Plex says**: now and then a film's Audio row said English while another language played.  The main cause: some LG TVs list a file's default track first, so a film whose file has English first and Turkish as its default played Turkish when English was picked, from Plex or the Audio row.  TiviBro now matches the track by its language, not its place in the list.  It also picks Plex's track when the file couldn't be checked first, and when the TV lists its tracks a moment after the picture starts.
- **[All] Typing on the phone no longer fills a problem report's log** (issue #346): every key or letter sent from the phone app was a line of its own, so a report sent right after typing could hold nothing else.  The same thing from the phone in a row is now one line, with a count.

### In alpha 328

- **[All] Search results as rows of cards** (discussion #438): turn on **Settings > Appearance > Search > Results as rows of cards** and each kind of result gets a row of its own (On now, Channels, Coming up, Movies, Shows, Replays), with posters for movies and shows and logos for channels and programmes.  ◀ ▶ moves along a row and ▲ ▼ between them; with one filter on, the results come as a grid.
- **[All] Fewer closes while zapping with the audio converter on** (issue #435): with dialogue boost (or any sound the converter handles) on, quick zapping could start a new converter, and a check of the new channel, before the last ones had closed, which a TV short of memory couldn't take.  Now one starts only once the last one has gone, and checks of channels zapped past stop.
- **[All] A channel whose playlist the provider keeps refusing now reconnects** (issue #436): on TiviBro's own player, a live playlist refused every minute or so (HTTP 509) was retried quietly forever, with the picture stopped.  After two failed tries with no video in between, it now reconnects, and tells you if that doesn't help.
- **[LG webOS] Playback stops when the TV puts TiviBro in the background without saying so** (issue #436): a webOS 25 TV hid TiviBro without the usual notice, and the channel went on loading behind the TV's own screen for an hour.  TiviBro now notices on its own and closes the stream, as it does when the TV tells it.

### In alpha 327

- **[Android TV] The Google Play box build no longer asks for a portrait screen**: a code-scanner piece the phone side uses was locked to portrait, so Google Play turned the Android TV build away.  Neither screen orientation (nor Bluetooth) is required on a box now.
- **[All] An encrypted channel says so** (issue #434): when no player can open a channel, TiviBro looks at its playlist, and a channel locked with DRM (Widevine, PlayReady, FairPlay), as some free streaming services' channels are, now says it's encrypted and plays only in that service's app, instead of the general "will not play on this TV".

### In alpha 326

- **[All] A logo that doesn't load gives way to the channel's next one** (discussion #248): when a logo's link is gone (some of the library's original logos are), TiviBro tries the playlist's, the guide's or another logo project's instead of leaving the channel blank.  A logo link to a picture's page on GitHub now works too: it's turned into the picture's own link.

### In alpha 325

- **[All] Give a channel a logo of your own** (discussion #248): for channels no logo project has, set one in the web editor (**⋯ > Logo…**) or the phone app (long press > **Logo…**): a link to a picture, or a picture from your computer or phone, made small and kept with your edits and backups.  **Use the provider's** goes back.  Problem reports now also say how the logo library is set up.

### In alpha 324

- **[Phone app] Scripts and integrations can manage My list and watched marks** (discussion #430): the phone API's new `vodmine` and `vodwatched` asks put a movie or show on My list or take it off, and mark a movie or an episode watched or not, the same way the TV's menus do (Trakt hears of both).  Movie and show lists and details now say which titles are on My list and which are watched.  See the Phone app protocol page.

### In alpha 323

- **[All] No more hiccup before every keyframe on TiviBro's player** (issue #346): on channels with a keyframe only every few seconds (ProSieben's HEVC channels: every 10 s), clearing what had already played also took the pictures about to be shown, so the picture stopped for a moment before each keyframe.  It now clears only up to a keyframe.
- **[All] Channels whose link answers with an HLS playlist play** (issues #425 to #427): a link without a media ending, such as a forwarder's get.php, that sends an HLS playlist is now played as HLS instead of failing on the MPEG-TS player.
- **[All] Changing a playlist's server or login no longer closes TiviBro on a TV short of memory** (issue #429): the movie and show lists kept for the old login were read in whole just to be set aside, while the new ones downloaded.  They're now skipped unread.
- **[All] Plex shows a movie's edition** (Director's Cut, IMAX, Extended and so on): a badge on its poster, in the facts at the top, and first among the badges on its page, as Plex's own apps show it.
- **[All] The logo library finds more channels** (discussion #248): a name with a country word at the end ("EURONEWS CANADA") or spelled a letter or two off ("ONE AMERICAN NEWS NETWORK") now finds its logo.
- **[LG webOS] The message about a channel moving to the TV's player names the right button** (issue #346): it said Hold OK, which opens the channel guide out of the box; it now says the button that opens the channel's menu as Settings > Remote and buttons has it (Red unless you changed it).

### In alpha 322

- **[All] Logos on imgur load** (discussion #248): imgur turns away every request whose User-Agent says SmartTV, so a playlist's logos there stayed blank however long TiviBro waited.  The helper now asks for pictures without it.
- **[All] Convert to MP4 shows how far it has got for downloads**: a downloaded movie or episode said 0% until it was done.
- **[All] Problem reports tell what kind of keyframes an HEVC channel sends** (issue #346): open GOP or not, its leading pictures and how far pictures are reordered.

## 0.6.0 (alpha 321, 2026-12-15)

### In alpha 321

- **[LG webOS] Problem reports no longer blame the helper for the TV setting its clock**: a TV that starts with its clock at 1970 and then sets it logged "held up 124515168 s" and "-124514938 s ago".
- **[All] Channel logos stay once they've loaded** (discussion #248): logos on a free image host that answers "too many requests" (imgur, for example) stayed blank at every start.  The helper now keeps each logo it loads on the TV and shows that copy for three days without asking the host, and an older copy when the host says no.  Such a host's logos go through the helper from the start.

## 0.6.0 (alpha 320, 2026-12-14)

### In alpha 320

- **[All] Subtitles turn on by themselves on every live channel** (issue #423): with Subtitles automatically on, an HLS channel's subtitles came on for the first channel only, since the player kept that channel's subtitle tracks for the next ones.  A channel whose subtitles you switch on or off in its Subtitles menu now keeps that the next time, and the log says which subtitles a channel has and why they stayed off.  The Audio and subtitles tile on the Settings home said "Subtitles off" even with them on.
- **[All] Settings > Sports > Each team**: every switch for one team on its own page: its score in the corner, close-game alerts (new per team), the final score, reminders before its games (new per team) and Hide scores.  It takes the place of the separate Teams in the corner, Final scores and Hide scores lists.
- **[All] Back from a section a Settings link opened** (Sports' Notifications rows, Online services from Movies and shows) goes back to the page and row you came from, not the Settings home.
- **[All] Sports opens faster again**: the guide is looked through for league-only and soccer listings only when the games to look for change (not as each league's scores arrive), a day and a half ahead instead of the whole week, and live hockey and basketball shots are read one game at a time after Sports is on screen.
- **[LG webOS] Home screens and launchers can read TiviBro** (docs/LAUNCH-API.md, "Reading from TiviBro"): `luna://app.tivibro.tv.service/home` answers your Favorites and recent channels with what's on, what's playing, your teams' games, reminders, recordings and Continue watching, each with the link that opens it, also while TiviBro is closed.  New launch actions: `favorite` (the nth Favorite) and `recording` (plays one).

## 0.6.0 (alpha 319, 2026-12-14)

### In alpha 319

- **[All] Settings > Playback > Game drawing in the info panel** (was Football field in the info panel): the same switch now says it covers hockey and basketball's rink and court too.
- **[LG webOS] TiviBro says when a channel moves to the TV's own player** for stopping a moment again and again, and how to change it back (Hold OK > Player…).
- **[All] Problem reports tell what a live channel's stream itself does** (issue #346): the helper reads each live TS channel's timing as it passes, without changing it, and logs twice (at 30 s and 90 s) the picture's and sound's codecs, any jumps forward or back in their timestamps, packets lost on the way and how far apart the keyframes are.

## 0.6.0 (alpha 318, 2026-12-14)

### In alpha 318

- **[LG webOS] Channels that keep stopping for a moment move to the TV's own player** (issue #346): a live channel where TiviBro's player has to hop a hole four times in a minute (some providers' HEVC channels leave one every ten seconds) plays on the TV's own player from then on, which plays them smoothly.  Not for a channel whose player you chose, or with audio sync on.

## 0.6.0 (alpha 317, 2026-12-14)

### In alpha 317

- **[All] Games on channels that name only the league** (discussion #414): a programme like "NFL: Sunday Night Football", "NHL Live" or "Bundesliga: Konferenz" at a game's time is offered as one of its channels, after the ones that name the game, so channels in Europe and elsewhere show up for US games too.
- **[LG webOS] Report a problem works again on webOS 6** (issue #417): since alpha 314, a TV that calls itself automated (webOS 6 does) was taken for a test browser, and every report from it said "not sent from a test browser".
- **[All] A provider that asks for fewer requests is left alone** (issue #418): one "Too many requests" (429) now pauses the per-channel guide's requests at once, so they don't keep the channels themselves from starting.
- **[All] Detailed logging says which track has the hole** when TiviBro hops a gap in a channel (issue #346), to find the last of those hiccups.

## 0.6.0 (alpha 316, 2026-12-14)

### In alpha 316

- **[All] Hockey and basketball drawn like football**: a rink with each team's shots and goals, or a court with makes and misses, on Sports cards, a game's banner, the guide's details and the info panel while you watch.  A game's page has the whole shot chart under the box score (▼).
- **[All] European soccer found on your channels** (discussion #414): a game is looked for in your guide by both clubs' names, as European guides write them ("Espanyol - Celta"), not only on the US networks ESPN names.
- **[All] Sports starts with the leagues that country follows** (discussion #414): on a TV in Spanish, Italian, German or French, the home league, the Champions League and the Premier League are shown at first and the US leagues hidden.  Blue still shows or hides any of them.
- **[All] Open any game from a launcher or script**: the launch API's new `game` action opens a game's page on Sports, or plays your best channel for it with `play`, found by ESPN's id or by its league and teams (`tivibro://game?league=nhl&q=red%20wings&play=1`).  docs/LAUNCH-API.md has it.
- **[Phone app] The phone's Sports questions carry the new parts**: where the ball is during a football game, the shots of a hockey or basketball game, and every row of Sports with whether it's shown, which the phone can now change (`rows`).  docs/wiki/Phone-app-protocol.md now documents them.
- **[All] The side menu's headings keep their room with Large text** (discussion #414): with Sports in the menu they crowded the names around them.

## 0.6.0 (alpha 315, 2026-12-14)

### In alpha 315

- **[All] LaLiga, Serie A, Bundesliga and Ligue 1 in Sports** (discussion #414): beside the Premier League and the Champions League, with live scores, the game's page and the channels that show it.  On a TV in Spanish, Italian, German or French, that country's league shows at first.
- **[All] A playlist server that isn't answering yet is waited for** (issue #413): with no channel list kept on the TV, TiviBro tries again every 30 seconds for two minutes, saying so, before the playlist's form.  For playlists served from a computer or NAS at home that is still starting.
- **[Phone app] Starting a movie from the phone puts the TV's side menu away** (discussion #36): it stayed drawn over Movies.

## 0.6.0 (alpha 314, 2026-12-13)

### In alpha 314

- **[All] Channels play without live pause when its copy stays empty** (issue #407): with live pause always on, a channel whose copy on the drive stayed empty failed with "Format error".  It now plays without the buffer, and skips it for 10 minutes.
- **[All] The football field clears the LIVE line** on Sports cards and a game's page: its shadow no longer covers the badge, and a card's small field shows the teams' short names in its end zones.
- **[All] No more "TiviBro hit an error" when flicking through protected channels** (issue #402): the DASH player still setting up the last channel's video is noted in the log, not reported.
- **[All] Reports keep adult channel names out of their title too**, as they already did in the log.
- **[All] Watched lines in Movies and Shows lists use the theme's accent** (discussion #36): grey on a dark line could hardly be seen.
- **[All] No reports from test browsers**: a browser run by a test script no longer sends its reports to GitHub (issues #394 and #395).
- **[Website] A new tour video** on tivibro.app and in the README: the guide and catch-up, Sports with the football field, Multiview, the free DVR, movies and My media, themes, the phone app and Android TV, all from the current app.
- **[Website] One tagline everywhere**: the banner at the bottom of tivibro.app and its other pages says "The ultimate IPTV player for LG webOS and Android TV", like the top of the home page.

## 0.6.0 (alpha 313, 2026-12-13)

### In alpha 313

- **[Phone app] Listen on this phone works with Android TV boxes too**: TiviBro on the box sends what its own player plays to the phone, and the box goes quiet meanwhile.  The sound comes back on the box by itself if the phone goes away.
- **[All] Where the ball is, on a field, during a football game**: the info panel shows the down and distance, who has the ball, the last play and a field with the ball, the line to gain and the way the offence is going, from ESPN's live board.  The guide's details, the Sports screen's cards and a game's page, in its banner, show it too, with a football by the team that has the ball.  On the channel you're watching, it waits about 75 seconds behind ESPN (more when paused behind live), so it doesn't show a play before your stream does.  Settings > Playback > Football field in the info panel turns it off there.  Listings that name both teams ("New York Giants at Seattle Seahawks" on a team's channel) find their game whoever you follow, a station's "NFL Football" with two network games on finds its game from the description ("The Seahawks host the Giants..."), a national channel's (ESPN, NFL Network, FS1, TNT) from the one game ESPN says it shows then, and when nothing tells, Hold OK > Which game is this?, also learnt when you watch it from a game's page.
- **[All] 4K channels start on the Built-in demuxer when it's the chosen Player engine** (issue #405): on a TV in memory-safe mode, channels named 4K or UHD tried the TV's own player first and only played after falling back.  A Player engine set in Settings, or for the channel, now wins.
- **[All] Movies and Shows from your provider send watched to Trakt** (issue #401): a movie or an episode watched to the end, or marked watched or not, goes to your Trakt history like My media's do.  It goes by the title's TMDB id, so it works whatever language the provider names it in.
- **[All] The buffer meter no longer says "most Infinitys"** (discussion #398): with the TV's own player, a live stream could report a buffer with no end.
- **[All] No more short stops on channels whose timestamps skip ahead** (issue #346): some providers' HEVC channels jump a fraction of a second ahead about every 10 seconds, and TiviBro's player stopped the picture for a moment at each one.  It now joins the jumps up as the TV's own player does, so the picture and sound run on smoothly and stay in step.
- **[All] Channel logos from Stalker portals that send only a file name** (discussion #248): many portals list a logo as "1234.png" or a path on their own server, which TiviBro left blank.  It now finds them in the portal's logo folder.

## 0.6.0 (alpha 312, 2026-12-13)

### In alpha 312

- **[All] Choose what each button does in Movies and Shows** (discussion #36): Settings > Remote and buttons has the Movies and Shows home and its lists, each button and its hold, as the player and the guide have.  Options, All categories, the home, Watched, My list, Search, Settings and the other screens can go on any button, also the Menu and star buttons of a box remote.  Out of the box they do what they always did.
- **[All] A Watched shelf in Movies and Shows** (discussion #36): the movies you've watched and the shows you've been watching, the latest first.  Move or hide it with Order and shelves.

## 0.6.0 (alpha 311, 2026-12-13)

### In alpha 311

- **[Phone app] Listen on this phone: the LG TV's sound on your phone or Bluetooth headphones**, like LG's ThinQ app.  All of the TV's sound plays on the phone while the TV's speakers stay quiet, so channel changes, the guide and Plex carry on without a gap.  Start it from the new Listen button on the Remote, the Listen tile on the TV's card, or the TV sound Quick Settings tile.  The TV asks to allow the phone once; no root needed.  Stop puts the TV's sound back on its speakers or soundbar.  Android TV boxes come later.
- **[All] A movie on a login that allows one connection starts sooner** (issue #388): when checking a movie's sound took too long, the check kept reading the file for several seconds more, so the TV's player was refused or started with nothing buffered.  It now stops as soon as TiviBro gives up on it.
- **[All] Trailers found for titles marked with a drawn bar** (issue #390): "EN ▎ Home Alone" and the like lose the language in front when TiviBro looks them up, as "EN - " and "EN | " already did.
- **[All] Large and Extra large text grow the side menu too** (discussion #248), and Movies and Shows' categories column is wider, so long names like "ENGLISH MOVIES | 2024" show whole.
- **[All] Fewer needless "TiviBro hit an error" reports** (issue #391): the video player changing a stream it was already closing, during a reconnect, is noted in the log instead.  Other errors now say which file they came from.
- **[All] Skip intro on a Plex movie from a server away from home plays on at once**: the wait right after the jump no longer counts as the server falling behind, which sent the movie through the helper and back (about 15 seconds of loading).
- **[All] A missed recording says why in plain words** (issue #358): on a box, that TiviBro was fully stopped (Force stop, or an app that closes other apps) and Android doesn't let a stopped app record, while closing it from Recents is fine; on a TV, that it wasn't running (the TV was unplugged or fully off).

## 0.6.0 (alpha 310, 2026-12-12)

### In alpha 310

- **[Android TV] A movie paused for a long time plays on where it was**, with its subtitles: the box's own player keeps its place and picks up again by itself, instead of loading for about 10 seconds, flashing the film's first seconds and losing the subtitle choice.
- **[All] Movies and Shows from several playlists open faster**: on a TV with enough memory every playlist's list is asked for at once, instead of one after the other (discussion #36).
- **[All] Room at the screen's edges** (Settings > Appearance): for a TV that cuts off the edges of the picture, everything moves in a little, video too.  Seen with an onn 4K box on a TV that cut the player's buttons and Skip credits off at the sides.
- **[Android TV] Remotes without colour buttons are told Hold OK for Options** in the player, instead of a red button they don't have.
- **[All] "Ends at" keeps up with the clock** on a movie's or episode's page (Plex, Jellyfin and My media): left open, it showed a time already past.

## 0.6.0 (alpha 309, 2026-12-12)

### In alpha 309

- **[All] Guides found by channel name in any alphabet** (issue #370): names in Cyrillic, Greek, Arabic and other scripts keep their letters when matched to a guide, so "НТВ +4" no longer gets "ТНТ4"'s programmes.  A time shift like "+1" stays part of the name, every name a guide gives a channel counts, and a name two guide channels share is left for you to assign rather than guessed.
- **[All] Fewer hiccups on channels whose timestamps skip** (issue #346): when the picture reaches the end of a piece and the next one is already waiting just ahead, TiviBro's player hops to it at once, instead of after a half-second stop.  Seen every 10 seconds on some HEVC channels.
- **[All] Channel lists are easier to read at a glance** (discussion #362): on the Channels screen and the list over fullscreen video, channel names are bold, what's on is in the theme's accent colour, and the playing channel has an outline as well as its dot.
- **[All] Update channel: Beta or Alpha.**  Settings > System > Update channel replaces Include test versions.  Beta gets tested builds that change less often; Alpha gets every new build as it comes out.  It starts on the kind of build you are running, so alpha testers stay on Alpha, and boxes follow it too.  Problem reports say which channel they came from.
- **[All] The hints bar reads clearly over the side menu on light themes**: it gets its own dark band, instead of white text over a light page under the menu's shade (Paper).
- **[All] Leaving a movie or episode is noted in the log**, with where it stopped, so a report can tell leaving and opening again from a fault (#369).

## 0.6.0 (alpha 308, 2026-12-12)

### In alpha 308

- **[All] The channel list over fullscreen video follows Text size** (discussion #368): at Large and Extra large its rows, names and width grow like the Channels screen's.
- **[All] Fix: assigning a guide to a second channel while the first one's guide loads no longer drops it** (discussion #36): the second waits for the first load to finish, then loads.
- **[All] Keep the web editor on** (discussion #365): Settings > Phone app and web editor > Keep it on starts it by itself whenever TiviBro starts, after updates too.  Browsers still need its password.
- **[All] Audio sync goes back to 0 with Hold OK** too, for remotes with no Yellow button (discussion #36).
- **[Android TV] The keyboard comes up for Settings search** and every other box you type in: OK on the text box brings it up (discussion #36).
- **[Android TV] Movies and Shows without colour buttons**: on a remote with none (a Fire TV's), the buttons above the shelves add Categories, Options and Settings (discussion #36).

## 0.6.0 (alpha 307, 2026-12-11)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 307

- **[All] Large text is a real step up, and there's a new Extra large** (discussion #362).  Settings > Appearance > Text size now makes the guide, the channel lists and the info bar bigger together, with taller rows so nothing overlaps and brighter grey text.  Narrow guide cells show only the start time when the range won't fit.
- **[Phone app] Backups can set Extra large text too.**  The backup settings on the phone offer the new size.
- **[All] "Movie details and posters added" follows its switch.**  Turning off Settings > Notifications > Show matches in My media now quiets the movies' message too, not just the shows'.

## 0.6.0 (alpha 306, 2026-12-11)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 306

- **[All] A video that won't play says when the TV's storage is nearly full**: the audio converter needs room on the TV, and the message now says how much is free and where to clear space.
- **[All] Fix: the loading screen's lines no longer overlap**: on a first start, "Loading…" and "Press Back to stop." were drawn over each other; they now sit one under the other.
- **[All] Screensaver text easier to read on bright looks**: the date, am/pm and weather get a soft shadow, so they stand out over the aurora's bright colours and other light pictures.
- **[All] Clearer button on the subscription warning**: "Not for this playlist" is now "Don't remind me again" (it comes back once the subscription is renewed).

## 0.6.0 (alpha 305, 2026-12-11)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 305

- **[All] Fix: recording and My media on a NAS share open to guests**: a share with no login was turned away on the newest SMB version; TiviBro now signs in to it the way it accepts.  An older NAS that only speaks SMB1 now says so instead of blaming the share's permissions.
- **[All] Fix: a channel the TV's decoder refuses on TiviBro's player moves to the TV's own player**: after two refusals it switches by itself and remembers it, instead of flipping between MPEG-TS and HLS.
- **[All] Fix: Automatic in a channel's Player menu really goes back to automatic**: after the TV's own player was chosen for a channel, Automatic kept starting it on that player.
- **[LG webOS] Fix: the remote's Guide button opens TiviBro on every input**: on a rooted TV with The TV's Guide button turned on, it now works on HDMI and other inputs too, not only in apps.
- **[All] Fix: no more boxes in place of symbols**: the arrow by a show's recordings, the dots, hearts and a few other marks now come with TiviBro's own symbol font, so TVs whose fonts lack them draw them too.

## 0.6.0 (alpha 304, 2026-12-10)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 304

- **[All] Fix: a movie's own subtitles keep up with dialogue boost on**: with the sound going through the converter, each line of an MKV's subtitles could arrive after it was due from a far server, so most never showed.  The lines now come from the converter's own reads, well ahead of the picture, and none are lost when a seek or restart lands mid-read.
- **[Phone app] Sports widget: team logos read with less memory**: a new team's logo is decoded at about the widget's size instead of its full size.
- **[All] Fix: a far Plex server's movie that runs dry switches to reading ahead the first time**: the switch from the TV's player to the helper could fail as the TV let go of the old stream, and the movie went back to playing as it was and ran dry again.

## 0.6.0 (alpha 303, 2026-12-10)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 303

- **[All] Fix: the screensaver's clock stays on the screen**: its slow glide could take a tall clock block (with the weather or a game) partly off the edge.
- **[All] Fix: Plex plays the audio track you pick**: a movie played as the file is now plays the track picked in Plex's Audio, and the TV's own player lands on the right one when it leaves out a track it can't play (English 5.1 had played French next to a TrueHD track).
- **[All] Fix: fewer hiccups on channels whose stream jumps in time**: TiviBro's own player now hops a small hole or a timestamp jump just before reaching it, instead of freezing for most of a second first.

## 0.6.0 (alpha 302, 2026-12-10)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 302

- **[All] Quick actions in the full info panel**: the second press of Info (or of OK, when OK shows the info bar) now has a row of action pills under what's on: Pause, Record, From start, Favorite, Audio, Subtitles and More, which shows every quick action there as more pills.  **◀ ▶** pick, **OK** does it, **▼** opens your recent channels.
- **[All] All recent channels as a grid**: All recent at the end of the recent strip now opens a full-screen screen: the highlighted channel's programme in full at the top (kind, details, summary, poster, what's next), and a grid of channel cards with what's on, minutes left, what's next and when you watched each one.
- **[All] Plex: Recently added as posters**: the Recently added rows on Plex's home show posters instead of wide pictures.
- **[All] Up next poster inside its card**: the poster of what's up next now sits in the Up next card beside its name, instead of standing over the picture above it, and the panel stays as short as without one.
- **[All] Fix: Text size counts with taller guide rows**: with Guide row size set larger, Small, Medium and Large all showed the guide in one size.
- **[All] Fix: one steady start screen**: the TiviBro logo stays in one place from the TV's launch picture until the lists are in, with only a loading line under it, instead of an empty layout and a second, smaller logo flashing in between.
- **[All] Fix: Picture in picture's shade reaches the bottom**: the dark band behind the button hints in Multiview's picture in picture stopped short of the screen's bottom edge.

## 0.6.0 (alpha 301, 2026-12-10)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 301

- **[All] Back to the channel on a button**: in the channel list and the guide, a button can take the channel playing (or the last one) straight to fullscreen (Settings > Remote and buttons).
- **[All] Dialogue boost on a button**: Settings > Remote and buttons can give the Dialogue boost menu a button of its own while watching.
- **[All] Fix: Search shows each movie's and show's category again**: the category under a title in Search never appeared, so versions of one film (4K, dubbed) can now be told apart there.
- **[Phone app] Fix: no old programmes on other TVs' cards**: a TV with TiviBro in the background, or a programme that ended a while ago, no longer shows as Now on the TV, and the card says On instead of TiviBro open.
- **[All] Fix: a download that turns out to be a web page fails**: when the provider sends an error page instead of the video, the download says so instead of saving a file nothing can play.
- **[LG webOS] Fix: a USB drive comes back after a format that failed**: it's plugged in again by itself instead of staying gone until the TV restarts.
- **[All] Fix: your edits survive a provider that renumbers its channels**: hand-picked guide links, your own groups, Favorites, Recent and the rest follow a channel to its new id when a reload finds it under the same name in the same group.
- **[LG webOS] Fix: less memory for movies and shows on 1 GB TVs with several playlists**: the helper keeps at most 100,000 titles in memory at once, so four playlists from one provider no longer close TiviBro.
- **[LG webOS] Fix: the Guide button with several profiles**: opening TiviBro with the Guide button while Who's watching was asking left the remote stuck; the guide now opens once you pick.
- **[All] Fix: the Channel logos preview no longer flickers** when some logos can't be loaded.

## 0.6.0 (alpha 300, 2026-12-09)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 300

- **[All] Downloads say how long is left, and a failed one can be tried again**: Recordings shows each download's speed and about how long is left, and a download that failed or was cancelled has Try the download again in its options.  Each download says which playlist it's from, and USB drives are named by their maker and size, not only sda1.
- **[All] Movies and Shows know what you downloaded**: a downloaded movie or episode's options play its copy from Recordings (no provider connection), and one on its way says so instead of offering to download it again.
- **[LG webOS] Format a USB drive as exFAT, NTFS or FAT32 on any rooted TV**: a TV whose webOS lacks a formatting tool (some couldn't make FAT32) downloads TiviBro's the first time, a few hundred KB.
- **[All] Recent channels, reworked**: Hold Yellow while watching (Hold Green with the Magic Remote) brings up a strip of your recent channels along the bottom, each with what's on, its progress and when you watched it; the highlighted one says what's next.  Hold OK on one pins it to the front (up to three) or takes it out of Recent.  The Recent group shows when you last watched each, your time on it this week beside the preview, and can show Today, This week or Most watched (its options, or the chips over the list).
- **[All] Settings > Notifications**: every note, alert and question TiviBro shows by itself, on or off in one place.  New switches for the sound converter's notes (now once a session), channel notes like Back on air, watchlist finds, programmes you missed, new files and show matches in My media, Plex and Jellyfin tips and provider trouble.  The pages they concern link there.
- **[All] The info panel shows what's up next with its poster**, for a movie or series TMDB knows (Settings > Playback).  Dialogue boost, night mode or even volume shows as a small chip beside the group instead of a message on every channel change.
- **[All] Weather by the clock**: Settings > Appearance > Weather by the clock puts the temperature and the sky beside TiviBro's clock, and Screensaver > Weather on the screensaver under its clock, for a town you pick (from Open-Meteo).
- **[All] The screensaver's clock moves**: on every look it fades out and back in at another spot every three minutes, and one look fades to black before the next, so going from the Earth to sunrise from space no longer flashes.
- **[All] Release notes on the phone and in Settings say where each change applies**, and a fix's line says what it fixes.
- **[All] Settings, tidied**: Playback is in Picture, Switching channels, Catch-up and seeking, and Intros and credits, with the everyday switches out of Advanced.  The Channels screen's settings live in Channels and groups > Channels screen, channel numbers sit with the logos in Appearance, and every page starts with a heading.

## 0.6.0 (alpha 299, 2026-12-09)

Pre-release: expect rough edges, and keep a backup before installing.

### New in alpha 299

- **[All] The guide no longer freezes TiviBro for seconds after it starts**: on a big channel list, matching the guide to the channels held the TV for up to 20 seconds at every start, the remote doing nothing.  It now works in small steps, is remembered between starts (done again only when the guide, the list or your edits change), and leaves out the groups and channels you hid.  Those keep a guide that comes by its guide id, and get the rest when you show them again: at once when the guide already knows their names, otherwise with its next read.
- **[All] Stop the channel when you leave the guide**: Settings > Playback > "Keep the channel playing in Settings and Search".  On (as before), the channel carries on in a corner of those screens.  Off, it stops when you leave the guide or Channels.
- **[All] Fix**: a Custom buffer keeping 2 seconds or less behind the picture no longer throws errors while a channel plays (#336).
- **[All] Fix**: a poster that won't load isn't asked for again and again as rows are drawn (#337), and the hints along the bottom are readable on light themes with the side menu open.
- **[Android TV] Fix**: Multiview's picture in picture showed the small box empty on a box (its video was drawn under the theme).  On a TV, the big box no longer has a blue edge around the whole screen.

## 0.6.0 (alpha 298, 2026-12-09)

Pre-release: expect rough edges, and keep a backup before installing.

### In alpha 298

- **[All] Multiview layouts**: Green picks Side by side, Picture in picture (one channel fills the screen with a small one in the corner), One big with two small, or Four boxes.  In the layouts with a big box, OK on a small one swaps it into the big one with the sound.
- **[All] A volume for each channel**: Hold OK on a channel > Volume… (or ⋯ > Volume… on a channel in the web editor and the phone app's editor) brings one that's louder than the rest down a few steps, whenever it plays.
- **[All] Stop playback when nobody is watching**: Settings > Playback asks Still watching? after 2 to 6 hours with no button pressed and stops a minute later, freeing your provider's connection.  Off unless you pick a time.
- **[All] Incognito**: Settings > Playback turns off remembering what you watch (Recent, the last channel, search history, resume points, watched marks and Trakt) until you turn it off.
- **[All] Save a catch-up programme to Recordings**: Hold OK on a programme that has been on (a channel with catch-up) > Save to Recordings downloads it and files it like a recording, by its show and the day it was on.
- **[All] Guide time shown**: Settings > Appearance picks how many hours fit across the guide, 1½ to 4.  Holding ◀ or ▶ in the guide now moves a day at a time after a couple of seconds.

### In alpha 297

- **[All] Faster channel changes with dialogue boost, night mode or even volume** (discussion #330): a live channel starts straight through the audio converter instead of playing first as it is and then starting again converted, and the converter looks at a live stream for 2 seconds before it starts instead of 5.
- **[All] Movies and shows play from the right playlist** (#323): with a default playlist that has no movies or shows (an M3U list) and another that has them, every title was asked of the default one and played a black screen.
- **[All] "Every app start" also counts when you come back** (#324): TVs keep TiviBro in the background, so a real start is rare.  Back after half an hour or more, a channel list over an hour old is read again.
- **[All] Downloads show their speed** (#331): Recordings says how fast each download comes, for example "45% of 2.1 GB, 24.3 Mbps", and the drive gets the file in bigger pieces.
- **[LG webOS] No error after a channel change on older TVs** (#326): a late statistics report from TiviBro's live TV player no longer throws.

### In alpha 296

- **[All] Ten new themes, five of them light**: Obsidian, Deep Sea, Pine Night, Copper and Gold Night, and Paper, Daylight, Mint, Sand and Lavender, the first light ones.  On a light theme the info bar, quick menu and anything else over the picture stay dark, and channel logos come in colour.
- **[All] Text stays readable on every theme**: each theme's fainter text and accent colour are kept bright enough against its background, and the polished screens (PIN, first screen, Settings) use the theme's accent.
- **[All] No flash of the default colours at start**: the screen after the launch logo opens in your theme.
- **[All] A long side menu scrolls**: with many screens added, the list follows the focus and fades at an edge with more past it.  What's playing at its foot is no longer cut off at the bottom.
- **[All] Picking subtitles inside a movie sticks**: a film with a forced English track and a full English one, both named English, turned the forced one back on whichever you picked, from the Subtitles menu or Plex's.  On an Android TV box the file's subtitles were also listed twice.
- **[All] Turning on dialogue boost keeps the language you were hearing**: a movie or Plex title restarted through the audio converter on its first (default) sound track, which could be another language.  It now comes back on the same one.
- **[All] Update notes read cleanly**: the "is out" and "What's new" boxes show where each change applies as a heading, not between asterisks, and leave out the downloads guide meant for GitHub.
- **[Website] The stats page adds up every install**: LG TVs and boxes since counting began.

### In alpha 295

- **[All] Multiview fills the screen** (the side menu no longer shows beside it), and a box with no picture yet says so: "Tuning in…", "No picture from this channel" with how to try the next one, or "Add a channel".  No more broken-picture marks in empty boxes.  The hints have key caps, as on the other screens.
- **[All] The first screen has an icon for each way in**, with the demo playlist second, right after the phone.  The PIN box has a lock over it.
- **[All] Search results come in parts**: On now, Channels, Coming up, Movies and shows and Replays, each under its heading, best match first.  What's on now shows how far along it is and the minutes left, and the filters show how many each has.
- **[All] The side menu in parts**: Watch, Library and More, over a dimmed screen, with what's playing at its foot and a note beside Sports (your teams' games live now, or every live game when you follow no team), Recordings (recording now) and Settings (an update is waiting).
- **[All] The guide shows what's next**: the next two programmes under the summary, a tick at each half hour on the time line, a light ring on the focused programme and an accent edge on the channel playing.
- **[All] Settings shows a setting's choices beside it**, the one in use ticked, and each page's name has its section's icon.  Rows you can change are cards.
- **[All] Sports marks Live now with a red dot**, and shows empty cards where the games will be while the first scores load.
- **[All] The guide's NOW pill stands apart from the selected programme**: an outlined pill on the guide's dark background, so it no longer runs into a highlighted programme in the top row.
- **[LG webOS] No white flash before the nebula and northern lights screensavers**: the video stays hidden until its first frames have played.

### In alpha 294

- **[Android TV] Ready for 16 KB memory pages**, which Google Play now requires: the Node.js the helper runs on is built for them.
- **[All] Downloads go one at a time**: Download the rest of this season started every episode at once and the TV answered the remote slowly.  The rest now wait in Recordings and start in turn (discussion #36).
- **[All] Report a problem offers the update first** when a newer TiviBro is out (the problem may already be fixed), with Report anyway beside it.  It looks for one first when it hasn't in the last hour, so it works with automatic checks off or on a Developer Mode install too (discussion #36).
- **[All] Search shows each movie's and show's category**, so versions of one title (4K, dubbed, another edition) can be told apart before playing (discussion #36).
- **[All] Search on a TV short of memory keeps adult titles and the Kids profile's blocked categories out**, as everywhere else: matches found through the helper skipped both filters.  Its matches are also asked again when a list is loaded or let go, or the playlist changes (PR #328).
- **[All] Search finds shows again after Shows was opened**: on a TV short of memory, opening Shows (or Movies) took that list out of Search, so a show that was there found nothing.  Search now looks through the lists already open as well as the ones the helper searches.
- **[All] Hide adult channels hides adult movie and show categories too**, and the word list for them is the same as for channels, in several languages: a category like "PELICULAS ADULTO" or one with "hentai" in it was missed (discussion #36).

### In alpha 293

- **[All] One remote profile is now called Classic**: OK in fullscreen opens the channel list, as before.  Texts on screen no longer name other apps.

### In alpha 292

- **[All] The quick menu is back to one row of buttons**, with your recent channels below it, as before alpha 290.  The Playback and Channel rows are gone.
- **[All] A provider problem is a big notice in the middle of the screen**, with what's wrong in plain words, for 20 seconds (it was one small line at the bottom).
- **[All] Big Stalker portals: the other kind's categories are one folded row**: under Shows, a portal's movie categories (and its movie collections) are in one Probably movies row at the end, and the same for shows under Movies.  OK opens it.  A collection read and found empty leaves the list, as a category does (discussion #248).
- **[All] The guide's NOW pill is never cut off**: just after the hour or half hour, with the now line near the left edge, half the pill was hidden.  It now stays whole, beside the line.
- **[All] The guide's focused title keeps its "…" while it waits to scroll**: a long title cut mid-word at the cell's edge looked broken before it started moving.

### In alpha 291

- **[All] Stalker portals: movies no longer show up under Shows.**  When a portal's shows module also holds movies and marks which are which, Shows keeps only the shows (discussion #248).  What each shows category held is in the log for problem reports.

### In alpha 290

- **[All] Remote profiles**: Settings > Remote and buttons starts with Remote profile, a whole set of buttons at once: the device's own remote, Magic Remote, Box remote with no colour buttons, TiviMate-style (OK opens the channel list) and Minimal / kids (channels and little else).  The order suits the device, and the one that fits the connected remote is marked, so a box with a Magic Remote paired lists that first.  Picking one asks before it replaces buttons you changed.
- **[All] [Phone app] A watchlist word removed takes its reminders off the phone at once**: removing it from the phone's editor left the reminders it set on the phone (and the TV's alerts) until the next sync, up to 15 minutes later.
- **[Android TV] The onn remote's star and Live TV buttons aren't offered**: Google TV keeps them for itself (they leave the app before it hears them), so Settings, the hints and the remote profiles no longer count on them there.
- **[All] Movies and Shows home: Play, Trailer and More under the title**: ▲ from the first shelf moves onto them (▲ again goes round to the last shelf, as before).
- **[All] A paused movie no longer stalls when you come back**: after a few minutes paused, a Plex movie (or any other on the web player) played what it had buffered, then showed Reconnecting 1 / 8.  It now opens again at the same spot when you press play, and Plex is told every 10 s that it's still paused so the server keeps the session.  The player's notices sit on a dark card so they read over a bright picture.
- **[All] A show's page shows where you stopped, and the cast**: where you stopped (the episode and the time, with a line) or what's up next, and the cast with their initials, on the right.
- **[All] Zapping shows a strip of channel cards**: with CH + and CH −, the channel shown in the middle and two each side, with their logos and what's on, above the info bar.
- **[All] The quick menu in rows**: Playback, Channel, then your recent channels, so the buttons no longer run off the edge.  Its button hints are key caps.
- **[All] Recordings show how full the drive is and how far each one has got**: how full the drive is, in parts (recordings, downloads, the rest) with a key, a red line on what's recording now and a green one with the percentage on a download.
- **[All] Sports cards carry the teams' colours** along their top edge.
- **[All] My media: Resume on a show** you're part-way through, with how far you got under it.
- **[Phone app] The remote shows LIVE and Up next, with round colour keys**: LIVE before the channel, Up next with its time, and round keys with a coloured dot for the colour buttons.
- **[All] A cleaner fullscreen info bar**: LIVE by the channel, the programme's name large with its start and end either side of the bar and the minutes left, Up next in a card, and six buttons named at most, then "+4 more on Info" (the full info names them all).
- **[All] Button hints look like buttons**: OK, Back and the arrows show as key caps and the colour buttons as dots, on every screen.
- **[All] Messages say what kind they are**: an icon (done, a note, a problem) and a line that runs out as the message goes.  Adding or removing a favorite offers Yellow to undo it.
- **[All] The guide marks now with a NOW pill**, what's on now has its name in bold, and the time under the pill steps aside.
- **[All] Channels screen: a logo card before anything plays, and until-times**: the window shows the channel's logo and how to play it before anything plays (no black box), each channel says until when its programme runs, and the next three programmes are listed under what's on.
- **[All] Search before you type** lists what's on now on your Favorites after your past searches.
- **[All] More room between Movies and Shows shelves**: a little more room between shelves (a poster's year line no longer touches the next shelf's name), and the poster in focus lifts.
- **[All] The screensaver comes over Settings with a channel in the corner**: the channel playing in the corner of Settings or Search kept the screensaver away for good.  Now it comes after the usual wait with no button pressed on the remote or the phone app; the channel stops while it shows and plays in the corner again once you're back.
- **[All] Each Settings section has its own icon colour**: the 23 tiles on the Settings home each keep one colour in every theme, so a section is quick to spot.
- **[Android TV] The update offer says what's new**: a box's offer to install an update, and Settings > System, showed "No notes for this release"; they show the release's notes now.

### In alpha 289

- **[Android TV] Buttons for the box's own remote**: TiviBro asks the box which remote is connected (Fire TV, Shield, onn, Chromecast and Google TV, or any other) and offers and shows hints for only the buttons it has.  Menu (≡) opens the options menu and Hold Menu stream info or a show's details; the star button on onn and Google TV remotes is Favorite; Hold Back goes between the guide and the channel list.  Settings > Remote and buttons names the remote.  Colour buttons no longer show on a box whose remote has none, even after a restore from an LG TV.
- **[Phone app] The remote matches the TV or box**: on an Android TV box the phone app's remote and the home-screen widget have Menu and the star button where an LG remote has Info and the colour buttons.
- **[Android TV] No posters over a show's episode**: playing an episode from a show's page on a box left a column of the list's posters over the picture (issue #319).
- **[All] Hold Green and the other held buttons work in the guide after fullscreen**: Back from fullscreen left the guide without its own button settings, so a Hold Green set to Fullscreen ran Green's press over and over (Channels, then the guide, then fullscreen).  A colour button held where it has no hold now presses once.
- **[All] Blue in Movies, Shows and My media reaches every setting**: Settings opened there has "All settings" under the way back, for the other sections.
- **[All] Favorites the provider dropped say so**: when the provider's list no longer has the channels in Favorites (or one of your own groups), the group says they come back by themselves when the provider sends them again, instead of "No Favorites yet".  They're kept.
- **[Website] A page for people switching players**: tivibro.app/tivimate-alternative compares what TiviMate Premium charges for with TiviBro, says plainly that TiviBro provides no channels, and shows how to move over.

### In alpha 288

- **[All] Download movies and episodes to a USB drive**: Hold OK on a movie or episode in Movies or Shows > Download to the USB drive, or Download the rest of this season.  It comes down as the provider has it, picks up where it stopped after a dropped connection, and is filed like a recording (Movies/<Title (Year)> or TV/<Show>, with its .nfo and poster), so Plex, Jellyfin and Kodi find it.  Convert to MP4 in Recordings writes the title, plot and poster into the file for Apple TV and iPhone.  Needs a USB drive (a rooted TV, or a box).
- **[All] Downloads to a network share**: with a Windows or WebDAV share chosen in Settings > Recording and live pause > Network share, downloads go there when Record to says so or there's no USB drive, so TVs that aren't rooted can download too.  On a Windows share a dropped connection picks up where it stopped; WebDAV starts the file over.  They're filed and play back like recordings on the share.
- **[Android TV] Downloads and drives on a box**: on a box, Download to this box saves into the box's Movies folder (or the drive picked in Settings > Recording), where Plex or Kodi on the box can see it and it stays if TiviBro is removed.  Settings > Recording and live pause > Format a USB drive… opens the box's own storage settings, where Android formats drives.
- **[LG webOS] Format a USB drive from TiviBro**: Settings > Recording and live pause > Format a USB drive… erases a drive and formats it as exFAT (recommended), NTFS or FAT32, each with what it's good and bad at, after a last warning.  The TV picks it up again by itself, with no unplugging.  On a rooted TV.
- **[All] A Plex server that's off no longer floods the log, and Top 10 fills in once it's back**: when a server didn't answer, every Top 10 title was looked up on it anyway, each call looking for another way to it (about 100 calls in 12 seconds), and the titles were marked as not on the server for the rest of the day.  Now a server that doesn't answer rests for a minute, and the titles are looked up again later.
- **[LG webOS] Fewer false errors in reports**: a TV that doesn't let apps wake TiviBro at power-on no longer lists that as a helper error in every report; the phone connection still comes back within five minutes.

### In alpha 287

- **[All] Clean-up rules that stay with a playlist**: in the web editor, Playlists, then Clean-up rules: keep only the countries you watch, and hide adult groups, dividers, extra copies of a channel (the best one is kept), radio, channels that haven't played lately and groups left empty.  Each rule shows how many it hides before you save.  Unlike Smart clean-up, they run again every time the playlist reloads, so new junk stays out and a channel the provider fixes comes back.  Show something yourself and the rules leave it shown; your own hides are never touched.  Compare playlists offers the same rules as it adds playlists.
- **[All] Compare playlists in the web editor**: paste several of your own logins, however they came (links stuck together, a provider's message, labels, a portal with its MAC on the next line, a table or JSON), and TiviBro reads them, folds duplicates and shows what it left out.  The TV then checks each one as a whole, one after another: does the server answer, is the account active, when does it expire, how many connections are in use, how many channels, movies and shows, catch-up and guide ids, and whether 5 sample channels start.  Sort them, see which share most of their channels, and add the ones you want, each on or off.  Logins stay on the TV and in your browser.
- **[All] Save a playlist as a new M3U**: in the web editor, Playlists, then Save as M3U writes a file with what that playlist shows on the TV: your groups in your order, your channel names, and nothing you or the clean-up rules hid.  The guide address goes in it (the provider's and any guide sources you added), with each channel's guide id and catch-up, so other players get the guide too.  The file holds your login, and the editor says so before saving it.  Stalker portals can't be saved this way.
- **[All] The web editor marks what clean-up rules hid**: a channel or group hidden by one of the playlist's rules has a "rule" mark on Channels and groups, with the rule's name on it.
- **[All] Compare playlists can try every channel**: after the whole-list check, Every channel… on a list starts each of its live channels on the TV, one at a time, and tries the ones that didn't start again an hour later.  The ones that fail both times are listed, and marked as not playing lately when the list is added, so the Not playing lately rule hides them.  It's optional and comes with a warning: some providers block accounts that open many channels in a row, and it takes hours on a big list.  It waits instead of taking a connection someone is watching on.
- **[All] Continue watching shows what you're watching**: on My media and the Plex tab, a part-way episode's card now shows that episode's own picture instead of the show's backdrop, and a movie's card shows its poster over the backdrop, so you can tell what it is at a glance.  Next up episodes keep the show's picture while Hide spoilers is on.
- **[All] Compare playlists from Settings and the phone app**: Settings > Playlists and accounts has Compare playlists…, which shows the web editor's code on the TV and opens the page straight away in the phone app.  On a phone, each list is now a card of its own instead of a wide table.
- **[All] Steadier on TVs with 1 GB of memory**: with Memory-safe on, starting a live channel lets go of big movie and show lists (read again when you open Movies or Shows), and a channel named 4K, UHD or 3840P starts on the TV's own player, which keeps the picture out of TiviBro's memory.  Both closed a 1 GB TV with a big list.
- **[All] A channel that's gone stops trying sooner**: when the provider answers Not found again and again (about a minute and a half), TiviBro stops retrying and says the channel isn't there any more, instead of trying every few seconds for 20 minutes.
- **[All] Adding an M3U link says what really failed**: when http said Not found and https didn't answer, only the https answer was shown.  Now the provider's own answer comes first, with what each one said, as for Xtream logins.
- **[All] The provider's guide loads after an update**: when the network helper started a few seconds late (as it often does right after an update), the provider's guide was tried without it and not read again once the helper was there, so it had to be reloaded by hand.  Now the guide waits for the helper for up to two minutes at the start.
- **[All] An update no longer looks like a helper freeze in the log**: the helper stopped by an update to install the new version was reported as frozen.  It's now noted as an update.
- **[All] Video screensavers move their clock**: on the space station, northern lights and nebula looks, the clock and date now move to another corner every five minutes, kinder to OLED screens.  A loop that stops moving makes way for the next look instead of leaving the clock on black.
- **[All] Restore points without typing**: Settings > Backups > Save a restore point now saves straight away under the date, time and channel count; Type a name… is there when you want your own.
- **[All] Lighter public guide on lists without US sports**: the US sports guides (three big files) are read only for lists with US networks or leagues in them.  A Polish list's sports channels had a 1 GB TV reading them, and it closed while they loaded.

### In alpha 286

- **[LG webOS] Updates from Settings install again; on alpha 284 or 285, update this once from the Homebrew Channel**: since alpha 284, Install in Settings > System said the update had no valid signature, because the helper refused the signature check.  On alpha 284 or 285, update from the Homebrew Channel once (open it, TiviBro, Update); after that Settings installs updates again.  If the helper ever turns the check away again, Settings says to use the Homebrew Channel instead of calling the update unsigned.
- **[Android TV] Check for updates looks again**: after an update had installed, Check for updates in Settings > System said up to date at once without looking, and after a slow check the button did nothing.  It checks every time now.
### In alpha 285

- **[LG webOS] No playlist form or blank screen when the helper starts late**: right after an update the network helper can take a moment to come back, and a Stalker portal (and the channels kept on the TV) need it.  TiviBro opened the playlist's form instead, and Back from it left a blank screen.  It now waits for the helper and opens the playlist, and if the helper doesn't come back it offers Try again rather than the form.
- **[Android TV] No white flash on the first channel**: the first channel after opening TiviBro could flash white for a moment as the picture started.  The screen behind the page is black from the start now.
- **[All] No white flash as a screensaver look comes on**: a drawn look (Sunrise from space, the Earth, the glow) could flash white as it started.  It now fades in on black, once its first frames are drawn.
### In alpha 284

- **[LG webOS] A failed update download says why in a line**: when the Homebrew Channel couldn't download an update, Settings > System showed its whole download address, two dozen lines long, with the reason out of sight.  It now names the server and the reason (timed out, blocked by the network, connection cut).
- **[LG webOS] Updates install on networks that block GitHub's download server**: when the Homebrew Channel can't reach it (its download timed out every time on one provider's network), TiviBro's network helper downloads the update instead, through the DNS chosen in TiviBro, checks it against the signed checksum, and the Channel installs it from the TV.
- **[All] Try TiviBro without a provider**: the first screen has **Try the demo playlist**, six made-up channels with a guide, so you can look around before adding your own.  It also says plainly that TiviBro provides no channels of its own.
### In alpha 283

- **[All] Ten streaming-app colour themes**: Settings > Appearance > Theme has Binge Red, Lime Stream, Castle Night, River Blue, Ultra Blue, Tube Red, Plumage, Summit, Crunch Orange and Popcorn, each in the colours of a well-known streaming app.
- **[All] A bigger TiviBro logo on black when it starts**: the launch picture and the loading screen show the logo larger, on black.
- **[Android TV] Colour themes stay while a channel plays on a box**: with the box's own player, the screen around the picture turned black as soon as a channel started, so a theme like Nord lost its colours.  The theme's colour now stays everywhere but the picture.
- **[Android TV] Updating a box from TiviBro finishes on its own**: the first update asks Android to let TiviBro install apps, and Android closes TiviBro when that is turned on.  It no longer counts that as a crash and asks to send a report, and the update carries on by itself when TiviBro is opened again.  After installing, TiviBro opens again by itself where the box allows it (Android 9 and older, or with Display over other apps on for TiviBro).  On Android 10 and later the first update asks whether TiviBro may do that, and opens the box's Display over other apps page if you say yes.  Settings > System no longer says "Installed.  Restarting…" in the new version.
- **[All] Screensaver videos you don't use no longer take up storage**: the space station, northern lights and nebula looks stayed on the TV or box after the look or the whole screensaver was turned off (about 60 MB).  They are now deleted by themselves, and downloaded again if the look is turned back on.

### In alpha 282

- **[All] Reloading the channels reloads movies and shows too**: on an Xtream Codes account or a Stalker portal, Reload channels now and a reload at every start or on the schedule left Movies and Shows as they were, so new titles came only with Reload movies and shows (issue #295).
- **[LG webOS] The network helper no longer freezes waiting on the TV's disk check**: the helper asked the TV how much room its storage had and waited for the answer, and on some TVs (webOS 5 and 6 with Node 8) that answer never came, so the helper stopped for good: no web editor, no phone app, nothing through the helper (issues #256 and #296).  It now asks in the background and never waits.
- **[All] A player for one channel**: Hold OK on a channel > **Player…** picks the TV's own player or TiviBro's for that channel alone, so one that stalls on one player can use the other while the rest keep audio sync.  Settings > Playback lists the channels with their own player.
- **[All] Fewer public guide files on a device short of memory**: the free apps' guides (Pluto TV, Samsung TV Plus, Plex, Roku) count too, and only the two that fill the most channels are read (issue #289: a 1 GB box read nineteen files and closed).
- **[All] A channel with converted sound no longer retries forever without a picture**: when no picture came through the audio converter, TiviBro said it was trying the TV player but started the converter again each time, for minutes.  After two tries it now plays the channel as it is on the other players.
- **[Android TV] Widevine channels play on Android TV and Fire TV boxes**: a channel protected with Widevine (a playlist's `#KODIPROP` license_type com.widevine.alpha) stopped with "the widevine licence was not accepted (DRM: KeySystem Access Denied!)" on every box, because the box never let TiviBro's screen use its protected-content player.  TiviBro now allows that, for its own screen only, and the channel plays.
- **[Website] The stats page's numbers no longer go down**: two TVs counting at the same moment could lose one, so a total could drop between two looks.  Each count is now kept on its own.  Today's cards say "Yesterday: 87" beside each number.

### In alpha 281

- **[All] Watch while it records**: a channel that's recording plays from the recording's own connection, so a provider that allows one connection doesn't refuse it or cut the recording.  With every connection recording, choosing another channel asks first.
- **[All] Snooze a reminder**: the reminder's question has **Snooze 5 minutes**, which asks again five minutes later, here and in the TV's or box's own alert.
- **[All] Left and Right as a page in the channel list**: Settings > Channels and groups > **Left and Right in the channel list** > A page down and up, like a satellite box, for remotes without CH + and CH −.  Left at the top, or Back, goes to the groups.
- **[All] CH + and CH − change a Multiview box's channel**: the next or previous channel of its group, skipping ones already on screen.  Quick presses add up and tune once.
- **[All] Watchlist words can look in descriptions and keep to Favorites**: each word's menu has **Look in descriptions too** (a local station's "NFL Football" names the teams only there) and **Only on my Favorites**.
- **[All] Faster guide assigning**: Assign guide opens on the guide channels whose names fit best, with what each has on now, so OK usually does it.  **Go through them all** (Settings > Guide > Assign guide to channels without one) moves on to the next channel by itself, and the guide is read again once at the end instead of after every pick.
- **[All] The guide loads after an update while a channel plays**: after TiviBro closed while playing (an update, a power cut), a 2 GB TV treated itself as short of memory for days, so the guide waited until nothing played and paused after one cut-short load, until Reload guide now.  That waiting is now only for TVs with about 1 GB.
- **[Android TV] A box offers its update when TiviBro starts**: Install and restart, as a rooted LG TV does, instead of only a note to look in Settings > System.
- **[Android TV] A box shows its full version** (0.6.0-alpha.N) in Settings, reports and What's new, not just 0.6.0.
- **[Website] Today on the stats page**: a Today so far section with the TVs and boxes counted since midnight, installs, updates, versions and countries, beside all of yesterday.

### In alpha 280

- **[Android TV] Picture in picture**: Home while a channel or video plays full screen keeps it playing in a corner over the box's home screen and other apps, and Options > **Picture in picture** does it at once.  Settings > Playback > Picture in picture on Home turns it off.
- **[Android TV] Watch in another player**: Options > **Watch in another player…** hands what's playing to VLC, MX Player or another player on the box, with the playlist's User-Agent still sent.  A movie starts where it was in players that take it.
- **[Android TV] Continue watching and Favorites on the box's home screen**: movies and episodes you're part-way through show in the box's Continue watching row (Android TV and Google TV), and your Favorites get a TiviBro Favorites row on Android TV's home screen.  Settings > Playback > Rows on the box's home screen turns them off.
- **[Android TV] The update card on a box offers to install**: Settings > System said "Install it from a computer or the Homebrew Channel" on an Android TV box, in a squeezed button.  It now installs the new version with the box's own updater.
- **[Android TV] A bigger TiviBro name on the box's home screen banner**: the banner in the box's apps row showed TiviBro small.
- **[Android TV] Add a playlist file from the box**: Settings > Playlists and accounts > **Add a playlist file from the box…** opens the box's file picker for an M3U file on its storage or a USB stick.  Boxes without a picker (most Google TV boxes) need a file manager such as X-plore.
- **[All] Channels the provider gave someone else's guide get their own**: some providers give one guide id to many unrelated channels (on one real list, 24 channels showed the same channel's programmes).  Those channels are now matched by name or by the public guide instead, and a guide id of "0" counts as none.
- **[All] The public guide fills the right countries**: league passes, events, adult and free-app groups that sit under a country's divider no longer count as that country (a list's US sports passes made TiviBro fetch the UK's guide), and Caribbean and Latin channels that end with their country ("CAR | BTV PAN") get that country's guide.
- **[All] Accented names find their guide**: "TVCOM MACEIÓ" now matches the guide's "TVCom Maceio", in your guides and the public ones.
- **[All] Name clean-up takes a dot, star or smiley after a quality tag**: "EL NUEVE HD*" and "EL TRECE HD :)" become "EL NUEVE" and "EL TRECE".
- **[All] Search what you want** (discussion #277): Settings > Appearance > Search turns channels and the guide, movies and shows in Search on or off, each on its own.  Movies and Shows are separate filters now, and Yellow on the Movies or Shows home searches only that kind.
- **[Android TV] No "Tuning" over a channel that's already playing**: a channel taken to fullscreen from the guide's window while it was still starting kept "Tuning" over the picture for 4 to 5 seconds on Android TV boxes.
- **[Phone app] Recording rules in the phone app**: a programme's **Every episode** and a channel's **Custom recording…** set them from the phone, and the Recordings screen lists them, to change or stop.
- **[LG webOS] A 1 GB TV no longer closes when the network helper comes back during a channel**: TiviBro started the channel again although it was playing, and read the guide at the same moment (issue #286).  A playing channel is now left alone, and on a TV short of memory the guide waits until nothing plays.
- **[Website] tivibro.app/tv works in Downloader again**: the page stopped on "Finding the newest TiviBro".
- **[Android TV] On a box, the guide's Recordings… names the box's storage**, not a USB drive.

### In alpha 279

- **Record every episode, and recordings that repeat**: in the guide, Hold OK on a programme > **Record every episode…** (this channel or any, every showing or new ones only, keep all or the last few), or **Custom recording…** for a channel at a time and length, once or on chosen days.  The rules are listed on the Recordings screen, where OK changes or stops one.  TiviBro schedules what each finds in the week ahead, and the recordings happen with TiviBro closed.
- **Recording past your provider's connection limit asks first**: a rule never schedules more at once than the provider allows, and a scheduled recording that would go over is marked on the Recordings screen.
- **A first screen that sets up a new TV or box from your phone**: a fresh TiviBro asks how to set it up.  **Set up with my phone** pairs the phone app, which then offers to copy everything from another TV or box, restore a backup (this TV's own earlier ones first, or a backup file), or add a playlist; the TV moves on by itself.  **Restore a backup file** opens the web editor's code, and **Start fresh** is the usual form.  A TV still being set up shows **Set up** in the phone app too.
- **The phone app's remote wakes a box from its screensaver**: on an Android TV or Fire TV box, the box's own screensaver (or TiviBro's) stayed up while the phone's buttons went to TiviBro underneath.  The first press now takes it away, as the box's remote does.
- **Screensaver footage plays on a Fire TV Stick**: it showed black there.
- **The shade beside a side menu no longer shows bands** on a big TV.
- **The phone app's remote: a big pad that stays put**: each quarter of the circle is an arrow (keep one pressed to move along a list), OK in the middle (keep it pressed for options), with Back, Home, CH, VOL, play and mute around it.  It sits at the bottom of the screen and no longer moves when what's playing or the quick buttons change.  Swipe for the second page: the quick buttons, rewind and fast forward, the colour keys and channel numbers.
- **Android TV and Fire TV boxes count themselves** (Count this box in the install numbers, in Settings), as LG TVs do: once a day, with their version, whether they're an Android TV or Fire TV box and their Android version.  Nothing else.
- **Recordings on a box can go to its Movies folder**: on an Android TV or Fire TV box, Settings > Recording and live pause > Drive now offers the shared Movies folder of the box's storage and of each USB drive or SD card, first.  Recordings there stay if TiviBro is removed, and Plex, Kodi or a file manager on the box can see them.  Live pause stays in TiviBro's own folder.
- **A box that's gone to sleep wakes for a scheduled recording** and stays awake while it records (the screen stays off).
- **Phone widgets for several TVs**: each Remote and Sports widget has its own TV, picked when it's added (with two or more TVs paired) and changed by tapping the TV's name on the widget or in its settings.  They used to follow the Quick Settings tile's TV, and did nothing with several TVs and no tile TV picked.
- **The Remote widget's pad matches the app's**: each quarter of the ring is an arrow, and a new **OK ⋯ Options** key does Hold OK (a widget's buttons can't be held).
- **Back goes to the top before the menu**: scrolled down in Plex (a library's Collections, say), My media, Movies and Shows, On now, Sports, Recordings or the Settings page, Back first goes back up to the top (the tabs above the list, or the first row); Back again opens the menu.  It used to open the menu straight away.
- **Guides with an https address load on Connection: Direct**: the network helper read them only over http there, so an https guide failed and Guide saving never finished (discussion #36).
- **Reports after a stuck network helper show what it did last**: the stuck helper's last looks come newest first and in full, so the moments before it stopped reach the report (issue #256).

### In alpha 278

- **TiviBro for Android TV, Google TV and Fire TV**: the full app on a box, with the box's own player (Dolby and DTS to a receiver, HDR, matching the frame rate), Multiview with up to four live videos, recording and live pause to the box's storage, voice search from the remote, and the phone app.  Install `tivibro-tv-<version>.apk` from the release, or type `tivibro.app/tv` into Downloader on a Fire TV.  It updates itself.  The phone app stays its own small APK.  **It's the first release for boxes: expect some bugs, and please report them** from Settings > System > Report a problem (Send a report now, or Report with my phone to say what happened).
- **First release for Android TV and Fire TV: expect some bugs, and please report them** (Settings > System > Report a problem on the box: Send a report now, or Report with my phone to say what happened).  A one-time note on the box says so too.
- **The box's own player is on by default on Android TV and Fire TV**: Dolby and DTS to the receiver, HDR, and live videos in every Multiview box from the first start.  Settings > Playback turns it off.
- **Multiview on an Android TV or Fire TV box moves the sound without a black box**: OK on another box now just moves the sound there, and every box keeps playing.  It used to tune both channels again, which left a box black for a few seconds.  OK on the box with sound (or Back) goes fullscreen on that channel.
- **Multiview opened from the guide no longer shows the guide over the boxes** on an Android TV or Fire TV box.
- **Four-channel Multiview on a Fire TV stick stays up**: on an Android TV or Fire TV box, the other boxes now fetch their channels themselves with a small buffer, and the network helper is kept at TiviBro's own priority while TiviBro is on screen.  On a 1.7 GB Fire TV stick, Android had closed the helper for memory in four-box Multiview.
- **Subtitle files work on an Android TV or Fire TV box**: a subtitle file sent from the phone or the web editor, or a Plex subtitle file beside the video, said nothing was playing when the box's own player was on.
- **Report a problem on a box** says the report comes from the box, not the TV.
- **The GitHub issue forms ask what TiviBro runs on** (an LG TV, an Android TV or Google TV box, or a Fire TV), with Multiview, recording, Jellyfin, the remote and the box's sound and picture as their own areas.
- **Dialogue boost Low is easier to hear**: the voice band is lifted more (7 dB instead of 5) with a little less boom.  High is unchanged.
- **The tour says Multiview shows up to four channels** (it still said two).
- **Watch on a reminder no longer leaves the screensaver over the channel**: when TiviBro's own screensaver was up, opening TiviBro on a reminder (or any link from a launcher or Home Assistant) started the channel under it.
- **Dialogue boost works with live pause on**: turning the boost on while a channel played from the rewind buffer kept the channel in the buffer, and the boost never came.  The channel now starts again through the converter, and goes back into the buffer when the boost is turned off.

### In alpha 277

- **Backups bring back everything**: My media's libraries and their logins (Google Drive and Dropbox too), where each movie stopped and what you watched, Trakt, your TMDB token, the Plex and Jellyfin sign-ins and OpenSubtitles now go into backups, which are always encrypted.  Restoring a TV's backup on an Android TV box keeps the box's remote buttons.
- **The phone app's Home button works**: it said "unknown action" instead of going to the guide (or Channels).
- **Multiview shows up to four channels**: Green goes from two boxes to four (a 2x2 grid) and back, and a third channel added makes it four.  A login without a connection left for another box says so at once.
- **Multiview menu on Hold OK**: sound from this box, change or add a channel, two or four boxes, take it out, fullscreen.  For remotes without colour buttons.
- **Multiview's channel names stay readable**: each box's name sits on a dark tag in its corner instead of a fade that got lost on a news channel's ticker.
- **Smoother guide with sports on**: moving through the guide no longer stops for a second now and then while live scores come in (the search for games in the guide waits until the remote is put down, and takes about half as long).
- **Rename and order Movies and Shows categories** (discussion #276): Hold OK on a category > Rename gives it your own name (empty goes back to the provider's), and Move puts the categories in your own order.
- **Continue watching and All movies / All shows can leave the category list** (discussion #275): Settings > Movies and shows.  The home's shelves keep their own switches (Red > Arrange shelves).

### In alpha 276

- **A helper that froze is still in the next report after the TV is unplugged** (issue #256): on TVs that aren't rooted, the network helper's last moments and its kept errors were written where they didn't survive turning the TV off at the wall, so the next report couldn't say what it was doing.  They are now kept on the TV's storage.

### In alpha 275

- **The set-up screen's Report a problem offers Send a report now too** (issue #256): on a TV with no playlist yet it still opened only the phone's code.

### In alpha 274

- **Report a problem sends with one press** (issue #256): it showed only a code to scan with a phone.  It now offers Send a report now, straight from the TV with the log, as after a crash, or Report with my phone to describe what happened.

- **Search finds any movie or show on a big portal** (discussion #248): on a portal browsed by folder, Search only knew the folders open in memory, so after a restart movies from folders read earlier weren't found.  It now asks the portal's own search too, so it finds titles from every folder, read or not.

- **A collection's folders open at once once the collection has been read** (discussion #248): after reading a whole collection (16,714 English movies), opening its Action or Drama folder read that folder from the portal all over again.  When the portal says which folders each title is in, a folder now comes straight from the collection already read, complete, with nothing to scan.

### In alpha 273

- **Every folder you've read stays read, through restarts, updates and playlist reloads** (discussion #248, issue #266): a big portal's folders were kept only up to about 12,000 titles on a 1 GB TV, so one big folder pushed the others out and they were scanned again after an update, and each reload of the playlist threw all of them away.  Each folder is now kept on the TV's storage on its own (up to about 100,000 titles on a 1 GB TV), opens from there without asking the portal, and carries on reading from where it stopped.  On 1 GB TVs fewer folders are held in memory at once, since a folder let go now comes back from the TV.

- **TV guide shows once in the quick menu in German** (issue #257): the channel guide and the TV guide had the same German name, and in Ukrainian too, so the menu seemed to show one twice.  Captions and Subtitles were also alike in eight languages.  Each now reads differently.

- **Plex servers shared by a friend load** (issue #240): TiviBro tried a server's addresses one after another, a few seconds each, and with a friend's server the TV stopped waiting before it reached the one that works (often Plex's relay).  It now tries them all at once and takes the best that answers.

### In alpha 272

- **Folders already read stay read after a restart or an update** (discussion #248): a big portal's folder read to thousands of titles started again from its newest 2,000, and the corner note had no total.  TiviBro now keeps where each folder's reading had got to, and how many titles the portal has, with the folder.

### In alpha 271

- **The network helper no longer unpacks the audio converter by itself on 1 GB TVs** (issues #256, #262): on two 1 GB TVs the helper froze for good a couple of minutes after starting, just after that unpack.  The converter is now unpacked the first time a movie needs it, as it already could be.

- **Reports say more about a network helper that stopped** (issue #209): when the helper froze or was stopped, the next report now says whether the watch beside it stopped at the same moment, which tells a freeze inside TiviBro from the TV stopping both.

### In alpha 270

- **The update card on the Settings page fits when it's selected**: its left edge was cut off.

- **The reading note no longer gets stuck** (discussion #248): a folder left while its total was coming in kept its "Reading Comedy: 2,002 of 7,491" note in the corner for good, over Settings and everywhere, while nothing was being read for it.  The note now shows only for the folder being read, and follows the one you're on.

- **Reports can't carry hidden orders**: text in a report, a Discord report or a GitHub post that hides instructions meant for an AI (invisible characters, a comment the page doesn't show, an encoded blob) is taken out, and a post with text like that gets a needs-review label and a note, so a person reads it first.  A "Fixed now" like that no longer closes its report.

### In alpha 269

- **A network helper that freezes is started again** (issues #256, #261): on a webOS 5 TV the helper stopped answering for good a couple of minutes after it started, and TiviBro could only wait for it.  A small watch beside it now stops a helper that hasn't moved for three minutes, so a fresh one starts, and the next report says it happened.  The memory readings on 1 GB TVs can no longer hold the helper up.

- **The reading note stays up** (discussion #248): the corner note and the folder's total went away while each part was read, so it looked as if reading had stopped.  A folder now reads up to 16,000 titles on a 1 GB TV (12,000 before).

- **Plex libraries that time out** (issue #240): a call that runs out of time now looks for another way to the server and tries again, as an unreachable server already did.

- **Reports leave out home-network addresses** (issue #261): the TV's or a phone's address on its own becomes "<home address>".

### In alpha 268

- **A big portal's category shows how far it has been read** (discussion #248): its count says how many are read of how many the portal has (4000/9812), and a note in the corner says "Reading Horror: 4,000 of 9,812 (40%)" on every screen.  It keeps reading while you watch a channel or a movie, and waits while you press buttons or a channel is starting.

- **Less memory on 1 GB TVs with very big lists** (issues #209, #244, #245): editing a list of 57,000 channels from the web editor while a channel played made the network helper swing by up to 200 MB with each save, and webOS closed TiviBro.  The channel list now goes to the helper as it is, without being read and written again, it isn't sent again on every save, and the phone app's copy is kept as text.  On TVs with about 1 GB, the helper also lets go of what big work leaves behind (a guide, a big portal's movie list, the editor's or the phone's list) a few seconds after it.

### In alpha 267

- **Catch-up when the guide has no past programmes** (issue #260): Earlier programmes… said "No past programmes in the guide" on every channel when a provider's guide starts at the current time.  On Xtream Codes it now asks the provider for that channel's past programmes and lists those.

### In alpha 266

- **Groups that open with OK** (discussion #258): Settings > Appearance > Show a group's channels > When you press OK.  Moving through the groups (and the categories in Movies and Shows) only moves, for faster scrolling on slow TVs, and OK shows the one you're on.

- **A big portal's categories read on by themselves** (discussion #248): a category past its newest 2,000 reads the rest in the background while you stay on it, 2,000 at a time and only while the remote rests, instead of waiting for you to reach the end of an A to Z list.  Its count reads 2000+ until the portal has no more.

- **Posters from TheTVDB** for movies and shows your provider sends no poster for, or a broken one.  Only titles on screen are looked up, a screenful at a time, and each answer is kept on the TV for 30 days.  Off with Movie or Show details from: TMDB only.

- **Show pictures without TMDB** (#259): on the Shows home, the big picture behind the selected show stayed black unless TMDB knew the show.  It now uses the provider's backdrop, or else the poster, and so does the Movies home.  And a show's poster is found wherever the provider puts it, not only where most do.

### In alpha 265

- **A Stalker portal's collections open like folders** (discussion #248): a collection with folders in it ("English collection" with Horror, Comedy and more) shows once in the category list.  OK opens it, with its own titles and its folders by their short names, and Back leaves it.

- **More than 2,000 titles in a category with posters full screen** (discussion #248): near the end of the wall of posters, the next 2,000 are read and the wall grows, as the list already did.

- **Report a problem works when the network helper doesn't start** (issue #256): the phone's report page needs the helper, so a TV without it couldn't send a report at all.  Report a problem now sends it straight from the TV in that case, with the log and what the helper last said.

### In alpha 264

- **Faster button presses on a big Stalker portal on 1 GB TVs** (discussion #248): opening a category with 2,000 titles made the remote wait up to 2 seconds while the TV sorted and saved every title read so far.  Only the newest titles are looked for now, titles are added without going through the whole list again, and the copy kept on the TV is saved once the remote has rested for a moment.

- **Big Stalker portals on 1 GB TVs keep their opened categories again** (discussion #248): after a few dozen categories with subfolders were opened, the copy kept on the TV grew too big for a small TV to save, and every category opened tried again.  The copy now keeps the categories you opened last, as many as the TV can save, and stops trying after a save the TV refuses.

- **A bigger preview with the groups bar** (discussion #250): in Settings > Appearance > Channels screen layout, the groups-as-a-bar layout now gives the channels 40% of the width and the preview 60%, so the picture is larger on smaller TVs.

### In alpha 263

- **A Stalker portal's folders show without waiting a day** (discussion #248): a big portal's categories kept on the TV from before were used as they were for up to a day, so the folders alpha 262 brought didn't show.  A list kept by an older version is now read again in the background a minute after Movies or Shows opens.

- **Audio track for movies whose tracks the TV's player doesn't list** (issue #251): many MKV movies on webOS 6 and older showed no Audio track in the options.  When the file has more than one, Audio track lists them, and the one you pick plays through the audio converter from the same point (offered first if it isn't on the TV).

- **A Stalker portal's big categories go past their newest 2,000** (discussion #248): near the end of a category's list, the next 2,000 are read, and so on while the portal has more.  Shows categories show their folders too, like movie categories ("Hindi Series / Drama").

- **Stalker portals: Box model when you add one, and device IDs** (discussion #248): the TV's own set-up screen now has Box model too, so a portal that only lets in a MAG270 can be added straight away.  A portal that checks the box's device IDs or serial number gets the ones your provider gave you, typed in when you add it (TV, phone app or web editor) or later in Settings > Playlists and accounts > the portal.

- **The phone remote's Home button opens your start screen** (the Guide, or Channels if TiviBro starts there), from anywhere, fullscreen included.  It always opened the Channels screen before.

- **A second layout for the Channels screen, with the groups as a bar over the channels** (discussion #250): Settings > Appearance > Channels screen layout.  The group column goes, so the channel list is wider with larger names, logos and programme titles, and the preview is larger too.  Left and Right change the group, Up and Down move through the channels, and Back opens the menu bar.

- **Roomier quick buttons in the phone app:** two wide tiles a row, each with its full name, a bigger icon and what it's set to now.

- **A tidier remote on the phone:** CH and VOL sit either side of the pad, and rewind, play, fast forward, mute and info share one row under it.

- **The remote widget makes use of a tall spot:** stretched to about 4x5 or taller it shows what's playing (with pause) and your first four quick buttons, and the number pad folds into a 123 key.

### In alpha 262

- **OK on a faded Skip intro button brings it back instead of pausing:** the button fades after a few seconds; OK now shows the player's controls with the button again, and a second OK skips.

- **Dialogue boost works on channels that play as HLS:** the converter asks for a channel's playlist the way ffmpeg does (from the start), and the helper then passed it on without making its segment links go through it, so every segment failed and the channel never started with the boost on.

- **A Stalker portal's folders inside a category** (discussion #248): a category's genres ("English Collection" with Romance, Thriller, History...) show as categories of their own, "English Collection / Romance", each with its own newest 2,000 titles.

- **The playlist's channel logos come at once when you switch groups** (issue #241): a logo host that tells the TV not to keep its logos had them fetched again every time a group opened.  Logos that loaded are now kept in memory and drawn straight from there (not on TVs with 1 GB, which keep them as before).

- **Scrolling a Stalker portal's movie categories no longer swamps the TV** (issue #249): one category is read at a time, the newest one you rest on next, and the progress note asks the helper once however many reads are waiting.

### In alpha 261

- **A channel whose sound switches codec no longer throws an error** (issue #247): a frame of another codec in the middle of an E-AC-3 (or AC-3, AAC) channel's sound is skipped.

- **Stalker portals set up for one MAG box** (discussion #248): a portal that only lets in, say, a MAG270 now works.  TiviBro tries the common box models until the portal lets one in, and **Box model** (in the playlist's settings, and when adding a portal from the phone app or the web editor) picks one for good.

### In alpha 260

- **Skip intro and Skip credits on Plex with converted sound:** with dialogue boost on (or the sound converted for the TV), Skip intro and Skip credits read the conversion's clock instead of the film's and never showed.  Plex's Skip intro no longer gives way to a Recap chapter in the file.  A film with several credits markers (the credits broken by scenes) gets a Skip credits for each, as on Plex, and a Plex or Jellyfin movie whose server marks no credits takes them from the online skip databases.

- **Playlist files can be replaced, added to and backed up** (discussion #246): Edit a file playlist in the web editor, or open it in the phone app's Settings, to send a new file in its place or to add another file's channels to it (channels it already has are skipped).  Your groups, favorites and renames stay with the channels that are in the new file too.  Pick several files at once to make one playlist of them.  Backups now carry playlist files, and a restore puts them back.

### In alpha 259

- **Jellyfin,** laid out as the Plex tab: Home, each library with its own tabs, Search, movie and show pages, watched marks and progress kept on the server, who's watching, and the same settings.  Add a server in **Settings > Servers and storage** (found on your network or by its address) and sign in with Quick Connect or a name and password.  Several servers work side by side.  In the phone app too.

- **An M3U playlist as a file** (discussion #246): in the web editor's or the phone app's Add a playlist, pick an .m3u file instead of typing an address or a login.  The TV keeps a copy and reads its channels from it.

- **Settings > Servers and storage:** one place to add Plex, Jellyfin, a media server, a Windows or network share, WebDAV, Dropbox or Google Drive, as big cards.  Every server and library you've added is listed there, each with its own page.

- **Quick buttons on the phone app's Remote:** dialogue boost, audio track, subtitles, audio sync, rewind, record, Multiview and the sleep timer, each showing what it's set to.  The ones with choices open them on the phone, so nothing pops up over the picture.  Edit picks which buttons show for each TV.  Under the remote, Guide, On now and Sports open on the TV.

- **Dialogue boost no longer reconnects forever on a TV whose built-in player stopped playing Dolby Digital** (seen with DTS Restore Plus on): TiviBro notices within seconds and sends the boosted sound as AAC from then on.

- **DTS and TrueHD turned on from TiviBro can be turned off again:** with the decoders' newest release, Settings thought another app had turned them on and refused.

- **Options > Subtitles on a Plex or Jellyfin title says which subtitle is showing** when the title was resumed with the one you picked before.  It said Off.

- **Searching Settings from the search box works again:** the results showed behind the Settings home.  Long section names on the Settings home wrap instead of being cut off.

### In alpha 258

- **The set-up tour covers more:** pausing and rewinding live TV, dialogue boost and Multiview, what's set up besides your channels (Movies and Shows, My media, Plex) with Settings opening on one of them after Apply, and profiles or a Kids profile for a family TV.  Its explanations, tips and summary are translated into every language now.

- **A channel with sound but no picture on TiviBro's own players switches to the TV's player by itself** after 5 seconds, and remembers it for that channel (issue #243).

- **A movie bigger than 4K says so** ("in 8K, and this TV plays up to 4K") instead of only naming its formats, without a pointless try through the converter (issue #242).

- **Less memory in TiviBro's background helper on TVs with 1 GB:** the web editor's and phone app's copy of a big channel list is kept as one block instead of tens of thousands of small pieces, the guide's description index is let go when not in use, and Movies and Shows lists are kept for one minute instead of three.  Its own record in a report now says what it was holding (issue #244).

- **Problem reports mask more:** a stream's server and its signed path, when the channel played through TiviBro's helper.

- **Logos of a group you haven't opened yet** are ready when you get there: TiviBro fetches them while you rest on the group beside it (issue #241).

### In alpha 257

- **Channel logos show at once when you switch groups,** instead of loading again one by one (issue #241).

- **Multiview swaps without a black box:** with a login that allows three connections or more, or channels from two playlists, both boxes keep moving while the sound changes over.  The box without sound moves at an even pace, without speeding up and slowing down, and interlaced channels (most US cable channels) are smooth in it too.  TiviBro's converter updates itself for this.

- **The rewind buffer recovers faster** after the provider drops a channel: the TV's own player takes over after 6 seconds without a picture, instead of 40.

- **Reports from frozen helpers** now carry what the helper was last doing on rooted TVs (the part of alpha 256's report change that didn't reach them).

### In alpha 256

- **Plex's libraries show in the phone app and the web editor** instead of "Reading the libraries…" for good (issue #240).

- **Better reports from TVs with 1 GB of memory:** after TiviBro closes while playing, or its helper freezes, Detailed logging turns on by itself for three days, and a report now includes what a frozen helper was last doing and the TV's free memory (issues #235, #238).

### In alpha 255

- **Trailers YouTube won't play inside other apps** (age-restricted, or kept to YouTube by their owner) **now play anyway:** TiviBro tries the movie's next trailer, then opens it in the TV's YouTube app, instead of showing YouTube's refusal.

- **A Plex movie or show with no trailer of its own gets its YouTube trailer:** a Trailer button on its page, and Trailer on TV in the phone app.

- **A slow Plex server's converted video is given time to start** instead of being retried just before it would have played.

### In alpha 254

- **The channel's logo in the info panel,** before its number and name (discussion #239).  Settings > Playback can turn it off.

- **The Settings home keeps its spacing on older TVs** (webOS 6 and before): the status card and the rows of sections were squeezed together and the last row hid under the hints (issue #237).

- **A live channel with converted sound opens at live again** when TiviBro is reopened soon after closing.  It picked up where it was left, further behind each time (issue #226).

### In alpha 253

- **A profile's PIN is asked as soon as TiviBro opens,** before the other playlists load, and again when the TV brings it back from the background or opens it while it was still running (discussion #184).

- **▲ full screen keeps changing channel while the info bar is up,** as ▼ does, on channels with catch-up too.  The timeline is for the bar opened with Info or ▶.

### In alpha 252

- **The TV package no longer carries files from the build machine's own helper** (its saved state, which made a fresh install report that "the helper before stopped without ending", and empty data folders).

- **The Plex, My media and Movies and shows screens have no bright line along the top** of the backdrop.

- **My media's tab is called Shows, as in Movies and shows.**

- **A local station's "NFL Football" shows the game when another copy of the same station names it,** on Sunday afternoons with several regional games at once.

- **Team reminders read ESPN's schedule for your teams' leagues first,** and a reminder set when the guide named only the league ("College Football") is checked again once the guide names the game, so a replay's reminder goes away.

- **No team reminders for morning replays:** a North American league's game listed before 9 AM that ESPN doesn't have then (a 7 AM "College Football" on FOX Sports 1) is taken as last night's game again.

- **Converted sound gets a second try when the TV's decoders were still busy** with the channel before, instead of playing without it.

### In alpha 251

- **A profile's PIN is asked again when you come back to TiviBro.**  Closing TiviBro on webOS usually leaves it running, so reopening went straight into the profile.  Now Who's watching comes back after a few seconds away when the profile in use has a PIN, and at start too even with Who's watching at start off (discussion #184).

- **Sunrise from space and the Earth screensavers have a smooth planet edge,** no longer stepped against the bright sky.

- **A channel with converted sound starts again after the TV restarts TiviBro's network helper.**  It answered 403 on every try until another channel was picked: TiviBro now asks the new helper for the converter first (issue #226).

- **Movies and Shows on a big Stalker portal read their categories again in the background without an error** when Movies or Shows hadn't been opened yet (issue #233).

### In alpha 250

- **The Settings home's sections are all full-size tiles,** easier to read from across the room, and the "More settings" cue is smaller, at the right end of the hints, clear of the tiles.

- **Profile PINs are asked every time.**  Picking a profile with a PIN in Who's watching asks it, the profile used last too, with the Who's watching screen kept behind the PIN box, and Back can't skip it (discussion #184).  A Kids profile can have its own PIN.  While another profile is in use, a different profile's page in Settings > Profiles asks for the first profile's PIN.

- **OK on a channel in the Channels screen** can preview first, then go fullscreen, as the guide can (discussion #230).

- **Movies on now finds movies whose guide titles are in another language.**  A title that finds nothing is looked up again in the language of the channel's country and the TV's own, the details still in yours (discussion #36).

- **The public guide reads at most six files at once on a TV with 2 GB of memory or less** (issue #231: twelve at once while a channel played closed a 2 GB TV).

### In alpha 249

- **The audio converter's working space fits the movie and the TV.**  It kept up to 300 MB of a converted movie whatever it was.  Now it keeps about 30 seconds ahead and 20 behind at the movie's own rate (a 4K remux still the most, 300 MB; a 1080p movie about 100), and at most a quarter of the room left on the TV, so a 1 GB TV with little storage isn't filled.

- **Settings > System > Storage.**  What TiviBro keeps on the TV and the room each part takes, with **Clear leftovers** (what deleted playlists left, and an unfinished conversion's or guide load's files) and **Clear kept pictures and guides**.  Deleting a playlist now also removes its movie and show lists from browsing a big portal and its guides, which stayed behind before.  A conversion's working files left by a helper that stopped are cleared when it starts again.

- **The phone app's subtitle button picks subtitles.**  Beside Now playing it opens what the TV is playing has: its subtitle tracks (or Off), closed captions on or off for live TV, Find subtitles on the TV for a movie or episode, and, last, sending a subtitle file from the phone.  Before, it could only send a file.

- **A service's Top 10 row is a shelf of its own in My media's Arrange shelves.**  Turned on in A Top 10 row for each service, it now shows on the Arrange page right after Streaming Top 10s you have, to move or switch off.

- **The selection ring in My media and the Movies and Shows homes no longer touches the title under the poster.**  The poster stays its size when selected, as in Plex, with a little more room above the name.

- **The Settings home's hints fit it.**  ▲ ▼ ◀ ▶ move and OK open, instead of a page's "◀ ▶ change value".

- **USB sound on webOS 26 (USB Audio 1.0.4).**  LG moved the USB sound switch to another settings service on webOS 26; the shared script now turns it on there too.  The status line says "webOS 26 method" when it works that way, and the new "the TV's sound settings service didn't answer" reason is in words.

- **Settings shows when there's more below.**  While part of the Settings home is under the screen's edge, its bottom fades out and a cue says so and names the next group down ("▼ More settings: System").  The "You" group is now called Personal.  It goes once you reach the bottom.

- **Stalker portals' HLS channels no longer drop every minute.**  Their links carry a token that runs out after about a minute; the player kept reading the old one, got turned away, and the channel started over (7 to 10 seconds of nothing each time, issue #228).  The network helper now hands the player the playlist itself and gets a fresh link from the portal when the old one runs out.

- **Movies and Shows open quickly with a huge catalogue.**  Continue watching, My list, Recently added and the category counts went through every title each time the screen opened; with 100,000 titles that held the remote for seconds on a 1 GB TV (issue #226).

- **A busy network helper no longer holds up channels and logins.**  When the helper stops answering, channels go straight to the TV's player instead of waiting 17 seconds per attempt through it, and logins and lists are asked for directly (issue #229).

- **Dialogue boost on a TV where it stopped the network helper.**  If the helper stops answering while it converts a live channel's sound on a TV short of memory, live channels play as they are on that TV for a week (movies still convert), and the channel carries on at once without it (issue #229).  On portals that send channels only as HLS, the boost now reads the HLS address instead of failing on every channel (issue #228).

- **The public guide isn't read again at every start because one of its files failed.**  A file that timed out counted as never read, so a 1 GB TV read all six files again (four minutes) at every start; it waits six hours now on a TV short of memory.  It also waits while Movies or Shows is open on such a TV (issue #228).

- **Arrange shelves no longer freezes the TV on a provider with a huge Movies or Shows list.**  The page read every title again for each shelf it drew: with 100,000 shows that took minutes on a TV, and the remote and the channel stopped meanwhile (issue #226).  It reads them once now.

- **The public guide waits for the network helper on a TV short of memory, whatever the list's size.**  With the helper stuck, a 1 GB TV read epg.pw's US guide (149 MB) in the app itself and closed (issue #227).  Before, only lists over 20,000 channels waited.

### In alpha 248

- **A Plex movie's page shows the rest of its collection again** ("More in The Hunger Games Collection").  TiviBro asked the server for the collection by the wrong number, so the row never came and the log filled with failed Plex calls.

- **The phone app finds its way around more easily.**  Remote, Live (Channels, Guide, On now, Sports), Library (Movies, Shows, My media, Plex) and Settings sit along the bottom; only Live and Library have tabs of their own, so Settings' pages no longer sit under a Plex tab.  Away from the Remote, what the TV plays is one line above the bar, and a settings page says where it is (Plex › Playing).

- **Converted sound no longer fills the TV's storage.**  When the player hung up partway through a piece of the converter's spool, the helper kept that piece open, so its space stayed taken after it was deleted.  On a long Plex episode with its sound converted the TV ran out of storage and the episode dropped and reconnected about every 90 seconds.

- **TiviBro picks up a helper the TV started again by itself.**  webOS sometimes restarts a helper it thinks froze.  TiviBro now notices (the helper says which run it is), gets a new converter key and new Plex doors, and starts a Plex title again where it was, instead of retrying until it gave up.

- **Settings read alike everywhere, on the TV, in the phone app and in the web editor.**  Every setting has one home; other sections link to it with what it's set to now, and the link opens it there.  API keys is now Online services (TMDB, OpenSubtitles, Trakt and Plex, in one pattern).  Movies and shows, My media and Plex have the same Browsing rows (Opens on, Order by, Poster size, with Poster size new on Plex) and the same Arrange shelves page: a switch on each shelf, drag ≡ on the phone and in the web editor, hold OK on the TV.  Plex's Home rows can be moved now, not only switched off.  Movies and shows gets the Top 10 page My media and Plex have.  One name for resets (Reset to default, always asking first), times written out in full, and … on every row that asks something.  The phone app's Movies, Shows, My media and Plex tabs have an Arrange shelves button.  Settings' home has the same four groups on the TV, the phone and in the web editor (Watching, Library, You, System), every page starts under a heading, and a list with more than 25 settings (82 cricket teams, Merge groups) has Find in this list at the top.

- **Settings > Plex shows its sign-in, servers, libraries and Who's watching again.**  They went missing in an earlier settings change, and the page stopped with an error.

- **Watching a My media movie's trailer with the network helper on works again.**

- **No more reminders for midnight replays of your teams' games.**  A listing between midnight and 5 AM that ESPN's schedule doesn't back up is taken for a replay, and a game ESPN has only the day of (no time yet) no longer gets a reminder at midnight.  Reminders already set for those go by themselves.

- **Movies and shows, My media and Plex settings read alike.**  The same headings in the same order (Browsing, Home shelves, Movie and show pages, Playing, Details) and the same names (Order movies by, Arrange home shelves).  Hide spoilers, Still watching? and Count as watched at are one setting each, on all three pages, and Still watching? now works for your provider's shows and My media too.

- **My media's show page looks like Plex's.**  The show's backdrop and logo, its facts and summary, buttons to play the next episode, watch the trailer and mark it watched, then its seasons as posters.  A season opens the same way, with its episodes as wide cards and the focus on the next one to watch.

- **Profiles, and Kids profiles** (discussion #184).  Settings > Profiles > Add a profile gives each person their own Favorites, recent channels, progress in movies and shows, colours and Plex user, with Who's watching at start and the profile in use at the top of the menu.  A Kids profile sees only the channel groups, categories and screens you tick, has no Settings, can't change the lists, and needs the parental PIN to leave.  Nothing changes until you add a profile.

- **Eight new dark themes.**  Settings > Appearance > Theme: Cinema (warm black and gold), Aurora (teal-black and mint), Synthwave (purple and hot pink), Ember (charcoal and orange), Arctic (navy and ice blue), Steel (gunmetal and orange), Crimson (wine and rose red) and Abyss (true black for OLED, with teal).  Their small grey text is easier to read than most other themes'.

- **Big titles no longer cut off the bottom of g, j, p and y.**  Up next, the My media movie and show pages and Movies on now clipped the letters' tails on the title's last line ("Reggie" lost the bottom of its g's).

- **Subtitles inside Plex MKV episodes show again.**  On many web episodes the subtitles sit in the file with nothing pointing at them, so TiviBro reads them from the video as it downloads.  Plex videos skipped that step, so the lines came from a second, slower read that fell behind the picture: each line arrived after it was due, and none showed.

- **Stalker portals that only send HLS start channels faster, and right after a movie.**  When a portal turns down a channel as MPEG-TS, TiviBro now starts that portal's other channels as HLS straight away, instead of asking for MPEG-TS first each time (on a login allowing one stream, that ask alone made the next one "busy").  Just after a movie, a channel waits for the portal to let the movie go instead of trying players that can't work there, which took over a minute (issue #226).

- **More 4K movies play on portals that send movies as HLS.**  When the built-in HLS player can't open a movie, the TV's own player now gets the HLS address, as it can play 4K HLS itself.  Before, it was given the .mp4 address, which these portals refuse (issue #226).

### In alpha 247

- **Plex and My media episodes with dialogue boost no longer run dry every few minutes.**  The built-in player stopped reading once the TV's picture buffer was full and never went on, so about every five minutes the picture stopped and the episode started again from where it was.  It now reads about two minutes ahead and goes on when 30 seconds are left, and the converter waits for it.

- **Dialogue boost stays on for the next episode.**  When an episode's sound check took too long (a Plex server far away, still letting go of the last episode), the next episode played without the boost until it was turned off and on.  The check now waits longer with the boost on, and if it still gets no answer, the sound goes through the converter all the same.

- **The screensaver no longer comes on between episodes.**  At the end of a Plex or My media episode, while the next one loaded, the screensaver came straight on: it counted from the last button press, which was before the whole episode.  It now counts from when something last played.

### In alpha 246

- **The phone app's My media looks like its Plex tab.**  Home, Top 10, Movies, TV shows and Favorites, each with its shelves in rows and a Library of every title, and search.  A movie's page has the backdrop and logo, facts and badges, Play or Resume on the TV, the trailer, Mark watched, its cast, the rest of its collection and More like this; a show's page plays the next episode and lists its seasons and episodes.  Older TVs keep the old tab.

- **The Movies and Shows homes get the Plex tab's backdrop.**  The title you're on is sharp at the top right and softly blurred across the whole screen, cross-fading as you move, as on the Plex tab and My media.

- **Smaller posters on the Movies and Shows homes, and the focused one stands out.**  Settings > Movies and shows > Poster size on the home (or Red on the home): Medium shows a shelf and half the next, Small about two shelves.  The poster you're on now grows twice as much, on every poster shelf, so it's easy to spot from the couch (discussion #184).

- **Move or copy a channel into any group from the TV.**  Hold OK on a channel: **Copy to group…** and the new **Move to group…** list the provider's groups as well as your own, so a channel the provider put in the wrong group goes to the right one without making a new group.  Several at once from Select multiple.

- **Widevine and PlayReady licence servers that wrap the licence.**  A playlist's license_key can now carry Kodi's request and answer parts (for example `URL|headers|R{SSM}|JBlicense`): the challenge is sent the way the server wants it (raw, base64, in JSON) and the licence is taken out of its answer (base64, a JSON field, base64 JSON).  ClearKey channels whose keys are in the playlist also ignore the stream's other protection boxes once playing, which made other webOS players try Widevine part way in.

- **ClearKey key servers are read whatever they answer.**  A channel's key server can answer with the standard key set, the set in base64, a {"kid":"key"} map or kid:key text, and the keys are taken from any of them.  One that turns down the standard request is asked once more the plain way, as some IPTV key servers want.  A ClearKey channel with no key and no key server uses the one its stream names, as Kodi does.  DASH channels also start and carry on through the DASH player itself, which another webOS app found keeps live DASH from sticking after its first seconds.

- **Every header a playlist gives now goes with the stream.**  Headers after a channel's address ("|cookie=...", "|X-Forwarded-For=..."), #EXTHTTP lines and Kodi's stream_headers are sent with the stream, as OTT Navigator and Kodi send them, and with its licence request when the key server is on the same site as the stream (a login or cookie never goes to another company's key server).  A value in quotes ("My Player 1.0") is sent without them.  Before, only the User-Agent, Referer and Origin were, so channels that need a cookie or a CDN token (Jio's among them) were refused.  ClearKey keys are also read in every form playlists write them: a {"kid":"key"} map, a key set in base64, and key ids with dashes.

- **Hold OK on a playback error sends a report.**  When a channel or a movie won't play, Hold OK on its error opens an issue straight from the TV, with the log and the logins and server names taken out, and TiviBro tells you when it's answered.  The first time an alpha starts, a short note says what an alpha is and how to report a problem.

- **Reports from TVs with 1 GB of memory show how full it was.**  On these TVs the network helper notes the TV's free memory and the size of TiviBro's page every so often, and every report (including the one sent after TiviBro closed unexpectedly) has the readings, without turning on Detailed logging.

- **No more tries once the provider refuses your login.**  When the provider answers every request with "refused" (HTTP 401 or 403) and TiviBro has said your login is refused, a channel stops trying straight away instead of every few seconds, which some providers count against the account.

### In alpha 245

- **My media gets the Plex tab's Top 10s.**  A Top 10 tab with each streaming service's chart (FlixPatrol) and the titles you have, the place big on each poster, and Settings > My media > A Top 10 row for each service to put "Top 10 on Netflix" rows on Home.

- **A quick second OK on a live channel no longer pauses by mistake.**  OK opens the quick menu with Pause first, and an OK straight after it paused the channel; another carried straight on from the paused copy, 12 seconds behind live.  A second OK that quick is now ignored.

- **Subtitles stay above the player's panel.**  When the timeline and info panel come up, the subtitles move up above it instead of sitting behind it, and back down when it goes.

- **Subtitles move to the top where on-screen words would be covered.**  A subtitle file that puts a line at the top (most do for signs and on-screen text: {\an8} in SRT, the position in ASS, line: in WebVTT) now has it there instead of at the bottom.

- **My media looks like the Plex tab.**  A movie's page now has the title's logo, when it would end, badges and the TMDB score, round-ended buttons (Resume from, Play from the start, Trailer, Mark watched, Favorites, More), and rows under them: Cast and crew with their photos, the rest of its collection, and More like this from your own library.  Its trailer can play behind the page (Settings > My media > Trailer on a movie's page, without sound or with sound).  The home has the Plex tab's word tabs and blended backdrop, and Continue watching shows wide cards.

- **The Guide button switch says it needs a rooted TV.**  Settings > Remote and buttons > The TV's Guide button opens TiviBro works only on a TV with the Homebrew Channel, and now says so.

- **No bright line along the top of the screensaver.**  Once a minute the screensaver moves a few pixels so nothing burns in, and on the From your Plex look that left a thin strip of the picture uncovered by its shade at the top edge.  The shade now reaches past the edges.

### In alpha 244

- **Blu-ray picture subtitles show.**  Remuxes often carry only the disc's own subtitles (PGS), which are pictures rather than text, and TiviBro couldn't show them.  They now appear in the subtitle menu with the others and are drawn where the disc put them, in its own colours.

- **Even out the volume.**  Settings > Audio and subtitles > Dialogue (and **OK > Dialogue boost** while something plays) has a new switch: a loud advert or explosion is brought down and a quiet scene brought up, so the volume can stay where it is.  With or without dialogue boost and night mode.

- **A new screensaver, with its own Settings page.**  Settings > Appearance > Screensaver now opens a page of looks: the Earth at night turning slowly with its city lights, sunrise over the edge of the Earth, a glass card over slow colour, and a new big clock with the seconds.  **From the space station** plays NASA's footage of the Earth from the International Space Station, and **Northern lights** (over a mountain lake) and **Nebula** are videos too, smooth on any TV: each downloads once (27 MB, 18 MB, 18 MB) when you turn it on.  The page also sets the brightness, how often the look changes, and previews one look on its own.

- **My teams in the screensaver shows each game's sport and glides smoothly.**  Every game has a badge with its sport and league (NBA, NHL, NFL, college and the rest), the card floats over the teams' own colours, and it moves smoothly instead of a step a second.

- **Dolby Vision films cropped narrower than 16:9 lose the bands at the sides.**  A 1.66:1 film kept as 3600x2160 (The Nightmare Before Christmas) still carried the disc's side bars in its Dolby Vision data, and the TV drew a faint band inside each edge.  Such a movie now goes through the converter, the picture copied and the bars cleared, in any Dolby Vision profile and with or without dialogue boost.  Needs the new converter (ffmpeg-7.1-tb8, downloaded once).

- **Plex subtitles picked on a title's page show when it plays.**  From a server away from home the movie took a few seconds to start, and a subtitle file picked before Play was handed over too early and never showed.  It now waits for the movie to play, and tries the server again if it doesn't answer.

- A station's "NFL Football" now shows its game as soon as its description is read, without opening the group again.

### In alpha 243

- **Long words in Settings scroll across** (discussion #36).  A value too long for its button ("A DNS server I type (IPv4, IPv6 or over HTTPS)") and a Settings home tile's long line were cut short with "…"; on the focused one they now scroll, as names do in the lists and the guide.

- **Backups on a USB drive.**  Settings > Backups and restore points > On a USB drive saves a backup locked with your passphrase to the drive (rooted TVs), and lists the ones there to put back.  It's the same file the web editor downloads, so it can go back on another TV or from a computer too.

- **The phone app shows the poster of a movie on a live channel.**  Now on the TV showed the channel's logo; it now has the movie's or show's poster, as the TV's guide does.

- **Spanish subtitles with lost accents read right** (discussion #36).  Some older OpenSubtitles uploads come with a diamond (�) where each accent was.  TiviBro took such a file for another encoding and garbled every other accent too (ó as Ã³).  It's kept as it is now, and in Spanish ¿, ¡ and common words with one spelling (está, qué, año, señor) are put back.

- **The Aurora screensaver says when it's left out** (discussion #36).  It's skipped while Memory-safe playback is on, which TiviBro also turns on by itself after a close, and it looked like the switch did nothing.

- **The last playlist on stays on** (discussion #36).  Turning off the one in use first and then the others left every playlist off, with nothing in use and the switches all off.  The last one on can't be turned off now, and a TV left with all of them off turns the one in use back on.

- **Sports rows change as you pick them.**  Showing, hiding or moving a row with Blue now changes the page behind the menu at once; it waited until the menu closed and ESPN answered, so it looked like nothing happened until Sports was opened again.

- **The game in "NFL Football".**  A guide listing that names only its league (a local station's "NFL Football" or "Live: College Football") now shows which game it is, "NFL Football: Bears at Lions", with the score under it in the details.  From ESPN, only when it can be told for sure: the description naming the teams, the one game on that network then, or the one with a team from the station's city.

- The loading circle stays round in the guide's small picture when the note beside it is long (discussion #36).

### In alpha 242

- **The guide fills in by itself again on very big lists** (#217).  Alpha 241 brought it back, but only once you left fullscreen; now it loads while a channel plays, as before alpha 238, and waits only for a 4K channel.

### In alpha 241

- **The guide is back at startup on very big lists** (#217).  Since alpha 238, a list of over 20,000 channels on a TV short of memory held the public guide while anything played, so with the last channel on at launch the guide stayed empty until loaded by hand.  It now waits only while a channel plays fullscreen or in 4K.
- An error from a channel that had just been changed no longer shows "Cannot read property 'live' of null" (#215).
- **Settings > Appearance > Notifications** gathers every switch for the notes TiviBro shows by itself: guide loading, changes from the phone or web editor, My teams alerts and scores, held notices during movies and the subscription warning.  Each also stays on its own page.
- **Background work in the corner**, new: turns off the corner note while My media scans, details are fetched or a portal's movies load.  In Notifications and on My media.
- Settings moved where they're easier to find: Clock (12 or 24 hours) sits with the other clock settings, My media's Favorites also in lists and Metadata language with its sorting, and Channels has a Special groups heading for Groups in the list, My teams and Event channels.
- The white ring around "ready to install" in Settings > System is no longer cut off at the edges.
- **The guide's "min left" keeps counting.**  A programme's details said the same minutes left until you moved; they now update every minute and when TiviBro comes back to the front.

### In alpha 240

- **No more spring training games in My teams in November.**  ESPN's baseball board out of season lists games months ahead; My teams and the screensaver now show only the week ahead, and a game whose time isn't set yet says Time TBD instead of 12:00am.
- **The screensaver's clock moves without shimmering.**  It drifts a whole pixel at a time now; the date under it flickered as it slid.
- **Long setting notes fit their panel.**  Beside the playing channel, a long note (Buffer profile's) ran out of the bottom; it's set smaller now until it fits.

### In alpha 239

- **USB headphones and speakers on rooted TVs.**  Settings > Audio and subtitles > USB sound output turns on the USB sound output LG built into its TVs but offers on one model only: plug in USB headphones, a headset or a USB speaker and the TV plays through it, in LG's own Sound Out menu, with the volume buttons and lip sync working.  It's the same switch as the [USB Audio](https://github.com/ohmybahgosh/WEBOS-USB-AUDIO) homebrew app (its script 1.0.1, shipped unchanged), and either one keeps it on.
- **Guide and sync notices can be turned off.**  Settings > Guide > Guide loading notices: Always, Only when it fails, or Off.  Settings > Phone app and web editor > Say when changes arrive: the note when changes from the web editor or the phone are made.  Both are in the phone app and the web editor too.
- **Check for updates works when GitHub is limiting requests.**  GitHub answers 60 checks an hour per home network; past that, the check now reads the newest release from tivibro.app instead of failing.
- **◀ from a Plex title's page opens the side menu.**  It only did from the Plex tab, so after a movie ended on its page you had to go back first.

### In alpha 238

- **Your teams' scores stay off movies, shows and Plex.**  The score corner shows only over live channels, never over a movie, a show, Plex, My media, a recording or catch-up.  A close-game alert isn't asked then, and a final score waits until it ends.
- **Big playlists close TiviBro less often on TVs short of memory.**  With over 20,000 channels, the public guide now waits while something plays and while the network helper is stuck, instead of being read on top of the video or in the app's own memory, and it reads at most six country files (issues #209 to #212).

### In alpha 237

- **DTS and TrueHD at full quality on rooted TVs.**  Settings > Audio and subtitles > Decode DTS and TrueHD on the TV puts back the decoders LG left out, on firmware it has been checked on, so DTS, DTS-HD MA and TrueHD play as they are instead of being converted.  It is the DTS Restore Plus project's work (josippapez), which TiviBro downloads and turns on, so there is no second app: big thanks to them.
- **Converter update (tb7).**  Apple Lossless sound converts to Dolby Digital, and the converter reads MPEG and DVD files, Windows Media, Ogg and WAV.  Seek previews and Multiview work for VC-1, VP8, VP9, MPEG-1 and DivX 3 video too.
- **My media finds older video files.**  MPEG and DVD files (.mpg, .vob), Windows Media (.wmv), Flash (.flv), 3GP, AVCHD (.mts), Ogg video and DivX files show up in My media now, as they play on LG's own player.
- **The screensaver can just dim the screen.**  Settings > Appearance > Screensaver > What it shows > Just dim the screen: no clock or pictures, only a dark veil, as before the screensaver came in (discussion #184).  On a TV that won't turn its screen off, Turn the screen off instead now dims it rather than show the clock.
- **College games all show up in My teams and Sports.**  Only ranked and featured college football games were read for today, so an unranked team's game was missing; now every FBS football and Division I basketball game is.
- **Live pause rewinds with the Player set to the TV's own.**  The pause buffer played on the TV's player, which can't move inside it, so ◀ only said nothing was kept yet (issue #180).  The buffer now always plays on TiviBro's HLS player.

### In alpha 236

- **The remote's Guide button can open TiviBro.**  On a rooted TV, Settings > Remote and buttons > The TV's Guide button opens TiviBro: the Guide button then opens TiviBro's guide from anywhere, also after the TV restarts.
- **More protected DASH channels play.**  Some channels (Jio's, issue #202) want back what their server handed out with the manifest: a cookie, or a CDN token in the link.  TiviBro's helper now keeps both and sends them with the channel's video pieces, as other players do.
- **Turning the screen off says when it can't.**  It needs a rooted TV; the setting says so, and on a TV that refuses, TiviBro says so once instead of quietly showing the screensaver.

### In alpha 235

- **Follow cricket sides and Formula 1.**  The national sides (men's and women's) and the big T20 leagues' teams can be followed like any team: their matches go to My teams, with reminders, the score corner and alerts.  Following Formula 1 puts its sessions in My teams; Settings > Sports > Formula 1 sessions picks which (the race, qualifying and sprints too, or every session).
- **Formula 1 race weekends in Sports.**  Each session (practices, qualifying, sprint, race) is its own card with its time and the first three once it has run; a session's page shows the whole weekend and the drivers' championship, and your guide is searched for the session.
- **The screensaver can turn the screen off instead.**  Settings > Appearance > Screensaver > Turn the screen off instead: with nothing playing, the screen goes off as the TV's own Screen off does, and any button brings it back.
- **Pick the USB drive's partition to record to.**  On a drive with two or more partitions, Settings > Recording > USB drive chooses which one recordings and live pause use, instead of always the first.
- **A playlist of only movies and shows can be added.**  It was turned down for having no channels; its films and series now go to Movies and Shows.
- **4K movies from a far Plex server keep playing.**  The TV's own player read only a few seconds ahead of a big file from a server away from home, ran dry and reconnected over and over.  Once it runs dry, the movie goes through TiviBro's helper, which reads ahead (picture and sound untouched), and so does that server's next title.
- **ClearKey channels play when the stream names Widevine.**  Many protected live channels name only Widevine and PlayReady while their playlist gives a ClearKey licence, so the TV picked Widevine and said "No license server URL specified".  The playlist's ClearKey is used now.
- **Cricket matches find your channels.**  Holding OK on a live match said it wasn't on any of your channels, because ESPN names no broadcaster for cricket.  TiviBro now looks in your guide for the match (both sides named, a channel named after it, or a cricket programme on a cricket channel at that time).
- **Dialogue boost keeps the picture on Dolby Vision movies.**  Turning on dialogue boost or night mode on a Dolby Vision movie (a Plex one, say) left the screen black with the sound playing.  The picture now stays, in Dolby Vision, to the last second of the credits.
- **The screensaver stays away while anything plays.**  It could come on over a movie or channel playing in the guide's preview or picture-in-picture.  Now it waits for nothing to be playing, or for a paused video.
- **Converted sound comes back after TiviBro restarts.**  Opening the same channel again after TiviBro closed could leave its sound unconverted (HTTP 416); a new conversion starts instead.
- **A Plex movie isn't marked watched by something else.**  When another movie or a channel started without the Plex one being stopped first, its place was still sent to Plex as the Plex movie's, and could mark it watched.
- **No game reminders for shows about the sport.**  A baseball season review whose description named two teams was taken for a game of a team you follow, out of season.  A game found only by its description now needs a title like "MLB Baseball" or "College Football".

### In alpha 234

- **Cricket in Sports.**  Internationals (Tests, ODIs and T20Is, men's and women's) and the big T20 leagues, with scores as cricket writes them and how each match stands.  On at first for TVs set to a cricket country; elsewhere Blue in Sports adds it.  In the phone app too.
- **Age ratings.**  PG-13, TV-MA, 12 or 16 next to the year in a movie's or show's details: the provider's when it gives one, else TMDB's for your region.
- **The channels before and after while zapping.**  CH + and CH − show the channel before and after the one you're on, with what's on, on the right.  Settings > Playback can turn it off.
- **Leave out sound notes.**  Settings > Audio and subtitles: [door slams], (music) and speakers' names in capitals leave the subtitles.
- **Switch movie and show categories on or off in one list.**  Settings > Movies and shows > Movie categories and Show categories, with Show all and Hide all, so it's quick on the phone or in the web editor.
- **Easier to read button hints.**  The hints along the bottom are brighter and bolder, and bigger with Large text.
- **Back from a Plex movie, its page says where you stopped.**  The page still offered Resume from the time it had when it opened.  Now Resume from, Mark watched and the end time follow what you just watched.
- **No guide chip over what you're watching.**  The Loading guide chip showed over a movie playing full screen (a Plex title, say).  It now waits until you leave full screen, like TiviBro's other background notes.

### In alpha 233

- **The screensaver's games as scoreboard cards.**  Each game with both teams' logos, the score or start time and the clock, LIVE in red while it's on; bigger, steadier text that no longer flickers.  **Family-friendly pictures only** (on) keeps titles rated R, NC-17 or TV-MA out of the From your Plex look.
- **A bouncing logo for the screensaver.**  The TiviBro V glides from wall to wall like the old DVD screensaver, a new colour each time it hits one.  Turn it on or off in Settings > Appearance > Screensaver.
- **Team logos made for dark screens.**  Some teams' logos had black lettering (Ohio State's) that vanished on TiviBro's dark cards and in the screensaver.
- **The Sports widget keeps up with live games.**  Android held back its minute-by-minute refresh for an app that isn't opened often, so scores only moved with the refresh button.  It now refreshes every minute while a game is live, and catches up when the app opens.
- **The help panel no longer covers what's playing.**  In Settings with a channel in the corner, a long programme name pushed its last lines under the help panel.  The panel now starts below them.
- **Clearer Plex Top 10 settings.**  Streaming Top 10s you have is one row mixing every service; A Top 10 row for each service gives each one you pick its own row.

### In alpha 232

- **A screensaver made for OLED TVs.**  After a while with no button pressed (5 minutes unless you choose), or over a paused video, the screen goes almost black with a slow, dim clock, dark drifting colours, a picture from your Plex or your teams' scores, in turn.  Nothing stays in one place.  Settings > Appearance > Screensaver turns each look on or off, sets the wait and has a preview.  An hour in, the TV's own screensaver takes over.
- **A movie's trailer behind its page.**  Settings > Plex > Trailer on a movie's page: two seconds after a movie's page opens, its trailer from your Plex server plays behind the whole page, without sound or with it.  Press ▲ to watch it full screen with sound (OK pauses, ◀ ▶ skip 10 seconds, Back returns to the page).  Off unless you turn it on; not on TVs with 1 GB of memory.
- **Plex keeps up by itself.**  While the Plex tab shows, new titles and watched marks from other apps appear within a minute, without moving you.  A Plex title that keeps stopping to load offers a lower quality.
- **Plex theme music and Hide spoilers.**  A show's theme plays quietly on its pages (Settings > Plex > Theme music, on).  Hide spoilers (off) shows the show's picture and no story for episodes you haven't watched, on the TV and the phone.
- **Shuffle and Play all for Plex.**  A show's or a season's page has Shuffle, and a collection or a playlist has Play all and Shuffle (hold OK on it, or Red inside it).  The titles play one after another with Up next.
- **After a Plex title ends, its page comes back.**  A movie or a show's last episode ended on the Plex tab you came from, which could be an empty Search.  Now its page shows again (the show's, for an episode), as in Plex, and an empty Search opens on Home.
- **Plex from a server away from home starts smoothly.**  A movie played as it is from a Plex server outside your home could run dry a few seconds in, when the server can barely send it as fast as it plays.  It now starts once 8 seconds are ready, as titles the server converts do.
- **Open what's playing from the phone.**  Now on the TV shows a bigger poster, and tapping a Plex title opens its page in the phone's Plex tab.

### In alpha 231

- **Skip intro no longer stays on movies.**  A movie whose first chapter was called something like "Opening Credits/Accident" offered Skip intro for its first minutes, and the button never went away.  Plex movies no longer offer it, a chapter counts as an intro only when that's all its name says, and the button now fades after 6 seconds (it comes back with the controls).
- **The phone shows what's playing on the TV.**  Now on the TV, on the phone's home screen and on the TV's page, shows the movie or episode's poster, Plex titles included.
- **Plex in the phone app, as on the TV.**  The Plex tab is laid out like the TV's: Home, Top 10 and each library with its views (Recommended, Library, Collections, Categories, Playlists), in the same rows.  Tap a title for its page: backdrop and title logo, facts, badges and scores, the summary, Play or Resume on the TV, the trailer (on the TV, or on YouTube), Mark watched, then Cast and crew (tap someone for their titles), Seasons and Episodes, Extras and More like this.  Plex also has its own shortcut on the phone's home screen, and its settings sit next to My media.
- **Subtitles stay with Dialogue boost on.**  Turning on dialogue boost or night mode while a movie with subtitles played stopped the subtitles for a minute, and then they ran up to a few seconds ahead of the voices.  The lines read before carry on at once, and the subtitles and the timeline now follow where the converted picture really starts.
- **A stuck network helper no longer closes TiviBro on 1 GB TVs with big lists.**  When the helper wasn't running, TiviBro read the whole provider guide in its own memory instead, and a TV with 57,000 channels closed it a minute after starting (issue #197).  The guide it has now stays on screen and is read again once the helper is back.
- **No more closing a minute after every start on some webOS 6 TVs.**  When TiviBro closed soon after starting while a channel played, the next start loads the guide and the channel logos first and starts the last channel about 50 seconds in, so they never fill the TV's memory together (issues #194, #195).  A channel you pick meanwhile plays at once.

### In alpha 230

- **Settings the TV cleared can come back.**  Some installs over an existing TiviBro make the TV throw away its saved data, so TiviBro opened on the set-up screen with the playlist and every change gone (issue #196).  TiviBro now keeps a copy of its settings, playlists and channel edits on the TV's storage, where an install doesn't reach, and offers to put everything back when that happens.  For a TV that lost them before this update: an Xtream Codes playlist TiviBro still has on the TV is offered back with its login, then its channel edits from its restore points.
- **Four more languages: Arabic, Hindi, Croatian and Ukrainian.**  On the TV, the phone app, the web editor and tivibro.app.  Arabic text reads right to left; the TV's layout stays as it is.

### In alpha 229

- **First Plex release: it will have bugs, please report them.**  If anything about Plex goes wrong, send it from the Plex tab with Report a problem (in the menu): it's filed under Plex with what's needed to look into it.
- **Plex, in its own tab.**  Sign in with a code at plex.tv/link in Settings > Plex, and your Plex server gets its own tab: Home with Continue watching, your Watchlist and your Plex home rows, each library with Recommended, Library, Collections, Categories and Playlists, sorting, filters and search.  Nothing is scanned; posters, watched marks and where you stopped come from your server and go back to it.
- **Plex titles play at full quality.**  A file the TV can play plays as it is; the server converts the rest, within the quality you set for home and away.  Resume, versions, audio and subtitle tracks, the trailer, Skip intro and Skip credits from Plex's markers, Plex's seek previews and chapters, Up next and Still watching? all come along.
- **Streaming Top 10s for Plex.**  A row of the titles your Plex has that are on yesterday's streaming Top 10s, with "#3 on Netflix" under each, and a Top 10 tab with every service on one page: each one's top movies and shows that your Plex has, in the chart's order.
- **Plex's tabs as words.**  The Plex tab's navigation is words instead of two rows of pills, as on Plex's TV app: the open tab underlined, and under it a library's views (Recommended, Library, Collections, Categories, Playlists), smaller.
- **Plex title pages, as Plex lays them out.**  A movie or show opens its own page: Cast and crew (OK on a person shows their titles), Seasons and Episodes, Extras, the collections it's in and More like this, with the art dimming as you scroll down.  Hold OK on a title in a row for its options, and Back returns to the page you came from.
- **Plex browsing is smoother.**  The focus ring glides from poster to poster and rows slide, both on the TV's graphics chip; only the rows near the focus are drawn; backdrops cross-fade and are fetched ahead for the titles beside the focus.  Title logos show at once, posters and backdrops are kept on the TV so they come straight back after a restart, and the top of the Plex tab shows the first title while you're on the tabs.
- **Titles the Plex server converts no longer stutter at the start.**  The player waits for 8 seconds of the converted video before it plays (also when resuming part way in), refills to 12 seconds if it runs dry, and gives a slow server longer before starting again, as Plex's own apps do.
- **Plex options while watching.**  The player's Options menu opens on a Plex tab: Quality, Audio, Subtitles, Playback info, Next and Previous episode, and Mark watched.  Quality shows Original (with the file's own rate) and the qualities below it, from 4K down to 0.7 Mbps, each with a few plain words on how it looks and what internet it needs.  Subtitles has Plex's own subtitle search: pick a language and a result, and the server fetches it and turns it on.
- **Plex subtitles show when picked.**  A subtitle inside the file, or one fetched by Plex's search, turns on in the player at once without starting the title again, and the one picked in Plex comes on by itself when a title starts.  Back from the search results returns to the languages, then to Subtitles, then to Options.
- **Plex's Playback info shows how the server converts.**  Whether the picture and the sound are converted or sent as they are, by the graphics chip or the processor, and whether the server keeps up.  A Dolby Vision or HDR movie converted to a lower quality says it plays without HDR, and that Quality > Original keeps it.  The title logo shows over the timeline while watching.
- **Back in the player's Options goes back a step.**  Back in Audio, Subtitles, Quality and the other lists returns to Options instead of closing everything.  ▲ from the chapter strip goes back to the timeline, and Back puts the buffer meter away first; the meter no longer stays on screen after leaving a movie.
- **Report a problem knows Plex.**  A report sent from the Plex tab, or while a Plex title plays, is filed under Plex, with how Plex is set up and how the last title played (as it is, or converted and why), never a server's name, address or sign-in.
- **The side menu reaches the screen's edge.**  On a TV whose picture position moves the app a little, a sliver of the backdrop no longer shows beside the menu or past the right edge of a title's page.
- **Plex in the phone app.**  A Plex tab to browse and search your libraries and resume on the TV.
- **Stalker channels that switch to HLS keep playing.**  A channel the portal sends as HLS could, after a dropout, be retried the wrong way for as long as it stayed on, until another channel was picked (#193).  It now goes straight back to HLS.  The helper also no longer restarts itself when a movie's details were asked for before its list.
- **More DASH playlists play.**  ClearKey keys written in base64, and Kodi 21's newer licence lines (drm_legacy and drm), are now read, and the playlist's licence is tried first when a stream also lists Widevine or PlayReady (#185, #187).

### In alpha 228

- **Safer pairing links and widgets in the phone app.**  A pairing link opened from outside the app now asks first, and is refused if it points outside your home network.  Other apps on the phone can no longer press the Remote widget's buttons or the Sports widget's.
- **The helper refuses tricky names.**  The TiviBro helper now turns away requests whose names could reach inside its own code, rather than looking them up.
- **Streaming Top 10s in My media.**  A new shelf on My media's home shows the titles you have that are on this week's streaming Top 10s in your region, best place first, with "#3 on Netflix" under each poster.
- **The Sports widget's game cards, fixed for good.**  Opening a game other than the top one showed another game's logos, and the widget's title could stay on a game after going back.  On Android 12 and newer the widget now hands the home screen its whole list each time, logos included, so each game shows its own, and the whole card lives in the list, starting with **All my teams**, while the title stays My teams.
- **No player names when a movie reconnects.**  A My media movie that stalls says it's reconnecting, not which MPEG-TS or HLS player it's trying like a live channel.

### In alpha 227

- **Dolby Vision stays on with dialogue boost.**  Turning on dialogue boost or night mode for a Dolby Vision movie switched its picture to plain HDR.  It now stays in Dolby Vision.
- **Scores and times on the phone app's home.**  Now on the TV shows the programme's start and end times, and the score when it's a game of one of your teams (with the Sports widget added).
- **Smaller pop-ups for reminders and alerts on the TV.**  A reminder, a close game, a game ready to watch or a channel slow to start now shows as a small card in the bottom corner over the picture, not a panel down a third of the screen.
- **Tap a game in the Sports widget for more.**  Its own card shows the score by period, scoring plays, the last play and win chance, leaders, standings and highlights, with **Watch on TV** for each channel your TV has it on.  **All my teams** at the top, or the back arrow, returns to your games.
- **A live, coloured log in the phone app.**  Settings > TiviBro log now follows along as TiviBro writes it, with no need to refresh, and stays at the newest line unless you scroll up.  Errors are red, warnings amber, and each part of TiviBro has its own colour.
- **Clearer Settings in the phone app.**  Playback, Guide, Audio and subtitles and Sports are big cards at the top that say what each is set to now.  Search results are grouped by section and show each setting's value.  Long pages have chips that jump to each part, and picking a value opens a list from the bottom of the screen with big rows.
- **Bigger tabs in the phone app.**  Remote, Channels, Guide and the rest are now rounded buttons with icons, easier to tap than the thin tabs they replace.
- **A new home screen in the phone app.**  One TV at a time, with a power button, what's on the TV now, a big Remote next to Guide, the other shortcuts, and the reminders coming up.  With several TVs, swipe between them or tap the TV's name for a list of them all.
- **No stuck time at the top of the Sports widget.**  The time it last read the scores stayed in its corner and looked like a clock that had stopped.  It now shows only when the scores are over 20 minutes old, as "Updated 1:39 PM".
- **The Sports widget puts live games in the spotlight.**  A live game now fills the top of the widget in both teams' colours, with big logos, the score, the clock, where the ball is, and **Watch on TV** with the channel.  With nothing live, the next game does.  Live scores come in every minute, using a tiny fraction of the data they used to.
- **A Remote widget laid out like a real remote.**  The arrows sit on a ring round OK, volume and channel are up-and-down rockers, and Home, the menu, the guide, rewind and fast forward are there.  Its layout follows its size, so the buttons grow with it: a strip with just the essentials, a wide one, a tall one, and the full page with a number pad.

### In alpha 226

- **The Remote widget loads.**  In alpha 225 it showed "Can't load widget" on the home screen.

### In alpha 225

- **Reminders as notifications on the phone.**  A minute before a reminder starts, the Android app shows a notification with **Watch on TV**, which turns the TV on when it can and plays the programme there, trying the next channel showing it if one doesn't start.  It works wherever the phone is, and keeps in step with the TV in the background, even with TiviBro closed.  Reminders > **Also on this phone** turns it off.
- **A Sports widget for your phone's home screen.**  **TiviBro Sports** shows your teams' games, live ones first with their score, then what's next and today's results.  It stretches from a strip to the whole page, keeps itself current from ESPN even with the TV off, and plays a game on the TV when you tap it.
- **A Remote widget too.**  **TiviBro Remote** puts the arrows, OK, Back, play and pause, volume, channels and the colour buttons on your phone's home screen, with a power button that turns the TV on (and opens TiviBro) or off.

### In alpha 224

- **Top 10s from the streaming services.**  The Movies and Shows homes get a **Top 10 on Netflix** shelf: your provider's titles that were in Netflix's Top 10 in your region yesterday, in its order, with their place on the poster.  Red > **Add a Top 10…** adds Prime Video, Disney+, Max, Apple TV, Hulu, Paramount+, Peacock or JioHotstar.  The charts come from FlixPatrol; no token needed.
- **A game on several channels tries the next one by itself.**  A game from a launcher or the TiviBro link, a reminder, or Watch in Sports plays the first channel showing it, and when that one fails or hasn't started in 12 seconds, the next one is tried, Favorites first, with a message saying so.  While it plays, Options (Channel) has **Same game on another channel…** to switch by hand.
- **Event channels say when an event will be over.**  The time after an event that hasn't ended yet read "Ended 9:00am" before 9am.  It now says "Over at 9:00am", and its box in the guide reads "from 9:00am" instead of a range that ran backwards.
- **Long names fit in Settings and the menu.**  A part's name in the list on the left of Settings wraps onto a second line instead of being cut off, and the menu bar is a little wider when open, so "Report a problem" fits in every language.
- **Language names in the phone app and web editor.**  English showed as "Inglés" (in the TV's language) in Settings > Language on the phone and in the web editor.  They now read as they do on the TV.
- **A language you hide leaves the folders.**  With Categories by language on, Hide this language hid the categories but left the language's empty folder in the list (issue #173).  The folder now goes, and each folder counts only the categories it shows.
- **Streaming services and genres as Movies and Shows shelves.**  Red on the home: **Add a streaming service…** lists the services in your TV's region, and one becomes a shelf of your provider's titles TMDB says it has ("On Netflix").  **Arrange shelves > Add a genre…** does the same for a genre.  Needs a TMDB token.
- **The category under each poster, if you like.**  Settings > Movies and shows > **Category under each poster**: on shelves that mix categories, such as Recently added, each poster says which category it's in.  Off at first.
- **Remove or clear recent searches.**  Red (or Hold OK) on a past search in Search offers Remove from recent searches and Clear recent searches.

### In alpha 223

- **Channels no longer cut out when you change channel a lot with the rewind buffer on.**  With most providers, the rewind buffer kept the channel you left streaming for minutes, read by nobody.  A few channel changes went over the account's connection limit, and the provider kept cutting off the channel you were watching.
- **Menus open as a panel down the right, with tabs.**  Every menu now slides in from the right so the picture stays in view.  The player's Options (Red) is split into tabs, Sound and picture, Channel, Organize and Guide, so it's no longer one long list; ◀ ▶ change tabs.  It opens on Sound and picture, with Dialogue boost on top.
- **A cleaner Up next screen.**  The episode's own name now reads big, with its number in a small chip next to the running time, when it first aired and when it would end.  An episode with no name of its own (only the file's S01E10) shows "Episode 10" instead of the number twice, and the words stay readable over bright pictures.
- **Dialogue boost in the quick menu.**  OK while watching shows Dialogue boost next to Audio, with what it's set to.  It can be moved or hidden in Settings > Remote and buttons > Quick menu buttons.
- **Subtitles show at once in My media episodes played through the audio converter.**  With dialogue boost on, an episode from a share whose subtitles are inside the file could take minutes to show them, and the TV was sluggish meanwhile.  The helper now reads the lines from the file as it streams by, as it already did for your provider's movies.
- **The audio converter no longer races ahead.**  It converted a whole episode at up to 8 times its speed, keeping the TV busy for minutes.  It now stays about 30 seconds ahead, at twice the pace.
- **Still happening works again on a report the developer fixed in a newer version.**  Pressing it did nothing; it now offers the update first, then sends the follow-up.
- **Audio sync and the sleep timer in Options speak your language.**  Their short notes under the name were still in English in some languages.

### In alpha 222

- **The full provider guide no longer swamps TVs with 1 GB.**  With a big playlist and the provider's full XMLTV guide, the network helper kept over 400 MB after reading the guide, and peaked near 900 MB while reading it.  On a 1 GB TV that froze the helper until the TV restarted.  It now peaks under 200 MB and settles near 115 MB on a 57,000-channel list (issue #178).
- **A stuck network helper is explained on screen.**  On some 1 GB TVs the helper can get stuck until the TV restarts.  After three tries TiviBro now says so once: channels still play without it, and restarting the TV frees it (issue #178).
- **Better reports when the helper freezes right after it starts.**  For its first minutes it now notes what it's doing every 2 seconds and whenever it logs something, so the next report names the job it froze in (issue #178).
- **The open language folder's name stays in sight.**  With Categories by language on, the heading above the categories shows the language whose folder is open, so you always know where you are while scrolling (issue #173).
- **No false error report on older TVs when a channel can't play.**  webOS 4 to 6 reported "Cannot read property 'emit' of null" while TiviBro tried a channel another way; it was harmless and is now only noted in the log (issue #181).

### In alpha 221

- **Dialogue boost and night mode, free.**  Voices clearer over music and effects (Off, Low, High), and night mode for loud scenes when the volume is low.  Both are off until you turn them on, in the player's menu (OK > Dialogue boost) or Settings > Audio and subtitles.  While on, the sound goes through the audio converter, so a channel takes a second or two longer to start.  Plex has this with Plex Pass.
- **Remove from Continue watching.**  Movies and Shows from your provider: Hold OK (or Red) on a title in Continue watching now offers Remove from Continue watching, and Mark unwatched also works on a title you're part-way through (it starts from the beginning next time).  My media: a show's Continue watching card offers it too, without marking anything watched.
- **Hide a whole language.**  With Categories by language on, Red (or hold OK) on a language folder now offers Hide this language, which hides every category in it.  Show hidden categories brings them back (issue #173).
- **Phone app changes made while TiviBro was away are kept in order.**  Settings changed from the phone while TiviBro wasn't on the TV could come back older after the network helper restarted.  Now the newest change is always the one kept.

### In alpha 220

- **Updates and backups checked for anything lost.**  Every release is now tested against saves and backups from older versions, so updating or restoring keeps your playlists, Favorites, watched marks, reminders and settings.
- **Turning off the playlist in use keeps you where you went.**  When the next playlist takes over as you leave Settings, you stay on the screen you went to (Search, Movies, the guide) instead of being sent to the channel list.

### In alpha 219

- **Rewind buffer on a WebDAV share works.**  With a WebDAV share as the recording place, the rewind buffer failed at once and no live channel played (issue #180).  Its folder on the share is now made first.  And if the buffer ever fails, the channel plays straight from the provider and the buffer rests for 10 minutes, instead of trying again and again.
- **Croatian, Serbian and Bosnian subtitles read right.**  Older OpenSubtitles files in the Central European code page no longer show æ for ć and è for č, whether the file arrives in that code page or already converted wrongly to UTF-8.  Serbian in Latin letters is read the same way.
- **Language folders on more portals.**  Categories by language now finds the language anywhere in a category's name ("BOLLYWOOD HINDI", "AMAZON PRIME TAMIL"), and works with categories ordered by name too.  On a Stalker portal, Shows no longer fills with the movie categories after the portal is slow to answer once (issue #173).
- **Up next shows whole again.**  After a long menu, Up next could open as a dark screen with only its heading and a strip of the show's page at the top, then play the next episode by itself.  It also no longer lets the show's page show through while it fades in, and its episode picture is loaded at 1280 pixels instead of 500, so it's sharp full screen.
- **No reminder for an event channel's "Next:" block.**  A pay-per-view or sports pass channel that fills the hours before a game with "NHL 9 - Next: Wed 7:30 PM" no longer sets a My teams reminder at midnight, and one already set is dropped.  A listing longer than 8 hours is never taken for a game.

### In alpha 218

- **Movies and Shows by language folder** (issue #173).  Settings > Movies and shows > **Categories by language** (off unless you turn it on): when your provider's category names say the language, Movies and Shows open on a folder per language (Hindi, Tamil, English...), each with its categories.  Back leaves a folder.  Nothing more is loaded, so TVs with little memory handle it too.
- **TheTVDB credited where its details show.**  On the phone app too (a tap opens thetvdb.com).  My media, movie pages, your provider's Movies and Shows, About this show, Movies on now and Recordings say "Metadata provided by TheTVDB · thetvdb.com" under details that came from TheTVDB, as its terms ask.
- **Phone app links from tivibro.app open the app.**  The site now serves the link check file Android and Google Play look for.
- **tivibro.app in ten languages.**  The website, its install guide, comparisons and video pages now come in German, Spanish, French, Italian, Dutch, Polish, Portuguese, Russian and Turkish too, with a flag menu at the top and search engines told about each version.
- **Settings say where details come from.**  Settings > Movies and shows: **Movie details in the guide** and **Series details in the guide** (were "from TMDB") work with TheTVDB too, and My media's Fetch missing details no longer says TMDB.
- **Homebrew Channel 0.8.0.**  Checked against the new Homebrew Channel: updates from the TV, USB recording and reminders use only calls it keeps as they were, so TiviBro works with 0.8.0 (and 0.7).
- **A new stats page.**  tivibro.app/stats has a new look and more in it: TVs per day with a 7-day average, versions in use over time, how fast TVs update after a release, webOS versions and countries, the website's visitors from Google Analytics (top pages, sources, countries, install steps copied), and GitHub.  Days are in Eastern time.  The daily count now also notes the country it came from, to see which languages to add next; Settings > Updates and the privacy page say so.

### In alpha 217

- **Choose where details come from, like Plex's agents.**  Settings > Movies and shows > Where details come from: for movies and for shows on their own, TMDB with your token else TheTVDB (as before), TheTVDB always, or TMDB only.  The guide and My media move to the new choice on their own.  The phone app and the web editor have it too.
- **Reports from a helper that froze for good.**  The helper now notes what it is doing every few seconds.  If webOS had to stop it (or the TV lost power), the next start logs its last notes, so the next problem report shows what held it up.

### In alpha 216

- **Everything without a TMDB token.**  Movies and shows now get posters, backdrops, logo art, summaries, cast, trailers and skip times from TheTVDB for everyone, through TiviBro's own service: no token, no account.  In the guide (series and Movies on now), Movies and Shows, My media (matched on its own) and Up next.  A TMDB token still comes first: add one later and what was matched on TheTVDB moves to TMDB on its own.  Settings > Movies and shows > Details from TheTVDB.  Metadata provided by TheTVDB.
- **Update first, then Still happening** (issue #91).  When the developer's reply says a problem was fixed in a newer TiviBro, Still happening now offers the update first, and the report service asks a TV on an older version to update before sending.
- **Up next without the flash.**  Before Up next appeared, and again between Play and the next episode starting, the show's page flashed by for a moment.  The screen now stays dark through both, for My media's shows and collections and your provider's series.
- **No dimming after an episode.**  With Burn-in protection on, an episode watched to the end without a key press could dim the screen as it ended, and the dim stayed over the next episode for up to a minute and a half.  Watching now counts as use, and the dim never covers fullscreen video.
- **"Fetch details" questions translated.**  In My media, the "Fetch movie details" and "Fetch show details" questions were always in English.

### In alpha 215

- **Switch several playlists on or off, then act** (discussion #36).  Under Playlists and accounts > Playlists on or off, a switch is saved at once, and the channel lists change when you leave the page, not at each press.  Turning off the playlist in use moves to the next one only when you leave Settings, so you aren't taken to the channel list partway through.
- **Settings home: the other sections as cards.**  Everything else under the tiles is now small cards with an icon each, instead of pills that looked like tags.
- **Up next after skipping to the end of an episode.**  An episode skipped through to its credits isn't marked watched, and so it went back to the season page with no Up next, and the arrows did nothing there.  Up next now comes either way, and the season page answers the remote.
- **The public guide is read again once after updating**, so a guide kept from epg.pw with times 8 hours off is replaced right away rather than within the day.

### In alpha 214

- **A big portal's categories sorted out** (issue #173).  A portal lists every category under both Movies and Shows; ones whose name says they're the other kind ("WEB SERIES" in Movies) now go to the end, under Probably shows or Probably movies, until you open one.  Categories are also grouped under each language when their names say it (Hindi, Tamil, English...).
- **A public guide with wrong times is left out.**  epg.pw's US guide lists every programme 8 hours late (the morning news at noon).  TiviBro now checks titles that say their own time ("News at 4:30am") against when they're listed, and a public guide that's hours off is left out, so the next one fills those channels.
- **Lighter on 1 GB TVs.**  The copy of Settings kept for the phone app (alpha 211) no longer builds the set-up tour's pages, which went through the whole channel list several times a minute after the start.
- **Problem reports say what held the network helper up**, when its own work keeps it from answering for seconds or more (issue #172).

### In alpha 213

- **No more freezing at the start on a busy TV.**  On a 1 GB TV with a huge playlist, the network helper could be busy for minutes, and TiviBro started it again: the next start froze while webOS dealt with the old one, and webOS closed TiviBro (issue #172).  A helper that is busy (it takes the connection but hasn't answered yet) is now waited for, never started again, and TiviBro opens without it meanwhile.
- **A big portal's movies and shows stay read.**  On a Stalker portal browsed by category, the categories you had opened were read all over again after a day (often right after an update, issue #173).  The copy on the TV now lasts a week: past a day its categories and newest titles are read again in the background, and what you opened stays.
- **Movies and Shows open on the category you were on**, not the first one.

### In alpha 212

- **Italian, Dutch, Polish and Turkish.**  TiviBro, the web editor and the phone app now come in Italian, Dutch, Polish and Turkish too, picked from the TV's language or in Settings > Language.
- **More of TiviBro in every language.**  Some hints along the bottom of the screen (OK or ▶ its channels, Hold OK group options) and a few lines (the Settings home's "8 teams", "1 reminder", Audio sync's "Sound 40 ms later") stayed in English in every language: they're translated now.
- **Less memory for languages.**  The TV now loads only the language it shows (and one a phone or the web editor asks in), not all of them at start: a few megabytes less on every TV.

### In alpha 211

- **Phone Settings while TiviBro is away.**  The phone app's Settings works while TiviBro is behind another app: it shows the TV's last copy of Settings, and switches and choices changed there are made when TiviBro is back on screen.  Buttons still need TiviBro on the TV's screen.

### In alpha 210

- The network helper reads a provider's channel, movie and show lists as they arrive, a title at a time, instead of the whole answer at once: far less memory on a TV with a big playlist, and it keeps answering TiviBro while it reads (issue #166).
- Problem reports from a TV that closed TiviBro show what it was doing up to the end: the log on the TV was saved only once things went quiet, so a busy start that ended in a crash left a log that stopped in its first second.

### In alpha 209

- A 1 GB TV with two or more playlists on no longer closes TiviBro 15 to 30 seconds after it starts (issues #169, #170): the playlists together count toward the careful start for big lists, which loads the guide and channel logos a little later.
- A 4K channel whose connection drops no longer takes TiviBro down with it on some TVs (issue #168): the player reconnects a moment after the drop instead of from inside it.
- Problem reports keep more out of the public issue: a login or token in a link's path, a stream piece's md5, and the names of adult channels.

### In alpha 208

- **Exclude unmatched movies.**  Unmatched movies (Settings > My media > the library, the web editor and the phone app) now offer Exclude beside Fix match, for a sample or a clip you don't want in My media.  Rescans keep them out; Excluded movies brings one back.
- **Skip intro and Skip credits, by button or automatically.**  Settings > Playback > Skip intro and Skip credits: Show a button, Skip automatically or Off, each on its own.  Skip credits brings up Up next with its countdown, or jumps to a scene after the credits.
- **Skip times without chapters.**  A movie or episode whose file has no chapters now gets its intro, recap and credits from TheIntroDB and IntroDB, two free community databases.  Settings > Playback > Skip times from online databases, on the TV, the phone and the web editor.
- Settings' first page with the corner picture showing: the last line of sections is no longer cut off.  The page is a little tighter there, and it scrolls to keep the one you're on in view.
- Trakt stays signed in when its sign-in is renewed: two renewals at once (right after TiviBro starts, say) used the same one-time key, Trakt refused the second, and TiviBro signed out.

### In alpha 207

- **German.**  TiviBro in German on the TV, in the web editor and in the phone app, picked from the TV's, the browser's or the phone's language, or in Settings > Language.
- **A warning before your subscription ends.**  The TV says so 3 days before a playlist's subscription ends, and once it has ended, at most once a day.  Settings > Playlists and accounts > Warn before a subscription ends picks 1, 3, 7 or 14 days, or Off.
- Settings in the phone app no longer brings TiviBro to the TV's screen over another app (YouTube, say).  When TiviBro isn't on screen it says so, with a button to open it.

### In alpha 206

- **A busy network helper is no longer restarted (issue #166).**  On a 1 GB TV, reading a big movie or show list keeps the helper from answering for half a minute; TiviBro restarted it then, ran without it for the rest of the session, and the next starts could hang on "Starting…".  Now it waits, asks webOS after two minutes whether the helper still runs, and starts it again only when it doesn't (or when the helper itself exits).
- **The web editor and the phone app in your language.**  Spanish (Latin American or Spain's), French, Portuguese (Brazil's or Portugal's) and Russian, like the TV.  The web editor follows the browser's language, or pick one at the bottom of its menu; the phone app follows the phone's (on Android 13 and later, also its own language in the phone's settings) and opens the web editor in it.  What the TV sends them (Settings pages, messages, errors) comes in that language too, even when the TV itself is in another.
- A playlist's page in Settings opens again (alpha 204 and 205 stopped at an error).

### In alpha 205

- **French.**  TiviBro in French, picked from the TV's language or in Settings > Language.  The quick menu, the info panel in fullscreen, Search, phone pairing and the web editor's QR screen are translated in every language now.  Thanks to NassimDIB.
- **The network helper no longer stays stuck until the TV is turned off and on (issue #153).**  It checks on itself while TiviBro uses it and starts over when it stops answering, and TiviBro keeps asking for it (after 30 s, then 1, 2 and every 5 minutes) instead of trying once.
- Options (Red) in fullscreen lists Stream info, Sleep timer, Audio sync and the other player rows in the order you gave the quick menu buttons.
- Audio sync says why when a channel can only play on the TV's own player, which can't move the sound (a format TiviBro's own player can't take, or one that only played on the TV's).

### In alpha 204

- **Audio sync.**  Sound ahead of or behind the picture: OK > Audio sync moves it 20 ms (◀ ▶) or 100 ms (▲ ▼) at a time while you watch, with plain hints for which way to go.  Kept per channel, movie or episode.
- **Fix the guide's time zone.**  An Xtream provider whose full guide is hours off (its own time zone marked as UTC) is found and corrected by itself.  Settings > Guide shows by how much, and can turn it off.
- **Not responding playlists** are marked in Settings > Playlists, with a Delete row right under them.
- **Logo library style: Cleaned up, in colour**, the Worldwide TV Logos logos in their own colours.  The style row previews each style with your own channels, and the guide and lists change at once (a library logo standing in for one that didn't load kept the old style).
- The Sports screen moves smoothly from the start: the focused card no longer grows (that redrew it frame by frame on the TV), and only the cards that can be on screen are drawn.
- Logo library styles show on TVs that had the library on before alpha 202: its lists were kept for a week from before Worldwide TV Logos was added.
- Closing Excluded files from a library's settings goes back to Settings, instead of leaving the remote stuck on the side menu.

### In alpha 203

- **Load a subtitle file.**  Subtitles > Load a subtitle file… picks a .srt, .vtt, .ass or .ssa from a USB drive (rooted TVs) or a My media library on a share, Dropbox or Google Drive.  The phone app sends one from the phone (the subtitles button next to what's playing), the web editor's Overview from a computer.
- **Find subtitles searches by name** once you change the title, season and episode or year (episodes have a Year row now), or with Search by name instead.  A TMDB id search that finds nothing tries by name too.  For revivals such as Twin Peaks (2017).
- **Settings where you'd look for them.**  Logos under Guide, live pause under Playback, hiding channels under Channels and groups, Sports guides under Sports, team reminders under Reminders, Skip intro beside Up next.  The same settings, also in their usual place, on the TV, phone and web editor.
- **Into a settings section, the list on the left has the focus**, so ◀ goes back instead of changing a setting.  ▶ or OK goes to the marked setting.
- **Public guide fill-in finds "CW | DETROIT 50 WKBD"-style locals by call sign** again (iptv-epg.org has gone offline).
- Look again now on Public guide fill-in stays put while the guide reloads.
- Live pause on a network share says so instead of "USB drive".
- Spanish, Portuguese and Russian are complete again.

### In alpha 202

- **Record and pause live TV to a network share, on any TV.**  A Windows or Samba share (a PC, Mac, NAS or router) now works for recordings as WebDAV did, and live pause goes to the share too: hours on a TV without root instead of 10 minutes.  Choose a My media library in Settings > Recording and live pause > Network share.  The rewind buffer works there as well, a recording on a Windows share plays while it records, and the Recordings screen shows the share's free room.  (A recording on a Windows share plays from its start while it records; a player that stopped reading no longer keeps it from being filed or deleted.)
- **Logo library: Worldwide TV Logos.**  A third source, with each channel's own logo cleaned up (transparent, trimmed, current branding) and in white where it needs to be on a dark screen.  It's the new default style, **Cleaned up**, with tv-logos and iptv-org standing in where it has none.
- **Up next, full screen.**  When an episode plays to its end, the next one fills the screen: its picture behind, the show's logo art from TMDB (its title when there's none, or no TMDB token), season and episode, its title and summary, and a Play button with a countdown ring.  OK plays it now, Back goes back to the episodes.  Settings > Movies and shows > Up next countdown picks 5, 10 (the default), 15 or 20 seconds.  For your provider's shows, My media's shows and the next movie of a collection.
- **Next episode at the credits plays it at once.**  OK on the Next episode button (or Next movie) at the credits goes straight to it, instead of back to the show's page with a message.
- **Final scores, team by team.**  Settings > Sports and My teams > Final scores turns off the final score message for the teams you pick; close-game alerts and the rest stay.
- **Settings home: every tile has its own icon.**  Guide, Audio and subtitles, Movies and shows and My media showed a plain square.

### In alpha 201

- **Pick which teams show in the score corner.**  Settings > Sports and My teams > Teams in the corner: turn a team off and its games stay out of the corner while you watch, but still show in Sports and alerts.  Also in the phone app and the web editor.
- **My media reads Windows and network shares (SMB).**  Add media > Add a Windows or network share: a PC, Mac, NAS or router's shared folder, found on the network or by its name or address, and a login (or as a guest), then pick the share and folder.  Also in the phone app (Add media > Add a Windows or network share) and the web editor.  SMB 2 and 3 with signing and encryption, so Windows 11 shares work; SMB1 isn't supported.  Movies play with seeking, subtitles beside them are found, and the login stays on the TV.
  - A share whose address changes (the PC got a new one from the router) is found again by its name.
  - New movies and episodes deep in folders (a new episode in a season folder) are noticed without a full scan.
  - Change login on a share or WebDAV library: Settings > My media, the library's page, also in the phone app and the web editor.  The new login is checked before it's saved.
  - A second library on the same server can use the login saved with the first.

### In alpha 200

- **Playlists on or off in one place.**  With several playlists, Settings > Playlists and accounts has a Playlists on or off section with a switch for each, so you don't have to open a playlist to turn it off or back on.
- **The score corner no longer shows the game you're watching** on a channel whose listing also names another team in passing (a local station's "...lost their last game to Chicago" put up the Lions score on the Lions game).

### In alpha 199

- **My teams uses ESPN's schedule more:**
  - The guide's top panel shows ESPN's word on a game of your teams: the score and period while it's on, Final after, and before it both teams' records and ESPN's start (with the guide's time if it says another).
  - A game the guide doesn't name anywhere still shows up, on the channels ESPN says carry it (a national network, ESPN, a regional sports network).
  - A reminder for a game goes by ESPN's start when the channel's listing starts earlier (a 12:55 lead-in for a 1:00 kick-off).
- **Subtitles in movies played through the audio converter** (issue #154).  A movie whose sound is converted (DTS, or one the TV refused) showed none of its own subtitles, only OpenSubtitles.  They're read from the movie as the converter reads it, so nothing is downloaded twice.
- **Blue to Settings from Movies, Shows or My media:** Back goes to the list on the left first, as everywhere in Settings, and its top row (‹ Movies) goes back to that screen.
- **My teams leaves out replays.**  A listing like "NHL Hockey: Islanders at Red Wings" the day after the game was played is checked against ESPN's schedule: with no game for that team within a few hours, it isn't the game, and no reminder is set for it.  Old games shown again ("Orioles Classics: 1996") are left out too.
- **Guide: Right no longer sticks on an event channel's "Starts 1:00pm" block** when the guide lists it twice (from the morning and again from noon).  It goes on to the game.
- **Buttons for a Magic Remote.**  Settings > Remote and buttons asks which remote you use (or detects it).  With a Magic Remote, which has no Play / Pause, Stop, ◀◀ ▶▶, Record or Info, those buttons are marked as missing, and Use the Magic Remote buttons puts what they do on Hold of a colour button: in fullscreen Hold Red records, Hold Yellow pauses and Hold Blue shows stream info; in the guide Hold Red records and Hold Blue gives a show's details.  The recommended action for each button follows the remote.

### In alpha 198

- **Buttons: no action on two buttons by mistake.**  In Settings > Remote and buttons, the list of actions for a button says which ones another button on that screen already does ("already on Yellow").  Picking one asks: move it to this button (the other then does nothing), or keep it on both.
- **Settings home: the arrows go where you'd expect** (discussion #36).  ▶ at the end of a line of sections goes on to the next line, ◀ at its start goes back to the line before, and ▲ ▼ go to the section right above or below.  ▶ used to stop at Remote and buttons, and ▼ from Language jumped to Parental controls.
- **Watch the trailer from Movies on now and the guide** (discussion #36): Hold OK or Red on a movie on the Movies on now screen, Hold OK on a matched movie in the guide (on now or later), or on a channel in the Movies on now group.
- **Switches in Settings change on screen at once** (discussion #36).  Some, like Closed captions, only showed their new position after moving to another row.
- **Blue (Settings) on Movies on now, Movies and shows, and My media: Back comes back** to that screen instead of the Settings menu.
- **Each button's recommended action is marked** in Settings > Remote and buttons, so a button changed by mistake is easy to put back.
- **Search settings finds the Remote and buttons settings** (Quick menu buttons, the button for each action).  That section was too long and search skipped it.

### In alpha 197

- **The channel in Settings shows its picture again** (discussion #36).  In alpha 196 the box kept for it was drawn over the video, so it stayed black with the sound playing.
- **Quick menu buttons in your order** (Settings > Remote and buttons > Quick menu buttons, discussion #36).  Hold OK on a button to move it (up one, down one, to the top or the bottom), or drag ≡ in the phone app.  Back to the usual order is one button.
- **Stream info is in the Options menu** (Red in fullscreen) too.
- **Watch the trailer of a movie on now:** Hold OK on a channel showing a movie TiviBro knows (Movies on now, or any channel whose guide has one) and pick Watch the trailer.  Needs a TMDB token.
- **Hold OK moves a group** in Settings > Channels and groups > Manage groups on the TV, like the drag in the phone app.

### In alpha 196

- **Manage groups lists the groups you show first**, then the hidden ones, each under its own heading with a count.  With most groups hidden, the ones you watch are together at the top.
- **Phone app: dragging a group shows where it lands.**  The other groups slide aside to open a gap as you drag, and the list shows the new order as soon as you let go.  Hold a group near the top or bottom of the screen and the list scrolls that way, so it can go a long way in one drag.  While the TV saves a move the list fades for a moment, so quick drags in a row never jump back.  A group moves among the shown (or hidden) ones even when hidden groups sit between them.
- **Merge groups** (Settings > Channels and groups, on the TV, the phone and the web editor): tick several groups, then merge them into a new group you name, into one of them, or into another group.  Groups merged now are listed with Split, which puts them back as they were.
- **Rename groups** (Settings > Channels and groups): give any group a name of your own, typed on the TV or the phone.  A renamed group says what the provider calls it, and an empty name goes back to that.
- **Sort a group by next event** (Hold OK on a group > Sort channels > Next event first, or the order menu in the web editor).  Made for sports and PPV groups where most channels are off air: what's on now comes first, then what starts soonest, and channels with nothing on go to the end.  It reads the event from the channel's name, or from its guide for channels named only "NCAAF 45" (skipping "No event today" placeholders).  The order updates by itself as events start and end.  Settings > Channels and groups > Sort each group sets it for every group in one place, on the phone too.
- **The channel keeps playing in Settings again, on the new layout** (discussion #36).  The picture and what's on sit in a column at the top right, on the Settings home and on every page, above the help panel, instead of being missing on the home and squeezed between the list and the help on a page.
- **TV Settings text is bigger:** the parts of a page on the left, and the settings and their notes.

### In alpha 195

- **Sports has its own place in Settings.**  Your teams, the scores corner, alerts and the My teams group are in **Settings > Sports** on the TV, the phone and the web editor.
- **Web editor, redone.**  Settings come in cards where a switch, a choice, a button that does something now and a red button that deletes all look different.  A search box finds any setting and opens its page.  The page list is grouped, with Sports in it.  Groups and channels drag with a finger on phones and tablets, and Alt + ↑ ↓ moves a group.  The welcome page for a new TV is three short steps.
- **Phone app, redone.**  Settings are grouped cards with icons and a search.  Reload guide now and other buttons look like buttons, and choices with a few options are one tap.  The remote has a channel number pad with Last channel.  First run walks you through pairing in three steps.  Tablets and foldables get a comfortable width.
- **TV Settings, redone.**  Settings opens on a home: what needs you (an update, or "everything looks good"), the everyday sections as tiles with what they're set to, and every other section one press below.  Inside a section, the list on the left shows that section's parts (Movies and shows: Browsing, Categories, Homes and lists, While watching, Details from TMDB), so you see a few settings at a time instead of one long list.  A panel beside each page explains the setting you're on and what OK or ◀ ▶ will do.  Buttons that act now and ones that delete look different.  Every setting is where it was.
- **Subtitles inside more MKV files.**  Most WEB-DL episodes only index their video, and TiviBro gave up on their subtitles (an episode with English, SDH and 33 more languages showed none).  It now gets them anyway, without downloading anything twice: the player fetches the file through TiviBro's helper on the TV, and the helper keeps the subtitle lines from those bytes as they go by.  The player reads ahead of the picture, so lines are ready before they're due, seeks included.
- **Find subtitles finds more.**  For My media, TiviBro asks OpenSubtitles by the show's or movie's TMDB id, which finds a new show its name search misses.  Otherwise it tries the way release names are written ("the altruists s01e02"), and other shows' subtitles no longer fill the list.
- **Subtitles:** a movie or episode no longer lists closed captions the TV's player keeps to itself (two "English" choices that never showed anything).
- **Set-up tour:** a Your teams step, and tips for the phone app and Settings > Sports.
- **Turn your teams' score corner off from fullscreen:** OK > **Scores**, while one of your teams is playing.  The same switch as in Settings, so it stays off until you turn it back on.
- **A game in overtime keeps its channels.**  When a game runs past its listing (a local station's "College Football" ends on the hour while the game goes on), Sports still lists that channel for the game and your teams' score corner stays off it.
- **No score alerts for the game you're watching.**  A close-game alert or a final score no longer pops up over the game itself, overtime included.
- **Phone app: drag groups into order** in Settings > Channels and groups > Manage groups (hold ≡ and drag), and the TV remote's ◀ ▶ hint no longer shows on the phone.
- **A refused movie gets its converter try even with the converter off** (issue #152).  With Settings > Audio and subtitles > Convert audio set to Off, a movie the TV won't open now asks whether to try it through the converter once (or turn it back on), instead of stopping at "will not play".  On logins that allow one connection, the file is looked at again after a few seconds if the TV's player was still holding the connection.
- **A new TMDB token works at once** (discussion #36).  Trailers for titles that had none are looked up again as soon as you add or change the token, without restarting TiviBro.
- **Quieter when the network helper stops:** the web editor's checks wait longer after each failure (up to a minute) instead of trying, and logging, every 2 seconds.  The log also says when a kept channel list starts opening, to tell where a TV short of memory closes (issue #153).

### In alpha 194

- **Sports finds the same channels as My teams**, including a local station that names the game only in its description (a CBS affiliate's "College Football").  Your teams' score corner no longer shows over that game while you watch it.
- **Where the scores go** (Settings > Channels and groups > My teams) picks the corner for your teams' scores; top right unless you change it.
- **Logins that allow one connection:** a "busy" refusal now says the one connection seems to be in use (another TV or app, a recording, or a stream still closing).  TiviBro also stops opening a second stream for them: no seek previews on that provider's movies, and Multiview says at once that a second channel from that login can't play.
- **Fewer closes on 1 GB TVs with big lists** (over 8,000 channels): the channel list and your last channel come first, then the guide and the logo library a little later, instead of all at once.
- **Why a title has no trailer is in the log** (discussion #36): no TMDB token, no TMDB match, or no TMDB trailer.

### In alpha 193

- **A movie the TV refuses gets one more try** (issue #152).  When the TV's player won't open a movie or episode at all ("format error"), TiviBro has the network helper read what the file holds and plays it through the audio converter once: the picture as it is, the sound turned into Dolby Digital, in a form the TV opens.  That's usually DTS sound, which LG TVs from 2020 to 2022 can't play.  Without the converter, it offers to get it.  If it still won't play, the message now says what the file is made of ("Its picture is HEVC and its sound DTS") instead of a guess.
- **The network helper no longer stops when a guide source redirects to an https:// address** (issue #146).  The redirect goes through the helper's relay like the first address did.
- **A rare error report that hid the real error is fixed** (issue #142): TiviBro's own error catcher tripped over an error with a one-line description, on webOS 4.

### In alpha 192

- **Security: the web editor's login could be skipped** by someone on your home network while the editor was switched on, by sending a made-up login token.  Fixed: only a token the editor gave out after the right password works now.  The editor is off unless you turn it on, so a TV with it off was never open to this.  Update to this version.
- **Security, smaller hardening:** the root recording agent on rooted TVs refuses everything but a recording's file without its secret, and compares that secret in constant time; seek previews no longer let the converter read files on the TV; settings restored from a file can't reshape TiviBro's own objects; the release workflows pin the third-party GitHub Actions they give secrets to, and Dependabot keeps them current.
- **Sports: rankings are clearer** on the TV and the phone.  A college team's poll rank shows as **#4** on the cards, with both names lined up whether or not the other team is ranked, and as **Ranked #4** beside the record on a game's page.  The stadium moved up into the banner, where it no longer runs into the leaders.
- **Trailers found on more titles** (discussion #36).  When the provider has none, TiviBro now asks TMDB right when you open a title's options or a show's page (waiting up to 4 seconds), by the TMDB id the provider gives or else by name and year.  Before, a show's TMDB trailer only turned up if TiviBro had already looked the show up while you moved past it.  Needs a TMDB token (Settings > API keys).

### In alpha 191

- **Yellow marks watched in one press**, wherever TiviBro keeps track: a movie or an episode in your provider's Movies and shows, a movie on My media's shelves and lists, an episode on a show's page in My media (a whole season on its seasons).  No menu to open and close for each one.  Fetching missing details on My media moved to Red > Fetch missing details (Yellow on a shelf's name still does it).
- **Reload movies and shows now** (discussion #36), in Settings > Movies and shows and in Red on the Movies or Shows home: both lists again from your provider, past the saved copies, without reloading the channels.  It says how many titles came in.
- **Posters, full screen shows the title you're on** (discussion #36): its name, year, length, genre, rating and summary at the top of the wall, as the home does.
- **Trailers on Recently added and the wall** (discussion #36): a movie's options read its details first when they aren't in yet, so **Watch the trailer** is there from the home and the wall too.  A movie with no trailer from the provider gets TMDB's, with your token, as shows already do.
- **A Trailer button on a show's page**, like a movie's, in Movies and shows and in My media: ▲ from the seasons (or from the episodes of a one-season show), OK plays it.

### In alpha 190

- **Trailers for shows too** (discussion #36), in Movies and shows and in My media.  A provider's show: Hold OK on it, or on one of its episodes, has **Watch the trailer** (the provider's, else TMDB's with your token).  A show in My media: **Yellow** on its seasons, or **Watch the trailer** in the season options, plays it inside TiviBro like a movie's (Back returns to the show).
- **Sports, polished.**  A colour picture of the sport on every card and league row, a **Recent results** row (your teams' finals from the last four days), and the date on every card in the TV's own format.  A league out of season no longer shows its last game.
- **Moving around Sports is quicker**, right after TiviBro starts too: new scores wait until you stop moving, and each game's channels are worked out once.
- **Blue on Sports arranges the rows**: show or hide a league, and move any row (My teams, Live now, Recent results or a league) up, down or to the top.
- **Record a game** from its page or Hold OK when recording is set up, and a card shows **REC** or **RECORDING SET**.
- **A game's page**: the whole division or conference in its own block below (▼ scrolls to it), with every team's logo; this game's teams marked with their logos instead of the same blue; up to four of your channels; shorter buttons that scroll when there are many.
- **Phone app**: a Sports square on the TV's card; the game sheet shows the date, marks the winner, lists the whole standings with logos.

### In alpha 189

- **Sports**, a new screen in the menu: today's games with live scores and team logos (from ESPN), your teams' games this week first, then everything live, then a row per league, each with the channel of yours that has it.  Finals show the winner.  OK opens a game, Hold OK asks to remind you or watch it, Yellow sets a reminder, Green follows a team, Blue picks the leagues (NFL, college football, NBA, college basketball, WNBA, NHL, MLB, MLS, Premier League, Champions League, Formula 1).
- **A game's page** (OK on a game in Sports; Hold OK asks to remind you or watch it now): the score in the teams' colours, the box score by period with each team's leaders, every channel of yours that has it, the division or conference standings, and Watch, Remind me, Follow and Hide the score.  Back from a game watched from its page comes back to it.
- **Your teams' scores while you watch something else**: when a team you follow is playing and you're watching a movie or another game full screen, its score sits in the top corner, kept up to date (several take turns).  Never for the game you're watching: its broadcast has its own.
- **Sports in the phone app**: a Sports tab with the TV's rows of games; tap one for its score, box score, leaders, standings and the TV's channels with it, then Watch on TV, Remind me or Follow.  The new settings are in the phone app's and the web editor's Settings too.
- **Alerts for your teams**: a close game near the end asks whether to switch to it, and a final score says so.  **Hide scores** keeps a team's scores out of Sports, the corner and alerts until you show that game, for games you'll watch later.  All switches in Settings > Channels and groups > My teams.
- **Multiview's Add a channel is a small guide**: your groups on the left, the group's channels on the right with their logo, what's on now with how far in it is, and what's next, over the two boxes while they keep playing.  It opens on the box's own group and channel.
- **Multiview's second box is smoother.**  Every channel is now read at its own pace, not just playlists: a live channel used to send its first few seconds in one go, and the pictures came in bursts that were then dropped to catch up.  On an LG C2 the box went from about 24 pictures a second, uneven, to a steady 29 to 30.
- **Guide: back to the channel in the window without a Play button.**  Scrolled away from the channel playing in the window, Hold OK on any channel now starts with **Watch (that channel) fullscreen**.  Before, only Play / Pause (or a button you gave Watch fullscreen) did it (discussion #36).
- **Swapping the sound in Multiview keeps a picture up**: the box taking the sound shows its last picture until its video starts, instead of going black.
- **Samsung TV Plus, Plex and Roku channels get their own guides** (from i.mjh.nz), like Pluto TV's: a playlist built from those apps keeps each app's channel id as its guide id, so channels with no guide are matched exactly, by id, when there are three or more of them.

### In alpha 188

- **Open TiviBro straight onto something from a home screen, a launcher, a script or Home Assistant.**  A channel (by number, name or guide id), a followed team's game, the guide or another part of TiviBro, a search, a Settings section, or the last channel, with launch params or a tivibro:// link (LG's deep links too).  It works when TiviBro is closed and when it's already open.  How to use it: docs/LAUNCH-API.md.
- **A reminder waits for the screensaver to go away** again on a rooted TV.  After an update the TV forgets the extra permissions TiviBro's helper is given, until TiviBro has been opened, and in the meantime the helper couldn't tell the screensaver was on: a reminder went up over it, where the remote's OK didn't reach its Watch button.  Now the helper asks as root when it's refused, and puts the permissions back at reminder time too.

### In alpha 187

- **Fix match shows posters.**  Changing a movie's or show's details on My media now lists TMDB's results as posters with their year and how many votes they have, and the focused one's summary underneath, so the right one of several films of the same name is easy to pick.
- **A show's page has its logo**, as the home hero does: in place of its name on the seasons, and small above the season's name on its episodes.  Its name in words when it has none.
- **Season posters show what you've watched**, like Plex: ✓ once the whole season is watched, else how many episodes are left once you've started it.  Marking a season watched updates it at once.
- **The next shelf's name isn't cut off** at the bottom of My media and Movies and Shows: the shelves sit a little higher, so it shows whole above the hints.
- **Trakt's sign-in is under Settings > API keys** too, with the TMDB and OpenSubtitles keys.  Its history and lists settings stay on My media.

### In alpha 186

- **Record to a network share, on any TV** (discussion #130).  TVs that aren't rooted can't reach a USB drive, so now they can record to a WebDAV share instead: Synology, QNAP, TrueNAS, Unraid and Nextcloud all offer one.  Add it as a library in My media, then choose it in Settings > Recording and live pause > Network share; TiviBro checks it can write there first.  Recordings go up as they're recorded, in 10-minute parts (a dropped connection costs seconds, not the recording), are filed in TV and Movies folders with their details like on a USB drive, and play back from the share.  With both a USB drive and a share, Record to picks which.  Plain Windows (SMB) shares aren't possible: webOS won't let an app mount them.
- **Recordings of some channels play again.**  A few channels send sound and picture with clocks a day apart (CBS News 24/7 on a real provider), which the built-in MPEG-TS player couldn't line up, so the recording sat on Buffering 0%.  A finished recording now plays in the TV's own player, which copes and seeks in it; one still recording keeps the built-in player.

### In alpha 185

- **A Dolby TrueHD Atmos movie plays its Dolby Digital Plus Atmos track** when it has one in your language, so a soundbar or receiver still gets Atmos.  No LG TV plays TrueHD, and converting it can't keep Atmos (only Dolby's own encoder can make it), so that track wins over converting.  Between otherwise alike tracks, Atmos comes first, then Dolby Digital Plus over Dolby Digital, then more channels.
- **Convert to MP4 from the phone app** too (Recordings: tap one), with how far it is and where the recording is on the drive.
- **Convert to MP4 puts the poster inside as cover art**, for Apple TV apps, once TiviBro's video converter can read JPEG pictures (the next converter build; until then the poster stays beside the file as poster.jpg, which Plex and Infuse use).  Checked on an LG C2: a recording converted to MKV keeps its poster inside as before.

### In alpha 184

- **Regional versions of a channel share its guide** (issue #131).  NDR Fernsehen HH, MV and SH, MDR Sachsen and Thüringen, BR Süd, the WDR, SWR and rbb regions, ORF 2's nine and BBC One's and Two's regions now get their broadcaster's guide when the guide has only one of them.  It's the last thing tried, after the whole name and the name without its prefix.
- **Moving along a shelf of posters is smooth** (My media, Movies and Shows).  The next poster now slides in from the edge with the rest, already loaded, instead of popping in at the end once the others had moved, and a poster that is still loading fades in over its letter.
- **See all shows the shelf's posters**, four to a card under a See all mark, instead of a lone "S".

### In alpha 183

- **A Stalker portal's subscription end is found in more places** (discussion #134).  Portals name it differently (tariff_expired_date, exp_date, valid_until and more), and resellers often write it into a text field such as the phone number ("Expiration: 2026 Dec 10").  TiviBro now looks through all of them, reads that way of writing it and day-month-year with dashes too, and when it still finds none, the log says which fields the portal sent.

### In alpha 182

- **Recordings are filed for Plex, Jellyfin, Kodi and Infuse** (discussion #94).  A finished recording moves to "TiviBro Recordings/TV/<show>" or "TiviBro Recordings/Movies/<title (year)>" on the drive, named the way media servers read them ("Show - s01e02", or by date when the guide gives no episode number), with a .nfo of its title, plot, year, genre and channel beside it and TMDB's poster as poster.jpg.  Add the TV and Movies folders to your media server and they show up with their details.
- **Convert to MP4** on a recording (Hold OK or Red on it in Recordings): one file with its title, plot, year, genre, show, season and episode inside, which Plex, Infuse and Apple TV apps read (discussion #94).  No re-encoding, so it takes a few minutes of disk work and little else, in the background.  A recording in parts becomes one file.  When MP4 can't hold a channel's sound or picture, it's MKV instead, with the poster inside too.  It needs as much free room on the drive as the recording while it runs, and it still plays in TiviBro afterwards; if you're watching it, the swap waits until you stop.

### In alpha 181

- **Settings' sections sit centred in their highlight again** (discussion #36).  With 18 sections the list was taller than the screen, so each row was squeezed from the bottom and its label sat low, worst on 720p TVs.  The rows are sized to fit now.
- **Changing a guide setting reloads the guide once, after you move on** (discussion #36), not on every press: stepping Keep past days from 1 to 7 started six guide downloads.
- **A menu's grey line under its title scrolls by when it's too long** (discussion #36), like a long title in the guide, instead of being cut off.
- **The connection test and speed test pick channels you can see** (discussion #36).  They used the provider's first channel (or movie), sometimes an adult one you had hidden.  Now they pick at random from what your guide shows, never hidden, blocked or adult, and test three live channels with each one's result and the average.
- **TiviBro opens more lightly right after an update on a 1 GB TV** (issue #137, issue #135).  The video converter used to unpack itself five seconds after the start, while the channel list and guide were loading, which was too much at once for some TVs with big playlists.  On a TV with less memory it now waits a minute and a half.

### In alpha 180

- **Multiview: two channels side by side**, a first for a webOS IPTV app.  Quick menu > Multiview in fullscreen, or hold OK > Watch in Multiview.  The box with sound plays as normal video; the other is live video without sound, up to 30 frames a second at an even pace, made by the network helper on the TV, since webOS gives an app one video at a time.  OK on a box gives it the sound, OK on an empty one picks a channel from your groups, Blue goes fullscreen.  Each box uses a provider connection.  It uses the 64-bit ffmpeg where the TV can run it (a C2 and newer), about twice as fast.
- **The converter is now built for speed and reads HLS** (ffmpeg-7.1-tb5), for Multiview's pictures of .m3u8 channels.
- **Seek previews and converted sound keep working after the network helper starts again** (its key is asked for again).
- **A Stalker portal's subscription end shows with the playlist** (discussion #134), like an Xtream login's: in Settings, Playlists and accounts, from what the portal says (its billing date, or the date many portals put in the account's "phone" line).
- **A playlist's page says how many movies and shows it has**, once they've loaded (discussion #134).

### In alpha 179

- **Updating to alpha 178 no longer reads the whole guide again at the first start** (issue #133).  Its new names without a prefix (issue #131) counted as thousands of "new" guide names, so a big playlist's guide loaded again right away; on a 1 GB TV with 57,000 channels that closed TiviBro.  They are now asked for with the next guide load instead, and a channel whose two names give the same key asks once.
- **Matching a guide by name without the tag in front is stricter** (issue #131).  A channel tagged with a country ("AR: TNT") now only matches a guide channel of that country ("AR: TNT", not "US: TNT").  A service tag ("PRIME:", "JOYN:") still finds a country's channel ("DE: ZDFINFO HD").

### In alpha 178

- **Guides made for another playlist match more channels by name** (issue #131).  "PRIME: ZDFINFO" now finds "DE: ZDFINFO HD" or "PLAY+: ZDF INFO" in a guide source: when the whole name finds nothing, the name without its short capitals tag in front is tried.  A guide channel another channel already uses can be matched by name too.  Event channels ("NBA: Game 1") are left alone.
- **Search no longer closes TiviBro on a TV with a very big movie list** (issue #132).  With 160,000 movies, each letter typed in Search asked the network helper for the whole list again, so two or three downloads of it ran at once, the helper stopped answering, and a 1 GB TV closed TiviBro.  Now one download serves every search waiting on it, and Search asks the helper one search at a time.
- **New screenshots and clips everywhere** for the 18-section Settings, the phone app's Recordings page and the rest of this month's changes: README, user guide, wiki, tivibro.app and the demo clips.
- **Hidden channel and group notes say where to find them again**: Settings, Channels and groups, Hidden channels/groups.

### In alpha 177

- **Every "Settings > ..." hint follows the new Settings layout**: in TiviBro's own notes, the web editor, the phone app, the user guide, the wiki, tivibro.app and its privacy page (a few still named sections from before the first overhaul, like Playlists and guide, Updates and about, or Diagnostics).
- **The phone app reaches the TV after an update without opening TiviBro first.**  Installing a new TiviBro stopped its helper, and nothing started it again until TiviBro was opened, so the phone said "TiviBro's connection starting" for good.  On a rooted TV the recording agent (which keeps running as root) now starts the helper within a minute when the phone app connection is on, and a newer TiviBro replaces an older agent once it isn't recording.
- **Turn on no longer says to turn on Wi-Fi when it's on.**  With a VPN on, or the phone leaning on mobile data for a moment, the app thought it wasn't on Wi-Fi.  Any Wi-Fi or Ethernet connection counts now, and once the TV answers on the network, the Bluetooth sighting isn't taken as "no Wi-Fi".

### In alpha 176

- **Settings, flatter: nothing is more than one page down.**  Things that took two or three pages to reach (Playback > Recording and live pause > Remote and buttons > In the player) are now in reach at once.  Six pages became sections of their own in the menu: **Channel and group names**, **Audio and subtitles**, **Recording and live pause**, **Remote and buttons**, **API keys** and **Backups and restore points**.  Your guide sources and public fill-in, each screen's buttons, My media's display and Trakt, and every problem under Fix a problem are on their page instead of behind another row.  A page's advanced settings sit at its bottom under an **Advanced** heading, so the Advanced view switch is gone.  The TMDB token and the OpenSubtitles key live only under API keys; other places take you there.  The phone app and the web editor show the same sections, and a row that leads to another section opens it there.  No setting changed its value.
- **OK behind live does what it's set to.**  Rewound or paused live TV ignored your OK button and always paused; now OK opens the quick menu (or whatever it's set to), which starts with Pause.
- **The timeline's time label stays on screen** at the very start or end of what's kept, instead of running off the edge.
- **The Google Play phone app tells you when there's an update.**  Play installs the updates, but a test's updates often don't show in the Play Store on their own.  The app now asks Play at start, shows a card when a newer version is waiting, and **Update on Google Play** opens its Play Store page.  The **App update** tile is back in the Play version and asks Play any time.
- **The quick menu's Timeline button fits its card** (its "move back and forth" ran off the bottom): it shows ◀ ▶, and a button's second line never wraps out of its card.
- **My teams says in the log when a reminder is dropped because its listing is a replay.**

### In alpha 175

- **Recordings in the phone app.**  A new **Recordings** tile on the TV's card (red while something records) lists what's on the TV's USB drive, as the TV's Recordings screen does: the drive's room, Recording now, Scheduled, Recorded and Didn't record.  Watch one on the TV (where you left off, or from the start), stop or cancel one, or delete it.  Record from the phone too: **Record** on a programme in the Guide (on now records to its end, later is scheduled), and **Record now** when you press and hold a channel.  Needs this TiviBro on the TV and the new phone app.
- **My teams no longer keeps reminders for games that aren't on.**  A reminder whose listing turned out to be a replay (NHL Network's afternoon encore of a game) or whose event channel went Offline with nothing in its guide is dropped, unless the game is found on another channel.
- **OK on a channel in the guide, with the rewind buffer on, no longer tunes it twice.**  It starts in the buffer right away, so going fullscreen after keeps playing instead of tuning the channel again.  Moving through the lists still previews straight from the provider.
- **The log says what set each reminder**, so one nobody remembers setting can be traced: OK on a programme in the guide, the guide's menu, the phone app, Search, Movies on now, My teams or the watchlist.
- **DNS: type an IPv6 server or a DNS-over-HTTPS link, and Quad101 (discussion #60).**  Settings > Playlists and accounts > DNS > A DNS server I type now takes one or two IPv4 or IPv6 addresses ("101.101.101.101, 2001:de4::101") or an https:// DoH link, and Quad101 (Taiwan) is in the list.  A provider name with only an IPv6 address is found too.
- **Phone app and web editor is its own section in Settings.**  It sits in the menu right under Playlists and accounts, instead of being a page at the bottom of it, so **Pair the TiviBro app** is easy to find.  It shows Paired once a phone is.  The phone app, the user guide, tivibro.app and ohmybahgosh.dev give the new path.

### In alpha 174

- **The Movies and Shows home names each title's category** beside the shelf's name on Recently added, Continue watching, My list and the other mixed shelves, and on their poster walls (discussion #60).
- **Your problem reports list the open ones first**, with the closed ones under their own heading (discussion #101).
- **Fixed now, for your problem reports (discussion #121).**  A report sent from the TV now has **Fixed now** next to Still happening (on the report's note and in Settings > System > Your problem reports): it tells the developer it works on your version, with a note if you like, and closes the report.  Still happening opens it again if it comes back.
- **◀ set to Last channel now says so on the info bar (issue #128).**  With Settings > Playback > ◀ on a live channel with catch-up set to Last channel, the hint still read "◀  Rewind" on catch-up channels.
- **"Previous channel" and "Last channel" can't be mixed up any more (issue #128).**  In the remote settings they now read "Previous channel (the one above in the list)", "Next channel (the one below in the list)" and "Last channel (the one you watched before)", and the info bar's hints say "Channel above" and "Channel below".

### In alpha 173

- **Watched at 90%, as Plex** (Settings > Movies and shows > Count as watched at: 85, 90, 95 or 98%).  A My media movie or episode counted as watched only in its last minute, so stopping in the credits left it in Continue watching; now movies and shows from your provider, My media and recordings all use the same mark, and Delete watched recordings too.
- **Movie and show posters that fail are tried again (issue #126).**  A poster host that answers only some of many asks at once left most covers missing for good: each one is now tried through TiviBro's helper (with the playlist's User-Agent), then again 2 and 6 seconds later, on the lists and the Movies and Shows home.
- **Link other versions of a channel yourself (discussion #60).**  Hold OK on a channel > Other versions > Link another version… (or Link another version… when it has none): type part of the other copy's name and pick it.  Linked both ways, shown in Other versions as "linked by you", used when TiviBro switches to a backup, and Unlink a version… takes it back out.
- **Updates and your own guide links work on Connection: Direct (discussion #60).**  The network helper still runs on Direct, but checking for updates, going back to an earlier version and reading an XMLTV link only used it on Automatic or Always relay, so on Direct they failed.  They use it whenever it's running now.
- **Subtitles from a movie no longer stay on screen over live TV (issue #117).**  Downloaded subtitles (OpenSubtitles) kept showing after closing the movie and going to a channel.

### In alpha 172

- **The rewind buffer keeps playing when you leave fullscreen.**  Going to the guide (or Channels) stopped it and tuned the channel again from your provider every time, and fullscreen again started a new buffer.
- **Stalker portals: a big portal's movies and shows aren't read again at every start (issue #118).**  Its categories, newest titles and the categories you opened are kept on the TV for as long as the playlist's refresh says (a day when it has none).
- **TiviBro looks for an update when it comes back to the front** and the last look is over an hour old.  An Android phone or TV keeps it in the background for days, so alpha 171 showed only after a force stop.
- **A movie, an episode, a recording or My media says "Loading" while it starts**, not "Tuning".

### In alpha 171

- **The quick menu (OK in fullscreen) has the timeline too** while the channel is paused, buffered or recording: the bar shows what's kept and where you are, and ▲ from the top row moves the dot, as on the info bar.
- **The info bar says "▲  Timeline" whenever ▲ goes to it.**  It said what ▲ is set to (like "Recent") while ▲ went to the timeline.
- **◀ ▶ move back and forth whenever you're behind live,** whatever ▶ is set to (Info by default).  A Magic Remote has no ⏪ ⏩ buttons, and after carrying on from a pause ▶ still opened Info.
- **Stalker portals: a category found empty leaves the list (issue #118).**  A big portal lists every category under both Movies and Shows, so Movies had "ENGLISH | SERIES" with 0 movies and Shows had the movie categories with 0 shows.
- **A category's poster wall:** Back after opening a show from it lands on the same category again (it went to the top of the list), and the wall's hints say "Back  categories".

### In alpha 170

- **Stalker portals: every season of a long show (issue #118).**  A portal lists a show's seasons 14 to a page, and TiviBro read only the first, so a show with 17 seasons was missing seasons 1 to 3.  Every page is read now (up to 10), and the same for a season's episodes.
- **Stalker portals: the right movie plays (issue #118).**  When a movie's own command gave no link, TiviBro tried "/media/file_<id>.mpg", which is a file by that number, and on some portals that file belongs to another movie.  It now asks the portal for the movie's own files instead.  An episode is no longer guessed by its place in the list when the portal numbers its episodes.
- **Order categories by name** (Settings > Movies and shows > Order categories): A to Z, with Continue watching, My list and the newest titles still at the top.
- **Open a category as a full-screen wall of posters** (Settings > Movies and shows > Open a category as).  Back goes to the categories.

### In alpha 169

- **Stalker portals: shows open with their episodes on more portals (issue #118).**  TiviBro only knew seasons that came with a command and their episode numbers, so a portal that lists bare seasons (or a show's episodes straight away) showed "this show has no episodes".  Now a bare season's episodes are asked for, four seasons at a time, each episode plays from its own command, and a show with nothing under the shows module is looked for under the movies module.  When a show still has none, the problem report says what the portal answered.
- **Stalker portals: no more asks for a new movie link every few seconds while it plays.**  Seek previews read the movie for their pictures, and each read asked the portal for a link.  They're now off for portal movies, so a busy portal isn't pushed into "too many requests".

### In alpha 168

- **Recording to a USB drive (first version, discussion #94).**  Hold OK on a programme in the guide > **Record**: one on now records from now until it ends, a later one is scheduled (two minutes before to five after).  In fullscreen, the quick menu has **Record** and **Stop recording**.  The guide marks a programme being recorded with a red dot (a ring when it's scheduled).  Recording needs a rooted TV: webOS keeps USB drives out of a developer-mode app's reach, and the Homebrew Channel lets TiviBro's helper in.  It runs in the background, without decoding, as long as the TV is on.  Recordings go in a "TiviBro Recordings" folder on the drive, split into 3.9 GB parts that play as one.  A channel is recorded as HLS when it has it (a missed piece is fetched again), and as MPEG-TS otherwise.  Encrypted HLS and DRM channels can't be recorded yet.
- **Recordings screen**, in the side menu once a USB drive is in: Recording now, Scheduled, Recorded and Didn't record, with the drive's free space.  A show recorded more than once is one row that opens to its recordings.  OK watches from where you left off, with the length on the seek bar.  Hold OK or Red: watch from the start, stop, cancel, delete, or select several to delete at once.  With a TMDB token, a recording gets its poster, backdrop and plot (else the guide's description).  Watching one that's still recording, yellow goes to the channel live.
- **Pause live TV** (Settings > Playback): Pause keeps the channel, and Play carries on from there, with ◀ ▶ to move back and forth in what's kept and Back to go live.  On a rooted TV with a USB drive it keeps up to 2 hours; on any TV without one, up to 10 minutes in the TV's own storage (when it has room: the oldest goes first, and 400 MB is always left).  One connection to your provider, as before.  The info bar says how far behind live you are.
- **Rewind buffer** (Settings > Playback, off at first): keeps the channel you watch fullscreen on the drive the whole time, 30 minutes to 2 hours, so ◀ goes back to something you just missed without pausing first.  TiviMate doesn't have this.
- **Recording and pausing the same channel share one connection** to your provider, so a plan with one connection can do both.
- **Settings > Playback > Recording and live pause:** the drive and its room, how early a recording starts and how long it keeps going after (2 and 5 minutes at first), delete watched recordings, and the pause and rewind buffer settings.  **● REC** on LG remotes that have it records what's on (in the guide, the programme you're on), and any button can be set to Record or Recordings.
- **Go back to an earlier version** (Settings > System, rooted TVs): an earlier release, checked and installed like an update, with your settings and edits saved first and put back with one press after you update again.
- **The "not playing" mark now says "didn't play the last 2 times"**, and a provider that's down or refusing everyone (like a 418) no longer marks the channels tried during the outage.
- **Timeline in the player (like TiviMate):** while the channel is paused, buffered or recording, ▲ shows a dot on the progress bar where you are, with what's kept and what's recorded marked on it.  ◀ ▶ move the dot and the time it points to, OK watches from there (live, the kept part, the recording or catch-up), and Back cancels.
- **Forward** joins Rewind: a button can be set to it, and the quick menu has it when you're behind live.
- **No REC button needed.**  On a Magic Remote, OK in fullscreen opens the quick menu with Pause and Record first, and the info bar's hints say which buttons rewind, go forward and go back to live.
- **Fewer connections to your provider:** going back to live waits for the paused copy to let go of its connection, and a pause copy nobody uses lets go after 30 seconds (was 90).
- The info bar's progress bar is full width again when a channel starts.
- Fullscreen started from Settings no longer loses its picture after a few seconds.
- Recording carries on if TiviBro closes or crashes, and the recording helper is started again within a minute if it stops while a recording is due.  Pause buffers left by a crash are cleared at the next start.
- **Try again and Start over keep the player a channel plays on**: a channel that plays as HLS (its chosen format, or it played better that way) went back to MPEG-TS, and some providers hang up on that within a minute.

### In alpha 167

- **A show you're part-way through has its progress bar on every shelf**, not only Next up on the TV shows tab.  Cunk on Cinema, paused on Plex and brought in by Trakt, showed its bar in Next up but not in Home's Recently watched (Trakt).
- **Home's Continue watching puts what you watched last first**, movies and shows together.  Shows used to come after every movie, so an episode you just paused was at the far end of the row.
- **Find subtitles for an episode from My media searches for the show**, its season and episode: it searched for "S1E2 Episode 2", which no subtitle site knows.
- **Next up keeps a show when its episode ends, on the next episode**, as Plex does ("Up next: S1E3").  It used to leave the row.
- **Back from an episode started on Next up goes back to Next up.**  It opened the season's episodes, then the show, then the TV shows list, one after another.  The next episode playing by itself goes back to the same place.
- Trakt's Sync now says "Synced with Trakt" when it's done.

### In alpha 166

- **Fixed: alphas 164 and 165 didn't open the playlist** and went to adding one ("numLen is not defined").  The smaller long channel numbers were drawn by a part of the guide that couldn't reach the code that sizes them.  Nothing was lost: your playlist and settings were kept, and open again with this update.
- Fixed: in the guide, Show or hide channels > Hide channels with no guide information stopped with an error, for the same reason.

### In alpha 165

- **Stalker portals: a movie that needs no temporary link plays from its own address** (issue #118), as the portal's own player and IPTVnator do.  A portal marks each title; for the ones it doesn't mark, TiviBro no longer asks the portal for a link, which is one ask less each time.  If that address doesn't play, the next try asks the portal as before.
- **Stalker portals: an episode the season's command has no link for plays from its own file** (issue #118), found by its show, season and episode, the way the portal's own player finds it.

### In alpha 164

- **Stalker portals: movies and catch-up on portals that keep them on their own storage** (issue #118).  TiviBro asked for a movie's link with a storage named "undefined", and a standard Ministra portal then looks only on a storage of that name, finds none, and answers "nothing to play".  Movies with an outside address skipped that check, which is why some portals played and others never did.  TiviBro now leaves the storage empty, asks without the portal's ads (an answer with an ad first is understood too), and, when a movie's own command is missing, asks for it by its id.
- **Stalker portals: movies that the portal has no link for under their own command** (issue #118).  Newer portals give a movie several files (qualities, languages), each with a command of its own, and the movie's own command gets "nothing to play".  TiviBro now asks for the movie's files, as other players do, and plays the first.
- **Stalker portals: a movie with no link stops at once** with "The portal has no link for this video", instead of eight retries (issue #118).  Each retry asked the portal again, and the portal answered "too many requests" and then refused the TV for a while.  TiviBro also no longer checks a portal movie's sound before it plays, which was one more ask.
- **Stalker portals: a show opens straight away after TiviBro's background service restarted** (issue #118).  It used to read every show on the portal to find that one; with 233,000 shows that never finished, and the show's seasons stayed empty.
- Problem reports show what a portal answered when a movie had no link (what was tried, and the answer's shape, without addresses).
- **Memory-safe playback holds an amount of video, not a flat 20 seconds** (issue #121).  On TVs with 1 GB, or for a while after TiviBro closed while playing, every buffer profile used to hold at most 20 s ahead, so Balanced, Smooth and Rock solid all behaved about the same.  It now holds about 24 MB: once a channel's bitrate is known, a 3 Mbps channel gets its profile's full read-ahead and a heavy 4K one less than before.  Settings > Playback shows when memory-safe is on and why, under the buffer profile.  One close while playing now turns it on for three days, not a week (a TV switched off mid-channel can look the same); a second close makes it a week.
- **MP3 channels that the built-in player can't play go to the TV player at once** (issue #121).  Some TVs say they play MP3 sound there, then drop it ("SourceBuffer has been removed").  Each such channel failed once before the TV player took over; the first failure is now remembered for the TV.
- **While a channel retries, the spinner says which player it's on**: "Trying again on the built-in player (MPEG-TS) (2 of 8)", "Trying the TV player" (discussion #36).  Halfway through the retries the next player gets its turn, instead of only after every retry on the first one had failed.
- **The question for a channel slow to start comes after 12 seconds**, not 20 (discussion #36).
- **Long channel numbers** (6 digits, like 103560) are drawn smaller in the channel list and guide, so they don't run into the logo (discussion #36).

### In alpha 163

- **Search finds names with accents typed without them**: "timothee" finds Timothée Chalamet, "beyonce" Beyoncé.
- **A movie you're watching again has its progress bar, not a ✓,** in Continue watching.
- **Each Categories tile has its own picture** (Action, Animation and Comedy all showed the same show), and **Start watching** leaves out the shows already on Recently added episodes just above it.
- **Subtitles from DLNA servers.**  A media server that offers subtitles with its videos (Jellyfin, Emby, Plex, Serviio, minidlna and others, as a subtitle stream of the video or a caption link) now gives them to TiviBro too, as tracks in the Subtitles menu.  They're noted at the scan, so a library scanned before needs a Rescan to pick them up.  Together with alpha 162's subtitle files beside a video (Dropbox, WebDAV, Google Drive) and the subtitles inside MKV and MP4 files, every kind of library now brings its own.
- A movie that couldn't play left an "Unhandled promise rejection" error in the log (issue #118): the MPEG-TS player finishing a read after it was closed.  It's noted as a warning now, since nothing stopped.

### In alpha 162

- **Subtitles inside episodes from Dropbox and Google Drive.**  St Denis Medical's English and Arabic subtitles, inside its MKV, showed in Plex but never in TiviBro: an episode's link from those services doesn't end in ".mkv", so TiviBro didn't look inside.  It goes by the file's own name now.
- **Subtitle files beside a video, as Plex reads them.**  "Movie.srt", "Movie.en.srt", "Episode.eng.forced.srt" next to the file, a Subs or Subtitles folder beside it (with the video's own folder in it, as release groups do), or any subtitle file in a folder with only that video: each is a track in the Subtitles menu, named for its language (and Forced or SDH), and one comes on as embedded ones do.  Dropbox, WebDAV and Google Drive.
- **Smoother first seconds after starting.**  Right after TiviBro opened, the remote could lag or a press seem lost.  My teams looked through every programme in the guide, team by team, at every start, holding the TV up for seconds; it now takes a fraction of that, and the stored guide is read in short slices that let presses through.  The side menu, open while a screen was added to it (Movies or My media, a few seconds in), lost its highlight and counted ▲ ▼ from a place that had moved: it keeps the screen you were on.
- **Stalker portals: Shows categories that came up empty** (issue #118).  A category's shows were asked for with the category as a genre too, and that portal answered nothing.  Now as other players ask (genre=*), with the old way as a fallback.
- **Stalker portals whose movies come as HLS** (issue #118).  The movie link was a playlist, and the TV's player and the MPEG-TS one both failed on it.  TiviBro now plays it as HLS, and remembers that the portal does that, so its other movies start that way at once, without first checking the sound (which took the portal's one connection).

### In alpha 161

- **What's watched, on the poster, as on Plex.**  A show's poster has the number of its episodes you haven't watched in its corner, and a ✓ once you've seen them all; a movie you've watched has a ✓.  On shelves and in All movies and All shows.  **Settings > My media > Watched marks on posters** turns them off.
- **New since your last visit.**  What came into your libraries since you were last in My media (your downloads, Sonarr and Radarr) gets a small dot by its name and a shelf of its own near the top, newest first.  No pop-ups: the dot goes once you open it, and a visit only counts once you've stayed a minute or opened something.  A library you've just added isn't all "new".  **Settings > My media > Mark what's new** turns it off.
- **When it came, under the poster.**  Recently added says when each one came ("2026 · 2 days ago"), and Recently added episodes says which episode or season ("S5E3 · today").  All movies sorted by date added does too, as Plex's library does.
- **A whole season reads as a season.**  When a season comes in at once, Recently added episodes says "Season 3, 10 episodes, added today" instead of only its last episode, and OK opens on that season at its first episode you haven't watched.
- **Start watching and Rediscover.**  On TV shows: the shows you haven't begun (newest first), and the ones you started and left over 45 days ago, as Plex has them.
- **Filters for big libraries.**  Red in All movies or All shows has **Filter**, with Plex's choices: not watched, in progress, watched, added this week or month, 4K, HDR, Dolby Vision, more than one copy, rated 7 or 8 and up, and by genre, year, decade, director, actor and library.  Several at once (the heading says which), **Clear filters** to start over.  Not started and Started work for shows now (Not watched yet did nothing there).
- **Categories.**  The Library shelf (Movies and TV shows) has a Categories tile: every genre and decade as a coloured tile, and OK opens its titles in the grid, with sorting and filters.
- **Search finds more, as you type.**  Search My media matches actors, genres, directors, networks and collections as well as titles (titles first), and the results appear behind the box as you type, with how many so far.  Episode names are searched too once you press Search.
- **My media opens where you left it.**  The tab you were on, and All movies or All shows (with its sort and filters) if it was open when you went elsewhere.  **Settings > My media > Open where you left off** turns it off.
- **4K and converted movies don't stall part way in.**  Dune (a Dolby Vision 7 remux) froze and stuttered after a seek: the seek-preview pictures being made in the background each decode a 4K frame on the TV's processor.  For 4K movies and anything through the converter they're now made ahead only while you pause (a seek still gets its own picture at once), and the converter keeps less ahead of the player at the start so the player gets its bytes first.  The spinner says "Playback stalled", not "The channel dropped", for a movie or an episode.
- **Dolby Vision 7: no faint bars inside the picture.**  A remux already cropped to the film (3840x1604) kept the disc's letterbox in its Dolby Vision metadata, which some TVs drew as faint dark bands over the picture.  The converter (updated, downloaded once) now drops it for cropped files.

### In alpha 160

- **Mark a season or a whole show watched, as on Plex.**  On a show's page, **Hold OK** on a season has **Mark season as watched** (or **not watched**), and a show's options (Hold OK on the show) have **Mark show as watched** and **not watched**.  Every episode of it changes at once.  Movies and episodes had it already, now worded the same way.
- **Watched and not watched by hand go to Trakt too.**  With Trakt connected (and **Mark as watched on Trakt** on), marking a movie, an episode, a season or a show watched puts it on your Trakt history, and marking it not watched takes it off, as Plex's Trakt sync does.  Kept and sent later when Trakt can't be reached.
- **Trakt's history marks every episode you watched.**  A show watched on Trakt (or another app) got only its first episode marked in My media: each episode after the first was refused because the library had just changed.  Now all of a show's episodes are marked in one go, and the next sync reads every show's history again once, so the ones missed before are marked too.
- **What you watch elsewhere shows up soon.**  TiviBro looks at Trakt's latest activity when you open My media (if it last looked over 2 minutes ago) and every 30 minutes, not every 6 hours.  It reads more only when something changed there.  Next up and Continue watching follow along.
- **Recently aired and Recently added episodes open on that episode.**  OK on a show there opens its page on the season, with that episode picked, as Plex does.  And the page no longer comes up empty: a movie page closed earlier stayed over it.
- **Seek previews ready when you seek right after starting.**  Pictures of the movie in eighths are made from a few seconds in (before, nothing for the first 20 seconds, and nothing at all on a TV short of memory), and while the picture for where you're seeking comes, the nearest one already made shows, dimmed, instead of an empty box.  Seeking fast to where you left off now shows pictures along the way.
- **▲ ▼ don't seek in movies and episodes.**  People press Down by habit: ▲ ▼ now bring up the bar, and ▼ with the bar up opens the chapters when the file has them.  **CH+ CH−** still skip 10 minutes, or go from chapter to chapter.
- **Sleeker buttons.**  Resume, From the start and the other buttons on a movie's page, and the tabs on My media and a show's page, are glass pills that turn solid white when picked, with no coloured ring.  The progress line in Resume is a hairline.
- **Dolby Vision for UHD Blu-ray remuxes (profile 7).**  LG TVs show profile 7 only as HDR10.  TiviBro now plays it as profile 8.1 through the converter, which the TV shows in Dolby Vision: the enhancement layer is dropped and the Dolby Vision metadata rewritten as it copies the video (nothing decoded), as dovi_tool's convert does.  On a TV with Dolby Vision, with the new converter (downloaded once).  **Settings > Playback > Dolby Vision 7 (UHD Blu-ray)** turns it off.
- **Huge portals browsed by category** (issue #118).  A Stalker portal with hundreds of thousands of titles (one has 233,000 shows) would take hours to read whole, a dozen at a time, and more memory than a TV has.  Over 40,000 titles (20,000 with Memory-safe playback), Movies or Shows now opens at once with the newest titles and every category, and a category's titles come when you open it (its newest 2,000), the way other players do it.  The background check for whether a portal has movies and shows no longer reads its whole list either.
- **▶ plays straight away, as on Plex.**  The Play button on a poster plays it: a movie from where you stopped, a show its next episode (on its page, ▶ on a season plays its first episode not watched).  From All movies or All shows, you come back to the grid after.
- **A movie you're part-way through has both Mark as watched and Mark as not watched** (which also forgets where you stopped), and **Remove from Continue watching**, as on Plex.
- Trakt lists named with Trakt already ("Trending movies on Trakt") no longer get "(Trakt)" again in Arrange shelves.

### In alpha 159

- **Stalker portals: movies play after TiviBro's helper starts again** (issue #118).  A portal built on an Xtream panel plays a movie only from the command its list gave, and the helper forgot those whenever webOS restarted it (on a TV short of memory, often), while Movies still showed every title from the copy kept on the TV: every movie then failed with no link.  The commands are now kept on the TV with the lists, and a movie whose command is missing tries the usual one and then the Xtream panel's.  When the portal really has no link for a movie, the player says so at once instead of retrying for half a minute, and the problem report shows what the portal answered.
- **Movies and Shows on a big portal: there at once, and it says how far it has come** (issue #118).  A Stalker portal sends a dozen titles at a time, so one with tens of thousands takes minutes to list the first time, longer than TiviBro waited: a fresh install showed no Movies or Shows tab until a later check, and nothing said anything was loading.  A provider with movie or show categories now gets its tabs at once (they still go if two checks in a row find nothing in them), TiviBro waits as long as the portal keeps sending, and the Movies or Shows screen and the corner chip say "Loading movies from the portal: 4,200 of 34,384" until they're in.  Asking again meanwhile (the phone app, opening Movies twice) waits for the same reading instead of starting the portal's pages over.  After that first time the list is kept on the TV and opens at once.
- **Categories keep their language when the name rules would make them the same** (issue #118).  The name rules take "HINDI | " off "HINDI | UPCOMING MOVIES", which left several categories all called "UPCOMING MOVIES".  When cleaning would give two categories the same name, they keep the provider's own.

### In alpha 158

- **The newer screens in Spanish, Portuguese and Russian.**  Everything added to My media, the player and Settings in the last few alphas now shows in your language: the Library shelf and its All movies, All shows and Collections pages (sorting, poster sizes, season counts), the movie and show pages and their buttons, Trakt and its lists, libraries, holiday shelves, arranging the shelves, seek previews, chapters, Skip intro and Up next, the copy picker, the subtitle position, brightness and weight, burn-in protection, and the background activity chip.  About 400 texts in each language.

### In alpha 157

- **The best copy for this TV.**  A movie you have more than once (a 4K remux and a 1080p, on two sources) plays the copy this TV shows best: one it can't play (AV1 on a TV without it) never, then the best picture (4K, Dolby Vision where the TV has it, HDR10), with a copy too heavy for an internet source (over 60 Mb/s from Google Drive or Dropbox) a step down.  The copy you were watching still comes first.  "N copies" on a movie's page (and Choose a copy in its options) lists them with what each is, where and how big, the best one marked, and says when a copy can't play here or is Dolby Vision 7 (UHD Blu-ray remuxes, which LG TVs play as HDR10).
- **Audio tracks, clearer and picked better.**  The player's Audio track list says each track's language, its sound (Dolby Digital 5.1, DTS-HD MA 7.1, AAC stereo) and its name in the file, with commentaries and described audio marked, for movies and episodes from files.  A commentary is never picked by itself, and a file that starts on one switches to the movie's own track.
- **Audio language: Original language.**  Settings > Playback > Audio language has a new choice: each movie's own language (from its details on TMDB), never a dub or a commentary.  Without details (a provider's title), the file's own first track, which is the original in most files.
- **Forced subtitles come on by themselves.**  A subtitle track flagged forced, or named Forced, Foreign parts or Signs, in the language you're hearing, comes on when no other subtitles are on: the lines for the parts spoken in another language.  Off in the Subtitles menu turns it off.
- **Old subtitle files read right.**  Downloaded subtitles saved in their language's old Windows code page (Polish, Czech, Hungarian, Russian, Ukrainian, Bulgarian, Greek, Turkish, Hebrew, Arabic, Baltic) showed garbled letters.  They come out right now.

### In alpha 156

- **Seek previews.**  While you seek in a movie or an episode (◀ ▶, the jumps, or the Magic Remote over the bar), a picture of the movie at that time shows over the bar, so you can see where you'll land.  The TV makes the pictures from the movie playing, one frame at a time: nothing of your library is read.  It's on by itself (Settings > Playback > Seek previews, or Red in the player); on a TV short of memory it skips 4K movies.  The audio converter on the TV is updated with it.  After the first picture, the TV keeps the movie's start and index in memory (16 MB at most, 4 MB on a TV short of memory), so the next pictures read only around their own frame.
- **Chapters on the bar, Skip intro and Up next.**  A movie or episode file with chapters shows them as marks on the progress bar, and their names as you seek.  Red > Chapters lists them with a picture of each, and CH+ CH− go from one chapter to the next.  Where the file marks an intro or a recap, "Skip intro" shows while it plays, and where it marks the end credits, "Up next" offers the next episode (or the next movie of a collection you play).  OK does it, Back hides it.  Nothing is guessed: a file without those chapters shows neither.  Settings > Playback > Skip intro and Up next.
- **Your audio and subtitle choice carries to the next episode.**  The audio track and the subtitles you pick in the player are kept for that movie or episode, and for the rest of its show.
- **Subtitle position, brightness and weight.**  Raise the lines (clear of a score bar or burnt-in captions), dim them (easier in a dark room, and on an OLED) or make them bold: Settings > Playback, or Subtitles > Size and style in the player.
- **Channel logos no longer flash over a channel that's starting.**  For a moment while a channel opened from Live TV, a column of channel logos could show on a blank screen.  The logos now hide with the rest of the screen.
- **A team reminder no longer "moves" every 10 minutes.**  When the guide named a game two ways, its reminder was moved to the channel it was already on, with a line in the log each time.
- **My media library grid:** ◀ from the first column opens the side menu.

### In alpha 155

- **A warning before the TV runs out of memory.**  TiviBro weighs what it holds (channels, guide sources, movies and shows) against the TV's memory, and reads the browser's own memory gauge where the TV has one.  When it's a lot, it asks once to turn on Memory-safe playback, or, if that's already on, points to what helps most (Settings > System > Fix a problem).  It never asks over fullscreen video, Not now waits 30 days, and Memory-safe playback set to Off is respected.
- **Search no longer loads every movie and show on a TV short of memory (issue #116).**  Opening Search loaded the provider's whole movie and show lists into the app, 41,000 titles on one 1 GB TV, and the TV closed TiviBro.  With Memory-safe playback on, the TiviBro service on the TV searches the lists it keeps and hands over only the matches.
- **One big guide source no longer stops the whole guide (issues #114 and #115).**  On a TV short of memory, when TiviBro closes while reading a guide source, that source is left out from then on and the others load, with a message saying which one.  Reload guide now tries it again.  Guide sources on such a TV also keep a day and a half ahead instead of three days, which is most of what a giant guide file holds.
- **Settings shows when a page goes on.**  A scroll bar down the right side, and "More below" (or "More above") with a fade where rows are out of view.
- **Movies and Shows stay in the menu when the provider stumbles (issue #117).**  One odd answer from a busy panel (an error page instead of the list of categories) counted as "this provider has no movies", and the Movies tab left the menu.  Now an answer that isn't a list means "couldn't tell", and a tab goes only when two checks in a row find nothing.
- **What's running in the background, on every screen.**  A small chip under the clock says what TiviBro is doing: loading the guide (from which source, how far), scanning a My media source, or fetching movie and show details from TMDB.  Several take turns.
- **Trailers play inside TiviBro.**  Trailer on a movie's page plays it over the page, and Back returns to the movie, where you were.  Yellow opens it in the TV's YouTube app instead.
- **Play a whole collection.**  Play the collection on a movie's page (or Red in a collection) plays its movies one after another, in order.  When one ends the next is offered, and starts after 10 seconds when Play the next one automatically is on (the setting that also plays the next episode, now in My media too).
- **My media's Library, easier to find and use.**
  - Movies and TV shows open on the Library shelf, at the top, instead of the shelf under it.
  - All movies, Collections and All shows have tiles of their own, not one more movie's poster.
  - Poster size in the library grid: Small, Medium, Large or Extra large (Red there, or Settings > My media > Library poster size).
  - All shows says how many seasons you have of each show, and sorts by Most seasons too.
  - Sort and filter in the grid showed its menu behind the posters, so choosing seemed to do nothing.  It's in front now, and the sort you pick is kept for next time.
  - Collections sort by Title, Most movies, Newest movie or Most recently added.
  - The focused poster in the first column is no longer cut off at the left.
- **A movie's page has new buttons.**  Rounder and lighter: Play (with how much is left when you resume), From the start, Play the collection, Trailer, and round Favorite and More options buttons named underneath.
- **My media's TV shows on the phone are posters.**  Shows and their seasons show as posters, like Movies, and a season's episodes as cards with their picture, air date, length and summary.

### In alpha 154

- **Settings, made easier to find your way around.**  Settings has 11 sections now, named for what's in them: Language, Playlists and accounts, Guide, Channels and groups, Playback, Movies and shows, My media, Reminders and watchlist, Parental controls, Appearance and System.  What used to be sections of their own are pages inside the section they belong to:
  - API keys, and Phone app and web editor, are in Playlists and accounts.
  - Channel and group names is in Channels and groups.
  - Audio and subtitles, and Remote and buttons, are in Playback.
  - Trakt is in My media.
  - Updates, about and diagnostics are System, with Backups and restore points at its bottom.
- **Fix a problem.**  The first row of System: channels that freeze, a channel that won't play, no guide or the wrong programmes, no sound, subtitles, missing movies or shows, and TiviBro closing or being slow.  Each says what to try first and has the settings that matter for it one press away.
- **Advanced view.**  It replaces Settings shown (Everyday or All), in Appearance.  Off, each page shows what most people change, and what people set once or only to fix a problem waits behind one Advanced row at the bottom of the page; on, every setting is in place.  If you had picked All, it starts on.
- **Rows that look like what they are.**  On / Off settings have a switch, settings with choices show the choice as a pill, pages have an arrow, headings stand out, and tips and facts look different from settings.  Each row shows the first sentence of its note, and the whole note shows under the list when you're on it.
- **An update you can't miss.**  When an update is ready, it's the first row of System, in green, and System has a green dot in the list of sections.
- **Two new settings.**  Playback > Memory-safe playback (Automatic, Always on, Off; discussion #95) holds less video in memory on TVs with 1 or 2 GB; Automatic is how it worked until now.  System > Report a problem in the menu puts Report a problem in the menu bar on release builds too.
- **The same Settings on the phone and in the web editor.**  The phone app shows the same sections, pages, switches and update banner, and the web editor has a Settings page of its own with every setting, the questions asked right there.
- **Subtitles remembered for each movie and episode.**  Turn subtitles on (or off) while watching something in TiviBro, and the next time you play it they come back the same way, in the same language, whatever Subtitles automatically says.  The last 600 titles are remembered on the TV.
- **Subtitle size and style from the player.**  OK > Subtitles > Size and style changes the size (Small to Extra large), the colour and the background (outline, see-through box or black box) right there, shown on the picture at once.  It's the same setting as Settings > Playback > Audio and subtitles.
- **Burn-in protection for OLED TVs.**  Left on the guide or a menu, the screen moves a few pixels every 90 seconds (never more than 4, slowly enough not to be seen), and after 10 minutes without a key press it dims until you press one; that first key only wakes it.  Fullscreen video is left alone.  Settings > Appearance > Burn-in protection: Pixel shift and dimming (the default), Pixel shift only, or Off.
- **My media: a movie's own page.**  OK on a movie opens it full screen instead of playing straight away, laid out like a show's page: its backdrop (or title art), details, summary, director and cast, and Resume (or Play), From the start, Trailer (TMDB's trailer, in the TV's YouTube app), Favorite and More options.  The other movies of its collection you have are underneath.
- **My media for big libraries: the library grid.**  With 25 titles or more, the Movies and TV shows tabs start with Library: All movies, Collections and All shows open as a grid of posters, nine to a row, to scroll down through.  The letters down the right jump to a letter (▶ from the end of a row onto them), CH+ and CH− go a page at a time, Red sorts (title, date added, release, rating) and filters (genre, decade, not watched yet, 4K), and Back from a title comes back to the same place.  Collections open as a grid of collections, each with its movies in order.  Every long shelf ends with See all, the same grid for that shelf.  Only the rows on screen are drawn, so thousands of titles scroll as fast as a few.
- **Titles sort the way people expect.**  "The", "A" and "An" in front are left out, and numbers go by their value: Mad Max, Mad Max 2, then The Matrix; Canyon 2 before Canyon 10.
- **My media: a show's own page, like Plex.**  OK on a show opens it full screen: its backdrop, details and summary, and its seasons as posters.  OK on a season shows its episodes as wide cards with their picture, title, air date and length, a ✓ once watched, and the focused one's summary underneath; OK plays.  A show with one season opens straight on its episodes.  Hold OK has the show's options on the seasons and the episode's on an episode, and Back goes to the seasons, then closes.  Hide spoilers is respected.
- **My media's TV shows: Recently added episodes and Recently aired.**  The TV shows tab has two new shelves: shows with a new episode file, newest first ("S13E02 added yesterday"), and shows with an episode that aired in the last 30 days, by TMDB's air date.  Each show is there once, saying which episode is new.  Red > Arrange shelves moves or hides them.  On a library from before this version, the shelves fill in over the first few minutes.
- **My media: every movie gets looked up, and more of them match.**  On a big library, one lookup that failed (TMDB slow for a moment, a network blip) ended the whole run, and the movies after it were never looked up and showed as unmatched, Ghostbusters and Top Gun among them.  Now a lookup that fails is tried again, then skipped for later, and the run goes on (a wrong token, or five failures in a row, still stops it).  A library's page says how many are Not looked up yet, apart from the Unmatched movies TMDB didn't know, and OK on it looks up just those.  Matching also takes a release named with more or less than TMDB's title when only one film of that year fits: "A Marvel Television Special Presentation - The Punisher One Last Kill", "Borat Subsequent Moviefilm", "Paul McCartney Man on the Run".
- **Season tabs are just the season's name (issue #110).**  On a show's own page, the episode count next to each season made the tabs busy; the count is still in the corner by the episodes.  Thanks to abada89.
- **The progress bar on live TV's quick panel spans the screen.**  It stopped at about half.
- **Google Drive: the key once, then any folder.**  Once a Google Drive library is on the TV, its key is used again for the next one: on the TV, Settings > My media > Add a library > Google Drive picks the shared drive and folder right there with the remote, the web editor has Use the key on the TV, and the phone app offers it before asking for the .json file.  The key still never leaves the TV.

### In alpha 153

- **A show's own page, like TiviMate's.**  Opening a show on the Shows screen fills the screen: its backdrop, details and summary at the top, its seasons as tabs with their episode counts, and the season's episodes as wide cards with their picture, length, air date, progress and a ✓ once watched.  It opens on the episode you're up to.  ◀ ▶ move along the cards, Up goes to the seasons, OK plays, Hold OK has the episode's options, Back closes the show.  Hide spoilers is respected.  Thanks to abada89 for the idea and the mock-up (issue #110).
- **Movies come back after a provider's outage (issue #110).**  A list the TiviBro service saved empty during an outage counted as current for good when the playlist only reloads when asked, so Movies stayed empty.  An empty saved list is never current now, and when the service has no movies at all, the app gets the list from the provider itself.  Thanks to abada89 for tracking it down and testing a fix.
- **Stalker portals: every show, with posters, and no more "too many requests" (issue #113).**  Many portals keep their shows in a shows section of their own, and TiviBro read only the few the movie section marks as series (58 of a category's thousand), and a show could open as "404".  It reads the shows section now (falling back to the old way on portals without one), with posters that are paths on the portal's own server.  TiviBro also asks a portal for at most 3 things at a time, waits and asks again when it answers HTTP 429, and goes one at a time for a minute after that, so the guide, lists and channels stop being refused.

### In alpha 152

- **Google Drive in My media.**  Add a shared drive, or a Drive folder, as a library: Settings > My media > Add a library > Google Drive points to the web editor and the phone app, which take a Google Cloud service account's key and let you pick the drive and folder (GD-M for movies, GD-T for shows, or the whole drive).  Google doesn't let TVs sign in to read Drive folders, so a service account (free, about 5 minutes once, steps in the web editor) is how it reads only what you share with it.  A shared drive is read in one quick listing, new files are found from Drive's own list of changes, and movies play through the TV with Range, so seeking works.  The key stays on the TV like a password: not in backups, logs or anything sent back.
- **A show's episodes by season.**  The seasons went on the left of the episode list (replaced by the show's own page in alpha 153).
- **No more closing again and again while the guide loads on a 1 GB TV (issue #112).**  A TV with 1 GB and 19,000 channels closed TiviBro four times in an hour while it read 14 public guide files during playback.  On a TV short of memory, the public guide now waits until nothing plays (even the first time), reads at most 6 country files (the countries with the most channels with no guide) and no sports files, and a guide that closed TiviBro once is paused instead of tried again.  Also, "Captions lined up with the picture again" is logged once a minute at most, not several times a second.
- **Stalker portals: every movie and show, not the first 10,000 (issue #111).**  Big portals send 10 to 20 titles a page, and TiviBro stopped at 700 pages.  It reads up to 4,000 now, and a page that fails is asked again instead of ending the list there.
- **Croatian, Serbian and Bosnian subtitles (discussion #109).**  Settings > Subtitle languages has all three, for Find subtitles on OpenSubtitles.
- **Movies and Shows Home is never empty when there are titles (issue #110).**  With a provider that doesn't say when titles were added, no TMDB token, nothing watched and no pinned category, every shelf was empty and Home said "Nothing to show yet".  It shows All movies (or All shows) then.
- **A provider's empty answer no longer wipes the movie list.**  A provider mid-outage can answer with an empty list; that was saved over the one you had.  Now an empty answer keeps the last list, and when the provider can't be reached and there's nothing kept, you see why instead of an empty screen.
- **My media's Search tab shows a magnifier.**  It showed a crossed box on the TV (its fonts have no ⌕); the magnifier is drawn now.
- **Green rescans what the tab holds.**  On the Movies tab it scans the libraries with movies ("Looking for new movies on GD-M"), on TV shows the ones with shows ("Looking for new episodes"), on Home all of them; the button says which.
- **The Movies tab's Red menu has no Needs review.**  It opened TV episodes TiviBro couldn't place; it's on Home and the TV shows tab, called Episodes that need review.

### In alpha 151

- **Movies and shows load again with the playlist (issue #110).**  A playlist set to reload when TiviBro starts (or only when asked) kept the first movie and show lists it ever got from the helper, so new movies never came in.  Now whenever the playlist loads again from your provider, its movies and shows are fetched again too.

### In alpha 150

- **Live TV uses far less memory.**  Channels were taken apart for playback in a background worker, whose memory was only cleaned up every few minutes: on an LG C2, TiviBro climbed from 190 to 380 MB and back on an HLS channel, and 136 to 203 MB on a TS one.  Now that's done on the page, and it stays flat at 160 to 180 MB (HLS) and 145 to 155 MB (TS), with no dropped frames or stalls.  Less memory in use means fewer slowdowns and restarts on TVs with 1 or 2 GB.
- **A rescan no longer looks up every TV show again.**  Each rescan marked all of a library's shows as needing details, so Green (or a new file found by itself) started "Fetching details: 700 shows to go".  Now only a show the scan brought new episodes to is looked up.

### In alpha 149

- **New media shows up by itself, like Plex.**  TiviBro takes a quick look at each library when it starts, when you open My media and every 15 minutes: one small request each (Dropbox's list of changes, a WebDAV folder's listing, a DLNA server's update number), nothing kept in memory but that one answer.  Only a library that changed is scanned, quietly, then "3 new movies on GD-M".  Not while something plays.  Settings > My media > Look for new files: every 15 minutes, every hour, every 6 hours, or only when you press Green.
- **Search My media.**  A Search tab beside Home, Movies and TV shows (and Red > Search My media): type a few letters of a movie or show, a collection or a director, and the results take the shelves' place.  Back ends the search.
- **Recently watched on every tab.**  The Trakt shelf of what you watched lately is on Movies (its movies) and TV shows (its shows) too, not only Home.
- **The phone app's Settings shows a library's or list's name as its page title**, not code.
- **Scrolling a shelf to the right is smooth.**  A tile reused for the next title slid across the whole row behind the others; now it appears in place.

### In alpha 148

- **HDR10 and HLG are read from the video itself.**  Many web releases keep the colour setting only inside the video, not the file's header, so only Dolby Vision showed beside the year.  TiviBro now reads it where the TV's decoder does (the HEVC stream's own settings), so HDR10, HLG and SDR show as Plex shows them.  Movies are looked at again once to pick this up.
- **Wide films say 1080p.**  A 1080p film in cinemascope is 1920 x 800, and was called 720p; the width counts now.  MP4 files read their height right too (they gave the width).
- **Upcoming movies are new movies.**  TMDB lists re-releases in theaters (Dune, Spirited Away, Terminator 2) as upcoming; Upcoming movies and Now playing in theaters now leave out anything first released more than a month (or four months) ago.

### In alpha 147

- **Connecting Trakt shows a QR code.**  Scan it with your phone's camera: Trakt opens with the code already filled in, so you only sign in and choose Yes.  The code itself is larger too.
- **All of your Trakt history comes in.**  Trakt now sends its watched lists a page at a time and without the episodes, so only your first 100 movies and none of your episodes were marked.  Now every page is read, and each of your shows that Trakt says you watched is asked for its episodes (on one TV: 249 more movies and 35 episodes).  Long Trakt lists and watchlists come in whole too.
- **Continue watching follows Trakt.**  What you paused in another app that uses Trakt is in My media's Continue watching, at the place you stopped, when it's newer than where you stopped here.  And where you stop partway here goes to Trakt, so other apps can carry on from there.  The TV shows tab's Continue watching, and the phone, resume from the library's place too.
- **Trakt's lists sit above TMDB's.**  A Trakt list you add goes above TMDB's lists on its tab, even after you've arranged the shelves.
- **Adding a Trakt list, all in one place.**  Settings > Trakt > Add a Trakt list has your watchlist and recommendations, Trakt's charts for movies and for TV shows, popular and trending lists, a search, and a list's link.  Each list says what it holds (12 movies, 3 shows), goes on the right tab by itself (movies on Movies, TV shows on TV shows, both on Home), and one already on My media is marked ✓.  The web editor has the same, with Popular and Trending lists buttons.
- **Recently watched from Trakt.**  A shelf on Home of what you watched lately, here and in other apps, newest first.  It's added for you once and updates after each sync.
- **Arrange shelves says when there's more.**  "▼ 6 more below" (and above) at the edge of a long list, so the shelves past the bottom aren't missed.
- **Recently added on Home again.**  A library scanned all at once had every file "added" at the same moment, so Recently added was empty.  It now goes by the file's own date from Dropbox or WebDAV for that first scan (rescan the library once to read the dates), and Sort by date added does too.
- **Running times in hours and minutes.**  "1 h 32 min", not "92 min", on My media, Movies on now, the guide's movie details, Resume and the phone.
- **Trailer Park Boys is a TV show again.**  A file was taken for a trailer or sample when the word was anywhere in its name, so a show called "Trailer Park Boys" went to Excluded files.  Now only a name that ends that way is ("Frozen-trailer", "x264-SAMPLE"), and an episode called "The Trailer" stays an episode.  Rescan the library to bring them back.
- **More TV shows match on their own.**  A name written differently ("Gilgo Beach Killer - The House of Secrets" for "The Gilgo Beach Killer: House of Secrets", "PLUR1BUS" for "Pluribus"), "Love on the Spectrum U S" as the US one, and of several shows with one name ("Damaged", "Victoria"), the only one whose seasons hold the episodes you have.  Shows that found no match before are looked up again.
- **Settings > My media counts your TV shows straight away**, not 0 until My media was opened.
- **My media's shelves can't slide out of view.**  If the shelf area was ever scrolled by itself, the shelves went blank under their titles; now it snaps back as you move.

### In alpha 146

- **Trakt.**  Settings > Trakt connects your Trakt account with a code you enter at trakt.tv/activate on your phone or computer (no password on the TV).  What you finish on My media goes on your Trakt history, and what you watched in other apps shows as watched here, so Next up and Not watched yet follow along.  Each is a switch, and Sync now does it at once.
- **Trakt lists as My media shelves.**  Your watchlist, Trakt's charts (trending, popular, most anticipated, box office, most watched), its recommendations for you, and any public list, added the way Radarr and Sonarr take them: paste the list's link, type NAME/LIST, or search Trakt's lists by name.  Each list holds movies, TV shows or both, goes on the matching tab, shows only what you can watch, and has its place in Arrange shelves.  On the TV, in the phone app and in the web editor.
- **My media libraries, like Plex.**  Settings > My media lists your libraries with what each holds, how many movies and shows, how many are unmatched and whether it's scanning.  Each library has its own page: Holds (movies, TV shows or both), its name, **Show on Home**, Scan now and Restart scan, fetch details, **Unmatched movies** with Fix match, shows that need review, excluded files, and Remove.  Sorting, arranging shelves and the details language moved to **Display and shelves**.
- **The web editor's libraries.**  Each library card shows its counts with a matched bar, Show on Home, Rename, Scan now, Fetch details and **Unmatched**, a list where you type a title, search TMDB and pick the right movie: the quickest way to fix many at once.
- **Install the update stands out.**  In Settings > Updates, **Install … now** is in your theme's "go" colour with a **NEW** badge, filled in when you're on it, so it isn't lost among the rows.
- **Arrange each tab on its own.**  With movies and shows, Settings > My media has **Arrange Home shelves**, **Arrange Movies shelves** and **Arrange TV shows shelves**, and the web editor lists the shelves under each tab (moved within it).  Red > Arrange shelves on My media arranges the tab you're on.
- **You can see when details are being fetched.**  While TMDB is looked up, My media shows "Fetching details: 120 movies and 340 shows to go" under the clock, and Settings > My media has the same line.
- **Each tab says what it does.**  On the TV shows tab, Yellow is **Fetch show details** and looks up shows only; on Movies it is **Fetch movie details**; on Home it does both.  Red's sort on the TV shows tab sorts shows.
- **My media: every TV show.**  Only the first 200 shows came through (735 on one library); now all of them do, and the TV shows tab counts them all.
- **The phone app's My media no longer lists Browse**, the TV's row of tab cards, as a shelf.

### In alpha 145

- **My media: Home, Movies and TV shows.**  With both movies and shows, My media has tabs at the top: Home, Movies, TV shows and Favorites, with counts.  Home mixes them: Continue watching, a Browse row with a card for each tab, holiday lists, recently added, Pick of the day and TMDB's Trending, each tile marked Movie or TV.  Movies has only movie shelves (collections, genres, decades, 4K and HDR and the rest), TV shows has Next up, every show and TMDB's TV lists, and Favorites has your favorite movies and shows.  Up from the first shelf reaches the tabs, Left and Right switch them.  Arrange shelves arranges the tab you're on.  With only movies or only shows there are no tabs, as before.
- **My media matches even more on its own.**  Checked on a real library after alpha 144 (Minecraft, Moana and Superman found, 131 unmatched movies down to 15): a film TMDB dates by another release (The Evil Dead, 1981 in its folder and 1983 on TMDB) is found by the year it was asked for, and of two films of one name where only one has votes, that one is taken.  Shows: a country in the name ("Big Brother (US)", "Euphoria (US)") picks that country's show, "Murder" finds "Murders", and of two shows of one name the one written exactly as the folder has it.  What still had no match is looked up again.
- **My media: the title, facts and summary stay readable over bright backdrops.**  The dark side of the backdrop reaches further, the text column is narrower, and the text has a soft shadow.
- **Info twice shows what's on in full (discussion #36).**  Watching a channel fullscreen, Info shows the short panel as before; Info again opens the programme's details under it: what it is (movie, series, sports), its year, season and episode, TMDB's line for a movie or series, and the summary.  Hide spoilers still applies.  Info a third time goes back to the short panel.

### In alpha 144

- **My media matches more movies on its own.**  Folders named by Radarr or for Plex: a TMDB or IMDb ID in the folder or file name ("{tmdb-1061474}") is used as it is.  Otherwise the file's own name is tried too (Radarr names it for TMDB's title, so "Minecraft The Movie (2025)" holding "A Minecraft Movie (2025)" is found), a year off by one is accepted (Moana, 2026, in a 2025 folder), and of two films with one name and year the far better known one is taken (Superman, 2025).  Movies that found no match before are looked up again.
- **TV shows match on their own more often too.**  Sonarr and Plex folder names like "Severance (2022)" are read as the name and its year (the year was being searched as part of the name), a TVDB, TMDB or IMDb ID in the name is used, a first airing a year off is accepted, and of shows sharing a name the far better known one is taken.  Shows that found no match before are looked up again.
- **My media shows 4K, Dolby Vision, HDR10 or HLG beside the year.**  Read from the movie file itself the first time you stop on it (a few small reads, not the movie), so it's right even when the file name doesn't say.  The 4K and HDR shelf uses it too.
- **A TV shows only source offers Fetch show details** (on the TV and in the phone app), not Fetch movie details.  A source with both offers both.

### In alpha 143

- **Arrange shelves with the remote.**  On My media and the Movies and Shows homes, OK picks a shelf up, Up and Down move it, OK puts it down, and Left or Right switches it on or off.  Saved as you go.
- **My media only offers shelves that fit what you have.**  With only movies, no TV shows or TV lists in Arrange shelves, the web editor or Red.
- **My media: new shelves.**  Pick of the day, Not watched yet, Highly rated you haven't seen, a shelf for each collection (every Toy Story you have, in order), each director you have three or more of, and each decade, 4K and HDR, Under 90 minutes and Long movies.  Each can be moved or switched off.  Movie options can mark a movie watched or not watched.
- **My media: backdrops without the title printed on them.**  Your movies' details are refreshed once, quietly, for these and the collections and directors.
- **Public guide fill-in now covers channels you pointed at a guide channel that has nothing scheduled.**  Before, picking a guide channel by hand (Assign guide, the web editor, Smart match) kept the fill-in away from that channel even when the pick had no programmes.  On one real playlist that was 278 channels, local stations among them.
- **My teams leaves out replays.**  A game the guide says was shown before (a Tuesday morning replay of Saturday's game) is no longer listed as the next game.
- **Hide channels with no guide information waits for the guide.**  While the guide is still loading, public fill-in included, it says so instead of hiding channels that are about to get a guide.  The phone app's Hide ones with no guide and the web editor's Without guide data filter say so too.
- **Phone app: Turn off.**  The remote has a power key that turns the TV off (after asking), and the TV's menu on the home screen has Turn off when it is on.
- **Guide: a long programme title no longer runs under the clock.**
- **OpenSubtitles search lists subtitles for the right film.**  Its search is loose, so Planes, Trains and Automobiles also brought back Jack and Jill and Withnail and I.  Results are now matched to the title (and the year, season and episode when known): the right film's first, other films' left out when there are enough.
- **Problem reports leave out a few more details of your connection.**

### In alpha 142

- **My media, redone like Movies on now.**  The title you're on fills the top: its backdrop, its title logo, the year, running time, genres, TMDB rating and picture quality, the plot, and where you stopped.  Posters are bigger, and each shelf says what's in it and how it's sorted.
- **My media: sort any way, and turn it round.**  Red > Sort: movies by title, release date, date added, rating or running time, TV shows by title, first aired, date added or rating, and **Reverse the order** for each.  Also in Settings > My media, the phone app and the web editor.
- **My media: a shelf per genre, Recently added and Top rated.**  Red > **Go to a shelf** jumps to any of them.
- **My media: TMDB's lists, with only what you can watch.**  Trending this week, Popular, Airing today and Top rated on TMDB (Now playing in theaters and Upcoming can be switched on), showing the movies and shows you have, and movies on your live channels now or soon (OK watches, or sets a reminder).  A list with nothing to watch stays out of the way, and movie lists only show if you have movies, TV lists only if you have shows.  Only TMDB's list comes to the TV; nothing about your library is sent.
- **My media: holiday lists.**  Christmas, Thanksgiving, Halloween, Fourth of July, Easter, St. Patrick's Day, Valentine's Day and New Year's movies, from a month before the day until a week after.
- **My media: arrange the shelves.**  Red > **Arrange shelves** moves any shelf up or down and switches it off.  Also in Settings > My media and the web editor.
- **My media: one tile per movie.**  The same movie on two sources is one tile, playing the copy you were watching, else your preferred source, else the best picture.  Movie options > **Choose a copy** picks another.  With more than one source, Red > **Show** narrows My media to one.
- **Movies and Shows have a home, like My media.**  The title you're on large at the top over its backdrop, with its details, and poster shelves: Continue watching, My list, Recently added, TMDB's lists (Trending, Popular, Top rated, Airing today for shows; Now playing and Upcoming can be switched on) and holiday lists, showing only your provider's titles that are on them, and the categories you pin.  Green opens all categories (the list as before), where Hold OK pins one.  Red: the order, See all (a shelf as a wall of posters), Go to a shelf and Arrange shelves.  Settings > Movies and shows > **Movies and Shows open on** brings back the category list if you'd rather.  My media's lists and these are kept apart: each only shows its own titles.
- **Movies and Shows: order by release year, and Reverse the order.**  In Settings > Movies and shows and Red on the home.
- **The movie player's bar runs the full width.**  For My media, movies and catch-up.  My media movies show their name once, then the year, running time, genres and rating, with the poster.

### In alpha 141

- **The guide loads again.**  In alpha 140 the guide stopped short whenever it had to be read (the first start, or once it was due to be read again), and the listings never came.

### In alpha 140

- **A 1 GB TV with Network set to Direct no longer reads the whole guide while a channel plays (issue #93).**  With Direct, TiviBro reads the guide itself instead of the helper, and on a TV short of memory that is too much on top of the video: one closed at 59% of the guide.  Now that load waits until nothing plays (Reload guide still works at once), and the guide the helper saved while the network was on Automatic stays on screen meanwhile.
- **Arrange shelves with the remote.**  On My media and the Movies and Shows homes, OK picks a shelf up, Up and Down move it, OK puts it down, and Left or Right switches it on or off.  Saved as you go.
- **My media only offers shelves that fit what you have.**  With only movies, no TV shows or TV lists in Arrange shelves, the web editor or Red.
- **My media: new shelves.**  Pick of the day, Not watched yet, Highly rated you haven't seen, a shelf for each collection (every Toy Story you have, in order), each director you have three or more of, and each decade, 4K and HDR, Under 90 minutes and Long movies.  Each can be moved or switched off.  Movie options can mark a movie watched or not watched.
- **My media: backdrops without the title printed on them.**  Your movies' details are refreshed once, quietly, for these and the collections and directors.
- **Problem reports leave out a few more details of your connection.**

### In alpha 139

- **Quicker moving around on big playlists.**  Going down the guide's groups, down and across the guide and paging through it, Settings and Search do less work on each press: a group's channels are found without looking through the whole playlist, the date at the top of the guide is written out once a day instead of on every move, the details above the guide are measured once per frame, the language is worked out once, and rows only change the words that changed.  On a 15,000 channel playlist with the CPU slowed to a TV's, the app's own work per press dropped by about half in the guide.

### In alpha 138

- **Stalker portals whose channels are HLS play (issue #88).**  Some portals link each channel to an HLS playlist (".../mono.m3u8") while the channel's own command doesn't say so.  TiviBro asked for MPEG-TS, got a playlist, and every channel ended at once, in the built-in player and the TV's.  Now the helper notices the link is HLS and TiviBro plays the channel that way straight off, and remembers it for that channel.

### In alpha 137

- **Movies on now: what's on now stands out.**  Each poster says whether the movie is on: the guide's **LIVE** badge and a progress bar for one playing now, or how soon it starts ("IN 35 MIN", or its time) on a quieter poster for one starting later.  The shelves say what's in them in plain words ("Playing now · 9 movies, join in progress", "Comedy · 3 playing now, 2 starting soon"), and in a genre shelf the ones playing now come first.  The top says "Playing now · 25 min left" or "Starts at 8:30pm · in 35 min".  The phone app's On now tab says it the same way.
- **Back from a movie goes back to Movies on now.**  Watching a movie from Movies on now and pressing **Back** went to the guide; now it comes back to Movies on now, on the same movie.
- **Mixing playlists: choose where each playlist's channels show up.**  With several playlists on, each other playlist's page in Settings > Playlists has **Mix into the first playlist**, with a switch for All channels, Favorites and your groups, My teams, Events by time, Movies on now, Recently added and Search.  All are on, as before, so nothing changes until you switch one off.  Off only leaves that playlist out of that place: a channel of it already in one of your groups is kept, out of sight, and comes back when it's on again.  **Mixing playlists** on the Playlists page shows them all.  The same rows are in the phone app.
- **The phone app's guide tells you what's on.**  What's on now on each channel has two lines of its description (the guide's, or TMDB's summary), and the guide's marks: Movie, Sports, News, Kids or Documentary, **NEW**, and the season and episode.  A tap opens the programme in full: the picture, the episode's own title, playing now or when it starts, its facts, the whole description, **Watch on TV**, **Watch from the start** on a catch-up channel, a reminder, other showings in the week ahead, and the channel's schedule (also the channel's logo).  A channel's schedule shows two lines of each programme's description, and a tap opens it in full.  The TV sends descriptions for a whole page at once, so the guide doesn't get slower.
- **Phone app: passwords and passphrases are easier to get right.**  Every password, passphrase and key box has an eye to show what you typed, uses the phone's password keyboard (no suggestions, autocorrect or added spaces) and drops a line break.  A new backup file's passphrase is typed twice and must match, and the box's hint no longer runs out of it.

### In alpha 136

- **My teams: games on now stand out.**  In the guide's My teams, a game that has started is tinted in the theme's sports colour, and the **Starts …** line before a game still to come is quieter, so you can tell at a glance which games are on.  It follows the theme, like the guide's category colours.
- **Right onto a game, then Left, puts the guide back where it was.**  Back onto a programme that's on now, the guide stays at now instead of jumping to where that programme began: an event channel's **Starts …** line begins days earlier, so the guide went back to that day.
- **My teams: every channel says "Starts …" the same way.**  Event channels said "Starts 8:00pm: …" while team channels and sports networks said "Next game 8:00pm: …" for the same game.  Now they all say **Starts**.  A channel whose guide has the game as a real programme says its own start, so "Starts 4:15pm" never sits over a block that ends at 4:15.

### In alpha 135

- **My teams: the same title on sports networks too.**  A channel that isn't a team's own (ESPN, a regional sports network, a local station) says **Next game …** before the game, and that line still had the guide's own wording ("NCAAF: College Football: Michigan at Oregon") and time.  It now uses the game's one title and start, like the other channels showing it.
- **What the TV tried, in the phone app too (issue #87).**  Adding a playlist from the phone app that fails now has **What the TV tried** under the message, like the web editor: the TV's log of each try, with logins masked.

### In alpha 134

- **No "TiviBro hit an error" when a channel moves to the TV player (issue #91).**  When the built-in player lost its picture buffer and TiviBro moved the channel to the TV's own player, the built-in player could still try to say "done" after it was closed, and that showed as an error, on webOS 4 especially.  The channel always went on playing; now there's no error either.
- **My teams: one game reads the same on every channel.**  A game on several channels kept each channel's own wording and time ("Michigan Wolverines vs Oregon Ducks" at 3:30, "Oregon Ducks Michigan Wolverines" at 3:25, "NCAAF: College Football: Michigan at Oregon").  Each channel keeps its row, but now they all say the two teams in full with the visitors first ("Michigan Wolverines at Oregon Ducks"), and "Starts …" uses the time most channels give.  A real programme keeps its own times.
- **The network helper's secret, after webOS restarts the helper.**  webOS can restart TiviBro's network helper on its own, and it then has a new secret.  TiviBro kept the old one, so the web editor, the phone app and channel lists were refused until TiviBro was opened again.  Now TiviBro notices and asks the helper again.
- **Errors in plain words.**  "helper answered 403", "HTTP 502" and raw connection errors now say what happened and what to try, in your language.
- **What the TV tried, for a playlist that won't add (issue #87).**  Adding a playlist from the web editor that fails now has **What the TV tried** under the message: the TV's log of each try, with logins masked.
- **Empty groups say why.**  An empty Favorites says how to add one, a group whose channels are all hidden says where to show them again, and a group your provider sends empty says so.
- **Larger text on small TVs.**  On a 32-inch or smaller TV, whose screen shows TiviBro smaller, the lists' text starts at Large the first time.  Settings > Appearance > Text size changes it.
- **A backup update-signing key.**  Updates now also install when signed with a second key kept offline, so losing the build's key can't leave TVs stuck on an old version.

### In alpha 133

- **The guide's category colours follow the theme.**  Movies, sports, news, kids and documentaries take their colours from the theme, and none is close to the theme's accent (the focused programme) or to another category, so a green sports bar never sits next to a green focus on Terminal.  Your own mix keeps the usual colours unless your accent is close to one.
- **The quick menu no longer outlines the channel playing in red.**  The red frame looked like the selection and ignored the theme; the channel playing now has a ▶ before its name, in the theme's colour.
- **Search settings finds settings only.**  Your channels (No guide wanted), your teams and the like were listed as settings, and API keys showed up again under every page that links to them.  Now each setting is listed once, by the shortest way to it.
- **Open-source licenses and credits.**  Settings > Updates, about and diagnostics has a page listing TiviBro's own license (MIT), every library it is built with and its license, FFmpeg's source for the audio converter, and the services and data it credits.  The phone app has the same for its own parts behind the ⓘ at the top of its first screen.  `THIRD-PARTY-NOTICES.md` (in the repository and inside the TV app's package, with TiviBro's license) holds the details.
- **More of TiviBro in Spanish, Portuguese and Russian.**  About seventy settings and messages added since alpha 120 (the clock, where lists open, Up and Down in fullscreen, the DNS choice, the order of movies and shows, asking when a channel is slow, and others) were still in English.
- **"helper answered 403" on some TVs (issue #89).**  The network helper only answers TiviBro itself, and tells it apart from web pages by where a request says it comes from.  Some webOS versions name TiviBro's page in a way it didn't expect, so the web editor's QR code and Report a problem were turned away.  Now only web sites are turned away, and if the helper ever refuses a request, the message says what it saw instead of "helper answered 403".
- **Stalker portals whose channels all ended at once (issue #88).**  Many portals give the link to a channel with the channel itself left out ("stream=" with nothing after it), so every channel played "Stream ended, reconnecting".  TiviBro now fills it in, like other players do.
- **The QR code for the phone, and the helper, after a slow start (discussion #60).**  On a TV just switched on, the network helper can answer after TiviBro has stopped waiting for it.  TiviBro then ran the whole session without it: no QR code on the first screen, and the guide not loaded.  Now it takes the helper whenever it answers, and the QR code, the web editor and the phone app connection come back by themselves.
- **The web editor no longer gets stuck "already in use".**  Started twice at once (TiviBro opening twice in a second, or the first screen and the phone app asking together), the helper lost track of the first editor, and every later start failed with "Port … is already in use" until the TV was restarted.  Starts now take turns.  When another app really holds the port, the message says where to pick another.
- **Clearer messages when an answer can't be read.**  The report service and the network helper answering with an empty reply or a web page used to show the browser's own "Unexpected token in JSON at position 0".  Now it says which it was, and that a firewall or sign-in page may be in the way.
- **Tidying.**  Code nothing used any more is gone (an unused setting, four helper functions and some old styles), and translations of text the app no longer shows.

### In alpha 132

- **Search settings in the Settings menu.**  The first row of the menu, with a magnifier, for anyone who doesn't know about Yellow.  It opens your last search, or asks what to look for.
- **The channel keeps playing in Search too.**  In the corner right of the results, with what's on.  Hold OK on the filters (or a past search) goes back to it in fullscreen; on a channel or programme result Hold OK is still its options.
- **Back to fullscreen from Settings.**  With the channel playing in the corner of Settings, **Hold OK** (or a click on the picture) goes back to it in fullscreen, on the screen you came from.  The corner says so under what's on.
- **Holding ◀ in the guide, take two.**  On the TV a held ◀ at now still went to the groups first: its repeats only start after more than half a second.  Now TiviBro looks whether ◀ is still down a quarter second after the press: still down, it goes back in time; let go, the groups open.
- **A team's reminder follows its game.**  A reminder set for a game on one channel (often an event channel slot) fired for whatever that channel showed by then, after the provider had given the slot to another game.  Now team reminders are checked against the guide as it is: a game that moved goes with its new channel and time, and one that's nowhere in the guide any more is dropped, with a message saying so if it was due.

### In alpha 131

- **Stream info shows an HLS channel's real bitrate.**  Many providers' playlists don't state it, so Details said "0 kbps".  It's now measured from the stream itself, the size of each piece over how long it plays.
- **Settings keep the channel playing.**  Like TiviMate, the channel you were watching carries on in the top corner of Settings, with its name and what's on beside it, and the settings sit below at full width, so no row is narrower or hidden.  Changing the buffer profile, player engine, stream format, connection or HDR starts the picture again with the new setting.  It stops, as Settings used to, for the set-up screen, the tour and the speed test, and on a TV short of memory for a channel list or guide reload or a My media rescan.
- **Search settings (discussion #60).**  Yellow anywhere in Settings: type a word ("subtitle", "clock", "DNS") and every setting with it in its name or note is listed, with where it lives.  OK on one goes straight there.  Words in your language and in English both work.
- **Four more themes.**  Graphite, GitHub Dark and Ayu Dark are crisp near-black themes with bright text, and Terminal is green phosphor on black, with a monospace clock, a blinking cursor and $ before the Settings headings.
- **Holding ◀ in the guide goes back in time again.**  At now, the first press opened the groups straight away, so a held ◀ went on to the side menu.  A press at now now waits a moment to see whether it's a hold: a press opens the groups, a hold goes back through what was on.
- **A team's reminder goes by the time most channels give.**  When channels carrying the same game disagree on its start (one says 7:00, two say 8:00, usually a guide an hour out), the reminder is set for the time most of them agree on, on one of those channels, and one already set at the odd time is moved.  A tie keeps the earliest, so a game is never missed.

### In alpha 130

- **Closed captions come back after a jump in the stream's clock.**  When a channel's timestamps jumped (the provider restarting its encoder, a gap, the clock wrapping), the picture's timeline carried on but the captions kept the stream's new clock, so none showed until the stream was reconnected.  Captions are now lined up with the picture again when the two drift more than 10 seconds apart.
- **The phone app's guide gets posters for every TV show it lists.**  The TV only looked a show up on TMDB once it was focused on the TV's own screen, so the phone showed posters only for shows you'd already landed on there.  Now the shows the phone lists are looked up in the background, after whatever the TV's screen asks for, and their posters are there the next time the phone loads that part of the guide.
- **College basketball in My teams.**  Men's college basketball is a league of its own in Settings > Channels and groups > My teams: every FBS school, and the main Division I programs without FBS football (the Big East, the West Coast Conference, the Atlantic 10, the Missouri Valley, the Horizon League, the Ivy League and more).  Football and basketball are followed separately.  A listing like "Purdue Boilermakers vs Michigan State Spartans" that doesn't say the sport goes to the sport in season.  When both are in season, the same game listed elsewhere with its sport decides first, then the school's other games that week (a school plays football once a week, usually on a Saturday).  When nothing tells them apart, it counts for both.  Women's games, hockey and other sports stay out.

### In alpha 129

- **My teams leaves out a school's basketball game that doesn't say what sport it is.**  An event channel named "Purdue Boilermakers vs Michigan State Spartans" (a Friday basketball game) showed up for Michigan State football.  A school plays football once a week, so a game that doesn't say football is now left out when the same school has another opponent within six days whose game does say football, or is on a Saturday when this one isn't.
- **Settings, reorganised so each thing is where you'd look for it.**  Nothing was removed; some settings moved:
  - New **Audio and subtitles** section: audio language, fallback language, surround sound, converting sound the TV can't play, subtitles automatically, closed captions and caption size, subtitle colour, size and background, and the OpenSubtitles rows (all from Playback).
  - New **Movies and shows** section: Order movies and shows and Hide spoilers (from Appearance), Play next episode automatically (from Playback), and Movie details and Series details from TMDB (from Guide).
  - **Guide** now has a **How it looks** part: OK on a channel in the Guide, row size, two-line programmes, dim past programmes, mark what's on now, colour by category, channel names and catch-up marks (from Appearance).
  - **Playback** keeps the buffer, player, catch-up steps (now **Catch-up and seeking**) and switching channels; **When a channel stops working** and **Ask when a channel is slow to start** joined **Switching channels**, and the buffer meter rows sit with the buffer.
  - **Appearance and start screen** starts with **Start and navigation**: start screen, where lists open, the Channels screen in the menu, **Turn on last channel at launch** and **Preview on the Channels screen** (from Playback), and **Press Back twice to exit**.
  - **Reminders and watchlist** has **Hold notices during movies** (from Playback).
  - **Channels and groups** keeps sorting at the top; the switches for the special groups (All, Recent, Favorites, Movies on now, Events by time, Recently added, groups your provider adds later) are on a **Groups in the list** page, with **My teams** and **Event channels** still pages of their own beside it.
  - The TMDB token lives only in **API keys**; My media and Movies and shows link to it.
- **DNS on the first setup screen (discussion #60).**  The setup screen has the same DNS choice as Settings > Playlists, so a provider the TV's own DNS can't find can be reached before there is any playlist.  ◀ ▶ pick one; typing your own server asks for its address.
- **Adding a playlist that won't log in says the same thing every time, and shows what each try got (issue #87).**  When both http and https fail, the server's own answer (like "Not found" or "refused access") is the one shown, whichever you typed, instead of whichever was tried last.  A port that only speaks http is no longer called a certificate problem.  The message on the TV, in the web editor and in the phone app also lists what http and https each said, with the port but not the server's name.
- **The phone app finds a TV that moved to another address (discussion #36).**  When the router gives the TV a new address and the TV doesn't answer the app's broadcast (some routers and mesh systems block them), the app now asks every address on your network directly, at most every two minutes, and keeps the pairing.  And the TV card's menu has **The TV's address** to type it by hand: only an address where the same TV answers is kept, so nothing has to be paired again.

### In alpha 128

- **Zapping goes on from the channel you switched to (discussion #60).**  After switching to a channel from the recent channels row (or anywhere but the list), CH+ and Up went on from the channel before it.  Now they go on from the one playing.
- **Up and Down in fullscreen can go the other way (discussion #60).**  Settings > Remote and buttons > Up and Down in fullscreen: Up to the channel above (as before) or the channel below.
- **Movies and Shows: Recently added (discussion #60).**  A Recently added category with the newest 100 titles, newest first, when the provider says when each was added.
- **Movies and Shows: pick the order (discussion #60).**  Settings > Appearance and start screen > Order movies and shows: the provider's order, recently added first, name A to Z, or rating.
- **Movies and Shows: each title's category where they mix (discussion #60).**  In All, Recently added, My list and Continue watching, each title's row says which category it's from.
- **Trailers (discussion #60).**  A movie whose provider gives a trailer has Watch the trailer in its options (hold OK), which opens it in the TV's YouTube app.
- **The phone app: a TV turned off shows as off, not as starting.**  A TV that stays on Wi-Fi while off still answers on LG's own service, which the app took for a TV turning on ("TiviBro's connection starting").  Now a TV that was on and stops answering shows as "Off (standby)", and only a TV that was off and starts answering shows as starting.

### In alpha 127

- **TiviBro's phone connection starts right after the TV restarts.**  Alpha 126 started it the moment the TV's power state said it was on, but most TVs don't let an app watch that, so after a full restart the phone app waited up to five minutes.  Where the power state can't be watched, it now starts as soon as the TV's network is up.
- **The phone app says a TV in standby is off.**  A TV that stays on the network while off (Quick Start+, or a USB network adapter's Wi-Fi standby) kept answering the phone app, which showed it as on.  The TV now tells the app its power state, so standby shows as "Off (standby)", and Turn on waits for the TV to really be on.
- **Português (Portugal).**  Portugal's Portuguese is its own language in Settings > Language: the Brazilian translation with Portugal's words (ecrã, telemóvel, Definições, ficheiro, utilizador, "A carregar").  A TV set to Portugal's Portuguese gets it automatically; other Portuguese stays Brazilian.

### In alpha 126

- **DASH channels go back inside their own last minutes (issue #85).**  A DASH channel that keeps the last minutes itself (most do) now rewinds inside them with **◀**, at once and on the same connection, instead of asking the provider for a catch-up address, which many DASH providers answer with an error.  **◀ ▶** and **⏪ ⏩** move in it, the screen says how far behind live you are, and **Back**, **Stop**, yellow or **▶** past the end are live again.  Going back further than the channel keeps uses catch-up when it has it.
- **DASH channels hold less in memory on TVs with 1 GB (issue #85).**  On memory-safe TVs a DASH channel keeps a smaller cushion, lets go of what has played sooner, and stays at the screen's own resolution.
- **Subtitles that switch themselves off come back on (issue #86).**  A subtitle could stop showing partway through a movie while the menu still said it was on, until another language was picked and then this one again.  TiviBro now keeps the subtitle you're watching on, unless you pick Off or another one.  A subtitle read from the movie file that never gets an answer no longer stops the ones after it, and the reader is less fussy about what the TV says it has buffered.
- **More DNS choices, and DNS over HTTPS that gets past a blocked address (discussion #60).**  Settings > Playlists > DNS adds ControlD's free Unfiltered and Uncensored DNS, and both ControlD ones over HTTPS.  Over HTTPS now tries each service's second address when the first is blocked (1.0.0.1 when 1.1.1.1 is), and uses the standard way of asking that every service answers.
- **Português (Brasil) (discussion #84).**  Brazilian Portuguese is a new language in Settings > Language, about 90% of TiviBro's text.  A TV set to Portuguese gets it automatically.
- **The phone app knows the TV is on before TiviBro is opened.**  After the TV was turned on, the phone app said it was off until TiviBro was opened, or for up to five minutes.  The TV now starts TiviBro's phone connection as soon as it comes on, and meanwhile the phone app says the TV is on and that TiviBro's connection is starting, instead of off.
- **A problem report says how long TiviBro had been open** ("94 s after TiviBro started"), not "after it started", which read as the channel.

### In alpha 125

- **Pick the DNS that finds your provider (discussion #60).**  Settings > Playlists > DNS.  The TV's own DNS is still the default; the others are Cloudflare, Google or Quad9, Cloudflare or Google over HTTPS (which also hides the names you look up from your internet provider), or a DNS server you type.  For a provider whose address the TV's DNS doesn't find, or that your internet provider blocks.  If the one you pick doesn't answer, the TV's own is used.
- **Español (España) (discussion #21).**  Spain's Spanish is its own language in Settings > Language: the same translation with Spain's words (ordenador, mando a distancia, en directo, pulsa, añadir, vídeo).  A TV set to Spain's Spanish gets it automatically; other Spanish stays Latin American.
- **The phone app: the keyboard no longer covers a box you type in (discussion #83).**  In the phone app's boxes (Add a playlist, a connection, searches and the rest), the keyboard came up over the lower fields.  Now the box moves up above it.
- **The starting screen is centered (discussion #36).**  "Loading your channels" and the logo sat off to one side on some TVs.
- **The screensaver waits while you type or use the phone (discussion #36).**  It could start over the Add a playlist screen while you typed a login with a keyboard, or while you sent it from the phone app.  Typing, the Magic Remote's pointer and anything from the phone app now count as using the TV.

### In alpha 124

- **Updates install only when signed by TiviBro's release build.**  The in-app updater read the update's details (which file, and its checksum) through the network helper, which can't check a server's certificate (many providers' are broken).  Someone able to intercept the TV's connection could have swapped in another file with a matching checksum.  Each release's details are now signed, the helper checks the signature before anything installs, and only files from TiviBro's own GitHub releases are accepted.
- **The network helper only answers TiviBro.**  A web page opened in the TV's browser could use the helper to reach other devices on your home network through the TV and read the answers, or read TiviBro's log.  The helper now turns away requests from any other page, and from names made to point at the TV (DNS rebinding).
- **The web editor: logins last a day, guessing is slowed for everyone at once, and it can't be framed.**  Wrong passwords already locked one address out for a minute; now 30 wrong passwords from any addresses lock logins for 5 minutes.  A login ends after a day.  The editor's pages can't be shown inside another site's frame.
- **Logs and problem reports mask more kinds of secrets:** "Bearer" tokens, TMDB's read token and other JWTs, and secret fields like a token or credential in JSON.
- **Lists open on: where you left off, the first group, or a group you pick.**  Settings > Appearance and start screen > Lists open on.  TiviBro always opened on the last group and channel; now it can open on the top of the first group, or of a group you choose (Favorites and All channels too).

### In alpha 123

- **Guide movies and shows take less memory.**  The movie and show details TiviBro keeps from TMDB had no limit on a summary's length, and up to 400 seasons of episodes.  Summaries are now cut to what the guide shows, fewer seasons are kept, and a TV with 1 GB keeps about a third as many.  The copy of the movie list from before alpha 122 (up to 2 MB) is removed from the TV's storage.
- **Shows with an owner's name in front are found.**  "Marvel's Spidey and His Amazing Friends" is "Spidey and His Amazing Friends" on TMDB, so it had no poster.  When a show isn't found by its full name, TiviBro now tries it without a name like that in front (never down to a single word: "Grey's Anatomy" stays itself).
- **The phone app's guide shows posters for TV shows too.**  The TV's guide gives a show TMDB knows its poster, network and rating, but the phone only got them for movies.  Now a show in the phone's guide has its poster and "Series · since 2009 · NBC" like the TV, from what the TV already knows (the phone's guide doesn't send TMDB a lookup for each channel).
- **Channels whose sound jumps ahead keep playing (issue #81).**  When a channel's sound skipped ahead by a long time (by minutes or hours), TiviBro tried to fill the whole gap with silence, one tiny piece at a time.  That ran out of room, the channel dropped with "Connection dropped", and it could add up to a lot of memory.  Gaps of up to 10 seconds are still filled with silence; a bigger jump is now simply joined up.

### In alpha 122

- **A channel having trouble says so.**  While a channel struggles to start or reconnects, the screen said only "Tuning".  Now it says what went wrong (no video yet, the provider refused it, the connection dropped) and what TiviBro is trying now: again, and how many times, or another player.
- **The Add a playlist screen shows ◀ ▶ on what you pick with them.**  Type, Connection and Language had no sign that ◀ ▶ changes them.  Now arrows on both sides say so, and with the Magic Remote each can be clicked.
- **The phone app: a playlist's Connection is changed on the phone.**  It opened the set-up screen on the TV.  Now it opens a form on the phone: leave a box empty to keep what the TV has.  The phone's Add a playlist also has the Stalker serial number.
- **The phone app: switches and pickers where the TV has ◀ ▶.**  Groups shown or hidden, and the Clean up steps (countries, empty groups, duplicates, groups added later), showed ‹ › arrows on the phone.  Now they are switches and lists to pick from, like the rest of the phone's settings.
- **Stalker portals: movies, shows and catch-up.**  A Stalker portal's movies and shows are in Movies and Shows, with their details, seasons and episodes, and channels the portal keeps an archive for have catch-up (for as many days as the portal keeps).
- **Long update notes scroll.**  When an update has many changes, the list in the update question was cut off at the bottom.  Up and Down now scroll it, a line under it says so, and at the end of the list Down moves to the buttons.
- **The helper is asked again when the TV turns it down for a moment (issues #75 and #82).**  Just after the TV starts or wakes, webOS sometimes says the helper "is not running".  TiviBro went on without it until the next start; now it asks again, up to four times.
- **The TV switched off is not taken for a crash (issue #82).**  When the helper can't say whether the TV went off (it isn't running), a session that ended long before the next start is no longer reported as TiviBro closing unexpectedly.
- **"Still starting" no longer flashes up during a reconnect.**  The question about a channel slow to start counted from when the channel was picked, so a short reconnect later on opened it and closed it again a moment after.  It now only asks before a channel's first picture.
- **Films that share a name: the guide's description picks the right one.**  "Black Sheep" on a movie channel was matched with the 2006 horror film (the better known one on TMDB) though the guide described the 1996 Chris Farley comedy.  With no year to go on, TiviBro now picks the film whose summary tells the same story.  Guide movies are looked up again once with this.
- **TVs with 1 GB: the last channel starts once your other playlists are in (issue #81).**  With several playlists on, putting a big second playlist in the lists while the last channel started held both at once, and a 1 GB TV closed TiviBro then.

### In alpha 121

- **M3U channels with their own User-Agent play (issue #78).**  Some playlists end each channel's address with `|User-Agent=...`.  TiviBro sent that text as part of the address, so the provider answered with an error and every channel said "Provider busy".  The channel now uses that User-Agent and the address is sent clean.  Reload channels to pick it up.
- **A channel's own Referer and Origin are sent too (issue #78).**  Besides `|User-Agent=...`, M3U lines can end with `|Referer=...` and `|Origin=...`, which some providers check.  TiviBro now sends those with the channel as well (nothing else after the `|`, like cookies).
- **"Provider busy" only when it can be.**  A 503 right after another channel of the playlist played is the provider still counting it, and TiviBro waits that out as before.  With nothing of that playlist played in the last few minutes it says the provider refused the channel, and moves on after three tries instead of six.
- **DASH channels play (discussion #79).**  M3U channels whose address ends in `.mpd`, or whose `#KODIPROP` lines say DASH, play in a DASH player (dash.js), loaded the first time one plays so TVs that never need it don't carry it.  Every request goes through the network helper with the channel's User-Agent and Referer.  Without a licence, the TV player is tried next.
- **Protected DASH channels: ClearKey, Widevine and PlayReady from `#KODIPROP` (discussion #79).**  A playlist's `license_type` and `license_key` go to the TV's browser: ClearKey keys written in the playlist, or a licence server (its request goes through the helper with the User-Agent and headers the playlist gives).  Widevine and PlayReady depend on what the TV supports.  When one won't play, TiviBro says the channel is protected instead of reconnecting and saying "Provider busy".
- **VLC's `#EXTVLCOPT:http-user-agent` and `http-referrer` lines are used too.**
- **Stalker portals: the MAC address logins of MAG boxes (discussion #60).**  A new playlist type, **Stalker portal (MAC address)**, on the TV's setup screen, in the web editor and from the phone: the portal address your provider gave for a MAG box and the MAC they registered (a serial number too, if they ask for one).  The network helper logs in as the box (its User-Agent, the MAC, the portal's token), lists the channels in the portal's genres, asks the portal for each channel's link as it starts, and reads the portal's guide per channel.  A MAC the portal doesn't know is said plainly, and the MAC never shows in the log or problem reports.  Catch-up from a portal's archive isn't there yet.
- **Lists show whole rows (discussion #36).**  The last row of the Channels screen's lists and of Search was drawn cut in half by the bottom of the list, which looked like it ran under the button hints.  Lists now show only whole rows.
- **Settings shown: Everyday or All (discussion #36).**  Settings > Appearance and start screen > Settings shown.  Everyday leaves out what most people set once or only to troubleshoot (buffer details, the player engine, the network helper, learning buttons, detailed logging and the like), and each page says how many more are in All.  All, as before, is the default.
- **A channel slow to start asks what to do (discussion #36, issue #67).**  Fullscreen, after 20 seconds without a picture, TiviBro says what it has seen (nothing from the provider yet, an error from the provider, or video the TV shows no picture for, and which players it tried) and asks: Keep trying, Start over, Other versions of this channel, or Stop.  It goes away by itself once the channel plays.  Settings > Playback > Ask when a channel is slow to start turns it off.
- **A Widevine or PlayReady licence server's own headers are sent.**  A `license_key` like `https://.../licence|X-Custom-Data=...` gives the licence server headers of its own.  The TV's browser may not send those to the helper, so the licence was refused; the helper now carries them, and sends them on to the licence server.
- **Stalker portals: one sign-in when the guide asks for many channels at once.**  Each guide request signed in on its own, and a portal that keeps only the newest sign-in for a MAC turned the others down.
- **Sports guide titles without a league tag in the middle.**  EPGTalk's sports guide tags each team ("🏒 [NHL] Detroit Red Wings at 🏒 [NHL] Florida Panthers"), and the second tag stayed in the title.  Now it reads "NHL: Detroit Red Wings at Florida Panthers".
- **`#KODIPROP` lines of a movie left out of a big live list stay with that movie,** rather than going to the next channel.

### In alpha 120

- **A Clock setting: 12 or 24 hours (discussion #71).**  Settings > Appearance and start screen > Clock: Automatic, 12 hours (7:30pm) or 24 hours (19:30).  Automatic now follows the TV's region, so a TV in Poland or the UK with English menus shows 19:30 instead of 7:30pm.
- **Your only playlist can be deleted on the TV (discussion #36).**  An expired playlist could only be deleted from the web editor or the phone when it was the only one.  Its page now has Delete this playlist too, and TiviBro starts again on the screen that adds a playlist.

### In alpha 119

- **Search leaves out hidden and locked channels, adult ones above all.**  Channels whose group is hidden (an Adult group hidden in Cleanup, for one) came up in Search by name, since only channels hidden one by one were left out.  Now a channel shows in Search only where it shows in your lists, never behind the parental lock, and an adult channel in a hidden group stays out even with Show hidden on.
- **Search puts what's on now on your channels first.**  Searching "family feud" listed dozens of plain "Family Feud" airings on other channels before "Celebrity Family Feud", on now on BET.  Now something on now on one of your Favorites or groups with the words in its title comes first, your channels come ahead of others within each kind of result, and more results are kept, so a long list no longer cuts yours off.

### In alpha 118

- **A college basketball game is no longer a football reminder for your school.**  "Marquette Golden Eagles vs Michigan Wolverines" on an event channel was taken as Michigan football, since a school's full name doesn't say the sport (and Marquette has no football team).  Now, with no football in the title or the channel, a school counts only against another FBS school during the football season, and one against any other school needs football in sight.  A reminder an earlier version set this way goes at the next look.

### In alpha 117

- **A channel that sends video faster than real time no longer fills the TV's memory (issue #76).**  Some "channels" are really a file the provider sends as fast as it can (a "no event streaming" placeholder, say).  The built-in player read all of it, minutes of video within seconds, and a TV with 1 GB closed TiviBro.  Now, once it holds a minute ahead (three minutes on TVs with more memory), it stops reading, plays what it has and reconnects when that runs low, the same as when a provider hangs up.
- **Problem reports no longer show the username of a playlist being added (issue #76).**  The log now writes a username as its first two letters and its shape, as it already did for passwords, and no longer writes the address a provider's panel gives for itself.  Before, a report sent while a new playlist was being added (not saved yet) could show both.

### In alpha 116

- **A channel the TV player refused once gets another try on it before two minutes of retries (issue #73).**  When the TV player turned a channel down once (a hiccup at the provider can do that) and the built-in player then showed no picture, TiviBro kept retrying the built-in player ten times, about two minutes, before trying a backup version, and only after that went back to the TV player, which played it in 2 seconds.  Now it goes back to the TV player once more after the first 8 second wait.  If the TV player turns it down a second time, the backup versions are tried straight away.
- **Back in the guide on the channel you picked, after it switched to a backup version (issue #73).**  When a channel stopped working and TiviBro switched to another version of it that isn't in that group (hidden, or in another group), leaving the guide for Settings and coming back put you at the top of the group.  Now you're back on the channel you picked.
- **No more "TiviBro hit an error" after a channel moves from the built-in player to the TV player (issue #74).**  When the TV dropped the built-in player's video buffers and TiviBro moved the channel to the TV player, a late message from the closed built-in player still arrived and showed as an error, so the next start said TiviBro had hit one, though the channel played fine.  The built-in player now lets go of those buffers completely when it closes.

### In alpha 115

- **The guide no longer downloads again on most starts when the provider keeps adding channels.**  When the channel list has guide ids the guide wasn't read for, TiviBro reads the whole guide again, which for a provider adding event channels every day meant about 10 MB on most starts.  Now that happens at most once every 3 hours; in between, the new channels wait for the next load.  The log says when that's the case.
- **Closing TiviBro while the guide loads no longer counts as running out of memory.**  The next start said "The last guide load did not finish… Loading again with less memory" even when you had just closed it or put it in the background, and two of those in a row paused the guide.  Now only a load cut short by TiviBro closing unexpectedly counts; one cut short by closing it, or by an update, just loads again as before.
- **Stretch wider, in the Aspect menu (issue #69).**  For a picture squeezed sideways whatever its own shape says: each pixel is drawn wider by a factor (×1.10 to ×1.78, or one you type from 1.05 to 2.00), the height kept at the screen's, and past the screen's width the sides are cropped.  The other shapes keep the picture's proportions or fill the screen; this one only widens it.
- **Back presses that waited while the TV was busy no longer close TiviBro (discussion #36).**  On a TV short of memory, TiviBro can be busy for a second or more, and the remote's presses wait and then arrive together.  Two Backs pressed during that went straight from "Press Back again to exit" to the exit question before you had seen the first.  Now the second Back only counts if you pressed it after "Press Back again to exit" (or the menu bar) was on screen, and the 2.5 seconds to press it start once it shows.
- **The log says when buttons waited.**  When a press is handled more than 0.4 seconds after you pressed it, the log says how many and how long, so a report shows how busy the TV was.

### In alpha 114

- **A 14:9 aspect, a little wider than 4:3 (issue #69).**  For a picture that looks squeezed, but not by a whole 16:9: it is drawn 14:9, full height, with thin bars at the sides.  It's in the Aspect menu and in Settings, next to 4:3.
- **The Aspect menu says when two shapes look the same on the picture playing (issue #69).**  On a 4:3 picture, Fill, 16:9 and 4:3 to 16:9 all fill the screen, so picking one after another changed nothing and looked broken.  The menu now says "looks the same as Fill on this picture", and the Aspect button skips those shapes.

### In alpha 113

- **No more "TiviBro hit an error last time" after quick channel changes (issue #70).**  When the built-in player lost its picture buffer during a channel change, the old channel could keep loading in the background, holding a second connection to the provider and throwing an error for every piece it read.  The old channel is now always let go, and the built-in player no longer throws when a channel it already closed sends one last piece.
- **Channels that only the TV player can show start in about 10 seconds, not 35 to 50 (issues #65 and #66).**  When the HLS version of a channel reads its first piece but shows no picture for 8 seconds, TiviBro now goes to the TV player at once, as it already did for MPEG-TS, instead of waiting 17 seconds twice.  A channel coming back from its other versions whose picture the built-in player can't show goes to the TV player next, not to HLS and back to MPEG-TS again.

### In alpha 112

- **Provider status: is it your provider, or TiviBro?**  When your provider's server keeps failing (a minute or more of errors with nothing getting through) TiviBro now says so, once, in plain words: "Your provider has a problem, not TiviBro: their server is offline behind Cloudflare."  **Settings > Updates, about and diagnostics > Provider status** has the details any time: what the error means (Cloudflare can't reach their server, login refused, server down or overloaded, "busy" on every channel, channels missing on their side, an address that no longer exists), whether other sites answer (so the TV's internet works), and a message ready to send them, with the time it started, the error codes and your account's connections and expiry (never your login).  **Check now** asks their server and another site on the spot.  A problem report includes it too.  A "busy" or two while changing channels, or one channel the provider doesn't have, isn't counted.

### In alpha 111

- **No more "Connection dropped, reconnecting" over and over when changing channels.**  Many providers answer "busy" (HTTP 503) for a second or two after a channel change, still counting the channel you just left; TiviBro took that as a dropped connection and showed it up to five times before the picture came.  Now the network helper asks again by itself for a few seconds, so the channel just starts a moment later; if the provider is still busy after that, it says so ("Provider busy") instead of "Connection dropped".
- **Live channels whose sound is converted start on providers that refuse a byte range (HTTP 416).**  The converter asked for the live stream "from the start", which some providers refuse; now it is asked for like any live channel, and it waits out a "busy" answer the same way.

- **Steadier on 1 GB TVs (issues #61 and #64).**  A long test session the way those TVs closed TiviBro (zapping through good channels and ones that fail, the guide, fullscreen, guide reloads, update checks, with a 6,000-channel playlist and a big guide) showed nothing left behind from one round to the next, but showed where the peaks are: reading the guide again held the old guide and the new one at once, nearly three times the guide's size, and one of the TVs closed just after such a reload started while it zapped.  On a TV short of memory (1 GB, or one that closed TiviBro while playing lately):
  - The guide, the public guide and the channel list are no longer read again by themselves while something plays.  The guide you have stays on screen; they are read soon after playback stops.  Reload channels and Reload guide still work at once.
  - When the guide is read again, the old one goes just before the new one comes in, not after: the peak of a reload is about half what it was.
- **The update check reads the newest 20 releases from GitHub, not 100**: about 1 MB of text by now, and growing with every release, for a 1 GB TV to read.

### In alpha 110

- **Reminders close by themselves after 10 seconds.**  The TV's own reminder alert (shown when TiviBro is in the background or another input is on) stayed on the screen until someone pressed Dismiss; now it goes away after Settings > Reminders > "Reminder question stays for", like the question inside TiviBro, which now also defaults to 10 seconds instead of 20 (a time you picked is kept).  A "You missed it" question closes the same way.

### In alpha 109

- **Guide series from TMDB: checked with real lookups against a real guide's 600 most-aired shows, and fixed where it went wrong.**
  - Of two shows with one name, the channel's country's: "Cheaters" and "Deal or No Deal" on US channels are the US shows, not the British ones.
  - Found now: shows TMDB knows with their owner in front or as "The ... Show" ("Tyler Perry's House of Payne", "Lauren Lake's Paternity Court", "The Tamron Hall Show"), shows with their host's name after ("The Joy of Painting with Bob Ross"), and the best-known of several versions ("Supermarket Sweep").
  - No more wrong guesses from a shortened name: "The Great American Journey" was "The Great", "Second Chance Pets" was "Second Chance".  Only words guides add ("Forever", "Reloaded", "Classics") are left off now, and a country at the end means that country's show.
  - "Looney Tunes" is the old cartoons, not "The Looney Tunes Show", and "War" is WAR, not "The War".
  - A long name spelled exactly like a show on TMDB is that show, however few people voted for it ("Funny You Should Ask", "Earth Odyssey With Dylan Dreyer", "Tiny House, Big Living").
  - Shows on a channel from another country are searched in its language too: "Świnka Peppa" on a Polish channel is Peppa Pig, "Oggy E I Maledetti Scarafaggi" is Oggy and the Cockroaches.  Accents no longer stop a match ("Amélie" and "Amelie").
  - "Classic Doctor Who" is the 1963 series, "Cops Reloaded" is Cops, "Best of Dr. Phil" is Dr. Phil, and "America's Test Kitchen" is TMDB's "America's Test Kitchen From Cook's Illustrated".
  - All in, of the guide's 600 most-aired shows about 435 are found now, 359 before this pass.

### In alpha 108

- **More guide programmes find their series on TMDB, and fewer the wrong one.**  Checked against a real guide's 108,000 programmes:
  - Series in long slots are looked up now (Midsomer Murders, Columbo, Married at First Sight, Survivor, Yellowstone): a programme over 75 minutes still counts as a movie, unless the channel airs it with a different story each time.
  - Dubbed and subtitled copies find their show ("Naruto (English Dubbed)", "(English Dub)", "(ENG)", "Four Weddings (US)"), and titles garbled by the wrong character set are mended first ("Worldâs Funniest Videos").
  - A season number after the name, as some guides give it ("Ojciec Mateusz 2"), is tried without it when no show has the whole name.
  - A show's own short name in front is no longer taken for a country ("JAG - ...", "IT: Welcome to Derry").
  - Not looked up: boxing bouts ("Benn vs. Dobson (2024)"), local news ("NEWS4 AT 11P", "Good Morning Augusta", "TVA nouvelles") and football, rugby, cricket, pickleball and rodeo shows.  Shows that only sound like sport stay in ("Man vs. Wild", "World's Funniest Videos Top 10 Countdown").
  - Shows TMDB didn't find before are asked about again once.

### In alpha 107

- **Small TVs hold less video from the start.**  LG's HD and Full HD sets (like the 32LM6300) have about 1 GB of memory, but on webOS 4 and older the TV doesn't say so, so TiviBro only went memory-safe after one closed it while playing (issue #64).  Now it knows them by their model name.
- **When the provider's per-channel guide keeps failing, TiviBro stops asking for a while** instead of trying every channel in view: a panel answering "502" for every channel meant about a hundred failed requests in seconds, on a TV already struggling, and a log full of them (issue #64).  It asks again after 2 minutes, then less often while it still fails.
- **The phone app's Audio converter row shows its state** instead of "checking…" for good, and no longer offers **Get the converter now** on TVs where it comes with TiviBro (pressing it said "That can't be changed that way").  A row that changed on the TV meanwhile now just shows the page as it is.
- The network helper no longer stops when a request arrives while it is restarting ("Cannot read property 'port' of null").

### In alpha 106

- **Steadier live TV, like TiviMate underneath.**  When your provider's connection drops, stalls or hangs up mid-programme, the network helper now connects again by itself and carries on into the same stream from the next whole picture, so a short drop shows as a short pause (or nothing, with a few seconds buffered) instead of a black screen and a restart that threw away everything buffered.  On a test stream cut every half minute, the picture moved 97% of the time instead of 92%, with no restarts at all.  If the provider restarted the channel meanwhile (its clock went back), or the trouble goes on for a minute, the player starts it afresh as before.
- **The guide no longer downloads the public guides at every start.**  Which countries' guides it needs depends on the channels your provider's guide leaves empty, which shifted a little from one start to the next (more when your provider's guide failed to load once), and every shift meant reading them all again: about 100 MB and a minute of the TV's time.  Now it reads them again only when one it needs is missing, twice a day at most, or when you ask.
- **No more "busy" when zapping on providers that allow one or two connections.**  A stalled channel was let go of only after 30 seconds (the player's network library never cancelled it, and on 2018 TVs it couldn't), so the reconnect or the next channel needed a second connection.  The player now lets go at once, and the helper closes an older channel on the same account the moment a new one starts.
- **The helper starts again by itself.**  If the network helper stopped answering, every channel failed until TiviBro was restarted; TiviBro now checks on it and starts it again, then the channel.  And one failed request while it was down no longer moves all of a provider's channels to the TV's basic player for the rest of the session.
- **Channels start sooner**: live MPEG-TS data reaches the player almost at once instead of after up to 1.5 MB.  **Radio stations** (sound only), and channels with no sound, play at once instead of after 8 to 15 seconds and a fallback.
- **HLS channels start at the best quality that fits the screen** (or the one they played at last time), like TiviMate, instead of low and climbing; and they no longer drop to a lower quality for frames the TV only seemed to drop.  1 GB TVs keep less HLS in memory.
- **A frozen picture with video buffered recovers in about 3 seconds** instead of 6 to 12.
- **The helper does less work per channel**: HLS segments pass straight through, and live MPEG-TS no longer copies every chunk it realigns.
- **One reminder per game.**  A team's game listed twice at the same time (the team's own channel and the local station's "Live: NFL Football") set two reminders; now it's one, the listing that names the game.  Reminders already set twice are tidied up.
- **The phone app opens TiviBro on the TV again for changes, as before alpha 105.**  Keeping TiviBro closed while you changed a setting or a channel from the phone can't work yet: pressing Home leaves TiviBro paused by the TV, and a paused TiviBro can't take the change.  Back for now, until it can be done properly.  And with TiviBro in the background (after Home), the phone now brings it back instead of waiting for ever ("Starting the editor on the TV…").
- **Settings > Guide says how sources and your provider's guide share the work.**  Its "How your guide is built" list still said your own guide sources win over the provider's, which alpha 104 changed: they fill the channels your provider's guide leaves empty, and take over one it has only where their programmes agree.  The user guide says the same now.

### In alpha 105

- **The phone app no longer opens TiviBro on the TV just to change something.**  Changing a setting, showing or hiding channels, renaming, favorites, reminders, backups and the web editor wait for TiviBro to be open, and the phone says so with an **Open TiviBro on the TV** button, instead of bringing TiviBro up over whatever the TV is showing.  Playing something from the phone (a channel, a movie or show, My media), finding something to watch, and the phone's remote still open it.

### In alpha 104

- **Your provider's guide comes first.**  An extra guide source used to win over your provider's guide for any channel it had, and a sports guide stood in whenever it reached half a day further, even when its programmes were wrong.  Now the provider's guide is read first, and another guide takes a channel over only where their programmes agree (similar titles at the same times over the next day); then its extra days are welcome.  More days of another channel's schedule, or the right one hours off, don't win.  Sources still fill the channels your provider has no guide for.  The web editor says per source how many channels it took over and how many it left to the provider.
- **The TV, the web editor and the phone app stay in step.**  A save from the web editor (on a computer or in the phone app) now puts only its own changes on top of what the TV has: a channel or group hidden, or shown again, on the TV a moment before is no longer undone.  What changes on the TV reaches an open web editor within a second or two, and the phone app's channel list follows by itself instead of when you leave and come back.
- **The set-up tour's clean-up steps in Settings.**  Settings > Channels and groups > **Tidy up**: Keep the countries you watch, East or West feeds, Your local channels and Clear the clutter, one at a time, whenever you like, on the TV and in the phone app.  Apply hides only what that step says.
- **Shorter Settings pages.**  Hidden groups, hidden channels, your groups, and long lists of blocked items or content-filter words are pages of their own, so a long list no longer makes a page hard to scroll past, especially in the phone app.
- **Back after watching a channel from Search** (issue #63) lands on that channel in its own group, in the guide or the channel list (whichever is your start screen), instead of an empty list or a channel from the group you looked at before; zapping goes through its neighbours; and going back to Search shows your results, at the one you picked, rather than the keyboard.
- **Quicker to move around in the guide.**  The button hints at the bottom were rebuilt and measured on every move; now only when they change, and measured once per frame.

### In alpha 103

- **Sound on channels sent as AAC above 48 kHz.**  A college football game came as AAC at 96 kHz (mono), which the TV played with no sound.  TiviBro now spots that rate as the channel starts and plays it through the audio converter, which turns it into Dolby Digital at 48 kHz; it says "Converting AAC at 96 kHz audio for this TV".  Movies and episodes with sound above 48 kHz get the same.
- **A stream format for one channel.**  Hold OK on a channel (or Options while it plays) > **Stream format…**: Automatic, HLS or MPEG-TS for that channel, whatever Settings > Playback > Stream format says.  Handy for the one channel that stutters as MPEG-TS, or won't start as HLS.  The channel playing starts again in the new format; Settings > Playback lists the channels that have their own and clears them.  Xtream Codes channels.

### In alpha 102

- **Names stay as they are in every language:** a group called "Sports", a channel called "News" or a show called "Today" is never translated, in menus, Settings or the set-up tour.  Dates follow the language chosen in Settings > Language, not just the TV's.
- **Spanish and Russian almost complete.**  Settings with their explanations, the set-up tour, menus, the guide's details and badges, the fullscreen info panel, the button legends, subtitles, My media and movies and shows: about 95% of TiviBro's text.  What's left is mostly text put together on the fly, and it comes in later builds.
- **Fixes for longer languages, and a few for English too.**  The hints along the bottom close up and drop the last ones rather than run off the screen; long section names in Settings were shortened in Spanish and Russian so they show whole; the side menu's labels fit; a group name no longer peeks out from under the open side menu; and a fact in Settings that's too long for one line (a folder, a command) wraps instead of being cut off.
- **TiviBro in Spanish and Russian, in your TV's own language.**  TiviBro reads the TV's menu language (and follows it when you change it on the TV), and shows in Spanish or Russian when that's the TV's language.  The side menu, Settings' sections and most of their rows, menus, questions, messages and the hints at the bottom are translated so far; anything not translated yet stays English, and more comes in later builds.  If it chose wrong, **Settings > Language** (at the top of Settings, always also saying "Language") picks another, or Automatic again; a new TV has it as the first row of Add your playlist.  The first start in another language says which it chose and where to change it.  In Spanish and Russian times are on the 24-hour clock.

### In alpha 101

- **College football in My teams.**  Follow any FBS school (and North Dakota State and Sacramento State) in Settings > Channels and groups > My teams > College Football.  Its games are found in event channels ("NCAAF 1 | SMU Mustangs Virginia Tech Hokies"), guide titles ("College Football : Alabama at LSU") and descriptions ("The No. 1 Miami Hurricanes visit the Notre Dame Fighting Irish"), against an FCS school too.  Its basketball games stay out, "Michigan State" isn't Michigan, and "Alabama State" isn't Alabama.  Guides that put a game's two sides only in the sub-title (EPGTalk's sports guide: "College Football", "Dartmouth at Princeton") now show them in the title.
- **News shows without "news" in the name get the news colour** when the guide gives no categories: Good Morning America, GMA3, CBS Saturday and Sunday Morning, CBS Mornings, Today, Early Today, Nightline, 20/20, Dateline, 48 Hours, 60 Minutes, Face the Nation, Meet the Press and the like.  They're no longer looked up as TV series either.  Entertainment shows (Entertainment Tonight, Inside Edition) stay plain.
- **epgshare01 joins the public guide fill-in,** after epg.pw and iptv-epg.org, for the channels those two leave without a guide (about 70 countries, with the helper).  On a real playlist with 5,000 channels and no guide it filled 67 more (Greece, India, Portugal, Jamaica, Italy).  open-epg.com and epg.lat were looked at and left out: epg.lat's files are an old copy of epgshare01's, and open-epg is in the middle of reworking its files.

### In alpha 100

- **A movie that reconnects no longer goes back** (#57).  The TV player could report a time far behind what had played (a resume at 51:50 reported 47:08), and every reconnect went back there.  Now a reconnect is never behind where that try started, and goes by how long it has played when the TV player's time lags.  The 10, 20, 40 s skip past a bad spot is unchanged.
- **Channels that won't play are told sooner** (#56).  A channel the provider answers 404 for is given up at once (its HLS version is tried once), instead of three MPEG-TS tries, the TV player and HLS, about 15 s each.  An .m3u8 that isn't a playlist isn't retried as HLS.  On MPEG-TS, a stream whose details came but nothing could be buffered after 8 s goes to the TV player at once (it was 17 s, twice).
- **Leaving through the TV's "exit the app?" question is no longer reported as a crash** next time (#62).
- **Plainer log lines:** the provider's server sending a broken reply (HPE_INVALID_CONSTANT) says so, and the screensaver line at start says what it is.

### In alpha 99

- **Sports guides.**  Settings > Guide > Public guide fill-in > **Sports guides** (on, with the helper): US sports networks (Big Ten, SEC, ACC, ESPN, FS1, NFL Network, regional sports networks) and team channels from EPGTalk and epgshare01, downloaded by the TV straight from them.  They fill sports channels with no guide, and stand in for a sports channel's own guide when theirs reaches further ahead: two days of Big Ten Network become as many as Guide days allows.  The helper reads the files as they come in and keeps only the channels it matched (a 132 MB guide took about 15 MB more memory for 5 seconds).
- **Guide titles from community guides read cleanly:** emoji in front come off, "[NCAAF] College Football" reads "NCAAF: College Football", and "[NEW]" becomes the NEW mark.
- **Merge groups.**  Several provider groups as one (four NHL groups as one NHL group): **Hold OK** on a group > **Merge groups into this…** on the TV, or **⋯ > Merge groups into this…** in the web editor and phone app.  Groups with a word in common are listed first.  New channels the provider adds to them come along, and **Split** undoes it.
- **A group opens on the channel playing** (in the window or fullscreen) when it's in it, else at the top, no longer where you last were in that group.
- **Into the guide's programmes at what's on now.**  Coming from the groups after a while, the focus could land on a programme that had ended, and Left went nowhere from it.
- **Hold ◀ in the guide to look back in time,** on any channel: it pauses at now, then shows what was on.  Back returns to now.
- **My teams moves down between games,** under your groups and All channels, still there and saying when the next game is.  In it, a channel carrying your team's game later (a regional sports network) says **Next game 9:00pm: …** up to it, like team channels.
- **Team channels ("NHL | Detroit Red Wings") and their Next game listings get the sports colour.**
- **The web editor no longer undoes what you change on the TV meanwhile.**  Hide a group with the remote while changes on the phone aren't sent yet, and sending used to put it back.  Now the editor brings the TV's changes in (and says so), and sending only sends what you changed there.  Lists merge: a channel added to Favorites on the TV and another on the phone both stay.
- **Channel and group names in the web editor: the previews show eight names,** with Show more for the rest, so the group name settings below aren't lost under a long list on a phone.
- **"NCAAM" and "NCAAW" mark sports,** like NCAAB and NCAAF: the guide's sports colour, and never looked up as a movie or series.

### In alpha 98

- **Even more guide shows find their TMDB details.**  A name with more on the end than TMDB has falls back to the shorter name when that's a show people know ("Hannah Montana Forever" is "Hannah Montana").  A season or episode inside the name comes off with what follows it ("Shark Tank :Season 4 :2026: Ep 4", "Brave Wilderness S2E2 -Face-to-Face…"), and counts as a sure match like a guide that gave the episode.  "The" in front and "&" for "and" make no difference.  Shows that missed before are asked about again.
- **Guides that put the season and episode at the start of the description now count it** ("S04 E07 Love That Lets Go Lilly finally…", as some Xtream guides do).  The episode shows beside the times and its TMDB title and summary are looked up, and the "S04 E07" comes off the description.  News stays left alone even when the guide numbers it.  It takes effect at the next guide load.
- **Phone app: Turn on waits longer for a TV woken over Bluetooth.**  From fully off, a TV can take two minutes or more to join the network (longer with a USB network adapter), so the app kept saying it didn't answer when it had come on.  It now looks for up to three minutes, and by discovery too in case the TV came back on another address.

### In alpha 97

- **The details above the guide no longer cut off at the bottom.**  With a Series or Movie line, an episode title, large text and the line about what's in the window, the summary was cut through the middle of a line and squeezed the lines above it.  Now it gives up lines (three, two, one) until everything fits.

### In alpha 96

- **Your own guide sources say what they matched.**  In the web editor's guide step, each source shows how many of your channels it matched, of how many it has, and how many programmes came in, or why it couldn't be read.  One that matched none says so and points at matching by name or Smart match.  When the whole guide finds nothing for your channels, the progress line says so instead of only "0 programmes".
- **No more Documentary colour.**  Guides file most reality shows under it (Ax Men, American Pickers), so it was on nearly everything.  Movies, sports, news and kids' programmes keep theirs.
- **More series in the guide find their TMDB details.**  A show a handful of people know (a cable reality show) now counts as a match, not only the well known ones; what guides tack on the end ("Special Presentation", "Marathon", "(Encore)", "Season Finale") comes off the name; a name with the episode after a colon or dash ("Modern Marvels: Ink") falls back to the show.  Shows with "Live" in the name are looked up now ("Jimmy Kimmel Live!", "Saturday Night Live", "Live with Kelly and Mark"), while sport, "Live:" broadcasts and team channels' "Next game" listings are left alone even when the guide doesn't say what they are.  Shows that missed before are asked about again.
- **TMDB answers kept on the TV are read before anything is asked,** so a show already known isn't looked up again on every start.
- **Each channel in the guide sits on a card of its own,** the height of the programmes beside it, so a row reads as one strip instead of names stacked down the column.

### In alpha 95

- **Left works again after Right on a programme the guide lists twice.**  The copy has no time of its own, so Left stepped onto it and went nowhere until you changed rows.
- **Colour by category on guides that don't give categories,** such as a provider's per-channel guide for local channels: a programme's kind comes from its title (news, a sport or a game) or from what the channel plainly is (ESPN, CNN, Disney Junior, Discovery, or a Sports or Kids group).  Anything else stays plain.
- **The colour legend moves left of a poster** in the details above the guide, instead of being covered by it.
- **Bigger guide rows show there are more channels below:** the room under the last whole row shows the next channel, cut off and faded, until the end of the list.
- **Guide titles without tiny raised tags.**  Some guides add "ᴺᵉʷ", "ᴸᶦᵛᵉ" or "ᴴᴰ" to titles in small raised letters, which read oddly ("General Hospital ᴺᵉʷ").  They now come off the title, and "New" shows as the NEW badge instead.

### In alpha 94

- **A calmer, more polished guide.**
  - **The colour by category** is a short rounded bar, and it shows on what's on now too (the aired-so-far shading used to cover it).
  - **What's on now is marked TiviMate's way:** one thin line over the programmes in a light shade of your accent colour, from a small dot on the time bar, and each programme on now a touch lighter up to the line.  Settings > Appearance and start screen > Mark what's on now: **Line and shade** (now the default, also for TVs that had the old default), **Line, shade and progress bar** (a slim bar along the bottom ending at the line), or **Coloured cell, shade and bar**.
  - **A programme running on past either edge** of the guide is square on that side and its title fades out, instead of a hard cut or "…".
  - **The row you're on** is a shade lighter all the way across, so your place is easy to follow.
  - **Programmes that have ended** are an outline with quieter text (with Dim past programmes, on by default).
  - **A selected catch-up programme** keeps its title readable on the highlight.
  - **Every theme:** the now line, the shade, the category colour on the selected programme, past programmes' outlines and Coloured cell all read on all 21 themes, including Black and white (a white highlight), Gruvbox (a yellow one, next to News) and High contrast.
  - **The day and time above the channels** (as TiviMate has it), or the day you're looking at when it isn't today, with the group and how many channels under it.
  - **Catch-up titles in the normal colour,** with just the ↺ in green, so the past half of the guide isn't a wall of green.
  - **The preview window before anything plays** shows the channel you're on, its logo large, instead of an empty box.
  - **Moving past the screen's edge glides** the programmes and times over instead of snapping.
  - **Loading** shows a soft shimmer, and a channel with no guide says **No information**, smaller and quieter.
  - **A short programme whose title won't fit** gets its title on both lines (the times are in the details above).
- **Hide spoilers** (Settings > Appearance and start screen, off by default): in the guide, new episodes and episodes or movies that haven't aired yet (not news or sport), and on the Shows screen, episodes you haven't started, show only their title, season and episode, and when they air (discussion #36).
- **A developer's reply to your problem report shows in full** and scrolls with **▲ ▼**, instead of being cut off.  The reply also says where to find it again later (Settings > Updates, about and diagnostics > Your problem reports), to read it or press **Still happening** (discussion #36).
- **Long names scroll** across while focused in the channel lists, search and other lists, as they already did in the guide.  Japanese, Chinese and Korean text steps a few characters at a time instead of gliding (discussion #36).
- **The custom accent's hues have names:** "210°  Azure", "330°  Rose" (discussion #36).
- **"Not playing lately" goes as soon as the channel plays again,** also when it comes back in the same session (OK on "try again", or by itself), not only after restarting TiviBro (#36).
- **Channels your provider adds get their guide right away.**  The stored guide only covers the channels it was loaded for, so new ones showed "No information" until the next guide reload (every 12 hours by default).  Now a channel list with a guide id (or, with matching by name, a name) the stored guide wasn't loaded for downloads the guide again.  Another copy of a channel already in the guide, or channels taken away, don't.
- **The playing dot shows on the highlighted row** in the channel lists.  It was in the accent colour on an accent background, so the row just looked indented.
- **My media: Needs review is in a TV show's options too,** as it was in a movie's, when there are files to look at.
- **The screensaver no longer comes on over a channel that is reconnecting or browsing with the phone app** (#58).  It also waits for a minute and a half after something last played, and for 3 minutes after the last button press, the phone app's included (the TV doesn't count those).  Each answer to the TV is in the log, so a report shows why.
- **Movies on now: Hold OK on a movie on many channels** lists its showings soonest first, and past four shows **All N showings…** for the rest, so **Watch the channel now** and **Show in the guide** are never pushed out of view.

### In alpha 93

- **About this show.**  Info on a series in the guide (or Hold OK > About this show…) opens a panel from TMDB: poster, when it started, network, seasons, whether it's still running, rating, genres, summary, cast, and its next showings on that channel this week with each episode's title.  Watch it, or set a reminder for the next one.  Info on anything else still opens the options menu.
- **TV series from TMDB.**  With your TMDB token, a series in the guide gets its poster and a line with when it started, its network, genres and rating; when the guide gives the season and episode, the episode's own title and summary.  On the Shows screen (and the phone app), TMDB fills in what your provider leaves out: a show's poster, summary, genres, network and cast, an episode's summary, picture and air date.  Settings > Guide > Movies and series from TMDB > Series details from TMDB (on).  A show is looked up only when you land on it, by its name.
- **Rewind and Fast-forward in the guide jump a screen at a time.**  Two and a half hours per press instead of one programme, and a held button jumps about three times a second instead of racing ahead.  Rewind goes back only as far as the channel's catch-up; Back returns to now.
- **Jump to…** in the guide's Hold OK menu: tonight, late tonight, tomorrow morning or night, any later day the guide has (then a time of day), and on catch-up channels earlier today and the days before.  It can go on a button too.
- **The guide says which day it shows.**  The time bar reads "Tomorrow 8:00pm" when it isn't today, and a badge shows where a jump landed.
- **Held buttons in the guide stay in hand.**  ◀ and ▶ step slowly for the first second so you can stop where you want, then speed up; a held ◀ stops at now instead of opening the groups.  Held ▲ ▼ move three channels at a time after a second and a half.
- **Each group remembers your place.**  Leave a group and come back, and you're on the same channel, and the same time if you were looking ahead.
- **Easier to see what's on now.**  A brighter now line, and a bar along the bottom of each programme airing now showing how much has aired.
- **Colour by category** (Settings > Appearance and start screen, off by default): movies, sports, news, kids and documentaries get a coloured edge, from what your guide says, with a legend.
- **More in the programme details:** season and episode, NEW for a new episode, REMINDER when one is set, and the kind of programme.  A title too long for its box scrolls across on the programme you're on.
- **Modern pop-up menus.**  Icons on each row, a line under the title saying what it's about (the guide's says the channel and time), longer notes under the row instead of squeezed beside it, a fade when there's more to scroll, and a short rise as it opens.
- **A cleaner group column.**  Compact rounded rows (many more fit), the channel count in a pill, icons on Favorites, Recent, All channels, Events, My teams and Movies on now, and the number of groups at the top.

### In alpha 92

- **Long sessions of channel flipping no longer use up the TV's memory.**  Every channel change on the built-in demuxer left a copy of its decoder behind in the TV's memory, outside what TiviBro's own memory figures show, so a couple of hours of zapping could run a TV with little memory out and close TiviBro (issue #52).  The decoder is now set up once and reused.

### In alpha 91

- **An update no longer offers itself again after installing.**  On some TVs, TiviBro kept running parts of the version before an update, so it still said the old version number and asked to install the update it had just installed, again and again.  Each release now packages its changed scripts under new names, so the TV runs the new version right away.

### In alpha 90

- **A movie that keeps failing at one spot gets past it.**  When a movie or episode fails three times in a row at the same point, TiviBro skips 10 seconds ahead (then 20, 40, up to 2 minutes) and says so, instead of resuming at the same spot over and over (issue #51).
- **Your subtitle pick survives a reconnect.**  The subtitle chosen in the Subtitles menu (from the file's own tracks) comes back by its name and language after a reconnect, instead of turning off or switching to another one (issue #51).
- **Big playlists load safely with Connection set to Direct.**  The channel list now loads through the network helper whenever it's running, even on Direct, so a big list can't close TiviBro on a TV with little memory (issue #54).
- **Phone app pairing is saved on TVs that aren't rooted.**  Pairing used to be written next to the helper, which is read-only there ("companion: could not save"); it now goes in the helper's storage (issue #54).
- **The Stop button stops movies and catch-up.**  Stop on the remote now stops a movie or episode (keeping where you were) and takes catch-up back to live, as it already did for live channels (discussion #36).
- **Back to exit shows only the TV's question.**  On webOS 6 and later, where the TV itself asks "Do you want to exit the app?", TiviBro no longer shows its own "Press Back again to exit" on the way there.  Older TVs keep it, since TiviBro asks there itself.

### In alpha 89

- **TiviBro opens again after updating itself.**  The TV closes TiviBro as soon as the update starts installing, so it never got to restart and just disappeared.  Now the Homebrew Channel opens it again once the new version is in.

### In alpha 88

- **Several playlists: each one's guide in Settings > Guide.**  Below the first playlist's guide, every other playlist that is on has a page of its own (provider guide, guide sources, public fill-in, reload, and how many of its channels have a guide), on the TV and in the phone app's settings.
- **Smart clean-up for one playlist or all of them.**  With several playlists on, the web editor's Smart clean-up has a Clean up list: every playlist, or just one.  Each change is still kept by the playlist it belongs to.
- **Restore points say which playlists they cover, and restore only those.**  A restore point made with several playlists on puts back each of their edits; a playlist turned on since keeps its own, and one that is off now is left alone (the restore says so).  Drafts sent from the web editor work the same way.
- **Safer with big playlists side by side.**  A playlist that can't fit beside the others is no longer read into memory just to be left out, a big playlist leaves the lists while it reloads on a TV in memory-safe mode (and comes back from its kept copy if the reload fails), and Movies and Shows load another playlist's titles only up to a limit (60,000 in memory-safe mode).
- **When the first playlist can't load at start-up, another one can be made first** from the screen that says so, instead of only the setup screen.
- **A channel that only plays on another engine gets there sooner.**  When a channel gives no picture twice in a row on one engine, the next engine is tried instead of reconnecting the same way up to nine times (issue #53).
- **Long problem reports reach GitHub.**  When GitHub turns a long report down (the "GitHub did not take the report (500)" message in the phone app), it is sent again with less of the log, so it still goes through.

### In alpha 87

- **Several playlists at once: each with its own numbers, guide, names, events and movies.**  Another playlist's channel numbers start after the first's (its channel 1 becomes 2001 after a first playlist ending at 1523), so number keys reach every channel.  Two guides with the same guide ids each give their own channels their own programmes.  Name rules, Hide channels with nothing on, event channels, public guide fill-in and the set-up tour work per playlist, on each playlist's page; the content filter covers them all.  Movies and Shows show every playlist's titles with a heading per playlist.  The web editor edits each playlist's name rules.  Turning a playlist off stops what plays from it, a reminder for another playlist's channel opens it, and on a TV with 1 GB of memory fewer channels are loaded at once and background loads wait until nothing plays.
- **Several playlists at once, like TiviMate.**  Every playlist that is on is now used at the same time.  The group column on the Channels screen and in the guide has a section for each playlist, with its name as a heading and its groups under it; Favorites, All channels, Recent, My teams and your own groups stay at the top, and **Up** and **Down** step over the headings.  Each channel plays from its own playlist (server, login, User-Agent, catch-up) and gets its own playlist's guide.  Search, reminders, the watchlist, My teams and Movies on now cover them all.  Hiding, renaming or moving a channel of a playlist is kept with that playlist.  **Use this playlist** becomes **Make this the first playlist** (its groups first, and your Favorites and groups are its own), and **Playlist on** adds or removes a playlist's section.  With one playlist on, nothing changes.
- **Settings > API keys.**  Every key you paste, in one place: the TMDB token (movie and show details and posters) and the OpenSubtitles key with its sign-in, each with **Test**, like TMDB's.  Playback and My media still lead there.
- **Add a playlist entirely on the phone.**  In the phone app, Settings > Playlists > Add playlist… is the phone's own form: pick the playlist type (the full link, Xtream Codes, or an M3U address), fill it in, and the TV tests and adds it.
- **Turn a playlist off instead of deleting it.**  Settings > Playlists > the playlist > Playlist on (and Turn off in the web editor's Playlists) keeps its login and everything set for it, and leaves it out of switching until it is turned on again.  The playlist in use switches to the next one that is on; the last one on stays on.
- **The set-up tour runs on the phone.**  Settings > Playlists > the playlist > Set-up tour in the phone app only started it on the TV's screen.  It is now a page in the phone app with the same steps and choices, Next and Back, and Apply; nothing shows on the TV.
- **OpenSubtitles, set up step by step.**  Settings > Playback > Set up OpenSubtitles (and Find subtitles before it's set up) walks through it: a free account, the key for TiviBro with what to tick on the form, paste it, and TiviBro checks it with OpenSubtitles straight away, then an optional sign-in.  From the phone app's Settings the steps come to the phone, and leaving them for a while (to make the key) carries on where you were.
- **The web editor's Add a playlist starts with a Playlist type list** (the full link, Xtream Codes, or an M3U address); on a phone the three buttons that did this looked like tabs.
- **A box answered late on the phone still counts.**  Settings on the phone app ask their questions on the phone (like pasting the OpenSubtitles API key), and the TV stopped waiting for the answer after a minute: an answer sent later was dropped with "That question has gone".  The TV now asks the same question again behind the scenes and uses the answer.

### In alpha 86

- **Find subtitles searches each language on its own** (discussion #19, thanks ich0x).  OpenSubtitles answers 50 results at a time, most downloaded first, so English and Spanish together came back as 49 English and one Spanish.  Each language is now asked separately and shown under its own heading, up to 25 each, best match first: the right year (or season and episode), then the release name closest to what is playing (1080p, WEB, BluRay, the group), then trusted uploaders and downloads.  Machine translations go last.
- **The downloads and frame rate always show under a result.**  A long release name squeezed them out; names are now cut in the middle and the details sit on their own line.

### In alpha 85

- **A channel whose picture keeps freezing switches to its other format.**  Some live channels' MPEG-TS freezes the picture for seconds at a time with plenty buffered (timestamp jumps in the stream), whatever the buffer profile.  The first freeze is nudged as before; the second within 10 minutes, even after switching away and back, tries the channel's HLS version (or MPEG-TS, from HLS), and TiviBro remembers which one held up.
- **The screensaver stays off while you watch, also right after an update.**  webOS often starts TiviBro twice within a second, and the second start found its screensaver request still held by the first ("The client is already registered"), so the screensaver could come on over a channel.  It now asks again under a name of its own.
- **The web editor keeps working after the TV dozes** (#50).  A request to the TV's helper caught by the screensaver could stay unanswered for good, and TiviBro then stopped picking up anything the web editor or phone sent (backups, restore points, saves) until the editor was switched off and on, while the editor looked as if all was well.  Every request now gives up after a while and TiviBro looks again, and if anything sent waits 90 seconds unanswered, the editor says so and what to do.
- **Drafts are kept on the TV again** (#50).  Since alpha 56 every draft the web editor saved failed on the TV ("Could not keep a draft" in the log), so a reload or another browser couldn't get unsent changes back.
- **What's new shows soon after an update.**  It waited for the channel list to finish reloading, a minute or two on a big list.  Now it shows within a few seconds of the start, still not over a message, while you're pressing buttons, or while a channel is starting (for 20 seconds at most).

### In alpha 84

- **One reminder per game for your teams.**  A game carried by several channels got a reminder for each channel's time, plus its "possible Overtime" block and the replays after midnight: five for one Pistons game.  Now the same two teams within 12 hours are one game, with one reminder at its earliest start, and overtime blocks and replays get none.  The extra reminders an earlier version set are cleared on the next start.
- **Reminders on the phone show their channel while the TV is still starting.**  The phone's Reminders screen could say "Channel not in this playlist" for every reminder when the TV was still loading its channels.  The TV now keeps each reminder's channel name, and says "Channels still loading" if it has none yet.
- **The phone's Reminders screen shows the whole time.**  "10:00 PM" lost its "PM" in the narrow time column.

### In alpha 83

- **Subtitles look the way you like** (discussion #19, thanks ich0x).  **Settings > Playback** has **Subtitle colour** (white, yellow, gold, light blue or light green), **Subtitle size** (small to extra large) and **Subtitle background** (outline, a see-through box or a black box behind each line).  They apply to downloads, subtitles in the file and the stream's own.
- **Downloaded subtitles are kept for a week** (discussion #19).  Stop a movie on a work night and finish it at the weekend: its subtitles come back on, with your timing, without using another download.  **Settings > Playback > Keep downloaded subtitles** sets how long, or Off.
- **Film shape in Aspect** (discussion #31).  Any wide film fills the screen, sides cropped: 1.85, 1.90 (IMAX), 2.00, 2.20, 2.39 or 2.76, or type your own, like 64:27.  Remembered per channel, movie or episode like the other shapes.
- **Notices wait until the movie is over** (discussion #35).  A watchlist find while a movie or episode plays full screen shows afterwards ("While you watched: …"), and any notice in full screen now shows near the top, clear of the subtitles.  **Settings > Playback > Hold notices during movies** turns the waiting off.  Reminders you set still come on time.
- **The buffer pill's colours fit the Automatic buffer** (discussion #36).  Green now runs down to half the refill goal, so a steady stream on a small cushion no longer sits in yellow; red is for under a second.  "most 24s" now sits right after the bar.
- **The web editor's sign-in on a phone** (discussion #36).  The **Show** button covered the whole password box on narrow screens; it now sits inside the box's right end.

### In alpha 82

- **MKV subtitles keep up in movies with many languages** (#48, thanks moritzm784).  Only the subtitles you are watching are read from the file, as for MP4 files, so a movie with dozens of subtitle languages no longer shows its lines late or not at all.  A language you switch to is read as you pick it.
- **The subtitle menu keeps its settings at the top** (#49, thanks moritzm784).  **Find subtitles…**, **Timing** and **Line up with another track…** now come first under a **Settings** heading, and the video's own subtitles follow under **In this movie** (or episode, or stream) with how many there are.  The menu opens on the subtitle that is on.  Before, a movie with dozens of languages put Timing at the very bottom.

### In alpha 81

- **Each channel switches between MPEG-TS and HLS by itself, whichever holds up** (#47, thanks ich0x).  A live channel that drops twice in three minutes, or trickles in too slowly to keep up, now switches to its other version straight away, and back again if that one does worse (at most three switches in ten minutes).  A version that doesn't play at all (missing, or no picture within 8 seconds) sends it straight back.  It used to wait for three drops, and a switch on the last reconnect of the budget was overridden: the channel went to the TV's player, then back to MPEG-TS, before HLS was tried.  What worked is remembered for the channel, after a restart too.

### In alpha 80

- **The phone app no longer closes when you open a channel's schedule** (CNN in the guide, on election night).  The guide listed two programmes at the same start time; TiviBro kept one with no time of its own, and the phone's schedule, which lists programmes by start, closed on the repeat.  Programmes with no time of their own are now left out of schedules, search, Movies on now and what's next, on the TV and the phone, and the phone app can't close on a repeated start any more.
- **What's new no longer gets skipped.**  A start that reloaded at once (the TV's helper was slow to answer) marked the new version as seen before the list could show, so the next start skipped it.  It now counts as seen only once it has shown, it waits for a quiet moment (not while a channel is starting or you are pressing buttons), and the list leaves out the release's own heading and the changelog link, on the TV and in the phone app.

### In alpha 79

- **Small TVs stop closing while a channel reconnects** (#42, #46, thanks ich0x).  On a 32-inch LG with little memory, the biggest buffer profiles held a minute of HD video, and a reconnect built a new player while the old one's memory was still being freed: webOS closed TiviBro.  After TiviBro closes while playing, and on any TV that reports 1 GB of memory or less, playback now goes memory-safe for a week: at most 20 seconds read ahead, and a second's pause before a reconnect starts the new player.  Stream info shows "memory-safe" next to the buffer profile, and problem reports say how much memory the TV reports.
- **TiviBro tells you when there's an update, and installs it.**  Each time TiviBro starts it looks for a newer version, and if there is one it shows what's new in it straight away.  On a rooted TV with the Homebrew Channel, **Install and restart** installs it and TiviBro starts again on it; **Later** asks again next time.  Other TVs say where to get it.
- **After an update, a list of what changed.**  The first time a new version starts, on the TV or in the phone app, it shows what's new in it, however it was installed.
- **▲ on the first row goes to the last**, as **▼** on the last already went to the first: in the guide, the group lists, Movies and Shows categories, My media shelves and pop-up menus too.

### In alpha 78

- **Live channels start faster, and learn.**  The new **Automatic** buffer profile (now the default; one picked by hand is kept) learns from each provider as you watch.  It starts like Balanced, then a provider whose channels hardly ever run dry starts channels at 0.8 s instead of 2 s (about a second sooner on a provider without a head start), and a shaky one gets a bigger cushion from the start.  **Settings > Playback > Profile details** shows what it learned.
- **Each channel remembers what it needed, across restarts.**  A channel that only plays as HLS or on the TV's player starts that way at once instead of spending seconds on the others first, and a channel that ran dry keeps the bigger cushion it earned.
- **A stream that trickles in is reconnected before it runs out.**  When video keeps arriving at under half its speed, TiviBro reconnects while there is still a cushion (the last picture stays on screen) instead of playing it down to nothing first.  Stalls and slow patches that catch up are left alone.
- **Faster channel changes after a while away**, since the helper reuses the provider's address while it checks it in the background, and **Stream info** says where a start spent its time: the first data, the first picture, then the buffer.
- **Logos from a busy host fill in.**  Channel logos are often all on one free host, and a guide full of them asked for dozens at once: the host turned most away ("too many requests") and they stayed blank (#45).  The helper now waits as long as the host asks, sends that host's logos one at a time for a minute, and asks for each turned-away logo once more; a logo still missing is tried again a minute later.  Streams are never held back.
- **Buffer settings say what a live channel can really hold** (#44, thanks ich0x).  A live channel only banks what the provider sends ahead of real time, often 10 to 40 seconds, whatever the profile allows.  The profile help and **Read-ahead** now say so, **Profile details** says "holds up to", and buffer info shows the most this channel has reached (*most 34s*).

### In alpha 77

- **Seeing the TV come on over Bluetooth is more reliable.**  An LG TV advertises over Bluetooth in standby too, and counts each change of state in its advertisement.  The app now waits for that count to move on (as it did about ten seconds after a Turn on with the phone's Wi-Fi off) instead of guessing from when it first heard the TV, so a TV the phone hears late is no longer taken for one that just came on.

### In alpha 76

- **App update on the home screen.**  The first TV's card has an **App update** tile next to Remote, Guide and the rest (and a **Check for an app update** button while the TV is off).  It asks GitHub at once: a newer app shows the **Update now** card, otherwise the app says you have the newest one.
- **The phone sees the TV come on over Bluetooth too.**  While **Turn on** wakes the TV, the app (on Android 12 and later) also listens for the TV's own Bluetooth signal, the way LG's ThinQ app does, so with the phone's Wi-Fi off it can still say the TV is on.  Android asks once more for **Nearby devices** to allow it.  The TV's menu on the home screen has a **Bluetooth log** of the last wake, with **Listen for the TV** and **Share**, to look into a TV that doesn't wake.
- **The phone notices the TV as soon as it is back on Wi-Fi.**  After a **Turn on** with the phone's Wi-Fi off (the Bluetooth wake still works), the app said the TV didn't answer and kept showing it as off until its next check.  It now says the wake was sent over Bluetooth and that Wi-Fi is needed to see the TV, and checks every TV the moment the phone is back on Wi-Fi.

### In alpha 75

- **The phone app turns the TV on over Bluetooth too.**  **Turn on** and the Quick Settings tile now also send LG's Bluetooth wake signal, the way LG's ThinQ app does, next to Wake-on-LAN, so a TV that ignores the network wake still comes on.  The app registers itself with the TV by itself while the TV is on, Android 12 and later ask for **Nearby devices** the first time you press **Turn on**, and if Bluetooth is off on the phone the app says so and wakes the TV over the network only.
- **The phone app updates itself.**  When a new TiviBro app is out, **Update now** on the home screen downloads it with a progress bar, checks it is the release GitHub describes, and installs it over this one (Android asks you to allow TiviBro to install apps the first time, and to confirm).  If anything goes wrong, **Download** still opens the APK in the browser.
- **Turn on reaches every network card the TV has.**  The phone app used to send Wake-on-LAN only to the card the TV was using when the app last saw it.  It now learns the TV's Wi-Fi and wired addresses and wakes all of them, as LG's ThinQ app does, so a TV that was on Wi-Fi last time and is wired now (or the other way round) still comes on.

### In alpha 74

- **No more restarts while a big library gets its details.**  Adding a 1,600-movie Dropbox folder made TiviBro grow by about 3 MB a second while it looked up posters and details, until webOS closed it for using 950 MB of the TV's 2 GB.  Every movie's details saved the whole library again, and the TV kept a copy of each save.  Details are now saved together every few seconds, and big saves are sent in a way the TV frees at once: the same lookup now stays flat.

### In alpha 73

- **Dropbox in My media.**  Sign in with the phone app (Settings > My media > Add media > Dropbox), pick a folder, and its movies and TV shows join My media on the TV.  Movies play straight from Dropbox.  The TV keeps only the sign-in, out of backups, logs and problem reports, and removing the source signs it out.

### In alpha 72

- **The audio converter comes with TiviBro.**  No download and no question: the helper unpacks it onto the TV's storage the first time it runs.  The package grows by about 3 MB (both TV builds, with their licences).
- **Converted movies show their picture.**  A converted movie streamed to the TV's own player played sound over a black screen.  It now plays in TiviBro's own player, the way live channels with Dolby Digital do, with the picture copied as it is.
- **Sound and picture start together after a resume or a skip.**  A converted movie started its picture at the nearest full frame before the spot and its sound at the spot itself, so the first second or two was silent.  Both now start at the same frame.
- **Converted movies play through without stopping.**  The converted stream was marked as live, so the TV's own player only ever held a few seconds of it and then stopped asking for more: the picture ran out, TiviBro reconnected and it happened again every few seconds.  It is now sent as an ordinary movie file, which the player reads the whole way through.

### In alpha 71

- **Converted sound keeps playing.**  LG's own player reads a movie in long pulls, hangs up when its buffer is full and later asks for the next part.  The converted stream could only be read from the start, so the picture went black, TiviBro reconnected and the movie began again.  The conversion now runs ahead into a spool on the TV's big storage (at most about half a gigabyte, cleared as the movie goes), and the player gets whatever part it asks for.

### In alpha 70

- **The audio converter is offered when it's needed** (alpha 69 only offered it once, and not at all for a movie whose name didn't give its sound away).  A movie whose sound the TV can't play now asks every time until you choose **Don't ask again**, including when only the file's own tracks show it is DTS or TrueHD: TiviBro reads them as the movie starts, offers the converter, and carries on from the same point with sound.  The "can't play" notice now says where the converter is: **Settings > Playback > Audio and subtitles**.
- **Scans count episodes too.**  After a rescan, My media now says what it found as "3 movies and 24 episodes on Home server" on the TV, in the phone app and in the web editor, instead of only counting movies.  A source set to TV shows only counts episodes.

### In alpha 69

- **Sound the TV can't play is converted.**  LG TVs from 2020 to 2022 (the C1 and C2 among them) can't play DTS, no LG TV plays Dolby TrueHD, and FLAC surround fails, so movies with only that sound played silent.  TiviBro now checks the sound before a movie, episode or My media file starts.  If the file has another audio track the TV plays, in your language, it plays that one.  Otherwise the network helper turns the sound into Dolby Digital (AC-3) while you watch, the picture untouched, and TiviBro says so once.  Seeking starts the conversion again from the new spot, and the time, progress bar, resume point and subtitles keep the movie's own time.  Live channels whose sound the TV can't play are converted too.
- **The audio converter is a small download, only when needed.**  It is a 2 MB build of ffmpeg, made for TiviBro and published on its GitHub releases.  The first movie that needs it asks before downloading.  The helper checks its fingerprint, keeps it on the TV's storage and runs it at low priority so the TV stays responsive.  **Settings > Playback** has **Convert audio the TV can't play** (Automatic or Off), the converter's status, size and where it is kept, and **Get the converter now** or **Remove the converter**.  **What this TV can play** lists which formats get converted on your TV.
- **Watched movies and episodes get a ✓** (thanks to moritzm784, pull request #41).  In **Movies** and **Shows**, a title you watched to the end used to look the same as one you never started, so it was hard to see where you left off.  Now it keeps a ✓ in the list and "Watched" in its details, a show opens on the episode after the last one you watched and its row shows that episode ("S1 E5") with how far you got, **Hold OK** has **Mark as watched** and **Mark unwatched**, and **Resume** on a show plays the episode you're on.

### In alpha 68

- **Favorites only in Favorites, if you like** (thanks to moritzm784, pull request #40).  **Settings > My media > Favorites also in lists** (on by default).  Turn it off and a favorite movie or show is shown only in **Favorites**, not again in **Movies** or **TV shows**.
- **My media opens on the first item on screen** (thanks to moritzm784, pull request #40).  It used to jump straight to the **Movies** shelf, past **Continue watching** and **Favorites**.  It now starts on the top shelf that has something, and stays put once you press a button.
- **Deleted files leave My media** (thanks to moritzm784, pull request #40).  A movie or episode you deleted from your server no longer waits in **Needs review** as a missing file: after a complete rescan it is gone from My media.  TiviBro keeps it out of sight for 30 days in case the server only listed it out for a while (a media server rebuilding its list, a disk that wasn't connected), so a file that comes back keeps its details, favorite and watched state.  A scan that couldn't read every folder, or found nothing at all, changes nothing.

### In alpha 67

- **Restore points and draft history move to the TV's big storage.**  They were kept in the browser's own storage, which on LG TVs sits on the small partition webOS itself uses (720 MB on a C2, two thirds full), and a big playlist's 45 restore points can take many MB.  With the network helper running they now live with the playlists and guide on app storage, and older ones move over the first time they're read.
- **Built-in subtitles keep up when the provider refuses a read** (thanks to moritzm784, pull request #39).  When the provider refuses a subtitle read or the session runs out, the MKV and MP4 subtitle readers now wait together, ask once for a new session (checking it's still the same file) and carry on, also across seeks.

### In alpha 66

- **The TV's screensaver stays away while something plays** (issue #37).  webOS starts its screensaver when no button has been pressed for a while, even over a channel or a movie, and with a homebrew screensaver such as Aerial it showed as a black screen with text over the picture.  TiviBro now asks the TV to wait while live TV, a movie or episode, My media or catch-up plays, loads or buffers, and lets it start when nothing plays, playback is paused, or TiviBro is in the background.  Nothing to switch on, and no extra permissions.  Each time it holds the screensaver off, the log says what was playing.
- **Channels that aren't playing lately are marked** (issue #37).  A channel whose last two tries both failed, while the playlist's other channels play, shows a small amber **not playing lately** tag in the channel lists and the phone app, and **not playing** in the guide's channel column.  The tag goes the moment the channel plays again, and after three days on its own.
- **The last rows of long lists show whole** (discussion #36).  A menu with rows that wrap onto two or three lines, like subtitle search results, starts lower so the focused row is never cut off at the bottom, and leaves out a half row.  The guide's last channels no longer sit under the button hints after its row size was changed in Settings, and a message box always shows its buttons under long text.
- **A steadier buffer pill** (discussion #36).  The buffer meter is now three parts that keep their width: the bar, the picture and engine, and the speed.  Changing numbers no longer push the bar back and forth, and the seconds banked are written inside the bar, light over the empty part and dark over the filled part.
- **Down on the last row goes back to the top.**  In the guide, Down on the last group or the last channel goes round to the first, and so does Down on the last group of the Channels screen (its channel list already did).  Up on the first row stays where it is, as before.  Holding Down still stops at the bottom.
- **No more "TiviBro hit an error" for nothing** (issue #37).  When a channel switched to the TV player, the TS player's worker could throw an error the TV hides the details of ("Script error.").  TiviBro carried on fine, but the next start offered to report it.  Those are now a warning in the log, and a report sent after an error (rather than a close) no longer says TiviBro closed unexpectedly.
- **Subtitles in MP4 movies and episodes** (thanks to moritzm784, pull request #39).  Built-in subtitles in MP4 files from your provider and from My media now show in **Subtitles**, with their language names.  Only the subtitle you turn on is read.
- **Subtitles stay off when you turn them off.**  Choosing **Off** is kept when the player reconnects, even with automatic subtitles on, and a subtitle no longer turns itself on when an MKV or MP4 file's tracks appear.

### In alpha 65

- **A paused movie plays again after a long pause** (issue #34).  When the provider closed the connection during the pause, the movie could refuse to load and even say its format can't be played.  A movie or episode that was playing is now always opened again at the same spot: after a pause of a few minutes it reopens on play, a link that expired meanwhile is asked for again, and the network helper no longer cuts a paused movie's connection after 30 seconds.  If the provider really won't let it back in, the message says so and OK tries again from where you were.
- **Aspect, for pictures with the wrong shape** (discussion #31).  The quick menu's Picture is now **Aspect**: Original, Fill, Zoom, 4:3, 16:9 (for a 16:9 picture squashed into 4:3), 21:9 (a letterboxed 2.35:1 film fills the screen) and 4:3 to 16:9.  Each channel, movie and episode remembers its own, and **Settings > Playback > Aspect** sets the default.  With the TV player some TVs keep the picture as it was, and the menu says so.
- **Subtitle lines no longer get stuck on screen** (discussion #19).  TiviBro now draws downloaded subtitles itself, exactly the lines whose time is now, so a line moved by Timing, Line up or a seek can't stay behind with newer lines drawn over it.
- **Frame rate fix for subtitles.**  **Subtitles > Timing > Frame rate…** scales every line for a subtitle made for a copy at another frame rate (23.976, 24 or 25 fps), for lines that drift further out of time as the film goes on.
- **The phone app keeps working when the TV's clock is off** (issue #32).  A TV whose clock doesn't sync (an app blocking the time server, for example) made the phone app fail with "clock" until it was paired again.  The app now takes the TV's time from its answer and tries again, and the message says what's wrong if it still can't.
- **Update notices that show up** (discussion #33).  TiviBro looked for a new version only once a day, 45 seconds after it started, so a TV that's never switched off rarely heard about one.  It now looks every 6 hours while open, says so once per new version, and **Updates, about and diagnostics** in Settings is marked until you install it.
- **The phone app says when a new version is out** (discussion #33).  The home screen shows a card with **Download** and **What's new** when GitHub has a newer TiviBro app (checked each time the app opens).
- **Typing from the phone, every time.**  A box that opened on the TV right after another change could stay invisible to the phone app (it was told about the screen as it was a moment before).  It now always gets the newest one.

### In alpha 64

- **Settings, cleaned up and the same everywhere.**  The TV, the phone app's Settings tab and the web editor now share one layout and the same names: Playlists, Guide, Channels and groups, Channel and group names, Reminders and watchlist, Playback, My media, Remote and buttons, Appearance and start screen, Parental controls, Backups and restore points, Phone app and web editor, and Updates, about and diagnostics.  Every row's text was checked against what TiviBro does today.
- **The phone app does it on the phone.**  When a setting asks something (a box to type in, a list to pick from, "are you sure"), the question now comes up on the phone instead of on the TV.  The few that need the TV's screen (the button tester, learning a button, the set-up tour, pairing) say so.
- **A new home screen in the phone app.**  Each TV has shortcuts: Remote, Guide, On now, Movies and Shows, My media, Reminders, Edit channels, Backups and Settings.
- **Backups and restore points in one place.**  In the phone app: backups kept on the phone, a locked backup file to save or restore, and the restore points on the TV.  The web editor's two pages are now one, and the TV has its own Backups and restore points section.
- **See your reminders.**  Every reminder still to come, with Cancel and Cancel all: in Settings > Reminders and watchlist on the TV, the phone app's Reminders (also the bell on its Guide tab), and the web editor's Reminders and watchlist page.
- **Channels with no guide.**  A radio stream or a camera never gets a guide: Hold OK > No guide for this channel (or Ignore in the web editor's Guide page) keeps it out of guide matching and stops "No guide information".  Settings > Guide lists them to undo.
- **How your guide is built, explained.**  The Guide settings and the editor's Guide page now say, in order, where programmes come from: your provider, your own sources, the public fill-in (epg.pw, iptv-epg.org and Pluto TV's own guide for Pluto channels), then matching.
- **Group names get their own prefixes and suffixes.**  Channel and group names (was Channel names) has group prefix and suffix lists next to the channel ones, on the TV and in the web editor, and Shorter group names moved there.
- **Web editor tidy-up.**  Tips can be dismissed (Show hidden tips brings them back).  The Clean up your guide steps can each be skipped, fold away when done, and have a collapse button.  Local channels starts with a search for your city.  My media's corrections are now "Fix TV show episodes", with what it is for.  One colour scheme, matching the TV and the phone app.

### In alpha 63

- **Add media from the phone.**  **Settings > My media** in the phone app has its own forms now: **Add media** lists the servers the TV finds on your network, or takes a WebDAV address and login typed on the phone.  Tap a source to rescan it, change what it holds (movies, TV shows or both), fetch its details or remove it, and paste your TMDB token there too.  Logins only travel sealed.
- **Sort TV shows by.**  Next to **Sort movies by** in **Settings > My media** (on the TV, in the phone app and in the web editor): name, first aired or date added.
- **Movies on now by genre.**  Under **On now** and **Starting soon** come the same movies by genre (Action, Comedy, Family…), on the TV and in the phone app's On now tab.
- **No more "My media is for movies only" note.**  Scans only mention the trailers and extras they leave out, as episodes go to TV shows.

### In alpha 62

- **Your playlist logins are private to TiviBro.**  The files where the network helper keeps playlists, movie and show lists and guides were readable by other apps on the TV: their folder is shared into other apps' sandboxes (YouTube, Netflix, the browser and more).  They are now readable by TiviBro only, and files from earlier versions are locked down when TiviBro starts.
- **The guide survives TiviBro updates.**  It was kept in the helper's own folder, which every update replaces, so each update downloaded and read the whole guide again.  It now sits with the playlists on the TV's storage.
- **Storage with the most room.**  TiviBro keeps its data on the TV storage that survives updates and has the most free space (app storage on recent LG TVs, not the smaller user data that webOS needs for itself), and stays there.  **Settings > Diagnostics** and problem reports say where, and how much room is left.  Channel logo lists moved there too, out of the app's small browser storage.

### In alpha 61

- **TV shows in My media** (thanks to moritzm784, pull request #30).  Shows on your own DLNA and WebDAV servers are found next to movies, in flat, nested or mixed folders, and open into seasons and episodes.  With your TMDB token, shows get posters and details on their own, and the seasons you have get episode names, summaries and pictures.  Episodes remember where you stopped and offer the next one, files TiviBro isn't sure about wait in **Needs review** for a quick fix (on the TV or in the web editor, with undo), and a file holding several episodes can use its chapters.  New sources find movies and shows; a source you already have stays movies only until you set its **Content** in Settings > My media.  The library is kept by the network helper in small files, read only when needed, so big libraries fit on older TVs, and it runs on every webOS version from 4 on.
- **Exiting asks first.**  Back to exit (after **Press Back again to exit**) now brings up **Do you want to exit?** and you choose, instead of TiviBro closing at once: the TV's own question on webOS 6 and later, and the same question from TiviBro on older TVs.

### In alpha 60

- **Movies and Shows from M3U links.**  Many providers give one M3U link with their films and series in it.  Those now go to **Movies** and **Shows**, by category, instead of filling the channel list: films as movies, and episodes gathered into shows by season, played from the links in the list.  Search finds them too.  The network helper keeps the library on the TV's storage, so a list with 300,000 titles still fits (issue #26's list: 2,775 channels, 21,946 movies and 7,048 shows).  Reload the channel list once to get them.
- **Guide fallback messages explain what happened.**  When the provider guide fails, TiviBro says it is checking public guides and only says it is using them when matching listings are available.  The TV and web editor keep the original source error for diagnosis.
- **More embedded subtitles in MKV movies.**  Movies with large subtitle indexes no longer lose all their tracks.  ASS/SSA and WebVTT tracks show as plain text alongside SRT.  My media finds MKV subtitles even when a playback link has no file extension.  Track names and newer language tags are read, and Timing also moves the subtitle overlay.
- **One subtitle language at a time.**  The MKV overlay keeps the selected track when another track becomes active, including after skipping backward or forward, preventing languages from stacking.
- **Subtitle text stays readable in more files.**  ASS drawing instructions are left out of plain text, and literal words such as `<Enter>` are kept.
- **Line up survives a seek.**  A subtitle lined up with another track (or moved with **Timing**) stays in time after skipping or a reconnect, including subtitles read from an MKV file as it plays.
- **WebDAV movies can play directly with a login.**  Servers using HTTP Basic authentication work alongside signed file links.  The helper keeps the login out of playback addresses and handles seeking and subtitle reads.  Invalid stream redirects return an error instead of leaving playback waiting.

### In alpha 59

- **A playlist that keeps closing TiviBro is stopped** (issue #25).  If TiviBro closes twice in a row while loading or reloading a playlist, that playlist's **Reload channel list** becomes **Only when I ask**, and the next start says so.  When nothing of the list is kept yet, it asks first: try it again, change the connection, use another playlist or add one, instead of loading it a third time.
- **Stop a load with the remote** (issue #25).  **Back** on the loading screen offers to stop loading a playlist, and **Settings > Playlists and guide > the playlist > Stop reloading** stops a reload and keeps the channels you had.
- **When most of a playlist won't play, TiviBro says so** (issue #25).  Five or more channels failing with errors from the provider (404 Not Found, 522 and the like), and next to none playing, means the list itself is the problem even when the login works and the account is active: out of date, or channels that only work from another country.  It says so once a day, with **Reload the channel list**.
- **Logins hidden in more links** (issues #25 and #26).  The log and problem reports now hide the username and password in the short links many M3U lists use (`http://server/user/pass/12345.ts`), not only in `/live/` links, and the network helper's control key.  The report relay masks them again, and on GitHub every new or edited issue, comment and discussion is checked and masked too, whoever posted it.
- **Huge M3U lists with a film library load on older TVs** (issue #26).  Some M3U lists carry a provider's whole film and series library as entries: one had 2,775 channels and 307,413 movies and episodes (93 MB), which closed TiviBro on a 2020 TV.  In a list of more than 100,000 entries TiviBro now keeps the live channels and leaves the movies and episodes out (it says how many; Movies and Shows come with an Xtream Codes login), and the network helper reads the list with far less memory.  If the helper still can't read a list, TiviBro says it's too big for this TV instead of trying to read it itself and closing.
- **Phone app: editing backups without the TV, easier to start** (discussion #23).  Opening **Edit channels** with the TV now says "channel list saved" once the phone has it (or why it couldn't), each backup says which of its playlists can be edited on the phone, and very big lists (186,000 channels) get through: the editor sends them gzipped, in pieces.

### In alpha 58

- **Content filter** (discussion #20): **Settings > Parental controls > Content filter** takes channels out of everything, the guide, lists, Search, the phone app and the web editor, with no PIN.  **Hide adult channels** knows the usual words in several languages (and leaves "Adult Swim" alone); add your own words and call signs; and **Hide with the content filter** is in a channel's or group's options while watching or in the guide.  A new TV asks on the set-up tour's first screen, before any channels show.
- **Find subtitles for movies and shows** (discussion #19): **Subtitles > Find subtitles…** looks on OpenSubtitles.com for what's playing, in your subtitle languages, with your own free API key.  **Timing** moves a subtitle earlier or later, and **Line up with another track** fixes one that's off by matching it to one in time, frame rate included.
- **Phone app: backups without the TV** (discussion #23): edit a backup's channels in the web editor right on the phone, change settings inside a backup, name, duplicate, merge and delete backups (delete asks twice).  Each makes a new backup to restore on the TV when you're ready.
- **Closed captions on live TV.**  **Captions** in the quick menu (OK in fullscreen) turns them on or off for every channel, like a TV's CC button; also **Settings > Playback and buffering > Closed captions**, with a caption size.  TiviBro reads the CEA-608 captions US channels carry in the video and draws them over the picture in fullscreen, in time with it (pop-on, roll-up and paint-on).  Stream info says whether the channel has any.  Not with the TV player.
- **Guide row size** (Settings > Guide, start screen, reminders): Bigger and Biggest, a little taller rows with bigger names and titles, for smaller TVs or reading from across the room.
- **Bigger movie posters** in the guide's details.
- **The channel guide over the video** is called that everywhere now (it was "Channel list"), and the remote table in the user guide matches what the buttons do.

### In alpha 57

- **TiviBro tells you when the developer answers your problem report.**  Reports sent from the TV or the web editor are opened on GitHub by the report relay, so whoever sent one heard nothing back.  The TV now keeps the reports it sent and asks every few hours (only the report numbers leave the TV).  A reply, or the report being closed, shows once: what the developer wrote, **Update to** the version with the fix when yours is older, a code to read the whole thread on your phone, and **Still happening**, which sends the log as it is now (with a note if you want) and reopens a closed report.  During fullscreen it waits, with a short note, until you're back.  **Settings > Diagnostics > Your problem reports** lists them all with their status, and **Check now** asks straight away.

### In alpha 56

- **Very big playlists don't close TiviBro when they reload** (issues #24 and #25: 186,928 channels on a 2022 32-inch TV).  A reload was the moment memory ran out; it now asks much less of the TV:
  - One reload at a time.  A second (Reload channels while the scheduled reload runs, the web editor) waits for the first instead of downloading and reading the list again.
  - The network helper saves the list it just read as the playlist's copy on the TV, so TiviBro no longer turns hundreds of thousands of channels back into text to save them.
  - The public guide waits until a reload is done, and looks for at most 30,000 channels with no guide (your groups, Favorites, recent channels and shown groups first).
  - The phone app gets at most 30,000 channels of such a list.
  - A playlist over 100,000 channels gets a one-time note on what helps (Reload channel list: Manual, or a smaller list from the provider).
- **Problem reports no longer say "using 10 MB" when the TV doesn't say.**  webOS 22 answers a fixed placeholder for memory; reports now say unknown.
- **The playlist's size shows in the log again** (an M3U read by the network helper said "NaN KB").

### In alpha 55

- **Movies on now stays on the shelf you're on.**  It opened on Starting soon, and Up to On now jumped back down whenever pictures arrived, when a movie was on now and again later.  It now opens on On now and keeps your place.
- **Two programmes at once on a channel no longer mix up.**  When a guide still lists an old schedule next to the new one (FX showed National Treasure 10:00pm to 1:00am and X-Men 10:25pm to 12:55am, X-Men airing), the later start wins: the earlier one ends there.  The details, Movies on now and the grid now agree with what's on.
- **Phone app: movie posters.**  An **On now** tab shows the TV's Movies on now as big posters (On now and Starting soon); a tap opens the movie with its backdrop, title logo, plot and every channel showing it, to watch on the TV or set a reminder (asked first).  Movies in the phone's guide and schedules show their poster and year, genres and rating.

### In alpha 54

- **Movies on now, a screen of its own.**  In the side menu while a TMDB token is saved: big posters of the movies on now and starting in the next three hours, the focused one large over its backdrop with its title logo, its channel, time left and plot.  OK watches it (for one starting later it asks first: remind me, watch the channel now, or Cancel); Hold OK lists every channel showing it.

### In alpha 53

- **Show or hide channels, like TiviMate.**  Hold OK on a channel (or a group) and choose **Show or hide channels…**: the guide (or the channel list) puts a tick on every row, hidden channels too, right where you are.  OK ticks or unticks; Red for Show all, Hide all, Hide channels with no guide information or Leave without saving; Back saves.  The phone app has it too: press and hold a channel.
- **Movies on now, and movie details in the guide (with your TMDB token).**  TiviBro finds the movies in your guide: the guide's Movie category, a year in the title, long programmes on movie channels, and other long programmes TMDB knows well as films.  A movie's details in the guide show its poster, year, runtime, genres and TMDB rating; the grid marks it **Movie**; and a **Movies on now** group lists the movies on now (most left first) and starting within the hour.  Answers are kept 30 days.  The TMDB token can now be added, tested and removed in Settings > Guide, start screen, reminders too.
- **Full themes.**  Settings > Look > Theme sets every colour at once: Black and white, Tokyo Night, Dracula, Nord, Gruvbox, Catppuccin Mocha, Solarized Dark, One Dark, Rosé Pine, Everforest, Kanagawa and Monokai.  Your own mix keeps the background and accent choices.
- **One style for the coloured buttons.**  The hint bar shows every coloured button as a coloured square and what it does, in the same order everywhere (the guide said "Red" in words next to a blue square).

### In alpha 52

- **My teams stays between games and says when the next one is.**  With no game on or within the window, the group no longer disappears from the guide and the channel list: it reads "No games on now or in the next 6 hours.  Next: Detroit Red Wings at Florida Panthers, Tomorrow 7:00pm on NHL | DETROIT RED WINGS."
- **Yesterday's event channels aren't tomorrow's games.**  An event channel named with only a time ("Vikings @ Lions 1:00 PM"), still up hours after the game, no longer counts as a game the next day.
- **Test TMDB token.**  Settings > My media and the web editor can check whether the saved token still works.
- **Movies without details or posters get them on their own.**  With a TMDB token saved, new movies are looked up after each scan and when TiviBro starts, quietly.  One TMDB can't match waits a week; Yellow or Find movie details still tries.
- **No more "Started at …: Next game" questions when TiviBro opens.**  Alpha 51 cleaned up the placeholder reminders that hadn't started yet, but kept the ones whose time had passed while TiviBro was closed, and asked about each of those on opening.  Those go too now, and a placeholder ("Next game: …", "No future events scheduled") is never asked about, whoever set the reminder.

### In alpha 51

- **No more reminders for "games" that aren't.**  An earlier version set My teams reminders for team channels' placeholders ("Future events for Detroit Tigers not found yet", "No future events scheduled") and their "Next game" listings.  TiviBro now removes those from the reminder list when it starts, the TV's helper refuses to show or schedule them even before TiviBro is next opened, and "no future events" style listings never count as games.
- **Reminders know when nobody's watching, on rooted TVs.**  In developer mode the TV refused the helper two questions: is the screen on (or the screensaver / Always Ready), and which app is in front.  So reminders could come up over the screensaver.  On rooted TVs install.sh, or TiviBro itself through the Homebrew Channel, now adds just those two permissions for the helper.
- **Reminder pop-ups with Watch and Dismiss on rooted TVs.**  The TV only takes alerts from LG's own apps, so reminders with TiviBro closed came up as a plain notification.  On a rooted TV the helper now sends the same alert as root through the Homebrew Channel (the programme and channel names go in a file, never on a command line).  Other TVs keep the notification.
- **Phone app: TiviBro log.**  **Settings > TiviBro log** in the phone app shows the TV's log (the app's and the network helper's), the same as Report a problem with provider and server names taken out.  **Problems only** and **Share**.

### In alpha 50

- **Phone app: My media.**  A **My media** tab (once the TV has a source) shows Continue watching, Favorites and All movies as a poster grid with search.  Tap a movie for its details, then **Resume on TV** or **Play on TV**: the TV opens My media and plays it.
- **Pictures of My media** in the user guide, the README and on tivibro.app.

### In alpha 49

- **My media plays your own movies from DLNA / UPnP and WebDAV sources.**  It joins the menu once you add a source in **Settings > My media**.  Browse poster shelves for Continue watching, Favorites and All movies, with the usual movie player, favorites and resume positions.  Source setup stays in Settings and the web editor.  WebDAV playback currently requires a redirect to a playable file link.
- **My media is for movies only for now, and says so.**  Scans leave out TV (season folders and episode files), trailers and extras (Extras and Featurettes folders, "-trailer" files, short clips, much smaller videos next to a movie), and say how many they left out.
- **My media can fetch translated movie details and artwork from TMDB.**  Save your own token on the TV or through the web editor, choose a language, and correct matches from movie options.  Public builds contain no token; media logins and the token stay out of backups and problem reports.
- **Rescan and sort your movie library.**  Green rescans all sources; Yellow fetches missing or outdated movie details.  Sort by name, release date or date added.  Failed, empty or incomplete scans preserve saved entries, and library changes survive restarts.
- **Audio can fall back to a second language.**  In **Settings > Playback and buffering**, choose a preferred audio language and a fallback (off at first).  When neither is there, the stream's own track stays.  Thanks to moritzm784 for My media and this.

### In alpha 48

- **My teams fills in as soon as the guide arrives.**  Right after TiviBro starts, the group was worked out before a big guide had loaded, and kept only the event channels for minutes.  Now it looks again the moment the guide is in, so your team's channel and the local station showing the game appear.
- **At most 8 channels a game in My teams**, your team's channel and the channels in your own groups first (a network game is on dozens of local stations).
- **A college game is no longer taken for your team** when its description only uses nicknames ("the Tigers and the Cardinals").  Replays aren't listed either.

### In alpha 47

- **My teams fixes from the first real game day.**
  - The local station carrying the game is there when you keep it in your own group (**Local channels**) and its provider group is hidden.  Search finds it the same way.
  - Team channels whose guide only says "Next game Mon 7:30pm" are no longer listed as if the game were on.
  - The opponent's own team channel is left out (your team's channel is enough), unless you follow both.
  - Pregame and postgame shows, highlights and the like aren't games.

### In alpha 46

- **My teams only lists games.**  The group has the games on now at the top and the ones starting within **Games starting within** below, soonest first.  A team's own channel is in it only while it shows a game, so "Future events for Detroit Tigers not found yet" or a game tomorrow night no longer puts a channel there.  Shows about one team (a pregame show, a team magazine) aren't games either.
- **Games named only in the description count.**  A local station's "NFL Football" with "Minnesota Vikings at Detroit Lions" in its description is in My teams now.
- **Search looks in descriptions too.**  After the titles, programmes that have what you typed only in their description are listed, with the words around it.  Searching **lions** finds the local station carrying the game.
- **Phone app: Follow a team** from a team channel's long-press options.

### In alpha 45

- **My teams.**  Follow your NFL, NBA, NHL, MLB, WNBA and MLS teams in **Settings > Groups, sorting, hidden > My teams** (or hold OK on a team's channel and choose **Follow**).  A **My teams** group near the top of the guide has their games on now (every channel showing them, together), then their next games, then the teams' own channels from your provider's team groups.  Their games can get reminders too (off at first).  For now the main leagues only: no college, junior, minor league or other countries' teams yet.
- **Remote buttons in the guide can be changed** (**Settings > Remote control > In the guide**).  The colour buttons, Play, Info, Stop and Hold OK each pick an action, including **Watch fullscreen** (the channel in the window, else the highlighted one) for remotes without a Play button.  The defaults are what the guide did before.  The old **In the channel list** page is now just the Channels screen.
- **Events by time is easy to bring back.**  **Settings > Groups, sorting, hidden > Show Events by time** (it was only in the playlist's Event channels page).
- **Learn a button and Button tester say which buttons belong to the TV** (Home, Live TV, the TV's own Guide, Input, Settings).  webOS acts on those before TiviBro hears them, so they leave TiviBro.

### In alpha 44

- **The phone app can reach the TV right after an update.**  Installing a new version stopped TiviBro's helper and removed its restart schedule, so the phone app couldn't reach the TV until TiviBro was opened.  The install script now starts it again straight away, and (with the phone app connection on) adds a 5-minute check that an update from the Homebrew Channel app can't remove.  The helper's own check now runs every 5 minutes instead of 15, so if webOS stops it while another app or the screensaver is on, it's back sooner.

### In alpha 43

- **No more black screen when a channel drops for a moment.**  While a live channel reconnects, its last picture stays on screen with a small notice in the corner, instead of going black with "Tuning".  It goes as soon as the picture is back (or after a long outage), and a new channel never shows the old one's picture.  **Settings > Playback > Keep the picture while reconnecting** turns it off.  Streams the TV player draws itself can't be held and go black as before.
- **A channel that keeps dropping tries HLS sooner.**  Three drops in three minutes on the MPEG-TS stream now switch to the provider's HLS version of that channel straight away (it was only tried after the whole reconnect budget), and TiviBro keeps using it for that channel until it closes.  Errors from the provider itself (outages, connection limits) don't count.
- **Phone app: the Quick Settings tile opens TiviBro again.**  Android let go of the tile as soon as the panel closed, which cancelled the request before it reached the TV.
- **Phone app: the TV's Settings, all of them.**  A new **Settings** tab has every page of TiviBro's Settings (appearance, playback, guide, playlists, groups, remote, parental controls and the rest), built by the TV itself so it always matches.  Changes apply on the TV at once.  Locked with the TV's PIN when its Settings are.
- **Phone app: ▶ on every row of the Guide** plays that channel on the TV without opening its schedule.
- **Phone app: press and hold a channel** (Guide or Channels) for its options: Watch on TV, its schedule, Favorites, your own groups (in or out, or a new group with it), **Rename…** and **Hide on the TV**.  The TV makes the change, the same as from its own menus.
- **Installs are counted.**  The stats page showed 0 installs because only the install script counted them, and most TVs install through the Homebrew Channel or Developer Mode.  TiviBro now counts an install or an update itself the first time a new version starts (version and webOS only, like the daily count, and off with the same switch in Settings, Updates and about).
- **Ideas and feature requests now go to [Discussions > Ideas](https://github.com/ohmybahgosh/TiviBro/discussions/categories/ideas).**  Issues are for bugs and work in progress.

### In alpha 42

- **Big channel lists load with far less memory.**  On a TV, TiviBro's helper now downloads and reads the provider's channel list (Xtream Codes or M3U) and hands TiviBro just the channels, using the same code, so every edit still fits.  With a 180,000-channel list, TiviBro used about 89 MB right after starting, where it used 268 MB before.
- **One settings page for the phone app and the web editor.**  **Settings > Phone app and web editor** says which is which: **Pair the TiviBro app…** (scanned inside the app; it turns the connection on if needed) and **Open it in a phone's browser (QR code)** for the web editor.  The phone app works without the web editor switched on.
- **The Channels list is out of the side menu unless you want it.**  Turn it on with **Settings > Guide, start screen, reminders > Channels list in the menu**.  **Green** in the guide still opens it, and it stays while TiviBro starts on it.
- **Move a channel from the guide.**  Hold OK on a channel in the guide and choose **Move…**, then ▲ ▼ (CH +/− for a page) and OK.  The new order is saved the same as moving it in the channel list.
- **The guide's group list keeps the highlight on screen.**  Going down past the last group that fit, the highlight disappeared below the panel; the list now counts the rows that really fit.
- **Matched, but the guide is empty, now says so.**  In the web editor's step 4, a channel matched to a guide channel that has nothing scheduled goes under a new **Guide is empty** tab, marked "matched, nothing scheduled" with **Find another…**, instead of looking unmatched under **Needs a guide**.  Smart match no longer suggests guide channels with nothing scheduled.
- **Matching no longer silently does nothing on some providers.**  Some provider guides list channels with a blank id (550 on one provider tested), which can never have programmes.  Smart match offered them as 100% matches, and approving one left the channel unmatched.  They're left out now.
- **Phone app: groups that were empty in the Guide and Channels tabs** (for example a **Local channels** group whose network groups are hidden) now list their channels.
- **Phone app: Movies and Shows tabs only show when the provider has movies or shows.**
- **Phone app: Back goes back one step.**  In the web editor it closes what's open, then goes back through the pages you visited; on the Channels, Guide, Movies and Shows tabs it returns to the remote, before leaving the TV.
- **Web editor: the "Show unsure guesses" box in Smart match** sits on its own line.
- **Big playlists live on the TV's storage, not the browser's** (follow-up to [#18](https://github.com/ohmybahgosh/TiviBro/issues/18)).  Older TVs give TiviBro only a small share of their storage, so a big channel list or movie library didn't fit and was downloaded again every time.  The channel list and the full movie and show lists are now kept by TiviBro's helper on the TV itself, which also does the language and category filtering, so TiviBro holds only what you see.  Changing languages in Movies and Shows no longer downloads anything.

### In alpha 41

- **Numbers that stay put** ([#17](https://github.com/ohmybahgosh/TiviBro/issues/17)).  The buffer info no longer grows and shrinks as its seconds change.  **Settings > Appearance > Numbers** can give every digit the same width (**Even width**), so channel numbers and times line up, or a fixed-width style with a slashed zero.
- **No more Movies and Shows crash on older TVs with big lists** ([#18](https://github.com/ohmybahgosh/TiviBro/issues/18)).  Changing the language filter or a category while the list was still loading could stop Movies and Shows from working; the list now stays on screen and is re-sorted from memory.  When a TV runs out of storage saving a big playlist, TiviBro frees the cached lists of your other playlists and tries again, so it no longer downloads everything again each time it starts.

### In alpha 40

- **Empty event slots count as nothing on.**  **Hide channels with nothing on** now also catches slots with no event in them ("PPV 09 |", "EPL 02:", " :ESPN+ 291") and events that ended hours ago that the provider never renamed.  They come back by themselves when a new event is named.
- **Old events say so.**  An event channel whose game is long over shows "Ended Feb 8: …" in the guide, instead of looking live or empty.  The web editor's Smart clean-up has a new step, **Groups of old events**, for groups where every event ended days ago (a Winter Olympics group in November).
- **Team channels show the game.**  Guides that only say "Next game: Blackhawks at Bruins at 10/31 01:00 PM EDT" in long overlapping blocks now show "Next game Sat 1:00 PM: Blackhawks at Bruins" until the game, then the game at its time, without duplicates.
- **Pluto TV channels get a guide.**  Pluto channels with no guide from the provider are filled from Pluto's own guide (i.mjh.nz), matched exactly by channel id, with the other public guides.  Turn it off with the public guide under **Settings > Playlists > the playlist > Guide**.
- **Guide ids that point nowhere are ignored.**  Placeholder ids ("0") and one id given to many unrelated channels no longer tie those channels to the wrong guide or none; they get their guide by name or from the public guides instead.
- **When your subscription ends, first on each playlist** ([#13](https://github.com/ohmybahgosh/TiviBro/issues/13)).  **Settings > Playlists** and the web editor's Playlists page lead with it ("Expires 19 Nov", "Expires in 3 days", "Expired 2 Oct"), for every playlist, not only the one in use.  Xtream Codes providers say when; M3U playlists don't.
- **Browsers offer to save the web editor's password** ([#15](https://github.com/ohmybahgosh/TiviBro/issues/15)).  The login box is a real password field now (Firefox, Chrome and Safari offer to remember it), with **Show** to check what you typed.

### In alpha 39

- **Big playlists stay responsive while you edit** ([#14](https://github.com/ohmybahgosh/TiviBro/issues/14)).  With a very large playlist (100,000 channels or more), the TV no longer sends the whole channel list to the web editor again after every change, so the remote and the phone app keep working while changes are applied.  The phone app says when TiviBro on the TV is busy.
- **The phone app does a lot more** (TiviBro for Android).  On each TV: a **Guide** made for a phone (pick a time and a group, tap a channel for its schedule with descriptions, **Watch on TV** or set a reminder the TV keeps); **Movies** and **Shows** as posters with search, categories, details, resume and episodes, all played on the TV; a star on every channel for **Favorites**; and **Type on your phone** into any box the TV shows (setting up a playlist, Search, renaming), passwords included, sent encrypted.
- **Share your provider's link to TiviBro.**  In the email or message from your provider, choose Share, then TiviBro: the app shows what it found and the TV adds the playlist.  On a brand-new TV this is the whole set-up.
- **Backups on your phone.**  **Back up now**, or once a week on its own while TiviBro is open and the phone is on your Wi-Fi.  Restore on this TV or another, or save a copy the web editor can restore with a passphrase.  Logins and backups travel between the phone and the TV encrypted.
- **Buffer info on every remote.**  **Stream info** in the quick menu (**OK** in fullscreen) now shows the buffer gauge too, and its numbers update while it's open, so Magic Remotes without an Info button can see it.  Any button can open it: **Stream info and buffer** under **Settings > Remote control**.  When TiviBro has only seen a Magic Remote, its hints stop pointing at the Info button.
- **A bigger set-up banner** ([#8](https://github.com/ohmybahgosh/TiviBro/issues/8)).  What your phone or computer is doing during set-up now shows in a large banner along the bottom of the TV, easy to read on a small screen or from across the room: green when a playlist was added, red with the reason when it didn't work.  Any button on the TV remote clears it.

### In alpha 38

- **Paste your provider's full link** ([#11](https://github.com/ohmybahgosh/TiviBro/issues/11)).  Adding a playlist on the TV or in the web editor now starts on **Full link**: paste the whole link your provider sent (get.php, player_api.php, xmltv.php or a stream link with the username and password in it) and TiviBro says what it found, then fills in the Xtream Codes server, username and password.  A link without a login is added as an M3U playlist.  The Xtream Codes and M3U choices are still there for typing it in yourself.

### In alpha 37

- **The TV shows what your phone is doing during set-up** ([#8](https://github.com/ohmybahgosh/TiviBro/issues/8)).  On the QR code screens, a line says when a playlist or backup arrives from a phone or computer, when it was added (with the channel count), and when it failed and why, so whoever is at the TV sees it working.  Nothing starts playing by itself.
- **Codes you can't misread** ([#10](https://github.com/ohmybahgosh/TiviBro/issues/10)).  New web editor passwords, phone pairing codes and suggested backup passphrases leave out characters that look alike from across the room (2/Z, 5/S, 6/G, 8/B and U/V, on top of 0/O and 1/I/L).  Typing a look-alike still works, so a 5 for an S in an older password is accepted.

### In alpha 36

- **High ports for the web editor** ([#7](https://github.com/ohmybahgosh/TiviBro/issues/7)).  For networks that block the usual ports, **Settings > Edit on a phone or computer > Port** adds 18787, 28787, 38787, 48787, 58787 and 61787, and a random high port that stays the same until you choose **New random port**.
- **Buffer info on demand** ([#6](https://github.com/ohmybahgosh/TiviBro/issues/6)).  Hold **Info** in fullscreen to show the buffer meter, with the seconds banked and the stream's speed when the player reports it, even with the meter set to Off.  It hides itself after 10 seconds (5, 30 or until pressed again in Settings > Playback), and pressing again hides it.  Any button can do it: **Show buffer info** under Remote control.

### In alpha 35

- **Embedded MKV subtitles.**  Movies and episodes with indexed SRT subtitles now show their tracks in the subtitle menu, including on older LG TVs.  Playback and subtitle reads share one provider session to avoid reconnect loops, and subtitle selection survives seeking and reconnects.

### In alpha 34

- **Shorter release notes.**  Each release page lists only what's new in that build, one line per change, with a link to the full changelog; install steps fold away.  Before, every test build repeated the whole 0.6.0 history.
- **Search puts the best match first, movies and shows included.**  Results are ranked by how closely the title matches (the whole title, then the start, then a word), and then by what you can watch: on now, a movie or show, a channel, coming up, a replay.  Searching batman now lists the Batman films before the 24/7 Batman channels, and CNN still finds the channel first.  Before, movies and shows came after every channel and programme.

### In alpha 33

- **Movies and Shows by language, and lighter on the TV.**  Many providers put a language code in front of every title ("SE - ", "EN - ", "[SE]") or on the category ("|TR| DIZI").  TiviBro now takes it off the name, and a **Languages** row at the top of Movies and Shows picks which languages show.  By default that's your TV's language plus titles with no tag; a library with one language shows everything.  A 4K tag becomes a 4K label.  Hold OK (or Red) on a category to hide it, its titles leave All and Search too.  Only what shows is kept in memory, and on the TV the helper now downloads and slims the provider's list, so a 160,000-title library no longer has to be parsed by the app itself.
- **Adult categories stay out of the way.**  Movie and show categories named for adults (Adults, XXX, 18+) are listed last, and their titles stay out of All movies, All shows and Search.  With a PIN for blocked channels, they ask for it.

### In alpha 32

- **Movies and Shows, checked against a provider with 54,000 movies and 13,000 shows.**  Details (plot, cast, director) now show for the first title of every list, not only after moving.  Running times read 1 h 25 min instead of 01:25:00, empty 00:00:00 times are hidden, and ratings show one decimal (★ 7.6, not ★ 7.634).  Coming back from a movie keeps you in the same category when Continue watching appears.
- **Install numbers, anonymous.**  Once a day TiviBro says which version it is and which webOS the TV has (nothing else: no address kept, no ID, nothing about channels), and the install script says whether it installed or updated.  Off in **Settings > Updates and about > Count this TV in the install numbers**, or with `TIVIBRO_NO_COUNT=1` for the script.
- **A privacy page** at [tivibro.app/privacy](https://tivibro.app/privacy/), linked from the site's footer, lists everything the TV app, the phone app and the site send.  The Privacy and security guide now names every server TiviBro talks to.

### In alpha 31

- **The phone as a remote, and Play on TV** (TiviBro for Android, the APK is attached to this release, with Settings > Phone app on the TV).  **Remote and channels** on a TV: what is playing now, with the programme and its progress, kept up to date as the TV changes; a remote (arrows round OK, hold OK for options, Back, Channels, Guide, Channel up and down, play and pause, rewind and fast forward, the colour buttons, Info, and the TV's own volume and mute); typing a search on the phone searches on the TV; and **Channels**: every channel as TiviBro shows it, by group, with what is on now, searchable, and a tap plays it on the TV.  A button with TiviBro closed opens it first.

### In alpha 30

- **Search shows why a channel matched.**  Providers often write the game into the channel name ("BIG10 10: Michigan vs Ohio State"), while TiviBro shows the short name ("BigTen 10"), so searching "michigan" listed a column of BigTen channels with nothing about Michigan.  Those results now show the game as the title with the channel under it ("in the name"), or as an upcoming or on-now event with its time when the name has one, sorted by time.  And a channel with no guide shows what its name says in the channel details and the player bar, instead of just "No guide information".
- **Settings pages update by themselves.**  **Reload guide now** used to leave **Guide last loaded** at the old time until you left the page; it now says "loading now", then the new time.  The same goes for **Last reloaded** after **Reload channels now**, each guide source's result, **Channels with guide data**, and the public guide's last look.
- **The start-up screen shows the full TiviBro logo** instead of the "tvb" initials.
- **Phone app connection, ready for the TiviBro app for Android (test builds only for now).**  New in **Settings > Phone app**: switch it on, then **Pair a phone** shows a QR code and a 12-character code for ten minutes.  Paired phones are listed (when added, last seen) and can be removed, and you can name the TV.  While on, the helper keeps a small server running on your network (port 47810), also when TiviBro is closed, so a phone can find the TV, open TiviBro, and open the web editor already signed in (TiviBro starts the editor by itself when a phone asks).  After the TV restarts it is back within 15 minutes.  The pairing code never crosses the network, five wrong codes end it, each phone gets its own key, and every request and answer is signed and can't be replayed.  The protocol is in the wiki (Phone app protocol), with a reference client in scripts/companion/tb-phone.js.  The app itself comes next.
- **The TiviBro app for Android, first version** (android/, the APK is attached to this release): pair by scanning the TV's code (or pick the TV found on your network and type the code), see each TV (on, TiviBro open), **Edit channels** opens the web editor full screen and signed in (backups and restores work from the phone), **Open TiviBro**, **Turn on** (Wake-on-LAN), and a Quick Settings tile that turns the TV on and opens TiviBro.  Keys are kept in the Android Keystore and out of backups.  CI tests it against the TV's real helper code and builds the APK.
- Only TiviBro can switch the web editor and the phone app connection on or off: the helper now gives TiviBro a secret when it starts, so a web page in the TV's browser can't reach them over localhost.
- **Special thanks** in the README and on tivibro.app: everyone whose pull request was merged or who sent an idea or a bug report, kept up to date by itself (scripts/gen-thanks.js and the Thanks workflow).
- Every screenshot, GIF and video re-recorded from the current app, the search video now finds a movie too, and tivibro.app's pictures follow (scripts/demo/site-shots.sh, scripts/demo/phone-shots.js).

### In alpha 29

- **TiviBro notices when it closed by itself, and asks to report it.**  webOS ends an app that runs out of memory without any error, so the old "hit an error" notice never showed (the alpha 24 guide loop said nothing).  TiviBro now keeps a note of what it is doing (loading which guide and how far, playing which channel, its memory use); if a session ends with that note still open, the next start asks right away and says what it was doing: **Send a report now** sends it straight from the TV (no phone, so it works even when TiviBro keeps closing), **Report with my phone** adds details, or **Not now**.  The report and the log carry it.  The TV turning off or restarting, and updates, don't count (the network helper says when the TV started and when it went to standby), and the helper keeps its own errors on the TV so a report made after it restarted still has them.  Warnings and errors are saved at once instead of a moment later, so the last lines before a close are kept.  Test builds have **Report a problem** at the bottom of the menu.

### In alpha 28

- **The public guide reads iptv-epg.org again.**  The site now answers its files with a redirect to a new address, which the helper's guide reader didn't follow, so iptv-epg.org quietly added nothing.  Redirects are followed now, and an answer that isn't the guide counts as a failed file.
- **Older TVs (webOS 6 and earlier): the preview window has square corners.**  Those TVs show video on a layer behind the page, and the rounded clip around the preview can leave it black (reported on a 2019 C9).  Newer TVs keep the rounded corners.
- **A sleeker LIVE chip** in the programme details: your accent colour with a small dot, instead of a red that looked like a warning.

### In alpha 27

- **Search now finds Movies and Shows.**  A new **Movies & Shows** filter sits beside Everything, On now, Coming up, Replays and Channels.  No need to open Movies or Shows first: the lists load in the background when Search opens, and titles that start with what you typed come first.  **OK** opens the movie in Movies and plays it, or a show's episodes, same as picking it from the list.  Thanks to moritzm784 for the idea and the code (#2, #3).
- **The guide looks more like TiviMate.**  Rows have more room.  What's on now has the part already aired tinted in your accent colour, under the text, instead of a bar; the time line is a thin line in the accent colour with a marker in the time bar; and the programme details show a short bar with the time left, as in TiviMate.
- **The web editor's guide Test connection gives up after 20 seconds** on a server that accepts the connection and then goes silent, instead of spinning forever.  Thanks to moritzm784 (#4).

### In alpha 26

- **Reorder groups from a phone.**  In the web editor, **⋯** on a group has Move to the top, Move up one, Move down one, Move to the bottom and Move to position…, like channels.  Phones and tablets can't drag, so the drag handle is hidden there.
- **Big guides of any size, with days of programmes.**  The network helper now downloads and reads XMLTV guides and keeps them on the TV's storage; TiviBro itself holds only programme times and titles and fetches a channel's descriptions when it shows them.  A 300 MB test guide (4,000 channels, 3 days) loads in seconds with TiviBro using about 110 MB, where a 64 MB guide used to close it.  A restart shows the guide from storage without downloading again, and the guide now reaches three days ahead.  TVs without the helper keep reading the guide in the app, within its memory limit.
- **Short shows are readable in the guide.**  A programme with only a few minutes left at the guide's start (or a short filler) was a sliver with its title cut to "J…"; it now borrows width from the next programme so the title fits.
- **A sleeker "on now" in the guide.**  The red time line no longer runs across programme titles: it sits behind the programmes, with a small marker in the time bar.  What's on now gets a slim progress bar under its times instead of a shaded block.  **Colour** keeps the coloured cell and adds the bar.

### In alpha 25

- **A guide too big for the TV no longer closes TiviBro over and over.**  On a 2 GB TV, a 64 MB extra guide (iptv-epg.org, all of the US) on top of the provider's ran the app out of memory, and because the load started again on every launch, TiviBro kept closing.  Now a guide load keeps to a memory budget (descriptions get shorter, then extra channels are left out, with a notice saying so).  If the app still closes during a load, the next start tries once more with half the memory; after a second time, guide loading pauses with a notice naming the guide it was loading, until you remove it and press **Reload guide now**.
- **Smart match applies what you approve.**  On a short list the matching finished before the dialog was ready and left **Apply** greyed out, so nothing was applied and the channels stayed under "Needs a guide".  Approving is also clearer: rows say **✓ Approved** in solid green, tapping ✓ again no longer quietly un-approves a row (✕ skips it), and Apply says "Nothing approved yet" when that's the case.
- **Smart match on phones:** each row stacks the channel, the guide channel, then the confidence and Approve, so nothing hides off the right edge.
- **Smart match no longer suggests a channel's own empty guide.**  Channels whose guide id has no programmes are looked at too; suggesting that same id again changed nothing.
- **Guide download progress when the server gives no size:** the TV remembers each guide file's size from its last download and shows "12 MB of about 64 MB" next time.  (Only a fingerprint of the address is kept, never the address with its login.)

### In alpha 24

- **Multiview is gone.**  webOS lets an app play only one video at a time (LG says so for web apps), so a second screen always stopped the first on real TVs.  It is taken out of the app, the quick menu, settings, the docs and the site rather than left half working.  Blue in the player now opens the audio track; a button you had set to multiview does the same.
- **Every step opens on what's in effect now.**  Run again, the TV's set-up tour starts from your current setup (the countries shown, the feed you kept, the cities in your local group, hidden dividers and empty groups) and says so.  In the web editor, Smart clean-up steps re-read the current state after each change, undo, redo or reload: country chips show what is shown ("Shown now: ..."), East and West says which feed is kept, Local channels ticks your current cities, and Adult groups, Shorter group names and Divider groups list what they hid with **Show them again** or **Put it back**.
- **Holding OK no longer jumps to fullscreen.**  Holding OK on a channel opened its menu, and the TV's key repeats while OK was still down then picked the menu's first item.  Repeats now belong to the hold until OK is let go.
- **Settings scroll to the end.**  Notes under the last choice (like the reminder list below "Reminder question stays for") were cut off under the button hints; now the last choice brings them into view.  Pages of facts only (Diagnostics > What this TV can play) scroll with ▲ ▼ and no longer show a heading as selected, and the top row no longer covers the clock.
- **The guide's groups panel reads as a layer:** its own raised colour and accent edge, with the programmes behind it dimmed.
- **Web editor, Smart clean-up as a checklist:** each step says Done, To do or Skipped, with **Skip** and a count at the top, and the menu badge counts the steps still to do.  New steps: **Adult groups** (Adult, XXX, 18+, not Adult Swim) and **Shorter group names** (take "USA" off "USA News", "USA Sports"...).  Countries get **Tick all** and **Untick all**.
- **Duplicates make sense:** each copy says **Keep** or **Hide** (no more "unmarked"), **Keep all** skips a set, and channels with different numbers ("US (Peacock 002)", "US (Peacock 014)") are no longer taken for copies.
- **Local channels:** stations with no city (Galavision, UniMás and other national feeds) no longer land in your "Local channels" group, a city in brackets counts ("CW | EAST (PHILLY)"), and coming back shows your earlier pick ticked.
- **Start over** (Changes and restore points) resets the playlist to how the provider sends it, undoable, like the TV's Clear all edits.  The changes page offers **Undo the undo** after going back, and "yours" became "Saved by you".
- **Guide page:** jump links to each step, the match list scrolls in its own box, and the **Watchlist** has its own page.  Guide sources show the free guide's name and size, or the server and file name (never a login), and recommended guides you added show **✓ Added** and **Remove**; a stale "added" message no longer stays after removing one.  Smart match says how many guesses were left unapproved.
- The backup card explains Chrome's "can't be downloaded securely" warning (the editor comes from the TV over your home network) and that **Keep** is safe: the file is locked with your passphrase.
- **On a phone:** dropdowns (like "All shown channels") no longer close as the keyboard comes up, and the menu button says **Menu** and pulses until first opened.  The checklist ticks **Download a backup** once one is made (it remembers when).
### In alpha 23

- **Fixed: full XMLTV guides and the public guide failed on the TV** ("S is not defined", "pubKeys is not defined").  The release build is minified, which renamed the guide reader's name matching and dropped the markers it was wired in by, so name matching for added guides and the provider's full guide, and the whole public guide fill-in, failed on real TVs while every test of the source passed.  The guide reader now gets those helpers in a way minifying can't break, a failed guide file stops downloading instead of showing as still running, and `scripts/test-build.sh` runs the guide tests against the minified build.
- The rooted-TV installer now really starts TiviBro when run the usual way (`curl -fsSL https://tivibro.app/install | sh`).  Run like that, the script arrives on the TV's input, and the TV's `luna-send` answered nothing at all, so alpha 22's installer said it couldn't start the app.  Its TV calls now take their input from `/dev/null`, and a test runs the installer piped, as people do.

### In alpha 22

- The rooted-TV installer (`curl -fsSL https://tivibro.app/install | sh`) starts TiviBro again on webOS 25, where the TV refuses app launches over `luna-send-pub`: it now uses the private bus as root.  It also shows the version that was installed before, which was missing for the same reason, and says so plainly when the TV won't start the app instead of claiming it did.

### In alpha 21

- Reminders also wait while **LG Gallery+** or **Line View** is on screen (found on a real 2022 C2 on webOS 25, where they are called `com.webos.app.lifeonscreen` and `com.webos.app.atelier`), as they already did for the screensaver, homebrew screensavers such as Aerial, and Always Ready.

### In alpha 20

- **A guide for channels your provider leaves blank.**  After your guide sources and your provider's guide load, TiviBro looks up the channels that still have nothing in two free, community-run guides: epg.pw (20 countries, lighter files, tried first) and iptv-epg.org (70 countries, bigger and more complete).  Channels match by guide id, a US local station's call sign ("ABC (WXYZ) Detroit", "WXYZ-DT") or the name, East and West feeds kept apart, and only in their own country's guide when the country is known.  It never replaces a guide you have.  On by default; Settings > Playlists and guide > the playlist > **Public guide fill-in** turns it off, picks countries (automatic, or up to eight) and shows how many channels each guide filled in.  The TV downloads the files itself, at most twice a day, after your own guide is on screen, and keeps them; a file is skipped when every channel it could match is already filled in.  Programmes from it say "public guide", its channels can be picked in **Assign guide** and Smart match, guide search and the watchlist see them, and the web editor's Guide page has a card for it.  The set-up tour has a Guide step, and the connection test checks the public guides can be reached.  On a real playlist of 7,000 channels with no provider guide, the US files filled in 1,800 channels in about 10 seconds on a computer.
- **Hidden, not gone: said where it matters.**  The set-up tour, Smart clean-up, the user guide, the README and tivibro.app now say plainly that the extra copies you hide are still backups (when the copy you keep stops working, TiviBro switches to one by itself), that the other East or West feed is not a backup, that hiding the network groups keeps your stations in Local channels, and that hidden groups leave the guide, All channels and Search but are never deleted.  The tour shows these as short notes under the choice they explain, and its summary says "Full HD shown, the rest kept as backups".
- **Screenshots open large from GitHub.**  Pictures in the README and the user guide open in a viewer on tivibro.app (tivibro.app/view): full size, ← → or swipe through the rest, click to zoom to 100%, and Back returns to GitHub.
- The website's FAQ answers "If I hide the other qualities of a channel, can TiviBro still switch to them?".

### In alpha 19

- **New icon.**  A full navy square with a soft blue glow and a bigger glossy V, so TiviBro stands out in the TV's app list and the Homebrew Channel instead of a near-black tile.  The website and web editor icons match.

### In alpha 18

- **Reminders only for someone using the TV.**  When the screensaver, the Gallery or art screen, Always Ready or a dark screen is up, the TV's reminder alert waits instead of popping up over it, and looks again every couple of minutes while the programme is on; once someone is back on another app or input, it shows (saying when it started).  Inside TiviBro, a reminder waits when nobody has touched the remote for 10 minutes and nothing is playing, and the next press brings it, with **Watch from the start** on catch-up channels.  The helper log records what was on screen each time, for TVs that name their screensaver differently.

### In alpha 17

- **Reminders while TiviBro is closed.**  The network helper schedules each reminder with the TV, so at reminder time the TV shows an alert (**Watch** / **Dismiss**) over whatever is on, another app or an HDMI input included.  **Watch** opens TiviBro straight on the channel; if the programme started a while ago and the channel has catch-up, it offers to start from the beginning.  TVs that refuse alerts get a toast that opens the channel when selected.  The TV has to be on: nothing shows from standby.  While TiviBro is on screen it still asks itself, and the TV stays quiet.
- Reminders no longer disappear unseen.  One that came due while TiviBro was in the background, or behind a menu, waits and asks when you're back ("Started at 8:00 pm", with **Watch from the start** on catch-up channels), and one that ended meanwhile is offered from catch-up ("You missed it").
- **Search the whole guide, now and to come.**  Search finds every showing of a programme in the loaded guide, soonest first, with **Today**, **Tomorrow** or the day.  Filters under the box: **Everything**, **On now**, **Coming up**, **Replays**, **Channels**.  A programme carried by several copies of a channel shows once.  OK on an upcoming one sets a reminder, and OK again cancels it.  Before, a common word could stop at the first 120 matches the guide happened to hold and miss tonight's showing; pay-per-view and event channels are searchable too.
- **Watchlist.**  Shows, teams and names to look for in the guide ("Yankees", "Bluey", "Gordon Ramsay").  When one is coming up, TiviBro sets a reminder and says so.  Whole words only, a cancelled reminder stays cancelled, and a busy word keeps at most five reminders waiting.  Add from **Yellow** in Search, **Hold OK > Add to watchlist** in the guide (which also has **Other showings…**), Settings > Guide, start screen, reminders > **Watchlist**, or the web editor's Guide page.
- **Preferred audio and subtitle language.**  Settings > Playback > **Audio language** picks that track when a stream has several (skipping audio description), **Prefer surround sound** picks the 5.1 or Dolby one, and **Subtitles automatically** can be limited to one language.
- **Recently added channels.**  Channels that are new in the playlist since it last loaded get a **Recently added** group and a **NEW** tag for a week (3, 7 or 14 days, or off, in Settings > Groups, sorting, hidden).  A reload where almost everything changed, like a new server, marks nothing.
- **Your own channel order in provider groups.**  **Hold OK > Move…** on a channel carries it with ▲ ▼ (CH +/− a page) in any group, the provider's included; the order survives playlist refreshes and new channels go to the end.  **Back to the provider's channel order** on the group undoes it.  In the web editor, **Order: Your order** works for provider groups, and every channel's **⋯** has Move to the top, up one, down one, to the bottom and to a position, so phones can reorder too.
- **Speed test.**  Settings > Diagnostics > **Speed test** measures your internet and your provider (part of a movie, or a live channel), says what that's enough for (4K, Full HD, HD) and which side is slow.
- **Faster long lists.**  Holding ▲ or ▼ speeds up the longer it's held, and the channel list shows **CH +/− page** when a group is longer than the screen.
- **Fix:** since alpha 14, Settings sections below Playlists opened the wrong page (Guide, start screen, reminders showed Appearance, and so on).  Each section opens its own page again.

### In alpha 16

- **Send a report without a GitHub account.**  The web editor's **Report a problem** page has **Send report**: one tap and it becomes an issue on TiviBro's GitHub page (labelled from-tv), with the log folded underneath and a link to follow it.  It goes through a small relay (relay/ in the repo, a Cloudflare Worker) that masks logins and server names again and limits how many reports one network can send.  The GitHub form is still there for people who want replies by email.
- README and tivibro.app explain **Report a problem**: a README section with the steps and what gets masked, a row in "What no other IPTV player does", an FAQ answer and feature cards on the website, and the footer's Report a bug link opens GitHub's issue forms.

### In alpha 15

- **Report a problem.**  Settings > Diagnostics > **Report a problem** shows a QR code.  Your phone opens a new **Report a problem** page in the web editor: say what happened, read everything the TV adds (version, TV model, a few settings, the app and network helper logs), save the log file, and **Open the GitHub form** opens a bug report already filled in.  Logins, tokens and every provider and guide server's name are taken out first.
- **Report a problem from the first screen** too, for when the login won't work: a **Report a problem** button beside View log shows the QR code (without a Turn off button there, since the first screen needs the editor), and the editor's Report a problem page is open before a playlist is added.  Any server address in the report that TiviBro doesn't know yet, like one typed but not saved, is replaced with <server>.
- After a crash, TiviBro says so once at the next start and points to Report a problem.
- tivibro.app now counts visits with Google Analytics 4, only after a visitor presses **Allow**; **Cookie settings** in the footer asks again.  It records install buttons, install tabs, copied install steps, GitHub links, demo videos, FAQ questions and which sections people read.  The TV app still has no analytics.

### In alpha 14

- **Edit on phone, one press away.**  The side menu has **Edit on phone** (between Search and Settings): it turns the web editor on and shows its QR code, address and password over whatever you're on.  **Done** leaves it running; **Turn the editor off** stops it.  The same panel is under hold OK on any group, at the top of **Settings > Edit on a phone or computer** (renamed from Edit on a computer, and moved up under Playlists), and can go on any remote button in Settings > Remote control.

### In alpha 13

- **Guide: a slimmer groups panel.**  The groups list now covers the channel column and no more, instead of a wide panel over the programmes (with logos only, it stays narrow too), and channel numbers no longer peek out beside it.  A group name too long to fit scrolls across while it's focused.
- **Local channels in one group.**  Smart clean-up's **Local channels: pick your city** can also copy the stations you keep into one group, "Local channels" or a name of your own, by city and network, and then hide the network groups (ABC Locals, CBS Locals and the rest) so each station shows up once.  The set-up tour does the same, both on by default.
- **Duplicates without the endless scrolling.**  **Same channel, more than once** opens on **To check**: only the channels where TiviBro couldn't tell which copy to keep.  **All** lists every set on one line, with a button per copy (FHD, HD, SD) to click the one to keep; **Find a channel** narrows the list, and **Hide extra copies** works on what was found.
- **Set-up tour: your choices on the summary.**  The last screen lists one line per step ("Keep USA", "Keep East, other feed's groups hidden", "Detroit in Local channels, network groups hidden"…); OK on one goes back to that step, and **Skip to the summary** returns.  The summary now starts on **Apply and start watching**.
- Set-up tour: duplicates default to keeping the Full HD copy (the others stay under hold OK > Other versions, and TiviBro switches to one if yours stops working); the sports step is called **Sports and PPV** in the step list; the welcome card reads "channels in East + West"; and a logo library that can't be reached says so in plain words instead of a network error.
- tivibro.app: the floating badges over the hero are gone, and only the phone moves (gently); pictures stay put.  The guide and web editor videos open full screen with a tap (and a full-screen button), so they're readable on a phone, where the phone mock-ups no longer cover them.  The TiviBro and TiviMate comparison is redesigned: grouped rows, a highlighted TiviBro column with check, cross and partial marks, a header that stays on screen, and one card per row on phones.
- **tivibro.app, redesigned.**  A full-screen hero with the guide playing on a TV and the phone editor beside it, a feature grid, a scroll-through "set it up from your phone" story, a screenshot carousel with a full-size viewer, parallax sections for the tour, logos, sports and the web editor, and an install section with tabs.  Works on phones, and keeps still for people who turn off motion.

### In alpha 12

- **The network helper, explained.**  The first screen's Network row is now **Connection: Automatic (recommended)**, with a line saying what the network helper is (the part of TiviBro that runs in the background on the TV and fetches your channels, guide and streams) instead of "running on port 47811"; it only turns red with the reason when the helper isn't running.  Settings > Playback says the same; the user guide and FAQ have "What is the network helper?".
- README and tivibro.app lead with setting up from your phone: a "Set it up from your phone" section with the first screen and phone screenshots, a line in the hero, and the step in the install instructions.  The editor's welcome page on a fresh TV offers **Add your playlist** first, then **Restore a backup**.
- **Back twice exits.**  Back to the groups on the home screen now says "Press Back again to exit", and the next Back closes TiviBro.  Before, the message showed but the second Back opened the menu again, so there was no way out with the remote; the first screen ignored Back altogether.  Closing also tries the system's own exit if the TV ignores the first one.
- **First screen: a QR code for your phone.**  A brand-new TV shows a QR code beside **Add your playlist**.  Scan it and the web editor opens on your phone, signed in, to type the login with a real keyboard or restore a backup; the TV switches to the playlist and opens the set-up tour.  **Set up or restore from a phone or computer** shows the same code full size.  The web editor starts by itself only on a TV with no playlist yet.
- First screen: the Connect, Test connection and other buttons were below the bottom of a 1080 screen; the screen now scrolls to whatever is focused.
- The Homebrew Channel listing has screenshots and a formatted description (features, what to know, links), from `site/hb/description.html` on the website, and says it needs webOS 4 or newer.

### In alpha 11

- The newest release is picked by date everywhere.  GitHub lists releases by tag name, so v0.6.0-alpha.9 came before v0.6.0-alpha.10: the website showed "Newest: 0.6.0 alpha 9" and the one-line installer (`tivibro.app/install`) installed alpha 9.  The website, the installer and the in-app updater now read all releases and take the newest (the updater already compared versions, but only read 15).  Test: `tests/unit/tv-install.test.js` lists alpha.9 before alpha.10 the way GitHub does.

### In alpha 10

- **Short addresses on tivibro.app.**  In the Homebrew Channel, add the repository `https://tivibro.app/repo` (or `https://tivibro.app/testing` for every test build).  On a rooted TV: `curl -fsSL https://tivibro.app/install | sh`.  The website serves the files from the `homebrew` branch as they are, refreshed after every release, so the long raw.githubusercontent.com addresses keep working too.  Also `tivibro.app/guide`, `/wiki`, `/download`, `/changelog`, `/issues` and `/github`.
- **The set-up tour.**  Right after a new playlist connects, TiviBro shows what it holds (channels, groups, countries, event channels, East and West copies, local cities, extra copies, movies and shows) and walks through making it yours, one screen at a time with the remote:
  - **Countries**, biggest first, with the TV's own country ticked.  **Channel names**, every rule, with your own channels before and after.  **East or West**.  **Your local channels**, every city A to Z (◀ ▶ jump letters).  **Sports and pay-per-view**.  **Clear the clutter**: divider groups, empty groups, duplicates (keep Full HD, the best, HD or SD), groups with words like PPV, and groups the provider adds later.  **Channel logos**.  **Make it yours**: accent, background, text size, start screen and more, live.  **All set**: what you keep and hide, and tips.
  - It only asks about what the playlist has, keeps a running count ("Keeps 3,632 of 9,808 channels"), and changes nothing until **Apply**.  A restore point is saved first, so the web editor can undo it.
  - **Tidy up on a phone or computer** shows a QR code that opens the web editor's Smart clean-up on your phone, already signed in.
  - Run it again from Settings > Playlists and guide > the playlist > **Set-up tour**.
  - On the real 9,808-channel provider: opens in about 0.15 s, and the count it promised (3,632 after USA, East, Detroit and Lansing) is what the lists show after Apply.  Tests: `tests/soak/tour.js` (`npm run soak:tour`), and the tour on every old TV engine in `tests/engines/run.sh browser` (Chromium 53 to 87).
- **Channel logos from the logo library** (Settings > Appearance, or the tour).  Missing logos are filled in from two open projects, [iptv-org](https://github.com/iptv-org/database) (each channel's own logo) and [tv-logos](https://github.com/tv-logo/tv-logos) (one matching style for dark screens).  **Fill in missing logos** or **Use for every channel it knows**, in either style.  Matched by guide id, cleaned name and country, and call sign (or network) for local stations; event channels are left alone, and a provider logo that fails to load is swapped for the library's.  TiviBro hosts no images: a small index of addresses (tivibro.app/logos/, one file per country, built by `scripts/logos/build-index.js` on every website deploy and every Monday) is downloaded for the countries in the playlist and kept on the TV for a week.  On the real provider: logos for about 3,600 of 9,808 channels.  Tests: `tests/unit/logos.test.js`, `tests/unit/logo-index.test.js`.
- Smart clean-up has one engine for the TV and the web editor (`app/js/tidy.js`, copied to the editor like the name cleaner), rewritten to run on Chromium 53, so the tour and the editor always agree.
- Set-up tour layout: **Apply and start watching** is a button beside Back instead of a row between the totals and the tips; the tips sit in two columns that fit; lists scroll by whole rows (never half a row cut off at the top), with a fade at the edge when there is more; every value on the right lines up.
- **The web editor on phones.**  Below 700 pixels wide: the page name in a top bar opens the list of pages (Log out included), pages scroll as a whole so the title doesn't take a third of the screen, Groups and channels shows the groups and then a group's channels on their own screen with **‹ Groups** to go back, channel rows have a **⋯** menu (Rename, Copy or move, Take out), the guide matching list and duplicate sets stack instead of squeezing a table, the change bar fits on two lines, inputs are 16 px so phones don't zoom in, and dropdowns never run off the screen.  Touch screens show the row actions that used to appear only under the mouse.  Tablets get tooltips on the icon-only page list.  Test: `tests/soak/editor-mobile.js` (`npm run soak:editor-mobile`) on iPhone SE, iPhone 13, Pixel 7 and iPad Mini sizes.
- Web editor: an address ending in `#k=PASSWORD/page` signs in and opens that page (what the tour's QR code uses); the password leaves the address bar at once.
- Smart clean-up, **East and West feeds**: finds channels that come in both time zones ("HBO (EAST)" and "HBO (WEST)", "A&E" and "A&E (WEST)", groups like "USA WEST") and keeps the one you pick, hiding the other copies (and the groups named for them) in one step.  On a real provider: 76 channels in both feeds.
- Smart clean-up, **Local channels: pick your city**: reads the city out of every station in the local groups (ABC, CBS, NBC, FOX, CW, PBS, Telemundo, Univision, CBC, CTV, Global and more, in the "NET | CITY | CALL", "PBS | ST - CITY (CALL)" and "CW | CITY 56 CALL" styles).  Find your city, tick it or a few nearby, and every other city's stations are hidden in all the local groups at once.  On a real provider: 929 local stations in 321 cities, down to Detroit and Lansing in one click.  Test: `tests/unit/cleanup.test.js`.
- The mock provider with `MOCK_EVENTS=1` also has East and West feeds and local groups, for the demo screenshots.

### In alpha 9

- **Event channels.**  Pay-per-view, league passes and one-off games often have no guide; the provider writes the whole listing into the channel name ("NCAAB 001 | NORTH FLORIDA @ CHARLESTON SOUTHERN (M) | 12.18 11:00 AM | ESPN+").  TiviBro now reads those names:
  - The channel list shows the short tag ("NCAAB 001", "PPV 03", "ESPN+ 20") with the event under it.
  - The guide shows the event at its time, "Starts 7:30 PM: Kings vs Pelicans" before it and "Ended:" after, with the league, sport and network, and the full name, in the info panel.  A real guide always wins.
  - **Events by time**, a group with every event channel on now or in the next two weeks, soonest first.
  - Times are read in the zone the name gives (ET, EDT, PT, UK, CET... and "2:00AM UK/9:00PM ET"), with daylight saving built in for old TVs, and otherwise in the provider's zone or the one you pick.  Shown in the TV's own time.
  - Settings > Playlists and guide > the playlist > **Event channels**: on or off, short names, the group, the time zone, and the next few events.
  - On a real provider it read 1,250 event channels in about 45 formats ("Oct 29 7:30 PM", "Sat 15th Aug 8:00PM", "Saturday, 31 October 2026 12:30", "12.18 11:00 AM", "14/08", "2026-02-08 10:40", a time on its own, a time between the teams).  Tests: `tests/unit/events.test.js`, `tests/soak/events.js` (`npm run soak:events`, with `MOCK_EVENTS=1` on the mock provider).
- Tested against a real Xtream Codes provider (about 9,800 channels, 152 groups): the channel list loads in about 3 seconds, the provider's full XMLTV guide (84,000 programmes) in about 7 seconds, and channels start in 1 to 3.5 seconds with no page errors.  The test is `tests/real/xc.js`: it reads the login from a private file outside the repository and writes its report and screenshots there, with the username and password masked.
- HLS fixed for providers that redirect to a streaming server: many Xtream panels answer a channel's .m3u8 with a redirect to a tokenized server whose playlist lists the video pieces as `/hlsr/...` links.  Through the helper those pointed at the TV itself and failed with 404, so the HLS stream format, and the HLS fallback when a channel won't play, never worked on such providers.  The helper now rewrites those links (and full addresses on other servers) to go through it.  Channels whose MPEG-TS version the player can't decode (Dolby audio or HEVC on some TVs) now fall back to HLS and play.  Tests: `tests/unit/proxy-hls.test.js`, and `tests/engines/helper.js` on Node 0.12 to 22.
- Movies and Shows only show up when the provider has something in them.  A provider that lists show categories with no shows in them used to get an empty Shows tab; TiviBro now asks a few of the categories (small requests) and hides the tab when they are all empty.  An empty list says "This provider has no shows right now" instead of "Nothing here".
- Channel names, checked against a real provider's 9,800 channels (the recommended rules now tidy about 5,200 of them, up from 4,400):
  - Country and region prefixes know about 250 codes (CAR, ARG, CO, CR, PR, AFG, MY, CA-FR and so on) and decorative separators like "UK◈ Sky Store".
  - Category prefixes include Spanish ones ("DEP | TUDN 01") and package words.
  - Decorative symbols cover emoji, sport symbols, circled letters, arrows, shapes and ™, so "⚽ EPL 1" and "⫘⫘⫘ UK ⫘⫘⫘" come out clean, and a trailing "*" goes.
  - Three new optional rules, off by default: **Free streaming service prefixes** ("Pluto US | CNN Headlines", "TUBI | ION"), **Country codes and names at the end** ("CANAL 4 PAN", "BEIN SPORTS 5 (USA)"), and **Status notes at the end** ("FloHockey 39 - Off Air").
  - Rules added in a later version start at their default for playlists set up before them.
- **Hide channels with nothing on** (Channel name editor on the TV, Smart clean-up in the web editor): event channels named "Off Air", "Offline" or "No Event Scheduled" stay out of the lists while they say so and come back by themselves when an event is named on them.  Favorites keep theirs.  543 such channels on the real provider.
- Smart clean-up:
  - **Keep only your countries** now also reads country words ("Canada Sports", "France Cinema", "Latino / Mexico"), the code most of a group's channels start with, and the divider group a group sits under.  On the real provider it went from 2 countries to 22, and no longer offers NBC, NFL or NHL as countries.
  - **Divider groups** hides groups like "⫘⫘⫘ UK ⫘⫘⫘" that only split the list into sections.
  - Overview suggests both when they apply.

- A website at [tivibro.app](https://tivibro.app) (`site/`, published by the Website workflow with GitHub Pages), and the README covers event channels and the new clean-up tools.

### In alpha 8

- Web editor: unsent work can't be lost.  Drafts were already kept in the browser; now they are also saved on the TV a few seconds after each change (at least every 30 seconds while you work), and the bar says when ("Draft saved on the TV at 8:41").  A reload, a closed tab or another computer offers the newest unsent work back, from this browser or the TV.  Browser storage that is full no longer fails silently.
- Draft history (Changes and restore points): versions of your unsent work on the TV, one every 3 minutes or 20 changes, one before sending and before discarding, and any you name with **Save a version**.  **Open** returns to one (and can be undone); versions that reached the TV are marked as sent; throwing a draft away keeps it here.  Each version holds only the edits (about 200 KB for 12,000 changes on a 15,000-channel playlist); up to 8 MB per playlist, oldest automatic versions dropped first, removed with the playlist.  Tests: `tests/soak/drafts.js` (`npm run soak:drafts`), `tests/unit/editor.test.js`.

### In alpha 7

- Web editor audit (`npm run soak:editor`, `tests/soak/editor.js`): every page driven in a real browser against the TV, checking what reaches it.  Login and lockout, groups, renames, your own groups, copying channels, favorites and hiding, name rules, guide sources, smart clean-up, restore points and undo, adding a playlist, backup and unlock, help and log out all work.
- Web editor fix: switching the editor off now drops changes and actions the TV hadn't picked up yet, and starting it again skips saves from an earlier session.  Before, a TiviBro that restarted (after switching playlist or a restore) could apply a stale save to the wrong playlist, or run a queued restore again.  Test: `tests/unit/editor.test.js`.
- Web editor fixed: since alpha 3 it opened as a blank page (a stray apostrophe in its help text stopped the page's script), so setup from a computer, editing and backup and restore didn't work.  Lint now checks the scripts inside HTML pages, so this can't slip through again.
- Parental controls: blocking the channel that's playing (the preview, say) now stops it, so OK can't take it fullscreen without the PIN.
- Documentation: every setting explained with its choices and default, one page per Settings section ([user guide](docs/USER-GUIDE.md#every-setting) and wiki), and pictures for everything.  New videos: the Channels screen and channel options, other versions of a channel, reminders, parental controls, and the fullscreen options.  New screenshots: every Settings section and the pages inside them, a channel switching to another version by itself, and every page of the web editor.  All media re-recorded from the current app.
- `scripts/demo/record.js` finds its way by watching where the focus is instead of counting key presses, and records the Settings pages and editor pages too.  The engine test picks a free port for the web editor.
- Run on the real engines of older TVs (`npm run test:engines`, [`docs/COMPATIBILITY.md`](docs/COMPATIBILITY.md) "Run on the real engines"):
  - The helper on Node 0.12, 8.12, 12, 16 and 20 (webOS 4 to 26): 40 checks covering relaying, Range, redirects, User-Agent, zipped guides, MPEG-TS realignment, sloppy replies, the DNS cache, errors, timeouts, zapping away, the web editor with encrypted backups, and the service wrapper.  All pass on every version.  `tests/engines/helper.js`, also part of the unit tests.
  - The app in Chromium 53, 69, 78 and 87 (Electron 1.4, 4.2, 7.3 and 11.5; webOS 4, 5, 6 and 22): start-up, channels, guide, remote keys, a playing preview, Settings, a zipped XMLTV guide, no page errors.  All pass, with screenshots.  `tests/engines/browser/`, `tests/engines/run.sh`.
- Sloppy providers on webOS 5 and 6, and `Content-Length` twice on webOS 22 and later: Node 8 refused replies with a stray control character in a header, and Node 12 and newer refused a repeated `Content-Length` even in lenient mode.  When Node refuses a reply, the helper now asks again with its own forgiving reader (`service/rawhttp.js`: CRLF or bare LF, control characters dropped, matching repeated lengths kept, chunked replies undone).  Tests: `tests/unit/proxy-lenient.test.js`, `tests/engines/helper.js`.
- Mock provider: `/guide.xml.gz`, a zipped guide labelled the way many guide hosts do.

### In alpha 6

- Quicker starts, same stability (buffer profiles unchanged):
  - CH+ / CH− and Last channel: a lone press starts the channel at once instead of after 300 ms; presses in quick succession still wait until you stop, so surfing opens one stream rather than many.  A single press to a moving picture went from about 0.72 s to 0.15 s against the mock provider (and 0.42 s to 0.15 s with a provider that allows one connection).
  - Channel numbers: switch as soon as the number can't get any longer (typing 12 when there is no 120 or longer), instead of waiting 1.4 s for another digit.  Same in the guide.
  - The helper keeps DNS answers for a minute (dropped when connecting fails), so channel changes and redirects don't wait on the TV's resolver.  Node 20's list form is supported; Node 0.12 ignores it.  Test: `tests/unit/proxy-dns.test.js`.
- Faster channel changes.  Until the first frame, the player checks every 50 ms whether enough is buffered, instead of on its 400 ms watchdog.  Video is usually ready 100 to 200 ms after a change, so pictures now appear about 300 ms sooner: 0.42 to 0.12 s in a desktop browser, and 0.86 to 0.47 s with the CPU slowed to TV speed (median of 10 changes).  Test: `player.test.js`.
- Player audit (`docs/COMPATIBILITY.md`, "Video decoding and hardware"): every stream already uses the TV's hardware decoder, demuxing runs in a background worker, and steady playback costs about 1% of a core.  Measured and left as they are: the demux worker (no measurable cost to channel changes) and the MPEG-TS stash buffer (resizes itself after the first second).
- Test channel "Chaos Real Time" (912): no head start, data at exactly real time from the first byte.
- Compatibility pass across webOS 4 to 26 ([`docs/COMPATIBILITY.md`](docs/COMPATIBILITY.md)):
  - HEVC channels on webOS 4: mpegts.js uses `padStart` (Chromium 57) when it reads an HEVC stream, and hls.js uses `Object.entries` (Chromium 54).  `compat.js` now polyfills both, plus `Object.values` and `padEnd`.
  - Never a black screen: on webOS 3 and older the app says the TV is too old (needs webOS 4, 2018 or newer); if part of the app fails to load or start, it says so with the details and OK tries again.
  - Logos and posters on older TVs: an https image that fails (2018 to 2020 TVs without updates don't trust today's Let's Encrypt certificates) gets one more try through the helper.
  - Symbols (↺ ★ ▶ ✓ ⚠) on every TV: a 4 KB fallback font (subset of DejaVu Sans) for TVs whose fonts lack them; the Settings text no longer uses the emoji-only ⏪ ⏩.
  - Less memory for big guides: past programmes are kept only for catch-up channels, the rest keep the last three hours (on a 15,000-channel, 211 MB guide: 128 instead of 163 MB).  webOS 4 and 5 keep shorter programme descriptions.
  - Sloppy providers on webOS 22 and later: the helper uses Node's lenient HTTP parser, so replies with stray control characters in headers or bare LF line endings work as they did on older TVs.  Tests: `tests/unit/proxy-lenient.test.js`.
  - webOS 26 (Chromium 132) is recognised as 26.
  - A full storage no longer loses changes silently (one message, and it's logged), and an aborted guide-cache write no longer leaves anything waiting.
  - `compat.test.js` now also checks the bundled players, the stylesheets (CSS Chromium 53 ignores), the polyfills, the "too old" screen, version detection, the symbol font and `appinfo.json`; `npm run soak:boot` checks the start-up screens in a browser.
- Backup versions of a channel.  When a live channel stops working for good, TiviBro switches to another version of the same channel (another quality, group, or a copy you hid) and says so, steadiest first: Full HD, HD, unmarked, 4K, SD.  If every version fails (the provider is down), it goes back to the channel you chose and keeps retrying, so the picture still returns by itself.  **Settings > Playback and buffering > When a channel stops working**: switch, ask me, or keep retrying.  **Other versions…** in channel options and the quick menu.  Matching keeps countries, East/West feeds and numbered channels apart (`Library.versions`).  Tests: `tests/unit/library.test.js`, `npm run soak:backup`.
- Quality tags (FHD, HD, SD, 4K) beside channel names in lists and the guide, where the same channel appears more than once.
- Faster guide on big playlists.  Scrolling moves rows instead of redrawing them and reuses programme cells, the time header is rebuilt only when the time window moves, and the details panel waits until the remote rests while an arrow is held.  Measured on 15,000 channels with the CPU slowed to TV speed: a step down 56 to 33 ms, holding Down 18 to 24 rows a second with no long tasks (was 15), page down 150 to 114 ms, and a fifth of the DOM churn.  The channel list's info panel also waits while an arrow is held.
- Quick menu: line icons instead of mixed symbols, the row slides to keep the highlighted button in view when there are more than fit, moving only moves the highlight (opening it went from 139 to 18 ms), and a new **Other versions** button.
- Guide rows: the catch-up mark is just ↺ (the days are in the details), leaving room for names.
- Stream info no longer shows the previous channel's numbers while a channel is connecting.
- Speed and backup tooling: `npm run soak:speed` (key-to-screen times and held-arrow scrolling, CPU slowed to TV speed), `MOCK_BIG=15000` for a provider-sized mock playlist, `npm run soak:backup`.

### In alpha 5

- Homebrew Channel repository.  In the Homebrew Channel, **Settings > Add repository** with `https://raw.githubusercontent.com/ohmybahgosh/TiviBro/homebrew/repo.json` (releases; until the first one, the newest test build) or `…/repo-testing.json` (every build).  The Release workflow keeps both on the `homebrew` branch, with the manifest inside each entry, since the Homebrew Channel can't read GitHub release links from the TV.  `scripts/update-homebrew-repo.js`, tests: `tests/unit/homebrew.test.js`.
- Every build has its own package version, so the Homebrew Channel sees updates between test builds: test builds sort below their release (`0.6.0-alpha.5` installs as `0.5.10005`, `scripts/pkg-version.js`).  TiviBro still shows the full name.  IPK links in manifests are absolute and pinned to their tag.
- One-line installer: now at `https://raw.githubusercontent.com/ohmybahgosh/TiviBro/homebrew/install.sh`, installs the newest test build while there is no full release yet, and prints the release name instead of the package version.
- The repository is public, with an active-development notice at the top of the README.
- Playback on sloppy streams, tuned against a new set of deliberately broken test channels (see below):
  - A cushion that grows: when a live channel keeps running dry, TiviBro waits for a bigger buffer before playing again, up to 20 seconds depending on the buffer profile, and lets it shrink back after three clean minutes.  The refill shows as *Buffering NN%*, and never waits more than about 4 seconds once the base buffer is there.
  - Timestamp jumps: when a provider's stream jumps back or ahead (an upstream restart), playback follows the stream instead of freezing on the old position.
  - Starvation: a refill that gets no new data for 4 seconds reconnects instead of waiting for the watchdog.
  - HTTP errors after a channel has played (a provider at its connection limit, a brief 404) reconnect on the same player instead of switching players.  Busy answers (403, 429, 503 and similar) get five tries before the next player.  Retries back off to at most 5 seconds, and the slow-retry phase tries every 6 seconds for the first 3 minutes before easing to every 15.
  - HLS recovers from network errors mid-stream by reloading, before reconnecting.
  - Corrupted MPEG-TS: the network helper keeps packets aligned (`service/tssync.js`), dropping stray bytes instead of passing them to the demuxer, which used to stall until the channel was reconnected.  Anything that isn't TS passes through untouched.  Tests: `tests/unit/tssync.test.js`.
  - mpegts.js: null guards for callbacks that arrive after the player was destroyed (fast zapping); documented in `app/vendor/PATCHES.md`.
  - Results in headless Chromium, percent of time the picture moved: corrupted data 68 to 100, mixed trouble 68 to 86, a 60-second provider outage 26 to 58 (back about 3 seconds after the provider returns), stalls 86 to 88.
- The guide opens in the grid on the last channel the first time, instead of on the group list.
- Soak tests (Playwright): `npm run soak:chaos` plays eleven broken test channels (`MOCK_CHAOS=1`, `tests/mock/chaos.js`) and reports freezes, reconnects and time moving; `npm run soak:zap` makes 300 fast channel changes and checks playback, memory and menus afterwards; `npm run soak:monkey` presses random remote keys across every screen looking for errors and dead ends.  `make-media.sh` now also writes the 10-minute `chaos.ts` clip.  See the Developing wiki page.

### In alpha 4

- Updates from the TV.  New **Settings > Updates and about** (`app/js/update.js`): shows the version, checks GitHub releases (once a day by itself, or on demand), lists what's new, and on rooted TVs with the Homebrew Channel installs the update through `luna://org.webosbrew.hbchannel.service/install` with the SHA-256 from the release manifest, then restarts into the new version.  "Include test versions" offers alpha and beta builds (on by default when running one).  Other TVs see the update and how to install it.  Tests: `tests/unit/update.test.js`.
- One-line installer for rooted TVs: `scripts/tv/install.sh`, published with every release as `install.sh`.  `curl -fsSL …/releases/latest/download/install.sh | sh` downloads the newest release, checks its SHA-256 against the manifest, installs it with the TV's installer and starts TiviBro; `--pre`, `--tag`, `--ipk`, `--sha256`, `--no-launch`.  POSIX sh for BusyBox, ES5 node for webOS 4.  Tests: `tests/unit/tv-install.test.js` (fake GitHub and installer).
- Release builds stamp the full version (for example `0.6.0-alpha.4`) into the app, so updates compare test versions correctly; `appinfo.json` stays `X.Y.Z`.  Release notes include the one-line install command.

### In alpha 3

- Zipped guides on every TV.  The network helper now unzips guide downloads (`service/unzip.js`, relay prefix `/unz/<id>`), so `.xml.gz` sources work on webOS 4, 5 and 6 too, where the browser has no `DecompressionStream`.  It also handles `Content-Encoding: gzip` and `deflate`, provider guides that are gzipped without saying so, and files zipped twice, and asks servers for compressed transfers.  Progress counts the zipped bytes (`/xfer/<id>`), so percent and time left stay right.  With Network set to Direct, older TVs get a clear message instead of a guide that silently fails.  Tests: `tests/unit/unzip.test.js`.

### In alpha 2

- webOS compatibility, one IPK from webOS 4 to 26 with webOS 25 as the main target ([`docs/COMPATIBILITY.md`](docs/COMPATIBILITY.md)):
  - `requiredACG` in `appinfo.json` (`systemconfig.query`, `activity.operation`), checked by webOS 26 and required from 27.
  - `app/js/compat.js`: `Promise.prototype.finally` for Chromium < 63, and flexbox `gap` detection; `app/css/nogap.css` (generated by `npm run nogap`) spaces flex layouts with margins on Chromium < 84 (webOS 6 and older).
  - Stream diagnostics no longer need `AbortController` (Chromium < 66).
  - `service/compat.js`: `Object.assign`, `Buffer.from` and `timingSafeEqual` for the old Node on webOS 4 and older.
  - `tests/unit/compat.test.js`: app parses on Chromium 53, helper on Node 0.12, no unguarded newer APIs, shims work, `nogap.css` current, ACG covers every Luna call.

### In alpha 1

- Streams that don't quit.  Reconnects wait a little longer each time (with jitter), a dropped Wi-Fi is waited out without spending retries and reconnects the moment the TV is online, and a channel that keeps failing tries the TV player and the provider's HLS version, then retries every 15 seconds for up to 20 minutes with a message on screen.  An HTTP error before the first frame gets two quick retries (a provider's connection limit while the last channel hangs up) before the next player, instead of marking the whole server for the TV player.  Movies and catch-up resume at the same spot after a drop, after leaving the app and coming back, and when the TV player reports "ended" mid-film.  Long-paused live TV lets the connection go and Play returns to live.  Error messages say what happened, and OK on them tries again from the top.
- HDR, Dolby Vision and codecs.  New `caps.js` reads what each stream is (HLS master playlist, mpegts.js media info, Xtream movie details) and routes it before the first frame: Dolby Vision to the TV player, HDR10 and HLG to the built-in player by default (**Settings > Playback > HDR and Dolby Vision** can send all HDR to the TV player), codecs MSE refuses to the TV player.  Known LG rules on top of what the TV reports: HEVC, AC-3 and E-AC-3 on webOS 4+, AV1 on webOS 5+, Dolby Vision 5/8 on the TV player, and no DTS on 2020 to 2022 models (C1, C2).  DTS-only and surround FLAC movies warn about sound.  The info panel and movie details show the format ("4K  HEVC  Dolby Vision 8  E-AC-3 5.1 Atmos").  **Diagnostics > What this TV can play** lists everything.
- hls.js full build instead of the light one, for separate audio tracks and subtitles in HLS.
- Remote and Magic Remote: Play and Pause do what they say; channel lists wrap and held arrows stop at the ends; Up at the top of a list no longer opens the menu; Info opens options in lists and the guide; the channel list over the video keeps open while you switch and closes on the playing channel; movie seeking speeds up as you keep pressing, previews the landing point and end time, and Back cancels it; confirmations focus Cancel; clicking outside a pop-up closes it; clicking the progress bar seeks; Settings rows show clickable ‹ › arrows.
- Appearance: nine backgrounds (new Ocean, Forest, Plum, Mocha and High contrast), twelve accents plus Custom (hue and brightness from the remote), colour swatches, text on the accent picks dark or white for contrast, and a "Filled with outline" focus style.
- Tests: `caps.test.js`, `player.test.js` (fake video and clock: reconnect, offline, retry ladder, resume, routing, live pause, suspend) and `look.test.js`.

- README rebuilt around recordings of the real app: animated walkthroughs of the guide, zapping, catch-up, groups, movies and shows, search, multiview and settings, plus the web editor and a fresh-TV restore shown side by side with the TV.  Every image opens full size, with a full-quality MP4 beside each animation.
- New [user guide](docs/USER-GUIDE.md) covering every remote button, screen and setting on the TV, every page of the web editor, backups and troubleshooting.
- GitHub wiki pages in `docs/wiki/`, built from the user guide (`npm run wiki`) and published with `npm run wiki:publish`.
- Demo tooling: a fictional Xtream provider with guide, catch-up, movies and shows (`tests/mock/mock_provider.js`), synthetic demo streams, and scripts that record and encode every clip and screenshot (`scripts/demo/`).
- Movies and shows: the details panel no longer sits under the clock.
- GitHub Actions: CI (lint, tests, test build) on every push and pull request, and a Release workflow on `vX.Y.Z` tags that builds the IPK, writes the Homebrew Channel manifest and `repo.json`, and publishes a GitHub release with notes from this file.  `npm run release` tags and pushes after checking everything locally.
- Renamed to **TiviBro**.  App ID `app.tivibro.tv`, helper `app.tivibro.tv.service`, storage keys `tivibro.*`.  On a TV this installs as a new app; remove the old one after restoring your backup.
- New logo: glossy blue "V" app icon (80 and 130 px), "tVb" splash screen, "tiviBro" wordmark on the first-run and loading screens and in the web editor, V mark in the side menu, editor favicon.  Cleaned artwork (speckles removed, light-background versions) lives in `logos/clean/`.
- Full, locked backups.  A backup now holds everything (settings, every playlist with its login, each playlist's edits and restore points) and is always locked with a passphrase: the helper encrypts it (AES-256-GCM, key from PBKDF2-SHA256, 200,000 rounds) before it leaves the TV, so the browser and the downloaded `.tivibro` file never hold readable logins.  "Suggest one" makes a strong passphrase.  Restoring sends the file and passphrase to the helper (`/api/restore`), which checks it (wrong passphrase or a changed file is refused), shows the playlists inside (names and servers only), then hands it to the TV.  Older unlocked backups still restore, with a warning.
- Fresh TV restore: the first-run screen has "Set up or restore from a computer", which starts the web editor and shows its address and password in big type.  The editor opens on a Welcome page (restore a backup, or add a playlist with a real keyboard) and moves on by itself once the TV has a playlist.  The first playlist added from the editor is switched to automatically.
- New look, "Midnight Electric": deep navy with electric blue and cyan, on the TV and in the web editor.  Amber stays only for warnings.  The old amber default switches over once; a colour you picked yourself is kept.  The old colours remain as the "Classic (1.0)" background, and the accent list gains Cyan, Violet, Mint, Teal and Ember.
- Web editor, usability overhaul:
  - Drafts and a change bar: edits stay in the browser until "Send to TV" (Ctrl+S), or switch on "Send automatically".  Review lists every pending change in plain words.  Drafts survive a page reload and are offered back.
  - Undo and redo (Ctrl+Z, Ctrl+Shift+Z) for every edit, plus a session history with "Go back" to any step.
  - Restore points on the TV (IndexedDB `snaps:<playlist>`): one automatically before each set of changes from the computer (last 15 kept) and named ones (up to 30).  Restoring makes a point first, so it can be undone.  New commands: listSnaps, makeSnap, restoreSnap, deleteSnap.
  - Copy or move channels into any group, provider groups included (new edits `groupAdd`, `groupRemove`), with "take out of this group" and a one-click "put this group back".  Provider groups show an "edited" tag.
  - Per-group sort dropdown (provider order, A to Z, Z to A, channel number, your order), new edit `groupSort`, honoured on the TV.
  - Your own groups show "renamed" after a rename (original kept as `orig`).
  - Custom dropdowns replace the browser's: a click opens the list and only a later click picks, so the opening click can no longer select the option under the pointer.  Type to filter, arrow keys work.
  - Guide page rebuilt: the provider's guide options are explained as cards (per channel, full XMLTV, off), Full XMLTV asks first, and guide loads now show live progress (MB, percent, speed, time left, programmes read).  Guide commands answer at once and load in the background, so nothing looks frozen.
  - Recommended free guides by region (epgshare01, iptv-epg.org, i.mjh.nz, dp247 Freeview on GitHub, iptv-org/epg), each with Test and Add.  Guide sources can be tested, reordered and given offsets.
  - Smart match: fuzzy name matching that understands quality tags, country codes, East/West feeds, numbered channels and US call signs, with confidence levels and approve/decline per guess.  Matching tabs: needs a guide, provider only, matched by you, matched on its own, waiting for the TV.  The manual picker ranks suggestions with a match percentage.
  - Smart clean-up page: keep only chosen countries (group name prefixes), duplicate finder with a preferred quality, hide by keyword with preview, hide empty groups.  Overview shows smart suggestions.
  - Help page with sections for every tool, and short notes with "Learn more" links on each page.  Busy bar, button spinners and elapsed-time messages for every TV action.
- TV: guide download progress (bytes counted as they arrive) in a corner chip and sent to the web editor (`/editor/progress`, returned by `/api/rev` with `tvSeen`).
- Tests: `tests/unit/library.test.js` (copy, move, take out, per-group sort); editor test covers progress.

### Earlier in this release
- Web editor redesigned: side navigation with Overview, Groups and channels, Guide matching, Channel names, Playlists, Backup and restore.
  - Overview: stats (channels shown, groups shown, hidden, favorites, own groups, guide coverage, catch-up), a five-step clean-up checklist, one-click clean-ups (hide all, recommended names, hide empty groups, show all).
  - Groups and channels: rename provider groups (new `groupRenames` edit, also used on the TV), filters (shown / hidden / without guide data), Sort A–Z for your groups, Find and replace across channel names (plain or regular expression, selected / group / all, with preview), catch-up badges.
  - Guide matching: coverage, provider guide mode, add/remove XMLTV sources, reload guide, list of channels without guide data, searchable picker that assigns a guide channel (`epgMap`).
  - Playlists: add Xtream Codes or M3U accounts (the TV logs in and loads before saving), use on the TV, reload, edit name / User-Agent / refresh intervals / login (tested before saving), delete.
  - Backup and restore: download a full backup (settings, all playlists with logins, each playlist's edits); restore from a file with a summary first; the TV restarts TiviBro and the editor reconnects by itself.
- Helper: command queue for actions the TV must carry out (`/api/command`, `/api/result`, `/editor/result`); more tests in tests/unit/editor.test.js.
- Edit on a computer (Settings > Edit on a computer): the network helper serves a web editor on the TV's address (port 8787, 8080, 8000 or 9090) behind a random 8-character password shown on the TV.  In a browser: show/hide and drag-reorder groups, create/rename/delete your own groups, search all channels, hide/show, rename, favorite, add to groups in bulk, reorder channels inside your groups, and edit the channel-name rules with a live preview.  Changes reach the TV within a few seconds; changes made on the TV show up in the browser.  Off at every app start, stops when the app closes; wrong passwords lock out for a minute after 5 tries; no provider address, login or stream links are ever sent to the browser.
- TiviMate settings review (see docs/TIVIMATE-PARITY.md).  Added:
  - Playback: per-channel picture size (or for all channels), HLS video quality, playback speed for catch-up and movies, subtitles menu and "subtitles on automatically", separate ⏪ ⏩ step, ◀ on catch-up channels can be Rewind or Last channel, black screen while switching, info panel on switching on/off, stream details in the info panel.
  - Guide: how what's on now is marked (progress fill / colour / off), channel names on/off (logos-only guide widens the schedule), two-line channel names, catch-up marks on/off.
  - Groups: Favorites group on/off, hide groups the provider adds later, All channels can include hidden groups.
  - Appearance: background theme (dark blue / black OLED / slate), text size, panel transparency over video, logo source (playlist or guide), date with the clock; the clock now sits top right on every screen.
  - Remote: choose which Quick menu buttons appear (TV guide button added).
  - Reminders: ask or switch automatically, how long the question stays.
  - Playlists: custom User-Agent per playlist, sent by the network helper (tests/unit/proxy-ua.test.js).
- Side menu replaces the top bar: icons down the left edge, labels when opened with ◀ (or the pointer), hidden in the guide grid and fullscreen.
- Guide layout: preview window top left; top right shows title, LIVE / CATCH-UP / UPCOMING, air time, length, time left, channel, group, catch-up days, a progress bar and the description.  Opening the guide shows the groups panel (▲▼ choose, the grid follows); ▶ enters the grid and hides the menu and groups; ◀ on what's on now brings them back.
- Previewed channel to fullscreen from anywhere in the guide: the Play button or clicking the window.  Back always goes up one level (grid, groups, menu), and Back on the home menu asks before exiting.  ("In the window: <channel>" stays on screen while you browse.)
- Fullscreen OK opens a TiviMate-style quick menu: channel list, watch from start (catch-up only), favorite, audio, subtitles (when present), picture size, multiview, sleep timer, stream info, reconnect, and a row of recent channels.  Remappable (Remote control settings); old remote maps migrate automatically.
- Movies and Shows only appear in the menu when the provider actually has them (checked in the background each launch).
- Bigger channel logos in the guide; live progress shown inside every on-now programme; catch-up channels marked "↺ 3d" and past programmes "↺"; schedule only goes into the past on channels with catch-up.
- Guide is now the home screen (Settings > Guide, start screen, reminders > Start screen).  Tabs: Guide, Channels (was Live), Movies, Shows, Search, Settings.  Back from any other screen returns to the Guide.
- Guide: preview window top right.  OK on a channel previews it there, OK again goes fullscreen (or fullscreen at once, via a setting).  Back from fullscreen returns to the guide with the picture still in the window.
- Guide: two-line programme cells (title and time), details panel with a two-line description and a line saying what OK will do.
- Guide: group switcher above the channel column.  ▲ from the first channel focuses it, ◀ ▶ change group, OK lists all groups with counts.  Number keys jump to a channel number.
- Fullscreen: the info panel shows what every button does (follows remote remapping) and each item can be clicked.
- Magic Remote: hover to focus and click to select in every list, the guide grid, settings, menus, the setup screen, the hint bar and the fullscreen legend; wheel scrolls; clicking the preview window goes fullscreen.
- Playback: a channel that fails in one player no longer switches the whole provider to the TV player; each channel tries the built-in demuxer, the TV player and the provider's HLS version once each, then shows a clear message instead of eight reconnects.  Codec details are logged.
- Last channel (Yellow) can be pressed repeatedly; only the channel you stop on starts.
- Navigation: Back always climbs one level (channels, groups, menu bar, then Live); Left from the first column jumps to the menu bar on Live, Settings and Movies/Shows; menu bar tabs are clickable with a pointer; returning to Live restores the column you were in.
- Settings > Groups > Manage groups: every group with a Shown/Hidden switch, plus Show all / Hide all.
- Guide and Live never land on an empty group (an empty Favorites used to show a blank guide); empty groups say so.
- Development log file: with `npm run sim` or `npm run serve`, every log line plus key presses is written to logs/latest.log.  Key handler errors are now logged too.
- Setup: the field being typed in scrolls to the top so the on-screen keyboard no longer covers it.
- Setup: Show/Hide on the password field (Left/Right or click).
- Logs and Test connection describe the username/password shape (length, character types, stray spaces) without revealing them, to catch typos.

## 0.5.0 (2026-10-25)
- New app ID and service ID.  Installs as a new app; uninstall any 0.4.x first.
- Project restructured into a clean repo layout with build/install/inspect scripts.  About screen version now reads from one constant.

## 0.4.2
- http/https auto-detection, portless servers, wrong-scheme fallback, pasted get.php / player_api.php links fill in credentials.
- HTTPS (incl. self-signed) for the TV player and movies routed through the helper.

## 0.4.1
- Diagnostics: step-by-step Test connection, app log and helper log (credentials masked), detailed logging switch.
- Setup screen gets Network (Automatic/Direct), helper status, Test connection and View log.

## 0.4.0
- Bundled network helper service (localhost relay adding CORS headers).  Launch blocker fix: webOS enforces CORS on installed apps.
- Fixes: slow start when live buffer begins after zero; stuck pause after rejected play(); instant TV-player fallback for AC-3; keep playing buffered video when provider hangs up.

## 0.3.0
- Channel name editor rebuilt: per-playlist, preloaded default rules, "Enable recommended defaults", live preview.
- Remote remapping (short/long press, player and list contexts, learn a button, button tester).
- Per-playlist XMLTV sources with priority and offsets, name matching, manual guide assignment, refresh schedules.

## 0.2.0
- Catch-up, Movies/Shows, search, multiview, multiple playlists, favorites, recents, parental PIN, reminders, sleep timer, multi-select.
- Neutral app id (no personal domain).

## 0.1.0
- First build: Xtream + M3U, buffer profiles, stall watchdog, virtual lists, name cleanup, custom groups, hide/restore.
