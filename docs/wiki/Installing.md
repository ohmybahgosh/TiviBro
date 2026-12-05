TiviBro is built for **webOS 25** and runs on LG TVs from webOS 4 (2018) to webOS 26.  Older TVs get the same features, with a few fallbacks; see [webOS compatibility](https://github.com/ohmybahgosh/TiviBro/blob/main/docs/COMPATIBILITY.md).  It also runs on **Android TV, Google TV and Fire TV**: see [below](#android-tv-google-tv-and-fire-tv).

## Android TV, Google TV and Fire TV

The same TiviBro on Android TV and Google TV (Android 8 or newer: NVIDIA Shield, onn, Chromecast with Google TV, Sony, TCL, Hisense) and on Fire TV sticks, Cubes and TVs (Fire OS 7 or newer).  It updates itself.  What's different on a box: [On an Android TV or Fire TV box](On-an-Android-TV-or-Fire-TV-box).

1. Install **Downloader** (by AFTVnews) from the Amazon Appstore or Google Play.
2. Let it install apps.  Fire TV: **Settings > My Fire TV > Developer options > Install unknown apps**, then turn it on for Downloader.  No Developer options?  In **Settings > My Fire TV > About**, press OK seven times on the device name.  Android TV: **Settings > Apps > Security and restrictions** (or **Device Preferences > Security**).
3. In Downloader, enter `tivibro.app/tv`, press Go, and choose **Install** when it's downloaded.
4. Open TiviBro and add your playlist with the QR code on the first screen, or restore a backup from your LG TV.

### Moving from your LG TV to a box (or back)

1. **Back up the LG TV.**  In the TiviBro phone app: **Backups > Back up now**.  Or on a computer: open the web editor (its address is under **Settings > Phone app and web editor** on the TV), then **Backups and restore points > Download locked backup** and choose a passphrase.
2. **Install TiviBro on the box:** type `tivibro.app/tv` into Downloader ([steps](#android-tv-google-tv-and-fire-tv)).
3. **On the box's first screen**, choose **Set up or restore from a phone or computer** and scan the code with your phone (or open the address it shows on a computer).
4. **Restore:** in the phone app, **Backups > Restore on** your box; on a computer, **Restore a backup**, pick the file and type the passphrase.
5. TiviBro restarts with your playlists and logins, groups, favorites, names, guide matches, settings and accounts (Plex, Jellyfin, My media, Trakt, OpenSubtitles).  The box keeps its own remote buttons and player settings.

It works the other way round too, and between two boxes or two TVs.

From a computer: `adb install tivibro-tv-<version>.apk`, with the file from the [latest release](https://github.com/ohmybahgosh/TiviBro/releases).  Google Play and the Amazon Appstore come later.

**This is the first release for boxes, so expect some bugs, and please report them:** Settings > System > **Report a problem**, then **Send a report now** (the box's log goes with it, logins and server names taken out) or **Report with my phone** to add what happened.  On a channel that won't play, hold OK on the error.  You can also open an issue on GitHub and pick Android TV or Fire TV in the form.

## Homebrew Channel (rooted TVs)

The easiest way on a rooted TV, with updates from the TV itself:

1. Open the **Homebrew Channel**, go to **Settings**, and choose **Add repository**.
2. Enter `https://tivibro.app/repo`
3. TiviBro appears in the Homebrew Channel's app list.  Open it and choose **Install**.  New versions show up there as **Update** (and inside TiviBro under **Settings > System**).

Want every test build as soon as it's out?  Add `https://tivibro.app/testing` instead.  Until the first full release, both addresses give you the newest test build.

> The long addresses still work: `https://raw.githubusercontent.com/ohmybahgosh/TiviBro/homebrew/repo.json`, `repo-testing.json` and `install.sh`.

> Test builds show a plain-number version in the Homebrew Channel, such as `0.5.10005` for 0.6.0 alpha 5.  webOS only accepts numbers, and test builds have to sort below the release they lead up to.  TiviBro itself shows the real name.

## Developer Mode (works today)

1. Put your TV in [Developer Mode](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app), or use a rooted TV.
2. On a computer with Node.js, get the source and build it:

```bash
git clone https://github.com/ohmybahgosh/TiviBro.git
cd TiviBro
npm install                    # installs the webOS CLI (ares-*) locally
npx ares-setup-device          # add your TV (IP, port 9922)
npm run build                  # dist/app.tivibro.tv_<version>_all.ipk
npm run install:tv             # install on the TV
npm run launch
```

Or download the `.ipk` from the latest [release](https://github.com/ohmybahgosh/TiviBro/releases) and install it with `npx ares-install -d <tv> app.tivibro.tv_<version>_all.ipk`.

> Developer Mode sessions expire after a while unless you extend them in the Developer Mode app.  TiviBro keeps working while the session is active.

## Rooted TV: one line

On a rooted TV, one line does it all.  Switch on SSH (or Telnet) in the Homebrew Channel, log in as `root`, and run:

```bash
curl -fsSL https://tivibro.app/install | sh
```

It downloads the newest release (or, until the first full release, the newest test build), checks its SHA-256, installs it and starts TiviBro.  Run it again any time to update; settings are kept.  Options go after `sh -s --`:

```bash
curl -fsSL https://tivibro.app/install | sh -s -- --pre              # newest test version (alpha, beta)
curl -fsSL https://tivibro.app/install | sh -s -- --tag v0.6.0        # a specific release
curl -fsSL https://tivibro.app/install | sh -s -- --ipk /tmp/app.ipk   # an IPK you copied over
```

### Or copy the IPK yourself

On a rooted TV with SSH switched on in the Homebrew Channel (user `root`, port 22), copy the IPK from a [release](https://github.com/ohmybahgosh/TiviBro/releases) to the TV and install it with the TV's own installer:

```bash
scp -O app.tivibro.tv_0.6.0_all.ipk root@TV_IP:/tmp/tivibro.ipk     # -O: the TV's SSH has no SFTP
ssh root@TV_IP
luna-send-pub -i 'luna://com.webos.appInstallService/dev/install' '{"id":"com.ares.defaultName","ipkUrl":"/tmp/tivibro.ipk","subscribe":true}'
```

Wait for `"state": "installed"`, press <kbd>Ctrl</kbd>+<kbd>C</kbd>, then `rm /tmp/tivibro.ipk`.  Installing a newer IPK the same way updates TiviBro and keeps your settings.  To start it from the shell as root: `luna-send -n 1 'luna://com.webos.applicationManager/launch' '{"id":"app.tivibro.tv"}'` (newer TVs refuse this over `luna-send-pub`).

If `scp` fails, pipe the file instead: `cat app.tivibro.tv_0.6.0_all.ipk | ssh root@TV_IP 'cat > /tmp/tivibro.ipk'`.

## Updating

TiviBro checks for a new release once a day (**Settings > System**).  On a rooted TV with the Homebrew Channel, **Install** there downloads it, checks it and installs it, and TiviBro restarts on the new version with all your settings.  On other TVs it shows the new version; install it the same way you installed TiviBro.

## Next

[First start](First-start): add your playlist, or restore a backup from another TV.

<p align="center">
  <a href="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-first-run.png"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-first-run.png" width="49%" alt="The first screen after installing"></a>
  <a href="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-set-updates.png"><img src="https://github.com/ohmybahgosh/TiviBro/raw/main/docs/screenshots/tv-set-updates.png" width="49%" alt="Settings, System"></a>
</p>
