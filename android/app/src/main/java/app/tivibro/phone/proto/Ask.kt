/* What TiviBro on the TV answers to the phone's questions (POST /v1/ask, see app/js/phone.js): the
   guide a page of channels at a time, one channel's schedule, Movies and Shows (categories, titles,
   details with seasons and episodes).  Plain JVM code, read from the TV's JSON. */
package app.tivibro.phone.proto

import app.tivibro.phone.tr

import org.json.JSONArray
import org.json.JSONObject

private inline fun <T> JSONArray?.list(f: (JSONObject) -> T?): List<T> = if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it)?.let(f) }

/** A programme in the guide.  [reminder] when a reminder is set for it on the TV. */
/** A programme in the guide.  [reminder] when a reminder is set for it on the TV.  [kind], as the TV's guide
 *  colours it: m movie, s sports, n news, c kids, d documentary ('' unknown); [isNew] a new episode; [ep] "S2 E5".
 *  An older TV sends none of these, and [desc] only in a schedule. */
data class Programme(val title: String, val start: Long, val end: Long, val desc: String = "", val reminder: Boolean = false, val movie: ProgMovie? = null,
                     val kind: String = "", val isNew: Boolean = false, val ep: String = "",
                     /** On the TV's USB drive: "rec" recording now, "sched" set to record, "" neither (or an older TiviBro). */
                     val rec: String = "",
                     /** The episode's own title (TMDB's, once the TV knows the season), "" when not known. */
                     val epTitle: String = "") {
    fun on(now: Long) = start <= now && end > now
    companion object {
        fun from(j: JSONObject) = j.optString("t").takeIf { it.isNotBlank() }?.let {
            Programme(it, j.optLong("s"), j.optLong("e"), j.optString("d", ""), j.optInt("r") == 1,
                j.optJSONObject("m")?.let { m -> ProgMovie(m.optString("i"), m.optString("y"), m.optString("g"), m.optString("r"), m.optString("k") == "s", m.optString("n"), m.optString("ct")) },
                j.optString("c", ""), j.optInt("nw") == 1, j.optString("ep", ""), j.optString("rec", ""), j.optString("et", ""))
        }
    }
}

/** Everything the TV knows about one programme (ask "prog"), for the phone's details sheet. */
data class ProgTmdb(val series: Boolean, val poster: String, val backdrop: String, val plot: String, val year: String, val genre: String, val rating: String,
                    val runtime: String, val network: String, val epTitle: String, val epPlot: String, val epStill: String, val tvdb: Boolean = false) {
    val facts get() = listOf(if (series) tr("Series") else tr("Movie"), year, runtime, network, genre, if (rating.isNotBlank()) "★ $rating" else "").filter { it.isNotBlank() }.joinToString("  ·  ")
}
data class Showing(val key: String, val channel: String, val start: Long, val end: Long)
data class ProgDetail(val prog: Programme, val key: String, val channel: String, val catchupDays: Int, val fromStart: Boolean, val tmdb: ProgTmdb?,
                      val more: List<Showing>, val descPending: Boolean,
                      /** The TV's recording of it (with [Programme.rec]), to stop or cancel. */
                      val recId: String = "") {
    companion object {
        fun from(j: JSONObject): ProgDetail? {
            val p = Programme.from(j) ?: return null
            val t = j.optJSONObject("tm")?.let { m ->
                val e = m.optJSONObject("ep")
                ProgTmdb(m.optString("k") == "s", m.optString("poster"), m.optString("backdrop"), m.optString("plot"), m.optString("year"), m.optString("genre"),
                    m.optString("rating"), m.optString("runtime"), m.optString("network"), e?.optString("t").orEmpty(), e?.optString("plot").orEmpty(), e?.optString("still").orEmpty(), m.optInt("tvdb") == 1)
            }
            return ProgDetail(p, j.optString("k"), j.optString("ch"), j.optInt("arch"), j.optInt("cu") == 1, t,
                j.optJSONArray("more").list { Showing(it.optString("k"), it.optString("ch"), it.optLong("s"), it.optLong("e")) }, j.optInt("dp") == 1, j.optString("recId", ""))
        }
    }
}

