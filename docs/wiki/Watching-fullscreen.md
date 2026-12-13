<!-- Generated from docs/USER-GUIDE.md by scripts/wiki/build.js.  Edit the guide, not this page. -->

*On the TV*

- **▲ ▼** or **CH + / CH −** change channel.  An info bar shows the channel (**LIVE** when you're watching it live), what's on now with its start and end either side of the bar and the minutes left, and **Up next** in a card on the right.  It names six buttons at most, then **+4  more on Info**: the button that opens the full info, which names them all.  Pressed again while that bar is up, they keep changing channel.  With the bar opened yourself (**Info**, or **▶**), **▲** moves onto its timeline on a channel you can go back on (catch-up, the rewind buffer or a recording).
- **The screensaver waits.**  While a channel, a movie or episode, My media or catch-up plays, TiviBro asks the TV to hold off its screensaver (a homebrew one such as Aerial too).  It also waits for a minute and a half after something last played (so a reconnect or a channel that won't play doesn't let it in), and for 3 minutes after you last pressed a button, including on the phone app, whose presses the TV doesn't count.  When nothing plays, playback is paused, or you are in another app, TiviBro's own [screensaver](Screensaver) comes on (and holds the TV's back for its first hour); with it turned off, the TV's screensaver comes on as usual.
- **▶** shows the full programme info.  **Yellow** jumps back to the last channel.  **Green** goes back to the TV guide.
- **Hold Yellow** (**Hold Green** with the Magic Remote profile) brings up your **recent channels** as a strip along the bottom: the pinned ones first, then the last ones you watched (the first marked **Last**), each with what's on, its progress and when you watched it; the highlighted one says what's next.  **◀ ▶** move, **OK** watches, **Hold OK** pins one to the front (up to three) or takes it out of Recent, and the **All recent** tile at the end opens them all as a grid of cards under the highlighted channel's programme in full (arrows move, **OK** watches, **Hold OK** pins or removes, **Back** closes).  In the Recent group itself, each channel says when you last watched it, the info beside the preview adds your time on it this week, and its options (or the chips over the list) show **Today**, **This week** or **Most watched**.
- **Info again** (or **OK** again, when OK is set to show the info bar) shows what's on in full, with a row of **quick actions** under it: Pause, Record, From start, Favorite, Audio and Subtitles when the channel has them (Pause stays up so Play is right there) (or the first six of your own order under **Settings > Remote and buttons > Quick menu buttons**), then **More**, which shows every quick action there as more pills.  **◀ ▶** pick one, **OK** does it, **▼** opens your recent channels, **Back** closes.
- The info panel shows the **poster** of what's **Up next** in its card when it's a movie or series TMDB knows, and a small **Dialogue boost** chip beside the group while dialogue boost, night mode or even volume is on.  During a football game ESPN is following, it also shows the down and distance, who has the ball, the last play and where the ball is, drawn on a field (Settings > Playback > **Football field in the info panel** turns it off).  ESPN usually runs ahead of a stream, so for the channel you're watching the field waits about 75 seconds behind ESPN, plus however far you're paused behind live, and doesn't show a play before you see it.  It shows up about a minute and a half after you tune in.  The Sports screen's cards show a small field too, with a football by the team that has the ball, and a game's page shows it in its banner under the score, with the last play over the box score.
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

<p align="center"><a href="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/media/zap.mp4"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/media/zap.gif" width="100%" alt="Changing channels, info and the quick menu"></a></p>
<p align="center"><sub><a href="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/media/zap.mp4">Watch the MP4</a></sub></p>

<details>
<summary><b>Screenshots</b></summary>
<p align="center">
  <a href="https://tivibro.app/view/#tv-fullscreen"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-fullscreen.png" width="49%" alt="Fullscreen with the info bar"></a>
  <a href="https://tivibro.app/view/#tv-quick-menu"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-quick-menu.png" width="49%" alt="Quick menu"></a>
  <a href="https://tivibro.app/view/#tv-info"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-info.png" width="49%" alt="Programme info"></a>
  <a href="https://tivibro.app/view/#tv-mini-guide"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-mini-guide.png" width="49%" alt="Guide over the video"></a>
</p>
</details>

The options menu, stream info, sleep timer and aspect:

<p align="center"><a href="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/media/options.mp4"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/media/options.gif" width="100%" alt="Options, stream info, sleep timer and aspect"></a></p>
<p align="center"><sub><a href="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/media/options.mp4">Watch the MP4</a></sub></p>

<details>
<summary><b>Screenshots</b></summary>
<p align="center">
  <a href="https://tivibro.app/view/#tv-options"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-options.png" width="49%" alt="Options (Red)"></a>
  <a href="https://tivibro.app/view/#tv-stream-info"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-stream-info.png" width="49%" alt="Stream info"></a>
  <a href="https://tivibro.app/view/#tv-sleep"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-sleep.png" width="49%" alt="Sleep timer"></a>
  <a href="https://tivibro.app/view/#tv-aspect"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-aspect.png" width="49%" alt="Aspect"></a>
</p>
</details>

**Smooth playback.**  TiviBro picks a player per stream (MPEG-TS, the TV's own player, or HLS) and falls back automatically if one struggles.  It remembers what each channel needed, after a restart too: a channel that only plays as HLS or on the TV's player starts that way at once, and one that ran dry keeps the bigger cushion it earned.  A channel trickling in at under half its speed is reconnected while there is still a cushion, with the last picture kept on screen.  It watches for frozen pictures and reconnects on its own, with a short wait that grows between tries.  On a channel that keeps running dry it holds a bigger cushion before playing again (shown as *Buffering NN%*), and lets it shrink back once the stream settles.  It also rides out providers that jump their timestamps, briefly refuse connections, or send corrupted data.  If a provider is slow or your Wi-Fi is weak, try **Settings > Playback > Buffer profile**, or switch the **Stream format** between MPEG-TS and HLS: for every channel in Settings > Playback, or for one channel by holding OK on it (or **Options** while it plays) and choosing **Stream format…** (Automatic, HLS or MPEG-TS).  The channel starts again in the format you pick, and Settings > Playback lists the channels that have their own, with a way to clear them.  The same way, **Player…** picks the TV's own player or TiviBro's for that one channel (the TV's is often steadier; audio sync, live pause and some subtitles need TiviBro's), and Settings > Playback lists those channels too.

It tries hard never to just stop:

- **Wi-Fi drops:** it waits for the network ("No network.  Waiting for it to come back") without using up its retries, and reconnects the moment the TV is back online.
- **A channel keeps failing:** it tries the TV's own player and the provider's HLS version of the channel, then keeps retrying with a message on screen (every 6 seconds for the first few minutes, then every 15, for up to 20 minutes), so a channel that comes back after a provider hiccup recovers by itself.
- **A channel stops working for good:** if your playlist has the same channel more than once (in another quality, another group, or a copy you hid), TiviBro switches to the next version and tells you, steadiest quality first: Full HD, HD, unmarked, 4K, then SD.  If every version fails, the provider itself is probably down, so it goes back to the channel you chose and keeps retrying.  Set this under **Settings > Playback > When a channel stops working**: switch by itself, ask you, or just keep retrying.  More in [Other versions of a channel](Other-versions-of-a-channel).
- **A channel never starts:** after a couple of quick retries it says plainly whether the provider is refusing it or the TV can't decode it.  **OK** tries again.
- **Paused live TV:** a short pause carries on where you left off.  After a long pause TiviBro lets the connection go (the provider would drop it anyway) and **Play** brings you back to live.
- **Movies and catch-up** pick up from the same spot after a dropped connection, and when you leave TiviBro (Home button, another input) and come back.

**HDR, Dolby Vision and sound formats.**  TiviBro reads what each stream is before the picture starts: from the HLS playlist, from the MPEG-TS stream, or for movies from your provider's details.  The info panel shows it, for example *4K  HEVC  Dolby Vision 8  E-AC-3 5.1*, and movie details show it before you press play.

- **Dolby Vision** plays through the TV's own player, which switches the screen into Dolby Vision itself.
- **HDR10 and HLG** stay on TiviBro's built-in player by default, for its steadier buffering.  If HDR pictures look grey or washed out, set **Settings > Playback > HDR and Dolby Vision** to *TV player for all HDR*.
- **HEVC, AV1, AAC, Dolby Digital (AC-3) and Dolby Digital Plus (E-AC-3, Atmos)** play on webOS 6 and later TVs.  Anything the built-in player can't decode moves to the TV's player automatically.
- **DTS, Dolby TrueHD and FLAC surround:** some sound the TV can't play at all.  TiviBro converts it for you, see [Sound the TV can't play](Sound-the-TV-cant-play).
- **Settings > System > What this TV can play** lists every format and which player handles it on your TV.

---

← [Groups and the menu](Groups-and-the-menu)  ·  [Home](Home)  ·  [Multiview: up to four channels](Multiview-up-to-four-channels) →
