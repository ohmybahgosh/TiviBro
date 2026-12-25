/* My media sources from the phone (Settings > My media): adding a DLNA server, a WebDAV folder, a
   Dropbox folder or a Google Drive folder, each source's rescan, content, details and remove, and the TMDB token, typed here
   instead of on the TV.  Dropbox: the phone signs in (proto/Dropbox.kt, AppModel.dropboxStart), and
   DropboxDialog picks the folder with the TV (ops dbfolders and adddropbox).  Google Drive: a service
   account's JSON key, chosen or pasted here and kept only while the dialog is open, then the folder picked
   with the TV (ops gdplaces, gdfolders and addgdrive).  The TV does the work (ask "mymedia", see phone.js; sealed, as logins cross); a scan that takes
   longer than about 25 seconds carries on on the TV, and the answer says so. */
package app.tivibro.phone.ui

import app.tivibro.phone.tr
import app.tivibro.phone.trn

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.browser.customtabs.CustomTabsIntent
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
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.tivibro.phone.proto.TbException
import app.tivibro.phone.proto.saysUnknownMedia
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.json.JSONObject

/** One media source as the TV sends it. */
// "3 movies", "1 episode" in the app's language.
private fun movies(n: Int) = trn(n, "{n} movie", "{n} movies")
private fun episodes(n: Int) = trn(n, "{n} episode", "{n} episodes")

private data class MediaSrc(val id: String, val name: String, val type: String, val mode: String, val movies: Int, val episodes: Int, val scanning: Boolean, val root: String = "")

/** A source's kind, as the TV's Settings say it. */
private fun typeLabel(type: String) = when (type) { "dlna" -> "DLNA / UPnP"; "dropbox" -> "Dropbox"; "gdrive" -> "Google Drive"; "smb" -> tr("Windows share"); else -> "WebDAV" }

/** A Google Drive place or folder in the picker; driveId is its shared drive's. */
private data class GdFolder(val name: String, val id: String, val driveId: String, val drive: Boolean = false)

// A getter, not a list made once: the names come out in the app's language each time (tr).
private val MODES get() = listOf("automatic" to tr("Movies and TV shows"), "movies" to tr("Movies only"), "shows" to tr("TV shows only"))

/** Asks the TV; the answer's msg is said, errors come back as text. */
private suspend fun myMedia(model: AppModel, id: String, args: JSONObject): Pair<JSONObject?, String?> = try {
    val r = model.ask(id, "mymedia", args, seal = true, timeoutMs = 70_000, tries = 1)
    r.optString("msg").takeIf { it.isNotBlank() }?.let { model.say(it) }
    r to null
} catch (e: TbException) { null to e.message } catch (e: Exception) { null to tr("The TV didn't answer.  Is it on, and on the same network?") }

@Composable
private fun Busy(text: String) = Row(Modifier.fillMaxWidth().padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
    CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp, color = Accent)
    Spacer(Modifier.size(12.dp)); Text(text, color = Muted)
}

@Composable
private fun Choice(label: String, sub: String = "", onClick: () -> Unit) {
    Column(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(vertical = 12.dp)) {
        Text(label, fontWeight = FontWeight.SemiBold, color = Accent)
        if (sub.isNotBlank()) Text(sub, color = Muted, style = MaterialTheme.typography.bodySmall)
    }
    HorizontalDivider(color = Line.copy(alpha = 0.35f), thickness = 0.5.dp)
}

/** Add media: a server on the network (the TV looks), a Windows or network share (SMB) with its login, a WebDAV
    folder with its login, Dropbox (signed in here) or Google Drive. */
