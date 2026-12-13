/* Listen on this phone (listen/ListenService.kt): the TV's sound here, on the phone's speaker or headphones, while the
   TV's own speakers stay quiet.  Opened from the Remote's Listen button, the Home tile and its "Sound on this phone"
   line, and the Quick Settings tile (held).  Start or stop it and see where the sound plays. */
package app.tivibro.phone.ui

import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Headphones
import androidx.compose.material.icons.rounded.Smartphone
import androidx.compose.material.icons.rounded.TvOff
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.tivibro.phone.listen.ListenService
import app.tivibro.phone.tr

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ListenSheet(id: String, onDismiss: () -> Unit) {
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val ctx: Context = LocalContext.current
    val ui by ListenService.ui.collectAsState()
    val mine = ui.on && ui.tvId == id
    val tv0 = androidx.compose.runtime.remember(id) { app.tivibro.phone.data.TvStore(ctx).load().firstOrNull { it.id == id } }
    val tvName = tv0?.name.orEmpty()
    // An Android TV box: TiviBro sends what its own player plays (no Allow prompt, and other apps' sound isn't sent).
    val box = tv0?.box == true
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheet, containerColor = Panel) {
        Column(Modifier.padding(20.dp, 0.dp, 20.dp, 28.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            // The icon (lit while listening), the title, and how it's going.
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(48.dp).clip(CircleShape).background(if (mine) Accent else Panel2), contentAlignment = Alignment.Center) {
                    Icon(ListenIcon, null, tint = if (mine) Ink else Accent, modifier = Modifier.size(26.dp))
                }
                Spacer(Modifier.width(12.dp))
                Column {
                    Text(tr("Listen on this phone"), fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.titleMedium)
                    when {
                        mine && ui.playing -> Text(tr("Playing from {x}", "x" to tvName), color = Good, style = MaterialTheme.typography.bodySmall)
                        mine -> Text(ui.status, color = Muted, style = MaterialTheme.typography.bodySmall)
                        else -> Text(tr("The TV's sound, here: on the phone's speaker or your headphones."), color = Muted, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
            if (ui.error.isNotBlank() && !ui.on) Text(ui.error, color = Bad, style = MaterialTheme.typography.bodySmall)
            if (mine) {
                // Where the sound plays, and what the TV does meanwhile.
                Surface(color = Panel2, shape = MaterialTheme.shapes.medium) {
                    Column(Modifier.padding(horizontal = 14.dp)) {
                        PanelLine(if (ui.output.isNotBlank()) Icons.Rounded.Headphones else Icons.Rounded.Smartphone,
                            ui.output.ifBlank { tr("This phone's speaker") }, tr("The phone's volume buttons set how loud"))
                        HorizontalDivider(color = Line)
                        PanelLine(Icons.Rounded.TvOff, if (box) tr("The box's sound off") else tr("TV speakers and soundbar off"), tr("They come back when you stop"))
                    }
                }
                Button(onClick = { ListenService.stop(ctx) }, modifier = Modifier.fillMaxWidth().height(52.dp)) { Text(tr("Stop listening"), fontWeight = FontWeight.Bold) }
            } else {
                Button(onClick = { ListenService.start(ctx, id) }, modifier = Modifier.fillMaxWidth().height(52.dp)) { Text(tr("Listen here"), fontWeight = FontWeight.Bold) }
                Text(if (box) tr("The box's own sound stays off meanwhile.  What TiviBro plays comes through, not other apps.") else tr("The TV's speakers stay quiet meanwhile.  The first time, the TV asks to allow this phone."), color = Muted, style = MaterialTheme.typography.labelSmall)
            }
        }
    }
}

// One line of the panel's box: an icon, what it is, and a note under it.
@Composable
private fun PanelLine(icon: ImageVector, title: String, note: String) {
    Row(Modifier.padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, tint = Muted, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(12.dp))
        Column {
            Text(title, style = MaterialTheme.typography.bodyMedium)
            Text(note, color = Muted, style = MaterialTheme.typography.labelSmall)
        }
    }
}
