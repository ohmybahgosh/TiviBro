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
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!started) {
            started = true
            Thread({ run() }, "tivibro-helper").start()
        }
        return START_STICKY
    }

    /* The helper's files unpacked from the APK (when the app was installed or updated since the last time), its
       settings in the environment, then Node until it ends.  When it ends the process goes too, so the next
       start is a fresh one. */
    private fun run() {
        try {
            val code = unpack(this)
            Os.setenv("TIVIBRO_DATA", dataDir(this).absolutePath, true)
            Os.setenv("TIVIBRO_VERSION", versionName(), true)
            Os.setenv("TIVIBRO_MODEL", "${Build.MANUFACTURER} ${Build.MODEL}, Android ${Build.VERSION.RELEASE}", true)
            Os.setenv("TMPDIR", cacheDir.absolutePath, true)
            val exit = NodeRunner.start(arrayOf("node", File(code, "android.js").absolutePath))
            Log.w(TAG, "helper ended with $exit")
        } catch (e: Throwable) {
            Log.e(TAG, "helper could not run", e)
        }
        stopSelf()
        android.os.Process.killProcess(android.os.Process.myPid())
    }

    private fun versionName(): String =
        try { packageManager.getPackageInfo(packageName, 0).versionName ?: "" } catch (e: Exception) { "" }

    companion object {
        private const val TAG = "TiviBroHelper"
        @Volatile private var started = false

        /** Where the helper keeps its data (storage, the phone link's state, the ready file). */
        fun dataDir(c: Context): File = File(c.filesDir, "helper-data").apply { mkdirs() }

        /** The ready file: { port, ctl, key, node } once the helper listens. */
        fun readyFile(c: Context): File = File(dataDir(c), "helper-ready.json")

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
