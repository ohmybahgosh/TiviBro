/* Add a playlist from the phone, all of it here (Settings > Playlists and accounts > Add playlist…): pick the playlist
   type, fill in the full link, an Xtream Codes login, an M3U address or a Stalker portal and MAC, or pick an M3U file on this phone
   (sent to the TV and kept there, discussion #246), and the TV tests and adds it the way the web editor's Add a playlist does.
   The login is sealed on its way to the TV. */
package app.tivibro.phone.ui

import app.tivibro.phone.tr

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowDropDown
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.tivibro.phone.proto.TbException
import kotlinx.coroutines.launch
import org.json.JSONObject

// A getter, not a list made once: the names come out in the app's language each time (tr).
private val TYPES get() = listOf(
    "link" to tr("Paste the full link from your provider"),
    "xtream" to tr("Xtream Codes (server, username, password)"),
    "m3u" to tr("M3U playlist address"),
    "file" to tr("M3U playlist file on this phone"),
    "stalker" to tr("Stalker portal (portal address and MAC address)"),
    "tvh" to tr("Tvheadend server (address, username, password)"),
)

/** A Stalker portal's Box model: "" is Automatic (the TV tries the common ones, service/stalker.js MODELS). */
private val BOX_MODELS = listOf("", "MAG250", "MAG254", "MAG256", "MAG270", "MAG322", "MAG324", "MAG351", "MAG424", "MAG520")

@Composable
fun AddPlaylistDialog(model: AppModel, id: String, onDone: (added: Boolean) -> Unit) = PlaylistDialog(model, id, null, "", "", "", onDone)

/** A playlist's connection changed from the phone (Settings > Playlists and accounts > the playlist > Connection): its type stays,
    and a field left blank keeps what the TV has.  [now]: the server, list or portal it uses now.  A playlist sent as a file
    (type "file", [ref] its address on the TV): a new file replaces it, or its channels are added to it. */
@Composable
fun EditPlaylistDialog(model: AppModel, id: String, plId: String, plType: String, now: String, onDone: (changed: Boolean) -> Unit, ref: String = "") =
    PlaylistDialog(model, id, plId, plType, now, ref, onDone)

