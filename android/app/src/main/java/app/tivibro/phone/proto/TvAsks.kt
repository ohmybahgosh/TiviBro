/* What a few of TiviBro's answers hold, for the phone's own screens: a question the TV would have shown on
   its own screen (a box to type in, a menu, an "are you sure"), now asked on the phone instead (the
   Settings tab); the reminders still to come (the Reminders screen); and the restore points kept on the
   TV (Backups and restore points).  See app/js/phone.js and app/js/settings.js on the TV. */
package app.tivibro.phone.proto

import app.tivibro.phone.tr

import org.json.JSONObject

/** A question from the TV.  [kind] is prompt, menu or confirm. */
data class TvDialog(
    val id: String, val kind: String, val title: String,
    val value: String = "", val hint: String = "", val secret: Boolean = false, val ok: String = "",
    val items: List<Item> = emptyList(),
) {
    data class Item(val label: String, val sub: String, val current: Boolean)

    /** What the answer carries besides op, sec and path. */
    fun answer(value: String) = JSONObject().put("dialog", id).put("value", value)
    fun choose(index: Int) = JSONObject().put("dialog", id).put("choice", index)
    fun yes() = JSONObject().put("dialog", id)
    fun cancel() = JSONObject().put("dialog", id).put("cancel", true)

    companion object {
        val KINDS = setOf("prompt", "menu", "confirm")

        /** The question in a reply, or null when there is none (or one this app doesn't know). */
        fun from(reply: JSONObject?): TvDialog? {
            val d = reply?.optJSONObject("dialog") ?: return null
            val id = d.optString("id").takeIf { it.isNotBlank() } ?: return null
            val kind = d.optString("kind")
            if (kind !in KINDS) return null
            val items = d.optJSONArray("items")?.let { a ->
                (0 until a.length()).mapNotNull { a.optJSONObject(it) }.map { Item(it.str("label"), it.str("sub"), it.optBoolean("current")) }
            }.orEmpty()
            return TvDialog(id, kind, d.str("title"), d.str("value"), d.str("hint"), d.optBoolean("secret"), d.str("ok"), items)
        }
    }
}

/** One reminder: channel [k] at [start] ([live] once it has started).  [watch] is the watchlist word or
    team that set it ("" when set by hand). */
data class Reminder(
    val k: String, val channel: String, val logo: String, val start: Long, val end: Long, val title: String,
    val watch: String, val live: Boolean,
) {
    /** "From your watchlist: X", "From My teams" (a team you follow: the TV sends its id, not its name),
        or "" when it was set by hand. */
    val from: String get() = when {
        watch.isBlank() -> ""
        watch.startsWith("team:") -> tr("From My teams")
        else -> tr("From your watchlist: {x}", "x" to watch)
    }

    companion object {
        fun list(j: JSONObject): List<Reminder> {
            val a = j.optJSONArray("items") ?: return emptyList()
            return (0 until a.length()).mapNotNull { a.optJSONObject(it) }.mapNotNull { r ->
                val k = r.str("k").takeIf { it.isNotBlank() } ?: return@mapNotNull null
                Reminder(k, r.str("ch"), r.str("logo"), r.optLong("s"), r.optLong("e"), r.str("t"), r.str("w"), r.optInt("live") == 1 || r.optBoolean("live"))
            }.sortedBy { it.start }
        }
    }
}

/** A restore point on the TV: a copy of its channel edits and names, made by hand ([named]) or by itself. */
data class RestorePoint(val id: String, val name: String, val at: Long, val kind: String) {
    val auto: Boolean get() = kind == "auto"

    companion object {
        fun list(j: JSONObject): List<RestorePoint> {
            val a = j.optJSONArray("items") ?: return emptyList()
            return (0 until a.length()).mapNotNull { a.optJSONObject(it) }.mapNotNull { s ->
                val id = s.str("id").takeIf { it.isNotBlank() } ?: return@mapNotNull null
                RestorePoint(id, s.str("name"), s.optLong("at"), s.str("kind"))
            }.sortedByDescending { it.at }
        }
    }
}

/** A string field, with JSON null and a missing field both as "". */
private fun JSONObject.str(k: String): String = if (isNull(k)) "" else optString(k)

/** The editor's address from the TV (…/#t=TOKEN), opened on one of its pages ([page], an editor page id
    such as "gc" or "history").  Anything else leaves the address as it is (the editor's first page). */