/** A guide programme the TV found to be a movie (TMDB, with its token): poster, year, genres, rating. */
/** TMDB's facts for a guide programme: a movie, or a TV show ([series], with its [network]). */
data class ProgMovie(val poster: String, val year: String, val genre: String, val rating: String, val series: Boolean = false, val network: String = "",
                     /** The age rating (PG-13, TV-Y7), "" when not known. */
                     val cert: String = "") {
    val facts get() = (if (series) listOf(tr("Series"), if (year.isNotBlank()) "since $year" else "", network, genre, if (rating.isNotBlank()) "★ $rating" else "")
        else listOf(tr("Movie"), year, genre, if (rating.isNotBlank()) "★ $rating" else "")).filter { it.isNotBlank() }.joinToString("  ·  ")
}

/** Movies on now: one movie, and the channels showing it ([OnNowChan]). */
data class OnNowChan(val key: String, val name: String, val logo: String, val start: Long, val end: Long, val reminder: Boolean)
data class OnNowMovie(val id: String, val title: String, val year: String, val genre: String, val runtime: String, val rating: String, val plot: String,
                      val poster: String, val backdrop: String, val logo: String, val live: Boolean, val chans: List<OnNowChan>) {
    val first get() = chans.first()
    val facts get() = listOf(year, runtime, genre, if (rating.isNotBlank()) "★ $rating" else "").filter { it.isNotBlank() }.joinToString("  ·  ")
}
/** A genre shelf: its name and its movies, each as "id|on" or "id|soon" (the TV picks them, Movies.genres). */
data class OnNowGenre(val title: String, val ids: List<String>)
data class OnNow(val off: Boolean, val msg: String, val on: List<OnNowMovie>, val soon: List<OnNowMovie>, val looking: Boolean, val genres: List<OnNowGenre> = emptyList()) {
    /** The genre shelves with their movies (an older TV sends none). */
    fun genreShelves(): List<Pair<String, List<OnNowMovie>>> {
        val by = (on.map { it.id + "|on" to it } + soon.map { it.id + "|soon" to it }).toMap()
        return genres.map { g -> g.title to g.ids.mapNotNull { by[it] } }.filter { it.second.isNotEmpty() }
    }
    companion object {
        private fun movie(j: JSONObject) = OnNowMovie(j.optString("id"), j.optString("title"), j.optString("year"), j.optString("genre"), j.optString("runtime"), j.optString("rating"),
            j.optString("plot"), j.optString("poster"), j.optString("backdrop"), j.optString("logo"), j.optInt("live") == 1,
            j.optJSONArray("chans").list { OnNowChan(it.optString("k"), it.optString("n"), it.optString("logo"), it.optLong("s"), it.optLong("e"), it.optInt("r") == 1) }).takeIf { it.chans.isNotEmpty() }
        fun from(j: JSONObject) = OnNow(j.optBoolean("off"), j.optString("msg"), j.optJSONArray("on").list { movie(it) }, j.optJSONArray("soon").list { movie(it) }, j.optInt("looking") == 1,
            j.optJSONArray("genres").list { g -> OnNowGenre(g.optString("t"), g.optJSONArray("ids")?.let { a -> (0 until a.length()).map { a.optString(it) } }.orEmpty()) })
    }
}

/** One channel's row in the guide: what is on at the time asked for, and the two after.  [progs] is null while the TV is still loading its guide.
 *  [dead]: the channel's last tries on the TV failed (issue #37). */
data class GuideRow(val key: String, val progs: List<Programme>?, val catchup: Boolean, val dead: Boolean = false,
                    /** The channel's picture: HD, FHD or 4K ("" when its name doesn't say). */
                    val quality: String = "")

