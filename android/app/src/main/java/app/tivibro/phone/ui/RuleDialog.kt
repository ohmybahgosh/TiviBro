/* A recording rule from the phone, as on the TV (app/js/recrules.js; the TV keeps and sweeps it):
     Record every episode (a programme's sheet): its channel or any, every showing or new ones only, keep the last few.
     Custom recording (a channel's sheet): a date or chosen days, a start, a length and a name.  No days is one
     recording at that time; days make it repeat.
   Opened on a rule from the Recordings screen, it changes the rule, or stops it (what it recorded stays). */
package app.tivibro.phone.ui

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.tivibro.phone.proto.RecList
import app.tivibro.phone.proto.RecRule
import app.tivibro.phone.proto.TbException
import app.tivibro.phone.tr
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.text.DateFormat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/** The days in the order a week reads here (Monday first), 0 Sunday to 6 Saturday as the TV counts them. */
internal val WEEK = listOf(1, 2, 3, 4, 5, 6, 0)

/** The next start on the clock's next five minutes, a minute from now at least. */
internal fun nextFive(now: Long = System.currentTimeMillis()): Long {
    val c = Calendar.getInstance().apply { timeInMillis = now + 60_000L; set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0) }
    c.set(Calendar.MINUTE, (c.get(Calendar.MINUTE) + 4) / 5 * 5)
    return c.timeInMillis
}

/* The dialog.  [kind] "series" or "time"; [key] the channel; [title0] the show (series) or the channel's name (time);
   [rule] the rule being changed, or null for a new one.  [onDone] gets the TV's answer (null: closed). */
@Composable
fun RuleDialog(model: AppModel, tvId: String, kind: String, key: String, title0: String, channel: String, rule: RecRule?, onDone: (RecList?) -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val series = kind == "series"
    var any by remember { mutableStateOf(rule?.any ?: false) }
    var newOnly by remember { mutableStateOf(rule?.newOnly ?: true) }
    var keep by remember { mutableStateOf(rule?.keep ?: 0) }
    var start by remember { mutableLongStateOf(rule?.start?.takeIf { it > 0 } ?: nextFive()) }
    var dur by remember { mutableLongStateOf(rule?.dur?.takeIf { it > 0 } ?: 3_600_000L) }
    var days by remember { mutableStateOf(rule?.days?.toSet() ?: emptySet()) }
    var title by remember { mutableStateOf(rule?.title?.ifBlank { null } ?: title0) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    // Sends the rule (or the stop) and hands the TV's answer back.
    fun send(stop: Boolean) {
        busy = true; error = null
        scope.launch {
            try {
                val l = if (stop) model.recordingRule(tvId, stopId = rule?.id.orEmpty()) else model.recordingRule(tvId, JSONObject().apply {
                    if (rule != null) put("id", rule.id)
                    put("kind", kind); put("k", key); put("title", title.trim()); put("keep", keep)
                    if (series) { put("any", any); put("nw", newOnly) } else { put("start", start); put("dur", dur); put("days", JSONArray(days.sorted())) }
                })
                if (l.msg.isNotBlank()) model.say(l.msg)
                onDone(l)
            } catch (e: TbException) {
                val m = e.message ?: tr("The TV said no")
                error = if (m.contains("unknown", true)) tr("Update TiviBro on the TV to set recording rules from here.") else m
            } catch (e: Exception) { error = tr("The TV didn't answer.") }
            busy = false
        }
    }

    AlertDialog(
        onDismissRequest = { if (!busy) onDone(null) }, containerColor = Panel,
        title = { Text(if (series) (if (rule != null) tr("Change series recording") else tr("Record every episode")) else if (rule != null) tr("Change recording") else tr("Custom recording")) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(if (series) title else channel, fontWeight = FontWeight.SemiBold)
                if (series) {
                    SwitchRow(tr("Any channel"), if (any) tr("Wherever the guide shows it") else channel, any) { any = it }
                    SwitchRow(tr("New ones only"), tr("Leave out repeats and episodes recorded before"), newOnly) { newOnly = it }
                } else {
                    Text(tr("Repeat"), color = Muted, style = MaterialTheme.typography.labelMedium)
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        WEEK.forEach { d ->
                            FilterChip(selected = d in days, onClick = { days = if (d in days) days - d else days + d },
                                label = { Text(SimpleDateFormat("EEEEE", Locale.getDefault()).format(Date(dayOf(d)))) }, modifier = Modifier.weight(1f))
                        }
                    }
                    Text(if (days.isEmpty()) tr("Once") else daysLine(days), color = Muted, style = MaterialTheme.typography.bodySmall)
                    if (days.isEmpty()) PickRow(tr("Date"), DateFormat.getDateInstance(DateFormat.MEDIUM).format(Date(start))) {
                        val c = Calendar.getInstance().apply { timeInMillis = start }
                        DatePickerDialog(ctx, { _, y, m, d -> start = Calendar.getInstance().apply { timeInMillis = start; set(y, m, d) }.timeInMillis },
                            c.get(Calendar.YEAR), c.get(Calendar.MONTH), c.get(Calendar.DAY_OF_MONTH)).show()
                    }
                    PickRow(tr("Starts at"), DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(start))) {
                        val c = Calendar.getInstance().apply { timeInMillis = start }
                        TimePickerDialog(ctx, { _, h, mi -> start = Calendar.getInstance().apply { timeInMillis = start; set(Calendar.HOUR_OF_DAY, h); set(Calendar.MINUTE, mi) }.timeInMillis },
                            c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE), android.text.format.DateFormat.is24HourFormat(ctx)).show()
                    }
                    StepRow(tr("Length"), recLength((dur / 1000).toInt()), { dur = (dur - 300_000L).coerceAtLeast(300_000L) }, { dur = (dur + 300_000L).coerceAtMost(12 * 3_600_000L) })
                    OutlinedTextField(title, { title = it.take(200) }, label = { Text(tr("Name")) }, singleLine = true, modifier = Modifier.fillMaxWidth())
                }
                if (series || days.isNotEmpty()) StepRow(tr("Keep"), if (keep == 0) tr("all of them") else tr("the last {n}", "n" to keep), { keep = (keep - 1).coerceAtLeast(0) }, { keep = (keep + 1).coerceAtMost(50) })
                rule?.let { u ->
                    if (u.scheduled > 0 || u.left > 0) Text(listOf(tr("{n} scheduled", "n" to u.scheduled), if (u.left > 0) tr("{n} left out: more at once than your provider allows", "n" to u.left) else "").filter { it.isNotBlank() }.joinToString("  ·  "),
                        color = if (u.left > 0) Bad else Muted, style = MaterialTheme.typography.bodySmall)
                    TextButton(onClick = { send(true) }, enabled = !busy) { Text(tr("Stop the rule"), color = Bad) }
                }
                error?.let { Text(it, color = Bad, style = MaterialTheme.typography.bodySmall) }
            }
        },
        confirmButton = {
            TextButton(onClick = { send(false) }, enabled = !busy && (series || title.isNotBlank())) {
                if (busy) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp, color = Accent)
                else Text(if (rule != null) tr("Save changes") else tr("Record"))
            }
        },
        dismissButton = { TextButton(onClick = { onDone(null) }, enabled = !busy) { Text(tr("Cancel")) } },
    )
}

