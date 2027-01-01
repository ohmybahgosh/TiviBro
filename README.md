> [!IMPORTANT]
> ## On alpha 284 or 285?  Update once by hand
> Those two versions can't install updates from Settings (it says the update has **no valid signature**).  Open the **Homebrew Channel**, choose **TiviBro**, then **Update**.  On an Android TV, Google TV or Fire TV box, Check for updates on those two found nothing: install the newest once from **tivibro.app/tv** (in Downloader, or the box's browser).  Alpha 286 fixes both, and Settings installs updates again after that.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="logos/clean/tivibro-wordmark.png">
    <img alt="tiviBro" src="logos/clean/tivibro-wordmark-on-light.png" width="420">
  </picture>
</p>

<h3 align="center">The ultimate IPTV player for LG webOS and Android TV</h3>

<p align="center">
  Free and open source.  Built to feel like TiviMate, then go further.<br>
  Bring your own Xtream Codes, M3U, Stalker or Tvheadend.  <b>Free DVR and timeshift</b> included.
</p>

<p align="center">
  <a href="#install"><img alt="Install on your LG TV" src="https://img.shields.io/badge/Install_on_your_LG_TV-5B8CFF?style=for-the-badge&logo=lg&logoColor=white"></a>
  <a href="#android-tv-google-tv-and-fire-tv"><img alt="Install on Android TV or Fire TV" src="https://img.shields.io/badge/Android_TV_and_Fire_TV-3DDC97?style=for-the-badge&logo=androidtv&logoColor=white"></a>
  <a href="https://tivibro.app/apk/"><img alt="Get the Android app" src="https://img.shields.io/badge/Phone_app-8F9BBF?style=for-the-badge&logo=android&logoColor=white"></a>
  <a href="https://tivibro.app"><img alt="tivibro.app" src="https://img.shields.io/badge/tivibro.app-141A2E?style=for-the-badge&logo=googlechrome&logoColor=33E1FF"></a>
  <a href="docs/USER-GUIDE.md"><img alt="User guide" src="https://img.shields.io/badge/User_guide-8F9BBF?style=for-the-badge&logo=readthedocs&logoColor=white"></a>
</p>

<p align="center">
  <img alt="Platform: LG webOS 4 to 26" src="https://img.shields.io/badge/webOS-4%20to%2026-5B8CFF?style=flat-square">
  <img alt="Platform: Android TV, Google TV and Fire TV, Android 8 and newer" src="https://img.shields.io/badge/Android%20TV%20%C2%B7%20Fire%20TV-Android%208%2B-3DDC97?style=flat-square">
  <a href="https://github.com/ohmybahgosh/TiviBro/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/ohmybahgosh/TiviBro?include_prereleases&style=flat-square&color=33E1FF&label=release"></a>
  <a href="https://github.com/ohmybahgosh/TiviBro/releases"><img alt="Downloads" src="https://img.shields.io/endpoint?url=https%3A%2F%2Ftivibro.app%2Fbadges%2Fdownloads.json"></a>
  <img alt="Price: free" src="https://img.shields.io/badge/price-free-3DDC97?style=flat-square">
  <img alt="15 languages" src="https://img.shields.io/badge/languages-15-F5C842?style=flat-square">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-8F9BBF?style=flat-square">
  <a href="https://github.com/tolgakurtuluss/awesome-webos"><img alt="Listed in awesome-webos" src="https://img.shields.io/badge/listed%20in-awesome--webos-fc60a8?style=flat-square"></a>
  <a href="https://ohmybahgosh.dev/tivibro/"><img alt="Project page on ohmybahgosh.dev" src="https://img.shields.io/badge/ohmybahgosh.dev-project%20page-33E1FF?style=flat-square&labelColor=141A2E"></a>
</p>

<p align="center">
  <a href="https://tivibro.app/media/promo.mp4"><img src="docs/media/promo-poster.jpg" width="100%" alt="The TiviBro tour: play the promo video"></a>
  <br><sub><b><a href="https://tivibro.app/media/promo.mp4">▶ Watch the TiviBro tour</a></b> (with sound): the guide, live sports and the football field, Multiview, the free DVR, movies and shows, themes, the phone app and Android TV.</sub>
</p>

<p align="center">
  <a href="#highlights">Highlights</a> ·
  <a href="#new-lately">What's new</a> ·
  <a href="#free-here-paid-elsewhere">Free here, paid elsewhere</a> ·
  <a href="#see-it-in-action">See it in action</a> ·
  <a href="#a-closer-look">A closer look</a> ·
  <a href="#gallery">Gallery</a> ·
  <a href="#install">Install</a> ·
  <a href="#help">Help</a> ·
  <a href="#develop">Develop</a>
</p>

> [!NOTE]
> **Looking for TiviMate on an LG TV?**  TiviMate is Android only, so it can't run on webOS.  TiviBro is the webOS IPTV player built to feel like it: a guide-first layout, catch-up, your own groups and clean channel names, set up from your phone.  **Now on Android TV, Google TV and Fire TV too**, with the same features free and the box's own player for Dolby, DTS and HDR.  **TiviBro does not provide any channels, streams or playlists:** you bring your own legal subscription.

