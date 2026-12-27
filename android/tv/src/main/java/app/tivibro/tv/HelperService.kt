package app.tivibro.tv

import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.system.Os
import android.util.Log
import java.io.File

/**
 * The network helper on an Android TV box: service/android.js, run by the Node built into the app, in a process of
 * its own (":helper" in the manifest), since Node starts only once per process and a helper that ends must be able to
 * start again.  TvActivity starts it; the helper writes helper-ready.json in [dataDir] once it listens, and the TV
 * page reads that through the bridge (TvActivity.Bridge.helperInfo).
 */
class HelperService : Service() {
    /* TvActivity binds to the helper while TiviBro is on screen (BIND_IMPORTANT), so Android ranks the helper's
       process with the app's own instead of as a background service, and doesn't close it first when memory runs
       low (a 1.7 GB Fire TV stick did, in four-box Multiview).  The binding carries nothing: the page talks to the
       helper over 127.0.0.1. */
    override fun onBind(intent: Intent?): IBinder { front = true; noteScreen(); return android.os.Binder() }
    // Bound means TiviBro is on screen (TvActivity binds in onStart and lets go in onStop; a crash lets go too).
    override fun onUnbind(intent: Intent?): Boolean { front = false; noteScreen(); return true }
    override fun onRebind(intent: Intent?) { front = true; noteScreen() }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        foreground()
        if (!started) {
            started = true
            watchScreen()
            Thread({ run() }, "tivibro-helper").start()
            // Recordings on a box that sleeps (RecWake): boot.json looked at every 10 seconds.
            Thread({ while (true) { try { RecWake.check(applicationContext, dataDir(this)) } catch (e: Exception) {}; try { noteScreen() } catch (e: Exception) {}; Thread.sleep(10_000) } }, "tivibro-recwake").apply { isDaemon = true }.start()
        }
        return START_STICKY
    }

    private var wakeWatch: android.os.FileObserver? = null
    private var screenWas = ""
    @Volatile private var front = false

    /* Whether the box is awake and TiviBro on screen, kept in screen.json for the helper (service/android.js): a
       sleeping box stays on the network and answers the phone app, which showed it as on with TiviBro open.  Android says when it changes; the watch in
       onStartCommand looks again every 10 seconds in case that was missed.  The helper asks for the box to be woken
       (Turn on in the phone app) by writing the file "wake", and for TiviBro to be brought forward by the file "open". */
    private fun watchScreen() {
        noteScreen()
        registerReceiver(object : android.content.BroadcastReceiver() {
            override fun onReceive(c: Context, i: Intent) = noteScreen()
        }, android.content.IntentFilter(Intent.ACTION_SCREEN_ON).apply { addAction(Intent.ACTION_SCREEN_OFF) })
        // The display itself too: a box can stay "interactive" with its picture off (HDMI standby through CEC).
        try {
            (getSystemService(Context.DISPLAY_SERVICE) as android.hardware.display.DisplayManager).registerDisplayListener(object : android.hardware.display.DisplayManager.DisplayListener {
                override fun onDisplayAdded(id: Int) {}
                override fun onDisplayRemoved(id: Int) {}
                override fun onDisplayChanged(id: Int) { if (id == android.view.Display.DEFAULT_DISPLAY) noteScreen() }
            }, android.os.Handler(android.os.Looper.getMainLooper()))
        } catch (e: Exception) { Log.w(TAG, "no display watch", e) }
        val dir = dataDir(this)
        File(dir, "wake").delete(); File(dir, "open").delete()          // left from before: too old to act on
        @Suppress("DEPRECATION")
        wakeWatch = object : android.os.FileObserver(dir.absolutePath, CLOSE_WRITE) {
            override fun onEvent(event: Int, path: String?) {
                if (path != "wake" && path != "open") return
                File(dir, path).delete()
                // Woken to open TiviBro (the phone's Turn on or Open TiviBro): it comes up in front too, not the app before.
                if (path == "wake") { wakeBox(); if (!front) android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ if (!front) openTiviBro() }, 1500) } else openTiviBro()
            }
        }.also { it.startWatching() }
    }

    // screen.json written when it changed, by a rename so the helper never reads half a file.
    @Synchronized private fun noteScreen() {
        /* Awake: interactive, and the main display not off or dozing.  Either alone missed a sleeping box on some
           (a Shield in standby still showed as on in the phone app). */
        val disp = try { (getSystemService(Context.DISPLAY_SERVICE) as android.hardware.display.DisplayManager).getDisplay(android.view.Display.DEFAULT_DISPLAY)?.state } catch (e: Exception) { null }
        val dark = disp == android.view.Display.STATE_OFF || disp == android.view.Display.STATE_DOZE || disp == android.view.Display.STATE_DOZE_SUSPEND
        val on = (getSystemService(Context.POWER_SERVICE) as android.os.PowerManager).isInteractive && !dark
        // Android 10 and later let an app come up over another one only with "Display over other apps" (BootReceiver).
        val may = Build.VERSION.SDK_INT < 29 || android.provider.Settings.canDrawOverlays(this)
        val now = org.json.JSONObject().put("on", on).put("front", front).put("may", may).toString()
        if (now == screenWas) return
        try {
            val t = File(dataDir(this), "screen.json.tmp")
            t.writeText(now)
            if (t.renameTo(File(dataDir(this), "screen.json"))) screenWas = now
        } catch (e: Exception) { Log.w(TAG, "could not note the screen's state", e) }
    }

    // The box woken as a remote press would (as TvActivity.Bridge.wakeScreen does), the lock let go by itself.
    private fun wakeBox() {
        try {
            val pm = getSystemService(Context.POWER_SERVICE) as android.os.PowerManager
            @Suppress("DEPRECATION")
            pm.newWakeLock(android.os.PowerManager.SCREEN_BRIGHT_WAKE_LOCK or android.os.PowerManager.ACQUIRE_CAUSES_WAKEUP or android.os.PowerManager.ON_AFTER_RELEASE, "tivibro:turnon")
                .acquire(3000)
            Log.i(TAG, "woken by the phone app")
        } catch (e: Exception) { Log.w(TAG, "could not wake the box", e) }
    }

    private fun openTiviBro() {
        try {
            startActivity(Intent(this, TvActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            Log.i(TAG, "opened by the phone app")
        } catch (e: Exception) { Log.w(TAG, "could not open TiviBro for the phone app", e) }
    }

    // The device name from the box's settings, else its maker and model ("NVIDIA SHIELD Android TV").
    private fun boxName(): String {
        val set = try { android.provider.Settings.Global.getString(contentResolver, android.provider.Settings.Global.DEVICE_NAME) } catch (e: Exception) { null }
        return set?.trim()?.takeIf { it.isNotEmpty() } ?: listOf(Build.MANUFACTURER, Build.MODEL).filter { !it.isNullOrBlank() }.joinToString(" ")
    }

    /* The helper's files unpacked from the APK (when the app was installed or updated since the last time), its
       settings in the environment, then Node until it ends.  When it ends the process goes too, so the next
       start is a fresh one. */
    private fun run() {
        try {
            val t0 = android.os.SystemClock.elapsedRealtime()
            val code = unpack(this)
            val t1 = android.os.SystemClock.elapsedRealtime()
            Os.setenv("TIVIBRO_DATA", dataDir(this).absolutePath, true)
            Os.setenv("TIVIBRO_VERSION", versionName(), true)
            Os.setenv("TIVIBRO_MODEL", "${Build.MANUFACTURER} ${Build.MODEL}, Android ${Build.VERSION.RELEASE}", true)
            // The box's name as its owner set it (Settings > Device name: "Living room Shield"), for the phone app's TV list.
            Os.setenv("TIVIBRO_NAME", boxName(), true)
            Os.setenv("TMPDIR", cacheDir.absolutePath, true)
            // The converter and the SMB reader, unpacked by Android with the app's native libraries (bundleTools in
            // build.gradle.kts): the helper runs them from there, as on a TV it runs its unpacked copies.
            val libs = applicationInfo.nativeLibraryDir
            File(libs, "libtivibro_ffmpeg.so").takeIf { it.exists() }?.let { Os.setenv("TIVIBRO_FFMPEG", it.absolutePath, true) }
            File(libs, "libtivibro_smb.so").takeIf { it.exists() }?.let { Os.setenv("TIVIBRO_SMB", it.absolutePath, true) }
            val t2 = android.os.SystemClock.elapsedRealtime()
            Os.setenv("TIVIBRO_DRIVES", drives(), true)
            // Where the start's time goes, for the log (service/android.js puts it in the ready file, net.js logs it).
            Os.setenv("TIVIBRO_STEPS", "files ${t1 - t0} ms, storage ${android.os.SystemClock.elapsedRealtime() - t2} ms", true)
            val exit = NodeRunner.start(arrayOf("node", File(code, "android.js").absolutePath))
            Log.w(TAG, "helper ended with $exit")
        } catch (e: Throwable) {
            Log.e(TAG, "helper could not run", e)
        }
        stopSelf()
        android.os.Process.killProcess(android.os.Process.myPid())
    }

    /* Where recordings and live pause may go (service/record.js drives).  First the shared Movies folder of the box's
       storage and of each USB drive or SD card, where Android lets an app write video files without asking (from
       Android 11): recordings there stay when TiviBro is removed, and Plex, Kodi or a file manager on the box can see
       them.  Live pause can't go there (its pieces aren't all video files), so the app's own folder on each storage
       follows, which Android removes with the app.  Each is tried first; one Android refuses is left out.  Named
       as Android names the storage ("Internal shared storage", "SanDisk USB drive"), the box's own first. */
    private fun drives(): String {
        val sm = getSystemService(Context.STORAGE_SERVICE) as android.os.storage.StorageManager
        val list = org.json.JSONArray()
        val own = getExternalFilesDirs(null).filterNotNull()
        val name = { dir: File -> try { sm.getStorageVolume(dir)?.getDescription(this) } catch (e: Exception) { null } ?: dir.absolutePath }
        if (Build.VERSION.SDK_INT >= 30) own.forEach { dir ->
            val vol = try { sm.getStorageVolume(dir) } catch (e: Exception) { null } ?: return@forEach
            val root = vol.directory ?: return@forEach
            val movies = File(root, android.os.Environment.DIRECTORY_MOVIES)
            if (mediaOk(movies)) list.put(org.json.JSONObject().put("dir", movies.absolutePath).put("name", name(dir) + " · Movies").put("media", true))      // the folder's own name
        }
        own.forEach { dir -> list.put(org.json.JSONObject().put("dir", dir.absolutePath).put("name", name(dir))) }
        return list.toString()
    }

    // Whether a video file can be written in [movies]/TiviBro Recordings (a small test file, removed again).
    private fun mediaOk(movies: File): Boolean = try {
        val d = File(movies, "TiviBro Recordings").apply { mkdirs() }
        val t = File(d, ".tivibro-probe.ts")
        t.writeBytes(byteArrayOf(0x47)); t.delete()
        true
    } catch (e: Exception) { Log.i(TAG, "can't record to $movies: ${e.message}"); false }

    /* Kept running while TiviBro is away (a recording, live pause, the phone app's link): a foreground service,
       with the quiet notification Android asks for. */
    private fun foreground() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
        if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(android.app.NotificationChannel(CHANNEL, "TiviBro helper", android.app.NotificationManager.IMPORTANCE_MIN))
        val n = (if (Build.VERSION.SDK_INT >= 26) android.app.Notification.Builder(this, CHANNEL) else @Suppress("DEPRECATION") android.app.Notification.Builder(this))
            .setContentTitle("TiviBro").setContentText("Ready for recordings and the phone app")
            .setSmallIcon(android.R.drawable.ic_media_play).setOngoing(true).build()
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
            else startForeground(1, n)
        } catch (e: Exception) { Log.w(TAG, "could not run in the foreground", e) }
    }

    private fun versionName(): String =
        try { packageManager.getPackageInfo(packageName, 0).versionName ?: "" } catch (e: Exception) { "" }

    companion object {
        private const val TAG = "TiviBroHelper"
        private const val CHANNEL = "tivibro-helper"
        @Volatile private var started = false

        /** Where the helper keeps its data (storage, the phone link's state, the ready file). */
        fun dataDir(c: Context): File = File(c.filesDir, "helper-data").apply { mkdirs() }

        /** The ready file: { port, ctl, key, node } once the helper listens. */
        fun readyFile(c: Context): File = File(dataDir(c), "helper-ready.json")

        /** Starts the helper if it isn't running; a ready file left by one that ended is thrown away first.  Safe to call
         *  again: TvActivity does as it opens, and the page when it has loaded (net.js). */
        fun begin(c: Context) {
            val am = c.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager
            val alive = am.runningAppProcesses?.any { it.processName == c.packageName + ":helper" } == true
            if (!alive) readyFile(c).delete()
            c.startService(Intent(c, HelperService::class.java))
        }

        /* The helper's files (assets/helper) copied to the app's folder, where Node can read them.  Copied again
           only when the app was installed or updated since the last copy (its install time is the stamp). */
        fun unpack(c: Context): File {
            val dir = File(c.filesDir, "helper-code")
            val stamp = File(dir, ".stamp")
            val now = c.packageManager.getPackageInfo(c.packageName, 0).lastUpdateTime.toString()
            if (stamp.exists() && stamp.readText() == now) return dir
            dir.deleteRecursively()
            copyAssets(c, "helper", dir)
            stamp.writeText(now)
            return dir
        }

        // A folder of assets, with what's inside it, to a folder on disk.
        private fun copyAssets(c: Context, from: String, to: File) {
            val names = c.assets.list(from) ?: emptyArray()
            if (names.isEmpty()) {
                to.parentFile?.mkdirs()
                c.assets.open(from).use { input -> to.outputStream().use { input.copyTo(it) } }
                return
            }
            to.mkdirs()
            for (n in names) copyAssets(c, "$from/$n", File(to, n))
        }
    }
}
