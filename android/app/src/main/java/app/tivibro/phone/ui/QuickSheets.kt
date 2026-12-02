/* The quick buttons' sheets (QuickButtons.kt): dialogue boost, audio track, audio sync, rewind, sleep timer, aspect
   and video quality, each with the same choices as the TV's own menu and the one on now ticked; stopping a
   recording, after asking; and the edit list that picks which buttons show on this TV's Remote, in what order.
   A choice goes to the TV at once (ask "quick" with set) and the sheet shows what the TV says after it. */
package app.tivibro.phone.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.FastForward
import androidx.compose.material.icons.rounded.FastRewind
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.tivibro.phone.tr
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

/**
 * A quick button's sheet.  Asks the TV for its choices when it opens, sends a choice at once and shows the
 * answer.  [onOther] switches to another button's sheet (Dialogue boost's Audio track and Audio sync).
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QuickSheet(link: QuickLink, item: QuickItem, onOther: (String) -> Unit, onDismiss: () -> Unit) {
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scope = rememberCoroutineScope()
    var d by remember { mutableStateOf<JSONObject?>(null) }
    var busy by remember { mutableStateOf(false) }
    // Asks the TV (set: a choice first) for this sheet's choices; a second look shortly after for slow changes.
    fun send(set: JSONObject? = null, close: Boolean = false) {
        busy = true
        scope.launch {
            val a = JSONObject().put("detail", item.id)
            if (set != null) a.put("id", item.id).put("set", set)
            link.ask(a)?.detail?.let { d = it }
            busy = false
            if (close) onDismiss() else if (set != null) { delay(1_200); link.ask(JSONObject().put("detail", item.id))?.detail?.let { d = it } }
        }
    }
    LaunchedEffect(item.id) { send() }
    if (item.id == "rec") { StopRecording(link, onDismiss); return }

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheet, containerColor = Panel) {
        Column(Modifier.padding(bottom = 24.dp).verticalScroll(rememberScrollState())) {
            Row(Modifier.padding(20.dp, 0.dp, 20.dp, 10.dp), verticalAlignment = Alignment.CenterVertically) {
                QuickIcon(item.id)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(item.label, fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.titleMedium)
                    Text(tr("Changes on the TV as you tap"), color = Muted, style = quickSmall())
                }
                if (busy) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = Accent)
            }
            val x = d
            if (x == null) Text(tr("Asking the TV…"), color = Muted, style = quickSmall(), modifier = Modifier.padding(20.dp, 4.dp))
            else when (item.id) {
                "dialog" -> DialogChoices(x, send = { send(it) }, hasAudio = link.now?.items?.any { it.id == "audio" } == true, onOther = onOther)
                "audio" -> ListChoices(x.optJSONArray("tracks"), "i") { send(JSONObject().put("i", it), close = true) }
                "sync" -> SyncChoices(x) { send(JSONObject().put("ms", it)) }
                "sleep" -> SleepChoices(x) { send(JSONObject().put("min", it), close = true) }
                "pause" -> RewindChoices(x) { send(JSONObject().put("op", it)) }
                "picture" -> ListChoices(x.optJSONArray("list"), "k") { send(JSONObject().put("k", it), close = true) }
                "quality" -> QualityChoices(x) { send(JSONObject().put("q", it), close = true) }
            }
        }
    }
}

/** Dialogue boost: Off, Low or High side by side, then Night mode and Even out the volume, then the other sound sheets. */
@Composable
private fun DialogChoices(d: JSONObject, send: (JSONObject) -> Unit, hasAudio: Boolean, onOther: (String) -> Unit) {
    val lvl = d.optString("level", "off")
    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf(Triple("off", "Off", "as sent"), Triple("low", "Low", "a little clearer"), Triple("high", "High", "voices well forward")).forEach { (k, name, sub) ->
            Segment(tr(name), tr(sub), lvl == k, Modifier.weight(1f)) { send(JSONObject().put("level", k)) }
        }
    }
    Spacer(Modifier.height(6.dp))
    SwitchRow(tr("Night mode"), tr("loud scenes down, quiet talk up"), d.optBoolean("night")) { send(JSONObject().put("night", it)) }
    SwitchRow(tr("Even out the volume"), tr("loud adverts down, quiet scenes up"), d.optBoolean("even")) { send(JSONObject().put("even", it)) }
    Row(Modifier.fillMaxWidth().padding(16.dp, 12.dp, 16.dp, 0.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (hasAudio) OutlinedButton(onClick = { onOther("audio") }, modifier = Modifier.weight(1f)) { Text(tr("Audio track")) }
        OutlinedButton(onClick = { onOther("sync") }, modifier = Modifier.weight(1f)) { Text(tr("Audio sync")) }
    }
}

