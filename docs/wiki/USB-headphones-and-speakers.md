<!-- Generated from docs/USER-GUIDE.md by scripts/wiki/build.js.  Edit the guide, not this page. -->

*On the TV*

**On a rooted TV** (the Homebrew Channel), **Settings > Audio and subtitles > USB sound output** turns on the **USB Device** sound output that LG built into its TVs but offers on one model only.  Plug in USB headphones, a USB headset or a USB speaker (or a USB sound card) and the TV switches its sound to it, for every app, not only TiviBro.  It shows up in LG's own **Settings > Sound > Sound Out** menu, the TV's volume buttons and the device's own buttons work, and lip sync is kept.  Unplug it and the sound goes back to where it was.  **Send sound to the USB device** switches to one that was already plugged in, and **Play a test tone** checks the left and right sides.  USB sound is stereo: surround is folded down, nothing is passed through to a soundbar, and LG's sound modes are off on this output.  Some USB devices may not work, as LG itself says.  TiviBro shares this switch with the [USB Audio](https://github.com/ohmybahgosh/WEBOS-USB-AUDIO) homebrew app (the same script, from the same developer): while either wants it, it stays on, and turning it off in both puts the TV back as LG made it.  Uninstalling either app drops only its own part at the next start.  On webOS 26, where LG moved this switch to another of its settings services, the same script turns it on the new way (it adds its switch on a copy in memory, LG's own files never change), and the status line says **webOS 26 method**.

The conversion uses the **audio converter**, a small program (about 2 MB) that comes with TiviBro.  The network helper unpacks it onto the TV's storage the first time it runs, so there is nothing to download or answer.  (A copy of TiviBro built without it downloads it once from TiviBro's releases on GitHub instead: a movie that needs it asks first, and **Settings > Audio and subtitles** can get it or remove it.)  A converted movie plays in TiviBro's own player, as live channels do, with its picture untouched.  It is turned off or on with **Settings > Audio and subtitles > Convert audio the TV can't play**.

Live channels with sound the TV can't play are converted the same way, when the stream says what its sound is.

---

← [Sound the TV can't play](Sound-the-TV-cant-play)  ·  [Home](Home)  ·  [Audio sync: sound ahead of or behind the picture](Audio-sync-sound-ahead-of-or-behind-the-picture) →