@Composable
private fun PlaylistDialog(model: AppModel, id: String, editId: String?, editType: String, now: String, ref: String, onDone: (added: Boolean) -> Unit) {
    val scope = rememberCoroutineScope()
    val editing = editId != null
    var type by remember { mutableStateOf(if (editing) editType.ifBlank { "xtream" } else "link") }
    var open by remember { mutableStateOf(false) }
    var name by remember { mutableStateOf("") }
    var link by remember { mutableStateOf("") }
    var server by remember { mutableStateOf("") }
    var user by remember { mutableStateOf("") }
    var pass by remember { mutableStateOf("") }
    var m3u by remember { mutableStateOf("") }
    var portal by remember { mutableStateOf("") }
    var mac by remember { mutableStateOf("") }
    var sn by remember { mutableStateOf("") }
    var id1 by remember { mutableStateOf("") }            // device ids a portal may check besides the MAC (discussion #248)
    var id2 by remember { mutableStateOf("") }
    var boxModel by remember { mutableStateOf("") }       // a Stalker portal's Box model: "" Automatic (discussion #248)
    var modelOpen by remember { mutableStateOf(false) }
    var epg by remember { mutableStateOf("") }
    var use by remember { mutableStateOf(true) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var tried by remember { mutableStateOf<List<String>>(emptyList()) }
    // M3U files picked on this phone (type "file", or an M3U playlist being edited): several make one playlist.
    var files by remember { mutableStateOf<List<android.net.Uri>>(emptyList()) }
    var addTo by remember { mutableStateOf(false) }      // editing a file playlist: add the new file's channels to it
    // The other TVs and boxes paired with this phone, and those ticked to get the new playlist too (not when editing).
    val others = remember(id) { model.tvs.value.filter { it.tv.id != id } }
    var alsoTo by remember { mutableStateOf<Set<String>>(emptySet()) }
    /* Editing a login: the other devices with the same playlist (share.js list, by its key) can take the new one too.
       null while they're being asked. */
    var sameKey by remember { mutableStateOf("") }
    var sameOn by remember { mutableStateOf<List<TvUi>?>(if (editing && others.isNotEmpty()) null else emptyList()) }
    var changeToo by remember { mutableStateOf<Set<String>>(emptySet()) }
    if (editing && others.isNotEmpty() && editType != "file") androidx.compose.runtime.LaunchedEffect(id, editId) {
        val found = runCatching {
            sameKey = model.sharedPlaylists(id).firstOrNull { it.id == editId }?.key.orEmpty()
            if (sameKey.isBlank()) emptyList() else model.devicesWith(sameKey, id)
        }.getOrDefault(emptyList())
        sameOn = found; changeToo = found.map { it.tv.id }.toSet()
    }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris -> if (uris.isNotEmpty()) files = uris }
    val ready = if (editing) files.isNotEmpty() || listOf(name, server, user, pass, m3u, portal, mac, sn, id1, id2).any { it.isNotBlank() } else if (type == "file") files.isNotEmpty() else when (type) { "xtream" -> server.isNotBlank() && user.isNotBlank() && pass.isNotBlank(); "m3u" -> m3u.isNotBlank(); "stalker" -> portal.isNotBlank() && mac.isNotBlank(); "tvh" -> server.isNotBlank(); else -> link.isNotBlank() }

    fun add() {
        busy = true; error = null; tried = emptyList()
        val a = JSONObject().put("name", name.trim()).put("use", use).put("epg", epg.trim())
        if (editing) a.put("edit", editId)
        when (type) {
            "xtream" -> a.put("type", "xtream").put("server", server.trim()).put("user", user.trim()).put("pass", pass)
            "m3u" -> a.put("type", "m3u").put("m3u", m3u.trim())
            "stalker" -> a.put("type", "stalker").put("portal", portal.trim()).put("mac", mac.trim()).put("sn", sn.trim()).put("id1", id1.trim()).put("id2", id2.trim()).put("model", boxModel)
            "tvh" -> a.put("type", "tvh").put("server", server.trim()).put("user", user.trim()).put("pass", pass)
            "file" -> {}                     // added below, once the TV has the file
            else -> a.put("link", link.trim())
        }
        scope.launch {
            try {
                // Files go to the TV first; then the playlist is added (or changed) by the address the TV gives them.
                if (files.isNotEmpty() && (type == "file" || type == "m3u")) {
                    val sent = model.sendM3uFile(id, files, if (editing && type == "file" && addTo && ref.isNotBlank()) ref else null)
                    a.put("type", "m3u").put("m3u", sent.ref)
                    if (sent.added > 0) a.put("added", sent.added)
                    if (name.isBlank() && !editing) a.put("name", sent.name)
                }
                /* A new playlist for several devices, switched to here: its ids before, so the one added is found, and it
                   goes to the others once it's cleaned up in the editor (AppModel.carryAfterEditor). */
                val carry = !editing && use && alsoTo.isNotEmpty()
                val before = if (carry) runCatching { model.sharedPlaylists(id).map { it.id }.toSet() }.getOrNull() else null
                val first = model.addPlaylistWith(id, a)
                if (before != null && model.carryAfterEditor(id, before, others.filter { it.tv.id in alsoTo }.associate { it.tv.id to it.tv.name }, use)) {
                    model.say(first); busy = false; onDone(true); return@launch
                }
                // A new login: the same playlist on the other devices ticked gets it too, each tested there.
                if (editing && changeToo.isNotEmpty() && sameKey.isNotBlank()) {
                    val f = JSONObject().put("server", server.trim()).put("user", user.trim()).put("pass", pass).put("m3u", m3u.trim()).put("portal", portal.trim())
                        .put("mac", mac.trim()).put("sn", sn.trim()).put("id1", id1.trim()).put("id2", id2.trim())
                    val done = mutableListOf<String>(); val missed = mutableListOf<String>()
                    sameOn.orEmpty().filter { it.tv.id in changeToo }.forEach { u ->
                        try { model.share(u.tv.id, JSONObject().put("op", "login").put("match", sameKey).put("fields", f)); done += u.tv.name } catch (e: Exception) { missed += u.tv.name }
                    }
                    model.say(changedMessage(first, done, missed)); onDone(true); busy = false; return@launch
                }
                // The same playlist on each other device ticked: its files sent there too.  One that doesn't answer is
                // named, and the rest go on.
                if (alsoTo.isEmpty()) model.say(first)
                else {
                    val done = mutableListOf<String>(); val missed = mutableListOf<String>()
                    others.filter { it.tv.id in alsoTo }.forEach { u ->
                        try {
                            val b = JSONObject(a.toString())
                            if (files.isNotEmpty() && (type == "file" || type == "m3u")) b.put("m3u", model.sendM3uFile(u.tv.id, files).ref)
                            model.addPlaylistWith(u.tv.id, b); done += u.tv.name
                        } catch (e: Exception) { missed += u.tv.name }
                    }
                    model.say(alsoMessage(first, done, missed))
                }
                onDone(true)
            }
            catch (e: TbException) { error = e.message; tried = e.details }
            catch (e: Exception) { error = tr("The TV didn't answer.  Is it on, and on the same network?") }
            busy = false
        }
    }

    AlertDialog(
        onDismissRequest = { if (!busy) onDone(false) }, containerColor = Panel,
        title = { Text(if (editing) tr("Change the connection") else tr("Add a playlist")) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                Text(tr("The TV logs in and loads the channel list before saving, so you know it works.") + if (editing) tr("  Leave a box empty to keep what the TV has.") else "", color = Muted, style = MaterialTheme.typography.bodySmall)
                if (editing && now.isNotBlank()) Text("Now: " + now, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 4.dp))
                Spacer(Modifier.size(10.dp))
                if (!editing) Text(tr("Playlist type"), style = MaterialTheme.typography.labelMedium, color = Muted)
                if (!editing) Row(Modifier.fillMaxWidth().clickable(enabled = !busy) { open = true }.padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(TYPES.first { it.first == type }.second, modifier = Modifier.weight(1f))
                    Icon(Icons.Rounded.ArrowDropDown, tr("Choose"))
                    DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
                        TYPES.forEach { (k, l) -> DropdownMenuItem(text = { Text(l) }, onClick = { type = k; open = false }) }
                    }
                }
                OutlinedTextField(name, { name = it }, label = { Text(tr("Name (optional)")) }, singleLine = true, enabled = !busy, modifier = Modifier.fillMaxWidth())
                when (type) {
                    "xtream" -> {
                        OutlinedTextField(server, { server = it.trim() }, label = { Text(tr("Server")) }, placeholder = { Text("http://provider.com:8080") }, singleLine = true, enabled = !busy,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(user, { user = it.trim() }, label = { Text(tr("Username")) }, singleLine = true, enabled = !busy, modifier = Modifier.fillMaxWidth())
                        SecretField(pass, { pass = it }, tr("Password"), enabled = !busy)
                    }
                    "m3u" -> {
                        OutlinedTextField(m3u, { m3u = it.trim() }, label = { Text(tr("Playlist address")) }, placeholder = { Text("http://provider.com/get.php?…&type=m3u_plus") }, enabled = !busy && files.isEmpty(),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth())
                        // Editing: the playlist can become a file instead.
                        if (editing) FilePick(files, !busy, tr("Or use a playlist file instead…")) { pick.launch(arrayOf("*/*")) }
                    }
                    "file" -> {
                        if (editing) Text(tr("This playlist is a file kept on the TV.  Your groups, favorites and renames stay with channels that are in the new file too."), color = Muted, style = MaterialTheme.typography.bodySmall)
                        FilePick(files, !busy, if (editing) tr("Choose a new file…") else tr("Choose a file…")) { pick.launch(arrayOf("*/*")) }
                        if (editing && ref.isNotBlank()) Row(Modifier.fillMaxWidth().clickable(enabled = !busy) { addTo = !addTo }, verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = addTo, onCheckedChange = { addTo = it }, enabled = !busy)
                            Text(tr("Add its channels to the ones this playlist has, instead of replacing them"))
                        }
                        Text(tr("An .m3u or .m3u8 file, 40 MB at most (pick several to make one playlist of them).  The TV keeps a copy and reads its channels from it."), color = Muted, style = MaterialTheme.typography.bodySmall)
                    }
                    "stalker" -> {
                        // A provider's message pasted whole (the portal, then MACs with dates): each part to its field.
                        val paste = { t: String, own: (String) -> Unit -> val pp = PortalPaste.of(t); if (pp == null) own(t.trim()) else { if (pp.portal.isNotBlank()) portal = pp.portal; if (pp.mac.isNotBlank()) mac = pp.mac } }
                        OutlinedTextField(portal, { paste(it) { v -> portal = v } }, label = { Text(tr("Portal address")) }, placeholder = { Text("http://provider.com:8080/c/") }, singleLine = true, enabled = !busy,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(mac, { paste(it) { v -> mac = v } }, label = { Text(tr("MAC address")) }, placeholder = { Text("00:1A:79:12:34:56") }, singleLine = true, enabled = !busy, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(sn, { sn = it.trim() }, label = { Text(tr("Serial number (optional)")) }, singleLine = true, enabled = !busy, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(id1, { id1 = it.trim() }, label = { Text(tr("Device ID 1 (optional)")) }, singleLine = true, enabled = !busy, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(id2, { id2 = it.trim() }, label = { Text(tr("Device ID 2 (optional)")) }, singleLine = true, enabled = !busy, modifier = Modifier.fillMaxWidth())
                        // The MAG box the provider set the portal up for (editing: Settings has it as Box model).
                        if (!editing) {
                            Text(tr("Box model"), style = MaterialTheme.typography.labelMedium, color = Muted, modifier = Modifier.padding(top = 8.dp))
                            Row(Modifier.fillMaxWidth().clickable(enabled = !busy) { modelOpen = true }.padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text(boxModel.ifBlank { tr("Automatic") }, modifier = Modifier.weight(1f))
                                Icon(Icons.Rounded.ArrowDropDown, tr("Choose"))
                                DropdownMenu(expanded = modelOpen, onDismissRequest = { modelOpen = false }) {
                                    BOX_MODELS.forEach { m -> DropdownMenuItem(text = { Text(m.ifBlank { tr("Automatic") }) }, onClick = { boxModel = m; modelOpen = false }) }
                                }
                            }
                        }
                        Text(tr("The portal address your provider gave for a MAG box, and the MAC address they registered.  A serial number and device IDs only if your provider gave you them."), color = Muted, style = MaterialTheme.typography.bodySmall)
                    }
                    // A Tvheadend server (discussion #509): its address (port 9981 when left out) and a user allowed to stream.
                    "tvh" -> {
                        OutlinedTextField(server, { server = it.trim() }, label = { Text(tr("Server address")) }, placeholder = { Text("192.168.1.20") }, singleLine = true, enabled = !busy,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(user, { user = it.trim() }, label = { Text(tr("Username")) }, singleLine = true, enabled = !busy, modifier = Modifier.fillMaxWidth())
                        SecretField(pass, { pass = it }, tr("Password"), enabled = !busy)
                        Text(tr("The Tvheadend server's address, like 192.168.1.20 (port 9981 is added when you leave it out), and a user it lets stream.  Channels, tags as groups, logos and the guide come from the server."), color = Muted, style = MaterialTheme.typography.bodySmall)
                    }
                    else -> {
                        OutlinedTextField(link, { link = it.trim() }, label = { Text(tr("Full link")) }, placeholder = { Text("http://provider.com:8080/get.php?username=…") }, enabled = !busy,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth())
                        Text(tr("The whole link your provider sent, the long one with the username and password in it (it often has get.php)."), color = Muted, style = MaterialTheme.typography.bodySmall)
                    }
                }
                if (!editing && type != "tvh") OutlinedTextField(epg, { epg = it.trim() }, label = { Text(tr("Guide address (optional)")) }, placeholder = { Text(tr("XMLTV link, .xml or .xml.gz")) }, singleLine = true, enabled = !busy,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth())
                if (!editing) Row(Modifier.fillMaxWidth().clickable(enabled = !busy) { use = !use }, verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = use, onCheckedChange = { use = it }, enabled = !busy)
                    Text(tr("Switch the TV to it when it is added"))
                }
                // Editing: the other devices with this same playlist can take the new login too.
                if (editing && editType != "file" && others.isNotEmpty()) {
                    val so = sameOn
                    if (so == null) Text(tr("Looking for this playlist on your other TVs and boxes…"), color = Muted, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 10.dp))
                    else if (so.isNotEmpty()) {
                        Text(tr("Also change it on"), style = MaterialTheme.typography.labelMedium, color = Muted, modifier = Modifier.padding(top = 10.dp))
                        DevicePicks(so, changeToo, !busy) { changeToo = it }
                    }
                }
                // Another TV or box paired with this phone gets it too, each logging in by itself.
                if (!editing && others.isNotEmpty()) {
                    Text(tr("Also add it to"), style = MaterialTheme.typography.labelMedium, color = Muted, modifier = Modifier.padding(top = 10.dp))
                    others.forEach { u ->
                        Row(Modifier.fillMaxWidth().clickable(enabled = !busy) { alsoTo = if (u.tv.id in alsoTo) alsoTo - u.tv.id else alsoTo + u.tv.id }, verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = u.tv.id in alsoTo, onCheckedChange = { on -> alsoTo = if (on) alsoTo + u.tv.id else alsoTo - u.tv.id }, enabled = !busy)
                            Column {
                                Text(u.tv.name)
                                if (u.power != Power.ON) Text(tr("Off or not reachable"), color = Muted, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
                // What happens next: the editor here first, then the playlist goes to those ticked, set up the same way.
                if (!editing && use && alsoTo.isNotEmpty()) Text(tr("Next, the editor opens to clean it up.  When you leave it, the playlist goes to the devices ticked, set up the same way."),
                    color = Muted, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 6.dp))
                error?.let { Text(it, color = Bad, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 6.dp)) }
                if (error != null) TriedLog(tried)
                if (busy) Row(Modifier.fillMaxWidth().padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = Accent)
                    Spacer(Modifier.size(10.dp))
                    Text(tr("The TV is logging in and loading the channels.  This can take a minute…"), style = MaterialTheme.typography.bodySmall)
                }
            }
        },
        confirmButton = { TextButton(enabled = !busy && ready, onClick = { add() }) { Text(if (editing) tr("Test and save") else tr("Add and test")) } },
        dismissButton = { TextButton(enabled = !busy, onClick = { onDone(false) }) { Text(tr("Cancel")) } },
    )
}

/** A button to pick M3U files, and the names of those picked. */
@Composable
private fun FilePick(files: List<android.net.Uri>, enabled: Boolean, label: String, pick: () -> Unit) {
    OutlinedButton(onClick = pick, enabled = enabled, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) {
        Text(if (files.isEmpty()) label else tr("Choose other files…"))
    }
    files.forEach { Text(it.lastPathSegment?.substringAfterLast('/') ?: "", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 4.dp)) }
}

