<!-- Generated from docs/USER-GUIDE.md by scripts/wiki/build.js.  Edit the guide, not this page. -->

*Every setting*

Remap any button, choose the quick menu's buttons, and teach TiviBro keys it doesn't know.

<p align="center">
  <a href="https://tivibro.app/view/#tv-set-remote"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-set-remote.png" width="32%" alt="Remote and buttons"></a>
  <a href="https://tivibro.app/view/#tv-set-remote-player"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-set-remote-player.png" width="32%" alt="Buttons in the player"></a>
  <a href="https://tivibro.app/view/#tv-set-quick-menu"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-set-quick-menu.png" width="32%" alt="Quick menu buttons"></a>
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

---

← [Settings: Recording and live pause](Settings-Recording-and-live-pause)  ·  [Home](Home)  ·  [Settings: Movies and shows](Settings-Movies-and-shows) →