/** A day of the week as a date (for its name in the phone's language): 0 Sunday to 6 Saturday. */
private fun dayOf(d: Int): Long = Calendar.getInstance().apply { set(Calendar.DAY_OF_WEEK, d + 1) }.timeInMillis

/** "Every day", "Monday to Friday", "Saturday and Sunday" or the days' short names. */
internal fun daysLine(days: Set<Int>): String = when (days.sorted()) {
    listOf(0, 1, 2, 3, 4, 5, 6) -> tr("Every day")
    listOf(1, 2, 3, 4, 5) -> tr("Monday to Friday")
    listOf(0, 6) -> tr("Saturday and Sunday")
    else -> WEEK.filter { it in days }.joinToString(", ") { SimpleDateFormat("EEE", Locale.getDefault()).format(Date(dayOf(it))) }
}

@Composable
private fun SwitchRow(label: String, sub: String, on: Boolean, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().clickable { onChange(!on) }.padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(label, color = TextHi)
            Text(sub, color = Muted, style = MaterialTheme.typography.bodySmall)
        }
        Switch(on, onChange)
    }
}

@Composable
private fun PickRow(label: String, value: String, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, color = TextHi, modifier = Modifier.weight(1f))
        Text(value, color = Accent, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun StepRow(label: String, value: String, less: () -> Unit, more: () -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(label, color = TextHi, modifier = Modifier.weight(1f))
        IconButton(onClick = less) { Icon(Icons.Rounded.Remove, tr("Less")) }
        Text(value, color = Accent, fontWeight = FontWeight.SemiBold)
        IconButton(onClick = more) { Icon(Icons.Rounded.Add, tr("More")) }
    }
}