/** What the TV tried, from its log, for a playlist that wouldn't add (issue #87): folded away under the
    message, the way the web editor shows it.  The TV masked the logins before sending it. */
@Composable
fun TriedLog(lines: List<String>) {
    if (lines.isEmpty()) return
    var shown by remember { mutableStateOf(false) }
    Text(if (shown) tr("Hide what the TV tried") else tr("What the TV tried"), color = Accent, style = MaterialTheme.typography.labelLarge,
        modifier = Modifier.clickable { shown = !shown }.padding(vertical = 8.dp))
    if (shown) Text(lines.joinToString("\n"), color = Muted, fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace,
        style = MaterialTheme.typography.bodySmall, modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()))
}

/** What adding to several devices did: the first one's own answer, then the others that got it and those that didn't. */
internal fun alsoMessage(first: String, done: List<String>, missed: List<String>): String {
    val parts = mutableListOf(first)
    if (done.isNotEmpty()) parts += tr("Also added to {x}.", "x" to done.joinToString(", "))
    if (missed.isNotEmpty()) parts += tr("Not added to {x}: it didn't answer.", "x" to missed.joinToString(", "))
    return parts.joinToString("  ")
}

/** What changing a login on several devices did: this one's answer, then the others that took it and those that didn't. */
internal fun changedMessage(first: String, done: List<String>, missed: List<String>): String {
    val parts = mutableListOf(first)
    if (done.isNotEmpty()) parts += tr("Also changed on {x}.", "x" to done.joinToString(", "))
    if (missed.isNotEmpty()) parts += tr("Not changed on {x}: it didn't take the new login or didn't answer.", "x" to missed.joinToString(", "))
    return parts.joinToString("  ")
}
