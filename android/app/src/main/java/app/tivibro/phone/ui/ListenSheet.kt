/* Listen on this phone (listen/ListenService.kt): the TV's sound here, on the phone's speaker or Bluetooth headphones,
   while the TV's own speakers stay quiet.  Start or stop it and see how it's going. */
package app.tivibro.phone.ui

import android.content.Context
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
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
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheet, containerColor = Panel) {
        Column(Modifier.padding(20.dp, 0.dp, 20.dp, 28.dp)) {
            Text(tr("Listen on this phone"), fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.titleMedium)
            Text(tr("The TV's sound, here: on the phone's speaker or your Bluetooth headphones.  The TV's own speakers stay quiet meanwhile."),
                color = Muted, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 4.dp, bottom = 12.dp))
            if (ui.error.isNotBlank() && !ui.on) Text(ui.error, color = Bad, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(bottom = 8.dp))
            if (mine) {
                Text(ui.status + (if (ui.playing && ui.bluetooth) "  ·  " + tr("Bluetooth") else ""), color = if (ui.playing) TextHi else Muted, style = MaterialTheme.typography.bodyMedium)
                Text(tr("Use the phone's volume buttons for how loud."), color = Muted, style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(top = 6.dp))
                Button(onClick = { ListenService.stop(ctx) }, modifier = Modifier.fillMaxWidth().padding(top = 18.dp)) { Text(tr("Stop listening")) }
            } else {
                Button(onClick = { ListenService.start(ctx, id) }, modifier = Modifier.fillMaxWidth()) { Text(tr("Listen here")) }
                Text(tr("The first time, the TV asks to allow this phone."), color = Muted, style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(top = 8.dp))
            }
        }
    }
}