> [!TIP]
> **📡 New in alpha 367: Tvheadend.**  Add your Tvheadend server as a playlist with its address, username and password: its channels, tags as groups, logos and guide come with it, and **Record** sets the recording on the server, so the TV can be off.  Its recordings show in Recordings next to the TV's own.  [See what's new](#new-lately).

> [!TIP]
> **🏈 New in alpha 313: see where the ball is during a football game.**  The info panel, the guide, the Sports cards and each game's page draw the field in 3D: the line of scrimmage, the line to gain, which way the offence is going and a football by the team that has it, with the down, distance and last play.  It waits about 75 seconds behind ESPN on the channel you watch, so it never shows a play before your stream does.  Free, from ESPN's live board, for the NFL and college football.  [See it](#new-lately).
>
> **🎧 Listen on your phone now works with Android TV boxes too**: the box's sound plays on your phone or Bluetooth headphones while the box goes quiet.

> [!TIP]
> **🎉 New in alpha 278: TiviBro for Android TV, Google TV and Fire TV.**  The full TiviBro on a box, free, with the box's own player (Dolby, Atmos, DTS and TrueHD to your receiver, HDR and Dolby Vision, matching the frame rate) and Multiview with up to four live videos.  On a Fire TV, type `tivibro.app/tv` into Downloader.  [How to install](#android-tv-google-tv-and-fire-tv).  It's the first release for boxes, so expect some bugs, and please report them from **Settings > System > Report a problem** on the box.

<a id="moving-from-an-lg-tv-to-a-box"></a>
<details open>
<summary><b>📦 Moving from your LG TV to a box (or back): one backup brings everything</b></summary>
<br>

1. **Back up the LG TV.**  In the TiviBro phone app: **Backups > Back up now**.  Or on a computer: open the web editor (its address is under **Settings > Phone app and web editor** on the TV), then **Backups and restore points > Download locked backup** and choose a passphrase.
2. **Install TiviBro on the box:** type `tivibro.app/tv` into Downloader ([steps](#android-tv-google-tv-and-fire-tv)).
3. **On the box's first screen**, choose **Set up or restore from a phone or computer** and scan the code with your phone (or open the address it shows on a computer).
4. **Restore:** in the phone app, **Backups > Restore on** your box; on a computer, **Restore a backup**, pick the file and type the passphrase.
5. TiviBro restarts with your playlists and logins, groups, favorites, names, guide matches, settings and accounts (Plex, Jellyfin, My media, Trakt, OpenSubtitles).  The box keeps its own remote buttons and player settings.

It works the other way round too, and between two boxes or two TVs.

</details>

## Highlights

<table>
<tr>
<td width="33%" valign="top">

**📺 Guide first, like TiviMate**<br>
<sub>Live preview, details and groups on one screen.  OK previews, OK again goes fullscreen.</sub>

</td>
<td width="33%" valign="top">

**⏸️ Pause and rewind any channel**<br>
<sub>Free timeshift on every channel, not only the ones with catch-up, with a timeline like TiviMate's.</sub>

</td>
<td width="33%" valign="top">

**⏺️ Free DVR**<br>
<sub>Record from the guide to a USB drive, or to a PC or NAS share on any TV.</sub>

</td>
</tr>
<tr>
<td valign="top">

**🍿 Plex and Jellyfin, built in**<br>
<sub>Your servers in their own tabs: home rows, libraries, title pages, Shuffle, theme music, trailers, the server's quality list and subtitles.</sub>

</td>
<td valign="top">

**🏈 Sports and My teams**<br>
<sub>Live scores, a page per game, and your teams' scores in the corner while you watch something else.</sub>

</td>
<td valign="top">

**📂 My media**<br>
<sub>Your own movies and shows from shares, DLNA, WebDAV, Dropbox, Google Drive and media servers.</sub>

</td>
</tr>
<tr>
<td valign="top">

**⏭️ Skip intro and credits**<br>
<sub>A button or automatic, like Plex Pass, with Up next counting down.  Free.</sub>

</td>
<td valign="top">

**🗣️ Dialogue boost and night mode**<br>
<sub>Voices clearer over music, loud scenes tamed for late nights.  Free.</sub>

</td>
<td valign="top">

**📺📺 Multiview**<br>
<sub>Two channels at once on an LG TV, which no other webOS IPTV app does.</sub>

</td>
</tr>
<tr>
<td valign="top">

**📱 Set up from your phone**<br>
<sub>Scan a QR code and type your login on your phone.  Then a remote, the guide and every setting in your pocket.</sub>

</td>
<td valign="top">

**🖥️ A real web editor**<br>
<sub>Hide, sort, rename and match guides for thousands of channels from any browser, then Send to TV.</sub>

</td>
<td valign="top">

**🗓️ A guide that fixes itself**<br>
<sub>Gaps filled from free public guides, wrong time zones moved back, bad guides left out.</sub>

</td>
</tr>
<tr>
<td valign="top">

**🖼️ Logos for every channel**<br>
<sub>Missing logos filled in from open logo projects, or one matching style for the whole list.</sub>

</td>
<td valign="top">

**🔁 Switches to a working copy**<br>
<sub>Same channel in FHD, HD and SD: when one dies, TiviBro moves to the next by itself.</sub>

</td>
<td valign="top">

**🌈 HDR, Dolby Vision, Atmos, DTS**<br>
<sub>Each stream sent to the player that shows it best.  DTS and TrueHD converted while you watch.</sub>

</td>
</tr>
<tr>
<td valign="top">

**🌙 A screensaver made for OLED**<br>
<sub>A slow, dim clock, dark drifting colours, a picture from your Plex or your teams' scores.</sub>

</td>
<td valign="top">

**🌍 In 15 languages**<br>
<sub>🇺🇸 🇩🇪 🇪🇸 🇲🇽 🇫🇷 🇮🇹 🇳🇱 🇵🇱 🇧🇷 🇵🇹 🇷🇺 🇹🇷 🇺🇦 🇭🇷 🇫🇮 🇮🇳 🇸🇦 on the TV, the phone and the editor.</sub>

</td>
<td valign="top">

**💸 Free and open source**<br>
<sub>Every feature free.  MIT licensed, no account, no ads, no tracking.</sub>

</td>
</tr>
</table>

<a id="new-lately"></a>
## New lately: radio, Tvheadend, watch from the start and every sport drawn live

<table>
<tr>
<td width="50%" valign="top">

### 📻 Radio

Radio stations in your playlist get their own **Radio** screen: favourites, recent and your groups, with the song playing when the station sends it, and a full screen that drifts so it's safe to leave on.  It finds stations marked as radio, web radio links (Icecast and Shoutcast `.mp3`, `.aac`, `.ogg`, `.pls`) and an Xtream provider's radio streams.

</td>
<td width="50%" valign="top">

### 🔥 Fire TV remotes

On a remote with no colour buttons, **Menu ≡** does what Red does on Plex, Jellyfin, title pages, My media, Search and Radio: move or hide a Plex or Jellyfin shelf in two presses.  TiviBro can also open by itself when the box wakes from standby.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 📡 Tvheadend servers

Add a Tvheadend server under **Settings > Playlists and accounts** with its address, username and password.  Its channels come with its tags as groups, its logos and its own guide.  **Record** on one of its channels sets the recording on the server (so the TV can be off), a series rule becomes the server's own, and the server's recordings play from Recordings.

</td>
<td width="50%" valign="top">

### ⏮️ Watch from the start

When a channel shows a movie that's also in your Plex, Jellyfin or your provider's movies, **Yellow** plays it from the beginning, in the best copy this TV handles.  Catch-up works on channels without a guide too: pick a day and a time.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🏒 Every sport drawn live

Hockey on a rink, basketball on a court, baseball on a diamond and soccer on a pitch, with each team's shots, makes and runners, beside the football field.  LaLiga, Serie A, Bundesliga, Ligue 1 and Alpine skiing joined Sports, with your language's channels first.

</td>
<td width="50%" valign="top">

### 🎛️ Smaller things you asked for

Your own logo for any channel, playlists in the order you want, search results as rows of cards, trailers in the YouTube app you pick (Bolli YouTube and SmartTube too), Plex editions and HDR kept when the server converts, and seek previews for Plex and Jellyfin without the server's pictures.

</td>
</tr>
</table>

## Earlier: the football field, profiles, Multiview for four and Google Play

<p align="center"><img src="docs/screenshots/tv-football-field.png" width="100%" alt="The info panel during a football game: the down and distance, who has the ball, the last play and the field in 3D"></p>

<table>
<tr>
<td width="50%" valign="top">

### 🏈 Where the ball is, live

During an NFL or college football game, the info panel shows the down and distance, who has the ball, the last play and the field: both end zones in the teams' colours, the line of scrimmage in blue, the line to gain in yellow, the drive's arrow and the ball.  The guide's details, the Sports cards and a game's page show it too, with a football by the team that has the ball.  On the channel you watch it all runs about 75 seconds behind ESPN, so the field never gets ahead of your picture.  Listings find their game by both teams' names, a local station's network and city, or its description, and **Hold OK > Which game is this?** settles the rest.  Settings > Playback turns it off in the info panel.

<img src="docs/screenshots/tv-football-game.png" width="100%" alt="A game's page with the field under the score">

<img src="docs/screenshots/tv-football-cards.png" width="100%" alt="Sports cards with a small field on each live game">

</td>
<td width="50%" valign="top">

### 🎧 Listen on your phone, from a box too

**Listen** in the phone app plays the TV's sound on your phone or Bluetooth headphones while the TV stays quiet.  It now works with TiviBro on an Android TV box as well: the box sends what its own player plays, live TV, movies, Plex and the rest, and its sound comes back by itself when the phone goes away.  Pausing stops the phone's sound right away, and it stays in step after.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 👪 Profiles and Kids profiles

Settings > Profiles gives each person their own Favorites, recent channels, progress in movies and shows, colours and Plex user, with **Who's watching** at start.  A **Kids profile** sees only the groups and screens you tick, and leaving it asks for your PIN.  **Incognito** stops remembering what you watch until you turn it off.

</td>
<td width="50%" valign="top">

### 🖼️ Multiview layouts, up to four

**Green** picks the layout: side by side, picture in picture, one big with two small, or four boxes, on an LG TV or a box.  OK on a small box swaps it into the big one with the sound, and CH + and CH − change a box's channel.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🔠 Bigger text, and Extra large

Settings > Appearance > Text size makes the guide, the channel lists and the info bar bigger together, with taller rows so nothing overlaps and brighter grey text.  **Large** is a real step up now, and **Extra large** is new, for reading from across the room.

</td>
<td width="50%" valign="top">

### 📱 The phone app is on Google Play

[TiviBro for Android on Google Play](https://play.google.com/store/apps/details?id=app.tivibro.phone): the remote and TV guide for TiviBro on your TV, with Play on TV, Turn on, Sports and Recordings.  Thanks to everyone who joined the test.  The [APK](https://tivibro.app/apk/) stays too.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### ⬇️ Download to watch later

Hold OK on a movie or episode to download it to a USB drive, a box's storage or your network share, or save a programme from catch-up to Recordings.  Downloads show their speed and time left and pick up where they stopped.

</td>
<td width="50%" valign="top">

### 🎛️ Smaller things you asked for

A volume for each channel, **Back to the channel** and **Dialogue boost** on a button, Still watching? to free your connection, weather by the clock, ten new themes (34 in all), and Format a USB drive on rooted TVs.

</td>
</tr>
</table>

## New in alpha 281: watch while it records

<table>
<tr>
<td width="50%" valign="top">

### ⏺️ Watch what's recording

A channel that's recording plays from the recording's own connection, so a provider that allows one connection still lets you watch it.  When every connection is recording, TiviBro asks before taking one.

</td>
<td width="50%" valign="top">

### ⏰ Snooze, pages and quicker guide fixes

**Snooze 5 minutes** on a reminder, Left and Right as a page in the channel list, CH + and CH − in Multiview, watchlist words found in descriptions, and Assign guide that offers the closest names first.

</td>
</tr>
</table>

## New in alpha 280: picture in picture and the box's home screen

<table>
<tr>
<td width="50%" valign="top">

### 📺 Picture in picture

On an Android TV or Google TV box, press Home while a channel or video plays and it keeps playing in a corner over the home screen and your other apps.  Or **Options > Picture in picture**.

</td>
<td width="50%" valign="top">

### 🏠 On the box's home screen

Movies and episodes you're part-way through show in the box's **Continue watching** row, and your Favorites get a **TiviBro Favorites** row on Android TV's home screen.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### ▶️ Watch in another player

**Options > Watch in another player** hands what's playing to VLC, MX Player or another player on the box, and **Add a playlist file from the box** reads an M3U file from its storage or a USB stick.

</td>
<td width="50%" valign="top">

### 🗓️ Better guides, everywhere

Channels a provider gave someone else's guide id now get their own, the public guide fills the right countries, and accented names find their guide.

</td>
</tr>
</table>

## New in alpha 279: series recording and set-up from your phone

<table>
<tr>
<td width="50%" valign="top">

### ⏺️ Record every episode

In the guide, Hold OK on a programme > **Record every episode**: on its channel or any channel, every showing or new episodes only, keeping all or the last few.  TiviBro finds them in the guide for the week ahead, and they record with TiviBro closed.  The rules are on the Recordings screen.

</td>
<td width="50%" valign="top">

### 🗓️ Custom and repeating recordings

**Custom recording** records a channel at a time and length you choose, once, every day, Monday to Friday, the weekend or days you pick.  TiviBro never schedules more at once than your provider allows, and asks before you go over.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 📱 Set up a new TV or box from your phone

A fresh TiviBro asks how to set it up: pair the phone app, then copy everything from another TV or box, restore a backup or add a playlist, all from the phone.

</td>
<td width="50%" valign="top">

### 🎮 A remote that stays put

The phone app's remote is one big pad (hold an arrow to move along a list, hold OK for options) that no longer moves around, with the quick buttons a swipe away.  Each home-screen widget picks its own TV.  On a box, recordings can go to its Movies folder, and a sleeping box wakes to record.

</td>
</tr>
</table>

## New in alpha 278: Android TV, Google TV and Fire TV

<table>
<tr>
<td width="50%" valign="top">

### 📺 The full TiviBro on a box

The guide, catch-up, Movies and Shows, My media, Plex, Jellyfin, Sports, the web editor and the phone app: everything from the LG version, free, on an NVIDIA Shield, an onn or Chromecast with Google TV, a Google TV set or a Fire TV (Android 8 or newer, Fire OS 7 or newer).  A backup from your LG TV restores on it.  It updates itself.

</td>
<td width="50%" valign="top">

### 🔊 The box's own player

Dolby Digital, Atmos, DTS and TrueHD go to your soundbar or receiver as they are, HDR and Dolby Vision play as the TV allows, and the box can switch to the video's frame rate.  Decoder, tunneled playback and buffer settings are under Settings > Playback.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🖼️ Multiview with four live videos

Every box is real video on a box, and OK moves the sound to another box without tuning again.  Recording and live pause go to the box's storage, a USB drive or an SD card, no rooting needed.

</td>
<td width="50%" valign="top">

### 🎙️ Made for its remote

The microphone button searches, Guide and DVR buttons open those screens, and remotes without colour buttons (Fire TV, Shield) get every colour action on Hold OK and the menu button.  Install: type `tivibro.app/tv` into Downloader.

</td>
</tr>
</table>

## New in alpha 259

<table>
<tr>
<td width="50%" valign="top">

### 🪼 Jellyfin, built in

Your Jellyfin server in its own tab, laid out like the Plex tab: Home with Continue watching and Next up, each library with its own tabs, Search, movie and show pages, the server's own quality list and subtitles, and watched marks and progress kept on the server.  Find it on your network or type its address, then sign in with Quick Connect.  Several servers side by side, and in the phone app too.  [How to set it up](docs/USER-GUIDE.md#jellyfin)

</td>
<td width="50%" valign="top">

### 🗄️ Servers and storage, in one place

A new tile on the Settings home where you add everything TiviBro reads from outside your playlist: Plex, Jellyfin, a media server, a Windows or network share, WebDAV, Dropbox and Google Drive, as big cards.  Every server and library you've added is listed there.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🎛️ Quick buttons on the phone's remote

Dialogue boost, audio track, subtitles, audio sync, rewind, record, Multiview and the sleep timer, each showing what it's set to, one tap from the phone app's Remote, with nothing popping up over the picture.  Plus Guide, On now and Sports tiles.

</td>
<td width="50%" valign="top">

### 📄 An M3U playlist as a file

No address or login to type: pick an .m3u file in the web editor or the phone app, and the TV keeps it and reads its channels from it ([discussion #246](https://github.com/ohmybahgosh/TiviBro/discussions/246)).

</td>
</tr>
</table>

<details>
<summary><b>Earlier highlights: USB headphones and speakers (239), DTS and TrueHD on the TV (237), Formula 1 and cricket sides (235), the OLED screensaver and cricket (234), Plex (229), dialogue boost (221), skip intro (208) and Sports (189)</b></summary>
<br>

**🎧 Alpha 239: USB headphones and speakers, a first on LG TVs.**  On a rooted TV, **Settings > Audio and subtitles > USB sound output** turns on LG's own USB sound output: plug in USB headphones, a headset or a USB speaker and the TV plays through it, with the volume buttons, mute and lip sync working.  [Release notes](https://github.com/ohmybahgosh/TiviBro/releases/tag/v0.6.0-alpha.239)

**🔊 Alpha 237: DTS and Dolby TrueHD decoded on the TV.**  On a rooted TV, TiviBro puts back the decoders LG left out with [DTS Restore Plus](https://github.com/josippapez/dts_restore_plus) by josippapez, so DTS-HD MA and TrueHD play at full quality, with no second app.  My media plays older video files too.  [Release notes](https://github.com/ohmybahgosh/TiviBro/releases/tag/v0.6.0-alpha.237)

**🏎️ Alpha 235: Formula 1 weekends, and your cricket sides.**  Formula 1 in Sports by session, with the first three once each has run and the drivers' championship; follow Formula 1 and the sessions you pick go to My teams.  Follow your cricket side like any team.  The screensaver can turn the screen off instead, and ClearKey channels play when their stream names Widevine.  [Release notes](https://github.com/ohmybahgosh/TiviBro/releases/tag/v0.6.0-alpha.235)

**🌙 Alpha 234: a screensaver made for OLED TVs, and cricket.**  After a while with no button pressed, or over a paused video, the screen goes almost black with a slow, dim clock, dark drifting colours, a picture from your Plex, your teams' games or the TiviBro V bouncing from wall to wall.  Cricket in Sports, age ratings next to a title's year, the channels before and after while you zap, subtitles without [sound notes] and every movie and show category on or off.  [Release notes](https://github.com/ohmybahgosh/TiviBro/releases/tag/v0.6.0-alpha.234)

**🍿 Alpha 229: Plex, built in.**  Sign in with a code at plex.tv/link and your Plex server gets its own tab: Continue watching, your Watchlist and your Plex home rows, each library with Recommended, Collections and Categories, and title pages with the cast, seasons, extras and More like this.  Files the TV can play play as they are, Dolby Vision included; the rest the server converts.  While watching: Plex's quality list, subtitle search, Skip intro and Up next.  A row of the titles your Plex has that are on yesterday's streaming Top 10s.  The phone app has a Plex tab laid out the same way.  [How to set it up](docs/USER-GUIDE.md#plex) · [Release notes](https://github.com/ohmybahgosh/TiviBro/releases/tag/v0.6.0-alpha.229)

**🗣️ Alpha 221: Dialogue boost and night mode, free.**  Dialogue boost lifts voices over music and effects, Low or High, and night mode brings loud scenes down and quiet talk up for watching with the volume low.  On live channels, movies and shows, through the TV's speakers or a soundbar.  Plex keeps this for Plex Pass.  [How to turn it on](docs/USER-GUIDE.md#dialogue-boost-and-night-mode) · [Release notes](https://github.com/ohmybahgosh/TiviBro/releases/tag/v0.6.0-alpha.221)

**⏭️ Alpha 208: Skip intro and credits, free.**  Skip intro, Skip recap and Skip credits on your movies and episodes, as a button or automatically.  Times come from the file's own chapters, or from [TheIntroDB](https://theintrodb.org) and [IntroDB](https://introdb.app), two free community databases.  Skip credits brings up Up next, counting down to the next episode.  [Release notes](https://github.com/ohmybahgosh/TiviBro/releases/tag/v0.6.0-alpha.208)

**🏈 Alpha 189: Sports.**  Today's games with live scores and logos, your teams first, each tied to the channel of yours that has it.  A page for every game with the box score, leaders and standings, and your teams' live scores in the corner while you watch something else.  [Release notes](https://github.com/ohmybahgosh/TiviBro/releases/tag/v0.6.0-alpha.189)

**Also lately:** the remote's Guide button can open TiviBro's guide on a rooted TV (236); four more languages (🇸🇦 Arabic, right to left, 🇮🇳 Hindi, 🇭🇷 Croatian, 🇺🇦 Ukrainian); settings put back after an install cleared them; posters, details, trailers and skip times without a TMDB token, from TheTVDB; a free DVR and live pause to a PC or NAS share on any TV; My media from Windows shares (SMB 2 and 3); Up next full screen; subtitles from a USB drive, the phone or OpenSubtitles; logos from Worldwide TV Logos; Multiview; a player timeline; much better Stalker portals; watched at 90%; going back to an earlier version from Settings; sixteen themes; signed updates.

Every change is in the [changelog](CHANGELOG.md).

</details>

## Free here, paid elsewhere

Everything in TiviBro is free, including the things other players and media servers sell as an upgrade.

| Feature | In TiviBro | Elsewhere |
|---|---|---|
| ⏺️ **DVR: record from the guide** | ✅ Free, to a USB drive or to a PC or NAS share on any TV | TiviMate Premium, Plex Pass |
| 🔁 **Record every episode, and repeating recordings** | ✅ Free: any channel, new episodes only, keep the last few | TiviMate Premium, Plex Pass |
| ⏸️ **Pause and rewind live TV** | ✅ Free, on every channel | TiviMate: catch-up channels only, Premium |
| ⏭️ **Skip intro, recap and credits** | ✅ Free, as a button or automatic | Plex Pass |
| 🗣️ **Dialogue boost and night mode** | ✅ Free, on channels, movies and shows | Plex Pass |
| 📺📺 **Multiview** | ✅ Free, two channels at once | TiviMate Premium |
| 📚 **Multiple playlists** | ✅ Free, as many as you like | TiviMate Premium |
| ⏪ **Catch-up** | ✅ Free | TiviMate Premium |
| ⭐ **Favorites, your own groups, sorting and renaming** | ✅ Free, from the TV, your phone or a computer | TiviMate Premium |
| ⏰ **Reminders and parental controls** | ✅ Free | TiviMate Premium |
| 🔐 **Backups and restore** | ✅ Free, one locked file | TiviMate Premium |
| 🎬 **Movie and show details, Up next, Trakt** | ✅ Free, with no token needed | Usually a media server |

<sub>As listed on TiviMate's and Plex's own sites, November 2026.  No account, no ads, nothing locked.</sub>

<details>
<summary><b>TiviBro and TiviMate, side by side</b></summary>
<br>

TiviMate set the bar for IPTV on a TV, and TiviBro follows its layout on purpose.  This is what TiviBro adds.

| | TiviBro | TiviMate |
|---|---|---|
| Runs on LG webOS TVs | ✅ | ❌ Android TV and Fire TV only |
| Runs on Android TV, Google TV and Fire TV | ✅ Free | ✅ Premium for most features |
| Price | Free, every feature | Free version, Premium paid |
| Catch-up, multiple playlists, backups | ✅ Free | Premium |
| Open source | ✅ MIT | ❌ |
| Sports and PPV events read from channel names | ✅ | ❌ |
| Live scores, game pages and your teams' scores while you watch | ✅ | ❌ |
| Edit your playlist from a computer, with autosaved drafts | ✅ | ❌ On the TV only |
| Switches to another version of a dead channel by itself | ✅ | ❌ |
| Preloaded name clean-up rules | ✅ About 250 country codes, tags, symbols | Your own prefix and suffix lists |
| Hide channels with nothing on | ✅ | ❌ |
| Follow your teams: their games from every channel in one group | ✅ | ❌ |
| Pick your city for every local channel group at once | ✅ | ❌ One group at a time |
| Keep East or West feeds in one step | ✅ | ❌ |
| Guided set-up built from your playlist | ✅ Countries, feeds, city, events, logos, look | ❌ |
| Set up by scanning a QR code with your phone | ✅ From the first screen | ❌ Type it with the remote |
| Fills in missing channel logos | ✅ Two open logo libraries, two styles | ❌ |
| Recording | ✅ Free, to a USB drive (rooted TVs) or a PC or NAS share (any TV) | ✅ Premium |
| Record every episode, custom and repeating recordings | ✅ Free | ✅ Premium |
| Multiview | ✅ Free: two on an LG TV, up to four on an Android TV or Fire TV box | ✅ Premium |
| Pause and rewind any live channel, not only catch-up | ✅ With a timeline and a rewind buffer | ❌ |
| Link a channel's other copies yourself | ✅ | ❌ |

<sub>TiviMate column from its own site and public guides, October 2026.  TiviMate is a great app; this is what TiviBro adds.</sub>

</details>

## See it in action

<p align="center"><a href="docs/media/guide.mp4"><img src="docs/media/guide.gif" width="100%" alt="The TiviBro guide, preview and fullscreen"></a></p>
<p align="center"><sub>The guide is home: browse, preview in the window, OK again for fullscreen.  <a href="docs/media/guide.mp4">Full-quality MP4</a>.  All recordings use a made-up demo provider; the pill in the corner shows the button pressed.</sub></p>

<table>
<tr>
<td width="50%" valign="top">
<a href="docs/media/themes.mp4"><img src="docs/media/themes.gif" width="100%" alt="The guide in one theme after another"></a>
<b>44 themes, live.</b>  Tokyo Night, Dracula, Nord, Catppuccin, the light Paper and Daylight, a green-phosphor Terminal and more, or your own mix.  Settings > Appearance opens on them.
</td>
<td width="50%" valign="top">
<a href="docs/media/sports.mp4"><img src="docs/media/sports.gif" width="100%" alt="Sports: live games, a game's page and the field"></a>
<b>Sports, drawn live.</b>  Every game on now with the channels of yours that show it, a page for each game, and the field (or rink, court, diamond and pitch) while you watch.  Teams here are made up.
</td>
</tr>
<tr>
<td valign="top">
<a href="docs/media/welcome.mp4"><img src="docs/media/welcome.gif" width="100%" alt="The set-up tour"></a>
<b>A tour that tidies up.</b>  On a new playlist: keep the countries you watch, clean the names, pick East or West and your city, sports, logos and the guide, step by step.
</td>
<td valign="top">
<a href="docs/media/movies.mp4"><img src="docs/media/movies.gif" width="100%" alt="The Movies home"></a>
<b>Movies and shows like a streaming app.</b>  The hero over its backdrop, shelves you arrange, and More for play, My list and watched.
</td>
</tr>
<tr>
<td valign="top">
<a href="docs/media/multiview.mp4"><img src="docs/media/multiview.gif" width="100%" alt="Multiview with four channels"></a>
<b>Multiview.</b>  Up to four channels at once, the sound following the box you're on.
</td>
<td valign="top">
<a href="docs/media/firstrun.mp4"><img src="docs/media/firstrun.gif" width="100%" alt="A brand-new TV's first screen"></a>
<b>Set up from your phone.</b>  A brand-new TV shows a code: scan it, paste your login there, or restore a backup.
</td>
</tr>
</table>

<table>
<tr>
<td width="50%" valign="top">
<a href="docs/media/zap.mp4"><img src="docs/media/zap.gif" width="100%" alt="Changing channels and the quick menu"></a>
<b>Zap like cable TV.</b>  ▲ ▼ or CH +/− to change channel, Yellow for the last one, Green for the guide over the video.  OK opens the quick menu, with the buttons you choose.
</td>
<td width="50%" valign="top">
<a href="docs/media/catchup.mp4"><img src="docs/media/catchup.gif" width="100%" alt="Replaying a programme with catch-up"></a>
<b>Catch-up.</b>  ⏪ in the guide travels back in time, and programmes marked ↺ replay from the start.  Hold OK on any programme for more.
</td>
</tr>
<tr>
<td valign="top">
<a href="docs/media/groups.mp4"><img src="docs/media/groups.gif" width="100%" alt="Groups and the menu"></a>
<b>Groups beside the guide.</b>  Favorites and your own groups first, then your provider's.  ◀ once more opens the menu.
</td>
<td valign="top">
<a href="docs/media/vod.mp4"><img src="docs/media/vod.gif" width="100%" alt="Movies and shows"></a>
<b>Movies and shows.</b>  Posters, seasons and episodes, resume, a Languages row for huge libraries, MKV subtitles and a ✓ on what you finished.
</td>
</tr>
<tr>
<td valign="top">
<a href="docs/media/search.mp4"><img src="docs/media/search.gif" width="100%" alt="Search"></a>
<b>Search everything.</b>  Channels, programmes now, later and on catch-up, movies and shows, as you type.  Yellow adds the search to your watchlist.
</td>
<td valign="top">
<a href="docs/media/settings.mp4"><img src="docs/media/settings.gif" width="100%" alt="Settings and appearance"></a>
<b>Make it yours.</b>  44 themes or your own mix of accents and backgrounds, larger text, a focus outline for across the room, all live.
</td>
</tr>
<tr>
<td valign="top">
<a href="docs/media/versions.mp4"><img src="docs/media/versions.gif" width="100%" alt="Other versions of a channel"></a>
<b>Never stuck on a dead channel.</b>  Other versions switches between FHD, HD and SD copies, and TiviBro moves to the next one by itself when one stops.
</td>
<td valign="top">
<a href="docs/media/channels.mp4"><img src="docs/media/channels.gif" width="100%" alt="The Channels screen and channel options"></a>
<b>The classic channel list.</b>  TiviMate's Channels layout.  Hold OK on a channel to favorite, copy, rename, match a guide, block or hide it.
</td>
</tr>
<tr>
<td valign="top">
<a href="docs/media/reminders.mp4"><img src="docs/media/reminders.gif" width="100%" alt="Reminders"></a>
<b>Reminders and a watchlist.</b>  OK on a programme later tonight; add "Yankees" or "Bluey" to the watchlist once and TiviBro reminds you whenever one is on.
</td>
<td valign="top">
<a href="docs/media/live-edit.mp4"><img src="docs/media/live-edit.gif" width="100%" alt="Hiding groups in the editor while the TV follows"></a>
<b>The web editor.</b>  Switching off the UK, FR and DE groups on a computer, then sending: the TV's group list follows by itself.
</td>
</tr>
</table>

## A closer look

<details>
<summary><b>📱 Set it up from your phone</b></summary>
<br>

No typing logins with a remote.  The first screen shows a QR code: scan it with your phone's camera and TiviBro's editor opens there, already signed in.  Paste your login (or the provider's whole get.php link under **Full link**), or restore a backup, and the TV loads your channels on its own and walks you through tidying them up.

<p align="center">
  <a href="https://tivibro.app/view/#tv-first-run"><img src="docs/screenshots/tv-first-run.png" width="58%" alt="The first screen with its QR code"></a>
  <a href="https://tivibro.app/view/#editor-phone-welcome"><img src="docs/screenshots/editor-phone-welcome.png" width="19%" alt="The editor on a phone, right after scanning"></a>
  <a href="https://tivibro.app/view/#editor-phone-add"><img src="docs/screenshots/editor-phone-add.png" width="19%" alt="Typing the login on the phone"></a>
</p>

</details>

<details>
<summary><b>🧭 A set-up tour built from your own playlist</b></summary>
<br>

Right after you connect, TiviBro shows what your list holds and walks you through it: the countries to keep, clean names ("USA | FHD ⚽" becomes a plain name), East or West, your city's local stations, sports and pay-per-view, the clutter, logos and colours.  It only asks about what your playlist has, keeps a running count, and changes nothing until **Apply**.  Or scan the code and finish on your phone.  [More](docs/USER-GUIDE.md#the-set-up-tour)

<p align="center"><a href="https://tivibro.app/view/#tv-tour-welcome"><img src="docs/screenshots/tv-tour-welcome.png" width="70%" alt="The set-up tour"></a></p>

</details>

<details>
<summary><b>🍿 Plex</b></summary>
<br>

Sign in with a code at plex.tv/link in **Settings > Plex**, and your Plex server gets its own tab, laid out like Plex's TV app: Home with Continue watching, your Watchlist and your Plex home rows, a Top 10 tab, and each library with Recommended, Library, Collections, Categories and Playlists, sorting, filters and search.

- **Title pages** with backdrop and logo, badges and scores, cast and crew, seasons, extras, collections and More like this.  A movie's trailer can play behind its page (▲ watches it full screen), and a show's theme music plays quietly.
- **Plays at full quality.**  A file the TV can play plays as it is, Dolby Vision included; the server converts the rest, within the quality you set for home and away.  A title from a server away from home starts on a cushion so it doesn't stutter, and one that keeps stopping to load offers a lower quality.
- **While watching:** versions, audio and subtitle tracks, Plex's subtitle search, Skip intro and credits from Plex's markers, seek previews, chapters, Up next and Still watching?
- **Shuffle and Play all** for shows, seasons, collections and playlists, **Hide spoilers** for unwatched episodes, and watched marks and new titles that keep up with your other Plex apps.
- **Streaming Top 10s**: the titles your Plex has that are on yesterday's Top 10s, with "#3 on Netflix" under each.
- **The phone app's Plex tab** mirrors the TV's, with title pages and Play on TV.

[How to set it up](docs/USER-GUIDE.md#plex)

</details>

<details>
<summary><b>🏈 Sports and My teams</b></summary>
<br>

**Sports**, in the menu, lists today's games with live scores and team logos (from ESPN): your teams first, then everything live, then a row per league, from the NFL and college football to the NBA, NHL, MLB, soccer and Formula 1.  Each game shows the channel of yours that has it.  OK opens a game's page with the box score, each team's leaders, every channel that has it and the standings.  While you watch something else, your teams' live scores sit in the top corner, and a close finish asks whether to switch.  **Hide scores** keeps a game you'll watch later spoiler-free.

**My teams**: follow your NFL, NBA, NHL, MLB, WNBA and MLS teams, college football and men's college basketball, and the **My teams** group near the top of the guide gathers their games from league passes, event channels, your local station and the team's own channel, on now first.

<p align="center"><a href="https://tivibro.app/view/#tv-sports"><img src="docs/screenshots/tv-sports.png" width="49%" alt="Sports: your teams first, then a row per league"></a> <a href="https://tivibro.app/view/#tv-sports-game"><img src="docs/screenshots/tv-sports-game.png" width="49%" alt="A game's page: leaders, channels and standings"></a></p>
<p align="center"><a href="https://tivibro.app/view/#tv-sports-final"><img src="docs/screenshots/tv-sports-final.png" width="49%" alt="A final: the winner marked, the loser greyed"></a> <a href="https://tivibro.app/view/#tv-sports-corner"><img src="docs/screenshots/tv-sports-corner.png" width="49%" alt="Your teams' live score in the corner while another channel plays"></a></p>
<p align="center"><a href="https://tivibro.app/view/#tv-teams-guide"><img src="docs/screenshots/tv-teams-guide.png" width="70%" alt="My teams in the guide"></a></p>

</details>

<details>
<summary><b>📂 My media</b></summary>
<br>

Your own movies and TV shows next to your playlist: from a home media server (DLNA / UPnP), a Windows or network share (SMB 2 and 3: a PC, Mac, NAS or router), a WebDAV cloud, Google Drive or a Dropbox folder.  Continue watching, Favorites, Movies and TV shows shelves, seasons and episodes, Up next, Skip intro and credits, and posters and details in your language from TheTVDB with nothing to set up, or from TMDB with your own free token.  Browse it in the phone app too, and tap **Play on TV**.  Thanks to [moritzm784](https://github.com/moritzm784) for building it.

<p align="center"><a href="https://tivibro.app/view/#tv-my-media"><img src="docs/screenshots/tv-my-media.png" width="49%" alt="My media"></a> <a href="https://tivibro.app/view/#tv-my-media-all"><img src="docs/screenshots/tv-my-media-all.png" width="49%" alt="My media: All movies"></a></p>

</details>

<details>
<summary><b>⏺️ Recording, live pause and rewind</b></summary>
<br>

Record from the guide to a USB drive on a rooted TV, or to a Windows, Samba or WebDAV share on any TV, with a **Recordings** screen (posters, resume, delete several at once).  **Record every episode** of a show (any channel, new ones only, keep the last few) or a **custom recording** at a time you choose, once or on chosen days.  **Pause any live channel** and carry on from there, even without catch-up, and the optional **rewind buffer** lets ◀ go back to something you just missed.  ▲ puts a dot on the timeline to watch from anywhere you have.  Without a drive or share, pause still works for 10 minutes on any TV.  [How it works](docs/USER-GUIDE.md#recording-live-pause-and-rewind)

</details>

<details>
<summary><b>🎬 Movies on now</b></summary>
<br>

TiviBro finds the movies in your guide and gives them a poster, year, runtime, genres and rating, from TheTVDB with nothing to set up or from TMDB with your own token.  **Movies on now** shows them as big posters: on now, starting soon, then a shelf for each genre.  TV series get the same in the guide, and **Info** opens **About this show**.

<p align="center">
  <a href="https://tivibro.app/view/#tv-guide-movie"><img src="docs/screenshots/tv-guide-movie.png" width="49%" alt="A movie in the guide with its TMDB details"></a>
  <a href="https://tivibro.app/view/#tv-guide-series"><img src="docs/screenshots/tv-guide-series.png" width="49%" alt="A series in the guide with its TMDB details"></a>
</p>
<p align="center"><a href="https://tivibro.app/view/#tv-onnow-genre"><img src="docs/screenshots/tv-onnow-genre.png" width="80%" alt="Movies on now, a genre shelf"></a></p>

</details>

<details>
<summary><b>📺📺 Two games at once (Multiview)</b></summary>
<br>

webOS lets an app play one video at a time, which is why no IPTV app for LG TVs could show two channels.  TiviBro plays the channel you hear as normal video and makes the second one itself, on the TV, as smooth live video beside it (up to 30 frames a second).  OK swaps the sound, Blue goes fullscreen.  On any webOS TV, rooted or not.  [How it works](docs/USER-GUIDE.md#multiview-two-channels-side-by-side)

<p align="center"><a href="https://tivibro.app/view/#tv-multiview"><img src="docs/screenshots/tv-multiview.png" width="70%" alt="Multiview: channels side by side"></a></p>

</details>

<details>
<summary><b>🏟️ Pay-per-view and sports passes, readable</b></summary>
<br>

Providers often write the whole event into the channel name ("NCAAB 001 | NORTH FLORIDA @ CHARLESTON SOUTHERN (M) | 12.18 11:00 AM") and leave the guide empty.  TiviBro reads it: a short channel name (**NCAAB 001**), the game in the guide at its real time in your time zone, and **Events by time** listing every upcoming game and fight, soonest first.  Channels that say "Off Air" stay out of the way until something is on.  Tested on 1,250 real event channels.

<p align="center"><a href="https://tivibro.app/view/#tv-events-guide"><img src="docs/screenshots/tv-events-guide.png" width="70%" alt="Event channels in the guide"></a></p>

</details>

<details>
<summary><b>🖼️ Logos for channels that have none</b></summary>
<br>

The logo library matches your channels to [Worldwide TV Logos](https://worldwide-tv-logos.github.io/database/), [tv-logos](https://github.com/tv-logo/tv-logos) and [iptv-org](https://github.com/iptv-org/database) by guide id, name, country and call sign.  Fill in only what's missing, or use it for every channel: cleaned-up logos in white for dark screens, one matching style, or each channel's own.  TiviBro hosts no images.  [More](docs/USER-GUIDE.md#channel-logos)

<p align="center"><a href="https://tivibro.app/view/#tv-tour-logos"><img src="docs/screenshots/tv-tour-logos.png" width="70%" alt="Channel logos from the logo library"></a></p>

</details>

<details>
<summary><b>🖥️ The web editor</b></summary>
<br>

Open **Edit on phone** in the TV's side menu: it shows a QR code, an address and a password; open it in any browser on your network.  Changes are drafts until you press **Send to TV**, and the TV picks them up in seconds.

- **Drafts, undo and restore points**, autosaved in the browser and on the TV within seconds, with a version history.
- **Copy or move channels into any group**, with each group's own sort order.
- **Smart clean-up**: keep the countries you watch, your city's local stations in every local group at once, East or West feeds, no duplicates, no divider groups.
- **Name rules** for about 250 country codes, quality tags, symbols and emoji, plus your own lists.
- **Smart match** finds the right guide for channels showing "No guide information", and **public guide fill-in** covers the rest.
- **Reminders, backups, My media sources** and **Report a problem**, all on one page each.
- **Works on your phone**, and **logins never leave the TV**: the editor only sees server names.

<p align="center">
  <a href="https://tivibro.app/view/#editor-overview"><img src="docs/screenshots/editor-overview.png" width="49%" alt="Editor overview"></a>
  <a href="https://tivibro.app/view/#editor-copy-move"><img src="docs/screenshots/editor-copy-move.png" width="49%" alt="Copy or move channels"></a>
  <a href="https://tivibro.app/view/#editor-smart-match"><img src="docs/screenshots/editor-smart-match.png" width="49%" alt="Smart match"></a>
  <a href="https://tivibro.app/view/#editor-smart-cleanup"><img src="docs/screenshots/editor-smart-cleanup.png" width="49%" alt="Smart clean-up"></a>
</p>

</details>

<details>
<summary><b>🔐 Backups: new TV, everything back in a minute</b></summary>
<br>

A backup holds every playlist with its login, your groups, favorites, names, guide matches and settings, locked with your passphrase (AES-256-GCM) before it leaves the TV.  On a brand-new install, choose **Set up or restore from a computer** on the very first screen.

<p align="center"><a href="docs/media/restore.mp4"><img src="docs/media/restore.gif" width="100%" alt="Restoring a locked backup onto a brand-new TV"></a></p>

</details>

<details>
<summary><b>⚙️ And the rest</b></summary>
<br>

- **Stalker portals, Tvheadend servers and DASH**, next to Xtream Codes and M3U, including ClearKey and Widevine from `#KODIPROP` lines.  **DNS** in Settings finds a provider the TV's own DNS can't.
- **Sound the TV can't play:** LG TVs from 2020 to 2022 can't play DTS, and none plays Dolby TrueHD.  TiviBro picks another track or converts the sound to Dolby Digital while you watch.
- **A buffer that learns** each provider: channels start in under a second where streams are steady, with a bigger cushion where they run dry.
- **Streams that don't quit:** reconnects with backoff, waits out Wi-Fi drops, and resumes movies and catch-up where they dropped.
- **Aspect** per channel, movie and episode, and **subtitle timing** for a copy at another frame rate.
- **Settings that keep playing** in the corner, with **Search settings** (Yellow) to find any setting by a word.
- **Opens straight onto a channel** from launchers, scripts and Home Assistant: [docs/LAUNCH-API.md](docs/LAUNCH-API.md).
- **A warning before your subscription ends**, three days ahead.

</details>

## Gallery

<sub>Click any screenshot to open it full size.</sub>

<details>
<summary><b>The set-up tour</b></summary>
<p align="center">
  <a href="https://tivibro.app/view/#tv-tour-welcome"><img src="docs/screenshots/tv-tour-welcome.png" width="32%" alt="What your playlist has"></a>
  <a href="https://tivibro.app/view/#tv-tour-countries"><img src="docs/screenshots/tv-tour-countries.png" width="32%" alt="Countries"></a>
  <a href="https://tivibro.app/view/#tv-tour-names"><img src="docs/screenshots/tv-tour-names.png" width="32%" alt="Channel names"></a>
  <a href="https://tivibro.app/view/#tv-tour-feeds"><img src="docs/screenshots/tv-tour-feeds.png" width="32%" alt="East or West"></a>
  <a href="https://tivibro.app/view/#tv-tour-locals"><img src="docs/screenshots/tv-tour-locals.png" width="32%" alt="Your local channels"></a>
  <a href="https://tivibro.app/view/#tv-tour-events"><img src="docs/screenshots/tv-tour-events.png" width="32%" alt="Sports and pay-per-view"></a>
  <a href="https://tivibro.app/view/#tv-tour-clutter"><img src="docs/screenshots/tv-tour-clutter.png" width="32%" alt="Clear the clutter"></a>
  <a href="https://tivibro.app/view/#tv-tour-logos"><img src="docs/screenshots/tv-tour-logos.png" width="32%" alt="Channel logos"></a>
  <a href="https://tivibro.app/view/#tv-tour-look"><img src="docs/screenshots/tv-tour-look.png" width="32%" alt="Make it yours"></a>
  <a href="https://tivibro.app/view/#tv-tour-done"><img src="docs/screenshots/tv-tour-done.png" width="32%" alt="All set"></a>
  <a href="https://tivibro.app/view/#tv-tour-phone"><img src="docs/screenshots/tv-tour-phone.png" width="32%" alt="Scan to set up on your phone"></a>
</p>
</details>

<details>
<summary><b>Guide and live TV</b></summary>
<p align="center">
  <a href="https://tivibro.app/view/#tv-guide"><img src="docs/screenshots/tv-guide.png" width="32%" alt="Guide"></a>
  <a href="https://tivibro.app/view/#tv-guide-preview"><img src="docs/screenshots/tv-guide-preview.png" width="32%" alt="Preview in the window"></a>
  <a href="https://tivibro.app/view/#tv-groups"><img src="docs/screenshots/tv-groups.png" width="32%" alt="Groups beside the guide"></a>
  <a href="https://tivibro.app/view/#tv-fullscreen"><img src="docs/screenshots/tv-fullscreen.png" width="32%" alt="Fullscreen with the info bar"></a>
  <a href="https://tivibro.app/view/#tv-quick-menu"><img src="docs/screenshots/tv-quick-menu.png" width="32%" alt="Quick menu"></a>
  <a href="https://tivibro.app/view/#tv-mini-guide"><img src="docs/screenshots/tv-mini-guide.png" width="32%" alt="Guide over the video"></a>
  <a href="https://tivibro.app/view/#tv-channels"><img src="docs/screenshots/tv-channels.png" width="32%" alt="The Channels screen"></a>
  <a href="https://tivibro.app/view/#tv-channel-options"><img src="docs/screenshots/tv-channel-options.png" width="32%" alt="Channel options"></a>
  <a href="https://tivibro.app/view/#tv-info"><img src="docs/screenshots/tv-info.png" width="32%" alt="Programme info"></a>
  <a href="https://tivibro.app/view/#tv-options"><img src="docs/screenshots/tv-options.png" width="32%" alt="Options"></a>
  <a href="https://tivibro.app/view/#tv-stream-info"><img src="docs/screenshots/tv-stream-info.png" width="32%" alt="Stream info"></a>
  <a href="https://tivibro.app/view/#tv-sleep"><img src="docs/screenshots/tv-sleep.png" width="32%" alt="Sleep timer"></a>
  <a href="https://tivibro.app/view/#tv-aspect"><img src="docs/screenshots/tv-aspect.png" width="32%" alt="Aspect"></a>
</p>
</details>

<details>
<summary><b>Event channels, other versions, reminders and parental controls</b></summary>
<p align="center">
  <a href="https://tivibro.app/view/#tv-events-guide"><img src="docs/screenshots/tv-events-guide.png" width="32%" alt="Event channels in the guide"></a>
  <a href="https://tivibro.app/view/#tv-events-list"><img src="docs/screenshots/tv-events-list.png" width="32%" alt="Events by time"></a>
  <a href="https://tivibro.app/view/#tv-set-events"><img src="docs/screenshots/tv-set-events.png" width="32%" alt="Event channels settings"></a>
  <a href="https://tivibro.app/view/#tv-versions"><img src="docs/screenshots/tv-versions.png" width="32%" alt="Other versions of a channel"></a>
  <a href="https://tivibro.app/view/#tv-quick-versions"><img src="docs/screenshots/tv-quick-versions.png" width="32%" alt="Other versions in the quick menu"></a>
  <a href="https://tivibro.app/view/#tv-failover"><img src="docs/screenshots/tv-failover.png" width="32%" alt="Switched to another version by itself"></a>
  <a href="https://tivibro.app/view/#tv-reminder-set"><img src="docs/screenshots/tv-reminder-set.png" width="32%" alt="A reminder set"></a>
  <a href="https://tivibro.app/view/#tv-reminder"><img src="docs/screenshots/tv-reminder.png" width="32%" alt="The reminder when it starts"></a>
  <a href="https://tivibro.app/view/#tv-pin"><img src="docs/screenshots/tv-pin.png" width="32%" alt="A blocked channel asks for the PIN"></a>
</p>
</details>

<details>
<summary><b>Catch-up and search</b></summary>
<p align="center">
  <a href="https://tivibro.app/view/#tv-catchup-guide"><img src="docs/screenshots/tv-catchup-guide.png" width="32%" alt="Past programmes in the guide"></a>
  <a href="https://tivibro.app/view/#tv-hold-menu"><img src="docs/screenshots/tv-hold-menu.png" width="32%" alt="Programme options"></a>
  <a href="https://tivibro.app/view/#tv-catchup-play"><img src="docs/screenshots/tv-catchup-play.png" width="32%" alt="Catch-up playing"></a>
  <a href="https://tivibro.app/view/#tv-search"><img src="docs/screenshots/tv-search.png" width="32%" alt="Search"></a>
  <a href="https://tivibro.app/view/#tv-menu"><img src="docs/screenshots/tv-menu.png" width="32%" alt="Menu"></a>
</p>
</details>

<details>
<summary><b>Movies, shows and settings</b></summary>
<p align="center">
  <a href="https://tivibro.app/view/#tv-movies"><img src="docs/screenshots/tv-movies.png" width="32%" alt="Movies"></a>
  <a href="https://tivibro.app/view/#tv-episodes"><img src="docs/screenshots/tv-episodes.png" width="32%" alt="Episodes"></a>
  <a href="https://tivibro.app/view/#tv-onnow-genre"><img src="docs/screenshots/tv-onnow-genre.png" width="32%" alt="Movies on now, by genre"></a>
  <a href="https://tivibro.app/view/#tv-settings"><img src="docs/screenshots/tv-settings.png" width="32%" alt="Settings"></a>
  <a href="https://tivibro.app/view/#tv-settings-look"><img src="docs/screenshots/tv-settings-look.png" width="32%" alt="Appearance"></a>
  <a href="https://tivibro.app/view/#tv-first-run"><img src="docs/screenshots/tv-first-run.png" width="32%" alt="First start"></a>
  <a href="https://tivibro.app/view/#tv-first-run-remote"><img src="docs/screenshots/tv-first-run-remote.png" width="32%" alt="Set up from a computer"></a>
</p>
</details>

<details>
<summary><b>Every Settings section</b></summary>
<p align="center">
  <a href="https://tivibro.app/view/#tv-set-playlists"><img src="docs/screenshots/tv-set-playlists.png" width="32%" alt="Playlists"></a>
  <a href="https://tivibro.app/view/#tv-set-guide"><img src="docs/screenshots/tv-set-guide.png" width="32%" alt="Guide: how your guide is built"></a>
  <a href="https://tivibro.app/view/#tv-set-groups"><img src="docs/screenshots/tv-set-groups.png" width="32%" alt="Channels and groups"></a>
  <a href="https://tivibro.app/view/#tv-set-names"><img src="docs/screenshots/tv-set-names.png" width="32%" alt="Channel and group names"></a>
  <a href="https://tivibro.app/view/#tv-set-reminders"><img src="docs/screenshots/tv-set-reminders.png" width="32%" alt="Reminders and watchlist, with Coming up"></a>
  <a href="https://tivibro.app/view/#tv-set-playback"><img src="docs/screenshots/tv-set-playback.png" width="32%" alt="Playback"></a>
  <a href="https://tivibro.app/view/#tv-set-audio"><img src="docs/screenshots/tv-set-audio.png" width="32%" alt="Audio and subtitles"></a>
  <a href="https://tivibro.app/view/#tv-set-recording"><img src="docs/screenshots/tv-set-recording.png" width="32%" alt="Recording and live pause"></a>
  <a href="https://tivibro.app/view/#tv-set-keys"><img src="docs/screenshots/tv-set-keys.png" width="32%" alt="API keys"></a>
  <a href="https://tivibro.app/view/#tv-set-my-media"><img src="docs/screenshots/tv-set-my-media.png" width="32%" alt="My media"></a>
  <a href="https://tivibro.app/view/#tv-set-remote"><img src="docs/screenshots/tv-set-remote.png" width="32%" alt="Remote and buttons"></a>
  <a href="https://tivibro.app/view/#tv-set-look"><img src="docs/screenshots/tv-set-look.png" width="32%" alt="Appearance"></a>
  <a href="https://tivibro.app/view/#tv-settings-parental"><img src="docs/screenshots/tv-settings-parental.png" width="32%" alt="Parental controls"></a>
  <a href="https://tivibro.app/view/#tv-set-backups"><img src="docs/screenshots/tv-set-backups.png" width="32%" alt="Backups and restore points"></a>
  <a href="https://tivibro.app/view/#tv-set-editor-on"><img src="docs/screenshots/tv-set-editor-on.png" width="32%" alt="Phone app and web editor"></a>
  <a href="https://tivibro.app/view/#tv-set-updates"><img src="docs/screenshots/tv-set-updates.png" width="32%" alt="System"></a>
  <a href="https://tivibro.app/view/#tv-set-diag-test"><img src="docs/screenshots/tv-set-diag-test.png" width="32%" alt="Connection test"></a>
  <a href="https://tivibro.app/view/#tv-set-caps"><img src="docs/screenshots/tv-set-caps.png" width="32%" alt="What this TV can play"></a>
</p>
</details>

<details>
<summary><b>Web editor</b></summary>
<p align="center">
  <a href="https://tivibro.app/view/#editor-overview"><img src="docs/screenshots/editor-overview.png" width="49%" alt="Overview"></a>
  <a href="https://tivibro.app/view/#editor-steps"><img src="docs/screenshots/editor-steps.png" width="49%" alt="Clean up your guide in five steps"></a>
  <a href="https://tivibro.app/view/#editor-groups"><img src="docs/screenshots/editor-groups.png" width="49%" alt="Channels and groups"></a>
  <a href="https://tivibro.app/view/#editor-copy-move"><img src="docs/screenshots/editor-copy-move.png" width="49%" alt="Copy or move"></a>
  <a href="https://tivibro.app/view/#editor-names"><img src="docs/screenshots/editor-names.png" width="49%" alt="Channel and group names"></a>
  <a href="https://tivibro.app/view/#editor-guide"><img src="docs/screenshots/editor-guide.png" width="49%" alt="The Guide page: how your guide is built"></a>
  <a href="https://tivibro.app/view/#editor-guide-ignored"><img src="docs/screenshots/editor-guide-ignored.png" width="49%" alt="Matching, with the Ignored tab"></a>
  <a href="https://tivibro.app/view/#editor-smart-match"><img src="docs/screenshots/editor-smart-match.png" width="49%" alt="Smart match"></a>
  <a href="https://tivibro.app/view/#editor-guide-progress"><img src="docs/screenshots/editor-guide-progress.png" width="49%" alt="Guide download progress"></a>
  <a href="https://tivibro.app/view/#editor-reminders"><img src="docs/screenshots/editor-reminders.png" width="49%" alt="Reminders and watchlist"></a>
  <a href="https://tivibro.app/view/#editor-smart-cleanup"><img src="docs/screenshots/editor-smart-cleanup.png" width="49%" alt="Smart clean-up"></a>
  <a href="https://tivibro.app/view/#editor-feeds-local"><img src="docs/screenshots/editor-feeds-local.png" width="49%" alt="East and West feeds, and local channels by city"></a>
  <a href="https://tivibro.app/view/#editor-playlists"><img src="docs/screenshots/editor-playlists.png" width="49%" alt="Playlists"></a>
  <a href="https://tivibro.app/view/#editor-backup"><img src="docs/screenshots/editor-backup.png" width="49%" alt="Backups and restore points"></a>
  <a href="https://tivibro.app/view/#editor-history"><img src="docs/screenshots/editor-history.png" width="49%" alt="Your changes in this editor"></a>
  <a href="https://tivibro.app/view/#editor-help"><img src="docs/screenshots/editor-help.png" width="49%" alt="Help"></a>
</p>
</details>

<details>
<summary><b>The phone app</b></summary>
<p align="center">
  <img src="docs/screenshots/app-my-media.png" width="30%" alt="My media in the phone app">
  <img src="docs/screenshots/app-my-media-movie.png" width="30%" alt="Resume on TV">
</p>
</details>

## Install

> [!WARNING]
> **TiviBro is in alpha, getting ready for its first beta.**  It runs every day on real LG TVs, from a 2019 webOS 4 OLED to webOS 25 sets, and on an NVIDIA Shield and a Fire TV Stick 4K Max.  Expect some rough edges, and keep a backup before updating (**Backups and restore points** in the phone app or the web editor).

| | How | Updates |
|---|---|---|
| 🍺 **Homebrew Channel** (rooted TVs) | Add the repository `https://tivibro.app/repo` | From the Homebrew Channel, or inside TiviBro |
| 💻 **One line over SSH** (rooted TVs) | `curl -fsSL https://tivibro.app/install \| sh` | Run it again |
| 🛠️ **Developer Mode** (any TV) | Build and install from this repository | Install the new build |
| 📺 **Android TV, Google TV, Fire TV** | Type `tivibro.app/tv` into Downloader, or the `tivibro-tv` APK from a [release](https://github.com/ohmybahgosh/TiviBro/releases) | Updates itself |
| 📱 **Phone app** (Android) | [Get it on Google Play](https://play.google.com/store/apps/details?id=app.tivibro.phone), or [download the APK](https://tivibro.app/apk/) | Updates itself |

<details>
<summary><b>🍺 Homebrew Channel</b></summary>
<br>

The easiest way on a rooted TV, with updates from the TV itself.  Compatible with Homebrew Channel 0.8.0 (and 0.7):

1. Open the **Homebrew Channel**, go to **Settings**, and choose **Add repository**.
2. Enter `https://tivibro.app/repo`
3. TiviBro appears in the app list.  Open it and choose **Install**.  New versions show up there as **Update** (and inside TiviBro under **Settings > System**).
4. Open TiviBro and scan the QR code on the first screen with your phone to add your playlist there.

Want every test build as soon as it's out?  Add `https://tivibro.app/testing` instead.  Until the first full release, both give you the newest test build.

> The short addresses always match the files on the `homebrew` branch, so `https://raw.githubusercontent.com/ohmybahgosh/TiviBro/homebrew/repo.json` (and `repo-testing.json`, `install.sh`) keep working too.  Test builds show a plain-number version in the Homebrew Channel, such as `0.5.10005` for 0.6.0 alpha 5: webOS only accepts numbers.  TiviBro itself shows the real name.

</details>

<details>
<summary><b>💻 Rooted TV: one line</b></summary>
<br>

Switch on SSH (or Telnet) in the Homebrew Channel, log in as `root`, and run:

```bash
curl -fsSL https://tivibro.app/install | sh
```

It downloads the newest release (or, until the first full release, the newest test build), checks its SHA-256, installs it and starts TiviBro.  Run it again any time to update; settings are kept.  Options go after `sh -s --`:

```bash
curl -fsSL https://tivibro.app/install | sh -s -- --pre              # newest test version (alpha, beta)
curl -fsSL https://tivibro.app/install | sh -s -- --tag v0.6.0        # a specific release
curl -fsSL https://tivibro.app/install | sh -s -- --ipk /tmp/app.ipk   # an IPK you copied over
```

**Or copy the IPK yourself** from a [release](https://github.com/ohmybahgosh/TiviBro/releases) and install it with the TV's own installer:

```bash
scp -O app.tivibro.tv_0.6.0_all.ipk root@TV_IP:/tmp/tivibro.ipk     # -O: the TV's SSH has no SFTP
ssh root@TV_IP
luna-send-pub -i 'luna://com.webos.appInstallService/dev/install' '{"id":"com.ares.defaultName","ipkUrl":"/tmp/tivibro.ipk","subscribe":true}'
```

Wait for `"state": "installed"`, press <kbd>Ctrl</kbd>+<kbd>C</kbd>, then `rm /tmp/tivibro.ipk`.  To start it from the shell as root: `luna-send -n 1 'luna://com.webos.applicationManager/launch' '{"id":"app.tivibro.tv"}'` (newer TVs refuse this over `luna-send-pub`).  If `scp` fails, pipe the file instead: `cat app.tivibro.tv_0.6.0_all.ipk | ssh root@TV_IP 'cat > /tmp/tivibro.ipk'`.

</details>

<details>
<summary><b>🛠️ Developer Mode</b></summary>
<br>

Put your TV in [Developer Mode](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app), then build and install from this repository:

```bash
npm install                    # installs the webOS CLI (ares-*) locally
npx ares-setup-device          # add your TV (IP, port 9922)
npm run build                  # dist/app.tivibro.tv_<version>_all.ipk
npm run install:tv             # install on the TV
npm run launch
```

</details>

<details>
<summary><b>📺 Android TV, Google TV and Fire TV</b></summary>
<br>

<a id="android-tv-google-tv-and-fire-tv"></a>
TiviBro runs on Android TV and Google TV boxes and TVs (NVIDIA Shield, onn, Chromecast with Google TV, Sony, TCL, Hisense) and on Fire TV sticks, Cubes and TVs: Android 8 or newer, which on Fire TV means Fire OS 7 or 8.  It's the same TiviBro as on an LG TV, plus what a box can do: its own player passes Dolby Digital, Dolby Atmos, DTS and TrueHD on to a receiver, plays HDR and Dolby Vision, and can switch to the video's frame rate; Multiview shows up to four live videos; the remote's microphone searches.  It updates itself.

**Fire TV:**

1. Install **Downloader** (by AFTVnews) from the Amazon Appstore.
2. Settings > My Fire TV > Developer options > **Install unknown apps**: turn it on for Downloader.  (No Developer options?  Settings > My Fire TV > About: press OK on the device name seven times.)
3. In Downloader, type `tivibro.app/tv` and press Go.  Choose **Install** when it's downloaded.

**Android TV and Google TV:** the same with Downloader from Google Play, or any file manager: allow it to install unknown apps (Settings > Apps > Security and restrictions, or Device Preferences > Security), then open `tivibro.app/tv`.  Or from a computer: `adb install tivibro-tv-<version>.apk`.

Then add your playlist with the QR code on the first screen, or restore a backup from your LG TV: a backup made on either works on the other.  The box app on Google Play and the Amazon Appstore comes later.

**This is the first release for boxes, so expect some bugs, and please report them:** Settings > System > **Report a problem**, then **Send a report now** (the box's log goes with it, logins and server names taken out) or **Report with my phone** to add what happened.  On a channel that won't play, hold OK on the error.  You can also open an issue on GitHub and pick Android TV or Fire TV in the form.

</details>

<details>
<summary><b>📱 The phone app</b></summary>
<br>

**TiviBro for Android** turns your phone into a remote and a second screen: arrows, OK, Back, channel and volume, **Turn on** (Wake-on-LAN and LG's Bluetooth wake, as the ThinQ app does), Play on TV from your channel list, Plex, Movies, Shows and My media, recordings, the web editor full screen, home-screen widgets for Sports and the remote, and every TV setting.  It updates itself when a new version is out.

1. [Get it on Google Play](https://play.google.com/store/apps/details?id=app.tivibro.phone), or [download the newest APK](https://tivibro.app/apk/) on your phone and open it to install.
2. On the TV, open **Settings > Phone app and web editor** and choose **Pair the TiviBro app…**
3. In the app, scan the QR code on the TV (or pick the TV from the list and type the code).

**On Google Play.**  [Get TiviBro for Android on Google Play](https://play.google.com/store/apps/details?id=app.tivibro.phone), where it updates like any other app.  Thanks to everyone who joined the test to get it there.  Already using the APK?  Uninstall it first, as Google Play only updates its own copy, then pair your TV again.  The APK on GitHub stays either way.

The app only talks to your TVs on your home network.  See [Settings: Phone app and web editor](docs/USER-GUIDE.md#settings-phone-app-and-web-editor).

</details>

<details>
<summary><b>🔄 Updating and moving to a new TV</b></summary>
<br>

TiviBro checks for a new release every time it starts and every 6 hours while it is open (**Settings > System**).  On a rooted TV with the Homebrew Channel, **Install and restart** downloads it, checks its signature and installs it, then shows what changed.  On other TVs it shows the new version; install it the same way you installed TiviBro.  **Settings > System > Go back to an earlier version** undoes an update that causes trouble, with your settings saved first.

**Moving from another TV:** on the old one, open the web editor, then **Backups and restore points > Download locked backup** (or back up in the phone app).  On the new one, choose **Set up or restore from a computer** on the first screen and restore the file with its passphrase.

</details>

## Help

The **[user guide](docs/USER-GUIDE.md)** (also on the [wiki](../../wiki)) covers every remote button, every screen, each page of the web editor, backups and troubleshooting.  **[Every setting](docs/USER-GUIDE.md#every-setting)** explains each option with its choices and default.  Ideas go in [Discussions](https://github.com/ohmybahgosh/TiviBro/discussions).

### Report a problem

Something broke?  Report it from the TV, with no cables or log copying:

1. On the TV: **Settings > System > Report a problem**.  On the first screen, when the login won't work, **Report a problem** sits beside **View log**.
2. Scan the QR code with your phone (or open the address on a computer).  The web editor opens on **Report a problem**, signed in.
3. Say where the problem is and what happened.  The TV adds its TiviBro version, its model and its webOS or Android version, a few settings, and the app and network helper logs.  Everything that will be shared is shown on the page first.
4. **Save the log file**, then **Open the GitHub form**: it is filled in with what you typed, the TV's details and the recent errors.  Drag the log file in and press **Create**.  You need a free GitHub account.

Before the report leaves the TV, usernames, passwords and tokens are masked and every provider, guide and unknown server name becomes `<provider>`, `<guide>` or `<server>`.  After a crash, TiviBro says so the next time it starts and points you here.

## Develop

Want to help?  [CONTRIBUTING.md](CONTRIBUTING.md) has the ground rules; security problems go through [SECURITY.md](SECURITY.md).

> [!TIP]
> **Building with an AI assistant?**  Attach [**tivibro-for-ai.md**](https://tivibro.app/ai/tivibro-for-ai.md) to Claude, ChatGPT or Gemini before you ask for a feature.  It's one file with the project's rules, what every source file does, the settings, the remote actions and how to test, rebuilt from `main` on every website update (or `npm run ai`).  Coding agents pick up [AGENTS.md](AGENTS.md) and [CLAUDE.md](CLAUDE.md) on their own.

TiviBro is plain HTML, CSS and JavaScript, with no bundler and no build step beyond packaging.  The same IPK runs from webOS 4 (Chromium 53) to webOS 26, with webOS 25 as the main target ([`docs/COMPATIBILITY.md`](docs/COMPATIBILITY.md)).  A small webOS JS service acts as a localhost relay and hosts the LAN web editor.

<details>
<summary><b>Layout, commands, demo media and releasing</b></summary>
<br>

```
app/              The webOS web app (what runs on the TV)
  appinfo.json    App manifest (id, version, icons, splash)
  js/             App modules (see docs/ARCHITECTURE.md)
  css/  img/      Styles, icons, splash and logo
  vendor/         hls.js, mpegts.js (patched, see PATCHES.md) and dash.js (loaded only for DASH channels)
service/          webOS JS service: localhost relay + LAN web editor (service/editor/)
android/          The Android app: the phone app (Kotlin, Jetpack Compose) and, in android/tv, TiviBro itself on an
                  Android TV box (the same app/ in a WebView, the helper under Node, Media3 for the box's player)
tests/            Unit tests (Node), Playwright suites, dev relay
scripts/          build, install, launch, sim, inspect, serve, lint, bump-version
logos/            Brand artwork; logos/clean/ holds the cleaned, ready-to-use files
docs/             Architecture, decisions, roadmap, simulator guide, TiviMate parity
```

| Command | What it does |
|---|---|
| `npm run build` | Package `app/` + `service/` into `dist/app.tivibro.tv_<ver>_all.ipk` and check its layout |
| `bash scripts/build.sh --dev` | Same, unminified, for readable DevTools |
| `npm run install:tv` | Install the built IPK on the TV (`-- -d <tv>` to pick one) |
| `npm run launch` | Launch TiviBro on the TV |
| `npm run sim` | Run the app in the LG webOS 25 Simulator ([`docs/SIMULATOR.md`](docs/SIMULATOR.md)) |
| `npm run inspect` | DevTools for the app on the TV (`bash scripts/inspect.sh -s` for the service) |
| `npm run serve` | Run the app in a desktop browser at http://localhost:8078 with the dev relay |
| `npm run lint` | Syntax-check every JS and JSON file, and the comment check |
| `npm test` | Unit tests |
| `npm run logos` | Build the channel logo index into `site/logos/` |
| `npm run soak:tour` | The set-up tour driven with the remote in a real browser |
| `npm run soak:editor-mobile` | The web editor on phones and tablets |
| `bash scripts/bump-version.sh X.Y.Z` | Set the version everywhere it appears |

**Demo media.**  Every GIF, video and screenshot here and in the [user guide](docs/USER-GUIDE.md) is recorded from the real app against a made-up provider, so they can be refreshed after any UI change:

```bash
bash scripts/demo/make-media.sh          # once: synthetic demo streams (needs ffmpeg)
node tests/mock/mock_provider.js &       # fictional Xtream provider on :8077
MOCK_PORT=8088 MOCK_EVENTS=1 node tests/mock/mock_provider.js &   # with event channels and locals
npm run serve                            # app on :8078 plus the dev relay
node scripts/demo/record.js              # record every scene (or name some: guide zap)
node scripts/demo/phone-shots.js         # the editor at phone size
node scripts/demo/onnow-shots.js         # Movies on now
node tests/soak/media-shots.js --shots docs/screenshots   # My media
bash scripts/demo/encode.sh              # GIFs and MP4s into docs/media/
bash scripts/demo/site-shots.sh          # the website's pictures from the screenshots
```

**Releasing.**  Releases are built by GitHub Actions; every push and pull request also runs lint, tests and a test build ([CI](.github/workflows/ci.yml)).

1. `bash scripts/bump-version.sh X.Y.Z`
2. In [`CHANGELOG.md`](CHANGELOG.md), rename `## Unreleased` to `## X.Y.Z (date)`, then commit.
3. `npm run release`.  It checks everything locally, then tags `vX.Y.Z` and pushes the tag.

The [Release workflow](.github/workflows/release.yml) then builds and signs the IPK, writes the Homebrew Channel manifest and `repo.json`, and publishes a GitHub release with the CHANGELOG section as its notes.  `npm run release -- alpha.1` tags `vX.Y.Z-alpha.1`; tags with a dash become pre-releases.  Other apps and scripts can open TiviBro onto a channel or a screen: [`docs/LAUNCH-API.md`](docs/LAUNCH-API.md).

</details>

## Privacy and security

<details>
<summary><b>What stays on the TV, and the one thing that doesn't</b></summary>
<br>

- Provider logins stay on the TV.  The web editor only ever sees server names, never usernames, passwords or stream links.
- The web editor is off at every start (except on a brand-new TV with no playlist, for the setup QR code), needs the password shown on the TV, and locks out after repeated wrong tries.
- Backups are always encrypted with a passphrase you choose.  Without it the file cannot be opened.
- Updates are signed, with a second key kept offline.
- Logs mask usernames and passwords.  **Report a problem** also replaces every provider, guide and unknown server name before anything leaves the TV, and nothing is sent until you choose to send it.
- **Install numbers.**  Once a day TiviBro tells tivibro.app which version it is and which webOS the TV has, and the install script says whether it installed or updated which version.  The counter also notes the country the count came from, to see which languages to add next.  Nothing else: no address is kept (a network is counted once a day using a hash that is forgotten after two days), no ID, nothing about your channels or playlists.  Switch it off in **Settings > System > Count this TV in the install numbers**, or run the install script with `TIVIBRO_NO_COUNT=1`.
- **My media and Plex** contact only the sources and servers you add.  Their logins stay on the TV and out of backups and problem reports.  When movie details are fetched, only a title and year (or its id) and your language go to TMDB with your own token, or to TheTVDB through TiviBro's own service, as set under **Where details come from**.
- The logo library, when you turn it on, downloads lists of logo addresses from tivibro.app, one per country in your playlist, then each logo from its project.  Only the country is in the request.

</details>

## Data from other services

TiviBro uses, with thanks: [TMDB](https://www.themoviedb.org) (this product uses the TMDB API but is not endorsed or certified by TMDB), [TheTVDB](https://thetvdb.com), [Trakt](https://trakt.tv), [OpenSubtitles.com](https://www.opensubtitles.com), [TheIntroDB](https://theintrodb.org) and [IntroDB](https://introdb.app) (ODbL), live scores from ESPN, the Alpine skiing World Cup schedule from [FIS](https://www.fis-ski.com), and Top 10 data from [FlixPatrol](https://flixpatrol.com), used with their permission.

## Special thanks

Everyone who has helped build TiviBro with code, ideas or bug reports.  This list updates itself when a pull request is merged or an issue is opened.

<!-- thanks:start -->
<p>
  <a href="https://github.com/moritzm784" title="moritzm784: 16 pull requests, 1 idea or bug report"><img src="https://avatars.githubusercontent.com/u/202101620?v=4&amp;s=96" width="48" height="48" alt="moritzm784"></a>
  <a href="https://github.com/chathurabuddi" title="chathurabuddi: 1 pull request, 1 idea or bug report"><img src="https://avatars.githubusercontent.com/u/10394110?v=4&amp;s=96" width="48" height="48" alt="chathurabuddi"></a>
  <a href="https://github.com/MCDegree" title="MCDegree: 1 pull request"><img src="https://avatars.githubusercontent.com/u/327252951?v=4&amp;s=96" width="48" height="48" alt="MCDegree"></a>
  <a href="https://github.com/NassimDIB" title="NassimDIB: 1 pull request"><img src="https://avatars.githubusercontent.com/u/48483304?v=4&amp;s=96" width="48" height="48" alt="NassimDIB"></a>
  <a href="https://github.com/visiongeist" title="visiongeist: 1 pull request"><img src="https://avatars.githubusercontent.com/u/1744831?v=4&amp;s=96" width="48" height="48" alt="visiongeist"></a>
  <a href="https://github.com/ich0x" title="ich0x: 15 ideas and bug reports"><img src="https://avatars.githubusercontent.com/u/25590184?v=4&amp;s=96" width="48" height="48" alt="ich0x"></a>
  <a href="https://github.com/abada89" title="abada89: 5 ideas and bug reports"><img src="https://avatars.githubusercontent.com/u/185412895?v=4&amp;s=96" width="48" height="48" alt="abada89"></a>
  <a href="https://github.com/Hitesh04444" title="Hitesh04444: 5 ideas and bug reports"><img src="https://avatars.githubusercontent.com/u/289120057?v=4&amp;s=96" width="48" height="48" alt="Hitesh04444"></a>
  <a href="https://github.com/alexta96" title="alexta96: 2 ideas and bug reports"><img src="https://avatars.githubusercontent.com/u/18394821?v=4&amp;s=96" width="48" height="48" alt="alexta96"></a>
  <a href="https://github.com/LordDonkey" title="LordDonkey: 2 ideas and bug reports"><img src="https://avatars.githubusercontent.com/u/52051804?v=4&amp;s=96" width="48" height="48" alt="LordDonkey"></a>
  <a href="https://github.com/m1styrr" title="m1styrr: 2 ideas and bug reports"><img src="https://avatars.githubusercontent.com/u/59227760?v=4&amp;s=96" width="48" height="48" alt="m1styrr"></a>
  <a href="https://github.com/rogerinho131" title="rogerinho131: 2 ideas and bug reports"><img src="https://avatars.githubusercontent.com/u/357815305?v=4&amp;s=96" width="48" height="48" alt="rogerinho131"></a>
  <a href="https://github.com/samneo26" title="samneo26: 2 ideas and bug reports"><img src="https://avatars.githubusercontent.com/u/364165754?v=4&amp;s=96" width="48" height="48" alt="samneo26"></a>
  <a href="https://github.com/ValoniMahoni" title="ValoniMahoni: 2 ideas and bug reports"><img src="https://avatars.githubusercontent.com/u/149970619?v=4&amp;s=96" width="48" height="48" alt="ValoniMahoni"></a>
  <a href="https://github.com/andrehfel" title="andrehfel: 1 idea or bug report"><img src="https://avatars.githubusercontent.com/u/183756142?v=4&amp;s=96" width="48" height="48" alt="andrehfel"></a>
  <a href="https://github.com/bamodjak" title="bamodjak: 1 idea or bug report"><img src="https://avatars.githubusercontent.com/u/60649401?v=4&amp;s=96" width="48" height="48" alt="bamodjak"></a>
  <a href="https://github.com/bl4xor" title="bl4xor: 1 idea or bug report"><img src="https://avatars.githubusercontent.com/u/123498914?v=4&amp;s=96" width="48" height="48" alt="bl4xor"></a>
  <a href="https://github.com/cmax24" title="cmax24: 1 idea or bug report"><img src="https://avatars.githubusercontent.com/u/190042341?v=4&amp;s=96" width="48" height="48" alt="cmax24"></a>
  <a href="https://github.com/doubleraz" title="doubleraz: 1 idea or bug report"><img src="https://avatars.githubusercontent.com/u/260060622?v=4&amp;s=96" width="48" height="48" alt="doubleraz"></a>
  <a href="https://github.com/lbschenkel" title="lbschenkel: 1 idea or bug report"><img src="https://avatars.githubusercontent.com/u/1428661?v=4&amp;s=96" width="48" height="48" alt="lbschenkel"></a>
  <a href="https://github.com/mark-datow" title="mark-datow: 1 idea or bug report"><img src="https://avatars.githubusercontent.com/u/207670066?v=4&amp;s=96" width="48" height="48" alt="mark-datow"></a>
  <a href="https://github.com/NightowlCA" title="NightowlCA: 1 idea or bug report"><img src="https://avatars.githubusercontent.com/u/371994963?v=4&amp;s=96" width="48" height="48" alt="NightowlCA"></a>
  <a href="https://github.com/pavodev" title="pavodev: 1 idea or bug report"><img src="https://avatars.githubusercontent.com/u/47891529?v=4&amp;s=96" width="48" height="48" alt="pavodev"></a>
</p>

- **[moritzm784](https://github.com/moritzm784)**: 16 pull requests, 1 idea or bug report
- **[chathurabuddi](https://github.com/chathurabuddi)**: 1 pull request, 1 idea or bug report
- **[MCDegree](https://github.com/MCDegree)**: 1 pull request
- **[NassimDIB](https://github.com/NassimDIB)**: 1 pull request
- **[visiongeist](https://github.com/visiongeist)**: 1 pull request
- **[ich0x](https://github.com/ich0x)**: 15 ideas and bug reports
- **[abada89](https://github.com/abada89)**: 5 ideas and bug reports
- **[Hitesh04444](https://github.com/Hitesh04444)**: 5 ideas and bug reports
- **[alexta96](https://github.com/alexta96)**: 2 ideas and bug reports
- **[LordDonkey](https://github.com/LordDonkey)**: 2 ideas and bug reports
- **[m1styrr](https://github.com/m1styrr)**: 2 ideas and bug reports
- **[rogerinho131](https://github.com/rogerinho131)**: 2 ideas and bug reports
- **[samneo26](https://github.com/samneo26)**: 2 ideas and bug reports
- **[ValoniMahoni](https://github.com/ValoniMahoni)**: 2 ideas and bug reports
- **[andrehfel](https://github.com/andrehfel)**: 1 idea or bug report
- **[bamodjak](https://github.com/bamodjak)**: 1 idea or bug report
- **[bl4xor](https://github.com/bl4xor)**: 1 idea or bug report
- **[cmax24](https://github.com/cmax24)**: 1 idea or bug report
- **[doubleraz](https://github.com/doubleraz)**: 1 idea or bug report
- **[lbschenkel](https://github.com/lbschenkel)**: 1 idea or bug report
- **[mark-datow](https://github.com/mark-datow)**: 1 idea or bug report
- **[NightowlCA](https://github.com/NightowlCA)**: 1 idea or bug report
- **[pavodev](https://github.com/pavodev)**: 1 idea or bug report
<!-- thanks:end -->

## Credits and license

Made by **[OhMyBahGosh](https://github.com/ohmybahgosh)**.  [MIT](LICENSE) licensed.

<details>
<summary><b>Bundled components and their licenses</b></summary>
<br>

Playback uses [hls.js](https://github.com/video-dev/hls.js), [mpegts.js](https://github.com/xqq/mpegts.js) and, for DASH channels, [dash.js](https://github.com/Dash-Industry-Forum/dash.js).  QR codes by [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator).  Channel logos in the logo library come from [Worldwide TV Logos](https://worldwide-tv-logos.github.io/database/), [iptv-org/database](https://github.com/iptv-org/database) and [tv-logo/tv-logos](https://github.com/tv-logo/tv-logos), loaded from those projects; the logos belong to their channels.  Show details without a TMDB token: metadata provided by [TheTVDB](https://thetvdb.com).  Please consider adding missing information or [subscribing](https://thetvdb.com/subscribe).  Thanks to the [webOS Homebrew](https://www.webosbrew.org/) community.  **DTS and TrueHD on rooted TVs** are the work of [DTS Restore Plus](https://github.com/josippapez/dts_restore_plus) by [josippapez](https://github.com/josippapez) (LGPL-2.1): a huge thank you.  TiviBro downloads their package unchanged when you turn it on, so nobody needs a second app.

The players bundled in `app/vendor` keep their own licenses: [hls.js](https://github.com/video-dev/hls.js) 1.6.19 ([Apache-2.0](app/vendor/hls-1.6.19.LICENSE.txt)), [mpegts.js](https://github.com/xqq/mpegts.js) 1.8.0 ([Apache-2.0](app/vendor/mpegts-1.8.0.LICENSE.txt), with the changes listed in [PATCHES.md](app/vendor/PATCHES.md)), [dash.js](https://github.com/Dash-Industry-Forum/dash.js) 4.7.4 ([BSD-3-Clause](app/vendor/dash-4.7.4.LICENSE.txt)) and Kazuhiko Arase's QR code generator (MIT, in its file header).  The fonts' licenses are in `app/fonts`.

The network helper ships FFmpeg 7.1.1 (LGPL v3 or later, unmodified, built by `scripts/ffmpeg/build.sh` from ffmpeg.org's source) with Mbed TLS 3.6.5 (Apache-2.0) as the audio converter, licenses in `service/ffmpeg-bundle`.  The phone app uses AndroidX, Jetpack Compose, Kotlin, kotlinx.coroutines and Coil (all Apache-2.0) and Google's code scanner.  Every component, its license, and the services and data TiviBro credits are in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md), which also ships inside the TV app.

</details>

<sub>TiviBro is an independent project.  It is not affiliated with LG Electronics, TiviMate or Plex; those names belong to their owners.</sub>
