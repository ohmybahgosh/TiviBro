<!-- Generated from docs/USER-GUIDE.md by scripts/wiki/build.js.  Edit the guide, not this page. -->

*On the TV*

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
  <a href="https://tivibro.app/view/#tv-set-updates"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-set-updates.png" width="60%" alt="System"></a>
</p>

---

← [Settings](Settings)  ·  [Home](Home)  ·  [Profiles](Profiles) →
