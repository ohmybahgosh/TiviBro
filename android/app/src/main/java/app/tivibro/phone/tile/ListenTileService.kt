/* The second Quick Settings tile: the TV's sound on this phone, on or off in one swipe, like Bluetooth.  For the TV
   picked for the TiviBro tile (or the only one), or the TV listened to last when listening now.  Held: the app.

   Android only lets an app start playing from the background when the person just tapped something of its own on
   screen, so turning it on goes through ListenStartActivity: an invisible screen that starts listening and closes. */
package app.tivibro.phone.tile

import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import app.tivibro.phone.data.TvStore
import app.tivibro.phone.listen.ListenService
import app.tivibro.phone.tr
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch

class ListenTileService : TileService() {
    private var watch: Job? = null

    // While the Quick Settings panel shows the tile: keep it in step with listening (it can start and stop elsewhere).
    override fun onStartListening() {
        app.tivibro.phone.I18n.ensure(this)
        watch?.cancel()
        watch = CoroutineScope(Dispatchers.Main).launch { ListenService.ui.collectLatest { draw() } }
    }

    override fun onStopListening() { watch?.cancel(); watch = null }

    private fun draw() {
        val tile = qsTile ?: return
        val ui = ListenService.ui.value
        val tv = TvStore(this).tileChoice()
        tile.label = tr("TV sound")
        when {
            ui.on -> { tile.state = Tile.STATE_ACTIVE; sub(tile, if (ui.playing) tr("On this phone") else tr("Starting…")) }
            tv == null || tv.box -> { tile.state = Tile.STATE_UNAVAILABLE; sub(tile, if (tv == null) tr("Pair a TV in the app") else tr("LG TVs only for now")) }
            else -> { tile.state = Tile.STATE_INACTIVE; sub(tile, tv.name) }
        }
        tile.updateTile()
    }

    override fun onClick() {
        app.tivibro.phone.I18n.ensure(this)
        if (ListenService.ui.value.on) { ListenService.stop(this); return }
        val tv = TvStore(this).tileChoice() ?: return
        if (tv.box) return
        val i = Intent(this, ListenStartActivity::class.java).putExtra("tv", tv.id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        // From Android 14 a tile may only open a screen through a PendingIntent.
        if (Build.VERSION.SDK_INT >= 34) startActivityAndCollapse(PendingIntent.getActivity(this, 3, i, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
        else @Suppress("DEPRECATION", "StartActivityAndCollapseDeprecated") startActivityAndCollapse(i)
    }
}

// The line under the tile's name exists from Android 10.
private fun sub(t: Tile, s: String) { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) t.subtitle = s }
