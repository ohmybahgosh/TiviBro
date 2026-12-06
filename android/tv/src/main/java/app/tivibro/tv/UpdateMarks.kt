package app.tivibro.tv

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import android.util.Log

/**
 * What the app's updater (app module, update/Updater.kt) notes in prefs "tivibro-update" before Android closes
 * TiviBro: permAt (and permDone once the update carried on) when it opened the "Install unknown apps" page, installAt
 * when it handed the new version to Android's installer.  Read here by name, as this library builds without the app.
 */
object UpdateMarks {
    private const val PREFS = "tivibro-update"
    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    /** When the permission page was last opened (0: never). */
    fun permAskedAt(c: Context): Long = maxOf(prefs(c).getLong("permAt", 0), prefs(c).getLong("permDone", 0))
    /** When TiviBro last handed itself to the installer (0: never). */
    fun installAt(c: Context): Long = prefs(c).getLong("installAt", 0)
    fun clearInstall(c: Context) { prefs(c).edit().remove("installAt").apply() }
}

/**
 * The new version is in place (MY_PACKAGE_REPLACED, sent only to TiviBro itself): when TiviBro updated itself in
 * the last 15 minutes, open it again, as the old one closed for the install.  Android 10 and later let an app open
 * a screen from here only with "Display over other apps" allowed for it (as at power-on, BootReceiver); without
 * it the try does nothing, and TiviBro opens from the home screen as usual.  An install by hand (adb, Downloader)
 * leaves no installAt, so it isn't opened then.
 */
class Reopen : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (i.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        val at = UpdateMarks.installAt(c)
        if (at == 0L || System.currentTimeMillis() - at > 15 * 60000) return
        UpdateMarks.clearInstall(c)
        val may = Build.VERSION.SDK_INT < 29 || Settings.canDrawOverlays(c)
        try {
            c.startActivity(Intent(c, TvActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            Log.i("TiviBroHelper", "opened again after updating" + if (may) "" else " (may be refused: Display over other apps is off)")
        } catch (e: Exception) { Log.w("TiviBroHelper", "could not open again after updating", e) }
    }
}
