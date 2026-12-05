/* Setting up a new TV or box from the phone: opened right after pairing one that is still on TiviBro's first
   screen (no playlist yet), and from the home screen's Set up button while it stays there.
     Copy from another TV or box: a backup made on that one now (TiviBro opens there for it if it isn't open),
       kept on this phone too, and restored here.
     Restore a backup: the ones on this phone, this same TV's earlier ones first (a reinstall pairs with a new id,
       so they are matched by name and model), then the other TVs'; or a backup file from the phone's storage.
     Add a playlist: the same dialog as in Settings.
   Each one ends on the TV by itself: TiviBro restarts with the backup, or starts with the playlist. */
package app.tivibro.phone.ui

import app.tivibro.phone.tr
import app.tivibro.phone.trn

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.FolderOpen
import androidx.compose.material.icons.rounded.Tv
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.tivibro.phone.data.SavedBackup
import app.tivibro.phone.proto.TbException
import kotlinx.coroutines.launch
import java.text.DateFormat
import java.util.Date

/* What the screen is about to do, asked first: copy from another TV, or put a backup back. */
private sealed class SetupAsk {
    data class Copy(val from: TvUi) : SetupAsk()
    data class Restore(val b: SavedBackup, val from: String) : SetupAsk()
}

/* The Set up screen for TV [id]: the three ways, and what is happening once one is picked ([working]: the step,
   or the answer when [done]).  [onDone] goes back to the home screen. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SetupScreen(model: AppModel, id: String, tvs: List<TvUi>, snack: SnackbarHostState, onBack: () -> Unit, onDone: () -> Unit) {
    val me = tvs.firstOrNull { it.tv.id == id } ?: return
    val name = me.tv.name
    var version by remember { mutableStateOf(0) }
    val sources = remember(version, tvs.map { it.tv.model + it.tv.name }) { model.setupSources(id) }
    val others = tvs.filter { it.tv.id != id }
    var asking by remember { mutableStateOf<SetupAsk?>(null) }
    var working by remember { mutableStateOf<String?>(null) }
    var failed by remember { mutableStateOf<String?>(null) }
    var finished by remember { mutableStateOf<String?>(null) }
    var adding by remember { mutableStateOf(false) }
    var open by remember { mutableStateOf<String?>(null) }   // a source with all its backups showing
    var fileIn by remember { mutableStateOf<android.net.Uri?>(null) }
    var filePass by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    // One job at a time; its answer (or what went wrong) shows on the screen.
    fun go(job: suspend () -> String) {
        failed = null; working = tr("Working on it…")
        scope.launch {
            try { finished = job() }
            catch (e: TbException) { failed = e.message ?: tr("That didn't work") }
            catch (e: Exception) { failed = tr("The TV didn't answer.  Is it on, and on the same network?") }
            working = null
        }
    }
    fun fromFile(uri: android.net.Uri, pass: String?) = go {
        val b = model.importFile(id, uri, pass)
        version++
        working = tr("Putting it on {x}…", "x" to name)
        model.restore(id, b)
    }
    val openFile = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch {
            try { if (model.backupFileLocked(uri)) { filePass = ""; fileIn = uri } else fromFile(uri, null) }
            catch (e: TbException) { failed = e.message ?: tr("Couldn't open the file.") }
            catch (e: Exception) { failed = tr("Couldn't open the file.") }
        }
    }

    Scaffold(
        containerColor = Ink, snackbarHost = { SnackbarHost(snack) },
        topBar = {
            TopAppBar(
                title = { Column { Text(tr("Set up {x}", "x" to name), maxLines = 1, overflow = TextOverflow.Ellipsis) } },
                navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Rounded.ArrowBack, tr("Back")) } },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Ink))
        },
    ) { pad ->
        LazyColumn(Modifier.padding(pad).fillMaxSize(), contentPadding = PaddingValues(16.dp, 8.dp, 16.dp, 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            // Working, done, or what went wrong: on top, where it is seen.
            val w = working; val fin = finished; val bad = failed
            if (w != null) item {
                Surface(color = Panel, shape = MaterialTheme.shapes.medium) {
                    Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp); Spacer(Modifier.width(12.dp)); Text(w)
                    }
                }
            }
            if (fin != null) item {
                Surface(color = Panel, shape = MaterialTheme.shapes.medium) {
                    Column(Modifier.fillMaxWidth().padding(16.dp)) {
                        Text("✓  $fin", color = Good)
                        Spacer(Modifier.height(10.dp))
                        Button(onClick = onDone, modifier = Modifier.fillMaxWidth()) { Text(tr("Done")) }
                    }
                }
            }
            if (bad != null) item { Text(bad, color = Bad, style = MaterialTheme.typography.bodyMedium) }
            if (fin != null) return@LazyColumn
            item {
                Text(tr("{x} has no playlist yet.  Pick how to set it up: everything happens on the TV by itself.", "x" to name), color = Muted, style = MaterialTheme.typography.bodyMedium)
            }

            item { SetupHeading(tr("Copy from another TV or box")) }
            if (others.isEmpty()) item {
                Text(tr("Pair your other TV or box with this phone first (Add a TV on the home screen), then come back here."), color = Muted, style = MaterialTheme.typography.bodySmall)
            }
            items(others, key = { "tv:" + it.tv.id }) { o ->
                Surface(color = Panel, shape = MaterialTheme.shapes.medium) {
                    Row(Modifier.fillMaxWidth().clickable(enabled = working == null) { asking = SetupAsk.Copy(o) }.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Rounded.Tv, null, tint = if (o.power == Power.ON) Accent else Muted)
                        Spacer(Modifier.width(14.dp))
                        Column(Modifier.weight(1f)) {
                            Text(o.tv.name, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(if (o.power == Power.ON) tr("On") else tr("Off, or not answering"), color = Muted, style = MaterialTheme.typography.labelSmall)
                        }
                        Text(tr("Copy"), color = Accent)
                    }
                }
            }

            item { Spacer(Modifier.height(4.dp)); SetupHeading(tr("Restore a backup")) }
            if (sources.isEmpty()) item { Text(tr("No backups on this phone yet."), color = Muted, style = MaterialTheme.typography.bodySmall) }
            sources.forEach { src ->
                item(key = "src:" + src.tvId) { Text(src.title, color = if (src.mine) Accent else Muted, style = MaterialTheme.typography.labelLarge) }
                val shown = if (open == src.tvId) src.backups else src.backups.take(3)
                items(shown, key = { "b:" + src.tvId + it.file.name }) { b ->
                    Surface(color = Panel, shape = MaterialTheme.shapes.medium) {
                        Row(Modifier.fillMaxWidth().clickable(enabled = working == null) { asking = SetupAsk.Restore(b, src.title) }.padding(16.dp, 12.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(b.label.ifBlank { when0(b.at) }, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(listOf(if (b.label.isNotBlank()) when0(b.at) else "", trn(b.playlists, "{n} playlist", "{n} playlists")).filter { it.isNotBlank() }.joinToString("  ·  "),
                                    color = Muted, style = MaterialTheme.typography.labelSmall)
                            }
                            Text(tr("Restore"), color = Accent)
                        }
                    }
                }
                if (src.backups.size > 3) item(key = "more:" + src.tvId) {
                    TextButton(onClick = { open = if (open == src.tvId) null else src.tvId }) { Text(if (open == src.tvId) tr("Show fewer") else tr("Show all {x} backups", "x" to src.backups.size)) }
                }
            }
            item {
                OutlinedButton(onClick = { runCatching { openFile.launch(arrayOf("application/json", "application/octet-stream", "text/plain", "*/*")) } }, enabled = working == null, modifier = Modifier.fillMaxWidth().height(48.dp)) {
                    Icon(Icons.Rounded.FolderOpen, null, Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)); Text(tr("Restore a backup file"))
                }
            }

            item { Spacer(Modifier.height(4.dp)); SetupHeading(tr("Start with a playlist")) }
            item {
                Button(onClick = { adding = true }, enabled = working == null, modifier = Modifier.fillMaxWidth().height(48.dp)) {
                    Icon(Icons.Rounded.Add, null, Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)); Text(tr("Add a playlist"))
                }
            }
            item { TextButton(onClick = onBack) { Text(tr("Not now")) } }
        }
    }

    asking?.let { a ->
        val (title, text) = when (a) {
            is SetupAsk.Copy -> tr("Copy {x} to {y}?", "x" to a.from.tv.name, "y" to name) to
                tr("Your playlists with their logins, channel edits, favorites, groups and settings.  TiviBro opens on {x} for a moment if it isn't open, and restarts on {y}.", "x" to a.from.tv.name, "y" to name)
            is SetupAsk.Restore -> tr("Restore on {x}?", "x" to name) to
                tr("The backup from {y} ({z}).  TiviBro restarts on the TV.", "y" to when0(a.b.at), "z" to a.from)
        }
        AlertDialog(
            onDismissRequest = { asking = null }, containerColor = Panel,
            title = { Text(title) }, text = { Text(text) },
            confirmButton = {
                TextButton(onClick = {
                    asking = null
                    when (a) {
                        is SetupAsk.Copy -> go { model.transfer(a.from.tv.id, id) { s -> working = s } }
                        is SetupAsk.Restore -> go { working = tr("Putting it on {x}…", "x" to name); model.restore(id, a.b) }
                    }
                }) { Text(if (a is SetupAsk.Copy) tr("Copy") else tr("Restore")) }
            },
            dismissButton = { TextButton(onClick = { asking = null }) { Text(tr("Cancel")) } },
        )
    }
    fileIn?.let { uri ->
        AlertDialog(
            onDismissRequest = { fileIn = null; filePass = "" }, containerColor = Panel,
            title = { Text(tr("This file is locked")) },
            text = {
                Column {
                    Text(tr("Type the passphrase it was saved with."), color = Muted, style = MaterialTheme.typography.bodySmall)
                    Spacer(Modifier.height(12.dp))
                    SecretField(filePass, { filePass = it }, tr("Passphrase"), onDone = { if (filePass.isNotEmpty()) { val p = filePass; fileIn = null; filePass = ""; fromFile(uri, p) } })
                }
            },
            confirmButton = { TextButton(onClick = { val p = filePass; fileIn = null; filePass = ""; fromFile(uri, p) }, enabled = filePass.isNotEmpty()) { Text(tr("Open")) } },
            dismissButton = { TextButton(onClick = { fileIn = null; filePass = "" }) { Text(tr("Cancel")) } },
        )
    }
    // The playlist goes to the TV, which starts with it (and its set-up tour) by itself.
    if (adding) AddPlaylistDialog(model, id) { added -> adding = false; if (added) finished = tr("Added.  {x} is loading your channels.", "x" to name) }
}

private fun when0(t: Long) = DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date(t))

@Composable
private fun SetupHeading(text: String) = Text(text, color = Accent2, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
