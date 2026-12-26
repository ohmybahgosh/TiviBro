## What stays on your TV

- Your provider logins.  The web editor only ever sees server names, never usernames, passwords or stream links.
- Everything you set up: playlists, groups, favorites, settings.  There are no TiviBro accounts or servers.
- Logs.  They mask usernames and passwords, and only leave the TV if you copy them out yourself.

## The web editor

- Off every time TiviBro starts.  You switch it on under **Settings > Phone app and web editor** (or the first-run screen).
- Reachable only on your home network, protected by a random password shown on the TV.
- Locks for a minute after five wrong passwords.
- Every request needs the session it got from the password; nothing is open without it.

<p align="center"><a href="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-set-editor-on.png"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-set-editor-on.png" width="60%" alt="The editor address and password, shown only on the TV"></a></p>

## The phone app

- Off until you switch it on under **Settings > Phone app and web editor**.
- A phone pairs only with the code shown on the TV, for 10 minutes.  The code never crosses the network, and five wrong codes end it.
- Each phone gets its own key.  Everything it sends is signed with it, can't be replayed, and the TV signs its answers back.
- Remove a phone in **Settings > Phone app and web editor** and its key stops working at once.
- The Android app only talks to your TVs on your home network.  It sends nothing to us or anyone else, and has no analytics.
- Logins (a shared provider link, a password typed on the phone) and backups travel between the phone and the TV encrypted with the phone's key, not just signed.
- Backups made by the app stay on the phone, encrypted with a key in Android's secure key storage, and are left out of Android's own cloud backups.  A copy you save as a file is encrypted with the passphrase you pick.

## Backups

- Always locked with a passphrase you choose, using PBKDF2-SHA256 (200,000 rounds) and AES-256-GCM.
- The TV makes the backup and the helper locks it before it reaches the browser, so the file on your computer is unreadable without the passphrase.
- The passphrase is never stored or sent to the app.  Nobody can recover a forgotten one, so keep it in a password manager.

<p align="center"><a href="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/editor-backup.png"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/editor-backup.png" width="100%" alt="Backup and restore in the web editor"></a></p>

## Network

TiviBro talks to:

- Your provider, and guide sources you add.
- **Details without a TMDB token (TheTVDB).**  Movies and shows (in the guide, your provider's Movies and Shows, My media, Up next and recordings) get their details from TheTVDB through TiviBro's own small service on Cloudflare (tivibro-meta), which holds TheTVDB's key so none is on your TV.  Only titles, a year, your language and the channel's country are sent, and pictures load from artworks.thetvdb.com.  **Settings > Movies and shows > Where details come from** picks TMDB, TheTVDB or both, for movies and shows on their own.  Metadata provided by TheTVDB.
- **Your provider's Movies and Shows in your language.**  With TiviBro in another language than English, a **Metadata language** chosen, or your TMDB token saved, the title and year of a movie or show you stop on (or its TMDB ID) and the language go to TMDB with your token, or to TheTVDB as above.  With **Movie and show titles** or **Movie and show posters** in the metadata language, so do the titles on screen and, for an A to Z list by the titles shown, the rest of that list.  The titles of adult movies and shows are never translated, and no logins or links are sent.
- Media servers you add to **My media**.  With your saved TMDB token, movie and TV-show details are fetched at startup, after scans and when you choose **Fetch details**.  Titles and years or saved TMDB IDs, season numbers and your preferred language go to api.themoviedb.org; posters and episode pictures load from image.tmdb.org.  Source logins and playback links never go to TMDB.  Your token stays on the TV outside backups and problem reports.
- The public guide sources (epg.pw and iptv-epg.org, and i.mjh.nz for Pluto TV channels), to fill in channels your provider has no guide for.  On by default; switch it off per playlist under **Settings > Guide > Public guide fill-in (another playlist: Settings > Playlists and accounts > the playlist > Guide)**.  They see a request from your network for a country's guide, nothing from your playlist.
- FIS (api.fis-ski.com), for the Alpine skiing World Cup calendar.  The TV asks for it only when Sports on the TV or phone needs the Alpine skiing schedule, or when you open a link to an Alpine skiing event.  FIS sees a request from your network, but gets no playlist, channels, logins or viewing information.
- GitHub (api.github.com), to check for updates.
- tivibro.app, for the daily install count below, the logo library when you turn it on, and problem reports only when you choose to send one.
- Cloudflare's speed test, only when you run **Speed test**.
- Your own computer when the web editor is on, and phones you paired when the phone app connection is on.

No ads, no accounts, no tracking IDs.

## Install numbers

Once a day TiviBro tells tivibro.app which version it is and which webOS the TV has, so we know how many TVs run each version.  The counter also notes the country the count came from, to see which languages to add next.  Nothing else: no address is kept (each network is counted once a day with a hash that is forgotten after two days), no ID, nothing about your channels or playlists.  The install script says whether it installed or updated, and which version.  Switch it off in **Settings > System > Count this TV in the install numbers**, or run the install script with `TIVIBRO_NO_COUNT=1`.  Only the totals are kept, on tivibro.app's Cloudflare server.

## The website

tivibro.app uses Google Analytics only if you choose **Allow** on its banner (change it any time with **Cookie settings** at the bottom of the page).  IP addresses are anonymized and ad features are off.  See [tivibro.app/privacy](https://tivibro.app/privacy/).