@Composable
fun MediaAddDialog(model: AppModel, id: String, onDone: (changed: Boolean) -> Unit) {
    val scope = rememberCoroutineScope()
    val ctx = LocalContext.current
    var step by remember { mutableStateOf("pick") }          // pick, servers, webdav, smb, smbpick, gdkey, gdpick
    var busy by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var servers by remember { mutableStateOf<List<Pair<Int, String>>?>(null) }
    var address by remember { mutableStateOf("") }
    var user by remember { mutableStateOf("") }
    var pass by remember { mutableStateOf("") }
    val premiumize = Regex("premiumize", RegexOption.IGNORE_CASE).containsMatchIn(address)
    /* A Windows or network share: the server and login typed here (memory only until it's added), then the
       share (empty: the server's share list) and the folders opened in it, "/" first. */
    var smbServer by remember { mutableStateOf("") }
    var smbShare by remember { mutableStateOf("") }
    var smbTrail by remember { mutableStateOf(listOf<String>()) }
    var smbList by remember { mutableStateOf<List<Pair<String, String>>?>(null) }
    var smbName by remember { mutableStateOf("") }
    // The servers the TV found on its network (name to address), once asked.
    var smbFound by remember { mutableStateOf<List<Pair<String, String>>?>(null) }
    // The found server's name (kept so the TV can find it again if its address changes), and the logins saved
    // with libraries there (id to label): picking one signs in with it, the password never on the phone.
    var smbName0 by remember { mutableStateOf("") }
    var smbSavedList by remember { mutableStateOf(listOf<Pair<String, String>>()) }
    var smbSaved by remember { mutableStateOf("") }
    // Google Drive: the key (memory only), the account it is, and where the picker is.
    var gdKey by remember { mutableStateOf("") }
    var gdAccount by remember { mutableStateOf("") }
    var gdTrail by remember { mutableStateOf(listOf<GdFolder>()) }
    var gdList by remember { mutableStateOf<List<GdFolder>?>(null) }
    var gdName by remember { mutableStateOf("") }
    // Service accounts whose key is already on the TV (its Google Drive libraries): no .json needed again.
    var gdSaved by remember { mutableStateOf(listOf<String>()) }
    val pickKey = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            val text = runCatching { ctx.contentResolver.openInputStream(uri)?.use { it.readBytes().takeIf { b -> b.size <= 20_000 }?.toString(Charsets.UTF_8) } }.getOrNull()
            if (text == null) error = tr("Couldn't read that file.") else gdKey = text.replace("\r", "").replace("\n", "")
        }
    }

    fun run(what: String, args: JSONObject, then: (JSONObject) -> Unit) {
        busy = what; error = null
        scope.launch { val (r, e) = myMedia(model, id, args); busy = null; if (r != null) then(r) else error = e }
    }
    fun gdOpen(trail: List<GdFolder>) {
        val here = trail.lastOrNull()
        gdList = null
        if (here == null) run(tr("Asking Google Drive…"), JSONObject().put("op", "gdplaces").put("key", gdKey)) { r ->
            gdAccount = r.optString("account"); gdTrail = trail; step = "gdpick"
            val a = r.optJSONArray("places")
            gdList = if (a == null) emptyList() else (0 until a.length()).map { a.getJSONObject(it).let { p -> GdFolder(p.optString("name"), p.optString("id"), p.optString("driveId"), p.optString("kind") == "drive") } }
        }
        else run(tr("Opening {x}…", "x" to here.name), JSONObject().put("op", "gdfolders").put("key", gdKey).put("parent", here.id).put("driveId", here.driveId)) { r ->
            gdTrail = trail; gdName = here.name; step = "gdpick"
            val a = r.optJSONArray("folders")
            gdList = if (a == null) emptyList() else (0 until a.length()).map { a.getJSONObject(it).let { f -> GdFolder(f.optString("name"), f.optString("id"), here.driveId) } }
        }
    }
    fun smbArgs(op: String) = JSONObject().put("op", op).put("server", smbServer).put("user", user).put("pass", pass).put("name0", smbName0).also { if (smbSaved.isNotEmpty()) it.put("saved", smbSaved) }
    /* The share list (share empty), or a folder's folders: what the TV reads from the server with the login. */
    fun smbOpen(share: String, trail: List<String>) {
        smbList = null
        if (share.isEmpty()) run(tr("Asking {x} for its shares…", "x" to smbServer), smbArgs("smbshares")) { r ->
            smbShare = ""; smbTrail = emptyList(); step = "smbpick"
            val a = r.optJSONArray("shares")
            smbList = if (a == null) emptyList() else (0 until a.length()).map { a.getJSONObject(it).let { x -> x.optString("name") to x.optString("name") } }
        }
        else run(tr("Opening {x}…", "x" to (trail.lastOrNull()?.takeIf { it != "/" }?.substringAfterLast('/') ?: share)), smbArgs("smbfolders").put("share", share).put("path", trail.last())) { r ->
            smbShare = share; smbTrail = trail; step = "smbpick"
            smbName = trail.last().takeIf { it != "/" }?.substringAfterLast('/') ?: share
            val a = r.optJSONArray("folders")
            smbList = if (a == null) emptyList() else (0 until a.length()).map { a.getJSONObject(it).let { f -> f.optString("name") to f.optString("path") } }
        }
    }
    fun smbLook() { smbFound = null; run(tr("The TV is looking for shares on its network…"), JSONObject().put("op", "smbdiscover")) { r ->
        val a = r.optJSONArray("servers"); smbFound = if (a == null) emptyList() else (0 until a.length()).map { a.getJSONObject(it).let { x -> x.optString("name") to x.optString("server") } } } }
    fun look() { step = "servers"; servers = null; run(tr("Looking for media servers on your network…"), JSONObject().put("op", "discover")) { r ->
        val a = r.optJSONArray("servers"); servers = if (a == null) emptyList() else (0 until a.length()).map { a.getJSONObject(it).let { s -> s.optInt("i") to s.optString("name") } } } }

    AlertDialog(
        onDismissRequest = { if (busy == null) onDone(false) }, containerColor = Panel,
        title = { Text(when (step) { "servers" -> tr("Media servers"); "webdav" -> tr("Add a WebDAV folder"); "smb" -> tr("Add a Windows or network share"); "smbpick" -> if (smbShare.isEmpty()) smbServer else (smbTrail.lastOrNull()?.takeIf { it != "/" }?.substringAfterLast('/') ?: smbShare); "gdkey" -> "Google Drive"; "gdpick" -> gdTrail.lastOrNull()?.name ?: tr("Google Drive"); else -> tr("Add media") }) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                error?.let { Text(it, color = Bad, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(bottom = 8.dp)) }
                when (step) {
                    "pick" -> {
                        Choice(tr("Browse my network (DLNA / UPnP)"), tr("The TV looks for a home media server with media sharing turned on")) { look() }
                        Choice(tr("Add a Windows or network share (SMB)"), tr("A shared folder on a PC, Mac, NAS or router: its name and a login")) { step = "smb" }
                        Choice(tr("Add a WebDAV folder"), tr("Your media folder's address and login, typed here")) { step = "webdav" }
                        // The sign-in carries on in the browser and comes back to DropboxDialog (MainActivity).
                        Choice(tr("Dropbox"), tr("Sign in to Dropbox, then pick the folder with your movies and shows")) { openDropbox(ctx, model, model.dropboxStart(id)); onDone(false) }
                        Choice(tr("Google Drive"), tr("Shared drives and folders, with a Google Cloud service account key")) {
                            step = "gdkey"
                            run(tr("Asking the TV…"), JSONObject().put("op", "sources")) { r -> val a = r.optJSONArray("gdAccounts"); gdSaved = if (a == null) emptyList() else (0 until a.length()).map { a.optString(it) }.filter { it.isNotBlank() } }
                        }
                    }
                    "gdkey" -> {
                        gdSaved.forEach { acct ->
                            Choice(tr("Use the key already on the TV"), acct) { gdKey = "saved:$acct"; gdOpen(emptyList()) }
                        }
                        if (gdSaved.isNotEmpty()) Spacer(Modifier.size(8.dp))
                        Text(tr("Google doesn't let TVs sign in to read Drive folders, so TiviBro uses a service account: a free robot account that only sees what you share with it."),
                            color = Muted, style = MaterialTheme.typography.bodySmall)
                        Spacer(Modifier.size(6.dp))
                        Text(tr("1. In Google Cloud (console.cloud.google.com), make a project and turn on the Google Drive API.\n2. Under Service accounts, create one, then Keys > Add key > JSON.\n3. Share your shared drive or folder with the service account's email, as a Viewer.\n4. Choose the .json key file here.  The web editor has the same steps with links."),
                            color = Muted, style = MaterialTheme.typography.bodySmall)
                        Spacer(Modifier.size(8.dp))
                        TextButton(enabled = busy == null, onClick = { pickKey.launch(arrayOf("application/json", "application/octet-stream", "text/plain")) }) { Text(if (gdKey.isBlank()) tr("Choose the key file") else tr("Key chosen.  Choose another")) }
                        SecretField(gdKey, { gdKey = it }, tr("Or paste the key"), enabled = busy == null, note = tr("Kept on the TV like a password, never in backups."))
                        busy?.let { Busy(it) }
                    }
                    "gdpick" -> {
                        val here = gdTrail.lastOrNull()
                        Text(if (here == null) tr("Signed in as {x}.  Pick a shared drive or folder:", "x" to gdAccount) else gdTrail.joinToString(" / ") { it.name }, color = Muted, style = MaterialTheme.typography.bodySmall)
                        val l = gdList
                        when {
                            busy != null -> Busy(busy!!)
                            l == null -> {}
                            l.isEmpty() -> Text(if (here == null) tr("Nothing is shared with {x} yet.  Share your drive or folder with that email as a Viewer, then look again.", "x" to gdAccount) else tr("No folders inside.  Add this one, or go up."), color = Muted)
                            else -> l.forEach { f -> Choice(if (here != null) f.name else if (f.drive) tr("Shared drive: ") + f.name else tr("Folder: {x}", "x" to f.name)) { gdOpen(gdTrail + f) } }
                        }
                        if (here != null) {
                            Spacer(Modifier.size(8.dp))
                            OutlinedTextField(gdName, { gdName = it.take(60) }, label = { Text(tr("Library name")) }, singleLine = true, enabled = busy == null, modifier = Modifier.fillMaxWidth())
                        }
                    }
                    "servers" -> {
                        val l = servers
                        when {
                            busy != null -> Busy(busy!!)
                            l == null -> {}
                            l.isEmpty() -> Text(tr("No media servers answered.  Is media sharing on, and is the server on the TV's network?"), color = Muted)
                            else -> l.forEach { (i, name) -> Choice(name, tr("Add it and look for movies and shows")) {
                                run(tr("Adding {x}…  A big library takes a while.", "x" to name), JSONObject().put("op", "adddlna").put("i", i)) { onDone(true) } } }
                        }
                    }
                    "smb" -> {
                        Text(tr("The TV reads the share directly, with SMB 2 or 3.  Leave the user name empty for a guest; on a Windows PC, use the PC's user name or your Microsoft account email.  The login stays on the TV."),
                            color = Muted, style = MaterialTheme.typography.bodySmall)
                        Spacer(Modifier.size(8.dp))
                        TextButton(enabled = busy == null, onClick = { smbLook() }) { Text(tr("Look on my network")) }
                        smbFound?.let { found ->
                            if (found.isEmpty()) Text(tr("Nothing answered.  A PC needs file sharing (and network discovery) on.  You can still type its name or address."), color = Muted, style = MaterialTheme.typography.bodySmall)
                            found.forEach { (name, server) -> Choice(name, if (name == server) tr("Pick it, then enter its login") else server) {
                                smbServer = server; smbName0 = name; smbSaved = ""
                                run(tr("Asking the TV…"), JSONObject().put("op", "smbsaved").put("server", server).put("name0", name)) { r ->
                                    val a = r.optJSONArray("saved")
                                    smbSavedList = if (a == null) emptyList() else (0 until a.length()).map { a.getJSONObject(it).let { x -> x.optString("id") to tr("Sign in as {x} (saved with {y})", "x" to x.optString("user").ifBlank { tr("a guest") }, "y" to x.optString("name")) } }
                                }
                            } }
                        }
                        smbSavedList.forEach { (sid, label) -> Choice(label, tr("The TV uses the login it already has")) { smbSaved = sid; smbOpen("", emptyList()) } }
                        OutlinedTextField(smbServer, { smbServer = it.trim(); smbSaved = ""; smbSavedList = emptyList() }, label = { Text(tr("Server name or address (NAS, 192.168.1.20)")) }, singleLine = true, enabled = busy == null,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(user, { user = it }, label = { Text(tr("User name")) }, singleLine = true, enabled = busy == null, modifier = Modifier.fillMaxWidth())
                        SecretField(pass, { pass = it }, tr("Password"), enabled = busy == null)
                        busy?.let { Busy(it) }
                    }
                    "smbpick" -> {
                        Text(if (smbShare.isEmpty()) tr("Pick a share:") else "\\\\" + smbServer + "\\" + smbShare + smbTrail.last().takeIf { it != "/" }.orEmpty().replace('/', '\\'), color = Muted, style = MaterialTheme.typography.bodySmall)
                        val l = smbList
                        when {
                            busy != null -> Busy(busy!!)
                            l == null -> {}
                            l.isEmpty() -> Text(if (smbShare.isEmpty()) tr("No shares found.  Share a folder on the server, or check this user can see it.") else tr("No folders inside.  Add this one, or go up."), color = Muted)
                            else -> l.forEach { (name, path) -> Choice(name) { if (smbShare.isEmpty()) smbOpen(name, listOf("/")) else smbOpen(smbShare, smbTrail + path) } }
                        }
                        if (smbShare.isNotEmpty()) {
                            Spacer(Modifier.size(8.dp))
                            OutlinedTextField(smbName, { smbName = it.take(60) }, label = { Text(tr("Library name")) }, singleLine = true, enabled = busy == null, modifier = Modifier.fillMaxWidth())
                        }
                    }
                    "webdav" -> {
                        Text(tr("Files can be in this folder or its subfolders.  Movies and TV shows are recognised from their names.  The login is checked before it is saved, and stays on the TV."),
                            color = Muted, style = MaterialTheme.typography.bodySmall)
                        Spacer(Modifier.size(8.dp))
                        OutlinedTextField(address, { address = it.trim() }, label = { Text(tr("Folder address (https://…)")) }, singleLine = true, enabled = busy == null,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(user, { user = it }, label = { Text(if (premiumize) tr("Customer ID") else tr("User name or customer ID")) }, singleLine = true, enabled = busy == null, modifier = Modifier.fillMaxWidth())
                        SecretField(pass, { pass = it }, if (premiumize) tr("API key") else tr("Password or API key"), enabled = busy == null)
                        busy?.let { Busy(it) }
                    }
                }
            }
        },
        confirmButton = {
            when (step) {
                "webdav" -> TextButton(enabled = busy == null && address.startsWith("http", ignoreCase = true), onClick = {
                    run(tr("Checking the login…  A big folder takes a while."), JSONObject().put("op", "addwebdav").put("address", address).put("user", user).put("pass", pass)) { onDone(true) }
                }) { Text(tr("Add")) }
                "servers" -> if (busy == null && servers != null) TextButton(onClick = { look() }) { Text(tr("Look again")) }
                "smb" -> TextButton(enabled = busy == null && smbServer.isNotBlank(), onClick = { smbOpen("", emptyList()) }) { Text(tr("Show the shares")) }
                "smbpick" -> if (smbShare.isNotEmpty()) TextButton(enabled = busy == null, onClick = {
                    run(tr("Adding {x}.  The TV looks through it, which takes a while for a big folder.", "x" to (smbName.ifBlank { smbShare })), smbArgs("addsmb").put("share", smbShare).put("folder", smbTrail.last()).put("name", smbName.ifBlank { smbShare })) { pass = ""; onDone(true) }
                }) { Text(tr("Add this folder")) }
                "gdkey" -> TextButton(enabled = busy == null && gdKey.contains("private_key"), onClick = { gdOpen(emptyList()) }) { Text(tr("Next")) }
                "gdpick" -> gdTrail.lastOrNull()?.let { here ->
                    TextButton(enabled = busy == null, onClick = {
                        run(tr("Adding {x}.  The TV looks through it, which takes a while for a big folder.", "x" to here.name), JSONObject().put("op", "addgdrive").put("key", gdKey).put("root", here.id).put("driveId", here.driveId)
                            .put("where", gdTrail.joinToString(" / ") { it.name }).put("name", gdName.ifBlank { here.name })) { gdKey = ""; onDone(true) }
                    }) { Text(tr("Add this folder")) }
                }
                else -> {}
            }
        },
        dismissButton = {
            TextButton(enabled = busy == null, onClick = {
                error = null
                when {
                    step == "pick" -> onDone(false)
                    step == "smbpick" && smbTrail.size > 1 -> smbOpen(smbShare, smbTrail.dropLast(1))
                    step == "smbpick" && smbShare.isNotEmpty() -> smbOpen("", emptyList())
                    step == "smbpick" -> { step = "smb"; smbSaved = "" }
                    step == "gdpick" && gdTrail.isNotEmpty() -> gdOpen(gdTrail.dropLast(1))
                    step == "gdpick" -> { step = "gdkey"; if (gdKey.startsWith("saved:")) gdKey = "" }
                    else -> { step = "pick"; gdKey = ""; gdSaved = emptyList() }
                }
            }) { Text(if (step == "pick") tr("Close") else if ((step == "gdpick" && gdTrail.isNotEmpty()) || (step == "smbpick" && smbShare.isNotEmpty())) tr("Up") else tr("Back")) }
        },
    )
}

