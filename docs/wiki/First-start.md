<!-- Generated from docs/USER-GUIDE.md by scripts/wiki/build.js.  Edit the guide, not this page. -->

*On the TV*

A brand-new TiviBro opens on **Welcome to TiviBro**, with the language at the top (◀ ▶) and three ways in:

- **Set up with my phone.**  Pairs the TiviBro phone app (scan the code with it, or type the code).  The phone then opens **Set up** for this TV or box by itself, with:
  - **Copy from another TV or box**: everything from another TV or box paired with the phone (playlists with their logins, channel edits, favorites, groups and settings).  TiviBro opens on that one for a moment if it isn't open; a copy is kept on the phone too.
  - **Restore a backup**: the backups on the phone, this TV's own earlier ones first (after a reinstall, matched by its name and model), then the other TVs'.  **Restore a backup file** opens a locked file from the phone's storage.
  - **Add a playlist**: type or paste the login on the phone.

  The TV moves on by itself: TiviBro restarts with the backup, or loads the new playlist and starts the [set-up tour](The-set-up-tour).  A TV or box still on this screen shows **Set up** on its card in the phone app too.
- **Restore a backup file.**  The web editor's code: open it in your phone or computer's browser (no app needed) and restore a backup file, or add a playlist there.
- **Start fresh.**  The **Add your playlist** form, to type the login with the remote (below).  **Back** on it returns to the first screen.
- **Try the demo playlist.**  Six made-up channels (news, sports, movies, kids, documentary, music) with a guide, to look around TiviBro before adding your own provider.  Their pictures are TiviBro's own demo loops, with no sound.  Remove it like any playlist once you add yours (**Settings > Playlists and accounts**).

On **Add your playlist** you have two ways in:

- **Scan the QR code with your phone.**  It sits beside the form and opens the web editor on your phone, already signed in: type your login there with a real keyboard, or restore a backup from another TV.  The address and password are under the code, for a computer on the same network.  While you work there, a big banner along the bottom of the TV shows what it receives ("Checking the login and loading the channels…", then how many channels it added, or why it didn't work).  Any button on the TV remote clears it.  The TV moves on by itself when you finish, then shows the [set-up tour](The-set-up-tour).  Nothing starts playing on its own.  (**Set up or restore from a phone or computer** shows the same code on a screen of its own.)  If the playlist won't add, **What the TV tried** under the message there shows the TV's log of each try, with logins masked.
- **Type it on the TV.**  The type starts on **Full link**: paste the whole link your provider sent (the long one with username and password in it, often with get.php) and TiviBro says what it found, then fills in the Xtream Codes login when you press **Connect**.  Or pick Xtream Codes or M3U and fill in the server, username and password (or the M3U address) yourself.  For a **Stalker portal** (the "MAC address" logins of MAG boxes), pick **Stalker portal (MAC address)** and type the portal address your provider gave for a MAG box (it often ends in `/c/`) and the MAC address they registered, like `00:1A:79:12:34:56`; the network helper logs in as the box, the portal makes each channel's link as it starts, and its guide comes per channel.  A portal set up for one model of MAG box (a MAG270, say) only lets that one in: TiviBro tries the common models by itself, and you can pick the right one under **Box model**, on this screen, in the phone app or the web editor when you add it, or later in **Settings > Playlists and accounts > the playlist**.  If your provider also gave you a serial number or device IDs, type them in too; left empty, they're made from the MAC address, as most players do.  The portal's movies and shows are in **Movies** and **Shows** (a category's folders, like an "English Collection" with Romance and Thriller inside, show as categories of their own: "English Collection / Romance"), and channels the portal keeps an archive for have catch-up.  A guide address is optional.  **Test connection** checks everything before you save; **Connect** saves and loads your channels.
- **A Tvheadend server.**  Pick **Tvheadend server (address, username, password)** and type the server's address, like `192.168.1.20` (port 9981 is added when you leave it out; type `https://` or another port when yours differs), and a Tvheadend user with streaming rights (and recording rights, for Record).  A server with no login needs none.  Channels come with the server's tags as groups (a tag of your own, like Sports, before the ones Tvheadend makes by itself), its logos and its whole guide.  Channels play as the server sends them (the **pass** profile), through the network helper.  **Record** on a Tvheadend channel sets the recording on the server, so the TV can be off and no USB drive is needed: the server adds its own minutes before and after.  The server's recordings, scheduled, finished and failed, are in **Recordings** next to TiviBro's own, to watch (from where you left off), cancel or delete.  **Record every episode** on a Tvheadend channel becomes the server's own series rule (an autorec), so the server records new episodes by itself with TiviBro closed; it shows in Recordings with "on the Tvheadend server", and stopping or changing it there removes it on the server, with what it had scheduled.  Stop on a recording that's running keeps what it recorded.  **Settings > Playlists and accounts > the playlist > Stream profile**: **As the server sends it (pass)**, or **Converted to H.264 by the server** for channels the TV won't play, like MPEG-2 from an antenna or satellite (the server must be able to convert).

<p align="center">
  <a href="https://tivibro.app/view/#tv-first-run"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-first-run.png" width="49%" alt="First-run screen"></a>
  <a href="https://tivibro.app/view/#tv-first-run-remote"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-first-run-remote.png" width="49%" alt="Set up from a phone or computer"></a>
</p>

<p align="center"><a href="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/media/firstrun.mp4"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/media/firstrun.gif" width="100%" alt="The first screen, and setting up from a computer"></a></p>
<p align="center"><sub><a href="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/media/firstrun.mp4">Watch the MP4</a></sub></p>

Once your channels load, the [set-up tour](The-set-up-tour) starts.

Restoring a backup onto a fresh TV, start to finish:

<p align="center"><a href="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/media/restore.mp4"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/media/restore.gif" width="100%" alt="Restoring a backup onto a brand-new TV"></a></p>
<p align="center"><sub><a href="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/media/restore.mp4">Watch the MP4</a></sub></p>

---

[Home](Home)  ·  [Language](Language) →
