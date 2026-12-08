# Third-party notices

TiviBro itself is under the [MIT License](LICENSE), copyright (c) 2026 OhMyBahGosh.  It is built with the
work of others, listed here with their licenses.  This file ships inside the TV app (`THIRD-PARTY-NOTICES.md`
next to `index.html`), and the TV shows the same list under **Settings > System >
Open-source licenses and credits**.  The phone app shows its own list under **About** (the ⓘ at the top).

## In the TV app

| Component | Version | License | Where |
|---|---|---|---|
| [hls.js](https://github.com/video-dev/hls.js) | 1.5.20 | Apache-2.0 | `app/vendor/hls.min.js`, license in `app/vendor/hls-1.5.20.LICENSE.txt` |
| [mpegts.js](https://github.com/xqq/mpegts.js) | 1.8.0, with TiviBro's changes | Apache-2.0 | `app/vendor/mpegts.js`, license in `app/vendor/mpegts-1.8.0.LICENSE.txt`, changes in `app/vendor/PATCHES.md` |
| [dash.js](https://github.com/Dash-Industry-Forum/dash.js) | 4.7.4 | BSD-3-Clause | `app/vendor/dash-4.7.4.min.js`, license in `app/vendor/dash-4.7.4.LICENSE.txt` |
| QR Code Generator for JavaScript, Kazuhiko Arase | | MIT | `app/vendor/qrcode.js`, license in its header |
| Roboto and Roboto Mono (subsets: digits and the colon) | | Apache-2.0 | `app/fonts/digits*.woff`, license in `app/fonts/LICENSE-roboto.txt` |
| DejaVu Sans (a subset, renamed TiviBro Symbols) | | Bitstream Vera license, DejaVu changes public domain | `app/fonts/symbols.woff`, license in `app/fonts/LICENSE.txt` |
| NASA Blue Marble and Black Marble maps of the Earth (NASA Earth Observatory), made smaller | | Public domain (NASA) | `app/img/saver/earth-day.jpg`, `app/img/saver/earth-night.jpg`, for the screensaver's Earth looks |

## In the network helper (part of the TV app)

| Component | Version | License | Where |
|---|---|---|---|
| [FFmpeg](https://ffmpeg.org) (the audio converter) | 7.1.1 | LGPL v3 or later (built with `--enable-version3`) | `service/ffmpeg-bundle/`, licenses in `COPYING.LGPLv3`, `COPYING.LGPLv2.1` and `LICENSE.md` there |
| [Mbed TLS](https://github.com/Mbed-TLS/mbedtls), inside the converter | 3.6.5 | Apache-2.0 | `service/ffmpeg-bundle/LICENSE.mbedtls.txt` |

**FFmpeg source.**  The converter is an unmodified FFmpeg 7.1.1, built from
<https://ffmpeg.org/releases/ffmpeg-7.1.1.tar.xz> (and Mbed TLS 3.6.5 from its GitHub release) by
`scripts/ffmpeg/build.sh` and `.github/workflows/ffmpeg.yml` in this repository; `service/ffmpeg-bundle/SOURCE.txt`
records the exact sources, checksums and build.  Rebuild it with that script, or replace
`service/ffmpeg-bundle/tivibro-ffmpeg-*.gz` with your own build of the same command-line tool: TiviBro only runs it
as a separate program.

**DTS Restore Plus (DTS and TrueHD on a rooted TV).**  Settings > Audio and subtitles > Decode DTS and TrueHD on
the TV downloads the [DTS Restore Plus](https://github.com/josippapez/dts_restore_plus) project's restore package
(by josippapez, LGPL-2.1-or-later; its kernel module GPL-2.0-only) and runs its own install and uninstall scripts.
TiviBro carries it unchanged: `.github/workflows/soundpack.yml` copies their release asset, byte for byte and
checked by SHA-256, to a `soundpack-<their tag>` release here, and the helper (`service/soundpack.js`,
`service/soundpack.sh`) downloads it only when that setting is turned on.  The package holds its licenses and its
written offer for the corresponding source (`restore/licenses/`); the source is at
<https://github.com/josippapez/dts_restore_plus>.  It is not part of TiviBro's MIT license.

## On an Android TV or Google TV box (the Android app's TV face)

The same Android app is TiviBro itself on a box: the TV app above in a web view, the network helper above run by
Node.js, and the box's own player.  It adds:

| Component | Version | License | Where |
|---|---|---|---|
| [AndroidX Media3](https://github.com/androidx/media) (ExoPlayer, HLS, DASH): the box's own player | 1.11.1 | Apache-2.0 | `android/tv` |
| AndroidX WebKit and Core | 1.12.1, 1.13.1 | Apache-2.0 | `android/tv` |
| Kotlin standard library and kotlinx.coroutines | | Apache-2.0 | `android/tv` |
| [Node.js](https://nodejs.org), as built by [nodejs-mobile](https://github.com/nodejs-mobile/nodejs-mobile) (their commit d9552e0, compiled for 16 KB memory pages by this repository's nodejs-mobile workflow): runs the network helper | 18.20.4 | MIT, with the licenses of the parts Node.js bundles | `licenses/node-LICENSE.txt` in the app's assets (from `android/tv/licenses/`) |

The converter (FFmpeg) and the SMB reader run on the box as the same programs as on a TV, with their licenses in
the app's assets (`licenses/ffmpeg`, `licenses/smb`).  The Apache-2.0 text is in `app/vendor/hls-1.5.20.LICENSE.txt`.

## In the phone app (Android)

| Component | License |
|---|---|
| AndroidX: Jetpack Compose (UI, Material 3, material icons), Activity, Core, Lifecycle, Navigation, WorkManager, Browser | Apache-2.0 |
| Kotlin standard library and kotlinx.coroutines | Apache-2.0 |
| [Coil](https://github.com/coil-kt/coil) | Apache-2.0 |
| Google code scanner (Google Play services) | [Google APIs Terms of Service](https://developers.google.com/terms) |

## Data and services TiviBro uses (with credit)

TiviBro talks to these services from your TV, with your own keys where one is needed.  Their own terms apply.

- **NASA**, the screensaver's space station footage: three short loops cut from "Earth Views" (Johnson Space Center, 2021,
  public domain, images.nasa.gov) by `scripts/saver-footage.sh`, kept on TiviBro's GitHub release `saver-footage-1` and
  downloaded to the TV only when the look is turned on.  NASA does not endorse TiviBro.  (The same release holds the northern lights and nebula loops, drawn by TiviBro itself with scripts/saver-loops.js.)
- **TMDB**, movie and show details and posters.  This product uses the TMDB API but is not endorsed or certified by TMDB.
- **Trakt**, watched history and lists as My media shelves.  TiviBro uses Trakt but is not endorsed or certified by Trakt.
- **OpenSubtitles.com**, subtitles for Find subtitles.
- **Channel logos**: [tv-logo/tv-logos](https://github.com/tv-logo/tv-logos) (Creative Commons BY-SA and BY-NC-SA,
  per logo), [iptv-org/database](https://github.com/iptv-org/database) (Unlicense) and
  [Worldwide TV Logos](https://worldwide-tv-logos.github.io/database/) (open data, free to use).  TiviBro hosts none
  of them: each logo loads from its project.  The logos themselves are trademarks of their owners.
- **Public guides**: epg.pw, iptv-epg.org, epgshare01, Pluto TV's guide through i.mjh.nz, and EPGTalk for the
  sports guides.
- **YouTube**, for trailers, opened in the TV's own YouTube app.

The full license texts are in the files named above, in the TV app's package and in this repository.
