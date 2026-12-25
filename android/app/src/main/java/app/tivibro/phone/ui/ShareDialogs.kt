/* Your set-up shared between the TVs and boxes paired with this phone (the TV's app/js/share.js, ask "share"): the
   phone asks one device and gives what it got to the others it picks.
     CopyPlaylistDialog     a playlist with its login, groups, favorites, names and clean-up rules, to other devices
     RemoveElsewhereDialog  the same playlist deleted from the other devices that have it
     CopySettingsDialog     parts of Settings (Appearance, Playback...) to other devices
     GuideAddDialog         a guide source, on this device and others
   Changing a login on every device is in AddPlaylistDialog (PlaylistDialog, editing).  Each device answers by itself;
   the result says which did what (shareResult). */
package app.tivibro.phone.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.tivibro.phone.tr
import kotlinx.coroutines.launch
import org.json.JSONObject

/** Ticks for devices: each by name, with "Off or not reachable" under one the phone can't reach now. */
@Composable
internal fun DevicePicks(list: List<TvUi>, picked: Set<String>, enabled: Boolean, onChange: (Set<String>) -> Unit) {
    list.forEach { u ->
        val on = u.tv.id in picked
        Row(Modifier.fillMaxWidth().clickable(enabled = enabled) { onChange(if (on) picked - u.tv.id else picked + u.tv.id) }, verticalAlignment = Alignment.CenterVertically) {
            Checkbox(checked = on, onCheckedChange = { onChange(if (it) picked + u.tv.id else picked - u.tv.id) }, enabled = enabled)
            Column {
                Text(u.tv.name)
                if (u.power != Power.ON) Text(tr("Off or not reachable"), color = Muted, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

/** What each device did, one line each: "Bedroom TV: added", "Kitchen box: didn't answer". */
internal fun shareResult(lines: List<Pair<String, String>>): String = lines.joinToString("\n") { (who, what) -> "$who: $what" }

/** A short reason for a device that failed: its own message, else that it didn't answer. */
internal fun why(e: Exception): String = (e as? app.tivibro.phone.proto.TbException)?.message?.ifBlank { null } ?: tr("didn't answer")

/* The frame the dialogs share: a title, what's in it, the progress line while it works, the result when it's done, and
   the buttons (Done once there's a result). */
@Composable
private fun ShareFrame(title: String, busy: Boolean, busyText: String, result: String?, go: String, canGo: Boolean, danger: Boolean = false, onGo: () -> Unit, onDone: () -> Unit, body: @Composable () -> Unit) {
    AlertDialog(
        onDismissRequest = { if (!busy) onDone() }, containerColor = Panel,
        title = { Text(title) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                if (result == null) body() else Text(result)
                if (busy) Row(Modifier.fillMaxWidth().padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = Accent)
                    Spacer(Modifier.size(10.dp))
                    Text(busyText, style = MaterialTheme.typography.bodySmall)
                }
            }
        },
        confirmButton = {
            if (result != null) TextButton(onClick = onDone) { Text(tr("Done")) }
            else TextButton(enabled = !busy && canGo, onClick = onGo) { Text(go, color = if (danger && !busy && canGo) Bad else androidx.compose.ui.graphics.Color.Unspecified) }
        },
        dismissButton = { if (result == null) TextButton(enabled = !busy, onClick = onDone) { Text(tr("Cancel")) } },
    )
}

/** This device's playlist [plId] copied to the devices picked, with everything done to it (share.js export, import). */
@Composable
fun CopyPlaylistDialog(model: AppModel, id: String, plId: String, onDone: (Boolean) -> Unit) {
    val scope = rememberCoroutineScope()
    val others = remember(id) { model.tvs.value.filter { it.tv.id != id } }
    var picked by remember { mutableStateOf(others.filter { it.power == Power.ON }.map { it.tv.id }.toSet()) }
    var replace by remember { mutableStateOf(true) }
    var use by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var result by remember { mutableStateOf<String?>(null) }
    ShareFrame(tr("Copy to another TV or box"), busy, tr("Copying…"), result, tr("Copy"), picked.isNotEmpty(), onGo = {
        busy = true
        scope.launch {
            val lines = mutableListOf<Pair<String, String>>()
            try {
                val e = model.share(id, JSONObject().put("op", "export").put("id", plId))
                others.filter { it.tv.id in picked }.forEach { u ->
                    try {
                        val a = JSONObject().put("op", "import").put("playlist", e.optJSONObject("playlist")).put("replace", replace).put("use", use)
                        e.optJSONObject("edits")?.let { a.put("edits", it) }
                        if (e.optString("gz").isNotBlank()) a.put("gz", e.optString("gz"))
                        val r = model.share(u.tv.id, a)
                        lines += u.tv.name to r.optString("msg").ifBlank { tr("added") }
                    } catch (x: Exception) { lines += u.tv.name to why(x) }
                }
                result = shareResult(lines)
            } catch (x: Exception) { result = why(x) }
            busy = false
        }
    }, onDone = { onDone(false) }) {
        if (others.isEmpty()) { Text(tr("Pair another TV or box with this phone first."), color = Muted); return@ShareFrame }
        Text(tr("Its login, groups, favorites, hidden channels, names, clean-up rules and guide matches.  Each TV or box restarts TiviBro with it."), color = Muted, style = MaterialTheme.typography.bodySmall)
        Spacer(Modifier.size(8.dp))
        DevicePicks(others, picked, !busy) { picked = it }
        Row(Modifier.fillMaxWidth().clickable(enabled = !busy) { replace = !replace }, verticalAlignment = Alignment.CenterVertically) {
            Checkbox(replace, { replace = it }, enabled = !busy); Text(tr("Where it's there already, set it up the same as here"))
        }
        Row(Modifier.fillMaxWidth().clickable(enabled = !busy) { use = !use }, verticalAlignment = Alignment.CenterVertically) {
            Checkbox(use, { use = it }, enabled = !busy); Text(tr("Make it the first playlist there"))
        }
    }
}

/** The playlist [plId] deleted from the other devices that have it (found by its key: share.js list, remove). */
@Composable
fun RemoveElsewhereDialog(model: AppModel, id: String, plId: String, onDone: (Boolean) -> Unit) {
    val scope = rememberCoroutineScope()
    var key by remember { mutableStateOf("") }
    var found by remember { mutableStateOf<List<TvUi>?>(null) }
    var picked by remember { mutableStateOf<Set<String>>(emptySet()) }
    var busy by remember { mutableStateOf(false) }
    var result by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(id, plId) {
        try {
            key = model.sharedPlaylists(id).firstOrNull { it.id == plId }?.key.orEmpty()
            val f = if (key.isBlank()) emptyList() else model.devicesWith(key, id)
            found = f; picked = f.map { it.tv.id }.toSet()
        } catch (e: Exception) { found = emptyList(); result = why(e) }
    }
    ShareFrame(tr("Delete from other TVs and boxes"), busy || found == null, if (found == null) tr("Looking for it on your other TVs and boxes…") else tr("Deleting…"), result,
        tr("Delete"), picked.isNotEmpty(), danger = true, onGo = {
            busy = true
            scope.launch {
                val lines = mutableListOf<Pair<String, String>>()
                found.orEmpty().filter { it.tv.id in picked }.forEach { u ->
                    try { lines += u.tv.name to model.share(u.tv.id, JSONObject().put("op", "remove").put("match", key)).optString("msg").ifBlank { tr("deleted") } }
                    catch (x: Exception) { lines += u.tv.name to why(x) }
                }
                result = shareResult(lines); busy = false
            }
        }, onDone = { onDone(false) }) {
        val f = found ?: return@ShareFrame
        if (f.isEmpty()) { Text(tr("None of your other TVs and boxes has this playlist."), color = Muted); return@ShareFrame }
        Text(tr("Deleted there with its groups, favorites and names.  This TV keeps it."), color = Muted, style = MaterialTheme.typography.bodySmall)
        Spacer(Modifier.size(8.dp))
        DevicePicks(f, picked, !busy) { picked = it }
    }
}

/** The parts of Settings share.js can copy (PARTS), with their names. */
private fun partNames() = listOf("look" to tr("Appearance"), "playback" to tr("Playback"), "audio" to tr("Audio and subtitles"), "guide" to tr("Guide"), "vod" to tr("Movies and shows"),
    "notices" to tr("Notifications and reminders"), "parental" to tr("Parental controls"), "remote" to tr("Remote and buttons"), "language" to tr("Language"))

/** Parts of this device's Settings copied to the devices picked (share.js settings-out, settings-in). */
@Composable
fun CopySettingsDialog(model: AppModel, id: String, onDone: (Boolean) -> Unit) {
    val scope = rememberCoroutineScope()
    val others = remember(id) { model.tvs.value.filter { it.tv.id != id } }
    var picked by remember { mutableStateOf(others.filter { it.power == Power.ON }.map { it.tv.id }.toSet()) }
    var parts by remember { mutableStateOf(setOf("look", "playback", "audio", "guide")) }
    var busy by remember { mutableStateOf(false) }
    var result by remember { mutableStateOf<String?>(null) }
    ShareFrame(tr("Copy settings to another TV or box"), busy, tr("Copying…"), result, tr("Copy"), picked.isNotEmpty() && parts.isNotEmpty(), onGo = {
        busy = true
        scope.launch {
            val lines = mutableListOf<Pair<String, String>>()
            try {
                val out = model.share(id, JSONObject().put("op", "settings-out").put("parts", org.json.JSONArray(parts.toList())), 30_000)
                others.filter { it.tv.id in picked }.forEach { u ->
                    try {
                        val r = model.share(u.tv.id, JSONObject().put("op", "settings-in").put("platform", out.optString("platform")).put("parts", out.optJSONObject("parts") ?: JSONObject()), 30_000)
                        lines += u.tv.name to r.optString("msg").ifBlank { tr("copied") }
                    } catch (x: Exception) { lines += u.tv.name to why(x) }
                }
                result = shareResult(lines)
            } catch (x: Exception) { result = why(x) }
            busy = false
        }
    }, onDone = { onDone(false) }) {
        if (others.isEmpty()) { Text(tr("Pair another TV or box with this phone first."), color = Muted); return@ShareFrame }
        Text(tr("What to copy"), style = MaterialTheme.typography.labelMedium, color = Muted)
        partNames().forEach { (k, label) ->
            val on = k in parts
            Row(Modifier.fillMaxWidth().clickable(enabled = !busy) { parts = if (on) parts - k else parts + k }, verticalAlignment = Alignment.CenterVertically) {
                Checkbox(on, { parts = if (it) parts + k else parts - k }, enabled = !busy); Text(label)
            }
        }
        Text(tr("Playlists, logins and accounts stay as they are.  Each TV or box restarts TiviBro."), color = Muted, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(vertical = 6.dp))
        Text(tr("Copy to"), style = MaterialTheme.typography.labelMedium, color = Muted)
        DevicePicks(others, picked, !busy) { picked = it }
    }
}

/** A guide source added to this device's playlist [plId] and, by the same playlist (else the first one), to the others picked (share.js guide). */
@Composable
fun GuideAddDialog(model: AppModel, id: String, plId: String, onDone: (Boolean) -> Unit) {
    val scope = rememberCoroutineScope()
    val others = remember(id) { model.tvs.value.filter { it.tv.id != id } }
    var url by remember { mutableStateOf("") }
    var picked by remember { mutableStateOf<Set<String>>(emptySet()) }
    var busy by remember { mutableStateOf(false) }
    var result by remember { mutableStateOf<String?>(null) }
    var changed by remember { mutableStateOf(false) }
    ShareFrame(tr("Add guide source"), busy, tr("Adding…"), result, tr("Add"), url.trim().matches(Regex("(?i)^https?://\\S+$")), onGo = {
        busy = true
        scope.launch {
            val lines = mutableListOf<Pair<String, String>>()
            try {
                val key = model.sharedPlaylists(id).firstOrNull { it.id == plId }?.key.orEmpty()
                val here = model.share(id, JSONObject().put("op", "guide").put("url", url.trim()).put("match", key), 30_000)
                changed = true
                lines += (model.tv(id)?.name ?: tr("This TV")) to here.optString("msg").ifBlank { tr("added") }
                others.filter { it.tv.id in picked }.forEach { u ->
                    try { lines += u.tv.name to model.share(u.tv.id, JSONObject().put("op", "guide").put("url", url.trim()).put("match", key), 30_000).optString("msg").ifBlank { tr("added") } }
                    catch (x: Exception) { lines += u.tv.name to why(x) }
                }
                result = shareResult(lines)
            } catch (x: Exception) { result = why(x) }
            busy = false
        }
    }, onDone = { onDone(changed) }) {
        OutlinedTextField(url, { url = it.trim() }, label = { Text(tr("XMLTV address")) }, placeholder = { Text("http://…/guide.xml.gz") }, singleLine = true, enabled = !busy,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth())
        Text(tr("XMLTV format.  .xml and .xml.gz both work."), color = Muted, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 4.dp))
        if (others.isNotEmpty()) {
            Text(tr("Also add it to"), style = MaterialTheme.typography.labelMedium, color = Muted, modifier = Modifier.padding(top = 10.dp))
            DevicePicks(others, picked, !busy) { picked = it }
            Text(tr("There it goes to the same playlist, or to the first one when that TV doesn't have it."), color = Muted, style = MaterialTheme.typography.bodySmall)
        }
    }
}
