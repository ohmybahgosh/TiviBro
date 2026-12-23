**Does TiviBro come with channels?**
No.  TiviBro is a player.  You need your own subscription: an Xtream Codes login or an M3U playlist address.

**Is it really free?**
Yes.  No accounts, no ads, no tracking, MIT licensed.  The only thing TiviBro sends about itself is an anonymous daily count of TVs by version, which you can switch off ([details](Privacy-and-security#install-numbers)).

**Which TVs work?**
LG TVs from webOS 4 (2018) to webOS 26, and Android TV, Google TV and Fire TV boxes and TVs (Android 8 or newer, Fire OS 7 or newer; [installing](Installing#android-tv-google-tv-and-fire-tv)).  On LG TVs, webOS 25 is the main target and is tested in the webOS 25 Simulator; older versions share the same code with fallbacks.  See [webOS compatibility](https://github.com/ohmybahgosh/TiviBro/blob/main/docs/COMPATIBILITY.md).

**Is it a TiviMate port?**
No.  It is built from scratch for webOS, with the TiviMate way of working in mind: guide first, preview then fullscreen, quick menu, groups beside the guide.  See [TiviMate parity](https://github.com/ohmybahgosh/TiviBro/blob/main/docs/TIVIMATE-PARITY.md) for a feature-by-feature list.

**Does it play 4K, HDR and Dolby Vision?**
Yes, as far as your TV and provider do.  Dolby Vision goes through the TV's own player, which switches the screen into Dolby Vision; HDR10 and HLG play in TiviBro's built-in player unless you choose otherwise under **Settings > Playback > HDR and Dolby Vision**.  **Settings > System > What this TV can play** lists what your TV handles.  See [Watching fullscreen](Watching-fullscreen).

<p align="center"><a href="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-set-caps.png"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-set-caps.png" width="60%" alt="What this TV can play"></a></p>


**Why is there no sound on some movies?**
Some LG TVs can't decode DTS (2020 to 2022 models, and the newest firmware on more), and none decode Dolby TrueHD.  TiviBro's audio converter turns that sound into Dolby Digital while you watch (**Settings > Audio and subtitles > Convert audio the TV can't play**).  On a rooted TV, **Decode DTS and TrueHD on the TV** puts LG's missing decoders back instead, with [DTS Restore Plus](https://github.com/josippapez/dts_restore_plus), so they play at full quality.  See [Sound the TV can't play](Sound-the-TV-cant-play).

**What does each setting do?**
Every option, with its choices and default, is in the [Every setting](Settings-Playback-and-buffering) pages, one per section of Settings.

**A channel I watch keeps dying.  Can TiviBro use the HD copy instead?**
Yes, by itself.  When your playlist has the same channel more than once, TiviBro switches to another version once the player gives up.  See [Other versions of a channel](Other-versions-of-a-channel).

**Can I use more than one playlist?**
Yes.  **Settings > Playlists and accounts > Add playlist…**.  Each playlist keeps its own groups, favorites, hidden items, names and guide setup.

**Does it work with Dispatcharr or other proxies?**
Yes.  Use the proxy's address as the server (Xtream) or playlist address (M3U).

**What is the "network helper", and why does TiviBro need it?**
It's a part of TiviBro that runs in the background on the TV and talks to your provider for the app: the channel list, the guide and the streams.  webOS won't let an app talk to most IPTV servers directly, so the helper does it on the TV itself, and sends a custom User-Agent when your provider asks for one.  Leave **Connection** on **Automatic**.  It only contacts your own provider (and the logo projects, if you turn them on); nothing else leaves your TV.  If Settings says it's *not running*, restart TiviBro.  More: [What is the network helper?](Troubleshooting#what-is-the-network-helper)

**My provider has a guide, but some channels say "No guide information".**
See [The programme guide](The-programme-guide).  Smart match in the web editor usually fixes most of them in one go.

**Can my backup be read by someone else?**
Not without your passphrase.  See [Backup and restore](Backup-and-restore) and [Privacy and security](Privacy-and-security).

**Can I watch two channels at once?**
Yes, with Multiview: in fullscreen, quick menu > **Multiview**, or hold OK on a channel > **Watch in Multiview**.  webOS lets an app play only one video at a time, so the channel you hear plays as normal video and the network helper on the TV makes the others itself, as live video beside it at up to 30 frames a second.  **Green** picks the layout: side by side, picture in picture, one big with two small, or four boxes.  It works on any webOS TV, rooted or not, and each box uses one of your provider's connections.  See [Multiview: up to four channels](Multiview-up-to-four-channels).

**Can TiviBro record, or pause live TV?**
Yes, for free.  Record from the guide to a USB drive on a rooted TV, or to a Windows share or WebDAV folder on your PC or NAS from any TV.  Record every episode of a show (any channel, new episodes only, keep the last few), or a channel at a time you choose, once or on chosen days.  Pause and rewind any live channel, not only catch-up ones.  See [Recording, live pause and rewind](Recording-live-pause-and-rewind).

**Does it skip intros and credits?**
Yes, for free (Plex keeps it for Plex Pass): Skip intro, Skip recap and Skip credits, as a button or automatically.  See [Settings: Playback](Settings-Playback).

**I can't hear the dialogue over the music.  Can TiviBro help?**
Yes, for free (Plex keeps it for Plex Pass): **Dialogue boost** (Low or High) lifts voices over music and effects, and **night mode** brings loud scenes down and quiet talk up.  While something plays, OK > **Dialogue boost**, or Settings > Audio and subtitles > Dialogue.  See [Dialogue boost and night mode](Dialogue-boost-and-night-mode).

**Does TiviBro work with Plex?**

Yes: **Settings > Plex > Sign in to Plex** shows a code for plex.tv/link, and once you pick a library your server gets its own **Plex** tab, laid out as Plex's TV app (home rows, libraries, title pages with cast and extras, Shuffle and Play all, theme music, a movie's trailer behind its page, Plex's quality list and subtitle search while watching).  Watched marks and where you stopped go back to Plex, and the phone app has a Plex tab of its own.  It's new, so please send anything that goes wrong with **Report a problem** from the Plex tab.

**Does TiviBro have a screensaver?  I have an OLED TV.**
Yes: after 5 minutes with no button pressed (or over a paused video), the screen goes almost black with a slow, dim clock, dark drifting colours, a picture from your Plex or your teams' scores.  Nothing stays in one place, and the first button only brings TiviBro back.  Turn looks on or off, change the wait or preview it in Settings > Appearance > Screensaver.  See [Screensaver](Screensaver).

**Do I need a TMDB token for posters and details?**
No.  Without one, movies and shows get their details from TheTVDB through TiviBro's own service.  With your own free TMDB token you can choose TMDB instead, for movies and shows on their own.  See [No TMDB token? TheTVDB](No-TMDB-token-TheTVDB).

**Which languages is it in?**
🇺🇸 English, 🇩🇪 German, 🇪🇸 🇲🇽 Spanish, 🇫🇷 French, 🇮🇹 Italian, 🇳🇱 Dutch, 🇵🇱 Polish, 🇧🇷 🇵🇹 Portuguese, 🇷🇺 Russian, 🇹🇷 Turkish, 🇺🇦 Ukrainian, 🇭🇷 Croatian, 🇫🇮 Finnish, 🇮🇳 Hindi and 🇸🇦 Arabic, on the TV, the phone app and the web editor.  See [Language](Language).

**Something else?**
Try [Troubleshooting](Troubleshooting), or open an [issue](https://github.com/ohmybahgosh/TiviBro/issues) with a copy of **Settings > System > View app log** (it hides usernames and passwords).