/** One of side-by-side choices: its name and a small line, lit when it's on. */
@Composable
private fun Segment(name: String, sub: String, on: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val shape = RoundedCornerShape(16.dp)
    Column(
        modifier.height(64.dp).clip(shape).background(if (on) LIT else Panel2).border(1.5.dp, if (on) Accent else Panel2, shape).clickable(onClick = onClick).padding(horizontal = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Text(name, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp, maxLines = 1)
        Text(sub, color = Muted, fontSize = 11.sp, maxLines = 1, textAlign = TextAlign.Center)
    }
}

/** A setting with a switch: its name and what it does. */
@Composable
private fun SwitchRow(name: String, sub: String, on: Boolean, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().clickable { onChange(!on) }.padding(20.dp, 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(name, fontWeight = FontWeight.SemiBold)
            Text(sub, color = Muted, style = quickSmall())
        }
        Switch(on, onChange, colors = SwitchDefaults.colors(checkedTrackColor = Accent))
    }
}

/** A list with one ticked (audio tracks, aspects): [key] is the field the TV wants back for the one picked. */
@Composable
private fun ListChoices(list: JSONArray?, key: String, pick: (Any) -> Unit) {
    if (list == null || list.length() == 0) { Text(tr("Nothing to choose from here."), color = Muted, style = quickSmall(), modifier = Modifier.padding(20.dp, 4.dp)); return }
    (0 until list.length()).map { list.getJSONObject(it) }.forEach { o -> Pick(o.optString("label"), o.optBoolean("on")) { pick(o.get(key)) } }
}

/** Video quality: Automatic, then each the stream has. */
@Composable
private fun QualityChoices(d: JSONObject, pick: (Int) -> Unit) {
    Pick(tr("Automatic"), d.optBoolean("auto"), tr("adapts to your connection")) { pick(-1) }
    val l = d.optJSONArray("list") ?: JSONArray()
    (0 until l.length()).map { l.getJSONObject(it) }.forEach { o -> Pick(o.optString("label"), o.optBoolean("on")) { pick(o.optInt("q")) } }
}

/** One row of a list: a tick when it's on. */
@Composable
private fun Pick(label: String, on: Boolean, sub: String? = null, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(20.dp, 12.dp), verticalAlignment = Alignment.CenterVertically) {
        if (on) Icon(Icons.Rounded.Check, null, tint = Accent, modifier = Modifier.size(22.dp)) else Spacer(Modifier.size(22.dp))
        Spacer(Modifier.width(16.dp))
        Column {
            Text(label, fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal)
            if (sub != null) Text(sub, color = Muted, style = quickSmall())
        }
    }
}

/**
 * Audio sync: the sound later or earlier in steps of 20 and 100 ms, and back to 0.  Shown here at once; sent to the
 * TV when the taps stop (the stream starts again with it, so not on every tap).
 */
@Composable
private fun SyncChoices(d: JSONObject, send: (Int) -> Unit) {
    val scope = rememberCoroutineScope()
    var ms by remember { mutableIntStateOf(d.optInt("ms")) }
    var job by remember { mutableStateOf<Job?>(null) }
    fun move(v: Int) { ms = v.coerceIn(-2000, 2000); job?.cancel(); job = scope.launch { delay(700); send(ms) } }
    Text(syncWords(ms), fontWeight = FontWeight.ExtraBold, fontSize = 20.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(16.dp, 8.dp))
    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf(-100, -20, 20, 100).forEach { step ->
            Segment((if (step > 0) "+" else "−") + kotlin.math.abs(step), tr(if (step > 0) "later" else "earlier"), false, Modifier.weight(1f)) { move(ms + step) }
        }
    }
    Text(tr("Hear the words before the lips move?  Make the sound later.  Lips move first?  Make it earlier."), color = Muted, style = quickSmall(), modifier = Modifier.padding(20.dp, 12.dp, 20.dp, 4.dp))
    if (ms != 0) TextButton(onClick = { move(0) }, modifier = Modifier.padding(horizontal = 8.dp)) { Text(tr("Back to 0"), color = Accent) }
}

