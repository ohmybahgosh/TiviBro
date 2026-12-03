/* The Remote's quick buttons: what the TV's quick panel has (dialogue boost, audio track, subtitles, audio sync,
   rewind, record, Multiview, sleep timer and more), each showing its value now, so a change is one tap away
   without a menu over the picture.  Buttons with choices open a sheet here (QuickSheets.kt); the others act at once.
   Under the remote, three tiles open the TV's Guide, On now and Sports, with what's next, the movies on now and a
   followed team's game.  Which buttons show, and their order, is kept per TV on this phone (QuickPrefs).
   The TV answers ask "quick" (app/js/phone.js, views.js quickPhone); an older TiviBro doesn't, and then none show. */
package app.tivibro.phone.ui

import android.content.Context
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AspectRatio
import androidx.compose.material.icons.rounded.AvTimer
import androidx.compose.material.icons.rounded.Bedtime
import androidx.compose.material.icons.rounded.ClosedCaption
import androidx.compose.material.icons.rounded.DateRange
import androidx.compose.material.icons.rounded.FiberManualRecord
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.GridView
import androidx.compose.material.icons.rounded.HighQuality
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Layers
import androidx.compose.material.icons.rounded.Movie
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Replay
import androidx.compose.material.icons.rounded.SkipPrevious
import androidx.compose.material.icons.rounded.SportsFootball
import androidx.compose.material.icons.rounded.SportsScore
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.Subtitles
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.tivibro.phone.proto.NowState
import app.tivibro.phone.proto.TbException
import app.tivibro.phone.tr
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject

/** One quick button as the TV has it now: its id (views.js QUICK_IDS), name and value in this phone's language, and lit. */
data class QuickItem(val id: String, val label: String, val v: String, val on: Boolean)

/** A tile under the remote: its line and the small line under it, from the TV. */
data class QuickTile(val t: String, val sub: String)

/** What the TV said: its buttons that apply now, the tiles' lines, and a sheet's choices when one was asked for. */
data class QuickNow(val none: Boolean, val items: List<QuickItem>, val guide: QuickTile?, val onnow: QuickTile?, val sports: QuickTile?, val detail: JSONObject?) {
    companion object {
        fun from(j: JSONObject): QuickNow {
            val a = j.optJSONArray("items")
            val items = (0 until (a?.length() ?: 0)).map { i -> a!!.getJSONObject(i).let { QuickItem(it.optString("id"), it.optString("label"), it.optString("v"), it.optBoolean("on")) } }
            val go = j.optJSONObject("go")
            fun tile(k: String) = go?.optJSONObject(k)?.let { QuickTile(it.optString("t"), it.optString("sub")) }
            return QuickNow(j.optBoolean("none"), items, tile("guide"), tile("onnow"), tile("sports"), j.optJSONObject("detail"))
        }
    }
}

/** Each button's look: its icon and colour, and its name for the edit list (the TV names the ones it sends). */
private class QuickLook(val icon: ImageVector, val tint: Color, val name: String)

private val LOOKS = linkedMapOf(
    "dialog" to QuickLook(Icons.Rounded.GraphicEq, Color(0xFF5B8CFF), "Dialogue boost"),
    "audio" to QuickLook(Icons.Rounded.MusicNote, Color(0xFF3DDC97), "Audio track"),
    "subs" to QuickLook(Icons.Rounded.Subtitles, Color(0xFFC9D1E3), "Subtitles"),
    "sync" to QuickLook(Icons.Rounded.AvTimer, Color(0xFFA78BFA), "Audio sync"),
    "pause" to QuickLook(Icons.Rounded.Replay, Color(0xFFF5A524), "Rewind"),
    "rec" to QuickLook(Icons.Rounded.FiberManualRecord, Color(0xFFFF6B6B), "Record"),
    "multi" to QuickLook(Icons.Rounded.GridView, Color(0xFF5B8CFF), "Multiview"),
    "sleep" to QuickLook(Icons.Rounded.Bedtime, Color(0xFFF5C842), "Sleep timer"),
    "cc" to QuickLook(Icons.Rounded.ClosedCaption, Color(0xFFC9D1E3), "Closed captions"),
    "picture" to QuickLook(Icons.Rounded.AspectRatio, Color(0xFF33E1FF), "Aspect"),
    "quality" to QuickLook(Icons.Rounded.HighQuality, Color(0xFF33E1FF), "Video quality"),
    "fav" to QuickLook(Icons.Rounded.Star, Color(0xFFF5C842), "Favorite"),
    "start" to QuickLook(Icons.Rounded.SkipPrevious, Color(0xFFF5A524), "From start"),
    "versions" to QuickLook(Icons.Rounded.Layers, Color(0xFFC9D1E3), "Other versions"),
    "scores" to QuickLook(Icons.Rounded.SportsScore, Color(0xFFFF7A59), "Scores"),
    "info" to QuickLook(Icons.Rounded.Info, Color(0xFFC9D1E3), "Stream info"),
    "reconnect" to QuickLook(Icons.Rounded.Refresh, Color(0xFFC9D1E3), "Reconnect"),
)

