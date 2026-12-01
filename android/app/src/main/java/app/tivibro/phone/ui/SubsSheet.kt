/* The subtitle button beside Now playing: what the TV is playing has these subtitles, pick one (or Off); on live TV,
   closed captions on or off; for a movie or episode, Find subtitles opens the search on the TV; and last, a subtitle
   file from this phone.  It used to only send a file, when most people want the subtitles the video already has.
   The TV answers and makes the change (ask "subs" in app/js/phone.js, views.js subsPhone), as its own menu does. */
package app.tivibro.phone.ui

import app.tivibro.phone.tr

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ClosedCaption
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.UploadFile
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.tivibro.phone.proto.TbException
import kotlinx.coroutines.launch
import org.json.JSONObject

/** What the TV said about the subtitles of what it plays. */
private data class SubsNow(
    val none: Boolean, val live: Boolean, val tracks: List<Pair<String, Boolean>>, val status: String,
    val ccOn: Boolean?, val ccLabel: String, val find: Boolean,
) {
    companion object {
        fun from(j: JSONObject): SubsNow {
            val t = j.optJSONArray("tracks")
            val list = (0 until (t?.length() ?: 0)).map { i -> t!!.getJSONObject(i).let { it.optString("label") to it.optBoolean("on") } }
            val cc = j.optJSONObject("cc")
            return SubsNow(j.optBoolean("none"), j.optBoolean("live"), list, j.optString("status"),
                cc?.optBoolean("on"), cc?.optString("label") ?: "", j.optBoolean("find"))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SubsSheet(model: AppModel, id: String, onSendFile: () -> Unit, onDismiss: () -> Unit) {
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scope = rememberCoroutineScope()
    var now by remember { mutableStateOf<SubsNow?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    // Ask the TV (args: a change to make first), and show what it says now.
    fun ask(args: JSONObject = JSONObject(), close: Boolean = false) {
        busy = true
        scope.launch {
            try { now = SubsNow.from(model.ask(id, "subs", args, timeoutMs = 15_000, tries = 1)); error = null; if (close) onDismiss() }
            catch (e: TbException) { error = if ((e.message ?: "").contains("unknown question", true)) tr("Update TiviBro on the TV to choose subtitles from here.") else e.message }
            catch (e: Exception) { error = tr("The TV didn't answer.  Is it on, and on the same network?") }
            busy = false
        }
    }
    LaunchedEffect(Unit) { ask() }

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheet, containerColor = Panel) {
        Column(Modifier.padding(bottom = 24.dp).verticalScroll(rememberScrollState())) {
            Row(Modifier.padding(20.dp, 0.dp, 20.dp, 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(tr("Subtitles"), fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                if (busy) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = Accent)
            }
            val n = now
            when {
                error != null -> Text(error ?: "", color = Bad, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(20.dp, 4.dp))
                n == null -> Text(tr("Asking the TV…"), color = Muted, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(20.dp, 4.dp))
                n.none -> Text(tr("Nothing is playing on the TV."), color = Muted, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(20.dp, 4.dp))
                else -> {
                    if (n.tracks.isEmpty()) Text(n.status.takeIf { it.isNotBlank() } ?: if (n.live) tr("This channel sends no subtitle tracks.") else tr("No subtitles in this video."),
                        color = Muted, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(20.dp, 4.dp))
                    else {
                        val none = n.tracks.none { it.second }
                        Choice(if (none) Icons.Rounded.Check else null, tr("Off")) { ask(JSONObject().put("i", -1), close = true) }
                        n.tracks.forEachIndexed { i, t -> Choice(if (t.second) Icons.Rounded.Check else null, t.first) { ask(JSONObject().put("i", i), close = true) } }
                    }
                    // Live TV: the channel's own closed captions (CEA-608), one switch for every channel.
                    n.ccOn?.let { on ->
                        HorizontalDivider(color = Line, modifier = Modifier.padding(vertical = 6.dp))
                        Row(Modifier.fillMaxWidth().clickable { ask(JSONObject().put("cc", !on)) }.padding(20.dp, 10.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Rounded.ClosedCaption, null, tint = Accent, modifier = Modifier.size(22.dp))
                            Spacer(Modifier.width(16.dp))
                            Column(Modifier.weight(1f)) {
                                Text(tr("Closed captions"))
                                Text(n.ccLabel, color = Muted, style = MaterialTheme.typography.bodySmall)
                            }
                            Switch(on, { ask(JSONObject().put("cc", it)) })
                        }
                    }
                    if (n.find) {
                        HorizontalDivider(color = Line, modifier = Modifier.padding(vertical = 6.dp))
                        Choice(Icons.Rounded.Search, tr("Find subtitles"), tr("On the TV, from OpenSubtitles")) { ask(JSONObject().put("find", true), close = true) }
                    }
                }
            }
            HorizontalDivider(color = Line, modifier = Modifier.padding(vertical = 6.dp))
            Choice(Icons.Rounded.UploadFile, tr("Send a subtitle file from this phone…"), tr(".srt, .vtt, .ass or .ssa")) { onDismiss(); onSendFile() }
        }
    }
}

@Composable
private fun Choice(icon: ImageVector?, label: String, sub: String? = null, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(20.dp, 12.dp), verticalAlignment = Alignment.CenterVertically) {
        if (icon != null) Icon(icon, null, tint = Accent, modifier = Modifier.size(22.dp)) else Spacer(Modifier.size(22.dp))
        Spacer(Modifier.width(16.dp))
        Column {
            Text(label)
            if (sub != null) Text(sub, color = Muted, style = MaterialTheme.typography.bodySmall)
        }
    }
}
