# TiviBro for Android

The phone app for TiviBro on LG webOS TVs: finds your TV, pairs with it once, opens TiviBro and the web editor full screen, and turns the TV on.  Kotlin and Jetpack Compose, Android 8 and later.

- `app/src/main/java/app/tivibro/phone/proto/`: the protocol (pairing, signed requests, discovery, Wake-on-LAN), plain JVM code.  See [Phone app protocol](../docs/wiki/Phone-app-protocol.md).
- `data/TvStore.kt`: paired TVs and their keys, encrypted with a key in the Android Keystore, kept out of backups.
- `ui/`: the screens.  `tile/`: the Quick Settings tile.

## Building

CI builds it (`.github/workflows/android.yml`): unit tests, then a pairing test against the TV's real helper code (`tests/android/fake-tv.js` runs `service/companion.js`), then the APKs, kept as a workflow artifact.  On a TiviBro release tag, the APK is added to the release.

Locally, with JDK 17, Gradle 8.11 and the Android SDK:

```
cd android
gradle assembleDebug                         # app/build/outputs/apk/debug/
node ../tests/android/fake-tv.js > /tmp/tv.txt &  TB_FAKE_TV=$(cat /tmp/tv.txt) gradle testDebugUnitTest
```

The debug key in `app/debug.keystore` is public on purpose, like Android's own: it only lets one test build install over another.  Release builds from this repository are signed with TiviBro's own key, from the repository's secrets (`TB_KEYSTORE_B64`, `TB_KEYSTORE_PASS`, `TB_KEY_ALIAS`, `TB_KEY_PASS`); its fingerprint is in `site/.well-known/assetlinks.json`, which lets the TV's QR code open the app.  Builds without the secrets (pull requests from forks) use the test key.

Two builds come out of CI: the APK on GitHub releases, which can update itself in place, and the Google Play bundle (`TB_STORE=play gradle bundleRelease`, `tivibro-phone-<version>-play.aab`), which leaves updates to Play and doesn't ask to install apps (`app/src/play/AndroidManifest.xml`, `BuildConfig.SELF_UPDATE`).  Both are signed with the same key, so they install over each other.

## The TV face (Android TV, Google TV and Fire TV)

With `TB_TV=1` the same app carries TiviBro itself for a box (`android/tv`: the TV app in a WebView, the network helper under Node, Media3 for the box's own player).  A release has four Android builds:

| File | What | Build number |
|---|---|---|
| `tivibro-phone-<version>.apk` | The phone app, updates itself from GitHub | the run number |
| `tivibro-phone-<version>-play.aab` | The phone app for Google Play (sent to the closed test) | the run number |
| `tivibro-tv-<version>.apk` | The app with the TV face, arm64 and armv7, updates itself from GitHub (`tivibro.app/tv`) | 100000 + the run number |
| `tivibro-tv-<version>-play.aab` | The same for Google Play's Android TV track (`TB_PLAY_TV=1`: leanback required by `app/src/playtv/AndroidManifest.xml`, so Play gives it to TVs only), kept with the run's files | 100000 + the run number |

Each app takes its own APK when it updates (`proto/AppUpdate.kt mine`).  The phone APK is uploaded first, since phone apps before that rule take a release's first APK.

To put the TV bundle on Google Play: in Play Console, **Test and release > Advanced settings > Form factors > Add form factor > Android TV**, add TV screenshots (1920x1080) and the TV banner (1280x720) to the store listing, then **Opt in to Android TV** (Play reviews it against the TV app quality guidelines).  Then upload `tivibro-tv-<version>-play.aab` to the Android TV track's closed test.  Play asks for declarations for two permissions the TV face uses: full-screen notifications (`USE_FULL_SCREEN_INTENT`, for reminders) and Display over other apps (`SYSTEM_ALERT_WINDOW`, for reminders and opening at power-on).
