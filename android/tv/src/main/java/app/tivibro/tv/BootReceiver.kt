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
        if (!due(context)) return
        val start = Intent(context, HelperService::class.java)
        try {
            if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(start) else context.startService(start)
            Log.i("TiviBroHelper", "started at power-on: a recording is due")
        } catch (e: Exception) { Log.w("TiviBroHelper", "could not start at power-on", e) }
    }

    // A recording scheduled or running that hasn't ended (boot.json's until is later than now).
    private fun due(c: Context): Boolean = try {
        val f = java.io.File(HelperService.dataDir(c), "boot.json")
        f.exists() && org.json.JSONObject(f.readText()).optLong("until") > System.currentTimeMillis()
    } catch (e: Exception) { false }
}
