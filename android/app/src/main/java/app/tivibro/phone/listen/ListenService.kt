/* Listen on this phone: the TV's sound, played here (the phone's speaker or its Bluetooth headphones), like a
   Bluetooth speaker the other way round.

   On an LG TV it's the TV's own Sound Share (SoundShare.kt): the TV records what it plays and streams it, so
   channel changes, seeks, menus and other apps all just carry on, and the TV's speakers go quiet while the phone
   plays.  The phone plays the raw sound as it comes (PcmPlayer.kt) in a foreground service, so it keeps going with
   the screen off; the notification has Stop.

   Android TV boxes don't have Sound Share: TiviBro there sends what its own player plays (BoxShare.kt), the box's
   own sound off meanwhile. */
package app.tivibro.phone.listen

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import app.tivibro.phone.data.TvStore
import app.tivibro.phone.proto.Tv
import app.tivibro.phone.tr
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

/** What the Listen sheet shows. */
data class ListenUi(
    val on: Boolean = false,
    val tvId: String = "",
    val status: String = "",
    /** The sound is playing here (not still connecting). */
    val playing: Boolean = false,
    val bluetooth: Boolean = false,
    /** Where the sound plays: the headphones' name, or empty for the phone's own speaker. */
    val output: String = "",
    val error: String = "",
)

