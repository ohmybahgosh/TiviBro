package app.tivibro.tv

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PowerManager
import android.util.Log
import org.json.JSONObject
import java.io.File

/**
 * Recordings on a box that's gone to sleep.  The helper (service/android.js) keeps boot.json with when the next
 * scheduled recording starts and whether one is running; the helper's process looks at it every few seconds:
 *   - an alarm wakes the box two minutes before the next one starts (RecWake's receiver starts the helper again if
 *     Android had stopped it, and keeps the box awake until the helper takes over);
 *   - while one is recording, or about to start, the box is kept awake (a partial wake lock: the screen can go
 *     off, the recording carries on).
 * Nothing is held with nothing due, so a box that sleeps saves its power as before.
 */
class RecWake : BroadcastReceiver() {
    // The alarm: awake for a few minutes, and the helper running.
    override fun onReceive(c: Context, i: Intent) {
        Log.i(TAG, "woken for a recording")
        hold(c.applicationContext, 4 * 60_000L)
        val start = Intent(c, HelperService::class.java)
        try { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(start) else c.startService(start) }
        catch (e: Exception) { Log.w(TAG, "could not start the helper for a recording", e) }
    }

    companion object {
        private const val TAG = "TiviBroHelper"
        private const val SOON = 3 * 60_000L        // kept awake from this long before a recording starts
        private const val EARLY = 2 * 60_000L       // the alarm goes this long before it
        @Volatile private var lock: PowerManager.WakeLock? = null
        @Volatile private var alarmAt = 0L

        // Awake for [ms] (a timed lock, so it can't be left on by mistake).
        private fun hold(c: Context, ms: Long) {
            val pm = c.getSystemService(Context.POWER_SERVICE) as PowerManager
            val l = lock ?: pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "tivibro:recording").also { it.setReferenceCounted(false); lock = it }
            l.acquire(ms)
        }
        private fun release() { lock?.let { if (it.isHeld) it.release() } }

        /* boot.json read again (HelperService's watch, every few seconds): the wake lock held or let go, and the
           alarm set for the next recording (or cancelled when none is scheduled). */
        fun check(c: Context, data: File) {
            val j = try { JSONObject(File(data, "boot.json").readText()) } catch (e: Exception) { return }
            val now = System.currentTimeMillis()
            val next = j.optLong("next")
            val recording = j.optBoolean("recording")
            if (recording || (next > now && next - now < SOON)) hold(c, 10 * 60_000L) else release()
            val at = if (next > now + EARLY) next - EARLY else 0L
            if (at == alarmAt) return
            alarmAt = at
            val am = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val pi = PendingIntent.getBroadcast(c, 41, Intent(c, RecWake::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            if (at == 0L) { am.cancel(pi); return }
            // Exact where the box allows it; otherwise a short window (Android may hold an inexact alarm a little).
            val exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()
            if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi) else am.setWindow(AlarmManager.RTC_WAKEUP, at - 60_000L, 60_000L, pi)
            Log.i(TAG, "alarm for the next recording at " + java.util.Date(at))
        }
    }
}