/** The buttons that open a sheet of choices here; the rest act on the TV at once (subs opens SubsSheet). */
internal val QUICK_SHEETS = setOf("dialog", "audio", "sync", "pause", "sleep", "picture", "quality")

/** Which quick buttons show on a TV's Remote, in order: kept on this phone, one list per TV. */
object QuickPrefs {
    /** Shown out of the box: the first eight that apply to what plays (captions and aspect fill in when a channel
     *  has one audio track or no subtitles). */
    val DEFAULT = listOf("dialog", "audio", "subs", "sync", "pause", "rec", "multi", "sleep", "cc", "picture")
    /** Every button, in the order the edit list offers the ones not chosen. */
    val ALL: List<String> get() = LOOKS.keys.toList()
    /** At most this many show at once (two rows of four). */
    const val SHOWN = 8

    private fun prefs(ctx: Context) = ctx.getSharedPreferences("app", Context.MODE_PRIVATE)
    fun load(ctx: Context, tv: String): List<String> =
        prefs(ctx).getString("quick.$tv", null)?.split(',')?.filter { it in LOOKS } ?: DEFAULT
    fun save(ctx: Context, tv: String, ids: List<String>) { prefs(ctx).edit().putString("quick.$tv", ids.filter { it in LOOKS }.joinToString(",")).apply() }
    fun reset(ctx: Context, tv: String) { prefs(ctx).edit().remove("quick.$tv").apply() }
    /** A button's name when the TV hasn't sent it (the edit list). */
    fun name(id: String): String = tr(LOOKS[id]?.name ?: id)
}

/**
 * Asks the TV about its quick buttons while the Remote shows (every 4 seconds, and again 1.5 seconds after a
 * press, as some changes take a moment: a new audio track, the sound moved).  Never opens TiviBro to answer.
 */
class QuickLink(private val model: AppModel, private val id: String) {
    var now by mutableStateOf<QuickNow?>(null); private set
    /** False once the TV says it doesn't know "quick" (an older TiviBro): then the buttons stay away. */
    var known by mutableStateOf(true); private set

    /** Asks once (with [args]: a press first; [open]: TiviBro opened on the TV to answer) and keeps the answer.  Returns it, or null when the TV didn't answer. */
    suspend fun ask(args: JSONObject = JSONObject(), open: Boolean = false): QuickNow? = try {
        QuickNow.from(model.ask(id, "quick", args, timeoutMs = 10_000, tries = if (open) 3 else 1, noOpen = !open)).also { now = it; known = true }
    } catch (e: TbException) {
        if ((e.message ?: "").contains("unknown question", true)) known = false
        if (args.length() > 0) model.say(e.message ?: tr("The TV didn't answer."))
        null
    } catch (e: Exception) {
        if (args.length() > 0) model.say(tr("The TV didn't answer.  Is it on, and on the same network?"))
        null
    }
}

/**
 * The two rows of quick buttons, with a Quick heading and Edit.  [open] TiviBro is on the TV's screen; [onSubs] opens
 * the subtitle sheet; [onSheet] a button's sheet; [onEdit] the edit list.
 */