class ListenService : Service() {
    companion object {
        private val _ui = MutableStateFlow(ListenUi())
        val ui: StateFlow<ListenUi> = _ui
        private const val ACTION_STOP = "app.tivibro.phone.listen.STOP"
        private const val CHANNEL = "listen"
        private const val NOTE_ID = 4711

        /** Starts listening to this TV (the app is on screen, so the service may start). */
        fun start(context: Context, tvId: String) {
            _ui.value = ListenUi(on = true, tvId = tvId, status = tr("Starting…"))
            context.startService(Intent(context, ListenService::class.java).putExtra("tv", tvId))
        }
        fun stop(context: Context) {
            context.startService(Intent(context, ListenService::class.java).setAction(ACTION_STOP))
        }
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var job: Job? = null
    private var tv: Tv? = null
    private var share: SoundSource? = null
    private var player: PcmPlayer? = null
    private var lastStartId = 0       // stopping only ends the service if nothing asked to listen since (stopSelfResult)
    private var wifiLock: WifiManager.WifiLock? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var focus: AudioFocusRequest? = null

    // Headphones connected or gone while listening: the panel shows where the sound plays now.
    private val devices = object : android.media.AudioDeviceCallback() {
        override fun onAudioDevicesAdded(added: Array<out AudioDeviceInfo>?) = outputChanged()
        override fun onAudioDevicesRemoved(removed: Array<out AudioDeviceInfo>?) = outputChanged()
    }
    private fun outputChanged() { val o = output(); _ui.value = _ui.value.copy(output = o.first, bluetooth = o.second) }

    // Headphones unplugged or Bluetooth gone: stop, rather than suddenly playing out loud (the TV's own sound returns).
    private val noisy = object : BroadcastReceiver() {
        override fun onReceive(c: Context?, i: Intent?) { if (i?.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY) done(null) }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    // The notification that keeps the sound going with the screen off: the TV's name, how it's going, and Stop.
    private fun note(text: String): Notification {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, tr("Listen on this phone"), NotificationManager.IMPORTANCE_LOW))
        val stop = PendingIntent.getService(this, 1, Intent(this, ListenService::class.java).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val open = packageManager.getLaunchIntentForPackage(packageName)?.let { PendingIntent.getActivity(this, 2, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT) }
        return Notification.Builder(this, CHANNEL)
            .setSmallIcon(app.tivibro.phone.R.drawable.ic_listen)
            .setContentTitle(tr("Listening to {x}", "x" to (tv?.name ?: "TV")))
            .setContentText(text)
            .setOngoing(true)
            .setContentIntent(open)
            .addAction(Notification.Action.Builder(null, tr("Stop"), stop).build())
            .build()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        lastStartId = startId
        if (intent?.action == ACTION_STOP) { done(null); return START_NOT_STICKY }
        val id = intent?.getStringExtra("tv") ?: return START_NOT_STICKY
        val found = TvStore(this).load().firstOrNull { it.id == id }
        if (found == null) { _ui.value = ListenUi(error = tr("This TV is no longer paired.")); stopSelfResult(startId); return START_NOT_STICKY }
        // Already listening to another TV (or this one again): stop that first.
        if (share != null) release()
        tv = found
        if (Build.VERSION.SDK_INT >= 29) startForeground(NOTE_ID, note(tr("Starting…")), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        else startForeground(NOTE_ID, note(tr("Starting…")))
        hold()
        job = scope.launch { run(found) }
        return START_NOT_STICKY
    }

    // Asks the TV to share its sound, then plays it until stopped.
    private suspend fun run(t: Tv) {
        // An LG TV shares its own sound; on a box, TiviBro sends what its player plays.
        val ss: SoundSource = if (t.box) BoxShare(t) else SoundShare(this, t)
        share = ss
        ss.onEnded = { why -> scope.launch { if (share === ss) done(why) } }
        try {
            val sock = ss.start { m -> say(m) }
            if (share !== ss) { runCatching { sock.close() }; return }
            val p = PcmPlayer(sock, bigEndian = ss.bigEndian, cushionMs = ss.cushionMs) { e -> scope.launch { if (player != null && e != null) done(tr("The TV's sound stopped coming through.")) } }
            player = p
            p.start()
            val out = output()
            _ui.value = _ui.value.copy(playing = true, status = tr("Playing on this phone"), bluetooth = out.second, output = out.first)
            runCatching { getSystemService(NotificationManager::class.java).notify(NOTE_ID, note(tr("Playing on this phone"))) }
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e       // stopped (Stop, or listening again): not an error
        } catch (e: Exception) {
            done(e.message ?: tr("The TV didn't answer.  Is it on, and on the same network?"))
        }
    }

    // Keeps Wi-Fi awake and quick, the CPU running, and other apps' sound out of the way while listening.
    private fun hold() {
        val wm = applicationContext.getSystemService(WifiManager::class.java)
        @Suppress("DEPRECATION")
        val mode = if (Build.VERSION.SDK_INT >= 29) WifiManager.WIFI_MODE_FULL_LOW_LATENCY else WifiManager.WIFI_MODE_FULL_HIGH_PERF
        wifiLock = wm?.createWifiLock(mode, "tivibro:listen")?.apply { setReferenceCounted(false); acquire() }
        wakeLock = getSystemService(PowerManager::class.java)?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "tivibro:listen")?.apply { setReferenceCounted(false); acquire(6 * 60 * 60 * 1000L) }
        val am = getSystemService(AudioManager::class.java)
        val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MOVIE).build())
            .setOnAudioFocusChangeListener { change ->
                when (change) {
                    // A call or another player took over for good: stop, so the TV's own sound comes back.
                    AudioManager.AUDIOFOCUS_LOSS -> scope.launch { done(null) }
                    AudioManager.AUDIOFOCUS_LOSS_TRANSIENT, AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> player?.muted = true
                    AudioManager.AUDIOFOCUS_GAIN -> player?.muted = false
                }
            }.build()
        focus = req
        am?.requestAudioFocus(req)
        am?.registerAudioDeviceCallback(devices, null)
        androidx.core.content.ContextCompat.registerReceiver(this, noisy, IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY), androidx.core.content.ContextCompat.RECEIVER_NOT_EXPORTED)
    }

    private fun say(m: String) {
        if (_ui.value.status == m) return
        _ui.value = _ui.value.copy(status = m)
        runCatching { getSystemService(NotificationManager::class.java).notify(NOTE_ID, note(m)) }
    }

    /* Where the phone's sound goes now: headphones (Bluetooth or wired) by name, and whether it's Bluetooth.  ("", false):
       the phone's own speaker. */
    private fun output(): Pair<String, Boolean> = runCatching {
        val outs = getSystemService(AudioManager::class.java).getDevices(AudioManager.GET_DEVICES_OUTPUTS)
        val bt = outs.firstOrNull { it.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || it.type == AudioDeviceInfo.TYPE_BLE_HEADSET || it.type == AudioDeviceInfo.TYPE_BLE_SPEAKER }
        val wired = outs.firstOrNull { it.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET || it.type == AudioDeviceInfo.TYPE_USB_HEADSET }
        when {
            bt != null -> bt.productName.toString().ifBlank { tr("Bluetooth") } to true
            wired != null -> tr("Headphones") to false
            else -> "" to false
        }
    }.getOrDefault("" to false)

    // Ends the share (the TV's speakers or soundbar come back), the player, and the locks.
    private fun release() {
        job?.cancel(); job = null
        player?.let { player = null; it.stop() }
        share?.let { share = null; it.stop() }
        wifiLock?.let { runCatching { it.release() } }; wifiLock = null
        wakeLock?.let { runCatching { if (it.isHeld) it.release() } }; wakeLock = null
        focus?.let { runCatching { getSystemService(AudioManager::class.java).abandonAudioFocusRequest(it) } }; focus = null
        runCatching { unregisterReceiver(noisy) }
        runCatching { getSystemService(AudioManager::class.java).unregisterAudioDeviceCallback(devices) }
    }

    /** Stops listening.  [why]: shown in the Listen sheet when it ended by itself (null: the viewer stopped it). */
    private fun done(why: String?) {
        release()
        tv = null
        _ui.value = ListenUi(error = why.orEmpty())
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelfResult(lastStartId)
    }

    override fun onDestroy() {
        release()
        scope.cancel()
        super.onDestroy()
    }
}