fun editorPageUrl(url: String, page: String): String =
    if (Regex("^\\w{1,30}$").matches(page) && Regex("#t=[0-9a-f]{48}$").containsMatchIn(url)) "$url/$page" else url

/** A recording on the TV's USB drive (ask "recordings").  [status]: recording, scheduled, done, failed, missed or
    cancelled.  [pos] is where it was left on the TV (seconds), [watched] past the TV's watched mark. */
data class Recording(
    val id: String, val title: String, val channel: String, val key: String, val status: String,
    val start: Long, val end: Long, val startedAt: Long, val bytes: Long, val dur: Int,
    val error: String, val ep: String, val desc: String, val logo: String, val poster: String,
    val pos: Int, val watched: Boolean,
    /** Convert to MP4 offered (the TV says it can be); conv: "running 40", "mp4", "mkv", "error: ..." or ""; folder on the drive. */
    val canConvert: Boolean = false, val conv: String = "", val folder: String = "",
    /** The recording rule that scheduled it ("" when set by hand). */
    val rule: String = "",
) {
    val converting get() = conv.startsWith("running")
    val recording get() = status == "recording"
    val scheduled get() = status == "scheduled"
    val done get() = status == "done"
    /** When it started recording, or when it is due to. */
    val at get() = if (startedAt > 0) startedAt else start
}

/** The TV's USB drive: [freeMB] and [totalMB] are -1 when not known yet; [low] when it's nearly full. */
data class RecDrive(val name: String, val freeMB: Long, val totalMB: Long, val low: Boolean)

/** What the Recordings screen gets back for every request: a line to show, the drive (null: none in the TV), the list,
 *  and whether the TV is an Android box (it records to its own storage, so the screen speaks of the box). */
data class RecList(val msg: String, val drive: RecDrive?, val items: List<Recording>, val box: Boolean = false, val rules: List<RecRule> = emptyList()) {
    companion object {
        fun from(j: JSONObject): RecList {
            val d = j.optJSONObject("drive")?.let { RecDrive(it.str("name"), it.optLong("freeMB", -1), it.optLong("totalMB", -1), it.optBoolean("low")) }
            val a = j.optJSONArray("items")
            val items = if (a == null) emptyList() else (0 until a.length()).mapNotNull { a.optJSONObject(it) }.mapNotNull { r ->
                val id = r.str("id").takeIf { it.isNotBlank() } ?: return@mapNotNull null
                Recording(id, r.str("t"), r.str("ch"), r.str("k"), r.str("st"), r.optLong("s"), r.optLong("e"), r.optLong("at"), r.optLong("b"), r.optInt("dur"),
                    r.str("err"), r.str("ep"), r.str("d"), r.str("logo"), r.str("poster"), r.optInt("pos"), r.optInt("w") == 1,
                    r.optInt("cv") == 1, r.str("conv"), r.str("folder"), r.str("rule"))
            }
            val ra = j.optJSONArray("rules")
            val rules = if (ra == null) emptyList() else (0 until ra.length()).mapNotNull { ra.optJSONObject(it) }.mapNotNull { u ->
                val id = u.str("id").takeIf { it.isNotBlank() } ?: return@mapNotNull null
                val da = u.optJSONArray("days")
                RecRule(id, u.str("kind"), u.str("t"), u.str("k"), u.str("ch"), u.optInt("any") == 1, u.optInt("nw") == 1, u.optInt("keep"),
                    u.optLong("s"), u.optLong("dur"), if (da == null) emptyList() else (0 until da.length()).map { da.optInt(it) }, u.str("say"), u.optInt("n"), u.optInt("left"))
            }
            return RecList(j.str("msg"), d, items, j.optInt("box") == 1, rules)
        }
    }
}

/** A recording rule on the TV (app/js/recrules.js): a series ([kind] "series": [title] on channel [key] or [any], [newOnly])
 *  or a time ([kind] "time": [start]'s time of day for [dur] ms on [days], 0 Sunday to 6 Saturday).  [keep]: only the
 *  last that many (0 all).  [say]: the TV's own line for it; [scheduled] now, and [left] out over the provider's limit. */
data class RecRule(
    val id: String, val kind: String, val title: String, val key: String, val channel: String,
    val any: Boolean, val newOnly: Boolean, val keep: Int, val start: Long, val dur: Long, val days: List<Int>,
    val say: String, val scheduled: Int, val left: Int,
) {
    val series get() = kind == "series"
}
