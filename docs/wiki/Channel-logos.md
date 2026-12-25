<!-- Generated from docs/USER-GUIDE.md by scripts/wiki/build.js.  Edit the guide, not this page. -->

*On the TV*

Providers often leave logos out, or send some that no longer load.  The **logo library** fills them in from three open projects:

- **[Worldwide TV Logos](https://worldwide-tv-logos.github.io/database/)**: each channel's own logo, cleaned up (transparent, trimmed, current branding) with a white version for dark screens, for about 11,000 channels.

- **[iptv-org](https://github.com/iptv-org/database)**: each channel's own logo, for about 28,000 channels in 230 countries.
- **[tv-logos](https://github.com/tv-logo/tv-logos)**: one matching style made for dark screens, for about 7,700 channels.

TiviBro hosts no logo images.  It downloads a small list of where the logos are, only for the countries in your playlist, and each logo loads from its own project, the way your provider's logos do.  The list is kept on the TV for a week.

Channels are matched by their guide id ("CNN.us"), then by their cleaned name in their own country, then by a local station's call sign ("WXYZ") or, for a local station with no logo of its own, its network.  Event channels are left alone, since their names are games.  A provider logo that fails to load is replaced by the library's.

Turn it on in the set-up tour or in **Settings > Appearance > Logo library**:

- **Off**: only the playlist's and the guide's logos.
- **Fill in missing logos**: the library's logo for channels that have none, or whose own logo doesn't load.  Channels with a logo of their own keep it, so a style change only shows on the filled-in ones.
- **Use for every channel it knows**: the library's logo everywhere it has one, so the whole list matches.

**Logo library style** picks **Cleaned up** (Worldwide TV Logos, the default, in white where a logo needs it on a dark screen), **Cleaned up, in colour** (the same logos in their own colours), **Matching set** (tv-logos) or **Original logos** (iptv-org); each falls back to the others.  With the row focused, the panel beside it shows a few of your channels in each style.  The guide and the channel lists change at once.  On a real 9,800-channel playlist it found logos for about 3,600 channels.

**Logos that disappear into the background.**  A black logo on a dark theme, or a white one on a light theme: **Settings > Appearance > Behind channel logos** puts a plate behind every logo.  **Grey plate** keeps both black and white logos readable; **Light plate** and **Dark plate** suit lists whose logos are mostly one or the other.  For bigger logos in the guide, set **Settings > Guide > Guide row size** to **Biggest**.

**A logo of your own.**  For a channel no project has a logo for, give it one yourself: in the web editor, **⋯ > Logo…** on the channel, or in the phone app, long press the channel > **Logo…**.  Paste a link to a picture, or choose a picture from your computer or phone (it's made small, at most 240 by 135, and kept with your channel edits and backups).  **Use the provider's** goes back to the playlist's own.  Your own logo wins over the playlist's, the guide's and the library's.

---

← [The set-up tour](The-set-up-tour)  ·  [Home](Home)  ·  [The remote](The-remote) →
