<!-- Generated from docs/USER-GUIDE.md by scripts/wiki/build.js.  Edit the guide, not this page. -->

*Every setting*

Two kinds of safety net, on one page.

<p align="center"><a href="https://tivibro.app/view/#tv-set-backups"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-set-backups.png" width="60%" alt="Backups and restore points"></a></p>

- **A backup** holds everything: playlists with their logins, groups, favorites, names, guide matches and settings, and your accounts and services: My media's libraries with their logins (Google Drive and Dropbox too), where each movie stopped and what you watched, Trakt, your TMDB token, the Plex and Jellyfin sign-ins and OpenSubtitles.  Restored on another TV or an Android TV box, it brings all of it.  A backup is always encrypted.  It lives off the TV: in the TiviBro phone app, or as a locked file from the web editor (or the phone app).
- **A restore point** lives on this TV and puts back your channel edits for this playlist: groups, hidden items, names and guide matches.  Your playlists and logins stay as they are.  With several playlists on, a point belongs to the first playlist and covers every playlist that was on when it was made (the web editor lists them); restoring it leaves the others as they are.

| Setting | What it does |
|---|---|
| **In the TiviBro phone app** | Under **Backups**.  **Backups > Back up now** in the app, or every week by itself; restore puts one back on this TV or a new one.  Pressed in the phone app, it opens the app's [Backups and restore points](Settings-Phone-app-and-web-editor) screen. |
| **As a file, from the web editor** | Shows the web editor's code; there, **Backups and restore points > Download a locked backup**, with a passphrase you choose.  In the phone app it opens that page in Edit channels, which hands over to the app's own Backups and restore points screen. |
| **Last backup** | (information) When the last backup was made, or none yet. |
| **Save a backup to the USB drive** | Under **On a USB drive**, shown while a USB drive is in a rooted TV.  Asks for a passphrase twice, then saves the same locked file the web editor downloads, in **TiviBro Backups** on the drive.  The backups already there are listed under it, newest first: **OK** asks for its passphrase and puts it back (TiviBro starts again).  The file can also go back on another TV, or through the web editor from a computer. |
| **Save a restore point now** | Under **Restore points on this TV**.  Asks for a name ("Before hiding sports").  TiviBro also saves one by itself before big changes: Smart clean-up, the set-up tour, and changes sent from the web editor. |
| *(each restore point)* | Newest first, with its date and **saved by itself** for the automatic ones.  **OK** for **Restore it** (your current edits are saved as a restore point first, then it asks) or **Delete it**. |

See also [Backups and restore points](Backups-and-restore-points) in the web editor.

---

← [Settings: Online services](Settings-Online-services)  ·  [Home](Home)  ·  [Settings: System](Settings-System) →