data class GuidePage(val total: Int, val offset: Int, val rows: List<GuideRow>, val pending: Int) {
    companion object {
        fun from(j: JSONObject) = GuidePage(j.optInt("total"), j.optInt("offset"),
            j.optJSONArray("rows").list { r -> GuideRow(r.getString("k"), r.optJSONArray("p")?.let { a -> a.list { Programme.from(it) } }, r.optInt("a") == 1, r.optInt("dead") == 1, r.optString("q", "")) },
            j.optInt("pending"))
    }
}

/** A channel's programmes from as far back as catch-up goes to a week ahead. */
data class Schedule(val key: String, val progs: List<Programme>, val catchupDays: Int, val pending: Boolean, val descPending: Boolean) {
    companion object {
        /** Programmes with no time of their own are left out, and only the first of any at the same start is
         *  kept: the schedule lists them by start, and two at once crashed the app (a guide with CNN's
         *  "Special Program" and "Election Day in America" both at 9:00). */
        fun from(j: JSONObject) = Schedule(j.optString("k"), clean(j.optJSONArray("progs").list { Programme.from(it) }), j.optInt("arch"), j.optBoolean("pending"), j.optBoolean("descPending"))
        fun clean(progs: List<Programme>): List<Programme> = progs.filter { it.end > it.start }.distinctBy { it.start }
    }
}

/** One channel as the TV has it, for the phone's long press (ask "chan"): its name, whether you renamed or
    hid it, its provider group, and your own groups with whether it is in each. */
data class ChanGroup(val id: String, val name: String, val has: Boolean)
data class ChanTeam(val id: String, val name: String, val on: Boolean)
/** A channel as the TV has it now, for its long-press sheet: [logo] as the TV shows it, [ownLogo] when it is one of your own. */
data class ChanEdit(val key: String, val name: String, val provider: String, val renamed: Boolean, val hidden: Boolean, val group: String, val groups: List<ChanGroup>, val msg: String, val team: ChanTeam? = null, val logo: String = "", val ownLogo: Boolean = false) {
    companion object {
        fun from(j: JSONObject) = ChanEdit(j.optString("k"), j.optString("name"), j.optString("provider"), j.optBoolean("renamed"), j.optBoolean("hidden"), j.optString("group"),
            j.optJSONArray("groups").list { ChanGroup(it.optString("id"), it.optString("name"), it.optInt("has") == 1) }, j.optString("msg"),
            j.optJSONObject("team")?.let { ChanTeam(it.optString("id"), it.optString("name"), it.optInt("on") == 1) },
            j.optString("logo"), j.optInt("ownLogo") == 1)
    }
}

/** Show or hide channels in one group: every channel, hidden ones too ([on] false), [guide] when it has guide data. */
data class VisRow(val key: String, val name: String, val number: String, val logo: String, val on: Boolean, val guide: Boolean)
/** [loading]: the TV is still loading the guide (public fill-in included), so "no guide" isn't settled yet. */
data class VisList(val group: String, val title: String, val rows: List<VisRow>, val loading: Boolean = false) {
    companion object {
        fun from(j: JSONObject) = VisList(j.optString("group"), j.optString("title"),
            j.optJSONArray("rows").list { VisRow(it.optString("k"), it.optString("n"), it.optString("num"), it.optString("logo"), it.optInt("on") == 1, it.optInt("g") == 1) }, j.optInt("loading") == 1)
    }
}

/* ---------- Movies and Shows ---------- */

data class VodCat(val id: String, val name: String, val count: Int, val locked: Boolean)

/** A movie or a show in a list.  [progress] is how far a movie was watched, in percent (0 when not started). */
data class VodItem(val id: String, val name: String, val cover: String, val rating: String, val year: String, val progress: Int) {
    companion object {
        fun from(j: JSONObject) = VodItem(j.opt("id")?.toString() ?: "", j.optString("n"), j.optString("c"), j.optString("r"), j.optString("y"), j.optInt("p"))
    }
}

data class VodPage(val total: Int, val offset: Int, val items: List<VodItem>, val locked: Boolean) {
    companion object {
        fun from(j: JSONObject) = VodPage(j.optInt("total"), j.optInt("offset"), j.optJSONArray("items").list { VodItem.from(it) }, j.optBoolean("locked"))
    }
}