/** One source: rescan, content (movies, shows or both), movie details, remove. */
@Composable
fun MediaSourceDialog(model: AppModel, id: String, sid: String, onDone: (changed: Boolean) -> Unit) {
    val scope = rememberCoroutineScope()
    var src by remember { mutableStateOf<MediaSrc?>(null) }
    var busy by remember { mutableStateOf<String?>(tr("Asking the TV…")) }
    var error by remember { mutableStateOf<String?>(null) }
    var step by remember { mutableStateOf("menu") }          // menu, mode, remove, details, login
    var changed by remember { mutableStateOf(false) }
    // A new login (Change login): memory only, sent once to the TV, which checks it with the server.
    var newUser by remember { mutableStateOf("") }
    var newPass by remember { mutableStateOf("") }

    fun run(what: String, args: JSONObject, close: Boolean = true) {
        busy = what; error = null
        scope.launch {
            val (r, e) = myMedia(model, id, args.put("id", sid)); busy = null
            if (r == null) error = e else { changed = true; if (close) onDone(true) }
        }
    }
    LaunchedEffect(sid) {
        val (r, e) = myMedia(model, id, JSONObject().put("op", "sources")); busy = null
        val a = r?.optJSONArray("sources")
        src = a?.let { (0 until it.length()).map { n -> it.getJSONObject(n) }.firstOrNull { s -> s.optString("id") == sid } }?.let { s ->
            MediaSrc(s.optString("id"), s.optString("name"), s.optString("type"), s.optString("mode"), s.optInt("movies"), s.optInt("episodes"), s.optInt("scanning") == 1,
                s.optString("root").ifBlank { s.optString("folder") }) }
        if (src == null) error = e ?: tr("That media source is gone from the TV.")
    }

    val s = src
    AlertDialog(
        onDismissRequest = { if (busy == null) onDone(changed) }, containerColor = Panel,
        title = { Text(s?.name ?: tr("Media source")) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                error?.let { Text(it, color = Bad, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(bottom = 8.dp)) }
                if (s != null) Text(typeLabel(s.type) + (if ((s.type == "dropbox" || s.type == "smb") && s.root.isNotBlank()) "  ·  " + s.root else "") + (if (s.mode != "shows") "  ·  " + movies(s.movies) else "") + (if (s.mode != "movies" || s.episodes > 0) "  ·  " + episodes(s.episodes) else "") + (if (s.scanning) tr("  ·  scanning now") else ""),
                    color = Muted, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(bottom = 6.dp))
                when {
                    busy != null -> Busy(busy!!)
                    s == null -> {}
                    step == "mode" -> MODES.forEach { (k, label) ->
                        Row(Modifier.fillMaxWidth().clickable { run(tr("Changing it and scanning again…"), JSONObject().put("op", "mode").put("mode", k)) }.padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                            RadioButton(selected = s.mode == k, onClick = { run(tr("Changing it and scanning again…"), JSONObject().put("op", "mode").put("mode", k)) }); Text(label)
                        }
                    }
                    step == "remove" -> Text(tr("Remove {x} from My media?  Your files stay where they are.", "x" to s.name))
                    step == "login" -> {
                        Text(tr("The TV checks the new login with the server before saving it.  The library and its matches stay."), color = Muted, style = MaterialTheme.typography.bodySmall)
                        Spacer(Modifier.size(8.dp))
                        OutlinedTextField(newUser, { newUser = it }, label = { Text(tr("User name (empty for a guest)")) }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        SecretField(newPass, { newPass = it }, tr("Password"))
                    }
                    step == "details" -> Text(when (s.mode) {
                        "shows" -> tr("Fetch show details from TMDB?  Show names and years, or saved show IDs, are sent to TMDB with the TV's token.  Your source logins are never sent.")
                        "automatic" -> tr("Fetch movie and show details from TMDB?  Titles and years, or saved IDs, are sent to TMDB with the TV's token.  Your source logins are never sent.")
                        else -> tr("Fetch movie details from TMDB?  Titles and years, or saved movie IDs, are sent to TMDB with the TV's token.  Your source logins are never sent.")
                    })
                    else -> {
                        Choice(tr("Rescan"), tr("Look for added or removed movies and episodes")) { run("Scanning ${s.name}…", JSONObject().put("op", "rescan")) }
                        Choice(tr("Restart scan"), tr("Start over from the top of the folder")) { run(tr("Scanning {x} from the start…", "x" to s.name), JSONObject().put("op", "rescan").put("restart", true)) }
                        Choice("Content: " + (MODES.firstOrNull { it.first == s.mode }?.second ?: tr("Movies only")), tr("What to look for in this source")) { step = "mode" }
                        Choice(when (s.mode) { "shows" -> tr("Fetch show details"); "automatic" -> tr("Fetch movie and show details"); else -> tr("Fetch movie details") }, tr("TMDB, with the token saved on the TV")) { step = "details" }
                        if (s.type == "smb" || s.type == "webdav") Choice(tr("Change login"), tr("When its password changed")) { step = "login" }
                        Choice(tr("Remove"), tr("Your files stay where they are")) { step = "remove" }
                    }
                }
            }
        },
        confirmButton = {
            when (step) {
                "remove" -> TextButton(enabled = busy == null, onClick = { run(tr("Removing…"), JSONObject().put("op", "remove")) }) { Text(tr("Remove"), color = Bad) }
                "details" -> TextButton(enabled = busy == null, onClick = { run(tr("Fetching details…"), JSONObject().put("op", "details")) }) { Text(tr("Fetch details")) }
                "login" -> TextButton(enabled = busy == null, onClick = { run(tr("Checking the login with the server…"), JSONObject().put("op", "login").put("user", newUser).put("pass", newPass)) }) { Text(tr("Check and save")) }
                else -> {}
            }
        },
        dismissButton = {
            TextButton(enabled = busy == null, onClick = { if (step == "menu") onDone(changed) else { step = "menu"; error = null } }) { Text(if (step == "menu") tr("Close") else tr("Back")) }
        },
    )
}

