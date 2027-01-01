# TiviBro user guide

Everything TiviBro does, on an LG TV or an Android TV, Google TV or Fire TV box, and from your computer.  Every picture here comes from a made-up demo provider, so the channel names are invented.

**On the TV:** [First start](#first-start) · [The set-up tour](#the-set-up-tour) · [Channel logos](#channel-logos) · [The remote](#the-remote) · [On an Android TV or Fire TV box](#on-an-android-tv-or-fire-tv-box) · [The guide](#the-guide) · [Groups and the menu](#groups-and-the-menu) · [Watching fullscreen](#watching-fullscreen) · [Other versions of a channel](#other-versions-of-a-channel) · [Event channels](#event-channels-pay-per-view-and-sports-passes) · [My teams](#my-teams) · [Sports](#sports) · [Movies on now](#movies-on-now) · [My media](#my-media) · [Plex](#plex) · [Jellyfin](#jellyfin) · [Catch-up](#catch-up) · [Movies and shows](#movies-and-shows) · [Search](#search) · [Favorites, hiding and your own groups](#favorites-hiding-and-your-own-groups) · [Reminders](#reminders) · [Settings](#settings) · [Updates](#updates) · [Parental controls](#parental-controls) · [Screensaver](#screensaver)

**Every setting:** [Playlists](#settings-playlists-and-accounts) · [Phone app and web editor](#settings-phone-app-and-web-editor) · [Guide](#settings-guide) · [Channels and groups](#settings-channels-and-groups) · [Sports](#settings-sports) · [Channel and group names](#settings-channel-and-group-names) · [Playback](#settings-playback) · [Audio and subtitles](#settings-audio-and-subtitles) · [Recording and live pause](#settings-recording-and-live-pause) · [Remote and buttons](#settings-remote-and-buttons) · [Servers and storage](#settings-servers-and-storage) · [Movies and shows](#settings-movies-and-shows) · [My media](#settings-my-media) · [Trakt](#settings-trakt) · [Plex](#settings-plex) · [Jellyfin](#settings-jellyfin) · [Reminders and watchlist](#settings-reminders-and-watchlist) · [Parental controls](#settings-parental-controls) · [Appearance](#settings-appearance) · [Online services](#settings-online-services) · [Backups and restore points](#settings-backups-and-restore-points) · [System](#settings-system)

**From your computer:** [Turning on the web editor](#turning-on-the-web-editor) · [Drafts and Send to TV](#drafts-and-send-to-tv) · [Channels and groups](#channels-and-groups) · [Smart clean-up](#smart-clean-up) · [Channel and group names](#channel-and-group-names) · [The programme guide](#the-programme-guide) · [Reminders and watchlist](#reminders-and-watchlist) · [Playlists](#playlists) · [My media in the editor](#my-media-in-the-editor) · [Backups and restore points](#backups-and-restore-points)

**When something is off:** [Troubleshooting](#troubleshooting)

> Click any picture to open it full size.  Every animation also has a sharp MP4 version linked under it.

---

## On the TV

### First start

A brand-new TiviBro opens on **Welcome to TiviBro**, with the language at the top (◀ ▶) and three ways in:

- **Set up with my phone.**  Pairs the TiviBro phone app (scan the code with it, or type the code).  The phone then opens **Set up** for this TV or box by itself, with:
  - **Copy from another TV or box**: everything from another TV or box paired with the phone (playlists with their logins, channel edits, favorites, groups and settings).  TiviBro opens on that one for a moment if it isn't open; a copy is kept on the phone too.
  - **Restore a backup**: the backups on the phone, this TV's own earlier ones first (after a reinstall, matched by its name and model), then the other TVs'.  **Restore a backup file** opens a locked file from the phone's storage.
  - **Add a playlist**: type or paste the login on the phone.

  The TV moves on by itself: TiviBro restarts with the backup, or loads the new playlist and starts the [set-up tour](#the-set-up-tour).  A TV or box still on this screen shows **Set up** on its card in the phone app too.
- **Restore a backup file.**  The web editor's code: open it in your phone or computer's browser (no app needed) and restore a backup file, or add a playlist there.
- **Start fresh.**  The **Add your playlist** form, to type the login with the remote (below).  **Back** on it returns to the first screen.
- **Try the demo playlist.**  Six made-up channels (news, sports, movies, kids, documentary, music) with a guide, to look around TiviBro before adding your own provider.  Their pictures are TiviBro's own demo loops, with no sound.  Remove it like any playlist once you add yours (**Settings > Playlists and accounts**).

On **Add your playlist** you have two ways in:

- **Scan the QR code with your phone.**  It sits beside the form and opens the web editor on your phone, already signed in: type your login there with a real keyboard, or restore a backup from another TV.  The address and password are under the code, for a computer on the same network.  While you work there, a big banner along the bottom of the TV shows what it receives ("Checking the login and loading the channels…", then how many channels it added, or why it didn't work).  Any button on the TV remote clears it.  The TV moves on by itself when you finish, then shows the [set-up tour](#the-set-up-tour).  Nothing starts playing on its own.  (**Set up or restore from a phone or computer** shows the same code on a screen of its own.)  If the playlist won't add, **What the TV tried** under the message there shows the TV's log of each try, with logins masked.
- **Type it on the TV.**  The type starts on **Full link**: paste the whole link your provider sent (the long one with username and password in it, often with get.php) and TiviBro says what it found, then fills in the Xtream Codes login when you press **Connect**.  Or pick Xtream Codes or M3U and fill in the server, username and password (or the M3U address) yourself.  For a **Stalker portal** (the "MAC address" logins of MAG boxes), pick **Stalker portal (MAC address)** and type the portal address your provider gave for a MAG box (it often ends in `/c/`) and the MAC address they registered, like `00:1A:79:12:34:56`; the network helper logs in as the box, the portal makes each channel's link as it starts, and its guide comes per channel.  A portal set up for one model of MAG box (a MAG270, say) only lets that one in: TiviBro tries the common models by itself, and you can pick the right one under **Box model**, on this screen, in the phone app or the web editor when you add it, or later in **Settings > Playlists and accounts > the playlist**.  If your provider also gave you a serial number or device IDs, type them in too; left empty, they're made from the MAC address, as most players do.  The portal's movies and shows are in **Movies** and **Shows** (a category's folders, like an "English Collection" with Romance and Thriller inside, show as categories of their own: "English Collection / Romance"), and channels the portal keeps an archive for have catch-up.  A guide address is optional.  **Test connection** checks everything before you save; **Connect** saves and loads your channels.
- **A Tvheadend server.**  Pick **Tvheadend server (address, username, password)** and type the server's address, like `192.168.1.20` (port 9981 is added when you leave it out; type `https://` or another port when yours differs), and a Tvheadend user with streaming rights (and recording rights, for Record).  A server with no login needs none.  Channels come with the server's tags as groups (a tag of your own, like Sports, before the ones Tvheadend makes by itself), its logos and its whole guide.  Channels play as the server sends them (the **pass** profile), through the network helper.  **Record** on a Tvheadend channel sets the recording on the server, so the TV can be off and no USB drive is needed: the server adds its own minutes before and after.  The server's recordings, scheduled, finished and failed, are in **Recordings** next to TiviBro's own, to watch (from where you left off), cancel or delete.  **Record every episode** on a Tvheadend channel becomes the server's own series rule (an autorec), so the server records new episodes by itself with TiviBro closed; it shows in Recordings with "on the Tvheadend server", and stopping or changing it there removes it on the server, with what it had scheduled.  Stop on a recording that's running keeps what it recorded.  **Settings > Playlists and accounts > the playlist > Stream profile**: **As the server sends it (pass)**, or **Converted to H.264 by the server** for channels the TV won't play, like MPEG-2 from an antenna or satellite (the server must be able to convert).

<p align="center">
  <a href="https://tivibro.app/view/#tv-first-run"><img src="screenshots/tv-first-run.png" width="49%" alt="First-run screen"></a>
  <a href="https://tivibro.app/view/#tv-first-run-remote"><img src="screenshots/tv-first-run-remote.png" width="49%" alt="Set up from a phone or computer"></a>
</p>

<p align="center"><a href="media/firstrun.mp4"><img src="media/firstrun.gif" width="100%" alt="The first screen, and setting up from a computer"></a></p>
<p align="center"><sub><a href="media/firstrun.mp4">Watch the MP4</a></sub></p>

Once your channels load, the [set-up tour](#the-set-up-tour) starts.

Restoring a backup onto a fresh TV, start to finish:

<p align="center"><a href="media/restore.mp4"><img src="media/restore.gif" width="100%" alt="Restoring a backup onto a brand-new TV"></a></p>
<p align="center"><sub><a href="media/restore.mp4">Watch the MP4</a></sub></p>

### Language

TiviBro shows in your TV's own language: the language of the TV's menus (on webOS, the TV's **Menu Language** setting), read when TiviBro starts and again whenever you change it on the TV.  English, German, Spanish (Latin American, and Spain's), French, Italian, Dutch, Polish, Portuguese (Brazil's, and Portugal's), Russian, Turkish, Ukrainian, Croatian, Finnish, Hindi and Arabic are in so far.  Anything not translated yet shows in English.  A TV in a language TiviBro doesn't have yet gets a close one its speakers read (Croatian for Bosnian, Serbian and Montenegrin; Russian for Belarusian, Kazakh and Kyrgyz; Spanish for Catalan and Galician), or else English.

If it picked the wrong one, choose another:

- **Settings > Language**, at the top of Settings.  It always says "Language" in English too, beside the name in the language TiviBro is in, so you can find it whatever you're reading.  The languages are listed in their own names (English, Español, Русский).  **Automatic** goes back to the TV's language.
- On a brand-new TV, the first row of **Add your playlist** is **Language**: **◀ ▶** goes round Automatic and each language.

The web editor and the phone app have the same languages.  The web editor follows your browser's language; **Language** at the bottom of its menu picks another.  The phone app follows the phone's language (on Android 13 and later, Settings > Apps > TiviBro > Language picks one for it alone), and opens the web editor in that language too.  Each gets the TV's Settings pages and messages in its own language, whatever the TV is in.

The first time TiviBro starts in a language other than English, a message says which language it chose and where to change it.  In every language but English, times are on the 24-hour clock (19:30) unless the TV's region says otherwise.

### The set-up tour

Right after a new playlist connects, TiviBro shows what it has and walks you through making it yours, one screen at a time with the remote.  It only asks about what your playlist actually has, so a list with no local stations never shows the city step.  Nothing changes until the last screen, and a restore point is saved first, so the web editor can put everything back.

<p align="center">
  <a href="https://tivibro.app/view/#tv-tour-welcome"><img src="screenshots/tv-tour-welcome.png" width="49%" alt="The tour's first screen: what the playlist has"></a>
  <a href="https://tivibro.app/view/#tv-tour-phone"><img src="screenshots/tv-tour-phone.png" width="49%" alt="Scan a code to tidy up on a phone"></a>
</p>

The first screen counts your channels, groups, countries, event channels, East and West copies, local cities, extra copies and whether there are movies and shows.  Then:

- **Tidy up here, step by step** goes through the screens below.  The chip in the top corner keeps a running count ("Keeps 3,632 of 9,808 channels").
- **Tidy up on a phone or computer** shows a QR code.  Scan it with your phone's camera and the web editor opens on [Smart clean-up](#smart-clean-up), already signed in.  The address and password are there too, for a computer.
- **Skip, start watching** changes nothing.

| Screen | What you pick |
|---|---|
| **Countries** | Each country and region in the list, biggest first, with how many channels it has.  The TV's own country is ticked; **Keep every country** and **Keep only** the biggest are one press.  Groups with no country (sports, events, 24/7) are kept unless you say otherwise. |
| **Channel names** | Name clean-up on or off, group names too, and every rule, with your own channels shown before and after. |
| **East or West?** | Keep East feeds, West feeds or both, and whether to hide groups named West (or East).  Examples from your list. |
| **Your local channels** | Every city your provider's local groups carry, A to Z, with the networks in each.  **OK** ticks a city; ◀ ▶ jump between letters.  The other cities' stations are hidden in every local group.  **Put them together in "Local channels"** (on) makes one group with your stations, by city and network, and **Then hide the network groups** (on) puts ABC Locals, CBS Locals and the rest out of the way so each station shows up once. |
| **Sports and pay-per-view** | [Event channels](#event-channels-pay-per-view-and-sports-passes): reading events from names, short names, Events by time, the time zone for names without one, and **Hide channels with nothing on**.  The next events are listed. |
| **Clear the clutter** | Divider groups, empty groups, the same channel more than once (keep Full HD, the default, or the best, HD, SD or every copy; the copies you hide are still backups: TiviBro switches to one by itself if yours stops working, and they stay under hold OK > Other versions), groups with words like PPV or Adult, and whether groups the provider adds later show up. |
| **Channel logos** | The [logo library](#channel-logos), its style, and which logo wins when the playlist and the guide both have one, with logos it found for your channels. |
| **A guide for every channel** | Filling in channels your provider sends no guide for from two free public guides. |
| **Watching live TV** | **Pause live TV**, the **Rewind buffer** (when there's a USB drive or a network share), and **Dialogue boost**, with how to open [Multiview](#multiview-up-to-four-channels).  These change as you pick them. |
| **More to watch** | What's set up besides your channels: your provider's Movies and Shows, [My media](#my-media) and [Plex](#plex).  **After Apply, open** takes you straight to one of them in Settings when the tour ends, to sign in or add a source. |
| **Who's watching?** | Only while the TV has one profile: just you, a few of you (Settings > Profiles opens after Apply), or children too (adding a Kids profile starts after Apply).  See [Profiles](#profiles). |
| **Make it yours** | Accent colour, background, text size, start screen, turning on the last channel at launch, the preview in the list, and what happens when a channel stops working.  Colours change as you pick them. |
| **All set** | How many channels and groups you keep and hide, **Your choices** (one line per screen, like "Detroit in Local channels, network groups hidden": **OK** on one goes back to that screen, and **Skip to the summary** comes back), **Apply and start watching**, and tips: hold OK, the quick menu, catch-up, pause and rewind, Multiview, profiles, Plex and My media, sound, the phone app, your teams and the web editor. |

**Hidden, not gone.**  Everything the tour hides stays one press away in **Settings > Channels and groups**, and Apply saves a restore point first.  Good to know about what hiding does:

- **Extra copies** you hide are still backups: if the copy you keep stops working, TiviBro switches to one of them by itself.  See [Other versions of a channel](#other-versions-of-a-channel).
- **The other East or West feed** is not a backup, because it runs hours apart.
- **Network groups** hidden after **Put them together in "Local channels"** don't take your stations with them: they stay in Local channels.
- **Hidden groups and channels** leave the guide, All channels, Search and the watchlist (unless **All channels includes hidden groups** is on).
- **Channels with nothing on** come back by themselves when an event is named.

<p align="center">
  <a href="https://tivibro.app/view/#tv-tour-countries"><img src="screenshots/tv-tour-countries.png" width="32%" alt="Countries"></a>
  <a href="https://tivibro.app/view/#tv-tour-names"><img src="screenshots/tv-tour-names.png" width="32%" alt="Channel names"></a>
  <a href="https://tivibro.app/view/#tv-tour-feeds"><img src="screenshots/tv-tour-feeds.png" width="32%" alt="East or West"></a>
</p>
<p align="center">
  <a href="https://tivibro.app/view/#tv-tour-locals"><img src="screenshots/tv-tour-locals.png" width="32%" alt="Your local channels"></a>
  <a href="https://tivibro.app/view/#tv-tour-events"><img src="screenshots/tv-tour-events.png" width="32%" alt="Sports and pay-per-view"></a>
  <a href="https://tivibro.app/view/#tv-tour-clutter"><img src="screenshots/tv-tour-clutter.png" width="32%" alt="Clear the clutter"></a>
</p>
<p align="center">
  <a href="https://tivibro.app/view/#tv-tour-logos"><img src="screenshots/tv-tour-logos.png" width="32%" alt="Channel logos"></a>
  <a href="https://tivibro.app/view/#tv-tour-look"><img src="screenshots/tv-tour-look.png" width="32%" alt="Make it yours"></a>
  <a href="https://tivibro.app/view/#tv-tour-done"><img src="screenshots/tv-tour-done.png" width="32%" alt="All set"></a>
</p>

Everything the tour hides stays one press away: Settings > Channels and groups, or hold **OK** on a channel.  Run it again any time from **Settings > Playlists and accounts > your playlist > Set-up tour**.  It works on the same engine as the web editor's Smart clean-up, so both always agree.

### Channel logos

Providers often leave logos out, or send some that no longer load.  The **logo library** fills them in from three open projects:

- **[Worldwide TV Logos](https://worldwide-tv-logos.github.io/database/)**: each channel's own logo, cleaned up (transparent, trimmed, current branding) with a white version for dark screens, for about 11,000 channels.

- **[iptv-org](https://github.com/iptv-org/database)**: each channel's own logo, for about 28,000 channels in 230 countries.
- **[tv-logos](https://github.com/tv-logo/tv-logos)**: one matching style made for dark screens, for about 7,700 channels.

TiviBro hosts no logo images.  It downloads a small list of where the logos are, only for the countries in your playlist, and each logo loads from its own project, the way your provider's logos do.  The list is kept on the TV for a week.

Channels are matched by their guide id ("CNN.us"), then by their cleaned name in their own country, then by a local station's call sign ("WXYZ") or, for a local station with no logo of its own, its network.  Event channels are left alone, since their names are games.  A provider logo that fails to load is replaced by the library's.

Turn it on in the set-up tour or in **Settings > Appearance > Logo library**:

- **Off**: only the playlist's and the guide's logos.
- **Fill in missing logos**: the library's logo for channels that have none, or whose own logo doesn't load.  Channels with a logo of their own keep it, so a style change only shows on the filled-in ones.
- **Use for every channel it knows**: the library's logo everywhere it has one, so the whole list matches.

**Logo library style** picks **Cleaned up** (Worldwide TV Logos, the default, in white where a logo needs it on a dark screen), **Cleaned up, in colour** (the same logos in their own colours), **Matching set** (tv-logos) or **Original logos** (iptv-org); each falls back to the others.  With the row focused, the panel beside it shows a few of your channels in each style.  The guide and the channel lists change at once.  On a real 9,800-channel playlist it found logos for about 3,600 channels.

**Logos that disappear into the background.**  A black logo on a dark theme, or a white one on a light theme: **Settings > Appearance > Behind channel logos** puts a plate behind every logo.  **Grey plate** keeps both black and white logos readable; **Light plate** and **Dark plate** suit lists whose logos are mostly one or the other.  For bigger logos in the guide, set **Settings > Guide > Guide row size** to **Biggest**.

**A logo of your own.**  For a channel no project has a logo for, give it one yourself: in the web editor, **⋯ > Logo…** on the channel, or in the phone app, long press the channel > **Logo…**.  Paste a link to a picture, or choose a picture from your computer or phone (it's made small, at most 240 by 135, and kept with your channel edits and backups).  **Use the provider's** goes back to the playlist's own.  Your own logo wins over the playlist's, the guide's and the library's.

### The remote

TiviBro works with the standard LG remote and the Magic Remote.  With the Magic Remote you can also point, click and scroll on every screen.  A legend at the bottom of each screen always tells you what the buttons do right there.

| Button | In the guide | Watching fullscreen |
|---|---|---|
| **OK** | First OK previews in the window, second goes fullscreen | Quick menu |
| **Hold OK** | Programme and channel options | Channel guide over the video |
| **Red** | Programme and channel options | Options for the channel |
| **Info** | Programme and channel options | Programme details |
| **Hold Info** | | Buffer info: how many seconds are banked and, when the player reports it, the stream's speed.  No Info button (most Magic Remotes): **OK**, then **Stream info** |
| **▲ ▼** | Move between channels | Channel up and down |
| **◀ ▶** | Move through time (◀ on "now" opens the groups; hold ◀ to look back) | ◀ rewind or last channel, ▶ info |
| **CH + / CH −** | Page up and down | Channel up and down |
| **⏪ ⏩** | Jump through time, into the past on catch-up channels | Skip in catch-up and movies |
| **▶ Play** / **❙❙ Pause** | Watch the previewed channel fullscreen | Play only plays and Pause only pauses; a single Play/Pause button switches between them.  Live TV can be paused too. |
| **Green** | Channels screen | Back to the TV guide |
| **Yellow** | Groups | Last channel |
| **Blue** | Settings | Audio track |
| **Back** | Back to now, then the groups | Back to the guide |
| **0 to 9** | Jump to a channel number (at once when no longer number starts with what you typed, otherwise after a short pause) | Jump to a channel number, the same way |

A few things work the way you would guess from other TV apps:

- Lists wrap around: **▲** on the first row goes to the last, and **▼** on the last goes back to the first.  That goes for channel lists, the guide, group lists, Movies and Shows categories, My media shelves and pop-up menus.  Holding an arrow stops at the end instead of flying past it.
- **▲** at the top of a list never opens the menu by surprise.  **◀** or **Back** does.
- **Leaving TiviBro:** press **Back** until the groups show on the home screen; it says **Press Back again to exit**, and one more **Back** closes the app.  The first screen works the same way.
- In a confirmation ("Delete this playlist?"), **Cancel** is selected first, so a stray **OK** never deletes anything.
- With the Magic Remote, clicking outside a pop-up closes it, clicking the progress bar in a movie or catch-up jumps there, and on Settings rows you can click the **‹ ›** arrows to change a value.

On an Android TV or Fire TV box, see [On an Android TV or Fire TV box](#on-an-android-tv-or-fire-tv-box) for its remote.

Buttons can be remapped under **Settings > Remote and buttons**, including keys TiviBro does not know yet (**Learn a button**).  **Button tester** shows what the TV sends for each key.  Every button, its default and the actions you can give it are listed in [Settings: Remote and buttons](#settings-remote-and-buttons).

<p align="center">
  <a href="https://tivibro.app/view/#tv-set-remote-player"><img src="screenshots/tv-set-remote-player.png" width="49%" alt="Buttons in the player"></a>
  <a href="https://tivibro.app/view/#tv-set-quick-menu"><img src="screenshots/tv-set-quick-menu.png" width="49%" alt="Quick menu buttons"></a>
</p>

### On an Android TV or Fire TV box

TiviBro runs on Android TV and Google TV (Android 8 or newer) and on Fire TV (Fire OS 7 or newer) as the same app, with the same screens, settings and backups as on an LG TV.  To install it, type `tivibro.app/tv` into Downloader on the box ([Installing](https://github.com/ohmybahgosh/TiviBro/wiki/Installing) has every step).  A backup made on an LG TV restores on a box and the other way round; the box keeps its own remote buttons.

**Moving from an LG TV.**  One backup brings everything over:

1. **Back up the LG TV.**  In the TiviBro phone app: **Backups > Back up now**.  Or on a computer: open the web editor (its address is under **Settings > Phone app and web editor** on the TV), then **Backups and restore points > Download locked backup** and choose a passphrase.
2. **Install TiviBro on the box:** type `tivibro.app/tv` into Downloader ([Installing](https://github.com/ohmybahgosh/TiviBro/wiki/Installing)).
3. **On the box's first screen**, choose **Set up or restore from a phone or computer** and scan the code with your phone (or open the address it shows on a computer).
4. **Restore:** in the phone app, **Backups > Restore on** your box; on a computer, **Restore a backup**, pick the file and type the passphrase.
5. TiviBro restarts with your playlists and logins, groups, favorites, names, guide matches, settings and accounts (Plex, Jellyfin, My media, Trakt, OpenSubtitles).  The box keeps its own remote buttons and player settings.

It works the other way round too, and between two boxes or two TVs.

**The remote.**  The arrows, OK, Back, Play/Pause, Rewind, Fast forward and Channel up and down do what they do on an LG remote.  TiviBro asks the box which remote is connected and offers only the buttons it has: **Settings > Remote and buttons** names it and lists just those.  Most box remotes (Fire TV, Shield, onn, Chromecast and Google TV) have no colour buttons, so what they do is on buttons the remote has:

- **Menu (≡)** opens the options menu (Red on an LG remote), and **Hold Menu** stream info in fullscreen or a show's details in the guide.
- **The star button** adds or removes a favorite on remotes that send it to apps.  On the onn 4K and other Google TV boxes, the star and **Live TV** buttons belong to Google TV and leave TiviBro, so TiviBro doesn't offer them there.  Google TV's remote settings can set the star button to open an app: set it to TiviBro and it brings TiviBro back from anywhere.
- **Hold OK** opens the options menu too, and **Hold Back** goes to the channel list from the guide, or to the guide from the channel list.

The button hints on screen show only the buttons the remote has.  A remote TiviBro doesn't know shows its colour buttons if Android says it has them, and its other extra buttons once one has been pressed.  The phone app's remote and its home-screen widget follow the box too: Menu and the star where an LG remote has Info and the colour buttons.  A remote's **Guide** button opens the guide and its **DVR** button Recordings.  The **microphone** button searches: say a channel, a show or a team and Search opens with it.  Fire TV keeps its Home, Live, Recents, Settings and app buttons for itself, and Google TV its star, Live TV and app buttons.

**The box's own player** (on by default: **Settings > Playback > The box's player**) plays Dolby Digital, Dolby Digital Plus and Atmos, DTS and TrueHD as the box allows: passed on to a soundbar or receiver, or decoded on the box.  It plays HDR and Dolby Vision, and can switch the TV to the video's frame rate (**Match the video's frame rate**); 25 and 30 fps channels go to 50 and 60 Hz unless **Double 25 and 30 fps** is off, for TVs that smooth motion themselves.  It also offers the video decoder, tunneled playback, surround to the receiver and the buffer size.  Sound the box can neither play nor pass on goes through the audio converter, as on an LG TV.

**Multiview** shows up to four live videos: each box is a real video, not pictures.  OK on another box moves the sound there without tuning anything again, and OK on the box with sound (or Back) goes fullscreen on that channel.

**Picture in picture.**  Press Home while a channel or a video plays full screen and it keeps playing in a corner over the box's home screen and other apps.  Select the small window (or open TiviBro again) to bring it back full screen.  **Options > Picture in picture** does it at once, and **Settings > Playback > Picture in picture on Home** turns the Home part off.  Most boxes do it; the rows aren't shown on one that can't.

**Watch in another player.**  **Options > Watch in another player…** hands what's playing to VLC, MX Player, Just Player or another player on the box (the box asks which, when there are several).  It goes through the network helper, so the playlist's User-Agent and headers still go with it, and a movie starts where it was in players that take that.  Back in TiviBro, it carries on as before.

**On the box's home screen.**  Movies and episodes from your provider that you're part-way through show in the box's **Continue watching** row (Android TV and Google TV), and select one to carry on in TiviBro.  On Android TV's own home screen your Favorites also get a **TiviBro Favorites** row, and select a channel to play it.  Google TV keeps only Continue watching, and Fire TV shows neither.  **Settings > Playback > Rows on the box's home screen** turns them off.

**A playlist file from the box.**  **Settings > Playlists and accounts > Add a playlist file from the box…** opens the box's file picker: choose an M3U file on the box's storage or a USB stick, and it's added as a playlist (up to 40 MB, as one sent from the phone).  Most Google TV boxes, the onn 4K included, have no picker of their own: install a file manager such as X-plore or FX File Explorer, and TiviBro uses it.  Without one, send the file from the phone app or the web editor.

**What's different on a box:**

- Recording and live pause use the box's storage, a USB drive or an SD card (**Settings > Recording and live pause**), or a network share, with no rooting.  **Drive** lists the Movies folder of each first: recordings there (in **TiviBro Recordings**) stay if TiviBro is removed, and Plex, Kodi or a file manager on the box can see them.  The other choice, TiviBro's own folder, is removed with the app.  Live pause always uses TiviBro's own folder.
- A box that has gone to sleep wakes for a scheduled recording (two minutes before) and stays awake while it records, with the screen off.
- **Open TiviBro when the box turns on** (Settings > Playback > The box's player) starts TiviBro at power-on.  Allow **Display over other apps** for TiviBro in the box's settings for it, for reminders to bring TiviBro forward, and for **Open TiviBro on the TV** in the phone app when another app is on screen.
- **Open TiviBro when the box wakes from standby** (the same place) brings TiviBro up over the home screen whenever you wake the box with the remote, for boxes that sleep rather than power off.  It needs the same **Display over other apps** permission.
- Updates: TiviBro looks for a new version each time it starts (and every 6 hours while open) and offers **Install and restart**; **Settings > System** does the same any time.  It installs the new version over the old one, with your settings kept.  The box asks once to let TiviBro install apps, and Android asks you to confirm each install.  Android closes TiviBro to install the new version; on Android 9 and older it opens again by itself, and on Android 10 and later only with **Display over other apps** on for TiviBro (the first update asks).  Turning on the install permission also closes TiviBro: the update carries on when you open it again.
- Not on a box, as Android already does it: USB sound output, DTS Restore Plus and the rooted TV's Guide button setting.
- The phone app finds and pairs with a box as it does with an LG TV (by the box's own name).  Turning the box on from the phone isn't there: a box wakes with the TV over HDMI.

**Reporting a problem.**  Alpha 278 is the first release for boxes, so expect some bugs: TiviBro says so once after setup.  Please report what goes wrong:

1. On the box, open **Settings > System > Report a problem**.
2. **Send a report now** sends it straight away, with the box's model, Android version and log (logins and server names taken out), as a GitHub issue.  TiviBro tells you when the developer answers.
3. Or **Report with my phone**: scan the code, say what you were doing and what happened, and your phone opens the issue.
4. A channel that won't play: hold OK on the error to send a report from there.

You can also [open an issue](https://github.com/ohmybahgosh/TiviBro/issues/new/choose) on GitHub yourself and pick **Android TV or Google TV box** or **Amazon Fire TV** under what TiviBro runs on.

### The guide

The guide is the home screen.  The channel you are on plays in the window at the top left, with the programme details beside it.

- **OK** on a channel previews it in the window.  **OK again** (or **▶ Play**) goes fullscreen.  Moved off it to look around, **Hold OK** on any channel has **Watch (the channel in the window) fullscreen** at the top, for remotes without a Play button.  If you prefer one press, set **Settings > Guide > OK on a channel in the Guide** to *Fullscreen right away*.
- **▶** moves forward in time; **◀** moves back, and on "now" it opens the groups.  Held, they step slowly for the first second so you can stop where you want, then speed up; a held **◀** never opens the groups: it pauses at now, then keeps going back to show what was on, on any channel (playing it needs catch-up).  **Back** returns to now.  Held **▲ ▼** speed up too, three channels at a time after a second and a half.
- **⏩ Fast forward** and **⏪ Rewind** jump a whole screen of the guide (two and a half hours unless Guide time shown says otherwise) at a time.  Rewind goes back only as far as the channel's catch-up.  **Back** returns to now.
- When the guide shows another day, the time bar says which ("Tomorrow 8:00pm"), and the day shows at midnight.
- Each group remembers where you were: leave it and come back, and you are on the same channel (and the same time, if you were looking ahead).
- Programmes you can replay carry a **↺** catch-up mark.
- **OK** on a future programme sets a reminder; on a past catch-up programme it replays it.
- **Hold OK** opens: Watch fullscreen, Play in the window, Earlier programmes, Remind me, **Jump to…**, Jump to now, and Channel options (favorite, copy to group, hide, rename).  The channel and time are under its title.
- **Holding ◀ or ▶** moves through the programmes, faster the longer it's held; after a couple of seconds it moves a whole day at a time (the same time the next or previous day), as far as the guide or the channel's catch-up goes.
- **Save to Recordings** (Hold OK on a programme that has already been on, on a channel with catch-up) downloads it from catch-up into Recordings, filed like a recording: TV/<Show>/<Show> - <the day and time it was on>.  It goes one at a time with your other downloads.  A channel whose catch-up comes as HLS pieces can't be saved this way yet.
- **Jump to…** goes straight to tonight, late tonight, tomorrow morning or tomorrow night, or any later day the guide has (then a time: morning, midday, afternoon, evening, prime time or late night).  On a channel with catch-up it also lists earlier today and the days before.  It can be put on a button too (Settings > Remote and buttons).
- The details above the guide show the season and episode, and **NEW**, **REMINDER** and the kind of programme (Sports, News, Kids) when your guide says so, or the title or channel makes it plain.  A title too long for its box scrolls across on the programme you are on.
- **Colour by category** (Settings > Guide) gives movies, sports, news and kids' programmes a short coloured bar in the guide, with what each colour means at the top right.
- **No guide for this channel** (in **Hold OK** on a channel with no guide) is for a channel that will never have one: a radio stream, a camera, an event slot.  It stops saying "No guide information" and guide matching and public fill-in leave it out.  **Look for a guide again**, in the same place, undoes it, and **Settings > Guide > Channels with no guide wanted** lists them all.

<p align="center"><a href="media/guide.mp4"><img src="media/guide.gif" width="100%" alt="Moving around the guide"></a></p>
<p align="center"><sub><a href="media/guide.mp4">Watch the MP4</a></sub></p>

<details>
<summary><b>More guide screenshots</b></summary>
<p align="center">
  <a href="https://tivibro.app/view/#tv-guide"><img src="screenshots/tv-guide.png" width="49%" alt="Guide"></a>
  <a href="https://tivibro.app/view/#tv-guide-preview"><img src="screenshots/tv-guide-preview.png" width="49%" alt="Preview in the window"></a>
</p>
</details>

Where the guide comes from (your provider, your own sources, public fill-in, and how channels are matched) is explained at the top of [Settings: Guide](#settings-guide).  How it looks is under [Settings: Appearance](#settings-appearance): two-line programmes, dimming past programmes, how "now" is marked, logos only or names too, and catch-up marks.  Where your playlist has the same channel more than once, a small quality tag (**FHD**, **HD**, **SD**, **4K**) tells the copies apart.

**Not playing lately.**  A channel whose last two tries both failed, while the playlist's other channels play, gets a small amber tag: **not playing** in the guide's channel column, **not playing lately** on the Channels screen and in the phone app.  It's usually the provider: the channel may be off air or moved.  The tag goes the moment the channel plays again, and after three days on its own.

### Groups and the menu

Your groups sit right beside the guide: **Favorites** and your own groups first, then **All channels**, then your provider's groups.  Moving through the list updates the guide behind it.  **OK** or **▶** opens a group, on the channel playing when it's in it, else at the top, at what's on now; **Hold OK** gives group options (rename, hide, sort, block).

**The side menu** (◀ from the groups) lists the screens in three parts, **Watch**, **Library** and **More**, over a dimmed screen.  Beside **Sports** it says how many games are live now, beside **Recordings** how many are recording, and **Settings** has a dot when a newer TiviBro is waiting.  What's playing shows at its foot, with how far along it is.

**Merge groups.**  Providers often split one thing over several groups (four NHL groups).  **Hold OK** on a provider group > **Merge groups into this…** lists the other groups, the ones with a word in common first: tick them with **OK** and choose **Merge**.  Their channels show in that group, after its own, and new channels the provider adds to them come along.  **Split back into N groups** undoes it.  In the web editor (on the phone too), it's **⋯ > Merge groups into this…** on a group.  **Settings > Channels and groups > Merge groups** does several at once, on the TV or in the phone app: tick the groups, then choose **Into a new group…** (you name it), **Into one of them…** or **Into another group…**.  Groups merged now are listed there with **Split**.

**Sort a group.**  **Hold OK** on a group > **Sort channels…** picks that group's own order: **Next event first**, the provider's order, A to Z, Z to A or channel number.  Next event first suits sports and PPV groups (merged ones too): channels whose names carry an event on now come first, then the ones starting soonest, and the ones with nothing on last.  It updates every few minutes as events start and end.  **Settings > Channels and groups > Sort each group** sets the order of every shown group in one place, on the TV or in the phone app.

**Rename groups.**  **Settings > Channels and groups > Rename groups** lists every group: OK on one to type a name of your own (the phone app's keyboard is easiest).  A renamed group says what the provider calls it, and an empty name goes back to that.

**My teams** sits near the top while a game is on or coming up.  Between games it moves down under your groups and **All channels**, still there to open (it says when the next game is).  In it, a channel that carries your team's game later, like a regional sports network, says **Next game 9:00pm: …** up to the game, the way team channels do.

**Recently added** lists channels that are new in your playlist since it last loaded, newest first, and they carry a **NEW** tag in the lists for a week (change it, or turn it off, under **Settings > Channels and groups > Recently added channels**).

Long lists: **CH + / −** moves a page at a time everywhere, and holding **▲** or **▼** speeds up the longer you hold it, so the end of a 5,000 channel group is a few seconds away.

**◀** or **Back** from the groups opens the menu: **Guide, Channels, Movies, Shows, My media, Search, Edit on phone, Settings**.  Movies and Shows appear only when your provider has them, and **My media** once you add a source.  **Edit on phone** isn't a screen: it turns on the [web editor](#turning-on-the-web-editor) and shows its QR code over whatever you're watching.

<p align="center"><a href="media/groups.mp4"><img src="media/groups.gif" width="100%" alt="Groups and the menu"></a></p>
<p align="center"><sub><a href="media/groups.mp4">Watch the MP4</a></sub></p>

<details>
<summary><b>Screenshots</b></summary>
<p align="center">
  <a href="https://tivibro.app/view/#tv-groups"><img src="screenshots/tv-groups.png" width="49%" alt="Groups"></a>
  <a href="https://tivibro.app/view/#tv-menu"><img src="screenshots/tv-menu.png" width="49%" alt="Menu"></a>
</p>
</details>

The **Channels** screen (in the side menu when **Channels screen in the menu** is on, or **Green** in the guide) is the same list in TiviMate's classic layout: groups on the left, channels in the middle, the preview and details on the right.  Resting on a channel plays it in the preview (**Preview on the Channels screen**); **OK** goes fullscreen.  Or set **OK on a channel in the Channels screen** to *Preview first, then fullscreen*, as the guide can: the first **OK** plays it in the window, the second goes fullscreen.  **Left and Right in the channel list** set to *A page down and up* makes **Right** a page down and **Left** a page up, like a satellite box (for remotes without **CH +** and **CH −**); **Left** at the top, or **Back**, goes to the groups.  Pick which screen opens first with **Start screen**.  With **Channels screen layout** on *Groups as a bar over the channels*, the group column goes: the group's name sits over a wider channel list with its neighbours either side, **Left** and **Right** change the group, and **Back** opens the menu bar.

<p align="center">
  <a href="https://tivibro.app/view/#tv-channels"><img src="screenshots/tv-channels.png" width="100%" alt="The Channels screen"></a>
</p>

### Watching fullscreen

- **▲ ▼** or **CH + / CH −** change channel.  An info bar shows the channel (**LIVE** when you're watching it live), what's on now with its start and end either side of the bar and the minutes left, and **Up next** in a card on the right.  It names six buttons at most, then **+4  more on Info**: the button that opens the full info, which names them all.  Pressed again while that bar is up, they keep changing channel.  With the bar opened yourself (**Info**, or **▶**), **▲** moves onto its timeline on a channel you can go back on (catch-up, the rewind buffer or a recording).
- **The screensaver waits.**  While a channel, a movie or episode, My media or catch-up plays, TiviBro asks the TV to hold off its screensaver (a homebrew one such as Aerial too).  It also waits for a minute and a half after something last played (so a reconnect or a channel that won't play doesn't let it in), and for 3 minutes after you last pressed a button, including on the phone app, whose presses the TV doesn't count.  When nothing plays, playback is paused, or you are in another app, TiviBro's own [screensaver](#screensaver) comes on (and holds the TV's back for its first hour); with it turned off, the TV's screensaver comes on as usual.
- **▶** shows the full programme info.  **Yellow** jumps back to the last channel.  **Green** goes back to the TV guide.
- **Hold Yellow** (**Hold Green** with the Magic Remote profile) brings up your **recent channels** as a strip along the bottom: the pinned ones first, then the last ones you watched (the first marked **Last**), each with what's on, its progress and when you watched it; the highlighted one says what's next.  **◀ ▶** move, **OK** watches, **Hold OK** pins one to the front (up to three) or takes it out of Recent, and the **All recent** tile at the end opens them all as a grid of cards under the highlighted channel's programme in full (arrows move, **OK** watches, **Hold OK** pins or removes, **Back** closes).  In the Recent group itself, each channel says when you last watched it, the info beside the preview adds your time on it this week, and its options (or the chips over the list) show **Today**, **This week** or **Most watched**.
- **Info again** (or **OK** again, when OK is set to show the info bar) shows what's on in full, with a row of **quick actions** under it: Pause, Record, From start, Favorite, Audio and Subtitles when the channel has them (Pause stays up so Play is right there) (or the first six of your own order under **Settings > Remote and buttons > Quick menu buttons**), then **More**, which shows every quick action there as more pills.  **◀ ▶** pick one, **OK** does it, **▼** opens your recent channels, **Back** closes.
- The info panel shows the **poster** of what's **Up next** in its card when it's a movie or series TMDB knows, and a small **Dialogue boost** chip beside the group while dialogue boost, night mode or even volume is on.  During a football game ESPN is following, it also shows the down and distance, who has the ball, the last play and where the ball is, drawn on a field (Settings > Playback > **Game drawing in the info panel** turns it off, for hockey and basketball too).  ESPN usually runs ahead of a stream, so for the channel you're watching the field waits about 75 seconds behind ESPN, plus however far you're paused behind live, and doesn't show a play before you see it.  It shows up about a minute and a half after you tune in.  A listing that names both teams finds its game whether or not you follow them.  When a station's listing says only "NFL Football" and its network has two games on with neither team local (a FOX doubleheader, say), the description usually names the game ("The Seahawks host the Giants...") and TiviBro goes by it.  When nothing tells which it is, **Hold OK > Which game is this?** picks it for that game, and watching the channel from a game's page on the Sports screen does the same.  The Sports screen's cards show a small field too, with a football by the team that has the ball, and a game's page shows it in its banner under the score, with the last play over the box score.  Hockey, basketball (NBA, WNBA and college) and soccer games draw the same way: a rink with each team's shots and goals at the end it attacks, a court with makes and misses, or a pitch with goals, shots on and off target and blocked ones, and the newest shot circled.  A baseball game shows a diamond with the runners on base, the count and the outs, where the latest balls in play went and the last pitch's speed.  They show in the info panel, the guide's details, the cards and a game's banner.
- **Hold OK** (or **OK > Channel guide**) lays the channel guide over the video: the group's channels with what's on now.  **OK** on another channel switches to it and keeps the channel guide open so you can keep browsing; **OK** on the channel that's already playing closes it.  **◀ ▶** change group.
- **OK** opens the **quick menu**, with your recent channels below; **▲ ▼** go between them.  Its buttons: Channel guide, From start (catch-up channels), Favorite, TV guide, Other versions (when the channel has them), Scores (while one of your teams is playing: turns your teams' score corner on or off), Captions, Aspect, Sleep timer, Stream info and Reconnect.
- **Closed captions**: **Captions** in the quick menu turns them on or off for every channel, like a TV's CC button (also **Settings > Audio and subtitles > Closed captions**, with a caption size).  They show in fullscreen when the channel sends them, which most US channels do.  Not with the TV player (Settings > Playback > Player engine); **Stream info** says whether this channel has captions.  Pick which buttons appear, and their order, under **Settings > Remote and buttons > Quick menu buttons**: **Hold OK** on one to move it (or drag ≡ in the phone app).  **Options** (Red) lists the same player rows in that order too.
- **Red** opens options for the channel: favorite, copy to group, other versions, watch from start, catch-up, rename, assign guide, hide, aspect and sleep timer.  **Hold OK** opens the channel guide over the video.
- **Stream info** (quick menu) shows the channel, how much is buffered (and the most this channel has reached), how long it took to start (the first video data, the first picture, then the start-up buffer), the buffer profile, the player in use, the picture's resolution, the bitrate and catch-up, updating while it's open, with the buffer gauge at the top right.  Any button can open it: **Stream info and buffer** under **Settings > Remote and buttons**.  **Dialogue boost** can have a button of its own there too.  So can **Back to the channel**, in the channel list and the guide: the channel playing goes fullscreen, or the last one when nothing plays.  **Sleep timer** stops playback after 15 minutes to 2 hours.  **Aspect** sets the shape of the picture for this channel (or this movie or episode), or for all of them:
  - *Original*: the picture's own shape.  *Fill*: stretched to fill the screen.  *Zoom*: fills the screen, edges cropped.
  - *4:3*: shown 4:3 with bars at the sides.  *14:9*: a little wider than 4:3, with thin bars at the sides, for a picture that looks squeezed but not by a whole 16:9.  *16:9*: for a 16:9 picture squashed into 4:3, which some channels send.
  - *21:9*: a 2.35:1 film with black bars above and below fills the screen; the sides are cropped.
  - *4:3 to 16:9*: a 4:3 picture, or a 4:3 picture with black bars at the sides, stretched out to fill a 16:9 screen.
  - *Film shape…*: any other wide film inside the picture fills the screen, sides cropped: 1.85, 1.90 (IMAX), 2.00, 2.20, 2.39 (most wide films) or 2.76, or type your own (from 1.50 to 3.00, or like 64:27).
  - *Stretch wider…*: each pixel drawn wider by a factor (×1.10 to ×1.78, or type your own from 1.05 to 2.00), the height kept, for a picture squeezed sideways whatever its shape says.  Past the screen's width the sides are cropped.
  - Each channel, movie and episode remembers its own choice; **Use this aspect for everything** makes it the default.  The shapes past Zoom need the picture to be scaled by TiviBro; with the TV player (Stream info says which player is in use) some TVs keep the picture as it was, and the menu says so.  On some pictures two shapes come out the same (on a 4:3 picture, Fill, 16:9 and 4:3 to 16:9 all fill the screen); the menu says which, and the Aspect button skips them.

<p align="center"><a href="media/zap.mp4"><img src="media/zap.gif" width="100%" alt="Changing channels, info and the quick menu"></a></p>
<p align="center"><sub><a href="media/zap.mp4">Watch the MP4</a></sub></p>

<details>
<summary><b>Screenshots</b></summary>
<p align="center">
  <a href="https://tivibro.app/view/#tv-fullscreen"><img src="screenshots/tv-fullscreen.png" width="49%" alt="Fullscreen with the info bar"></a>
  <a href="https://tivibro.app/view/#tv-quick-menu"><img src="screenshots/tv-quick-menu.png" width="49%" alt="Quick menu"></a>
  <a href="https://tivibro.app/view/#tv-info"><img src="screenshots/tv-info.png" width="49%" alt="Programme info"></a>
  <a href="https://tivibro.app/view/#tv-mini-guide"><img src="screenshots/tv-mini-guide.png" width="49%" alt="Guide over the video"></a>
</p>
</details>

The options menu, stream info, sleep timer and aspect:

<p align="center"><a href="media/options.mp4"><img src="media/options.gif" width="100%" alt="Options, stream info, sleep timer and aspect"></a></p>
<p align="center"><sub><a href="media/options.mp4">Watch the MP4</a></sub></p>

<details>
<summary><b>Screenshots</b></summary>
<p align="center">
  <a href="https://tivibro.app/view/#tv-options"><img src="screenshots/tv-options.png" width="49%" alt="Options (Red)"></a>
  <a href="https://tivibro.app/view/#tv-stream-info"><img src="screenshots/tv-stream-info.png" width="49%" alt="Stream info"></a>
  <a href="https://tivibro.app/view/#tv-sleep"><img src="screenshots/tv-sleep.png" width="49%" alt="Sleep timer"></a>
  <a href="https://tivibro.app/view/#tv-aspect"><img src="screenshots/tv-aspect.png" width="49%" alt="Aspect"></a>
</p>
</details>

**Smooth playback.**  TiviBro picks a player per stream (MPEG-TS, the TV's own player, or HLS) and falls back automatically if one struggles.  It remembers what each channel needed, after a restart too: a channel that only plays as HLS or on the TV's player starts that way at once, and one that ran dry keeps the bigger cushion it earned.  A channel trickling in at under half its speed is reconnected while there is still a cushion, with the last picture kept on screen.  It watches for frozen pictures and reconnects on its own, with a short wait that grows between tries.  On a channel that keeps running dry it holds a bigger cushion before playing again (shown as *Buffering NN%*), and lets it shrink back once the stream settles.  It also rides out providers that jump their timestamps, briefly refuse connections, or send corrupted data.  If a provider is slow or your Wi-Fi is weak, try **Settings > Playback > Buffer profile**, or switch the **Stream format** between MPEG-TS and HLS: for every channel in Settings > Playback, or for one channel by holding OK on it (or **Options** while it plays) and choosing **Stream format…** (Automatic, HLS or MPEG-TS).  The channel starts again in the format you pick, and Settings > Playback lists the channels that have their own, with a way to clear them.  The same way, **Player…** picks the TV's own player or TiviBro's for that one channel (the TV's is often steadier; audio sync, live pause and some subtitles need TiviBro's), and Settings > Playback lists those channels too.

It tries hard never to just stop:

- **Wi-Fi drops:** it waits for the network ("No network.  Waiting for it to come back") without using up its retries, and reconnects the moment the TV is back online.
- **A channel keeps failing:** it tries the TV's own player and the provider's HLS version of the channel, then keeps retrying with a message on screen (every 6 seconds for the first few minutes, then every 15, for up to 20 minutes), so a channel that comes back after a provider hiccup recovers by itself.
- **A channel stops working for good:** if your playlist has the same channel more than once (in another quality, another group, or a copy you hid), TiviBro switches to the next version and tells you, steadiest quality first: Full HD, HD, unmarked, 4K, then SD.  If every version fails, the provider itself is probably down, so it goes back to the channel you chose and keeps retrying.  Set this under **Settings > Playback > When a channel stops working**: switch by itself, ask you, or just keep retrying.  More in [Other versions of a channel](#other-versions-of-a-channel).
- **A channel never starts:** after a couple of quick retries it says plainly whether the provider is refusing it or the TV can't decode it.  **OK** tries again.
- **Paused live TV:** a short pause carries on where you left off.  After a long pause TiviBro lets the connection go (the provider would drop it anyway) and **Play** brings you back to live.
- **Movies and catch-up** pick up from the same spot after a dropped connection, and when you leave TiviBro (Home button, another input) and come back.

**HDR, Dolby Vision and sound formats.**  TiviBro reads what each stream is before the picture starts: from the HLS playlist, from the MPEG-TS stream, or for movies from your provider's details.  The info panel shows it, for example *4K  HEVC  Dolby Vision 8  E-AC-3 5.1*, and movie details show it before you press play.

- **Dolby Vision** plays through the TV's own player, which switches the screen into Dolby Vision itself.
- **HDR10 and HLG** stay on TiviBro's built-in player by default, for its steadier buffering.  If HDR pictures look grey or washed out, set **Settings > Playback > HDR and Dolby Vision** to *TV player for all HDR*.
- **HEVC, AV1, AAC, Dolby Digital (AC-3) and Dolby Digital Plus (E-AC-3, Atmos)** play on webOS 6 and later TVs.  Anything the built-in player can't decode moves to the TV's player automatically.
- **DTS, Dolby TrueHD and FLAC surround:** some sound the TV can't play at all.  TiviBro converts it for you, see [Sound the TV can't play](#sound-the-tv-cant-play).
- **Settings > System > What this TV can play** lists every format and which player handles it on your TV.

### Multiview: up to four channels

Watch two or four channels at once, like several games.  In fullscreen, open the quick menu and choose **Multiview**, or hold OK on a channel and choose **Watch in Multiview**.

- The box with the sound icon is the channel you hear.  It plays as normal video, as smooth as fullscreen.
- The other boxes are live video without sound, made by the network helper on the TV: up to 30 frames a second with two boxes, up to 20 with four.
- **Green** picks the layout: **Side by side** (two boxes), **Picture in picture** (one channel fills the screen, a small one in the corner over it), **One big, two small**, or **Four boxes** (a grid of 2 by 2).  Adding a channel when every box is full moves up a layout by itself.  A layout with fewer boxes works once only that many channels are left (take the others out with **Yellow**).  Multiview opens with two channels in the two-box layout you used last.
- In **Picture in picture** and **One big, two small**, the big box always has the sound: **OK** on a small box swaps its channel into the big one.
- **◀ ▶ ▲ ▼** move between the boxes.  **OK** on another box gives it the sound.  OK on an empty box picks a channel for it in a small guide over the boxes, both still playing: your groups on the left (Favorites, Recent and the rest, as in the guide, with **Search by name** at the top), the group's channels on the right with their logo, what's on now with how far in it is, and what's next.  **◀ ▶** move between the two lists, **OK** picks, **Back** closes.  It opens on the box's own group and channel.
- **CH +** and **CH −** step the box to the next or previous channel of its group, skipping channels already on screen (quick presses add up and tune once).  **Red** picks another channel, and **Yellow** takes it out.
- **Blue**, **Play**, **Back**, or OK on the box with sound go fullscreen on that channel.  Multiview in the quick menu brings the same channels back.

<p align="center"><img src="screenshots/tv-multiview.png" width="70%" alt="Multiview: two channels side by side"></p>

Good to know:

- Each box uses one of your provider's connections, as watching a channel does.  A login that allows one connection can't show a second channel, and four boxes need four (TiviBro says so when a login has none left).  Settings > Playlists and accounts shows how many yours allows.
- On an Android TV or Fire TV box every box is real video, and OK moves the sound between boxes without tuning again ([On an Android TV or Fire TV box](#on-an-android-tv-or-fire-tv-box)).
- webOS lets an app play one video at a time, so on an LG TV only the box with sound is real video.  The other is made on the TV's processor, a little behind (about a third of a second).
- It needs the network helper and the converter TiviBro uses for sound the TV can't play (it comes with TiviBro).  It works on any webOS TV, rooted or not; newer TVs (a 2022 C2 and later) make the smoothest pictures.

### DASH channels and protected channels

Some M3U playlists, the ones made for Kodi or TiviMate, have MPEG-DASH channels: an address ending in `.mpd`, or `#KODIPROP` lines saying `manifest_type=mpd`.  TiviBro plays them with its DASH player, which it loads the first time such a channel plays, and falls back to the TV player.

A DASH channel can also be protected, with its licence in `#KODIPROP:inputstream.adaptive.license_type` and `license_key` lines:

- **ClearKey** with the keys in the playlist (`license_key=` a key ID and key, `kid:key` in hex or base64, several separated by commas, or the JSON key set) plays on any TV that plays DASH.  A key server address works too: TiviBro reads its keys whatever form it answers in.
- **Widevine** and **PlayReady** send TiviBro to the licence server in the playlist, with the headers it gives (and the channel's own, through the network helper).  Kodi's full form works too, `URL|headers|request|answer`, for servers that want the request wrapped (`R{SSM}`, `b{SSM}`, `B{SSM}`, `D{SSM}`) and answer the licence wrapped (`B`, `JBlicense`, `BJlicense`, `HB`).  Whether it plays depends on the TV: many LG TVs support Widevine in apps, some don't, and some providers only give licences to their own apps.

When a protected channel won't play, TiviBro says so ("This channel is protected (Widevine), and this TV could not play it") instead of trying again and again.

### Sound the TV can't play

LG TVs from 2020, 2021 and 2022 (webOS 5, 6 and 22, including the C1 and C2) can't play **DTS** sound at all.  No LG TV plays **Dolby TrueHD** or **Apple Lossless (ALAC)**, and **FLAC** with more than two channels doesn't play either.  Many movie files have one of those as their only sound, so they play with no sound.

TiviBro checks the sound before a movie, episode or My media file starts:

- **Another audio track the TV can play**, in the same language (or your **Audio language**): TiviBro plays that one.  Nothing to convert.
- **Only sound the TV can't play:** the network helper converts it to **Dolby Digital (AC-3)** while you watch, and TiviBro says so once ("Converting DTS audio for this TV").  The picture isn't touched, only the sound.  5.1 stays 5.1; 7.1 becomes 5.1.  It works with a soundbar or receiver too, since every one of them takes Dolby Digital.
- **Seeking** in a converted movie takes a moment longer than usual: the conversion starts again from the new spot.  The time, the progress bar, where you left off and subtitles all keep the movie's own time.
- **Audio track** in the quick menu lists the movie's own tracks.  Picking another one the TV can't play converts that one instead.

**On a rooted TV** (the Homebrew Channel), **Settings > Audio and subtitles > Decode DTS and TrueHD on the TV** puts the decoders LG left out back instead, so DTS (DTS-HD MA too) and Dolby TrueHD play at full quality, 7.1 included, with nothing converted.  This is the work of the [DTS Restore Plus](https://github.com/josippapez/dts_restore_plus) project by josippapez: TiviBro downloads their package (about 31 MB), runs their check that this TV's firmware is one they have verified, and turns it on, so there is no second app to install.  A TV they haven't verified is left alone, and the setting says why.  Turning it on or off restarts the TV's video player for a moment; off puts everything back as LG made it.  If you already use their **DTS Enabler** app, TiviBro sees it and plays DTS and TrueHD as they are; turn it off in that app.

### USB headphones and speakers

**On a rooted TV** (the Homebrew Channel), **Settings > Audio and subtitles > USB sound output** turns on the **USB Device** sound output that LG built into its TVs but offers on one model only.  Plug in USB headphones, a USB headset or a USB speaker (or a USB sound card) and the TV switches its sound to it, for every app, not only TiviBro.  It shows up in LG's own **Settings > Sound > Sound Out** menu, the TV's volume buttons and the device's own buttons work, and lip sync is kept.  Unplug it and the sound goes back to where it was.  **Send sound to the USB device** switches to one that was already plugged in, and **Play a test tone** checks the left and right sides.  USB sound is stereo: surround is folded down, nothing is passed through to a soundbar, and LG's sound modes are off on this output.  Some USB devices may not work, as LG itself says.  TiviBro shares this switch with the [USB Audio](https://github.com/ohmybahgosh/WEBOS-USB-AUDIO) homebrew app (the same script, from the same developer): while either wants it, it stays on, and turning it off in both puts the TV back as LG made it.  Uninstalling either app drops only its own part at the next start.  On webOS 26, where LG moved this switch to another of its settings services, the same script turns it on the new way (it adds its switch on a copy in memory, LG's own files never change), and the status line says **webOS 26 method**.

The conversion uses the **audio converter**, a small program (about 2 MB) that comes with TiviBro.  The network helper unpacks it onto the TV's storage the first time it runs, so there is nothing to download or answer.  (A copy of TiviBro built without it downloads it once from TiviBro's releases on GitHub instead: a movie that needs it asks first, and **Settings > Audio and subtitles** can get it or remove it.)  A converted movie plays in TiviBro's own player, as live channels do, with its picture untouched.  It is turned off or on with **Settings > Audio and subtitles > Convert audio the TV can't play**.

Live channels with sound the TV can't play are converted the same way, when the stream says what its sound is.

### Audio sync: sound ahead of or behind the picture

Some channels and files arrive with the sound a little early or late, so lips and words don't match.  While it plays, open **OK > Audio sync** (or **Options (Red) > Audio sync**).  A bar along the bottom keeps the picture in view and says what's set, "Sound 120 ms later" or "Sound 80 ms earlier".

- Watch someone talking, a close-up of a news reader is best.  **Hear the words before the lips move?**  Press **▶**: the sound comes later.  **Lips move before you hear them?**  Press **◀**: the sound comes earlier.
- **◀ ▶** move it 20 ms at a time, **▲ ▼** 100 ms.  **Yellow** (or **Hold OK**, on a remote with no Yellow) puts it back to how it's sent.  **OK** or **Back** closes the bar.
- A second after your last press the stream starts again with the new timing, so you hear the change at once.  Keep going until a "p" or "b" lands as the lips close.
- It's kept for that channel, or that movie or episode, and used every time it plays.  **Settings > Audio and subtitles > Forget audio sync** clears them all.
- Audio sync needs TiviBro's own player, so a channel with a delay plays on it even if **Playback > Player** is the TV's.  A movie file plays through the [audio converter](#sound-the-tv-cant-play) with its picture and sound copied.  A stream whose sound and picture come in one piece can't be moved apart, and the bar says so.
- To open it with one button, give **Audio sync** to Red, Green or Yellow in **Settings > Remote and buttons**.

### Dialogue boost and night mode

Voices clearer over music and effects, and loud scenes no louder than talk, free (Plex has this with Plex Pass).  While something plays, open **OK > Dialogue boost**, or set it in **Settings > Audio and subtitles > Dialogue**.

- **Dialogue boost:** Off, Low or High.  What both speakers share, where voices are mixed (and where a surround track's centre channel goes), is lifted, the low boom is trimmed and the voice band is brought forward.  High does more of each and narrows the stereo a little, on purpose.
- **Night mode:** loud scenes brought down and quiet talk brought up, for watching with the volume low.  It works with or without dialogue boost.
- **Even out the volume:** a loud advert or explosion brought down and a quiet scene brought up over a few seconds, so the volume can stay where it is.  With or without the two above.
- Both are off until you turn them on.  The TV plays sound in its own hardware, so TiviBro changes it before it gets there: while either one is on, the sound goes through the [audio converter](#sound-the-tv-cant-play) and comes back as stereo Dolby Digital, which every LG TV plays.  The converter downloads the first time it's needed.
- While it's on, a channel takes a second or two longer to start, the rewind buffer isn't used (the converter reads the channel itself), and sound that normally goes straight to a soundbar (passthrough) arrives as stereo.  Turn them all off to get all of that back.  Changing it while something plays starts it again with the new setting.

### Other versions of a channel

Many playlists carry the same channel several times: in Full HD, HD and SD, in two groups, or as a backup copy.  TiviBro recognises them by name and treats them as versions of one channel.

- Lists and the guide show a quality tag (**FHD**, **HD**, **SD**, **4K**) beside each copy.
- **Other versions…** (**Hold OK** on a channel, or the **Red** options while watching) lists the other copies with their quality and group, hidden copies included.  The quick menu has an **Other versions** button too.  **OK** switches to one.
- **When a channel stops working,** TiviBro switches to the next version by itself and says so ("Nova News 24 isn't working.  Switched to Nova News 24 (HD)"), steadiest quality first: Full HD, HD, unmarked, 4K, then SD.  This only happens once the player has run out of retries, so a short hiccup never moves you.  If every version fails, the provider itself is probably down: TiviBro goes back to the channel you chose and keeps retrying until it returns.
- **Hidden copies count.**  Hiding the extra copies (in the set-up tour, Smart clean-up or by hand) only takes them out of your lists: they are still used as backups and listed under Other versions.  Only a copy you **block** with the parental PIN is never switched to.
- **One TiviBro missed?**  **Hold OK** on the channel > **Other versions** > **Link another version…** (just **Link another version…** when it has none yet): type part of the other copy's name and pick it.  It's linked both ways, shown as "linked by you", and used as a backup too.  **Unlink a version…** takes it back out.
- **East and West feeds are not versions of each other.**  They run hours apart, so TiviBro never switches from one to the other by itself.
- **Settings > Playback > When a channel stops working** chooses between switching by itself, asking you first, or just retrying.

<p align="center"><a href="media/versions.mp4"><img src="media/versions.gif" width="100%" alt="Other versions of a channel"></a></p>
<p align="center"><sub><a href="media/versions.mp4">Watch the MP4</a></sub></p>

<p align="center">
  <a href="https://tivibro.app/view/#tv-versions"><img src="screenshots/tv-versions.png" width="32%" alt="Other versions of a channel"></a>
  <a href="https://tivibro.app/view/#tv-quick-versions"><img src="screenshots/tv-quick-versions.png" width="32%" alt="Other versions in the quick menu"></a>
  <a href="https://tivibro.app/view/#tv-failover"><img src="screenshots/tv-failover.png" width="32%" alt="Switched to another version by itself"></a>
</p>

### Event channels: pay-per-view and sports passes

Pay-per-view, league passes (NFL, NBA, NHL, MLB), college sports and one-off match channels often have no guide at all.  The provider writes the whole listing into the channel name instead: "NCAAB 001 | NORTH FLORIDA @ CHARLESTON SOUTHERN (M) | 12.18 11:00 AM | ESPN+".  That is long, gets cut off, and is hard to read in a list.

TiviBro reads those names:

- **Short channel names.**  The list shows the channel's own tag, "NCAAB 001", "PPV 03", "BigTen 01" or "ESPN+ 20", with the event on the line under it.
- **The event in the guide, at its time.**  Before it starts the guide says **Starts 7:30 PM: Kings vs Pelicans** (or **Starts Sat 9:00 PM** later in the week); during it, the matchup; for a few hours after, **Ended:**.  The info panel shows the details (league, sport, network) and the full original name.  A real guide for the channel always wins.
- **Events by time,** a group at the top of the list with every event channel that is on now or starts in the next two weeks, soonest first: what's on next, across all your passes, in one place.  **Hold OK** on it to turn it off.
- **Times are converted to your TV's time.**  Names that say ET, EDT, PT, CT, MT, UK, GMT, BST or CET are read in that zone ("2:00AM UK/9:00PM ET" uses the ET one), with daylight saving.  Names without a zone are read in the provider's time zone, or the one you pick in **Settings > Channels and groups > Event channels**.

It understands the usual ways providers write these: "Oct 29 7:30 PM", "Sat 15th Aug 8:00PM", "Saturday, 31 October 2026 12:30", "12.18 11:00 AM", "14/08", "2026-02-08 10:40", a time on its own for today, and a time between two teams ("Stoke City 15:00 Swansea City").  On a real provider it read 1,250 event channels this way.  Your own channel names (**Rename**) always win.

<p align="center">
  <a href="https://tivibro.app/view/#tv-events-list"><img src="screenshots/tv-events-list.png" width="49%" alt="Events by time"></a>
  <a href="https://tivibro.app/view/#tv-events-guide"><img src="screenshots/tv-events-guide.png" width="49%" alt="Events in the guide"></a>
</p>

### My teams

Many providers have a group for each league's teams ("NFL TEAMS", "NHL TEAMS": "NHL | DETROIT RED WINGS") next to their league passes.  **My teams** gathers the games of the teams you follow into one group near the top of the guide:

1. **Games on now**, on every channel showing them: event channels ("USA NHL 02: WPG VS CAR"), league passes, sports networks and guide programmes ("NFL Football: Lions at Vikings").  A game's channels are listed together, so when one feed doesn't work the next is right there.
2. **Their next games**, starting within 6 hours (or 3, 12 or 24), soonest first, at the bottom.

Only games: the other team's own channel is left out (unless you follow both), channels in your own groups count even when their provider group is hidden, and a team's own channel is there while it shows a game, not when its guide says "Future events not found yet" or the next game is tomorrow night.  A show about one team (a pregame show, a team magazine) isn't a game.  Games a local station lists as "NFL Football", with the teams only in the description, count.

Between games the group stays, empty, and says when the next one is: "No games on now or in the next 6 hours.  Next: Detroit Red Wings at Florida Panthers, Tomorrow 7:00pm on NHL | DETROIT RED WINGS."

For now it covers the main North American leagues (NFL, NBA, NHL, MLB, WNBA and MLS), college football (the FBS schools, plus North Dakota State and Sacramento State) and men's college basketball (the same schools and the main Division I ones without FBS football: the Big East, the West Coast Conference, the Atlantic 10, the Missouri Valley, the Horizon League, the Ivy League and more).  Football and basketball are followed separately, so you can follow a school's football team, its basketball team or both.  A school counts by its full name ("Michigan Wolverines") anywhere, and by its name alone ("Alabama at LSU") where the listing says the sport.  A listing that names two schools but not the sport ("Purdue Boilermakers vs Michigan State Spartans") goes to the sport in season, and when both are, the school's other games that week decide: the same game listed elsewhere with its sport, then the fact that a school plays football once a week, usually on a Saturday.

**Cricket** sides can be followed too: the national sides (men's and women's apart) and the teams of the big T20 leagues (IPL, Big Bash, PSL, The Hundred, SA20, ILT20 and CPL).  Their matches come from ESPN and from your guide, where a listing needs a cricket word ("Test", "ODI", "T20", "cricket") so rugby's "Australia v England" isn't one.  **Formula 1** is followed as a whole (every driver is in every session): its sessions go to My teams with reminders, on the channels whose guide shows them.  **Formula 1 sessions** in [Settings: Sports](#settings-sports) picks which: the race only, qualifying, the sprints and the race (the default), or every session.  Follow either in Settings > Sports, or with **Green** on a match or a session in [Sports](#sports).

**Soccer** clubs and national teams can be followed too (**Settings > Sports > Soccer**): the clubs of the Premier League, LaLiga, Serie A, Bundesliga, Ligue 1, Eredivisie, Primeira Liga and Süper Lig, the other clubs in this season's Champions, Europa and Conference League, the national teams by region (the women's apart), and MLS.  Follow a club once for all its games: its league, its country's cups and Europe's cups.  From your guide, a listing needs the competition ("Premier League", "LaLiga", "Jornada") or a second club ("Arsenal v Chelsea"), and a national team needs a football word ("Friendly", "Qualifier", "World Cup"), so rugby's "England v Wales" and EuroLeague basketball's "Real Madrid v Barcelona" aren't games.  Highlights and previews aren't either.  **Green** on a game in **Sports** follows one of its teams.

If a club leaves all the competitions TiviBro covers, it stays under **Settings > Sports > Your teams** with **Not in this season's lists**.  Choose **Unfollow** to remove it, or leave it there and its games will appear again if it returns.

Women's college games, other college sports, junior and minor league teams, and other leagues, aren't in it yet.

A game on several channels keeps a row for each channel, and they all show it the same way: the two teams in full, the visitors first ("Michigan Wolverines at Oregon Ducks"), at the time most of those channels give.

Choose your teams in **Settings > Sports**.  It lists the leagues in your playlist (NFL, NBA, NHL, MLB, WNBA, MLS, College Football, College Basketball); open one and switch on your teams.  Teams with their own channel say so.  Or **hold OK** on a team's channel and choose **Follow the Detroit Red Wings** (in the phone app: press and hold the channel).  Your teams are kept in the settings, so they stay when you switch playlists.

**Remind me before their games** (off at first) sets reminders for their games the way the [watchlist](#watchlist) does: one per game, at its earliest start in the guide, however many channels carry it.  Overtime blocks and replays later that night get none.  Unfollowing a team takes its reminders with it.

TiviBro knows the teams by their full names ("Detroit Red Wings"), by short names when the league is clear ("Red Wings" on an NHL channel, or "Heat at Magic"), by city when the league is named ("NHL: Winnipeg vs Carolina"), and by abbreviations in event channel names ("WPG VS CAR" in an NHL group).  So "Magic Mike" on a movie channel is never a game, and junior and minor teams with the same names ("Parkland Rangers U15", "Providence Bruins") are left out.  **Hold OK** on the group for **Choose teams…** or **Turn off My teams**.

<p align="center">
  <img src="screenshots/tv-teams-guide.png" width="49%" alt="My teams in the guide">
  <img src="screenshots/tv-teams-page.png" width="49%" alt="Settings: My teams">
</p>

### Sports

**Sports** in the menu shows today's games with their scores and the teams' logos from ESPN, the Alpine skiing schedule from FIS, and which of your channels show them.

- **My teams** comes first: the games of the teams you follow this week, on now first.  Then **Live now**, every game being played, then a row for each league (today's games, or tomorrow's when it has none today).
- Each card has the two teams with their records (and in college, a ranked team's poll rank, like **#4**; the game's page says **Ranked #4**), the score and the clock, or when it starts, and the channel it's on.  A game none of your channels has says so, with the network that shows it.
- Channels come from your guide (a programme naming the two teams around the start, event channels and league passes included, the way My teams finds them) and from the national sports networks by name (ESPN, FS1, NFL Network, NHL Network and others).
- **OK** (or **Red**, or **Info**) opens the game's page (below).  **Hold OK** asks: a reminder, for a game that hasn't started, or watch it now on one of your channels that has it.  **Yellow** sets a reminder, **Green** follows one of the two teams, **Blue** picks the leagues: NFL, college football, NBA, college basketball, WNBA, NHL, MLB, MLS, the Premier League, the Champions League, LaLiga, Serie A, the Bundesliga, Ligue 1, Formula 1 and cricket.  OK on a row there shows or hides it, or moves it up, down or to the top.  On a TV in Spanish, Italian, German or French, that country's league, the Champions League and the Premier League are shown at first, and the US leagues are hidden.
- **The game's page**: the score in the two teams' colours, then **Watch on** your best channel, **Remind me**, **Follow**, and **Hide** or **Show** the score.  Under them the box score by quarter, period or inning with each team's leaders, every channel of yours that has the game (▼ to them, OK watches), and the standings of the teams' division or conference.  During a hockey, basketball or soccer game, **▼** also shows every shot so far, on a rink (goals as stars, missed and blocked shots as rings), a court (makes as dots, misses as crosses) or a pitch (goals as stars, on target as dots, off target as rings, blocked as crosses), with the last few in words.  During a baseball game it shows every ball in play on the field (home runs as stars, hits as dots, outs as rings) and the latest at-bat's pitches in the strike zone, with each pitch's type and speed.  **Back** from a game you watched from its page comes back to the page, and Back from the page to the same game on Sports.
- **In the guide too**: a listing that names only its league ("NFL Football", "Live: College Football" on a local station) shows the game, "NFL Football: Bears at Lions", with the score and clock under it in the details (and, for a football game being played, where the ball is on a field beside them), when it can be told for sure: the guide or its description naming the teams, the one game of that league on that network then (ABC, CBS, FOX or NBC), or, with several at once (Sunday afternoons on CBS and FOX), the one with a team from the station's own city, or the game another copy of the same station names then (the same call letters or city, as when your provider carries a station twice).  Otherwise it stays as the guide has it.  It works for the leagues shown on the Sports screen.
- **Soccer** in Europe: ESPN names its US broadcasters, so a game is also looked for in your guide, a programme at its time naming both clubs the way European guides write them ("Espanyol - Celta" for Celta Vigo at Espanyol, accents or not).
- **A programme naming only the league** at a game's time ("NFL: Sunday Night Football", "NHL Live", "Bundesliga: Konferenz"), on any channel, is offered too, after the channels that name the game and the networks ESPN names: it may be that game or another of the league's then.  Shows about the league (highlights, magazines, previews) are left out.
- **Cricket** has the internationals (Tests, ODIs and T20Is, men's and women's) and the big T20 leagues (IPL, Big Bash, PSL, The Hundred, SA20, ILT20, CPL and others) on now, just played and next.  The score is written as in cricket (**245/6 (42.3 ov)**) and the line under it says how the match stands (**India trail by 297 runs**, **New Zealand won by 6 wickets**).  It's shown at first on TVs set to India, Pakistan, the UK, Australia and other cricket countries; elsewhere turn it on with **Blue**.  A match is found in your guide (a programme naming both sides, a channel named after the match, or a cricket programme on a cricket channel at that time), since ESPN doesn't say which channel has it.
- **Formula 1** shows each session of a race weekend as its own card: the practices, qualifying, the sprint and the race, with their times and the first three of each session once it has run.  A session's page lists the whole weekend and the drivers' championship.  Your guide is searched for each session (an F1 programme naming it at that time).
- **Alpine skiing** shows World Cup races for today and the next six days.  In **Sports**, press **Blue**, then **Alpine skiing > Show Alpine skiing**.  The TV gets the calendar from [FIS](https://www.fis-ski.com/) through the network helper.  Only listings that identify the race on your channels are offered.  **On now** means the broadcast is on, not that the race is live.  Without a matching listing the card says **Time TBD**, and there is no Watch or Remind me button.  A reminder uses the broadcast time.  The TV and phone race pages both link to FIS.
- **Scores couldn't be loaded:** ESPN refuses many VPNs, and an ad blocker or a DNS filter can stop it too.  Turn that off or pick another VPN server, then press **OK** on **Try again**.  The screen also tries by itself about every 20 seconds.
- Scores update every 30 seconds while a game is live, and only while the screen is open.  Turn the screen off in **Settings > Sports > Sports in the menu**.

**In the phone app:** a **Sports** tab with the same rows; tap a game for its score, box score, leaders, standings and the TV's channels with it, then **Watch on TV**, **Remind me** or **Follow**.

**While you watch.**  When a team you follow is playing and you're watching another channel full screen, its **score** sits in a corner of the screen (top right unless you pick another under **Where the scores go**), kept up to date; several take turns.  It isn't shown for the game you're watching, since the broadcast has its own, and never over movies, shows, Plex, My media, recordings or catch-up.  **Alerts for my teams**: a close game near the end ("Pistons trail Raptors 102 to 105, 2:10 4th") asks whether to switch to it, wherever you are in TiviBro, and a final score says so (while a movie, a show or a replay plays, the final waits until it ends).  **Each team** (Settings > Sports) has every switch for one team: its score in the corner, its close-game alerts, its final score, reminders before its games, and **Hide scores**, which keeps its scores out of Sports, the corner and alerts until you show that game (for a game you recorded or will watch later; a game's page has it too).  Turning one off leaves the others, and your other teams, as they are.

### Radio

Radio stations in your playlist get a screen of their own: **Radio** in the side menu, under Sports.  A station is any channel your playlist marks as radio (`radio="true"` on its M3U line), a web radio link (Icecast or Shoutcast `.mp3`, `.aac`, `.ogg` or `.opus` streams, and `.pls` files that point to one), or any channel in a group whose name says Radio.  Tvheadend's radio channels count too.  They leave the channel lists, All channels, Favorites and the guide, so the TV guide stays TV.

On the left are the groups: **Favorites** and **Recent** (the stations among them), **All stations**, then each group with stations.  **OK** on a station plays it right there, with the list still in view, and the panel on the right shows its logo, its name, the song it's playing when the station sends it, and its sound (MP3 or AAC, its bitrate and genre).  **OK** on the station playing goes full screen: its logo, name and song large, moving a little every minute so nothing burns in.  **CH +** and **CH −** go through the stations of the group, and **OK** or **Back** come back to the list with the station still playing.  **Hold OK** or **Red**: Favorites, full screen, stop, and **More options…** (rename, logo, hide and the rest).  **Yellow** adds or removes a favorite, **Stop** stops the station, and leaving the Radio screen stops it too.

To keep radio stations in the channel lists like before, switch off **Settings > Channels and groups > Radio stations in their own screen**.

### Catch-up

Channels marked **↺** keep recent programmes on your provider's servers.

1. In the guide, press **⏪** (or **◀** past "now") to go back in time.
2. **OK** on a past programme replays it from the start.  **Hold OK** for more choices, including **Earlier programmes…** for a list by day.
3. While replaying: **◀ ▶** skip 30 seconds (keep pressing and each press jumps further), **▲ ▼** skip 5 minutes, **⏪ ⏩** jump further, **❙❙** pauses, and **Yellow** or **Back** returns to live.  **CH+ CH−** and the number keys change channel (live), **Red** has **Catch-up…** for another time on the same channel, and the player's other buttons (the guide, Settings) work as they do live.

When your guide has no past programmes for a channel (some providers' guides start at the current time), **Earlier programmes…** asks an Xtream Codes provider for that channel's past programmes instead.  When nobody has any (a channel with no guide at all), it lists the days of catch-up instead: pick a day, then an hour, and it plays from there, two hours at a time unless **Catch-up without a guide plays** (Settings > Playback) says otherwise.  In the guide, **OK** on a past time of such a channel plays from that time too: the focus there is a cell with the time it starts from.  When the guide has programmes for today only and the provider keeps more days, the list ends with **Pick a day and time** for the days before.

From live TV, **From start** in the quick menu restarts the current programme.  Step sizes are under **Settings > Playback > Catch-up and seeking**.

<p align="center"><a href="media/catchup.mp4"><img src="media/catchup.gif" width="100%" alt="Replaying a programme with catch-up"></a></p>
<p align="center"><sub><a href="media/catchup.mp4">Watch the MP4</a></sub></p>

<details>
<summary><b>Screenshots</b></summary>
<p align="center">
  <a href="https://tivibro.app/view/#tv-catchup-guide"><img src="screenshots/tv-catchup-guide.png" width="49%" alt="Past programmes in the guide"></a>
  <a href="https://tivibro.app/view/#tv-hold-menu"><img src="screenshots/tv-hold-menu.png" width="49%" alt="Programme options"></a>
  <a href="https://tivibro.app/view/#tv-catchup-play"><img src="screenshots/tv-catchup-play.png" width="49%" alt="Catch-up playing"></a>
</p>
</details>

### Recording, live pause and rewind

On a rooted TV (the Homebrew Channel) with a USB drive in, TiviBro records to the drive, into a "TiviBro Recordings" folder.  webOS keeps USB drives away from apps installed in developer mode, so recording to a drive needs root.

**Any TV can record to a network share instead:** a Windows or Samba share on a PC, Mac, NAS or router, or a WebDAV folder (Synology, QNAP, TrueNAS, Unraid, Nextcloud).  Add the share as a library in [My media](#windows-and-network-shares), then choose it in **Settings > Recording and live pause > Network share**.  TiviBro checks that it can write there, and recordings go into a "TiviBro Recordings" folder on it (at the top of a Windows share).  Live pause and the rewind buffer go there too, for hours instead of the 10 minutes the TV's own storage allows.  The TV does the recording, so it has to be on or in standby.

- **Record:** in the guide, Hold OK on a programme > **Record** (on now: until it ends; later: scheduled).  In fullscreen, **OK** opens the quick menu, which starts with **Pause**, **Rewind** and **Record**: that's the way on a Magic Remote, which has no Pause or REC button.  On a remote with **● REC**, that button records too.  A programme being recorded has a red dot in the guide (a ring when it's scheduled).
- **Record every episode:** in the guide, Hold OK on a programme > **Record every episode…**.  Choose its channel or any channel, every showing or new ones only, and how many to keep (all, or the last 1 to 50: older ones are deleted as new ones finish).  New ones only goes by the guide's "new" marks when it has them, else by episode number or description, so an episode recorded before isn't recorded again.  TiviBro schedules what it finds in the week ahead whenever the guide loads, and every half hour while it's open; the recordings themselves happen with TiviBro closed.
- **Custom recording:** in the guide, Hold OK on a channel > **Custom recording…** (or **New recording…** in Recordings' options, for the channel you watched last): a date, a start time, a length and a name, **Once** or on chosen days (every day, Monday to Friday, the weekend, or days you pick).  ◀ ▶ change a value; CH+ CH− change a time by an hour.
- **Recording rules** are listed on the Recordings screen: OK on one changes or stops it (what it recorded stays).  A rule's week of scheduled recordings is one row that opens to them.  In the phone app, a programme's **Every episode** and a channel's **Custom recording…** make rules too, and its Recordings screen lists them to change or stop.
- **More at once than your provider allows:** your provider's account says how many channels can play at once.  Recording by hand past that asks first, a rule leaves out what would go over (the Recordings screen says how many), and a scheduled recording that would go over is marked **LIMIT**.  Watching a channel uses a connection too.
- **Recordings** (side menu): Recording now, Scheduled, Recorded (a show recorded more than once is one row that opens to its recordings) and Didn't record, with the drive's free space.  OK watches from where you left off; Hold OK or Red: watch from the start, stop, cancel, delete, or select several to delete.  Recordings get their poster and plot from TMDB, or from TheTVDB without a token.  Watching one that's still recording, yellow goes to the channel live and Back goes back to Recordings.
- **For Plex, Jellyfin, Kodi and Infuse:** a finished recording moves to **TiviBro Recordings/TV/<show>** (named "Show - s01e02", or by date when the guide has no episode number) or, when TMDB says it's a film, **TiviBro Recordings/Movies/<title (year)>**.  Beside it go a .nfo with its title, plot, year, genre and channel, and TMDB's poster as poster.jpg.  Add the TV and Movies folders to your media server as a TV library and a Movies library.  The Recordings screen shows where each one is.
- **Format a USB drive** (rooted TVs): Settings > Recording and live pause > **Format a USB drive…**.  Pick the drive and a format, then confirm; everything on it is erased.  When it's done, the TV picks the drive up again by itself (if it asks whether to browse the drive's files, press Back).  Only if TiviBro says so, unplug it and plug it back in.
- **Format a USB drive** on a box: **Format a USB drive…** opens the box's own storage settings (Android formats drives itself, and a Fire TV opens its Settings).  Pick the drive there and format or erase it as portable storage.  Android mounts it again by itself.
  - **exFAT (recommended):** big files, and Windows, Mac and most TVs read it.  Unplugging it while it writes can damage what was being written.
  - **NTFS:** big files, and copes best with a power cut.  Good for big hard drives also used with Windows.  A Mac reads it but can't write to it.
  - **FAT32:** nearly everything reads it, old devices too, but files stop at 4 GB: big films won't download, and recordings come in parts.
- **Download a movie or episode** from your provider: Hold OK on it in Movies or Shows > **Download to the USB drive** (on an episode, **Download the rest of this season** too).  It shows under Downloading in Recordings, comes down as the provider has it (MKV, MP4...), picks up where it stopped if the connection drops, and is filed like a recording in Movies/<Title (Year)> or TV/<Show>, with its .nfo and poster.  It uses one of your provider connections while it downloads.  Downloads go one at a time: the rest wait in the list ("Waiting: one download at a time") and start in turn, so a whole season doesn't slow the TV down.  A FAT32 drive holds files up to 4 GB: use exFAT or NTFS for big films.  Convert to MP4 below works on downloads too.  With a [network share](#recording-live-pause-and-rewind) chosen, downloads go there when **Record to** is the share or there's no USB drive (**Download to the network share**), so a TV that isn't rooted can download too: on a Windows share a dropped connection picks up where it stopped, on WebDAV it starts the file over.  On an Android TV or Fire TV box it's **Download to this box**: it goes to the box's Movies folder (or the drive picked under **Drive** above), where Plex or Kodi on the box can see it and it stays if TiviBro is removed; Android keeps the .nfo and poster out of that folder.
- **Convert to MP4** (Hold OK or Red on a recording): one .mp4 with its title, plot, year, genre, show, season, episode and channel inside, which Plex, Infuse and Apple TV apps read.  Nothing is re-encoded, so it's quick (a few minutes for a long film) and runs in the background.  A recording in parts becomes one file.  If MP4 can't hold the channel's sound or picture, it's an MKV instead, with the poster inside.  The drive needs as much free room as the recording while it converts.  It plays in TiviBro as before; if you're watching it, the new file waits until you stop.
- **Pause live TV:** Pause keeps the channel (on the USB drive or the network share up to 2 hours; without either, up to 10 minutes in the TV's own storage) and Play carries on from there.  ◀ ▶ move back and forth in what's kept, Back goes live, and the info bar says how far behind live you are.
- **Rewind buffer** (off at first): keeps the channel you watch fullscreen on the drive or share the whole time, so ◀ goes back to something you just missed without pausing first.  Channels take a second or two longer to start.
- Recording and pausing the same channel share one connection to your provider.
- **Watch while it records:** a channel that's recording plays from the recording's own connection, a few seconds behind live, with ◀ back up to 10 minutes (it needs somewhere for live pause to keep it).  So on a provider that allows one connection you can still watch what's recording.  When every connection your provider allows is recording, choosing another channel asks first: watch a channel that's recording, stop a recording and watch this one, or try anyway.  Moving through the lists only says so.
- **On a network share:** a recording goes up in parts of about 10 minutes, so a dropped connection loses the end of one part, not the recording.  On a Windows share, one that's still recording plays right up to a few seconds behind; on WebDAV, up to the last finished part.  The Recordings screen says the share's free room (Windows shares).
- **If TiviBro closes or crashes:** recordings carry on (the recording helper runs on its own, as root), and it's started again within a minute if it stops while a recording is due.  A recording cut short by the TV turning off picks up again when it's back on, if its time isn't over, in a second part that plays on from the first.  A pause or rewind buffer ends with TiviBro: what it kept is deleted within 30 seconds, which also frees its provider connection, and anything left from a crash is cleared the next time.
- Settings > Playback > **Recording and live pause** has the drive, how early to start and how long to keep going after, deleting watched recordings, and the pause settings.

### Movies and shows

If your provider offers video on demand, **Movies** and **Shows** appear in the menu.  With an Xtream Codes login they come from the provider's movie and series lists.  With an M3U link they come from the list itself: its films (links to `/movie/` or to a video file) go to **Movies**, and its episodes (links to `/series/`, or named like "Show S01 E02") are gathered into shows in **Shows**, by season, instead of filling the channel list.  The list's groups become the categories.  The network helper keeps them on the TV, so a list with hundreds of thousands of titles still fits.

- Categories on the left (**Continue watching**, **My list**, **All movies**, then your provider's), titles in the middle, details and poster on the right.
- **Age ratings** (PG-13, TV-MA, 12, 16) show next to the year in a title's details: your provider's when it gives one, else TMDB's for your TV's region (with a TMDB token), as in My media, Movies on now and the guide.  Plex titles show Plex's own.
- **The home** (Settings > Movies and shows > **Opens on: Home**): the title you're on large over its backdrop, with poster shelves under it: Continue watching, My list, Recently added, Watched (the movies you've watched and the shows you've been watching, the latest first; last until you move it), TMDB's lists of your provider's titles (Trending, Popular, Top rated), and the categories you pin.  A **Top 10 on Netflix** shelf shows your provider's titles that were in Netflix's Top 10 in your region yesterday, in its order, with their place on the poster (charts from FlixPatrol, no token needed); **Red > Add a Top 10…** adds another service's.  **Red** there also has **Add a streaming service…** lists the services in your TV's region (Netflix, Prime Video and so on), and **OK** makes one a shelf of your provider's titles TMDB says it has; **Arrange shelves > Add a genre…** does the same for a genre such as Horror.  OK on one with a ★ takes it off.  Those two need a TMDB token.  The top shows two lines of a title's summary; **▲** to its buttons and **Summary** shows all of it.  **▲** goes to the buttons from every shelf, and **▲** again to the shelf above; held down, it runs past them.
- **OK** plays a movie or opens a show's seasons and episodes.  **Hold OK** adds a title to **My list**.
- **A show's page.**  A show opens full screen: its backdrop, details and summary at the top, its seasons as tabs (each with how many episodes it has), and the season's episodes as cards with their picture, length, air date, progress and a ✓ when watched.  It opens on the episode you're up to.  **◀ ▶** move along the cards, **Up** goes to the season tabs (**◀ ▶** there change season), **Down** comes back, **OK** plays, **Hold OK** has the episode's options and **Back** closes the show.  The focused episode's summary is under the cards, unless **Hide spoilers** is on and you haven't started it.
- **Info** or **Hold OK** opens a title's options, with **Watch the trailer** when there is one (the provider's, else TMDB's with your token).  On an LG TV it opens in LG's YouTube app, or in another YouTube app you have installed when LG's isn't there; **Settings > Movies and shows > Trailers open in** picks one.  **New titles missing?**  Settings > Movies and shows > **Reload movies and shows now**, or Red on the home.  **CH + / CH −** page through long category lists.
- **Languages.**  Many providers put a language code in front of every title ("EN - ", "SE-4K - ", "[SE]") or on the category ("\|TR\| DIZI").  TiviBro takes it off the name and adds a **Languages** row at the top of the categories: **OK** on it picks which languages show.  By default that's your TV's language plus titles with no code; a library in one language shows everything and has no Languages row.  A 4K tag becomes a 4K label.
- **Hide a category:** **Hold OK** or **Red** on it.  Its titles leave **All movies** (or **All shows**) and Search too.  The same menu brings hidden categories back.
- **Adult categories** (named Adults, XXX, 18+ and the like) are listed last and stay out of **All** and Search.  With a PIN set for blocked channels, they ask for it.
- Running times read **1 h 25 min**, ratings **★ 7.6**.  On a TV, big libraries are downloaded and slimmed by the network helper, so even 160,000 movies stay light on memory.
- **A very big Stalker portal** is browsed by category: a category's titles come when you open it, its newest 2,000 first, then the rest by itself, 2,000 at a time, while it's the category you were on, even while you watch something (not while you're pressing buttons or a channel is starting).  Its count says how many are read of how many the portal has (4000/9812), and the corner of the screen says how far it has come.  Up to 16,000 a category on a TV with 1 GB of memory.  A collection with folders in it ("English collection" with Horror, Comedy and so on) shows once in the list: OK opens it, with its own titles and its folders, and Back leaves it.
- **Probably movies / Probably shows:** a portal that lists the same categories under Movies and Shows gets the ones that look like the other kind (by their name, or because their titles are under the other one) folded into one row at the end of the list.  **OK** on it shows them, **OK** again folds them away.  A category that turns out to have none of this kind leaves the list once it's read.
- While watching, **◀ ▶** skip 30 seconds.  Keep pressing and each press jumps further (twice, four, then eight times as far); the info panel shows where you'll land and when the movie will end, and playback jumps there once you stop pressing.  **Back** cancels a jump you haven't landed yet.  **▲ ▼** bring up the bar without moving (people press Down by habit), and **▼** with the bar up opens the chapters when the file has them.  **CH+ CH−** skip 10 minutes, or go to the next or previous chapter.  A picture of the movie at that time shows over the bar (**Seek previews**: Settings > Playback, or Red in the player), made on the TV from the movie playing.  A file with chapters shows them as marks on the bar: **CH+ CH−** go from one to the next, and **Red > Chapters** lists them with a picture of each.
- TiviBro remembers where you stopped and offers to resume.
- **Next episode at the credits:** when a file marks its credits, a **Next episode** button comes up as they start; **OK** plays the next one straight away.
- **Up next**, full screen: when an episode plays to its end, the next one fills the screen (its picture, the show's logo art from TMDB with your token, or its title, the episode's own name with its number, running time, air date and end time in a small row, and its summary; an episode with no name of its own shows **Episode 10** instead) and **Play** counts down in a ring.  **OK** starts it at once, **Back** returns to the episodes.  The countdown is 10 seconds unless you choose another (**Up next countdown**); with **Play the next one automatically** off the card waits for OK.  With **Hide spoilers** on, an episode you haven't seen shows the show's picture and no summary.  The next movie of a collection you play comes the same way.
- A movie or episode you watched to the end gets a **✓** in the list, and one you stopped part-way shows how far you got.  A show you started shows the episode you're on ("S1 E5") and how far you got in it, and opens on that episode.  **Hold OK** marks a title as watched or not watched by hand, as Plex does: a movie or an episode, a whole season (Hold OK on the season on a show's page), or a whole show (Hold OK on the show).  With Trakt connected, the same goes to your Trakt history.

<p align="center"><a href="media/vod.mp4"><img src="media/vod.gif" width="100%" alt="Movies and shows"></a></p>
<p align="center"><sub><a href="media/vod.mp4">Watch the MP4</a></sub></p>

<details>
<summary><b>Screenshots</b></summary>
<p align="center">
  <a href="https://tivibro.app/view/#tv-movies"><img src="screenshots/tv-movies.png" width="49%" alt="Movies"></a>
  <a href="https://tivibro.app/view/#tv-episodes"><img src="screenshots/tv-episodes.png" width="49%" alt="Episodes"></a>
</p>
</details>

### Movies on now

With your own free TMDB token saved (Settings > Online services), or without one from TheTVDB (see [No TMDB token?](#no-tmdb-token-thetvdb)), TiviBro finds the movies in your guide:

- **In the guide:** a movie's details show its poster, and a line with the year, runtime, genres and TMDB rating.  When the guide says little about it, TMDB's plot is shown instead.  Movies in the grid say **Movie** next to their time.
- **The Movies on now group,** near the top of the guide: the movies on now, most time left first, then the ones starting within the hour.  With none, it says so.
- **In the phone app:** an **On now** tab with the same posters and genre shelves; tap one for its backdrop, title logo, plot and channels (watch on the TV, or a reminder for one starting later).  Movies in the phone's guide and schedules show their poster.
- **The Movies on now screen,** in the side menu while a token is saved: big posters of the movies on now and starting in the next three hours, the one you're on large at the top over its backdrop, with its title logo (or its title when TMDB has no logo), its channel, time left, year, genres, rating and plot.  A movie on several channels is there once.  Each poster says whether it's on: the guide's **LIVE** badge and a progress bar for one playing now, or how soon it starts ("IN 35 MIN", or the time when it's more than an hour off) on a quieter poster for one starting later, and each shelf says what's in it under its name ("9 movies, join in progress", "3 playing now, 2 starting soon").  Under **Playing now** and **Starting soon** come the same movies by genre (playing now first in each) (**Action**, **Comedy**, **Family**…): a shelf for each genre with two or more of them, the biggest first, up to ten.  **OK** watches it fullscreen (Back comes back to Movies on now, on the same movie); for one starting later, **OK** asks whether to set a reminder or watch the channel now (the cursor starts on **Cancel**, so a stray press sets nothing).  **Hold OK** or **Red** lists the channels showing it, soonest first, with a reminder on any of them, or the guide.  A movie on more than five channels shows the first four and **All N showings…** for the rest.

Which programmes are movies: the guide's own **Movie** category, a year in the title ("Bridesmaids (2011)") or "Movie:", anything 75 minutes or longer on a movie channel (HBO, Cinemax, Starz, TCM, a "Movies" group…), and other programmes 80 minutes to 4 hours long that aren't news, sport or a show.  TMDB (or TheTVDB) has the last word: a movie of exactly that title (and year), and for the last kind also well known and not a TV series of the same name.  Only the programme titles (and years) leave the TV.  A guide in another language than your details is fine: a title that finds nothing is looked up again in the language of the channel's country (from its name, "|FR|", "DE:") and in your TV's own menu language, and the details still come in yours.  Answers are kept on the TV for 30 days, so after the first day only a few titles an hour are looked up.  Turn it off with **Movie details in the guide**, or just the group with **Show Movies on now** (Settings > Channels and groups).

### TV series in the guide

The same token fills in TV series (Settings > Movies and shows > **Series details in the guide**, on by default).  Without a token they come from TheTVDB instead.  Either way:

- **In the guide:** land on a series and its details show its poster and a line with when it started, its network, genres and rating.  When the guide gives the season and episode (S2 E5), the episode's own title is in front of its summary, and TMDB's summary of that episode is shown when the guide's is short.
- **About this show:** **Info** on a series (or **Hold OK > About this show…**) opens a panel with its poster, when it started, its network, how many seasons, whether it's still running, its rating, genres, summary and cast, and its next showings on that channel this week, each with its episode and title.  **Watch now** when it's on, or **Remind me** for the next one.  On anything that isn't a series, **Info** opens the options menu as before.
- **On the Shows screen:** whatever your provider's details leave out comes from TMDB: a poster, a summary, genres, network, rating and cast for a show, and for an episode its summary, a picture from it and when it aired.  What your provider has comes first (its covers, its episode titles), except a summary in your language: see **Metadata language** in [Settings: Movies and shows](#settings-movies-and-shows).
- **In the phone app:** a show's details get the same, once the TV has looked it up.

<p align="center">
  <a href="https://tivibro.app/view/#tv-guide-movie"><img src="screenshots/tv-guide-movie.png" width="49%" alt="A movie in the guide with its TMDB details"></a>
  <a href="https://tivibro.app/view/#tv-guide-series"><img src="screenshots/tv-guide-series.png" width="49%" alt="A series in the guide with its TMDB details"></a>
</p>

A show is looked up when you land on it, not ahead of time, and only by its name: a show of exactly that name, the best known one when there are several (a US and a UK version).  News, sport, movies and live programmes are never looked up as series.  Answers are kept for 30 days.

<p align="center">
  <a href="https://tivibro.app/view/#tv-onnow"><img src="screenshots/tv-onnow.png" width="49%" alt="The Movies on now screen"></a>
  <a href="https://tivibro.app/view/#tv-onnow-genre"><img src="screenshots/tv-onnow-genre.png" width="49%" alt="A genre shelf"></a>
</p>

### No TMDB token? TheTVDB

Without a TMDB token, movies and shows still get their posters, details, trailers and skip times, from TheTVDB through TiviBro's own service.  There's nothing to set up: no token, no account.

**Where details come from** (Settings > Movies and shows), like Plex's agents, for movies and for shows on their own: **TMDB, else TheTVDB** (the default: TMDB with your token, TheTVDB without one), **TheTVDB** (always, token or not) or **TMDB only**.  Change one and the guide and My media move to it on their own; a title the new source doesn't have keeps what it had.

- **The guide:** series details, each episode's title and summary, and **Movies on now**.
- **Movies and Shows:** what your provider leaves out of a show, and trailers.  A movie or show your provider sends no poster for, or a broken one, gets TheTVDB's when it has the title (only titles on screen are looked up, and each answer is kept on the TV for 30 days).
- **My media:** your movies and shows matched on their own (**Fetch details**, **Find movie details**, **Find show**), with their seasons and episodes.
- **Up next:** the show's logo art and the next episode's picture and summary.
- **Skip intro and credits:** TheIntroDB and IntroDB find the times by TheTVDB's and IMDb's ids, so they work without a token too.

Only titles (and a year, your language and the channel's country) leave the TV; TiviBro's service holds TheTVDB's key, so there's none on the TV.  TheTVDB has no ratings, so those are left out.  With the default, a TMDB token, when you add one, comes first: what was matched on TheTVDB moves to TMDB on its own (by the TMDB link TheTVDB gave, else by name).  TMDB-only extras stay with the token: the Trending and Popular shelves, and episode orders (TMDB's episode groups).  Metadata provided by [TheTVDB](https://thetvdb.com).

### My media

**My media** gives your own movies a full-width poster view.  It joins the menu once you add a source in **Settings > My media > Add media**.  It has **Continue watching**, **Favorites** and **All movies** shelves.  **Streaming Top 10s you have** on its home shows the movies and shows you have that are on this week's streaming Top 10s in your region (Netflix, Max, Prime Video and more, from FlixPatrol), best place first, with "#3 on Netflix" under each poster.  It's laid out like the Plex tab: the tabs as words, the focused title's backdrop sharp at the top right and blended across the screen, its logo, details and description above the shelves, and **Continue watching** as wide cards with the backdrop.  The **Top 10** tab has each streaming service's chart with the titles you have, the place big on each poster; **Settings > My media > A Top 10 row for each service** puts a "Top 10 on Netflix" row on Home for each service you pick.

It finds MKV, MP4, M4V, MOV, AVI, MPEG-TS (.ts, .m2ts, .mts) and WebM files, and older kinds too: MPEG and DVD files (.mpg, .mpeg, .vob), Windows Media (.wmv, .asf), Flash (.flv), 3GP, Ogg video and DivX.  A DVD's own menu and title pieces (VIDEO_TS.VOB, VTS_01_1.VOB) are left out.

<p align="center">
  <a href="https://tivibro.app/view/#tv-my-media"><img src="screenshots/tv-my-media.png" width="49%" alt="My media: Continue watching and Favorites"></a>
  <a href="https://tivibro.app/view/#tv-my-media-all"><img src="screenshots/tv-my-media-all.png" width="49%" alt="My media: All movies"></a>
</p>

**In the phone app**, the **My media** tab is laid out like the TV's and like the phone's Plex tab: **Home**, **Top 10**, **Movies**, **Shows** and **Favorites** (when you have both movies and shows), each with **Recommended** (its shelves, in rows) and **Library** (every title, A to Z), and search.  Tap a movie for its page: backdrop and logo, facts and badges, the summary, **Play** or **Resume** on the TV, **Play from the start**, the trailer (on the TV, or on YouTube), **Mark watched**, then its cast, the rest of its collection and More like this.  A show's page has **Play** (the next episode) and its seasons; a season its episodes.  Everything plays on the TV: it opens My media and plays it.  **Settings > My media** in the phone app adds sources too: **Add media** looks for servers on your network (the TV looks, you tap one), finds **Windows and network shares** (or takes a server's name or address) and their login, takes a WebDAV address and login typed on the phone, signs in to **Dropbox** and lets you pick the folder, or takes a **Google Drive** service account key and lets you pick the drive and folder.  Tap a source to rescan it, change its **Content**, fetch its movie details, change a share's or WebDAV folder's **login**, or remove it, and tap the TMDB token row to paste a token.  A scan that takes longer carries on on the TV.

<p align="center">
  <img src="screenshots/app-my-media.png" width="30%" alt="My media in the phone app">
  <img src="screenshots/app-my-media-movie.png" width="30%" alt="A movie's details in the phone app, with Resume on TV">
</p>

Press **Green** on My media to rescan all saved sources for new or removed movies.  **Red > Fetch missing details** (or Yellow on a shelf's name) fetches details and artwork for new movies or outdated language matches, leaving up-to-date matches alone.  **Yellow on a movie** marks it watched or not watched in one press, and so does Yellow on an episode on a show's page (on a season: the whole season), in My media and in your provider's Movies and shows.  Wait for a rescan to finish before fetching details.

Use **Left** and **Right** to move between movies, and **Up** and **Down** to move between shelves.  **OK** plays or resumes the selected movie.  **Hold OK** or **Red** opens movie options: add or remove a favorite, start over, mark as watched, find or correct movie details, or see file information.  Favorites and your place in a movie stay with My media across playlists and restarts.

**Back** opens the standard main menu directly.  **Left** from the first movie does the same.  There is no separate source menu on the movie screen; all sources appear together and source management stays in Settings.

**Add media and preferences are in Settings > My media**, not in the movie shelves.  **Blue** from My media opens those settings directly.  Choose **Add media > Browse my network (DLNA / UPnP)** to find a home server, **Add a Windows or network share (SMB)** for a shared folder (see [Windows and network shares](#windows-and-network-shares)), or **Add a WebDAV server** and enter its WebDAV address and login.  Dropbox is added from the phone app, and Google Drive from the web editor or the phone app (see below).  The phone app's **Settings > My media** does the same, with the typing on the phone.  Turn on media sharing on a home server first.  A playlist must already be set up.

#### Windows and network shares

A shared folder on a Windows PC, a Mac, a NAS (Synology, QNAP, Unraid, TrueNAS) or a router with a USB drive plays straight from the share, with seeking and the subtitle files beside each movie.  **Add media > Add a Windows or network share (SMB)**:

1. The TV looks for shares on your network for a few seconds and lists what answers, by name.  A server that isn't listed can still be typed: its name (like **NAS** or **DESKTOP-PC**), its IP address, or a whole path like `\\NAS\Movies`.  A Windows PC shows up when its file sharing and network discovery are on.
2. Sign in: the user name and password of an account on that computer (on Windows, the PC's user name or your Microsoft account email).  Leave the user name empty for a guest; Windows 11 doesn't allow guests.  A server you already have a library on offers **Sign in as** with the login saved there, so a second folder needs no typing.
3. Pick the share, then the folder: **Add** scans it and its subfolders.

SMB 2 and 3 are used, signed and encrypted where the server asks, so Windows 11 shares work.  SMB1-only servers aren't supported.  The login stays on the TV, like a WebDAV password: never in backups, logs or the web editor.  If the server's address changes (a router gives it a new one), TiviBro finds it again by its name.  When its password changes, use **Change login** on the library's page.  New movies and episodes are noticed by themselves, down to a show's season folders.

**Movies and shows.**  A new source finds both.  A source added before alpha 61 stays movies only until you open it in **Settings > My media** and set **Content** to **Movies and shows** (or **TV shows only**), then rescan.

OK on a movie opens its own page, laid out like a Plex movie's: its logo, the year, rating, length and when it would end, badges for 4K, Dolby Vision or HDR and the TMDB score, its description, and one big **Resume** (where you stopped and how long is left) or **Play**, then round buttons with their names under them: **From start**, **Copies** when you have it more than once (each copy with what it is, where and how big; the best one for this TV marked), **Collection** (its movies one after another), **Trailer** (played inside TiviBro: Back returns to the page, Yellow opens the YouTube app), **Watched**, **Favorite** and **More**.  ▼ goes down to its rows: **Cast and crew** with their photos (with a TMDB token), the rest of its collection, and **More like this** from your own library; OK on a poster opens that movie, and Back comes back.  With **Settings > My media > Trailer on a movie's page** (Without sound or With sound), its trailer plays behind the page a moment after it opens (not on TVs with 1 GB of memory).  The **Movies** and **TV shows** tabs open on **Library**: **All movies**, **Collections** and **All shows** open a grid of posters to scroll down through, with the letters down the right side to jump to (▶ from the end of a row), CH+ and CH− a page at a time, and **Red** to sort, to filter (not watched, in progress, watched, added this week or month, 4K, HDR, Dolby Vision, more than one copy, rating, genre, year, decade, director, actor, library; several at once, **Clear filters** to start over) and to change the poster size (Small, Medium, Large, Extra large; also **Settings > My media > Library poster size**).  All shows says how many seasons you have of each show.  **Categories**, next to them, has a coloured tile for each genre and decade; OK opens its titles in the grid.  A show's poster has the number of its episodes you haven't watched in its corner (✓ once you've seen them all), and a movie you've watched has a ✓ (**Settings > My media > Watched marks on posters**).  What came in since your last visit has a small dot by its name and its own shelf, **New since your last visit**; the dot goes once you open it (**Mark what's new**).  Recently added says when each came.  My media opens on the tab, and the grid, you were last on (**Opens on**).  **Search** matches titles first, then actors, genres, directors, networks and collections, as you type; episode names once you press Search.  A long shelf ends with **See all**, the same grid.  OK on a show opens its own page: its seasons as posters, then the season's episodes as cards with their picture, title, air date and summary (OK plays, **Hold OK** has the options, **Back** goes back a step).  The **TV shows** tab has **Recently added episodes** (shows with a new episode file; a whole season that came at once says so, and opens on it), **Recently aired** (an episode you have aired in the last 30 days), **Start watching** (shows you haven't begun) and **Rediscover** (shows you started and haven't watched for over 45 days).  **Red (Options)** has **TV shows** and, when something needs a look, **Needs review**.  **Favorites** shows your favourite movies and shows; they stay in the **Movies** and **TV shows** lists too, unless you turn off **Favorites also in lists** in **Settings > My media**.

Name folders and files like this, and the rest takes care of itself:

```
Movies/
  Frozen (2013)/
    Frozen.2013.1080p.BluRay.x264.mkv
TV/
  Harbour/
    Season 1/
      Harbour.S01E01.mkv
      Episode 02.mkv
```

- **Movies:** a folder named "Title (Year)" gives the title and year, whatever the file is called.  Without one, the file name is used: dots and underscores become spaces, and it is cut at the quality words (1080p, BluRay, x265).
- **Episodes:** S01E02, 1x02, or "Episode 2" inside a "Season 1" folder give the season and episode.  Shows numbered by air date or by one running number get their own order.
- **Extras:** folders named Extras, Featurettes, Behind the Scenes, Deleted Scenes, Interviews, Trailers and the like aren't opened.  Files with trailer, teaser or featurette in the name are skipped, and so are videos under 100 MB.
- **Needs review:** a file TiviBro isn't sure about waits here.  Fix one file, or a whole folder (you see what changes before it's saved).  The web editor can do the same, with undo.
- **Deleted files:** a file you delete from the server leaves My media at the next complete rescan.  If it comes back within 30 days, it keeps its details, favorite and watched state.  A scan that couldn't read every folder, or found nothing, changes nothing.

**Show details.**  With a TMDB token saved (or from TheTVDB without one), shows get their poster and details on their own, then season details and episode names, summaries and pictures for the seasons you have.  Only exact matches are picked automatically; **Find show details** on a show picks one yourself.  **Yellow** fetches details again.  TMDB gets show titles or IDs, season numbers and your language, with your token, and never a source's login or links.

**Episodes.**  Playback remembers where you stopped, and **Auto next episode** offers the next one.  For a file that holds several episodes, TiviBro uses its chapters, or you can set where each episode starts.

**Big libraries.**  A scan works in parts and carries on where it stopped, and the source's options have **Pause scan** and **Restart scan**.  A scan that fails or finds nothing keeps what you had.

A WebDAV source is a WebDAV folder, not a normal website or HTTP directory.  Services such as premiumize use a customer ID and API key as the login.  TiviBro supports both signed file links and servers that serve files directly with HTTP Basic authentication.  For a file that needs a login, the helper streams it to the player and handles seeking and subtitle reads.  Your login is sent only to the server you added.

**Google Drive.**  Shared drives and Drive folders work as libraries.  Google doesn't let TVs sign in to read Drive folders, so TiviBro uses a **service account**: a free robot account in Google Cloud that only sees what you share with it.  Set it up once (about 5 minutes):

1. Open [Google Cloud](https://console.cloud.google.com/projectcreate) and create a project (any name, no billing needed).
2. Turn on the [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) for it.
3. In [Service accounts](https://console.cloud.google.com/iam-admin/serviceaccounts), create one (no roles needed), open it, then **Keys > Add key > Create new key > JSON**.  A .json file downloads.  Keep it private: it is the account's password.
4. In Google Drive, share your shared drive (**Manage members**) or folder (**Share**) with the service account's email (it ends in iam.gserviceaccount.com), as a **Viewer**.

Then in the web editor's **My media** page, **Add Google Drive**: choose the .json file, pick the shared drive or folder, open folders until you're in the one with your movies or shows, and **Add this folder**.  The phone app does the same: **Settings > My media > Add media > Google Drive**.  Add each folder you want as its own library (for example one for movies, one for TV shows), or the whole drive as one.  After the first one, the key on the TV is used again: on the TV, **Settings > My media > Add a library > Google Drive** lists your shared drives and folders to pick with the remote, the web editor has **Use the key on the TV**, and the phone app offers it before asking for the file.  The same key works on any number of TVs, and anyone the folder is shared with can make their own.

TiviBro only reads: it never changes or deletes anything.  The key stays on the TV like a password: never sent back to the web editor or the phone, and not in backups or problem reports.  Movies play through the TV, so seeking works.  New files show up on their own (a shared drive's list of changes, or a folder's top level).  Google limits how often one file can be downloaded in a day; a file played by many people may refuse for a while, and TiviBro says so.

**Dropbox.**  Sign in with the TiviBro phone app: **Settings > My media > Add media > Dropbox**.  Sign in to Dropbox in the browser that opens, come back to the app, choose the folder your movies and shows are in (or the whole Dropbox) and tap **Use this folder**.  The TV keeps only the sign-in, never your Dropbox password, and it stays on the TV: not in backups, problem reports or the web editor.  Movies play straight from Dropbox.  Removing the source signs the TV out of Dropbox.  If Dropbox stops accepting the sign-in (you changed your password or removed TiviBro from your Dropbox apps), remove the source and add it again from the phone app.

For easier typing, open **Settings > My media > Edit on a computer** and connect to the web editor.  Its **My media** page lets you add WebDAV logins, rescan or remove sources, and change the shared metadata language.  Saved logins are never sent back to the editor.

In **Settings > My media**, choose a saved source for **Rescan**, **Fetch movie details**, or **Remove**.  Removing a source leaves your files alone.  A failed, incomplete or empty scan keeps the previous library.

**Movie details:** **Fetch movie details** looks up a source's movies on TMDB.  Create your own API key or API Read Access Token at [TMDB API settings](https://www.themoviedb.org/settings/api), then save it under **Settings > Online services > Add TMDB API token**.  You can paste it in the web editor instead of typing with the remote.  The token is checked before saving, kept only on this TV, never sent back to the editor, and excluded from backups and problem reports.  Public builds contain no token.  Fetching details sends movie titles/years or saved movie IDs to TMDB.  Only an exact, unambiguous title/year match is saved automatically; use **Find movie details** or **Change movie details** in a movie's options to search and choose a match.  **Remove movie details** clears it.  Posters and backdrops load from image.tmdb.org.  Existing matches, including manually corrected matches, are refreshed by ID rather than searched again.  Details and poster addresses survive rescans and restarts.  With a token saved, movies without details or a poster are looked up on their own after each scan and when TiviBro starts; one TMDB can't match is left alone for a week (a manual fetch still tries).  **Test TMDB token** (in Settings and the web editor) asks TMDB whether the saved token still works.

**Subtitles remembered:** turn subtitles on or off while watching a movie or episode, and it plays the same way next time, in the same language.  **Size and style** in the subtitle menu changes the size, colour and background right there.

**Subtitles for movies and shows:** the subtitle menu (**Red** > **Subtitles** while playing) has **Find subtitles…**, which looks on [OpenSubtitles.com](https://www.opensubtitles.com) for what's playing, in your **Subtitle languages** (several at once, Latin American Spanish and Brazilian Portuguese included).  The search is filled in from the title and year, or the show, season and episode; change the title when the subtitle sites know it by another name.  The results are under a heading per language, each looked up on its own so one language never crowds out another, best match first: the right year (or season and episode), then the release closest to what is playing, then the most downloaded.  Each shows its downloads, frame rate and whether it's for the deaf and hard of hearing.  Pick one and it's on.
- It needs your own free OpenSubtitles key.  **Settings > Online services > Set up OpenSubtitles…** (or **Find subtitles** before it's set up) walks you through it, and from the phone app's Settings the steps come to your phone:
  1. Make a free account at opensubtitles.com (the .com site) and confirm the email.
  2. Signed in, open opensubtitles.com/consumers (your profile, **API consumers**) and press **New consumer**.  Name it TiviBro, keep **Allow anonymous downloads** ticked (and tick **Under dev** if you like: it allows 100 downloads a day), and press **Save**.
  3. Paste the **API key** it shows.  TiviBro checks it with OpenSubtitles straight away.
  4. Optionally sign in with your account: 5 downloads a day without (100 with Under dev), 20 signed in.
  The key and login stay on the TV, out of backups.
- **When the search finds nothing, or the wrong show:** for a show TMDB knows, the search goes by its TMDB id.  Change the title, the season and episode or the year (an episode has a **Year** row too) and it searches by those words instead, or press **Search by name instead**.  When the id finds nothing it tries once more by name by itself.  This is for a revival such as Twin Peaks (2017), which is season 3 on TMDB but its own show on OpenSubtitles.
- **A subtitle file of your own:** **Load a subtitle file…** in the same menu (movies, episodes and live channels) opens a USB drive (on a rooted TV) or one of your My media libraries on a Windows share, WebDAV, Dropbox or Google Drive, folder by folder, down to a .srt, .vtt, .ass or .ssa file.  Pick it and it's on, kept like a download.  From your phone instead: in the TiviBro phone app, the subtitles button next to what's playing sends a file from the phone.  From a computer: the web editor's **Overview** has **Subtitles for what's playing**.  **Timing** moves it if it's out of time.
- **Timing** moves any subtitle a little earlier or later (0.1 s or 1 s at a time).  **Timing > Frame rate…** fixes a subtitle made for a copy at another frame rate, which drifts further out of time as the film goes on: pick *Subtitle for 23.976 fps, video at 25 fps* and so on (23.976, 24 and 25 fps), and every line's time is scaled to match.  A subtitle that is in time, then early or late for a while, then in time again was made for another cut of the film: try another download.
- TiviBro draws subtitle lines itself, exactly the ones whose time is now, so a line can't stay stuck on screen after Timing, Line up or a seek moved it.
- **How subtitles look:** **Settings > Audio and subtitles > Subtitle colour** (white, yellow, gold, light blue or light green), **Subtitle size** (small to extra large) and **Subtitle background** (an outline, a see-through box or a black box behind each line).  They apply to every subtitle, from a download, the file or the stream; closed captions keep the channel's own colours.
- **Downloads are kept for a while:** play the same movie or episode again within a week and its downloaded subtitles come back on, with the timing you set, without another download.  **Settings > Audio and subtitles > Keep downloaded subtitles** sets how long (Off, 1 day, 3 days or a week).
- **Line up with another track…** fixes a subtitle that drifts or starts at the wrong time by matching it to one that's already in time (a built-in one, or another download, in any language).  It finds the shift and a frame-rate difference (23.976, 24 or 25 fps) and says how much it moved.

Movies use the usual seek bar and subtitle menu.  Embedded SRT, ASS/SSA and WebVTT text subtitles in MKV files can appear when the file has a usable subtitle index, including larger indexes in movies with many languages.  Text subtitles in MP4 files appear too.  ASS/SSA and WebVTT show as plain text, without their custom fonts or animation.  A line the subtitle file puts at the top ({\an8} in an SRT, the position in ASS, line: in WebVTT), usually over a sign or words on screen, shows at the top.  Subtitles move up above the player's controls while those show.  This works for movies and episodes from Dropbox and Google Drive too.  Blu-ray picture subtitles (PGS, in remuxes) show as the pictures they are, where the disc put them.  DVD picture subtitles (VobSub) are not included yet.  **Subtitle files beside a video** (Dropbox, WebDAV and Google Drive) come in as tracks too, as Plex reads them: "Movie.srt", "Movie.en.srt" or "Episode.eng.forced.srt" next to the file, a **Subs** or **Subtitles** folder beside it (with the video's own folder in it, as release groups do), or any subtitle file in a folder with only that video.  Each is named for its language (and Forced or SDH), and one comes on as embedded ones do.  A **DLNA** media server's own subtitles (Jellyfin, Emby, Plex, Serviio, minidlna) come in the same way; a library scanned before this needs **Rescan** once.  **Find subtitles** can add a subtitle from OpenSubtitles even when the file has no supported embedded tracks.  **Back** hides the player controls first, then returns to the same movie.  Series, folder picking, Search and phone app browsing are not included yet.

Playback contacts servers you add and their playback servers.  Fetching details also contacts api.themoviedb.org with titles/years or saved movie IDs and the preferred language, never your source logins or playback links.  Previously saved Cinemeta posters may still load from images.metahub.space until those movies are refreshed.  Cloud playback links are resolved each time you play and are never saved.  After a long pause with an expired link, return to the shelves and resume.  The library uses the helper's persistent storage, so app restarts and updates keep it even when browser storage is full.  Source logins are outside playlist backups and problem reports; add the sources again after restoring on another TV.  Up to eight sources can be saved.

### Plex

Watch your Plex server in TiviBro.  **Plex** joins the menu once you sign in and pick a library in **Settings > Plex**: until then it doesn't show anywhere, on the TV, in the phone app or in the web editor.  Nothing is scanned: the posters, details, collections, playlists, watched marks and where you stopped all come from your server, and go back to it.

**Signing in.**  **Settings > Plex > Sign in to Plex** shows a code.  On your phone or computer, open **plex.tv/link** (or scan the QR code, which fills the code in) and sign in.  No password is typed on the TV.  Your own servers are picked for a start; **Servers** adds the ones friends share with you, and **Libraries on** each server picks which movie and TV libraries show.  On a Plex Home, **Who's watching** switches to another person with their PIN, with their own watched marks and limits.

**The Plex tab** has **Home**, then your libraries, then **Search**.  **Search** keeps its keyboard on the left: from the third letter the results fill in on the right as you type, with suggestions under the keys (OK on one searches it).  ▶ at the keys' edge goes into the results, ◀ at a row's start comes back, **Hold OK** on **Delete** clears it, and **Speak or type** opens the TV's own keyboard, which has a mic (the remote's mic button types into it too).  On an Android TV box with voice search the keys are **Speak** and **Keyboard**: **Speak**, or the remote's mic button while this Search is open, puts what you say in the box.  The same goes for the Jellyfin tab.  Home starts with **Continue watching** from every server, then your **Watchlist** and the rows of your Plex home in Plex's own order.  **Streaming Top 10s you have** shows the titles your Plex has that are on yesterday's streaming Top 10s in your country (FlixPatrol), with "#3 on Netflix" under each poster.  Each library has Plex's own tabs: **Recommended**, **Library**, **Collections**, **Categories** and **Playlists**.  On **Library**, **Red** sorts it (date added, title, release date, ratings, last watched, plays, length, random) and filters it (unwatched only, a genre); TiviBro remembers both for each library.  On Home, **Red > Edit home rows** turns any of Plex's rows off.

**A movie** opens its page: the backdrop, year, rating, length and when it would end, 4K, HDR, Dolby Vision and Atmos badges, the critics' and audience scores, the summary and the cast.  Under it, one big **Resume** (where you stopped, here or in any other Plex app, and how long is left) or **Play**, then round buttons with their names under them: **From start**, **Trailer**, **Watched**, **Watchlist** (lit when it's on your Plex Watchlist), **Audio, subs** (the sound and subtitle tracks side by side, and a subtitle search; Plex keeps your choice) and **More** (another version of the file, **Remove from Continue watching**).  **Yellow** marks it watched or not watched.

**A show's page** has **Play** or **Resume** for the episode you're up to, **Shuffle**, **Watched** and **Watchlist**, then its seasons as tabs with that season's episodes under them, starting on the one you're up to.  **OK on an episode plays it**, from where you stopped.  **◀ ▶** on the tabs shows another season's episodes; OK on a tab opens that season's page.  **A season's page** lists its episodes with a line of each one's story; the one you're on opens up with its whole summary and its sound and picture, and **OK plays it** (then the rest of the season, with Up next).  **Hold OK on an episode**, anywhere, has **Resume**, **Play from the start**, **Play from here** (it and the rest of its season), **Episode details** (its own page), **See all of Season N**, **Go to** the show, **Mark watched**, **Mark watched up to here** and **Remove from Continue watching**.  **An episode's page** shows where you are at the top (the show, the season, the episode), a **Season** button, and the episodes before and after it: **CH+** and **CH−** go to them.

**On a title's page**, with **Settings > Plex > Theme music** on, a show's theme plays quietly, and keeps playing as you move to its seasons and episodes.  With **Trailer on a movie's page** set (Without sound or With sound), a movie's trailer from your server fades in behind its page two seconds after it opens; **▲** on the page's buttons watches it full screen with sound (**OK** pauses, **◀ ▶** go 10 seconds back or forward, **Back** or **▼** return to the page).  Not on TVs with 1 GB of memory.  **Hide spoilers** shows the show's picture and no story for episodes you haven't watched, on the TV and in the phone app.

**Play all and Shuffle** for a collection or a playlist: hold OK on it, or press **Red** inside it.  The titles play one after another with Up next; after the last one, its page comes back.

**Watching.**  A file the TV can play is played as it is, at full quality.  Anything else (an old MPEG-2 recording, a file bigger than your quality setting) is converted by the server.  Where you are goes to Plex every 10 seconds, so you can stop here and carry on in Plex's own app.  90% counts as watched, as in Plex.  **Skip intro** and **Skip credits** use Plex's own markers, seeking shows Plex's preview pictures with its chapters on the bar, and the subtitle file you picked in Plex comes along.  When an episode ends, **Up next** counts down to the next one; after three in a row it asks **Still watching?** instead.  When a movie or a show's last episode ends, its page comes back (the show's, for an episode), as in Plex.  A file played from a server away from home waits for 8 seconds of picture before it starts, so a slow upload doesn't make it stutter, and a title that keeps stopping to load offers to play at the next quality down.  The TV's own player reads only a few seconds ahead of such a server: a big file (4K) that runs dry goes on through TiviBro's helper, which reads further ahead, picture and sound as they are, and that server's next titles start that way.

**While watching**, **Red** (Options) opens on a **Plex** tab: **Quality** (Original, and the qualities below the file's own, each with a few words on how it looks and what internet it needs), **Audio**, **Subtitles** (with **Search for subtitles**, which asks your server to find them online), **Playback info** (whether the server converts the picture or the sound, on its graphics chip or processor, and whether it keeps up), the next and previous episode, and **Mark watched**.  Back in any of them returns to Options.

**A title's page** shows what Plex shows under it: **Cast and crew** (OK on a person lists their titles in that library), a show's seasons and episodes, **Extras**, the collections it's in and **More like this**.  **Hold OK** on a title in a row for its options.

**Keeping up.**  While the Plex tab shows, TiviBro looks at your server once a minute: a new title, or something marked watched in another Plex app, shows up by itself, without moving you (watched marks from other apps need the server's owner's sign-in).  **Red > Refresh** reads it all again at once.

**Something wrong with Plex?**  Use **Report a problem** from the Plex tab (or while a Plex title plays): the report is filed under Plex and says how Plex is set up and how the last title played (direct or converted, and why), without your server's name, address or sign-in.

**Away from home**, Plex plays video only with Plex Pass (yours or the server owner's) or a Remote Watch Pass; at home it's free.  A server reached only through Plex's relay is limited to 2 Mbps.  TiviBro says so before it plays.

**In the phone app**, **Plex** has its own shortcut on the home screen and sits next to My media in Settings.  Its tab is laid out like the TV's: **Home**, **Top 10** and each library with its views (Recommended, Library, Collections, Categories, Playlists), in the same rows.  Tap a title for its page: backdrop and logo, facts and scores, the summary, **Play** or **Resume** on the TV, the trailer (on the TV, or on YouTube), **Mark watched**, then its cast (tap someone for their titles), seasons and episodes, extras and More like this.  While a Plex title plays, **Now on the TV** on the phone's home screen shows its poster; tap it to open its page.  While the TV shows the sign-in code, the phone app's **Settings > Plex** opens Plex's page with the code filled in.

### Jellyfin

Watch your Jellyfin servers in TiviBro, laid out exactly as the Plex tab.  **Jellyfin** joins the menu once you sign in to a server and pick a library in **Settings > Servers and storage** (or **Settings > Jellyfin**): until then it doesn't show anywhere, on the TV, in the phone app or in the web editor.

**Adding a server.**  **Settings > Servers and storage > Add a server or storage > Jellyfin** lists the Jellyfin servers that answer on your home network.  One somewhere else: **Type its address** (its address and port, as in its Dashboard > Networking; 8096 when you leave the port out).

**Signing in.**  Open the server's page and pick **Sign in with Quick Connect**: the TV shows a code to approve in any Jellyfin app where you're signed in (its Settings > Quick Connect), so no password is typed on the TV.  Quick Connect has to be on in the server's Dashboard.  Or **Sign in with a name and password**.  Each server keeps its own sign-in.

**The Jellyfin tab** works as the Plex tab (Search too): **Home** with Continue watching, Next up and the newest in each library, then a tab per library (Recommended, Library, Collections, Categories), and **Search**.  A movie opens its page and an episode plays (Hold OK for its page), as on Plex; they play as the file is when the TV can, or through the server's own converter.  Where you stop goes back to the server every 10 seconds, and watched marks are the server's, so you can carry on in any Jellyfin app.  Skip intro uses the server's intro markers when it has them.

**Who's watching** switches to another user on the server (with their password, if they have one).  Each [profile](#profiles) can watch as its own Jellyfin user.

**In the phone app**, Jellyfin has its own tab, drawn like the Plex tab.

### Search

**Search** in the menu finds channels and programmes in the guide (now, later today, the coming days and on catch-up) as you type, and also your Movies and Shows.  Below the box, **Everything**, **On now**, **Coming up**, **Replays**, **Channels**, **Movies** and **Shows** narrow the results (**◀ ▶** on that row), each with how many it holds.  Under **Everything** the results come in parts, each under its heading: **On now** (with how far along each is and the minutes left), **Channels**, **Coming up**, **Movies and shows** and **Replays**, the part with the best match first.  **Settings > Appearance > Search** turns channels and the guide, movies and shows in Search on or off, each on its own, and **Yellow** on the Movies or Shows home searches only that kind.  Each programme shows once, even when several copies of the channel carry it, with **Today**, **Tomorrow** or the day and its time.  **OK** watches, replays, opens a show's episodes, or sets a reminder (**OK** again cancels it); **Hold OK** gives channel options.  **Yellow** adds what you typed to your [watchlist](#watchlist).  A channel you were watching keeps playing in the top corner; **Hold OK** on the filters goes back to it in fullscreen.

**By voice:** on an LG TV, press the mic button on the remote while the box is selected, or use the mic on the TV's keyboard.  On an Android TV box, press the remote's mic button: Search opens with what you said.

With the box empty, your last 10 searches are listed: **OK** searches again, and **Red** (or **Hold OK**) removes one or clears the list.  After them comes what's on now on your Favorites, ready to watch.

Programmes that have what you typed only in their **description** come after the rest, a moment later, with the words around it: **lions** finds the local station whose "NFL Football" is "Minnesota Vikings at Detroit Lions".

Movies and shows are searchable without opening **Movies** or **Shows** first: Search reads the lists the TV keeps (or loads them once).  Results are ranked by how closely the title matches (the whole title, then the start, then a word), then by what you can watch: on now, a movie or show, a channel, coming up, a replay.  So **batman** lists the Batman films before the 24/7 Batman channels, and **CNN** still finds the channel first.  Titles in languages you hid, and adult titles, don't show.  **OK** on a movie opens it in **Movies** and plays it, so **Back** lands on it there; on a show it opens its episodes.

<p align="center"><a href="media/search.mp4"><img src="media/search.gif" width="100%" alt="Search"></a></p>
<p align="center"><sub><a href="media/search.mp4">Watch the MP4</a></sub></p>

<p align="center">
  <a href="https://tivibro.app/view/#tv-search"><img src="screenshots/tv-search.png" width="100%" alt="Search results"></a>
</p>

### Favorites, hiding and your own groups

**Hold OK** on any channel (in the guide, the channel list or fullscreen with **Red**):

- **Add to Favorites** puts it in Favorites.  While the message says so, **Yellow** undoes it (taking one out of Favorites by mistake too).
- **Select multiple…** (in the channel list) lets you copy, favorite or hide several channels at once.
- **Copy to group** adds it to another group, one of your own (make one under **Settings > Channels and groups > New group…**) or one of the provider's, and it stays where it was.  **Move to group** takes it out of the group you're in and puts it in another: a sports channel the provider put in Movies goes to its Sports group.  Both work on several channels at once from **Select multiple…**, and the web editor has the same.
- **Hide channel** removes it from the lists.  Hidden items come back from **Settings > Channels and groups**, or show them dimmed with **Show hidden items in lists**.
- **Show or hide channels…** puts a tick on every row of the group, right in the guide or the channel list, hidden channels too (dimmed, unticked).  **OK** ticks or unticks, **CH +/−** turns a page, **Red** has **Show all**, **Hide all**, **Hide channels with no guide information** and **Leave without saving**.  Nothing changes until **Back**, which saves.  It's also in a group's options, and in the guide's **Hold OK** menu.  A hidden channel is hidden in every group.  In the phone app: press and hold a channel, then **Show or hide channels…**.
- **Rename…** and **Assign guide…** fix a name or a missing guide for that one channel.
- **Other versions…** lists the same channel in its other qualities and copies, hidden ones included, to switch to one directly.
- **Volume…** brings a channel that's louder than the rest down a few steps (a little quieter to quietest), whenever it plays.  It can only go quieter than the TV's own volume.  The web editor has it too: **⋯** on a channel > **Volume…**.
- **Move…** (in the channel list and the guide) changes the channel's place in its group, yours or the provider's: **▲ ▼** carry it, **CH + / −** a page at a time, **OK** puts it down.  A provider group you reorder keeps your order after playlist refreshes, and channels the provider adds later go to the end.  **Hold OK** on the group > **Back to the provider's channel order** undoes it.

**Manage groups** in Settings shows every group in one list to switch on or off, like TiviMate.  For hundreds of groups the [web editor](#channels-and-groups) is much faster.  Sorting, the Recent and Favorites groups, and getting hidden items back are in [Settings: Channels and groups](#settings-channels-and-groups).

<p align="center"><a href="media/channels.mp4"><img src="media/channels.gif" width="100%" alt="Channel options, copy to a group and Favorites"></a></p>
<p align="center"><sub><a href="media/channels.mp4">Watch the MP4</a></sub></p>

<p align="center">
  <a href="https://tivibro.app/view/#tv-channel-options"><img src="screenshots/tv-channel-options.png" width="32%" alt="Channel options"></a>
  <a href="https://tivibro.app/view/#tv-copy-to-group"><img src="screenshots/tv-copy-to-group.png" width="32%" alt="Copy to group"></a>
  <a href="https://tivibro.app/view/#tv-set-manage-groups"><img src="screenshots/tv-set-manage-groups.png" width="32%" alt="Manage groups"></a>
</p>

### Reminders

**OK** (or **Hold OK > Remind me**) on a future programme in the guide or in search.  When it starts, TiviBro asks **Watch**, **Snooze 5 minutes** (asks again five minutes later, while the programme still has a while to go) or **Dismiss**, or switches by itself if you set **When a reminder starts** that way.  You can be reminded a few minutes early.

Reminders work with TiviBro closed too, as long as the TV is on: the TV shows its own alert over whatever you're watching, another app or an HDMI input included, and **Watch** opens TiviBro on the channel.  If it started a while ago and the channel has catch-up, TiviBro offers **Watch from the start**.  A reminder that came due while you were away is never lost: TiviBro asks when you come back, and one that already ended is offered from catch-up.  (Some TVs show a toast instead of an alert; select it to watch.)

**A game on several channels.**  When a reminder's programme, a game opened from Sports or a launcher's team link is on more than one channel, TiviBro starts the first and moves on to the next by itself if that one fails or hasn't started in 12 seconds (your Favorites first), saying which it's trying.  While it plays, **Options > Channel > Same game on another channel…** switches by hand.

Reminders are for someone using the TV.  When the screensaver, the Gallery or art screen, or Always Ready is showing, the alert waits and comes up once you're back (while the programme is still on); otherwise TiviBro asks the next time you open it.  Telling whether the screen is in use needs permissions the TV only gives TiviBro on a rooted TV (installed with the Homebrew Channel or install.sh, which add them); elsewhere reminders show whatever is on screen.  With TiviBro closed, a rooted TV shows the alert with **Watch** and **Dismiss**; other TVs show a notification you can select to watch.  Inside TiviBro, a reminder waits if nobody has pressed a button for 10 minutes and nothing is playing.  Timing and behaviour are under [Settings: Reminders and watchlist](#settings-reminders-and-watchlist).

**Coming up.**  **Settings > Reminders and watchlist** lists every reminder still to come, soonest first, with its channel and the watchlist word or team that set it.  **OK** on one (**Cancel**) cancels it, after asking, and **Cancel all reminders** cancels every one.  The phone app's **Reminders** screen (a shortcut on the TV's card, and the bell on the Guide tab) and the web editor's [Reminders and watchlist](#reminders-and-watchlist) page show the same list, with the same Cancel and Cancel all.

### Watchlist

The watchlist looks for shows, teams and names in the guide for you: "Yankees", "Bluey", "Premier League", "Gordon Ramsay".  When one is coming up in the next 24 hours (or 6, 12 or 48), TiviBro sets a reminder, and says so.  While a movie or episode plays full screen, it says so afterwards instead ("While you watched: …"), so nothing covers the subtitles; **Settings > Reminders and watchlist > Hold notices during movies** turns that off.  Reminders you set still come up on time, and any notice in full screen shows near the top, away from the subtitles.  Matching is by whole words in programme titles, so "Cars" never finds "Oscars".  A reminder you cancel doesn't come back, and a busy word keeps at most five reminders waiting at a time.  Each word has two options in its menu (**Settings > Reminders and watchlist > Watchlist**, then the word): **Look in descriptions too**, for a local station's "NFL Football" that names the teams only in its description, or a chef or actor, and **Only on my Favorites**.

Add to it three ways: **Yellow** in Search (adds what you typed), **Hold OK > Add to watchlist** on a programme in the guide, or **Settings > Reminders and watchlist > Watchlist > Add a show, team or name…**.  That page lists your words, everything coming up (**OK** sets or cancels each reminder), and removes a word with the reminders it set.  The [web editor's](#reminders-and-watchlist) Reminders and watchlist page has the watchlist too, with a real keyboard.

The watchlist needs the guide to know what's on: with an XMLTV guide it sees every channel; with only the provider's per-channel guide, it sees the channels you've looked at.

<p align="center"><a href="media/reminders.mp4"><img src="media/reminders.gif" width="100%" alt="Setting a reminder, and the question when it starts"></a></p>
<p align="center"><sub><a href="media/reminders.mp4">Watch the MP4</a></sub></p>

<p align="center">
  <a href="https://tivibro.app/view/#tv-reminder-set"><img src="screenshots/tv-reminder-set.png" width="49%" alt="A reminder set in the guide"></a>
  <a href="https://tivibro.app/view/#tv-reminder"><img src="screenshots/tv-reminder.png" width="49%" alt="The reminder when the programme starts"></a>
</p>

### Settings

**Blue** in the guide, or **Settings** in the menu.  The channel you're watching keeps playing in the top corner, with what's on beside it, and the settings sit below it at full width.  **Hold OK** (or click the picture) goes back to it in fullscreen (on a TV short of memory it stops for a channel list or guide reload, and it always stops for the set-up screen, the tour and the speed test).

**Finding a setting.**  **Search settings** (the first row of the menu) or **Yellow** searches every setting, advanced ones too: start typing a word ("subtitle", "freeze", "clock", "DNS"), matching settings are listed as you type, and pick one to go straight to it.  Something not working?  **Settings > System > Fix a problem** lists the common problems in plain words (channels freeze, a channel won't play, no guide, no sound, subtitles, movies missing, TiviBro closed or is slow), what to try first, and the settings that matter, one press away.

**Reading the rows.**  Each kind of row looks different, so they don't blend together:

- A **setting with choices** shows its value in a pill on the right; on the focused row **◀ ▶** change it (with the Magic Remote, click the **‹ ›**).
- An **On / Off** setting is a switch: green is on.
- A row that opens a **page** ends with **›**; a **button** (Reload guide now, Check for updates) has its name in the accent colour.
- **Facts** (versions, when the guide loaded, status) sit quietly on a darker band, and **notes** have a bar beside them.
- Something that **wants you**, like an update ready to install, is green with a **NEW** badge, at the top of its page, and its section has a green dot in the menu.
- Under each name is its first sentence; the whole explanation shows at the bottom of the screen for the row you're on.

**One home for each setting.**  A setting that matters in more than one place (live pause, channel logos, Skip intro, the TMDB token) lives in one section.  The others show it as a link with what it's set to now and where it lives ("In Recording and live pause"); OK opens it there, on that row.

**Long lists.**  A page with more than 25 settings (the cricket teams, Merge groups, hidden channels) starts with **Find in this list…**: type a few letters and only the rows with them in their name stay, until **Show all**.

**Advanced settings.**  Each page shows what most people change first.  The ones people set once, or only to troubleshoot (buffer details, the player engine, stream format, the network helper, learning a button, detailed logging and so on), are at the bottom of the same page under an **Advanced** heading: never behind another row.  **Nothing is more than one page down**: a page only opens for a list (each playlist, Manage groups, hidden channels, Fix a problem).  Search finds any setting.

The sections, in the order the TV lists them.  Every option is explained, with its default, in [Every setting](#every-setting):

| Section | What's in it |
|---|---|
| [**Language**](#settings-language) | TiviBro's language |
| [**Playlists and accounts**](#settings-playlists-and-accounts) | Add and switch playlists, connection and User-Agent, reloads, subscription expiry and connections, the set-up tour, each playlist's own guide, names and event channels, DNS |
| [**Phone app and web editor**](#settings-phone-app-and-web-editor) | Pair the TiviBro phone app, the phone app connection and paired phones, and the web editor (QR code, address, password, port).  In release builds it's called **Web editor** |
| [**Guide**](#settings-guide) | How your guide is built, provider guide mode and offset, your own guide sources, reloads, public fill-in, guide coverage, assigning a guide, and how the guide looks |
| [**Channels and groups**](#settings-channels-and-groups) | Manage groups, sorting, which special groups show, My teams, event channels, your own groups, hidden groups and channels, tidy-up |
| [**Sports**](#settings-sports) | Your teams, their scores while you watch and alerts, the My teams group, the Sports screen, hidden scores |
| [**Channel and group names**](#settings-channel-and-group-names) | Tidy how names read ("USA \| ESPN HD" becomes "ESPN"): the preloaded rules and your own prefixes and suffixes |
| [**Playback**](#settings-playback) | Buffer, aspect, catch-up steps, switching channels and what happens when one stops working, memory-safe playback; advanced: player engine, stream format, connection, HDR |
| [**Audio and subtitles**](#settings-audio-and-subtitles) | Audio language, surround and the audio converter, subtitles and closed captions and how they look, subtitle languages for OpenSubtitles |
| [**Recording and live pause**](#settings-recording-and-live-pause) | Recording to a USB drive, pausing live TV and the rewind buffer |
| [**Remote and buttons**](#settings-remote-and-buttons) | Up and Down in fullscreen, each button in the player, the guide, the Channels screen and Movies and Shows, the quick menu's buttons, learning a button |
| [**Servers and storage**](#settings-servers-and-storage) | Add Plex, Jellyfin, a media server, a share, WebDAV, Dropbox or Google Drive; every server and library you've added |
| [**Movies and shows**](#settings-movies-and-shows) | Where they open, the order, next episode, hiding spoilers, where details come from (TMDB or TheTVDB) |
| [**My media**](#settings-my-media) | Your libraries (each with its own page), add a library, look for new files, display and shelves, and Trakt |
| [**Jellyfin**](#settings-jellyfin) | Servers, signing in to each, libraries, who's watching, the same rows as Plex |
| [**Plex**](#settings-plex) | Sign in, servers and libraries, home rows and Top 10s, quality, Up next, theme music, the trailer on a movie's page, hiding spoilers |
| [**Reminders and watchlist**](#settings-reminders-and-watchlist) | When reminders come up, the watchlist, every reminder coming up, holding notices during movies |
| [**Profiles**](#settings-profiles) | Add a profile, each one's name, colour, PIN and Plex user, a Kids profile's channels and screens, Who's watching at start |
| [**Parental controls**](#settings-parental-controls) | Content filter, PIN, what it protects, blocked groups and channels |
| [**Appearance**](#settings-appearance) | Burn-in protection and the screensaver, start screen and navigation, theme, accent colour, background, focus style, text size, panels over video, logos, clock, numbers |
| [**Online services**](#settings-online-services) | The one place for TMDB (movie and show details and posters), OpenSubtitles, Trakt and your Plex account |
| [**Backups and restore points**](#settings-backups-and-restore-points) | Everything saved, to put back on this TV or another one |
| [**System**](#settings-system) | Fix a problem, your version and updates, about and licences, report a problem, connection and speed tests, logs, what this TV can play, status, provider status |

The phone app's **Settings** tab and the web editor's **Settings** page show the same sections, pages and rows, drawn the same way.  The TV's Settings home, the phone app's and the web editor's list show the sections in the same four groups: **Watching**, **Library**, **You** and **System**.  The everyday ones are big tiles (cards in the phone app) saying what each is set to now, the rest are listed under them.  The search box at the top searches every setting: the results are grouped by section, show where each one lives and, for a switch or a choice, what it's set to.  A long page has chips across its top that jump to each part.  A choice with a few short values shows them all on its row; one with more opens a list from the bottom of the screen, and tapping a value saves it.  There's no Save button: every change is made on the TV straight away.

The phone app's Settings works while TiviBro is behind another app (YouTube, say) too: it shows the last copy of Settings TiviBro left, with a note saying so.  Switches and choices you change there are made the moment TiviBro is back on screen, and the TV says how many.  Buttons that do something right away (a test, a scan, a restart) need TiviBro on the TV's screen.  A PIN on Settings is asked for as usual.

<p align="center"><a href="media/settings.mp4"><img src="media/settings.gif" width="100%" alt="Settings and appearance"></a></p>
<p align="center"><sub><a href="media/settings.mp4">Watch the MP4</a></sub></p>

<details>
<summary><b>Screenshots</b></summary>
<p align="center">
  <a href="https://tivibro.app/view/#tv-settings"><img src="screenshots/tv-settings.png" width="49%" alt="Settings"></a>
  <a href="https://tivibro.app/view/#tv-settings-look"><img src="screenshots/tv-settings-look.png" width="49%" alt="Appearance"></a>
</p>
</details>

### Updates

**Settings > System > Storage** shows what TiviBro keeps on the TV and how much room each part takes: guides, playlists and their lists, movie and show lists, My media, pictures kept for Plex, the audio converter's working space and the screensaver videos.  **Clear leftovers** removes what playlists you've deleted left behind (from older versions; deleting a playlist now takes its lists and guides with it) and work an earlier session didn't finish.  **Clear kept pictures and guides** frees more: they come back by themselves.  Posters for Movies and shows sit in the TV's own web cache, which webOS keeps to a set size and clears when TiviBro is uninstalled.

**Settings > System** shows your version and checks GitHub for a newer one.  TiviBro also checks by itself once a day and shows a short note when there is an update; nothing is installed without you.

- **Install** (rooted TVs with the Homebrew Channel): downloads the new version, checks its fingerprint, installs it, and restarts TiviBro with all your settings.
  On alpha 284 or 285, Install says the update has no valid signature (a bug in those two versions): update once from the Homebrew Channel instead (open it, choose TiviBro, then Update).  On a box, Check for updates on those two found nothing: install the newest once from tivibro.app/tv in Downloader.  From alpha 286, both work again.
- **What's new** lists the changes in that version.
- **Update channel**: **Beta** gets tested builds that change less often; **Alpha** gets every new build as it comes out, with new features first and some rough edges.  It starts on the kind of build you are running, so alpha testers stay on Alpha.  Boxes follow it too.
- On TVs that aren't rooted, the page tells you the new version is out; install it from a computer as before.
- On an Android TV or Fire TV box, **Install** downloads the new version from GitHub and installs it over the old one, settings kept.  The first time, the box asks you to let TiviBro install apps.
- **Go back to an earlier version** (rooted TVs): lists the releases before yours.  Pick one and TiviBro checks it like an update (its fingerprint and TiviBro's signature), saves everything it keeps on the TV first (settings, channel edits, favorites, reminders, plus a restore point), then installs it.  Recordings, your playlist and My media aren't touched.  Automatic update checks turn off so the newer version isn't offered straight back.  After you update again, **Settings saved before going back** puts back exactly what you had.  Releases from before signatures can't be checked, so they aren't offered; the releases page on GitHub has them.

<p align="center">
  <a href="https://tivibro.app/view/#tv-set-updates"><img src="screenshots/tv-set-updates.png" width="60%" alt="System"></a>
</p>

### Profiles

One TV, a few people.  **Settings > Profiles > Add a profile** gives someone their own TiviBro: their own **Favorites**, recent channels and last channel, their own place in movies and shows (Continue watching, watched marks, My list, and My media's), their own colours and text size, and on Plex their own Plex Home user.  Playlists, the guide, channel names and groups, playback settings, recordings and reminders are shared.

Until you add a profile nothing changes: no question at start and nothing new in the menu.  You are the first profile, and everything you had stays yours.  With two or more:

- **Who's watching?** comes up when TiviBro starts (turn it off in Settings > Profiles to open in the profile used last).
- The top of the menu shows the profile in use; **OK** there switches.
- A profile can have its own PIN, a Kids profile too.  It's asked every time someone picks that profile, in Who's watching at start too, with the Who's watching screen kept behind it so nothing of the profile shows first.  **Back** there can't skip it.
- Coming back to TiviBro after it was closed or left in the background asks again: Who's watching returns after a few seconds away when the profile in use has a PIN, or after a minute when Who's watching at start is on.
- While another profile is in use, opening a different profile's page in Settings > Profiles (its PIN, deleting it) asks for the first profile's PIN, when it has one.
- Each profile's page has **Plex user**: the Plex Home person it watches as, with their watched marks and limits.  Switching profile switches Plex too.
- Trakt stays with the first profile, so another profile's watching never goes to your Trakt.

**Kids profiles.**  When you add a profile, say it's for a child.  A Kids profile sees only what you tick on its page: its **Channel groups** (groups the provider adds later stay out), its **Movie categories** and **Show categories**, and which of Movies, Shows, My media and Plex are in its menu.  It has no Settings, no Edit on phone and no Report a problem, its channel options are only about watching (and its own Favorites), and the phone app can't change anything while it's in use.  Leaving it asks for the parental PIN; the first Kids profile asks you to set one if there isn't one yet.

### Parental controls

**Content filter**, at the top of **Settings > Parental controls**, takes channels out of TiviBro altogether, no PIN needed: they never show in the guide, any list, Search, the phone app or the web editor.

- **Hide adult channels** catches channels and groups named Adult, XXX, 18+, Porn, Erotic and the like, in several languages, and channels the provider marks as adult.  Adult movie and show categories (Movies, Shows) are hidden too.  "Adult Swim" stays.  A new TV asks on the set-up tour's first screen, with **Yes** picked.
- **Add a word or call sign…** hides every channel and group with that whole word in its name: a city's affiliates by call sign, shopping channels, a sports league you never watch.
- While watching or in the guide, a channel's or group's options have **Hide with the content filter** (asked first).
- Each word, channel and group is listed there with **Remove**, and **Left out of this playlist** says how many channels and groups the filter takes out.  Nothing is deleted: remove an entry and the channels come back.

Set a PIN under **Settings > Parental controls**, then **Hold OK** on any channel or group and choose **Block channel** (or block a whole group from its options).  Decide whether the PIN guards blocked channels, Settings, or both, and whether it stays unlocked until TiviBro restarts.  **Lock now** locks it again straight away.  Blocked channels show **Locked** instead of their programme, and blocking the channel that's playing stops it.  All options: [Settings: Parental controls](#settings-parental-controls).

<p align="center"><a href="media/parental.mp4"><img src="media/parental.gif" width="100%" alt="Setting a PIN, blocking a channel, and the PIN question"></a></p>
<p align="center"><sub><a href="media/parental.mp4">Watch the MP4</a></sub></p>

<p align="center">
  <a href="https://tivibro.app/view/#tv-settings-parental"><img src="screenshots/tv-settings-parental.png" width="49%" alt="Parental controls with a PIN"></a>
  <a href="https://tivibro.app/view/#tv-pin"><img src="screenshots/tv-pin.png" width="49%" alt="A blocked channel asks for the PIN"></a>
</p>

### Screensaver

An OLED screen left on the same picture can wear in.  After a while with no button pressed (5 minutes unless you choose), while nothing plays (a video in the guide's preview, picture-in-picture or Multiview counts as playing; a button on the phone app counts as a button), TiviBro's screensaver comes on with the looks you pick, a new one every 5 minutes unless you choose:

- **From the space station**: NASA's footage of the Earth from the International Space Station, three seamless scenes, the clock in the dark part of the picture.  Off until you turn it on; then the TV downloads about 27 MB once (it needs the network helper).  Not over a paused video, which keeps the TV's player.
- **Earth at night**: the Earth turning slowly, city lights on the dark side and a thin edge of daylight, from NASA's Blue Marble and Black Marble maps.
- **Sunrise from space**: the sun coming up over the edge of the Earth, the clock above it.
- **Northern lights**: curtains of light over mountains, mirrored in a lake.
- **Nebula**: a cloud of gas and stars drifting slowly.

  These two are videos, drawn ahead at full quality because a TV's graphics chip can't draw them smoothly: off until you turn them on, then the TV downloads about 18 MB each once, like the space station.
- **Glass**: slow colour behind a frosted card with the clock and your next game.
- **Clock**: one big thin clock, the seconds beside it and a line filling across each minute, with your next game.
- **My teams**: your teams' games on a card that glides slowly, each with its sport's badge (NBA, NHL, NFL, college and the rest), both logos, the score or start time, LIVE while it's on, over the teams' own colours.
- **From your Plex**: a picture from your Plex home, dimmed and slowly moving, with its title.
- **Bouncing logo**: the TiviBro V gliding from wall to wall like the old DVD screensaver.

The Earth, Glass and My teams pictures are drawn by the TV's graphics chip, half the screen's size and scaled up (the Earth's edge smoothed), and get smaller still on a TV that can't keep up.  A look with nothing to show (no game, no Plex, its video not downloaded yet) is skipped; the two Earth pictures are left out while Memory-safe playback is on.  Nothing stays in one place: the pictures move, the clock and cards glide smoothly, and the whole screen shifts a few pixels every minute.  **Brightness** (Dim, Medium, Full) sets how bright it all is.  Over a **paused video** it comes on too, after its own wait (5 minutes unless you choose).  Over the channel in the corner of **Settings** or **Search** it comes on after the usual wait: the channel stops while it shows, and a live channel plays in the corner again once you're back.  The first button you press only brings TiviBro back, so it never changes the channel by accident.  While it shows, the TV's own screensaver waits; an hour in, it takes over for the night (or TiviBro's keeps going, if you choose).

**Turn the screen off instead** skips the looks: with nothing playing, the screen goes off the way the TV's own Screen off does (the sound too), and any button turns it back on.  Over a paused video the looks still show.  It needs a rooted TV (the Homebrew Channel): other TVs don't let an app turn their screen off, so there the screen dims instead, and TiviBro says so the first time.

**What it shows: Just dim the screen** leaves out the looks: after the wait, a dark veil comes over TiviBro (still faintly visible behind it), as the dimming did before the screensaver came in.  Over a paused video the looks still show.

Turn it off, pick the looks, set the waits and the brightness, or **Preview** all of them or one, on its own page: [Settings > Appearance > Screensaver](#settings-appearance).  With it off, the screen dims after 10 minutes instead (Burn-in protection).

### Opening TiviBro from other apps

A home screen, a launcher, a script over SSH or Home Assistant can open TiviBro straight onto something: a channel, a team's game, any game on Sports, the guide or another part of TiviBro, a search, a Settings section, or the last channel.  It works when TiviBro is closed (it opens it once the channels are in) and when it's already open (it comes to the front).

There are two ways to ask, with the same result:

- **Launch params:** launch `app.tivibro.tv` with `{"open":{"action":"channel","number":206}}`.
- **A link:** `{"contentTarget":"tivibro://team/nhl:det"}`.  LG's own deep links work the same way.

| Link | Opens |
|---|---|
| `tivibro://channel/206` | Channel 206.  A channel can also be found by guide id (`?epg=`) or by name (`?name=ESPN`), matched the way your channel list shows it. |
| `tivibro://team/nhl:det` | The Red Wings' game on now, for a team you follow in My teams.  `?start=` (ms) picks one of several.  When the game is on several channels and one doesn't start, the next is tried. |
| `tivibro://game?league=laliga&q=espanyol-celta` | A game on Sports, by its league and teams (or by ESPN's id: `tivibro://game/401234567`): its page, or with `&play=1` your best channel for it, the others tried in turn. |
| `tivibro://view/guide` | The guide.  Also `live`, `movies`, `shows`, `media`, `onnow`, `sports`, `recordings`, `search` and `settings`. |
| `tivibro://search/lions` | Search, with "lions" typed in. |
| `tivibro://settings/recording` | Settings, on Recording and live pause. |
| `tivibro://last` | The channel you watched before. |

Over SSH:

```sh
luna-send -n 1 luna://com.webos.applicationManager/launch '{"id":"app.tivibro.tv","params":{"contentTarget":"tivibro://view/guide"}}'
```

Hidden channels are never opened, and locked ones still ask for the PIN.  Every action and field, with Home Assistant and webOS examples: [LAUNCH-API.md](https://github.com/ohmybahgosh/TiviBro/blob/main/docs/LAUNCH-API.md).

---

## Every setting

Every option in **Settings**, section by section, in the order the TV lists them, with its choices and what it does.  The default is in **bold**.  Changes take effect straight away; nothing needs a restart.  The phone app's **Settings** tab has the same sections in the same order.

On a row with a choice, **◀ ▶** change it (with the Magic Remote, click the **‹ ›** arrows).  **OK** opens a row that leads to a page (marked **›**) or runs an action.  **Back** goes up a page, then to the section list, then to the menu.

### Settings: Language

- **Automatic: the TV's language** (default): the language of the TV's menus.  The line under it says which that is.
- **English**, **Español**, **Español (España)**, **Português (Brasil)**, **Português (Portugal)**, **Русский**: TiviBro in that language, whatever the TV is set to.  **Español** is Latin American Spanish; **Español (España)** is the same with Spain's words (ordenador, mando a distancia, en directo, pulsa).  A TV set to Spain's Spanish gets it automatically.  **Português (Portugal)** is the Brazilian translation with Portugal's words (ecrã, telemóvel, Definições, "A carregar"), and a TV set to Portugal's Portuguese gets it.

See [Language](#language).

### Settings: Playlists and accounts

Your playlists and how often their channel lists reload.  **OK** on a playlist opens its page.  The guide, names and channels of the first playlist have their own sections: [Guide](#settings-guide), [Channel and group names](#settings-channel-and-group-names) and [Channels and groups](#settings-channels-and-groups).

**Several playlists at once.**  Every playlist that is on is used at the same time, like TiviMate.  In the group column of the Channels screen and the guide, each playlist gets its own section: a heading with the playlist's name, and its groups under it.  Favorites, All channels, Recent, My teams and your own groups stay at the top and can hold channels from any playlist.  **Up** and **Down** step over the headings.  With one playlist on, nothing changes.

- Each channel plays from its own playlist: its server, login, User-Agent and catch-up.  Each playlist's guide (its provider guide, its guide sources, its time offset) covers its own channels, even where two guides use the same guide ids, and public fill-in covers the channels nothing else does, for each playlist that has **Public guide fill-in** on.  Search, reminders, the watchlist, My teams, catch-up and Movies on now work across all of them.
- **Channel numbers** stay unique: the first playlist keeps its own numbers, and each other playlist's start at the next thousand after the highest number before it (after a first playlist that ends at 1523, the next one's channel 1 is 2001).  The number keys reach every channel.
- **Each playlist keeps its own settings** for channel and group names (including **Hide channels with nothing on**), event channels and the time zone their times are in, its guide, and its set-up tour (on its page under **Playlists**).  The content filter covers every playlist.
- **Movies and Shows** show every playlist's movies and shows together: Continue watching, My list and All at the top, then a heading per playlist with its categories.  Each title plays from its own playlist.  Languages apply to all of them; hiding a category is kept by its playlist.
- **Mixing playlists** (Settings > Playlists and accounts, with two or more on): each other playlist has a **Mix into the first playlist** part on its page, with a switch for each place its channels can show up besides its own section: **In All channels**, **In Favorites and your groups**, **In My teams**, **In Events by time**, **In Movies on now**, **In Recently added** and **In Search**.  All are on, as before these switches.  Off only leaves that playlist's channels out of that place: a channel of it already in one of your groups is kept there, out of sight, and is back when the switch is on again.  Its own groups, under its heading, always show.  The **Mixing playlists** row says "All mixed in", "Partly mixed in" or "Not mixed in", and lists each playlist with how many of its seven switches are on.
- The **first playlist** is the one at the top: its groups come first, and your Favorites, your own groups, Recent and reminders belong to it.  Hiding, renaming or moving a channel or group of another playlist is kept with that playlist, so it is still there when you turn the playlist off and on again, or make it the first.
- A playlist added from **Add playlist…** joins the others; the first playlist stays first.  Turn a playlist off (**Playlist on**) to take its section out without deleting anything.  With several, **Settings > Playlists and accounts > Playlists on or off** has a switch for each: switch as many as you like, and the lists change once you leave the page (turning off the one in use moves to the next one when you leave Settings).
- The other playlists open from the copy the TV keeps of their lists, and reload in the background, one at a time.  Together, the playlists that are on can have up to 250,000 channels (120,000 on a TV with 1 GB of memory, or after TiviBro closed while playing, when background loads also wait until nothing plays, and a big playlist leaves the lists while it reloads); a playlist that would go past that is left out, with a message.  Movies and Shows load other playlists' titles up to 200,000 of each kind in all (60,000 in that case).
- **Settings > Guide** shows the first playlist's guide, then a **Guide for** page for each other playlist that is on.
- If the first playlist can't load when TiviBro starts, the screen that says so offers **Try again**, **Change the connection**, or making another playlist that is on the first one.
- Turning a playlist off while one of its channels or movies plays stops it.  A reminder for another playlist's channel opens that channel.
- The web editor shows every playlist's channels, with each group's playlist next to its name; its **Channel and group names** page has a **Rules for the playlist** list to edit each playlist's rules.  Smart clean-up has a **Clean up** list: every playlist that is on, or just one; every change is kept by the playlist it belongs to.  Restore points list the playlists they cover (**For ...**): restoring one puts back those playlists' edits, leaves a playlist turned on since as it is, and skips one that is off now.  The phone app's channel list shows each group's playlist in front of its name, and its Movies and Shows each category's.

<p align="center">
  <a href="https://tivibro.app/view/#tv-set-playlists"><img src="screenshots/tv-set-playlists.png" width="32%" alt="Playlists"></a>
  <a href="https://tivibro.app/view/#tv-set-playlist"><img src="screenshots/tv-set-playlist.png" width="32%" alt="A playlist's page"></a>
  <a href="https://tivibro.app/view/#tv-set-playlist-2"><img src="screenshots/tv-set-playlist-2.png" width="32%" alt="A playlist's guide settings"></a>
</p>

| Setting | Choices | What it does |
|---|---|---|
| *(each playlist)* | | Its name and type, whether it is the first playlist or on, and how many channels it has.  **OK** opens its page (below). |
| **Add playlist…** | | Opens the setup screen for another Xtream Codes, M3U, Stalker portal or Tvheadend playlist, which is then used next to the ones you have.  Each playlist keeps its own hidden items, renames, guide and name rules.  From the phone app it's easier: share your provider's link to it. |
| **Warn before a subscription ends** | Off · 1 day · **3 days** · 7 days · 14 days | A message on the TV when a playlist's subscription ends within that many days, and once it has ended (for 30 days after).  Once a day at most, and never over something else on screen.  **Not for this playlist** stops it for that playlist until its end date changes, so a renewal brings it back.  Your provider has to say when the subscription ends: most Xtream Codes and Stalker providers do, and the date also shows beside the playlist here. |
| **DNS** *(under Finding your provider)* | **The TV's own** · Cloudflare (1.1.1.1, 1.0.0.1) · Google (8.8.8.8) · Quad9 (9.9.9.9) · Quad101, Taiwan (101.101.101.101) · ControlD Unfiltered (76.76.2.0) · ControlD Uncensored (76.76.2.5) · Cloudflare, Google, ControlD Unfiltered or ControlD Uncensored over HTTPS · A DNS server I type | Which DNS the network helper uses to find your providers' servers.  The TV's own is right for most.  Try another when a provider's address isn't found, or your internet provider blocks it.  Over HTTPS also hides the names you look up from your internet provider; each is tried at its second address when the first is blocked (1.0.0.1 for Cloudflare).  If the one you pick doesn't answer, the TV's own is used.  Your network's own names (like a server at home) always use the TV's.  **A DNS server I type** adds a **DNS server** row: one or two addresses, IPv4 or IPv6 (like 192.168.1.1, or 2001:de4::101), or a DNS-over-HTTPS link (like https://dns.example/dns-query).  A name with only an IPv6 address is found too.  The first setup screen has the same choice, under **Connection**, for a provider that needs it before any playlist works. |

Each playlist in the list starts with when its subscription ends ("Expires 19 Nov", "Expires in 3 days" in the last two weeks, "Expired 2 Oct"), when the provider reports it.

On a playlist's page:

| Setting | Choices | What it does |
|---|---|---|
| **Make this the first playlist** | | With several playlists on: its groups come first, and the Favorites, your own groups, Recent and reminders shown are this playlist's.  With only one playlist on, this row is **Use this playlist**, which switches the TV to it. |
| **Move up** / **Move down** | | With several playlists: its place in the list of playlists (on the TV, in the phone app and in the web editor).  The other playlists' groups follow this order. |
| **Playlist on** | **On** · Off | On: its channels are in the lists, in its own section.  Off keeps the playlist with its login, groups, favorites and names, and takes it out of the lists until you turn it on again (instead of deleting it).  Turning off the first playlist makes the next one that is on the first; the last one on stays on.  The web editor's Playlists page has **Turn off** and **Turn on** too. |
| **Name** | | The name shown in Settings and the web editor. |
| **Connection** | | Server, username and password (or the M3U address).  Opens the setup screen, which tests the login before saving. |
| **User-Agent** | **Default** or your own | Only if your provider asks for a specific one (TiviMate's "User-Agent" setting).  The network helper sends it for this playlist.  A channel whose line in an M3U playlist ends with `\|User-Agent=...` sends its own instead, and `\|Referer=...` and `\|Origin=...` go with it too (VLC's `#EXTVLCOPT:http-user-agent` and `http-referrer` lines as well). |
| **Reload channel list** | Every app start · Every 6 hours · **Every 12 hours** · Every day · Every 2 days · Every week · Only when I ask | How often the channel list is fetched again.  Your groups, renames and hidden items are always kept. |
| **Reload channels now** *(playlists that are on)* | | Fetches the channel list right away.  While it reloads this row is **Stop reloading**, which stops it and keeps the channels from the last load. |
| **Last reloaded**, **Subscription expires**, **Connections allowed** | (information) | From your provider, when it reports them. |
| **Guide ›** | | This playlist's guide: the same rows as **Guide for** your playlist in [Settings: Guide](#settings-guide). |
| **Set-up tour** *(playlist in use, on the TV)* | | Runs the [set-up tour](#the-set-up-tour) again: countries, names, East or West, your city, event channels, clutter, logos and look.  Shows when you last applied it. |
| **Channel and group names ›** | | This playlist's name rules: the same page as [Settings: Channel and group names](#settings-channel-and-group-names). |
| **Event channels ›** | | This playlist's [event channels](#event-channels-pay-per-view-and-sports-passes) (see [Settings: Channels and groups](#settings-channels-and-groups)). |
| **Not responding** | | A playlist whose server didn't answer on the last load is marked **Not responding** in the list, with a **Delete…** row under it, so a dead one goes in two presses.  Open it instead to change its login or address. |
| **Delete this playlist** | | Removes the playlist with its groups, favorites, hidden items and cached data.  **Playlist on** (off) keeps them instead.  Your only playlist can be deleted too (an expired one, say): TiviBro then starts again on the screen that adds a playlist. |

### Settings: Phone app and web editor

Its own section in Settings, right under Playlists and accounts.  The TiviBro phone app is a big part of TiviBro, so it isn't tucked inside another page.

Two different ways to use a phone with TiviBro, on one page.  Each works without the other: the phone app doesn't need the web editor switched on.

- **The TiviBro phone app** (Android) is a remote with the guide, On now, Sports, Movies, Shows, My media, reminders, backups and all of these settings.  Its places sit along the bottom: **Home** (back to the home screen), **Remote**, **Live** (Channels, Guide, On now, Sports), **Library** (Movies, Shows, My media, Plex) and **Settings**, with **Search** at the top; away from the Remote, what the TV plays is one line above them (tap it for the Remote).  The ≡ button at the end of the Movies, Shows, My media and Plex search boxes opens that home's **Arrange shelves**.  Pair it once with **Pair the TiviBro app…**: that QR code is scanned inside the app, not with the phone's camera.
- **The web editor** works in any browser, for bigger jobs: groups, channels, names, Smart clean-up, guide matching, reminders and backups.  **Open it in a phone's browser (QR code)** is for the phone's camera.  The phone app opens the editor by itself (**Edit channels**), so the switch below is only needed for a browser.

In release builds, where the phone app isn't offered yet, this page is called **Web editor** and has only the web editor's rows.

**The TiviBro phone app**

The TiviBro app for Android is a remote and a second screen for this TV.  Pair a phone once and it stays paired.

- **The home screen** shows one TV at a time, the one you used last: its state with a power button, **Now on the TV** (the channel, the programme and how far into it, or the movie or episode with its poster: tap a Plex one to open its page), a **Search** box at the top (channels, what's on now and later, and your provider's movies and shows, in one search), a big **Remote** across the card, then two rows of shortcuts (**Guide** first; when a TV has more than fit, the eighth is **More** with the rest), the shortcuts it has (**Sports**, **On now**, **Movies and Shows**, **My media**, **Plex**, **Reminders**, **Recordings**, **Edit channels**, **Backups**, **Settings**), and its reminders **Coming up**.  With several TVs, swipe the card for the next one (the dots under it say which), or tap the TV's name for a list of them all, where one that's off can be turned on and one showing another app can open TiviBro.  **Add a TV** is at the top with one TV, and in that list with several.
- **Remote**: arrows round OK (hold OK for options), Back, channel and volume buttons, play and pause, the colour buttons and Info.
- **Type on your phone**: whenever the TV shows a box to type in (setting up a playlist, Search, renaming a group), the same boxes show at the top of the app.  Type with the phone's keyboard and the TV fills in as you go.  Passwords travel encrypted and are never shown on the phone.
- **Channels**: every channel as TiviBro shows it, by group, with what is on now.  Tap one to play it on the TV, and the star to add or remove it from your Favorites.  **Press and hold** a channel for its options: Favorites, your own groups (in or out, or a new group with it), **Rename…** and **Hide on the TV**.
- **Guide**: pick a time (Now, or any hour in the next day and a half) and a group: each channel shows what is on then (its episode and the episode's title when known, its kind, NEW, the age rating, the year, genres and score, two lines of its story, how long is left) and the next two, and the channel says HD or 4K when its name does.  Tap a channel for its schedule, day by day, with descriptions: **Watch on TV**, or the bell to set a reminder.  The ▶ on each row plays it on the TV straight away, and **press and hold** gives the same options as in Channels.  The bell at the top opens **Reminders**.  Reminders are the TV's own, so they pop up on the TV even while TiviBro is closed.
- **Reminders**: every reminder waiting on the TV, soonest first: the time (or **Live** once it has started), the channel's logo, the programme, and the watchlist word or team that set it.  **✕** cancels one; **Cancel all** (it asks first) cancels every one, and your watchlist stays.
- **Reminders on the phone too**: a minute before a reminder starts, the phone shows a notification with **Watch on TV**, wherever you are.  **Watch on TV** turns the TV on when it can and plays the programme there; when that channel doesn't start, the next one showing it is tried.  The phone keeps its list in step with the TV about every 15 minutes while it is on the same network, even with TiviBro closed on the TV.  The switch **Also on this phone** at the top of Reminders turns it off.  Android 13 and later ask once whether TiviBro may show notifications.
- **Sports widget**: on the phone's home screen, add the **TiviBro Sports** widget and stretch it from a strip to the whole page.  It shows the games of the teams you follow in My teams, read straight from ESPN (so it works with the TV off and away from home).  A live game fills the top in both teams' colours: big logos and score, the clock, where the ball is in football, and **Watch on TV** with the channel your TV found for it (every live game gets one, and the widget scrolls).  With nothing live, the next game does.  Under it, one line per game: what's next and today's results.  Live scores come in every minute (a few hundred bytes from ESPN's per-game feeds), everything else about every 15 minutes, and with its arrow.  **Watch on TV** plays it on the TV (turned on first when it can be), with its channels tried in turn.  Tap anywhere else on a game to open its own card: the score by period, the scoring plays, the last play and win chance while it's live, each team's leaders, both teams' standings and ESPN's highlights (tap one to watch it on ESPN), with **Watch on TV** for each channel your TV has it on.  **All my teams** at the top of the card goes back to all your games (it goes back by itself after 20 minutes).  A live game's card is read again every two minutes while it's open.  It learns your teams from the TV the first time you open the app's Sports tab.
- **Remote widget**: add **TiviBro Remote** to the phone's home screen for a remote laid out like the real one, without opening the app: the arrows on a ring round OK, volume and channel as up-and-down rockers, Back, Home, the menu, the guide, mute, Info, rewind, play and fast forward, and the colour buttons.  Resize it and its layout follows: a strip with the arrows, both rockers and Back, a wide one, a tall one, and nearly the whole page with bigger buttons and a number pad.  The TV button opens TiviBro.  The power button turns the TV on and opens TiviBro when it's off, and turns it off when it's on.  Both widgets use the TV picked for the Quick Settings tile (or your only TV).
- **Recordings**: the USB drive in the TV and its room, then **Recording now**, **Scheduled**, **Recorded** and **Didn't record**, as on the TV's Recordings screen, with how much you've watched.  Tap one to **Watch on TV** (where you left off, or **Watch from the start**), **Stop recording**, **Cancel recording** or **Delete** (it asks first).  To record, tap a programme in the Guide and choose **Record** (one on now records from now to its end, a later one is scheduled), or press and hold a channel for **Record now**.
- **Movies** and **Shows**: the TV's own lists (its languages, hidden categories and PIN) as posters.  Search, pick a category, and open a title: **Resume on TV**, **From the start**, or a show's season and episode.
- **Settings**: every page of TiviBro's Settings on the TV, in the same 20 sections, changed on the TV at once.  When a button asks something (a box to type in, a menu to pick from, an "are you sure"), the question appears on the phone instead of the TV, and your answer goes back to the TV; a username then a password come one after the other.  Rows marked **On the TV** (**Learn a button**, **Button tester**, **Set-up tour**, **Pair the TiviBro app…**, the QR codes) happen on the TV's screen, so look there.  **Settings > My media** adds and manages sources on the phone itself: **Add media** (the TV looks for servers on your network, or type a WebDAV address and login), each source's rescan, content, details and remove, and the TMDB token.  **View app log**, and **TiviBro log** at the bottom of the section list, open the log on the phone.  When the TV's Settings are locked with a PIN, the phone asks for it.
- **Edit channels**: the [web editor](#turning-on-the-web-editor) full screen, already signed in.  Its My media and Backups and restore points pages hand over to the app's own screens.
- **Backups and restore points** (the **Backups** shortcut, also from Settings and the web editor): one screen with three parts.
  - **Saved on this phone**: **Back up now**, and **Back up every week** (while TiviBro is open on the TV and the phone is on your Wi-Fi).  Backups stay on the phone, encrypted.  Put one back on this TV or another paired TV.  The newest 8 automatic backups are kept; named, copied and edited ones stay until you delete them.
  - **Backup file**: **Save a file** makes a backup file on the phone's storage, locked with a passphrase you pick; **Restore a file** opens one.  The web editor's Backups and restore points page restores the same files on any TV.
  - **Restore points on the TV**: the ones the TV keeps, with **Make a restore point**, going back to one (a restore point of how things are now is made first, and TiviBro restarts on the TV), and deleting one.
- **Working on backups without the TV** (each backup's **⋮** menu).  Every one of these makes a new backup and leaves the one you started from alone:
  - **Edit channels on the phone** opens the web editor on the phone with that backup: groups, names, hiding, Smart clean-up and guide matches, with draft history.  **Save** keeps your changes; leaving asks whether to **Keep** them as a new backup.  It uses the channel list the phone kept the last time you opened **Edit channels** with that TV, so open it with the TV once first: there's no setting for it, and after a few seconds the phone says "channel list saved".  It keeps one per playlist you open there (very big lists too), and each backup in the list says which of its playlists you can edit on the phone.  Adding playlists, guide sources and My media still need the TV.
  - **Change settings**: start screen, text size, guide row size, clock, channel numbers, closed captions, hiding adult channels and more.
  - **Name it**, **Duplicate**, **Add playlists from another backup** (the playlists, with their edits, that this one doesn't have) and **Save a copy as a file**.
  - **Delete** asks twice.
  - Then **Restore** the new backup on the TV when you're ready.
- **Add an M3U playlist file**: in **Settings > Playlists and accounts > Add playlist…**, pick **M3U playlist file on this phone** and choose an .m3u or .m3u8 file (40 MB at most).  The TV keeps a copy and reads its channels from it, with no address or login typed.  The web editor's **Add a playlist > M3U** takes a file the same way.  Pick several files at once to make one playlist of them.  To update it, open the playlist (the phone app's **Settings > Playlists and accounts > the playlist > Playlist file**, or the web editor's **Playlists > Edit**) and send the new file: it replaces the old one, or, with **Add its channels to the ones this playlist has**, its new channels are added and the ones the playlist already has are skipped.  Your groups, favorites and renames stay with channels that are in the new file too.  Backups carry playlist files (gzipped, about 12 MB of them in all), and restoring a backup puts them back.
- **Add a playlist from a link**: in your provider's email or message, choose **Share**, then **TiviBro**.  The app says what it found (the password stays hidden), you tick the TVs and boxes that should get it (one or several), and the TV checks the login and loads the channels.  If it won't add, **What the TV tried** under the message shows the TV's log of each try, with logins masked.
- **The same playlist on several TVs and boxes**: in **Settings > Playlists and accounts > Add playlist…** on the phone, tick the other TVs and boxes paired with the phone under **Also add it to**.  Each one logs in and loads the channels by itself, and the app says which got it.  To add one to a single device, open that device in the app and add it there as before.
- **Copy a playlist you set up to another TV or box**: on the phone, **Settings > Playlists and accounts > the playlist > Copy to another TV or box…**.  It takes its login, groups, favorites, hidden channels, names, clean-up rules and guide matches; tick the devices.  Where one already has that playlist, **Where it's there already, set it up the same as here** replaces its set-up (untick it to leave those alone).  Each device restarts TiviBro with it.
- **A new login everywhere**: changing a playlist's **Connection** on the phone (a new server or password) lists your other devices that have the same playlist under **Also change it on**.  Each tests the new login itself.
- **Delete a playlist from your other devices**: the playlist's page on the phone has **Delete from other TVs and boxes…**: it finds the ones that have it, and this TV keeps it.
- **A guide source on several devices**: **Add guide source…** on the phone has **Also add it to**.  On each device it goes to the same playlist, or the first one when that device doesn't have it.
- **Copy settings**: **Settings > Backups and restore points > Copy settings to another TV or box…** copies the parts you tick (Appearance, Playback, Audio and subtitles, Guide, Movies and shows, Notifications and reminders, Parental controls, Remote and buttons, Language) and leaves playlists and accounts alone.  The remote's buttons are only copied between devices of the same kind (an LG TV's Magic Remote has buttons a box's remote doesn't).
- These rows are only in the phone app: it's the one that reaches all your TVs and boxes.

The app, the web editor and the TV share one colour scheme.  The app also turns the TV on (Wake-on-LAN and Bluetooth) and has a Quick Settings tile that opens TiviBro on the TV.

**Listen on this phone**: the TV's sound plays on the phone, on its speaker or your Bluetooth headphones, while the TV's speakers or soundbar stay quiet, the way LG's ThinQ app does it.  It is all of the TV's sound, so changing channels, opening the guide, Plex or another app carries straight on.  Start it with the **Listen** button in the Remote's top row (between Type and Power), the **Listen** tile on the TV's card, or the **TV sound** Quick Settings tile (add it once from the phone's Quick Settings edit screen; it uses the TV picked for the TiviBro tile).  The first time, the TV asks to allow the phone: press **Allow** with the TV's remote.  The phone's volume buttons set how loud; **Stop listening** (in the app or the notification) puts the TV's own sound back where it was, a soundbar included.  Pulling out headphones, a phone call or another app taking over the sound stops it too.  The sound can run a little behind the picture, more with Bluetooth headphones.  No root is needed, but older LG TVs may not have the sound sharing it uses: the app says so.  On an **Android TV box**, TiviBro sends what its own player plays (live TV, movies and shows, Plex and the rest, with **Settings > Playback > The box's player** on, as it is by default) and the box's own sound goes quiet; other apps' sound isn't sent, and there is no Allow to press.  If the phone goes away, the box's sound comes back by itself.

To get it: [download the newest APK](https://tivibro.app/apk/) on your phone and open it to install (Android asks to allow installs from your browser the first time, and Google Play Protect checks each update).  After that the app updates itself: when a newer version is out, **Update now** on the home screen downloads it with a progress bar, checks it is the release GitHub describes and installs it (Android asks you to allow TiviBro to install apps the first time, and to confirm).  The **App update** tile on the first TV's card checks any time, and the first start of a new version shows what's new in it.  **Download** still opens the APK in the browser.  **From Google Play** (the test there): Play installs the updates, not the app.  When Play has a newer version, a card on the home screen says so and **Update on Google Play** opens TiviBro's Play Store page; the **App update** tile asks Play any time.  Then choose **Pair the TiviBro app…** (it turns on **Phone app connection** if it's off) and scan the code with the app.

| Setting | Choices | What it does |
|---|---|---|
| **Phone app connection** | On · **Off** | Lets paired phones reach this TV on your network, also while TiviBro is closed or another app is on screen.  If webOS stops it, it comes back within 5 minutes, and after an install with the install script it's back right away.  Off: phones can't find or reach it (it asks first while phones are paired). |
| **Pair the TiviBro app…** *(on the TV)* | | Turns the connection on if needed and shows a QR code and a 12-character code for the app, for 10 minutes or until a phone pairs.  Five wrong codes end that code. |
| **Paired phones** | | Each phone, when it was added and last seen.  Select one to remove it; it can't connect again until you pair it again. |
| **This TV's name** | | How phones show this TV. |
| **Address** | (information) | This TV's network address and the port the app uses (47810). |

To turn the TV on from the phone, switch on **Turn on via Wi-Fi** in the TV's own settings (General, Devices, External devices, or Connection, depending on the model).  The app learns the TV's Wi-Fi and wired addresses while the TV is on and wakes all of them, so it works whichever way the TV is connected.

**Turn on** also wakes the TV over Bluetooth, the way LG's ThinQ app does, at the same time as over the network.  This helps when the network alone doesn't wake it.  It needs the phone's Bluetooth on, **Turn on via Bluetooth** on the TV where the TV has it (next to **Turn on via Wi-Fi**), and on Android 12 and later the **Nearby devices** permission, which the app asks for the first time you press **Turn on**.  There is nothing else to set up: the app registers itself with the TV the next time it finds the TV on, and **Forget this TV** removes it again.  The Quick Settings tile uses Bluetooth too once it is allowed (it never asks).  If Bluetooth is off on the phone, the app says so and wakes the TV over the network only.  Reading the TV's Bluetooth address needs a permission the TV only gives TiviBro on a rooted TV (installed with the Homebrew Channel or install.sh); on other TVs **Turn on** uses the network only.

**The web editor**

<p align="center">
  <a href="https://tivibro.app/view/#tv-set-editor"><img src="screenshots/tv-set-editor.png" width="49%" alt="The web editor, off"></a>
  <a href="https://tivibro.app/view/#tv-set-editor-on"><img src="screenshots/tv-set-editor-on.png" width="49%" alt="The web editor, on"></a>
</p>

| Setting | Choices | What it does |
|---|---|---|
| **Open it in a phone's browser (QR code)** *(on the TV)* | | Turns the editor on and shows the code for your phone's camera, the same as **Edit on phone** in the side menu.  It doesn't pair the TiviBro app. |
| **Web editor for browsers** | On · **Off** | Starts the editor.  It switches off whenever TiviBro closes.  The phone app works either way. |
| **Keep it on** | On · **Off** | Starts the web editor by itself whenever TiviBro starts, after updates too, with the same password. |
| **Open this address**, **Password** | (information) | Shown while it runs: the address to open on a device on the same network, and the password to type. |
| **Browsers connected** | (information) | How many browsers are using the editor now. |
| **New password** | | Makes a new password and logs out every browser. |
| **Port** | **8787** · 8080 · 8000 · 9090 · 18787 · 28787 · 38787 · 48787 · 58787 · 61787 · Random high port | Change it if another device on your network already uses this port, or if your network blocks it: the high ones often get through where the common ones don't.  A random port is picked once and kept, so a saved address keeps working. |
| **New random port** | | Only with a random port: picks a different one.  Saved addresses and bookmarks stop working. |
| **Say when changes arrive** | **On** · Off | Under **Notices**.  A short note on the TV when changes from the web editor are applied, or when settings changed on the phone while TiviBro was closed are made.  Off: they're made quietly. |

### Settings: Guide

Where the programme guide comes from, for the playlist in use, and how it looks.  Each playlist's page under [Playlists](#settings-playlists-and-accounts) has the same guide rows for that playlist.

**How your guide is built.**  The page starts with the order TiviBro builds your guide in:

1. **Your provider's guide.**
2. **Your own guide sources**, the first one first.  They fill the channels your provider's guide leaves empty, and take over one it has only where their programmes agree (similar titles at the same times), so a source with more days but the wrong schedule doesn't win.
3. **Public fill-in**, only for channels nothing else covers: epg.pw, iptv-epg.org, epgshare01, and the free streaming apps' own guides from i.mjh.nz (Pluto TV, Samsung TV Plus, Plex and The Roku Channel) for their channels.
4. **Matching:** each channel is linked to a guide channel by its guide id, then its name.  A wrong one: **Hold OK > Assign guide**.

A channel that will never have a guide (a radio stream, a camera, an event slot): **Hold OK > No guide for this channel**.  It drops out of matching and public fill-in, and stops saying "No guide information".  The web editor's Guide page does many at once (**Ignore**).

With public guides on, if the provider guide fails, the guide status says it is checking public guides.  Once they supply current matching listings, it says **Provider guide unavailable; using public guides.**  If they supply none, it says so instead.  If the guide TiviBro already had is still there, it says it is **using the saved guide**.  The original error stays in the guide's details.

<p align="center">
  <a href="https://tivibro.app/view/#tv-set-guide"><img src="screenshots/tv-set-guide.png" width="49%" alt="How your guide is built"></a>
  <a href="https://tivibro.app/view/#tv-set-guide-2"><img src="screenshots/tv-set-guide-2.png" width="49%" alt="Guide settings, further down"></a>
</p>

| Setting | Choices | What it does |
|---|---|---|
| **Provider guide** | Xtream: **Per channel** · Full XMLTV file · Off.  M3U: **From playlist** · Off | *Per channel* asks for each channel's programmes as you browse: light and fast.  *Full XMLTV file* downloads the provider's whole guide: days ahead, guide search and manual matching, but often 20 to 200 MB.  *Off* uses only your own guide sources. |
| **Provider guide time offset** | −12:00 to +12:00 in half hours, **0:00** | Use it when every programme from the provider guide is too early or too late. |
| **Fix the guide's time zone** | **On** · Off | Xtream Codes playlists with the full guide.  Some providers send it in their server's own time zone but marked as UTC, so every programme is hours off.  TiviBro compares it with the provider's own per-channel listings as you browse, and once two channels (or three programmes) agree on the same shift, corrects the whole guide and says so.  The row then shows by how much.  Off undoes it. |
| **Guide sources ›** | | Extra XMLTV guides (`.xml`, `.xml.gz` or `.xml.xz`), used after the provider guide: they fill channels it doesn't have, and take over one it has only where their programmes agree with it (the same titles at the same times), so a guide with more days but the wrong schedule doesn't win.  **OK** on one to edit its address, give it its own time offset, move it up or down (the first one wins when two cover a channel) or remove it.  **Add guide source…** adds one.  The [web editor](#the-programme-guide) has a list of free guides by region, and after a guide load each source there says how many of your channels it matched. |
| **Reload guide** | Same choices as the channel list, **Every 12 hours** | How often the guide is downloaded again.  When your provider adds channels with guide ids (or, with matching by name, names) the stored guide doesn't cover, it's also downloaded again right after the channel list, so they get their programmes without waiting. |
| **Keep past days** | 1 · **2** · 3 · 5 · 7 days | How far back the guide keeps programmes, for catch-up browsing.  More days use more TV memory. |
| **Match guide by channel name** | **On** · Off | Links channels that have no guide id to a guide channel with the same name. |
| **Public guide fill-in ›** | **On** · Off | For channels with no guide from your sources or your provider: free guides from epg.pw, iptv-epg.org and epgshare01, matched by guide id, a local station's call sign or the name, and the free streaming apps' own guides (i.mjh.nz: Pluto TV, Samsung TV Plus, Plex, The Roku Channel) for their channels, matched by the app's channel id.  Inside: **Fill in from public guides**, **Countries** (**Automatic**: the countries of the channels that need a guide, or up to eight you choose), **Sports guides** (**On**: US sports networks and team channels from EPGTalk and epgshare01, which also stand in for a sports channel's own guide when theirs reaches further ahead; needs the helper), how many channels each guide filled in and when it last looked, **Look again now**, and **About these guides**.  TiviBro hosts nothing and sends no logins.  See [Public guide fill-in](#the-programme-guide). |
| **Reload guide now** | | Downloads the guide right away. |
| **Guide last loaded**, each source, **Channels with guide data** | (information) | When the guide loaded, how many channels and programmes each source gave, and how many of your channels have a guide. |
| **Assign guide to channels without one** | | Lists channels with no guide (leaving out the ones with no guide wanted).  **Go through them all** shows each channel in turn with the guide channels whose names fit best and what each has on now: OK takes the first, or skip it, or mark it as having no guide.  **Search by name…** finds any other.  The guide is read again once, a moment after the last one, not for each.  Also on any channel: **Hold OK > Assign guide…**. |
| **Channels with no guide wanted ›** | | Shows once you have some: every channel you marked **No guide for this channel** on the TV, or **Ignore** in the web editor.  They are left out of guide matching and public fill-in, and don't say "No guide information".  **OK** on one (**Look again**) looks for a guide for it again. |
| **OK on a channel in the Guide** | **Preview first, then fullscreen** · Fullscreen right away | Under **How it looks**.  Like TiviMate: the first **OK** plays the channel in the window, the second goes fullscreen.  Or go straight to fullscreen. |
| **Guide row size** | **Normal** · Bigger · Biggest | A little taller rows with bigger channel names and titles (Biggest wraps long names to two lines).  For smaller TVs or reading from across the room; one channel fewer fits at once. |
| **Guide time shown** | 1½ · 2 · **2½** · 3 · 4 hours | How many hours fit across the guide.  Fewer give each programme more room for its name; more show further ahead. |
| **Two-line programmes** | **On** · Off | Each programme's time under its title in the grid. |
| **Dim past programmes** | **On** · Off | Programmes that already ended are an outline with quieter text, so past and still to come read differently at a glance. |
| **Mark what's on now** | **Line and shade** · Line, shade and progress bar · Coloured cell, shade and bar | How the guide shows programmes airing right now.  As TiviMate draws it: the time of day is a thin line in a light shade of the accent colour, over the programmes, from a dot on the time bar, and each programme on now is a touch lighter up to the line.  It can also have a bar along the bottom for the part already aired, ending at the line, and a coloured cell. |
| **Colour by category** | On · **Off** | A short coloured bar on movies, sports, news and kids' programmes, from what your guide says each programme is, or else from its title or what the channel plainly is (ESPN, CNN, Disney Junior), with what each colour means at the top right.  Anything else stays plain. |
| **Channel names in the guide** | **On** · Off | Off shows logos only, leaving more room for programmes. |
| **Two-line channel names** | On · **Off** | Long channel names wrap instead of being cut off. |
| **Mark catch-up channels** | **On** · Off | Shows **↺** on channels and programmes you can replay. |
| **Guide loading notices** | **Always** · Only when it fails · Off | Under **Notices**, last on the page.  The small note in the corner while the guide loads ("Loading guide 45%", then "Guide loaded"), and the message when a guide source fails.  The guide's status still says how it went. |

### Settings: Channels and groups

Which groups show, in what order, the special groups (Recent, Favorites, My teams, Movies on now, Events by time, Recently added), your own groups, and getting hidden things back.

<p align="center">
  <a href="https://tivibro.app/view/#tv-set-groups"><img src="screenshots/tv-set-groups.png" width="32%" alt="Channels and groups"></a>
  <a href="https://tivibro.app/view/#tv-set-groups-2"><img src="screenshots/tv-set-groups-2.png" width="32%" alt="Your groups and hidden items"></a>
  <a href="https://tivibro.app/view/#tv-set-manage-groups"><img src="screenshots/tv-set-manage-groups.png" width="32%" alt="Manage groups"></a>
</p>

| Setting | Choices | What it does |
|---|---|---|
| **Manage groups ›** | | Every group in one list, like TiviMate: **OK**, **◀** or **▶** switches a group on or off.  **Groups shown**, **Show all groups** and **Hide all groups** at the top (hide all, then switch on just the ones you watch).  For hundreds of groups the [web editor](#channels-and-groups) is faster. |
| **Radio stations in their own screen** | **On** · Off | Your playlist's radio stations (marked as radio, web radio links, and groups named Radio) are listed under **Radio** in the side menu, not in the channel lists and the guide.  See [Radio](#radio). |
| **Show hidden items in lists** | On · **Off** | Hidden groups and channels appear dimmed, so you can unhide them from their own options. |
| **Channel order** | **Playlist order** · Channel number · Name · Most watched | For provider groups and All channels.  Your own groups keep the order you set. |
| **Group order** | **Playlist order** · Name | Groups you moved by hand stay where you put them. |
| **Your groups first** | **On** · Off | Favorites and your own groups above the provider's groups. |
| **Groups in the list ›** | | Under **Special groups**, with My teams and Event channels.  A page with the special groups: which show (All channels, Recent, Favorites, Movies on now, Events by time, Recently added) and how, and what happens to groups your provider adds later.  The rows marked *(Groups in the list)* below are on it. |
| **Show All channels** *(Groups in the list)* | **On** · Off | The All channels group. |
| **Show Recent channels** *(Groups in the list)* | **On** · Off | A group with the channels you watched lately. |
| **Recent channels kept** *(Groups in the list)* | 10 · **20** · 30 · 50 | How many channels Recent remembers. |
| **Clear recent channels** *(Groups in the list)* | | Empties Recent.  Pinned channels stay. |
| **Show Favorites group** *(Groups in the list)* | **On** · Off | The Favorites group. |
| **My teams ›** | | The teams you follow, for the [My teams](#my-teams) group: **Show the My teams group** (**On**), **Games starting within** (3 · **6** · 12 · 24 hours), **Remind me before their games** (**Off**), and a page for each league in your playlist to pick teams. |
| **Show Movies on now** *(Groups in the list)* | **On** · Off | The [Movies on now](#movies-on-now) group.  Needs a TMDB token (Settings > Online services), or TheTVDB under **Movies: details from**. |
| **Event channels ›** | **On** · Off | Pay-per-view and league pass channels whose names carry the game and its time, read into the guide (below). |
| **Show Events by time** *(Groups in the list)* | **On** · Off | With event channels on: the group of events on now or starting in the next two weeks.  The same switch as **Events by time** in Event channels; brings the group back after **Turn off Events by time** in its menu. |
| **Recently added channels** *(Groups in the list)* | Off · 3 days · **7 days** · 14 days | A **Recently added** group with the channels that are new in your playlist since it last loaded, newest first, and a **NEW** tag in the lists. |
| **Groups your provider adds later** *(Groups in the list)* | **Show them** · Hide them | *Hide them* keeps a tidy list tidy after **Hide all groups**: new provider groups arrive hidden. |
| **All channels includes hidden groups** *(Groups in the list)* | On · **Off** | Channels from groups you hid still appear in All channels. |
| **Reset watch time** | | Clears the statistics behind *Most watched*. |
| **New group…** | | Under **Your groups**.  Creates one of your own groups.  Then **Hold OK** on any channel and choose **Copy to group…**. |
| **Your groups ›** | | A page with each of your groups: **OK** for Rename, Move up, Move down, Empty this group and Delete group (Favorites can't be renamed or deleted). |
| **Hidden groups ›**, **Hidden channels ›** | | Pages with everything you hid, **Restore** on each and **Restore all groups** / **Restore all channels**.  Pages of their own, so a long list doesn't make this page (or the phone app's) hard to scroll past. |
| **Keep the countries you watch**, **East or West feeds**, **Your local channels**, **Clear the clutter** | | Under **Tidy up**: the set-up tour's clean-up steps, one at a time, whenever you like.  Each opens that step and its summary, and **Apply** hides only what that step says (after a restore point).  A step this playlist has nothing for says so.  In the phone app each is a page. |
| **Reset this playlist's edits** | | Under **Reset**.  One kind of edit at a time: **Reset guide assignments**, **Reset renames and logos**, **Reset hidden channels and groups** or **Reset your groups and order** (Favorites stays).  **Reset everything** also clears Favorites, Recent, watch history, movie and show progress, My List, reminders and blocked channels, for every profile.  Each asks first.  The web editor's **Backups and restore points > Start over** clears everything too, can be undone, and waits for **Send to TV**. |

**Event channels.**  For pay-per-view, league passes and one-off games whose name carries the matchup, date and time (see [Event channels](#event-channels-pay-per-view-and-sports-passes)).  The same page is on each playlist's page under [Playlists](#settings-playlists-and-accounts).

<p align="center"><a href="https://tivibro.app/view/#tv-set-events"><img src="screenshots/tv-set-events.png" width="60%" alt="Event channels"></a></p>

| Setting | Default | What it does |
|---|---|---|
| **Read events from channel names** | **On** | Shows the event from the name in the guide at its time, with "Starts 7:30 PM" before it and "Ended" after.  A real guide for the channel always wins. |
| **Short channel names** | **On** | "NCAAB 001 \| NORTH FLORIDA @ CHARLESTON SOUTHERN (M) \| 12.18 11:00 AM" shows as "NCAAB 001", with the game on the line under it. |
| **Events by time** | **On** | A group with every event channel that is on now or starts in the next two weeks, soonest first. |
| **Times with no time zone are in** | **The provider's time zone** | For names without ET, PT, UK and so on.  US Eastern, Central, Mountain or Pacific, UK, Central Europe, UTC, or this TV's time.  Times always show in the TV's own time. |
| *(list)* | | How many event channels the playlist has, and the next few events. |

### Settings: Sports

The teams you follow and what TiviBro does with them.  See [My teams](#my-teams) and [Sports](#sports).

| Setting | Choices | What it does |
|---|---|---|
| *(each league)* | | Under **Your teams**.  The leagues in your playlist (NFL, NBA, NHL, MLB, WNBA, MLS, college football and college basketball), and always Cricket and Formula 1: open one and tick your teams.  Teams with their own channel say so.  Or hold OK on a team's channel and choose **Follow**. |
| **Show Football instead of Soccer** *(English only)* | On · **Off** | Changes **Soccer** to **Football** in the menus and team labels.  The teams you follow stay the same. |
| **Formula 1 sessions** *(Formula 1 followed)* | The race only · **Qualifying, sprints and the race** · Every session | Which sessions of a race weekend go to My teams, with reminders. |
| **My teams' scores while watching** | **On** · Off | Under **While you watch**.  While you watch another channel full screen, a live game of a team you follow shows its score in a corner, kept up to date (several take turns).  Never the game you're watching, and never over movies, shows, Plex or your own media. |
| **Where the scores go** | Top left · **Top right** · Bottom left · Bottom right | The corner for those scores: pick one your channels' own logos and scores don't use. |
| **Alerts for my teams** | **On** · Off | A close game near the end asks whether to switch to it, and a final score says so, wherever you are in TiviBro.  Never for the game you're watching. |
| **Each team** | | Every switch for one team on its own page: **Score in the corner**, **Close-game alerts**, **Final score**, **Reminders before its games** (with Remind me before their games on) and **Hide scores**.  Turning one off leaves the others, and your other teams, as they are.  A switch shows while its setting for every team is on. |
| **Show the My teams group** | **On** · Off | Under **In the guide**.  Near the top of the guide: their games on now first, then the ones starting soon. |
| **Games starting within** | 3 · **6** · 12 · 24 hours | How soon a game has to start to be in the group. |
| **Remind me before their games** | On · **Off** | Reminders for their games, like the watchlist (set up in Settings > Reminders and watchlist > Watchlist). |
| **Sports in the menu** | **On** · Off | Under **Sports screen**.  Today's sports, with scores from ESPN and the Alpine skiing schedule from FIS.  Blue picks the leagues. |

### Settings: Channel and group names

Rules that strip clutter from every channel and group name at once, for the playlist in use (each playlist has its own rules, also on its page under **Playlists**).  Your provider's names are never changed: switch a rule off and the original comes back.  Names you set by hand stay.

<p align="center"><a href="https://tivibro.app/view/#tv-set-names"><img src="screenshots/tv-set-names.png" width="60%" alt="Channel and group names"></a></p>

| Setting | Default | What it does |
|---|---|---|
| **Clean up channel names** | **On** | The master switch.  Off shows the original names. |
| **Hide channels with nothing on** | Off | Event channels the provider names "Off Air", "Offline" or "No Event Scheduled" between events, empty slots ("PPV 09 \|", "EPL 02:", " :ESPN+ 291") and events that ended hours ago (the provider never renamed them) stay out of the lists while they say so, and come back by themselves when an event is named on them.  Favorites keep theirs.  Works even with name clean-up off. |
| **Clean group names too** | **On** | The rules below also tidy group names: "USA \| Sports" becomes "Sports".  Your group prefixes and suffixes apply either way. |
| **Enable recommended defaults** / **Turn all default rules off** | | Set every built-in rule at once.  Your own lists are kept. |
| **Country and region prefixes** | **On** | "USA \| ESPN" → "ESPN", "\|UK\| BBC One" → "BBC One", "CA: TSN 1" → "TSN 1", "UK◈ Sky Store" → "Sky Store".  About 250 country, region and language codes (CAR, ARG, CO, CA-FR, AFG, PK and so on), with any separator: \| : - • » ◈ ▶. |
| **Category and package prefixes** | **On** | "VIP \| AMC" → "AMC", "24/7 - Friends" → "Friends", "SPORTS: TNT" → "TNT", "DEP \| TUDN 01" → "TUDN 01".  Also Spanish ones (Deportes, Cine, Noticias, Infantil, Novelas) and package words like Gold or Max. |
| **Quality and format tags at the end** | **On** | "CNN FHD" → "CNN", "Nat Geo (1080p)" → "Nat Geo", "AMC \| RAW" → "AMC". |
| **Decorative symbols** | **On** | "Fox News ᴴᴰ" → "Fox News", "TNT ★" → "TNT", "⚽ EPL 1" → "EPL 1", "⫘⫘⫘ UK ⫘⫘⫘" → "UK", "Event 2026™: Final" → "Event 2026: Final", "EL NUEVE SD \*" → "EL NUEVE".  Emoji, sport symbols, circled letters, arrows and shapes. |
| **Time zone feeds** | Off | "HBO (East)" → "HBO", "Starz West" → "Starz".  Off by default because East and West feeds would end up with the same name. |
| **Any short bracketed tag at the ends** | Off | "[EN] Sky News" → "Sky News", "AMC (Backup)" → "AMC".  Off by default because it can remove useful text like "(Sports)". |
| **Free streaming service prefixes** | Off | "Pluto US \| CNN Headlines" → "CNN Headlines", "TUBI \| ION" → "ION", "Samsung TV Plus: Bob Ross" → "Bob Ross".  Pluto, Tubi, Plex, Samsung TV Plus, Roku, Xumo, Stirr, Distro, Local Now, LG Channels and more.  Off by default because a Pluto or Tubi copy then looks like the real channel. |
| **Country codes and names at the end** | Off | "CANAL 4 PAN" → "CANAL 4", "BEIN SPORTS 5 (USA)" → "BEIN SPORTS 5", "TN (Argentina)" → "TN".  Off by default because channels from different countries can end up with the same name. |
| **Status notes at the end** | Off | "FloHockey 39 - Off Air" → "FloHockey 39", "PPV 07 \| OFFLINE" → "PPV 07".  Off by default because the note tells you nothing is on; **Hide channels with nothing on** hides those channels instead. |
| **Your prefixes** / **Your suffixes** | empty | Your own text to remove from the start or end of channel names, any capitalisation.  Spaces count (shown as ·), so " HD" won't touch "WHD".  **Add a prefix…** (or suffix), **Paste a comma separated list…** in TiviMate's format, for example `US: , UK: , NOW \| `, and **Clear**. |
| **Preview** | | Names from your channels before and after, the ones that change first. |
| **Group prefixes** / **Group suffixes** | empty | The same, for group names only: words only groups carry, like `USA ` at the start or ` Channels` at the end.  Removed after the rules above (when **Clean group names too** is on), and even when it's off.  Same paste format. |
| **Group preview** | | Your group names before and after, the ones that change first. |

### Settings: Playback

How channels start, how much video TiviBro holds, which player it uses, and what it does when a stream struggles.  The player engine, stream format, connection, HDR and the buffer's details are behind **Advanced** at the bottom of the page.  Sound and subtitles have their own page, [Audio and subtitles](#settings-audio-and-subtitles).

<p align="center">
  <a href="https://tivibro.app/view/#tv-set-playback"><img src="screenshots/tv-set-playback.png" width="49%" alt="Playback, top"></a>
  <a href="https://tivibro.app/view/#tv-set-playback-2"><img src="screenshots/tv-set-playback-2.png" width="49%" alt="Playback, bottom"></a>
</p>

| Setting | Choices | What it does |
|---|---|---|
| **Buffer profile** | **Automatic** · Fast zapping · Balanced · Smooth · Rock solid · Custom | How much video is held before a channel starts and while it plays.  More buffer rides out a shaky provider or Wi-Fi; less starts channels sooner.  *Automatic* learns from each provider as you watch: until it knows one it behaves like *Balanced*; a provider whose channels hardly ever run dry then starts channels at 0.8 s, and one whose channels often do gets 4 s to 6 s and a longer read-ahead.  **Profile details** shows what it has learned, and **Start learning again** forgets it.  On a TV with 1 GB of memory or less, and for a few days after TiviBro closed while a channel played, *memory-safe* playback holds about 24 MB of video ahead instead (shown under the profile and in Stream info): the full profile on most channels, less on a heavy 4K one, so a small TV isn't closed by webOS for running out of memory.  The fixed profiles: *Fast zapping* starts at 0.5 s and reads 10 s ahead; *Balanced* 2 s and 30 s; *Smooth* 4 s and 45 s; *Rock solid* 8 s and 60 s.  Bigger profiles also wait longer before treating a frozen picture as stuck, and retry more times.  Previews in the guide window always start quickly; the full profile applies in fullscreen.  The panel beside the setting says what the profile in use does and when to pick it, so pressing Left and Right reads each in turn; the phone app's list and the web editor show the same notes, as they do for Player engine, Stream format, Connection and Memory-safe playback. |
| **Profile details** | (information) | What the chosen profile does: how much it buffers before starting, the most it reads ahead, and the level it refills to after running dry.  A live channel only banks what the provider sends ahead of real time (often 10 to 40 seconds), whatever the profile allows: **Buffer info on demand** shows the most a channel has reached as *most 34s*. |
| **Start-up buffer** *(Custom only)* | 0.5 s to 15 s, **3 s** | Seconds of video buffered before a channel starts playing. |
| **Read-ahead** *(Custom only)* | 10 s to 120 s, **30 s** | The most the player downloads ahead while playing.  Movies can fill it; live channels usually stay lower, since the provider only sends a little ahead of real time. |
| **Keep behind playhead** *(Custom only)* | 2 s to 30 s, **8 s** | Video kept behind what you are watching.  Lower saves TV memory on long sessions. |
| **Freeze detection** *(Custom only)* | 3 s to 20 s, **6 s** | How long a frozen picture is tolerated before the player recovers it. |
| **Reconnect attempts** *(Custom only)* | 3 to 50, **8** | Tries before the player gives up on a channel.  The count starts again after 30 seconds of clean playback. |
| **Memory-safe playback** | **Automatic** · Always on · Off | Holds at most about 24 MB of video ahead (the full buffer profile on most channels, less on a heavy 4K one) so TiviBro doesn't close on TVs with 1 or 2 GB.  Automatic turns it on for TVs with 1 GB, and for three days after TiviBro closed while playing (a week if it happens again). |
| **Seek previews** | **Automatic** · On, 4K too · Off | A picture of the movie or episode where you're seeking to, over the bar, made on the TV from what's playing (nothing of your library is read).  Automatic: with Memory-safe playback on, only for movies up to 1080p and nothing made ahead.  Also Red in the player. |
| **Skip intro** | **Show a button** · Skip automatically · Off | An intro or recap marked in the file's chapters or by the online databases below.  Show a button: "Skip intro" or "Skip recap" while it plays, OK skips it, Back hides it.  Automatically: skipped by itself, once (seek back to watch it).  Nothing is guessed. |
| **Skip credits** | **Show a button** · Skip automatically · Off | End credits marked the same way.  Skipping them brings up Up next with its countdown (the next episode, or the next movie of a collection you play), jumps to a scene after the credits, or ends the movie.  Automatically: only in the last quarter of a movie or episode. |
| **Skip times from online databases** | **On** · Off | For a movie or episode whose file has no chapters: its intro, recap and credits from [TheIntroDB](https://theintrodb.org) and [IntroDB](https://introdb.app), two free community databases.  Only the title's TMDB or IMDb number, season and episode are sent (with your TMDB key only to find an IMDb number).  Works for My media and the provider's movies and shows when TiviBro knows the title's TMDB number. |
| **Buffer meter** | **When low** · Always · Off | A small gauge in fullscreen showing how many seconds of video are banked, written inside its bar, then the picture, the player in use and the most this channel has held (*most 34s*), then the speed.  Each part keeps its width, so the bar stays still while the numbers change. |
| **Buffer info on demand** | 5 seconds · **10 seconds** · 30 seconds · Until pressed again | How long the gauge stays when you hold **Info** in fullscreen (the INFO button on LG's standard remote, or I on a keyboard), whatever the Buffer meter is set to.  Press again to hide it.  **Stream info** in the quick menu (**OK** in fullscreen) shows it too, along with the stream's details, and works on every remote.  Most Magic Remotes have no Info button: TiviBro notices and the hint here changes to match, and you can give any button **Show buffer info** or **Stream info and buffer** under **Settings > Remote and buttons > In the player**. |
| **Player engine** | **Automatic** · Built-in demuxer · TV player | Under **Player**.  *Automatic* uses TiviBro's built-in player (fine buffer control, steady on sloppy streams) and moves to the TV's own player when a server blocks it or the stream needs it.  *TV player* uses the least CPU but ignores the buffer settings.  Every choice decodes in the TV's hardware. |
| **Stream format** *(Xtream playlists)* | **MPEG-TS** · HLS | MPEG-TS usually switches channels faster.  HLS copes better with a weak connection and some providers prefer it. |
| **Connection** | **Automatic (recommended)** · Direct | *Automatic* sends provider requests through the [network helper](#what-is-the-network-helper), which webOS needs for most providers (it adds the headers the TV insists on, unzips guides, and works around sloppy servers).  *Direct* only works with servers that allow app requests. |
| **Network helper** | (information) | Whether the helper is running.  **Settings > System** shows its status and its log. |
| **HDR and Dolby Vision** | **Automatic** · TV player for all HDR · Built-in player | *Automatic* plays Dolby Vision through the TV player (which switches the screen into Dolby Vision itself) and keeps HDR10 and HLG on the built-in player for steadier buffering.  Pick *TV player for all HDR* if HDR pictures look grey or washed out. |
| **Aspect** | **Original** · Fill · Zoom · 4:3 · 16:9 · 21:9 · 4:3 to 16:9 | The shape of the picture for every channel and video.  *Fill* stretches it to the screen, *Zoom* fills the screen and crops the edges, *16:9* fixes a picture squashed into 4:3, *21:9* fills the screen with a letterboxed 2.35:1 film, *4:3 to 16:9* stretches a 4:3 picture wide.  A channel, movie or episode can have its own from the quick menu (**Aspect**). |
| **Skip step** | 10 s · 15 s · **30 s** · 1 min · 2 min | Under **Catch-up and seeking**.  How far **◀ ▶** jump while watching catch-up or a movie.  Pressing again quickly jumps further each time. |
| **Rewind / fast forward step** | 30 s · 1 min · **2 min** · 5 min · 10 min | How far **⏪ ⏩** jump while watching catch-up or a movie. |
| **Catch-up without a guide plays** | 1 hour · **2 hours** · 3 hours at a time | On a channel with no programmes in the guide, how long each piece of catch-up asked of your provider runs.  Longer means fewer changeovers mid-show. |
| **◀ on a live channel with catch-up** | **Rewind** · Last channel | On a catch-up channel, **◀** rewinds into the current programme.  Without catch-up, **◀** always goes to the last channel.  A DASH channel that keeps the last minutes itself (most do) goes back inside them instead, at once: **◀ ▶** and **⏪ ⏩** move in it, and **Back**, **Stop**, yellow or **▶** past the end are live again; going back further than it keeps uses catch-up when the channel has it. |
| **Info panel when switching channels** | **On** · Off | Under **Info panel**, with how long it stays and what it shows.  Off shows just the channel number and name when you change channel. |
| **Close the channel list after picking a channel** | On · **Off** | In fullscreen, OK on a channel in the list over the picture switches to it and closes the list.  Off, the list stays up so you can keep surfing (as in TiviMate), and OK on the channel that's playing, or Back, closes it. |
| **Channels before and after while zapping** | **On** · Off | With **CH +** and **CH −**, a strip of channel cards above the info bar: the one shown in the middle and two each side, with their logos, what's on and ★ for a favorite, so you know where the next press goes. |
| **Channel logo in the info panel** | **On** · Off | The channel's logo before its number and name. |
| **Show stream details in the info panel** | **On** · Off | Adds the resolution, codecs and which player is in use. |
| **Keep the picture while reconnecting** | **On** · Off | When a channel drops for a moment, the last picture stays on screen with a small notice in the corner instead of a black screen and "Tuning".  Some streams the TV player draws itself can't be held; those go black as before.  A channel that drops three times in three minutes on MPEG-TS also tries the provider's HLS version of it straight away, and keeps using it while TiviBro is open. |
| **Black screen while switching** | On · **Off** | Hides the last picture until the next channel starts, instead of leaving it frozen. |
| **Stop playback when nobody is watching** | **Never** · 2, 3, 4 or 6 hours | Under **While you watch**.  After that long without a button pressed on the remote or in the phone app, TiviBro asks **Still watching?** and stops a minute later if nobody answers, so your provider's connection is free again.  Recordings carry on. |
| **Incognito** | On · **Off** | Nothing you watch is remembered while it's on: no Recent channels, last channel, search history, resume points or watched marks, and nothing sent to Trakt.  Plex and Jellyfin may still keep where you stopped on their own server.  A small **Incognito** mark shows under the clock. |
| **When a channel stops working** | **Switch to another version** · Ask me · Keep retrying | When a channel has run out of retries and your playlist has it more than once (another quality, another group, or a copy you hid), TiviBro switches to the next version, steadiest first: Full HD, HD, unmarked, 4K, then SD.  *Ask me* asks before switching.  See [Other versions of a channel](#other-versions-of-a-channel). |
| **Ask when a channel is slow to start** | **On** · Off | After 12 seconds without a picture (fullscreen), TiviBro says what it has seen (nothing from the provider yet, an error from the provider, or video the TV shows no picture for, and which players it tried) and asks: **Keep trying** (asks again a minute later), **Start over**, **Other versions of this channel** or **Stop**.  It closes by itself if the channel starts. |
| **Channels with their own format** | | Only when some channels have their own stream format (set from a channel's options): which ones, and OK sets every channel back to the format above. |
| **Dolby Vision 7 (UHD Blu-ray)** | **Automatic** · Off | A UHD Blu-ray remux's Dolby Vision (profile 7) shows only as HDR10 on LG TVs.  *Automatic* plays it as profile 8.1 through the converter, in Dolby Vision.  *Off*: HDR10, as before. |

### Settings: Audio and subtitles

Which audio track plays, sound the TV can't play, subtitles and captions, and subtitles from OpenSubtitles.

<p align="center"><a href="https://tivibro.app/view/#tv-set-audio"><img src="screenshots/tv-set-audio.png" width="60%" alt="Audio and subtitles"></a></p>

| Setting | Choices | What it does |
|---|---|---|
| **Audio language** | **The stream's own choice** · English · Spanish · French · German · and more | When a channel or movie has more than one audio track, tries this language, then the fallback language if you set one, else keeps the stream's own track.  This also applies to My media.  Language tags must be present in the file or stream.  Audio description tracks are skipped unless nothing else is in that language.  A track you pick from the quick menu wins until you change channel.  **Original language**: each movie's own language (TMDB), never a dub or a commentary. |
| **Fallback audio language** | **Off** · English · and more | Try this language when the preferred audio language is missing.  Off keeps the stream's own track.  For Dutch then English, set Audio language to Dutch and the fallback to English. |
| **Prefer surround sound** | On · **Off** | Picks the 5.1 or Dolby track in that language when there is one.  Your TV or soundbar needs to support it. |
| **Convert audio the TV can't play** | **Automatic** · Off | DTS on LG TVs from 2020 to 2022, Dolby TrueHD on every LG TV, and FLAC surround don't play.  *Automatic* plays another audio track the TV can play if the movie has one, or has the network helper turn the sound into Dolby Digital while you watch.  *Off* plays those movies as they are, often without sound.  See [Sound the TV can't play](#sound-the-tv-cant-play). |
| **Audio converter** | (information) | Whether the audio converter is ready ("Built in, ready" when it came with TiviBro), its size and where it is kept, or how far its download has got. |
| **Get the converter now** / **Remove the converter** | | Only in a TiviBro built without the converter.  Downloads the audio converter (about 2 MB) from TiviBro's releases on GitHub, checks its fingerprint and keeps it on the TV's storage, so the first movie that needs it doesn't wait.  Once it is there, **Remove the converter** deletes it again; TiviBro then asks before getting it next time. |
| **Subtitles automatically** | **Off** · Any language · English only · Spanish only · … | Turns subtitles on when a stream has them; with a language, only subtitles in that language.  You can still switch them from the quick menu. |
| **Closed captions** | On · **Off** | Captions on live TV in fullscreen, when the channel sends them (most US channels do).  The same switch as **Captions** in the quick menu.  Not with the TV player. |
| **Caption size** | Small · **Medium** · Large | |
| **Subtitle colour** | **White** · Yellow · Gold · Light blue · Light green | For subtitles in movies, shows and channels.  Closed captions keep the channel's own colours. |
| **Subtitle size** | Small · **Medium** · Large · Extra large | |
| **Subtitle background** | **Outline** · See-through box · Black box | A box behind each line is easier to read over bright scenes. |
| **Subtitle position** | Lowest · **Normal** · A little higher · Higher · Highest | Higher keeps the lines clear of a picture's own captions or a score bar.  For subtitles TiviBro draws (most of them).  Also in the player: Subtitles > Size and style. |
| **Subtitle brightness** | **Full** · 90 % · 75 % · 60 % | Dimmer white lines are easier on the eyes in a dark room, and on an OLED. |
| **Bold subtitles** | On · **Off** | Thicker letters. |
| **Leave out sound notes** | On · **Off** | Hearing-impaired notes such as **[door slams]** and **(music)**, and speakers' names in capitals (**JOHN:**), are left out.  For subtitles TiviBro draws (most of them). |
| **Subtitle languages** | English and others, several at once | Under **Subtitles from OpenSubtitles**.  The languages **Find subtitles** looks for, your first one listed first. |
| **Set up OpenSubtitles…** | | The free key from opensubtitles.com, step by step (see [Subtitles for movies and shows](#movies-and-shows)).  Kept on this TV, out of backups.  Once set up the row reads **OpenSubtitles key saved**, to replace the key; an empty key removes it. |
| **Sign in (optional)** | | Shows once a key is saved.  Your OpenSubtitles account: 20 downloads a day instead of 5.  Kept on this TV only.  In the phone app the username and then the password are asked on the phone. |
| **Keep downloaded subtitles** | Off · 1 day · 3 days · **A week** | Under **Subtitles from OpenSubtitles**.  A movie or episode you come back to gets its subtitles and timing again, without another download.  Kept on this TV only. |
| **Forget audio sync for N channels and movies** | | Under **Audio sync**, once one is set.  Every channel, movie and episode plays its sound as sent again.  See [Audio sync](#audio-sync-sound-ahead-of-or-behind-the-picture). |
| **Dialogue boost** | **Off** · Low · High | Under **Dialogue**.  Voices clearer over music and effects.  See [Dialogue boost and night mode](#dialogue-boost-and-night-mode). |
| **Night mode** | On · **Off** | Under **Dialogue**.  Loud scenes down, quiet talk up. |
| **Even out the volume** | On · **Off** | Under **Dialogue**.  Loud adverts and explosions down, quiet scenes up, so the volume can stay put.  Through the audio converter, like the two above. |
| **Decode DTS and TrueHD on the TV** | On · **Off** | Under **DTS and TrueHD on this TV**, rooted TVs only.  Puts LG's missing DTS and TrueHD decoders back, so those tracks play at full quality instead of being converted.  See [Sound the TV can't play](#sound-the-tv-cant-play). |
| **USB sound output** | On · **Off** | Under **USB headphones and speakers**, rooted TVs only.  Turns on LG's USB sound output for USB headphones, headsets and speakers, shared with the USB Audio app.  With **Send sound to the USB device** and **Play a test tone**.  See [USB headphones and speakers](#usb-headphones-and-speakers). |

**Subtitles in MKV and MP4 movies and episodes.**  Open **Subtitles** from the player menu to choose a language or **Off**.  The menu has two parts: **Settings** at the top (**Find subtitles…**, **Timing** and **Line up with another track…**), then the subtitles the video has, under **In this movie** or **In this episode** with how many there are.  It opens on the subtitle that is on, so switching language is a press or two even in a movie with dozens of languages.  The menu is available as soon as playback starts and shows **Finding subtitles…** while tracks are discovered.  The automatic subtitle language setting above also applies.  Supported embedded SRT, ASS/SSA, WebVTT and Blu-ray picture (PGS) tracks appear with their language names, and your selection survives seeking and reconnects.  Only the selected subtitle track is shown, even if another track becomes active while subtitles load.  ASS/SSA and WebVTT show as plain text.  My media uses the file's known type even when its signed playback link has no extension.  Blu-ray picture subtitles (PGS) are drawn as the pictures they are, where the disc placed them (their colour and size come from the disc, not the subtitle style settings; the opacity setting still applies).  Files without supported tracks show an unavailable message; DVD picture subtitles (VobSub) are not supported yet.  Some MKV files do not index their subtitle tracks and cannot expose them here.  **Find subtitles** offers another way to add them.

**MP4 subtitles** work for the usual text kind (called tx3g or mov_text), shown as plain text without their colours or positions.  Not included: MP4 files made for streaming in pieces (fragmented MP4), image subtitles, and closed captions inside MP4.  TiviBro makes extra requests on the same link as the movie: a few when the movie starts, to find the subtitles, and then, while a subtitle is on, small reads of the lines a little ahead of where you are as the movie plays (how often depends on the file).  Some providers refuse those reads: one that allows only one connection at a time, or one whose links stop taking new requests after a while.  The movie keeps playing either way.  TiviBro waits a little, asks the movie's link for a new connection and carries on; if the provider keeps refusing, it stops asking for this movie and **Subtitles** shows **Subtitles unavailable**.

### Settings: Recording and live pause

Recording to a USB drive in the TV or a network share, pausing live TV, and the rewind buffer.  How they work is in [Recording, live pause and rewind](#recording-live-pause-and-rewind).

<p align="center"><a href="https://tivibro.app/view/#tv-set-recording"><img src="screenshots/tv-set-recording.png" width="60%" alt="Recording and live pause"></a></p>

| Setting | Choices | What it does |
|---|---|---|
| **USB drive** *(a drive with two or more partitions)* | **the first** · each partition, with its free space | Which partition recordings and live pause use. |
| **Network share** | a My media library | Record (and pause) to a Windows / Samba share or WebDAV folder, chosen from your My media libraries.  No root or USB drive needed.  **Stop recording to a share** goes back to the drive. |
| **Record to** *(a USB drive and a share)* | **USB drive** · Network share | Where new recordings go when both are there. |
| **Open Recordings** | (button) | The Recordings screen: what's recording, scheduled and recorded. |
| **Start early** · **Keep going after** | minutes | How long before a programme starts, and after it ends, a recording runs, so a late or early start isn't cut off. |
| **Delete watched recordings** | Off · after some days | Clears recordings you've watched to the end after that long, to keep room on the drive. |
| **Pause live TV** | **On** · Off | Pause in fullscreen keeps recording the channel to the USB drive or network share (or a short buffer in the TV's own storage), so you carry on where you paused. |
| **Live pause on the network share** *(a share, no USB drive)* | **On** · Off | Off keeps live pause in the TV's own storage (10 minutes) while recordings still go to the share. |
| **Rewind buffer** | **Off** · 30 min · 1 hour · 2 hours | Keeps the channel you watch on the USB drive or network share the whole time, so ◀ goes back to something you just missed. |
| **Remote and buttons** | (opens the section) | Which buttons pause, rewind and record: [Remote and buttons](#settings-remote-and-buttons). |

### Settings: Remote and buttons

Remap any button, choose the quick menu's buttons, and teach TiviBro keys it doesn't know.

<p align="center">
  <a href="https://tivibro.app/view/#tv-set-remote"><img src="screenshots/tv-set-remote.png" width="32%" alt="Remote and buttons"></a>
  <a href="https://tivibro.app/view/#tv-set-remote-player"><img src="screenshots/tv-set-remote-player.png" width="32%" alt="Buttons in the player"></a>
  <a href="https://tivibro.app/view/#tv-set-quick-menu"><img src="screenshots/tv-set-quick-menu.png" width="32%" alt="Quick menu buttons"></a>
</p>

| Setting | What it does |
|---|---|
| **Remote profile ›** | A whole set of buttons at once, at the top of the page.  The order suits the device, and the one that fits your remote says **Suits your remote**.  On an LG TV: **LG remote** (the buttons as they come), **Magic Remote** (Hold Red records, Hold Yellow pauses and Hold Blue shows stream info in fullscreen; Hold Red records in the guide and lists, Hold Blue gives a show's details in the guide).  On a box: **This box's remote**, then **Magic Remote** and **Box remote, no colour buttons** (Hold the star for the last channel, Hold Play / Pause for the audio track), whichever fits what's connected first.  Everywhere: **Classic** (OK in fullscreen opens the channel list, Hold OK the options, Left the last channel, Menu the options and Hold Menu Settings) and **Minimal / kids** (channels, the channel list, what's on and Play / Pause; every other button does nothing).  Picking one replaces every button, and asks first when you've changed buttons yourself.  The row says **changed** when you have.  The phone app's remote works with any of them. |
| **Up and Down in fullscreen** | Which way Up and Down change channel in fullscreen: **Up: the channel above** (the default) or Up: the channel below.  The same as setting Up and Down under **In the player**. |
| **In the player ›** | What each button does while watching live TV fullscreen.  Every button has a press and a **Hold** action.  **OK** opens a list of actions to pick from. |
| **In the guide ›** | The same for the guide: the colour buttons, **Play / Pause**, **Info**, **Stop** and **Hold OK**.  Give any of them **Watch fullscreen** if your remote has no Play button.  Arrows, **OK**, **Back**, **CH + / −** and ⏪ ⏩ stay fixed there. |
| **On the Channels screen ›** | The same for the Channels screen.  Arrows, **OK**, **Back** and **CH + / −** stay fixed there. |
| **Movies and Shows home ›** and **Movies and Shows lists ›** | The same for Movies and Shows: the poster shelves, and the categories and titles lists (a show's episodes too).  Arrows, **OK**, **Back** and **CH + / −** stay fixed there.  Out of the box: on the home Red opens **Order and shelves**, Green **All categories**, Yellow searches movies or shows and Blue opens Settings; in the lists Red opens the options, Green the home, Yellow marks watched or not and Blue opens Settings.  **Hold OK** and **Info** open the highlighted title's options in both.  On a box, Menu ≡ opens Order and shelves on the home and the options in the lists, Hold Menu opens Settings, and the star searches (the home) or marks watched (the lists). |
| **Quick menu buttons ›** | Switch each quick menu button on or off: Channel guide, Watch from start, Favorite, TV guide, Other versions, Audio track, Subtitles, Closed captions, Video quality, Aspect, Sleep timer, Stream info, Reconnect.  All are on by default; a button only appears when it applies (Audio needs two or more tracks, for example). |
| **The TV's Guide button opens TiviBro** *(a rooted TV)* | On · **Off** | Under **Extra buttons**.  The remote's Guide button opens TiviBro's guide instead of the TV's, from any app or input, and still after the TV restarts.  The button belongs to the TV, so TiviBro's helper watches for the TV's guide opening (as root, through the Homebrew Channel) and opens TiviBro instead.  Off: the TV's own guide again.  Without root, a line says it needs a rooted TV. |
| **Learn a button** *(on the TV)* | Under **Extra buttons**.  For keys TiviBro doesn't know yet (some LG remotes have extras).  Press this, then the button; it then appears in the button pages to assign.  Some buttons belong to the TV itself (Home, Live TV, the TV's own Guide, Input, Settings): webOS acts on them before TiviBro hears them, so they leave TiviBro and can't be learned. |
| **Button tester** *(on the TV)* | Shows the key code the TV sends for the next button you press, and what it does in TiviBro. |
| **Reset every button** | Puts every button back the way it came, after asking.  Each button page also has **Reset this screen**. |

The buttons and their defaults:

| Button | In the player | In the guide | On the Channels screen |
|---|---|---|---|
| **OK** | Quick menu | (fixed: watch) | (fixed) |
| **Hold OK** | Channel guide over the video | Options menu | Options menu |
| **▲ ▼** | Previous / next channel | (fixed) | (fixed) |
| **◀** | Rewind (catch-up), else last channel | (fixed) | (fixed) |
| **▶** | Show info panel | (fixed) | (fixed) |
| **CH + / CH −** | Next / previous channel | (fixed) | (fixed) |
| **Red** | Options menu | Options menu | Options menu |
| **Green** | TV guide | Channels screen | TV guide |
| **Yellow** | Last channel | Groups | Last channel |
| **Blue** | Audio track | Settings | Settings |
| **Play / Pause** | Play / pause | Watch fullscreen | Nothing |
| **Stop** | Leave fullscreen | Stop the window | Nothing |
| **⏪ Rewind** | Rewind (catch-up), else last channel | (fixed: a screen earlier) | Nothing |
| **⏩ Fast forward** | Nothing | (fixed: a screen later) | Nothing |
| **Info** | Show info panel | About this show (a series), else Options menu | Options menu |
| **Back** | (fixed: leaves fullscreen) | (fixed) | (fixed) |

Actions you can give a button in the player: nothing, quick menu, channel guide over the video, info panel, options menu, next, previous or last channel, rewind, watch from start, play/pause, TV guide, search, Settings, leave fullscreen, add or remove favorite, open Favorites, open Recent channels, change the aspect, audio track, closed captions on or off, sleep timer and reconnect.  In the guide: nothing, watch fullscreen (the channel in the window, else the highlighted one), options menu, about this show, groups, jump to now, jump to a day and time, last channel, stop the window, Channels screen, search, Settings, the web editor, favorite, open Favorites or Recent channels, Movies and Shows.  On the Channels screen: nothing, options menu, last channel, TV guide, search, Settings, favorite, open Favorites, open Recent channels, Movies, Shows and play/pause.  In Movies and Shows: nothing, the title's or category's options, Order and shelves (the home), All categories (the home), the home (the lists), watched or not, add to or remove from My list, search this kind, Search, Settings, the TV guide, the Channels screen, Movies, Shows, Recordings and the web editor.  Catch-up and movie playback keep fixed seek buttons so they always behave the same.

### Settings: Movies and shows

The Movies and Shows screens, and the details (TMDB or TheTVDB) for them and the guide.

Movies and shows, My media and Plex lay out their settings the same way, under the same headings in the same order: **Browsing**, **Home shelves**, **Movie and show pages**, **Playing** and **Details**.  **Hide spoilers**, **Play the next one automatically**, **Up next countdown**, **Still watching?** and **Count as watched at** are one setting each, shown on all three pages: change it on one and the others follow.

<p align="center"><a href="https://tivibro.app/view/#tv-set-vod"><img src="screenshots/tv-set-vod.png" width="60%" alt="Movies and shows"></a></p>

| Setting | Choices | What it does |
|---|---|---|
| **Opens on** | **Home** · Categories | Home: the title you're on large over its backdrop, with poster shelves.  Categories: the list of categories, as before. |
| **Order movies and shows by** | **The provider's order** · Recently added first · Name (A–Z) · Rating (highest first) | The order of titles in each Movies and Shows category and My list.  All movies and All shows stay newest first in the provider's order; Recently added is always newest first. |
| **Reverse the order** | On · **Off** | Turns the order round: Z to A, oldest, lowest or added longest ago first. |
| **Category under each poster** | On · **Off** | On shelves that mix categories (Recently added, Continue watching, My list, TMDB's lists), each poster says which category it's in, after its year and rating. |
| **Poster size** | **Large** · Medium · Small | On the Movies and Shows homes.  Large: one shelf at a time.  Medium: a shelf and half the next.  Small: about two shelves, with a shorter title block at the top.  Also in Red on the home. |
| **Count as watched at** | 85% · **90% (as Plex)** · 95% · 98% | A movie, an episode (from your provider or My media) or a recording stopped this far in, or in its last minute, is marked watched and leaves Continue watching. |
| **Order categories** | **The provider's order** · Name (A–Z) | The order of the categories in the Movies and Shows lists.  Continue watching, My list and the newest titles stay at the top.  Your own order: Hold OK on a category > Move.  Your own name: Hold OK on a category > Rename. |
| **Continue watching in the categories** | **On** · Off | Continue watching at the top of the category list.  Off leaves it out; titles still remember where you stopped. |
| **All movies and All shows in the categories** | **On** · Off | Every title in one place at the top of the category list.  Search still finds them all. |
| **Movie categories**, **Show categories** | | A switch for each category: switch off the ones you never watch (other languages, kids, sport) and they and their titles leave the list, All and Search.  **Show all** and **Hide all** too.  Easiest on the phone or in the web editor, where the same page has them all.  **Hold OK** on a category in the list hides it too. |
| **Categories by language** | On · **Off** | A folder for each language when your provider's category names say the language ("HINDI MOVIES", "\|EN\| Action"): open one to see its categories, Back to leave it.  Nothing more is loaded, so it suits TVs with little memory too.  Not with categories ordered by name. |
| **Open a category as** | **List** · Posters, full screen | A list beside the categories, or the category's titles as a full-screen wall of posters, with the title you're on (its year, length, genre, rating and summary) at the top.  Back goes to the categories. |
| **Arrange Movies shelves**, **Arrange Shows shelves** | | Each shelf a switch, in the order it shows: drag ≡ on the phone or in the web editor, hold OK on one on the TV.  **Pin a category…** adds one of yours, **Reset to default** puts them back.  The same page as My media's and Plex's.  **Red** on the Movies or Shows home too, and the ≡ button in the phone app's Movies and Shows tabs. |
| **A Top 10 row for each service** | None | Pick services (Netflix, Max, Prime Video and more): each gets a shelf of its own on the Movies or Shows home, in that service's order, with the titles your provider has. |
| **Reload movies and shows now** | | Both lists again from your provider, for titles added since they last loaded, without reloading the channels.  Also **Red** on the Movies or Shows home. |
| **Play the next one automatically** | **On** · Off | When an episode ends, Up next shows the next one and starts it when its countdown ends; the same for the next movie of a collection you play.  Off: Up next waits for OK.  Also in My media. |
| **Up next countdown** *(Play the next one automatically on)* | 5 · **10** · 15 · 20 seconds | How long Up next counts down before the next one starts.  Also in My media. |
| **Hide spoilers** | On · **Off** | In the guide, new episodes and episodes or movies that haven't aired yet (not news or sport), and on the Shows screen, episodes you haven't started, keep only their title, season and episode, and when they air: no summary, episode title or picture from the episode. |
| **Movies: details from** | **TMDB, else TheTVDB** · TheTVDB · TMDB only | Under **Where details come from**.  Where movies get their posters, details, trailers and skip times: the guide (Movies on now), your provider's Movies and My media.  TMDB needs your token; TheTVDB needs nothing (TiviBro's own service, only titles leave the TV).  See [No TMDB token?](#no-tmdb-token-thetvdb) |
| **Shows: details from** | **TMDB, else TheTVDB** · TheTVDB · TMDB only | The same for shows: the guide, your provider's Shows, My media and Up next. |
| **Metadata language** | **Automatic (TiviBro's language)** · any language TiviBro has | The language of movie and show details from TMDB and TheTVDB: titles, summaries and genres in the guide, on Movies on now and in My media, and the summaries of your provider's Movies and Shows.  Changing it looks up what's already known again, a little at a time.  What isn't translated stays as your provider has it, or in English.  With TiviBro in English and this on Automatic, your provider's own summaries are used; pick **English** here if they come in another language. |
| **Movie and show titles** | **As your provider has them** · In the metadata language | The titles on your provider's Movies and Shows, on the TV and in the phone app.  In the metadata language, "EN - The Godfather (1972) [4K]" shows as "EN - Kummisetä (1972) [4K]": the language, year and quality stay, and so does a title without a translation.  Titles are looked up as they come on screen and kept on the TV for 60 days; adult titles are never looked up.  Search finds both names, once a title has been looked up (a TV short of memory searches your provider's names only, in lists that aren't open).  Favorites, watched marks and your provider's order stay as they are. |
| **Movie and show posters** | **As your provider has them** · In the metadata language | The posters on your provider's Movies and Shows, on the TV and in the phone app.  In the metadata language they're looked up as titles come on screen and kept on the TV for 60 days; a title with no poster in the language keeps your provider's. |
| **A to Z by** *(Movie and show titles in the metadata language)* | **Your provider's titles** · The titles shown | What **Order movies and shows by: Name** goes by.  By the titles shown, with a TMDB token, a list you open is looked up too (a few hundred titles at a time, not while something plays), and is in its new order the next time you open it: titles never move while you're looking at them.  The other orders don't go by title. |
| **Movie details in the guide** | **On** · Off | Under **Details in the guide**.  Posters and details for movies in the guide, the **Movie** tag, the [Movies on now](#movies-on-now) group and the Movies on now screen, from TMDB or TheTVDB as set under **Where details come from**.  Only programme titles leave the TV. |
| **Series details in the guide** | **On** · Off | Under **Details in the guide**.  A series' poster, network, genres and rating in the guide, each episode's own title and summary when the guide gives its season and episode, and what your provider leaves out on the Shows screen ([TV series in the guide](#tv-series-in-the-guide)), from TMDB or TheTVDB as set under **Where details come from**.  Only a show's name and episode numbers leave the TV. |
| **TMDB ›** | | Under **Details in the guide**.  Says whether it's set up and opens [Online services](#settings-online-services), where the token is added, tested or removed. |

### Settings: Servers and storage

Everything TiviBro reads from outside your playlist, in one place: Plex and Jellyfin servers and your own movies and shows (My media's libraries).  It's the wide tile at the start of **Library** on the Settings home.  Add as many as you like: two Plex servers, a Jellyfin at a friend's, a share on your computer.

| Settings > Servers and storage | What it does |
|---|---|
| **Add a server or storage…** | Big cards on the TV: **Plex** (sign in with a code at plex.tv/link), **Jellyfin** (the servers found on your network, or type its address, then sign in), **Media server (DLNA)**, **Windows or network share**, **WebDAV**, **Dropbox** and **Google Drive** (these two sign in from the phone app).  In the phone app and the web editor it's a page with the same choices. |
| **Plex** | Each server on your Plex account, yours and friends'.  Its page: **Show in TiviBro** and which libraries show.  **More Plex settings** opens [Settings > Plex](#settings-plex). |
| **Jellyfin** | Each Jellyfin server you've added.  Its page: sign in, **Show in TiviBro**, its libraries, sign out, remove.  **More Jellyfin settings** opens [Settings > Jellyfin](#settings-jellyfin). |
| **My media libraries** | Each library, with its own page (see [Settings > My media](#settings-my-media)). |

### Settings: My media

Your libraries, like Plex's: each one is a folder of movies or TV shows on a media server (DLNA / UPnP, a Windows or network share, WebDAV, Dropbox or Google Drive).  The [My media](#my-media) screen keeps the shelves full-width; managing libraries stays here.  The phone app's **Settings > My media** does all of this too, with the typing on the phone.

<p align="center"><a href="https://tivibro.app/view/#tv-set-my-media"><img src="screenshots/tv-set-my-media.png" width="70%" alt="Settings: My media"></a></p>

| Settings > My media | Default | What it does |
|---|---|---|
| *(each library)* | | What it holds and where, with its counts: movies and how many are unmatched, shows and episode files, or **Scanning…**.  Opens the library's page (below). |
| **Add a library** | | Find a DLNA / UPnP server, find or name a Windows or network share and sign in to it, or enter the WebDAV address of your media folder and its login.  **Dropbox** is signed in from the phone app, and **Google Drive** added from the web editor or the phone app.  Subfolders are scanned too.  One folder per movie, named like **Frozen (2013)**, matches best.  In the phone app the server list and the WebDAV form are on the phone. |
| **Scan all libraries** | | Same as Green on My media: scan every library for movies and episodes. |
| **Fetch details for all** | | Same as Red > Fetch missing details on My media: look up details for movies, shows and the episodes you have, and refresh outdated language details. |
| **Edit on a computer** *(on the TV)* | | Shows a code for a computer or phone browser: the web editor's My media page, for typing server logins, fixing many matches at once and TV show episodes. |
| **Browsing, Home shelves, Movie and show pages, Playing, Details** | | The same headings as Movies and shows and Plex.  **Order movies by**, **Order shows by**, **Reverse the movie order**, **Reverse the show order**, **Favorites also in lists**, **A Top 10 row for each service**, **Trailer on a movie's page** (Off, Without sound, With sound), **Arrange Home shelves**, **Arrange Movies shelves** and **Arrange Shows shelves** (Red on My media too), **Poster size**, **Watched marks on posters**, **Mark what's new**, **Opens on**, and the shared **Hide spoilers**, **Play the next one automatically**, **Up next countdown**, **Still watching?** and **Count as watched at**.  **Metadata language** is under [Movies and shows](#settings-movies-and-shows). |
| **Trakt ›** | | [Settings: Trakt](#settings-trakt). |
| **TMDB ›** | | Opens [Online services](#settings-online-services), the one place the token lives: add, test or remove it there. |

**A library's page:**

| Row | What it does |
|---|---|
| **Holds** | **Movies**, **Shows**, or **Movies and shows** (each file sorted by its name).  Decides how files are read and which tab they go to. |
| **Name** | What My media and Settings call it. |
| **Show on Home** | On: its Recently added, Continue watching and favorites are on My media's Home.  Off: only on the Movies and Shows tabs. |
| **Scan now**, **Restart scan** | Look for added or removed files; Restart starts over from the first folder.  While it scans: **Pause scan**. |
| **Fetch movie details** / **Fetch show details** | From TMDB, for this library. |
| **Not looked up yet** | Movies TMDB hasn't been asked about yet (a lookup that stopped, or no token then).  OK looks them up now; it also happens by itself. |
| **Change login** *(shares and WebDAV)* | A new user name and password, checked with the server before it's saved.  The library and its matches stay.  In the phone app it's in the library's form, in the web editor on its card. |
| **More for this library** | Its folder, Dropbox sign-in, pause or restart a scan.  In the phone app: the phone's own form. |
| **Unmatched movies ›** | The movies TMDB didn't recognise, each with **Fix match** (type the title, pick the right movie) or **Exclude from My media** (a sample, a clip or anything else you don't want there).  The web editor and the phone app have an **Exclude** button beside Fix match. |
| **Excluded movies ›** | Movies you excluded by hand, kept out through rescans.  **Include** brings one back.  A movie's options on My media can exclude it too. |
| **Shows that need review** | Episodes TiviBro couldn't place and shows without a match, on the Shows tab. |
| **Excluded files** | Trailers, extras and samples left out; include one back. |
| **Remove library** | Takes it off My media.  Your files stay where they are. |

#### Settings: Trakt

[Trakt](https://trakt.tv) keeps what you've watched in step across TiviBro, your phone and other apps, and its lists become shelves on My media that show only what you can watch.  Your Trakt sign-in stays on the TV, out of backups.

| Settings > My media > Trakt | Default | What it does |
|---|---|---|
| **Connect Trakt** | | Shows a code.  On your phone or computer, open **trakt.tv/activate**, sign in and enter it; the TV connects by itself.  In the phone app, select the link to open it.  No password is typed on the TV. |
| **Sync now**, **Disconnect Trakt** | | Once connected: sync at once (it also syncs every few hours), or sign this TV out. |
| **Mark as watched on Trakt** | **On** | A movie or episode you finish on My media, or in your provider's Movies and Shows, goes on your Trakt history (marking one watched or not by hand too).  A provider's titles go by their TMDB id, so their names can be in any language.  Kept and sent later when Trakt can't be reached. |
| **Bring my Trakt history in** | **On** | What you watched in other apps shows as watched here, so Next up and Not watched yet follow along. |
| *(each list)* | | Its page: **On My media**, **Holds** (movies, TV shows or both, and so its tab), its name, **Refresh now** and **Remove from My media**. |
| **From your Trakt account** | | Once connected: **Recently watched** and **Your watchlist** (on Home), **Movies Trakt recommends for you** and **Shows Trakt recommends for you**.  One already on My media has a ✓. |
| **Trakt charts: movies**, **Trakt charts: TV shows** | | Trending, popular, most anticipated, box office and most watched, each a shelf on its tab. |
| **Search lists by name** | | Under **Lists other people made**.  Christmas, A24, Oscar winners, 80s horror: each result says what it holds. |
| **Popular lists**, **Trending lists** | | The lists most liked, or most looked at now, on Trakt. |
| **Paste a list's link** | | Like Radarr and Sonarr: a trakt.tv/users/NAME/lists/LIST link, or NAME/LIST.  The list must be public, or yours. |

Lists refresh every 6 hours.  TiviBro uses Trakt but is not endorsed or certified by Trakt.  Trakt's free accounts have limits on lists and items; TiviBro says so when Trakt answers that one is reached.

### Settings: Plex

Sign in to Plex, pick servers and libraries, and how Plex titles play.  See [Plex](#plex).

| Settings > Plex | Default | What it does |
|---|---|---|
| **Sign in to Plex** | | Shows a code for **plex.tv/link** (and a QR code that fills it in).  Only this row shows until you sign in. |
| **Who's watching** | | On a Plex Home: switch to another person, with their PIN. |
| **Servers** | Your own | Yours and the ones shared with you; pick the ones to show. |
| **Libraries on** *(each server)* | | Which movie and TV libraries show.  Plex joins the menu once one is picked. |
| **Poster size** | Large | Large (6 to a row), Medium (7) or Small (8), on Home and in each library.  Red on the Plex tab too. |
| **Arrange Home shelves** | As in Plex | Move your Plex home's rows up or down and switch any off, the same page as Movies and shows and My media.  Plex's own order until you move one.  Red on the Plex tab's Home too. |
| **Red** or **Menu ≡** on a Home shelf | | **Move this shelf up**, **Move this shelf down** and **Hide this shelf** (Yellow undoes it), next to **Arrange home shelves**.  On a box remote without colour buttons (Fire TV, Shield), **Menu ≡** does what Red does on Plex, Jellyfin, My media, Movies on now, Recordings, Radio and Search. |
| **Watchlist row** | On | Your Plex Watchlist on Home, with the titles your servers have. |
| **Streaming Top 10s you have** | On | One row for all the services together: yesterday's streaming Top 10s in your country (FlixPatrol), only the titles your Plex has, best place first, "#3 on Netflix" under each. |
| **A Top 10 row for each service** | None | Pick services (Netflix, Max, Prime Video and more): each gets a row of its own, "Top 10 on Netflix", in that service's order, on Home and in each library's Recommended.  Apart from the mixed row above. |
| **Quality at home** | Original | The most the server sends when it converts on your home network.  A file smaller than this plays as it is. |
| **Quality away from home** | Original | The same, for a server somewhere else.  Lower plays smoother on slow internet. |
| **Play files as they are** | On | The TV plays the file itself when it can.  Off: the server always converts (for a file that stutters). |
| **Play the next one automatically**, **Up next countdown** | On, 10 seconds | Up next for Plex episodes, shared with My media. |
| **Still watching?** | 3 episodes | After this many episodes in a row with no button pressed, Up next waits for OK.  One setting for Plex, My media and Movies and shows. |
| **Theme music** | On | A show's theme plays quietly on its page, and its seasons' and episodes'. |
| **Trailer on a movie's page** | Off | Without sound or With sound: a movie's trailer from your server plays behind its page two seconds after it opens; **▲** watches it full screen.  Not on TVs with 1 GB of memory. |
| **Hide spoilers** | Off | Episodes you haven't watched show the show's picture instead of their own, and no story, on the TV and the phone.  One setting for Plex, My media, Movies and shows and the guide. |
| **Skip intro**, **Skip credits**, **Seek previews** | | The same rows as in Settings > Playback. |
| **Sign out of Plex** | | Plex leaves the menu, the phone app and the web editor until you sign in again. |

### Settings: Jellyfin

Jellyfin servers, signing in to each, and the same rows as Settings > Plex.  See [Jellyfin](#jellyfin).

| Settings > Jellyfin | Default | What it does |
|---|---|---|
| **Servers** | | Find servers on your network, or add one by its address.  Each server's page: sign in (Quick Connect, or a name and password), **Show in TiviBro**, its libraries, sign out, remove. |
| **Who's watching** | | Switch to another user on the server, with their password if they have one. |
| **Poster size**, **Arrange Home shelves**, **Streaming Top 10s you have**, **A Top 10 row for each service** | | As in [Settings > Plex](#settings-plex), for Jellyfin's tab.  No Watchlist row: Jellyfin has no Watchlist. |
| **Theme music**, **Trailer on a movie's page**, **Hide spoilers** | | As in Settings > Plex. |
| **Quality at home**, **Quality away from home**, **Play files as they are** | Original, Original, On | As in Settings > Plex, for what the Jellyfin server converts. |
| **Sign out of Jellyfin** | | Every server here: Jellyfin leaves the menu, the phone app and the web editor until you sign in again. |

### Settings: Reminders and watchlist

How reminders behave, the [watchlist](#watchlist), and every reminder waiting to come up.

<p align="center"><a href="https://tivibro.app/view/#tv-set-reminders"><img src="screenshots/tv-set-reminders.png" width="60%" alt="Reminders and watchlist, with Coming up"></a></p>

| Setting | Choices | What it does |
|---|---|---|
| **Remind me before start** | At start · 1 min · **2 min** · 5 min · 10 min | How early a reminder comes up. |
| **When a reminder starts** | **Ask me** · Switch to the channel | *Ask me* shows **Watch** or **Dismiss**; *Switch* changes channel by itself. |
| **Reminder question stays for** | 10 s · **20 s** · 30 s · 1 min | How long the reminder waits for an answer. |
| **Hold notices during movies** | **On** · Off | Watchlist finds and the like wait while a movie or episode plays full screen, and show when you stop or leave full screen.  Reminders you set still come on time. |
| **Watchlist ›** | | Shows, teams and names to look for in the guide; see [Watchlist](#watchlist).  Inside: **Add a show, team or name…**, **Look ahead** (6 hours · 12 hours · **24 hours** · 2 days), **When something is found** (**Set a reminder** · Just tell me), your words (**OK** to show one in Search or remove it with its reminders), and what's coming up for them (**OK** sets or cancels each reminder). |
| **Coming up** | | Every reminder still to come, soonest first, with its day, time and channel, **on now** when it has started, and the watchlist word or team that set it.  **OK** on one (**Cancel**) asks, then cancels it.  With none: how to set one. |
| **Cancel all reminders** | | With two or more: cancels every reminder, after asking.  Your watchlist stays and sets new ones as programmes come up. |

The phone app's **Reminders** screen and the web editor's **Reminders and watchlist** page list the same reminders, with the same **Cancel** and **Cancel all**.

### Settings: Profiles

Nothing here but **Add a profile** until there is a second profile.  See [Profiles](#profiles).

| Setting | Choices | What it does |
|---|---|---|
| **Add a profile** | | A name, then whether it's for a child.  The first time, your own profile's name too.  Up to 6 profiles. |
| **A profile's page** | | **Watch as this profile**, **Name**, **Colour**, **Set a PIN** (optional, a Kids profile's too), **Plex user**, **Delete profile** (not the one in use; its Favorites and progress go with it). |
| **What this profile can watch** | | A Kids profile's page: **Channel groups**, **Movie categories**, **Show categories**, and Movies, Shows, My media and Plex **in the menu**. |
| **Ask who's watching at start** | **On** · Off | Off: TiviBro opens in the profile used last, unless that profile has a PIN. |

### Settings: Parental controls

A content filter that needs no PIN, and a 4-digit PIN for blocked channels and groups, and optionally for Settings.  See [Parental controls](#parental-controls) for blocking.

<p align="center">
  <a href="https://tivibro.app/view/#tv-set-parental"><img src="screenshots/tv-set-parental.png" width="49%" alt="Parental controls before a PIN"></a>
  <a href="https://tivibro.app/view/#tv-settings-parental"><img src="screenshots/tv-settings-parental.png" width="49%" alt="Parental controls with a PIN"></a>
</p>

| Setting | Choices | What it does |
|---|---|---|
| **Hide adult channels** | On · Off | Under **Content filter**.  Channels and groups with adult words in their names, in several languages, and those the provider marks adult, are left out of everything.  No PIN needed.  On for a new TV (the set-up tour asks). |
| **Add a word or call sign…** | | Every channel and group with that whole word in its name.  Each word, and each channel or group hidden with the filter, is listed with **Remove**. |
| **Left out of this playlist** | (information) | How many channels and groups the filter takes out. |
| **Set a PIN** / **Change PIN** | | Under **PIN**.  Choose a 4-digit PIN (typed twice).  Changing it asks for the current one first.  Type with the number keys, or pick each digit with **▲ ▼**. |
| **PIN required for** | **Blocked channels** · Settings · Both | What the PIN guards. |
| **Stay unlocked until the app restarts** | **On** · Off | On: after the PIN once, it isn't asked again until TiviBro restarts.  Off: asked every time. |
| **Lock now** | | Locks again straight away. |
| **Blocked in this playlist** | | Every blocked group and channel.  **OK** unblocks one.  More than three: a page of their own, **Blocked groups and channels ›**. |
| **Remove PIN** | | Turns parental controls off (asks for the PIN). |

Five wrong PINs in a row lock the PIN for 30 seconds.

### Settings: Appearance

Colours and themes first, then the screen, which screen TiviBro opens on, where the lists start, sizes and what's on screen.  Every change shows straight away.  How the guide looks is under [Guide](#settings-guide); the order of movies and shows under [Movies and shows](#settings-movies-and-shows).

<p align="center">
  <a href="https://tivibro.app/view/#tv-set-look"><img src="screenshots/tv-set-look.png" width="32%" alt="Start screen and the guide"></a>
  <a href="https://tivibro.app/view/#tv-set-look-2"><img src="screenshots/tv-set-look-2.png" width="32%" alt="Colours and text"></a>
  <a href="https://tivibro.app/view/#tv-settings-look"><img src="screenshots/tv-settings-look.png" width="32%" alt="Changing the accent colour"></a>
</p>

| Setting | Choices | What it does |
|---|---|---|
| **Theme** | **Your own mix** · Black and white · Graphite · GitHub Dark · Ayu Dark · Tokyo Night · Dracula · Nord · Gruvbox · Catppuccin Mocha · Solarized Dark · One Dark · Rosé Pine · Everforest · Kanagawa · Monokai · Cinema · Aurora · Synthwave · Ember · Arctic · Steel · Crimson · Abyss (OLED) · Binge Red · Lime Stream · Castle Night · River Blue · Ultra Blue · Tube Red · Plumage · Summit · Crunch Orange · Popcorn · Terminal · Obsidian · Deep Sea · Pine Night · Copper · Gold Night · Paper (light) · Daylight (light) · Mint (light) · Sand (light) · Lavender (light) | Under **Colours**.  Every colour at once, from the popular editor and desktop themes and TiviBro's own.  *Cinema* is warm black with gold, *Aurora* teal-black with mint, *Synthwave* purple with hot pink, *Ember* charcoal with orange, *Arctic* navy with ice blue, *Steel* gunmetal with orange, *Crimson* wine with rose red, and *Abyss* true black (for OLED) with teal.  The streaming looks take the colours of well-known streaming apps: *Binge Red* (charcoal with red), *Lime Stream* (near-black with bright green), *Castle Night* (deep navy with royal blue), *River Blue* (dark slate with sky blue), *Ultra Blue* (black with electric blue), *Tube Red* (dark grey with red), *Plumage* (black with gold and a rainbow of extras), *Summit* (midnight blue with bright blue), *Crunch Orange* (black with orange) and *Popcorn* (deep purple with yellow).  *Black and white* is true black with white focus.  *Graphite*, *GitHub Dark* and *Ayu Dark* are crisp near-black themes with bright text.  *Terminal* is green on black, with a monospace clock and a blinking cursor.  *Obsidian* (black with violet), *Deep Sea* (navy with coral), *Pine Night* (deep green with mint), *Copper* (dark brown with copper) and *Gold Night* (midnight blue with gold) are more darks.  *Paper*, *Daylight*, *Mint*, *Sand* and *Lavender* are light: pale grounds with dark text, while the info bar and anything else over the picture stay dark, and channel logos come in colour.  Every theme keeps its fainter text and accent readable against its background.  With a theme on, the accent and background below give way to it (**Background and accent**: From the theme); *Your own mix* brings them back.  Whatever the theme, text is kept readable from across the room: on the highlight it's white on strong colours like red and blue and dark on light ones like yellow, and grey and coloured text is lifted where it would read faintly. |
| **Accent colour** | **Electric blue** · Cyan · Violet · Lavender · Pink · Mint · Teal · Lime · Amber · Ember · Red · White · Custom | The colour of whatever is focused, and of progress bars.  A swatch shows it beside the name. |
| **Custom hue** *(Custom only)* | 0° to 350°, **210° Azure** | Around the colour wheel, each with a plain name: 0° Red, 30° Orange, 60° Yellow, 120° Green, 180° Cyan, 240° Blue, 300° Magenta and the ones between. |
| **Custom brightness** *(Custom only)* | Deep · Rich · **Normal** · Light · Pastel | How light the custom accent is. |
| **Background** | **Midnight** · Black (OLED) · Slate · Ocean · Forest · Plum · Mocha · High contrast · Classic (1.0) | The whole palette behind everything.  *Black* is true black for OLED TVs; *High contrast* is the easiest to read. |
| **Focus style** | **Filled** · Filled with outline | The outline adds a white ring to whatever is selected, easier to spot from across the room. |
| **Coloured icons** | **Off** · On | Each Settings section's icon in a colour of its own, instead of one soft grey. |
| **Burn-in protection** | **Pixel shift and dimming** · Pixel shift only · Off | For OLED TVs left on the guide or a menu: every 90 seconds the screen moves a few pixels (4 at most), and after 10 minutes without a key press it dims until you press one (that key only wakes it), unless the screensaver below is on.  Fullscreen video is left alone. |
| **Screensaver** | | Its own page under **Screensaver**, with the settings below.  See [Screensaver](#screensaver). |
| **Screensaver** *(on its page)* | **On** · Off | TiviBro's own screensaver for OLED TVs.  Off: the screen dims instead (Burn-in protection). |
| **Starts after** | 2 · **5** · 10 · 15 · 30 minutes | How long without a button press before it comes on. |
| **What it shows** | **The looks below** · Just dim the screen | Just dim the screen: a dark veil over TiviBro instead of the looks. |
| **Turn the screen off instead** | On · **Off** | With nothing playing, the screen goes off (a rooted TV; others dim instead). |
| **Over a paused video** | Never · 2 · **5** · 10 minutes | A paused picture is the hardest on an OLED screen. |
| **From the space station** | On · **Off** | Under **Looks**.  NASA's footage from the space station, downloaded once (about 27 MB) when you turn it on.  **Downloaded looks** says how the download is going. |
| **Northern lights**, **Nebula** | On · **Off** | Videos: about 18 MB each, downloaded once when you turn them on. |
| **Earth at night**, **Sunrise from space**, **Glass**, **Clock**, **My teams**, **From your Plex**, **Bouncing logo** | **On** | Each look on or off.  One with nothing to show is skipped. |
| **Downloaded looks** *(a video look on)* | | How the download of the video looks is going. |
| **Family-friendly pictures only** *(From your Plex on)* | **On** · Off | Leaves titles rated R, NC-17 or TV-MA, and ones with no rating, out of the From your Plex look. |
| **Remove downloaded looks** *(a video look downloaded, then turned off)* | | Frees the space they take on the TV.  TiviBro also deletes them by itself within ten minutes once their look or the screensaver is turned off. |
| **Weather on the screensaver** | On · **Off** | The temperature and the sky under the screensaver's clock, from Open-Meteo for the town you pick.  Follows **Weather by the clock** until you set it here. |
| **Brightness** | Dim · **Medium** · Full | Under **How it looks**.  How bright the pictures and the clock are. |
| **Change the look** | Every 2 · **5** · 10 · 30 minutes · Stay on one | How long each look stays when several are on. |
| **After an hour** | **Let the TV take over** · Keep going | When nobody has come back: the TV's own screensaver (or screen off) takes over, or TiviBro's keeps going. |
| **Preview**, **Preview one look** | | Shows the looks now in turn, or the one you pick.  Any button comes back. |
| **Start screen** | **Guide** · Channels screen | Under **Start and navigation**.  What TiviBro opens on, and where **Back** from other screens leads. |
| **Lists open on** | **Where I left off** · The first group · A group I pick | In **Channels and groups > Channels screen**, with the rest of the Channels screen's settings below (Appearance links to it).  Where the selection is when TiviBro opens.  Where I left off is the group and channel you were on last; the other two start at the top of that group (unless a channel is already playing).  With **A group I pick**, **Group to open on** chooses it: any group, Favorites and All channels too. |
| **Channels screen in the menu** | On · **Off** | The plain channel list (without the guide) in the side menu.  Off, **Green** in the guide still opens it.  Always there while TiviBro starts on it. |
| **Turn on last channel at launch** | **On** · Off | Starts the channel you watched last when TiviBro opens. |
| **Preview on the Channels screen** | **On** · Off | Plays the channel you rest on in the Channels screen.  Turn it off on very slow TVs for the snappiest list. |
| **Channels screen layout** | **Groups beside the channels** · Groups as a bar over the channels | As a bar: no group column, so the channels and the preview are larger, with the group's name over the list.  **Left** and **Right** change the group, **Back** opens the menu bar. |
| **Show a group's channels** | **As you move** · When you press OK | When you press OK: moving through the groups only moves, for faster scrolling on slow TVs, and OK (or Right) shows the group.  Categories in Movies and Shows work the same way, so a big Stalker portal reads a category only when you open it. |
| **Press Back twice to exit** | **On** · Off | Back to the groups on the home screen (or the first screen) shows **Press Back again to exit**; a second **Back** asks **Do you want to exit?** (the TV's own question on webOS 6 and later, TiviBro's on older TVs) and you choose to exit or stay.  Off: Back on the menu bar asks at once. |
| **Text size** | Small · **Medium** · Large · Extra large | In the guide, the channel lists and the info bar.  Large and Extra large make all of them bigger by the same step, with taller rows to match (the guide's rows are at least Bigger, or Biggest at Extra large), so fewer channels fit at once.  On a 32-inch or smaller TV it starts at Large. |
| **Panels over video** | Solid · **Normal** · See-through | How see-through the info panel, quick menu and channel guide are in fullscreen. |
| **Channel logos** | **From the playlist** · From the guide | Which logo to use when both have one. |
| **Logo library** | **Off** · Fill in missing logos · Use for every channel it knows | Logos from Worldwide TV Logos, tv-logos and iptv-org for channels with none, or for every channel.  See [Channel logos](#channel-logos).  The set-up tour offers *Fill in missing logos*. |
| **Logo library style** *(library on)* | **Cleaned up** · Cleaned up, in colour · Matching set · Original logos | Each channel's own logo, cleaned up and in white for dark screens (Worldwide TV Logos); the same logos in their own colours; one style for dark screens (tv-logos); or each channel's own logo as iptv-org has it.  Each falls back to the others.  The panel beside the row previews each style with your channels. |
| **Logo library status** *(library on)* | | How many names it has, and for which countries. |
| **Numbers** | **TV font** · Even width · Fixed width, slashed zero | Even width gives every digit the same width, so channel numbers and times line up and the buffer info stays steady.  Fixed width also crosses the zero. |
| **Show clock** | **On** · Off | The clock in the top right corner. |
| **Clock while watching** | On · **Off** | The clock stays in its corner over a channel or movie in fullscreen, as TiviMate shows it. |
| **Show the date with the clock** | On · **Off** | Adds the date beside the time. |
| **Clock** | **Automatic** · 12 hours (7:30pm) · 24 hours (19:30) | Under **Clock and info panel**.  How times show everywhere in TiviBro.  Automatic follows the TV's region: 12 hours in the US, 24 hours in most of Europe. |
| **Show channel numbers** | **On** · Off | Numbers beside channel names in lists and the guide. |
| **Info panel stays for** | 3 s · **5 s** · 8 s · 12 s | How long the info panel stays up in fullscreen. |
| **Weather by the clock** | On · **Off** | The temperature and the sky beside the clock, and under the screensaver's clock, from Open-Meteo for the town you pick (only its position is sent).  Looked up every 20 minutes while it shows. |
| **Weather for…** *(weather on)* | | A town or city, by name: pick it from the places with that name. |
| **Temperature** *(weather on)* | **Automatic** · °F · °C | Automatic follows the TV's region. |
| **Notifications** | | Opens **Settings > Notifications**, where every note TiviBro shows by itself is switched on or off. |

### Settings: Notifications

Everything TiviBro shows by itself, on or off in one place.  Messages that answer something you did ("Saved", "Removed") always show.  The pages these concern (Guide, Sports, Playlists, Playback, My media, Phone app and web editor) link here with each one's value.

| Setting | Choices | What it does |
|---|---|---|
| **Hold notices during movies** | **On** · Off | Under **While you watch**.  Watchlist finds and the like wait while a movie or episode plays full screen, and show when you stop or leave full screen.  Reminders you set still come on time. |
| **Sound converter notes** | **Once a session** · Every time · Never | Notes like "Dialogue boost: the sound goes through the audio converter".  Once a session says each one the first time only.  While dialogue boost, night mode or even volume is on, a chip beside the group in the info panel says so either way.  Sound that can't play at all is always said. |
| **Channel notes** | **On** · Off | "Back on air" when a stalled channel plays again, and when a movie skips a part that won't play. |
| **Ask when a channel is slow to start** | **On** · Off | After 12 seconds without a picture: says what TiviBro has seen, and asks whether to keep trying, start over, try another version or stop. |
| **My teams' scores while watching** | **On** · Off | Under **Sports**.  A live game of a team you follow shows its score in a corner while you watch another channel.  Sports > Where the scores go picks the corner. |
| **Alerts for my teams** | **On** · Off | A close game near the end asks whether to switch to it, and a final score says so.  Settings > Sports > Each team picks the teams. |
| **Guide loading notices** | **Always** · Only when it fails · Off | Under **Guide and reminders**.  The note in the corner while the guide loads, and the message when a guide source fails. |
| **Watchlist finds** | **On** · Off | A note when the watchlist finds something in the guide.  The reminder it sets still comes. |
| **Programmes you missed** | **On** · Off | A reminder's programme that ended while TiviBro was closed: offers to watch it from catch-up. |
| **Background work in the corner** | **On** · Off | Under **Libraries**.  The small note in the bottom right corner while TiviBro scans My media, fetches movie and show details or loads a portal's movies. |
| **New files in My media** | **On** · Off | "3 new movies on NAS" when a library's quick look finds files. |
| **Show matches in My media** | **On** · Off | "5 shows updated" or "posters added for 3 movies" after details are fetched by themselves.  Fetch details asked for by hand always says. |
| **Plex and Jellyfin tips** | **On** · Off | Why a movie plays at a lower quality: the server converting it, Plex's relay, Plex Pass away from home. |
| **Warn before a subscription ends** | Off · 1 · **3** · 7 · 14 days | Under **Your provider and devices**.  A message when a playlist's subscription ends within this many days, and once it has ended. |
| **Provider trouble** | **On** · Off | A message when your provider stops answering or turns logins away, with what to tell them. |
| **Say when changes arrive** | **On** · Off | A short note when changes from the web editor or the phone app are made. |

### Settings: Online services

Every outside account TiviBro can use, in one place and one pattern: what it's for, set it up, test it, remove it.  Each is optional.  Typing keys from the TiviBro phone app or the web editor is easiest: a phone keyboard and copy and paste.  Sections that use one (Movies and shows, My media, Audio and subtitles) link here, saying whether it's set up.

<p align="center"><a href="https://tivibro.app/view/#tv-set-keys"><img src="screenshots/tv-set-keys.png" width="60%" alt="Online services"></a></p>

| Setting | Choices | What it does |
|---|---|---|
| **Add TMDB token…** | | Your free key or Read Access Token from themoviedb.org/settings/api, for movie and show details and posters (My media, Movies on now).  Then **Test TMDB token** and **Remove TMDB token**. |
| **Set up OpenSubtitles…** | | The free key for Find subtitles, step by step (an account, the key and what to tick, paste it, checked straight away).  Once set up: **OpenSubtitles key saved** to replace it, **Test OpenSubtitles key** (the key, and your sign-in if any), **Sign in** for more downloads, and **Remove OpenSubtitles key**. |
| **Connect Trakt** | | Under **Trakt: watch history and lists**.  The same as in [Settings: Trakt](#settings-trakt); **Trakt history and lists** opens the rest of it in My media. |

The keys stay on this TV, out of backups.

### Settings: Backups and restore points

Two kinds of safety net, on one page.

<p align="center"><a href="https://tivibro.app/view/#tv-set-backups"><img src="screenshots/tv-set-backups.png" width="60%" alt="Backups and restore points"></a></p>

- **A backup** holds everything: playlists with their logins, groups, favorites, names, guide matches and settings, and your accounts and services: My media's libraries with their logins (Google Drive and Dropbox too), where each movie stopped and what you watched, Trakt, your TMDB token, the Plex and Jellyfin sign-ins and OpenSubtitles.  Restored on another TV or an Android TV box, it brings all of it.  A backup is always encrypted.  It lives off the TV: in the TiviBro phone app, or as a locked file from the web editor (or the phone app).
- **A restore point** lives on this TV and puts back your channel edits for this playlist: groups, hidden items, names and guide matches.  Your playlists and logins stay as they are.  With several playlists on, a point belongs to the first playlist and covers every playlist that was on when it was made (the web editor lists them); restoring it leaves the others as they are.

| Setting | What it does |
|---|---|
| **In the TiviBro phone app** | Under **Backups**.  **Backups > Back up now** in the app, or every week by itself; restore puts one back on this TV or a new one.  Pressed in the phone app, it opens the app's [Backups and restore points](#settings-phone-app-and-web-editor) screen. |
| **As a file, from the web editor** | Shows the web editor's code; there, **Backups and restore points > Download a locked backup**, with a passphrase you choose.  In the phone app it opens that page in Edit channels, which hands over to the app's own Backups and restore points screen. |
| **Last backup** | (information) When the last backup was made, or none yet. |
| **Save a backup to the USB drive** | Under **On a USB drive**, shown while a USB drive is in a rooted TV.  Asks for a passphrase twice, then saves the same locked file the web editor downloads, in **TiviBro Backups** on the drive.  The backups already there are listed under it, newest first: **OK** asks for its passphrase and puts it back (TiviBro starts again).  The file can also go back on another TV, or through the web editor from a computer. |
| **Save a restore point now** | Under **Restore points on this TV**.  Asks for a name ("Before hiding sports").  TiviBro also saves one by itself before big changes: Smart clean-up, the set-up tour, and changes sent from the web editor. |
| *(each restore point)* | Newest first, with its date and **saved by itself** for the automatic ones.  **OK** for **Restore it** (your current edits are saved as a restore point first, then it asks) or **Delete it**. |

See also [Backups and restore points](#backups-and-restore-points) in the web editor.

### Settings: System

Your version, new versions from GitHub, and finding out what's wrong.  See [Updates](#updates).  When an update is ready it is the first row, in green with a **NEW** badge, and **System** has a green dot in the menu.

**Fix a problem** (the first row) lists the common problems: channels freeze or buffer, a channel won't play, no guide or the wrong programmes, no sound or the wrong language, subtitles or captions, movies or shows missing, TiviBro closed by itself or is slow.  Each says what to try first, and lists the settings that matter for it: OK on one goes straight to that setting.

<p align="center"><a href="https://tivibro.app/view/#tv-set-updates"><img src="screenshots/tv-set-updates.png" width="60%" alt="System"></a></p>

<p align="center"><a href="https://tivibro.app/view/#tv-set-fix"><img src="screenshots/tv-set-fix.png" width="60%" alt="Fix a problem"></a></p>

| Setting | Choices | What it does |
|---|---|---|
| **TiviBro**, **Status** | (information) | The version you have (test versions are marked), and whether a newer one is out. |
| **Check for updates** | | Looks for a newer release now. |
| **Install … now** | | On a rooted TV with the Homebrew Channel: downloads the new version, checks its fingerprint, installs it and restarts TiviBro with all your settings.  Other TVs get a note to install it from a computer. |
| **Released**, **What's new** | | When the new version came out and its size, and the changes in it. |
| **Check automatically** | **On** · Off | Under **Options**.  Every time TiviBro starts and every 6 hours while it is open.  A new version found at start is offered right away, with what's new in it: on a rooted TV with the Homebrew Channel, **Install and restart** installs it and TiviBro starts again on it; **Later** asks again next time.  **System** is marked "update ready" until you install it.  Nothing is installed without asking you.  The first time a new version starts, however it was installed, TiviBro shows what's new in it. |
| **Count this TV in the install numbers** | **On** · Off | Once a day, and when a new version first starts (as an install or an update), TiviBro says which version it is and which webOS the TV has.  The count also notes the country it came from, to see which languages to add next.  Nothing else: no address is kept, no ID, nothing about your channels. |
| **Open-source licenses and credits ›** | | Under **About**.  TiviBro's own license (MIT), what it is built with and each one's license (hls.js, mpegts.js, dash.js, FFmpeg for the audio converter and more), and the services and data it credits (TMDB, OpenSubtitles, the logo libraries, the public guides).  The full texts ship with the app in `THIRD-PARTY-NOTICES.md`; the phone app lists its own under the ⓘ at the top of its first screen. |
| **Update channel** | Beta · Alpha (starts on the kind of build you are running) | Beta: tested builds that change less often.  Alpha: every new build as it comes out, with new features first and some rough edges.  Boxes follow it too. |
| **Installing on this TV** | (information) | Whether this TV can install updates by itself. |
| **About** | (information) | The TMDB notice, who made TiviBro, and the playback libraries. |

**Diagnostics**, further down the same page:

**On the phone:** the phone app's **Settings** tab has **TiviBro log** at the bottom of the section list (and **View app log** opens it too): the same log as Report a problem (the app's, this and earlier sessions, and the network helper's), with provider, guide and server names taken out.  It follows along while it's open: new lines appear every couple of seconds (**Live** at the top; **Paused** when the TV stops answering), and it stays at the newest line unless you scroll up to read, when **Newest** takes you back.  Lines are coloured: errors red, warnings amber, and each part of TiviBro (player, guide, net) in its own colour.  **Problems only** shows the warnings and errors, and **Share** sends it to a message, an email or a GitHub issue.

<p align="center">
  <a href="https://tivibro.app/view/#tv-set-diag"><img src="screenshots/tv-set-diag.png" width="49%" alt="Diagnostics"></a>
  <a href="https://tivibro.app/view/#tv-set-diag-test"><img src="screenshots/tv-set-diag-test.png" width="49%" alt="Connection test"></a>
  <a href="https://tivibro.app/view/#tv-set-caps"><img src="screenshots/tv-set-caps.png" width="49%" alt="What this TV can play"></a>
  <a href="https://tivibro.app/view/#tv-set-diag-log"><img src="screenshots/tv-set-diag-log.png" width="49%" alt="App log"></a>
</p>

| Setting | Choices | What it does |
|---|---|---|
| **Report a problem** | | Shows a QR code.  Scan it and your phone opens the web editor's **Report a problem** page (in the phone app it opens that page there): say what happened, read everything the TV adds (version, TV model, a few settings, the app and network helper logs, with logins and server names taken out), save the log file, and **Open the GitHub form** opens a bug report filled in for you.  Drag the log file into it and send.  You need a free GitHub account, or use **Send report** for a public issue without one.  When a channel or a movie won't play, **Hold OK** on its error sends a report straight from the TV, log included.  On TVs with about 1 GB of memory, every report also has the TV's recent memory readings.  The first time an alpha version starts, a note says what an alpha is and how to report. |
| **Your problem reports** | | Shows once you have sent a report.  Each report this TV sent (from the TV or the web editor), with its status: open, a reply from the developer, fixed in which version, or closed.  OK on one shows the developer's newest reply, **Update to** the version with the fix, **Still happening** and a code to read it all on your phone.  A long reply scrolls with **▲ ▼**.  This is also where to come back to a reply later, to read it again or press **Still happening**.  **Check now** asks for news straight away; TiviBro also asks every few hours and tells you when there is a reply. |
| **Run connection test** | | Checks, step by step: the network helper, your login, the channel categories and list, a real stream, each guide source and the public guides.  Each step says what worked or what failed and why. |
| **Speed test** | | Your internet speed (a download from Cloudflare's speed test service) and your provider's (part of a movie, or a live channel when there are no movies), and what that's enough for: 4K needs about 25 Mbps, Full HD 8 to 10, HD about 5.  It says whether your internet or the provider is the slow part.  Playback stops while it runs, since many providers allow one stream at a time. |
| **View app log** | | What TiviBro did this session.  **▲ ▼** scroll, **CH + / −** page.  In the phone app it opens the log on the phone. |
| **View app log with earlier sessions** | | Includes the sessions before, useful after a crash or restart. |
| **View network helper log** | | Every request the helper made: status, time, size, and the network error if any. |
| **Report a problem in the menu** | On · **Off** | Release versions: puts **Report a problem** at the bottom of the menu bar, one press from anywhere (test versions always have it). |
| **Detailed logging** | On · **Off** | Also logs every request and buffer event.  Turn it on while chasing a problem.  It stays on until you turn it off.  On a TV with 1 GB of memory, TiviBro turns it on by itself for three days after it closes while playing or its helper freezes, so the next report says why; turning it off ends that. |
| **Clear log** | | Empties the log. |
| **What this TV can play ›** | | Every video, HDR and sound format, and which player handles it on this TV.  It combines the TV's own answers with what LG TVs are known to do (Dolby Vision and DTS aren't always reported correctly).  **Converted sound** says which formats the audio converter turns into Dolby Digital on this TV, and **Audio converter** whether it is there. |
| **Playing now** | (information) | The current stream's format and player. |
| **Status** | (information) | The network helper, where TiviBro stores things, the network setting, the audio converter, your TiviBro version, the browser engine, how many channels are loaded, and the command for debugging from a computer. |
| **Storage** | (information) | Where TiviBro keeps playlists, guides and movie and show lists on the TV, and how much room is left there.  It picks the TV's storage that survives updates and has the most room (app storage on recent LG TVs, not the smaller user data), and keeps it readable by TiviBro only. |

Logs always mask usernames and passwords.

---

## From your computer: the web editor

Cleaning up hundreds of groups with a TV remote is painful.  The web editor does it from any browser on your network, while TiviBro stays open on the TV.

<p align="center"><a href="media/live-edit.mp4"><img src="media/live-edit.gif" width="100%" alt="Hide groups on the computer and the TV follows"></a></p>
<p align="center"><sub><a href="media/live-edit.mp4">Watch the MP4</a></sub></p>

### Turning on the web editor

1. On the TV, open **Edit on phone** in the side menu (◀ from the groups).  It turns the editor on and shows a QR code, the address and the password.  The same panel is under hold OK on any group (**Edit on a phone or computer…**), in **Settings > Phone app and web editor**, and on any remote button you like (Settings > Remote and buttons).  (On a brand-new TV: the first screen already shows the code.)
2. On a phone, scan the code with the camera: the editor opens signed in.  On a computer, open the address, like `http://192.168.1.20:8787`, and type the password.  Dashes and capitals don't matter, and neither do look-alikes: 5 or S, 0 or O, 8 or B all work.  New passwords leave out characters that are easy to misread.
3. **Done** closes the panel and leaves the editor running; **Turn the editor off** stops it.

The editor switches off every time TiviBro closes.  On a brand-new TV with no playlist it starts by itself, for the QR code on the first screen.  After five wrong passwords it locks for a minute.

The pages follow the TV's Settings: **Overview**, **Playlists**, **Guide**, **Channels and groups**, **Channel and group names**, **Reminders and watchlist**, **Smart clean-up**, **My media**, **Backups and restore points**, **Report a problem** and **Help**.

**On a phone.**  The [set-up tour](#the-set-up-tour)'s QR code opens the editor signed in; any phone browser works with the address and password too.  On a phone the page name sits in the top bar (tap it for the list of pages), **Channels and groups** shows the groups first and a group's channels on their own screen (**‹ Groups** goes back), **⋯** on a group moves it (up, down, to the top or bottom, or to a position), and **⋯** on a channel has Rename, Copy or move, the same moves and Take out.

**Inside the TiviBro phone app** (**Edit channels**), the editor is the same, except that **My media** and **Backups and restore points** hand over to the app's own screens: a short card with **Open My media settings** or **Open Backups and restore points**.  Your unsent changes from the editor stay on the Backups and restore points page.

<p align="center">
  <a href="https://tivibro.app/view/#editor-phone-tools"><img src="screenshots/editor-phone-tools.png" width="24%" alt="Smart clean-up on a phone"></a>
  <a href="https://tivibro.app/view/#editor-phone-channels"><img src="screenshots/editor-phone-channels.png" width="24%" alt="A group's channels on a phone"></a>
  <a href="https://tivibro.app/view/#editor-phone-channel-menu"><img src="screenshots/editor-phone-channel-menu.png" width="24%" alt="The ⋯ menu on a channel"></a>
  <a href="https://tivibro.app/view/#editor-phone-pages"><img src="screenshots/editor-phone-pages.png" width="24%" alt="The list of pages"></a>
</p>

<p align="center">
  <a href="https://tivibro.app/view/#tv-set-editor-on"><img src="screenshots/tv-set-editor-on.png" width="60%" alt="The address and password on the TV"></a>
</p>

<p align="center">
  <a href="https://tivibro.app/view/#editor-overview"><img src="screenshots/editor-overview.png" width="49%" alt="Web editor overview"></a>
  <a href="https://tivibro.app/view/#editor-steps"><img src="screenshots/editor-steps.png" width="49%" alt="Clean up your guide in five steps"></a>
</p>

The **Overview** shows how many channels and groups are on the TV, guide coverage, **Smart suggestions**, and **Clean up your guide in five steps**: hide the groups you never watch, clean up channel and group names, make favorites and your own groups, get a guide for every channel, and download a backup.

- Each step has **Open**, and **Skip** for one you want to leave as it is (**Undo skip** brings it back).  Skips are kept on the TV, so another phone or computer sees them too.
- **Hide steps** folds the card to one line, and **Show steps** opens it again.  Once every step is done or skipped the card folds by itself and says **Guide set up ✓**.

**Tips you can hide.**  Every tip and info box on a page, and each smart suggestion, has a **✕** that hides it in this browser.  A tip comes back by itself when its text changes, and **Show hidden tips** (in **Help**, and under Smart suggestions) brings them all back.  **Help** in the editor explains every page.

### Drafts and Send to TV

Every change is a **draft** until you press **Send to TV** (or <kbd>Ctrl</kbd>+<kbd>S</kbd>).  A bar at the bottom counts what hasn't reached the TV, and turns green when the TV confirms.

- **Review** lists every change in plain words before sending.  **Send automatically** sends as you go.
- <kbd>Ctrl</kbd>+<kbd>Z</kbd> undoes, <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> redoes, even after sending.
- **Restore points** live on the TV.  It makes one before applying each batch (keeps the last 15), and you can make named ones before big changes.  Restoring one is itself undoable.
- **Your changes in this editor**, on the [Backups and restore points](#backups-and-restore-points) page, lists what hasn't reached the TV yet, this session's changes (each with **Go back to before this**), your draft history, and **Start over**.

<p align="center">
  <a href="https://tivibro.app/view/#editor-history"><img src="screenshots/editor-history.png" width="100%" alt="Your changes in this editor"></a>
</p>

**You can't lose unsent work.**  An hour of clean-up shouldn't vanish because of a stray click, a refresh or a closed tab, so the editor saves your drafts twice:

- **In this browser,** the moment you make a change.
- **On the TV,** a few seconds later (at least every 30 seconds while you keep working).  The bar at the bottom says when: *Draft saved on the TV at 8:41*.  If the TV can't be reached it says so, and the browser copy still holds your work.

Reload the page, close the tab, or open the editor on another computer or your phone, and it asks whether to pick up your unsent changes, whichever copy is newer.  **Keep working on them** brings everything back; **Throw them away** clears them, but a copy stays in the draft history.

<p align="center">
  <a href="https://tivibro.app/view/#editor-recover"><img src="screenshots/editor-recover.png" width="49%" alt="Unsent changes offered back after a reload"></a>
  <a href="https://tivibro.app/view/#editor-drafts"><img src="screenshots/editor-drafts.png" width="49%" alt="Draft history"></a>
</p>

**Draft history** (on **Backups and restore points**, under **Your changes in this editor**) keeps versions of your unsent work on the TV:

- one every few minutes, or every 20 changes, while you work;
- one just before you send, and one before you discard;
- and any you name with **Save a version** (for example *Before hiding the sports groups*).

**Open** goes back to a version and keeps working from there; it's an ordinary step, so **Undo** returns to where you were.  Versions that reached the TV are marked *sent to the TV*.  Each version holds only your edits (which groups and channels are hidden, renames, your groups and so on), not the channel list, so it's small: a few KB for a typical clean-up, about 200 KB for 12,000 changes on a 15,000-channel playlist.  The TV keeps up to 8 MB of draft history per playlist (40 automatic versions and 25 others), drops the oldest automatic ones first, and deletes a playlist's drafts with the playlist.

### Channels and groups

- The switch beside a group shows or hides it on the TV.  Drag **⠿** to reorder, or use **⋯ > Move to the top, Move up one, Move down one, Move to the bottom** or **Move to position…** (on a phone or tablet, ⋯ is the way).  Your groups move among your groups and always come first; provider groups move among provider groups.
- **✎** renames a group.  Renamed and edited groups are tagged so you can see what you changed.  To clean many group names at once, use [Channel and group names](#channel-and-group-names).
- Tick channels, then **Copy or move to group**.  Any group works as the destination, yours or the provider's.  Copy keeps the channel where it was; Move takes it out.
- **Order** sorts the open group on the TV: provider order, A to Z, Z to A, channel number, or **Your order**, for your groups and the provider's.  In Your order, drag **⠿** to move a channel, or use **⋯ > Move to the top, Move up one, Move down one, Move to the bottom** or **Move to position…** (on a phone, ⋯ is the only way).  Channels the provider adds to a group later go to the end.
- **👁** hides a channel everywhere; **★** adds it to Favorites.  Both work on many ticked channels at once.
- Your changes survive playlist refreshes.

<p align="center">
  <a href="https://tivibro.app/view/#editor-groups"><img src="screenshots/editor-groups.png" width="49%" alt="Channels and groups"></a>
  <a href="https://tivibro.app/view/#editor-copy-move"><img src="screenshots/editor-copy-move.png" width="49%" alt="Copy or move channels"></a>
</p>

### Smart clean-up

The same engine as the TV's [set-up tour](#the-set-up-tour), with more room: pick per channel, see every group, undo any step.  The tour's QR code opens this page signed in.

Every step shows what is in effect now, and re-reads it after each change, undo or redo, so coming back is updating your setup, not starting over.  Steps that hide things list what they hid, with a way to show it again.  It works as a checklist.  Each step says **✓ Done** (nothing left for it to do), **To do**, or **Skipped**, and the line at the top counts them.  **Skip** leaves a step as it is, and **Undo skip** brings it back.  Skips are saved on the TV, so another phone or computer sees them too.  The number on **Smart clean-up** in the menu is the steps still to do.

- **Adult groups** finds groups named Adult, XXX, 18+ and similar (not Adult Swim) and hides them in one press.  On the TV, Settings > Parental controls can also lock any group behind a PIN.
- **Keep only your countries** (with **Tick all** and **Untick all**, for keeping one or two out of many) works out each group's country and keeps the ones you tick.  It reads codes at the start of group names ("US \| News", "[UK] Sports"), country words ("Canada Sports", "France Cinema", "Latino / Mexico"), the code most of a group's channels start with ("ARG \| ..."), and the divider group a group sits under ("⫘⫘⫘ CAN ⫘⫘⫘" then "TSN +").  Groups with no country, like sports and event groups, stay unless you tick **Also hide groups with no country**.
- **Same channel, more than once** finds a channel in several qualities and keeps one (Full HD first is a good balance).  It opens on **To check**: only the channels where two copies have the same quality, so TiviBro couldn't tell which to keep.  **All** shows every set, one line each, with a button per copy, marked **Keep** on the one that stays and **Hide** on the rest (hidden copies stay backups): click a copy to keep that one instead, or **Keep all** to leave a set as it is.  Channels with different numbers in their names are never treated as copies, so "US (Peacock 002)" and "US (Peacock 014)" stay separate.  Type in **Find a channel** to narrow the list; **Hide extra copies** then works on just the channels found, or on all of them when the search is empty.
- **Hide by keyword** hides groups or channels with words like PPV or 24/7, with a preview.
- **Empty groups** hides groups with nothing left to watch.
- **East and West feeds** finds channels that come in both time zones ("HBO (EAST)" and "HBO (WEST)", "A&E" and "A&E (WEST)") and keeps the feed you pick, **Keep East** or **Keep West**.  The other copies are hidden in one step, and **Also hide groups named West** (or East) hides groups like "USA WEST" too.  Channels that only come in one feed are left alone.
- **Local channels: pick your city** reads the city out of every station in your local groups ("ABC Locals", "CBS Locals" and so on: ABC, CBS, NBC, FOX, CW, PBS, Telemundo, Univision, CBC, CTV, Global and more).  It starts with a search box: type your city (**Find your city: Chicago, Boston, Denver…**), tick it (or a few nearby, like Detroit and Lansing), and **Keep only these cities** hides every other city's stations in all the local groups at once.  Stations with no city in their name (national feeds such as Galavision or UniMás) are never put in your local group; **Leave stations with no city shown** keeps them visible where they are.  A city in brackets counts ("CW \| EAST (PHILLY)" is Philadelphia).  Coming back later, your earlier pick is ticked, so you are updating it, not starting over.  **Also put them together in one group called** ("Local channels", or a name of your own) copies the stations you keep into one group, by city and network, and **Then hide the network groups** hides ABC Locals, CBS Locals and the rest, so each station shows up once.  Running it again adds to the same group.
- **Divider groups** hides groups like "⫘⫘⫘ UK ⫘⫘⫘" or "===== SPORTS =====" that only split the provider's list into sections.
- **Channels with nothing on** is the same switch as **Hide channels with nothing on** on the TV: event channels named "Off Air", "Offline" or "No Event Scheduled", empty slots, and events that ended hours ago stay out of the lists while they say so.
- **Groups of old events**: event groups where every event ended days ago (the provider stopped updating them).  Hide them in one go; they stay hidden until you show them again.

Everything here only hides, never deletes, and each action is one undo step.  Taking a word off many group names at once (**Shorter group names**) is now on [Channel and group names](#channel-and-group-names).

<p align="center">
  <a href="https://tivibro.app/view/#editor-smart-cleanup"><img src="screenshots/editor-smart-cleanup.png" width="49%" alt="Smart clean-up"></a>
  <a href="https://tivibro.app/view/#editor-feeds-local"><img src="screenshots/editor-feeds-local.png" width="49%" alt="East and West feeds, and local channels by city"></a>
</p>

### Channel and group names

Rules strip clutter from every channel and group name at once: country prefixes like `US |`, quality tags like `FHD`, brackets and more.  Your provider's names are untouched, so switching a rule off brings the original back.  Names you set by hand stay.  The same rules are on the TV under **Settings > Channel and group names** ([details](#settings-channel-and-group-names)).

- **Channel names**: **Clean up channel names** (the master switch, group names included), **Clean group names with these rules too**, the rules (**Recommended defaults**, **Turn all rules off**), your own prefixes and suffixes for channel names, and a preview (**Only names that change**).
- **Group names**: your own prefixes and suffixes for groups (**Remove at the start of group names**, **Remove at the end of group names**).  They touch group names only and apply after the rules above.  Same format as the channel lists: comma separated, like TiviMate, spaces count, upper and lower case don't matter.  The group preview shows the result.
- **Shorter group names** (moved here from Smart clean-up) spots a word most of your groups start with ("USA News", "USA Sports", "USA Kids") and takes it off all of them at once, with **Put it back** to undo.  Your provider's list is not changed, and any group can be renamed back.

<p align="center">
  <a href="https://tivibro.app/view/#editor-names"><img src="screenshots/editor-names.png" width="49%" alt="Channel and group names in the editor"></a>
  <a href="https://tivibro.app/view/#tv-set-names"><img src="screenshots/tv-set-names.png" width="49%" alt="Channel and group names on the TV"></a>
</p>

### The programme guide

The editor's **Guide** page starts with **How the TV builds your guide**, the same order as on the TV:

1. **Your provider's guide**, loaded with your playlist and again on the reload schedule you set in Playlists.
2. **Your own guide sources**, which come first when both cover a channel.
3. **Public fill-in**, for channels that still have nothing once 1 and 2 have loaded: epg.pw, iptv-epg.org, epgshare01, and the Pluto TV, Samsung TV Plus, Plex and Roku guides for their channels.  At most twice a day.
4. **Matching**: most channels find their guide by themselves; step 4 lists the rest, to match or ignore.

The **Jump to** links under it go to each step, and to **Reminders and watchlist**.

**Where it comes from.**  For Xtream providers:

- **Per channel** (recommended for most): the TV asks for each channel's next shows as you browse.  Fast and light.
- **Full XMLTV file**: the TV downloads your provider's whole guide.  Days ahead and manual matching, but files are often 20 to 200 MB.  Live progress (speed, percent, time left) shows in the editor and in the corner of the TV.
- **Off**: only your own sources.

M3U playlists can use the guide address inside the playlist.

**Extra sources.**  Add any `.xml`, `.xml.gz` or `.xml.xz` guide.  Zipped guides work on every TV: the network helper unzips them as they download (`.xz` with the TV's own xz tool), and it also unzips provider guides that arrive gzipped.  **Recommended free guides** lists community guides by region (epgshare01, iptv-epg.org, i.mjh.nz for Pluto, Samsung TV Plus, Plex and Roku, and more), each with a one-click **Test**.  The first source in the list wins when two cover the same channel, and **Offset** fixes a guide that is an hour off.

**Public guide fill-in.**  Step 3 on the Guide page (on by default).  After your sources and your provider's guide have loaded, the TV lists the channels that still have nothing and looks them up in free, community-run guides: **epg.pw** (20 countries, lighter files, tried first), **iptv-epg.org** (70 countries, bigger and more complete) and **epgshare01** (about 70 countries, tried last, for what the other two miss).  Channels match by guide id, a US local station's call sign or the name (accents don't matter), and only in their own country's guide when TiviBro can tell the country.  Groups of league passes, events, adult channels and free streaming apps belong to no country even under a country's divider, and a Caribbean or Latin channel that ends with its country ("CAR | BTV PAN") uses that country's guide.  Where a provider gives one guide id to four or more unrelated channels (one list had 24 channels on the same id), only the channel the id is named after keeps it; the others are matched like channels with no id, and an id of "0" counts as none.  Channels from the free streaming apps are also looked up in the app's own guide from i.mjh.nz, by id, when there are three or more of them with nothing: Pluto TV (guide ids like "US_5ca5…"), Samsung TV Plus ("USBA370000104"), Plex and The Roku Channel.  What it finds never replaces a guide you already have.  The card shows how many channels were filled in from each, lets you turn it off, and lets you pick up to eight countries instead of **Automatic** (the countries of the channels that need a guide, up to four).  With over 20,000 channels on a TV short of memory (Memory-safe playback on), it waits until nothing plays, and reads at most six country files.  The TV fetches the files itself, at most twice a day, in the background once your own guide is on screen; iptv-epg.org and epgshare01 need the network helper (Settings > Playback > Connection: Automatic).  **Sports guides** (on by default, with the network helper) add two more community guides for US sports channels: EPGTalk (Big Ten, SEC, ACC, ESPN, FS1, NFL Network, regional sports networks, about six days, plus one channel per team for NFL, NBA, NHL, MLB and college) and epgshare01 (the same networks, about three days).  Sports channels are told by their name or group.  Unlike the rest of the fill-in, a sports network guide also replaces a sports channel's own guide when it reaches at least half a day further ahead, so a provider's two days of Big Ten Network become as many as **Guide days** allows; your own sources and channels you matched by hand are never replaced.  The helper reads these big files as they come in and keeps only the channels it matched.  Programmes from a public guide say "public guide" on the TV, and a wrong match is fixed like any other: Smart match or **Hold OK > Assign guide**.

**Matching channels to the guide** (step 4).  The tabs sort your channels: **Needs a guide**, **Guide is empty**, **Provider only**, **Matched by you**, **Matched on its own**, **Waiting for the TV**, **All** and **Ignored**.  **Smart match** fixes channels showing "No guide information".  It ignores clutter, understands country codes, East and West feeds, numbered channels and US call signs, then shows its best guess with a confidence score.  You approve or decline each one, and nothing changes until you press **Apply**.

**Ignore.**  Radio stations, cameras and 24/7 loops never have a guide.  **Ignore** on a row, or tick several and press **Ignore for the guide**, and they move to the **Ignored** tab: they leave every other tab, the counts and Smart match, public fill-in skips them, and the TV stops saying "No guide information" for them.  **Look for a guide again**, in the Ignored tab, undoes it.  On the TV it's **Hold OK > No guide for this channel** (and **Look for a guide again**), and **Settings > Guide > Channels with no guide wanted** lists them.

<p align="center">
  <a href="https://tivibro.app/view/#editor-guide"><img src="screenshots/editor-guide.png" width="49%" alt="The guide page"></a>
  <a href="https://tivibro.app/view/#editor-guide-ignored"><img src="screenshots/editor-guide-ignored.png" width="49%" alt="Matching, with the Ignored tab"></a>
  <a href="https://tivibro.app/view/#editor-guide-progress"><img src="screenshots/editor-guide-progress.png" width="49%" alt="Guide download progress"></a>
  <a href="https://tivibro.app/view/#editor-smart-match"><img src="screenshots/editor-smart-match.png" width="49%" alt="Smart match"></a>
</p>

### Reminders and watchlist

- **Reminders** lists every reminder waiting on the TV, soonest first, with what set it: you (OK on a future programme in the TV's guide, or in the phone app), your watchlist or your teams.  **Cancel** drops one, **Cancel all** drops every one (it asks first), and **Refresh** asks the TV again.  These take effect on the TV at once; they are not drafts.
- **Watchlist**: type a show, team or name and **Add**; **✕** removes one.  The TV looks for them in the guide and sets reminders (see [Watchlist](#watchlist)).

The same reminders are under **Settings > Reminders and watchlist** on the TV and on the phone app's **Reminders** screen.

<p align="center"><a href="https://tivibro.app/view/#editor-reminders"><img src="screenshots/editor-reminders.png" width="80%" alt="Reminders and watchlist in the editor"></a></p>

### Playlists

Add Xtream Codes, M3U, Stalker portal or Tvheadend playlists (or paste the provider's **Full link** and let TiviBro fill in the login), choose which one is first (every playlist that is on is used at once, see [Settings: Playlists](#settings-playlists-and-accounts)), turn them on and off, set reload schedules and the User-Agent, or change a login.  The TV tests every new login before saving.  **Logins never reach the editor**: it only ever sees server names.  Each playlist keeps its own groups, names and guide setup.  The editor's channel pages show every playlist that is on; names, guide matching and Smart clean-up rules are the first playlist's.

<p align="center">
  <a href="https://tivibro.app/view/#editor-playlists"><img src="screenshots/editor-playlists.png" width="100%" alt="Playlists in the editor"></a>
</p>

### My media in the editor

The same libraries as **Settings > My media** on the TV and in the phone app: a change in one place shows in the others.  Each library card shows what it holds, its counts and a matched bar, with **Show on Home**, **Rename**, **Scan now**, **Fetch details**, **Unmatched** (type a title, search TMDB and pick the right movie: the quickest way to fix many at once), **Change login** (shares and WebDAV) and **Remove**.  Add a Windows or network share (**Look on my network** lists what the TV finds; a login saved with another library on that server can be used again), add a WebDAV server (address and login, checked by the TV before it's saved), set the sort orders, shelves and metadata language, and paste, test or remove your TMDB token.  A home media server (DLNA / UPnP) is added from the phone app or the TV, which can look for it on your network.

**Trakt** has the same as Settings > My media > Trakt: connect (the code shows here too), the two switches, your lists with what each holds, and adding a list by its link or NAME/LIST, by searching, or from Trakt's charts.

**Fix TV show episodes** is for episode files that landed in the wrong show or the wrong season (not for movies: on the TV, hold OK on a movie in My media and choose **Find movie details** or **Change movie details**).  Load the files (**Needs review** shows the ones TiviBro wasn't sure about), tick the episodes to move, type the right show title and season number, then **Preview the changes**.  Episode numbers stay as they are.  Check the list and press **Save**; **Undo** puts them back.

Inside the phone app this page hands over to the app's own My media settings.

### Backups and restore points

One page for both safety nets, and for your unsent changes (**Your changes in this editor**, see [Drafts and Send to TV](#drafts-and-send-to-tv)).

**Backup file.**  A backup is one file with everything: settings, every playlist **with its login** (Xtream, M3U, Stalker and Tvheadend alike), each playlist's groups, favorites, names and guide matches, and its restore points.  It also holds My media's libraries, the Plex, Jellyfin, Trakt, TMDB and OpenSubtitles sign-ins, everyone's profiles, and recording: your series and time rules, the network share recordings go to, and single recordings still to come.  Channel lists and guides aren't in it; they reload from your provider.

**Always locked.**  You choose a passphrase (or press **Suggest one**).  The TV makes the backup and locks it with AES-256-GCM before it leaves the TV, so the file on your computer is useless without the passphrase.  Nobody can recover a forgotten passphrase, so keep it in a password manager.  The phone app's **Save a file** makes the same kind of file.

**Restoring, even on a brand-new TV:**

1. Install TiviBro and open it.  Choose **Set up or restore from a computer**.  (On a TV already set up: **Settings > Phone app and web editor**.)
2. Open the address shown on the TV and type the password.
3. **Restore a backup**, drop the file, type the passphrase and press **Unlock**.  The editor lists the playlists inside so you know it's the right file.
4. **Restore to the TV.**  TiviBro restarts with everything back, and the editor reconnects by itself.

**Restore points on the TV.**  Snapshots of this playlist's groups, channels, names and guide matches.  The TV makes one by itself before it takes changes from this editor; **Create restore point** makes your own before a big clean-up.  Restoring one makes another first, so a restore can be undone too.  The TV's **Settings > Backups and restore points** and the phone app's Backups and restore points screen list the same restore points.

Inside the phone app, the backup file and restore point parts hand over to the app's own Backups and restore points screen; your unsent changes stay here.

<p align="center"><a href="https://tivibro.app/view/#tv-restored"><img src="screenshots/tv-restored.png" width="60%" alt="The TV right after a restore"></a></p>

<p align="center"><a href="https://tivibro.app/view/#editor-backup"><img src="screenshots/editor-backup.png" width="100%" alt="Backups and restore points"></a></p>

---

## Troubleshooting

**Settings > System > Run connection test** is the best first step when something doesn't work: it checks each part in turn and says what failed.

<p align="center">
  <a href="https://tivibro.app/view/#tv-set-diag-test"><img src="screenshots/tv-set-diag-test.png" width="60%" alt="Connection test"></a>
</p>

<a name="what-is-the-network-helper"></a>**What is the network helper?**  The **network helper** is a part of TiviBro that runs in the background on the TV.  It talks to your provider for the app: it fetches the channel list, the guide and the streams, sends the User-Agent your provider wants, unzips guides, and copes with servers that don't follow the rules.  webOS won't let an app talk to most IPTV servers directly, so TiviBro needs it.  It starts with TiviBro, runs only on the TV, and contacts your own provider, media sources you add and their playback servers (and, if you turn them on, the logo projects).

You'll see it in three places: **Connection** on the first screen and in **Settings > Playback** (leave it on **Automatic**), **Network helper** in Settings > Playback and in the diagnostics status (it should say *running*), and the connection test.  If it says *not running*, restart TiviBro; if that doesn't help, **Settings > System > View network helper log** shows why.

| Problem | Try this |
|---|---|
| A channel won't start or keeps buffering | **OK** on the error message, or **Reconnect** in the quick menu.  Then try **Stream format** HLS instead of MPEG-TS, or a bigger **Buffer profile**. |
| Every channel fails | **Settings > System > Run connection test**.  It checks the [network helper](#what-is-the-network-helper), your login, the channel list, a stream and the guide, step by step. |
| "No guide information" | Check that **Public guide fill-in** is on (Settings > Guide), and that its countries include the channel's.  Then use **Smart match** in the web editor, or **Hold OK > Assign guide** on the TV.  Or add an extra guide source for your region.  A channel that will never have a guide: **Hold OK > No guide for this channel** (or **Ignore** in the web editor). |
| Guide times are off by an hour | **Provider guide time offset** in Settings, or **Offset** on an extra source in the editor. |
| TiviBro closes after reloading a very big playlist (100,000 channels or more) | A very big list is a lot for a TV to hold, and a reload is the hardest moment.  Set **Settings > Playlists and accounts > the playlist > Reload channel list** to **Only when I ask** and reload when you're not watching, or ask your provider for a smaller list.  TiviBro reloads one list at a time, lets the network helper save it, looks for at most 30,000 channels in the public guides and sends the phone app at most 30,000.  If TiviBro closes twice in a row while loading a playlist, it sets that playlist to **Only when I ask** itself and says so; when nothing of that list is kept yet, the next start asks whether to try it again, change the connection or use another playlist instead of loading it a third time. |
| An M3U list's films and series aren't in Movies and Shows | They come in when the network helper reads the list, so **Reload channels now** once after updating.  Films need a link to `/movie/` or to a video file (`.mp4`, `.mkv` and the like), and episodes a link to `/series/` or a name like "Show S01 E02".  If TiviBro says a list is too big for this TV, ask your provider for a smaller one. |
| A playlist takes forever to load | **Back** on the loading screen offers to stop: change the connection, use another playlist or add one.  During a reload, **Settings > Playlists and accounts > the playlist > Stop reloading** stops it and keeps the channels you had. |
| Most channels won't play, with errors like 404 or 522 | When five or more channels fail with errors from the provider and next to none play, TiviBro says so (once a day).  The login can work and the account be active while the list itself is out of date, or its channels only work from another country (with a VPN).  **Reload the channel list**, or ask your provider. |
| The guide seems stuck loading | Big XMLTV files take minutes on a TV; watch the progress bar.  If it stays at 0, **Test** the address. |
| The web editor says it can't reach the TV | TiviBro was closed or the TV went to sleep.  Open TiviBro; the editor reconnects and your drafts are safe. |
| Changes don't show on the TV | Check the bar at the bottom of the editor.  If it still counts changes, press **Send to TV**. |
| Wrong editor password | It's on the TV under **Settings > Phone app and web editor**.  After five wrong tries, wait a minute. |
| HDR looks grey or washed out | **Settings > Playback > HDR and Dolby Vision > TV player for all HDR**. |
| A movie plays with no sound | It may only have DTS, Dolby TrueHD or FLAC surround sound, which the TV can't play.  Check that **Settings > Audio and subtitles > Convert audio the TV can't play** is *Automatic* and that **Audio converter** says *Ready* (**Get the converter now** if not).  See [Sound the TV can't play](#sound-the-tv-cant-play). |
| Dolby Vision shows odd green or purple colours | Make sure **HDR and Dolby Vision** isn't set to *Built-in player*. |
| A remote button does nothing | **Settings > Remote and buttons > Button tester**, then **Learn a button**. |
| Something crashed, or TiviBro closed by itself | The next time it starts, TiviBro asks whether to report it and says what it was doing (loading which guide, playing which channel, how much memory it used).  **Send a report now** sends it from the TV straight away; **Report with my phone** shows the code for your phone so you can add what you were doing.  The report carries the log of the session that closed.  The TV turning off or restarting, and updates, don't count as a crash.  Test builds also have **Report a problem** at the bottom of the menu, and it is always in **Settings > System**.  **View app log with earlier sessions** shows the log on the TV.  Logs mask usernames and passwords.  When the developer answers your report, TiviBro shows the reply; if it still happens, **Still happening** sends a fresh log to the same report. |
