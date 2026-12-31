<!-- Generated from docs/USER-GUIDE.md by scripts/wiki/build.js.  Edit the guide, not this page. -->

*On the TV*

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

---

← [The remote](The-remote)  ·  [Home](Home)  ·  [The guide](The-guide) →