/** The TMDB token, pasted on the phone.  The TV checks it with TMDB before saving it. */
@Composable
fun TmdbTokenDialog(model: AppModel, id: String, saved: Boolean, onDone: (changed: Boolean) -> Unit) {
    val scope = rememberCoroutineScope()
    var t by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    fun send(token: String) { busy = true; error = null; scope.launch { val (r, e) = myMedia(model, id, JSONObject().put("op", "token").put("token", token)); busy = false; if (r != null) onDone(true) else error = e } }
    AlertDialog(
        onDismissRequest = { if (!busy) onDone(false) }, containerColor = Panel,
        title = { Text(if (saved) tr("Replace TMDB token") else tr("Add TMDB token")) },
        text = {
            Column {
                Text(tr("Your own free API key or Read Access Token, from themoviedb.org/settings/api.  It gives My media its posters and details, and finds the movies on your channels.  The TV checks it, and keeps it out of backups."),
                    color = Muted, style = MaterialTheme.typography.bodySmall)
                Spacer(Modifier.size(8.dp))
                SecretField(t, { t = it.trim() }, tr("API key or Read Access Token"), enabled = !busy)
                error?.let { Text(it, color = Bad, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 6.dp)) }
                if (busy) Busy(tr("Checking it with TMDB…"))
            }
        },
        confirmButton = { TextButton(enabled = !busy && t.length >= 24, onClick = { send(t) }) { Text(tr("Save")) } },
        dismissButton = {
            Row {
                if (saved) TextButton(enabled = !busy, onClick = { send("") }) { Text(tr("Remove"), color = Bad) }
                TextButton(enabled = !busy, onClick = { onDone(false) }) { Text(tr("Cancel")) }
            }
        },
    )
}