@Composable
fun QuickGrid(link: QuickLink, tv: String, open: Boolean, playKey: String, onSubs: () -> Unit, onSheet: (QuickItem) -> Unit, onEdit: () -> Unit, editRev: Int) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var again by remember { mutableStateOf<Job?>(null) }
    // While the Remote shows and TiviBro is open: ask now, then every 4 seconds; a new channel or title asks at once.
    LaunchedEffect(open, playKey) { if (open) while (true) { link.ask(); delay(4_000) } }
    val chosen = remember(tv, editRev) { QuickPrefs.load(ctx, tv) }
    val n = link.now
    if (!link.known || !open || n == null || n.none) return
    val have = n.items.associateBy { it.id }
    val shown = chosen.mapNotNull { have[it] }.take(QuickPrefs.SHOWN)
    if (shown.isEmpty()) return
    // A tap: a sheet, the subtitle sheet, or the TV acts at once (then a second look shortly after).
    val tap: (QuickItem) -> Unit = { q ->
        when {
            q.id == "subs" -> onSubs()
            q.id in QUICK_SHEETS -> onSheet(q)
            q.id == "rec" && q.on -> onSheet(q)
            else -> scope.launch {
                link.ask(JSONObject().put("id", q.id).put("run", true))
                again?.cancel(); again = scope.launch { delay(1_500); link.ask() }
            }
        }
    }
    Column(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth().padding(start = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(tr("Quick").uppercase(), color = Muted, fontWeight = FontWeight.ExtraBold, fontSize = 11.sp, letterSpacing = 0.6.sp, modifier = Modifier.weight(1f))
            TextButton(onClick = onEdit) { Text(tr("Edit"), color = Accent, fontSize = 13.sp, fontWeight = FontWeight.SemiBold) }
        }
        // Two wide columns (design canvas, Remote D): the whole name and its state fit, nothing cut to a first word.
        shown.chunked(2).forEach { row ->
            Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { q -> QuickTileButton(q, Modifier.weight(1f)) { tap(q) } }
                repeat(2 - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

/** One quick button: its icon on a square, its whole name and its value beside it, lit (blue ring) when it's doing
    something now. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun QuickTileButton(q: QuickItem, modifier: Modifier, onClick: () -> Unit) {
    val look = LOOKS[q.id]
    val haptic = LocalHapticFeedback.current
    val shape = RoundedCornerShape(16.dp)
    Row(
        modifier.height(58.dp).clip(shape).background(if (q.on) LIT else Panel).border(1.5.dp, if (q.on) Accent else Panel, shape)
            .combinedClickable(onClickLabel = q.label, onClick = { haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove); onClick() })
            .padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Box(Modifier.size(34.dp).clip(RoundedCornerShape(10.dp)).background(if (q.on) Color(0xFF24366B) else Color(0xFF1D2540)), contentAlignment = Alignment.Center) {
            if (look != null) Icon(look.icon, null, tint = look.tint, modifier = Modifier.size(20.dp))
        }
        Column(Modifier.weight(1f)) {
            Text(q.label, fontSize = 14.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1, overflow = TextOverflow.Ellipsis, color = TextHi)
            if (q.v.isNotBlank()) Text(q.v, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis, color = if (q.on) Color(0xFF9FB6FF) else Muted)
        }
    }
}

/** The background of a lit button. */
internal val LIT = Color(0xFF16244A)


/**
 * The three tiles under the remote: Guide (what's next), On now (the movies on now) and Sports (a followed team's
 * game), each opening that screen on the TV (TiviBro opened first when it's closed); held, it opens the phone's own
 * tab instead.  On now and Sports only when the TV has them; [onOld] opens the Guide on an older TiviBro.
 */
@Composable
fun QuickGo(link: QuickLink, state: NowState?, onTab: (String) -> Unit, onOld: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    val n = link.now?.takeIf { state?.open == true }
    if (state == null) return
    val tiles = listOfNotNull(
        Triple("guide", "Guide", n?.guide),
        Triple("onnow", "On now", n?.onnow).takeIf { state.onnow },
        Triple("sports", "Sports", n?.sports).takeIf { state.sports },
    )
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        tiles.forEach { (go, tab, t) ->
            GoTile(go, tr(tab), t, Modifier.weight(1f), onLong = { onTab(tab) }) {
                // An older TiviBro: its Guide through the remote's action, the others on this phone.
                if (!link.known) { if (go == "guide") onOld("guide") else onTab(tab) }
                else scope.launch { link.ask(JSONObject().put("go", go), open = true) }
            }
        }
    }
}

/** One tile under the remote: an icon and the screen's name, then what the TV says is there. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun GoTile(go: String, name: String, t: QuickTile?, modifier: Modifier, onLong: () -> Unit, onClick: () -> Unit) {
    val haptic = LocalHapticFeedback.current
    val (icon, tint) = when (go) { "onnow" -> Icons.Rounded.Movie to Color(0xFFF5A524); "sports" -> Icons.Rounded.SportsFootball to Color(0xFFFF7A59); else -> Icons.Rounded.DateRange to Accent }
    Column(
        modifier.height(76.dp).clip(RoundedCornerShape(16.dp)).background(Panel)
            .combinedClickable(onClickLabel = name, onClick = { haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove); onClick() },
                onLongClick = { haptic.performHapticFeedback(HapticFeedbackType.LongPress); onLong() })
            .padding(horizontal = 12.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, null, tint = tint, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text(name, fontSize = 13.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        val line = t?.t?.takeIf { it.isNotBlank() } ?: when (go) { "onnow" -> tr("Movies on now"); "sports" -> tr("Your teams"); else -> tr("Open on the TV") }
        Text(line, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFFC9D1E3), maxLines = 1, overflow = TextOverflow.Ellipsis)
        t?.sub?.takeIf { it.isNotBlank() }?.let { Text(it, fontSize = 10.sp, color = Muted, maxLines = 1, overflow = TextOverflow.Ellipsis) }
    }
}

/** The small heading over a group of rows in the sheets and the edit list. */
@Composable
internal fun QuickHead(text: String) {
    Text(text.uppercase(), color = Muted, fontWeight = FontWeight.ExtraBold, fontSize = 11.sp, letterSpacing = 0.6.sp, modifier = Modifier.padding(20.dp, 14.dp, 20.dp, 6.dp))
}

/** A button's icon for the sheets' headings. */
@Composable
internal fun QuickIcon(id: String, size: Int = 22) {
    LOOKS[id]?.let { Icon(it.icon, null, tint = it.tint, modifier = Modifier.size(size.dp)) }
}

/** The style for a sheet's small grey line. */
@Composable
internal fun quickSmall() = MaterialTheme.typography.bodySmall
