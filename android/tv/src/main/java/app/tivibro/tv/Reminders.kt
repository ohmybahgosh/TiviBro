package app.tivibro.tv

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Reminders while TiviBro is away, the Android way (on webOS the helper asks LG's activity manager, service/remind.js).
 * The page hands over its reminders (app/js/remind.js through Platform.reminders); each is an alarm with Android's
 * AlarmManager, kept in a small file so they come back after the box restarts (BootReceiver).  At reminder time
 * [ReminderReceiver] does nothing while TiviBro is on screen (the page asks itself), else it shows a notification
 * whose Watch opens TiviBro on the channel (tivibro://reminder, app/js/launch.js), and tries to bring TiviBro
 * forward, which older Android and Fire OS allow.
 */
object Reminders {
    private const val TAG = "TiviBroRemind"
    private const val CHANNEL = "tivibro-reminders"

    private fun file(c: Context) = File(c.filesDir, "reminders.json")

    /* The page's list: { pid, before (minutes early), list: [{ k, s, e, t, ch }] }.  Alarms for reminders no longer
       on it are cancelled, the rest set (again).  Kept for after a restart. */
    fun set(c: Context, json: String) {
        val p = try { JSONObject(json) } catch (e: Exception) { return }
        val old = load(c)
        file(c).writeText(p.toString())
        val want = ids(p)
        old?.let { o -> ids(o).keys.filter { it !in want }.forEach { cancel(c, it) } }
        schedule(c, p)
    }

    /** The alarms again from the kept list (after the box restarts, alarms are gone). */
    fun reschedule(c: Context) { load(c)?.let { schedule(c, it) } }

    private fun load(c: Context): JSONObject? = try { JSONObject(file(c).readText()) } catch (e: Exception) { null }

    // Each reminder to come by its id (playlist, channel, start), with what it says.
    private fun ids(p: JSONObject): Map<String, JSONObject> {
        val out = LinkedHashMap<String, JSONObject>()
        val l = p.optJSONArray("list") ?: JSONArray()
        for (i in 0 until l.length()) {
            val r = l.optJSONObject(i) ?: continue
            if (r.optLong("e") <= System.currentTimeMillis()) continue
            out[p.optString("pid") + "|" + r.optString("k") + "|" + r.optLong("s")] = r
        }
        return out
    }

    /* An alarm for each reminder, "before" minutes ahead of its start (never in the past).  Exact alarms need a
       permission Play keeps for alarm clocks, so a window of half a minute is asked for instead. */
    private fun schedule(c: Context, p: JSONObject) {
        val am = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val early = p.optLong("before") * 60000
        ids(p).forEach { (id, r) ->
            val at = maxOf(System.currentTimeMillis() + 1000, r.optLong("s") - early)
            am.setWindow(AlarmManager.RTC_WAKEUP, at, 30000, pending(c, id, r, p.optString("pid")))
        }
    }

    private fun cancel(c: Context, id: String) {
        val am = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        am.cancel(pending(c, id, JSONObject(), ""))
    }

    // The alarm's intent, one per reminder (its id as the data, so each is its own).
    private fun pending(c: Context, id: String, r: JSONObject, pid: String): PendingIntent {
        val i = Intent(c, ReminderReceiver::class.java).setData(Uri.parse("tivibro-reminder:" + Uri.encode(id)))
            .putExtra("pid", pid).putExtra("k", r.optString("k")).putExtra("s", r.optLong("s"))
            .putExtra("t", r.optString("t")).putExtra("ch", r.optString("ch"))
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    /** Takes a reminder's notification away once TiviBro has opened on it (TvActivity, a tivibro://reminder link). */
    fun clearNote(c: Context, uri: Uri) {
        val k = uri.getQueryParameter("k") ?: return
        val id = ((uri.getQueryParameter("pid") ?: "") + k + (uri.getQueryParameter("s") ?: "0").toLongOrNull()).hashCode()
        (c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(id)
    }

    /** The link that opens TiviBro on a reminder's channel (Launch's "reminder" action). */
    fun link(pid: String, k: String, s: Long): String =
        "tivibro://reminder?pid=" + Uri.encode(pid) + "&k=" + Uri.encode(k) + "&s=" + s

    /* Reminder time: still on the list (removed in the meantime: nothing), TiviBro not on screen (it asks itself),
       then the notification and a try at bringing TiviBro forward. */
    fun fire(c: Context, i: Intent) {
        val pid = i.getStringExtra("pid") ?: ""
        val k = i.getStringExtra("k") ?: return
        val s = i.getLongExtra("s", 0)
        val still = load(c)?.let { ids(it).containsKey("$pid|$k|$s") } ?: false
        if (!still || TvActivity.shown) return
        val open = Intent(Intent.ACTION_VIEW, Uri.parse(link(pid, k, s)), c, TvActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val tap = PendingIntent.getActivity(c, (pid + k + s).hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "Reminders", NotificationManager.IMPORTANCE_HIGH))
        val title = i.getStringExtra("t").orEmpty().ifEmpty { "TiviBro reminder" }
        val text = i.getStringExtra("ch").orEmpty()
        val n = Notification.Builder(c, CHANNEL).setContentTitle(title).setContentText(text)
            .setSmallIcon(android.R.drawable.ic_media_play).setCategory(Notification.CATEGORY_REMINDER)
            .setContentIntent(tap).setAutoCancel(true)
            /* As a full-screen intent too: Google TV shows no pop-up for a notification (seen on the Shield: it only sat in
               the notifications list), but opens a full-screen one's screen, as alarm clocks do.  Android 14 and later
               allow that only to apps the viewer lets; elsewhere it stays a notification. */
            .setFullScreenIntent(tap, true)
            .addAction(Notification.Action.Builder(null as android.graphics.drawable.Icon?, "Watch", tap).build()).build()
        try { nm.notify((pid + k + s).hashCode(), n) } catch (e: SecurityException) { Log.w(TAG, "notifications not allowed", e) }
        /* Android 10 and later keep apps in the background from opening themselves; older boxes, Fire OS and an app
           allowed to draw over others are let.  Brought forward by itself, TiviBro asks first (ask=1), as it does when
           a reminder comes while it's on screen; Watch on the notification goes straight to the channel. */
        val forward = Intent(Intent.ACTION_VIEW, Uri.parse(link(pid, k, s) + "&ask=1"), c, TvActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        try { c.startActivity(forward) } catch (e: Exception) { Log.i(TAG, "not brought forward: " + e.message) }
    }
}

/** The alarm going off (Reminders.fire). */
class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) { Reminders.fire(context, intent) }
}