/** Opens Dropbox's sign-in page in a Custom Tab (or the browser).  Dropbox sends the phone back to MainActivity. */
fun openDropbox(ctx: Context, model: AppModel, url: String) {
    val uri = Uri.parse(url)
    try { CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(ctx, uri) }
    catch (e: ActivityNotFoundException) {
        try { ctx.startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
        catch (e2: ActivityNotFoundException) { model.dropboxEnd(); model.say(tr("There is no web browser on this phone to sign in to Dropbox with.")) }
    }
}

/** What the TV said, in plain words (an older TiviBro on the TV doesn't know Dropbox yet). */
private fun dropboxError(m: String?): String {
    val t = m.orEmpty()
    return when {
        t.isBlank() -> tr("That didn't work.  Look at the TV for more.")
        saysUnknownMedia(t) -> tr("TiviBro on the TV is too old for Dropbox.  Update it, then try again.")
        else -> t
    }
}

/** A Dropbox sign-in under way for [step]'s TV: waiting for the browser, finishing, or picking the folder
    (asked from the TV, op dbfolders: the TV reads Dropbox with the sign-in), then adding it (op adddropbox). */
@Composable
fun DropboxDialog(model: AppModel, step: DropboxStep, onDone: (added: Boolean) -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var path by remember { mutableStateOf("") }               // "" = the whole Dropbox
    var folders by remember { mutableStateOf<List<Pair<String, String>>?>(null) }
    var account by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var attempt by remember { mutableIntStateOf(0) }
    val ready = step.stage == "ready"
    val here = if (path.isEmpty()) tr("Whole Dropbox") else path.substringAfterLast('/')

    LaunchedEffect(ready, path, attempt) {
        if (!ready) return@LaunchedEffect
        busy = tr("Asking the TV for your Dropbox folders…"); error = null; folders = null
        try {
            val r = model.dropboxFolders(step.tv, path)
            r.optString("account").takeIf { it.isNotBlank() }?.let { account = it }
            val a = r.optJSONArray("folders")
            folders = if (a == null) emptyList() else (0 until a.length()).mapNotNull { a.optJSONObject(it) }.map { it.optString("name") to it.optString("path") }
        } catch (e: CancellationException) { throw e }
        catch (e: TbException) { error = dropboxError(e.message) }
        catch (e: Exception) { error = tr("The TV didn't answer.  Is it on, and on the same network?") }
        busy = null
    }
    fun add() {
        busy = tr("Adding {x}.  The TV looks through it, which takes a while for a big folder.", "x" to (if (path.isEmpty()) tr("your whole Dropbox") else here)); error = null
        scope.launch {
            try {
                val msg = model.dropboxAdd(step.tv, path, if (path.isEmpty()) tr("Dropbox") else here)
                if (msg.isNotBlank()) model.say(msg)
                model.dropboxEnd(); onDone(true)
            } catch (e: CancellationException) { throw e }
            catch (e: TbException) { error = dropboxError(e.message) }
            catch (e: Exception) { error = tr("The TV didn't answer.  Is it on, and on the same network?") }
            busy = null
        }
    }
    fun close() { model.dropboxEnd(); onDone(false) }

    AlertDialog(
        onDismissRequest = { if (busy == null && step.stage != "exchanging") close() }, containerColor = Panel,
        title = { Text(if (ready) here else tr("Dropbox")) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                val err = error ?: step.error
                err?.let { Text(it, color = Bad, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(bottom = 8.dp)) }
                when (step.stage) {
                    "waiting" -> Text(tr("Sign in to Dropbox in the browser and allow TiviBro.  Dropbox then brings you back here to pick a folder.  TiviBro only reads your files: it never changes or deletes anything."),
                        color = Muted, style = MaterialTheme.typography.bodySmall)
                    "exchanging" -> Busy(tr("Finishing the Dropbox sign-in…"))
                    "failed" -> {}
                    else -> {
                        if (account.isNotBlank()) Text(tr("Signed in as {x}", "x" to account), color = Muted, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(bottom = 4.dp))
                        Text(tr("Pick the folder with your movies and TV shows.  Subfolders are included.  The sign-in is kept on the TV, not on this phone."),
                            color = Muted, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(bottom = 6.dp))
                        if (busy != null) Busy(busy!!)
                        else {
                            if (path.isNotEmpty()) {
                                val up = path.substringBeforeLast('/', "")
                                Choice(tr("Up"), tr("Back to {x}", "x" to if (up.isEmpty()) tr("the whole Dropbox") else up.substringAfterLast('/'))) { path = up }
                            }
                            val l = folders
                            when {
                                l == null -> if (error != null) TextButton(onClick = { attempt++ }) { Text(tr("Try again")) }
                                l.isEmpty() -> Text(tr("No folders in here."), color = Muted, modifier = Modifier.padding(vertical = 8.dp))
                                else -> l.forEach { (name, p) -> Choice(name) { path = p } }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            when (step.stage) {
                "waiting" -> TextButton(onClick = { openDropbox(ctx, model, step.url) }) { Text(tr("Open Dropbox again")) }
                "failed" -> TextButton(onClick = { openDropbox(ctx, model, model.dropboxStart(step.tv)) }) { Text(tr("Try again")) }
                "ready" -> TextButton(enabled = busy == null && folders != null, onClick = { add() }) { Text(tr("Use this folder")) }
                else -> {}
            }
        },
        dismissButton = {
            TextButton(enabled = busy == null && step.stage != "exchanging", onClick = { close() }) { Text(if (step.stage == "failed") tr("Close") else tr("Cancel")) }
        },
    )
}