/** "Sound 120 ms later", as the TV's panel says it. */
private fun syncWords(ms: Int): String = when {
    ms == 0 -> tr("Sound and picture as they come")
    ms > 0 -> tr("Sound {n} ms later", "n" to ms)
    else -> tr("Sound {n} ms earlier", "n" to -ms)
}

/** Sleep timer: when playback stops now, then 15 minutes to 2 hours, or Off. */
@Composable
private fun SleepChoices(d: JSONObject, pick: (Int) -> Unit) {
    val at = d.optLong("at")
    if (at > 0) Text(tr("Playback stops at {x}", "x" to java.text.DateFormat.getTimeInstance(java.text.DateFormat.SHORT).format(java.util.Date(at))),
        fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(20.dp, 0.dp, 20.dp, 10.dp))
    val mins = listOf(15, 30, 45, 60, 90, 120)
    mins.chunked(3).forEach { row ->
        Row(Modifier.fillMaxWidth().padding(16.dp, 0.dp, 16.dp, 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            row.forEach { m -> Segment(sleepName(m), "", false, Modifier.weight(1f)) { pick(m) } }
        }
    }
    if (at > 0) Pick(tr("Off"), false) { pick(0) }
}

/** A sleep timer's length in words: "15 min", "1 hour", "1½ hours". */
private fun sleepName(m: Int): String = when (m) { 60 -> tr("1 hour"); 90 -> tr("1½ hours"); 120 -> tr("2 hours"); else -> tr("{n} min", "n" to m) }

/** Rewind: back and forward by the skip, pause or play, back to live and from the start, with how far behind live it is. */
@Composable
private fun RewindChoices(d: JSONObject, op: (String) -> Unit) {
    val behind = d.optInt("behind")
    val skip = d.optInt("skip", 30)
    val where = when {
        d.optBoolean("catchup") -> tr("Watching catch-up")
        d.optBoolean("paused") -> tr("Paused")
        behind > 0 -> tr("{x} behind live", "x" to "%d:%02d".format(behind / 60, behind % 60))
        else -> tr("Live")
    }
    Text(where, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(16.dp, 4.dp, 16.dp, 12.dp))
    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        BigButton(Icons.Rounded.FastRewind, tr("{n} s back", "n" to skip), d.optBoolean("back"), Modifier.weight(1f)) { op("back") }
        BigButton(if (d.optBoolean("paused")) Icons.Rounded.PlayArrow else Icons.Rounded.Pause, if (d.optBoolean("paused")) tr("Play") else tr("Pause"), d.optBoolean("pause") || d.optBoolean("paused"), Modifier.weight(1f)) { op("play") }
        BigButton(Icons.Rounded.FastForward, tr("{n} s ahead", "n" to skip), behind > 0 || d.optBoolean("catchup"), Modifier.weight(1f)) { op("fwd") }
    }
    Spacer(Modifier.height(8.dp))
    if (behind > 0 || d.optBoolean("catchup") || d.optBoolean("paused")) Pick(tr("Back to live"), false) { op("live") }
    if (d.optBoolean("start")) Pick(tr("Watch from the start"), false, tr("catch-up")) { op("start") }
    if (!d.optBoolean("back")) Text(tr("This channel keeps nothing to go back to.  Turn on the rewind buffer in Settings > Playback, or pause it with a USB drive in the TV."),
        color = Muted, style = quickSmall(), modifier = Modifier.padding(20.dp, 8.dp))
}

/** A big round-cornered button with an icon over its name, dimmed when the TV can't do it now. */
@Composable
private fun BigButton(icon: ImageVector, label: String, can: Boolean, modifier: Modifier, onClick: () -> Unit) {
    Column(
        modifier.height(76.dp).clip(RoundedCornerShape(18.dp)).background(Panel2).clickable(enabled = can, onClick = onClick),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Icon(icon, label, tint = if (can) TextHi else Muted.copy(alpha = 0.5f), modifier = Modifier.size(28.dp))
        Text(label, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = if (can) TextHi else Muted.copy(alpha = 0.5f), maxLines = 1)
    }
}

