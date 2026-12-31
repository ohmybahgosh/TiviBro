package app.tivibro.tv

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log

/**
 * The box has just started: the network helper starts too while a recording is still due (service/android.js keeps
 * boot.json with the end of the last one scheduled), so a power cut or a restart doesn't make it miss.  Otherwise
 * nothing runs until TiviBro is opened.  The reminders' alarms are set again (Reminders).
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED && intent.action != "android.intent.action.LOCKED_BOOT_COMPLETED") return
        Reminders.reschedule(context)                          // alarms don't survive a restart
        /* Open TiviBro at power-on, as a box's own TV app would (the page's setting, setOpen).  Android 10 and later
           let an app open a screen from here only with "Display over other apps" allowed for it. */
        if (opens(context) && (Build.VERSION.SDK_INT < 29 || android.provider.Settings.canDrawOverlays(context))) {
            try {
                context.startActivity(Intent(context, TvActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                Log.i("TiviBroHelper", "opened at power-on")
                return                                         // TiviBro starts the helper itself
            } catch (e: Exception) { Log.w("TiviBroHelper", "could not open at power-on", e) }
        }
        // Open on waking from standby (HelperService watches the screen): the helper runs from power-on for it.
        if (!due(context) && !wakeOpens(context)) return
        val start = Intent(context, HelperService::class.java)
        try {
            if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(start) else context.startService(start)
            Log.i("TiviBroHelper", "started at power-on: a recording is due")
        } catch (e: Exception) { Log.w("TiviBroHelper", "could not start at power-on", e) }
    }

    companion object {
        private const val PREFS = "tivibro-boot"
        // The page's choice: open TiviBro when the box turns on.
        fun setOpen(c: Context, on: Boolean) { c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("open", on).apply() }
        fun opens(c: Context): Boolean = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("open", false)
        // The page's choice: bring TiviBro up when the box wakes from standby (discussion #624).
        fun setWakeOpen(c: Context, on: Boolean) { c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("wake", on).apply() }
        fun wakeOpens(c: Context): Boolean = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("wake", false)
    }

    // A recording scheduled or running that hasn't ended (boot.json's until is later than now).
    private fun due(c: Context): Boolean = try {
        val f = java.io.File(HelperService.dataDir(c), "boot.json")
        f.exists() && org.json.JSONObject(f.readText()).optLong("until") > System.currentTimeMillis()
    } catch (e: Exception) { false }
}
