/* Long press on a channel (in the Guide and Channels tabs): watch it on the TV, its schedule, Record now, Favorites,
   follow the team (a team's own channel, for My teams),
   your own groups (in or out, or a new group with it), rename it, give it a logo of your own, or hide it on the TV.  The changes are
   made by TiviBro on the TV (ask "chan" in app/js/phone.js), the same as from the TV's own menus. */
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
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.CalendarMonth
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Checklist
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.FiberManualRecord
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.StarOutline
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.tivibro.phone.proto.Chan
import app.tivibro.phone.proto.ChanEdit
import app.tivibro.phone.proto.TbException
import kotlinx.coroutines.launch
import org.json.JSONObject

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChannelSheet(
    model: AppModel, id: String, c: Chan, playing: Boolean,
    onPlay: () -> Unit, onSchedule: (() -> Unit)?, onDismiss: () -> Unit,
    group: String = "",
) {
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scope = rememberCoroutineScope()
    var info by remember { mutableStateOf<ChanEdit?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var renaming by remember { mutableStateOf(false) }
    var newGroup by remember { mutableStateOf(false) }
    var hiding by remember { mutableStateOf(false) }
    var managing by remember { mutableStateOf(false) }
    var fav by remember { mutableStateOf(c.fav) }
    var custom by remember { mutableStateOf(false) }
    var logoing by remember { mutableStateOf(false) }

    LaunchedEffect(c.k) {
        try { info = model.chanEdit(id, c.k, "info") }
        catch (e: TbException) { error = e.message }
        catch (e: Exception) { error = tr("The TV didn't answer.  Is it on, and on the same network?") }
    }
    fun change(op: String, args: JSONObject = JSONObject(), close: Boolean = false) {
        busy = true
        scope.launch {
            try { info = model.chanEdit(id, c.k, op, args); if (close) onDismiss() }
            catch (e: TbException) { model.say(e.message ?: tr("The TV said no")) }
            catch (e: Exception) { model.say(tr("The TV didn't answer.  Is it on, and on the same network?")) }
            busy = false
        }
    }

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheet, containerColor = Panel) {
        Column(Modifier.padding(bottom = 24.dp).verticalScroll(rememberScrollState())) {
            Row(Modifier.padding(20.dp, 0.dp, 20.dp, 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Logo(info?.logo?.ifBlank { null } ?: c.logo, c.number, 40.dp)
                Spacer(Modifier.width(14.dp))
                Column(Modifier.weight(1f)) {
                    Text((if (c.number.isNotBlank()) c.number + "  " else "") + (info?.name ?: c.name), fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    info?.let { i -> Text(i.group + (if (i.renamed) "   ·   " + tr("was {x}", "x" to i.provider) else ""), color = Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                }
                if (busy) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = Accent)
            }
            Option(Icons.Rounded.PlayArrow, if (playing) tr("On the TV now") else tr("Watch on TV")) { onPlay(); onDismiss() }
            onSchedule?.let { s -> Option(Icons.Rounded.CalendarMonth, tr("Schedule and reminders")) { onDismiss(); s() } }
            // Record to the TV's USB drive: what's on now, to its end (an hour when the guide says nothing).
            Option(Icons.Rounded.FiberManualRecord, tr("Record now"), sub = c.now?.takeIf { val t = System.currentTimeMillis(); it.start <= t && it.end > t }?.let { tr("\"{x}\" until its end", "x" to it.title) } ?: tr("For an hour, to the TV's USB drive")) {
                busy = true
                scope.launch {
                    try { val l = model.recordings(id, "now", k = c.k); model.say(l.msg.ifBlank { tr("Recording on the TV") }); onDismiss() }
                    catch (e: TbException) { model.say(if ((e.message ?: "").contains("unknown question", true)) tr("Update TiviBro on the TV to record from here.") else e.message ?: tr("The TV said no")) }
                    catch (e: Exception) { model.say(tr("The TV didn't answer.  Is it on, and on the same network?")) }
                    busy = false
                }
            }
            // A recording at a time of your own, once or on chosen days (a recording rule on the TV).
            Option(Icons.Rounded.FiberManualRecord, tr("Custom recording…"), sub = tr("a time and length, once or on chosen days")) { custom = true }
            Option(if (fav) Icons.Rounded.Star else Icons.Rounded.StarOutline, if (fav) tr("Remove from Favorites") else tr("Add to Favorites")) {
                fav = !fav; model.favorite(id, c.k, fav)
            }
            info?.team?.let { t ->
                Option(Icons.Rounded.EmojiEvents, if (t.on) tr("Stop following the {x}", "x" to t.name) else tr("Follow the {x}", "x" to t.name),
                    sub = if (t.on) tr("In My teams") else tr("My teams: its games on now and starting soon")) {
                    change("follow", JSONObject().put("on", !t.on))
                }
            }
            HorizontalDivider(color = Line, modifier = Modifier.padding(vertical = 6.dp))
            Text(tr("Your groups"), color = Muted, style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(20.dp, 6.dp))
            val i = info
            when {
                error != null -> Text(error ?: "", color = Bad, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(20.dp, 4.dp))
                i == null -> Text(tr("Asking the TV…"), color = Muted, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(20.dp, 4.dp))
                else -> {
                    i.groups.filter { it.id != "c_fav" }.forEach { g ->
                        Option(if (g.has) Icons.Rounded.Check else null, g.name, sub = if (g.has) tr("In this group: tap to take it out") else null) {
                            change("group", JSONObject().put("group", g.id).put("on", !g.has))
                        }
                    }
                    Option(Icons.Rounded.Add, tr("New group with this channel…")) { newGroup = true }
                    HorizontalDivider(color = Line, modifier = Modifier.padding(vertical = 6.dp))
                    Option(Icons.Rounded.Edit, tr("Rename…"), sub = if (i.renamed) "Provider's name: " + i.provider else null) { renaming = true }
                    Option(Icons.Rounded.Image, tr("Logo…"), sub = if (i.ownLogo) tr("Your own logo") else tr("A link or a picture from this phone")) { logoing = true }
                    Option(Icons.Rounded.VisibilityOff, tr("Hide on the TV"), sub = tr("Bring it back in the TV's Settings > Channels and groups")) { hiding = true }
                    Option(Icons.Rounded.Checklist, tr("Show or hide channels…"), sub = tr("Tick the channels to keep in this group")) { managing = true }
                }
            }
        }
    }

    if (renaming) NameDialog(tr("Rename channel"), info?.name ?: c.name, tr("Rename"), extra = if (info?.renamed == true) tr("Use the provider's name") else null,
        onExtra = { renaming = false; change("rename", JSONObject().put("name", "")) },
        onDismiss = { renaming = false }) { n -> renaming = false; change("rename", JSONObject().put("name", n)) }
    if (logoing) LogoDialog(info?.name ?: c.name, info?.logo ?: c.logo, info?.ownLogo == true, onDismiss = { logoing = false }) { u -> logoing = false; change("logo", JSONObject().put("url", u)) }
    if (newGroup) NameDialog(tr("New group"), "", tr("Create"), onDismiss = { newGroup = false }) { n -> newGroup = false; change("newgroup", JSONObject().put("name", n)) }
    if (custom) RuleDialog(model, id, "time", c.k, info?.name ?: c.name, info?.name ?: c.name, null) { l -> custom = false; if (l != null) onDismiss() }
    if (managing) VisibilityScreen(model, id, group, c.k) { managing = false; onDismiss() }
    if (hiding) AlertDialog(
        onDismissRequest = { hiding = false }, containerColor = Panel,
        title = { Text(tr("Hide {x}?", "x" to (info?.name ?: c.name))) },
        text = { Text(tr("It leaves the TV's lists and the guide.  Bring it back in the TV's Settings > Channels and groups, or in the web editor.")) },
        confirmButton = { TextButton(onClick = { hiding = false; change("hide", JSONObject().put("on", true), close = true) }) { Text(tr("Hide")) } },
        dismissButton = { TextButton(onClick = { hiding = false }) { Text(tr("Cancel")) } },
    )
}

@Composable
private fun Option(icon: ImageVector?, label: String, sub: String? = null, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(20.dp, 12.dp), verticalAlignment = Alignment.CenterVertically) {
        if (icon != null) Icon(icon, null, tint = Accent, modifier = Modifier.size(22.dp)) else Spacer(Modifier.size(22.dp))
        Spacer(Modifier.width(16.dp))
        Column {
            Text(label)
            if (sub != null) Text(sub, color = Muted, style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
private fun NameDialog(title: String, start: String, ok: String, extra: String? = null, onExtra: () -> Unit = {}, onDismiss: () -> Unit, onOk: (String) -> Unit) {
    var t by remember { mutableStateOf(start) }
    AlertDialog(
        onDismissRequest = onDismiss, containerColor = Panel,
        title = { Text(title) },
        text = {
            Column {
                OutlinedTextField(t, { t = it }, singleLine = true,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done), keyboardActions = KeyboardActions(onDone = { if (t.isNotBlank()) onOk(t.trim()) }))
                if (extra != null) TextButton(onClick = onExtra) { Text(extra) }
            }
        },
        confirmButton = { TextButton(onClick = { onOk(t.trim()) }, enabled = t.isNotBlank()) { Text(ok) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(tr("Cancel")) } },
    )
}

/* A channel's logo of your own (discussion #248: channels no logo collection has): a link to a picture, or a picture
   from this phone, made small here (logoFromPicture) so it travels with the TV's edits and backups.  "Use the
   provider's" sends an empty one. */
@Composable
private fun LogoDialog(name: String, now: String, own: Boolean, onDismiss: () -> Unit, onOk: (String) -> Unit) {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    var link by remember { mutableStateOf(if (own && now.startsWith("http")) now else "") }
    var pic by remember { mutableStateOf("") }
    var problem by remember { mutableStateOf<String?>(null) }
    val pick = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) {
            val u = logoFromPicture(ctx, uri)
            if (u == null) problem = tr("That picture couldn't be read, or is too detailed to keep.  Try a simpler one, or a link.") else { pic = u; link = ""; problem = null }
        }
    }
    val shown = pic.ifBlank { link.trim().ifBlank { now } }
    AlertDialog(
        onDismissRequest = onDismiss, containerColor = Panel,
        title = { Text(tr("Logo for {x}", "x" to name), maxLines = 1, overflow = TextOverflow.Ellipsis) },
        text = {
            Column {
                Logo(shown, "", 64.dp)
                Spacer(Modifier.size(12.dp))
                OutlinedTextField(link, { link = it; pic = ""; problem = null }, singleLine = true, label = { Text(tr("A link to a picture")) }, placeholder = { Text("https://…") },
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done))
                TextButton(onClick = { pick.launch(androidx.activity.result.PickVisualMediaRequest(androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia.ImageOnly)) }) { Text(tr("Choose a picture from this phone")) }
                if (own) TextButton(onClick = { onOk("") }) { Text(tr("Use the provider's logo")) }
                problem?.let { Text(it, color = Bad, style = MaterialTheme.typography.bodySmall) }
            }
        },
        confirmButton = {
            TextButton(onClick = {
                val l = link.trim()
                if (pic.isNotBlank()) onOk(pic)
                else if (Regex("^https?://\\S+$", RegexOption.IGNORE_CASE).matches(l)) onOk(l)
                else problem = tr("Use a link starting with http:// or https://, or choose a picture.")
            }, enabled = pic.isNotBlank() || link.isNotBlank()) { Text(tr("Save")) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(tr("Cancel")) } },
    )
}

/* A picture from the phone as a small PNG (at most 240 by 135) in a data: address the TV keeps, or null when it can't
   be read or is still over 64 KB.  Read at a reduced size first so a camera photo doesn't fill the phone's memory. */
private fun logoFromPicture(ctx: android.content.Context, uri: android.net.Uri): String? = try {
    val bounds = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
    ctx.contentResolver.openInputStream(uri)?.use { android.graphics.BitmapFactory.decodeStream(it, null, bounds) }
    var sample = 1
    while (bounds.outWidth / (sample * 2) >= 240 && bounds.outHeight / (sample * 2) >= 135) sample *= 2
    val opts = android.graphics.BitmapFactory.Options().apply { inSampleSize = sample }
    val big = ctx.contentResolver.openInputStream(uri)?.use { android.graphics.BitmapFactory.decodeStream(it, null, opts) }
    if (big == null) null else {
        val sc = minOf(1f, 240f / big.width, 135f / big.height)
        val bmp = android.graphics.Bitmap.createScaledBitmap(big, maxOf(1, (big.width * sc).toInt()), maxOf(1, (big.height * sc).toInt()), true)
        val out = java.io.ByteArrayOutputStream()
        bmp.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out)
        val u = "data:image/png;base64," + android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP)
        if (u.length > 88000) null else u
    }
} catch (e: Exception) { null }