data class Episode(val id: String, val number: Int, val title: String, val duration: String, val plot: String, val pos: Int, val len: Int) {
    val progress get() = if (len > 0) (100 * pos / len).coerceIn(0, 100) else 0
}
data class Season(val number: Int, val episodes: List<Episode>)

/** A movie's or a show's details.  [pos] and [len] (seconds) say where a movie was stopped. */
data class VodInfo(
    val id: String, val name: String, val cover: String, val plot: String, val genre: String, val cast: String, val year: String,
    val duration: String, val rating: String, val media: String, val pos: Int, val len: Int, val seasons: List<Season>,
    /** The details came from TheTVDB (they're credited under them). */
    val tvdb: Boolean = false,
) {
    companion object {
        fun from(j: JSONObject) = VodInfo(
            j.opt("id")?.toString() ?: "", j.optString("n"), j.optString("c"), j.optString("plot"), j.optString("genre"), j.optString("cast"), j.optString("year"),
            j.optString("dur"), j.optString("r"), j.optString("media"), j.optInt("pos"), j.optInt("len"),
            j.optJSONArray("seasons").list { s ->
                Season(s.optInt("s"), s.optJSONArray("eps").list { e ->
                    Episode(e.opt("id")?.toString() ?: "", e.optInt("e"), e.optString("t"), e.optString("dur"), e.optString("plot"), e.optInt("pos"), e.optInt("len"))
                })
            },
            j.optInt("tvdb") == 1,
        )
    }
}

/* Sports (sports.js on the TV, phone.js 'sports'): the rows of the TV's Sports screen, and one game's page.
   [SportGame.tbd]: ESPN has only the day, not the time yet (shown as "Time TBD").
   A team whose scores are hidden on the TV comes without its score ([SportGame.hidden]). */
/** A team in a game.  [eid]: ESPN's own id for it (from TiviBro 224; the Sports widget reads ESPN with it).  [text]: a
    score written out, as cricket's are ("245/6 (42.3 ov)"; [score] is then null). */