/** A recording going on: stop it?  Asked first, as stopping can't be undone. */
@Composable
private fun StopRecording(link: QuickLink, onDismiss: () -> Unit) {
    val scope = rememberCoroutineScope()
    AlertDialog(
        onDismissRequest = onDismiss, containerColor = Panel,
        title = { Text(tr("Stop recording?")) },
        text = { Text(tr("What's recorded so far is kept.")) },
        confirmButton = { TextButton(onClick = { scope.launch { link.ask(JSONObject().put("id", "rec").put("run", true)); onDismiss() } }) { Text(tr("Stop recording"), color = Bad) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(tr("Cancel")) } },
    )
}

/**
 * Which quick buttons show on this TV's Remote, and in what order: the ones chosen, with arrows to move them and
 * a minus to take one off, then the others with a plus.  Eight show at once, the first that apply to what plays.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QuickEdit(tv: String, tvName: String, onDone: () -> Unit) {
    val ctx = LocalContext.current
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val chosen = remember { mutableStateListOf<String>().apply { addAll(QuickPrefs.load(ctx, tv)) } }
    fun keep() { QuickPrefs.save(ctx, tv, chosen.toList()) }
    ModalBottomSheet(onDismissRequest = { keep(); onDone() }, sheetState = sheet, containerColor = Panel) {
        Column(Modifier.padding(bottom = 24.dp).verticalScroll(rememberScrollState())) {
            Row(Modifier.padding(20.dp, 0.dp, 8.dp, 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(tr("Quick buttons"), fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                TextButton(onClick = { QuickPrefs.reset(ctx, tv); chosen.clear(); chosen.addAll(QuickPrefs.DEFAULT) }) { Text(tr("Reset to default"), color = Accent) }
            }
            Text(tr("The first eight that apply to what's playing show on the Remote, in this order.  Only on {x}.", "x" to tvName), color = Muted, style = quickSmall(), modifier = Modifier.padding(horizontal = 20.dp))
            QuickHead(tr("On the Remote"))
            chosen.toList().forEachIndexed { i, id ->
                EditRow(id, first = i == 0, last = i == chosen.size - 1,
                    onUp = { chosen.removeAt(i); chosen.add(i - 1, id); keep() },
                    onDown = { chosen.removeAt(i); chosen.add(i + 1, id); keep() },
                    onToggle = { chosen.remove(id); keep() }, added = true)
                if (i < chosen.size - 1) HorizontalDivider(color = Panel2, modifier = Modifier.padding(start = 20.dp))
            }
            val rest = QuickPrefs.ALL.filter { it !in chosen }
            if (rest.isNotEmpty()) {
                QuickHead(tr("More"))
                rest.forEach { id -> EditRow(id, first = true, last = true, onUp = {}, onDown = {}, onToggle = { chosen.add(id); keep() }, added = false) }
            }
        }
    }
}

/** One button in the edit list: its icon and name, arrows to move it (chosen ones), and a minus or a plus. */
@Composable
private fun EditRow(id: String, first: Boolean, last: Boolean, onUp: () -> Unit, onDown: () -> Unit, onToggle: () -> Unit, added: Boolean) {
    Row(Modifier.fillMaxWidth().height(52.dp).padding(start = 20.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        QuickIcon(id, 20)
        Spacer(Modifier.width(14.dp))
        Text(QuickPrefs.name(id), fontWeight = FontWeight.SemiBold, color = if (added) TextHi else Muted, modifier = Modifier.weight(1f))
        if (added) {
            IconButton(onClick = onUp, enabled = !first) { Icon(Icons.Rounded.KeyboardArrowUp, tr("Move up"), tint = if (first) Panel2 else TextHi) }
            IconButton(onClick = onDown, enabled = !last) { Icon(Icons.Rounded.KeyboardArrowDown, tr("Move down"), tint = if (last) Panel2 else TextHi) }
        }
        IconButton(onClick = onToggle) {
            Icon(if (added) Icons.Rounded.Remove else Icons.Rounded.Add, if (added) tr("Take off the Remote") else tr("Add to the Remote"), tint = if (added) Bad else Good)
        }
    }
}
