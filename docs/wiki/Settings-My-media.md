<!-- Generated from docs/USER-GUIDE.md by scripts/wiki/build.js.  Edit the guide, not this page. -->

*Every setting*

Your libraries, like Plex's: each one is a folder of movies or TV shows on a media server (DLNA / UPnP, a Windows or network share, WebDAV, Dropbox or Google Drive).  The [My media](My-media) screen keeps the shelves full-width; managing libraries stays here.  The phone app's **Settings > My media** does all of this too, with the typing on the phone.

<p align="center"><a href="https://tivibro.app/view/#tv-set-my-media"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-set-my-media.png" width="70%" alt="Settings: My media"></a></p>

| Settings > My media | Default | What it does |
|---|---|---|
| *(each library)* | | What it holds and where, with its counts: movies and how many are unmatched, shows and episode files, or **Scanning…**.  Opens the library's page (below). |
| **Add a library** | | Find a DLNA / UPnP server, find or name a Windows or network share and sign in to it, or enter the WebDAV address of your media folder and its login.  **Dropbox** is signed in from the phone app, and **Google Drive** added from the web editor or the phone app.  Subfolders are scanned too.  One folder per movie, named like **Frozen (2013)**, matches best.  In the phone app the server list and the WebDAV form are on the phone. |
| **Scan all libraries** | | Same as Green on My media: scan every library for movies and episodes. |
| **Fetch details for all** | | Same as Red > Fetch missing details on My media: look up details for movies, shows and the episodes you have, and refresh outdated language details. |
| **Edit on a computer** *(on the TV)* | | Shows a code for a computer or phone browser: the web editor's My media page, for typing server logins, fixing many matches at once and TV show episodes. |
| **Browsing, Home shelves, Movie and show pages, Playing, Details** | | The same headings as Movies and shows and Plex.  **Order movies by**, **Order shows by**, **Reverse the movie order**, **Reverse the show order**, **Favorites also in lists**, **A Top 10 row for each service**, **Trailer on a movie's page** (Off, Without sound, With sound), **Arrange Home shelves**, **Arrange Movies shelves** and **Arrange Shows shelves** (Red on My media too), **Poster size**, **Watched marks on posters**, **Mark what's new**, **Opens on**, and the shared **Hide spoilers**, **Play the next one automatically**, **Up next countdown**, **Still watching?** and **Count as watched at**.  **Metadata language** is under [Movies and shows](Settings-Movies-and-shows). |
| **Trakt ›** | | [Settings: Trakt](Settings-My-media#settings-trakt). |
| **TMDB ›** | | Opens [Online services](Settings-Online-services), the one place the token lives: add, test or remove it there. |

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

---

← [Settings: Servers and storage](Settings-Servers-and-storage)  ·  [Home](Home)  ·  [Settings: Plex](Settings-Plex) →