data class SportTeam(val id: String, val name: String, val full: String, val abbr: String, val logo: String, val color: String, val rec: String,
                     val rank: Int, val score: Int?, val mine: Boolean, val eid: String = "", val text: String = "") {
    /** The score as shown: written out, else the number, else nothing. */
    val shown: String? get() = text.ifBlank { null } ?: score?.toString()
    companion object {
        fun from(j: JSONObject) = SportTeam(j.optString("id"), j.optString("name"), j.optString("full"), j.optString("abbr"), j.optString("logo"),
            j.optString("color"), j.optString("rec"), j.optInt("rank"), if (j.isNull("score") || !j.has("score")) null else j.optInt("score"), j.optInt("mine") == 1,
            j.optString("eid"), j.optString("txt"))
    }
}
data class SportChan(val key: String, val name: String, val logo: String, val what: String)
data class SportLine(val abbr: String, val home: Boolean, val score: String, val periods: List<String>)
data class SportLeader(val what: String, val who: String, val value: String)
data class SportLeaders(val abbr: String, val list: List<SportLeader>)
data class SportStandRow(val team: String, val rec: String, val extraKey: String, val extraValue: String, val logo: String = "")
data class SportStandings(val name: String, val rows: List<SportStandRow>)
data class SportSummary(val lines: List<SportLine>, val leaders: List<SportLeaders>, val standings: List<SportStandings>, val venue: String) {
    companion object {
        fun from(j: JSONObject?): SportSummary? = j?.let { s ->
            SportSummary(
                s.optJSONArray("lines").list { l -> SportLine(l.optString("abbr"), l.optBoolean("home"), l.opt("score")?.toString().orEmpty(),
                    l.optJSONArray("periods")?.let { a -> (0 until a.length()).map { a.opt(it)?.toString().orEmpty() } }.orEmpty()) },
                s.optJSONArray("leaders").list { t -> SportLeaders(t.optString("abbr"), t.optJSONArray("list").list { x -> SportLeader(x.optString("what"), x.optString("who"), x.optString("value")) }) },
                s.optJSONArray("standings").list { g -> SportStandings(g.optString("name"), g.optJSONArray("rows").list { r ->
                    val e = r.optJSONObject("extra"); SportStandRow(r.optString("team"), r.optString("rec"), e?.optString("k").orEmpty(), e?.optString("v").orEmpty(), r.optString("logo")) }) },
                s.optString("venue"))
        }
    }
}
data class SportGame(val id: String, val league: String, val start: Long, val state: String, val detail: String, val hidden: Boolean, val name: String,
                     val teams: List<SportTeam>, val nets: List<String>, val venue: String, val note: String, val chans: List<SportChan>, val reminder: Boolean,
                     val sum: SportSummary? = null, val lg: String = "", val tbd: Boolean = false) {
    val live get() = state == "in"
    val mine get() = teams.any { it.mine }
    /** "Lions at Packers", as the guide says it. */
    val title get() = if (teams.size == 2) tr("{x} at {y}", "x" to teams[0].name, "y" to teams[1].name) else name
    companion object {
        fun from(j: JSONObject) = SportGame(j.optString("id"), j.optString("league"), j.optLong("s"), j.optString("state"), j.optString("detail"), j.optInt("hidden") == 1,
            j.optString("name"), j.optJSONArray("teams").list { SportTeam.from(it) },
            j.optJSONArray("nets")?.let { a -> (0 until a.length()).map { a.optString(it) } }.orEmpty(), j.optString("venue"), j.optString("note"),
            j.optJSONArray("chans").list { c -> SportChan(c.optString("k"), c.optString("n"), c.optString("logo"), c.optString("what")) }, j.optInt("r") == 1,
            SportSummary.from(j.optJSONObject("sum")), j.optString("lg"), j.optInt("tbd") == 1)
    }
}
data class SportRow(val id: String, val title: String, val sub: String, val games: List<SportGame>)
data class SportsList(val off: Boolean, val msg: String, val rows: List<SportRow>, val leagues: List<String>) {
    companion object {
        fun from(j: JSONObject) = SportsList(j.optBoolean("off"), j.optString("msg"),
            j.optJSONArray("rows").list { r -> SportRow(r.optString("id"), r.optString("t"), r.optString("sub"), r.optJSONArray("games").list { SportGame.from(it) }) },
            j.optJSONArray("leagues")?.let { a -> (0 until a.length()).map { a.optString(it) } }.orEmpty())
    }
}

/** The phone's Search (ask "find"): channels by name with what's on them, programmes on now and to come, and the
 *  provider's movies and shows.  A programme carries its channel's key, name, number and logo. */
data class FindChan(val key: String, val name: String, val number: String, val logo: String, val quality: String, val now: String, val start: Long, val end: Long)
data class FindProg(val key: String, val channel: String, val number: String, val logo: String, val prog: Programme)
data class FindResult(val q: String, val chans: List<FindChan>, val now: List<FindProg>, val later: List<FindProg>, val movies: List<VodItem>, val shows: List<VodItem>) {
    val count get() = chans.size + now.size + later.size + movies.size + shows.size
    companion object {
        private fun prog(j: JSONObject) = Programme.from(j)?.let { FindProg(j.optString("k"), j.optString("n"), j.optString("num"), j.optString("logo"), it) }
        fun from(j: JSONObject) = FindResult(j.optString("q"),
            j.optJSONArray("chans").list { FindChan(it.optString("k"), it.optString("n"), it.optString("num"), it.optString("logo"), it.optString("q"), it.optString("t"), it.optLong("s"), it.optLong("e")) },
            j.optJSONArray("now").list { prog(it) }, j.optJSONArray("later").list { prog(it) },
            j.optJSONArray("movies").list { VodItem.from(it) }, j.optJSONArray("shows").list { VodItem.from(it) })
    }
}
