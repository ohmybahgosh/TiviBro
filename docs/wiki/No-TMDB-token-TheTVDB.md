<!-- Generated from docs/USER-GUIDE.md by scripts/wiki/build.js.  Edit the guide, not this page. -->

*On the TV*

Without a TMDB token, movies and shows still get their posters, details, trailers and skip times, from TheTVDB through TiviBro's own service.  There's nothing to set up: no token, no account.

**Where details come from** (Settings > Movies and shows), like Plex's agents, for movies and for shows on their own: **TMDB, else TheTVDB** (the default: TMDB with your token, TheTVDB without one), **TheTVDB** (always, token or not) or **TMDB only**.  Change one and the guide and My media move to it on their own; a title the new source doesn't have keeps what it had.

- **The guide:** series details, each episode's title and summary, and **Movies on now**.
- **Movies and Shows:** what your provider leaves out of a show, and trailers.  A movie or show your provider sends no poster for, or a broken one, gets TheTVDB's when it has the title (only titles on screen are looked up, and each answer is kept on the TV for 30 days).
- **My media:** your movies and shows matched on their own (**Fetch details**, **Find movie details**, **Find show**), with their seasons and episodes.
- **Up next:** the show's logo art and the next episode's picture and summary.
- **Skip intro and credits:** TheIntroDB and IntroDB find the times by TheTVDB's and IMDb's ids, so they work without a token too.

Only titles (and a year, your language and the channel's country) leave the TV; TiviBro's service holds TheTVDB's key, so there's none on the TV.  TheTVDB has no ratings, so those are left out.  With the default, a TMDB token, when you add one, comes first: what was matched on TheTVDB moves to TMDB on its own (by the TMDB link TheTVDB gave, else by name).  TMDB-only extras stay with the token: the Trending and Popular shelves, and episode orders (TMDB's episode groups).  Metadata provided by [TheTVDB](https://thetvdb.com).

---

← [TV series in the guide](TV-series-in-the-guide)  ·  [Home](Home)  ·  [My media](My-media) →
